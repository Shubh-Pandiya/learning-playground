import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Cpu, Eye, Lightbulb, PartyPopper, RotateCcw, Target, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, buttonClass, Callout, useOptionOrder } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';
import { applyOps, describeOp, type Lesson, type Scenario } from '../data/lesson';
import { lessonById, LESSONS } from '../data/lessons';
import { diveById } from '../data/internals';
import { check } from '../engine/check';
import { emptyLesson, useKafka, type Mode } from '../store';
import { NO_CHAOS, type KGraph } from '../types';
import { PageBar } from '../ui/PageBar';
import { KafkaNotFound } from '../ui/KafkaNotFound';
import { QuizCard } from '../ui/Quiz';
import { Reqs } from '../ui/Reqs';
import { Rich } from '../ui/Rich';
import { useLab } from '../ui/useLab';
import { Workbench } from '../ui/Workbench';

type View = Mode | 'recap';

/** `/kafka/l/:id` → learn view, but only for a known lesson. */
export function LessonRedirect() {
  const { id = '' } = useParams();
  return lessonById(id) ? <Navigate to="learn" replace /> : <KafkaNotFound noun="Lesson" id={id} />;
}
const MODES: { id: View; label: string }[] = [
  { id: 'learn', label: 'Learn' },
  { id: 'build', label: 'Build' },
  { id: 'challenge', label: 'Challenge' },
  { id: 'recap', label: 'Recap & quiz' },
];

export function LessonPage() {
  const { id = '', mode = 'learn' } = useParams();
  const lesson = lessonById(id);
  const p = useKafka((s) => s.lessons[id]) ?? emptyLesson();
  const visit = useKafka((s) => s.visit);
  const validMode = MODES.some((m) => m.id === mode);
  useEffect(() => {
    if (lesson && validMode) visit({ id, mode: mode === 'recap' ? 'learn' : (mode as Mode), path: `/kafka/l/${id}/${mode}`, label: `${lesson.n}. ${lesson.title} · ${mode}` });
  }, [id, mode, lesson, validMode, visit]);
  if (!lesson) return <KafkaNotFound noun="Lesson" id={id} />;
  if (!validMode)
    return (
      <KafkaNotFound
        noun="Lesson mode"
        id={`${id}/${mode}`}
        query={mode}
        candidates={MODES.map((m) => ({ id: m.id, title: `${lesson.title} · ${m.label}`, to: `/kafka/l/${id}/${m.id}` }))}
      />
    );
  const done: Record<View, boolean> = { learn: p.learnDone, build: p.buildSolved, challenge: p.challengeSolved, recap: lesson.quiz.every((_, i) => !!useKafka.getState().cards[`q:${id}:${i}`]) };
  return (
    <div className="flex h-full flex-col">
      <PageBar eyebrow={`Lesson ${lesson.n} of ${LESSONS.length}`} title={lesson.title}>
        <div className="flex rounded-lg bg-sunken p-0.5">
          {MODES.map((m) => (
            <Link
              key={m.id}
              to={`/kafka/l/${id}/${m.id}`}
              className={cn('flex items-center gap-1 rounded-md px-2.5 py-1 text-[12px] font-medium', mode === m.id ? 'bg-surface text-ink shadow-paper' : 'text-muted hover:text-ink')}
            >
              {done[m.id] && <Check size={12} className="text-ok" />}
              {m.label}
            </Link>
          ))}
        </div>
      </PageBar>
      <div className="min-h-0 flex-1">
        {mode === 'learn' && <LearnView key={id} lesson={lesson} />}
        {(mode === 'build' || mode === 'challenge') && <ScenarioView key={`${id}:${mode}`} lesson={lesson} mode={mode} s={mode === 'build' ? lesson.build : lesson.challenge} />}
        {mode === 'recap' && <Recap key={id} lesson={lesson} />}
      </div>
    </div>
  );
}

/* ---------------- Learn: worked example with predict-before-reveal ---------------- */

const graphAt = (l: Lesson, i: number) => l.learn.slice(0, i).reduce((g, s) => applyOps(g, s.ops), l.stage);
/** First step whose prediction has not been made yet; later steps stay locked until it is (try first, L7). */
const firstUnpredicted = (l: Lesson, predictions: Record<number, boolean>) => {
  const k = l.learn.findIndex((s, j) => s.predict && predictions[j] === undefined);
  return k < 0 ? l.learn.length : k;
};

