import { useEffect, useMemo, useState, type RefObject } from 'react';
import { CheckCircle2, Columns2, FileCode2, RotateCcw, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, CodeBlock } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import type { RecallGrade } from '@/shared/progress';
import type { CodeMcq, CodeNote, MiniDiagram, PatternLab } from '../types';
import { UmlCanvas, type UmlTone } from './Uml';
import './prism-java';

/** Keep the highlighted line of a CodeBlock (inside `ref`) visible in its scroll box. */
export function useScrollToActive(ref: RefObject<HTMLElement>, dep: unknown) {
  useEffect(() => {
    const pre = ref.current?.querySelector('pre');
    const line = pre?.querySelector<HTMLElement>('.border-accent');
    if (!pre || !line) return;
    const top = line.offsetTop - pre.offsetTop;
    if (top < pre.scrollTop + 20 || top > pre.scrollTop + pre.clientHeight - 40) pre.scrollTo({ top: Math.max(0, top - pre.clientHeight / 3), behavior: 'smooth' });
  }, [ref, dep]);
}

/** Jargon defined up front: the learner reads the words before meeting them. */
export function Terms({ terms, className }: { terms: { term: string; means: string }[]; className?: string }) {
  return (
    <dl className={cn('grid gap-2 sm:grid-cols-2', className)}>
      {terms.map((t) => (
        <div key={t.term} className="rounded-lg border border-line bg-surface px-3 py-2">
          <dt className="font-mono text-[12px] font-semibold text-info">{t.term}</dt>
          <dd className="text-[12.5px] leading-snug text-muted">
            <Rich text={t.means} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function NoteList({ notes, tone, focus, onFocus }: { notes: CodeNote[]; tone: 'bad' | 'ok'; focus: number | null; onFocus: (l: number | null) => void }) {
  return (
    <ul className="mt-2 space-y-1">
      {notes.map((n) => (
        <li
          key={`${n.line}-${n.text}`}
          onMouseEnter={() => onFocus(n.line)}
          onMouseLeave={() => onFocus(null)}
          onClick={() => onFocus(focus === n.line ? null : n.line)}
          className={cn(
            'flex cursor-pointer gap-2 rounded-md px-2 py-1 text-[12.5px] leading-snug transition',
            focus === n.line ? (tone === 'bad' ? 'bg-bad/10' : 'bg-ok/10') : 'hover:bg-ink/5',
          )}
        >
          <span className={cn('shrink-0 font-mono text-[11px] font-semibold', tone === 'bad' ? 'text-bad' : 'text-ok')}>L{n.line}</span>
          <span>
            <Rich text={n.text} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Before (the smell) vs after (the pattern), with the bad and new lines highlighted. Hover a note to jump to its line. */
export function BeforeAfter({ lab }: { lab: PatternLab }) {
  const [view, setView] = useState<'split' | 'before' | 'after'>('split');
  const [fb, setFb] = useState<number | null>(null);
  const [fa, setFa] = useState<number | null>(null);
  const before = (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-bad">
        <XCircle size={13} /> Before: {lab.before.title}
      </div>
      <CodeBlock code={lab.before.code} language="java" highlightLines={fb ? [fb] : lab.before.smells.map((s) => s.line)} className="text-[11.5px]" />
      <NoteList notes={lab.before.smells} tone="bad" focus={fb} onFocus={setFb} />
    </div>
  );
  const after = (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ok">
        <CheckCircle2 size={13} /> After: {lab.after.title}
      </div>
      <CodeBlock code={lab.after.code} language="java" highlightLines={fa ? [fa] : lab.after.added} className="text-[11.5px]" />
      <NoteList notes={lab.after.notes} tone="ok" focus={fa} onFocus={setFa} />
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex max-w-full overflow-x-auto rounded-lg border border-line bg-sunken/60 p-0.5">
          {([
            ['split', 'Side by side', Columns2],
            ['before', 'Before', FileCode2],
            ['after', 'After', FileCode2],
          ] as const).map(([k, label, Icon]) => (
            <button key={k} onClick={() => setView(k)} className={cn('flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[11.5px]', view === k ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
        <span className="text-[11.5px] text-faint">Highlighted: the smelly lines (before) and the new or changed lines (after). Hover a note to find its line.</span>
      </div>
      {view === 'split' ? <div className="grid gap-4 xl:grid-cols-2">{before}{after}</div> : view === 'before' ? before : after}
      <div className="rounded-xl border border-accent/35 bg-accent/[0.04] px-4 py-3">
        <div className="mb-1 font-mono text-[12px] font-semibold text-accent">What changed, and why it matters</div>
        <ul className="space-y-1 text-[13px] leading-snug">
          {lab.changes.map((c, i) => (
            <li key={i}>
              • <Rich text={c} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** An MCQ that may show a snippet of code above it. */
export function CodeQuiz({ item, onGraded, revealSource }: { item: CodeMcq & { source?: string }; onGraded?: (g: RecallGrade) => void; revealSource?: boolean }) {
  return (
    <div className="space-y-0">
      {item.code && <CodeBlock code={item.code} language="java" className="rounded-b-none border border-b-0 border-line text-[11.5px]" />}
      <QuizCard item={item} onGraded={onGraded} revealSource={revealSource} />
    </div>
  );
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

/** Complete the class diagram: some boxes show "?"; drag (or click, then click a slot) the right class name into each. */
export function SlotDiagram({
  d,
  hide,
  decoys,
  prompt,
  why,
  onDone,
  height = 300,
}: {
  d: MiniDiagram;
  hide: string[];
  decoys: string[];
  prompt: string;
  why: string;
  onDone?: (mistakes: number) => void;
  height?: number;
}) {
  const real = useMemo(() => Object.fromEntries(hide.map((h) => [h, d.classes.find((c) => c.id === h)?.name ?? h])), [d, hide]);
  const chipsAll = useMemo(() => [...Object.values(real), ...decoys].sort((a, b) => hash(a) - hash(b)), [real, decoys]);
  const [filled, setFilled] = useState<Record<string, true>>({});
  const [pick, setPick] = useState<string | null>(null);
  const [wrong, setWrong] = useState<{ slot: string; name: string } | null>(null);
  const [miss, setMiss] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const done = hide.every((h) => filled[h]);
  const used = new Set(hide.filter((h) => filled[h]).map((h) => real[h]));
  const chips = chipsAll.filter((c) => !used.has(c));
  const slotNo = (id: string) => hide.indexOf(id) + 1;

  const tryFill = (slot: string, name: string) => {
    if (!hide.includes(slot) || filled[slot]) return;
    setPick(null);
    if (real[slot] === name) {
      const next = { ...filled, [slot]: true as const };
      setFilled(next);
      setWrong(null);
      if (hide.every((h) => next[h])) onDone?.(miss);
    } else {
      setWrong({ slot, name });
      setMiss((m) => m + 1);
    }
  };
  const boxes = d.classes.map((c) => (hide.includes(c.id) && !filled[c.id] ? { ...c, name: `?  slot ${slotNo(c.id)}` } : c));
  const tone: Record<string, UmlTone | undefined> = {};
  for (const h of hide) tone[h] = filled[h] ? 'ok' : wrong?.slot === h ? 'bad' : 'warn';
  const reset = () => {
    setFilled({});
    setWrong(null);
    setMiss(0);
    setPick(null);
  };

  return (
    <div className="rounded-xl border border-line bg-surface">
      <div className="border-b border-line px-3 py-2 text-[13px] leading-snug">
        <Rich text={prompt} />
      </div>
      <div style={{ height }}>
        <UmlCanvas boxes={boxes} links={d.rels.map((r) => ({ ...r }))} nodeTone={tone} compact onSelect={(id) => id && pick && tryFill(id, pick)} />
      </div>
      <div className="space-y-2 border-t border-line p-3">
        <div className="flex flex-wrap gap-2">
          {hide.map((h) => (
            <div
              key={h}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(h);
              }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                tryFill(h, e.dataTransfer.getData('text/plain'));
              }}
              onClick={() => pick && tryFill(h, pick)}
              className={cn(
                'flex min-w-[170px] items-center gap-2 rounded-lg border-2 border-dashed px-3 py-1.5 font-mono text-[12px] transition',
                filled[h] ? 'border-ok/60 bg-ok/[0.06] text-ok' : over === h || pick ? 'border-accent/70 bg-accent/[0.05]' : 'border-line text-faint',
              )}
            >
              <span className="text-[10.5px] text-faint">slot {slotNo(h)}</span>
              {filled[h] ? <b>{real[h]}</b> : <span>drop a name here</span>}
            </div>
          ))}
        </div>
        {!done && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((c) => (
              <button
                key={c}
                draggable
                onDragStart={(e) => e.dataTransfer.setData('text/plain', c)}
                onClick={() => setPick(pick === c ? null : c)}
                className={cn('cursor-grab rounded-md border px-2.5 py-1 font-mono text-[12px] transition active:cursor-grabbing', pick === c ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-paper hover:border-accent/50')}
              >
                {c}
              </button>
            ))}
            <span className="self-center text-[11px] text-faint">Drag a name onto a slot, or click a name and then a slot or a “?” box.</span>
          </div>
        )}
        {wrong && !done && (
          <p className="flex items-start gap-1.5 text-[12.5px] leading-snug text-bad">
            <XCircle size={14} className="mt-0.5 shrink-0" /> <span><b className="font-mono">{wrong.name}</b> does not belong in slot {slotNo(wrong.slot)}. Look at its stereotype, its methods and its arrows.</span>
          </p>
        )}
        {done && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-ok/40 bg-ok/[0.05] px-3 py-2">
            <p className="text-[12.5px] leading-snug">
              <b className="text-ok">{miss === 0 ? 'Perfect. ' : `Done with ${miss} wrong ${miss === 1 ? 'try' : 'tries'}. `}</b>
              <Rich text={why} />
            </p>
            <Button size="sm" variant="ghost" onClick={reset}>
              <RotateCcw size={12} /> again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
