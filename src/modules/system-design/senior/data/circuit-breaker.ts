import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'circuit-breaker',
  framing: {
    clarify: [
      'For each dependency: is it **critical or optional**, and what exactly is the fallback? "Show popular items" and "fail the checkout fast" are both valid, but they are different designs.',
      'What is the caller\'s own latency SLO, and what is the dependency\'s p99.9? The timeout is derived from these two numbers, not picked as a round "1 s".',
      'Are the calls **idempotent**? Non-idempotent writes may not be retried at all unless they carry an idempotency key.',
      'How many layers of the call chain already retry (SDK, sidecar, gateway, app)? Retries multiply across layers.',
      'Does the dependency fail as a whole, or one host at a time? That decides per-host ejection versus a per-service breaker.',
      'Is the caller thread-per-request or async? Thread pools turn slowness into exhaustion much faster than event loops do.',
    ],
    drivers: [
      '**Little\'s law**: in-flight requests = arrival rate × latency. When a dependency goes from 50 ms to 2 s, the caller holds 40× more threads and connections for it.',
      '**Retry amplification**: three attempts at each of three hops is 27 calls to the bottom service per user request, at exactly the moment it is weakest.',
      '**Fallback semantics**: degrade, serve stale, or fail fast is a product decision per dependency, made before the incident.',
      '**Isolation**: one slow dependency must not be able to consume the resources that every other request needs.',
    ],
  },
  variants: {
    caption: 'These are layers, not alternatives. Production call paths combine at least timeouts, budgeted retries and one form of breaker or concurrency limit.',
    columns: ['Variant', 'Trips on', 'Protects', 'Weakness', 'Use when'],
    rows: [
      ['**Timeout + deadline**', 'Elapsed time per attempt / whole request', 'Caller threads and connections', 'Too long is useless, too short causes false failures', 'Always, on every remote call'],
      ['**Retry with backoff + jitter + budget**', 'Retryable error (5xx, reset, timeout)', 'Availability against transient blips', 'Amplifies overload if unbudgeted or retried at many layers', 'Idempotent calls, transient failures, one layer only'],
      ['**Count/rate breaker** (Hystrix, resilience4j)', 'Failure or slow-call rate over a window', 'Caller, and gives the callee room to recover', 'Needs minimum volume; trips for the whole service on one bad host', 'Per-dependency protection with a defined fallback'],
      ['**Bulkhead** (pool or semaphore)', 'Concurrency cap per dependency', 'Every other dependency sharing the caller', 'Static caps go stale as traffic changes', 'Thread-per-request callers with several downstreams'],
      ['**Outlier detection** (Envoy, mesh)', 'Consecutive errors per host', 'Callers from one bad instance', 'Does nothing when the whole service is sick', 'Large fleets where failures are per host'],
      ['**Adaptive concurrency limit**', 'Latency gradient (AIMD/Vegas-style)', 'Callee from overload, automatically', 'Harder to reason about; tuning is subtle', 'High-traffic services where static limits drift (Netflix concurrency-limits, Envoy adaptive concurrency)'],
    ],
  },
  decisions: [
    {
      title: 'Timeouts and deadlines come before breakers',
      hook: 'A breaker counts outcomes. A call that hangs for 30 s produces no outcome until then, so the breaker sees nothing.',
      body: [
        'Derive the timeout from data: roughly the dependency\'s p99.9 plus a margin, and never more than the caller\'s remaining budget. If the page SLO is 300 ms and the DB call has used 120 ms, the recommendations call gets at most what is left, minus rendering time.',
        'Propagate a **deadline**, not a timeout per hop. gRPC sends the absolute deadline downstream, so a service three hops deep stops work the caller has already given up on. Without it, deep services keep burning capacity on orphaned requests during an incident.',
      ],
      diagram: {
        type: 'flow',
        title: 'One 300 ms budget, spent along the path',
        nodes: [
          { label: 'Edge', sub: 'deadline = now + 300 ms', tone: 'accent' },
          { label: 'Page server', sub: 'DB used 120 ms' },
          { label: 'Recs call', sub: 'gets ≤ 120 ms', tone: 'warn' },
          { label: 'Render', sub: 'keeps 60 ms', tone: 'ok' },
        ],
        caption: 'Each hop gets the remaining budget, not a fresh one.',
      },
      insight: 'Slow is worse than down. A dead host fails in a millisecond with a connection reset; a slow one holds a thread for the full timeout. Use slow-call-rate thresholds so latency alone can open the breaker.',
    },
    {
      title: 'Retry at one layer, with a budget',
      hook: 'Retries are a load multiplier you only notice during the outage they make worse.',
      body: [
        'Three attempts at each hop of edge → BFF → orders → inventory is 3 × 3 × 3 = 27 calls to inventory per user request. Pick one layer to retry (usually the one closest to the failure, or the client edge) and make every other layer fail fast.',
        'Cap retries with a **budget**: retries may add at most ~10–20% on top of normal traffic (Finagle and Envoy retry budgets; the AWS SDKs use a retry-quota token bucket). When the dependency is healthy, retries are rare and the budget is unused. When it is failing, the budget runs out and retries stop.',
      ],
      bullets: [
        'Exponential backoff with **full jitter** (sleep a random time in [0, base × 2^n], capped) desynchronises clients.',
        'Only retry idempotent operations, or writes that carry an idempotency key.',
        'Never retry on 429 or "overloaded" without honouring Retry-After.',
      ],
      insight: 'Retries are what make an overload **metastable**: the trigger goes away, but retry traffic keeps the system above capacity (Bronson et al., HotOS 2021). Budgets break that loop.',
    },
    {
      title: 'The fallback is a product decision',
      hook: 'An untested fallback is a second, rarely exercised code path that runs only during an incident.',
      body: [
        'Choose per dependency: a **static default** (popular items), **stale data** (last good response from a local cache), **degrade the feature** (hide the widget), or **fail fast** (payments: return an error at once rather than hang).',
        'Avoid fallbacks that call another heavy system. "If the cache is down, read the DB" turns a cache outage into a DB outage. AWS\'s Builders\' Library argues for avoiding fallback paths that are rarely exercised, for exactly this reason.',
      ],
      table: {
        columns: ['Dependency', 'Fallback', 'Why'],
        rows: [
          ['Recommendations', 'Static popular list', 'Optional; any list is better than none'],
          ['Pricing', 'Last good price (≤ 5 min old)', 'Stale is acceptable, missing is not'],
          ['Payment authorisation', 'Fail fast with a clear error', 'Faking success is a correctness bug'],
          ['Feature flags', 'Baked-in defaults', 'Must work with the flag service down'],
        ],
      },
      insight: 'Exercise fallbacks continuously: force the breaker open in a canary or game day. A fallback that last ran six months ago is a guess.',
    },
    {
      title: 'Per-host ejection versus per-service breaking',
      hook: 'One bad instance out of 20 should be removed, not cause the whole dependency to be skipped.',
      body: [
        'A service-level breaker with a 50% threshold never trips when 1 of 20 hosts fails (5% errors), yet 5% of users see errors. **Outlier detection** ejects that host after a few consecutive 5xx. Conversely, when every host is slow because a shared DB is slow, ejection is pointless and the service-level breaker is the right tool.',
        'Use both: the mesh or client LB handles per-host health, and the application breaker handles "this dependency is unhealthy, use the fallback".',
      ],
      insight: 'Cap ejection (Envoy defaults to 10% of hosts) so that a bad deploy or a correlated failure cannot eject the entire fleet and leave nothing to route to.',
    },
    {
      title: 'Protect the callee too: shedding and adaptive limits',
      hook: 'Breakers protect callers. The service under load needs its own defence, because callers will not all behave.',
      body: [
        'A server should shed load before it queues: reject when queue age or in-flight requests exceed a bound, and do it early (at the LB or in the first middleware), when rejecting is cheap. Shed by priority: health checks and paid traffic first, then batch and bots last.',
        'Adaptive concurrency limits estimate capacity from latency: when latency rises above the no-load baseline, the limit shrinks. This tracks capacity as it changes with deploys, noisy neighbours and cache warmth, which static limits cannot.',
      ],
      insight: 'Client-side breakers plus server-side shedding are complementary. Callers you do not control (mobile apps, partners) will retry anyway; the server must survive them.',
    },
  ],
  evolution: [
    { scale: 'Monolith with 1–3 external APIs', design: 'Timeouts on every client, exponential backoff with jitter, idempotency keys on writes.', trigger: 'A slow third party exhausts the thread pool and takes down unrelated pages.' },
    { scale: '10–50 services', design: 'resilience4j (or equivalent) per dependency: timeout, breaker with slow-call threshold, bulkhead, fallback. Retries at one layer only.', trigger: 'Inconsistent settings across teams; a retry storm during an incident.' },
    { scale: '100+ services', design: 'Mesh (Envoy/Istio) for timeouts, retry budgets and outlier detection as platform defaults; deadline propagation; app code keeps the fallbacks.', trigger: 'Metastable failures, and capacity that shifts too often for static limits.' },
    { scale: 'Very large / multi-region', design: 'Adaptive concurrency, priority-based load shedding, regional failover, and regular chaos experiments that open breakers on purpose.', trigger: 'Ongoing: correlated failures across regions and dependencies.' },
  ],
  failures: [
    { name: 'Retry storm / metastable overload', symptom: 'The dependency recovers, but load stays at 3–10× normal and it falls over again.', detect: 'Attempts-per-request ratio; retry rate as a share of requests; callee QPS well above caller QPS.', mitigate: 'Retry budgets, retry at one layer, jittered backoff, breakers that stop calling; shed load at the callee.' },
    { name: 'Breaker never opens on slowness', symptom: 'Thread pools are saturated and latency is high, yet the error rate is 0% and the breaker stays closed.', detect: 'Dependency p99 close to the timeout; pool utilisation near 100%; breaker state stays CLOSED.', mitigate: 'Shorter timeouts and a slow-call-rate threshold (e.g. 50% of calls over 200 ms opens it).' },
    { name: 'Breaker flapping', symptom: 'State changes every few seconds; users see intermittent fallbacks.', detect: 'Breaker transitions per minute; half-open probe failure rate.', mitigate: 'A minimum request volume, a longer open wait, and several successful probes before closing.' },
    { name: 'Fallback overloads something else', symptom: 'The breaker opens and the fallback store (DB, another service) then fails.', detect: 'Fallback invocation rate, and the fallback target\'s load during incidents.', mitigate: 'Static or locally cached fallbacks; capacity-test the fallback path; avoid fallbacks that call heavy systems.' },
    { name: 'Shared pool starvation', symptom: 'One slow dependency makes every endpoint slow, including ones that never call it.', detect: 'Per-dependency in-flight counts; one dependency holds most of the pool.', mitigate: 'Bulkheads: a separate, small pool or semaphore per dependency.' },
    { name: 'One bad host hidden in the average', symptom: '2–5% of requests fail steadily; the service-level breaker never trips.', detect: 'Error rate broken down by upstream host.', mitigate: 'Outlier detection to eject bad hosts, with a max-ejection cap.' },
  ],
  numbers: [
    { label: 'Hystrix default trip condition', value: '≥ 20 requests in 10 s and ≥ 50% errors', note: 'then a 5 s sleep window before a probe' },
    { label: 'resilience4j defaults', value: '50% failure rate, window of 100 calls, 60 s open', note: 'tune per dependency; the defaults suit nothing in particular' },
    { label: 'Envoy outlier detection defaults', value: '5 consecutive 5xx, 30 s ejection, ≤ 10% ejected' },
    { label: 'Typical retry budget', value: '10–20% extra calls', note: 'Finagle and Envoy budgets default to 20%' },
    { label: 'Retry amplification, 3 attempts × 3 hops', value: '27×' },
    { label: 'Timeout rule of thumb', value: '≈ p99.9 of the dependency + margin', note: 'bounded by the caller\'s remaining deadline' },
    { label: 'Backoff', value: 'base 50–100 ms, cap 5–20 s, full jitter' },
    { label: 'In-process breaker overhead', value: 'microseconds', note: 'counters and a state check; not a network hop' },
  ],
  capacity: {
    question: 'Three page servers with 200 worker threads each serve 3,000 req/s; every page calls Recommendations (normal p99 50 ms) over two instances. One instance hangs. With a 1 s timeout, does the site survive? What settings make it survive?',
    steps: [
      'Normal: in-flight recommendation calls = 3,000 × 0.05 s = 150 threads across the fleet (25% of 600). Fine.',
      'One instance hangs: half the calls wait the full 1 s. In flight = 1,500 × 1 s + 1,500 × 0.05 s ≈ 1,575 threads, far more than 600. Every page stalls, including pages that never needed recommendations.',
      'Timeout at 150 ms (above the 120 ms p99.9): 1,500 × 0.15 + 75 ≈ 300 threads. The site survives, but with half the pool tied up.',
      'Add a bulkhead of 40 concurrent calls per server (120 total), with the popular-items fallback when it is full, plus outlier ejection after 5 consecutive errors. The hung instance is ejected within seconds, and at most 120 threads are ever spent on recommendations.',
    ],
    answer: 'With a 1 s timeout the site goes down: 1,575 threads are needed and only 600 exist. A 150 ms timeout, a 40-call bulkhead per server and per-host ejection cap the damage at 20% of threads and a generic widget.',
  },
  pitfalls: [
    { trap: '"Add retries so calls are more reliable."', better: 'Retry at one layer, only idempotent calls, with jittered backoff and a 10–20% budget. Show the 27× amplification you are avoiding.' },
    { trap: '"A circuit breaker solves cascading failures."', better: 'Timeouts first (a hang produces no failure to count), then bulkheads to isolate pools, then a breaker with a slow-call threshold and a defined fallback.' },
    { trap: 'The same thresholds for every dependency.', better: 'Derive the timeout from the SLO and the dependency\'s latency, set a minimum volume so low-traffic calls do not flap, and choose the fallback with product.' },
    { trap: 'A fallback for payments that returns "success" and reconciles later.', better: 'Critical dependencies fail fast and need redundancy; fallbacks are for optional features. Correctness beats availability where money moves.' },
    { trap: 'Only client-side protection.', better: 'Pair client breakers with server-side load shedding, because some callers will retry regardless.' },
  ],
  interview: [
    {
      q: 'A non-critical service hangs and the whole site goes down. Walk me through the root cause and the fix.',
      a: 'The cause is resource exhaustion: by Little\'s law, callers hold threads for the full timeout, so a hang multiplies in-flight work until the pool is full and every endpoint stalls. First, a timeout derived from the dependency\'s p99.9 and the caller\'s remaining deadline. Second, a bulkhead so that dependency can use at most a fixed slice of threads. Third, a breaker with a slow-call threshold and a static fallback, so we stop calling it at all. Finally, per-host outlier detection, because often only one instance is bad.',
      followUps: ['How would you choose the timeout value?', 'Why does a breaker alone not help with a hang?', 'What if the dependency is critical?'],
      seniorSignal: 'Quantifies the exhaustion with Little\'s law and orders the defences: timeout, bulkhead, breaker, ejection.',
    },
    {
      q: 'How do you design retries for a call chain of four services?',
      a: 'I pick one layer to retry, usually the one nearest the failing dependency, or the edge for user-facing idempotent reads; every other layer fails fast, otherwise attempts multiply to 27× or more. Retries use exponential backoff with full jitter, apply only to idempotent operations or keyed writes, and draw from a budget of about 10–20% of normal traffic. I also propagate a deadline, so no layer retries after the user has given up.',
      followUps: ['What is a retry budget, mechanically?', 'Should you retry on a timeout for a payment?', 'How do retries cause metastable failures?'],
      seniorSignal: 'Treats retries as a load multiplier with a budget, not as a reliability feature, and connects them to metastability.',
    },
    {
      q: 'The breaker is flapping between open and closed every few seconds. What do you look at?',
      a: 'Check the minimum request volume first: on low traffic a couple of errors cross 50%. Then the open wait and half-open policy: one successful probe should not fully close the breaker against a dependency that is only partly healthy. If failures are concentrated on one host, a service-level breaker is the wrong tool and outlier ejection should handle it. Finally, check whether the fallback, or a retry storm from elsewhere, keeps re-triggering the overload.',
      followUps: ['How many probes would you allow in half-open?', 'How would you alert on flapping?'],
      seniorSignal: 'Separates per-host from per-service failure and tunes on volume and probe policy rather than raising thresholds blindly.',
    },
    {
      q: 'When is a fallback dangerous?',
      a: 'When it calls another system that is not sized for it, such as falling back from the cache to the DB, which turns one outage into two. When it hides a correctness problem, such as treating a failed payment authorisation as success. And when it is rarely exercised, so it is broken the day you need it. Good fallbacks are static or locally cached, cheap, and tested continuously by forcing breakers open in canaries.',
      followUps: ['How would you test fallbacks in production safely?', 'What fallback would you choose for pricing?'],
      seniorSignal: 'Recognises fallbacks as their own failure mode and insists they be cheap, local and exercised.',
    },
    {
      q: 'Breaker in a library or in the service mesh?',
      a: 'Both, for different jobs. The mesh gives consistent timeouts, retry budgets and per-host outlier detection across every language without code changes. But only the application knows the fallback (show popular items, use the last price), so the semantic breaker and the fallback stay in code. The danger is doubling up: if the mesh and the library both retry, attempts multiply, so retry ownership must be explicit.',
      followUps: ['Who owns timeout configuration in a mesh?', 'How do you avoid double retries?'],
      seniorSignal: 'Splits mechanism (mesh) from semantics (app) and calls out double retries as the integration risk.',
    },
    {
      q: 'The dependency recovered ten minutes ago, but our error rate is still high. Why?',
      a: 'Probably a metastable failure: the system is held in overload by its own retry traffic, cold caches and queued work, even though the trigger has gone. Check the attempts-per-request ratio, queue ages and cache hit ratios. To recover, shed load or stop retries (budgets, open breakers), drain or drop stale queued work, and ramp traffic back gradually.',
      followUps: ['How would you prevent it next time?', 'Why does dropping queued work help?'],
      seniorSignal: 'Knows metastable failure as a concept and focuses recovery on removing the self-sustaining load.',
    },
  ],
  takeaways: [
    '**Timeouts first**: a hang produces no failure for a breaker to count.',
    'Use Little\'s law to show how latency turns into thread and connection exhaustion.',
    'Retry at **one layer**, idempotent calls only, with jitter and a 10–20% budget.',
    'Fallbacks are product decisions: cheap, local, and exercised regularly.',
    'Per-host ejection and per-service breaking solve different problems; use both.',
    'Clients protect themselves with breakers; servers protect themselves with load shedding.',
  ],
};

export default d;
