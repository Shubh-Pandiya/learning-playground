import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, Check, Pencil, RotateCcw } from 'lucide-react';
import { Button, Tag, useOptionOrder } from '@/shared/ui';
import { useDb } from './store';
import type { Figure as FigureData } from './types';
import { QUESTIONS, type Question } from './questions';

export const words = (text: string) => text.trim() ? text.trim().split(/\s+/).length : 0;
export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-xl border border-line bg-surface p-4 sm:p-5"><h2 className="mb-3 font-mono text-base font-semibold">{title}</h2>{children}</section>;
}
export function Page({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return <div className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
    <Link to="/databases" className="text-sm text-accent underline">Databases roadmap</Link>
    <header><p className="eyebrow">Databases · SDE + DE · self-paced</p><h1 className="mt-1 font-mono text-2xl font-semibold">{title}</h1><p className="mt-2 text-sm leading-relaxed text-muted">{sub}</p></header>
    {children}
  </div>;
}
export function Figure({ data }: { data: FigureData }) {
  return <figure className="space-y-2 rounded-lg border border-line bg-paper p-3" aria-label="Architecture and plain-English walkthrough">
    {data.steps.map((step, i) => <div key={step.label}>
      {i > 0 && <ArrowDown size={16} className="mx-auto my-2 text-accent" aria-hidden />}
      <div className="grid gap-2 rounded-lg border border-accent/30 p-3 sm:grid-cols-[150px_1fr]"><strong className="font-mono text-sm text-accent">{i + 1}. {step.label}</strong><p className="text-sm leading-relaxed text-muted">{step.words}</p></div>
    </div>)}
    <figcaption className="text-xs text-faint">Follow the arrows, then hide this picture and reconstruct the flow in your own words.</figcaption>
  </figure>;
}
export function Draft({ id, label, placeholder }: { id: string; label: string; placeholder?: string }) {
  const text = useDb((s) => s.progress.drafts[id] ?? ''), draft = useDb((s) => s.draft);
  return <label className="block space-y-1 text-sm"><span>{label} <span className="text-xs text-faint">(device-only · {words(text)} words)</span></span>
    <textarea rows={5} value={text} onChange={(e) => draft(id, e.target.value)} placeholder={placeholder ?? 'Try from memory. Include the mechanism, one number, a trade-off and when you would choose differently.'} className="w-full resize-y rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed focus:border-accent" />
  </label>;
}
interface XY { x: number; y: number }
const EMPTY_STROKES: XY[][] = [];
export function Sketch({ id }: { id: string }) {
  const strokes = useDb((s) => s.progress.canvases[id] ?? EMPTY_STROKES);
  const save = useDb((s) => s.sketch);
  const current = useRef<XY[]>([]), [live, setLive] = useState<XY[]>([]);
  return <div className="space-y-2">
    <p className="flex items-center gap-2 text-sm"><Pencil size={14} /> Draw the request/data path from memory. The text box below is a keyboard-friendly alternative.</p>
    <svg viewBox="0 0 700 220" className="w-full touch-none rounded-lg border border-line bg-paper" role="img" aria-label="Freehand memory sketch pad"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const r = e.currentTarget.getBoundingClientRect(); current.current = [{ x: (e.clientX - r.left) / r.width * 700, y: (e.clientY - r.top) / r.height * 220 }]; setLive([...current.current]); }}
      onPointerMove={(e) => { if (!current.current.length) return; const r = e.currentTarget.getBoundingClientRect(); current.current.push({ x: Math.max(0, Math.min(700, (e.clientX - r.left) / r.width * 700)), y: Math.max(0, Math.min(220, (e.clientY - r.top) / r.height * 220)) }); setLive([...current.current]); }}
      onPointerUp={() => { if (current.current.length > 1) save(id, [...strokes, [...current.current]]); current.current = []; setLive([]); }}
      onPointerCancel={() => { current.current = []; setLive([]); }}>
      {[...strokes, live].map((stroke, i) => <polyline key={i} points={stroke.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="currentColor" strokeWidth="2" />)}
    </svg>
    <Button size="sm" onClick={() => save(id, [])} icon={<RotateCcw size={14} />}>Clear sketch</Button>
  </div>;
}
/**
 * One mixed-practice question. With `scope` the first pick is saved and scored once: revisiting
 * shows the saved pick and cannot change it. Without `scope`, `pick`/`onPick` let a page keep
 * picks for the visit, so cycling back to a question does not re-grade it.
 */
export function Quiz({ question, scope, pick, onPick, onAnswer }: { question: Question; scope?: string; pick?: number; onPick?: (i: number) => void; onAnswer?: (right: boolean) => void }) {
  const key = scope ? `${scope}:${question.id}` : undefined;
  const saved = useDb((s) => key ? s.progress.picks?.[key] : undefined), record = useDb((s) => s.mixed);
  const [local, setLocal] = useState<number>();
  const chosen = key ? saved : onPick ? pick : local;
  const order = useOptionOrder(key ?? question.id, question.options.length);
  const choose = (i: number) => {
    if (chosen !== undefined) return;
    if (!key) (onPick ?? setLocal)(i);
    record(i === question.answer, key, i); onAnswer?.(i === question.answer);
  };
  return <div className="space-y-3">
    <Tag>{question.track}</Tag><p className="text-sm font-semibold">{question.q}</p>
    <div className="grid gap-2">{order.map((i) => <button key={i} disabled={chosen !== undefined} onClick={() => choose(i)}
      className={`rounded-lg border p-3 text-left text-sm ${chosen !== undefined && i === question.answer ? 'border-ok bg-ok/10' : chosen === i ? 'border-warn bg-warn/10' : 'border-line hover:border-accent'}`}>
      {chosen !== undefined && i === question.answer && <Check size={14} className="mr-1 inline text-ok" />}{question.options[i]}
    </button>)}</div>
    {chosen !== undefined && <p role="status" className="text-sm leading-relaxed text-muted">{chosen === question.answer ? 'Correct. ' : 'Compare your choice. '}{question.why} {key && <span className="text-faint">Your first pick is the one that counts. </span>}<Link className="text-accent underline" to={`/databases/learn/${question.lesson}`}>Revisit the mechanism</Link></p>}
  </div>;
}
export function MixedPair({ scope, offset, onComplete }: { scope: string; offset: number; onComplete: () => void }) {
  const start = Math.floor(offset / 2) % (QUESTIONS.length / 2) * 2, set = QUESTIONS.slice(start, start + 2);
  const done = () => set.every((q) => useDb.getState().progress.picks?.[`${scope}:${q.id}`] !== undefined);
  return <div className="space-y-4">{set.map((q) => <Quiz key={q.id} question={q} scope={scope} onAnswer={() => { if (done()) onComplete(); }} />)}</div>;
}
