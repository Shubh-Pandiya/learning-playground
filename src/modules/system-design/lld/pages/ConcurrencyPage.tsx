import { useState } from 'react';
import { ChevronDown, Lightbulb } from 'lucide-react';
import { cn } from '@/shared/cn';
import { CodeBlock } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { CONCURRENCY, MACHINES } from '../data/concurrency';
import { useLld } from '../store';
import { RaceLab } from '../labs/RaceLab';
import { StateMachinePlayer } from '../labs/StateMachinePlayer';
import { LldPage, Section } from '../ui/Page';

export function ConcurrencyPage() {
  const mark = useLld((s) => s.mark);
  const done = useLld((s) => s.done);
  const [open, setOpen] = useState<string | null>(CONCURRENCY[0]?.id ?? null);
  const [mi, setMi] = useState(0);
  const m = MACHINES[mi];
  return (
    <LldPage
      eyebrow="LLD foundations · 4 of 4"
      title="Concurrency and state: where LLD answers break"
      intro="Most LLD rounds end with “what if two requests hit this at once?” or “what states can a booking be in?”. Step through the races here until the fix feels obvious, then drive the state machines and try the illegal events."
    >
      <Section title="Race and deadlock lab" sub="Step through two threads interleaving. Compare the broken version with each fix and its cost.">
        <RaceLab onFixed={() => !done['lab:race'] && mark('lab:race')} />
      </Section>

      {MACHINES.length > 0 && (
        <Section className="mt-8" title="State machines" sub="Model lifecycles explicitly: legal transitions, rejected events, terminal states. An enum plus a transition table beats scattered boolean flags.">
          <div className="mb-2 flex flex-wrap gap-1">
            {MACHINES.map((x, i) => (
              <button key={x.id} onClick={() => setMi(i)} className={cn('rounded-md border px-2 py-1 font-mono text-[11.5px]', i === mi ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink')}>
                {x.title}
                {done[`sm:${x.id}`] && <span className="ml-1 text-ok">✓</span>}
              </button>
            ))}
          </div>
          {m && <StateMachinePlayer key={m.id} m={m} onExplored={() => !done[`sm:${m.id}`] && mark(`sm:${m.id}`)} />}
        </Section>
      )}

      <Section className="mt-8" title="Concepts you will be probed on" sub="Read the code; you will never be asked to write it here.">
        <div className="space-y-2">
          {CONCURRENCY.map((t) => {
            const on = open === t.id;
            return (
              <div key={t.id} className={cn('rounded-xl border bg-surface', on ? 'border-accent/40' : 'border-line')}>
                <button onClick={() => setOpen(on ? null : t.id)} className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[13px] font-semibold"><Rich text={t.title} /></span>
                    <span className="block text-[12px] leading-snug text-muted"><Rich text={t.hook} /></span>
                  </span>
                  <ChevronDown size={15} className={cn('mt-1 shrink-0 text-faint transition-transform', on && 'rotate-180')} />
                </button>
                {on && (
                  <div className="grid gap-3 border-t border-line px-3.5 py-3 lg:grid-cols-[1fr_420px]">
                    <div className="space-y-2 text-[12.5px] leading-relaxed">
                      {t.body.map((b, k) => <p key={k}><Rich text={b} /></p>)}
                      {t.bullets && <ul className="space-y-1 text-muted">{t.bullets.map((b, k) => <li key={k}>• <Rich text={b} /></li>)}</ul>}
                    </div>
                    <div className="space-y-2">
                      {t.code && <CodeBlock code={t.code} language="java" showLineNumbers={false} className="text-[11.5px]" />}
                      <div className="flex gap-2 rounded-lg border border-violet/35 bg-violet/[0.05] px-3 py-2 text-[12px] leading-relaxed">
                        <Lightbulb size={14} className="mt-0.5 shrink-0 text-violet" />
                        <span><Rich text={t.insight} /></span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Section>
    </LldPage>
  );
}
