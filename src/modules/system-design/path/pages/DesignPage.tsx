import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Circle, Eraser, ExternalLink, Pause, Play, SkipForward, Timer } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, buttonClass, Callout, ProgressBar, Tag } from '@/shared/ui';
import { Diagram } from '../../internals/deep/Diagram';
import { useSd } from '../../store';
import { Rich } from '../../ui/Rich';
import { DESIGNS, useDesign, WORKED_COUNT } from '../index';
import { BASE, itemTitle, revisionPath, stepPath } from '../plan';
import { DIMS, MOCK_MINUTES, REDO_DAYS, REDO_PASS, designMode, emptyPath, nextStep, suggestCovered, revisionPlan, type DesignMode, type Gap } from '../schedule';
import type { DesignProblem, Dim } from '../types';
import { DraftBox, SectionTitle } from '../ui';
import { Back } from './UnitLoop';

const MODES: { id: DesignMode; label: string; what: string }[] = [
  { id: 'worked', label: 'Worked example', what: 'Read a complete answer, step by step, with the reasoning.' },
  { id: 'faded', label: 'With hints', what: 'You write each part; hints tell you what each part needs.' },
  { id: 'timed', label: `Timed ${MOCK_MINUTES} min`, what: 'Interview conditions: 8 timed phases, then score yourself.' },
];

/** Reference diagram with narration; the layers named in `focus` are highlighted. */
function NarratedDiagram({ p }: { p: DesignProblem }) {
  const [i, setI] = useState(0);
  const step = p.narration[i];
  const d = useMemo(
    () => ({ ...p.diagram, layers: p.diagram.layers.map((l) => ({ ...l, tone: step?.focus.includes(l.name) ? ('accent' as const) : ('neutral' as const) })) }),
    [p.diagram, step],
  );
  return (
    <div className="grid gap-3 rounded-xl border border-line bg-surface p-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 overflow-x-auto">
        <Diagram d={d} />
      </div>
      <div className="flex min-w-0 flex-col text-[13px] leading-relaxed">
        <div className="eyebrow">
          In plain words · step {i + 1} of {p.narration.length}
        </div>
        <p className="mt-1 flex-1 text-ink" aria-live="polite">
          <Rich text={step?.say ?? ''} />
        </p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="ghost" disabled={i === 0} icon={<ArrowLeft size={14} />} onClick={() => setI(i - 1)}>
            Back
          </Button>
          <Button size="sm" variant="secondary" disabled={i >= p.narration.length - 1} icon={<ArrowRight size={14} />} onClick={() => setI(i + 1)}>
            Next step
          </Button>
        </div>
      </div>
    </div>
  );
}

