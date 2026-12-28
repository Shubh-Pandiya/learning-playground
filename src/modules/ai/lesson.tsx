import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Button, Callout, Card, CodeBlock, Tag, useOptionOrder } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';
import { LESSONS } from './curriculum';
import { useAI } from './store';
import type { Lesson } from './types';

export const quizId = (lesson: Lesson, i: number) => `${lesson.id}:${i}`;

export function Question({ lesson, index, review = false }: { lesson: Lesson; index: number; review?: boolean }) {
  const state = useAI(), q = lesson.quiz[index];
  const [answer, setAnswer] = useState<number | null>(null);
  const order = useOptionOrder(`ai:quiz:${quizId(lesson, index)}`, q.options.length);
  return <Card className="space-y-4"><Tag>{review ? 'Spaced retrieval' : 'Quiz after teaching'}</Tag><h3 className="font-semibold">{q.prompt}</h3><div className="grid gap-2">{order.map((i, pos) => [i, pos, q.options[i]] as const).map(([i, pos, option]) => <Button key={option} disabled={answer !== null} active={answer === i} className="h-auto min-h-11 justify-start whitespace-normal py-3 text-left" onClick={() => { setAnswer(i); state.grade(quizId(lesson, index), i === q.answer); }}>{String.fromCharCode(65 + pos)}. {option}</Button>)}</div>
    {answer !== null && <div role="status"><Callout tone={answer === q.answer ? 'ok' : 'warn'} title={answer === q.answer ? 'Correct — now explain why' : `Not yet. Answer: ${q.options[q.answer]}`}>{q.why} {answer === q.answer ? 'Review is scheduled after a gap.' : 'This question returns in 10 minutes. Revisit the mechanism before retrying.'}</Callout></div>}
  </Card>;
}

/** Retrieval before reveal: the reference answer unlocks only after a written attempt. */
export function GatedAnswer({ label, prompt, answer, reveal }: { label: string; prompt?: string; answer: string; reveal: string }) {
  const [draft, setDraft] = useState(''), [open, setOpen] = useState(false);
  return <div className="space-y-3">{prompt && <p className="text-sm font-semibold">{prompt}</p>}
    <textarea aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-20 w-full rounded border border-line bg-surface p-3 text-sm" placeholder="I expect ... because ..." />
    <RevealButton words={countWords(draft)} onReveal={() => setOpen(true)}>{reveal}</RevealButton>
    {open && <Callout tone="info" title="Compare with your answer">{answer}</Callout>}
  </div>;
}

