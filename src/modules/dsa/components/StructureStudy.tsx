import { useId, useState } from 'react';
import { ArrowRight, BookOpen, ChartNoAxesCombined, Check, FlaskConical } from 'lucide-react';
import { isDue } from '@/shared/progress';
import { useOptionOrder } from '@/shared/ui';
import { comparisonSeries, curves, sizes } from '../lab/complexity';
import type { LabCase, LabMethod, LabStudy } from '../lab/model';
import { structureReferences } from '../lab/structure-guide';
import { useDsa } from '../store';

export const studyCard = 'min-w-0 scroll-mt-28 rounded-2xl border border-line bg-surface p-4 sm:p-6';
const textLink = 'inline-flex min-h-11 items-center gap-1 text-left text-sm font-semibold text-accent underline underline-offset-4';

function ComplexityGraph({ lessonId, methods }: { lessonId: string; methods: LabMethod[] }) {
  const id = useId();
  const [metric, setMetric] = useState<'time' | 'space'>('time');
  const series = comparisonSeries(lessonId, methods, metric);
  const plotted = [...new Set(series.map((line) => line.growth))]
    .filter((growth) => growth !== 'inverseAckermann');
  const inverse = series.some((line) => line.growth === 'inverseAckermann');
  const title = metric === 'time' ? 'Time growth' : 'Extra space growth';
  const axisLabel = metric === 'time' ? 'Work (relative units)' : 'Memory (relative units)';
  const top = Math.max(4, ...plotted.map((growth) => Math.ceil(Math.log2(curves[growth].value(256)))));
  const x = (n: number) => 55 + Math.log2(n) * 38;
  const y = (work: number) => 132 - (Math.log2(work) / top) * 106;
  const ticks = [0, 1, 2, 3, 4].map((i) => Math.round(i * top / 4));
  return <figure className="min-w-0 rounded-xl border border-line bg-paper p-3 sm:p-4">
    <figcaption className="flex items-center gap-2 text-sm font-semibold text-ink">
      <ChartNoAxesCombined size={17} aria-hidden className="text-accent" /> How cost grows with input size
    </figcaption>
    <div role="group" aria-label="Graph metric" className="my-2 flex flex-wrap gap-1">
      {([['time', 'Time'], ['space', 'Extra space']] as const).map(([value, label]) =>
        <button key={value} type="button" onClick={() => setMetric(value)} aria-pressed={metric === value}
          className={`min-h-11 rounded-lg border px-3 text-xs font-semibold ${metric === value ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:text-ink'}`}>{label}</button>)}
    </div>
    <p className="mt-1 text-xs leading-relaxed text-muted">
      {metric === 'time'
        ? 'Representative time bounds, not measured runtimes. See the table for best, typical, or worst cases.'
        : 'Representative upper bounds for auxiliary memory, including new storage or output where marked in the table.'}
      {' '}Both axes use a log scale. Read n as the input items relevant to the method.
    </p>
    {plotted.length > 0 && <svg role="img" aria-labelledby={`${id}-title ${id}-desc`} viewBox="0 0 385 169"
      className="mx-auto mt-2 block h-auto w-full max-w-xl overflow-visible font-mono text-muted">
      <title id={`${id}-title`}>{title} on logarithmic axes</title>
      <desc id={`${id}-desc`}>{plotted.map((g) => curves[g].label).join(', ')} over input sizes 1 to 256. The data table following the graph gives exact illustrative values.</desc>
      {ticks.map((t) => <g key={t}>
        <line x1={55} y1={y(2 ** t)} x2={359} y2={y(2 ** t)} stroke="rgb(var(--c-line))" />
        <text x={49} y={y(2 ** t) + 3} textAnchor="end" fill="currentColor" fontSize={10}>{2 ** t}</text>
      </g>)}
      <text x={55} y={15} fill="currentColor" fontSize={11}>{axisLabel}</text>
      <line x1={55} y1={26} x2={55} y2={132} stroke="rgb(var(--c-muted))" />
      <line x1={55} y1={132} x2={359} y2={132} stroke="rgb(var(--c-muted))" />
      {[1, 4, 16, 64, 256].map((n) => <text x={x(n)} y={148} key={n} textAnchor="middle" fill="currentColor" fontSize={10}>{n}</text>)}
      <text x={207} y={165} textAnchor="middle" fill="currentColor" fontSize={11}>Input size (n)</text>
      {plotted.map((growth) => {
        const curve = curves[growth];
        return <polyline key={growth} points={sizes.map((n) => `${x(n)},${y(curve.value(n))}`).join(' ')}
          fill="none" stroke={`rgb(var(--c-${curve.color}))`} strokeWidth={2.5} strokeDasharray={curve.dash} strokeLinecap="round" />;
      })}
    </svg>}
    <ul className="mt-2 grid gap-1.5 text-xs text-ink sm:grid-cols-2">
      {plotted.map((growth) => <li key={growth} className="flex items-start gap-2">
        <svg aria-hidden viewBox="0 0 28 6" className="mt-1 h-2 w-7 shrink-0">
          <line x1={0} x2={28} y1={3} y2={3} stroke={`rgb(var(--c-${curves[growth].color}))`} strokeWidth={2.5} strokeDasharray={curves[growth].dash} />
        </svg>
        <span><strong>{curves[growth].label}</strong> · {series.filter((item) => item.growth === growth).map((item) => item.name).join(', ')}</span>
      </li>)}
    </ul>
    {inverse && <p className="mt-2 text-xs text-muted">O(α(n)) grows too slowly to distinguish meaningfully at these sizes. See the amortized time and single-call bounds in the table.</p>}
    {plotted.length > 0 && <details className="mt-2 text-xs text-muted">
      <summary className="min-h-9 cursor-pointer py-2 font-medium text-accent">Read graph values</summary>
      <table className="w-full text-right">
        <caption className="sr-only">{title}: relative units for selected input sizes</caption>
        <thead><tr><th scope="col" className="text-left">Bound</th>{[1, 16, 256].map((n) => <th scope="col" key={n}>n = {n}</th>)}</tr></thead>
        <tbody>{plotted.map((g) => <tr key={g} className="border-t border-line">
          <th scope="row" className="py-1 text-left">{curves[g].label}</th>
          {[1, 16, 256].map((n) => <td key={n}>{curves[g].value(n)}</td>)}
        </tr>)}</tbody>
      </table>
    </details>}
  </figure>;
}

