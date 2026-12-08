import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Button, Tag } from '@/shared/ui';
import { DIMS, getCapstone, MOCK_MINUTES } from '../capstones';
import { scoreAttempt } from '../schedule';
import type { Attempt } from '../schedule';
import { useBackend } from '../store';
import { Draft, Figure, Page, Panel, Sketch, words } from '../ui';
import type { Capstone } from '../types';

function Practice({ c }: { c: Capstone }) {
  const p = useBackend((s) => s.progress), draft = useBackend((s) => s.draft), save = useBackend((s) => s.attempt);
  const key = (part: string) => `${c.id}:${part}`;
  const numeric = (part: string) => { const s = p.drafts[key(part)]; return s && Number.isFinite(Number(s)) && Number(s) > 0 ? Number(s) : undefined; };
  const [started, setStarted] = useState<number | undefined>(() => numeric('started'));
  const [stopped, setStopped] = useState<number | undefined>(() => numeric('stopped'));
  const savedMode = p.drafts[key('mode')];
  const [mode, setMode] = useState<Capstone['mode']>(savedMode === 'worked' || savedMode === 'faded' || savedMode === 'solo' ? savedMode : c.mode);
  const [clock, setClock] = useState(Date.now()), [show, setShow] = useState(false), [saved, setSaved] = useState(false), [hints, setHints] = useState(false);
  const [covered, setCovered] = useState<Attempt['covered']>({});
  const text = p.drafts[key('attempt')] ?? '';
  useEffect(() => { if (!started || stopped) return; const timer = window.setInterval(() => setClock(Date.now()), 1000); return () => window.clearInterval(timer); }, [started, stopped]);
  const elapsed = started ? Math.max(0, Math.floor(((stopped ?? clock) - started) / 1000)) : 0;
  const remaining = Math.max(0, MOCK_MINUTES * 60 - elapsed);
  const phase = DIMS.find((_, i) => elapsed < DIMS.slice(0, i + 1).reduce((n, d) => n + d.minutes * 60, 0));
  const attempts = p.designs[c.id]?.attempts ?? [], last = attempts.at(-1);
  const clearTimer = () => { setStarted(undefined); setStopped(undefined); draft(key('started'), ''); draft(key('stopped'), ''); };
  const compared = !!started && !!stopped;
  return <Page title={c.title} sub="Production practice with explicit assumptions, failure handling and decision trade-offs. Checklist coverage is self-reported, not an independent interview grade.">
    <Panel title="Production brief"><Tag>{c.mode} by default</Tag><p className="mt-3 text-sm leading-relaxed">{c.prompt}</p>
      <label className="mt-4 block text-sm">Guidance level<select value={mode} disabled={!!started} onChange={(e) => {
        const v = e.target.value; if (v === 'worked' || v === 'faded' || v === 'solo') { setMode(v); setHints(false); }
      }} className="ml-2 rounded border border-line bg-paper p-2"><option value="worked">Worked after an initial attempt</option><option value="faded">Faded hints after an initial attempt</option><option value="solo">Solo, no pre-comparison hints</option></select></label>
      <p className="mt-3 text-xs text-muted">Worked mode reveals the architecture after your first draft; faded mode offers selected hints; solo mode withholds both until comparison. Studying a solution is not independent mastery.</p>
      {started && words(text) >= 15 && !compared && mode !== 'solo' && <div className="mt-3 space-y-3"><Button size="sm" onClick={() => setHints(true)}>{mode === 'worked' ? 'Study worked architecture after my attempt' : 'Reveal selected hints'}</Button>
        {hints && (mode === 'worked' ? <Figure data={c.figure} /> : <ul className="list-disc space-y-2 pl-5 text-sm text-muted">{c.hints.map((h) => <li key={h}>{h}</li>)}</ul>)}
      </div>}
    </Panel>
    <Panel title={`${MOCK_MINUTES}-minute practice`}>
      <p className="text-sm text-muted">Start a timer, attempt the brief, then freeze time for comparison. Reload preserves the timer and draft. If time expires, compare honestly; overtime is recorded rather than hidden.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3"><Button disabled={!!started} onClick={() => {
        const now = Date.now(); setStarted(now); setStopped(undefined); setClock(now); setShow(false); setSaved(false); setCovered({}); setHints(false);
        draft(key('started'), String(now)); draft(key('stopped'), ''); draft(key('mode'), mode);
      }}>Start new timed attempt</Button>{started && <Button size="sm" onClick={() => { clearTimer(); setShow(false); setCovered({}); }}>End timer without saving (keep draft)</Button>}
        {started && <span role="timer" className="font-mono text-lg">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')} / {elapsed > MOCK_MINUTES * 60 ? 'Overtime: compare now' : phase?.title ?? 'Time complete'}</span>}
      </div>
      <ol className="my-4 grid gap-2 sm:grid-cols-2">{DIMS.map((d) => <li key={d.id} className={`rounded-lg border p-2 text-sm ${started && phase?.id === d.id ? 'border-accent bg-accent/5' : 'border-line'}`}>{d.title} / {d.minutes} min</li>)}</ol>
      <Sketch id={key('sketch')} /><div className="mt-3"><Draft id={key('attempt')} label="My design: contracts, data, numbers, correctness, security, operations and decisions" /></div>
      <Button className="mt-3" disabled={!started || words(text) < 30 || saved} onClick={() => {
        const now = Date.now(); if (!stopped) { setStopped(now); setClock(now); draft(key('stopped'), String(now)); } setShow(true);
      }}>Freeze attempt and compare</Button>
    </Panel>
    {show && compared && <div className="space-y-4"><Panel title="Worked architecture with explanation"><Figure data={c.figure} /></Panel>
      {DIMS.map((dim) => <Panel key={dim.id} title={dim.title}><div className="space-y-3">{c.ref[dim.id].map((point, i) => <label key={point.a} className="flex gap-3 rounded-lg border border-line p-3 text-sm">
        <input type="checkbox" checked={covered[dim.id]?.includes(i) ?? false} disabled={saved} className="mt-1 shrink-0" onChange={(e) => setCovered((cur) => ({ ...cur, [dim.id]: e.target.checked ? [...(cur[dim.id] ?? []), i] : (cur[dim.id] ?? []).filter((x) => x !== i) }))} />
        <span><strong>{point.a}</strong><span className="mt-2 block text-muted">{covered[dim.id]?.includes(i) ? 'Covered: ' : 'Missed-point feedback: '}{point.why}</span></span>
      </label>)}</div><Link to={`/backend/learn/${dim.lesson}`} className="mt-3 inline-block text-sm text-accent underline">Repair the underlying competency</Link></Panel>)}
      <Panel title="Record feedback"><p className="text-sm text-muted">Check only points present in your original attempt. Missing points feed the gap log and revision recommendations. Repair after scoring; do not score the repair as original knowledge.</p>
        <p className="my-3 font-mono text-lg">Self-reported coverage: {scoreAttempt(covered, c)}%</p>
        <Button disabled={saved} onClick={() => {
          save(c.id, { id: crypto.randomUUID(), at: new Date().toISOString(), seconds: elapsed, mode, covered });
          setSaved(true); clearTimer();
        }}>Save attempt and specific gaps</Button>
      </Panel>
    </div>}
    {saved && <p role="status" className="text-sm text-accent">Attempt saved. {p.designs[c.id]?.redo ? 'A seven-day redo is scheduled until a later attempt reaches 80% coverage.' : 'Redo passed; refresh after 42 untouched days.'}</p>}
    {last && <Panel title="Attempt history"><p className="text-sm text-muted">{attempts.length} attempts / latest {last.score}% / {last.mode} / {Math.ceil(last.seconds / 60)} minutes. {p.designs[c.id]?.redo ? `Redo: ${new Date(p.designs[c.id].redo!).toLocaleDateString()}.` : 'Refresh after 42 untouched days.'}</p><Link to="/backend/gaps" className="mt-3 inline-block text-sm text-accent underline">Inspect specific gaps</Link></Panel>}
  </Page>;
}
export function Design() {
  const { id } = useParams(), c = getCapstone(id ?? '');
  return c ? <Practice key={c.id} c={c} /> : <Page title="Capstone not found" sub="Choose a production brief from the roadmap."><Link to="/backend">Return to roadmap</Link></Page>;
}
