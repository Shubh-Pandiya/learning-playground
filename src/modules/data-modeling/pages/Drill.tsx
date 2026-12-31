import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, RefreshCw, Timer, XCircle } from 'lucide-react';
import { Button, Callout, ProgressBar } from '@/shared/ui';
import { cn } from '@/shared/cn';
import { TOPICS } from '../data/topics';
import { topicPath } from '../store';
import { cueMisses, makeCueRound, SECONDS_PER_CUE, type CueAnswer } from '../practice';
import { Rich } from '../ui/Rich';

const byId = new Map(TOPICS.map((t) => [t.id, t]));
const TIMEOUT = '__timeout__';

/** Timed "Which technique?" round (LEARNING_STANDARD.md L9): interview cue → modelling technique, with named confusions. */
export function Drill() {
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const round = useMemo(() => makeCueRound(TOPICS, seed), [seed]);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [answers, setAnswers] = useState<CueAnswer[]>([]);
  const [left, setLeft] = useState(SECONDS_PER_CUE);
  const shownAt = useRef(Date.now());
  const heading = useRef<HTMLHeadingElement>(null);
  const cue = round[i];
  const done = i >= round.length;

  useEffect(() => { shownAt.current = Date.now(); setLeft(SECONDS_PER_CUE); }, [i, seed]);
  useEffect(() => {
    if (picked || done) return;
    const t = setInterval(() => setLeft(Math.max(0, SECONDS_PER_CUE - Math.floor((Date.now() - shownAt.current) / 1000))), 250);
    return () => clearInterval(t);
  }, [picked, done, i]);

  const answer = (id: string) => {
    if (picked || !cue) return;
    setPicked(id);
    setAnswers((a) => [...a, { topicId: cue.topicId, pickedId: id === TIMEOUT ? null : id, ms: Date.now() - shownAt.current }]);
  };
  useEffect(() => { if (left === 0 && !picked && !done) answer(TIMEOUT); });
  const next = () => { setPicked(null); setI((x) => x + 1); requestAnimationFrame(() => heading.current?.focus()); };
  const restart = () => { setSeed(Math.floor(Math.random() * 1e6)); setI(0); setPicked(null); setAnswers([]); };

  const right = answers.filter((a) => a.pickedId === a.topicId).length;
  const misses = cueMisses(answers);
  const avg = answers.length ? Math.round(answers.reduce((n, a) => n + a.ms, 0) / answers.length / 100) / 10 : 0;
  const target = cue ? byId.get(cue.topicId) : undefined;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8">
        <Link to="/data-modeling/review" className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-faint hover:text-ink">
          <ArrowLeft size={13} /> Review
        </Link>
        <h1 className="mt-3 flex items-center gap-2 font-mono text-2xl font-semibold">
          <Timer size={22} className="text-accent" /> Timed: which technique?
        </h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Interviewers never say "use SCD Type 2". They describe a need. You get {SECONDS_PER_CUE} seconds per cue to pick the technique, like the first minute of a design round. Running out counts as a miss.
        </p>

        {!done && cue && target ? (
          <div className="mt-5 space-y-4">
            <div className="flex items-center gap-3">
              <ProgressBar value={i} max={round.length} ariaLabel="Round progress" size="xs" className="flex-1" />
              <span className="font-mono text-[11px] text-muted">{i + 1}/{round.length} · {right} right</span>
              <span role="timer" aria-live="off" className={cn('font-mono text-[13px]', left <= 8 ? 'text-bad' : 'text-ink')}>{left}s</span>
            </div>
            <h2 ref={heading} tabIndex={-1} className="rounded-xl border border-line bg-surface p-4 text-[15px] leading-relaxed text-ink shadow-paper outline-none">
              “{cue.signal.replace(/^"|"$/g, '')}”
            </h2>
            <div className="grid gap-2 sm:grid-cols-2">
              {cue.optionIds.map((id) => {
                const t = byId.get(id)!;
                const state = picked ? (id === cue.topicId ? 'right' : id === picked ? 'wrong' : 'idle') : 'idle';
                return (
                  <button key={id} type="button" onClick={() => answer(id)} disabled={!!picked}
                    className={cn('rounded-lg border p-3 text-left text-[13px] transition', state === 'right' ? 'border-ok bg-ok/[0.07]' : state === 'wrong' ? 'border-bad bg-bad/[0.06]' : 'border-line bg-surface hover:border-ink/40', picked && state === 'idle' && 'opacity-50')}>
                    <span className="flex items-center gap-2 font-medium text-ink">
                      {state === 'right' && <CheckCircle2 size={15} className="text-ok" aria-label="Right" />}
                      {state === 'wrong' && <XCircle size={15} className="text-bad" aria-label="Your pick" />}
                      {t.title}
                    </span>
                  </button>
                );
              })}
            </div>
            {picked && (
              <div className="space-y-3">
                <Callout tone={picked === cue.topicId ? 'ok' : 'bad'} title={picked === cue.topicId ? 'Right technique' : picked === TIMEOUT ? `Out of time: it’s ${target.title}` : `It’s ${target.title}`}>
                  <span className="text-[12.5px]"><Rich text={target.tagline} /></span>
                </Callout>
                <Button variant="primary" onClick={next}>{i + 1 < round.length ? 'Next cue' : 'See results'}</Button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-5 space-y-4 rounded-xl border border-line bg-surface p-5">
            <h2 ref={heading} tabIndex={-1} className="font-mono text-lg font-semibold outline-none">{right}/{round.length} right · {avg} s per cue on average</h2>
            {misses.length ? (
              <ul className="space-y-2">
                {misses.map((m) => {
                  const t = byId.get(m.topicId), wrong = m.pickedId ? byId.get(m.pickedId) : undefined;
                  return t ? (
                    <li key={`${m.topicId}|${m.pickedId}`} className="rounded-lg border border-line p-2.5 text-[12.5px]">
                      {wrong ? <>You picked <b>{wrong.title}</b> when it was <b>{t.title}</b></> : <>Ran out of time on <b>{t.title}</b></>}{m.count > 1 ? ` (${m.count}×)` : ''}.{' '}
                      <span className="text-muted">Cues for it: {t.signals.slice(0, 2).join('; ')}.</span>{' '}
                      <Link to={topicPath(t, 'learn')} className="text-accent underline">Revise #{t.num}</Link>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : <p className="text-[13px] text-muted">No misses. Try again tomorrow to keep it fresh.</p>}
            <Button variant="primary" icon={<RefreshCw size={14} />} onClick={restart}>New round</Button>
          </div>
        )}
      </div>
    </div>
  );
}
