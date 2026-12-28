import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Flag, GraduationCap, History, Library, ListChecks, RotateCcw, Shuffle, Sparkles, Timer } from 'lucide-react';
import { cn } from '@/shared/cn';
import { buttonClass, ProgressBar, Tag } from '@/shared/ui';
import { useSd } from '../../store';
import { BASE, revisionLabel, revisionPath, stepPath, stepTitle } from '../plan';
import { LADDER_DAYS, MOCK_MINUTES, PHASES, REFRESH_DAYS, ROADMAP, emptyPath, isStepDone, nextStep, revisionPlan, type PathStep, type RevisionItem } from '../schedule';
import { StepDot } from '../ui';

const METHODS: { n: number; title: string; how: string }[] = [
  { n: 1, title: 'Test yourself', how: 'Every unit and review asks you to explain from memory first, then compare with the reference.' },
  { n: 2, title: 'Spread reviews out', how: `Each unit comes back after ${LADDER_DAYS.join(', ')} days. Away longer? The revision list brings back what you are most likely to have forgotten.` },
  { n: 3, title: 'Mix problem types', how: '"Which tool fits?" sets mix several topics, so you practise choosing, not just recognising.' },
  { n: 4, title: 'Solved first, then fade', how: 'The first 3 designs are worked examples, the next 3 give hints, the rest are on your own.' },
  { n: 5, title: 'Picture + words', how: 'Every diagram sits next to a plain-words walk-through.' },
  { n: 6, title: 'Try first, then compare', how: 'You predict the problem before the lesson and attempt designs before seeing the reference.' },
  { n: 7, title: 'Explain why (Feynman)', how: 'An explain box checks for plain words, a number, an example and a trade-off.' },
  { n: 8, title: 'Timed practice + feedback', how: `${MOCK_MINUTES}-minute attempts in 8 timed phases, scored per dimension, with a redo after 7 days.` },
];

function StepRow({ s, done, isNext }: { s: PathStep; done: boolean; isNext: boolean }) {
  return (
    <Link
      to={stepPath(s)}
      className={cn(
        'flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] transition',
        isNext ? 'border-accent/50 bg-accent/[0.06]' : 'border-line bg-surface hover:border-ink/30',
      )}
    >
      <StepDot state={done ? 'done' : isNext ? 'now' : 'todo'} />
      <span className="w-5 shrink-0 text-right font-mono text-[10.5px] text-faint">{s.n}</span>
      <span className={cn('min-w-0 flex-1 truncate', done ? 'text-muted' : 'text-ink')}>{stepTitle(s)}</span>
      {s.kind === 'design' && <Tag tone={s.mode === 'worked' ? 'info' : s.mode === 'faded' ? 'violet' : 'warn'}>{s.mode}</Tag>}
      {s.kind === 'component' && <Tag>component</Tag>}
    </Link>
  );
}

function RevisionIcon({ r }: { r: RevisionItem }) {
  if (r.id.startsWith('d-')) return <Timer size={14} className="shrink-0 text-warn" />;
  if (r.kind === 'refresh') return <History size={14} className="shrink-0 text-info" />;
  if (r.kind === 'weak') return <Sparkles size={14} className="shrink-0 text-violet" />;
  return <ListChecks size={14} className="shrink-0 text-accent" />;
}

function awayNote(away: number, n: number) {
  if (!n) return null;
  if (away >= 21) return `Welcome back: ${away} days since you last studied. Start with these ${n} before anything new; the rest come up as you clear them.`;
  if (away >= 3) return `${away} days since you last studied. Revise these ${n} first, then continue the roadmap.`;
  return `Revise ${n === 1 ? 'this' : `these ${n}`} first. The most overdue come first, mixed across topics.`;
}

function Tile({ to, icon, title, sub }: { to: string; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <Link to={to} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 hover:border-accent/50">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="font-mono text-[13px] font-semibold text-ink">{title}</div>
        <div className="text-[11.5px] text-faint">{sub}</div>
      </div>
    </Link>
  );
}

