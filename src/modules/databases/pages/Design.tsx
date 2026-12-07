import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Tag } from '@/shared/ui';
import { CAPSTONES, DIMS, getCapstone, guidance, MOCK_MINUTES } from '../capstones';
import type { Attempt } from '../schedule';
import { scoreAttempt } from '../schedule';
import { useDb } from '../store';
import { Draft, Figure, Page, Panel, Sketch, words } from '../ui';
import type { Capstone } from '../types';

function Practice({ capstone: c }: { capstone: Capstone }) {
  const p = useDb((s) => s.progress), draft = useDb((s) => s.draft), save = useDb((s) => s.attempt), studied = useDb((s) => s.studied);
  const timerKey = `${c.id}:timer`, savedStart = p.drafts[timerKey];
  const [started, setStarted] = useState<number | undefined>(savedStart && Number.isFinite(Number(savedStart)) ? Number(savedStart) : undefined);
  const [clock, setClock] = useState(Date.now());
  const stoppedKey = `${c.id}:timerStopped`, savedStop = p.drafts[stoppedKey];
  const [stopped, setStopped] = useState<number | undefined>(savedStop && Number.isFinite(Number(savedStop)) ? Number(savedStop) : undefined);
  const modeKey = `${c.id}:timerMode`, savedMode = p.drafts[modeKey];
  const [mode, setMode] = useState<Attempt['mode']>(savedMode === 'worked' || savedMode === 'faded' || savedMode === 'solo' ? savedMode : guidance(CAPSTONES.indexOf(c)));
  const [show, setShow] = useState(false), [covered, setCovered] = useState<Attempt['covered']>({});
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (!started || stopped) return; const handle = window.setInterval(() => setClock(Date.now()), 1000); return () => window.clearInterval(handle); }, [started, stopped]);
  const elapsed = started ? Math.max(0, Math.floor(((stopped ?? clock) - started) / 1000)) : 0;
  const remaining = Math.max(0, MOCK_MINUTES * 60 - elapsed);
  const phase = DIMS.find((_, i) => elapsed < DIMS.slice(0, i + 1).reduce((n, d) => n + d.minutes * 60, 0));
  const attempts = p.designs[c.id]?.attempts ?? [], last = attempts[attempts.length - 1];
  const text = p.drafts[`${c.id}:attempt`] ?? '';
  return <Page title={c.title} sub={`${c.use} Production depth: SDE-2/3. Try first, then compare the reference; the score is your checklist coverage, not an independent interview grade.`}>
    <Panel title="Design brief"><Tag>{c.track}</Tag><p className="mt-3 text-sm leading-relaxed">{c.prompt}</p>
      <p className="mt-3 text-sm text-muted">Clarify consistency, peak versus sustained load, retention, availability and out-of-scope behavior before drawing.</p>
      <label className="mt-3 block text-sm">Guidance level<select value={mode} disabled={!!started} onChange={(e) => { const value = e.target.value; if (value === 'worked' || value === 'faded' || value === 'solo') setMode(value); }} className="ml-2 rounded border border-line bg-paper p-2"><option value="worked">Worked example</option><option value="faded">Faded hints</option><option value="solo">Solo timed attempt</option></select></label>
      {mode === 'faded' && <details className="mt-3 text-sm"><summary className="cursor-pointer text-accent">Hints after your initial sketch</summary><ul className="mt-2 list-disc space-y-2 pl-5 text-muted">{c.hints.map((hint) => <li key={hint}>{hint}</li>)}</ul></details>}
    </Panel>
    <Panel title={`${MOCK_MINUTES}-minute design attempt`}>
      <p className="text-sm text-muted">Use the timed dimensions below. An interrupted timer survives reload; your written draft and sketch stay on this device. When time expires, finish by comparing honestly rather than editing away missed points.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button disabled={!!started && !saved} onClick={() => { const now = Date.now(); setStarted(now); setStopped(undefined); setClock(now); setShow(false); setCovered({}); setSaved(false); draft(timerKey, String(now)); draft(stoppedKey, ''); draft(modeKey, mode); }}>Start new timed attempt</Button>
        {started && <Button size="sm" onClick={() => { setStarted(undefined); setStopped(undefined); draft(timerKey, ''); draft(stoppedKey, ''); }}>End timer without saving (keep draft)</Button>}
        {started && <span role="timer" className="font-mono text-lg">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} · {phase?.title ?? 'Time complete: compare your attempt'}</span>}
      </div>
      <ol className="my-4 grid gap-2 sm:grid-cols-2">{DIMS.map((d) => <li key={d.id} className={`rounded-lg border p-2 text-sm ${phase?.id === d.id && started ? 'border-accent bg-accent/5' : 'border-line'}`}>{d.title} · {d.minutes} min</li>)}</ol>
      <Sketch id={`${c.id}:design`} /><div className="mt-3"><Draft id={`${c.id}:attempt`} label="Your plain-English design: schema, access paths, numbers, correctness, failures and decisions." /></div>
      <Button className="mt-3" disabled={words(text) < 30} onClick={() => { const now = Date.now(); setShow(true); setClock(now); if (started && !stopped) { setStopped(now); draft(stoppedKey, String(now)); } }}>Compare with the reference</Button>
    </Panel>
    {show && <div className="space-y-4">
      <Panel title="Worked architecture and explanation"><Figure data={c.figure} /><p className="mt-3 text-sm text-muted">Read each mechanism below, then repair the drawing and explain why each choice fits this workload.</p></Panel>
      {DIMS.map((dim) => <Panel key={dim.id} title={dim.title}>
        <div className="space-y-3">{c.ref[dim.id].map((point, i) => <label key={point.a} className="flex gap-3 rounded-lg border border-line p-3 text-sm">
          <input type="checkbox" disabled={saved} checked={covered[dim.id]?.includes(i) ?? false} onChange={(e) => setCovered((cur) => ({ ...cur, [dim.id]: e.target.checked ? [...(cur[dim.id] ?? []), i] : (cur[dim.id] ?? []).filter((x) => x !== i) }))} className="mt-1 shrink-0" />
          <span><strong>{point.a}</strong><span className="mt-1 block text-muted">{covered[dim.id]?.includes(i) ? `Covered: ${point.why}` : `Missed-point feedback: ${point.why}`}</span></span>
        </label>)}</div>
      </Panel>)}
      <Panel title="Record feedback">
        <p className="text-sm text-muted">Check only reference points present in your original attempt. Missing points remain in the gap log until a later attempt covers them. Honest partial scores are more useful than perfect scores after reading.</p>
        <p className="my-3 font-mono text-lg">Self-reported coverage: {scoreAttempt(covered, c)}%</p>
        <div className="flex flex-wrap gap-3"><Button disabled={saved || !started} onClick={() => { const now = Date.now(); save(c.id, { id: crypto.randomUUID(), at: new Date(now).toISOString(), seconds: Math.min(MOCK_MINUTES * 60, elapsed), mode, covered }); setSaved(true); setStarted(undefined); setStopped(undefined); draft(timerKey, ''); draft(stoppedKey, ''); }}>Save timed attempt and gaps</Button>
          {mode === 'worked' && <Button onClick={() => studied(c.id)}>I studied the worked design after trying</Button>}</div>
        {!started && !saved && <p className="mt-2 text-xs text-faint">Start a timer before saving a timed attempt. A worked study can be recorded without a timer.</p>}
        {saved && <p role="status" className="mt-3 text-sm text-accent">Attempt saved. A redo is scheduled in 7 days until a subsequent attempt reaches 80% coverage.</p>}
      </Panel>
    </div>}
    {last && <Panel title="Attempt history"><p className="text-sm text-muted">{attempts.length} attempts · latest {last.score}% · {Math.ceil(last.seconds / 60)} minutes. {p.designs[c.id]?.redo ? `Redo: ${new Date(p.designs[c.id].redo!).toLocaleDateString()}.` : 'Redo passed; refresh after 42 untouched days.'}</p><Link className="mt-2 inline-block text-sm text-accent underline" to="/databases/gaps">Review specific gaps</Link></Panel>}
  </Page>;
}
export function Design() {
  const { id } = useParams(), c = getCapstone(id ?? '');
  return c ? <Practice key={c.id} capstone={c} /> : <Page title="Design not found" sub="Choose a capstone from the roadmap."><Link to="/databases">Return to roadmap</Link></Page>;
}
