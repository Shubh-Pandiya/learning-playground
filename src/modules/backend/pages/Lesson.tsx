import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { getLesson, LESSONS, LOOP, type LoopStep } from '../curriculum';
import { LOCAL_LABS } from '../localLabs';
import { useBackend } from '../store';
import { isEarly } from '../schedule';
import { Draft, Figure, MixedPair, Page, Panel, Sketch, words } from '../ui';
import type { Lesson as LessonData } from '../types';

function Scenario({ id, q, a }: { id: string; q: string; a: string }) {
  const text = useBackend((s) => s.progress.drafts[id] ?? ''), [show, setShow] = useState(false);
  return <div className="space-y-3 rounded-lg border border-line p-3"><Draft id={id} label={q} /><RevealButton words={words(text)} onReveal={() => setShow(true)}>Compare scenario reasoning</RevealButton>{show && <p className="text-sm leading-relaxed text-muted">{a}</p>}</div>;
}
function Content({ l, reviewing }: { l: LessonData; reviewing: boolean }) {
  const p = useBackend((s) => s.progress), complete = useBackend((s) => s.complete), review = useBackend((s) => s.review), draft = useBackend((s) => s.draft);
  const u = p.units[l.id], key = (part: string) => `${l.id}:${part}`;
  const [stage, setStage] = useState<LoopStep>(reviewing ? 'recall' : LOOP.find((s) => !u?.steps.includes(s)) ?? 'study');
  const [show, setShow] = useState(false), [covered, setCovered] = useState<number[]>([]), [result, setResult] = useState<string>();
  const [recallKey] = useState(() => key(reviewing ? `review:${u?.lastReview ?? 'first'}` : 'recall'));
  const mark = (s: LoopStep) => { complete(l.id, s); if (s === 'recall') setRecalled(true); setStage(LOOP[Math.min(LOOP.length - 1, LOOP.indexOf(s) + 1)]); setShow(false); };
  const mathText = p.drafts[key('math')] ?? '';
  const mathOk = mathText.trim() !== '' && Number.isFinite(Number(mathText)) && Math.abs(Number(mathText) - l.math.value) <= Math.max(0.000001, Math.abs(l.math.value) * 0.01);
  const [showMath, setShowMath] = useState(false), [showExpect, setShowExpect] = useState(false);
  // In review, the reference stays closed until this recall is recorded: retrieval before rereading.
  const [recalled, setRecalled] = useState(false), studyLocked = reviewing && !recalled;
  const before = LESSONS[LESSONS.indexOf(l) - 1], after = LESSONS[LESSONS.indexOf(l) + 1];
  return <Page title={l.title} sub={`${l.use} Suggested prerequisite: ${before?.title ?? 'none; start here'}.`}>
    <nav aria-label="Learning activities" className="flex flex-wrap gap-2">{LOOP.map((s) => { const locked = s === 'study' && studyLocked; return <button key={s} aria-disabled={locked || undefined} aria-describedby={locked ? 'backend-study-locked' : undefined} onClick={() => { if (locked) return; setStage(s); setShow(false); setCovered([]); }} className={`rounded-lg border px-3 py-2 text-sm ${stage === s ? 'border-accent bg-accent/10' : 'border-line'} ${locked ? 'cursor-not-allowed opacity-60' : ''}`}>{locked ? 'Locked: ' : u?.steps.includes(s) ? 'Done: ' : ''}{s}</button>; })}</nav>
    {studyLocked && <p id="backend-study-locked" className="text-xs text-muted">Study is locked during review. Recall from memory and record your result first; then the reference reopens.</p>}
    {reviewing && <Panel title="Retrieval before rereading"><p className="text-sm text-muted">Reconstruct first, compare and check only what your original attempt covered. At least 80% coverage advances the ladder; a lapse returns tomorrow. This is self-assessment, not automated proof.</p></Panel>}
    {stage === 'predict' && <Panel title="Predict the mechanism">
      <p className="mb-3 text-sm">{l.points[0].q} Explain your current guess before opening the reference.</p><Draft id={key('predict')} label="My prediction and the problem it solves" />
      <Button className="mt-3" disabled={words(p.drafts[key('predict')] ?? '') < 10} onClick={() => mark('predict')}>Save prediction and study</Button>
    </Panel>}
    {stage === 'study' && !studyLocked && (!u?.steps.includes('predict') ? <Panel title="Try first"><p className="mb-3 text-sm text-muted">Record a prediction before opening the worked explanation.</p><Button onClick={() => setStage('predict')}>Make a prediction</Button></Panel> : <div className="space-y-4">
      <Panel title="1. Intuition"><p className="text-sm leading-relaxed">{l.analogy}</p><p className="mt-3 text-sm text-muted">{l.use}</p></Panel>
      <Panel title="2. Architecture"><Figure data={l.figure} /></Panel>
      <Panel title="3. Strategies and mechanisms"><div className="space-y-4">{l.points.map((x) => <div key={x.q}><h3 className="text-sm font-semibold">{x.q}</h3><p className="mt-1 text-sm leading-relaxed">{x.a}</p><p className="mt-1 text-sm text-muted">Why: {x.why}</p></div>)}</div><ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">{l.strategies.map((x) => <li key={x}>{x}</li>)}</ul></Panel>
      <Panel title="4. Failures"><p className="text-sm leading-relaxed">{l.failure}</p></Panel>
      <Panel title="5. Trade-offs"><p className="text-sm leading-relaxed">{l.tradeoff}</p></Panel>
      <Panel title="6. Real-world tools"><p className="text-sm leading-relaxed">{l.tools}</p><a href={l.source.url} target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-accent underline">{l.source.title}</a></Panel>
      <Panel title="7. Lab and capacity math"><p className="text-sm">{l.lab.task}</p><p className="mt-3 text-sm text-muted">{l.math.question} Attempt the exercise in the lab activity before checking the answer.</p></Panel>
      <Panel title="8. Interview mastery"><p className="mb-3 text-sm text-muted">Five new rapid-fire follow-ups, not covered above: answer aloud before expanding.</p><div className="space-y-2" data-rapid>{l.rapid.map((x, i) => <details key={x.q} className="rounded-lg border border-line p-3 text-sm"><summary className="cursor-pointer font-semibold"><span className="mr-1.5 font-mono text-xs text-accent">Rapid {i + 1}</span>{x.q}</summary><p className="mt-2 text-muted">{x.a}</p></details>)}</div><div className="mt-5 space-y-4">{l.scenarios.map((x, i) => <Scenario key={x.q} id={key(`scenario:${i}`)} {...x} />)}</div></Panel>
      <Button onClick={() => mark('study')}>Hide reference and recall</Button>
    </div>)}
    {stage === 'recall' && <Panel title="Recall, redraw, then compare">
      <Sketch id={recallKey} /><div className="mt-3"><Draft id={recallKey} label="Explain the drawing, mechanism, failure and trade-off from memory" /></div>
      <RevealButton className="mt-3" size="md" words={words(p.drafts[recallKey] ?? '')} min={20} onReveal={() => setShow(true)}>Compare my recall</RevealButton>
      {show && <div className="mt-4 space-y-3"><Figure data={l.figure} />{l.points.map((x, i) => <label key={x.q} className="flex gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" disabled={!!result} className="mt-1 shrink-0" checked={covered.includes(i)} onChange={(e) => setCovered((c) => e.target.checked ? [...c, i] : c.filter((n) => n !== i))} /><span><strong>{x.a}</strong><span className="mt-1 block text-muted">{covered.includes(i) ? 'Covered in my original recall.' : `Gap: ${x.why}`}</span></span></label>)}
        <p className="text-xs text-muted">Only check ideas present before seeing the reference.</p>
        {reviewing && u?.learnedAt ? <Button disabled={!!result} onClick={() => { const pass = covered.length / l.points.length >= 0.8; const early = !!u && isEarly(u, Date.now()); review(l.id, pass); setRecalled(true); setResult(pass ? early ? `Practice recorded. This review is not due until ${new Date(u!.due!).toLocaleDateString()}, so the spacing ladder stays where it is.` : 'Passed review recorded. Next spacing is scheduled.' : 'Lapse recorded. Repair the gaps and review tomorrow.'); }}>{covered.length / l.points.length >= 0.8 ? 'Record passed review' : 'Record lapse and repair'}</Button> : <Button onClick={() => mark('recall')}>Record comparison and explain why</Button>}
        {result && <p role="status" className="text-sm text-accent">{result}</p>}
      </div>}
    </Panel>}
    {stage === 'explain' && <Panel title="Feynman: explain why">
      <Draft id={key('explain')} label="Teach a new teammate in plain English: analogy, mechanism, number, cost and when not to use it" />
      <p className="my-3 text-xs text-muted">The word count encourages an attempt; it does not assess correctness. Compare and repair your reasoning honestly.</p>
      <RevealButton size="md" words={words(p.drafts[key('explain')] ?? '')} min={40} onReveal={() => setShow(true)}>Compare my explanation</RevealButton>
      {show && <div className="mt-4 space-y-3"><p className="text-sm">{l.points.map((x) => x.a).join(' ')}</p><p className="text-sm text-muted">{l.tradeoff}</p><Button onClick={() => mark('explain')}>I compared and repaired my explanation</Button></div>}
    </Panel>}
    {stage === 'mix' && <Panel title="Mix decisions, not technology names"><p className="mb-4 text-sm text-muted">Answer this topic and a different problem type. Early lessons preview a neighboring topic; later lessons retrieve prior competency areas.</p><MixedPair lesson={l.id} onComplete={() => complete(l.id, 'mix')} />{u?.steps.includes('mix') && <Button className="mt-4" onClick={() => setStage('lab')}>Continue to lab</Button>}</Panel>}
    {stage === 'lab' && <Panel title="Hands-on transfer and capacity">
      <p className="text-sm">{l.lab.task}</p><Link to={l.lab.to} target="_blank" className="mt-3 inline-block text-sm text-accent underline">Open existing playground in a new tab</Link>
      <p className="my-3 text-xs text-muted">Core task: browser exercise or design rehearsal, not a live distributed production system. Record an observation or a reasoned model result and state its limitations.</p>
      <Draft id={key('lab')} label="My observation, explanation and production limitation" /><RevealButton className="mt-3" words={words(p.drafts[key('lab')] ?? '')} onReveal={() => setShowExpect(true)}>Show the expected observation</RevealButton>{showExpect && <p className="mt-2 text-sm text-muted">{l.lab.expect}</p>}
      <div className="mt-5 space-y-3"><p className="text-sm font-semibold">{l.math.question}</p><label className="block text-sm">Numeric answer ({l.math.unit})<input inputMode="decimal" value={mathText} onChange={(e) => { draft(key('math'), e.target.value); setShowMath(false); }} className="mt-2 block w-full rounded-lg border border-line bg-paper p-2" /></label>
        <Button size="sm" disabled={!mathText.trim()} onClick={() => setShowMath(true)}>Check capacity calculation</Button>
        {showMath && <p role="status" className="text-sm text-muted">{mathOk ? 'Within 1% tolerance. ' : 'Rework the calculation. '}{l.math.expression} = {l.math.value.toLocaleString(undefined, { maximumFractionDigits: 6 })} {l.math.unit}. {l.math.caveat}</p>}
      </div>
      {LOCAL_LABS.filter((x) => x.lessons.includes(l.id)).map((x) => <Link key={x.id} to={`/backend/labs#${x.id}`} className="mt-3 block text-sm text-accent underline">Optional runnable lab: {x.title}</Link>)}
      <Button className="mt-4" disabled={!mathOk || !showMath || words(p.drafts[key('lab')] ?? '') < 20} onClick={() => mark('lab')}>Record lab reflection and calculation</Button>
    </Panel>}
    <Panel title="Your progress"><p className="text-sm text-muted">{u?.steps.length ?? 0}/{LOOP.length} activities recorded. {u?.learnedAt ? `${u.rung}/4 reviews passed. ${u.due ? `Next review: ${new Date(u.due).toLocaleDateString()}.` : 'Retention ladder complete; refresh after 42 untouched days.'}` : 'Finish all activities to start spaced reviews.'}</p>
      {u?.learnedAt && <Link to={`/backend/learn/${l.id}?review=1`} className="mt-3 block text-sm text-accent underline">Practise retrieval review</Link>}
      {after && <Link to={`/backend/learn/${after.id}`} className="mt-3 block text-sm text-accent underline">Next lesson: {after.title}</Link>}
    </Panel>
  </Page>;
}
export function Lesson() {
  const { id } = useParams(), [search] = useSearchParams(), l = getLesson(id ?? ''), reviewing = search.has('review');
  return l ? <Content key={`${l.id}:${reviewing}`} l={l} reviewing={reviewing} /> : <Page title="Lesson not found" sub="Choose a lesson from the backend roadmap."><Link to="/backend">Return to roadmap</Link></Page>;
}
