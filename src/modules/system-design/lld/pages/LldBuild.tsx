import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, Circle, Lightbulb, RotateCcw, Trash2, Trophy, X } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, ProgressBar, Tag } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QUALITIES, REL_KINDS, type LldClass, type LldDistractor, type LldProblem, type Quality, type RelKind } from '../types';
import { useLld, type LldCanvas } from '../store';
import { LLD_MIME, RelGlyph, UmlCanvas, relKey, type UmlTone } from '../ui/Uml';

type Rel = LldCanvas['rels'][number];
type Tone = 'ok' | 'warn' | 'bad' | 'info';
export interface Verdict {
  tone: Tone;
  title: string;
  text: string;
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);
const kindLabel = (k: RelKind) => REL_KINDS.find((r) => r.k === k)!.label.toLowerCase();

export function judgeRel(p: LldProblem, r: Rel, name: (id: string) => string): Verdict {
  const dis = p.distractors.find((d) => d.id === r.from || d.id === r.to);
  if (dis) return { tone: 'bad', title: `Built on ${dis.name}`, text: `This relationship hangs off a class that should not exist here. ${dis.wrong}` };
  const ref = p.rels.find((x) => x.from === r.from && x.to === r.to);
  if (ref) {
    if (ref.kind === r.kind) return { tone: 'ok', title: `${name(r.from)} → ${name(r.to)}: ${kindLabel(r.kind)}`, text: ref.why };
    if (ref.accept?.includes(r.kind)) return { tone: 'ok', title: `Defensible: ${kindLabel(r.kind)}`, text: `The reference uses ${kindLabel(ref.kind)}, but ${kindLabel(r.kind)} is also a reasonable reading. ${ref.why}` };
  }
  const wrong = p.wrongRels.find((w) => w.from === r.from && w.to === r.to && (!w.kind || w.kind === r.kind));
  if (wrong) return { tone: 'bad', title: `Wrong: ${name(r.from)} ${kindLabel(r.kind)} ${name(r.to)}`, text: wrong.why };
  if (ref) return { tone: 'warn', title: `Right pair, wrong kind (expected ${kindLabel(ref.kind)})`, text: ref.why };
  const rev = p.rels.find((x) => x.from === r.to && x.to === r.from);
  if (rev)
    return {
      tone: 'warn',
      title: 'Direction reversed',
      text: `The reference draws ${name(rev.from)} → ${name(rev.to)} (${kindLabel(rev.kind)}). Convention: child → parent for extends/implements, whole → part for diamonds, holder → held for references. ${rev.why}`,
    };
  return { tone: 'info', title: 'Not in the reference: extra coupling', text: `Ask whether ${name(r.from)} really needs to know ${name(r.to)}. Every arrow is a reason to recompile, retest and reason about together; keep only the ones a use case needs.` };
}

interface Metrics {
  score: number;
  classes: number;
  rels: number;
  q: Record<Quality, number>;
  met: Set<string>;
  bad: number;
  dis: number;
  solved: boolean;
}

function metricsOf(p: LldProblem, c: LldCanvas, name: (id: string) => string): Metrics {
  const placed = new Set(c.nodes.map((n) => n.id));
  const refPlaced = p.classes.filter((x) => placed.has(x.id));
  const dis = p.distractors.filter((d) => placed.has(d.id));
  const verdicts = c.rels.map((r) => ({ r, v: judgeRel(p, r, name) }));
  const okKeys = new Set(verdicts.filter((x) => x.v.tone === 'ok').map((x) => relKey(x.r.from, x.r.to)));
  const bad = verdicts.filter((x) => x.v.tone === 'bad').length;
  const okRef = p.rels.filter((r) => okKeys.has(relKey(r.from, r.to))).length;
  const score = Math.max(0, Math.min(100, Math.round(100 * (0.55 * (refPlaced.length / p.classes.length) + 0.45 * (okRef / Math.max(1, p.rels.length)))) - 10 * dis.length - 5 * bad));
  const q = {} as Record<Quality, number>;
  for (const { q: k } of QUALITIES) {
    const giving = p.classes.filter((x) => x.gives?.includes(k));
    const base = giving.length ? (100 * giving.filter((x) => placed.has(x.id)).length) / giving.length : refPlaced.length ? 100 : 0;
    q[k] = Math.max(0, Math.min(100, Math.round(base - 25 * dis.filter((d) => d.hurts.includes(k)).length)));
  }
  const met = new Set(p.requirements.filter((rq) => rq.needs.every((id) => placed.has(id)) && (rq.rels ?? []).every((k) => okKeys.has(k))).map((rq) => rq.id));
  return { score, classes: refPlaced.length, rels: okRef, q, met, bad, dis: dis.length, solved: met.size === p.requirements.length && !dis.length && !bad };
}

