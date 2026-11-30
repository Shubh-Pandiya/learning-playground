import { useState } from 'react';
import { ChevronDown, Flag } from 'lucide-react';
import { cn } from '@/shared/cn';
import type { Problem } from '../engine/types';

/** Renders `backtick` spans as inline code. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith('`') && part.endsWith('`') && part.length > 1 ? (
          <code key={i} className="rounded bg-sunken px-1 font-mono text-[0.9em] text-ink">
            {part.slice(1, -1)}
          </code>
        ) : (
          part
        ),
      )}
    </>
  );
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      <h3 className="eyebrow mb-2">{title}</h3>
      {children}
    </section>
  );
}

/**
 * The full problem as in an interview: statement, I/O format, examples, constraints (pattern-steering
 * ones flagged) and edge cases. Falls back to the one-line summary when a problem has no details.
 */
export function ProblemStatement({ problem, collapsible = false }: { problem: Problem; collapsible?: boolean }) {
  const d = problem.details;
  const [open, setOpen] = useState(true);
  const card = 'rounded-xl border border-line bg-surface p-4 text-ink shadow-paper';
  if (!d) return <div className={cn(card, 'text-[15px] leading-relaxed')}>{problem.statement}</div>;

  return (
    <div className={cn(card, 'space-y-5 sm:p-5')} data-testid="problem-statement">
      <div className="space-y-3 text-[15px] leading-relaxed">
        {d.description.split(/\n\s*\n/).map((para, i) => (
          <p key={i}>
            <Rich text={para} />
          </p>
        ))}
      </div>

      {collapsible && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink"
        >
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', !open && '-rotate-90')} />
          {open ? 'Hide' : 'Show'} format, examples and constraints
        </button>
      )}

      {open && (
        <>
          <div className="grid gap-4 text-sm leading-relaxed sm:grid-cols-2">
            <Section title="Input">
              <p className="text-muted">
                <Rich text={d.input} />
              </p>
            </Section>
            <Section title="Output">
              <p className="text-muted">
                <Rich text={d.output} />
              </p>
            </Section>
          </div>

          <Section title="Examples">
            <div className="space-y-3">
              {d.examples.map((e, i) => (
                <div key={i} className="rounded-lg border border-line bg-sunken/60 p-3 text-sm">
                  <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Example {i + 1}</div>
                  <div className="space-y-0.5 font-mono text-[13px]">
                    <div className="break-words">
                      <span className="text-faint">Input: </span>
                      {e.input}
                    </div>
                    <div className="break-words">
                      <span className="text-faint">Output: </span>
                      {e.output}
                    </div>
                  </div>
                  <p className="mt-2 leading-relaxed text-muted">
                    <span className="font-medium text-ink">Why: </span>
                    <Rich text={e.explanation} />
                  </p>
                </div>
              ))}
            </div>
          </Section>

          <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
            <Section title="Constraints">
              <ul className="space-y-1.5 text-sm">
                {d.constraints.map((c, i) => (
                  <li
                    key={i}
                    className={cn(
                      'rounded-md px-2.5 py-1.5',
                      c.key ? 'border-l-2 border-warn bg-warn/10' : 'border-l-2 border-transparent',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      {c.key ? (
                        <Flag className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" aria-label="read this one carefully" />
                      ) : (
                        <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-faint" />
                      )}
                      <span className="font-mono text-[13px]">
                        <Rich text={c.text} />
                      </span>
                    </div>
                    {c.note && (
                      <div className="mt-0.5 pl-[22px] text-xs text-muted">
                        <Rich text={c.note} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              {d.constraints.some((c) => c.key) && (
                <p className="mt-2 flex items-center gap-1 text-[11px] text-faint">
                  <Flag className="h-3 w-3 text-warn" /> flagged constraints are the ones that should steer your approach
                </p>
              )}
            </Section>
            <Section title="Edge cases to test">
              <ul className="ml-4 list-disc space-y-1 text-sm text-muted">
                {d.edgeCases.map((e, i) => (
                  <li key={i}>
                    <Rich text={e} />
                  </li>
                ))}
              </ul>
            </Section>
          </div>

          {d.followUp && (
            <p className="rounded-md border border-dashed border-line px-3 py-2 text-sm text-muted">
              <span className="font-medium text-ink">Follow-up: </span>
              <Rich text={d.followUp} />
            </p>
          )}
        </>
      )}
    </div>
  );
}