function LearnView({ lesson }: { lesson: Lesson }) {
  const nav = useNavigate();
  const st = useKafka();
  const predictions = st.lessons[lesson.id]?.predictions ?? {};
  // Older visits could jump past a prediction; resume at the first one still to make.
  const reach = st.lessons[lesson.id]?.learnDone ? lesson.learn.length : firstUnpredicted(lesson, predictions);
  const [start] = useState(() => Math.min(st.lessons[lesson.id]?.learnStep ?? 0, reach, lesson.learn.length - 1));
  const [i, setI] = useState(start);
  const [answer, setAnswer] = useState<number | null>(null);
  const lab = useLab(graphAt(lesson, start));
  const first = useRef(true);
  const step = lesson.learn[i];
  const names = (x: string) => lab.names[x] ?? x;
  // Each prediction is scored once. Coming back shows the first result instead of asking again.
  const earlier = answer === null ? predictions[i] : undefined;
  const order = useOptionOrder(`${lesson.id}:learn:${i}`, step.predict?.options.length ?? 0);

  const reveal = (g: KGraph) => {
    if (step.ops?.length) lab.commit(applyOps(g, step.ops), step.ops.map((o) => describeOp(g, o, names)).join(' · '), step.internals, 'lesson');
    const want = { ...NO_CHAOS, ...(step.chaos ?? {}) };
    if (JSON.stringify(want) !== JSON.stringify(lab.chaos)) lab.setChaos(want, step.chaos ? `Failure injected: ${step.title}` : 'Failures cleared', undefined);
  };

  // Arriving on a step: apply its change right away unless it asks for a prediction first.
  useEffect(() => {
    setAnswer(null);
    st.setLearnStep(lesson.id, i);
    if (first.current) {
      first.current = false;
      lab.reset(graphAt(lesson, i));
    }
    if (!step.predict || useKafka.getState().lessons[lesson.id]?.predictions[i] !== undefined) reveal(lab.g);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i]);

  const jump = (to: number) => {
    lab.reset(graphAt(lesson, to));
    setI(to);
  };
  const pick = (k: number) => {
    if (answer !== null || !step.predict || useKafka.getState().lessons[lesson.id]?.predictions[i] !== undefined) return;
    setAnswer(k);
    const right = k === step.predict.answer;
    st.recordPrediction(lesson.id, i, right);
    st.grade(`p:${lesson.id}:${i}`, right ? 2 : 0);
    reveal(lab.g);
  };
  const waiting = !!step.predict && answer === null && earlier === undefined;
  const settled = answer !== null || earlier !== undefined;
  const last = i === lesson.learn.length - 1;

  const left = (
    <div className="space-y-3">
      <div>
        <div className="eyebrow">Why this matters</div>
        <p className="mt-1 text-[12px] leading-relaxed text-muted">
          <Rich text={lesson.problem} />
        </p>
      </div>
      <div className="flex gap-1">
        {lesson.learn.map((s, k) => {
          const locked = k > reach;
          return (
            <button
              key={k}
              onClick={() => !locked && jump(k)}
              title={locked ? 'Make the earlier prediction first' : s.title}
              aria-label={`Step ${k + 1}: ${s.title}${locked ? ' (locked: make the earlier prediction first)' : ''}`}
              aria-disabled={locked || undefined}
              className={cn('h-1.5 flex-1 rounded-full', k < i ? 'bg-accent' : k === i ? 'bg-accent/60' : 'bg-ink/10', locked && 'cursor-not-allowed opacity-50')}
            />
          );
        })}
      </div>
      {reach < lesson.learn.length - 1 && <p className="text-[11px] leading-snug text-faint">Later steps unlock after you make the prediction on step {reach + 1}.</p>}
      <div>
        <div className="eyebrow">
          Step {i + 1} / {lesson.learn.length}
        </div>
        <h3 className="mt-0.5 font-mono text-[14px] font-semibold leading-snug">{step.title}</h3>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/90">
          <Rich text={step.body} />
        </p>
      </div>
      {step.predict && (
        <div className={cn('rounded-xl border p-2.5', waiting ? 'border-accent bg-accent/5' : 'border-line bg-surface')}>
          <div className="eyebrow flex items-center gap-1 text-accent">
            <Target size={11} /> Predict before you see it
          </div>
          <p className="mt-1 text-[12.5px] font-medium leading-snug">
            <Rich text={step.predict.q} />
          </p>
          <div className="mt-2 grid gap-1">
            {order.map((k, pos) => {
              const o = step.predict!.options[k];
              const isAns = k === step.predict!.answer;
              return (
                <button
                  key={k}
                  disabled={settled}
                  onClick={() => pick(k)}
                  className={cn(
                    'flex items-start gap-1.5 rounded-lg border px-2 py-1 text-left text-[12px] leading-snug',
                    !settled && 'border-line bg-surface hover:border-accent',
                    settled && isAns && 'border-ok/50 bg-ok/10',
                    answer === k && !isAns && 'border-bad/50 bg-bad/10',
                    settled && !isAns && answer !== k && 'border-line opacity-50',
                  )}
                >
                  <span className="font-mono text-[10.5px] text-faint">{String.fromCharCode(65 + pos)}</span>
                  <span className="flex-1">
                    <Rich text={o} />
                  </span>
                  {settled && isAns && <CheckCircle2 size={13} className="shrink-0 text-ok" />}
                  {answer === k && !isAns && <XCircle size={13} className="shrink-0 text-bad" />}
                </button>
              );
            })}
          </div>
          {earlier !== undefined && (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              <b className={earlier ? 'text-ok' : 'text-bad'}>{earlier ? 'Your first prediction was right. ' : 'Your first prediction missed. '}</b>
              Only the first try is scored, so this is not asked again. <Rich text={step.predict.explain} />
            </p>
          )}
          {answer !== null && (
            <p className="mt-2 text-[12px] leading-relaxed text-muted">
              <b className={answer === step.predict.answer ? 'text-ok' : 'text-bad'}>{answer === step.predict.answer ? 'Right. ' : 'Watch the canvas. '}</b>
              <Rich text={step.predict.explain} />
            </p>
          )}
        </div>
      )}
      {step.internals && !waiting && (
        <div className="rounded-xl border border-violet/30 bg-violet/5 p-2.5 text-[12px] leading-relaxed">
          <div className="eyebrow mb-0.5 flex items-center gap-1 text-violet">
            <Cpu size={11} /> How it’s built
          </div>
          <Rich text={step.internals} />
        </div>
      )}
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" disabled={i === 0} icon={<ArrowLeft size={13} />} onClick={() => jump(i - 1)}>
          Back
        </Button>
        {!last ? (
          <Button size="sm" disabled={waiting} onClick={() => setI(i + 1)} className="ml-auto">
            {waiting ? 'Predict first' : 'Next'} <ArrowRight size={13} className="ml-1" />
          </Button>
        ) : (
          <Button
            size="sm"
            variant="success"
            disabled={waiting}
            className="ml-auto"
            onClick={() => {
              st.completeLearn(lesson.id);
              nav(`/kafka/l/${lesson.id}/build`);
            }}
          >
            Done · try the Build <ArrowRight size={13} className="ml-1" />
          </Button>
        )}
      </div>
      <p className="text-[11px] leading-snug text-faint">Tinker freely: click any node to change its config and watch the Impact tab. Use chaos to break it.</p>
    </div>
  );

  return <Workbench lab={lab} left={left} focus={waiting ? undefined : step.focus} fitKey={`${lesson.id}:${i}`} onPredict={st.recordChaos} defaultTab="impact" />;
}