export function PathHome() {
  const path = useSd((s) => s.path) ?? emptyPath();
  const rev = useMemo(() => revisionPlan(path), [path]);
  const next = nextStep(path);
  const done = ROADMAP.filter((s) => isStepDone(s, path)).length;
  const openGaps = Object.values(path.gaps).filter((g) => !g.closed);
  const attempts = Object.values(path.designs).flatMap((d) => d.attempts);
  const best = attempts.length ? Math.max(...attempts.map((a) => a.score)) : 0;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="eyebrow">HLD · 0-to-Hero roadmap · self-paced</div>
        <h1 className="mt-1 font-mono text-[22px] font-semibold text-ink sm:text-2xl">Learn system design the way memory works</h1>
        <p className="mt-2 max-w-3xl text-[13.5px] leading-relaxed text-muted">
          A resource, not a course: no start date and no deadlines. Follow the roadmap in order at your own pace; when you come back after a break, the revision list picks the
          topics you are most likely to have forgotten. Each step reuses the guides, labs and playgrounds in this app and applies 8 evidence-based methods: test yourself, spaced
          reviews, mixed practice, worked examples that fade, pictures with words, try first, explain why, and timed practice with feedback.
        </p>

        <Link to="/ddia" className="mt-3 inline-block text-sm text-accent underline">DDIA companion: storage, replication, transactions and consensus</Link>
        <Link to="/system-design/path/rate-limiting/token-bucket" className="mt-3 block text-sm text-accent underline">Rate-limiting algorithms: five focused lessons with bucket & window visualizations</Link>

        <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-1.5 font-mono text-[14px] font-semibold text-ink">
                <RotateCcw size={15} className="text-accent" /> Revise, then continue
              </h2>
              <span className="font-mono text-[11.5px] text-faint">
                {done}/{ROADMAP.length} steps{rev.away > 0 ? ` · away ${rev.away}d` : ''}
              </span>
            </div>
            <ProgressBar className="mt-2" value={done} max={ROADMAP.length} ariaLabel="Roadmap steps completed" size="xs" />
            {rev.items.length > 0 ? (
              <>
                <p className="mt-3 text-[12px] text-faint" data-testid="away-note">
                  {awayNote(rev.away, rev.items.length)}
                </p>
                <ol className="mt-1.5 space-y-1.5" data-testid="revision-queue">
                  {rev.items.map((r) => (
                    <li key={r.id}>
                      <Link
                        to={revisionPath(r, path)}
                        data-item={r.id}
                        data-kind={r.kind}
                        className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5 text-[12.5px] hover:border-accent/50"
                      >
                        <RevisionIcon r={r} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-ink">{revisionLabel(r, path)}</span>
                          <span className="block truncate text-[11px] text-faint">{r.reasons.join(' · ')}</span>
                        </span>
                        <Tag>{r.id.startsWith('d-') ? `${MOCK_MINUTES} min` : '5 min'}</Tag>
                      </Link>
                    </li>
                  ))}
                </ol>
                {rev.more > 0 && <p className="mt-1 text-[11.5px] text-faint">{rev.more} more waiting. They move up as you clear these, so the list never floods.</p>}
              </>
            ) : (
              <p className="mt-3 text-[12.5px] text-muted">
                Nothing to revise right now. Finished units come back after {LADDER_DAYS.join(', ')} days; topics you have retained come back after {REFRESH_DAYS} days untouched.
              </p>
            )}
            {next ? (
              <Link to={stepPath(next)} className="mt-3 flex items-center gap-3 rounded-xl border border-accent/40 bg-accent/[0.06] p-3 transition hover:border-accent" data-testid="next-step">
                <GraduationCap size={20} className="shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <div className="eyebrow">
                    {rev.items.length ? 'Then continue' : 'Continue'} · step {next.n} of {ROADMAP.length}
                  </div>
                  <div className="truncate font-mono text-[14px] font-semibold text-ink">{stepTitle(next)}</div>
                  <div className="text-[11.5px] text-faint">
                    {next.kind === 'design'
                      ? next.mode === 'worked'
                        ? 'Worked example'
                        : next.mode === 'faded'
                          ? 'Attempt with hints'
                          : 'Timed attempt'
                      : 'Predict → study → recall → explain → mix → practise'}
                  </div>
                </div>
                <ArrowRight size={16} className="shrink-0 text-accent" />
              </Link>
            ) : (
              <p className="mt-3 rounded-xl border border-ok/40 bg-ok/[0.06] p-3 text-[12.5px] text-ink">Roadmap complete. Come back to the revision list whenever you like, and run a timed mock before interviews.</p>
            )}
          </section>

          <section className="grid content-start gap-2">
            <Tile
              to={`${BASE}/mixed`}
              icon={<Shuffle size={18} className="shrink-0 text-violet" />}
              title="Mixed review"
              sub={`"Which tool fits?" across topics${path.mixed.total ? ` · ${Math.round((100 * path.mixed.right) / path.mixed.total)}% of ${path.mixed.total}` : ''}`}
            />
            <Tile
              to={`${BASE}/mock`}
              icon={<Timer size={18} className="shrink-0 text-warn" />}
              title="Timed mock"
              sub={`${MOCK_MINUTES} min, 8 phases${attempts.length ? ` · ${attempts.length} done, best ${best}%` : ''}`}
            />
            <Tile
              to={`${BASE}/gaps`}
              icon={<Flag size={18} className="shrink-0 text-bad" />}
              title="Gap log"
              sub={openGaps.length ? `${openGaps.length} open gaps from your attempts` : 'Missed points from attempts land here'}
            />
            <Tile to={`${BASE}/resources`} icon={<Library size={18} className="shrink-0 text-info" />} title="Resources" sub="Books, courses, papers and blogs, marked free or paid" />
          </section>
        </div>

        <h2 className="mt-8 font-mono text-[15px] font-semibold text-ink">Roadmap</h2>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {PHASES.map((ph) => {
            const steps = ROADMAP.filter((s) => s.phase === ph.id);
            const n = steps.filter((s) => isStepDone(s, path)).length;
            return (
              <section key={ph.id} className="rounded-xl border border-line bg-surface p-3.5" data-phase={ph.id}>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-mono text-[13.5px] font-semibold text-ink">{ph.title}</h3>
                  <span className="font-mono text-[11px] text-faint">{steps.length ? `${n}/${steps.length}` : 'any time'}</span>
                </div>
                <p className="mt-0.5 text-[12px] leading-snug text-muted">{ph.goal}</p>
                {steps.length > 0 && <ProgressBar className="mt-2" value={n} max={steps.length} ariaLabel={`${ph.title} progress`} size="xs" tone={n === steps.length ? 'ok' : 'accent'} />}
                {ph.id === 'mocks' ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link to={`${BASE}/mock`} className={buttonClass({ size: 'sm' })}>
                      <Timer size={14} />
                      Start a mock
                    </Link>
                    <Link to={`${BASE}/mixed`} className={buttonClass({ size: 'sm' })}>
                      <Shuffle size={14} />
                      Mixed review
                    </Link>
                  </div>
                ) : (
                  <div className="mt-2 grid gap-1">
                    {steps.map((s) => (
                      <StepRow key={s.id} s={s} done={isStepDone(s, path)} isNext={next?.id === s.id} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>

        <h2 className="mt-8 flex items-center gap-1.5 font-mono text-[15px] font-semibold text-ink">
          <BookOpen size={15} /> Why it is built this way
        </h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {METHODS.map((m) => (
            <div key={m.n} className="rounded-lg border border-line bg-surface p-2.5">
              <div className="font-mono text-[12.5px] font-semibold text-ink">
                <span className="text-accent">{m.n}.</span> {m.title}
              </div>
              <p className="mt-0.5 text-[12px] leading-snug text-muted">{m.how}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] text-faint">
          Sources and further reading are on the{' '}
          <Link className="underline" to={`${BASE}/resources`}>
            resources page
          </Link>
          . This path is a study aid; it cannot guarantee any interview result.
        </p>
      </div>
    </div>
  );
}
