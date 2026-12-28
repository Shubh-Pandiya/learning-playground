import { useEffect, useState, type FormEvent } from 'react';
import { MotionConfig } from 'framer-motion';
import { ArrowRight, Check, ChevronLeft, ChevronRight, FlaskConical, Layers3, Network, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { cn } from '@/shared/cn';
import { isDue } from '@/shared/progress';
import { CasesStudy, MethodStudy, RecallStudy, StudyReferences, studyCard } from '../components/StructureStudy';
import { patternById } from '../data/patterns';
import type { Prediction } from '../engine/types';
import { groups, lessons, methodInput } from '../lab/catalog';
import { LabInputError, type LabLesson, type LabStep } from '../lab/model';
import { problemById, problems } from '../problems';
import { useDsa } from '../store';
import { VizView } from '../viz/VizView';

const button = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm font-medium text-ink hover:border-accent disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent';
const field = 'min-h-11 min-w-0 w-full rounded-lg border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none focus:ring-1 focus:ring-accent';
const sections = [
  ['ds-theory', 'Theory'], ['ds-trace', 'Diagrams'], ['ds-methods', 'Methods & costs'], ['ds-edge-cases', 'Edge cases'],
  ['ds-scenarios', 'Scenarios'], ['ds-recall', 'Self-test'],
];

function focusSection(id: string) {
  const element = document.getElementById(id);
  element?.focus({ preventScroll: true });
  element?.scrollIntoView({ block: 'start' });
}

function predictionFor(frames: LabStep[], index: number): Prediction | undefined {
  const next = frames[index + 1];
  if (!next) return undefined;
  if (frames[index].prediction) return frames[index].prediction;
  const answer = next.note;
  const other = [...new Set([...frames.slice(index + 2), ...frames.slice(0, index)].map((frame) => frame.note))]
    .filter((note) => note !== answer && note !== frames[index].note).slice(0, 2);
  if (!other.length) return undefined;
  const at = (index + 1) % (other.length + 1);
  other.splice(at, 0, answer);
  return { question: 'What happens immediately after this step?', options: other, answer: at, why: answer };
}

function Simulation({ lesson, recall }: { lesson: LabLesson; recall: boolean }) {
  const firstOperation = lesson.operations?.[0] ?? '';
  const [operation, setOperation] = useState(firstOperation);
  const [input, setInput] = useState(lesson.example);
  const [frames, setFrames] = useState(() => lesson.run(lesson.example, firstOperation));
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [predicting, setPredicting] = useState(false);
  const [guess, setGuess] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [runLabel, setRunLabel] = useState(firstOperation || 'Default example');
  const done = useDsa((s) => Boolean(s.visualLessons[lesson.id]));
  const finish = useDsa((s) => s.finishVisualLesson);
  const active = frames[index];
  const last = frames.length - 1;
  const prediction = predicting ? predictionFor(frames, index) : undefined;
  const pattern = patternById[lesson.pattern];
  const related = lesson.problemId ? problemById[lesson.problemId] : problems.find((problem) => problem.pattern === lesson.pattern);
  const { study } = lesson;

  useEffect(() => {
    if (recall) focusSection('ds-recall');
  }, [lesson.id, recall]);


  useEffect(() => {
    if (!playing || index === last) return;
    const timer = window.setTimeout(() => {
      setIndex(index + 1);
      if (index + 1 === last) setPlaying(false);
    }, 850);
    return () => window.clearTimeout(timer);
  }, [index, last, playing]);

  function move(next: number) {
    setIndex(next);
    setPlaying(false);
    setGuess(null);
  }

  function run(value: string, op: string, label = op || 'Custom input') {
    setPlaying(false);
    try {
      setFrames(lesson.run(value, op));
      setRunLabel(label);
      setError('');
      move(0);
    } catch (err) {
      if (!(err instanceof LabInputError)) throw err;
      setError(err.message);
    }
  }

  function load(value: string, op: string, label: string, jump = false) {
    setInput(value);
    setOperation(op);
    run(value, op, label);
    if (jump) focusSection('ds-trace');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    run(input, operation);
  }

  return (
    <article className="min-w-0 space-y-5" aria-labelledby="visual-lesson-title">
      <div id="ds-theory" className={studyCard} tabIndex={study ? -1 : undefined}>
        {study && <p className="eyebrow mb-2 text-accent">01 / The idea</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="visual-lesson-title" className="text-xl font-semibold text-ink sm:text-2xl">{lesson.title}</h2>
          {done && <span className="inline-flex items-center gap-1 text-xs text-accent"><Check size={15} aria-hidden /> Completed</span>}
        </div>
        <p className="mt-2 text-base font-medium text-ink">{lesson.analogy}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{lesson.detail}</p>
        {!study && <p className="mt-3 w-fit rounded-md border border-line bg-paper px-2.5 py-1.5 text-xs text-muted">
          <span className="font-semibold text-ink">Complexity: </span>{lesson.cost}
        </p>}
        {study && <div className="mt-4">
          <h3 className="text-sm font-semibold text-ink">What to remember</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted">
            {study.theory.map((line) => <li key={line}>{line}</li>)}
          </ul>
        </div>}
      </div>

      {study && <nav aria-label="In this lesson" className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-2">
        {sections.map(([id, label]) => <button key={id} type="button" onClick={() => focusSection(id)}
          className="min-h-11 rounded-lg px-2.5 text-sm font-medium text-accent hover:bg-accent/10">{label}</button>)}
      </nav>}

      <form id="ds-trace" tabIndex={study ? -1 : undefined} onSubmit={submit} className={`${studyCard} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {study && <p className="eyebrow text-accent">02 / Memory and operations</p>}
            <h3 className="font-semibold text-ink">{study ? 'Explore an operation' : 'Try your own input'}</h3>
          </div>
          <button type="button" onClick={() => load(lesson.example, firstOperation, firstOperation || 'Default example')}
            className="min-h-11 rounded px-2 text-sm font-medium text-accent underline underline-offset-4">Load example</button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-0 basis-full space-y-1 sm:flex-1">
            <span className="block text-sm text-muted">{lesson.inputLabel}</span>
            <input className={`${field} font-mono`} value={input} maxLength={160} spellCheck={false}
              autoComplete="off" aria-invalid={Boolean(error)} aria-describedby={error ? 'lab-input-error' : undefined}
              onChange={(event) => { setInput(event.target.value); setError(''); }} />
          </label>
          {lesson.operations && <label className="min-w-0 flex-1 space-y-1 sm:flex-none">
            <span className="block text-sm text-muted">Operation</span>
            <select className={field} value={operation} onChange={(event) => { setOperation(event.target.value); setError(''); }}>
              {lesson.operations.map((op) => <option key={op}>{op}</option>)}
            </select>
          </label>}
          <button type="submit" className={`${button} border-accent bg-accent/10 text-accent`}>Run <ArrowRight size={15} aria-hidden /></button>
        </div>
        {error && <p id="lab-input-error" role="alert" className="text-sm font-medium text-warn">{error} The previous run is still shown below.</p>}
      </form>

      <section aria-labelledby="lab-trace-title" className="min-w-0 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="space-y-3 border-b border-line p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="lab-trace-title" className="font-semibold text-ink">Watch it work</h3>
            <span className="font-mono text-xs text-muted">Step {index + 1} / {frames.length}</span>
          </div>
          {study && <>
            <p className="break-words text-sm font-semibold text-accent" aria-live="polite">{runLabel}</p>
            <p className="flex gap-2 rounded-lg border border-line bg-paper p-3 text-sm leading-relaxed text-muted">
              <Layers3 size={16} aria-hidden className="mt-0.5 shrink-0 text-accent" /><span><strong className="text-ink">In memory: </strong>{study.storage}</span>
            </p>
          </>}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <button type="button" className={button} onClick={() => move(index - 1)} disabled={index === 0}><ChevronLeft size={16} aria-hidden /> Back</button>
            <button type="button" className={`${button} border-accent/40 bg-accent/10 text-accent`} disabled={predicting || last === 0}
              onClick={() => { if (index === last) move(0); setPlaying(!playing); }}>
              {playing ? <><Pause size={15} aria-hidden /> Pause</> : <><Play size={15} aria-hidden /> {index === last ? 'Replay' : 'Play'}</>}
            </button>
            <button type="button" className={button} onClick={() => move(index + 1)} disabled={index === last}>{prediction && guess === null ? 'Skip' : 'Step'} <ChevronRight size={16} aria-hidden /></button>
            <button type="button" className={button} onClick={() => move(0)} disabled={index === 0 && !playing}><RotateCcw size={15} aria-hidden /> Reset</button>
          </div>
          <progress aria-label="Simulation progress"
            className="block h-2 w-full appearance-none overflow-hidden rounded bg-sunken [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-sunken [&::-webkit-progress-value]:bg-accent"
            max={frames.length} value={index + 1} />
          <label className="inline-flex min-h-11 items-center gap-2 text-sm text-ink">
            <input type="checkbox" className="h-4 w-4 accent-accent" checked={predicting} onChange={(event) => {
              setPredicting(event.target.checked); setPlaying(false); setGuess(null);
            }} />
            Predict before stepping
          </label>
        </div>

        <div className="min-w-0 space-y-4 p-4 sm:p-6">
          <p role="status" aria-live={playing ? 'off' : 'polite'} aria-atomic="true"
            className="break-words rounded-lg border-l-2 border-accent bg-accent/10 px-3 py-2.5 text-sm leading-relaxed text-ink">
            <span className="sr-only">Step {index + 1} of {frames.length}. </span>{active.note}
          </p>
          <MotionConfig reducedMotion="user">
            <VizView viz={active.diagrams} className="min-w-0 [&>section]:max-w-full [&_*]:motion-reduce:!transition-none" />
          </MotionConfig>
          {prediction && <fieldset className="min-w-0 space-y-2 rounded-xl border border-line p-3">
            <legend className="px-1 text-sm font-semibold text-ink">{prediction.question}</legend>
            <div className="flex flex-wrap gap-2">
              {prediction.options.map((option, i) => <button key={i} type="button" className={`${button} max-w-full whitespace-normal break-words text-left`}
                aria-pressed={guess === i} aria-disabled={guess !== null}
                onClick={() => { if (guess !== null) return; setGuess(i); if (!study) finish(lesson.id); }}>{option}</button>)}
            </div>
            {guess !== null && <p role="status" className="break-words text-sm text-ink">
              <strong>{guess === prediction.answer ? 'Correct. ' : 'Not quite. '}</strong>{prediction.why}
            </p>}
          </fieldset>}
        </div>
      </section>

      {study && <>
        <MethodStudy lessonId={lesson.id} study={study} onRun={(method) => {
          const trace = methodInput(lesson, method);
          load(trace.input, trace.operation, method.name, true);
        }} />
        <CasesStudy cases={study.cases} onRun={(preset) => load(preset.input, preset.operation ?? firstOperation, preset.label, true)} />
        <section id="ds-scenarios" tabIndex={-1} className={studyCard}>
          <p className="eyebrow text-accent">05 / Trade-offs</p>
          <h3 className="mt-1 text-lg font-semibold text-ink">When to use it</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line bg-paper p-3"><dt className="text-sm font-semibold text-ink">Backend scenario</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{study.scenario}</dd></div>
            <div className="rounded-xl border border-line bg-paper p-3"><dt className="text-sm font-semibold text-ink">Choose it when…</dt><dd className="mt-1 text-sm leading-relaxed text-muted">{study.choose}</dd></div>
          </dl>
        </section>
        <RecallStudy lessonId={lesson.id} check={study.check} />
        <StudyReferences />
      </>}

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
        {!done && <span className="w-full text-muted">{study ? 'Answer the quick self-test above to mark this trace complete and schedule its review.' : 'Tick “Predict before stepping” and answer one prediction to mark this trace complete.'}</span>}
        <span className="font-semibold text-ink">Practice this next</span>
        <Link className="text-accent underline underline-offset-4" to={`/dsa/patterns/${pattern.id}`}>{pattern.name} pattern</Link>
        {related && <Link className="text-accent underline underline-offset-4" to={`/dsa/problem/${related.id}?tab=visualize`}>{related.title}</Link>}
      </div>
    </article>
  );
}

export default function VisualLab() {
  const [params, setParams] = useSearchParams();
  const topic = params.get('topic');
  const lesson = lessons.find(({ id }) => id === topic) ?? lessons[0];
  const completed = useDsa((s) => s.visualLessons);
  const cards = useDsa((s) => s.visualRecall);
  const due = lessons.filter(({ id, study }) => study && isDue(cards[id]));
  const count = lessons.filter(({ id }) => completed[id]).length;
  if (topic && !lessons.some(({ id }) => id === topic))
    return (
      <NotFoundPanel
        noun="Visual Lab topic"
        id={topic}
        homeTo="/dsa/visual-lab"
        homeLabel="Visual Lab"
        candidates={lessons.map(({ id, title }) => ({ id, title, to: `/dsa/visual-lab?topic=${id}` }))}
      />
    );
  const icons = [Layers3, Network, Timer];
  const notes = [
    'Ordered by position or by a next item. A matrix lives here because it is addressed by ordered rows and columns.',
    'Branching, connected, or organized by key rather than position. Hash tables and hybrids live here because their logical access is not sequential.',
    'Step through searches, sorts, graph walks, dynamic programming, and more.',
  ];
  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="rounded-2xl border border-line bg-surface p-5 sm:p-8">
        <p className="eyebrow flex items-center gap-2 text-accent"><FlaskConical size={16} aria-hidden /> DSA / Interactive lessons</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink sm:text-5xl">Visual Lab</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          See what changes one step at a time. Pick a data structure or algorithm, try your own input, and pause to predict what happens next.
        </p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-line bg-paper px-3 py-1.5 font-mono text-xs text-muted">{count} / {lessons.length} traces completed</span>
          {due.length > 0 && <Link to={`?topic=${due[0].id}&recall=1`} className="flex min-h-11 items-center gap-2 rounded-full bg-accent/10 px-3 text-sm font-semibold text-accent">
            <Timer size={16} aria-hidden /> Review {due.length} due <span className="sr-only">— first: {due[0].title}</span>
          </Link>}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {groups.map(({ title, lessons: items }, i) => {
            const Icon = icons[i];
            return <Link key={title} to={`?topic=${items[0].id}`} className="rounded-xl border border-line bg-paper p-3 hover:border-accent">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink"><Icon size={16} aria-hidden className="shrink-0 text-accent" />{title}</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted">{notes[i]}</span>
            </Link>;
          })}
        </div>
      </header>
      <div className="grid min-w-0 gap-5 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <label className="block min-w-0 space-y-1 lg:hidden">
          <span className="text-sm font-semibold text-ink">Choose a lesson</span>
          <select className={field} value={lesson.id} onChange={(event) => setParams({ topic: event.target.value })}>
            {groups.map(({ title, lessons: items }) => <optgroup key={title} label={title}>
              {items.map(({ id, title: name }) => <option key={id} value={id}>{completed[id] ? '✓ ' : ''}{name}</option>)}
            </optgroup>)}
          </select>
        </label>
        <nav aria-label="Visual Lab lessons" className="hidden min-w-0 self-start rounded-xl border border-line bg-surface p-2 lg:block">
          {groups.map(({ title, lessons: items }) => <div key={title} className="mb-2 last:mb-0">
            <h2 className="eyebrow px-3 pb-1 pt-2">{title}</h2>
            <ul className="space-y-0.5">
              {items.map(({ id, title: name }) => <li key={id}><Link to={`?topic=${id}`} aria-current={lesson.id === id ? 'true' : undefined}
                className={cn('flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm',
                  lesson.id === id ? 'bg-accent/10 font-semibold text-accent' : 'text-muted hover:bg-paper hover:text-ink')}>
                <span>{name}</span>{completed[id] && <><Check size={14} aria-hidden className="shrink-0 text-accent" /><span className="sr-only">Completed</span></>}
              </Link></li>)}
            </ul>
          </div>)}
        </nav>
        <Simulation key={`${lesson.id}:${params.get('recall') ?? ''}`} lesson={lesson} recall={params.get('recall') === '1'} />
      </div>
    </div>
  );
}
