import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Route, Routes, useParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, BookOpen, Brain, CheckCircle2, FlaskConical } from 'lucide-react';
import { Button, buttonClass, Callout, Card, CodeBlock, StepControls, Tag, useStepper } from '@/shared/ui';
import { useReportProgress } from '@/shared/progress';
import { SOURCES, TOPICS, topicById, type Topic } from './data';
import { Incident, Ordering, Prediction, Recall } from './exercises';
import { DEPTH_SOURCES, dueItems, mastered, useJava } from './store';
import { javaSchedule } from './reviewQueue';
import { COUNTERFACTUALS } from './scenarios';
import { INTERVIEW_TOPICS } from './interview-topics';
import { SECURITY_PATH } from './security-topics';
import { REQUEST_SCENARIOS, traceSecurityRequest } from './security-model';
import { WorkedLesson } from './worked-lesson';
import { WORKED_EXAMPLES } from './worked-examples';
import { BASICS, basicById, basicsFor, quizCardId } from './basics';
import { BasicLessonPage } from './basics/lesson';
import { BasicsList, InterviewBankPage, TracksHome } from './basics/pages';
import { MockInterviewPage } from './basics/mock-page';
import { dueBasics, useBasics } from './basics/store';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';

const base = '/java-spring';
const path = (topic: Topic) => `${base}/learn/${topic.id}`;

export function ProgressReporter() {
  const state = useJava();
  const basics = useBasics();
  const summary = useMemo(() => {
    const now = new Date();
    const due = dueItems(state, now);
    const dueB = dueBasics(basics, now);
    const nextBasic = BASICS.find((lesson) => !basics.done[lesson.id]);
    const next = TOPICS.find((topic) => !mastered(topic, state));
    const lastBasic = basics.last ? basicById(basics.last) : undefined;
    const last = state.last ? topicById(state.last) : undefined;
    const resume = lastBasic && !basics.done[lastBasic.id] ? { label: lastBasic.title, path: `${base}/basics/${lastBasic.id}` }
      : nextBasic ? { label: nextBasic.title, path: `${base}/basics/${nextBasic.id}` }
        : { label: last?.title ?? TOPICS[0].title, path: path(last ?? TOPICS[0]) };
    return {
      completed: BASICS.filter((lesson) => basics.done[lesson.id]).length + TOPICS.filter((topic) => mastered(topic, state)).length,
      total: BASICS.length + TOPICS.length,
      unit: 'lessons & concepts',
      detail: `${BASICS.filter((lesson) => basics.done[lesson.id]).length}/${BASICS.length} basics · ${Object.keys(state.studied).length} depth mechanisms · ${Object.keys(state.solved).length} incidents`,
      dueForReview: due.length + dueB.length,
      resume,
      reviews: [...dueB.slice(0, 3).map((item) => ({ label: `Basics: ${item.lesson.title}`, path: `${base}/review`, kind: 'review' as const, minutes: 2 })),
        ...due.slice(0, 3).map((item) => ({ label: `${item.topic.domain}: ${item.topic.title}`, path: `${base}/review`, kind: 'review' as const, minutes: 3 }))].slice(0, 5),
      nextSteps: nextBasic ? [{ label: `Basics: ${nextBasic.title}`, path: `${base}/basics/${nextBasic.id}`, kind: 'learn' as const, minutes: 15, detail: nextBasic.summary }]
        : next ? [{ label: `Java / Spring: ${next.title}`, path: path(next), kind: 'learn' as const, minutes: 12, detail: next.tagline }] : [],
      schedule: javaSchedule(DEPTH_SOURCES, BASICS, quizCardId, state, basics.cards, now.getTime()),
    };
  }, [state, basics]);
  useReportProgress('java-spring', summary);
  return null;
}

