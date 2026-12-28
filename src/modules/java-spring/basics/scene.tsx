import { useLayoutEffect, useRef, useState, useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Box, Scene } from './types';

const toneClass: Record<NonNullable<Box['tone']> | 'plain', string> = {
  plain: 'border-line bg-surface text-ink',
  new: 'border-ok bg-ok/10 text-ink',
  active: 'border-accent bg-accent/10 text-accent ring-2 ring-accent/30',
  gone: 'border-dashed border-bad/60 bg-bad/5 text-muted line-through',
  muted: 'border-line/70 bg-sunken text-muted',
};

const toneLabel: Partial<Record<NonNullable<Box['tone']>, string>> = { new: 'new', active: 'now', gone: 'gone' };

interface Arrow { key: string; d: string }

/** Draws the zones of one scene and the arrows between boxes, measured from the real layout. */
export function SceneView({ scene }: { scene: Scene }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [arrows, setArrows] = useState<Arrow[]>([]);
  const reduced = useReducedMotion();
  const marker = useId().replace(/:/g, '');

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const base = el.getBoundingClientRect();
      const rect = (id: string) => el.querySelector(`[data-box="${CSS.escape(id)}"]`)?.getBoundingClientRect();
      const next: Arrow[] = [];
      for (const zone of scene.zones) for (const box of zone.boxes) {
        if (!box.to) continue;
        const a = rect(box.id);
        const b = rect(box.to);
        if (!a || !b) continue;
        const x = (v: number) => v - base.left;
        const y = (v: number) => v - base.top;
        let d: string;
        if (b.left >= a.right - 4) {
          const [x1, y1, x2, y2] = [x(a.right), y(a.top + a.height / 2), x(b.left) - 2, y(b.top + b.height / 2)];
          const c = Math.max(24, (x2 - x1) / 2);
          d = `M ${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}`;
        } else if (b.right <= a.left + 4) {
          const [x1, y1, x2, y2] = [x(a.left), y(a.top + a.height / 2), x(b.right) + 2, y(b.top + b.height / 2)];
          const c = Math.max(24, (x1 - x2) / 2);
          d = `M ${x1} ${y1} C ${x1 - c} ${y1}, ${x2 + c} ${y2}, ${x2} ${y2}`;
        } else {
          // Same column: go out of the right edge and come back.
          const down = b.top > a.top;
          const [x1, y1, x2, y2] = [x(a.right), y(a.top + a.height / 2), x(b.right) + 2, y(b.top + b.height / 2)];
          const bulge = Math.max(x1, x2) + 28;
          d = `M ${x1} ${y1} C ${bulge} ${y1}, ${bulge} ${y2 + (down ? 0 : 0)}, ${x2} ${y2}`;
        }
        next.push({ key: `${box.id}->${box.to}`, d });
      }
      setArrows(next);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [scene]);

  return <div tabIndex={0} role="region" aria-label="Diagram" className="overflow-x-auto rounded-xl border border-line bg-sunken bg-grid">
    <div ref={wrap} className="relative grid min-w-[520px] gap-x-10 gap-y-4 p-4 pr-10"
      style={{ gridTemplateColumns: `repeat(${scene.zones.length}, minmax(0, 1fr))` }}
      role="img" aria-label={`${scene.title}. ${scene.zones.map((z) => `${z.label}: ${z.boxes.map((b) => b.text + (b.to ? ` points to ${b.to}` : '')).join(', ')}`).join('. ')}`}>
      {scene.zones.map((zone) => <div key={zone.label} className="flex flex-col gap-2 rounded-lg border border-line/70 bg-surface/60 p-2">
        <p className="eyebrow text-center">{zone.label}</p>
        {zone.boxes.map((box) => <motion.div key={`${box.id}:${box.text}:${box.tone ?? ''}`} data-box={box.id}
          initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}
          className={`relative rounded-md border px-2.5 py-2 font-mono text-xs leading-snug ${toneClass[box.tone ?? 'plain']}`}>
          {box.text}
          {box.tone && toneLabel[box.tone] && <span className={`absolute -right-1.5 -top-2 rounded px-1 text-[9px] font-sans uppercase tracking-wide no-underline ${box.tone === 'new' ? 'bg-ok text-paper' : box.tone === 'gone' ? 'bg-bad text-paper' : 'bg-accent text-paper'}`}>{toneLabel[box.tone]}</span>}
        </motion.div>)}
      </div>)}
      <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
        <defs><marker id={marker} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="rgb(var(--c-accent))" />
        </marker></defs>
        {arrows.map((arrow) => <motion.path key={`${scene.title}:${arrow.key}`} d={arrow.d} fill="none" stroke="rgb(var(--c-accent))" strokeWidth="1.8"
          markerEnd={`url(#${marker})`} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: 'easeOut' }} />)}
      </svg>
    </div>
  </div>;
}
