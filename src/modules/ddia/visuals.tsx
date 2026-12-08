import { useEffect, useState } from 'react';
import { ArrowDown, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { Button } from '@/shared/ui';
import { experiment, LABS, type Controls, type Frame } from './experiments';
import type { LabKind, Lesson } from './types';

function Nodes({ frame }: { frame: Frame }) {
  return <div className="grid gap-3 sm:grid-cols-2">{frame.nodes.map((n) => <div key={n.label} className={`min-w-0 rounded-xl border p-4 ${n.tone === 'warn' ? 'border-warn/50 bg-warn/5' : n.tone === 'ok' ? 'border-ok/40 bg-ok/5' : 'border-accent/30 bg-accent/5'}`}>
    <p className="text-xs text-muted">{n.label}</p><p className="mt-1 break-words font-mono text-lg font-semibold">{n.value}</p>
  </div>)}</div>;
}
function Player({ frames, label }: { frames: Frame[]; label: string }) {
  const [step, setStep] = useState(0), [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPlaying(false); return; }
    const timer = window.setInterval(() => setStep((s) => {
      if (s >= frames.length - 1) { setPlaying(false); return s; }
      return s + 1;
    }), 2200);
    return () => window.clearInterval(timer);
  }, [playing, frames.length]);
  const current = frames[step];
  return <div className="space-y-4 rounded-xl border border-line bg-paper p-4" aria-label={label}>
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="eyebrow">Step {step + 1} / {frames.length}</p><div className="flex flex-wrap gap-2">
      <Button size="sm" onClick={() => { setStep(0); setPlaying(false); }} icon={<RotateCcw size={14} />}>Reset</Button>
      <Button size="sm" onClick={() => { if (step === frames.length - 1) setStep(0); setPlaying(!playing); }} icon={playing ? <Pause size={14} /> : <Play size={14} />}>{playing ? 'Pause' : 'Play'}</Button>
      <Button size="sm" disabled={step === frames.length - 1} onClick={() => { setPlaying(false); setStep((s) => s + 1); }} icon={<SkipForward size={14} />}>Next</Button>
    </div></div>
    <div role="status" aria-live="polite" className="space-y-3"><h3 className="font-mono font-semibold">{current.title}</h3><Nodes frame={current} /><p className="text-sm leading-relaxed text-muted">{current.detail}</p></div>
    <div className="flex gap-1">{frames.map((f, i) => <button key={i} aria-label={`Step ${i + 1}: ${f.title}`} aria-current={i === step ? 'step' : undefined} onClick={() => { setPlaying(false); setStep(i); }} className={`h-3 min-w-0 flex-1 rounded-full ${i === step ? 'bg-accent' : 'bg-line hover:bg-accent/40'}`} />)}</div>
  </div>;
}
export function Architecture({ diagram }: { diagram: Lesson['diagram'] }) {
  return <figure className="space-y-3">
    <div className="grid items-start gap-3 md:grid-cols-2">
      <div className="rounded-xl border border-line bg-paper p-4">{diagram.map((d, i) => <div key={d.label}>
        {i > 0 && <ArrowDown className="mx-auto my-2 text-accent" size={18} aria-hidden />}
        <div className="rounded-lg border border-accent/30 bg-accent/5 p-3 font-mono text-sm"><span className="mr-2 text-faint">{i + 1}.</span>{d.label}</div>
      </div>)}</div>
      <ol className="space-y-3 text-sm text-muted">{diagram.map((d, i) => <li key={d.label}><strong className="text-ink">{i + 1}. {d.label}</strong><p className="mt-1 leading-relaxed">{d.detail}</p></li>)}</ol>
    </div><figcaption className="text-xs text-faint">Original conceptual diagram. Follow the arrows, then reconstruct the mechanism without looking.</figcaption>
  </figure>;
}
export function Experiment({ kind }: { kind: LabKind }) {
  const config = LABS[kind];
  const [c, set] = useState<Controls>({ size: config.first.initial, delay: config.second.initial, safe: true });
  const controls = [[config.first, 'size'], [config.second, 'delay']] as const;
  return <div className="space-y-4" data-testid="ddia-experiment">
    <h3 className="font-mono font-semibold">{config.title}</h3>
    <div className="grid gap-4 sm:grid-cols-2">{controls.map(([control, key]) => <label key={key} className="text-sm">
      {control.label}: <strong>{c[key]} {control.unit}</strong>
      <input className="mt-2 block w-full accent-accent" type="range" min={control.min} max={control.max} value={c[key]} onChange={(e) => set({ ...c, [key]: Number(e.target.value) })} />
    </label>)}</div>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-accent" checked={c.safe} onChange={(e) => set({ ...c, safe: e.target.checked })} />{config.toggle}</label>
    <Player key={`${kind}:${c.size}:${c.delay}:${c.safe}`} frames={experiment(kind, c)} label={config.title} />
    <p className="text-xs text-faint">Deterministic teaching model, not a live database or cluster. Change one control at a time; each change resets the trace. Reduced motion: use Next or the step buttons.</p>
  </div>;
}