/* ---------------- Build / Challenge: faded → from scratch ---------------- */

function ScenarioView({ lesson, mode, s }: { lesson: Lesson; mode: 'build' | 'challenge'; s: Scenario }) {
  const key = `${lesson.id}:${mode}`;
  const st = useKafka();
  const saved = st.canvases[key];
  const lab = useLab(saved ?? s.start, { onChange: (g) => st.saveCanvas(key, g) });
  const res = useMemo(() => check(s.reqs, lab.g), [s.reqs, lab.g]);
  const [hints, setHints] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const prog = st.lessons[lesson.id] ?? emptyLesson();
  const solved = mode === 'build' ? prog.buildSolved : prog.challengeSolved;
  const prevDone = useRef(res.done);

  useEffect(() => {
    if (!lab.log.length) return;
    st.recordResult(lesson.id, mode, Math.round(res.closeness * 100), res.done);
    if (res.done && !prevDone.current) setCelebrate(true);
    prevDone.current = res.done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res.done, res.closeness]);

  const left = (
    <div className="space-y-3">
      <div>
        <div className="eyebrow">{mode === 'build' ? 'Scenario · fix it' : 'Transfer challenge · new domain'}</div>
        <h2 className="mt-1 font-mono text-[14.5px] font-semibold leading-snug">{s.title}</h2>
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
          <Rich text={s.story} />
        </p>
      </div>
      {mode === 'challenge' && !prog.buildSolved && (
        <Callout tone="tip">
          <span className="text-[12px]">Tip: solve the Build first. Same concept, different problem; transferring it is the point.</span>
        </Callout>
      )}
      <Reqs reqs={s.reqs} res={res} showWhy={hints > 0} />
      <div className="rounded-lg border border-line bg-surface p-2.5">
        <div className="flex items-center justify-between">
          <span className="eyebrow flex items-center gap-1">
            <Lightbulb size={11} /> Stuck?
          </span>
          <div className="flex gap-1">
            <Button
              size="xs"
              variant="secondary"
              disabled={hints >= 3}
              onClick={() => {
                setHints((h) => h + 1);
                st.addHint(lesson.id);
              }}
            >
              {hints === 0 ? 'Hint' : hints < 3 ? 'Stronger hint' : 'No more hints'}
            </Button>
          </div>
        </div>
        {s.hints.slice(0, hints).map((h, k) => (
          <p key={k} className="mt-1.5 text-[12px] leading-relaxed text-muted">
            <span className="font-mono text-[10.5px] text-faint">{k + 1}.</span> <Rich text={h} />
          </p>
        ))}
        {hints >= 3 && (
          <Button size="xs" variant="ghost" className="mt-1.5" icon={<Eye size={12} />} onClick={() => lab.commit(s.reference, 'Loaded the reference design', 'Compare it with what you had. The impact rows show exactly what the reference changes.', 'lesson')}>
            Show reference design
          </Button>
        )}
      </div>
      <Button size="xs" variant="ghost" icon={<RotateCcw size={12} />} onClick={() => (lab.reset(s.start), st.clearCanvas(key))}>
        Start over
      </Button>
    </div>
  );

  const overlay =
    celebrate || (solved && res.done) ? (
      <div className="absolute inset-x-0 bottom-20 z-10 flex justify-center px-4">
        <div className="max-w-[640px] rounded-xl border border-ok/40 bg-surface px-4 py-3 shadow-lift">
          <div className="flex items-start gap-3">
            <PartyPopper className="mt-0.5 shrink-0 text-ok" size={22} />
            <div className="min-w-0">
              <p className="font-mono text-sm font-semibold text-ok">All requirements met</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">
                <Rich text={s.debrief} />
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link to={`/kafka/l/${lesson.id}/${mode === 'build' ? 'challenge' : 'recap'}`} className={buttonClass({ size: 'xs' })}>{mode === 'build' ? 'Transfer it: Challenge →' : 'Recap & quiz →'}</Link>
                <Button size="xs" variant="ghost" onClick={() => setCelebrate(false)}>
                  Now break it with chaos
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    ) : null;

  return <Workbench lab={lab} left={left} palette={s.palette} overlay={celebrate ? overlay : null} onPredict={st.recordChaos} fitKey={key} />;
}

