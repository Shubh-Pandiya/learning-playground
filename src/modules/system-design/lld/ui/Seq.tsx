import { useEffect, useId, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import { CodeBlock, StepControls, useStepper } from '@/shared/ui';
import { cn } from '@/shared/cn';
import { Rich } from '../../ui/Rich';
import type { SeqDiagram } from '../types';
import { useScrollToActive } from './Code';
import './prism-java';

const HEAD = 40;
const ROW = 42;

const clip = (s: string, n = 24) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Animated UML sequence diagram. Each step draws its arrow, moves a packet along it and highlights the
 * code line that runs at that moment (dual coding: picture and code side by side).
 * `code` is one block (patterns) or a map classId → block (problems, steps pick one via `codeOf`).
 */
export function SeqView({
  d,
  code,
  codeName,
  onDone,
  className,
}: {
  d: SeqDiagram;
  code?: string | Record<string, string>;
  codeName?: (classId: string) => string;
  onDone?: () => void;
  className?: string;
}) {
  const s = useStepper(d.steps.length, { intervalMs: 1700 });
  const uid = useId().replace(/:/g, '');
  const col = useMemo(() => new Map(d.actors.map((a, i) => [a.id, i])), [d]);
  const cur = d.steps[s.step];
  const n = d.actors.length;
  const COL = n <= 3 ? 170 : n === 4 ? 145 : n === 5 ? 124 : 108;
  const W = n * COL;
  const codeRef = useRef<HTMLDivElement>(null);
  const H = HEAD + 18 + d.steps.length * ROW;
  const cx = (id: string) => ((col.get(id) ?? 0) + 0.5) * COL;
  const y = (i: number) => HEAD + 30 + i * ROW;

  useEffect(() => {
    if (s.atEnd) onDone?.();
  }, [s.atEnd, onDone]);

  const blockKey = typeof code === 'string' ? null : cur?.codeOf ?? null;
  const block = typeof code === 'string' ? code : blockKey && code ? code[blockKey] : undefined;
  useScrollToActive(codeRef, `${s.step}-${blockKey}`);
  const active = d.actors.filter((a) => cur && (a.id === cur.from || a.id === cur.to)).map((a) => a.id);

  const path = (i: number) => {
    const st = d.steps[i];
    const x1 = cx(st.from);
    const x2 = cx(st.to);
    const yy = y(i);
    if (st.from === st.to) return { d: `M${x1} ${yy - 8} h30 v16 h-26`, mid: [x1 + 6, yy - 13] as const, chars: Math.floor(COL / 6.6) };
    const dir = x2 > x1 ? 1 : -1;
    return { d: `M${x1 + dir * 4} ${yy} L${x2 - dir * 6} ${yy}`, mid: [(x1 + x2) / 2, yy - 7] as const, chars: Math.max(14, Math.floor(Math.abs(x2 - x1) / 6.6)) };
  };

  return (
    <div className={cn('rounded-xl border border-line bg-surface', className)}>
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[11.5px] font-semibold">{d.title}</span>
        <span className="font-mono text-[10.5px] text-faint">sequence diagram · step {s.step + 1}/{d.steps.length}</span>
      </div>
      <div className={cn('grid gap-0', block && 'xl:grid-cols-[auto_minmax(0,1fr)]')}>
        <div tabIndex={0} role="region" aria-label="Sequence diagram" className="overflow-x-auto p-2">
          <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="mx-auto block">
            <defs>
              <marker id={`a${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="rgb(var(--c-muted))" />
              </marker>
              <marker id={`b${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="rgb(var(--c-accent))" />
              </marker>
            </defs>
            {d.actors.map((a, i) => {
              const on = active.includes(a.id);
              return (
                <g key={a.id}>
                  <line x1={(i + 0.5) * COL} x2={(i + 0.5) * COL} y1={HEAD - 6} y2={H - 4} stroke="rgb(var(--c-line))" strokeDasharray="4 4" />
                  <rect
                    x={i * COL + 8}
                    y={4}
                    width={COL - 16}
                    height={HEAD - 12}
                    rx={6}
                    fill={on ? 'rgb(var(--c-accent) / 0.12)' : 'rgb(var(--c-sunken))'}
                    stroke={on ? 'rgb(var(--c-accent))' : 'rgb(var(--c-line))'}
                    style={{ transition: 'all .25s' }}
                  />
                  <text x={(i + 0.5) * COL} y={HEAD / 2 + 4} textAnchor="middle" className="font-mono" fontSize={11} fontWeight={600} fill="rgb(var(--c-ink))">
                    {clip(a.label, Math.floor((COL - 14) / 6.8))}
                  </text>
                </g>
              );
            })}
            {d.steps.map((st, i) => {
              if (i > s.step) return null;
              const now = i === s.step;
              const p = path(i);
              const stroke = now ? 'rgb(var(--c-accent))' : 'rgb(var(--c-muted) / 0.7)';
              return (
                <g key={i} opacity={now ? 1 : 0.55}>
                  <motion.path
                    key={now ? `n${i}-${s.step}` : `p${i}`}
                    d={p.d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={now ? 2 : 1.3}
                    strokeDasharray={st.ret ? '5 4' : undefined}
                    markerEnd={`url(#${now ? 'b' : 'a'}${uid})`}
                    initial={now ? { pathLength: 0 } : false}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.45 }}
                  />
                  <text x={p.mid[0]} y={p.mid[1]} textAnchor={st.from === st.to ? 'start' : 'middle'} className="font-mono" fontSize={11} fill={now ? 'rgb(var(--c-accent))' : 'rgb(var(--c-muted))'} fontWeight={now ? 600 : 400}>
                    {i + 1}. {clip(st.call, p.chars)}
                  </text>
                  {now && st.from !== st.to && (
                    <motion.circle key={`dot${s.step}`} r={4} cy={y(i)} fill="rgb(var(--c-accent))" initial={{ cx: cx(st.from) }} animate={{ cx: cx(st.to) }} transition={{ duration: 0.6, ease: 'easeInOut' }} />
                  )}
                </g>
              );
            })}
          </svg>
        </div>
        {block && (
          <div ref={codeRef} className="min-w-0 border-t border-line p-2 xl:border-l xl:border-t-0">
            {blockKey && <div className="mb-1 font-mono text-[10.5px] text-faint">{codeName ? codeName(blockKey) : blockKey}.java</div>}
            <CodeBlock code={block} language="java" highlightLines={cur?.line ? [cur.line] : []} className="max-h-[380px] text-[11.5px]" />
          </div>
        )}
      </div>
      <div className="border-t border-line px-3 py-2">
        <motion.p key={s.step} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mb-2 min-h-[20px] text-[13px] leading-snug">
          <span className="mr-1.5 font-mono text-[11px] text-accent">{s.step + 1}.</span>
          {cur && <Rich text={cur.say} />}
        </motion.p>
        <StepControls stepper={s} keyboard={false} />
      </div>
    </div>
  );
}
