import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, Eye, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, Tag } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { REL_KINDS, type LldProblem, type ProblemExtra, type RelKind } from '../types';
import { useExtra } from '../data/code';
import { useLld } from '../store';
import { SortBoard } from '../ui/Mini';
import { Terms } from '../ui/Code';
import { RelGlyph, UmlCanvas, UmlMarkers } from '../ui/Uml';

const STAGES = [
  { id: 'req', label: 'Requirements', hint: 'Clarify scope first (minutes 0–5)' },
  { id: 'nouns', label: 'Nouns → classes', hint: 'Which nouns become classes?' },
  { id: 'rels', label: 'Relationships', hint: 'How do the classes connect?' },
  { id: 'patterns', label: 'Patterns', hint: 'Where does change happen?' },
  { id: 'resp', label: 'Responsibilities', hint: 'Who owns each job?' },
  { id: 'conc', label: 'Concurrency', hint: 'What races, and the fix' },
  { id: 'api', label: 'API', hint: 'The public methods' },
] as const;

const BECOMES = ['class', 'enum', 'field', 'skip'] as const;

function Nouns({ p, x }: { p: LldProblem; x: ProblemExtra }) {
  const [ans, setAns] = useState<Record<string, string>>({});
  const right = x.framework.nouns.filter((n) => ans[n.noun] === n.becomes).length;
  const answered = Object.keys(ans).length;
  const nameOf = (id?: string) => p.classes.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">
        Underline the nouns in the brief. Not every noun deserves a class. Decide for each one: a <b>class</b> (has behaviour or identity), an <b>enum</b> (a fixed set of values), a <b>field</b> (just data on another class), or <b>skip</b> (out of scope).
      </p>
      <div className="grid gap-2 md:grid-cols-2">
        {x.framework.nouns.map((n) => {
          const a = ans[n.noun];
          const ok = a === n.becomes;
          return (
            <div key={n.noun} className={cn('rounded-lg border bg-surface px-3 py-2', !a ? 'border-line' : ok ? 'border-ok/50' : 'border-bad/50')}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-auto font-mono text-[13px] font-semibold">“{n.noun}”</span>
                {BECOMES.map((b) => (
                  <button
                    key={b}
                    disabled={!!a}
                    onClick={() => setAns((s) => ({ ...s, [n.noun]: b }))}
                    className={cn(
                      'rounded-md border px-2 py-0.5 font-mono text-[11px] transition',
                      a ? (b === n.becomes ? 'border-ok bg-ok/10 text-ok' : b === a ? 'border-bad bg-bad/10 text-bad' : 'border-line text-faint') : 'border-line hover:border-accent hover:text-accent',
                    )}
                  >
                    {b}
                  </button>
                ))}
              </div>
              {a && (
                <p className="mt-1.5 text-[12px] leading-snug text-muted">
                  {ok ? <CheckCircle2 size={12} className="mr-1 inline text-ok" /> : <XCircle size={12} className="mr-1 inline text-bad" />}
                  Becomes <b>{n.becomes}</b>
                  {n.classId && <> → <code className="font-mono text-ink">{nameOf(n.classId)}</code></>}. <Rich text={n.why} />
                </p>
              )}
            </div>
          );
        })}
      </div>
      {answered > 0 && <p className="font-mono text-[12px] text-faint">{right}/{answered} right so far · {x.framework.nouns.length} nouns</p>}
    </div>
  );
}

