import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Briefcase, CheckCircle2, GraduationCap, Layers } from 'lucide-react';
import { Button, buttonClass, Callout, Card, ProgressBar, Tag } from '@/shared/ui';
import { TOPICS, topicById } from '../data';
import { mastered, useJava } from '../store';
import { BASICS, basicById, basicUnits } from './index';
import { INTERVIEW_BANK, INTERVIEW_SOURCES, type InterviewQuestion } from './interviews';
import { basicPath } from './lesson';
import { useBasics } from './store';
import { WHATS_NEW_SOURCES, WHATS_NEW_UNIT } from './whats-new';

const base = '/java-spring';

export function TracksHome() {
  const basics = useBasics();
  const java = useJava();
  const done = BASICS.filter((l) => basics.done[l.id]).length;
  const deep = TOPICS.filter((t) => mastered(t, java)).length;
  const ready = Object.values(basics.interviewOk).filter(Boolean).length;
  const nextLesson = BASICS.find((l) => !basics.done[l.id]) ?? BASICS[0];
  const last = basics.last ? basicById(basics.last) : undefined;
  const tracks = [
    { icon: <GraduationCap size={20} />, step: 'Track 1 · start here', title: 'Basics', to: `${base}/basics`, progress: [done, BASICS.length] as const,
      text: `${BASICS.length} lessons from "how Java runs" to Spring Security and what changed in Java 25 and Spring Boot 4. Each one teaches first: why, simple explanation, analogy, a step-by-step picture synced to code, common mistakes. Only then a short quiz.` },
    { icon: <Layers size={20} />, step: 'Track 2 · after Basics', title: 'SDE-2 / SDE-3 depth', to: `${base}/depth`, progress: [deep, TOPICS.length] as const,
      text: 'Internals, production incidents and senior interview follow-ups: JMM, GC tuning, transactions, JPA, the security filter chain. Each topic links back to the Basics it needs.' },
    { icon: <Briefcase size={20} />, step: 'Track 3 · interview prep', title: 'Most-asked questions by experience', to: `${base}/interviews`, progress: [ready, INTERVIEW_BANK.length] as const,
      text: '0–2, 2–5 and 5+ years. Questions that show up again and again in real interviews, with simple model answers, the usual follow-up, and a link to the lesson.' },
  ];
  return <div className="space-y-6">
    <header className="space-y-3">
      <p className="eyebrow">Java & Spring Boot · from 1 year of experience to SDE-3</p>
      <h1 className="font-mono text-2xl font-semibold">See what the machine is doing, then explain it</h1>
      <p className="max-w-3xl text-sm leading-relaxed text-muted">Code hides what happens inside the computer. Every lesson here draws it: memory boxes, arrows between objects, threads side by side, requests moving through Spring. You learn first. The quiz comes after.</p>
    </header>
    <Link to={`${base}/basics/${(last && !basics.done[last.id] ? last : nextLesson).id}`}>
      <Card interactive className="flex items-center gap-3"><BookOpen size={18} className="text-accent" />
        <div className="flex-1"><p className="eyebrow">{done ? 'Continue' : 'Start here'}</p><p className="font-mono text-sm font-semibold">{(last && !basics.done[last.id] ? last : nextLesson).title}</p></div>
        <ArrowRight size={16} className="text-accent" /></Card>
    </Link>
    <div className="grid gap-4 md:grid-cols-3">{tracks.map((t) => <Link key={t.title} to={t.to}>
      <Card interactive className="flex h-full flex-col gap-3">
        <div className="flex items-center gap-2 text-accent">{t.icon}<p className="eyebrow">{t.step}</p></div>
        <h2 className="font-mono text-lg font-semibold">{t.title}</h2>
        <p className="flex-1 text-sm text-muted">{t.text}</p>
        <ProgressBar value={t.progress[0]} max={t.progress[1]} ariaLabel={`${t.title} progress`} />
        <p className="text-xs text-muted">{t.progress[0]}/{t.progress[1]}</p>
      </Card>
    </Link>)}</div>
    <Callout tone="tip" title="A simple 25-minute session">
      <p className="text-sm">5 min: answer what is due in Review. 15 min: one Basics lesson, start to finish, stepping through the picture slowly. 5 min: close the screen and explain the lesson out loud as if to a friend. Come back tomorrow; reviewing after a gap is what makes it stay.</p>
    </Callout>
  </div>;
}

export function BasicsList() {
  const state = useBasics();
  const [track, setTrack] = useState<'All' | 'Java' | 'Spring'>('All');
  const done = BASICS.filter((l) => state.done[l.id]).length;
  return <div className="space-y-6">
    <header className="space-y-3">
      <p className="eyebrow">Track 1 · Basics · teach first, then quiz</p>
      <h1 className="font-mono text-2xl font-semibold">Java & Spring Boot basics, with pictures</h1>
      <p className="max-w-3xl text-sm text-muted">Go in order. Each lesson assumes only the lessons before it. Every new word is explained the first time it appears.</p>
      <div className="flex flex-wrap items-center gap-3"><Tag tone="accent">{done}/{BASICS.length} lessons complete</Tag>
        <div className="flex gap-2">{(['All', 'Java', 'Spring'] as const).map((t) => <Button key={t} size="sm" active={track === t} onClick={() => setTrack(t)}>{t}</Button>)}</div></div>
    </header>
    {basicUnits(track === 'All' ? undefined : track).map(([unit, lessons]) => <section key={unit} className="space-y-3">
      <h2 className="font-mono text-base font-semibold">{unit}</h2>
      <div className="grid gap-3 md:grid-cols-2">{lessons.map((lesson) => <Link key={lesson.id} to={basicPath(lesson)}>
        <Card interactive className="h-full space-y-2">
          <div className="flex items-center gap-2"><Tag tone={lesson.track === 'Java' ? 'info' : 'violet'}>{lesson.track}</Tag>
            <span className="ml-auto text-xs text-muted">{state.done[lesson.id] ? 'Complete' : state.learned[lesson.id] ? 'Quiz pending' : `${lesson.scenes.length} visual steps`}</span>
            {state.done[lesson.id] && <CheckCircle2 size={16} className="text-ok" />}</div>
          <h3 className="font-mono text-sm font-semibold">{lesson.title}</h3>
          <p className="text-sm text-muted">{lesson.summary}</p>
        </Card>
      </Link>)}</div>
      {unit === WHATS_NEW_UNIT && <details className="text-xs text-muted"><summary className="cursor-pointer">Official sources for this unit</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">{WHATS_NEW_SOURCES.map((s) => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
      </details>}
    </section>)}
  </div>;
}

