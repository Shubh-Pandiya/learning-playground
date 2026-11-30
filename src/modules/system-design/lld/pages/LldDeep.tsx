import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { Button, Tag } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import { DeepInterview } from '../../internals/deep/DeepInterview';
import { Takeaways } from '../../internals/deep/Guide';
import { REL_KINDS, type LldProblem } from '../types';
import { useLld } from '../store';
import { RelGlyph, UmlMarkers } from '../ui/Uml';
import { Section } from '../ui/Page';

const TOC = [
  ['brief', 'Brief and clarifying questions'],
  ['reqs', 'Requirements'],
  ['traps', 'Tempting mistakes'],
  ['ext', 'Interviewer extensions'],
  ['conc', 'Concurrency hotspots'],
  ['tradeoffs', 'Tradeoffs'],
  ['interview', 'SDE-3 interview'],
  ['takeaways', 'Takeaways'],
] as const;

export function LldDeep({ p }: { p: LldProblem }) {
  const grade = useLld((s) => s.grade);
  const patchProblem = useLld((s) => s.patchProblem);
  const deepDone = useLld((s) => !!s.problems[p.id]?.deepDone);
  const name = (id: string) => [...p.classes, ...p.distractors].find((c) => c.id === id)?.name ?? id;
  const go = (id: string) => document.getElementById(`lld-deep-${id}`)?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="split-pane flex h-full min-h-0">
      <UmlMarkers />
      <aside className="hidden w-[210px] shrink-0 border-r border-line bg-paper p-3 md:block">
        <div className="eyebrow mb-1.5">On this page</div>
        <nav className="space-y-0.5">
          {TOC.map(([id, label], k) => (
            <button key={id} onClick={() => go(id)} className="block w-full rounded px-1.5 py-1 text-left font-mono text-[11.5px] text-muted hover:bg-ink/5 hover:text-ink">
              <span className="mr-1 text-faint">{k + 1}.</span>
              {label}
            </button>
          ))}
        </nav>
        <div className="mt-4 rounded-lg border border-line bg-surface p-2.5 text-[11.5px] leading-snug text-muted">
          <b className="text-ink">Tests:</b> <Rich text={p.tests} />
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-4xl space-y-8 px-6 py-6">
          <Section id="lld-deep-brief" title="1. Brief and clarifying questions" sub="What the interviewer says, and what a senior asks before drawing anything">
            <div className="grid gap-3 md:grid-cols-2">
              <ul className="space-y-1.5 rounded-xl border border-line bg-surface p-3 text-[12.5px] leading-snug">
                {p.brief.map((b, k) => (
                  <li key={k} className="flex gap-1.5">
                    <span className="text-faint">•</span>
                    <Rich text={b} />
                  </li>
                ))}
              </ul>
              <ul className="space-y-1.5 rounded-xl border border-accent/30 bg-accent/[0.04] p-3 text-[12.5px] leading-snug">
                {p.clarify.map((b, k) => (
                  <li key={k} className="flex gap-1.5">
                    <span className="font-mono text-accent">?</span>
                    <Rich text={b} />
                  </li>
                ))}
              </ul>
            </div>
          </Section>

          <Section id="lld-deep-reqs" title="2. Requirements and the classes that satisfy them">
            <div className="space-y-1.5">
              {p.requirements.map((r) => (
                <div key={r.id} className="rounded-lg border border-line bg-surface px-3 py-2">
                  <p className="text-[12.5px] font-medium">
                    <Rich text={r.text} />
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {r.needs.map((id) => (
                      <Tag key={id} size="sm" tone="info">
                        {name(id)}
                      </Tag>
                    ))}
                    {r.rels?.map((k) => (
                      <Tag key={k} size="sm" tone="neutral">
                        {k.split('>').map(name).join(' → ')}
                      </Tag>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="lld-deep-traps" title="3. Tempting mistakes" sub="Classes and arrows that look reasonable and are not">
            <div className="grid gap-2 md:grid-cols-2">
              {p.distractors.map((d) => (
                <div key={d.id} className="rounded-xl border border-bad/35 bg-bad/[0.04] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-[12.5px] font-semibold text-bad">
                    <ShieldAlert size={14} /> {d.name}
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed">
                    <Rich text={d.wrong} />
                  </p>
                  {d.instead && (
                    <p className="mt-1 text-[12px] leading-relaxed text-muted">
                      <b className="text-ok">Instead: </b>
                      <Rich text={d.instead} />
                    </p>
                  )}
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {d.hurts.map((h) => (
                      <Tag key={h} size="sm" tone="bad">
                        hurts {h}
                      </Tag>
                    ))}
                  </div>
                </div>
              ))}
              {p.wrongRels.map((w, k) => (
                <div key={k} className="rounded-xl border border-bad/35 bg-surface p-3">
                  <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold">
                    {name(w.from)}
                    {w.kind ? <RelGlyph kind={w.kind} w={40} tone="bad" /> : <span className="text-bad">→</span>}
                    {name(w.to)}
                    <span className="text-[10.5px] font-normal text-faint">{w.kind ? REL_KINDS.find((x) => x.k === w.kind)!.label.toLowerCase() : 'any arrow'}</span>
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted">
                    <Rich text={w.why} />
                  </p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="lld-deep-ext" title="4. Interviewer extensions" sub="“Now add…”: which part of your design absorbs the change? Answers feed spaced review.">
            <div className="grid gap-3 md:grid-cols-2">
              {p.extensions.map((q) => (
                <QuizCard key={q.id} item={q} onGraded={(g) => grade(q.id, g)} />
              ))}
            </div>
          </Section>

          <Section id="lld-deep-conc" title="5. Concurrency hotspots" sub="Where two threads collide, and how the design stays correct">
            <div className="space-y-2">
              {p.concurrency.map((c, k) => (
                <div key={k} className="grid gap-2 rounded-xl border border-line bg-surface p-3 md:grid-cols-[180px_1fr_1fr]">
                  <div className="font-mono text-[12px] font-semibold">
                    <Rich text={c.where} />
                  </div>
                  <p className="text-[12px] leading-relaxed">
                    <b className="text-bad">Race: </b>
                    <Rich text={c.race} />
                  </p>
                  <p className="text-[12px] leading-relaxed">
                    <b className="text-ok">Fix: </b>
                    <Rich text={c.fix} />
                  </p>
                </div>
              ))}
            </div>
          </Section>

          <Section id="lld-deep-tradeoffs" title="6. Tradeoffs">
            <div className="overflow-hidden rounded-xl border border-line">
              <table className="w-full text-left text-[12px] leading-snug">
                <thead className="bg-sunken/70 font-mono text-[11px] text-faint">
                  <tr>
                    <th className="px-3 py-1.5">Decision</th>
                    <th className="px-3 py-1.5">Options</th>
                    <th className="px-3 py-1.5">Pick and why</th>
                  </tr>
                </thead>
                <tbody>
                  {p.tradeoffs.map((t, k) => (
                    <tr key={k} className="border-t border-line bg-surface align-top">
                      <td className="px-3 py-2 font-medium">
                        <Rich text={t.decision} />
                      </td>
                      <td className="px-3 py-2 text-muted">
                        <Rich text={t.options} />
                      </td>
                      <td className="px-3 py-2">
                        <Rich text={t.pick} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section id="lld-deep-interview" title="7. SDE-3 interview" sub="Answer out loud first, then reveal the model answer and the follow-up probes">
            <DeepInterview d={p} />
          </Section>

          <Section id="lld-deep-takeaways" title="8. Takeaways">
            <Takeaways items={p.takeaways} />
            <div className="mt-4 flex items-center gap-3">
              {deepDone ? (
                <span className="flex items-center gap-1.5 text-[12.5px] text-ok">
                  <CheckCircle2 size={15} /> Deep dive complete
                </span>
              ) : (
                <Button variant="primary" icon={<CheckCircle2 size={14} />} onClick={() => patchProblem(p.id, { deepDone: true })}>
                  I can defend this design
                </Button>
              )}
            </div>
          </Section>
        </div>
      </main>
    </div>
  );
}
