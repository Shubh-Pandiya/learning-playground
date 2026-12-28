import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, XCircle } from 'lucide-react';
import { Button, buttonClass, Callout, Card, CodeBlock, StepControls, Tag, useStepper } from '@/shared/ui';
import { topicById } from '../data';
import { Prediction } from '../exercises';
import { BASICS, basicById, quizCardId, type BasicLesson } from './index';
import { SceneView } from './scene';
import { useBasics } from './store';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';

const base = '/java-spring';
export const basicPath = (lesson: BasicLesson) => `${base}/basics/${lesson.id}`;

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return <section className="space-y-3" aria-labelledby={`s${n}`}>
    <h2 id={`s${n}`} className="flex items-center gap-2 font-mono text-lg font-semibold">
      <span className="grid h-7 w-7 place-items-center rounded-full bg-accent/10 text-sm text-accent">{n}</span>{title}
    </h2>
    {children}
  </section>;
}

function Visual({ lesson, onSeenAll }: { lesson: BasicLesson; onSeenAll: () => void }) {
  const stepper = useStepper(lesson.scenes.length, { intervalMs: 4500 });
  const [seen, setSeen] = useState<Set<number>>(() => new Set([0]));
  const scene = lesson.scenes[stepper.step];
  useEffect(() => { setSeen((s) => new Set([...s, stepper.step])); }, [stepper.step]);
  useEffect(() => { if (seen.size === lesson.scenes.length) onSeenAll(); }, [seen, lesson.scenes.length, onSeenAll]);
  return <div className="space-y-4">
    <p className="text-sm text-muted">Press <strong>Next</strong> (or Play). The highlighted code line and the picture move together. Green = just created, blue = happening now, red = removed or failed. Arrows mean "points to" or "calls".</p>
    <div className="grid gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="space-y-2">
        <div className="flex items-center gap-2"><Tag tone={lesson.codeKind === 'runnable' ? 'ok' : 'violet'}>{lesson.codeKind === 'runnable' ? 'Runnable Java' : 'Spring Boot excerpt'}</Tag>
          {scene.line && <span className="text-xs text-muted">Line {scene.line}</span>}</div>
        <CodeBlock language="java" code={lesson.code} highlightLines={scene.line ? [scene.line] : []} />
        {lesson.output !== undefined && <div className="rounded-lg border border-line bg-sunken p-3">
          <p className="eyebrow mb-1">Output when you run it</p>
          <pre className="whitespace-pre-wrap font-mono text-xs text-ink">{lesson.output}</pre>
        </div>}
        {lesson.codeKind === 'runnable' && <p className="text-xs text-muted">Try it: save as Main.java and run <code>java Main.java</code> (Java 21+).</p>}
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2"><h3 className="font-mono text-sm font-semibold">{scene.title}</h3><Tag>{stepper.step + 1}/{lesson.scenes.length}</Tag></div>
        <SceneView scene={scene} />
        <p className="min-h-12 text-sm leading-relaxed" aria-live="polite">{scene.caption}</p>
        <StepControls stepper={stepper} caption={scene.title} />
        <div className="flex flex-wrap gap-1.5" aria-label="Jump to step">{lesson.scenes.map((s, i) =>
          <Button key={i} size="xs" active={stepper.step === i} onClick={() => { stepper.pause(); stepper.goTo(i); }}>{seen.has(i) ? '✓ ' : ''}{i + 1}. {s.title}</Button>)}</div>
      </div>
    </div>
  </div>;
}

