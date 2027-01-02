import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Brain, Building2, CheckCircle2, Eye, Footprints, HelpCircle, X } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, buttonClass, Callout, StepControls, Tag, useOptionOrder, useStepper } from '@/shared/ui';
import { COMPONENTS, isSource } from '../data/components';
import { diffEval } from '../engine/diff';
import { evaluate, nodeFeedback } from '../engine/evaluate';
import { guidedFrame } from '../engine/graph';
import { ChangeCard } from '../ui/ChangeLog';
import { simulate } from '../engine/simulate';
import { useDesd } from '../store';
import { explainPoints } from '@/shared/progress/cueRound';
import { ExplainBack } from '@/shared/ui/ExplainBack';
import type { Graph, Pattern, StepTag, Verdict } from '../types';
import { Canvas } from '../ui/Canvas';
import { Inspector } from '../ui/Inspector';
import { Capabilities, MetricStrip } from '../ui/Metrics';
import { QuizCard } from '../ui/Quiz';
import { Rich } from '../ui/Rich';
import { TrafficBar } from '../ui/TrafficBar';
import { ChaosBar, ChaosResultCard, DataIncidents } from '../ui/ChaosBar';
import { chaosDef } from '../engine/chaos';
import { freshTarget } from '../ui/Metrics';
import { runChaos } from '../engine/chaos';

const TAG_TONE: Record<StepTag, 'bad' | 'accent' | 'warn' | 'info' | 'ok' | 'violet'> = {
  problem: 'bad',
  technique: 'accent',
  tradeoff: 'warn',
  failure: 'bad',
  case: 'info',
  recap: 'ok',
};

type LeftTab = 'walk' | 'brief' | 'quiz';

