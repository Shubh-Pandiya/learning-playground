import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Button, Tag } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { getLesson, LESSONS, LOOP, type LoopStep } from '../curriculum';
import { useDb } from '../store';
import { isEarly } from '../schedule';
import { Draft, Figure, MixedPair, Page, Panel, Sketch, words } from '../ui';
import type { Lesson as LessonData } from '../types';

function Scenario({ id, q, a }: { id: string; q: string; a: string }) {
  const text = useDb((s) => s.progress.drafts[id] ?? ''), [show, setShow] = useState(false);
  return <div className="space-y-2 rounded-lg border border-line p-3"><Draft id={id} label={q} /><RevealButton words={words(text)} onReveal={() => setShow(true)}>Compare scenario reasoning</RevealButton>
    {show && <p className="text-sm leading-relaxed text-muted">{a}</p>}</div>;
}
function Content({ lesson: l }: { lesson: LessonData }) {
  const [search] = useSearchParams(), reviewing = search.has('review');
  const p = useDb((s) => s.progress), complete = useDb((s) => s.complete), review = useDb((s) => s.review), draft = useDb((s) => s.draft);
  const u = p.units[l.id], key = (suffix: string) => `${l.id}:${suffix}`;
  const recallKey = key(reviewing ? `review-recall:${u?.lastReview ?? 'first'}` : 'recall');
  const [stage, setStage] = useState<LoopStep>(reviewing ? 'recall' : LOOP.find((s) => !u?.steps.includes(s)) ?? 'study');
  const [reference, setReference] = useState(false), [covered, setCovered] = useState<number[]>([]);
  const [reviewResult, setReviewResult] = useState<string>();
  const mathText = p.drafts[key('math')] ?? '';
  const mathOk = mathText.trim() !== '' && Number.isFinite(Number(mathText)) && Math.abs(Number(mathText) - l.math.value) <= Math.max(0.01, Math.abs(l.math.value) * 0.01);
  const [showMath, setShowMath] = useState(false), [showExpect, setShowExpect] = useState(false);
  // In review, the reference stays closed until this recall is recorded: retrieval before rereading.
  const [recalled, setRecalled] = useState(false), studyLocked = reviewing && !recalled;
  const mark = (s: LoopStep) => { complete(l.id, s); if (s === 'recall') setRecalled(true); const i = LOOP.indexOf(s); if (i < LOOP.length - 1) setStage(LOOP[i + 1]); setReference(false); };
  return <Page title={l.title} sub={`${l.use} Prerequisite: ${LESSONS.indexOf(l) === 0 ? 'none; start here' : LESSONS[LESSONS.indexOf(l) - 1].title}.`}>
    <div className="flex flex-wrap gap-2"><Tag>{l.track}</Tag>{LOOP.map((s) => { const locked = s === 'study' && studyLocked; return <button key={s} aria-disabled={locked || undefined} aria-describedby={locked ? 'db-study-locked' : undefined} onClick={() => { if (locked) return; setStage(s); setReference(false); }} className={`rounded-lg border px-3 py-2 text-sm ${stage === s ? 'border-accent bg-accent/10' : 'border-line'} ${locked ? 'cursor-not-allowed opacity-60' : ''}`}>{locked ? 'Locked: ' : u?.steps.includes(s) ? '✓ ' : ''}{s}</button>; })}</div>
    {studyLocked && <p id="db-study-locked" className="text-xs text-muted">Study is locked during review. Recall from memory and record your result first; then the reference reopens.</p>}
    {reviewing && <Panel title="Spaced retrieval review"><p className="text-sm text-muted">Do not reread first. Reconstruct the mechanism, then compare each reference point honestly. At least 80% coverage advances the review; a lapse returns tomorrow. Self-assessment is not an independent grade.</p></Panel>}
    {stage === 'predict' && <Panel title="Predict before you study">
      <p className="mb-3 text-sm text-muted">A production request now needs this mechanism. What problem does it solve, and what could go wrong? Make your own prediction before reading the analogy or reference.</p>
      <Draft id={key('predict')} label={`Why might an engineer need ${l.title.toLowerCase()}?`} />
      <Button className="mt-3" disabled={words(p.drafts[key('predict')] ?? '') < 15} onClick={() => mark('predict')}>Save prediction and study</Button>
    </Panel>}
    {stage === 'study' && !studyLocked && <div className="space-y-4">
      {!u?.steps.includes('predict') ? <Panel title="Try first"><p className="text-sm text-muted">Save a prediction before opening the worked explanation.</p><Button className="mt-3" onClick={() => setStage('predict')}>Make a prediction</Button></Panel> : <>
        <Panel title="1. Intuition"><p className="text-sm leading-relaxed">{l.analogy}</p><p className="mt-3 text-sm text-muted">{l.use}</p>
          <div className="mt-4" data-terms><h3 className="text-xs font-semibold uppercase tracking-wide text-faint">Words to know</h3><dl className="mt-2 grid gap-2 sm:grid-cols-2">{l.terms.map((t) => <div key={t.term} className="rounded-lg border border-line p-2.5 text-sm"><dt className="font-semibold">{t.term}</dt><dd className="mt-0.5 leading-relaxed text-muted">{t.means}</dd></div>)}</dl></div></Panel>
        <Panel title="2. Architecture"><Figure data={l.figure} /></Panel>
        <Panel title="3. Strategies and mechanism"><div className="space-y-3">{l.points.map((point) => <div key={point.q}><h3 className="text-sm font-semibold">{point.q}</h3><p className="mt-1 text-sm leading-relaxed text-muted">{point.a}</p><p className="mt-1 text-xs text-accent">Why: {point.why}</p></div>)}</div><ul className="mt-4 list-disc space-y-2 pl-5 text-sm text-muted">{l.strategies.map((s) => <li key={s}>{s}</li>)}</ul></Panel>
        <Panel title="4. Failures"><p className="text-sm leading-relaxed text-muted">{l.failure}</p></Panel>
        <Panel title="5. Trade-offs"><p className="text-sm leading-relaxed text-muted">{l.tradeoff}</p></Panel>
        <Panel title="6. Real-world tools"><p className="text-sm leading-relaxed text-muted">{l.tools}</p><a className="mt-3 inline-block text-sm text-accent underline" href={l.source.url} target="_blank" rel="noreferrer">{l.source.title} · free reference</a></Panel>
        <Panel title="7. Hands-on lab and capacity math"><p className="text-sm text-muted">{l.lab.task}</p><p className="mt-2 text-sm">{l.math.question}</p><p className="mt-2 text-xs text-faint">You will attempt the lab and calculation in the lab step. Browser playgrounds demonstrate selected mechanisms, not a running distributed production cluster.</p></Panel>
        <Panel title="8. Interview mastery"><p className="mb-2 text-sm text-muted">Five new rapid-fire follow-ups, not covered above: answer aloud before revealing.</p><div className="space-y-2" data-rapid>{l.rapid.map((r, i) => <details key={r.q} className="rounded-lg border border-line p-3 text-sm"><summary className="cursor-pointer font-semibold"><span className="mr-1.5 font-mono text-xs text-accent">Rapid {i + 1}</span>{r.q}</summary><p className="mt-2 text-muted">{r.a}</p></details>)}</div>
          <div className="mt-4 space-y-4">{l.scenarios.map((s, i) => <Scenario key={s.q} id={key(`scenario-${i}`)} {...s} />)}</div>
        </Panel>
        <Button onClick={() => mark('study')}>Hide reference and reconstruct from memory</Button>
      </>}
    </div>}
    {stage === 'recall' && <Panel title="Redraw, recall, then compare">
      <Sketch id={recallKey} /><div className="mt-3"><Draft id={recallKey} label="Explain the drawing in plain English, including a failure and a trade-off." /></div>
      <RevealButton className="mt-3" size="md" words={words(p.drafts[recallKey] ?? '')} min={20} onReveal={() => setReference(true)}>Compare with reference</RevealButton>
      {reference && <div className="mt-4 space-y-3"><Figure data={l.figure} />{l.points.map((point, i) => <label key={point.q} className="flex gap-2 rounded-lg border border-line p-3 text-sm"><input type="checkbox" checked={covered.includes(i)} onChange={(e) => setCovered((c) => e.target.checked ? [...c, i] : c.filter((x) => x !== i))} className="mt-1 shrink-0" /><span><strong>{point.a}</strong><span className="mt-1 block text-muted">{covered.includes(i) ? 'Covered in my recall.' : `Gap: ${point.why}`}</span></span></label>)}
        <p className="text-xs text-faint">Check only what your original attempt covered, not what you have just read.</p>
        {reviewing && u?.learnedAt ? <Button disabled={!!reviewResult} onClick={() => { const pass = covered.length / l.points.length >= 0.8; const early = !!u && isEarly(u, Date.now()); review(l.id, pass); setRecalled(true); setReviewResult(pass ? early ? `Practice recorded. This review is not due until ${new Date(u!.due!).toLocaleDateString()}, so the spacing ladder stays where it is.` : 'Review recorded. Next spacing is scheduled; retained topics return after 42 untouched days.' : 'Lapse recorded. Review again tomorrow; repair the missed points first.'); }}>{covered.length / l.points.length >= 0.8 ? 'Record passed review' : 'Record lapse and repair'}</Button>
          : <Button onClick={() => mark('recall')}>Record comparison and explain why</Button>}
        {reviewResult && <p role="status" className="text-sm text-accent">{reviewResult}</p>}
      </div>}
    </Panel>}
    {stage === 'explain' && <Panel title="Feynman: explain why">
      <Draft id={key('explain')} label="Explain this to a new backend teammate in 40–180 words." />
      <ul className="my-3 list-disc space-y-1 pl-5 text-sm text-muted"><li>Use an everyday example and define unfamiliar terms.</li><li>State the mechanism, a number and what you gain.</li><li>State the cost and when this is the wrong choice.</li></ul>
      <p className="mb-3 text-xs text-faint">This is a writing aid, not automatic proof of understanding. Compare your explanation with the mechanism and trade-off reference after your attempt.</p>
      <RevealButton size="md" words={words(p.drafts[key('explain')] ?? '')} min={40} onReveal={() => setReference(true)}>Compare my explanation</RevealButton>
      {reference && <div className="mt-3 space-y-3"><p className="text-sm text-muted">{l.points.map((p) => p.a).join(' ')}</p><p className="text-sm text-muted">{l.tradeoff}</p><Button onClick={() => mark('explain')}>I compared and repaired my explanation</Button></div>}
    </Panel>}
    {stage === 'mix' && <Panel title="Interleave SDE and DE decisions"><p className="mb-4 text-sm text-muted">Switch problem types. Decide from the workload, not from the last technology you read.</p><MixedPair scope={l.id} offset={LESSONS.indexOf(l) * 2} onComplete={() => complete(l.id, 'mix')} />
      {u?.steps.includes('mix') && <Button className="mt-4" onClick={() => setStage('lab')}>Continue to the lab</Button>}
    </Panel>}
    {stage === 'lab' && <Panel title="Hands-on transfer and capacity">
      <p className="text-sm">{l.lab.task}</p><Link target="_blank" to={l.lab.to} className="mt-2 inline-block text-sm text-accent underline">Open the related playground (new tab)</Link>
      <p className="mt-2 text-xs text-faint">Complete the task using suitable seed data or the described model. These are browser exercises; external cluster, restore and vendor operations are design rehearsals unless you run them in your own safe environment.</p>
      <div className="mt-4"><Draft id={key('lab')} label="What did you observe? Explain the result and its production limitation." /></div>
      <RevealButton className="mt-3" words={words(p.drafts[key('lab')] ?? '')} onReveal={() => setShowExpect(true)}>Show the expected observation</RevealButton>{showExpect && <p className="mt-2 text-sm text-muted">{l.lab.expect}</p>}
      <div className="mt-5 space-y-2"><p className="text-sm font-semibold">{l.math.question}</p><label className="block text-sm">Your numeric answer ({l.math.unit})<input value={mathText} inputMode="decimal" onChange={(e) => draft(key('math'), e.target.value)} className="mt-1 block w-full rounded-lg border border-line bg-paper p-2" /></label>
        <Button size="sm" disabled={!mathText.trim()} onClick={() => setShowMath(true)}>Check capacity math</Button>
        {showMath && <p role="status" className="text-sm text-muted">{mathOk ? 'Within 1% tolerance. ' : 'Rework the calculation. '}Reference: {l.math.expression} = {l.math.value.toLocaleString(undefined, { maximumFractionDigits: 3 })} {l.math.unit}. {l.math.caveat}</p>}
      </div>
      <Button className="mt-4" disabled={!mathOk || !showMath || words(p.drafts[key('lab')] ?? '') < 20} onClick={() => mark('lab')}>Record lab reflection and calculation</Button>
    </Panel>}
    <Panel title="Your progress"><p className="text-sm text-muted">{u?.steps.length ?? 0}/{LOOP.length} loop activities recorded. {u?.learnedAt ? `Learned; ${u.rung}/4 reviews passed. ${u.due ? `Next review: ${new Date(u.due).toLocaleDateString()}.` : 'Retention ladder complete.'}` : 'Finish all six activities to begin spaced reviews.'}</p>
      {u?.learnedAt && <Link to={`/databases/learn/${l.id}?review=1`} className="mt-3 inline-block text-sm text-accent underline">Practise retrieval review</Link>}
      {LESSONS[LESSONS.indexOf(l) + 1] && <Link to={`/databases/learn/${LESSONS[LESSONS.indexOf(l) + 1].id}`} className="mt-3 block text-sm text-accent underline">Next lesson: {LESSONS[LESSONS.indexOf(l) + 1].title}</Link>}
    </Panel>
  </Page>;
}
export function Lesson() {
  const { id } = useParams(), [search] = useSearchParams(), l = getLesson(id ?? '');
  return l ? <Content key={`${l.id}:${search.has('review')}`} lesson={l} /> : <Page title="Lesson not found" sub="Choose a lesson from the database roadmap."><Link to="/databases">Return to roadmap</Link></Page>;
}
