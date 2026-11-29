import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import type { StateMachine } from '../types';

const W = 640;
const H = 330;
const NW = 118;
const NH = 34;

/** Drive a state machine event by event; invalid events are rejected with the reason. */
export function StateMachinePlayer({ m, onExplored }: { m: StateMachine; onExplored?: () => void }) {
  const [cur, setCur] = useState(m.initial);
  const [hist, setHist] = useState<{ from: string; event: string; to?: string; why?: string }[]>([]);
  const pos = useMemo(() => {
    const n = m.states.length;
    return Object.fromEntries(
      m.states.map((s, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        return [s.id, { x: W / 2 + (W / 2 - NW / 2 - 14) * Math.cos(a), y: H / 2 + (H / 2 - NH / 2 - 14) * Math.sin(a) }];
      }),
    );
  }, [m]);
  const edges = useMemo(() => {
    const g = new Map<string, { from: string; to: string; events: string[] }>();
    for (const t of m.transitions) {
      const k = `${t.from}>${t.to}`;
      if (!g.has(k)) g.set(k, { from: t.from, to: t.to, events: [] });
      g.get(k)!.events.push(t.event);
    }
    return [...g.values()];
  }, [m]);
  const last = hist[hist.length - 1];
  const state = m.states.find((s) => s.id === cur)!;
  const label = (id: string) => m.states.find((s) => s.id === id)?.label ?? id;

  const fire = (event: string) => {
    const t = m.transitions.find((x) => x.from === cur && x.event === event);
    if (!t) {
      const why = m.rejects?.find((r) => r.state === cur && r.event === event)?.why ?? `No transition for **${event}** in state **${label(cur)}**: the event is ignored or rejected, never silently applied.`;
      setHist((h) => [...h, { from: cur, event, why }]);
      return;
    }
    setCur(t.to);
    const next = [...hist, { from: cur, event, to: t.to, why: t.note }];
    setHist(next);
    if (m.states.find((s) => s.id === t.to)?.terminal || next.filter((x) => x.to).length >= 4) onExplored?.();
  };

  const clip = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const k = Math.min((NW / 2 + 4) / Math.max(1e-6, Math.abs(dx)), (NH / 2 + 4) / Math.max(1e-6, Math.abs(dy)));
    return { x: from.x + dx * k, y: from.y + dy * k };
  };

  return (
    <div className="rounded-xl border border-line bg-paper p-3">
      <p className="text-[12.5px] leading-relaxed text-muted">
        <Rich text={m.context} />
      </p>
      <div className="mt-2 grid gap-3 lg:grid-cols-[1fr_300px]">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-lg border border-line bg-sunken/40">
          <defs>
            {['ink', 'accent'].map((t) => (
              <marker key={t} id={`sm-arr-${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" style={{ fill: `rgb(var(--c-${t}))` }} />
              </marker>
            ))}
          </defs>
          {edges.map((e) => {
            const hot = last?.to && last.from === e.from && last.to === e.to;
            const style = { stroke: hot ? 'rgb(var(--c-accent))' : 'rgb(var(--c-ink) / 0.45)', strokeWidth: hot ? 2.2 : 1.2, fill: 'none' };
            const a = pos[e.from];
            const b = pos[e.to];
            if (e.from === e.to) {
              const top = a.y < H / 2;
              const y0 = top ? a.y - NH / 2 : a.y + NH / 2;
              const dy = top ? -30 : 30;
              return (
                <g key={`${e.from}>${e.to}`}>
                  <path d={`M ${a.x - 18} ${y0} C ${a.x - 30} ${y0 + dy}, ${a.x + 30} ${y0 + dy}, ${a.x + 18} ${y0}`} style={style} markerEnd={`url(#sm-arr-${hot ? 'accent' : 'ink'})`} />
                  <text x={a.x} y={y0 + dy + (top ? -4 : 12)} textAnchor="middle" className="font-mono" style={{ fontSize: 10, fill: hot ? 'rgb(var(--c-accent))' : 'rgb(var(--c-muted))' }}>
                    {e.events.join(' / ')}
                  </text>
                </g>
              );
            }
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const len = Math.hypot(dx, dy) || 1;
            const c = { x: (a.x + b.x) / 2 + (-dy / len) * 26, y: (a.y + b.y) / 2 + (dx / len) * 26 };
            const s = clip(a, c);
            const t = clip(b, c);
            const mid = { x: 0.25 * s.x + 0.5 * c.x + 0.25 * t.x, y: 0.25 * s.y + 0.5 * c.y + 0.25 * t.y };
            return (
              <g key={`${e.from}>${e.to}`}>
                <path d={`M ${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}`} style={style} markerEnd={`url(#sm-arr-${hot ? 'accent' : 'ink'})`} />
                <text x={mid.x} y={mid.y} textAnchor="middle" dominantBaseline="middle" className="font-mono" style={{ fontSize: 10, fill: hot ? 'rgb(var(--c-accent))' : 'rgb(var(--c-muted))', paintOrder: 'stroke', stroke: 'rgb(var(--c-paper))', strokeWidth: 3 }}>
                  {e.events.join(' / ')}
                </text>
              </g>
            );
          })}
          {m.states.map((s) => {
            const p = pos[s.id];
            const on = s.id === cur;
            return (
              <g key={s.id} style={{ transition: 'all .3s' }}>
                <rect
                  x={p.x - NW / 2}
                  y={p.y - NH / 2}
                  width={NW}
                  height={NH}
                  rx={s.terminal ? 4 : 17}
                  style={{ fill: on ? 'rgb(var(--c-accent) / 0.16)' : 'rgb(var(--c-surface))', stroke: on ? 'rgb(var(--c-accent))' : 'rgb(var(--c-ink) / 0.5)', strokeWidth: on ? 2.4 : s.terminal ? 2 : 1.2 }}
                />
                {s.id === m.initial && <circle cx={p.x - NW / 2 - 8} cy={p.y} r={4} style={{ fill: 'rgb(var(--c-ink))' }} />}
                <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" className="font-mono" style={{ fontSize: 11, fontWeight: 600, fill: on ? 'rgb(var(--c-accent))' : 'rgb(var(--c-ink))' }}>
                  {s.label}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="flex min-h-0 flex-col">
          <div className="eyebrow">
            Current: <span className="text-accent">{state.label}</span>
            {state.terminal && ' (terminal)'}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {m.events.map((e) => {
              const ok = m.transitions.some((t) => t.from === cur && t.event === e);
              return (
                <button key={e} onClick={() => fire(e)} className={cn('rounded-md border px-2 py-0.5 font-mono text-[11px] transition', ok ? 'border-accent/50 bg-surface hover:bg-accent/10' : 'border-line bg-surface text-faint hover:border-bad/50 hover:text-bad')}>
                  {e}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[10.5px] text-faint">Try the greyed events too: the rejection reason is the lesson.</p>
          <div className="mt-2 max-h-[200px] min-h-[60px] flex-1 space-y-1 overflow-y-auto">
            {[...hist].reverse().map((h, k) => (
              <div key={hist.length - k} className={cn('rounded-md border px-2 py-1 text-[11.5px] leading-snug', h.to ? 'border-line bg-surface' : 'border-bad/40 bg-bad/[0.06]')}>
                <span className="font-mono">
                  {label(h.from)} —{h.event}→ {h.to ? label(h.to) : <b className="text-bad">rejected</b>}
                </span>
                {h.why && (
                  <div className="text-muted">
                    <Rich text={h.why} />
                  </div>
                )}
              </div>
            ))}
          </div>
          <Button
            size="xs"
            variant="ghost"
            className="mt-2 self-start"
            icon={<RotateCcw size={12} />}
            onClick={() => {
              setCur(m.initial);
              setHist([]);
            }}
          >
            Reset
          </Button>
        </div>
      </div>
      <p className="mt-2 rounded-lg border border-violet/35 bg-violet/[0.05] px-3 py-1.5 text-[12px] leading-relaxed">
        <Rich text={m.insight} />
      </p>
    </div>
  );
}