function Rels({ p }: { p: LldProblem }) {
  const [ans, setAns] = useState<Record<string, RelKind>>({});
  const name = (id: string) => p.classes.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">For each pair, pick the relationship. Ask: does A create and own B (composition)? Is B injected and shared (aggregation)? Just a field (association)? Only a parameter (dependency)? Or is-a (inheritance / realization)?</p>
      <UmlMarkers />
      <div className="space-y-1.5">
        {p.rels.map((r) => {
          const k = `${r.from}>${r.to}`;
          const a = ans[k];
          const ok = a && (a === r.kind || r.accept?.includes(a));
          return (
            <div key={k} className={cn('rounded-lg border bg-surface px-3 py-2', !a ? 'border-line' : ok ? 'border-ok/50' : 'border-bad/50')}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-auto font-mono text-[12.5px]">
                  <b>{name(r.from)}</b> <span className="text-faint">—?→</span> <b>{name(r.to)}</b>
                </span>
                {REL_KINDS.map(({ k: kind, label }) => (
                  <button
                    key={kind}
                    disabled={!!a}
                    onClick={() => setAns((s) => ({ ...s, [k]: kind }))}
                    className={cn(
                      'flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10.5px] transition',
                      a ? (kind === r.kind ? 'border-ok bg-ok/10 text-ok' : kind === a ? 'border-bad bg-bad/10 text-bad' : 'border-line text-faint') : 'border-line hover:border-accent hover:text-accent',
                    )}
                  >
                    <RelGlyph kind={kind} w={26} /> {label}
                  </button>
                ))}
              </div>
              {a && (
                <p className="mt-1.5 text-[12px] leading-snug text-muted">
                  {ok ? <CheckCircle2 size={12} className="mr-1 inline text-ok" /> : <XCircle size={12} className="mr-1 inline text-bad" />}
                  <b>{REL_KINDS.find((x) => x.k === r.kind)?.label}</b>
                  {r.accept?.length ? <> (also fine: {r.accept.join(', ')})</> : null}. <Rich text={r.why} />
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Patterns({ p, x }: { p: LldProblem; x: ProblemExtra }) {
  const [sel, setSel] = useState(0);
  const pat = x.framework.patterns[sel];
  const on = useMemo(() => new Set(pat?.classIds ?? []), [pat]);
  const tone = useMemo(() => Object.fromEntries([...on].map((id) => [id, 'accent' as const])), [on]);
  const ghost = useMemo(() => new Set(p.classes.filter((c) => !on.has(c.id)).map((c) => c.id)), [p, on]);
  const links = useMemo(() => p.rels.map((r) => ({ from: r.from, to: r.to, kind: r.kind, label: r.label, ghost: !(on.has(r.from) && on.has(r.to)) })), [p, on]);
  return (
    <div className="grid gap-3 lg:grid-cols-[320px_1fr]">
      <div className="space-y-2">
        <p className="text-[13px] text-muted">A pattern earns its place where the design must absorb change. Click one to see which classes play it.</p>
        {x.framework.patterns.map((pt, i) => (
          <button key={pt.pattern} onClick={() => setSel(i)} className={cn('block w-full rounded-lg border px-3 py-2 text-left transition', i === sel ? 'border-accent bg-accent/[0.06]' : 'border-line bg-surface hover:border-accent/50')}>
            <div className="font-mono text-[12.5px] font-semibold">{pt.pattern}</div>
            <div className="text-[12px] leading-snug text-muted"><Rich text={pt.why} /></div>
          </button>
        ))}
      </div>
      <div className="h-[440px] overflow-hidden rounded-xl border border-line">
        <UmlCanvas boxes={p.classes} links={links} nodeTone={tone} ghost={ghost} interactive fitKey={`ap-${p.id}`} />
      </div>
    </div>
  );
}

function Concurrency({ p }: { p: LldProblem }) {
  const [open, setOpen] = useState<Record<number, boolean>>({});
  return (
    <div className="space-y-2">
      <p className="text-[13px] text-muted">Before you reveal each answer, say out loud: which two threads collide here, and what is the bad outcome?</p>
      {p.concurrency.map((c, i) => (
        <div key={i} className="rounded-lg border border-line bg-surface px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="mr-auto font-mono text-[12.5px] font-semibold"><Rich text={c.where} /></span>
            {!open[i] && (
              <Button size="xs" variant="ghost" onClick={() => setOpen((s) => ({ ...s, [i]: true }))}>
                <Eye size={12} /> reveal
              </Button>
            )}
          </div>
          {open[i] && (
            <div className="mt-1.5 grid gap-2 text-[12.5px] leading-snug md:grid-cols-2">
              <p><b className="text-bad">Race: </b><Rich text={c.race} /></p>
              <p><b className="text-ok">Fix: </b><Rich text={c.fix} /></p>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

/** The standard LLD interview framework as a guided, interactive path. */
export function LldApproach({ p }: { p: LldProblem }) {
  const x = useExtra(p.id);
  const mark = useLld((s) => s.mark);
  const [st, setSt] = useState(0);
  useEffect(() => {
    if (x && st === STAGES.length - 1) mark(`approach:${p.id}`);
  }, [x, st, p.id, mark]);
  if (x === undefined) return <div className="p-6 font-mono text-[12px] text-faint">loading…</div>;
  if (x === null) return <div className="p-6 text-[13px] text-muted">The step-by-step approach for this problem is coming soon. Use Learn and Deep dive for now.</div>;
  const stage = STAGES[st];
  const f = x.framework;
  return (
    <div className="split-pane flex h-full min-h-0">
      <nav className="hidden w-[210px] shrink-0 overflow-y-auto border-r border-line bg-paper p-2 md:block">
        <p className="eyebrow mb-2 px-1">Interview framework</p>
        {STAGES.map((s, i) => (
          <button key={s.id} onClick={() => setSt(i)} className={cn('mb-0.5 flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left', i === st ? 'bg-accent/10 text-ink' : 'text-muted hover:bg-ink/5')}>
            <span className={cn('mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full font-mono text-[9.5px]', i < st ? 'bg-ok text-paper' : i === st ? 'bg-accent text-paper' : 'bg-sunken text-faint')}>{i + 1}</span>
            <span>
              <span className="block font-mono text-[12px] font-semibold">{s.label}</span>
              <span className="block text-[11px] leading-tight text-faint">{s.hint}</span>
            </span>
          </button>
        ))}
      </nav>
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl space-y-4 px-6 py-5">
          <div className="flex flex-wrap items-baseline gap-2">
            <Tag size="sm" tone="accent">step {st + 1} of {STAGES.length}</Tag>
            <h2 className="font-mono text-[16px] font-semibold">{stage.label}</h2>
            <span className="text-[12px] text-faint">{stage.hint}</span>
          </div>
          {stage.id === 'req' && (
            <>
              <div className="rounded-xl border border-info/35 bg-info/[0.05] px-4 py-3 text-[13.5px] leading-relaxed">
                <b className="text-info">The design in plain words: </b><Rich text={x.plain} />
              </div>
              <Terms terms={x.terms} />
              <div className="grid gap-3 md:grid-cols-3">
                {([
                  ['Functional: it must…', f.functional, 'border-ok/40', 'text-ok'],
                  ['Non-functional', f.nonFunctional, 'border-info/40', 'text-info'],
                  ['Out of scope (say it!)', f.outOfScope, 'border-line', 'text-muted'],
                ] as const).map(([t, list, b, c]) => (
                  <div key={t} className={cn('rounded-xl border bg-surface p-3', b)}>
                    <div className={cn('mb-1 font-mono text-[12px] font-semibold', c)}>{t}</div>
                    <ul className="space-y-1 text-[12.5px] leading-snug">{list.map((s, i) => <li key={i}>• <Rich text={s} /></li>)}</ul>
                  </div>
                ))}
              </div>
            </>
          )}
          {stage.id === 'nouns' && <Nouns p={p} x={x} />}
          {stage.id === 'rels' && <Rels p={p} />}
          {stage.id === 'patterns' && <Patterns p={p} x={x} />}
          {stage.id === 'resp' && (
            <>
              <p className="text-[13px] text-muted">Single responsibility in practice: drag each job to the class that should own it.</p>
              <SortBoard ex={x.responsibilities} />
            </>
          )}
          {stage.id === 'conc' && <Concurrency p={p} />}
          {stage.id === 'api' && (
            <div className="space-y-2">
              <p className="text-[13px] text-muted">End by naming the public methods of the entry class. Interviewers check that the API matches the requirements from step 1.</p>
              {f.api.map((a) => (
                <div key={a.sig} className="rounded-lg border border-line bg-surface px-3 py-2">
                  <code className="font-mono text-[12.5px] font-semibold text-info">{a.sig}</code>
                  <p className="text-[12.5px] leading-snug text-muted"><Rich text={a.does} /></p>
                </div>
              ))}
              <p className="flex items-center gap-1.5 text-[12.5px] text-ok"><CheckCircle2 size={14} /> Framework complete. Next: see the Java for each class in the Code tab.</p>
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-3">
            <Button size="sm" variant="ghost" disabled={st === 0} onClick={() => setSt(st - 1)}>← back</Button>
            {st < STAGES.length - 1 && (
              <Button size="sm" variant="primary" onClick={() => setSt(st + 1)}>
                {STAGES[st + 1].label} <ChevronRight size={13} />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
