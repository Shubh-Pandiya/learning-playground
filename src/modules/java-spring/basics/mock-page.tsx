import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Timer, XCircle } from 'lucide-react';
import { Button, Callout, Card, Tag } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';
import { basicById } from './index';
import { INTERVIEW_BANK, type InterviewQuestion } from './interviews';
import { basicPath } from './lesson';
import { coverage, keyPoints, MOCK_QUESTIONS, pickMock, SECONDS_PER_QUESTION, type MockItem } from './mock';
import { useBasics } from './store';

const base = '/java-spring';
const BANDS: { id: InterviewQuestion['band']; label: string }[] = [
  { id: '0-2', label: '0–2 years' }, { id: '2-5', label: '2–5 years' }, { id: '5+', label: '5+ years' },
];
const clock = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
const trackOf = (lesson: string) => basicById(lesson)?.track;

/** A timed, mixed round from the interview bank with key-point feedback (LEARNING_STANDARD.md L9, L3). */
export function MockInterviewPage() {
  const saveMock = useBasics((s) => s.saveMock);
  const history = useBasics((s) => s.mocks) ?? [];
  const [band, setBand] = useState<InterviewQuestion['band']>('0-2');
  const [seed, setSeed] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [shown, setShown] = useState(false);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [items, setItems] = useState<MockItem[]>([]);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const round = useMemo(() => (seed === null ? [] : pickMock(INTERVIEW_BANK, band, seed, trackOf)), [band, seed]);
  const running = seed !== null && stoppedAt === null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  const limit = round.length * SECONDS_PER_QUESTION;
  const elapsed = Math.max(0, Math.round(((stoppedAt ?? now) - startedAt) / 1000));
  const remaining = limit - elapsed;
  const finished = seed !== null && items.length === round.length && round.length > 0;
  const current = round[index];
  const points = current ? keyPoints(current.item.a) : [];

  const start = () => {
    const t = Date.now();
    setSeed(t); setStartedAt(t); setNow(t); setStoppedAt(null); setIndex(0); setAnswer(''); setShown(false); setTicked(new Set()); setItems([]); setSaved(false);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const next = () => {
    const done = [...items, { id: current.id, covered: ticked.size, total: points.length }];
    setItems(done); setAnswer(''); setShown(false); setTicked(new Set());
    if (done.length === round.length) setStoppedAt(Date.now()); else setIndex(index + 1);
    requestAnimationFrame(() => heading.current?.focus());
  };

  return <div className="space-y-6">
    <header className="space-y-3">
      <Link to={`${base}/interviews`} className="text-xs text-muted underline">Interview questions</Link>
      <h1 className="font-mono text-2xl font-semibold">Timed mock interview</h1>
      <p className="max-w-3xl text-sm text-muted">{MOCK_QUESTIONS} mixed questions, about {SECONDS_PER_QUESTION / 60} minutes each, like a real screen. Write your answer before you see ours, then tick the key points you really covered. Missed points tell you exactly what to revise. Your typed answers stay on this page and are not saved.</p>
    </header>

    {seed === null || finished ? <Card className="space-y-3">
      <p className="text-sm font-semibold">Pick your level</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Experience level">{BANDS.map((b) => <Button key={b.id} active={band === b.id} aria-pressed={band === b.id} onClick={() => setBand(b.id)}>{b.label}</Button>)}</div>
      <Button variant="primary" icon={<Timer size={14} />} onClick={start}>{finished ? 'Start another round' : `Start a ${round.length || MOCK_QUESTIONS}-question round`}</Button>
    </Card> : null}

    {seed !== null && !finished && current && <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tag>{`Question ${index + 1} of ${round.length}`}</Tag>
        <span role="timer" aria-live="off" className={`font-mono text-lg ${remaining < 0 ? 'text-bad' : ''}`}>{remaining >= 0 ? `${clock(remaining)} left` : `${clock(remaining)} over time`}</span>
      </div>
      <h2 ref={heading} tabIndex={-1} className="font-mono text-base font-semibold outline-none">{current.item.q}</h2>
      <label className="block space-y-1 text-sm">
        <span className="text-muted">Your answer (say it out loud as you type)</span>
        <textarea value={answer} disabled={shown} onChange={(e) => setAnswer(e.target.value)} rows={5} className="w-full rounded-lg border border-line bg-paper p-3 text-sm" />
      </label>
      {!shown ? <RevealButton words={countWords(answer)} onReveal={() => setShown(true)}>Lock my answer and compare</RevealButton> : <div className="space-y-3">
        <p className="text-sm font-semibold">Tick each key point your answer covered</p>
        <ul className="space-y-2">{points.map((p, i) => <li key={p}><label className="flex gap-3 rounded-lg border border-line p-3 text-sm">
          <input type="checkbox" className="mt-1 shrink-0" checked={ticked.has(i)} onChange={(e) => setTicked((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
          <span>{p}</span></label></li>)}</ul>
        {current.item.followup && <p className="text-sm text-muted"><strong>Likely follow-up:</strong> {current.item.followup}</p>}
        <Button variant="primary" onClick={next}>{index + 1 < round.length ? 'Next question' : 'Finish round'}</Button>
      </div>}
    </Card>}

    {finished && <Card className="space-y-4">
      <h2 ref={heading} tabIndex={-1} className="font-mono text-lg font-semibold outline-none">Round result: {coverage(items)}% of key points in {clock(elapsed)} {elapsed > limit ? `(${clock(elapsed - limit)} over)` : `(limit ${clock(limit)})`}</h2>
      <ul className="space-y-3">{items.map((it) => {
        const q = round.find((r) => r.id === it.id)!.item, lesson = basicById(q.lesson), full = it.covered === it.total;
        return <li key={it.id} className="flex gap-3 text-sm">
          {full ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" aria-label="All points covered" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-bad" aria-label="Points missed" />}
          <span><strong>{q.q}</strong> {it.covered}/{it.total} points.{' '}
            {!full && lesson && <Link to={basicPath(lesson)} className="text-accent underline">Revise: {lesson.title.split(':')[0]}</Link>}</span>
        </li>;
      })}</ul>
      <Button disabled={saved} onClick={() => { saveMock({ at: new Date(startedAt).toISOString(), band, seconds: elapsed, items }); setSaved(true); }}>{saved ? 'Saved to your history' : 'Save this result'}</Button>
    </Card>}

    {history.length > 0 && <Callout tone="info" title="Your recent rounds">
      <ul className="space-y-1 text-sm">{history.slice(0, 5).map((r) => <li key={r.at}>{new Date(r.at).toLocaleDateString()} · {BANDS.find((b) => b.id === r.band)?.label} · {coverage(r.items)}% · {clock(r.seconds)}</li>)}</ul>
    </Callout>}
  </div>;
}