/** Self-explanation with a model to compare against (LEARNING_STANDARD.md L8). The draft is not saved. */
function ExplainBack({ lesson }: { lesson: BasicLesson }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState<Set<number>>(new Set());
  const id = `explain-${lesson.id}`;
  return <div className="space-y-3">
    <p className="text-sm text-muted">Scroll the picture out of view. In your own words, explain what happens from the first highlighted line to the last: what is created, what moves, and why. Then compare with our walkthrough.</p>
    <label htmlFor={id} className="sr-only">Your explanation</label>
    <textarea id={id} value={text} disabled={shown} onChange={(e) => setText(e.target.value)} rows={4} placeholder="First… then… because…" className="w-full max-w-3xl rounded-lg border border-line bg-paper p-3 text-sm" />
    {!shown ? <RevealButton words={countWords(text)} onReveal={() => setShown(true)}>Compare with our walkthrough</RevealButton> : <Card className="max-w-3xl space-y-2">
      <p className="eyebrow">Our walkthrough: tick what your explanation included</p>
      <ol className="space-y-2">{lesson.scenes.map((sc, i) => <li key={i}><label className="flex gap-3 text-sm">
        <input type="checkbox" className="mt-1 shrink-0" checked={said.has(i)} onChange={(e) => setSaid((cur) => { const n = new Set(cur); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
        <span><strong>{i + 1}. {sc.title}.</strong> {sc.caption}</span></label></li>)}</ol>
      <p role="status" className="text-sm text-muted">{said.size === lesson.scenes.length ? 'You covered every step. Nice.' : `You covered ${said.size} of ${lesson.scenes.length} steps. Step through the unticked ones again in section 4.`}</p>
    </Card>}
  </div>;
}

function Quiz({ lesson }: { lesson: BasicLesson }) {
  const state = useBasics();
  const [answered, setAnswered] = useState<Set<number>>(() => new Set());
  const [index, setIndex] = useState(0);
  const question = lesson.quiz[index];
  return <div className="space-y-4">
    <p className="text-xs text-muted">Question {Math.min(index + 1, lesson.quiz.length)}/{lesson.quiz.length}. Wrong answers come back sooner in Review. That is how memory gets stronger.</p>
    {index < lesson.quiz.length ? <Card key={index}>
      <Prediction question={question} onGraded={(grade, _confident, correct) => {
        state.grade(quizCardId(lesson, index), grade, correct);
        const next = new Set([...answered, index]);
        setAnswered(next);
        if (next.size === lesson.quiz.length) state.finish(lesson.id);
      }} />
      {answered.has(index) && <Button className="mt-4" variant="primary" onClick={() => setIndex(index + 1)}>{index + 1 < lesson.quiz.length ? 'Next question' : 'Finish'}</Button>}
    </Card> : <Callout tone="ok" title="Lesson complete">
      <p className="text-sm">These questions are now in your spaced Review queue. Come back when they are due; recalling after a gap is what makes it stick.</p>
    </Callout>}
  </div>;
}

function LessonContent({ lesson }: { lesson: BasicLesson }) {
  const state = useBasics();
  const [seenAll, setSeenAll] = useState(!!state.learned[lesson.id]);
  const [quizOpen, setQuizOpen] = useState(false);
  useEffect(() => { state.visit(lesson.id); }, [lesson.id, state.visit]);
  const i = BASICS.indexOf(lesson);
  const prev = BASICS[i - 1];
  const next = BASICS[i + 1];
  return <article className="space-y-8">
    <header className="space-y-2">
      <Link to={`${base}/basics`} className="text-xs text-muted underline">Basics · {lesson.unit}</Link>
      <h1 className="font-mono text-2xl font-semibold">{lesson.title}</h1>
      <p className="text-sm text-muted">{lesson.summary}</p>
      <p className="text-xs text-muted">Teach first: read 1–6 in order. The quiz (7) opens after you have stepped through the whole picture.</p>
    </header>
    <Section n={1} title="Why does this exist?"><Callout tone="info" title="The problem"><p className="text-sm leading-relaxed">{lesson.why}</p></Callout></Section>
    <Section n={2} title="Explained simply">
      <div className="space-y-3">{lesson.explain.map((p) => <p key={p} className="max-w-3xl text-[15px] leading-relaxed">{p}</p>)}</div>
      <Card className="space-y-2"><p className="eyebrow">New words in this lesson</p>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">{lesson.terms.map(([term, meaning]) => <div key={term}>
          <dt className="font-mono text-sm font-semibold text-accent">{term}</dt><dd className="text-sm text-muted">{meaning}</dd></div>)}</dl>
      </Card>
    </Section>
    <Section n={3} title="Everyday analogy"><Callout tone="tip" title="Think of it like this"><p className="text-sm leading-relaxed">{lesson.analogy}</p></Callout></Section>
    <Section n={4} title="See it happen: code and picture together">
      <Visual lesson={lesson} onSeenAll={() => { if (!seenAll) { setSeenAll(true); state.learn(lesson.id); } }} />
    </Section>
    <Section n={5} title="Explain it back (no peeking)">
      <ExplainBack key={lesson.id} lesson={lesson} />
    </Section>
    <Section n={6} title="Common mistakes">
      <div className="grid gap-3">{lesson.mistakes.map(([wrong, right]) => <Card key={wrong} className="grid gap-3 sm:grid-cols-2">
        <p className="flex gap-2 text-sm"><XCircle size={16} className="mt-0.5 shrink-0 text-bad" /><span className="min-w-0 [overflow-wrap:anywhere]">{wrong}</span></p>
        <p className="flex gap-2 text-sm"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" /><span className="min-w-0 [overflow-wrap:anywhere]">{right}</span></p>
      </Card>)}</div>
    </Section>
    <Section n={7} title="Check yourself">
      {!seenAll ? <Callout tone="warn" title="Learn first"><p className="flex items-center gap-2 text-sm"><Lock size={14} />Step through every part of the picture in section 4 to unlock the quiz.</p></Callout>
        : !quizOpen ? <Button variant="primary" onClick={() => setQuizOpen(true)}>I have studied this. Start the quiz</Button>
          : <Quiz lesson={lesson} />}
    </Section>
    {lesson.deep?.length ? <Card className="space-y-2">
      <p className="eyebrow">Ready for more? SDE-2 / SDE-3 depth</p>
      <div className="flex flex-wrap gap-3">{lesson.deep.map((id) => {
        const topic = topicById(id);
        return topic && <Link key={id} to={`${base}/learn/${id}`} className="text-sm text-accent underline">{topic.title}</Link>;
      })}</div>
    </Card> : null}
    <nav className="flex flex-wrap justify-between gap-3" aria-label="Lesson navigation">
      {prev ? <Link to={basicPath(prev)} className={buttonClass({ className: 'max-w-full !h-auto min-h-9 py-1.5 text-left' })}><ArrowLeft size={14} className="shrink-0" />{prev.title.split(':')[0]}</Link> : <span />}
      {next && <Link to={basicPath(next)} className={buttonClass({ variant: 'primary', className: 'ml-auto max-w-full !h-auto min-h-9 py-1.5 text-left' })}><ArrowRight size={14} className="shrink-0" />Next: {next.title.split(':')[0]}</Link>}
    </nav>
  </article>;
}

export function BasicLessonPage() {
  const { id } = useParams();
  const lesson = basicById(id ?? '');
  return lesson ? <LessonContent key={lesson.id} lesson={lesson} />
    : <NotFoundPanel id={id ?? ''} homeTo={`${base}/basics`} homeLabel="Java & Spring basics"
      candidates={BASICS.map((l) => ({ id: l.id, title: l.title, to: basicPath(l) }))} />;
}
