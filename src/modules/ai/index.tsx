import { useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { BrainCircuit, ArrowRight, BookOpen, FlaskConical, Layers, MessagesSquare, RotateCcw } from 'lucide-react';
import { Button, Callout, Card, Tag } from '@/shared/ui';
import { useReportProgress } from '@/shared/progress';
import { LESSONS, SOURCES } from './curriculum';
import { INTERVIEWS } from './interviews';
import type { Level } from './types';
import { DESIGNS, Designs } from './builders';
import { LABS, Labs } from './labs';
import { GatedAnswer, LessonBody, Question, quizId } from './lesson';
import RoleCourse from './roles';
import { ROLE_COURSES } from './roles/catalog';
import { useAI } from './store';
import { aiDueReviews, aiSchedule } from './reviewPlan';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';

const LEVELS: Level[] = ['SDE-1', 'SDE-2', 'SDE-3'];
export function ProgressReporter() {
  const state = useAI();
  const done = LESSONS.filter((l) => l.quiz.every((_, i) => state.reviews[quizId(l, i)]?.correct));
  const due = aiDueReviews(state.reviews);
  const next = LESSONS.find((l) => !done.includes(l)) ?? LESSONS[0];
  useReportProgress('ai', {
    completed: done.length, total: LESSONS.length, unit: 'lessons', dueForReview: due.count,
    detail: `${LESSONS.filter((l) => state.learned[l.id]).length} visual lessons explored · ${LABS.filter((l) => state.labs[l.id]).length}/${LABS.length} lab reflections`,
    resume: { label: next.title, path: `/ai/learn/${next.id}` },
    reviews: due.items.slice(0, 5),
    schedule: aiSchedule(state.reviews),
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
    <section className="space-y-3"><div><h2 className="font-mono text-xl font-semibold">Choose a practical role course</h2><p className="mt-2 text-sm text-muted">New to AI? Start with your existing engineering skills. These are separate paths; the general AI course remains below.</p></div><div className="grid gap-3 md:grid-cols-2">{(['backend', 'data'] as const).map((role) => <Link key={role} to={`/ai/${role}`}><Card interactive className="h-full space-y-3"><Tag>Beginner-friendly · SDE-1 to SDE-3</Tag><h3 className="font-mono font-semibold">{ROLE_COURSES[role].title}</h3><p className="text-sm text-muted">{ROLE_COURSES[role].description}</p><span className="text-sm text-accent">Open {ROLE_COURSES[role].short.toLowerCase()} course →</span></Card></Link>)}</div></section>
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
function LessonRoute() {
  const { id } = useParams(), lesson = LESSONS.find((l) => l.id === id);
  return lesson ? <LessonBody key={lesson.id} lesson={lesson} /> : <NotFound id={id ?? ''} />;
}
function Interviews() {
  const [level, setLevel] = useState<Level>('SDE-1'), [search, setSearch] = useState('');
  const [params] = useSearchParams(), filterLesson = params.get('lesson');
  const questions = INTERVIEWS.filter((q) => (filterLesson ? q.lesson === filterLesson : q.level === level) && `${q.question} ${q.answer}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">Interview dojo</h1><p className="text-muted">Common AI engineering interview patterns, written in our own words; not a measured frequency ranking. SDE-1 explains mechanisms, SDE-2 applies tradeoffs, SDE-3 defends systems under constraints. Write your answer first (15+ words); the model answer unlocks after your attempt.</p>
    {filterLesson ? <Link className="text-sm underline" to="/ai/interviews">Clear lesson filter</Link> : <div className="flex flex-wrap gap-2">{LEVELS.map((l) => <Button key={l} active={l === level} onClick={() => setLevel(l)}>{l}</Button>)}</div>}
    <label className="block text-sm">Search questions<input aria-label="Search interview questions" value={search} onChange={(e) => setSearch(e.target.value)} className="mt-2 w-full rounded border border-line bg-surface p-3" placeholder="Try attention, leakage, latency..." /></label>
    <p className="text-xs text-muted">{questions.length} questions</p>{questions.map((q) => <Card key={q.question} className="space-y-3"><Tag>{q.level}</Tag><h2 className="font-semibold">{q.question}</h2><GatedAnswer label={`My answer: ${q.question}`} answer={q.answer} reveal="Compare with the model answer" /><Link className="inline-block text-sm underline" to={`/ai/learn/${q.lesson}`}>Learn the mechanism →</Link></Card>)}
    {!questions.length && <Callout tone="info">No matching questions. Clear or change your search.</Callout>}
  </div>;
}
function Review() {
  const state = useAI(), [now] = useState(Date.now);
  const [queue] = useState(() => LESSONS.flatMap((lesson) => lesson.quiz.map((_, index) => ({ lesson, index, id: quizId(lesson, index) })))
    .filter(({ id }) => state.reviews[id]?.due <= now).sort((a, b) => state.reviews[a.id].due - state.reviews[b.id].due).slice(0, 12));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">Spaced review campfire</h1><p className="text-muted">Recall before reopening the lesson. Correct answers return after 1, 3, 7 and then 21 days. Misses return in 10 minutes. This session holds at most 12 due questions, across topics; reload to start a fresh due queue.</p>
    {queue.length ? queue.map(({ lesson, index, id }) => <section key={id} className="space-y-2"><Link className="text-sm text-accent underline" to={`/ai/learn/${lesson.id}`}>{lesson.title}</Link><Question lesson={lesson} index={index} review /></section>) : <Callout tone="ok" title="No questions due yet">Finish a lesson quiz to seed your review queue. Until then, try one experiment or explain yesterday’s idea without looking.</Callout>}
  </div>;
}
function References() {
  return <div className="space-y-6"><h1 className="font-mono text-2xl">References and learning method</h1><Card className="space-y-3"><h2 className="font-semibold">Build a mental model, then test it</h2><p className="text-sm leading-7">Worked examples reduce the load of learning many new ideas at once. Predicting a small change makes gaps visible. Retrieval practice means trying to remember without looking. Spacing means returning after a delay; interleaving means mixing related topics rather than repeating one type. None guarantees retention: explain, experiment and revisit what you miss.</p><p className="text-sm leading-7">The course uses code-synced visual steps, optional predictions, feedback after teaching, local review scheduling and self-assessed lab reflections. Badges acknowledge practice, not professional certification. Math and neural-network labs execute locally; every simplified lab labels its assumptions.</p></Card>
    <h2 className="font-mono text-lg">Go deeper with primary references</h2><div className="grid gap-3 sm:grid-cols-2">{SOURCES.map(([title, url]) => <a key={url} href={url} target="_blank" rel="noreferrer"><Card interactive className="h-full"><h3 className="font-semibold">{title} ↗</h3><p className="mt-2 break-all text-xs text-muted">{url}</p></Card></a>)}</div>
  </div>;
}
const AI_PAGES = [['basics', 'Basics'], ['backend', 'Backend course'], ['data', 'Data course'], ['labs', 'Labs'], ['designs', 'System design'], ['interviews', 'Interviews'], ['review', 'Review'], ['references', 'References']]
  .map(([id, title]) => ({ id, title, to: `/ai/${id}` }));
const AI_CATALOG = [
  ...AI_PAGES,
  ...LESSONS.map((l) => ({ id: l.id, title: l.title, to: `/ai/learn/${l.id}` })),
  ...LABS.map((l) => ({ id: l.id, title: l.title, to: `/ai/labs/${l.id}` })),
  ...DESIGNS.map((d) => ({ id: d.id, title: d.title, to: `/ai/designs/${d.id}` })),
];
function NotFound({ noun = 'Lesson', id }: { noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo="/ai" homeLabel="the AI course map" candidates={AI_CATALOG} className="max-w-2xl py-6" />;
}
function LabRoute() { const { id } = useParams(); return id && !LABS.some((l) => l.id === id) ? <NotFound noun="Lab" id={id} /> : <Labs key={id ?? 'all'} id={id} />; }
function DesignRoute() { const { id } = useParams(); return id && !DESIGNS.some((d) => d.id === id) ? <NotFound noun="Design" id={id} /> : <Designs key={id ?? 'all'} id={id} />; }
export default function AI() {
  const { pathname } = useLocation();
  const inRoleCourse = /^\/ai\/(?:backend|data)(?:\/|$)/.test(pathname);
  return <div className="mx-auto max-w-6xl space-y-6">
    <ProgressReporter /><nav aria-label="AI course" className="flex flex-wrap gap-2 border-b border-line pb-4">{[
      ['/ai', 'General course', BookOpen], ['/ai/backend', 'Backend course', BookOpen], ['/ai/data', 'Data course', BookOpen],
      ...(!inRoleCourse ? [['/ai/labs', 'Labs', FlaskConical], ['/ai/designs', 'System design', Layers], ['/ai/interviews', 'Interviews', MessagesSquare], ['/ai/review', 'Review', RotateCcw]] : []),
    ].map(([path, label, Icon]) => {
      const Symbol = Icon;
      return typeof path === 'string' && typeof label === 'string' && typeof Symbol !== 'string' && <NavLink key={path} to={path} end={path === '/ai'} className={({ isActive }) => `inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs ${isActive ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-muted'}`}><Symbol size={15} />{label}</NavLink>;
    })}</nav>
    <Routes><Route index element={<Home />} /><Route path="basics" element={<Home />} /><Route path="backend/*" element={<RoleCourse key="backend" role="backend" />} /><Route path="data/*" element={<RoleCourse key="data" role="data" />} /><Route path="learn/:id" element={<LessonRoute />} /><Route path="labs" element={<LabRoute />} /><Route path="labs/:id" element={<LabRoute />} /><Route path="designs" element={<DesignRoute />} /><Route path="designs/:id" element={<DesignRoute />} /><Route path="interviews" element={<Interviews />} /><Route path="review" element={<Review />} /><Route path="references" element={<References />} /><Route path="*" element={<NotFound noun="Page" />} /></Routes>
  </div>;
}
