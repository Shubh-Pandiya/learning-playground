import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Timer, XCircle } from 'lucide-react';
import { Button } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';
import { LESSONS } from '../data/lessons';
import { coverage, keyPoints, pickRound, ROUND_QUESTIONS, SECONDS_PER_QUESTION, type RoundItem, type RoundQuestion } from '../mockRound';
import { useKafka } from '../store';
import { PageBar } from '../ui/PageBar';
import { Rich } from '../ui/Rich';

const POOL: RoundQuestion[] = LESSONS.flatMap((l) => l.interview.map((q, k) => ({ id: `${l.id}:${k}`, lessonId: l.id, q: q.q, a: q.a })));
const clock = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
const lessonOf = (id: string) => LESSONS.find((l) => l.id === id);

/** Timed, mixed interview round with key-point feedback (LEARNING_STANDARD.md L9, L3). */
export function MockRoundPage() {
  const saveRound = useKafka((s) => s.saveRound);
  const history = useKafka((s) => s.rounds) ?? [];
  const [seed, setSeed] = useState<number | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [shown, setShown] = useState(false);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [items, setItems] = useState<RoundItem[]>([]);
  const [saved, setSaved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  const round = useMemo(() => (seed === null ? [] : pickRound(POOL, seed)), [seed]);
  const running = seed !== null && stoppedAt === null;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  const limit = round.length * SECONDS_PER_QUESTION;
  const elapsed = Math.max(0, Math.round(((stoppedAt ?? now) - startedAt) / 1000));
  const remaining = limit - elapsed;
  const finished = round.length > 0 && items.length === round.length;
  const current = round[index];
  const points = current ? keyPoints(current.a) : [];
  const focusHeading = () => requestAnimationFrame(() => heading.current?.focus());

  const start = () => {
    const t = Date.now();
    setSeed(t); setStartedAt(t); setNow(t); setStoppedAt(null); setIndex(0); setAnswer(''); setShown(false); setTicked(new Set()); setItems([]); setSaved(false);
    focusHeading();
  };
  const next = () => {
    const done = [...items, { id: current.id, covered: ticked.size, total: points.length }];
    setItems(done); setAnswer(''); setShown(false); setTicked(new Set());
    if (done.length === round.length) setStoppedAt(Date.now()); else setIndex(index + 1);
    focusHeading();
  };

  return (
    <div className="flex h-full flex-col">
      <PageBar back="/kafka/drills" backLabel="Drills" eyebrow="Timed practice" title="Timed interview round" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-5 px-6 py-6">
          <p className="text-[13px] leading-relaxed text-muted">
            {ROUND_QUESTIONS} questions from different lessons, about {SECONDS_PER_QUESTION / 60} minutes each, like a real system-design screen. Write your answer first, then tick the key points you really covered. Missed points tell you exactly which lesson to revisit. Your typed answers stay on this page and are not saved.
          </p>

          {(seed === null || finished) && (
            <Button variant="primary" icon={<Timer size={14} />} onClick={start}>{finished ? 'Start another round' : `Start a ${ROUND_QUESTIONS}-question round`}</Button>
          )}

          {current && !finished && (
            <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[12px] text-muted">Question {index + 1} of {round.length} · {lessonOf(current.lessonId)?.title}</span>
                <span role="timer" aria-live="off" className={`font-mono text-lg ${remaining < 0 ? 'text-bad' : ''}`}>{remaining >= 0 ? `${clock(remaining)} left` : `${clock(remaining)} over time`}</span>
              </div>
              <h2 ref={heading} tabIndex={-1} className="font-mono text-[15px] font-semibold outline-none"><Rich text={current.q} /></h2>
              <label className="block space-y-1 text-[12.5px] text-muted">
                Your answer (say it out loud as you type)
                <textarea value={answer} disabled={shown} onChange={(e) => setAnswer(e.target.value)} rows={5} className="mt-1 block w-full resize-y rounded-lg border border-line bg-paper p-2 text-[13px] leading-relaxed text-ink focus:border-accent" />
              </label>
              {!shown ? (
                <RevealButton words={countWords(answer)} onReveal={() => setShown(true)}>Lock my answer and compare</RevealButton>
              ) : (
                <div className="space-y-3">
                  <p className="text-[13px] font-semibold">Tick each key point your answer covered</p>
                  <ul className="space-y-2">
                    {points.map((p, i) => (
                      <li key={p}>
                        <label className="flex gap-3 rounded-lg border border-line p-2.5 text-[12.5px] leading-relaxed">
                          <input type="checkbox" className="mt-1 shrink-0" checked={ticked.has(i)} onChange={(e) => setTicked((s) => { const n = new Set(s); if (e.target.checked) n.add(i); else n.delete(i); return n; })} />
                          <span><Rich text={p} /></span>
                        </label>
                      </li>
                    ))}
                  </ul>
                  <Button variant="primary" onClick={next}>{index + 1 < round.length ? 'Next question' : 'Finish round'}</Button>
                </div>
              )}
            </div>
          )}

          {finished && (
            <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
              <h2 ref={heading} tabIndex={-1} className="font-mono text-[15px] font-semibold outline-none">
                Round result: {coverage(items)}% of key points in {clock(elapsed)} {elapsed > limit ? `(${clock(elapsed - limit)} over)` : `(limit ${clock(limit)})`}
              </h2>
              <ul className="space-y-3">
                {items.map((it) => {
                  const q = round.find((r) => r.id === it.id)!, lesson = lessonOf(q.lessonId), full = it.covered === it.total;
                  return (
                    <li key={it.id} className="flex gap-2 text-[12.5px]">
                      {full ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-ok" aria-label="All points covered" /> : <XCircle size={15} className="mt-0.5 shrink-0 text-bad" aria-label="Points missed" />}
                      <span>
                        <b><Rich text={q.q} /></b> {it.covered}/{it.total} points.{' '}
                        {!full && lesson && <Link to={`/kafka/l/${lesson.id}/recap`} className="text-accent underline">Revise: {lesson.n}. {lesson.title}</Link>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Button disabled={saved} onClick={() => { saveRound({ at: new Date(startedAt).toISOString(), seconds: elapsed, items }); setSaved(true); }}>{saved ? 'Saved to your history' : 'Save this result'}</Button>
            </div>
          )}

          {history.length > 0 && (
            <div className="rounded-xl border border-line bg-surface p-3.5">
              <h2 className="eyebrow mb-1.5">Your recent rounds</h2>
              <ul className="space-y-1 text-[12.5px]">{history.slice(0, 5).map((r) => <li key={r.at}>{new Date(r.at).toLocaleDateString()} · {coverage(r.items)}% · {clock(r.seconds)}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
