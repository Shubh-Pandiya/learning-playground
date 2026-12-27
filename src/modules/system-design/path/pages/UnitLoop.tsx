import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, ExternalLink, FlaskConical, Puzzle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, Callout, Tag } from '@/shared/ui';
import { Assemble } from '../../internals/Assemble';
import { useSd } from '../../store';
import type { QuizItem } from '../../ui/Quiz';
import { Rich } from '../../ui/Rich';
import { BASE, itemTitle, revisionPath, stepPath } from '../plan';
import { LADDER_DAYS, ROADMAP, emptyPath, isStepDone, nextStep, revisionPlan, seeded } from '../schedule';
import { isUnitId, mixedSet, useUnitView, type UnitView } from '../units';
import { DraftBox, EstimationSteps, ExplainBox, FigureCard, Flashcards, MixedQuiz, RecallCompare, SectionTitle, StepDot, useDraft } from '../ui';

const STEPS = [
  { id: 'predict', label: 'Predict', why: 'Try first. Guessing before the lesson makes the answer stick better, even when the guess is wrong.' },
  { id: 'worked', label: 'Learn', why: 'Study the solved explanation: analogy, plain words, then the terms.' },
  { id: 'figures', label: 'See it', why: 'Each picture comes with its words next to it, so you never have to match them up.' },
  { id: 'recall', label: 'Recall', why: 'Close the lesson and explain it from memory. Then compare. This is the step that builds memory.' },
  { id: 'explain', label: 'Explain why', why: 'Teach it in plain words. If you cannot explain it simply, you found a gap.' },
  { id: 'mixed', label: 'Mix', why: 'Questions from this and earlier topics, mixed. It trains choosing the right tool.' },
  { id: 'practice', label: 'Practise', why: 'Numbers, a lab, production scenarios and flashcards. Finishing schedules your first review for tomorrow.' },
] as const;
type StepId = (typeof STEPS)[number]['id'];

export function Back({ to = BASE, label = 'Study path' }: { to?: string; label?: string }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 font-mono text-[11.5px] text-faint hover:text-ink">
      <ArrowLeft size={12} /> {label}
    </Link>
  );
}

function Predict({ v, onNext }: { v: UnitView; onNext: () => void }) {
  const k = `u:${v.id}:predict`;
  const [text] = useDraft(k);
  const [shown, setShown] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-[13.5px] text-ink">
        <Rich text={v.predict} />
      </p>
      <DraftBox k={k} placeholder="Your guess. Wrong is fine; trying is what counts." rows={4} />
      {!shown ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => setShown(true)} disabled={text.trim().length < 10}>
            Compare with the answer
          </Button>
          <button className="text-[11.5px] text-faint underline" onClick={() => setShown(true)}>
            I have no idea, show me
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-sunken/40 p-3 text-[13px] leading-relaxed">
          <div className="eyebrow mb-1">The problem it solves</div>
          <p className="text-ink">
            <Rich text={v.answer.lead} />
          </p>
          {v.answer.points.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
              {v.answer.points.slice(0, 6).map((p, i) => (
                <li key={i}>
                  <Rich text={p} />
                </li>
              ))}
            </ul>
          )}
          <Button className="mt-3" size="sm" variant="primary" icon={<ArrowRight size={14} />} onClick={onNext}>
            Next: learn it
          </Button>
        </div>
      )}
    </div>
  );
}

