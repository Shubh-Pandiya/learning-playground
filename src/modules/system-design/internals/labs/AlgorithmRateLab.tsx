import { useEffect, useState } from 'react';
import { Button } from '@/shared/ui';
import { advanceRate, boundaryRate, burstRate, newRateState, requestRate, windowEstimate, type RateAlgorithm, type RateConfig } from './rateLimitModel';

export default function AlgorithmRateLab({ algorithm }: { algorithm: RateAlgorithm }) {
  const [config, setConfig] = useState<RateConfig>({ capacity: 8, rate: 2, window: 2 });
  const [state, setState] = useState(() => newRateState(config));
  const [playing, setPlaying] = useState(false);
  const [steady, setSteady] = useState(false);
  const [load, setLoad] = useState(4);
  const [zoom, setZoom] = useState(false);
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => { setReduced(media.matches); if (media.matches) setPlaying(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);

  const step = () => setState((s) => {
    const to = s.now + 0.25;
    if (steady) {
      // Integer arrival slots keep stepping/playback independent of wall-clock scheduling.
      const start = Math.floor(s.now * load + 1e-8) + 1;
      const end = Math.floor(to * load + 1e-8);
      for (let slot = start; slot <= end; slot++) s = requestRate(s, algorithm, config, slot / load);
    }
    return advanceRate(s, algorithm, config, to);
  });
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(step, 250);
    return () => window.clearInterval(timer);
    // step closes over the current controls; only virtual time affects decisions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, steady, load, algorithm, config]);

  const reset = () => { setPlaying(false); setZoom(false); setState(newRateState(config)); };
  const configure = (key: keyof RateConfig, value: number) => {
    const next = { ...config, [key]: value };
    setConfig(next); setState(newRateState(next)); setPlaying(false); setZoom(false);
  };
  const value = algorithm === 'token' ? state.level : algorithm === 'leaky' ? state.queue.length
    : algorithm === 'log' ? state.log.length : algorithm === 'counter' ? windowEstimate(state, config) : state.count;
  const label = algorithm === 'token' ? 'Tokens available' : algorithm === 'leaky' ? 'Queue occupancy'
    : algorithm === 'counter' ? 'Estimated rolling count' : algorithm === 'log' ? 'Exact rolling count' : 'Current window count';
  const isBucket = algorithm === 'token' || algorithm === 'leaky';
  const span = zoom ? 0.1 : config.window * 2;
  const origin = Math.max(0, state.now - span * (zoom ? 0.7 : 1));
  const recent = state.events.filter((e) => e.at >= origin);
  const groups = new Map<string, { at: number; allowed: boolean; count: number }>();
  for (const e of recent) {
    const key = `${e.at}:${e.allowed}`;
    const group = groups.get(key);
    groups.set(key, { ...e, count: (group?.count ?? 0) + 1 });
  }
  const x = (t: number) => 20 + (t - origin) / span * 560;
  const boundaries = Array.from({ length: 4 }, (_, i) => (Math.floor(origin / config.window) + i) * config.window).filter((t) => t >= origin && t <= origin + span);
  return (
    <div className="space-y-4 rounded-xl border border-accent/40 bg-surface p-3 sm:p-4" aria-label="Interactive rate limiter">
      <div>
        <h3 className="font-mono font-semibold">Virtual-time request lab</h3>
        <p className="mt-1 text-xs text-muted">Paused on entry. Step advances exactly 0.25 s; play uses the same deterministic steps. Changing quota controls resets the experiment.</p>
        {reduced && <p className="mt-1 text-xs text-muted">Reduced motion: no animated transitions. Playback is optional; Step gives the same result.</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {([
          ['capacity', isBucket ? 'Bucket / queue capacity' : 'Quota per window', 1, 20, 1],
          ...(isBucket ? [['rate', algorithm === 'token' ? 'Refill tokens / second' : 'Drain requests / second', 1, 10, 1]] : [['window', 'Window seconds', 1, 10, 1]]),
        ] as [keyof RateConfig, string, number, number, number][]).map(([key, title, min, max, increment]) => (
          <label key={key} className="block text-xs">
            {title}: <b>{config[key]}</b>
            <input className="mt-2 block w-full accent-accent" type="range" min={min} max={max} step={increment} value={config[key]} onChange={(e) => configure(key, Number(e.target.value))} />
          </label>
        ))}
        <label className="text-xs">Steady arrivals / second: <b>{load}</b>
          <input className="mt-2 block w-full accent-accent" type="range" min="1" max="20" value={load} onChange={(e) => setLoad(Number(e.target.value))} />
        </label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={steady} onChange={(e) => setSteady(e.target.checked)} /> Send steady traffic while stepping / playing</label>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => setState((s) => requestRate(s, algorithm, config))}>Fire 1 request</Button>
        <Button size="sm" onClick={() => setState((s) => burstRate(s, algorithm, config))}>Burst {config.capacity}</Button>
        <Button size="sm" onClick={step}>Step +0.25 s</Button>
        <Button size="sm" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</Button>
        <Button size="sm" onClick={reset}>Reset</Button>
        <Button size="sm" onClick={() => { setPlaying(false); setZoom(true); setState(boundaryRate(algorithm, config)); }}>Boundary burst</Button>
      </div>
      <p className="text-xs text-muted">Boundary replay resets, sends one full quota 0.01 s before a window edge and another 0.01 s after it. Fixed window admits both; exact sliding log does not.</p>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={zoom} onChange={(e) => setZoom(e.target.checked)} /> Zoom timeline to 0.1 s around now</label>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4" role="status" aria-live={playing ? 'off' : 'polite'} aria-atomic="true">
        {[['Virtual time', `${state.now.toFixed(2)} s`], ['Allowed / admitted', state.allowed], ['Rejected (429)', state.rejected], ['Forwarded', state.forwarded]].map(([name, v]) => (
          <div className="rounded-lg border border-line p-2" key={name}><span className="block text-muted">{name}</span><strong className="font-mono text-lg">{v}</strong></div>
        ))}
      </div>
      <div>
        <p className="mb-1 text-sm">{label}: <strong>{value.toFixed(2)} / {config.capacity}</strong></p>
        <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={config.capacity} aria-valuenow={Math.min(config.capacity, value)} className={`overflow-hidden border border-line bg-sunken ${isBucket ? 'mx-auto flex h-28 w-36 items-end rounded-b-3xl' : 'h-5 rounded'}`}>
          <div className={`bg-accent ${reduced ? '' : 'transition-all duration-200 motion-reduce:transition-none'}`} style={isBucket ? { height: `${value / config.capacity * 100}%`, width: '100%' } : { width: `${value / config.capacity * 100}%`, height: '100%' }} />
        </div>
        {algorithm === 'counter' && <p className="mt-2 text-xs text-muted">{state.previous} previous x {(1 - (state.now % config.window) / config.window).toFixed(3)} overlap + {state.count} current = {value.toFixed(3)}. Candidate must fit including its cost of 1.</p>}
        {algorithm === 'leaky' && <p className="mt-2 text-xs text-muted">Pending release times: {state.queue.length ? state.queue.map((t) => `${t.toFixed(2)}s`).join(', ') : 'empty'}. Output spacing: {(1 / config.rate).toFixed(2)}s.</p>}
      </div>
      <svg viewBox="0 0 600 130" className="w-full" role="img" aria-label="Request timeline: circles are allowed; crosses are rejected. Dashed lines mark window boundaries.">
        <rect x="10" y="12" width="580" height="100" rx="8" fill="rgb(var(--c-sunken))" />
        {boundaries.map((t) => <g key={t}><line x1={x(t)} x2={x(t)} y1="14" y2="100" stroke="rgb(var(--c-muted))" strokeDasharray="4 4" /><text x={x(t) + 3} y="25" fontSize="11" fill="currentColor">{t.toFixed(1)}s</text></g>)}
        {[...groups.values()].map((e, i) => <g key={i} transform={`translate(${x(e.at)} ${e.allowed ? 52 : 88})`} fill={e.allowed ? 'rgb(var(--c-ok))' : 'rgb(var(--c-bad))'}>
          {e.allowed ? <circle r="6" /> : <path d="M-5-5L5 5M-5 5L5-5" fill="none" stroke="rgb(var(--c-bad))" strokeWidth="2" />}
          <text x="10" y="4" fontSize="12" fill="currentColor">{e.count}{e.allowed ? 'A' : 'R'}</text>
        </g>)}
        <text x="15" y="126" fontSize="11" fill="currentColor">A = allowed (circle) / R = rejected (cross); time flows left to right</text>
      </svg>
      <details className="text-xs">
        <summary className="cursor-pointer">Request decisions as text (last 200 retained)</summary>
        <div className="mt-2 max-h-40 overflow-auto">
          {state.events.length === 0 ? <p>No requests yet.</p> : <ol className="list-inside list-decimal">{state.events.map((e, i) => <li key={i}>{e.at.toFixed(2)}s: {e.allowed ? e.release === undefined ? 'Allowed and forwarded' : `Admitted; release at ${e.release.toFixed(2)}s` : 'Rejected: 429'}</li>)}</ol>}
        </div>
      </details>
      <p className="text-xs text-muted">State persists only within this experiment. Lesson completion and study answers are saved with the study path. This is a single-authority model, not a Redis/network emulator.</p>
    </div>
  );
}
