import { useState } from 'react';
import { Link, NavLink, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { BrainCircuit, ArrowRight, BookOpen, FlaskConical, Layers, MessagesSquare, RotateCcw } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Button, Callout, Card, CodeBlock, Tag } from '@/shared/ui';
import { useReportProgress } from '@/shared/progress';
import { LESSONS, SOURCES } from './curriculum';
import { INTERVIEWS } from './interviews';
import type { Lesson, Level } from './types';
import { DESIGNS, Designs } from './builders';
import { LABS, Labs } from './labs';
import { useAI } from './store';

const LEVELS: Level[] = ['SDE-1', 'SDE-2', 'SDE-3'];
const quizId = (lesson: Lesson, i: number) => `${lesson.id}:${i}`;
function Reporter() {
  const state = useAI();
  const done = LESSONS.filter((l) => l.quiz.every((_, i) => state.reviews[quizId(l, i)]?.correct));
  const due = LESSONS.flatMap((l) => l.quiz.map((q, i) => ({ l, q, id: quizId(l, i) }))).filter(({ id }) => state.reviews[id]?.due <= Date.now());
  const next = LESSONS.find((l) => !done.includes(l)) ?? LESSONS[0];
  useReportProgress('ai', {
    completed: done.length, total: LESSONS.length, unit: 'lessons', dueForReview: due.length,
    detail: `${Object.keys(state.learned).length} visual lessons explored · ${LABS.filter((l) => state.labs[l.id]).length}/${LABS.length} lab reflections`,
    resume: { label: next.title, path: `/ai/learn/${next.id}` },
    reviews: due.slice(0, 5).map(({ l }) => ({ label: l.title, path: '/ai/review', kind: 'review', minutes: 2 })),
    nextSteps: [{ label: next.title, path: `/ai/learn/${next.id}`, kind: 'learn', minutes: 15 }],
  });
  return null;
}
function Home() {
  const state = useAI();
  const [level, setLevel] = useState('All');
  const next = LESSONS.find((l) => !state.learned[l.id]) ?? LESSONS[0];
  const completed = LESSONS.filter((l) => l.quiz.every((_, i) => state.reviews[quizId(l, i)]?.correct)).length;
  return <div className="space-y-8">
    <header className="relative overflow-hidden rounded-2xl border border-accent/20 bg-accent/5 p-5 sm:p-8">
      <div className="max-w-3xl space-y-4"><p className="eyebrow flex items-center gap-2"><BrainCircuit size={18} /> From first principles to production</p><h1 className="font-mono text-3xl font-semibold sm:text-4xl">AI, with the lid open.</h1><p className="leading-relaxed text-muted">Understand the machine, not just the API. Start with a dot on a chart. Build a neural network, open a transformer, and design reliable AI systems. No prior AI knowledge needed.</p>
        <div className="flex flex-wrap gap-2"><Tag>{LESSONS.length} visual lessons</Tag><Tag>{LABS.length} hands-on labs</Tag><Tag>{INTERVIEWS.length} interview patterns</Tag><Tag>{DESIGNS.length} system designs</Tag></div>
        <Link to={`/ai/learn/${next.id}`} className="inline-flex items-center gap-2 rounded bg-ink px-4 py-3 font-mono text-sm text-paper">Start / continue learning <ArrowRight size={16} /></Link>
      </div>
    </header>
    <div className="grid gap-3 sm:grid-cols-3">{[
      ['01', 'Build intuition · SDE-1', 'Data, mathematics, ML, neural networks and transformer internals. Read the story, trace the code, then retrieve it from memory.'],
      ['02', 'Engineer systems · SDE-2/3', 'Serving, evaluation, privacy, reliable tools and design tradeoffs. Learn where models fit inside ordinary software systems.'],
      ['03', 'Practice and retain', 'Predict before reveal. Experiment with one variable. Mix interview topics. Review after a gap, not just immediately.'],
    ].map(([n, title, text]) => <Card key={n} className="space-y-2"><p className="font-mono text-2xl text-accent">{n}</p><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted">{text}</p></Card>)}</div>
    <Callout tone="tip" title="Your 20-minute learning loop">Recall one due question (3 min), learn one mechanism (8 min), run one experiment (6 min), explain a tradeoff aloud (3 min). Progress is local to this browser. {completed}/{LESSONS.length} lessons have all latest quiz answers correct. Exploring is not the same as mastery.</Callout>
    <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-mono text-xl font-semibold">Your course map</h2><div className="flex flex-wrap gap-2">{['All', ...LEVELS].map((l) => <Button key={l} active={l === level} onClick={() => setLevel(l)} size="sm">{l}</Button>)}</div></div>
      {[...new Set(LESSONS.map((l) => l.unit))].map((unit) => {
        const lessons = LESSONS.filter((l) => l.unit === unit && (level === 'All' || l.level === level));
        return lessons.length > 0 && <section key={unit} className="space-y-3"><h3 className="eyebrow">{unit}</h3><div className="grid gap-3 md:grid-cols-2">{lessons.map((lesson) => <Link key={lesson.id} to={`/ai/learn/${lesson.id}`}><Card interactive className="h-full space-y-2"><div className="flex items-center justify-between gap-2"><Tag>{lesson.level}</Tag><span className="text-xs text-muted">{state.learned[lesson.id] ? '✓ Visual explored' : `${LESSONS.indexOf(lesson) + 1} · 12–18 min`}</span></div><h4 className="font-mono text-sm font-semibold">{lesson.title}</h4><p className="text-sm text-muted">{lesson.why}</p></Card></Link>)}</div></section>;
      })}
    </section>
    <Card className="space-y-3"><h2 className="font-semibold">Scope and honest expectations</h2><p className="text-sm text-muted">This is an engineering foundation and interview practice course, not a claim to cover every research specialty or guarantee an interview outcome. Roles differ: use the deeper lessons and references to explore your target role. Simulations show mechanisms, not production-scale model quality. Begin with basic programming; the course explains the AI mathematics as you go.</p><Link className="text-sm text-accent underline" to="/ai/references">Official references and learning method →</Link></Card>
  </div>;
}
function Question({ lesson, index, review = false }: { lesson: Lesson; index: number; review?: boolean }) {
  const state = useAI(), q = lesson.quiz[index];
  const [answer, setAnswer] = useState<number | null>(null);
  return <Card className="space-y-4"><Tag>{review ? 'Spaced retrieval' : 'Quiz after teaching'}</Tag><h3 className="font-semibold">{q.prompt}</h3><div className="grid gap-2">{q.options.map((option, i) => <Button key={option} disabled={answer !== null} active={answer === i} className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left" onClick={() => { setAnswer(i); state.grade(quizId(lesson, index), i === q.answer); }}>{String.fromCharCode(65 + i)}. {option}</Button>)}</div>
    {answer !== null && <div role="status"><Callout tone={answer === q.answer ? 'ok' : 'warn'} title={answer === q.answer ? 'Correct — now explain why' : `Not yet. Answer: ${q.options[q.answer]}`}>{q.why} {answer === q.answer ? 'Review is scheduled after a gap.' : 'This question returns in 10 minutes. Revisit the mechanism before retrying.'}</Callout></div>}
  </Card>;
}
function LessonBody({ lesson }: { lesson: Lesson }) {
  const reducedMotion = useReducedMotion();
  const state = useAI(), [step, setStep] = useState(0), [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const [prediction, setPrediction] = useState(''), [quizOpen, setQuizOpen] = useState(false);
  const frame = lesson.steps[step], index = LESSONS.indexOf(lesson);
  const go = (n: number) => {
    setStep(n); const visits = new Set([...seen, n]); setSeen(visits);
    if (visits.size === lesson.steps.length) state.learn(lesson.id);
  };
  const unlocked = seen.size === lesson.steps.length || !!state.learned[lesson.id];
  return <article className="space-y-8">
    <header className="space-y-3"><Link to="/ai" className="text-sm underline">← Course map · {lesson.unit}</Link><div><Tag>{lesson.level}</Tag></div><h1 className="font-mono text-2xl font-semibold sm:text-3xl">{lesson.title}</h1><p className="text-sm text-muted">Read → picture → predict → step → explain → quiz. You are here to understand, not memorize labels.</p></header>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">1. Why does this exist?</h2><Callout tone="info" title="The engineering problem">{lesson.why}</Callout></section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">2. Explained simply</h2>{lesson.explain.map((p) => <p key={p} className="max-w-3xl text-sm leading-7">{p}</p>)}<Card><h3 className="eyebrow mb-3">New words, decoded</h3><dl className="grid gap-4 sm:grid-cols-2">{lesson.terms.map(([term, meaning]) => <div key={term}><dt className="font-mono text-sm font-semibold text-accent">{term}</dt><dd className="mt-1 text-sm text-muted">{meaning}</dd></div>)}</dl></Card></section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">3. An everyday analogy</h2><Callout tone="tip">{lesson.analogy}</Callout></section>
    <section className="space-y-4"><h2 className="font-mono text-lg font-semibold">4. Open the mechanism</h2><label className="block space-y-2 text-sm"><span>Before Next: predict what changes in the picture (ungraded).</span><input aria-label="Lesson prediction" className="w-full rounded border border-line bg-surface p-3" value={prediction} onChange={(e) => setPrediction(e.target.value)} placeholder="I expect ... because ..." /></label>
      <div className="grid gap-4 xl:grid-cols-2"><div className="min-w-0 space-y-2"><p className="eyebrow">Conceptual JavaScript · highlighted line ↔ visual step</p><CodeBlock language="javascript" code={lesson.code} highlightLines={[frame.line]} /><p className="text-xs text-muted">Teaching snippets omit infrastructure; use the labs for runnable browser computations.</p></div>
        <Card className="min-w-0 space-y-5"><div className="flex items-center justify-between gap-2"><h3 className="font-mono font-semibold">{frame.title}</h3><Tag>{step + 1}/{lesson.steps.length}</Tag></div>
          <div className="grid gap-3" aria-label="Mechanism flow">{frame.values.map((box, i) => <motion.div key={`${step}-${i}`} initial={reducedMotion ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: reducedMotion ? 0 : i * 0.08 }} className={`flex min-h-14 items-center gap-3 rounded-xl border p-3 ${i === frame.values.length - 1 ? 'border-accent/40 bg-accent/10' : 'border-line bg-sunken'}`}><span aria-hidden="true" className="font-mono text-lg text-accent">{i + 1} →</span><span className="break-words font-mono text-sm">{box}</span></motion.div>)}</div>
          <p aria-live="polite" className="min-h-16 text-sm leading-relaxed">{frame.detail}</p>
          <div className="flex justify-between gap-2"><Button disabled={step === 0} onClick={() => go(step - 1)}>Previous</Button><Button disabled={step === lesson.steps.length - 1} onClick={() => go(step + 1)}>Next</Button></div>
          <p className="text-xs text-muted">{seen.size}/{lesson.steps.length} steps explored. Code and picture change together; use Previous to retrace the mechanism.</p>
        </Card>
      </div>
    </section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">5. Explain it back</h2><p className="text-sm text-muted">Hide the picture. Describe what each highlighted line changes, why it is needed, and what breaks if it is removed. Reopen the picture to check. Then connect this idea to an earlier lesson.</p></section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">6. Common mistakes</h2><div className="grid gap-3">{lesson.mistakes.map(([wrong, right]) => <Card key={wrong} className="grid gap-3 sm:grid-cols-2"><p className="text-sm"><strong className="text-bad">Avoid: </strong>{wrong}</p><p className="text-sm"><strong className="text-ok">Instead: </strong>{right}</p></Card>)}</div></section>
    <section className="space-y-4"><h2 className="font-mono text-lg font-semibold">7. Retrieve it from memory</h2>{!unlocked ? <Callout title="Teach first" tone="warn">Step through every visual frame before opening the quiz.</Callout> : !quizOpen ? <Button variant="primary" onClick={() => setQuizOpen(true)}>I have studied this — open quiz</Button> : lesson.quiz.map((_, i) => <Question key={i} lesson={lesson} index={i} />)}</section>
    <div className="flex flex-wrap gap-4 text-sm"><Link className="text-accent underline" to={lesson.lab ? `/ai/labs/${lesson.lab}` : '/ai/labs'}>{lesson.lab ? 'Try the related experiment' : 'Experiment arcade'}</Link><Link className="text-accent underline" to={`/ai/interviews?lesson=${lesson.id}`}>Related interview questions</Link></div>
    <nav aria-label="Lesson navigation" className="flex flex-wrap justify-between gap-3">{index > 0 ? <Link className="text-sm underline" to={`/ai/learn/${LESSONS[index - 1].id}`}>← Previous lesson</Link> : <span />}{index < LESSONS.length - 1 && <Link className="text-sm text-accent underline" to={`/ai/learn/${LESSONS[index + 1].id}`}>Next: {LESSONS[index + 1].title} →</Link>}</nav>
  </article>;
}
function LessonRoute() {
  const { id } = useParams(), lesson = LESSONS.find((l) => l.id === id);
  return lesson ? <LessonBody key={lesson.id} lesson={lesson} /> : <NotFound />;
}
function Interviews() {
  const [level, setLevel] = useState<Level>('SDE-1'), [search, setSearch] = useState('');
  const [params] = useSearchParams(), filterLesson = params.get('lesson');
  const questions = INTERVIEWS.filter((q) => (filterLesson ? q.lesson === filterLesson : q.level === level) && `${q.question} ${q.answer}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">Interview dojo</h1><p className="text-muted">Common AI engineering interview patterns, written in our own words; not a measured frequency ranking. SDE-1 explains mechanisms, SDE-2 applies tradeoffs, SDE-3 defends systems under constraints. Say your answer before opening the model answer.</p>
    {filterLesson ? <Link className="text-sm underline" to="/ai/interviews">Clear lesson filter</Link> : <div className="flex flex-wrap gap-2">{LEVELS.map((l) => <Button key={l} active={l === level} onClick={() => setLevel(l)}>{l}</Button>)}</div>}
    <label className="block text-sm">Search questions<input aria-label="Search interview questions" value={search} onChange={(e) => setSearch(e.target.value)} className="mt-2 w-full rounded border border-line bg-surface p-3" placeholder="Try attention, leakage, latency..." /></label>
    <p className="text-xs text-muted">{questions.length} questions</p>{questions.map((q) => <Card key={q.question} className="space-y-3"><Tag>{q.level}</Tag><h2 className="font-semibold">{q.question}</h2><details><summary className="cursor-pointer text-sm text-accent">I answered aloud — reveal model answer</summary><p className="mt-3 text-sm leading-7">{q.answer}</p></details><Link className="inline-block text-sm underline" to={`/ai/learn/${q.lesson}`}>Learn the mechanism →</Link></Card>)}
    {!questions.length && <Callout tone="info">No matching questions. Clear or change your search.</Callout>}
  </div>;
}
function Review() {
  const state = useAI(), [now] = useState(Date.now);
  const [queue] = useState(() => LESSONS.flatMap((lesson) => lesson.quiz.map((_, index) => ({ lesson, index, id: quizId(lesson, index) })))
    .filter(({ id }) => state.reviews[id]?.due <= now).sort((a, b) => state.reviews[a.id].due - state.reviews[b.id].due).slice(0, 12));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">Spaced review campfire</h1><p className="text-muted">Recall before reopening the lesson. Correct answers return after 1, 2, 4... up to 30 days. Misses return in 10 minutes. This session holds at most 12 due questions, across topics; reload to start a fresh due queue.</p>
    {queue.length ? queue.map(({ lesson, index, id }) => <section key={id} className="space-y-2"><Link className="text-sm text-accent underline" to={`/ai/learn/${lesson.id}`}>{lesson.title}</Link><Question lesson={lesson} index={index} review /></section>) : <Callout tone="ok" title="No questions due yet">Finish a lesson quiz to seed your review queue. Until then, try one experiment or explain yesterday’s idea without looking.</Callout>}
  </div>;
}
function References() {
  return <div className="space-y-6"><h1 className="font-mono text-2xl">References and learning method</h1><Card className="space-y-3"><h2 className="font-semibold">Build a mental model, then test it</h2><p className="text-sm leading-7">Worked examples reduce the load of learning many new ideas at once. Predicting a small change makes gaps visible. Retrieval practice means trying to remember without looking. Spacing means returning after a delay; interleaving means mixing related topics rather than repeating one type. None guarantees retention: explain, experiment and revisit what you miss.</p><p className="text-sm leading-7">The course uses code-synced visual steps, optional predictions, feedback after teaching, local review scheduling and self-assessed lab reflections. Badges acknowledge practice, not professional certification. Math and neural-network labs execute locally; every simplified lab labels its assumptions.</p></Card>
    <h2 className="font-mono text-lg">Go deeper with primary references</h2><div className="grid gap-3 sm:grid-cols-2">{SOURCES.map(([title, url]) => <a key={url} href={url} target="_blank" rel="noreferrer"><Card interactive className="h-full"><h3 className="font-semibold">{title} ↗</h3><p className="mt-2 break-all text-xs text-muted">{url}</p></Card></a>)}</div>
  </div>;
}
function NotFound() { return <Callout title="Unknown AI course page" tone="warn"><Link className="underline" to="/ai">Return to the course map</Link></Callout>; }
function LabRoute() { const { id } = useParams(); return id && !LABS.some((l) => l.id === id) ? <NotFound /> : <Labs key={id ?? 'all'} id={id} />; }
function DesignRoute() { const { id } = useParams(); return id && !DESIGNS.some((d) => d.id === id) ? <NotFound /> : <Designs key={id ?? 'all'} id={id} />; }
export default function AI() {
  return <div className="mx-auto max-w-6xl space-y-6">
    <Reporter /><nav aria-label="AI course" className="flex flex-wrap gap-2 border-b border-line pb-4">{[
      ['/ai', 'Course map', BookOpen], ['/ai/labs', 'Labs', FlaskConical], ['/ai/designs', 'System design', Layers], ['/ai/interviews', 'Interviews', MessagesSquare], ['/ai/review', 'Review', RotateCcw],
    ].map(([path, label, Icon]) => {
      const Symbol = Icon;
      return typeof path === 'string' && typeof label === 'string' && typeof Symbol !== 'string' && <NavLink key={path} to={path} end={path === '/ai'} className={({ isActive }) => `inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${isActive ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-muted'}`}><Symbol size={15} />{label}</NavLink>;
    })}</nav>
    <Routes><Route index element={<Home />} /><Route path="basics" element={<Home />} /><Route path="learn/:id" element={<LessonRoute />} /><Route path="labs" element={<LabRoute />} /><Route path="labs/:id" element={<LabRoute />} /><Route path="designs" element={<DesignRoute />} /><Route path="designs/:id" element={<DesignRoute />} /><Route path="interviews" element={<Interviews />} /><Route path="review" element={<Review />} /><Route path="references" element={<References />} /><Route path="*" element={<NotFound />} /></Routes>
  </div>;
}
