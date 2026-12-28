import { useState } from 'react';
import { Link, NavLink, Route, Routes, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, FlaskConical, MessagesSquare, RotateCcw } from 'lucide-react';
import { Button, Callout, Card, Tag } from '@/shared/ui';
import { GatedAnswer, LessonBody, Question, quizId } from '../lesson';
import { useAI } from '../store';
import type { Level } from '../types';
import { ROLE_COURSES, ROLE_LABS } from './catalog';
import { ROLE_INTERVIEWS } from './interviews';
import { RoleLabs } from './labs';
import type { RoleId } from './types';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';

const LEVELS: Level[] = ['SDE-1', 'SDE-2', 'SDE-3'];

function RoleHome({ role }: { role: RoleId }) {
  const course = ROLE_COURSES[role], base = `/ai/${role}`, state = useAI();
  const [level, setLevel] = useState<Level | 'All'>('All');
  const next = course.lessons.find((lesson) => !state.learned[lesson.id]) ?? course.lessons[0];
  const complete = course.lessons.filter((lesson) => lesson.quiz.every((_, index) => state.reviews[quizId(lesson, index)]?.correct)).length;
  return <div className="space-y-8">
    <header className="relative overflow-hidden rounded-2xl border border-accent/20 bg-accent/5 p-5 sm:p-8">
      <div className="max-w-3xl space-y-4"><p className="eyebrow">A practical role-specific course · no AI specialty required</p><h1 className="font-mono text-3xl font-semibold sm:text-4xl">{course.title}</h1><p className="leading-relaxed text-muted">{course.analogy} {course.description} Every new AI term is explained in the context of a real engineering task.</p>
        <div className="flex flex-wrap gap-2"><Tag>{course.lessons.length} visual lessons</Tag><Tag>{ROLE_LABS[role].length} role labs</Tag><Tag>{ROLE_INTERVIEWS[role].length} interview questions</Tag><Tag>SDE-1 → SDE-3</Tag></div>
        <Link to={`${base}/learn/${next.id}`} className="inline-flex min-h-11 items-center gap-2 rounded bg-ink px-4 py-3 font-mono text-sm text-paper">Start / continue this course <ArrowRight size={16} /></Link>
      </div>
    </header>
    <div className="grid gap-3 md:grid-cols-3">{[
      ['01', 'Start with what you know', role === 'backend' ? 'Turn a normal API request into a checked, source-backed AI feature.' : 'Turn source documents into traceable, searchable AI data.'],
      ['02', 'Practice in the browser', 'Predict, change one setting, inspect the result and explain it back. No account or paid API required.'],
      ['03', 'Grow into system ownership', 'Move from first principles through production tradeoffs, failure recovery and senior design interviews.'],
    ].map(([number, title, text]) => <Card key={number} className="space-y-2"><p className="font-mono text-2xl text-accent">{number}</p><h2 className="font-semibold">{title}</h2><p className="text-sm text-muted">{text}</p></Card>)}</div>
    <Callout tone="tip" title="Learn, try, explain, return">Trace each picture before its quiz, try a related lab, then revisit due questions after a gap. {complete}/{course.lessons.length} lessons have all latest quiz answers correct. Progress is saved on this browser and does not replace the general AI course.</Callout>
    <section className="space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-mono text-xl font-semibold">Your role course map</h2><div className="flex flex-wrap gap-2">{(['All', ...LEVELS] as const).map((item) => <Button key={item} active={item === level} aria-pressed={item === level} onClick={() => setLevel(item)} className="min-h-11">{item}</Button>)}</div></div>
      {[...new Set(course.lessons.map((lesson) => lesson.unit))].map((unit) => {
        const lessons = course.lessons.filter((lesson) => lesson.unit === unit && (level === 'All' || lesson.level === level));
        return lessons.length > 0 && <section key={unit} className="space-y-3"><h3 className="eyebrow">{unit}</h3><div className="grid gap-3 md:grid-cols-2">{lessons.map((lesson) => <Link key={lesson.id} to={`${base}/learn/${lesson.id}`}><Card interactive className="h-full space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><Tag>{lesson.level}</Tag><span className="text-xs text-muted">{state.learned[lesson.id] ? '✓ Visual explored' : `${course.lessons.indexOf(lesson) + 1} · 12–18 min`}</span></div><h4 className="font-mono text-sm font-semibold">{lesson.title}</h4><p className="text-sm text-muted">{lesson.why}</p></Card></Link>)}</div></section>;
      })}
    </section>
    <Card className="space-y-3"><h2 className="font-semibold">Go deeper when you need to</h2><p className="text-sm text-muted">This path focuses on practical engineering, not every research specialty or a guaranteed interview outcome. The examples and role labs use local toy data or clearly labeled simulations. For model internals, mathematical foundations and more experiments, use the original general course.</p><Link className="text-sm text-accent underline" to="/ai">Explore the general AI course →</Link></Card>
  </div>;
}

function RoleLessonRoute({ role }: { role: RoleId }) {
  const { id } = useParams(), course = ROLE_COURSES[role], base = `/ai/${role}`;
  const lesson = course.lessons.find((item) => item.id === id);
  return lesson ? <LessonBody key={lesson.id} lesson={lesson} lessons={course.lessons} basePath={base} relatedLabPath={`${base}/labs/${lesson.roleLab}`} /> : <RoleNotFound role={role} id={id ?? ''} />;
}

function RoleInterview({ role }: { role: RoleId }) {
  const state = useAI(), course = ROLE_COURSES[role], base = `/ai/${role}`;
  const [level, setLevel] = useState<Level>('SDE-1'), [search, setSearch] = useState('');
  const [params] = useSearchParams(), filterLesson = params.get('lesson');
  const questions = ROLE_INTERVIEWS[role].filter((question) => (filterLesson ? question.lesson === filterLesson : question.level === level) &&
    `${question.question} ${question.answer}`.toLowerCase().includes(search.toLowerCase()));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">{course.short} interview practice</h1><p className="text-muted">Practice common role-specific engineering questions after studying their lessons. These are original examples, not a measured frequency ranking. Write your answer (15+ words), then compare it with a model answer.</p>
    {filterLesson ? <Link className="text-sm underline" to={`${base}/interviews`}>Clear lesson filter</Link> : <div className="flex flex-wrap gap-2">{LEVELS.map((item) => <Button key={item} active={item === level} aria-pressed={item === level} onClick={() => setLevel(item)} className="min-h-11">{item}</Button>)}</div>}
    <label className="block text-sm">Search questions<input aria-label="Search role interview questions" value={search} onChange={(event) => setSearch(event.target.value)} className="mt-2 w-full rounded border border-line bg-surface p-3" placeholder="Try retries, permissions, freshness..." /></label>
    <p className="text-xs text-muted">{questions.length} questions</p>
    {questions.map((question) => <Card key={question.question} className="space-y-3"><Tag>{question.level}</Tag><h2 className="font-semibold">{question.question}</h2>
      {state.learned[question.lesson] ? <GatedAnswer label={`My answer: ${question.question}`} answer={question.answer} reveal="Compare with the model answer" /> : <p className="text-sm text-muted">Study the linked visual lesson to unlock this model answer.</p>}
      <Link className="inline-block text-sm underline" to={`${base}/learn/${question.lesson}`}>Learn the mechanism →</Link></Card>)}
    {!questions.length && <Callout tone="info">No matching questions. Clear or change your search.</Callout>}
  </div>;
}

function RoleReview({ role }: { role: RoleId }) {
  const state = useAI(), base = `/ai/${role}`, [now] = useState(Date.now);
  const [queue] = useState(() => ROLE_COURSES[role].lessons.flatMap((lesson) => lesson.quiz.map((_, index) => ({ lesson, index, id: quizId(lesson, index) })))
    .filter(({ id }) => state.reviews[id]?.due <= now).sort((a, b) => state.reviews[a.id].due - state.reviews[b.id].due).slice(0, 12));
  return <div className="space-y-5"><h1 className="font-mono text-2xl">{ROLE_COURSES[role].short} spaced review</h1><p className="text-muted">After a lesson quiz, recall the answer again after a gap. Correct answers return after 1, 3, 7 and then 21 days; misses return in 10 minutes. A session mixes up to 12 due questions from this role.</p>
    {queue.length ? queue.map(({ lesson, index, id }) => <section key={id} className="space-y-2"><Link className="text-sm text-accent underline" to={`${base}/learn/${lesson.id}`}>{lesson.title}</Link><Question lesson={lesson} index={index} review /></section>) : <Callout tone="ok" title="No questions due yet">Finish a role lesson quiz to seed your review queue. Until then, try a lab or explain an earlier lesson without looking.</Callout>}
  </div>;
}

function RoleLabRoute({ role }: { role: RoleId }) {
  const { id } = useParams();
  return <RoleLabs key={`${role}:${id ?? 'all'}`} role={role} id={id} />;
}

function roleCatalog(role: RoleId) {
  const base = `/ai/${role}`;
  return [
    ...[['labs', 'Role labs'], ['interviews', 'Interview practice'], ['review', 'Spaced review']].map(([id, title]) => ({ id, title, to: `${base}/${id}` })),
    ...ROLE_COURSES[role].lessons.map((l) => ({ id: l.id, title: l.title, to: `${base}/learn/${l.id}` })),
    ...ROLE_LABS[role].map((l) => ({ id: l.id, title: l.title, to: `${base}/labs/${l.id}` })),
  ];
}

function RoleNotFound({ role, noun = 'Lesson', id }: { role: RoleId; noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo={`/ai/${role}`} homeLabel={`the ${ROLE_COURSES[role].short} course map`} candidates={roleCatalog(role)} className="max-w-2xl py-6" />;
}

export default function RoleCourse({ role }: { role: RoleId }) {
  const course = ROLE_COURSES[role], base = `/ai/${role}`;
  return <div className="space-y-6"><nav aria-label={`${course.short} AI course`} className="flex flex-wrap gap-2">{[
    [base, 'Course map', BookOpen], [`${base}/labs`, 'Role labs', FlaskConical], [`${base}/interviews`, 'Interview practice', MessagesSquare], [`${base}/review`, 'Spaced review', RotateCcw],
  ].map(([path, label, Icon]) => {
    const Symbol = Icon;
    return typeof path === 'string' && typeof label === 'string' && typeof Symbol !== 'string' && <NavLink key={path} to={path} end={path === base} className={({ isActive }) => `inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs ${isActive ? 'border-accent/40 bg-accent/10 text-accent' : 'border-line text-muted'}`}><Symbol size={15} />{label}</NavLink>;
  })}</nav>
    <Routes><Route index element={<RoleHome role={role} />} /><Route path="learn/:id" element={<RoleLessonRoute role={role} />} /><Route path="labs" element={<RoleLabRoute role={role} />} /><Route path="labs/:id" element={<RoleLabRoute role={role} />} /><Route path="interviews" element={<RoleInterview role={role} />} /><Route path="review" element={<RoleReview role={role} />} /><Route path="*" element={<RoleNotFound role={role} noun="Page" />} /></Routes>
  </div>;
}