interface FeedItem {
  id: number;
  tone: Tone | 'neutral';
  title: string;
  text?: string;
  extra?: string;
  delta: { k: string; from: number; to: number }[];
}

export function LldBuild({ p }: { p: LldProblem }) {
  const saved = useLld((s) => s.canvases[p.id]);
  const saveCanvas = useLld((s) => s.saveCanvas);
  const patchProblem = useLld((s) => s.patchProblem);
  const [canvas, setCanvas] = useState<LldCanvas>(() => saved ?? { nodes: [], rels: [] });
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const [sel, setSel] = useState<{ t: 'node' | 'rel'; id: string } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const seq = useRef(0);

  const all = useMemo(() => new Map<string, LldClass | LldDistractor>([...p.classes, ...p.distractors].map((c) => [c.id, c])), [p]);
  const name = (id: string) => all.get(id)?.name ?? id;
  const isDis = (id: string) => p.distractors.some((d) => d.id === id);
  const m = useMemo(() => metricsOf(p, canvas, (id) => all.get(id)?.name ?? id), [p, canvas, all]);

  useEffect(() => {
    saveCanvas(p.id, canvas);
    patchProblem(p.id, { buildBest: m.score, buildSolved: m.solved });
  }, [canvas, m.score, m.solved, p.id, saveCanvas, patchProblem]);

  const commit = (next: LldCanvas, item: Omit<FeedItem, 'id' | 'delta'>) => {
    const before = metricsOf(p, canvas, name);
    const after = metricsOf(p, next, name);
    const delta = [{ k: 'score', from: before.score, to: after.score }, ...QUALITIES.map(({ q, label }) => ({ k: label.replace(/ \(.*\)/, ''), from: before.q[q], to: after.q[q] }))].filter((d) => d.from !== d.to);
    if (after.met.size !== before.met.size) delta.push({ k: 'requirements', from: before.met.size, to: after.met.size });
    setCanvas(next);
    setHint(null);
    setFeed((f) => [{ ...item, id: ++seq.current, delta }, ...f].slice(0, 40));
  };

  const addClass = (id: string, x?: number, y?: number) => {
    if (canvas.nodes.some((n) => n.id === id)) return;
    const c = all.get(id)!;
    let pos = x !== undefined && y !== undefined ? { x, y } : null;
    for (let k = 0; !pos; k++) {
      const s = { x: (k % 4) * 320, y: Math.floor(k / 4) * 240 };
      if (!canvas.nodes.some((o) => Math.abs(o.x - s.x) < 260 && Math.abs(o.y - s.y) < 180)) pos = s;
    }
    const next = { ...canvas, nodes: [...canvas.nodes, { id, ...pos }] };
    const d = isDis(id) ? (c as LldDistractor) : null;
    commit(next, d ? { tone: 'bad', title: `Added ${c.name}: wrong here`, text: d.wrong, extra: d.instead ? `Instead: ${d.instead}` : undefined } : { tone: 'ok', title: `Added ${c.name}`, text: c.why, extra: c.tradeoff ? `Tradeoff: ${c.tradeoff}` : undefined });
    setSel({ t: 'node', id });
  };
  const removeClasses = (ids: string[]) => {
    const drop = new Set(ids);
    const next = { nodes: canvas.nodes.filter((n) => !drop.has(n.id)), rels: canvas.rels.filter((r) => !drop.has(r.from) && !drop.has(r.to)) };
    commit(next, { tone: 'neutral', title: `Removed ${ids.map(name).join(', ')}`, text: ids.some(isDis) ? 'Good call: that class was hurting the design.' : undefined });
    setSel(null);
  };
  const putRel = (r: Rel, verb = 'Drew') => {
    const rels = canvas.rels.filter((x) => !((x.from === r.from && x.to === r.to) || (x.from === r.to && x.to === r.from)));
    const v = judgeRel(p, r, name);
    commit({ ...canvas, rels: [...rels, r] }, { tone: v.tone, title: `${verb} ${name(r.from)} → ${name(r.to)} (${kindLabel(r.kind)}): ${v.title}`, text: v.text });
    setSel({ t: 'rel', id: relKey(r.from, r.to) });
  };
  const removeRels = (keys: string[]) => {
    const drop = new Set(keys);
    commit({ ...canvas, rels: canvas.rels.filter((r) => !drop.has(relKey(r.from, r.to))) }, { tone: 'neutral', title: `Removed ${keys.map((k) => k.split('>').map(name).join(' → ')).join(', ')}` });
    setSel(null);
  };

  const placed = new Set(canvas.nodes.map((n) => n.id));
  const palette = useMemo(() => [...p.classes, ...p.distractors].sort((a, b) => hash(p.id + a.id) - hash(p.id + b.id)), [p]);
  const boxes = canvas.nodes.flatMap((n) => {
    const c = all.get(n.id);
    return c ? [{ ...c, x: n.x, y: n.y }] : [];
  });
  const relTone = (r: Rel): UmlTone => ({ ok: 'ok', warn: 'warn', bad: 'bad', info: 'info' } as const)[judgeRel(p, r, name).tone];
  const links = canvas.rels.map((r) => ({ ...r, tone: relTone(r) }));
  const nodeTone = Object.fromEntries(canvas.nodes.map((n) => [n.id, isDis(n.id) ? ('bad' as const) : undefined]));
  const badges = Object.fromEntries(canvas.nodes.filter((n) => isDis(n.id)).map((n) => [n.id, 'wrong']));

  const showHint = () => {
    const rq = p.requirements.find((x) => !m.met.has(x.id));
    if (!rq) return setHint(m.dis || m.bad ? 'All requirements are met; remove the red classes and arrows to finish.' : 'Everything is in place.');
    const missC = rq.needs.find((id) => !placed.has(id));
    if (missC) return setHint(`"${rq.text}" needs a class you have not placed yet. Think about which responsibility is still homeless.`);
    const missR = (rq.rels ?? []).find((k) => !canvas.rels.some((r) => relKey(r.from, r.to) === k && judgeRel(p, r, name).tone === 'ok'));
    if (missR) {
      const [a, b] = missR.split('>');
      return setHint(`"${rq.text}": connect ${name(a)} and ${name(b)}. Which arrow, and in which direction?`);
    }
  };

  const selClass = sel?.t === 'node' ? all.get(sel.id) : undefined;
  const selRel = sel?.t === 'rel' ? canvas.rels.find((r) => relKey(r.from, r.to) === sel.id) : undefined;

  return (
    <div className="split-pane flex h-full min-h-0">
      {/* palette */}
      <aside className="flex w-[210px] shrink-0 flex-col border-r border-line bg-paper">
        <div className="border-b border-line px-3 py-2">
          <div className="eyebrow">Class palette</div>
          <p className="mt-0.5 text-[11px] leading-snug text-faint">Drag onto the canvas or click. Some are traps. Connect classes by dragging between the small dots.</p>
        </div>
        <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
          {palette
            .filter((c) => !placed.has(c.id))
            .map((c) => (
              <button
                key={c.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(LLD_MIME, c.id);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                onClick={() => addClass(c.id)}
                className="w-full cursor-grab rounded-md border border-ink/25 bg-surface px-2 py-1.5 text-left font-mono shadow-sm transition hover:border-accent/60 active:cursor-grabbing"
              >
                {c.stereo !== 'class' && <div className="text-[9px] text-faint">«{c.stereo}»</div>}
                <div className={cn('text-[11.5px] font-semibold', c.stereo === 'abstract' && 'italic')}>{c.name}</div>
                {c.methods?.[0] && <div className="truncate text-[9.5px] text-faint">{c.methods[0]}</div>}
              </button>
            ))}
          {palette.every((c) => placed.has(c.id)) && <p className="px-1 text-[11px] text-faint">Palette empty.</p>}
        </div>
      </aside>

      {/* canvas */}
      <div className="split-canvas relative min-w-0 flex-1">
        <UmlCanvas
          boxes={boxes}
          links={links}
          nodeTone={nodeTone}
          badges={badges}
          interactive
          editable
          selected={sel?.t === 'node' ? sel.id : null}
          onSelect={(id) => setSel(id ? { t: 'node', id } : null)}
          onEdgeClick={(k) => setSel({ t: 'rel', id: k })}
          onMove={(id, x, y) => setCanvas((c) => ({ ...c, nodes: c.nodes.map((n) => (n.id === id ? { ...n, x, y } : n)) }))}
          onConnect={(from, to) => setPending({ from, to })}
          onDropClass={addClass}
          onDeleteNodes={removeClasses}
          onDeleteEdges={removeRels}
          fitKey={`${p.id}:${canvas.nodes.length === 0 ? 0 : 1}`}
        />
        {!canvas.nodes.length && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="max-w-sm rounded-xl border border-dashed border-line bg-surface/80 px-5 py-4 text-center text-[12.5px] leading-relaxed text-muted">
              Start from the brief's nouns. Drag a class in; it tells you what problem it solves. Then draw relationships between the dots on each box.
            </div>
          </div>
        )}
        {pending && (
          <div className="absolute left-1/2 top-3 z-20 w-[min(420px,calc(100%-1.5rem))] -translate-x-1/2 rounded-xl border border-accent/50 bg-surface p-3 shadow-lift">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[12px] font-semibold">
                {name(pending.from)} <span className="text-faint">→</span> {name(pending.to)}
              </div>
              <div className="flex gap-1">
                <Button size="xs" variant="ghost" icon={<ArrowLeftRight size={12} />} onClick={() => setPending({ from: pending.to, to: pending.from })}>
                  Swap
                </Button>
                <Button size="xs" variant="ghost" iconOnly icon={<X size={13} />} onClick={() => setPending(null)} aria-label="Cancel" />
              </div>
            </div>
            <p className="mb-2 text-[11px] text-faint">Which relationship? (from = child / whole / holder)</p>
            <div className="grid grid-cols-2 gap-1.5">
              {REL_KINDS.map((k) => (
                <button
                  key={k.k}
                  onClick={() => {
                    putRel({ ...pending, kind: k.k });
                    setPending(null);
                  }}
                  className="flex items-center gap-2 rounded-lg border border-line px-2 py-1.5 text-left transition hover:border-accent/60 hover:bg-accent/[0.05]"
                >
                  <RelGlyph kind={k.k} w={44} />
                  <span>
                    <span className="block font-mono text-[11.5px] font-semibold">{k.label}</span>
                    <span className="block text-[10px] leading-tight text-faint">{k.java}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* right panel */}
      <aside className="flex w-[340px] shrink-0 flex-col overflow-y-auto border-l border-line bg-paper">
        <div className="border-b border-line p-3">
          <div className="flex items-center justify-between">
            <div className="eyebrow">Closeness to reference</div>
            {m.solved && (
              <Tag size="sm" tone="ok">
                <Trophy size={11} className="mr-1 inline" /> solved
              </Tag>
            )}
          </div>
          <div className="mt-1 flex items-end gap-2">
            <span className={cn('font-mono text-3xl font-semibold', m.solved ? 'text-ok' : m.dis || m.bad ? 'text-bad' : '')}>{m.score}%</span>
            <span className="mb-1 font-mono text-[11px] text-faint">
              {m.classes}/{p.classes.length} classes · {m.rels}/{p.rels.length} arrows
            </span>
          </div>
          <ProgressBar value={m.score} max={100} ariaLabel="Closeness to reference" size="xs" tone={m.solved ? 'ok' : 'accent'} />
          <div className="mt-2.5 space-y-1.5">
            {QUALITIES.map(({ q, label, hint: h }) => (
              <div key={q} title={h}>
                <div className="flex justify-between font-mono text-[10.5px] text-muted">
                  <span>{label}</span>
                  <span>{m.q[q]}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-sunken">
                  <div className={cn('h-full rounded-full transition-all duration-500', m.q[q] >= 80 ? 'bg-ok' : m.q[q] >= 45 ? 'bg-warn' : 'bg-bad')} style={{ width: `${m.q[q]}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 flex gap-1.5">
            <Button size="xs" variant="secondary" icon={<Lightbulb size={12} />} onClick={showHint}>
              Hint
            </Button>
            <Button
              size="xs"
              variant="ghost"
              icon={<RotateCcw size={12} />}
              onClick={() => {
                if (canvas.nodes.length && !window.confirm('Clear the canvas?')) return;
                setCanvas({ nodes: [], rels: [] });
                setFeed([]);
                setSel(null);
              }}
            >
              Reset
            </Button>
          </div>
          {hint && <p className="mt-2 rounded-lg border border-warn/40 bg-warn/[0.07] px-2.5 py-1.5 text-[11.5px] leading-snug">{hint}</p>}
        </div>

        {(selClass || selRel) && (
          <div className="border-b border-line p-3">
            {selClass && (
              <>
                <div className="flex items-center justify-between">
                  <div className="font-mono text-[12.5px] font-semibold">{selClass.name}</div>
                  <Button size="xs" variant="ghost" iconOnly icon={<Trash2 size={12} />} onClick={() => removeClasses([selClass.id])} aria-label="Remove class" />
                </div>
                {isDis(selClass.id) ? (
                  <div className="mt-1 space-y-1.5 text-[12px] leading-relaxed">
                    <p className="text-bad">
                      <Rich text={(selClass as LldDistractor).wrong} />
                    </p>
                    {(selClass as LldDistractor).instead && (
                      <p className="text-muted">
                        <b className="text-ink">Instead: </b>
                        <Rich text={(selClass as LldDistractor).instead!} />
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="mt-1 space-y-1.5 text-[12px] leading-relaxed text-muted">
                    <p>
                      <Rich text={selClass.why} />
                    </p>
                    {selClass.tradeoff && (
                      <p>
                        <b className="text-ink">Tradeoff: </b>
                        <Rich text={selClass.tradeoff} />
                      </p>
                    )}
                  </div>
                )}
                {!!selClass.tags?.length && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {selClass.tags.map((t) => (
                      <Tag key={t} size="sm" tone={isDis(selClass.id) ? 'bad' : 'violet'}>
                        {t}
                      </Tag>
                    ))}
                  </div>
                )}
              </>
            )}
            {selRel &&
              (() => {
                const v = judgeRel(p, selRel, name);
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-mono text-[12px] font-semibold">
                        {name(selRel.from)} → {name(selRel.to)}
                      </div>
                      <div className="flex">
                        <Button size="xs" variant="ghost" iconOnly icon={<ArrowLeftRight size={12} />} onClick={() => putRel({ from: selRel.to, to: selRel.from, kind: selRel.kind }, 'Flipped')} aria-label="Flip direction" />
                        <Button size="xs" variant="ghost" iconOnly icon={<Trash2 size={12} />} onClick={() => removeRels([relKey(selRel.from, selRel.to)])} aria-label="Remove relationship" />
                      </div>
                    </div>
                    <p className={cn('mt-1 text-[12px] font-semibold', { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', info: 'text-info' }[v.tone])}>{v.title}</p>
                    <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
                      <Rich text={v.text} />
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {REL_KINDS.map((k) => (
                        <button
                          key={k.k}
                          onClick={() => k.k !== selRel.kind && putRel({ ...selRel, kind: k.k }, 'Changed to')}
                          className={cn('rounded border px-1.5 py-0.5 font-mono text-[10.5px]', k.k === selRel.kind ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:border-accent/50')}
                        >
                          {k.label}
                        </button>
                      ))}
                    </div>
                  </>
                );
              })()}
          </div>
        )}

        <div className="border-b border-line p-3">
          <div className="eyebrow mb-1.5">
            Requirements {m.met.size}/{p.requirements.length}
          </div>
          <ul className="space-y-1">
            {p.requirements.map((rq) => (
              <li key={rq.id} className={cn('flex gap-1.5 text-[12px] leading-snug', m.met.has(rq.id) ? 'text-ink' : 'text-muted')}>
                {m.met.has(rq.id) ? <CheckCircle2 size={14} className="mt-px shrink-0 text-ok" /> : <Circle size={14} className="mt-px shrink-0 text-faint" />}
                <Rich text={rq.text} />
              </li>
            ))}
          </ul>
          {m.solved && <p className="mt-2 rounded-lg border border-ok/40 bg-ok/[0.07] px-2.5 py-1.5 text-[12px] text-ok">Every requirement met with no wrong classes or arrows. Open the deep dive for the interviewer's follow-ups.</p>}
        </div>

        <div className="p-3">
          <div className="eyebrow mb-1.5">What changed</div>
          {!feed.length && <p className="text-[11.5px] text-faint">Each class or arrow you add shows what it solves, what it costs and how the meters moved.</p>}
          <div className="space-y-1.5">
            {feed.map((f) => (
              <div key={f.id} className={cn('rounded-lg border px-2.5 py-1.5', { ok: 'border-ok/35 bg-ok/[0.05]', warn: 'border-warn/40 bg-warn/[0.06]', bad: 'border-bad/40 bg-bad/[0.06]', info: 'border-info/35 bg-info/[0.05]', neutral: 'border-line bg-surface' }[f.tone])}>
                <div className={cn('text-[11.5px] font-semibold leading-snug', { ok: 'text-ok', warn: 'text-warn', bad: 'text-bad', info: 'text-info', neutral: 'text-ink' }[f.tone])}>{f.title}</div>
                {f.text && (
                  <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                    <Rich text={f.text} />
                  </p>
                )}
                {f.extra && (
                  <p className="mt-0.5 text-[11px] leading-snug text-faint">
                    <Rich text={f.extra} />
                  </p>
                )}
                {!!f.delta.length && (
                  <div className="mt-1 flex flex-wrap gap-x-2 font-mono text-[10px]">
                    {f.delta.map((d) => (
                      <span key={d.k} className={d.to > d.from ? 'text-ok' : 'text-bad'}>
                        {d.k} {d.from}→{d.to}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