/** Self-explanation before the takeaways are shown (LEARNING_STANDARD.md L8). The draft is not saved. */
function ExplainBack({ lesson }: { lesson: Lesson }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState<Set<number>>(new Set());
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5">
      <div className="eyebrow mb-1.5">Explain it to a teammate</div>
      {!shown ? (
        <div className="space-y-2">
          <label className="block text-[12px] leading-relaxed text-muted">
            In your own words: what does this lesson teach, how does Kafka do it, and why does it matter in production? The takeaways unlock after you write.
            <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="Kafka… because… so in production…" className="mt-1 block w-full resize-y rounded-lg border border-line bg-paper p-2 text-[12.5px] leading-relaxed text-ink focus:border-accent" />
          </label>
          <RevealButton size="xs" variant="secondary" words={countWords(text)} min={25} onReveal={() => setShown(true)}>Compare with the takeaways</RevealButton>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-[12px] text-muted">Tick each takeaway your explanation included.</p>
          <ul className="space-y-1.5 text-[12.5px] leading-snug">
            {lesson.takeaways.map((t, k) => (
              <li key={k}>
                <label className="flex gap-2">
                  <input type="checkbox" className="mt-0.5 shrink-0" checked={said.has(k)} onChange={(e) => setSaid((cur) => { const n = new Set(cur); if (e.target.checked) n.add(k); else n.delete(k); return n; })} />
                  <span><Rich text={t} /></span>
                </label>
              </li>
            ))}
          </ul>
          <p role="status" className="text-[12px] text-muted">
            {said.size === lesson.takeaways.length ? 'You explained every takeaway.' : `You covered ${said.size} of ${lesson.takeaways.length}. Re-read the Learn steps for the unticked ones, then explain again tomorrow.`}
          </p>
        </div>
      )}
    </div>
  );
}