export function MethodStudy({ lessonId, study, onRun }: { lessonId: string; study: LabStudy; onRun: (item: LabMethod) => void }) {
  return <section id="ds-methods" tabIndex={-1} aria-labelledby="ds-methods-title" className={studyCard}>
    <p className="eyebrow text-accent">03 / Costs</p>
    <h3 id="ds-methods-title" className="mt-1 text-lg font-semibold text-ink">Methods and complexity</h3>
    <p className="mt-1 text-sm text-muted">Time counts work as input grows. Extra space excludes the existing structure and the teaching trace; costs note when output is included.</p>
    <div className="my-4 space-y-1">
      <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] gap-3 px-3 text-xs font-semibold text-muted sm:grid">
        <span>Method</span><span>Time</span><span>Extra space</span>
      </div>
      <dl className="space-y-1.5">
        {study.methods.map((method) => <div key={method.name} className="grid min-w-0 gap-1 rounded-lg border border-line bg-paper p-3 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] sm:items-start sm:gap-3">
          <dt className="break-words font-semibold text-ink">{method.operation !== undefined
            ? <button type="button" onClick={() => onRun(method)} className={textLink}>{method.name}<PlayArrow /></button>
            : method.name}</dt>
          <dd className="break-words text-muted sm:py-2"><span className="font-semibold sm:sr-only">Time: </span>{method.time}</dd>
          <dd className="break-words text-muted sm:py-2"><span className="font-semibold sm:sr-only">Extra space: </span>{method.space}</dd>
        </div>)}
      </dl>
    </div>
    <ComplexityGraph lessonId={lessonId} methods={study.methods} />
  </section>;
}