export function Learn({ pattern: p }: { pattern: Pattern }) {
  const stored = useDesd((s) => s.patterns[p.id]);
  const setGuidedStep = useDesd((s) => s.setGuidedStep);
  const completeGuided = useDesd((s) => s.completeGuided);
  const recordPrediction = useDesd((s) => s.recordPrediction);
  const recordChaos = useDesd((s) => s.recordChaos);
  const grade = useDesd((s) => s.grade);

  const stepper = useStepper(p.guided.length, { intervalMs: 7000, initialStep: Math.min(stored?.guidedStep ?? 0, p.guided.length - 1) });
  const step = stepper.step;
  const st = p.guided[step];

  const [tab, setTab] = useState<LeftTab>('walk');
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [chaos, setChaos] = useState<Record<string, number>>({});
  const [trafficOverride, setTrafficOverride] = useState<number | null>(null);
  const [animate, setAnimate] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);

  const answered = answers[step];
  const optOrder = useOptionOrder(`${p.id}:${step}`, st.predict?.options.length ?? 0);
  const revealed = !st.predict || answered !== undefined;

  const savedPredictions = stored?.predictions ?? {};
  // Steps with a prediction the learner has not answered yet (this visit or a saved earlier one).
  const skipped = p.guided.flatMap((g, i) => (g.predict && answers[i] === undefined && !(i in savedPredictions) ? [i] : []));

  useEffect(() => {
    setGuidedStep(p.id, step);
    setChaos({});
    setTrafficOverride(null);
  }, [step, p.id, setGuidedStep]);

  useEffect(() => {
    if (step === p.guided.length - 1 && skipped.length === 0) completeGuided(p.id);
  }, [step, p.guided.length, skipped.length, p.id, completeGuided]);

  // Don't auto-advance past an unanswered prediction.
  useEffect(() => {
    if (stepper.playing && !revealed) stepper.pause();
  }, [stepper, revealed]);

  const frame = useMemo(() => guidedFrame(p, step, revealed), [p, step, revealed]);
  const graph: Graph = useMemo(
    () => ({ ...frame.graph, nodes: frame.graph.nodes.map((n) => (chaos[n.id] ? { ...n, down: Math.min(n.count, (n.down ?? 0) + chaos[n.id]) } : n)) }),
    [frame.graph, chaos],
  );
  const traffic = trafficOverride ?? frame.traffic;
  const wl = p.scenario.workload;
  const sim = useMemo(() => simulate(graph, wl, { traffic }), [graph, wl, traffic]);
  const fresh = freshTarget(p.scenario.requirements);
  /** A narrated step can inject a data incident (late burst, replay, crash…) into the design at that step. */
  const stepChaos = useMemo(() => (frame.chaos ? { id: frame.chaos, r: runChaos(frame.graph, wl, frame.chaos) } : null), [frame.chaos, frame.graph, wl]);
  const [hot, setHot] = useState<string[]>([]);
  useEffect(() => setHot([]), [step]);

  /** What this narrated step did to the system, measured: previous step's design vs this one. */
  const stepChange = useMemo(() => {
    if (step === 0 || !revealed) return null;
    const prev = guidedFrame(p, step - 1, true);
    const before = { ev: evaluate(prev.graph, p.scenario, prev.traffic), graph: prev.graph };
    const after = { ev: evaluate(frame.graph, p.scenario, frame.traffic), graph: frame.graph };
    const added = frame.added[0];
    return diffEval(added ? 'add' : st.kill?.length ? 'kill' : st.chaos ? 'chaos' : frame.traffic !== prev.traffic ? 'traffic' : 'connect', st.title, before, after, added);
  }, [p, step, revealed, frame, st]);

  const nodeVerdicts = useMemo(() => {
    const v: Record<string, Verdict> = {};
    for (const n of graph.nodes) if (!isSource(n.kind) && nodeFeedback(p.scenario, n.kind).verdict === 'wrong') v[n.id] = 'wrong';
    return v;
  }, [graph.nodes, p.scenario]);

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const nameOf = (id: string) => byId.get(id)?.label ?? (byId.get(id) ? COMPONENTS[byId.get(id)!.kind].name : id);
  const sel = selected ? byId.get(selected) : undefined;
  const isLast = step === p.guided.length - 1;

  /** One line beside the canvas saying what this step shows (LEARNING_STANDARD.md L5). */
  const caption = useMemo(() => {
    if (!revealed) return 'This is the design before the step. Predict on the left, then watch it change.';
    const prevNodes = step > 0 ? guidedFrame(p, step - 1, true).graph.nodes : [];
    const prevName = (id: string) => { const n = prevNodes.find((x) => x.id === id); return n ? n.label ?? COMPONENTS[n.kind].name : id; };
    const parts = [
      frame.added.length ? `Added: ${frame.added.map(nameOf).join(', ')}` : '',
      frame.removed.length ? `Removed: ${frame.removed.map(prevName).join(', ')}` : '',
      st.kill?.length ? `Killed: ${st.kill.map(nameOf).join(', ')}` : '',
      frame.chaos ? `Incident: ${chaosDef(frame.chaos).name}` : '',
      frame.traffic !== 1 ? `Traffic ×${frame.traffic}` : '',
    ].filter(Boolean);
    return parts.length ? `${parts.join('. ')}. Highlighted parts show it.` : 'Nothing is added here; read the numbers and the red or green parts.';
  }, [revealed, step, p, frame, st]);
  const predictions = stored?.predictions ?? {};
  const predRight = Object.values(predictions).filter(Boolean).length;
  const predTotal = Object.keys(predictions).length;

  const answer = (i: number) => {
    if (answered !== undefined || !st.predict) return;
    setAnswers((a) => ({ ...a, [step]: i }));
    recordPrediction(p.id, step, i === st.predict.answer);
  };

  return (
    <div className="split-pane flex h-full min-h-0">
      {/* left: narration */}
      <aside className="flex w-full lg:w-[400px] shrink-0 flex-col border-r border-line bg-paper">
        <div className="flex border-b border-line">
          {(
            [
              ['walk', 'Walkthrough', Footprints],
              ['brief', 'Brief', BookOpen],
              ['quiz', 'Recall', Brain],
            ] as const
          ).map(([t, label, Icon]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cn('flex flex-1 items-center justify-center gap-1.5 py-2 font-mono text-[11px] uppercase tracking-wider', tab === t ? 'border-b-2 border-accent text-ink' : 'text-faint hover:text-muted')}
            >
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>

        {tab === 'walk' && (
          <>
            <div className="flex-1 space-y-3 overflow-y-auto p-4">
              <div className="flex items-center gap-2">
                <Tag size="sm" tone={TAG_TONE[st.tag]} variant="soft">
                  {st.tag}
                </Tag>
                <span className="font-mono text-[11px] text-faint">
                  step {step + 1} / {p.guided.length}
                </span>
              </div>
              <h2 className="font-mono text-lg font-semibold leading-snug">{st.title}</h2>
              <div className="space-y-2.5 text-[13.5px] leading-relaxed text-muted">
                {st.body.map((b, i) => (
                  <p key={i}>
                    <Rich text={b} />
                  </p>
                ))}
              </div>

              {st.predict && (
                <div className={cn('rounded-xl border p-3', answered === undefined ? 'border-accent/50 bg-accent/[0.06]' : 'border-line bg-surface')}>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-accent">
                    <HelpCircle size={13} /> Predict before you see it
                  </div>
                  <p className="mt-1 text-[13.5px] font-medium text-ink">
                    <Rich text={st.predict.question} />
                  </p>
                  <div className="mt-2 grid gap-1.5">
                    {optOrder.map((i) => {
                      const o = st.predict!.options[i];
                      const isAns = i === st.predict!.answer;
                      const picked = answered === i;
                      return (
                        <button
                          key={i}
                          disabled={answered !== undefined}
                          onClick={() => answer(i)}
                          className={cn(
                            'rounded-lg border px-2.5 py-1.5 text-left text-[12.5px] transition',
                            answered === undefined && 'border-line bg-surface hover:border-accent hover:bg-accent/5',
                            answered !== undefined && isAns && 'border-ok/60 bg-ok/10 text-ink',
                            answered !== undefined && picked && !isAns && 'border-bad/60 bg-bad/10 text-ink',
                            answered !== undefined && !picked && !isAns && 'border-line opacity-60',
                          )}
                        >
                          <Rich text={o} />
                        </button>
                      );
                    })}
                  </div>
                  {answered !== undefined ? (
                    <p className="mt-2 text-[12.5px] leading-relaxed text-muted">
                      <span className={cn('font-semibold', answered === st.predict.answer ? 'text-ok' : 'text-bad')}>{answered === st.predict.answer ? 'Right. ' : 'Not quite. '}</span>
                      <Rich text={st.predict.explain} />
                    </p>
                  ) : (
                    <p className="mt-2 flex items-center gap-1 text-[11px] text-faint">
                      <Eye size={11} /> The canvas will show the answer once you commit to a guess.
                    </p>
                  )}
                </div>
              )}

              {revealed && st.keyIdea && (
                <Callout tone="tip" title="Key idea">
                  <span className="text-[12.5px]">
                    <Rich text={st.keyIdea} />
                  </span>
                </Callout>
              )}
              {stepChaos && revealed && (
                <div>
                  <div className="eyebrow mb-1">Data incident injected</div>
                  <ChaosResultCard id={stepChaos.id} r={stepChaos.r} />
                </div>
              )}
              {stepChange && (
                <div>
                  <div className="eyebrow mb-1">What this step changed</div>
                  <ChangeCard c={stepChange} />
                </div>
              )}
              {revealed && st.goodToKnow && (
                <Callout tone="info" title="Good to know">
                  <span className="text-[12.5px]">
                    <Rich text={st.goodToKnow} />
                  </span>
                </Callout>
              )}
              {isLast && revealed && skipped.length > 0 && (
                <div role="status" className="rounded-xl border border-warn/40 bg-warn/[0.07] p-3 text-[12.5px] text-muted">
                  <span className="font-semibold text-ink">Not finished yet.</span> You skipped the prediction on step{skipped.length > 1 ? 's' : ''} {skipped.map((i) => i + 1).join(', ')}. Guessing first is what makes the idea stick.{' '}
                  <button type="button" className="font-medium text-accent underline" onClick={() => stepper.goTo(skipped[0])}>
                    Go to step {skipped[0] + 1}
                  </button>
                </div>
              )}
              {isLast && revealed && <DataIncidents key={p.id} graph={graph} wl={wl} onHighlight={setHot} onResult={(_, __, right) => recordChaos(right)} />}
              {isLast && skipped.length === 0 && (
                <div className="rounded-xl border border-ok/40 bg-ok/[0.07] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ok">
                    <CheckCircle2 size={14} /> Walkthrough complete
                  </div>
                  <p className="mt-1 text-[12.5px] text-muted">Now rebuild it yourself from a blank canvas. The palette includes plausible traps.</p>
                  <div className="mt-2 flex gap-2">
                    <Link to={`/de-system-design/p/${p.id}/build`} className={buttonClass({ variant: 'primary', size: 'sm' })}>
                      <ArrowRight size={14} />
                      Build it yourself
                    </Link>
                    <Button size="sm" variant="ghost" onClick={() => setTab('quiz')}>
                      Recall quiz
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div className="border-t border-line p-3">
              <StepControls stepper={stepper} speeds={[0.5, 1, 2]} caption={predTotal ? `predictions ${predRight}/${predTotal} right` : undefined} />
            </div>
          </>
        )}

        {tab === 'brief' && (
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            <p className="text-[14px] leading-relaxed text-ink">{p.tagline}</p>
            <section>
              <div className="eyebrow mb-1.5">Interview signals → reach for this</div>
              <div className="flex flex-wrap gap-1.5">
                {p.signals.map((s) => (
                  <Tag key={s} size="sm" tone="accent">
                    {s}
                  </Tag>
                ))}
              </div>
            </section>
            <section>
              <div className="eyebrow mb-1.5">You'll be able to</div>
              <ul className="space-y-1 text-[13px] text-muted">
                {p.learn.map((l) => (
                  <li key={l} className="flex gap-2">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" />
                    <Rich text={l} />
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <div className="eyebrow mb-1.5">In production</div>
              <div className="space-y-2">
                {p.realWorld.map((r) => (
                  <div key={r.who} className="rounded-lg border border-line bg-surface p-2.5">
                    <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold">
                      <Building2 size={13} className="text-accent" /> {r.who}
                    </div>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{r.how}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'quiz' && (
          <div className="flex-1 space-y-3 overflow-y-auto p-4">
            <p className="text-[12px] text-faint">Answer from memory, then rate how sure you were. Questions come back in the Review deck on a spaced schedule.</p>
            {p.quiz.map((q) => (
              <QuizCard key={q.id} item={q} onGraded={(g) => grade(q.id, g)} />
            ))}
            <ExplainBack
              key={p.id}
              title="Explain it to a teammate"
              prompt="Why does this pattern fit, and what does it cost you? Name one failure it protects against, with a number (rate, delay or size)."
              placeholder="I'd use it because… It protects against… The cost is…"
              points={explainPoints(p.quiz)}
              renderText={(t) => <Rich text={t} />}
            />
          </div>
        )}
      </aside>

      {/* center: animated canvas */}
      <main className="split-canvas relative min-w-0 flex-1">
        <Canvas
          graph={graph}
          sim={sim}
          nodeVerdicts={nodeVerdicts}
          fresh={hot.length ? hot : stepChaos && revealed ? stepChaos.r.hot : frame.added}
          editable={false}
          animate={animate}
          showRates
          selectedId={selected}
          onSelect={setSelected}
          fitKey={`${p.id}:${[...frame.visible].sort().join(',')}`}
        />
        <div className="pointer-events-none absolute left-3 right-3 top-3 flex justify-center">
          <MetricStrip m={sim.metrics} wl={wl} traffic={traffic} fresh={fresh} />
        </div>
        <div className="pointer-events-none absolute bottom-3 left-3 flex">
          <TrafficBar
            traffic={traffic}
            setTraffic={setTrafficOverride}
            animate={animate}
            setAnimate={setAnimate}
            anyDown={Object.keys(chaos).length > 0}
            onRestoreAll={() => setChaos({})}
          >
            <ChaosBar graph={graph} wl={{ ...wl, eps: wl.eps * traffic }} onHighlight={setHot} onResult={(_, __, right) => recordChaos(right)} />
          </TrafficBar>
        </div>
        {!revealed && (
          <div className="pointer-events-none absolute right-3 top-20 rounded-lg border border-accent/50 bg-surface/95 px-3 py-2 font-mono text-[11px] text-accent shadow-paper">
            ← make a prediction to play this step
          </div>
        )}
        <p className="pointer-events-none absolute bottom-16 left-3 max-w-[min(440px,calc(100%-3.75rem))] lg:bottom-auto lg:top-[76px] rounded-lg border border-line bg-surface/95 px-2.5 py-1.5 text-[12px] leading-snug text-muted shadow-paper lg:max-w-[45%]">
          <span className="font-mono text-[11px] text-faint">Step {step + 1}/{p.guided.length} · </span>
          {revealed && <span className="font-medium text-ink">{st.title}. </span>}
          {caption}
          {!sel && revealed && <span className="mt-0.5 block font-mono text-[10.5px] text-faint">Click a component to inspect, look inside, or kill it.</span>}
        </p>
      </main>

      {/* right: inspector / capabilities */}
      <aside tabIndex={0} aria-label="Side panel" className="flex w-full lg:w-[330px] shrink-0 flex-col overflow-y-auto border-l border-line bg-paper p-3.5">
        {sel ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="eyebrow">Component</span>
              <Button size="xs" variant="ghost" iconOnly aria-label="Close" icon={<X size={14} />} onClick={() => setSelected(null)} />
            </div>
            <Inspector
              key={sel.id}
              node={sel}
              sim={sim.nodes[sel.id]}
              graph={graph}
              wl={wl}
              feedback={isSource(sel.kind) ? undefined : nodeFeedback(p.scenario, sel.kind)}
              editable={false}
              onKill={() => setChaos((c) => ({ ...c, [sel.id]: (c[sel.id] ?? 0) + 1 }))}
              onRestore={() =>
                setChaos((c) => {
                  const { [sel.id]: _, ...rest } = c;
                  return rest;
                })
              }
              onPredicted={recordChaos}
            />
          </>
        ) : (
          <>
            <div className="eyebrow mb-2">What this system can do right now</div>
            <Capabilities m={sim.metrics} wl={wl} traffic={traffic} nameOf={nameOf} fresh={fresh} />
          </>
        )}
      </aside>
    </div>
  );
}