export function LessonBody({ lesson, lessons = LESSONS, basePath = '/ai', relatedLabPath }: {
  lesson: Lesson;
  lessons?: readonly Lesson[];
  basePath?: string;
  relatedLabPath?: string;
}) {
  const reducedMotion = useReducedMotion();
  const state = useAI(), [step, setStep] = useState(0), [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const [prediction, setPrediction] = useState(''), [quizOpen, setQuizOpen] = useState(false);
  const frame = lesson.steps[step], index = lessons.indexOf(lesson);
  const go = (n: number) => {
    setStep(n); const visits = new Set([...seen, n]); setSeen(visits);
    if (visits.size === lesson.steps.length) state.learn(lesson.id);
  };
  const unlocked = seen.size === lesson.steps.length || !!state.learned[lesson.id];
  const labPath = relatedLabPath ?? (lesson.lab ? `/ai/labs/${lesson.lab}` : `${basePath}/labs`);
  return <article className="space-y-8">
    <header className="space-y-3"><Link to={basePath} className="text-sm underline">← Course map · {lesson.unit}</Link><div><Tag>{lesson.level}</Tag></div><h1 className="font-mono text-2xl font-semibold sm:text-3xl">{lesson.title}</h1><p className="text-sm text-muted">Read → picture → predict → step → explain → quiz. You are here to understand, not memorize labels.</p></header>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">1. Why does this exist?</h2><Callout tone="info" title="The engineering problem">{lesson.why}</Callout>{lesson.predict && <Card><h3 className="eyebrow mb-3">Predict first</h3><GatedAnswer label="My prediction before the explanation" prompt={lesson.predict.prompt} answer={lesson.predict.answer} reveal="Compare my prediction" /></Card>}</section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">2. Explained simply</h2>{lesson.explain.map((p) => <p key={p} className="max-w-3xl text-sm leading-7">{p}</p>)}<Card><h3 className="eyebrow mb-3">New words, decoded</h3><dl className="grid gap-4 sm:grid-cols-2">{lesson.terms.map(([term, meaning]) => <div key={term}><dt className="font-mono text-sm font-semibold text-accent">{term}</dt><dd className="mt-1 text-sm text-muted">{meaning}</dd></div>)}</dl></Card>{lesson.worked && <Card className="space-y-3"><h3 className="eyebrow">Worked example</h3><p className="font-semibold">{lesson.worked.title}</p><ol className="list-decimal space-y-2 pl-5 text-sm leading-6">{lesson.worked.lines.map((line) => <li key={line}>{line}</li>)}</ol><Callout tone="ok" title="Result">{lesson.worked.result}</Callout></Card>}</section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">3. An everyday analogy</h2><Callout tone="tip">{lesson.analogy}</Callout></section>
    <section className="space-y-4"><h2 className="font-mono text-lg font-semibold">4. Open the mechanism</h2><label className="block space-y-2 text-sm"><span>Before Next: predict what changes in the picture (ungraded).</span><input aria-label="Lesson prediction" className="w-full rounded border border-line bg-surface p-3" value={prediction} onChange={(e) => setPrediction(e.target.value)} placeholder="I expect ... because ..." /></label>
      <div className="grid gap-4 xl:grid-cols-2"><div className="min-w-0 space-y-2"><p className="eyebrow">Conceptual JavaScript · highlighted line ↔ visual step</p><CodeBlock language="javascript" code={lesson.code} highlightLines={[frame.line]} /><p className="text-xs text-muted">Teaching snippets omit infrastructure; use the labs for runnable browser computations.</p></div>
        <Card className="min-w-0 space-y-5"><div className="flex items-center justify-between gap-2"><h3 className="font-mono font-semibold">{frame.title}</h3><Tag>{step + 1}/{lesson.steps.length}</Tag></div>
          <div className="grid gap-3" aria-label="Mechanism flow">{frame.values.map((box, i) => <motion.div key={`${step}-${i}`} initial={reducedMotion ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: reducedMotion ? 0 : i * 0.08 }} className={`flex min-h-14 items-center gap-3 rounded-xl border p-3 ${i === frame.values.length - 1 ? 'border-accent/40 bg-accent/10' : 'border-line bg-sunken'}`}><span aria-hidden="true" className="font-mono text-lg text-accent">{i + 1} →</span><span className="break-words font-mono text-sm">{box}</span></motion.div>)}</div>
          <p aria-live="polite" className="min-h-16 text-sm leading-relaxed">{frame.detail}</p>
          <div className="flex justify-between gap-2"><Button className="min-h-11" disabled={step === 0} onClick={() => go(step - 1)}>Previous</Button><Button className="min-h-11" disabled={step === lesson.steps.length - 1} onClick={() => go(step + 1)}>Next</Button></div>
          <p className="text-xs text-muted">{seen.size}/{lesson.steps.length} steps explored. Code and picture change together; use Previous to retrace the mechanism.</p>
        </Card>
      </div>
    </section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">5. Explain it back</h2><p className="text-sm text-muted">Hide the picture. Describe what each highlighted line changes, why it is needed, and what breaks if it is removed. Reopen the picture to check. Then connect this idea to an earlier lesson.</p></section>
    <section className="space-y-3"><h2 className="font-mono text-lg font-semibold">6. Common mistakes</h2><div className="grid gap-3">{lesson.mistakes.map(([wrong, right]) => <Card key={wrong} className="grid gap-3 sm:grid-cols-2"><p className="text-sm"><strong className="text-bad">Avoid: </strong>{wrong}</p><p className="text-sm"><strong className="text-ok">Instead: </strong>{right}</p></Card>)}</div></section>
    <section className="space-y-4"><h2 className="font-mono text-lg font-semibold">7. Retrieve it from memory</h2>{!unlocked ? <Callout title="Teach first" tone="warn">Step through every visual frame before opening the quiz.</Callout> : !quizOpen ? <Button variant="primary" className="min-h-11 h-auto whitespace-normal py-2" onClick={() => setQuizOpen(true)}>I have studied this — open quiz</Button> : lesson.quiz.map((_, i) => <Question key={i} lesson={lesson} index={i} />)}</section>
    <div className="flex flex-wrap gap-4 text-sm"><Link className="text-accent underline" to={labPath}>{lesson.lab || relatedLabPath ? 'Try the related experiment' : 'Experiment arcade'}</Link><Link className="text-accent underline" to={`${basePath}/interviews?lesson=${lesson.id}`}>Related interview questions</Link></div>
    {lesson.sources && <section className="space-y-2"><h2 className="eyebrow">Sources</h2><ul className="list-disc space-y-1 pl-5 text-sm">{lesson.sources.map(([title, url]) => <li key={url}><a className="underline" href={url} target="_blank" rel="noreferrer">{title} ↗</a></li>)}</ul></section>}
    <nav aria-label="Lesson navigation" className="flex flex-wrap justify-between gap-3">{index > 0 ? <Link className="text-sm underline" to={`${basePath}/learn/${lessons[index - 1].id}`}>← Previous lesson</Link> : <span />}{index < lessons.length - 1 && <Link className="text-sm text-accent underline" to={`${basePath}/learn/${lessons[index + 1].id}`}>Next: {lessons[index + 1].title} →</Link>}</nav>
  </article>;
}
