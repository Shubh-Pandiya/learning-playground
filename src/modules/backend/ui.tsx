import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, Check, RotateCcw } from 'lucide-react';
import { Button, Tag, useOptionOrder } from '@/shared/ui';
import { useBackend } from './store';
import type { Figure as FigureData } from './types';
import { mixedSet, type Question } from './questions';
import { getLesson } from './curriculum';

export const words = (value: string) => value.trim() ? value.trim().split(/\s+/).length : 0;
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="min-w-0 rounded-xl border border-line bg-surface p-4 sm:p-5"><h2 className="mb-3 font-mono text-base font-semibold">{title}</h2>{children}</section>;
}
export function Page({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
    <Link to="/backend" className="text-sm text-accent underline">Backend roadmap</Link>
    <header><p className="eyebrow">Backend engineering / self-paced</p><h1 className="mt-1 font-mono text-2xl font-semibold">{title}</h1><p className="mt-2 text-sm leading-relaxed text-muted">{sub}</p></header>
    {children}
  </div>;
}
export function Figure({ data }: { data: FigureData }) {
  return <figure className="rounded-lg border border-line bg-paper p-3" aria-label="Architecture with plain-English walkthrough">
    {data.steps.map((s, i) => <div key={s.label}>{i > 0 && <ArrowDown className="mx-auto my-2 text-accent" size={18} aria-hidden />}
      <div className="grid gap-2 rounded-lg border border-accent/30 bg-accent/5 p-3 sm:grid-cols-[160px_1fr]"><strong className="font-mono text-sm text-accent">{i + 1}. {s.label}</strong><p className="text-sm leading-relaxed">{s.words}</p></div>
    </div>)}
    <figcaption className="mt-3 text-xs text-muted">Follow the flow and name each boundary. Then hide it and reconstruct the mechanism from memory.</figcaption>
  </figure>;
}
export function Draft({ id, label }: { id: string; label: string }) {
  const text = useBackend((s) => s.progress.drafts[id] ?? ''), save = useBackend((s) => s.draft);
  return <label className="block space-y-2 text-sm"><span>{label} <span className="text-xs text-muted">(device-only / {words(text)} words)</span></span>
    <textarea rows={5} value={text} onChange={(e) => save(id, e.target.value)} className="block w-full resize-y rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed focus:border-accent" placeholder="Use plain English. Include the mechanism, a failure, a trade-off and a measurable assumption." />
  </label>;
}
interface XY { x: number; y: number }
const EMPTY: XY[][] = [];
export function Sketch({ id }: { id: string }) {
  const strokes = useBackend((s) => s.progress.canvases[id] ?? EMPTY), save = useBackend((s) => s.sketch);
  const current = useRef<XY[]>([]), [live, setLive] = useState<XY[]>([]);
  const xy = (e: React.PointerEvent<SVGSVGElement>): XY => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(700, (e.clientX - r.left) / r.width * 700)), y: Math.max(0, Math.min(220, (e.clientY - r.top) / r.height * 220)) };
  };
  return <div className="space-y-2"><p className="text-sm text-muted">Sketch the request/data flow. The labeled text field below is a keyboard-friendly alternative.</p>
    <svg viewBox="0 0 700 220" role="img" aria-label="Memory sketch pad" className="w-full touch-none rounded-lg border border-line bg-paper"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); current.current = [xy(e)]; setLive([...current.current]); }}
      onPointerMove={(e) => { if (!current.current.length) return; current.current.push(xy(e)); setLive([...current.current]); }}
      onPointerUp={() => { if (current.current.length > 1) save(id, [...strokes, [...current.current]]); current.current = []; setLive([]); }}
      onPointerCancel={() => { current.current = []; setLive([]); }}>
      {[...strokes, live].map((s, i) => <polyline key={i} points={s.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" />)}
    </svg>
    <Button size="sm" icon={<RotateCcw size={14} />} onClick={() => save(id, [])}>Clear sketch</Button>
  </div>;
}
/**
 * One mixed-practice question. With `scope` the first pick is saved and scored once: revisiting
 * shows the saved pick and cannot change it. Without `scope`, `pick`/`onPick` let a page keep
 * picks for the visit, so cycling back to a question does not re-grade it.
 */
export function Quiz({ question: q, scope, pick, onPick, onAnswer }: { question: Question; scope?: string; pick?: number; onPick?: (i: number) => void; onAnswer?: (right: boolean) => void }) {
  const key = scope ? `${scope}:${q.id}` : undefined;
  const saved = useBackend((s) => key ? s.progress.picks?.[key] : undefined), record = useBackend((s) => s.mixed);
  const [local, setLocal] = useState<number>();
  const chosen = key ? saved : onPick ? pick : local;
  const order = useOptionOrder(key ?? q.id, q.options.length);
  const choose = (i: number) => {
    if (chosen !== undefined) return;
    if (!key) (onPick ?? setLocal)(i);
    record(i === q.answer, key, i); onAnswer?.(i === q.answer);
  };
  return <div className="space-y-3"><Tag>{getLesson(q.lesson)?.title}</Tag><p className="text-sm font-semibold">{q.q}</p>
    <div className="grid gap-2">{order.map((i) => <button key={i} disabled={chosen !== undefined} onClick={() => choose(i)}
      className={`rounded-lg border p-3 text-left text-sm ${chosen !== undefined && i === q.answer ? 'border-ok bg-ok/10' : chosen === i ? 'border-warn bg-warn/10' : 'border-line hover:border-accent'}`}>
      {chosen !== undefined && i === q.answer && <Check size={14} className="mr-1 inline" />}{q.options[i]}
    </button>)}</div>
    {chosen !== undefined && <p role="status" className="text-sm text-muted">{chosen === q.answer ? 'Correct. ' : 'Compare your choice. '}{q.why} {key && <span className="text-faint">Your first pick is the one that counts. </span>}<Link to={`/backend/learn/${q.lesson}`} className="text-accent underline">Revisit this mechanism</Link></p>}
  </div>;
}
export function MixedPair({ lesson, onComplete }: { lesson: string; onComplete: () => void }) {
  const set = mixedSet(lesson);
  const done = () => set.every((q) => useBackend.getState().progress.picks?.[`${lesson}:${q.id}`] !== undefined);
  return <div className="space-y-5">{set.map((q) => <Quiz key={q.id} question={q} scope={lesson} onAnswer={() => { if (done()) onComplete(); }} />)}</div>;
}