function PlayArrow() {
  return <ArrowRight size={15} aria-hidden className="shrink-0" />;
}

export function CasesStudy({ cases, onRun }: { cases: LabCase[]; onRun: (item: LabCase) => void }) {
  return <section id="ds-edge-cases" tabIndex={-1} aria-labelledby="ds-cases-title" className={studyCard}>
    <p className="eyebrow text-accent">04 / Stress test</p>
    <h3 id="ds-cases-title" className="mt-1 text-lg font-semibold text-ink">Edge cases</h3>
    <p className="mt-1 text-sm text-muted">Load a case into the visualizer. Predict the outcome before you step through it.</p>
    <ul className="mt-4 grid gap-2 sm:grid-cols-2">
      {cases.map((preset) => <li key={preset.label}>
        <button type="button" onClick={() => onRun(preset)} className="flex h-full min-h-14 w-full items-start gap-2 rounded-xl border border-line bg-paper p-3 text-left hover:border-accent">
          <FlaskConical size={16} aria-hidden className="mt-0.5 shrink-0 text-accent" />
          <span className="min-w-0"><strong className="block text-sm text-ink">{preset.label}</strong><span className="mt-0.5 block text-xs leading-relaxed text-muted">{preset.note}</span></span>
        </button>
      </li>)}
    </ul>
  </section>;
}

export function RecallStudy({ lessonId, check }: { lessonId: string; check: LabStudy['check'] }) {
  const [guess, setGuess] = useState<number | null>(null);
  const order = useOptionOrder(`dsa:recall:${lessonId}`, check.options.length);
  const card = useDsa((s) => s.visualRecall[lessonId]);
  const grade = useDsa((s) => s.recordVisualRecall);
  const finish = useDsa((s) => s.finishVisualLesson);
  const label = card && (isDue(card) ? 'Due now' : `Next review: ${new Date(card.due).toLocaleDateString()}`);
  return <section id="ds-recall" aria-labelledby="ds-recall-title" className={studyCard} tabIndex={-1}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><p className="eyebrow text-accent">06 / Recall</p><h3 id="ds-recall-title" className="mt-1 text-lg font-semibold text-ink">Quick self-test</h3></div>
      {label && <span className="rounded-full border border-line bg-paper px-3 py-1 text-xs text-muted">{label}</span>}
    </div>
    <fieldset className="mt-4 min-w-0">
      <legend className="mb-2 text-sm font-semibold text-ink">{check.question}</legend>
      <div className="grid gap-2">
        {order.map((i) => [i, check.options[i]] as const).map(([i, option]) => <button key={option} type="button" aria-pressed={i === guess} aria-disabled={guess !== null}
          onClick={() => {
            if (guess !== null) return;
            setGuess(i);
            if (!card || isDue(card)) grade(lessonId, i === check.answer);
            finish(lessonId);
          }}
          className={`min-h-11 w-full rounded-lg border px-3 py-2 text-left text-sm ${guess === i ? 'border-accent bg-accent/10' : 'border-line bg-paper hover:border-accent'}`}>{option}</button>)}
      </div>
    </fieldset>
    {guess !== null && <p role="status" className="mt-3 flex gap-2 rounded-lg bg-paper p-3 text-sm leading-relaxed text-muted">
      {guess === check.answer && <Check size={16} aria-hidden className="mt-0.5 shrink-0 text-ok" />}
      <span><strong className="text-ink">{guess === check.answer ? 'Correct. ' : 'Not quite. '}</strong>{check.why}</span>
    </p>}
  </section>;
}

export function StudyReferences() {
  return <details id="ds-references" className={studyCard}>
    <summary className="cursor-pointer font-semibold text-ink"><BookOpen size={16} aria-hidden className="mr-2 inline text-accent" /> References and further study</summary>
    <ul className="mt-2 divide-y divide-line">
      {structureReferences.map((reference) => <li key={reference.href} className="py-2">
        <a className={textLink} href={reference.href}>{reference.title}</a>
        <p className="text-sm text-muted">{reference.detail}</p>
      </li>)}
    </ul>
  </details>;
}