function Worked({ v }: { v: UnitView }) {
  return (
    <div className="space-y-4 text-[13.5px] leading-relaxed">
      {v.analogy && (
        <div className="rounded-xl border border-accent/30 bg-accent/[0.05] p-3">
          <div className="eyebrow mb-1">Analogy{v.analogy.title ? ` · ${v.analogy.title}` : ''}</div>
          {v.analogy.text.map((t, i) => (
            <p key={i} className="text-ink">
              <Rich text={t} />
            </p>
          ))}
        </div>
      )}
      <div className="space-y-2 text-ink">
        {v.plain.map((p, i) => (
          <p key={i}>
            <Rich text={p} />
          </p>
        ))}
      </div>
      {v.terms.length > 0 && (
        <div>
          <div className="eyebrow mb-1.5">Words to know</div>
          <dl className="grid gap-1.5 sm:grid-cols-2">
            {v.terms.map((t) => (
              <div key={t.term} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12.5px]">
                <dt className="font-mono font-semibold text-ink">{t.term}</dt>
                <dd className="text-muted">
                  <Rich text={t.means} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {v.numbers && v.numbers.length > 0 && (
        <div>
          <div className="eyebrow mb-1.5">Numbers worth knowing</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {v.numbers.map((n, i) => (
              <div key={i} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[12.5px]">
                <div className="text-muted">{n.label}</div>
                <div className="font-mono font-semibold text-ink">{n.value}</div>
                {n.note && <div className="text-[11.5px] text-faint">{n.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
      {v.type === 'component' && (
        <p className="text-[12px] text-faint">
          Want more depth? The{' '}
          <Link className="underline" to={`/system-design/inside/${v.id.slice(2)}`}>
            full {v.title} guide
          </Link>{' '}
          has the 8-part blueprint: strategies, failure modes, comparison tables and interview answers.
        </p>
      )}
    </div>
  );
}

function Mixed({ v, onFinish }: { v: UnitView; onFinish: () => void }) {
  const path = useSd((s) => s.path) ?? emptyPath();
  const record = useSd((s) => s.pathMixed);
  const [items, setItems] = useState<QuizItem[]>([]);
  const seed = useMemo(() => Math.floor(Date.now() / 3.6e6), []);
  useEffect(() => {
    const idx = ROADMAP.findIndex((s) => s.id === v.id);
    const learned = ROADMAP.filter((s) => s.kind !== 'design' && s.id !== v.id && isUnitId(s.id) && (isStepDone(s, path) || ROADMAP.indexOf(s) < idx)).map((s) => s.id);
    const others = seeded(learned.length >= 3 ? learned : ROADMAP.filter((s) => s.kind !== 'design' && s.id !== v.id && isUnitId(s.id)).map((s) => s.id), seed).slice(0, 3);
    let live = true;
    mixedSet([v.id, ...others], 6, seed).then((x) => live && setItems(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.id, seed]);
  return <MixedQuiz items={items} onAnswer={(ok) => record(ok)} onFinish={onFinish} />;
}

function Practice({ v }: { v: UnitView }) {
  return (
    <div className="space-y-4">
      {v.estimation && (
        <div>
          <div className="eyebrow mb-1.5">Back-of-the-envelope</div>
          <EstimationSteps e={v.estimation} />
        </div>
      )}
      {v.capacity && (
        <details className="rounded-xl border border-line bg-surface p-3">
          <summary className="cursor-pointer text-[13px] font-medium text-ink">
            <Rich text={`Capacity math: ${v.capacity.question}`} />
          </summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[12.5px] text-muted">
            {v.capacity.steps.map((s, i) => (
              <li key={i}>
                <Rich text={s} />
              </li>
            ))}
          </ol>
          <p className="mt-2 text-[12.5px] text-ink">
            <Rich text={v.capacity.answer} />
          </p>
        </details>
      )}
      {v.lab && (
        <Link to={v.lab.to} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-accent/50">
          <FlaskConical size={18} className="shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="font-mono text-[13px] font-semibold text-ink">{v.lab.label}</div>
            <div className="text-[11.5px] text-faint">{v.lab.detail}</div>
          </div>
          <ArrowRight size={14} className="text-faint" />
        </Link>
      )}
      {v.scenarios && v.scenarios.length > 0 && (
        <div data-scenarios>
          <div className="eyebrow mb-1.5">Production scenarios · write your answer, then reveal</div>
          <div className="space-y-2">
            {v.scenarios.map((s, i) => (
              <div key={s.q} className="rounded-xl border border-line bg-surface p-3 text-[12.5px] leading-snug">
                <p className="text-ink">
                  <span className="mr-1.5 font-mono text-[10.5px] uppercase text-violet">Scenario {i + 1}</span>
                  <Rich text={s.q} />
                </p>
                <DraftBox k={`u:${v.id}:scenario${i}`} rows={3} className="mt-2" placeholder="Cause or design, the trade-off, and what you would monitor." />
                <details className="mt-2">
                  <summary className="cursor-pointer font-mono text-[11px] text-accent">Reveal a strong answer</summary>
                  <p className="mt-1.5 border-t border-line pt-1.5 text-muted">
                    <Rich text={s.a} />
                  </p>
                </details>
              </div>
            ))}
          </div>
        </div>
      )}
      {v.cards.length > 0 && (
        <div>
          <div className="eyebrow mb-1.5">Flashcards · answer before you tap</div>
          <Flashcards cards={v.cards} />
        </div>
      )}
      {v.read.length > 0 && (
        <div>
          <div className="eyebrow mb-1.5">Go deeper</div>
          <ul className="space-y-1 text-[12.5px]">
            {v.read.map((r) => (
              <li key={r.url}>
                <a href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-ink underline decoration-line underline-offset-2 hover:decoration-ink">
                  {r.title} <ExternalLink size={11} />
                </a>
                <span className="text-faint"> · {r.note}</span> {!r.free && <Tag tone="warn">paid</Tag>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function UnitLoop() {
  const { unitId = '' } = useParams();
  const v = useUnitView(unitId);
  const [q, setQ] = useSearchParams();
  const nav = useNavigate();
  const prog = useSd((s) => s.path?.units?.[unitId]);
  const path = useSd((s) => s.path) ?? emptyPath();
  const stepDone = useSd((s) => s.pathStepDone);
  const [assembled, setAssembled] = useState(false);
  const doneSteps = new Set(prog?.steps ?? []);
  const firstOpen = STEPS.findIndex((s) => !doneSteps.has(s.id));
  const cur = Math.max(0, Math.min(STEPS.length - 1, q.has('s') ? Number(q.get('s')) : firstOpen < 0 ? 0 : firstOpen));
  const step = STEPS[cur];
  const go = (i: number) => {
    setQ({ s: String(i) }, { replace: true });
    document.getElementById('unit-top')?.scrollIntoView({ block: 'start' });
  };
  const complete = (id: StepId, then = true) => {
    stepDone(unitId, id, id === 'practice');
    if (then && cur < STEPS.length - 1) go(cur + 1);
  };

  if (v === undefined) return <div className="p-8 font-mono text-[12px] text-faint">Loading unit…</div>;
  if (v === null)
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <Back />
        <p className="mt-4 text-[13px] text-muted">This unit is not available yet.</p>
      </div>
    );

  const learned = !!prog?.learnedAt;
  const following = nextStep(path);
  const dueNow = revisionPlan(path).items.filter((d) => d.id !== unitId);
  return (
    <div className="h-full overflow-y-auto" id="unit-top">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <Back />
        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <h1 className="font-mono text-[20px] font-semibold text-ink">{v.title}</h1>
          <Tag>{v.tag}</Tag>
          {learned && <Tag tone="ok">learned · rung {prog?.rung ?? 0}/4</Tag>}
        </div>
        <p className="mt-1 text-[13px] text-muted">
          <Rich text={v.hook} />
        </p>
        {v.lab?.to.includes('/rate-limiting/') && (
          <Link className="mt-3 inline-block text-sm text-accent underline" to={v.lab.to}>Open the eight-part {v.title.toLowerCase()} lesson & animated lab</Link>
        )}

        <ol className="mt-4 flex gap-1 overflow-x-auto pb-1" aria-label="Study loop steps">
          {STEPS.map((s, i) => (
            <li key={s.id}>
              <button
                onClick={() => go(i)}
                aria-current={i === cur ? 'step' : undefined}
                className={cn(
                  'flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 font-mono text-[11.5px] transition',
                  i === cur ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface text-muted hover:text-ink',
                )}
              >
                <StepDot state={doneSteps.has(s.id) ? 'done' : i === cur ? 'now' : 'todo'} />
                {i + 1}. {s.label}
              </button>
            </li>
          ))}
        </ol>

        <section className="mt-4 rounded-xl border border-line bg-paper p-3 sm:p-4" data-step={step.id}>
          <SectionTitle n={cur + 1} title={step.label} why={step.why} />
          {step.id === 'predict' && <Predict v={v} onNext={() => complete('predict')} />}
          {step.id === 'worked' && (
            <>
              <Worked v={v} />
              <Button className="mt-4" variant="primary" size="sm" icon={<ArrowRight size={14} />} onClick={() => complete('worked')}>
                Next: see it
              </Button>
            </>
          )}
          {step.id === 'figures' && (
            <>
              <div className="space-y-3">
                {v.figures.map((f, i) => (
                  <FigureCard key={i} fig={f} i={i} />
                ))}
              </div>
              <Callout className="mt-3" tone="tip" title="Before you continue">
                Look at the figures once more, then move on. The next step hides them and asks you to explain from memory.
              </Callout>
              <Button className="mt-3" variant="primary" size="sm" icon={<ArrowRight size={14} />} onClick={() => complete('figures')}>
                Next: recall from memory
              </Button>
            </>
          )}
          {step.id === 'recall' && (
            <div className="space-y-4">
              <RecallCompare k={`u:${v.id}:recall`} prompt={v.recall} points={v.keyPoints} onDone={() => stepDone(unitId, 'recall')} />
              {v.assemble && (
                <details className="rounded-xl border border-line bg-surface p-3" open={assembled}>
                  <summary className="flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-ink">
                    <Puzzle size={14} className="text-accent" /> Redraw it: rebuild the internals in order (drag and drop)
                  </summary>
                  <div className="mt-3">
                    <Assemble data={v.assemble} onSolved={() => setAssembled(true)} />
                  </div>
                </details>
              )}
              <Button variant={doneSteps.has('recall') ? 'primary' : 'secondary'} size="sm" icon={<ArrowRight size={14} />} onClick={() => complete('recall')}>
                Next: explain why
              </Button>
            </div>
          )}
          {step.id === 'explain' && <ExplainBox k={`u:${v.id}:explain`} prompt={v.explain} done={doneSteps.has('explain')} onDone={() => complete('explain')} />}
          {step.id === 'mixed' && (
            <>
              <Mixed v={v} onFinish={() => stepDone(unitId, 'mixed')} />
              <Button className="mt-3" variant={doneSteps.has('mixed') ? 'primary' : 'secondary'} size="sm" icon={<ArrowRight size={14} />} onClick={() => complete('mixed')}>
                Next: practise
              </Button>
            </>
          )}
          {step.id === 'practice' && (
            <>
              <Practice v={v} />
              {!learned ? (
                <Button className="mt-4" variant="primary" icon={<Check size={14} />} onClick={() => complete('practice', false)}>
                  Finish unit and schedule reviews
                </Button>
              ) : (
                <Callout className="mt-4" tone="ok" title="Unit finished">
                  Reviews are scheduled at {LADDER_DAYS.join(', ')} days.{' '}
                  {prog?.due ? `Next review: ${new Date(prog.due).toLocaleDateString()}.` : 'You have climbed the whole ladder.'}
                </Callout>
              )}
            </>
          )}
        </section>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={cur === 0} icon={<ArrowLeft size={14} />} onClick={() => go(cur - 1)}>
            Back
          </Button>
          {learned &&
            (dueNow[0] ? (
              <Button size="sm" variant="primary" icon={<ArrowRight size={14} />} onClick={() => nav(revisionPath(dueNow[0], path))}>
                Revise next: {itemTitle(dueNow[0].id)}
              </Button>
            ) : following ? (
              <Button size="sm" variant="primary" icon={<ArrowRight size={14} />} onClick={() => nav(stepPath(following))}>
                Next step: {itemTitle(following.id)}
              </Button>
            ) : null)}
        </div>
      </div>
    </div>
  );
}

/** A spaced review: recall from memory, compare, pass/fail moves the item on the 1/3/7/21-day ladder. */
export function ReviewItem() {
  const { itemId = '' } = useParams();
  const nav = useNavigate();
  const v = useUnitView(itemId);
  const prog = useSd((s) => s.path?.units?.[itemId]);
  const path = useSd((s) => s.path) ?? emptyPath();
  const review = useSd((s) => s.pathReview);
  const [result, setResult] = useState<boolean | null>(null);
  const [session] = useState(() => Date.now());
  useEffect(() => setResult(null), [itemId]);
  if (v === undefined) return <div className="p-8 font-mono text-[12px] text-faint">Loading…</div>;
  if (v === null)
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <Back />
        <p className="mt-4 text-[13px] text-muted">Unknown review item.</p>
      </div>
    );
  const rest = revisionPlan(path).items.filter((d) => d.id !== itemId);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6" data-review={itemId}>
        <Back />
        <div className="eyebrow mt-3">Spaced review{prog ? ` · rung ${prog.rung}/4` : ''}</div>
        <h1 className="mt-1 font-mono text-[20px] font-semibold text-ink">{v.title}</h1>
        <p className="mt-1 text-[12.5px] text-faint">No notes. Write what you remember, then compare. Effortful recall now means easier recall in the interview.</p>
        <div className="mt-4">
          <RecallCompare
            key={`${itemId}:${session}`}
            k={`r:${itemId}`}
            prompt={v.recall}
            points={v.keyPoints}
            onDone={(pass) => {
              review(itemId, pass);
              setResult(pass);
            }}
          />
        </div>
        {result !== null && (
          <div className="mt-4 space-y-3">
            {!result && (
              <Link to={`${BASE}/u/${itemId}?s=2`} className="text-[12.5px] text-accent underline">
                Re-study the figures for {v.title}
              </Link>
            )}
            <div className="flex flex-wrap gap-2">
              {rest[0] ? (
                <Button variant="primary" size="sm" icon={<ArrowRight size={14} />} onClick={() => nav(revisionPath(rest[0], path))}>
                  Revise next: {itemTitle(rest[0].id)}
                </Button>
              ) : (
                <Button variant="primary" size="sm" icon={<Check size={14} />} onClick={() => nav(BASE)}>
                  Revision list clear: continue the roadmap
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
