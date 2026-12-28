import { Link, useParams } from 'react-router-dom';
import { Button } from '@/shared/ui';
import AlgorithmRateLab from '../../internals/labs/AlgorithmRateLab';
import { H, P, Table } from '../../internals/deep/Guide';
import { useSd } from '../../store';
import { RATE_LESSONS, rateLesson } from '../data/rate-limiting';
import { Rich } from '../../ui/Rich';
import { DraftBox } from '../ui';
import { Back } from './UnitLoop';
import { PathNotFound } from './PathNotFound';

const SECTIONS = ['Intuition', 'Architecture', 'Mechanism & strategies', 'Failures', 'Trade-offs', 'Real-world tools', 'Hands-on lab & capacity', 'Interview mastery'];
const NO_STEPS: string[] = [];

export function RateLessonPage() {
  const { id = 'token-bucket' } = useParams();
  const lesson = rateLesson(id);
  const steps = useSd((s) => s.path?.units[id]?.steps ?? NO_STEPS);
  const mark = useSd((s) => s.pathStepDone);
  if (!lesson) return <PathNotFound noun="Rate-limiting lesson" id={id} section="rate" />;
  const l = lesson;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 pb-24">
        <Back />
        <header>
          <div className="eyebrow">Rate limiting · focused algorithm lesson</div>
          <h1 className="mt-1 font-mono text-2xl font-semibold">{l.title}</h1>
          <p className="mt-2 text-sm text-muted">Plain intuition first, then production decisions. Complete the seven-step study loop to schedule spaced reviews.</p>
          <Link className="mt-2 inline-block text-sm text-accent underline" to={`/system-design/path/u/${id}`}>Open saved study loop & revision practice</Link>
        </header>
        <nav className="flex flex-wrap gap-2" aria-label="Rate-limiting lessons">
          {RATE_LESSONS.map((other) => <Link key={other.id} aria-current={id === other.id ? 'page' : undefined} to={`/system-design/path/rate-limiting/${other.id}`} className={`rounded-lg border px-3 py-2 text-xs ${id === other.id ? 'border-accent bg-accent/10' : 'border-line bg-surface'}`}>{other.title}</Link>)}
        </nav>
        <nav className="flex flex-wrap gap-x-4 gap-y-2 text-xs" aria-label="Lesson sections">
          {SECTIONS.map((title, i) => <a key={title} className="text-accent underline" href={`#rate-section-${i}`}>{i + 1}. {title}</a>)}
        </nav>
        {SECTIONS.map((title, i) => (
          <section id={`rate-section-${i}`} className="scroll-mt-4 space-y-3" key={title}>
            <H n={String(i + 1)} title={title} />
            {i === 0 && <P t={l.analogy} />}
            {i === 1 && <>
              <ol className="grid gap-2 sm:grid-cols-4" aria-label={`${l.title} request flow`}>
                {l.architecture.flow.map((text, n) => <li key={text} className="rounded-lg border border-line bg-surface p-3 text-xs"><strong className="mr-2 text-accent">{n + 1}</strong><Rich text={text} /></li>)}
              </ol>
              <P t={`**Where the state lives.** ${l.architecture.stateLives}`} />
              <P t={`**Where admission is decided.** ${l.architecture.decides}`} />
              <P t="Choose keys from trusted authentication: tenant + user/API key + route + policy version. Do not trust a caller-supplied user header. Per-IP limits are coarse: NATs share addresses and attackers rotate them. Combine per-user fairness, tenant budgets and a separate global safety cap; bound cardinality and expire idle keys." />
              <P t={l.algorithm === 'leaky'
                ? "One local queue per gateway multiplies the fleet's release rate. Route every request for a key to its single queue owner (a sticky node or a broker partition keyed by identity), so one releaser paces that key. Moving ownership during rebalancing must hand over or drain the queue, or the key briefly gets two releasers. Cross-region queues trade pacing accuracy for latency and availability."
                : "One local limiter per gateway multiplies the fleet allowance. A shared Redis script serializes one key's decision. In Redis Cluster, related keys must share a hash slot; atomically enforcing several unrelated limits needs explicit coordination or documented partial consumption. Cross-region budgets trade accuracy for latency and availability."} />
            </>}
            {i === 2 && l.mechanism.map((text) => <P key={text} t={text} />)}
            {i === 3 && <>
              {l.failures.map((text) => <P key={text} t={text} />)}
              {l.algorithm === 'leaky' ? <P t="Decide queue-owner outage policy per operation: buffered requests on a crashed owner are lost unless the queue is durable (for example a replicated broker partition), so callers need timeouts and idempotent retries. Low-risk work may fall back to a local paced queue; work that must never overload the backend should fail with an explicit service-unavailable response. Do not label owner failure as quota exhaustion." /> : <P t="Decide Redis outage policy per operation: timeout quickly, alert and use a documented local fallback for low-risk quotas; security-sensitive operations may fail closed with an explicit service-unavailable response. Do not label store failure as quota exhaustion. Asynchronous replica failover can lose admitted counts: even atomic scripts do not make a best-effort Redis quota a durable financial invariant." />}
              <P t="Measure allowed/rejected volume, Redis latency/errors, hot-key load and queue wait where relevant. A Redis timeout after executing a script is an ambiguous outcome: blindly retrying can double-charge. Use bounded decision IDs/deduplication where needed and document what consumes quota." />
            </>}
            {i === 4 && <>
              <P t={l.tradeoff} />
              <Table t={{ columns: ['Algorithm', 'Best fit', 'Cost / weakness'], rows: RATE_LESSONS.map((r) => [r.title, r.algorithm === 'token' ? 'Burst + sustained rate' : r.algorithm === 'leaky' ? 'Smooth downstream traffic' : r.algorithm === 'fixed' ? 'Calendar quota' : r.algorithm === 'log' ? 'Exact rolling quota' : 'Approximate rolling quota', r.state]) }} />
              <P t="Decision rule: exact rolling promise -> log; tiny state with rolling smoothing -> counter; rate plus permitted burst -> token; paced output -> leaky queue; inexpensive calendar allowance -> fixed. Quotas do not replace concurrency limiting or service-wide load shedding." />
            </>}
            {i === 5 && <>
              {l.tools.map((tool) => <p key={tool.url} className="text-sm"><a className="text-accent underline" href={tool.url} target="_blank" rel="noreferrer">{tool.title}</a><span className="text-muted"> — {tool.note}</span></p>)}
              <P t="Client contract: reject real quota exhaustion with HTTP 429. Send Retry-After (integer seconds or an HTTP date) and document quota scope and reset semantics. X-RateLimit-Limit, X-RateLimit-Remaining and X-RateLimit-Reset are common vendor conventions, not universal units; label approximate values. Clients should back off with jitter, not loop immediately." />
              <P t={l.algorithm === 'token' ? 'For an empty token bucket, earliest retry for cost 1 is ceil((1-tokens)/r) seconds. Another caller sharing the key can consume the refill first.' : l.algorithm === 'leaky' ? 'For a full queue, earliest admission retry is the next release slot, not the completion time of the backend operation. Return queue admission and asynchronous completion as different states.' : l.algorithm === 'fixed' ? 'For fixed windows, Retry-After is ceil(window end-now). Do not promise that retrying reserves a slot.' : l.algorithm === 'log' ? 'For a full log, earliest retry is ceil(oldest admitted timestamp+W-now). This is only an earliest opportunity, not a reserved admission.' : 'For the weighted counter, compute the earliest time its estimated count plus cost fits, considering rollover. Do not report the next fixed boundary as if it clears all prior usage.'} />
            </>}
            {i === 6 && <>
              <P t={l.experiment} />
              <AlgorithmRateLab key={l.id} algorithm={l.algorithm} />
              <DraftBox k={`rate:${id}:math`} placeholder="Before revealing: calculate capacity, worst burst or queue wait, and memory for 1M active identities. State your units." rows={3} />
              <details className="rounded-lg border border-line bg-surface p-3"><summary className="cursor-pointer text-sm">Reveal worked capacity / memory math</summary><div className="mt-2"><P t={l.math} /></div></details>
              <P t="Raw payload estimates are not Redis sizing recommendations. Measure real per-key allocation, peak active identities, replicas and headroom. Keep Lua work bounded: a hot tenant can block one shard even when total memory is small." />
            </>}
            {i === 7 && <>
              <p className="text-xs text-muted">Answer aloud or write first; then reveal. Five rapid-fire questions and two production scenarios.</p>
              <DraftBox k={`rate:${id}:interview`} placeholder="Your interview answers and trade-off reasoning (saved locally)." rows={4} />
              {[...l.rapid, ...l.scenarios].map((q, n) => <details className="rounded-lg border border-line bg-surface p-3" key={q.q}><summary className="cursor-pointer text-sm">{n < 5 ? `Rapid ${n + 1}` : `Scenario ${n - 4}`}: {q.q}</summary><div className="mt-2"><P t={q.a} /></div></details>)}
            </>}
            <Button size="sm" disabled={steps.includes(`rate-section-${i}`)} onClick={() => mark(id, `rate-section-${i}`)}>{steps.includes(`rate-section-${i}`) ? 'Section saved as read' : 'Mark section read'}</Button>
          </section>
        ))}
        <Link className="inline-block text-sm text-accent underline" to={`/system-design/path/u/${id}`}>Continue with recall, mixed questions and spaced revision →</Link>
      </div>
    </div>
  );
}