const BANDS: { id: InterviewQuestion['band']; label: string; focus: string }[] = [
  { id: '0-2', label: '0–2 years', focus: 'Definitions and "what is the difference" questions. Answer clearly, with one small example.' },
  { id: '2-5', label: '2–5 years', focus: 'How it works inside and why it fails. Expect "what happens if…" follow-ups and real bugs you have fixed.' },
  { id: '5+', label: '5+ years', focus: 'Tradeoffs, production incidents and design choices. Say what you would measure, and what each option costs.' },
];

function QuestionCard({ item, id }: { item: InterviewQuestion; id: string }) {
  const state = useBasics();
  const [open, setOpen] = useState(false);
  const lesson = basicById(item.lesson);
  const deep = item.deep ? topicById(item.deep) : undefined;
  return <Card className="space-y-3">
    <div className="flex items-start gap-2">
      <Tag tone={lesson?.track === 'Spring' ? 'violet' : 'info'}>{lesson?.track ?? 'Java'}</Tag>
      <h3 className="flex-1 font-mono text-sm font-semibold">{item.q}</h3>
      {state.interviewOk[id] && <CheckCircle2 size={16} className="text-ok" />}
    </div>
    {!open ? <Button size="sm" onClick={() => setOpen(true)}>Answer out loud first, then show the model answer</Button> : <div className="space-y-3">
      <p className="text-sm leading-relaxed">{item.a}</p>
      {item.followup && <p className="text-sm text-muted"><strong>Likely follow-up:</strong> {item.followup}</p>}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        {lesson && <Link to={basicPath(lesson)} className="text-accent underline">Learn it: {lesson.title.split(':')[0]}</Link>}
        {deep && <Link to={`${base}/learn/${deep.id}`} className="text-accent underline">Go deeper: {deep.title.split(':')[0]}</Link>}
        <Button size="xs" active={!!state.interviewOk[id]} onClick={() => state.markInterview(id, !state.interviewOk[id])}>{state.interviewOk[id] ? 'Marked: I can answer this' : 'I can answer this'}</Button>
      </div>
    </div>}
  </Card>;
}

export function InterviewBankPage() {
  const [band, setBand] = useState<InterviewQuestion['band']>('0-2');
  const [track, setTrack] = useState<'All' | 'Java' | 'Spring'>('All');
  const current = BANDS.find((b) => b.id === band)!;
  const items = INTERVIEW_BANK.map((item, i) => ({ item, id: `${item.band}:${i}` }))
    .filter(({ item }) => item.band === band && (track === 'All' || basicById(item.lesson)?.track === track));
  return <div className="space-y-6">
    <header className="space-y-3">
      <p className="eyebrow">Track 3 · most-asked interview questions</p>
      <h1 className="font-mono text-2xl font-semibold">Interview questions by years of experience</h1>
      <p className="max-w-3xl text-sm text-muted">Collected from widely used public interview lists and common interview reports, then rewritten in simple words. Say your answer out loud before you reveal ours. If you cannot, open the linked lesson first.</p>
    </header>
    <div className="flex flex-wrap gap-2">{BANDS.map((b) => <Button key={b.id} active={band === b.id} onClick={() => setBand(b.id)}>{b.label} · {INTERVIEW_BANK.filter((q) => q.band === b.id).length}</Button>)}</div>
    <div className="flex gap-2">{(['All', 'Java', 'Spring'] as const).map((t) => <Button key={t} size="sm" active={track === t} onClick={() => setTrack(t)}>{t}</Button>)}</div>
    <Callout tone="info" title={`What ${current.label} interviews look for`}><p className="text-sm">{current.focus}</p></Callout>
    <Card className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm"><strong>Practise under time pressure.</strong> A timed round mixes 5 questions from different lessons and shows which key points you missed.</p>
      <Link to={`${base}/interviews/mock`} className={buttonClass({ variant: 'primary', size: 'sm' })}>Start a timed mock round</Link>
    </Card>
    <div className="space-y-3">{items.map(({ item, id }) => <QuestionCard key={id} item={item} id={id} />)}</div>
    <details className="text-xs text-muted"><summary className="cursor-pointer">Where these questions come from</summary>
      <ul className="mt-2 list-disc space-y-1 pl-5">{INTERVIEW_SOURCES.map((s) => <li key={s.url}><a className="underline" href={s.url} target="_blank" rel="noreferrer">{s.title}</a></li>)}</ul>
    </details>
  </div>;
}