function Home({ inside = false, drills = false, interviews = false }: { inside?: boolean; drills?: boolean; interviews?: boolean }) {
  const state = useJava();
  const [filter, setFilter] = useState<'All' | 'Java' | 'Spring'>('All');
  const due = dueItems(state);
  return <div className="space-y-6">
    <header className="space-y-3">
      <p className="eyebrow">Track 2 · SDE-2 / SDE-3 depth · <Link to={`${base}/basics`} className="underline">new here? start with Basics</Link></p>
      <h1 className="font-mono text-2xl font-semibold">{interviews ? 'Interview essentials: Java & Spring' : drills ? 'Incident & spot-the-bug drills' : inside ? 'Inside the mechanisms' : 'SDE-2 / SDE-3 depth'}</h1>
      <p className="max-w-3xl text-sm leading-relaxed text-muted">{drills
        ? 'Read evidence, predict the cause, and choose the smallest defensible fix. No code-writing exercises.'
        : 'Read a small Java example. Predict its behavior. Step through the highlighted code and changing diagram. Complete a missing step, spot a bug, then answer interview follow-ups from memory.'}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Tag tone="accent">{TOPICS.filter((t) => mastered(t, state)).length}/{TOPICS.length} practiced concepts</Tag>
        <Link to={`${base}/review`} className="text-sm text-accent underline">{due.length} reviews due</Link>
        <Link to={`${base}/method`} className="text-sm text-muted underline">Why this learning loop works</Link>
      </div>
    </header>
    {!drills && <Callout tone="tip" title="A 20-minute study loop">
      <p className="text-sm">5 min due recall → 8 min one prediction + mechanism → 5 min incident or assembly → 2 min explain the tradeoff aloud. Return on the scheduled date; delayed recall matters more than rereading.</p>
    </Callout>}
    {!drills && <div className="grid gap-3 sm:grid-cols-2">
      <Link to={`${base}/essentials`}><Card interactive className="space-y-2"><p className="eyebrow">Interview essentials</p><p className="text-sm">Collections · HashMap · streams · ordering · interfaces · patterns · annotations · environment</p></Card></Link>
      <Link to={`${base}/security`}><Card interactive className="space-y-2"><p className="eyebrow">API → Spring Security</p><p className="text-sm">7 concept stages + 13 request scenarios. Predict the boundary, then trace identity, authorization and cleanup.</p></Card></Link>
    </div>}
    <div className="flex gap-2" aria-label="Filter topics">{(['All', 'Java', 'Spring'] as const).map((domain) =>
      <Button key={domain} size="sm" active={filter === domain} onClick={() => setFilter(domain)}>{domain}</Button>)}</div>
    <div className="grid gap-4 md:grid-cols-2">
      {TOPICS.filter((topic) => (!interviews || topic.id === 'collections' || INTERVIEW_TOPICS.some((item) => item.id === topic.id))
        && (filter === 'All' || topic.domain === filter)).map((topic, i) => (
        <Link key={topic.id} to={drills ? `${base}/drills/${topic.id}` : inside ? `${base}/inside/${topic.id}` : path(topic)}>
          <Card interactive className="h-full space-y-3">
            <div className="flex items-center gap-2"><Tag tone={topic.domain === 'Java' ? 'info' : 'violet'}>{topic.domain}</Tag>
              <span className="ml-auto text-xs text-muted">{mastered(topic, state) ? 'Practiced' : state.studied[topic.id] ? 'Mechanism explored' : `${i + 1} · 10–15 min`}</span>
              {mastered(topic, state) && <CheckCircle2 size={16} className="text-ok" />}
            </div>
            <h2 className="font-mono text-sm font-semibold">{drills ? topic.drill.title : topic.title}</h2>
            <p className="text-sm text-muted">{drills ? topic.drill.evidence : topic.tagline}</p>
            <div className="flex items-center gap-2 text-xs text-accent"><ArrowRight size={14} />{drills ? 'Diagnose from evidence' : topic.order ? 'Predict · trace · assemble · recall' : 'Predict · trace · diagnose · recall'}</div>
          </Card>
        </Link>
      ))}
    </div>
    {state.confidence.high > 0 && <p className="text-xs text-muted">Confidence calibration: {state.confidence.highWrong}/{state.confidence.high} confident attempts were missed (includes self-rated recall). Treat mismatches as useful feedback, not a score to optimize.</p>}
  </div>;
}

