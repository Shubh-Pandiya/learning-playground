import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MeasuringStrategy,
  MouseSensor,
  TouchSensor,
  closestCenter,
  getFirstCollision,
  pointerWithin,
  rectIntersection,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import { BookOpen, CheckCircle2, GripVertical, Lightbulb, Lock, Play, RotateCcw, Wand2, XCircle } from 'lucide-react';
import { Button, Callout, Tag } from '@/shared/ui';
import { cn } from '@/shared/cn';
import type { Lang, Problem } from '../engine/types';
import { parseCode } from '../engine/tracer';
import { patternById } from '../data/patterns';
import { useBuildDrafts, useDsa, type BuildMode } from '../store';
import { shuffle } from './common';
import { isClosingLine, patternDistractors, problemCode, problemDistractors } from '../lang/code';

interface Block {
  id: string;
  text: string;
  distractor: boolean;
  why?: string;
  key?: string | null;
  locked?: boolean;
}

type Containers = { solution: string[]; tray: string[] };
type Mark = 'ok' | 'bad' | 'move';

interface Feedback {
  ok: boolean;
  title: string;
  items: { tone: 'bad' | 'warn' | 'info'; text: string }[];
}

const MODES: { id: BuildMode; label: string; blurb: string }[] = [
  { id: 'worked', label: '1 · Worked example', blurb: 'Read the full solution line by line with the reason for each line.' },
  { id: 'faded', label: '2 · Fill the gaps', blurb: 'The skeleton is there — drag the missing lines into the right place.' },
  { id: 'scratch', label: '3 · Build from scratch', blurb: 'Assemble the whole algorithm. Some blocks are traps.' },
];

function setup(problem: Problem, mode: BuildMode, seed: number, lang: Lang) {
  // closing braces carry no decision — indentation already shows where a block ends
  const lines = parseCode(problemCode(problem, lang)).filter((l) => l.text.trim() && !isClosingLine(l.text));
  const blocks: Record<string, Block> = {};
  const correct: string[] = [];
  lines.forEach((l, i) => {
    const id = `l${i}`;
    blocks[id] = { id, text: l.text, distractor: false, key: l.key };
    correct.push(id);
  });
  const pattern = patternById[problem.pattern];
  const distractors = [
    ...problemDistractors(problem, lang),
    ...shuffle(pattern ? patternDistractors(pattern, lang) : [], seed).slice(0, mode === 'scratch' ? 2 : 1),
  ];
  distractors.forEach((d, i) => {
    blocks[`d${i}`] = { id: `d${i}`, text: d.text, distractor: true, why: d.why };
  });
  const dIds = distractors.map((_, i) => `d${i}`);

  let c: Containers;
  if (mode === 'worked') c = { solution: [...correct], tray: [] };
  else if (mode === 'scratch') c = { solution: [], tray: shuffle([...correct, ...dIds], seed) };
  else {
    // fade roughly half of the body (never the signature line) — prefer loop/branch/return lines
    const body = correct.slice(1);
    const score = (id: string) => (/^\s*(?:}\s*)?(for|while|if|elif|else|return)\b/.test(blocks[id].text) ? 2 : 0) + ((seed + id.length + +id.slice(1)) % 3);
    const fadeN = Math.max(2, Math.ceil(body.length * 0.45));
    const faded = new Set([...body].sort((a, b) => score(b) - score(a)).slice(0, fadeN));
    const solution = correct.filter((id) => !faded.has(id));
    solution.forEach((id) => (blocks[id] = { ...blocks[id], locked: true }));
    c = { solution, tray: shuffle([...faded, ...dIds.slice(0, Math.max(2, problem.distractors.length))], seed) };
  }
  return { blocks, correct, containers: c };
}

