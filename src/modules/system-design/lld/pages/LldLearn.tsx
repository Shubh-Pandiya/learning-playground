import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Hammer, KeyRound, Play, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn } from '@/shared/cn';
import { Button, buttonClass, StepControls, Tag, useOptionOrder, useStepper } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { REL_KINDS, type LldProblem } from '../types';
import { useLld } from '../store';
import { RelGlyph, UmlCanvas, relKey } from '../ui/Uml';

function FlowPlayer({ p }: { p: LldProblem }) {
  const [fi, setFi] = useState(0);
  const flow = p.flows[fi];
  const st = useStepper(flow.steps.length + 1, { intervalMs: 1900 });
  useEffect(() => st.goTo(0), [fi]); // eslint-disable-line react-hooks/exhaustive-deps
  const cur = st.step > 0 ? flow.steps[st.step - 1] : null;
  const active = new Set(cur ? [cur.from, cur.to] : []);
  const ghost = new Set(cur ? p.classes.filter((c) => !flow.steps.some((s) => s.from === c.id || s.to === c.id)).map((c) => c.id) : []);
  const links = [...p.rels.map((r) => ({ ...r, ghost: !!cur })), ...(cur ? [{ from: cur.from, to: cur.to, kind: 'call' as const, label: `${st.step}. ${cur.call}` }] : [])];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="eyebrow">Call flow</span>
        {p.flows.map((f, i) => (
          <button key={f.name} onClick={() => setFi(i)} className={cn('rounded-md border px-2 py-0.5 font-mono text-[11px]', i === fi ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink')}>
            {f.name}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        <UmlCanvas boxes={p.classes} links={links} active={active} ghost={ghost} interactive fitKey={`flow-${p.id}`} />
      </div>
      <div className="border-t border-line bg-paper px-3 py-2">
        <StepControls
          stepper={st}
          caption={
            cur ? (
              <span>
                <b className="font-mono">{cur.call}</b>
                {cur.note && (
                  <span className="text-muted">
                    {' '}
                    · <Rich text={cur.note} />
                  </span>
                )}
              </span>
            ) : (
              <span className="text-muted">Press play to animate “{flow.name}” over the class diagram.</span>
            )
          }
        />
      </div>
    </div>
  );
}

export function LldLearn({ p }: { p: LldProblem }) {
  const patchProblem = useLld((s) => s.patchProblem);
  const done = useLld((s) => !!s.problems[p.id]?.guidedDone);
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [flow, setFlow] = useState(false);
  const step = p.guided[i];
  const last = i === p.guided.length - 1;
  const answered = !step.predict || answers[i] !== undefined;
  const order = useOptionOrder(`lld:${p.id}:guided:${i}`, step.predict?.options.length ?? 0);
  const upto = answered ? i : i - 1;

  const { classSet, relSet } = useMemo(() => {
    const c = new Set<string>();
    const r = new Set<string>();
    p.guided.slice(0, upto + 1).forEach((g) => {
      g.add?.forEach((x) => c.add(x));
      g.rels?.forEach((x) => r.add(x));
    });
    return { classSet: c, relSet: r };
  }, [p, upto]);
  const fresh = new Set(answered ? step.add ?? [] : []);
  const freshRels = new Set(answered ? step.rels ?? [] : []);
  const boxes = p.classes.filter((c) => classSet.has(c.id));
  const links = p.rels.filter((r) => relSet.has(relKey(r.from, r.to))).map((r) => ({ ...r, tone: freshRels.has(relKey(r.from, r.to)) ? ('accent' as const) : undefined }));
  const name = (id: string) => p.classes.find((c) => c.id === id)?.name ?? id;

  useEffect(() => {
    if (last && answered && !done) patchProblem(p.id, { guidedDone: true });
  }, [last, answered, done, p.id, patchProblem]);

  const correct = (p.guided.map((g, k) => (g.predict && answers[k] === g.predict.answer ? 1 : 0)) as number[]).reduce((a, b) => a + b, 0);
  const predicts = p.guided.filter((g) => g.predict).length;

  return (
    <div className="split-pane flex h-full min-h-0">
      <div className="split-canvas relative min-w-0 flex-1">
        {flow ? (
          <FlowPlayer p={p} />
        ) : (
          <UmlCanvas boxes={boxes} links={links} fresh={fresh} interactive fitKey={`learn-${p.id}-${upto}`} />
        )}
        {!flow && !boxes.length && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-[12.5px] text-faint">Answer the prediction to reveal the first classes.</div>
        )}
      </div>
      <aside className="flex w-[400px] shrink-0 flex-col border-l border-line bg-paper">
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <div className="flex gap-1">
            {p.guided.map((g, k) => (
              <button
                key={k}
                title={g.title}
                onClick={() => k <= i && setI(k)}
                className={cn('h-1.5 w-6 rounded-full transition', k === i ? 'bg-accent' : k < i ? 'bg-ok' : 'bg-line', k <= i && 'cursor-pointer')}
              />
            ))}
          </div>
          <span className="font-mono text-[10.5px] text-faint">
            step {i + 1}/{p.guided.length}
            {predicts ? ` · ${correct}/${predicts} predicted` : ''}
          </span>
        </div>
        <div tabIndex={0} role="region" aria-label="Lesson content" className="min-h-0 flex-1 overflow-y-auto p-3.5">
          <h2 className="font-mono text-[15px] font-semibold leading-snug">{step.title}</h2>
          {step.predict && (
            <div className="mt-2.5 rounded-xl border border-accent/40 bg-accent/[0.05] p-3">
              <div className="eyebrow mb-1">Predict before the reveal</div>
              <p className="text-[13px] font-medium leading-snug">
                <Rich text={step.predict.q} />
              </p>
              <div className="mt-2 grid gap-1.5">
                {order.map((k) => {
                  const o = step.predict!.options[k];
                  const a = answers[i];
                  const show = a !== undefined;
                  return (
                    <button
                      key={k}
                      disabled={show}
                      onClick={() => setAnswers((x) => ({ ...x, [i]: k }))}
                      className={cn(
                        'flex items-start gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[12.5px] leading-snug transition',
                        !show && 'border-line bg-surface hover:border-accent/60',
                        show && k === step.predict!.answer && 'border-ok/60 bg-ok/[0.08]',
                        show && k === a && k !== step.predict!.answer && 'border-bad/60 bg-bad/[0.07]',
                        show && k !== a && k !== step.predict!.answer && 'border-line opacity-60',
                      )}
                    >
                      {show && k === step.predict!.answer ? <CheckCircle2 size={14} className="mt-px shrink-0 text-ok" /> : show && k === a ? <XCircle size={14} className="mt-px shrink-0 text-bad" /> : null}
                      <Rich text={o} />
                    </button>
                  );
                })}
              </div>
              {answers[i] !== undefined && (
                <p className="mt-2 text-[12px] leading-relaxed text-muted">
                  <b className={answers[i] === step.predict.answer ? 'text-ok' : 'text-bad'}>{answers[i] === step.predict.answer ? 'Right. ' : 'Not quite. '}</b>
                  <Rich text={step.predict.why} />
                </p>
              )}
            </div>
          )}
          {answered && (
            <>
              <div className="mt-3 space-y-2 text-[13px] leading-relaxed text-ink/90">
                {step.body.map((b, k) => (
                  <p key={k}>
                    <Rich text={b} />
                  </p>
                ))}
              </div>
              {step.keyIdea && (
                <div className="mt-3 flex gap-2 rounded-lg border border-violet/40 bg-violet/[0.06] px-3 py-2 text-[12.5px] leading-snug">
                  <KeyRound size={14} className="mt-0.5 shrink-0 text-violet" />
                  <span>
                    <Rich text={step.keyIdea} />
                  </span>
                </div>
              )}
              {(!!step.add?.length || !!step.rels?.length) && (
                <div className="mt-3 space-y-1.5">
                  <div className="eyebrow">Added at this step</div>
                  {step.add?.map((id) => {
                    const c = p.classes.find((x) => x.id === id)!;
                    return (
                      <div key={id} className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <span className={cn('font-mono text-[12px] font-semibold', c.stereo === 'abstract' && 'italic')}>{c.name}</span>
                          {c.stereo !== 'class' && <span className="font-mono text-[9.5px] text-faint">«{c.stereo}»</span>}
                          {c.tags?.map((t) => (
                            <Tag key={t} size="sm" tone="violet">
                              {t}
                            </Tag>
                          ))}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                          <Rich text={c.why} />
                        </p>
                        {c.tradeoff && (
                          <p className="mt-0.5 text-[11px] leading-snug text-faint">
                            Tradeoff: <Rich text={c.tradeoff} />
                          </p>
                        )}
                      </div>
                    );
                  })}
                  {step.rels?.map((k) => {
                    const r = p.rels.find((x) => relKey(x.from, x.to) === k)!;
                    return (
                      <div key={k} className="rounded-lg border border-line bg-surface px-2.5 py-1.5">
                        <div className="flex items-center gap-1.5 font-mono text-[11.5px]">
                          <b>{name(r.from)}</b>
                          <RelGlyph kind={r.kind} w={40} tone="accent" />
                          <b>{name(r.to)}</b>
                          <span className="text-faint">{REL_KINDS.find((x) => x.k === r.kind)!.label.toLowerCase()}</span>
                          {r.label && <span className="text-faint">{r.label}</span>}
                        </div>
                        <p className="mt-0.5 text-[11.5px] leading-snug text-muted">
                          <Rich text={r.why} />
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
          {last && answered && (
            <div className="mt-4 rounded-xl border border-ok/40 bg-ok/[0.06] p-3">
              <p className="text-[12.5px] font-semibold text-ok">Reference design complete.</p>
              <p className="mt-0.5 text-[12px] text-muted">Watch a use case travel through the classes, then rebuild it from memory: a blank canvas with traps in the palette.</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" variant={flow ? 'secondary' : 'primary'} icon={<Play size={13} />} onClick={() => setFlow((f) => !f)}>
                  {flow ? 'Back to diagram' : 'Play call flows'}
                </Button>
                <Link to={`/system-design/lld/p/${p.id}/build`} className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                  <Hammer size={13} />
                  Build it yourself
                </Link>
              </div>
            </div>
          )}
        </div>
        <div className="flex justify-between border-t border-line px-3 py-2">
          <Button size="sm" variant="ghost" icon={<ArrowLeft size={13} />} disabled={i === 0} onClick={() => setI(i - 1)}>
            Back
          </Button>
          <Button size="sm" variant="primary" disabled={!answered || last} onClick={() => setI(i + 1)}>
            Next <ArrowRight size={13} className="ml-1 inline" />
          </Button>
        </div>
      </aside>
    </div>
  );
}
