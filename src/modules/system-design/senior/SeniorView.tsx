import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Microscope, TrendingUp, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { COMPONENTS } from '../data/components';
import { DeepInterview } from '../internals/deep/DeepInterview';
import { Capacity, DeepDive, H, P, Table, Takeaways } from '../internals/deep/Guide';
import type { Pattern } from '../types';
import { Rich } from '../ui/Rich';
import { useSenior } from './index';

const SECTIONS = [
  { id: 'framing', label: '1 · Framing' },
  { id: 'variants', label: '2 · Variants' },
  { id: 'decisions', label: '3 · Decisions' },
  { id: 'evolution', label: '4 · Scale path' },
  { id: 'failures', label: '5 · Failures' },
  { id: 'numbers', label: '6 · Numbers' },
  { id: 'pitfalls', label: '7 · Down-level traps' },
  { id: 'interview', label: '8 · Interview' },
  { id: 'takeaways', label: 'Recap' },
] as const;

const Bullets = ({ items, dot }: { items: string[]; dot: string }) => (
  <ul className="space-y-1">
    {items.map((b, i) => (
      <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed">
        <span className={cn('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', dot)} />
        <span>
          <Rich text={b} />
        </span>
      </li>
    ))}
  </ul>
);

/** The pattern's SDE-3 layer: design judgment (variants, decisions, failure reasoning, numbers, interview), not component mechanics. */
export function SeniorView({ pattern }: { pattern: Pattern }) {
  const d = useSenior(pattern.id);
  const [open, setOpen] = useState<Record<number, boolean>>({ 0: true });
  const [active, setActive] = useState<string>('framing');
  const root = useRef<HTMLDivElement>(null);
  const kinds = [...new Set(pattern.scenario.reference.nodes.map((n) => n.kind))].filter((k) => k !== 'client');

  useEffect(() => {
    const el = root.current;
    if (!el || !d) return;
    const secs = [...el.querySelectorAll<HTMLElement>('[data-sec]')];
    const io = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive((vis.target as HTMLElement).dataset.sec!);
      },
      { root: el, rootMargin: '-10% 0px -70% 0px' },
    );
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [d]);

  if (d === undefined) return <div className="p-6 font-mono text-[12px] text-faint">loading senior layer…</div>;
  if (d === null) return <div className="p-6 text-[13px] text-muted">No senior layer for this pattern yet.</div>;

  const go = (id: string) => root.current?.querySelector(`[data-sec="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const sec = (id: string) => ({ 'data-sec': id, className: 'scroll-mt-12' });
  const allOpen = d.decisions.every((_, i) => open[i]);

  return (
    <div ref={root} className="h-full overflow-y-auto">
      <nav className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-line bg-paper/95 px-4 py-1.5 backdrop-blur">
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => go(s.id)}
            className={cn('shrink-0 rounded-md px-2 py-0.5 font-mono text-[10.5px]', active === s.id ? 'bg-accent text-paper' : 'text-muted hover:bg-ink/[0.05]')}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <div className="mx-auto max-w-4xl space-y-7 px-4 py-4 pb-24">
        <div className="rounded-xl border border-violet/40 bg-violet/[0.05] p-3">
          <div className="eyebrow mb-1 text-violet">SDE-2 → SDE-3 layer</div>
          <p className="text-[13px] leading-relaxed text-ink/90">
            Learn and Build teach <i>what</i> the pattern is. This page is about <b>judgment</b>: which variant to pick and why, what fails and how you would see it, the numbers that size it, and how a senior answers the follow-ups. Component mechanics live in the guides:
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {kinds.map((k) => (
              <Link
                key={k}
                to={`/system-design/inside/${k}`}
                className="flex items-center gap-1 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10.5px] text-muted hover:border-accent hover:text-ink"
              >
                <Microscope size={10} /> {COMPONENTS[k]?.name ?? k}
              </Link>
            ))}
          </div>
        </div>

        <section {...sec('framing')}>
          <H n="1" title="Framing" sub="What a senior asks before drawing a box, and what actually decides the design" />
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded-lg border border-line bg-surface p-2.5">
              <div className="eyebrow mb-1 text-info">clarify first</div>
              <Bullets items={d.framing.clarify} dot="bg-info" />
            </div>
            <div className="rounded-lg border border-line bg-surface p-2.5">
              <div className="eyebrow mb-1 text-accent">design drivers</div>
              <Bullets items={d.framing.drivers} dot="bg-accent" />
            </div>
          </div>
        </section>

        <section {...sec('variants')}>
          <H n="2" title="Variants compared" sub="The pattern is a family: pick the member that fits the forces" />
          <Table t={d.variants} />
        </section>

        <section {...sec('decisions')}>
          <div className="flex items-end justify-between">
            <H n="3" title="The decisions that matter" sub="Open each one; the violet note is what seniors notice" />
            <button className="mb-2 shrink-0 font-mono text-[10.5px] text-accent hover:underline" onClick={() => setOpen(allOpen ? {} : Object.fromEntries(d.decisions.map((_, i) => [i, true])))}>
              {allOpen ? 'collapse all' : 'expand all'}
            </button>
          </div>
          <div className="space-y-2">
            {d.decisions.map((s, i) => (
              <DeepDive key={s.title} s={s} idx={i} prefix="3" open={!!open[i]} onToggle={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} />
            ))}
          </div>
        </section>

        <section {...sec('evolution')}>
          <H n="4" title="How it evolves with scale" sub="Each stage, and the signal that forces the next one" />
          <ol className="relative space-y-2 border-l-2 border-accent/30 pl-4">
            {d.evolution.map((e, i) => (
              <li key={i} className="relative rounded-lg border border-line bg-surface p-2.5">
                <span className="absolute -left-[23px] top-3 h-3 w-3 rounded-full border-2 border-accent bg-paper" />
                <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold">
                  <TrendingUp size={13} className="text-accent" /> {e.scale}
                </div>
                <P t={e.design} className="mt-0.5 text-[12.5px]" />
                <p className="mt-1 flex gap-1 text-[11.5px] text-muted">
                  <ArrowRight size={12} className="mt-0.5 shrink-0 text-warn" />
                  <span>
                    <span className="font-mono text-[10px] font-semibold uppercase text-warn">moves on when </span>
                    <Rich text={e.trigger} />
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </section>

        <section {...sec('failures')}>
          <H n="5" title="Failure reasoning" sub="How it breaks, how you detect it, how you fix it" />
          <div className="space-y-2">
            {d.failures.map((f) => (
              <div key={f.name} className="rounded-lg border border-line bg-surface p-2.5">
                <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-bad">
                  <AlertTriangle size={13} /> {f.name}
                </div>
                <div className="mt-1 grid gap-2 text-[12px] leading-relaxed sm:grid-cols-3">
                  {(['symptom', 'detect', 'mitigate'] as const).map((k) => (
                    <div key={k}>
                      <div className={cn('font-mono text-[10px] uppercase tracking-wider', k === 'symptom' ? 'text-faint' : k === 'detect' ? 'text-info' : 'text-ok')}>{k}</div>
                      <Rich text={f[k]} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section {...sec('numbers')}>
          <H n="6" title="Numbers & capacity math" sub="Napkin numbers, then a worked estimate (try it first)" />
          <div className="grid gap-1.5 sm:grid-cols-2">
            {d.numbers.map((n) => (
              <div key={n.label} className="flex items-baseline gap-2 rounded-md border border-line bg-surface px-2.5 py-1.5">
                <span className="min-w-0 flex-1 text-[12px] text-muted">
                  {n.label}
                  {n.note && (
                    <span className="block text-[10.5px] text-faint">
                      <Rich text={n.note} />
                    </span>
                  )}
                </span>
                <span className="shrink-0 font-mono text-[12px] font-semibold text-ink">{n.value}</span>
              </div>
            ))}
          </div>
          <div className="mt-2.5">
            <Capacity c={d.capacity} />
          </div>
        </section>

        <section {...sec('pitfalls')}>
          <H n="7" title="Down-level traps" sub="Answers that read as SDE-2, and what an SDE-3 says instead" />
          <div className="space-y-2">
            {d.pitfalls.map((p, i) => (
              <div key={i} className="grid gap-2 rounded-lg border border-line bg-surface p-2.5 text-[12.5px] leading-relaxed sm:grid-cols-2">
                <div className="flex gap-1.5">
                  <XCircle size={13} className="mt-0.5 shrink-0 text-bad" />
                  <span>
                    <Rich text={p.trap} />
                  </span>
                </div>
                <div className="border-l-2 border-ok/50 pl-2">
                  <Rich text={p.better} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section {...sec('interview')}>
          <H n="8" title="Interview at SDE-3 depth" sub="Answer out loud, reveal, then survive the follow-ups" />
          <DeepInterview d={d} />
        </section>

        <section {...sec('takeaways')}>
          <Takeaways items={d.takeaways} />
        </section>
      </div>
    </div>
  );
}