function Decisions({ p }: { p: DesignProblem }) {
  return (
    <div className="grid gap-2">
      {p.decisions.map((d, i) => (
        <div key={i} className="rounded-xl border border-line bg-surface p-3 text-[12.5px] leading-snug">
          <div className="font-medium text-ink">
            <Rich text={d.decision} />
          </div>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
            <div>
              <span className="font-mono text-[10.5px] uppercase text-ok">gain</span>
              <p className="text-muted">
                <Rich text={d.gain} />
              </p>
            </div>
            <div>
              <span className="font-mono text-[10.5px] uppercase text-warn">lose</span>
              <p className="text-muted">
                <Rich text={d.lose} />
              </p>
            </div>
            <div>
              <span className="font-mono text-[10.5px] uppercase text-bad">wrong when</span>
              <p className="text-muted">
                <Rich text={d.wrongWhen} />
              </p>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function Reference({ p }: { p: DesignProblem }) {
  return (
    <div className="space-y-4">
      <NarratedDiagram p={p} />
      <div className="grid gap-2 md:grid-cols-2">
        {DIMS.map((d) => (
          <div key={d.id} className="rounded-xl border border-line bg-surface p-3">
            <div className="eyebrow mb-1">{d.label}</div>
            <ul className="space-y-1.5 text-[12.5px] leading-snug">
              {p.ref[d.id].map((r, i) => (
                <li key={i}>
                  <span className="text-ink">
                    <Rich text={r.text} />
                  </span>
                  <span className="block text-[11.5px] text-faint">
                    Why: <Rich text={r.why} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div>
        <div className="eyebrow mb-1.5">Key decisions · gain, lose, wrong when</div>
        <Decisions p={p} />
      </div>
      <div>
        <div className="eyebrow mb-1.5">Common mistakes</div>
        <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-muted">
          {p.pitfalls.map((x, i) => (
            <li key={i}>
              <Rich text={x} />
            </li>
          ))}
        </ul>
      </div>
      <Related p={p} />
    </div>
  );
}

function Related({ p }: { p: DesignProblem }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
      <span className="text-faint">Deeper:</span>
      {p.kinds.map((k) => (
        <Link key={k} to={`/system-design/inside/${k}`}>
          <Tag className="hover:border-accent">{itemTitle(`c-${k}`)}</Tag>
        </Link>
      ))}
      {p.patterns.map((id) => (
        <Link key={id} to={`/system-design/p/${id}`}>
          <Tag tone="violet">{id} pattern</Tag>
        </Link>
      ))}
      {p.read.map((r) => (
        <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-ink underline decoration-line">
          {r.title} <ExternalLink size={10} />
        </a>
      ))}
    </div>
  );
}

/** Interviewer probes after the presentation: each answer stays hidden until the learner has tried it. */
function FollowUps({ p }: { p: DesignProblem }) {
  const items = [
    ...p.followUps.rapid.map((x, i) => ({ ...x, label: `Rapid ${i + 1}` })),
    ...p.followUps.scenarios.map((x, i) => ({ ...x, label: `Scenario ${i + 1}` })),
  ];
  return (
    <div data-followups>
      <SectionTitle
        title="Interviewer follow-ups"
        why={`${p.followUps.rapid.length} rapid-fire probes and ${p.followUps.scenarios.length} production scenarios. Answer aloud or jot a line first, then reveal and compare.`}
      />
      <div className="space-y-2">
        {items.map((x) => (
          <details key={x.label} className="group rounded-xl border border-line bg-surface p-3 text-[12.5px] leading-snug">
            <summary className="cursor-pointer list-none text-ink marker:hidden">
              <span className={cn('mr-1.5 font-mono text-[10.5px] uppercase', x.label.startsWith('Scenario') ? 'text-violet' : 'text-accent')}>{x.label}</span>
              <Rich text={x.q} />
              <span className="ml-1.5 whitespace-nowrap font-mono text-[10.5px] text-faint group-open:hidden">· reveal</span>
            </summary>
            <p className="mt-2 border-t border-line pt-2 text-muted">
              <Rich text={x.a} />
            </p>
          </details>
        ))}
      </div>
    </div>
  );
}

/** Faded guidance: what each part needs, without giving the answer away. */
function hintFor(p: DesignProblem, dim: Dim): string[] {
  if (dim === 'hld') return [`Layers to think about: ${p.diagram.layers.map((l) => l.name).join(' → ')}.`];
  if (dim === 'tradeoffs') return p.decisions.map((d) => `Decide: ${d.decision}`);
  if (dim === 'requirements') return p.clarify.slice(0, 3).map((c) => `Ask: ${c}`);
  return [`${p.ref[dim].length} key points expected. First one is about: ${p.ref[dim][0]?.kw.slice(0, 2).join(', ')}.`];
}

function fmt(s: number) {
  const m = Math.floor(Math.max(0, s) / 60);
  return `${m}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
}

type Stage = 'attempt' | 'score' | 'result';

function Attempt({ p, mode }: { p: DesignProblem; mode: 'faded' | 'timed' }) {
  const timed = mode === 'timed';
  const drafts = useSd((s) => s.path?.drafts) ?? {};
  const setDraft = useSd((s) => s.pathDraft);
  const attemptFn = useSd((s) => s.pathAttempt);
  const prior = useSd((s) => s.path?.designs?.[p.id]);
  const path = useSd((s) => s.path) ?? emptyPath();
  const nav = useNavigate();
  const key = (d: Dim) => `d:${p.id}:${d}`;
  const t0Key = `d:${p.id}:t0`;
  const t0 = Number(drafts[t0Key] || 0);
  const [now, setNow] = useState(Date.now());
  const [stage, setStage] = useState<Stage>('attempt');
  const [phase, setPhase] = useState(0);
  const [ticks, setTicks] = useState<Record<Dim, Set<number>>>(() => Object.fromEntries(DIMS.map((d) => [d.id, new Set<number>()])) as Record<Dim, Set<number>>);
  const [result, setResult] = useState<{ score: number; missed: Gap[]; secs: number } | null>(null);
  const running = timed && t0 > 0 && stage === 'attempt';
  useEffect(() => {
    if (!running) return;
    const h = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(h);
  }, [running]);
  const elapsed = t0 ? (now - t0) / 1000 : 0;
  // phase boundaries in seconds
  const ends = DIMS.reduce<number[]>((a, d) => [...a, (a[a.length - 1] ?? 0) + d.minutes * 60], []);
  const autoPhase = Math.min(DIMS.length - 1, ends.findIndex((e) => elapsed < e) < 0 ? DIMS.length - 1 : ends.findIndex((e) => elapsed < e));
  const cur = timed ? Math.max(phase, autoPhase) : phase;
  const left = ends[cur] - elapsed;
  const total = MOCK_MINUTES * 60 - elapsed;

  const clear = () => {
    for (const d of DIMS) setDraft(key(d.id), '');
    setDraft(t0Key, '');
    setPhase(0);
  };
  const toScore = () => {
    const pre = Object.fromEntries(DIMS.map((d) => [d.id, new Set(suggestCovered(drafts[key(d.id)] ?? '', p.ref[d.id]))])) as Record<Dim, Set<number>>;
    setTicks(pre);
    setStage('score');
    window.scrollTo?.(0, 0);
  };
  const submit = () => {
    const at = new Date().toISOString();
    const dims: Partial<Record<Dim, [number, number]>> = {};
    const missed: Gap[] = [];
    const covered: string[] = [];
    let c = 0;
    let n = 0;
    for (const d of DIMS) {
      const refs = p.ref[d.id];
      dims[d.id] = [ticks[d.id].size, refs.length];
      c += ticks[d.id].size;
      n += refs.length;
      refs.forEach((r, i) => {
        const id = `${p.id}:${d.id}:${i}`;
        if (ticks[d.id].has(i)) covered.push(id);
        else missed.push({ id, design: p.id, dim: d.id, text: r.text, why: r.why, at });
      });
    }
    const score = n ? Math.round((100 * c) / n) : 0;
    const secs = t0 ? Math.round((Date.now() - t0) / 1000) : 0;
    attemptFn(p.id, { at, mode, score, dims, secs }, missed, covered);
    setDraft(t0Key, '');
    setResult({ score, missed, secs });
    setStage('result');
  };

  if (stage === 'attempt') {
    if (timed && !t0)
      return (
        <div className="space-y-3">
          <Callout tone="info" title={`${MOCK_MINUTES} minutes, 8 phases`}>
            Like a real interview: {DIMS.map((d) => `${d.label} ${d.minutes}′`).join(' · ')}. Type short notes, not essays. When a phase ends the timer moves you on; you can move on early.
          </Callout>
          <ul className="list-disc pl-5 text-[12.5px] text-muted">
            {p.clarify.map((c, i) => (
              <li key={i}>{i === 0 ? 'Start by asking what you need to know. For example: ' : ''}{i === 0 ? <Rich text={c} /> : null}</li>
            )).slice(0, 1)}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" icon={<Play size={14} />} onClick={() => setDraft(t0Key, String(Date.now()))}>
              Start the clock
            </Button>
            {DIMS.some((d) => drafts[key(d.id)]) && (
              <Button variant="ghost" icon={<Eraser size={14} />} onClick={clear}>
                Clear my last answers
              </Button>
            )}
          </div>
          {prior?.attempts.length ? (
            <p className="text-[12px] text-faint">
              Previous best {Math.max(...prior.attempts.map((a) => a.score))}% over {prior.attempts.length} attempt(s). A redo scoring {REDO_PASS}%+ clears the {REDO_DAYS}-day redo.
            </p>
          ) : null}
        </div>
      );
    const d = DIMS[cur];
    return (
      <div className="space-y-3">
        {timed ? (
          <div className="sticky top-0 z-10 -mx-1 rounded-xl border border-line bg-paper/95 p-2.5 backdrop-blur" data-testid="timer">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[12px]">
              <span className="flex items-center gap-1.5 text-ink">
                <Timer size={14} className={left < 30 ? 'text-bad' : 'text-accent'} /> {d.label}: <b className={cn(left < 30 && 'text-bad')}>{fmt(left)}</b>
              </span>
              <span className={cn('text-faint', total < 0 && 'text-bad')}>{total >= 0 ? `${fmt(total)} total left` : `over by ${fmt(-total)}`}</span>
            </div>
            <ProgressBar className="mt-1.5" ariaLabel="Mock time elapsed" value={Math.min(elapsed, MOCK_MINUTES * 60)} max={MOCK_MINUTES * 60} size="xs" markers={ends.slice(0, -1).map((e) => e / (MOCK_MINUTES * 60))} />
          </div>
        ) : null}
        <ol className="flex gap-1 overflow-x-auto pb-1">
          {DIMS.map((x, i) => (
            <li key={x.id}>
              <button
                onClick={() => setPhase(i)}
                disabled={timed && i < autoPhase}
                className={cn(
                  'whitespace-nowrap rounded-md border px-2 py-1 font-mono text-[11px]',
                  i === cur ? 'border-accent bg-accent/10 text-accent' : (drafts[key(x.id)] ?? '').trim() ? 'border-ok/40 text-ok' : 'border-line text-muted',
                )}
              >
                {i + 1}. {x.label}
              </button>
            </li>
          ))}
        </ol>
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="font-mono text-[13px] font-semibold text-ink">
            {cur + 1}. {d.label} <span className="font-normal text-faint">· about {d.minutes} min</span>
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">{d.ask}</p>
          {mode === 'faded' && (
            <ul className="mt-2 space-y-0.5 rounded-lg bg-info/[0.07] px-2.5 py-1.5 text-[12px] text-ink">
              {hintFor(p, d.id).map((h, i) => (
                <li key={i}>
                  💡 <Rich text={h} />
                </li>
              ))}
            </ul>
          )}
          <DraftBox className="mt-2" k={key(d.id)} placeholder={`Your ${d.label.toLowerCase()} notes`} rows={7} />
        </div>
        <div className="flex flex-wrap gap-2">
          {cur < DIMS.length - 1 ? (
            <Button variant="secondary" size="sm" icon={<SkipForward size={14} />} onClick={() => setPhase(cur + 1)}>
              Next phase: {DIMS[cur + 1].label}
            </Button>
          ) : null}
          <Button variant="primary" size="sm" icon={timed ? <Pause size={14} /> : <Check size={14} />} onClick={toScore}>
            {timed ? 'Stop and score' : 'Done, score it'}
          </Button>
        </div>
      </div>
    );
  }

  if (stage === 'score')
    return (
      <div className="space-y-3" data-testid="rubric">
        <Callout tone="info" title="Score yourself against the reference">
          For each dimension, tick the points your notes clearly covered. Ticks marked "looks covered" are only keyword hints; untick them if you did not really say it.
        </Callout>
        {DIMS.map((d) => {
          const refs = p.ref[d.id];
          const mine = (drafts[key(d.id)] ?? '').trim();
          const sug = new Set(suggestCovered(mine, refs));
          return (
            <div key={d.id} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex items-baseline justify-between gap-2">
                <div className="font-mono text-[13px] font-semibold text-ink">{d.label}</div>
                <span className="font-mono text-[11.5px] text-faint">
                  {ticks[d.id].size}/{refs.length}
                </span>
              </div>
              <details className="mt-1">
                <summary className="cursor-pointer text-[11.5px] text-faint">Your notes</summary>
                <p className="mt-1 whitespace-pre-wrap rounded-lg bg-sunken/50 p-2 text-[12px] text-muted">{mine || '(nothing written)'}</p>
              </details>
              <ul className="mt-2 space-y-1">
                {refs.map((r, i) => {
                  const on = ticks[d.id].has(i);
                  return (
                    <li key={i}>
                      <button
                        onClick={() =>
                          setTicks((t) => {
                            const s = new Set(t[d.id]);
                            if (s.has(i)) s.delete(i);
                            else s.add(i);
                            return { ...t, [d.id]: s };
                          })
                        }
                        className={cn('flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[12.5px] leading-snug', on ? 'border-ok/40 bg-ok/[0.07]' : 'border-line hover:border-ink/30')}
                      >
                        {on ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" /> : <Circle size={14} className="mt-0.5 shrink-0 text-faint" />}
                        <span>
                          <Rich text={r.text} />
                          {sug.has(i) && <Tag className="ml-1.5 align-middle">looks covered</Tag>}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
        <Button variant="primary" icon={<Check size={14} />} onClick={submit}>
          Save score and see feedback
        </Button>
      </div>
    );

  // result
  const r = result!;
  const byDim = DIMS.map((d) => ({ d, missed: r.missed.filter((m) => m.dim === d.id), total: p.ref[d.id].length }));
  const weakest = [...byDim].sort((a, b) => b.missed.length / b.total - a.missed.length / a.total)[0];
  const due = revisionPlan(path).items.filter((x) => x.id !== `d-${p.id}`);
  const following = nextStep(path);
  return (
    <div className="space-y-4" data-testid="result">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <div className={cn('font-mono text-[28px] font-semibold', r.score >= 80 ? 'text-ok' : r.score >= 50 ? 'text-warn' : 'text-bad')}>{r.score}%</div>
        <div className="min-w-0 flex-1 text-[12.5px] text-muted">
          {r.missed.length} point(s) missed{r.secs ? ` in ${fmt(r.secs)}` : ''}. Weakest: <b className="text-ink">{weakest.d.label}</b>. Missed points went to your gap log, and a redo is scheduled
          in {REDO_DAYS} days{r.score >= REDO_PASS && (prior?.attempts.length ?? 0) > 1 ? ' — or not: this redo passed, so it is cleared' : ''}.
        </div>
      </div>
      <div>
        <SectionTitle title="Feedback per dimension" why="Specific feedback is what turns practice into improvement." />
        <div className="grid gap-2 md:grid-cols-2">
          {byDim.map(({ d, missed, total }) => (
            <div key={d.id} className={cn('rounded-xl border p-3', missed.length === 0 ? 'border-ok/40 bg-ok/[0.05]' : 'border-line bg-surface')}>
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[12.5px] font-semibold text-ink">{d.label}</span>
                <span className="font-mono text-[11.5px] text-faint">
                  {total - missed.length}/{total}
                </span>
              </div>
              {missed.length === 0 ? (
                <p className="mt-1 text-[12px] text-ok">All covered.</p>
              ) : (
                <ul className="mt-1 space-y-1.5 text-[12px] leading-snug">
                  {missed.map((m) => (
                    <li key={m.id}>
                      <span className="text-ink">
                        <Rich text={m.text} />
                      </span>
                      <span className="block text-warn">
                        <Rich text={m.why} />
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
      <div>
        <SectionTitle title="Compare with the reference" why="Try first, then compare: the comparison is where most of the learning happens." />
        <Reference p={p} />
      </div>
      <FollowUps p={p} />
      <div className="flex flex-wrap gap-2">
        <Link to={`${BASE}/gaps`} className={buttonClass({ size: 'sm' })}>Open gap log</Link>
        {due[0] ? (
          <Button size="sm" variant="primary" icon={<ArrowRight size={14} />} onClick={() => nav(revisionPath(due[0], path))}>
            Revise next: {itemTitle(due[0].id)}
          </Button>
        ) : following ? (
          <Button size="sm" variant="primary" icon={<ArrowRight size={14} />} onClick={() => nav(stepPath(following))}>
            Next step: {itemTitle(following.id)}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function Worked({ p }: { p: DesignProblem }) {
  const studied = useSd((s) => !!s.path?.designs?.[p.id]?.studied);
  const mark = useSd((s) => s.pathStudied);
  const idx = DESIGNS.findIndex((d) => d.id === p.id);
  return (
    <div className="space-y-4">
      <Callout tone="tip" title="How to study a worked example">
        Read one part at a time. Before each "Why" line, guess the reason yourself. Then explain the first decision in one line below.
      </Callout>
      <div>
        <div className="eyebrow mb-1">First, clarify</div>
        <ul className="list-disc space-y-0.5 pl-5 text-[12.5px] text-muted">
          {p.clarify.map((c, i) => (
            <li key={i}>
              <Rich text={c} />
            </li>
          ))}
        </ul>
      </div>
      <Reference p={p} />
      <FollowUps p={p} />
      <div>
        <div className="eyebrow mb-1">Self-explain (one line)</div>
        <DraftBox k={`d:${p.id}:self`} rows={2} placeholder={`Why does this design choose: ${p.decisions[0]?.decision ?? 'its main approach'}?`} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant={studied ? 'success' : 'primary'} icon={<Check size={14} />} onClick={() => mark(p.id)}>
          {studied ? 'Studied' : 'I studied this example'}
        </Button>
        <Link to={`${BASE}/design/${p.id}?mode=${idx < WORKED_COUNT ? 'faded' : 'timed'}`} className={buttonClass()}><ArrowRight size={14} />Now try it yourself</Link>
      </div>
    </div>
  );
}

export function DesignPage() {
  const { id = '' } = useParams();
  const [q, setQ] = useSearchParams();
  const p = useDesign(id);
  const idx = DESIGNS.findIndex((d) => d.id === id);
  const mode = (['worked', 'faded', 'timed'].includes(q.get('mode') ?? '') ? q.get('mode') : designMode(Math.max(0, idx))) as DesignMode;
  if (p === undefined) return <div className="p-8 font-mono text-[12px] text-faint">Loading design…</div>;
  if (p === null)
    return (
      <div className="mx-auto max-w-xl px-6 py-16">
        <Back />
        <p className="mt-4 text-[13px] text-muted">This design problem is not available yet.</p>
      </div>
    );
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6" data-design={p.id} data-mode={mode}>
        <Back />
        <div className="mt-2 flex flex-wrap items-baseline gap-2">
          <h1 className="font-mono text-[20px] font-semibold text-ink">{p.title}</h1>
          <Tag>{p.level}</Tag>
          <Tag tone="info">
            problem {idx + 1}/{DESIGNS.length}
          </Tag>
        </div>
        <blockquote className="mt-2 border-l-2 border-accent pl-3 text-[13.5px] leading-relaxed text-ink">
          <Rich text={p.prompt} />
        </blockquote>
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist">
          {MODES.map((m) => (
            <button
              key={m.id}
              role="tab"
              aria-selected={m.id === mode}
              title={m.what}
              onClick={() => setQ({ mode: m.id }, { replace: true })}
              className={cn('rounded-lg border px-2.5 py-1 font-mono text-[11.5px]', m.id === mode ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface text-muted hover:text-ink')}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-1 text-[11.5px] text-faint">
          {MODES.find((m) => m.id === mode)?.what}
          {mode !== 'worked' && idx < WORKED_COUNT && ' Tip: early problems are best studied as worked examples first.'}
        </p>
        <div className="mt-4">{mode === 'worked' ? <Worked p={p} /> : <Attempt key={`${p.id}:${mode}`} p={p} mode={mode} />}</div>
      </div>
    </div>
  );
}
