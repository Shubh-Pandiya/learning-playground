import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  FlaskConical,
  Lightbulb,
  MessageSquareQuote,
  Scale,
  ShieldAlert,
  Terminal,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { cn } from '@/shared/cn';
import { CodeBlock } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import type { Deep } from '../types';
import {
  Architecture,
  Capacity,
  DeepDive,
  Failures,
  H,
  Insight,
  Numbers,
  P,
  Problem,
  Scaling,
  Table,
  Takeaways,
  WarStories,
  Waterfall,
  WhenNot,
} from '../deep/Guide';
import type { Ascii, Curriculum, Scenario, Strategy } from './types';

const SECTIONS = [
  { id: 'eli5', label: '1 · Intuition' },
  { id: 'internals', label: '2 · Internals' },
  { id: 'strategies', label: '3 · Strategies' },
  { id: 'failures', label: '4 · Failures' },
  { id: 'tradeoffs', label: '5 · Trade-offs' },
  { id: 'real', label: '6 · Real world' },
  { id: 'playground', label: '7 · Playground' },
  { id: 'interview', label: '8 · Interview' },
  { id: 'takeaways', label: 'Recap' },
] as const;

export type BlueprintJump = 'lab' | 'interview' | 'assemble' | 'design';

/** An ASCII diagram as an accessible figure: scrolls sideways on small screens, with a text alternative. */
export function AsciiFig({ a, className }: { a: Ascii; className?: string }) {
  return (
    <figure className={cn('min-w-0 rounded-lg border border-line bg-sunken/70', className)}>
      <figcaption className="flex items-center justify-between gap-2 border-b border-line/70 px-2.5 py-1 font-mono text-[10.5px] text-faint">
        <span className="truncate">{a.title}</span>
        <span className="shrink-0">diagram</span>
      </figcaption>
      <pre
        role="img"
        tabIndex={0}
        aria-label={`${a.title}. ${a.alt}`}
        className="overflow-x-auto px-3 py-2 font-mono text-[11px] leading-[1.45] text-ink/90 sm:text-[11.5px]"
      >
        {a.art.replace(/^\n+|\s+$/g, '')}
      </pre>
    </figure>
  );
}

type Tone = 'info' | 'ok' | 'bad' | 'warn' | 'violet';
const DOT: Record<Tone, string> = { info: 'bg-info', ok: 'bg-ok', bad: 'bg-bad', warn: 'bg-warn', violet: 'bg-violet' };
const TXT: Record<Tone, string> = { info: 'text-info', ok: 'text-ok', bad: 'text-bad', warn: 'text-warn', violet: 'text-violet' };

const Bullets = ({ items, tone = 'info' }: { items: string[]; tone?: Tone }) => (
  <ul className="space-y-1">
    {items.map((t, i) => (
      <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed">
        <span className={cn('mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full', DOT[tone])} />
        <span>
          <Rich text={t} />
        </span>
      </li>
    ))}
  </ul>
);

