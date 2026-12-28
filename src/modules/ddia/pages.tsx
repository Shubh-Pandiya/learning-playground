import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle, RotateCcw } from 'lucide-react';
import { Button, CodeBlock, ProgressBar, Tag } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { CHAPTERS, COVERAGE, getLesson, LESSONS, lessonPath, LOOP, PARTS, type Step } from './curriculum';
import { checkMath, nextLesson, revisionPlan } from './schedule';
import { useDdia } from './store';
import { Architecture, Experiment } from './visuals';
import { Draft, Page, Panel, words } from './ui';
import type { Lesson } from './types';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';

const DDIA_CATALOG = [
  { id: 'coverage', title: 'Concept map', to: '/ddia/coverage' },
  { id: 'review', title: 'Mixed review', to: '/ddia/review' },
  ...LESSONS.map((l) => ({ id: l.id, title: l.title, to: lessonPath(l.id) })),
];

/** Unknown lesson or sub-page under /ddia. */
export function DdiaNotFound({ noun = 'Page', id }: { noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo="/ddia" homeLabel="the DDIA roadmap" candidates={DDIA_CATALOG} />;
}

export function Roadmap() {
  const p = useDdia((s) => s.progress), revision = revisionPlan(p), next = nextLesson(p);
  const complete = LESSONS.filter((l) => p.units[l.id]?.learnedAt !== undefined).length;
  return <Page title="Designing Data-Intensive Applications" sub="An original, interactive companion to Martin Kleppmann's first-edition book. Start with an everyday picture; leave with the mechanism, its failure boundary and a defensible production choice.">
    <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
      <Panel title="Revise, then continue">
        <div className="flex flex-wrap gap-2"><Tag>12 chapters</Tag><Tag>{LESSONS.length} concept lessons</Tag><Tag>{COVERAGE.length} explained concepts</Tag></div>
        <ProgressBar value={complete} max={LESSONS.length} ariaLabel="Learning loops completed" /><p className="text-xs text-muted">{complete} / {LESSONS.length} learning loops completed</p>
        {revision.away > 0 && <p className="text-sm text-muted">{revision.away} days since your last activity. Start with retrieval, not rereading.</p>}
        <ol className="space-y-2" data-testid="ddia-revisions">{revision.items.map((r) => <li key={r.lesson.id}><Link to={lessonPath(r.lesson.id, true)} className="flex items-start gap-2 rounded-lg border border-line p-3 hover:border-accent">
          <RotateCcw size={16} className="mt-1 shrink-0 text-accent" /><span className="text-sm">{r.lesson.title}<span className="mt-1 block text-xs text-muted">{r.reason}</span></span>
        </Link></li>)}</ol>
        {!revision.items.length && <p className="text-sm text-muted">Nothing due. Completed lessons return for recall after 1, 3, 7 and 21 days; retained topics refresh after 42 untouched days.</p>}
        {revision.more > 0 && <p className="text-xs text-faint">{revision.more} more waiting. The list is capped so a long break stays manageable.</p>}
        {next ? <Link data-testid="ddia-next" to={lessonPath(next.id)} className="flex items-center gap-2 rounded-xl border border-accent/40 bg-accent/5 p-4 text-sm font-semibold"><ArrowRight size={18} className="shrink-0" /><span>Next unfinished step: {next.title}</span></Link> : <p className="text-sm text-ok">Roadmap complete. Continue with mixed recall and spaced review.</p>}
      </Panel>
      <Panel title="A path, not a reading checklist">
        <ol className="space-y-2 text-sm leading-relaxed text-muted"><li>1. Predict before the worked example.</li><li>2. Study a diagram beside its explanation.</li><li>3. Reconstruct the path from memory.</li><li>4. Explain the gain, cost and wrong-choice case.</li><li>5. Mix topics, then test a mechanism and do the math.</li><li>6. Revisit gaps with spaced retrieval.</li></ol>
        <p className="text-xs text-faint">Self-paced: no start date or deadlines. Self-assessment records your reference coverage, not independently verified mastery.</p>
        <div className="flex flex-wrap gap-3 text-sm text-accent"><Link to="/ddia/coverage" className="underline">Concept map</Link><Link to="/ddia/review" className="underline">Mixed recall & gaps</Link></div>
      </Panel>
    </div>
    {PARTS.map((part, i) => <section key={part} className="space-y-4"><h2 className="flex items-center gap-2 font-mono text-xl font-semibold"><BookOpen size={20} className="text-accent" />Part {i + 1}: {part}</h2>
      <div className="grid gap-4 md:grid-cols-2">{CHAPTERS.filter((c) => c.part === i + 1).map((chapter) => <Panel key={chapter.id} title={`${chapter.id.toString().padStart(2, '0')} / ${chapter.title}`}>
        <p className="text-sm text-muted">{chapter.goal}</p><ol className="space-y-2">{LESSONS.filter((l) => l.chapter === chapter.id).map((lesson) => <li key={lesson.id}><Link to={lessonPath(lesson.id)} className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm hover:border-accent">
          {p.units[lesson.id]?.learnedAt !== undefined ? <CheckCircle size={16} className="mt-0.5 shrink-0 text-ok" /> : <span className="mt-0.5 w-4 shrink-0 text-xs text-faint">{LESSONS.indexOf(lesson) + 1}</span>}
          <span>{lesson.title}<span className="mt-1 block text-xs text-faint">{lesson.concepts.length} concepts · experiment · interview practice</span></span>
        </Link></li>)}</ol>
      </Panel>)}</div>
    </section>)}
    <Panel title="Connect this to your other learning paths">
      <p className="text-sm text-muted">DDIA supplies the reasoning behind the boxes. Practise query plans, schema choices and complete architectures in the existing playgrounds.</p>
      <div className="flex flex-wrap gap-3 text-sm text-accent">{[['/databases', 'Database design'], ['/system-design/path', 'System design path'], ['/sql', 'SQL'], ['/data-modeling', 'Data modelling'], ['/de-system-design', 'Data engineering'], ['/kafka', 'Kafka']].map(([to, label]) => <Link key={to} to={to} className="underline">{label}</Link>)}</div>
      <p className="text-xs text-faint">Based on the first edition's topic scope. All explanations, examples and diagrams here are original; the book is not distributed. Product behavior depends on version and configuration. References identify source documentation, not endorsements.</p>
    </Panel>
  </Page>;
}

function Scenario({ lesson, index }: { lesson: Lesson; index: 0 | 1 }) {
  const s = lesson.scenarios[index], key = `${lesson.id}:scenario-${index}`;
  const draft = useDdia((state) => state.progress.drafts[key] ?? '');
  const [reveal, setReveal] = useState(false);
  return <div className="space-y-3 rounded-lg border border-line p-3"><Draft id={key} label={s.q} />
    <RevealButton words={words(draft)} onReveal={() => setReveal(true)}>Compare scenario reasoning</RevealButton>
    {reveal && <div className="space-y-2 text-sm leading-relaxed text-muted"><p>{s.a}</p><p><strong className="text-ink">Senior follow-up:</strong> {s.followUp}</p></div>}
  </div>;
}
function Mixed({ lesson, onComplete, fresh = false }: { lesson: Lesson; onComplete?: () => void; fresh?: boolean }) {
  const index = LESSONS.indexOf(lesson);
  const other = [...LESSONS.slice(index + 1), ...LESSONS.slice(0, index)].find((l) => l.chapter !== lesson.chapter)!;
  const items = [lesson, other], [revealed, setRevealed] = useState<string[]>([]);
  const drafts = useDdia((s) => s.progress.drafts), save = useDdia((s) => s.draft);
  // Review (`fresh`): start from an empty box; the last saved answer is offered only after this attempt.
  const [typed, setTyped] = useState<Record<string, string>>({}), [previous, setPrevious] = useState<Record<string, string>>({}), [showLast, setShowLast] = useState<string[]>([]);
  return <div className="space-y-4"><p className="text-sm text-muted">Switch mechanisms. Answer both prompts before comparing. There is no keyword-based automatic grading.</p>
    {items.map((l, i) => {
      const key = `${lesson.id}:mix:${l.id}`, text = fresh ? typed[key] ?? '' : drafts[key] ?? '', done = revealed.includes(l.id);
      return <div key={l.id} className="space-y-3 rounded-lg border border-line p-3">
        {fresh ? <label className="block space-y-2 text-sm"><span>{l.questions[i].q}</span>
          <textarea rows={4} value={text} readOnly={done} onChange={(e) => setTyped((t) => ({ ...t, [key]: e.target.value }))} className="block w-full resize-y rounded-lg border border-line bg-paper p-3 leading-relaxed focus:border-accent" />
          <span className="block text-xs text-faint">Fresh recall · {words(text)} words. Your earlier answer stays hidden until you compare.</span>
        </label> : <Draft id={key} label={l.questions[i].q} />}
        {!done && <RevealButton words={words(text)} onReveal={() => {
          if (fresh) { setPrevious((p) => ({ ...p, [key]: drafts[key] ?? '' })); save(key, text); }
          setRevealed((r) => [...new Set([...r, l.id])]);
        }}>Reveal reference</RevealButton>}
        {done && <p className="text-sm leading-relaxed text-muted">{l.questions[i].a} <Link to={lessonPath(l.id)} className="text-accent underline">Study {l.title}</Link></p>}
        {done && fresh && previous[key]?.trim() && (showLast.includes(key)
          ? <p className="rounded-lg border-l-2 border-line bg-paper p-3 text-sm leading-relaxed text-muted"><strong className="text-ink">My last answer:</strong> {previous[key]}</p>
          : <Button size="sm" variant="ghost" onClick={() => setShowLast((k) => [...k, key])}>Show my last answer</Button>)}
      </div>;
    })}
    {onComplete && <Button disabled={revealed.length < 2} onClick={onComplete}>I compared both mechanisms and repaired my reasoning</Button>}
  </div>;
}
function LessonContent({ lesson: l }: { lesson: Lesson }) {
  const [search] = useSearchParams(), reviewing = search.has('review'), section = search.get('section');
  const p = useDdia((s) => s.progress), complete = useDdia((s) => s.complete), record = useDdia((s) => s.review), saveGaps = useDdia((s) => s.gaps), save = useDdia((s) => s.draft);
  const unit = p.units[l.id], [reviewSession] = useState(() => Date.now());
  const [step, setStep] = useState<Step>(reviewing ? 'recall' : section ? 'study' : LOOP.find((s) => !unit?.steps.includes(s)) ?? 'study');
  const [revealed, setRevealed] = useState(false), [covered, setCovered] = useState<number[]>([]), [reviewDone, setReviewDone] = useState(false), [mathChecked, setMathChecked] = useState(false), [showObserve, setShowObserve] = useState(false);
  // In review, the reference stays closed until this recall is recorded: retrieval before rereading.
  const [recalled, setRecalled] = useState(false), studyLocked = reviewing && !recalled;
  const key = (name: string) => `${l.id}:${name}`;
  const recallKey = key(reviewing ? `review:${reviewSession}` : 'recall');
  const mathInput = p.drafts[key('math')] ?? '', correct = checkMath(mathInput, l.math.answer);
  const chapter = CHAPTERS.find((c) => c.id === l.chapter)!;
  const index = LESSONS.indexOf(l), next = LESSONS[index + 1];
  const advance = (s: Step) => {
    complete(l.id, s);
    if (s === 'recall') setRecalled(true);
    setRevealed(false);
    const nextStep = LOOP[LOOP.indexOf(s) + 1];
    if (nextStep) setStep(nextStep);
  };
  useEffect(() => {
    if (section && step === 'study') document.getElementById(section)?.scrollIntoView({ block: 'center' });
  }, [section, step]);
  return <Page title={l.title} sub={`Chapter ${l.chapter}: ${chapter.title}. ${index ? `Suggested prerequisite: ${LESSONS[index - 1].title}.` : 'Start here; no distributed-systems prerequisite.'}`}>
    <div className="flex flex-wrap gap-2" aria-label="Lesson activities">{LOOP.map((s, i) => { const locked = s === 'study' && studyLocked; return <button key={s} aria-disabled={locked || undefined} aria-describedby={locked ? 'ddia-study-locked' : undefined} onClick={() => { if (locked) return; setStep(s); setRevealed(false); }} aria-current={step === s ? 'step' : undefined} className={`rounded-lg border px-3 py-2 text-sm capitalize ${step === s ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted'} ${locked ? 'cursor-not-allowed opacity-60' : ''}`}>{locked ? 'Locked: ' : unit?.steps.includes(s) ? '✓ ' : `${i + 1}. `}{s}</button>; })}</div>
    {studyLocked && <p id="ddia-study-locked" className="text-xs text-muted">Study is locked during review. Recall from memory and record your result first; then the reference reopens.</p>}
    {reviewing && <Panel title="Retrieve before rereading"><p className="text-sm text-muted">Reconstruct the mechanism first. Compare honestly: 80% reference coverage records a pass; a lapse returns tomorrow. This is learner self-assessment, not an independent grade.</p></Panel>}
    {step === 'predict' && <Panel title="Try first: make a prediction">
      <Draft id={key('predict')} label={`Where would ${l.title.toLowerCase()} help, and what might break? Use your own example.`} />
      <Button disabled={words(p.drafts[key('predict')] ?? '') < 10} onClick={() => advance('predict')}>Save prediction and study</Button>
    </Panel>}
    {step === 'study' && !studyLocked && <div className="space-y-4">
      {!unit?.steps.includes('predict') && <Panel title="Browsing the reference"><p className="text-sm text-muted">For a stronger learning loop, predict before reading. Reference browsing alone does not complete this lesson.</p><Button size="sm" onClick={() => setStep('predict')}>Make a prediction</Button></Panel>}
      <Panel title="1. Intuition"><p className="text-sm leading-relaxed text-muted">{l.intuition}</p></Panel>
      <Panel title="2. Architecture"><Architecture diagram={l.diagram} /></Panel>
      <Panel title="3. Strategies and mechanisms"><div className="space-y-5">{l.concepts.map((concept, i) => <article key={concept.term} id={`concept-${i}`} className="scroll-mt-6 space-y-2">
        <h3 className="font-semibold">{concept.term}</h3><p className="text-sm leading-relaxed text-muted">{concept.explanation}</p><p className="rounded-lg border-l-2 border-accent bg-accent/5 p-3 text-sm leading-relaxed"><strong>Example:</strong> {concept.example}</p>
      </article>)}</div><ul className="list-disc space-y-2 pl-5 text-sm text-muted">{l.strategies.map((s) => <li key={s}>{s}</li>)}</ul>
        {l.example && <div className="space-y-3"><CodeBlock code={l.example.code} language={l.example.language} /><p className="text-sm leading-relaxed text-muted">{l.example.explanation}</p></div>}
      </Panel>
      <Panel title="4. Failures"><p className="text-sm leading-relaxed">{l.failure.story}</p><p className="text-sm text-muted"><strong>Detect:</strong> {l.failure.signal}</p><p className="text-sm text-muted"><strong>Mitigate:</strong> {l.failure.fix}</p></Panel>
      <Panel title="5. Trade-offs"><dl className="space-y-3 text-sm leading-relaxed"><div><dt className="font-semibold text-ok">What you gain</dt><dd className="text-muted">{l.tradeoff.gain}</dd></div><div><dt className="font-semibold text-warn">What you pay</dt><dd className="text-muted">{l.tradeoff.cost}</dd></div><div><dt className="font-semibold">When it is wrong</dt><dd className="text-muted">{l.tradeoff.avoid}</dd></div></dl></Panel>
      <Panel title="6. Real-world tools"><p className="text-sm leading-relaxed text-muted">{l.tools}</p><ul className="space-y-2 text-sm">{l.references.map((r) => <li key={r.url}><a href={r.url} target="_blank" rel="noreferrer" className="text-accent underline">{r.title}</a></li>)}</ul></Panel>
      <Panel title="7. Hands-on and quantitative reasoning"><p className="text-sm text-muted">{l.lab.task}</p><Experiment key={l.id} kind={l.lab.kind} /><p className="text-sm">{l.math.prompt}</p><p className="text-xs text-faint">Attempt and record the calculation in the Lab activity. Estimates are teaching assumptions, not performance promises.</p></Panel>
      <Panel title="8. Interview mastery"><p className="text-sm text-muted">Five rapid-fire prompts: answer aloud, then reveal.</p>
        {l.questions.map((q) => <details key={q.q} className="rounded-lg border border-line p-3 text-sm"><summary className="cursor-pointer font-semibold">{q.q}</summary><p className="mt-2 leading-relaxed text-muted">{q.a}</p></details>)}
        <Scenario lesson={l} index={0} /><Scenario lesson={l} index={1} />
      </Panel>
      <Button onClick={() => advance('study')}>Hide the reference and reconstruct</Button>
    </div>}
    {step === 'recall' && <Panel title="Reconstruct, then compare">
      <Draft id={recallKey} label="Draw with words: name the components, connect them with arrows, then explain one failure and one trade-off. Do not look back yet." rows={7} />
      <RevealButton size="md" words={words(p.drafts[recallKey] ?? '')} min={20} onReveal={() => setRevealed(true)}>Compare my reconstruction</RevealButton>
      {revealed && <div className="space-y-4"><Architecture diagram={l.diagram} /><p className="text-sm text-muted">Tick only concepts your original explanation actually covered.</p>
        {l.concepts.map((c, i) => <label key={c.term} className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm"><input type="checkbox" className="mt-1 accent-accent" disabled={reviewDone} checked={covered.includes(i)} onChange={(e) => setCovered((current) => e.target.checked ? [...current, i] : current.filter((x) => x !== i))} /><span><strong>{c.term}</strong><span className="mt-1 block leading-relaxed text-muted">{c.explanation}</span></span></label>)}
        {reviewing && unit?.learnedAt !== undefined ? <><Button disabled={reviewDone} onClick={() => { record(l.id, covered.length / l.concepts.length >= 0.8, l.concepts.filter((_, i) => !covered.includes(i)).map((c) => c.term)); setReviewDone(true); setRecalled(true); }}>{covered.length / l.concepts.length >= 0.8 ? 'Record passed review' : 'Record lapse and repair'}</Button>{reviewDone && <p role="status" className="text-sm text-accent">Review saved. {covered.length / l.concepts.length >= 0.8 ? 'The next retention step is scheduled.' : 'Return tomorrow; repair the unchecked concepts.'}</p>}</>
          : <Button onClick={() => { saveGaps(l.id, l.concepts.filter((_, i) => !covered.includes(i)).map((c) => c.term)); advance('recall'); }}>Save gaps and explain why</Button>}
      </div>}
    </Panel>}
    {step === 'explain' && <Panel title="Explain it to a new teammate">
      <Draft id={key('explain')} label="Use an everyday example, a number, the mechanism, what you gain, what you lose and when you would choose differently." rows={6} />
      <RevealButton size="md" words={words(p.drafts[key('explain')] ?? '')} min={40} onReveal={() => setRevealed(true)}>Compare my explanation</RevealButton>
      {revealed && <div className="space-y-3 text-sm text-muted"><p>{l.intuition}</p><p>{l.tradeoff.gain} {l.tradeoff.cost} {l.tradeoff.avoid}</p><Button onClick={() => advance('explain')}>I compared and repaired my explanation</Button></div>}
    </Panel>}
    {step === 'mix' && <Panel title="Interleave: choose from the workload"><Mixed lesson={l} onComplete={() => advance('mix')} /></Panel>}
    {step === 'lab' && <Panel title="Experiment, observe and calculate">
      <p className="text-sm leading-relaxed">{l.lab.task}</p><Experiment key={l.id} kind={l.lab.kind} />
      {l.lab.link && <Link to={l.lab.link} target="_blank" className="block text-sm text-accent underline">Related playground (new tab)</Link>}
      <Draft id={key('lab')} label="What changed when you altered one control? Explain the observed result and a limitation of the model." />
      <RevealButton words={words(p.drafts[key('lab')] ?? '')} onReveal={() => setShowObserve(true)}>Show the expected observation</RevealButton>{showObserve && <p className="text-sm leading-relaxed text-muted">{l.lab.observe}</p>}
      <label className="block space-y-2 text-sm"><span>{l.math.prompt}</span><span className="block text-xs text-faint">Answer in {l.math.unit}; tolerance is 1% (minimum absolute tolerance 0.001).</span>
        <input aria-label={`Numeric answer in ${l.math.unit}`} inputMode="decimal" value={mathInput} onChange={(e) => { save(key('math'), e.target.value); setMathChecked(false); }} className="block w-full rounded-lg border border-line bg-paper p-3" />
      </label><Button disabled={!mathInput.trim()} onClick={() => setMathChecked(true)}>Check calculation</Button>
      {mathChecked && <p role="status" className="text-sm text-muted">{correct ? 'Within tolerance.' : 'Rework your calculation.'} {l.math.expression} = {l.math.answer.toLocaleString(undefined, { maximumFractionDigits: 4 })} {l.math.unit}. {l.math.caveat}</p>}
      <div><Button disabled={!mathChecked || !correct || words(p.drafts[key('lab')] ?? '') < 20} onClick={() => advance('lab')}>Record lab reflection and calculation</Button></div>
    </Panel>}
    <Panel title="Your next step"><p className="text-sm text-muted">{unit?.steps.length ?? 0} / 6 learning activities recorded. {unit?.learnedAt !== undefined ? `${unit.rung} / 4 retention reviews passed. ${unit.due ? `Next due: ${new Date(unit.due).toLocaleDateString()}.` : 'Retention ladder complete.'}` : 'Complete all six to start the review ladder.'}</p>
      {unit?.learnedAt !== undefined && <Link to={lessonPath(l.id, true)} className="block text-sm text-accent underline">Retrieve this lesson for review</Link>}
      {next && <Link to={lessonPath(next.id)} className="flex items-center gap-2 text-sm text-accent underline"><ArrowRight size={16} />Next lesson: {next.title}</Link>}
    </Panel>
  </Page>;
}
export function LessonPage() {
  const { id } = useParams(), [search] = useSearchParams(), lesson = getLesson(id ?? '');
  return lesson ? <LessonContent key={`${lesson.id}:${search.toString()}`} lesson={lesson} /> : <DdiaNotFound noun="Lesson" id={id ?? ''} />;
}
export function CoveragePage() {
  const [filter, setFilter] = useState('');
  return <Page title="Chapter and concept map" sub="Each concept links to its explanation and concrete example. The course follows the supplied first-edition book's scope, with original lessons rather than copied text.">
    <label className="block space-y-2 text-sm"><span>Find a concept</span><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="e.g. quorum, Datalog, privacy" className="block w-full rounded-lg border border-line bg-paper p-3" /></label>
    {CHAPTERS.map((c) => {
      const concepts = COVERAGE.filter((x) => x.chapter === c.id && `${x.term} ${getLesson(x.lesson)?.title}`.toLowerCase().includes(filter.toLowerCase()));
      return concepts.length ? <Panel key={c.id} title={`${c.id}. ${c.title}`}><ul className="grid gap-2 sm:grid-cols-2">{concepts.map((x) => <li key={`${x.lesson}:${x.term}`}><Link to={x.path} className="text-sm text-accent underline">{x.term}</Link><span className="block text-xs text-faint">{getLesson(x.lesson)?.title}</span></li>)}</ul></Panel> : null;
    })}
    {!COVERAGE.some((x) => `${x.term} ${getLesson(x.lesson)?.title}`.toLowerCase().includes(filter.toLowerCase())) && <p role="status" className="text-sm text-muted">No matching concept. Try a related term.</p>}
  </Page>;
}
export function ReviewPage() {
  const p = useDdia((s) => s.progress), rev = revisionPlan(p), [index, setIndex] = useState(0);
  const gaps = LESSONS.filter((l) => p.units[l.id]?.gaps.length);
  return <Page title="Mixed recall and gap repair" sub="Recall without the source, compare the actual mechanism, and target what you missed.">
    <Panel title="Spaced revision">{rev.items.length ? <ul className="space-y-3">{rev.items.map((r) => <li key={r.lesson.id}><Link to={lessonPath(r.lesson.id, true)} className="text-sm text-accent underline">{r.lesson.title}</Link><p className="text-xs text-muted">{r.reason}</p></li>)}</ul> : <p className="text-sm text-muted">No spaced reviews due. Use mixed recall below to practise choosing between mechanisms.</p>}</Panel>
    <Panel title="Mix two mechanisms"><Mixed key={index} lesson={LESSONS[index]} fresh /><Button onClick={() => setIndex((i) => (i + 5) % LESSONS.length)}>Another pair</Button></Panel>
    <Panel title="Your gap log">{gaps.length ? gaps.map((l) => <div key={l.id} className="rounded-lg border border-line p-3"><Link to={lessonPath(l.id, p.units[l.id]?.learnedAt !== undefined)} className="text-sm text-accent underline">{l.title}</Link><p className="mt-1 text-sm text-muted">{p.units[l.id].gaps.join(' · ')}</p></div>) : <p className="text-sm text-muted">No gaps recorded yet. Unchecked concepts from recall comparisons appear here; later review comparisons update them.</p>}</Panel>
  </Page>;
}