/** Remount (key) on language change — the blocks are language-specific. */
export function Builder({ problem, onRun, lang = 'python' }: { problem: Problem; onRun: () => void; lang?: Lang }) {
  const progress = useDsa((s) => s.problems[problem.id]);
  const recordBuild = useDsa((s) => s.recordBuild);
  const recordHint = useDsa((s) => s.recordHint);
  const suggested: BuildMode = progress?.built?.faded ? 'scratch' : progress?.built?.worked ? 'faded' : 'worked';
  const draftKey = `${problem.id}:${lang}`;
  const saveDraft = useBuildDrafts((s) => s.saveDraft);
  // Resume the learner's last arrangement (it survives tab switches and reloads).
  const [init] = useState(() => {
    const d = useBuildDrafts.getState().drafts[draftKey];
    if (d && d.mode !== 'worked') {
      const all = Object.keys(setup(problem, d.mode, d.seed, lang).blocks).sort().join();
      if ([...d.solution, ...d.tray].sort().join() === all) return { mode: d.mode, seed: d.seed, c: { solution: d.solution, tray: d.tray } };
    }
    const seed = Math.floor(Math.random() * 1e6);
    return { mode: suggested, seed, c: setup(problem, suggested, seed, lang).containers };
  });
  const [mode, setMode] = useState<BuildMode>(init.mode);
  const [seed, setSeed] = useState(init.seed);
  const { blocks, correct } = useMemo(() => setup(problem, mode, seed, lang), [problem, mode, seed, lang]);
  const [c, setC] = useState<Containers>(init.c);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [fb, setFb] = useState<Feedback | null>(null);
  const [hints, setHints] = useState(0);
  const readOnly = mode === 'worked';

  useEffect(() => {
    if (mode !== 'worked') saveDraft(draftKey, { mode, seed, solution: c.solution, tray: c.tray });
  }, [c, mode, seed, draftKey, saveDraft]);

  const restart = (m: BuildMode = mode) => {
    const s = Math.floor(Math.random() * 1e6);
    setMode(m);
    setSeed(s);
    setC(setup(problem, m, s, lang).containers);
    setMarks({});
    setFb(null);
  };

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // long-press to pick up on touch, so a normal swipe still scrolls the page
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Handlers read the latest arrangement through a ref: dnd-kit may call them between renders.
  const cRef = useRef(c);
  cRef.current = c;
  const snapshot = useRef<Containers | null>(null);
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const movedToNewContainer = useRef(false);
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    const raf = requestAnimationFrame(() => (movedToNewContainer.current = false));
    return () => cancelAnimationFrame(raf);
  }, [c]);

  const findIn = (cs: Containers, id: UniqueIdentifier): keyof Containers | null => {
    if (id === 'solution' || id === 'tray') return id;
    if (cs.solution.includes(String(id))) return 'solution';
    if (cs.tray.includes(String(id))) return 'tray';
    return null;
  };

  /**
   * Whatever is under the pointer wins (the two columns have different widths, so corner/centre
   * distances pick the wrong column). Over a column, snap to its closest block.
   */
  const collision: CollisionDetection = useCallback((args) => {
    const underPointer = pointerWithin(args);
    const hits = underPointer.length ? underPointer : rectIntersection(args);
    let overId = getFirstCollision(hits, 'id');
    if (overId != null) {
      if (overId === 'solution' || overId === 'tray') {
        const items = cRef.current[overId];
        if (items.length) {
          const inner = closestCenter({
            ...args,
            droppableContainers: args.droppableContainers.filter((d) => items.includes(String(d.id))),
          });
          overId = inner[0]?.id ?? overId;
        }
      }
      lastOverId.current = overId;
      return [{ id: overId }];
    }
    // the list just changed under the pointer: keep the previous target until layout settles
    if (movedToNewContainer.current && lastOverId.current != null) return [{ id: lastOverId.current }];
    return [];
  }, []);

  const onDragStart = ({ active }: DragStartEvent) => {
    snapshot.current = cRef.current;
    lastOverId.current = null;
    setActiveId(String(active.id));
  };

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(active.id);
    const from = findIn(cRef.current, id);
    const to = findIn(cRef.current, over.id);
    if (!from || !to || from === to) return;
    const dst = cRef.current[to];
    let at = dst.length;
    if (over.id !== to) {
      const overIndex = dst.indexOf(String(over.id));
      const r = active.rect.current.translated;
      const below = r ? r.top + r.height / 2 > over.rect.top + over.rect.height / 2 : false;
      if (overIndex >= 0) at = overIndex + (below ? 1 : 0);
    }
    movedToNewContainer.current = true;
    const next = { ...cRef.current, [from]: cRef.current[from].filter((x) => x !== id), [to]: [...dst.slice(0, at), id, ...dst.slice(at)] } as Containers;
    cRef.current = next;
    setC(next);
    setMarks({});
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null);
    const before = snapshot.current;
    snapshot.current = null;
    if (!over) {
      // dropped outside both columns: undo whatever the hover did
      if (before) setC(before);
      return;
    }
    const cur = cRef.current;
    const from = findIn(cur, active.id);
    const to = findIn(cur, over.id);
    if (from && from === to) {
      const list = cur[from];
      const a = list.indexOf(String(active.id));
      // dropping on the column's empty space means "put it last"
      const b = over.id === from ? list.length - 1 : list.indexOf(String(over.id));
      if (a >= 0 && b >= 0 && a !== b) setC({ ...cur, [from]: arrayMove(list, a, b) });
    }
    setMarks({});
  };

  const onDragCancel = () => {
    setActiveId(null);
    if (snapshot.current) setC(snapshot.current);
    snapshot.current = null;
  };

  const move = (id: string) => {
    if (readOnly || blocks[id].locked) return;
    const from = findIn(c, id);
    if (!from) return;
    const to = from === 'solution' ? 'tray' : 'solution';
    setC({ ...c, [from]: c[from].filter((x) => x !== id), [to]: [...c[to], id] } as Containers);
    setMarks({});
  };

  const check = () => {
    // A trap may repeat a correct line (the mistake is doing it twice). Identical blocks are
    // interchangeable: the earliest placed copies count as the real lines, any extra copy is the trap.
    const same = (id: string) => blocks[id].text.trimEnd();
    const pool = new Map<string, { real: string[]; trap: string[] }>();
    for (const id of Object.keys(blocks)) {
      const g = pool.get(same(id)) ?? { real: [], trap: [] };
      (blocks[id].distractor ? g.trap : g.real).push(id);
      pool.set(same(id), g);
    }
    const sol = c.solution.map((id) => {
      const g = pool.get(same(id))!;
      if (!blocks[id].distractor && !g.trap.length) return id;
      if (blocks[id].distractor && !g.real.length) return id;
      return g.real.shift() ?? g.trap.shift() ?? id;
    });
    const items: Feedback['items'] = [];
    const m: Record<string, Mark> = {};
    const traps = sol.filter((id) => blocks[id].distractor);
    for (const id of traps) {
      m[id] = 'bad';
      items.push({ tone: 'bad', text: `“${blocks[id].text.trim()}” — ${blocks[id].why}` });
    }
    const real = sol.filter((id) => !blocks[id].distractor);
    const text = (id: string) => blocks[id].text;
    const correctTexts = correct.map(text);
    // longest prefix match + positional check using texts (duplicate lines are interchangeable)
    let firstWrong = -1;
    const placedTexts = real.map(text);
    const expectedPlaced = correctTexts.filter((t) => {
      const i = placedTexts.indexOf(t);
      if (i >= 0) {
        placedTexts[i] = '\u0000';
        return true;
      }
      return false;
    });
    real.forEach((id, i) => {
      const ok = text(id) === expectedPlaced[i];
      if (!ok && firstWrong < 0) firstWrong = i;
      m[id] = ok ? 'ok' : 'move';
    });
    if (firstWrong >= 0) {
      const wrongId = real[firstWrong];
      const exp = correct.find((id) => text(id) === expectedPlaced[firstWrong]);
      const why = exp && blocks[exp].key ? problem.explain?.[blocks[exp].key!] : undefined;
      items.push({
        tone: 'warn',
        text:
          `Order: “${text(wrongId).trim()}” is not where it belongs (orange blocks are out of position). ` +
          `Ask yourself what must already exist before it can run.` +
          (why ? ` Hint about the line that belongs here: ${why}` : ''),
      });
    }
    const missing = correct.length - real.length;
    if (missing > 0) {
      items.push({ tone: 'info', text: `${missing} line${missing > 1 ? 's are' : ' is'} still missing from your solution.` });
    }
    const ok = !items.length;
    setMarks(Object.fromEntries(c.solution.map((shown, i) => [shown, m[sol[i]]])));
    setFb({
      ok,
      title: ok ? 'Correct — every line is in the right place.' : 'Not yet. Here is what to fix:',
      items,
    });
    recordBuild(problem.id, mode, ok);
  };

  const studied = () => {
    recordBuild(problem.id, 'worked', true);
    setFb({ ok: true, title: 'Worked example studied. Next: fill the gaps from memory.', items: [] });
  };

  const placed = c.solution.length;
  const modeInfo = MODES.find((x) => x.id === mode)!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {MODES.map((x) => (
          <Button
            key={x.id}
            size="sm"
            variant={mode === x.id ? 'primary' : 'secondary'}
            onClick={() => restart(x.id)}
            icon={progress?.built?.[x.id] ? <CheckCircle2 className="h-3.5 w-3.5 text-ok" /> : undefined}
          >
            {x.label}
          </Button>
        ))}
        <span className="ml-auto text-xs text-muted">{modeInfo.blurb}</span>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={collision}
        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
      >
        <div className={cn('grid gap-4', mode !== 'worked' && 'lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]')}>
          <Column
            id="solution"
            title={mode === 'worked' ? 'Solution (read it, then explain each line to yourself)' : `Your solution · ${placed} block${placed === 1 ? '' : 's'}`}
            empty="Drag blocks here (or click a block in the tray) in the order they should run."
            ids={c.solution}
            blocks={blocks}
            marks={marks}
            onClick={move}
            explain={mode === 'worked' ? problem.explain : undefined}
            readOnly={readOnly}
            numbered
          />
          {mode !== 'worked' && (
            <Column
              id="tray"
              title="Block tray — some of these are traps"
              empty="Tray is empty."
              ids={c.tray}
              blocks={blocks}
              marks={marks}
              onClick={move}
              sunken
            />
          )}
        </div>
        <DragOverlay dropAnimation={{ duration: 160, easing: 'ease-out' }}>
          {activeId && blocks[activeId] ? <BlockView block={blocks[activeId]} overlay /> : null}
        </DragOverlay>
      </DndContext>

      <div className="flex flex-wrap items-center gap-2">
        {mode === 'worked' ? (
          <Button variant="primary" icon={<BookOpen className="h-4 w-4" />} onClick={studied}>
            I can explain every line
          </Button>
        ) : (
          <Button variant="primary" icon={<Wand2 className="h-4 w-4" />} onClick={check} disabled={!placed}>
            Check my solution
          </Button>
        )}
        <Button variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => restart()}>
          Reshuffle
        </Button>
        <Button variant="ghost" icon={<Play className="h-4 w-4" />} onClick={onRun}>
          Watch it run
        </Button>
        {mode !== 'worked' && hints < problem.hints.length && (
          <Button
            variant="ghost"
            icon={<Lightbulb className="h-4 w-4" />}
            onClick={() => {
              setHints((h) => h + 1);
              recordHint(problem.id);
            }}
          >
            Hint {hints + 1}/{problem.hints.length}
          </Button>
        )}
      </div>

      {hints > 0 && mode !== 'worked' && (
        <div className="space-y-1.5">
          {problem.hints.slice(0, hints).map((h, i) => (
            <div key={i} className="flex gap-2 rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-sm text-ink">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
              {h}
            </div>
          ))}
        </div>
      )}

      {fb && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
          <Callout tone={fb.ok ? 'ok' : 'warn'} title={fb.title}>
            {fb.items.length > 0 && (
              <ul className="mt-1 space-y-1.5">
                {fb.items.map((it, i) => (
                  <li key={i} className="flex gap-2">
                    {it.tone === 'bad' ? (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" />
                    ) : (
                      <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', it.tone === 'warn' ? 'bg-warn' : 'bg-info')} />
                    )}
                    <span>{it.text}</span>
                  </li>
                ))}
              </ul>
            )}
            {fb.ok && mode !== 'scratch' && (
              <div className="mt-2">
                <Button size="sm" variant="secondary" onClick={() => restart(mode === 'worked' ? 'faded' : 'scratch')}>
                  Next level: {mode === 'worked' ? 'fill the gaps' : 'build from scratch'} →
                </Button>
              </div>
            )}
            {fb.ok && mode === 'scratch' && (
              <p className="mt-1">
                Added to your spaced-review queue. You will be asked to rebuild it from memory in a few days — that is when it really sticks.
              </p>
            )}
          </Callout>
        </motion.div>
      )}
    </div>
  );
}