function Eli5({ c, d }: { c: Curriculum; d: Deep }) {
  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-accent/40 bg-accent/[0.05] p-3">
        <div className="eyebrow mb-1 flex items-center gap-1.5 text-accent">
          <Lightbulb size={12} /> analogy · {c.eli5.analogy}
        </div>
        <div className="space-y-2">
          {c.eli5.story.map((s, i) => (
            <P key={i} t={s} className="text-[13.5px]" />
          ))}
        </div>
      </div>
      <div tabIndex={0} role="region" aria-label="How the analogy maps to the real system" className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full text-left text-[12.5px]">
          <caption className="sr-only">How the analogy maps to the real system</caption>
          <thead className="bg-sunken font-mono text-[10.5px] uppercase tracking-wider text-faint">
            <tr>
              <th scope="col" className="px-2.5 py-1.5">
                In the analogy
              </th>
              <th scope="col" className="px-2.5 py-1.5">
                In the system
              </th>
            </tr>
          </thead>
          <tbody>
            {c.eli5.mapping.map((m, i) => (
              <tr key={i} className="border-t border-line">
                <td className="px-2.5 py-1.5 align-top">
                  <Rich text={m.everyday} />
                </td>
                <td className="px-2.5 py-1.5 align-top">
                  <Rich text={m.technical} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <div className="eyebrow mb-1.5">Words you will meet</div>
        <dl className="grid gap-1.5 sm:grid-cols-2">
          {c.eli5.terms.map((t) => (
            <div key={t.term} className="rounded-md border border-line bg-surface px-2.5 py-1.5">
              <dt className="font-mono text-[12px] font-semibold">{t.term}</dt>
              <dd className="text-[12px] leading-relaxed text-muted">
                <Rich text={t.means} />
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="eyebrow pt-1">Why it exists and what breaks without it</div>
      <Problem p={d.problem} />
    </div>
  );
}

function Internals({ c, d }: { c: Curriculum; d: Deep }) {
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const allOpen = d.deepDives.every((_, i) => open[i]);
  return (
    <div className="space-y-3">
      <Architecture a={d.architecture} />
      <AsciiFig a={c.internals.lifecycle} />
      <div className="grid gap-2 sm:grid-cols-2">
        {c.internals.layers.map((l, i) => (
          <div key={i} className="rounded-lg border border-line bg-surface p-2.5">
            <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-info">{l.layer}</div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed">
              <Rich text={l.detail} />
            </p>
          </div>
        ))}
      </div>
      <div className="eyebrow pt-1">Where the time goes</div>
      <Waterfall d={d.lifecycle} />
      <div className="flex items-end justify-between pt-1">
        <div className="eyebrow">Protocol & algorithm deep dives</div>
        <button
          className="font-mono text-[10.5px] text-accent hover:underline"
          onClick={() => setOpen(allOpen ? {} : Object.fromEntries(d.deepDives.map((_, i) => [i, true])))}
        >
          {allOpen ? 'collapse all' : 'expand all'}
        </button>
      </div>
      <div className="space-y-2">
        {d.deepDives.map((s, i) => (
          <DeepDive key={s.title} s={s} idx={i} prefix="2" open={!!open[i]} onToggle={() => setOpen((o) => ({ ...o, [i]: !o[i] }))} />
        ))}
      </div>
    </div>
  );
}

function StrategyCard({ s }: { s: Strategy }) {
  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
      <div>
        <div className="font-mono text-[14px] font-semibold">{s.name}</div>
        <P t={s.plain} className="text-muted" />
      </div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div>
          <div className="eyebrow mb-1">How it works</div>
          <ol className="space-y-1">
            {s.how.map((h, i) => (
              <li key={i} className="flex gap-2 text-[12.5px] leading-relaxed">
                <span className="font-mono text-[11px] text-accent">{i + 1}.</span>
                <span>
                  <Rich text={h} />
                </span>
              </li>
            ))}
          </ol>
        </div>
        <AsciiFig a={s.diagram} />
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-ok/30 bg-ok/[0.05] p-2">
          <div className="mb-1 flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase text-ok">
            <ThumbsUp size={11} /> pros
          </div>
          <Bullets items={s.pros} tone="ok" />
        </div>
        <div className="rounded-lg border border-bad/30 bg-bad/[0.04] p-2">
          <div className="mb-1 flex items-center gap-1 font-mono text-[10.5px] font-semibold uppercase text-bad">
            <ThumbsDown size={11} /> cons
          </div>
          <Bullets items={s.cons} tone="bad" />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <div className="eyebrow mb-1">Use it for</div>
          <Bullets items={s.useCases} />
        </div>
        <div>
          <div className="eyebrow mb-1 text-bad">Avoid when</div>
          <P t={s.avoidWhen} />
        </div>
      </div>
    </div>
  );
}

function Strategies({ c }: { c: Curriculum }) {
  const [sel, setSel] = useState<Record<number, number>>({});
  return (
    <div className="space-y-5">
      {c.strategyGroups.map((g, gi) => {
        const i = sel[gi] ?? 0;
        const s = g.strategies[i];
        return (
          <div key={g.name} className="space-y-2">
            <div className="font-mono text-[12.5px] font-semibold">
              3.{gi + 1} {g.name} <span className="font-normal text-faint">· {g.strategies.length}</span>
            </div>
            <P t={g.intro} className="text-muted" />
            <div role="tablist" aria-label={g.name} className="flex flex-wrap gap-1">
              {g.strategies.map((x, xi) => (
                <button
                  key={x.name}
                  role="tab"
                  aria-selected={xi === i}
                  onClick={() => setSel((o) => ({ ...o, [gi]: xi }))}
                  className={cn(
                    'rounded-md border px-2 py-0.5 font-mono text-[11px]',
                    xi === i ? 'border-accent bg-accent text-paper' : 'border-line text-muted hover:border-accent/50',
                  )}
                >
                  {x.name}
                </button>
              ))}
            </div>
            <StrategyCard s={s} />
            {g.strategies.length > 1 && (
              <div className="flex justify-end">
                <button
                  onClick={() => setSel((o) => ({ ...o, [gi]: (i + 1) % g.strategies.length }))}
                  className="flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                >
                  next: {g.strategies[(i + 1) % g.strategies.length].name} <ArrowRight size={11} />
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function FailureSection({ c, d }: { c: Curriculum; d: Deep }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="space-y-2.5">
      <div className="space-y-2">
        {c.failures.map((f, i) => (
          <div key={f.name} className="rounded-lg border border-line bg-surface">
            <button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center gap-2 px-2.5 py-2 text-left">
              <ShieldAlert size={14} className="shrink-0 text-bad" />
              <span className="min-w-0 flex-1">
                <span className="font-mono text-[12.5px] font-semibold">{f.name}</span>
                <span className="block text-[12px] text-muted">
                  <Rich text={f.plain} />
                </span>
              </span>
              <ChevronDown size={14} className={cn('shrink-0 text-faint transition-transform', open === i && 'rotate-180')} />
            </button>
            {open === i && (
              <div className="space-y-2 border-t border-line px-2.5 py-2">
                <div className="grid gap-2 text-[12px] leading-relaxed sm:grid-cols-2">
                  {(
                    [
                      ['symptom', f.symptom, 'text-faint'],
                      ['detect', f.detect, 'text-info'],
                      ['prevent', f.prevent, 'text-ok'],
                      ['fix (in the incident)', f.fix, 'text-warn'],
                    ] as const
                  ).map(([l, t, tone]) => (
                    <div key={l}>
                      <div className={cn('font-mono text-[10px] uppercase tracking-wider', tone)}>{l}</div>
                      <Rich text={t} />
                    </div>
                  ))}
                </div>
                {f.diagram && <AsciiFig a={f.diagram} />}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="eyebrow pt-1">More production failure modes</div>
      <Failures items={d.failures} />
      <WarStories items={d.warStories} />
      <details className="rounded-lg border border-line bg-surface p-2.5">
        <summary className="cursor-pointer font-mono text-[12px] font-semibold">Scaling & high availability (how seniors keep it up)</summary>
        <div className="mt-2">
          <Scaling s={d.scaling} />
        </div>
      </details>
    </div>
  );
}

function Tradeoffs({ c, d }: { c: Curriculum; d: Deep }) {
  return (
    <div className="space-y-3">
      <Table
        t={{
          caption: c.matrix.caption ?? 'Strategies compared',
          columns: ['Strategy', 'Latency', 'Consistency', 'Complexity', 'Cost', 'Best for'],
          rows: c.matrix.rows.map((r) => [r.strategy, r.latency, r.consistency, r.complexity, r.cost, r.bestFor]),
        }}
      />
      <div className={cn('rounded-lg border p-2.5', c.cap.applies ? 'border-violet/40 bg-violet/[0.05]' : 'border-line bg-surface')}>
        <div className="mb-1 flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-violet">
          <Scale size={12} /> CAP / PACELC {c.cap.applies ? '' : '· mostly not the right lens here'}
        </div>
        {c.cap.applies ? <Bullets items={c.cap.points} tone="violet" /> : <P t={c.cap.why} />}
      </div>
      <div className="eyebrow pt-1">Products compared</div>
      <Table t={d.comparison} />
      <WhenNot items={d.whenNot} />
    </div>
  );
}

function RealWorld({ c }: { c: Curriculum }) {
  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {c.tools.map((t) => (
          <div key={t.name} className="rounded-lg border border-line bg-surface p-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-mono text-[12.5px] font-semibold">{t.name}</span>
              <span className="shrink-0 font-mono text-[10px] text-faint">{t.type}</span>
            </div>
            <p className="mt-1 text-[12px] leading-relaxed">
              <span className="font-mono text-[10px] font-semibold uppercase text-ok">pick when </span>
              <Rich text={t.pickWhen} />
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-muted">
              <span className="font-mono text-[10px] font-semibold uppercase text-bad">skip when </span>
              <Rich text={t.avoidWhen} />
            </p>
          </div>
        ))}
      </div>
      <div className="eyebrow pt-1">At scale · from public engineering write-ups</div>
      <div className="space-y-2">
        {c.companies.map((x) => (
          <div key={x.company} className="rounded-lg border-l-2 border-accent/60 bg-surface px-3 py-2">
            <div className="font-mono text-[12.5px] font-semibold">{x.company}</div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed">
              <Rich text={x.what} />
            </p>
            <a
              href={x.source.url}
              target="_blank"
              rel="noreferrer"
              className="mt-1 inline-flex items-center gap-1 font-mono text-[10.5px] text-accent hover:underline"
            >
              source: {x.source.title} <ExternalLink size={10} />
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}

function CopyBtn({ text, label = 'copy' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      onClick={() => navigator.clipboard?.writeText(text).then(() => (setOk(true), setTimeout(() => setOk(false), 1200)))}
      className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted hover:border-accent/60"
    >
      {ok ? <Check size={11} className="text-ok" /> : <Copy size={11} />} {ok ? 'copied' : label}
    </button>
  );
}

function download(name: string, code: string) {
  const url = URL.createObjectURL(new Blob([code], { type: 'text/x-python' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const prism = (lang: string) => (['python', 'yaml', 'json', 'bash', 'go', 'java', 'sql', 'typescript', 'javascript'].includes(lang) ? lang : 'markup');

function LabCard({ lab }: { lab: Curriculum['lab'] }) {
  const [showOut, setShowOut] = useState(false);
  return (
    <div className="space-y-2.5 rounded-xl border border-violet/40 bg-violet/[0.03] p-3">
      <div className="flex items-center gap-1.5">
        <Terminal size={14} className="text-violet" />
        <span className="font-mono text-[13px] font-semibold">Lab 1 · {lab.title}</span>
      </div>
      <P t={lab.goal} />
      <div>
        <div className="eyebrow mb-1">You need</div>
        <Bullets items={lab.prereqs} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11.5px] font-semibold">{lab.file.name}</span>
        <span className="flex gap-1">
          <CopyBtn text={lab.file.code} />
          <button
            onClick={() => download(lab.file.name, lab.file.code)}
            className="flex items-center gap-1 rounded border border-line px-1.5 py-0.5 font-mono text-[10.5px] text-muted hover:border-accent/60"
          >
            <Download size={11} /> download
          </button>
        </span>
      </div>
      <div className="max-h-[420px] overflow-auto rounded-md">
        <CodeBlock code={lab.file.code} language="python" />
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-md bg-ink/[0.06] px-2.5 py-1.5 font-mono text-[12px]">
        <span className="text-faint">$</span>
        <code className="min-w-0 flex-1 break-all">{lab.run}</code>
        <CopyBtn text={lab.run} />
      </div>
      <button onClick={() => setShowOut((x) => !x)} className="font-mono text-[11px] text-accent hover:underline">
        {showOut ? 'hide' : 'predict first, then show'} the expected output →
      </button>
      {showOut && (
        <pre tabIndex={0} role="region" aria-label="Expected output" className="overflow-x-auto rounded-md border border-line bg-sunken px-3 py-2 font-mono text-[11.5px] leading-[1.5]">{lab.sample.trim()}</pre>
      )}
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <div className="eyebrow mb-1">What to notice</div>
          <Bullets items={lab.observe} tone="ok" />
        </div>
        <div>
          <div className="eyebrow mb-1">Try next</div>
          <Bullets items={lab.tryNext} tone="violet" />
        </div>
      </div>
      <p className="text-[10.5px] text-faint">
        This script uses only the Python 3 standard library. Our content checks run it on every change and compare its output with the sample above. It is a
        small simulation, so its numbers illustrate the behaviour; they are not benchmarks.
      </p>
      {lab.realTool && (
        <details className="rounded-lg border border-line bg-surface p-2.5">
          <summary className="cursor-pointer font-mono text-[12px] font-semibold">
            Optional · {lab.realTool.title} (real tool, not executed by our checks)
          </summary>
          <div className="mt-2 space-y-2">
            <Bullets items={lab.realTool.prereqs} />
            {lab.realTool.files.map((f) => (
              <div key={f.name}>
                <div className="mb-1 flex items-center justify-between font-mono text-[11px] font-semibold">
                  {f.name} <CopyBtn text={f.code} />
                </div>
                <CodeBlock code={f.code} language={prism(f.lang)} showLineNumbers={false} />
              </div>
            ))}
            <div className="eyebrow">Run</div>
            <pre tabIndex={0} role="region" aria-label="Run commands" className="overflow-x-auto rounded-md bg-ink/[0.06] px-2.5 py-1.5 font-mono text-[11.5px]">
              {lab.realTool.run.map((r) => `$ ${r}`).join('\n')}
            </pre>
            <div className="eyebrow">You should see</div>
            <Bullets items={lab.realTool.expected} tone="ok" />
          </div>
        </details>
      )}
    </div>
  );
}

const fmtNum = (v: number) =>
  Math.abs(v) >= 1e4
    ? v.toLocaleString('en-US', { maximumFractionDigits: 0 })
    : Number.isInteger(v)
      ? String(v)
      : v.toLocaleString('en-US', { maximumFractionDigits: 3 });

function MathLab({ m }: { m: Curriculum['math'] }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-3">
      <div className="eyebrow">Lab 2 · back-of-the-envelope maths · estimate before you reveal</div>
      <P t={m.question} className="font-semibold" />
      <div>
        <div className="eyebrow mb-1">Assumptions</div>
        <Bullets items={m.assumptions} />
      </div>
      <ol className="space-y-1.5">
        {m.steps.slice(0, shown).map((s, i) => (
          <li key={i} className="rounded-md border border-line bg-paper/60 px-2.5 py-1.5">
            <div className="flex gap-2 text-[12.5px]">
              <span className="font-mono text-[11px] text-accent">s{i + 1}</span>
              <span className="min-w-0 flex-1">
                <Rich text={s.say} />
              </span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 pl-6 font-mono text-[11.5px]">
              <code className="break-all text-muted">{s.expr}</code>
              <span className="text-faint">=</span>
              <b className="text-ink">
                {fmtNum(s.value)} {s.unit}
              </b>
            </div>
          </li>
        ))}
      </ol>
      {shown < m.steps.length ? (
        <button onClick={() => setShown((x) => x + 1)} className="font-mono text-[11px] text-accent hover:underline">
          {shown === 0 ? 'I have my estimate, show step 1' : `show step ${shown + 1} of ${m.steps.length}`} →
        </button>
      ) : (
        <div className="space-y-1.5">
          <div className="rounded-md border border-ok/40 bg-ok/[0.07] px-2.5 py-1.5 text-[12.5px]">
            <span className="mr-1 font-mono text-[10px] font-semibold uppercase text-ok">answer</span>
            <Rich text={m.answer} />
          </div>
          <div className="rounded-md border border-line px-2.5 py-1.5 text-[12px] text-muted">
            <span className="mr-1 font-mono text-[10px] font-semibold uppercase text-info">sanity check</span>
            <Rich text={m.sanity} />
          </div>
        </div>
      )}
      <p className="text-[10.5px] text-faint">
        Every step is recomputed by our content checks. The inputs are round, illustrative assumptions, so change them to match your own system.
      </p>
    </div>
  );
}

function Playground({ c, d, kind, onJump }: { c: Curriculum; d: Deep; kind: string; onJump?: (t: BlueprintJump) => void }) {
  return (
    <div className="space-y-3">
      {onJump && (
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['lab', 'Interactive simulator'],
              ['assemble', 'Drag-and-drop assembly'],
              ['design', 'Design knobs'],
            ] as const
          ).map(([t, l]) => (
            <button
              key={t}
              onClick={() => onJump(t)}
              className="flex items-center gap-1 rounded-md border border-violet/50 bg-violet/[0.06] px-2 py-1 font-mono text-[11px] hover:bg-violet/10"
            >
              <FlaskConical size={11} className="text-violet" /> {l} <ArrowRight size={11} />
            </button>
          ))}
        </div>
      )}
      <LabCard lab={c.lab} />
      <MathLab m={c.math} />
      <details className="rounded-lg border border-line bg-surface p-2.5">
        <summary className="cursor-pointer font-mono text-[12px] font-semibold">More numbers worth remembering, plus a second estimate</summary>
        <div className="mt-2 space-y-2.5">
          <Numbers items={d.numbers} />
          <Capacity c={d.capacity} />
        </div>
      </details>
      <div className="eyebrow pt-1">Pick the right strategy</div>
      <div className="grid gap-2 lg:grid-cols-2">
        {c.practice.map((p, i) => (
          <QuizCard key={`${kind}-${i}`} item={{ id: `${kind}-bp-${i}`, ...p }} />
        ))}
      </div>
    </div>
  );
}

function Flashcard({ q, a, i }: { q: string; a: string; i: number }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      aria-expanded={open}
      onClick={() => setOpen((x) => !x)}
      className={cn(
        'w-full rounded-lg border p-2.5 text-left transition-colors',
        open ? 'border-ok/40 bg-ok/[0.05]' : 'border-line bg-surface hover:border-accent/50',
      )}
    >
      <div className="flex gap-2 text-[12.5px] font-medium">
        <span className="font-mono text-[11px] text-accent">Q{i + 1}</span>
        <span className="flex-1">
          <Rich text={q} />
        </span>
      </div>
      {open ? (
        <p className="mt-1 pl-6 text-[12.5px] leading-relaxed">
          <Rich text={a} />
        </p>
      ) : (
        <p className="mt-1 pl-6 font-mono text-[10.5px] text-faint">say your answer aloud, then tap to check</p>
      )}
    </button>
  );
}

function ScenarioCard({ s, i }: { s: Scenario; i: number }) {
  const [open, setOpen] = useState(false);
  const parts: [string, string[], Tone][] = [
    ['1 · Clarify', s.clarify, 'info'],
    ['2 · Estimate', s.estimate, 'violet'],
    ['3 · Design', s.design, 'ok'],
    ['4 · Failures', s.failures, 'bad'],
    ['5 · Trade-offs', s.tradeoffs, 'warn'],
  ];
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="flex items-start gap-2">
        <MessageSquareQuote size={15} className="mt-0.5 shrink-0 text-accent" />
        <div className="min-w-0 flex-1">
          <div className="font-mono text-[10.5px] text-faint">
            scenario {i + 1} · {s.level}
          </div>
          <P t={s.prompt} className="font-semibold" />
        </div>
      </div>
      {!open ? (
        <button onClick={() => setOpen(true)} className="mt-2 font-mono text-[11px] text-accent hover:underline">
          Sketch your answer first (clarify → estimate → design → failures → trade-offs), then reveal →
        </button>
      ) : (
        <div className="mt-2 space-y-2">
          {parts.map(([l, items, tone]) => (
            <div key={l}>
              <div className={cn('mb-0.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider', TXT[tone])}>{l}</div>
              <Bullets items={items} tone={tone} />
            </div>
          ))}
          {s.diagram && <AsciiFig a={s.diagram} />}
          <Insight text={s.signal} />
        </div>
      )}
    </div>
  );
}

function Interview({ c, onJump }: { c: Curriculum; onJump?: (t: BlueprintJump) => void }) {
  return (
    <div className="space-y-3">
      <div className="eyebrow">Rapid fire · 5</div>
      <div className="grid gap-1.5 lg:grid-cols-2">
        {c.rapidFire.map((r, i) => (
          <Flashcard key={i} i={i} q={r.q} a={r.a} />
        ))}
      </div>
      <div className="eyebrow pt-1">Scenario questions · 2</div>
      <div className="space-y-2">
        {c.scenarios.map((s, i) => (
          <ScenarioCard key={i} s={s} i={i} />
        ))}
      </div>
      {onJump && (
        <button onClick={() => onJump('interview')} className="flex items-center gap-1 font-mono text-[11px] text-accent hover:underline">
          Longer SDE-3 questions with follow-up probes are in the Interview tab <ArrowRight size={11} />
        </button>
      )}
    </div>
  );
}

/**
 * The 0-to-Hero blueprint: the curriculum's 8 parts woven together with the existing SDE-3 deep guide,
 * so nothing is duplicated and the older guide content stays reachable.
 */
export function Blueprint({
  kind,
  c,
  d,
  onReadAll,
  onJump,
}: {
  kind: string;
  c: Curriculum;
  d: Deep;
  onReadAll?: () => void;
  onJump?: (t: BlueprintJump) => void;
}) {
  const [active, setActive] = useState<string>('eli5');
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const secs = SECTIONS.map((s) => el.querySelector<HTMLElement>(`[data-sec="${s.id}"]`)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver(
      (es) => {
        const vis = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) {
          const id = (vis.target as HTMLElement).dataset.sec!;
          setActive(id);
          if (id === 'takeaways') onReadAll?.();
        }
      },
      { rootMargin: '-15% 0px -70% 0px' },
    );
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [c, onReadAll]);
  const go = useCallback((id: string) => root.current?.querySelector(`[data-sec="${id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), []);
  const sec = (id: string) => ({ 'data-sec': id, className: 'scroll-mt-14' });
  const nStrategies = useMemo(() => c.strategyGroups.reduce((a, g) => a + g.strategies.length, 0), [c]);

  return (
    <div ref={root} className="relative">
      <nav
        aria-label="Guide sections"
        className="sticky top-0 z-10 -mx-1 mb-3 flex gap-1 overflow-x-auto border-b border-line bg-paper/95 px-1 py-1.5 backdrop-blur"
      >
        {SECTIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => go(s.id)}
            aria-current={active === s.id ? 'true' : undefined}
            className={cn(
              'shrink-0 rounded-md px-2 py-0.5 font-mono text-[10.5px]',
              active === s.id ? 'bg-accent text-paper' : 'text-muted hover:bg-ink/[0.05]',
            )}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <div className="space-y-8">
        <section {...sec('eli5')}>
          <H n="1" title="ELI5 & core intuition" sub="Plain English first, then the real words" />
          <Eli5 c={c} d={d} />
        </section>
        <section {...sec('internals')}>
          <H n="2" title="Architecture & internals" sub="Memory, disk, network and protocol: what actually happens" />
          <Internals c={c} d={d} />
        </section>
        <section {...sec('strategies')}>
          <H
            n="3"
            title="Types, algorithms & strategies"
            sub={`${nStrategies} strategies in ${c.strategyGroups.length} groups, each with a diagram, pros, cons and use cases`}
          />
          <Strategies c={c} />
        </section>
        <section {...sec('failures')}>
          <H n="4" title="Failure modes & mitigations" sub="What breaks in production, how to see it, how seniors prevent and fix it" />
          <FailureSection c={c} d={d} />
        </section>
        <section {...sec('tradeoffs')}>
          <H n="5" title="Trade-offs & comparison" sub="Strategies side by side, CAP/PACELC where it applies, and products compared" />
          <Tradeoffs c={c} d={d} />
        </section>
        <section {...sec('real')}>
          <H n="6" title="Real-world stack & production examples" sub="Which tool to pick, and how named companies run it (with sources)" />
          <RealWorld c={c} />
        </section>
        <section {...sec('playground')}>
          <H n="7" title="Playground & mini-labs" sub="Run it locally, do the maths, then pick the right strategy" />
          <Playground c={c} d={d} kind={kind} onJump={onJump} />
        </section>
        <section {...sec('interview')}>
          <H n="8" title="Interview mastery" sub="Five rapid-fire answers and two senior scenario walk-throughs" />
          <Interview c={c} onJump={onJump} />
        </section>
        <section {...sec('takeaways')}>
          <Takeaways items={d.takeaways} />
          <div className="mt-2 rounded-lg border border-line bg-surface p-2.5">
            <div className="eyebrow mb-1">Sources</div>
            <ul className="space-y-0.5">
              {c.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
                    {s.title} <ExternalLink size={10} />
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-[10.5px] text-faint">
              This guide covers the strategies that come up most in interviews and production. The field keeps changing, so read the sources and check the
              current docs for your own tools.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