function Trace({ topic, cardId }: { topic: Topic; cardId: string }) {
  const state = useJava();
  const [unlocked, setUnlocked] = useState(false);
  const stepper = useStepper(topic.frames.length, { intervalMs: 2400 });
  const reducedMotion = useReducedMotion();
  const frame = topic.frames[stepper.step];
  return <Card className="space-y-5">
    <div className="flex items-center gap-2"><FlaskConical size={18} className="text-accent" /><h2 className="font-mono font-semibold">Step through the mechanism, then check yourself</h2></div>
    {basicsFor(topic.id).length > 0 && <p className="text-xs text-muted">New to this? Learn the basics first: {basicsFor(topic.id).map((l, i) => <span key={l.id}>{i ? ' · ' : ''}<Link className="text-accent underline" to={`${base}/basics/${l.id}`}>{l.title.split(':')[0]}</Link></span>)}</p>}
    <>
      <div className="rounded-xl border border-line bg-sunken bg-grid p-4">
        <div className="mb-5 flex items-center justify-between gap-2"><h3 className="font-mono text-sm font-semibold">{frame.title}</h3><Tag>{stepper.step + 1}/{topic.frames.length}</Tag></div>
        {frame.flow && <ol className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Request flow">
          {frame.flow.nodes.map((node, i) => <motion.li key={node} layout={!reducedMotion}
            aria-current={frame.flow?.active === i ? 'step' : undefined}
            className={`rounded-lg border p-3 text-xs font-mono ${frame.flow?.active === i
              ? frame.flow.result === 'deny' ? 'border-bad bg-bad/10 text-bad'
                : frame.flow.result === 'allow' ? 'border-ok bg-ok/10 text-ok' : 'border-accent bg-accent/10 text-accent'
              : 'border-line bg-surface text-muted'}`}>
            <span className="mr-2">{i + 1} →</span>{node}
          </motion.li>)}
        </ol>}
        <div className="grid gap-3 md:grid-cols-3" aria-label="Mechanism state">
          {frame.lanes.map((lane) => <motion.div key={lane.label} layout={!reducedMotion}
            transition={{ duration: reducedMotion ? 0 : 0.3 }}
            className={`min-h-28 rounded-lg border p-3 transition-colors ${lane.active ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}>
            <p className="eyebrow mb-3">{lane.label}</p>
            <motion.p key={lane.value} initial={reducedMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.3 }}
              className={`text-sm font-mono ${lane.active ? 'text-accent' : 'text-ink'}`}>{lane.value}</motion.p>
          </motion.div>)}
        </div>
        <p className="mt-4 min-h-14 text-sm leading-relaxed" aria-live="polite">{frame.explain}</p>
      </div>
      <StepControls stepper={stepper} caption={frame.title} />
      <p className="text-xs text-muted">A simplified explanatory model, not a live JVM or Spring runtime. Pause and explain why the next transition is legal.</p>
      <Button variant="primary" disabled={!stepper.atEnd} onClick={() => { state.study(topic.id); setUnlocked(true); }}>{state.studied[topic.id] ? 'Mechanism explored · replay anytime' : 'Finish mechanism and unlock the check'}</Button>
    </>
    {(unlocked || state.studied[topic.id]) && <div className="space-y-2 border-t border-line pt-4"><p className="eyebrow">Check yourself (after learning)</p>
      <Prediction question={topic.prediction} onGraded={(grade, confident, correct) => state.grade(cardId, grade, confident, correct)} /></div>}
  </Card>;
}

function Mechanism({ topic }: { topic: Topic }) {
  const [alternative, setAlternative] = useState(false);
  const scenario = COUNTERFACTUALS[topic.id];
  return <div className="space-y-3">
    {scenario && <div className="flex flex-wrap items-center gap-2">
      <span className="eyebrow">Change one boundary</span>
      <Button size="sm" active={!alternative} onClick={() => setAlternative(false)}>Original scenario</Button>
      <Button size="sm" active={alternative} onClick={() => setAlternative(true)}>{scenario.label}</Button>
    </div>}
    <Trace key={`${topic.id}:${alternative}`} cardId={`${topic.id}:${alternative ? 'counterfactual' : 'prediction'}`} topic={alternative && scenario
      ? { ...topic, frames: scenario.frames, prediction: scenario.prediction } : topic} />
  </div>;
}

function TopicContent({ topic, inside }: { topic: Topic; inside: boolean }) {
  const state = useJava();
  useEffect(() => { state.visit(topic.id); }, [topic.id, state.visit]);
  return <div className="space-y-6">
    <header className="space-y-2">
      <p className="eyebrow">{topic.domain} · {inside ? 'Inside' : 'Learn'} · senior interview depth</p>
      <h1 className="font-mono text-2xl font-semibold">{topic.title}</h1>
      <p className="text-sm text-muted">{WORKED_EXAMPLES[topic.id].hook}</p>
      {basicsFor(topic.id).length > 0 && <Callout tone="info" title="Learn first (Basics)">
        <p className="text-sm">This page is SDE-2/3 depth. If any word here is new, read these simple lessons first: {basicsFor(topic.id).map((l, i) => <span key={l.id}>{i ? ' · ' : ''}<Link className="text-accent underline" to={`${base}/basics/${l.id}`}>{l.title.split(':')[0]}</Link></span>)}</p>
      </Callout>}
    </header>
    <WorkedLesson key={topic.id} topic={topic} />
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-mono text-sm font-semibold">Go deeper: original mechanism and counterfactuals</summary>
      <div className="mt-4"><Mechanism key={topic.id} topic={topic} /></div>
    </details>
    <details className="rounded-xl border border-line bg-surface p-4">
      <summary className="cursor-pointer font-mono text-sm font-semibold"><BookOpen size={16} className="mr-2 inline" />Senior detail: contracts, caveats and production tradeoffs</summary>
      <div className="mt-4 space-y-4">
        <ul className="space-y-3">{topic.theory.map((point) => <li key={point} className="border-l-2 border-accent/30 pl-3 text-sm leading-relaxed">{point}</li>)}</ul>
        <a href={topic.source} target="_blank" rel="noreferrer" className="inline-block text-xs text-accent underline">Check the runtime/framework reference</a>
      </div>
    </details>
    {topic.order && <Card><Ordering topic={{ ...topic, order: topic.order }} /></Card>}
    <Card className="space-y-4">
      <p className="eyebrow">Retrieval · explain, do not recite</p>
      <Recall key={topic.id} topic={topic} onGraded={(grade, confident, correct) => state.grade(`${topic.id}:recall`, grade, confident, correct)} />
    </Card>
    <div className="flex flex-wrap gap-3">
      <Link to={`${base}/drills/${topic.id}`} className={buttonClass({ variant: 'primary' })}><Brain size={16} />Apply it to an incident</Link>
      <Link to={`${base}/review`} className={buttonClass()}>Review due concepts</Link>
    </div>
  </div>;
}

function TopicPage({ inside = false }: { inside?: boolean }) {
  const { id } = useParams();
  const topic = topicById(id ?? '');
  return topic ? <TopicContent key={topic.id} topic={topic} inside={inside} /> : <NotFound id={id ?? ''} section={inside ? 'inside' : 'learn'} />;
}

function DrillPage() {
  const { id } = useParams();
  const topic = topicById(id ?? '');
  const state = useJava();
  return topic ? <div className="space-y-6">
    <header><p className="eyebrow">{topic.domain} · production judgment</p><h1 className="mt-2 font-mono text-2xl font-semibold">{topic.drill.title}</h1></header>
    <Card><Incident key={topic.id} topic={topic} onGraded={(grade, confident, correct) => {
      state.grade(`${topic.id}:drill`, grade, confident, correct);
      if (correct) state.solve(topic.id);
    }} /></Card>
    <Link to={path(topic)} className="text-sm text-accent underline">Reconstruct the underlying mechanism</Link>
  </div> : <NotFound noun="Drill" id={id ?? ''} section="drills" />;
}

function interleave<A, B>(a: A[], b: B[]): (A | B)[] {
  const out: (A | B)[] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) out.push(a[i]); if (b[i]) out.push(b[i]); }
  return out;
}

function ReviewPage() {
  const state = useJava();
  const basics = useBasics();
  const [queue] = useState(() => interleave(dueBasics(basics), dueItems(state)).slice(0, 15));
  const [index, setIndex] = useState(0);
  const [graded, setGraded] = useState(false);
  const entry = queue[index];
  const item = entry && entry.kind !== 'basic' ? entry : undefined;
  const onGrade = (grade: Parameters<typeof state.grade>[1], confident: boolean, correct: boolean) => {
    if (!entry) return;
    if (entry.kind === 'basic') basics.grade(entry.id, grade, correct);
    else {
      state.grade(entry.id, grade, confident, correct);
      if (entry.kind === 'drill' && correct) state.solve(entry.topic.id);
    }
    setGraded(true);
  };
  return <div className="mx-auto max-w-2xl space-y-6">
    <header><p className="eyebrow">Interleaved retrieval · SM-2-style scheduling</p><h1 className="mt-2 font-mono text-2xl font-semibold">Review from memory</h1></header>
    {!entry ? <Callout tone="ok" title={queue.length ? 'Review session complete' : 'Nothing due yet'}>
      <p className="text-sm">{queue.length ? 'Your ratings set the next review dates. If more cards remain due, start another short session after a break.' : 'Finish a Basics lesson quiz or a depth mechanism to add cards here. Each card comes back when it is due.'}</p>
      <Link to={base} className="mt-3 inline-block text-sm underline">Back to start</Link>
    </Callout> : <>
      <p className="text-xs text-muted">Card {index + 1}/{queue.length} · mixed Java/Spring concepts and request-boundary predictions · predict, explain, diagnose</p>
      <Card key={entry.id}>
        {entry.kind === 'basic' ? <Prediction question={entry.question} onGraded={onGrade} /> : !item ? null : item.kind === 'recall' || item.kind === 'followup' ? <Recall topic={item.kind === 'followup'
          ? { ...item.topic, recall: WORKED_EXAMPLES[item.topic.id].followup } : item.topic} onGraded={onGrade} />
          : item.kind === 'drill' ? <Incident topic={item.topic} onGraded={onGrade} />
            : item.kind === 'worked' || item.kind === 'faded' ? <div className="space-y-4">
              <CodeBlock language="java" code={item.kind === 'worked' ? WORKED_EXAMPLES[item.topic.id].code : WORKED_EXAMPLES[item.topic.id].faded.code} />
              <Prediction question={item.kind === 'worked' ? WORKED_EXAMPLES[item.topic.id].prediction : WORKED_EXAMPLES[item.topic.id].faded} onGraded={onGrade} />
            </div> : <Prediction question={item.kind === 'request' ? item.question : item.kind === 'counterfactual'
              ? COUNTERFACTUALS[item.topic.id]!.prediction : item.topic.prediction} onGraded={onGrade} />}
      </Card>
      {graded && <Link className="block text-xs text-accent underline" to={entry.kind === 'basic' ? `${base}/basics/${entry.lesson.id}` : path(entry.topic)}>Revisit: {entry.kind === 'basic' ? entry.lesson.title : entry.topic.title}</Link>}
      <Button variant="primary" disabled={!graded} onClick={() => { setIndex(index + 1); setGraded(false); }}>Next card</Button>
    </>}
  </div>;
}

function SecurityPage() {
  const [scenarioId, setScenarioId] = useState(REQUEST_SCENARIOS[0].id);
  const selected = REQUEST_SCENARIOS.find((item) => item.id === scenarioId)!;
  const topic = topicById(selected.topicId)!;
  const trace = useMemo(() => traceSecurityRequest(selected.request), [selected]);
  return <div className="space-y-6">
    <header className="space-y-3">
      <p className="eyebrow">API fundamentals → Spring Security internals</p>
      <h1 className="font-mono text-2xl font-semibold">Follow the trust boundary</h1>
      <p className="max-w-3xl text-sm leading-relaxed text-muted">Learn the seven stages below, then change the request scenario. Commit a prediction before seeing the animated path. Locate the exact denial boundary; a valid credential never implies unrestricted access.</p>
    </header>
    <Callout tone="info" title="Explicit model, not a running security server">
      <p className="text-sm">Spring Security servlet concepts with bean-based, lambda-DSL configuration. They apply to Security 6.x and to Security 7 (Spring Boot 4), where the lambda DSL is required and forms like no-argument http.cors() are removed. HTTPS, synchronous dispatch, an existing order and explicit issuer/time/audience validation are assumed. The API uses bearer 401/403 handlers; cookie scenarios have a saved session. The illustrative orders policy requires read permission, including its POST query. Filter lists vary by version/features. WebFlux uses different reactive machinery.</p>
    </Callout>
    <div className="grid gap-3 sm:grid-cols-2">
      {SECURITY_PATH.map((id, i) => {
        const stage = topicById(id)!;
        return <Link key={id} to={path(stage)}><Card interactive className="h-full space-y-2">
          <p className="eyebrow">Stage {i + 1} · predict → explain → diagnose</p>
          <h2 className="font-mono text-sm font-semibold">{stage.title}</h2>
          <p className="text-xs text-muted">{stage.tagline}</p>
        </Card></Link>;
      })}
    </div>
    <section aria-labelledby="security-lab-title" className="space-y-4">
      <h2 id="security-lab-title" className="font-mono text-xl font-semibold">Request boundary lab</h2>
      <label className="block space-y-2 text-sm">
        <span className="font-mono">Change the request scenario</span>
        <select value={scenarioId} onChange={(event) => setScenarioId(event.target.value)}
          className="block w-full rounded-lg border border-line bg-surface p-3 text-ink">
          {REQUEST_SCENARIOS.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select>
      </label>
      <p className="text-xs text-muted">Compare: expired token vs missing authority; URL allow vs object denial; cookie CSRF vs CORS preflight; specific chain vs shadowed/no chain. Each scenario has its own spaced prediction card. Incorrect predictions cannot earn successful review grades.</p>
      <Trace key={selected.id} cardId={`request:${selected.id}`} topic={{ ...topic, frames: trace.frames, prediction: selected.prediction }} />
      <div className="flex flex-wrap gap-4 text-sm text-accent underline">
        <Link to={path(topic)}>Explain the underlying concept</Link>
        <Link to={`${base}/drills/${topic.id}`}>Diagnose the related incident</Link>
        <Link to={`${base}/review`}>Retrieve due scenarios</Link>
      </div>
    </section>
  </div>;
}

function MethodPage() {
  return <div className="max-w-3xl space-y-6">
    <header><p className="eyebrow">Evidence, not learning-style myths</p><h1 className="mt-2 font-mono text-2xl font-semibold">Learn the mechanism; retrieve the decision</h1></header>
    <Callout tone="tip" title="What is best supported?"><p className="text-sm">Spaced retrieval with feedback is the core. Visuals, prediction and assembly are supporting tools for causal understanding, not proof that you have memorized it. There is no universally optimal psychological method or scientifically optimal SM-2 interval for this particular curriculum.</p></Callout>
    <Card className="space-y-4">
      <h2 className="font-mono font-semibold">The loop</h2>
      <p className="text-sm leading-relaxed">Start with a plain explanation and one concrete analogy. Read the worked Java example, predict its behavior, then follow each highlighted line and state change. Next, complete a missing code or policy step with less guidance. Diagnose a bug and answer the follow-up from memory. Return later for mixed review instead of repeatedly reading the same example.</p>
      <p className="text-sm leading-relaxed">A concept is marked practiced only after its mechanism is completed, its incident is solved, its ordering exercise is solved when available, and at least one senior recall is rated successful. This is practice completion, not certification of interview readiness. Wrong answers remain valuable feedback and cannot earn a successful recall interval.</p>
      <p className="text-sm leading-relaxed">Before revealing answers, record confidence. Confident mistakes expose misconceptions. Free explanations are self-assessed, not AI-graded; use the supplied mechanism/tradeoff answer honestly. The shared scheduler adapts future dates to Forgot/Hard/Good/Easy; spacing is evidence-backed, the exact intervals are a practical heuristic.</p>
    </Card>
    <Card className="space-y-3">
      <h2 className="font-mono font-semibold">SDE-2 → senior interview practice</h2>
      <p className="text-sm">Say: “The invariant is …; this transition is legal because …; the failure would show …; I would verify …; the fix costs …”. Contrast lookalikes: volatile vs atomic, REQUIRED vs REQUIRES_NEW, flush vs commit, filter vs interceptor, virtual-thread concurrency vs CPU parallelism.</p>
      <p className="text-sm text-muted">Avoid passive animation watching, highlighting, massed rereading and memorizing annotations without call paths. Use a 20-minute session; the time split is a convenient habit, not an experimentally optimized dose.</p>
    </Card>
    <div className="space-y-3">{SOURCES.map((source) => <Card key={source.url}>
      <a href={source.url} target="_blank" rel="noreferrer" className="font-mono text-sm text-accent underline">{source.title}</a>
      <p className="mt-2 text-sm text-muted">{source.note}</p>
    </Card>)}</div>
  </div>;
}

const PAGES = [['basics', 'Basics'], ['depth', 'SDE-2/3 depth'], ['interviews', 'Interviews'], ['essentials', 'Essentials'], ['security', 'Security'], ['inside', 'Inside'], ['drills', 'Incidents'], ['review', 'Review'], ['method', 'Method']]
  .map(([id, title]) => ({ id, title, to: `${base}/${id}` }));

function NotFound({ noun = 'Lesson', id, section }: { noun?: string; id: string; section?: 'learn' | 'inside' | 'drills' }) {
  const candidates = useMemo(() => section
    ? TOPICS.map((t) => ({ id: t.id, title: section === 'drills' ? `${t.title} · ${t.drill.title}` : t.title, to: `${base}/${section}/${t.id}` }))
    : [...PAGES, ...TOPICS.map((t) => ({ id: t.id, title: t.title, to: path(t) })), ...BASICS.map((l) => ({ id: l.id, title: l.title, to: `${base}/basics/${l.id}` }))], [section]);
  return <NotFoundPanel noun={noun} id={id} homeTo={base} homeLabel="Java & Spring home" candidates={candidates} className="mx-auto max-w-2xl py-6" />;
}

function CatchAll() {
  const { '*': rest = '' } = useParams();
  return <NotFound noun="Page" id={rest} />;
}

export default function JavaSpringModule() {
  return <div className="min-h-[calc(100vh-var(--header-h))]">
    <ProgressReporter />
    <nav className="border-b border-line bg-surface" aria-label="Java and Spring sections">
      <div className="mx-auto flex max-w-5xl flex-wrap gap-1 px-4 py-3">{[
        ['Start', base], ['Basics', `${base}/basics`], ['SDE-2/3', `${base}/depth`], ['Interviews', `${base}/interviews`], ['Essentials', `${base}/essentials`], ['Security', `${base}/security`], ['Inside', `${base}/inside`], ['Incidents', `${base}/drills`], ['Review', `${base}/review`], ['Method', `${base}/method`],
      ].map(([label, to]) => <NavLink key={to} to={to} end={to === base}
        className={({ isActive }) => `rounded px-3 py-2 font-mono text-xs ${isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-ink/5'}`}>{label}</NavLink>)}</div>
    </nav>
    <main className="mx-auto max-w-5xl px-4 py-7 md:px-6">
      <Routes>
        <Route index element={<TracksHome />} />
        <Route path="basics" element={<BasicsList />} />
        <Route path="basics/:id" element={<BasicLessonPage />} />
        <Route path="depth" element={<Home />} />
        <Route path="essentials" element={<Home interviews />} />
        <Route path="interviews" element={<InterviewBankPage />} />
        <Route path="interviews/mock" element={<MockInterviewPage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="learn/:id" element={<TopicPage />} />
        <Route path="inside" element={<Home inside />} />
        <Route path="inside/:id" element={<TopicPage inside />} />
        <Route path="drills" element={<Home drills />} />
        <Route path="drills/:id" element={<DrillPage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="method" element={<MethodPage />} />
        <Route path="*" element={<CatchAll />} />
      </Routes>
    </main>
  </div>;
}