function Column({
  id,
  title,
  empty,
  ids,
  blocks,
  marks,
  onClick,
  explain,
  numbered,
  sunken,
  readOnly,
}: {
  id: string;
  title: string;
  empty: string;
  ids: string[];
  blocks: Record<string, Block>;
  marks: Record<string, Mark>;
  onClick: (id: string) => void;
  explain?: Record<string, string>;
  numbered?: boolean;
  sunken?: boolean;
  readOnly?: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: readOnly });
  return (
    <div className="min-w-0">
      <div className="eyebrow mb-1.5">{title}</div>
      <SortableContext id={id} items={ids} strategy={verticalListSortingStrategy}>
        <div
          ref={setNodeRef}
          data-column={id}
          className={cn(
            'min-h-[8rem] space-y-1 rounded-xl border-2 border-dashed p-2 transition-colors',
            sunken ? 'bg-sunken/40' : 'bg-surface/50',
            isOver ? 'border-accent/60' : 'border-line',
          )}
        >
          {!ids.length && <div className="p-4 text-center text-xs text-faint">{empty}</div>}
          {ids.map((bid, i) => (
            <SortableBlock
              key={bid}
              block={blocks[bid]}
              mark={marks[bid]}
              n={numbered ? i + 1 : undefined}
              onClick={() => onClick(bid)}
              note={explain && blocks[bid].key ? explain[blocks[bid].key!] : undefined}
              readOnly={readOnly}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableBlock({
  block,
  mark,
  n,
  onClick,
  note,
  readOnly,
}: {
  block: Block;
  mark?: Mark;
  n?: number;
  onClick: () => void;
  note?: string;
  readOnly?: boolean;
}) {
  // Given (locked) lines can't be picked up but still accept drops, so blocks can go between them.
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: block.id,
    disabled: readOnly ? true : { draggable: !!block.locked, droppable: false },
  });
  return (
    <BlockView
      ref={setNodeRef}
      block={block}
      mark={mark}
      n={n}
      note={note}
      static={readOnly}
      ghost={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onClick={onClick}
      {...attributes}
      {...listeners}
    />
  );
}

type BlockViewProps = {
  block: Block;
  mark?: Mark;
  n?: number;
  note?: string;
  /** read-only (worked example) */
  static?: boolean;
  /** the placeholder left behind while dragging */
  ghost?: boolean;
  /** the copy that follows the pointer */
  overlay?: boolean;
} & React.HTMLAttributes<HTMLDivElement>;

const BlockView = forwardRef<HTMLDivElement, BlockViewProps>(function BlockView(
  { block, mark, n, note, static: isStatic, ghost, overlay, className, ...rest },
  ref,
) {
  const indent = block.text.length - block.text.trimStart().length;
  const fixed = block.locked || isStatic;
  return (
    <div
      ref={ref}
      data-block={block.id}
      className={cn(
        'group relative flex items-start gap-2 rounded-lg border px-2 py-1.5 font-mono text-[12.5px] transition-colors',
        fixed
          ? cn('cursor-default border-line/50 text-muted', block.locked ? 'bg-sunken/40' : 'bg-surface text-ink')
          : 'cursor-grab select-none border-line bg-surface hover:border-ink/30 active:cursor-grabbing [-webkit-touch-callout:none]',
        mark === 'ok' && 'border-ok/60 bg-ok/10',
        mark === 'bad' && 'border-bad bg-bad/10',
        mark === 'move' && 'border-warn bg-warn/10',
        ghost && 'opacity-40',
        overlay && 'cursor-grabbing border-accent/60 shadow-lift ring-2 ring-accent/50',
        className,
      )}
      {...rest}
    >
      {n !== undefined && <span className="w-5 shrink-0 select-none text-right text-[10px] leading-5 text-faint">{n}</span>}
      {block.locked ? (
        <Lock className="mt-1 h-3 w-3 shrink-0 text-faint" />
      ) : isStatic ? null : (
        <GripVertical className="mt-0.5 h-4 w-4 shrink-0 text-faint group-hover:text-muted" />
      )}
      <div className="min-w-0 flex-1">
        <div className="whitespace-pre-wrap break-words leading-5" style={{ paddingLeft: `${indent * 0.55}em` }}>
          {block.text.trimStart()}
        </div>
        {note && <div className="mt-1 whitespace-normal font-sans text-xs leading-relaxed text-muted">{note}</div>}
      </div>
      {mark === 'bad' && <Tag tone="bad">trap</Tag>}
    </div>
  );
});