/* ---------------- Recap: retrieval + interview ---------------- */

function Recap({ lesson }: { lesson: Lesson }) {
  const grade = useKafka((s) => s.grade);
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const [tries, setTries] = useState<Record<number, string>>({});
  const next = LESSONS.find((l) => l.n === lesson.n + 1);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto grid max-w-5xl gap-6 px-6 py-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <div>
            <div className="eyebrow">Retrieval practice</div>
            <h2 className="mt-1 font-mono text-lg font-semibold">Answer from memory, then rate your confidence</h2>
            <p className="mt-1 text-[12.5px] text-muted">Each answer schedules a spaced-review card. Grading “Guessed” brings it back sooner.</p>
          </div>
          {lesson.quiz.map((q, k) => (
            <QuizCard key={k} item={{ id: `q:${lesson.id}:${k}`, q: q.q, options: q.options, answer: q.answer, why: q.explain }} onGraded={(g) => grade(`q:${lesson.id}:${k}`, g)} />
          ))}
          <div>
            <div className="eyebrow mb-2">Interview questions · say your answer out loud first</div>
            <div className="space-y-2">
              {lesson.interview.map((q, k) => (
                <div key={k} className="rounded-xl border border-line bg-surface p-3">
                  <p className="text-[13px] font-medium">
                    <Rich text={q.q} />
                  </p>
                  {shown[k] ? (
                    <>
                      <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-sunken p-2 text-[12px] leading-relaxed text-muted">
                        <b className="text-ink">You wrote: </b>
                        {tries[k]}
                      </p>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted">
                        <Rich text={q.a} />
                      </p>
                    </>
                  ) : (
                    <div className="mt-2 space-y-1.5">
                      <label className="block text-[12px] text-muted">
                        Your answer (stays on this page only)
                        <textarea
                          rows={3}
                          value={tries[k] ?? ''}
                          onChange={(e) => setTries((t) => ({ ...t, [k]: e.target.value }))}
                          className="mt-1 block w-full resize-y rounded-lg border border-line bg-paper p-2 text-[12.5px] leading-relaxed text-ink focus:border-accent"
                        />
                      </label>
                      <RevealButton size="xs" variant="secondary" words={countWords(tries[k] ?? '')} onReveal={() => setShown((s) => ({ ...s, [k]: true }))}>
                        Reveal a strong answer
                      </RevealButton>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
        <aside className="space-y-4">
          <ExplainBack key={lesson.id} lesson={lesson} />
          {lesson.deepDives.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <div className="eyebrow mb-1.5">Go deeper: how it’s built</div>
              {lesson.deepDives.map((d) => {
                const dv = diveById(d);
                return dv ? (
                  <Link key={d} to={`/kafka/internals/${d}`} className="block rounded-lg px-2 py-1.5 hover:bg-sunken">
                    <div className="flex items-center gap-1.5 text-[12.5px] font-medium">
                      <BookOpen size={12} className="text-violet" /> {dv.title}
                    </div>
                    <div className="text-[11.5px] text-muted">{dv.tagline}</div>
                  </Link>
                ) : null;
              })}
            </div>
          )}
          {next && (
            <Link to={`/kafka/l/${next.id}/learn`} className="block rounded-xl border border-accent/40 bg-accent/5 p-3.5 hover:shadow-paper">
              <div className="eyebrow">Next lesson</div>
              <div className="font-mono text-[13.5px] font-semibold">
                {next.n}. {next.title}
              </div>
              <div className="text-[12px] text-muted">{next.tagline}</div>
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}
