import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'circuit-breaker',
  covers: ['naive-retry'],
  eli5: {
    analogy: 'The fuse box in your house, plus a polite caller who redials slowly',
    story: [
      'When one appliance shorts out, the fuse trips and cuts power to that circuit. The rest of the house keeps working, and the faulty wire does not catch fire. After a while you flip the switch back to test it.',
      'A **circuit breaker** in software does the same for a remote call. If calls to the reviews service keep failing or hanging, the breaker "opens" and returns an error or a fallback at once, without calling reviews. Your threads stay free for checkout, and reviews gets a break to recover.',
      'Retries are the other half. Calling back once after a short, random wait fixes many small glitches. Calling back instantly, many times, from every layer, is like a crowd all redialling a busy phone line at the same second: the line never clears. That is the **naive retry** anti-pattern.',
      'Together with **timeouts** (stop waiting) and **bulkheads** (separate rooms, so one flood does not sink the ship), these tools keep one slow dependency from taking down everything that calls it.',
    ],
    mapping: [
      {
        everyday: 'The fuse trips and cuts the circuit',
        technical: 'The breaker moves **CLOSED → OPEN** when the failure rate or slow-call rate crosses a threshold.',
      },
      {
        everyday: 'Waiting before flipping the switch back',
        technical: 'The **open duration** (`waitDurationInOpenState` in Resilience4j, `Timeout` in gobreaker).',
      },
      {
        everyday: 'Flipping it on to test, ready to trip again',
        technical: '**HALF_OPEN**: a few trial calls are allowed; success closes the breaker, failure re-opens it.',
      },
      { everyday: 'Redialling after a random pause', technical: '**Exponential backoff with jitter**: wait base x 2^attempt, randomised, before each retry.' },
      { everyday: 'Watertight rooms in a ship', technical: '**Bulkheads**: a separate thread pool or concurrency limit per dependency.' },
      { everyday: 'A candle when the power is off', technical: 'A **fallback**: cached value, default, or degraded feature instead of an error.' },
    ],
    terms: [
      { term: 'Failure rate', means: 'The share of recent calls that failed (errors, and timeouts if you count them), measured over a sliding window.' },
      { term: 'Slow-call rate', means: 'The share of recent calls that took longer than a threshold, even if they eventually succeeded.' },
      { term: 'Sliding window', means: 'The recent history the breaker looks at: the last N calls (count-based) or the last N seconds (time-based).' },
      { term: 'Fail fast', means: 'Returning an error immediately instead of waiting for a call that will probably fail.' },
      {
        term: 'Retry amplification',
        means: 'How many times more load a failing dependency receives because every layer retries; 3 attempts at each of 5 layers is 3^5 = 243x.',
      },
      { term: 'Retry budget', means: 'A cap on retries as a fraction of normal traffic (e.g. 10%), so retries can never multiply load during an outage.' },
      { term: 'Jitter', means: 'Randomness added to wait times so many clients do not retry at the same instant.' },
      { term: 'Bulkhead', means: 'A limit on how many concurrent calls one dependency may use, so its slowness cannot exhaust shared threads or connections.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One call through timeout, bulkhead, breaker and retry',
      alt: 'A request passes a retry wrapper, then the circuit breaker, then a bulkhead and a timeout before the remote call. The outcome is recorded in the breaker window. When the breaker is open the call fails fast to a fallback without touching the network.',
      art: `
 caller
   |  Retry( CircuitBreaker( Bulkhead( Timeout( call ))))
   v
 [Retry]   attempt 1..3, backoff+jitter, budget check
   v
 [Breaker] state? CLOSED -> pass | OPEN -> fail fast
   |                                  '--> [Fallback]
   v
 [Bulkhead] permits for "reviews" left? no -> reject
   v
 [Timeout 300 ms] ----> reviews service
   |  ok / error / slow
   v
 record outcome in sliding window (last 100 calls)
 failure rate >= 50% or slow rate >= threshold
   -> OPEN for 60 s -> HALF_OPEN (10 trial calls)
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Resilience4j keeps a ring of N outcomes for a count-based window, or N one-second buckets for a time-based window; each update is O(1) and only aggregates (failed, slow, total) are read. gobreaker keeps `Counts{Requests, TotalSuccesses, TotalFailures, ConsecutiveSuccesses, ConsecutiveFailures}` and resets them every `Interval`.',
      },
      {
        layer: 'Memory',
        detail:
          'Breakers are per process and per dependency (or per host), so a fleet of 500 instances holds 500 independent opinions. State is a few hundred bytes; the real memory cost is the bulkhead: each thread-pool permit is a thread stack, which is why semaphore or async bulkheads are common.',
      },
      {
        layer: 'CPU',
        detail:
          'An open breaker turns a call into a constant-time rejection, so CPU and threads go back to healthy work. Without it, a hung dependency holds threads until timeout: by Little’s law, 100 calls/s x 5 s = 500 threads waiting.',
      },
      {
        layer: 'Network',
        detail:
          'Timeouts must be nested: an inner call’s timeout x attempts must fit inside the caller’s deadline. Propagating the deadline (gRPC deadlines, a `x-request-deadline` style header) lets servers drop work that nobody will wait for.',
      },
      {
        layer: 'Control plane',
        detail:
          'Thresholds, timeouts and retry policies are configuration; meshes such as Envoy and Istio push them per cluster, with circuit breakers (connection/request/retry caps, default 1024 connections per cluster) and outlier detection (eject a host after consecutive 5xx) as separate knobs.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'The state machine: closed, open, half-open',
      intro:
        'Every breaker library implements the same small state machine. The states decide whether a call goes to the network, fails fast, or is used as a probe.',
      strategies: [
        {
          name: 'Closed state (normal traffic)',
          plain: 'Calls flow through normally while the breaker quietly counts how many fail or are slow.',
          how: [
            'Every call is executed and its outcome (success, failure, slow) is recorded in the sliding window.',
            'Only errors you classify as failures count: timeouts, connection errors, 5xx. A 404 or validation error usually does not.',
            'After at least `minimumNumberOfCalls`, the breaker compares the failure and slow-call rates with the thresholds.',
            'Crossing a threshold moves the breaker to OPEN.',
          ],
          diagram: {
            title: 'Closed: pass and count',
            alt: 'Calls pass through the closed breaker to the service. Each outcome is pushed into a window of the last 100 results. When half of them are failures the breaker trips to open.',
            art: `
 call --> [CLOSED] --> reviews svc
             |
             v  record outcome
 window (last 100): ok ok X ok X X ok ... X
 failures 50/100 >= 50% threshold ?
     no  -> stay CLOSED
     yes -> trip to OPEN
`,
          },
          pros: ['Zero added latency on the happy path; bookkeeping is O(1).', 'The minimum-calls rule avoids tripping on 2 failures out of 3 calls.'],
          cons: ['Must see enough failures to trip, so some damage happens first.', 'Mis-classified errors (client 4xx) can trip it for the wrong reason.'],
          useCases: ['Every synchronous call to another service, database or third-party API.'],
          avoidWhen: 'The call is local and in-process; there is no remote failure to isolate.',
        },
        {
          name: 'Open state (fail fast)',
          plain: 'The breaker refuses calls immediately for a cool-down period, without touching the network.',
          how: [
            'Calls get an immediate error (`CallNotPermittedException` in Resilience4j) or a fallback.',
            'A timer runs for the open duration (Resilience4j default `waitDurationInOpenState` 60 s; gobreaker `Timeout` defaults to 60 s).',
            'When the timer ends the breaker moves to HALF_OPEN, either on the next call or automatically if configured.',
          ],
          diagram: {
            title: 'Open: reject without calling',
            alt: 'While open, calls bounce off the breaker straight to a fallback. The dependency receives no traffic. After the open duration the breaker moves to half-open.',
            art: `
 call --> [OPEN] --X  reviews svc (gets a rest)
             |
             '--> fallback / error in < 1 ms
 timer: 60 s ......................> HALF_OPEN
 lab: 11,939 of 12,000 outage calls failed fast
`,
          },
          pros: ['Frees threads and connections instantly.', 'Gives the struggling dependency room to recover instead of hammering it.'],
          cons: ['Healthy requests are rejected too while open.', 'A long open duration delays recovery; a short one causes flapping.'],
          useCases: ['A dependency that is down or timing out, where waiting would exhaust your own resources.'],
          avoidWhen: 'There is no sensible fast error or fallback and the call is the whole request; consider queueing instead.',
        },
        {
          name: 'Half-open state (trial calls)',
          plain: 'After the cool-down, a few test calls are let through to see whether the dependency has recovered.',
          how: [
            'Allow a small number of permitted calls (Resilience4j default 10; gobreaker `MaxRequests`, 0 means 1).',
            'Other calls keep failing fast while the trial is in progress.',
            'If the trial calls succeed (below the failure threshold), go to CLOSED and reset the window.',
            'If they fail, go back to OPEN and restart the timer.',
          ],
          diagram: {
            title: 'Half-open: probe, then decide',
            alt: 'In half-open, three trial calls go to the dependency while other calls fail fast. All three succeed so the breaker closes. If any fail it reopens.',
            art: `
 [HALF_OPEN] permits 3 trial calls
    trial 1 --> svc  ok
    trial 2 --> svc  ok       others: fail fast
    trial 3 --> svc  ok
 all ok      -> CLOSED (window reset)
 any failure -> OPEN (timer restarts)
`,
          },
          pros: ['Automatic recovery without humans.', 'Probes are small, so a still-broken service is not flooded.'],
          cons: ['Too few trial calls give a noisy decision; too many add load.', 'A fleet of instances can probe in sync (see failures).'],
          useCases: ['Every breaker; tune the trial count to your traffic so one probe result is not the whole decision.'],
          avoidWhen: 'Calls are not idempotent and a trial could cause a harmful side effect; use a health-check probe instead.',
        },
        {
          name: 'Forced-open and disabled states (manual override)',
          plain: 'Operators can pin the breaker open (cut a dependency on purpose) or disable it (always allow).',
          how: [
            'Resilience4j adds `FORCED_OPEN`, `DISABLED` and `METRICS_ONLY` states that you set through code or an admin endpoint.',
            'Forced open sheds a dependency during an incident or planned maintenance.',
            'Metrics-only mode records rates without tripping, useful to tune thresholds before enforcing them.',
          ],
          diagram: {
            title: 'Manual states',
            alt: 'Besides the automatic states, operators can switch to forced open to block all calls, to disabled to allow all calls, or to metrics only to observe without tripping.',
            art: `
        automatic                manual
 CLOSED -> OPEN -> HALF_OPEN   FORCED_OPEN  (block all)
    ^________________|         DISABLED     (allow all)
                               METRICS_ONLY (count only)
 ops toggle via admin API / feature flag
`,
          },
          pros: ['A fast incident lever without a deploy.', 'Metrics-only mode makes rollout of new thresholds safe.'],
          cons: ['Someone must remember to switch it back.', 'Needs access control and audit; it can cut a whole feature.'],
          useCases: ['Shedding a non-critical dependency (recommendations) during a big sale or incident.'],
          avoidWhen: 'You have no runbook or alert for a forced state left on; it becomes a silent outage.',
        },
      ],
    },
    {
      name: 'Trip detection: when to open',
      intro:
        'The trip rule decides how quickly the breaker reacts and how often it trips by mistake. Pick the window type from your traffic shape, then set thresholds from measured error and latency rates.',
      strategies: [
        {
          name: 'Consecutive-failure count',
          plain: 'Open after N failures in a row; one success resets the count.',
          how: [
            'Keep a counter of consecutive failures; reset it on any success.',
            'Trip when it exceeds N. gobreaker’s default `ReadyToTrip` trips when consecutive failures are more than 5.',
            'Optionally also reset all counts every `Interval` in the closed state.',
          ],
          diagram: {
            title: 'N in a row',
            alt: 'A sequence of results with failures interrupted by a success resets the counter. Six failures in a row trip the breaker.',
            art: `
 results: X X ok X X X X X X
 count  : 1 2 0  1 2 3 4 5 6  -> 6 > 5: OPEN
 a 30% error rate with ok in between may never trip
`,
          },
          pros: ['Simplest rule; tiny state.', 'Reacts fast to a hard-down dependency.'],
          cons: [
            'Blind to partial failure: 30% errors interleaved with successes never trip it.',
            'Sensitive to traffic volume: N in a row means different things at 1 and 10,000 calls/s.',
          ],
          useCases: ['Low-volume calls or clients with a single upstream where down means fully down.'],
          avoidWhen: 'Failures are partial (one bad shard or host), or traffic is high; use a rate over a window.',
        },
        {
          name: 'Count-based sliding window',
          plain: 'Look at the last N calls and trip when the failure percentage crosses a threshold.',
          how: [
            'A ring buffer of the last N outcomes (Resilience4j default `slidingWindowSize` 100).',
            'Each new outcome overwrites the oldest and updates running totals.',
            'Trip when failure rate ≥ `failureRateThreshold` (default 50%) once `minimumNumberOfCalls` have been seen.',
          ],
          diagram: {
            title: 'Ring of the last N calls',
            alt: 'A ring buffer of ten slots holds the latest outcomes; a pointer moves around overwriting the oldest. The failure count is updated incrementally.',
            art: `
  ring (N = 10)   ->  newest overwrites oldest
  +--+--+--+--+--+--+--+--+--+--+
  |ok|X |ok|X |X |ok|X |X |ok|X |   failed = 6
  +--+--+--+--+--+--+--+--+--+--+   rate = 60%
           ^ next write             >= 50%: OPEN
`,
          },
          pros: ['Catches partial failure as a rate.', 'Memory is fixed and predictable.'],
          cons: [
            'At low traffic the last 100 calls may span minutes of stale history.',
            'At very high traffic 100 calls is a few milliseconds; noise can trip it.',
          ],
          useCases: ['Steady, moderate traffic where a call count is a good proxy for time.'],
          avoidWhen: 'Traffic is bursty or very low; a time-based window reflects "now" better.',
        },
        {
          name: 'Time-based sliding window (failure rate per N seconds)',
          plain: 'Look at the calls from the last N seconds and trip when the failure rate crosses a threshold.',
          how: [
            'Keep N buckets of one second each, holding counts of total, failed and slow calls.',
            'Each second the oldest bucket is evicted and its totals subtracted.',
            'Trip on failure rate or slow-call rate, again only above a minimum number of calls.',
          ],
          diagram: {
            title: 'Buckets per second',
            alt: 'Ten one-second buckets each hold total and failed counts. Totals across the buckets give a failure rate for the last ten seconds. The oldest bucket drops off every second.',
            art: `
 last 10 s:  t-9 t-8 ... t-1  t   (1 bucket per second)
 total    :  210 190 ... 205 198  sum 2010
 failed   :    4   3 ... 120 150  sum  702
 rate = 702 / 2010 = 35%   (< 50%, stay CLOSED)
 each second: drop oldest bucket, add new one
`,
          },
          pros: ['Reflects the recent time period regardless of traffic level.', 'Easy to explain in dashboards ("50% errors over 10 s").'],
          cons: ['Memory grows with the number of buckets, not calls; slightly more bookkeeping.', 'Low traffic still needs a minimum-calls guard.'],
          useCases: ['Bursty or diurnal traffic; most service-to-service breakers.'],
          avoidWhen: 'Traffic is so low that each window holds a handful of calls; consecutive count may be clearer.',
        },
        {
          name: 'Slow-call rate threshold',
          plain: 'Treat calls that are slower than a limit as bad, even if they eventually succeed.',
          how: [
            'Mark a call slow if it takes longer than `slowCallDurationThreshold` (Resilience4j default 60,000 ms, usually far too high).',
            'Trip when slow calls exceed `slowCallRateThreshold` (default 100%) of the window.',
            'Set the duration from the callee’s p99 and the caller’s deadline, not from defaults.',
          ],
          diagram: {
            title: 'Slow is the new down',
            alt: 'Calls succeed but take two seconds instead of fifty milliseconds. A failure-only breaker stays closed while threads pile up. A slow-call threshold of 500 milliseconds trips the breaker.',
            art: `
 reviews p50: 50 ms -> 2000 ms (still HTTP 200)
 failure rate : 0%   -> failure-only breaker CLOSED
 slow (>500ms): 90%  -> slow-call breaker   OPEN
 threads held : 100/s x 2 s = 200 busy at once
`,
          },
          pros: ['Catches brown-outs where nothing errors but everything waits.', 'Protects thread pools before timeouts start firing.'],
          cons: ['A badly chosen threshold trips on normal tail latency.', 'Defaults are permissive; you must tune it.'],
          useCases: ['Dependencies that degrade by slowing down: overloaded databases, GC-bound JVMs, saturated APIs.'],
          avoidWhen: 'Calls are legitimately long and variable (report generation); use a timeout and a queue instead.',
        },
        {
          name: 'Per-host outlier ejection (Envoy)',
          plain: 'Instead of opening for the whole service, remove only the bad hosts from the load balancer for a while.',
          how: [
            'Envoy tracks errors per upstream host: `consecutive_5xx`, `consecutive_gateway_failure`, or success rate compared with the cluster mean (`success_rate_stdev_factor`).',
            'An outlier host is ejected (marked unhealthy) for a base ejection time that grows with repeated ejections.',
            '`max_ejection_percent` caps how much of the cluster can be ejected, so a cluster-wide problem does not eject everything.',
          ],
          diagram: {
            title: 'Eject one host, keep the rest',
            alt: 'Of four hosts, one returns repeated 5xx errors and is ejected from the pool. Traffic is spread over the remaining three. A cap prevents more than a set percentage from being ejected.',
            art: `
 client sidecar (Envoy)
   |---> host A  ok
   |---> host B  ok
   |-x-> host C  5xx 5xx 5xx 5xx 5xx -> EJECTED 30 s
   '---> host D  ok
 max_ejection_percent caps how many can be out
`,
          },
          pros: ['Partial failures (one bad node) are removed without rejecting healthy capacity.', 'Configured once in the mesh for every client language.'],
          cons: ['Does not help when the whole service is slow.', 'Ejection shifts load to the remaining hosts; capacity must absorb it.'],
          useCases: ['Large replicated services behind a service mesh or smart client load balancer.'],
          avoidWhen: 'The upstream is one endpoint (a SaaS API); there are no hosts to choose between.',
        },
      ],
    },
    {
      name: 'Retries: from naive to budgeted',
      intro:
        'Retries hide short glitches, but each retry is extra load at exactly the moment a dependency is struggling. The progression below goes from the anti-pattern to the version large providers document.',
      strategies: [
        {
          name: 'Naive immediate retry (anti-pattern)',
          plain: 'On any error, call again at once, a fixed number of times, at every layer of the stack.',
          how: [
            '`for i in 1..3: try call()`, no wait between attempts.',
            'Each layer (edge, API, service, data access, driver) has its own loop.',
            'Load multiplies: 3 attempts at each of 5 layers is 3^5 = **243x** on the bottom dependency.',
          ],
          diagram: {
            title: 'Retries multiply per layer',
            alt: 'Five layers each retry three times. One user request becomes three calls at layer two, nine at layer three and up to 243 at the database.',
            art: `
 user 1 req
  edge     x3  ->    3
  api      x3  ->    9
  service  x3  ->   27
  dao      x3  ->   81
  driver   x3  ->  243 calls on a failing database
 lab: 1,000 clients retrying at once -> 4000 in 10 ms
`,
          },
          pros: ['Trivial to write.', 'Fixes truly random one-off packet loss.'],
          cons: [
            'Turns a small overload into a retry storm that keeps the dependency down.',
            'Retries non-retriable errors (400, auth) and non-idempotent writes.',
          ],
          useCases: ['Almost none in production; at most one immediate retry on a connection reset at a single layer.'],
          avoidWhen: 'Always prefer backoff, jitter, a budget and retrying at one layer only.',
        },
        {
          name: 'Exponential backoff',
          plain: 'Wait longer after each failure: base, 2x base, 4x base, up to a cap.',
          how: [
            'Sleep `min(cap, base * 2^attempt)` before each retry.',
            'Retry only retriable errors (timeouts, 429, 503, connection reset) and only idempotent operations.',
            'Stop after a maximum attempt count or when the caller’s deadline would be exceeded.',
          ],
          diagram: {
            title: 'Doubling waits',
            alt: 'Attempts happen at 0, 100, 300 and 700 milliseconds because the wait doubles each time. All clients that failed together retry together.',
            art: `
 attempt:  1      2        3              4
 time  :   0 ms   100 ms   300 ms         700 ms
 wait  :   -      100      200            400 (cap 3.2 s)
 1,000 clients failing at t=0 still arrive together:
   lab peak 1000 calls in one 10 ms slot
`,
          },
          pros: ['Gives the dependency time to recover.', 'Simple and supported in every SDK.'],
          cons: ['Without randomness, clients stay synchronised and retry in waves.', 'Long waits add tail latency for the user.'],
          useCases: ['A single client talking to one backend, e.g. a batch job.'],
          avoidWhen: 'Many clients fail at the same moment; add jitter.',
        },
        {
          name: 'Exponential backoff with jitter (full, equal, decorrelated)',
          plain: 'Randomise each wait so clients that failed together spread their retries out.',
          how: [
            '**Full jitter**: `sleep = random(0, min(cap, base * 2^n))`.',
            '**Equal jitter**: half fixed, half random: `t/2 + random(0, t/2)`.',
            '**Decorrelated jitter**: `sleep = min(cap, random(base, prev_sleep * 3))`.',
            'The AWS Architecture Blog compares the three; Amazon also adds jitter to timers and scheduled work, not only retries.',
          ],
          diagram: {
            title: 'Spread the wave',
            alt: 'Without jitter all retries land in the same time slot. With full jitter they spread across many slots, so the peak load is far lower.',
            art: `
 no jitter:   ||||||||        ||||||||        |||||||
 full jitter: | || |  ||| | || | |  || |  | || |  |
 lab (1,000 clients, 4 retries, 10 ms slots):
   exponential   peak 1000, 4 slots used
   full jitter   peak  158, 137 slots
   decorrelated  peak   65, 423 slots
`,
          },
          pros: ['Removes synchronised waves for almost no cost.', 'Works with any backoff curve.'],
          cons: [
            'Some retries happen sooner than plain backoff, some later; harder to reason about a single request.',
            'Still multiplies load during a long outage without a budget.',
          ],
          useCases: ['Any fleet of clients calling a shared service; AWS SDKs use jittered backoff.'],
          avoidWhen: 'Never avoid jitter once there is more than one client.',
        },
        {
          name: 'Retry budget (token bucket or retry ratio)',
          plain: 'Allow retries only while they are a small fraction of normal traffic, so an outage cannot multiply load.',
          how: [
            'Google SRE: allow at most 3 attempts per request, and per client retry only while retries are under 10% of requests.',
            'Token bucket: successes add tokens, retries spend them; gRPC `retryThrottling` pauses retries when tokens fall below half of `maxTokens`.',
            'The Amazon Builders’ Library notes AWS added a local token-bucket retry limit to the AWS SDK in 2016.',
            'Retry at one layer only; inner layers fail fast and pass the error up.',
          ],
          diagram: {
            title: 'Budget caps amplification',
            alt: 'A bucket gains tokens on success and loses them on retry. When the dependency is fully down, the bucket empties and retries stop, so load stays at about 1.1 times normal.',
            art: `
 success --> +0.1 token   retry --> -1 token
          +-----------+
          | tokens: 4 |  < half full -> no more retries
          +-----------+
 lab: dependency 100% down, 10% budget -> 1.10x load
      vs 5 layers x 3 attempts       -> 243x load
`,
          },
          pros: ['Bounds worst-case load to roughly 1 + ratio.', 'Still retries transient errors normally.'],
          cons: ['During a real outage almost every request fails without a retry.', 'Needs per-client state and tuning.'],
          useCases: ['Every client of a shared backend at scale; Envoy also recommends retry budgets in its circuit-breaking docs.'],
          avoidWhen: 'A single offline job where unbounded retry with long backoff is acceptable.',
        },
        {
          name: 'Hedged requests',
          plain: 'If a request is slower than usual, send a second copy to another replica and use whichever answers first.',
          how: [
            'Send the first request; if no reply after a delay (often near the p95 latency), send a hedge to another backend.',
            'Take the first successful response and cancel the rest.',
            'gRPC supports a `hedgingPolicy` with `maxAttempts` (capped at 5) and `hedgingDelay`.',
            'Only for idempotent reads; throttle hedges like retries.',
          ],
          diagram: {
            title: 'Race a second copy',
            alt: 'The first request to replica A is slow. After the hedging delay a copy goes to replica B, which answers first. The request to A is cancelled.',
            art: `
 t=0    req --> replica A ............ (slow, GC pause)
 t=p95  req --> replica B --> reply at t=p95+20 ms
        use B, cancel A
 extra load ~ share of requests slower than the delay
`,
          },
          pros: ['Cuts tail latency caused by one slow replica.', 'Small extra load if the delay is set at a high percentile.'],
          cons: ['Doubles load if the whole service is slow; must be throttled.', 'Unsafe for non-idempotent writes.'],
          useCases: ['Latency-critical fan-out reads: search leaves, key-value gets, feature stores.'],
          avoidWhen: 'The service is overloaded overall; hedging adds fuel.',
        },
      ],
    },
    {
      name: 'Companions: timeouts, bulkheads, fallbacks, adaptive limits',
      intro:
        'A breaker only works if calls end in bounded time, cannot steal all shared resources, and have something sensible to return. These patterns are almost always deployed together.',
      strategies: [
        {
          name: 'Timeouts and deadline propagation',
          plain: 'Give every remote call a time limit, and pass the remaining time down so inner calls stop when nobody is waiting.',
          how: [
            'Set connect and request timeouts on every client; library defaults are often infinite or very long.',
            'Amazon’s guidance: choose an acceptable false-timeout rate (e.g. 0.1%) and set the timeout at the matching latency percentile (p99.9).',
            'Propagate a deadline (gRPC deadlines or a header) so each hop uses `remaining - margin`.',
            'Inner timeout x attempts must be smaller than the outer timeout.',
          ],
          diagram: {
            title: 'Nested deadlines',
            alt: 'The edge has a one second deadline. The API gets 900 milliseconds, the service 700 and the database call 300. Each inner budget fits inside the outer one.',
            art: `
 edge   deadline 1000 ms
  api      remaining  900 ms
   service    remaining  700 ms
    db call      timeout 300 ms x 2 attempts = 600
 inner total (600) < outer remaining (700): ok
`,
          },
          pros: ['Bounds how long threads and connections are held.', 'Makes breakers see slow failures as failures.'],
          cons: ['Too tight causes false timeouts and retries; too loose holds resources.', 'A timed-out call may still have completed (unknown outcome).'],
          useCases: ['Every network call, without exception.'],
          avoidWhen: 'Never omit timeouts; at most use a long one for streaming or long polls.',
        },
        {
          name: 'Bulkhead (thread pool or semaphore)',
          plain: 'Give each dependency its own limited pool of threads or permits so one slow dependency cannot use them all.',
          how: [
            'Semaphore bulkhead: at most N concurrent calls (Resilience4j `maxConcurrentCalls`, default 25); extra calls wait up to `maxWaitDuration` (default 0) or are rejected.',
            'Thread-pool bulkhead: a fixed pool plus a bounded queue per dependency.',
            'Size with Little’s law: permits ≈ calls/s x p99 latency, plus headroom.',
          ],
          diagram: {
            title: 'Separate compartments',
            alt: 'A web server with 200 threads is split so reviews can use at most 40. When reviews slows down, only its 40 threads block and checkout still has 160 threads.',
            art: `
 200 worker threads
 +-------------+--------------------------------+
 | reviews: 40 | checkout + search + cart: 160  |
 | (all stuck) | still serving                  |
 +-------------+--------------------------------+
 shared pool: reviews wants 100/s x 5 s = 500
              -> takes all 200, checkout gets 0
`,
          },
          pros: ['Contains a slow dependency to its own compartment.', 'Rejections are immediate and visible.'],
          cons: ['Fixed caps can waste capacity or be too small at peak.', 'Thread pools cost memory and context switches.'],
          useCases: ['Pages that aggregate several dependencies of mixed importance.'],
          avoidWhen: 'A single dependency serves the whole request; the bulkhead adds nothing a timeout does not.',
        },
        {
          name: 'Fallback (cache, default, degrade)',
          plain: 'When a call fails or the breaker is open, return something useful instead of an error.',
          how: [
            'Options: last known good value from a cache, a static default, an empty section, or a queued "we will do it later".',
            'Keep the fallback simple and local; a fallback that calls another remote service can fail too.',
            'Mark the response as degraded in metrics and, if needed, in the UI.',
          ],
          diagram: {
            title: 'Graceful degradation',
            alt: 'The product page calls reviews. If the breaker is open, the page shows cached reviews or hides the section, and checkout keeps working.',
            art: `
 product page
   |-- price    (critical)  -> must succeed
   |-- reviews  breaker OPEN
   |      '-> fallback: cached top 3, or hide section
   '-- recs     breaker OPEN -> show "bestsellers"
 page still renders; buy button still works
`,
          },
          pros: ['Users see a working page instead of an error.', 'Hides non-critical failures entirely.'],
          cons: [
            'Rarely exercised code paths fail when you need them; Amazon reports it usually prefers making the primary path more reliable.',
            'Stale or default data can be wrong in harmful ways (prices, permissions).',
          ],
          useCases: ['Non-critical page sections: reviews, recommendations, avatars.'],
          avoidWhen: 'The data is security- or money-critical; failing clearly is safer than guessing.',
        },
        {
          name: 'Adaptive concurrency limit',
          plain: 'Measure latency continuously and automatically shrink or grow how many requests are allowed in flight.',
          how: [
            'Inspired by TCP congestion control: increase the limit while latency is stable, cut it when latency rises.',
            'Little’s law: limit ≈ average RPS x average latency.',
            'Netflix’s `concurrency-limits` library implements this; Hystrix’s README says Netflix moved toward adaptive implementations like it.',
            'Excess requests are rejected fast (load shedding), like an open breaker but continuous.',
          ],
          diagram: {
            title: 'Limit follows latency',
            alt: 'When latency rises the allowed in-flight limit drops from 100 to 40, so the server is not overloaded. When latency recovers the limit climbs back.',
            art: `
 latency : 20ms 20ms 80ms 150ms 60ms 20ms 20ms
 limit   : 100  104  70   40    45   60   80
            grow     cut  cut   grow slowly
 over limit -> reject fast (HTTP 503 / 429)
`,
          },
          pros: ['No hand-tuned static thresholds.', 'Reacts to brown-outs before errors appear.'],
          cons: ['Harder to reason about and test.', 'Noisy latency can cause oscillation.'],
          useCases: ['Large fleets with changing traffic where static bulkhead sizes go stale.'],
          avoidWhen: 'Small systems with steady load; a fixed bulkhead is easier to understand.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Synchronized half-open probes across a fleet',
      plain: 'Hundreds of caller instances opened at the same moment, so their open timers all expire together and every one sends its trial calls at once.',
      symptom:
        'The recovering dependency gets a spike exactly one open-duration after the outage started, fails again, and every breaker re-opens; recovery happens in waves.',
      detect: 'Dependency request graphs show spikes at fixed intervals (60 s, 120 s...); breaker state-transition events cluster across instances.',
      prevent: 'Add random jitter to the open duration per instance, keep trial counts small, and pair breakers with a retry budget.',
      fix: 'Temporarily force the breaker open fleet-wide, then release instances gradually (canary) once the dependency is healthy.',
      diagram: {
        title: 'Everyone probes at t+5 s',
        alt: 'Five hundred instances open at the same time. Without jitter they all send ten trial calls in the same 100 millisecond slot. With two seconds of jitter the peak is much lower.',
        art: `
 t=0    500 instances: CLOSED -> OPEN (same outage)
 t=5 s  all timers expire together
        500 x 10 trial calls -> 5000 in 100 ms -> fails
 with 0-2 s jitter on the timer:
        peak 370 trial calls per 100 ms (lab)
`,
      },
    },
    {
      name: 'Breaker scope too coarse (endpoint or tenant)',
      plain: 'One breaker guards a whole service, but only one endpoint, shard or tenant is failing, so healthy traffic is cut too.',
      symptom: 'A slow `/search/export` endpoint opens the breaker and `/search` (fine) starts failing fast; or one large tenant’s errors block every tenant.',
      detect: 'Break down error rate by endpoint and tenant while the breaker is open; most requests rejected belonged to healthy paths.',
      prevent: 'Key breakers by `(dependency, operation)` and, for multi-tenant backends, by tenant or shard; keep the number of breakers bounded.',
      fix: 'Split the breaker and replay the threshold tuning with metrics-only mode before enforcing it.',
    },
    {
      name: 'Fallback serves dangerously stale data',
      plain: 'The fallback returns cached data that is now wrong in a way that matters: an old price, a revoked permission, an outdated balance.',
      symptom: 'Users buy at yesterday’s price, or a removed user still gets access while the auth service breaker is open.',
      detect: 'Tag responses with `degraded=true` and data age; alert on degraded responses for critical data types.',
      prevent: 'Classify data: allow fallback only for non-critical data and cap the age of cached fallback values; fail closed for auth and money.',
      fix: 'Reconcile affected orders or sessions, then remove the fallback for that data type.',
    },
    {
      name: 'Per-instance breakers learn slowly at scale',
      plain: 'Traffic is spread over many caller instances, so each one sees too few calls to reach the minimum number of calls and decide.',
      symptom: 'The dependency is clearly failing on fleet-wide dashboards, yet few breakers open because each instance has seen only a handful of calls.',
      detect: 'Compare per-instance call rate with `minimumNumberOfCalls` and window size; count instances whose window never fills.',
      prevent:
        'Use a time-based window and a minimum that fits per-instance traffic, or move detection to the mesh/proxy (outlier detection, adaptive limits).',
      fix: 'Lower the minimum carefully, or force the breaker open fleet-wide from a control plane during the incident.',
    },
    {
      name: 'Wrong decorator order between retry and breaker',
      plain: 'Retry runs inside the breaker, or the timeout wraps the retries, so the breaker sees one call where there were three, or the retries never stop.',
      symptom: 'The breaker trips late (only the final failure is counted) or retries keep firing while it is open; total latency exceeds the deadline.',
      detect: 'Trace a single request: count network attempts per breaker-recorded call; check whether retries continue during OPEN.',
      prevent:
        'Follow the documented order, e.g. Resilience4j `Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(fn)))))`, and do not retry `CallNotPermittedException`.',
      fix: 'Reorder decorators and add a test that asserts attempts and breaker counts for a forced failure.',
    },
    {
      name: 'Bulkhead sized for average, not peak',
      plain: 'Permits were sized from average latency, so a normal latency spike fills the bulkhead and healthy calls are rejected.',
      symptom: 'Bursts of `BulkheadFullException` (or 503s) during peaks while the dependency itself is healthy.',
      detect: 'Track bulkhead utilisation and rejections against dependency p99 latency; rejections with low error rate point to undersizing.',
      prevent: 'Size permits from peak calls/s x p99 latency with headroom, and revisit when traffic changes, or use an adaptive limit.',
      fix: 'Raise the cap within the process’s total thread or connection budget; shorten timeouts if p99 is inflated by hung calls.',
    },
  ],
  matrix: {
    caption: 'Breaker trip rules, retry strategies and companion patterns compared (relative, typical service-to-service calls).',
    rows: [
      {
        strategy: 'Consecutive count',
        latency: 'None added',
        consistency: 'Misses partial failure',
        complexity: 'Very low',
        cost: 'Tiny state',
        bestFor: 'Low-volume, all-or-nothing upstreams',
      },
      {
        strategy: 'Count-based window',
        latency: 'None added',
        consistency: 'Rate over last N calls',
        complexity: 'Low',
        cost: 'Ring of N',
        bestFor: 'Steady moderate traffic',
      },
      {
        strategy: 'Time-based window',
        latency: 'None added',
        consistency: 'Rate over last N seconds',
        complexity: 'Low',
        cost: 'N buckets',
        bestFor: 'Bursty or diurnal traffic',
      },
      {
        strategy: 'Slow-call threshold',
        latency: 'Trips before timeouts pile up',
        consistency: 'Catches brown-outs',
        complexity: 'Low (tuning)',
        cost: 'None',
        bestFor: 'Dependencies that slow down',
      },
      {
        strategy: 'Outlier ejection',
        latency: 'Bad host removed',
        consistency: 'Per host, not per service',
        complexity: 'Medium (mesh)',
        cost: 'Sidecar',
        bestFor: 'Large replicated services',
      },
      {
        strategy: 'Naive retry',
        latency: 'Fast, then storms',
        consistency: 'Duplicates writes',
        complexity: 'Very low',
        cost: 'Up to 243x load',
        bestFor: 'Nothing in production',
      },
      {
        strategy: 'Backoff + jitter',
        latency: 'Adds wait per retry',
        consistency: 'Needs idempotency',
        complexity: 'Low',
        cost: 'Some extra load',
        bestFor: 'Any fleet of clients',
      },
      {
        strategy: 'Retry budget',
        latency: 'No wait added',
        consistency: 'Needs idempotency',
        complexity: 'Medium',
        cost: 'Load capped near 1.1x',
        bestFor: 'Shared backends at scale',
      },
      {
        strategy: 'Hedged requests',
        latency: 'Cuts p99',
        consistency: 'Idempotent reads only',
        complexity: 'Medium',
        cost: 'A few % extra load',
        bestFor: 'Fan-out reads',
      },
      {
        strategy: 'Timeout + deadline',
        latency: 'Bounds worst case',
        consistency: 'Unknown outcome on expiry',
        complexity: 'Low',
        cost: 'None',
        bestFor: 'Every remote call',
      },
      {
        strategy: 'Bulkhead',
        latency: 'Rejects when full',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Threads or permits',
        bestFor: 'Mixed-criticality pages',
      },
      {
        strategy: 'Fallback',
        latency: 'Fast degraded answer',
        consistency: 'Possibly stale',
        complexity: 'Medium (testing)',
        cost: 'Cache',
        bestFor: 'Non-critical sections',
      },
      { strategy: 'Adaptive limit', latency: 'Sheds early', consistency: 'n/a', complexity: 'High', cost: 'Library', bestFor: 'Large changing fleets' },
    ],
  },
  cap: {
    applies: false,
    why: 'A circuit breaker does not replicate data, so CAP and PACELC do not describe it directly. The related trade-off is in the fallback: serving cached or default data keeps the feature available at the cost of freshness, which is a product decision per data type (fine for reviews, wrong for permissions or balances).',
  },
  tools: [
    {
      name: 'Resilience4j',
      type: 'Library',
      pickWhen: 'JVM services: circuit breaker, retry, bulkhead, rate limiter and time limiter as composable decorators with Micrometer metrics.',
      avoidWhen: 'You already run a service mesh and want the policy outside application code.',
    },
    {
      name: 'Envoy / Istio',
      type: 'Open source',
      pickWhen: 'Polyglot fleets: connection and request caps, retry budgets and outlier detection per cluster, configured centrally.',
      avoidWhen: 'You need per-business-operation fallbacks; the proxy cannot render a cached page section.',
    },
    {
      name: 'Polly (.NET)',
      type: 'Library',
      pickWhen: '.NET services wanting retry, circuit breaker, timeout and hedging strategies in one resilience pipeline.',
      avoidWhen: 'Non-.NET stacks.',
    },
    {
      name: 'gobreaker',
      type: 'Library',
      pickWhen: 'Go services needing a small breaker with custom `ReadyToTrip` and half-open `MaxRequests`.',
      avoidWhen: 'You also want retry and bulkhead in one package; combine with other libraries.',
    },
    {
      name: 'AWS SDK retry modes',
      type: 'Library',
      pickWhen: 'Calling AWS: standard mode gives exponential backoff with full jitter plus a token-bucket retry quota.',
      avoidWhen: 'You add your own retry loop on top; that re-creates amplification.',
    },
    {
      name: 'gRPC retry and hedging policy',
      type: 'Protocol',
      pickWhen: 'gRPC services: per-method `retryPolicy` or `hedgingPolicy` with `retryThrottling` in service config.',
      avoidWhen: 'Non-idempotent methods; keep retries off for them.',
    },
    {
      name: 'Netflix concurrency-limits',
      type: 'Library',
      pickWhen: 'Adaptive server- or client-side concurrency limits instead of fixed bulkhead sizes.',
      avoidWhen: 'Small services where a fixed limit is easier to reason about.',
    },
    {
      name: 'Netflix Hystrix',
      type: 'Library',
      pickWhen: 'Only to maintain existing code; it is in maintenance mode.',
      avoidWhen: 'New projects; Netflix points to resilience4j.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Created **Hystrix**, the library that popularised circuit breakers and thread-pool bulkheads. Its README now says Hystrix is in maintenance mode (1.5.18), that Netflix shifted toward **adaptive** implementations such as adaptive concurrency limits, and that it recommends resilience4j for new projects.',
      source: { title: 'Netflix Hystrix README', url: 'https://github.com/Netflix/Hystrix' },
    },
    {
      company: 'Amazon',
      what: 'The Builders’ Library describes how retries amplify load (3 retries at each of 5 layers is **243x** on the database), why Amazon limits retries with a local **token bucket** (added to the AWS SDK in 2016), how it uses **jitter** for retries and other periodic work, and how it picks timeouts from an acceptable false-timeout rate.',
      source: {
        title: 'Amazon Builders’ Library: Timeouts, retries and backoff with jitter',
        url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
      },
    },
    {
      company: 'Google',
      what: 'The SRE book describes a **per-request** retry limit of three attempts plus a **per-client** retry budget that retries only while retries are below 10% of requests, reducing worst-case growth from just under 3x to about **1.1x**.',
      source: { title: 'Google SRE book: Handling overload', url: 'https://sre.google/sre-book/handling-overload/' },
    },
  ],
  lab: {
    title: 'Breakers, retries and bulkheads under a simulated outage',
    goal: 'Measure retry amplification, the effect of jitter and retry budgets, what an open breaker saves during a 60-second outage, why bulkheads matter, and why open timers need jitter. A simplified simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'breaker_lab.py',
      code: `# Circuit breaker, retries and bulkheads, simulated (a toy model, not a benchmark).
import random

print("1) Retry amplification when the database is failing (5-deep stack)")
for layers, attempts in [(1, 3), (3, 3), (5, 3)]:
    print("%d layers x %d attempts : %4dx load on the database" % (layers, attempts, attempts ** layers))
def budget_load(p_fail, ratio):
    rnd = random.Random(1)
    reqs = 100000
    tries = 0
    retries = 0
    for _ in range(reqs):
        tries += 1
        if rnd.random() < p_fail and retries < ratio * reqs:
            retries += 1
            tries += 1
    return tries / reqs
print("retry budget 10%%, dependency 100%% failing: %.2fx load" % budget_load(1.0, 0.10))
print("retry budget 10%%, dependency  5%% failing: %.2fx load" % budget_load(0.05, 0.10))

print()
print("2) 1,000 clients fail at t=0 and retry 4 times (base 100 ms): busiest 10 ms slot")
def peak(kind):
    rnd = random.Random(2)
    slots = {}
    for _ in range(1000):
        t = 0.0
        sleep = 0.1
        for attempt in range(4):
            cap = 0.1 * 2 ** attempt
            if kind == "immediate":
                d = 0.0
            elif kind == "exponential":
                d = cap
            elif kind == "full jitter":
                d = rnd.uniform(0, cap)
            else:  # decorrelated jitter
                sleep = min(3.2, rnd.uniform(0.1, sleep * 3))
                d = sleep
            t += d
            s = int(t * 100 + 1e-9)
            slots[s] = slots.get(s, 0) + 1
    return max(slots.values()), len(slots)
for k in ["immediate", "exponential", "full jitter", "decorrelated"]:
    p, used = peak(k)
    print("%-12s: peak %4d calls in one slot, load spread over %3d slots" % (k, p, used))

print()
print("3) Dependency down from t=60s to t=120s, caller sends 200 calls/s")
def timeline(breaker):
    state = "CLOSED"
    window = []
    opened_at = 0
    trial_ok = 0
    sent_during_outage = 0
    fast_fail = 0
    waited_s = 0.0
    reclosed = None
    for t in range(0, 180):
        down = 60 <= t < 120
        if breaker and state == "OPEN" and t - opened_at >= 5:
            state = "HALF_OPEN"
            trial_ok = 0
        for _ in range(200):
            if breaker and state == "OPEN":
                fast_fail += 1
                continue
            if breaker and state == "HALF_OPEN" and trial_ok >= 3:
                fast_fail += 1
                continue
            if down:
                sent_during_outage += 1
                waited_s += 2.0  # every failed call waits for the 2 s timeout
            ok = not down
            if breaker and state == "HALF_OPEN":
                if ok:
                    trial_ok += 1
                    if trial_ok >= 3:
                        state = "CLOSED"
                        window = []
                        reclosed = t
                else:
                    state = "OPEN"
                    opened_at = t
                continue
            window.append(ok)
            window = window[-100:]
            if breaker and len(window) >= 100 and window.count(False) >= 50:
                state = "OPEN"
                opened_at = t
    return sent_during_outage, fast_fail, waited_s, reclosed
for name, b in [("no breaker  ", False), ("with breaker", True)]:
    sent, ff, w, rc = timeline(b)
    print("%s: calls into the outage %5d, failed fast %5d, thread-seconds stuck %7.0f, closed again at %s" % (name, sent, ff, w, "t=%ds" % rc if rc else "n/a"))

print()
print("4) Bulkhead: 200 threads, reviews slows to 5 s at 100 calls/s")
need = 100 * 5.0  # Little's law: in-flight = rate x latency
print("threads reviews wants (100/s x 5 s) : %d" % need)
print("shared pool : reviews takes %d of 200, checkout gets %d" % (min(need, 200), 200 - min(need, 200)))
print("bulkhead 40 : reviews takes 40 of 200, checkout gets 160")

print()
print("5) 500 caller instances move to HALF_OPEN after the same 5 s open timer")
for jitter in [0.0, 2.0]:
    rnd = random.Random(4)
    slots = {}
    for _ in range(500):
        t = 5.0 + rnd.uniform(0, jitter)
        s = int(t * 10)
        slots[s] = slots.get(s, 0) + 10  # 10 permitted trial calls each
    print("open-timer jitter %.0f s: peak %4d trial calls in one 100 ms slot" % (jitter, max(slots.values())))
print("done")`,
    },
    run: 'python3 breaker_lab.py',
    expect: [
      '5 layers x 3 attempts :  243x load on the database',
      'retry budget 10%, dependency 100% failing: 1.10x load',
      'immediate   : peak 4000 calls in one slot',
      'decorrelated: peak   65 calls in one slot',
      'with breaker: calls into the outage    61, failed fast 11939',
      'shared pool : reviews takes 200 of 200, checkout gets 0',
      'open-timer jitter 0 s: peak 5000 trial calls',
      'done',
    ],
    sample: `1) Retry amplification when the database is failing (5-deep stack)
1 layers x 3 attempts :    3x load on the database
3 layers x 3 attempts :   27x load on the database
5 layers x 3 attempts :  243x load on the database
retry budget 10%, dependency 100% failing: 1.10x load
retry budget 10%, dependency  5% failing: 1.05x load

2) 1,000 clients fail at t=0 and retry 4 times (base 100 ms): busiest 10 ms slot
immediate   : peak 4000 calls in one slot, load spread over   1 slots
exponential : peak 1000 calls in one slot, load spread over   4 slots
full jitter : peak  158 calls in one slot, load spread over 137 slots
decorrelated: peak   65 calls in one slot, load spread over 423 slots

3) Dependency down from t=60s to t=120s, caller sends 200 calls/s
no breaker  : calls into the outage 12000, failed fast     0, thread-seconds stuck   24000, closed again at n/a
with breaker: calls into the outage    61, failed fast 11939, thread-seconds stuck     122, closed again at t=120s

4) Bulkhead: 200 threads, reviews slows to 5 s at 100 calls/s
threads reviews wants (100/s x 5 s) : 500
shared pool : reviews takes 200 of 200, checkout gets 0
bulkhead 40 : reviews takes 40 of 200, checkout gets 160

5) 500 caller instances move to HALF_OPEN after the same 5 s open timer
open-timer jitter 0 s: peak 5000 trial calls in one 100 ms slot
open-timer jitter 2 s: peak  370 trial calls in one 100 ms slot
done`,
    observe: [
      'Three attempts at every one of five layers multiplies load on the bottom dependency by **243**; a 10% retry budget keeps it near **1.1x** even when every call fails.',
      'Plain exponential backoff spreads retries in time but 1,000 clients still land in the same 10 ms slot; full jitter cuts the peak to 158 and decorrelated jitter to 65.',
      'Without a breaker, all 12,000 calls during the outage wait for the 2 s timeout (**24,000 thread-seconds**). With a breaker only 61 calls touch the dead service and the rest fail fast.',
      'The breaker re-closes at t=120 s, the first probe after the dependency recovers, because half-open trial calls succeed.',
      'A slow dependency wants 500 threads by Little’s law; in a shared 200-thread pool it starves checkout completely, while a 40-permit bulkhead leaves 160 for checkout.',
      'Five hundred instances probing together send 5,000 trial calls in one 100 ms slot; 2 s of jitter on the open timer drops that to 370.',
    ],
    tryNext: [
      'In `timeline()`, change the trip rule to `window.count(False) >= 20` and see how quickly the breaker opens.',
      'Change the open duration from 5 to 30 seconds; how many calls fail fast after the dependency has already recovered?',
      'In `budget_load()`, try `ratio = 0.5` and `p_fail = 0.3` to see when a budget starts to bind.',
      'Add a `"equal jitter"` branch (`cap / 2 + uniform(0, cap / 2)`) to `peak()` and compare its peak.',
    ],
  },
  math: {
    question:
      'Checkout runs 20 instances and calls Payments at 2,000 requests/s at peak. Payments p99 latency is 200 ms; the client timeout is 300 ms with up to 2 retries (3 attempts). Size the Payments bulkhead per instance, the permits a hung Payments would demand, and the load on Payments during an outage with naive retries, with a 10% retry budget, and with breakers open.',
    assumptions: [
      'Traffic is spread evenly across the 20 instances.',
      'Bulkhead permits = calls/s x p99 latency (Little’s law) with 2x headroom (assumption).',
      'During an outage every attempt runs to the 300 ms timeout.',
      'Open breakers allow 10 trial calls per instance every 60 s (Resilience4j-style defaults).',
    ],
    steps: [
      { say: 'Calls per second per instance', expr: '2000 / 20', value: 100, unit: 'calls/s' },
      { say: 'Concurrent calls at p99 latency', expr: 's1 * 0.2', value: 20, unit: 'in flight' },
      { say: 'Bulkhead size with 2x headroom', expr: 's2 * 2', value: 40, unit: 'permits' },
      { say: 'Permits wanted if Payments hangs: 3 attempts x 0.3 s each', expr: 's1 * 3 * 0.3', value: 90, unit: 'permits' },
      { say: 'Load on Payments in an outage with naive retries', expr: '2000 * 3', value: 6000, unit: 'req/s' },
      { say: 'Load with a 10% retry budget', expr: '2000 * 1.1', value: 2200, unit: 'req/s' },
      { say: 'Load once all breakers are open (20 x 10 trials per 60 s)', expr: '20 * 10 / 60', value: 3.33, unit: 'req/s' },
    ],
    answer:
      'Give Payments a bulkhead of about **40 permits per instance**. A hung Payments would want **90**, so the bulkhead rejects the excess instead of starving other work. During an outage naive retries send **6,000 req/s** (3x), a retry budget about **2,200 req/s**, and open breakers about **3 req/s** of probes.',
    sanity:
      'Retries alone still triple load on a dead dependency; the budget and the breaker are what make the numbers safe. 40 permits per instance is 800 fleet-wide, which Payments must be able to serve at p99, otherwise the bulkhead is larger than the callee’s real capacity.',
  },
  practice: [
    {
      q: 'Reviews has slowed from 50 ms to 3 s but returns HTTP 200. Your breaker counts only errors. What should you add?',
      options: ['A longer timeout', 'A slow-call rate threshold (and a timeout)', 'More retries', 'A bigger thread pool'],
      answer: 1,
      why: 'No errors means a failure-rate rule stays closed. A slow-call threshold trips on latency, and a timeout makes hung calls count.',
    },
    {
      q: 'Five layers each retry 3 times. The database is overloaded. What is the most effective fix?',
      options: [
        'Add jitter at every layer',
        'Retry only at one layer, with a retry budget, and fail fast elsewhere',
        'Increase timeouts',
        'Add a cache in front of the database',
      ],
      answer: 1,
      why: 'Jitter spreads retries but the 243x multiplier remains. Retrying at one layer with a budget caps amplification.',
    },
    {
      q: 'One of 40 replicas of a service returns 5xx; the rest are fine. Which mechanism fits best?',
      options: ['Open the service-wide breaker', 'Forced-open state', 'Per-host outlier ejection', 'Hedging all requests'],
      answer: 2,
      why: 'Outlier detection removes the one bad host while keeping the 39 healthy ones in rotation.',
    },
    {
      q: 'The auth service breaker is open. What is the safest fallback for "can this user delete the project"?',
      options: [
        'Use the cached permission from last week',
        'Allow the action and log it',
        'Fail closed: deny and show a retry message',
        'Ask a different replica without a breaker',
      ],
      answer: 2,
      why: 'For security decisions, stale or default data is dangerous; failing closed is the safe degraded mode.',
    },
    {
      q: 'In Resilience4j, which wrapping order matches the documented default aspect order?',
      options: [
        'Bulkhead(Retry(CircuitBreaker(fn)))',
        'CircuitBreaker(Retry(fn))',
        'TimeLimiter(Retry(Bulkhead(fn)))',
        'Retry(CircuitBreaker(RateLimiter(TimeLimiter(Bulkhead(fn)))))',
      ],
      answer: 3,
      why: 'Retry is outermost so each attempt passes the breaker and is counted; the bulkhead is innermost around the call.',
    },
  ],
  rapidFire: [
    {
      q: 'Three states of a circuit breaker?',
      a: 'CLOSED (calls pass, outcomes counted), OPEN (fail fast for a cool-down), HALF_OPEN (a few trial calls decide whether to close or re-open).',
    },
    {
      q: 'Count-based or time-based window?',
      a: 'Count-based looks at the last N calls and suits steady traffic; time-based looks at the last N seconds and suits bursty or low traffic. Both need a minimum number of calls.',
    },
    {
      q: 'Why add jitter to backoff?',
      a: 'Clients that failed together otherwise retry together in waves; randomising each wait spreads the load so the dependency can recover.',
    },
    {
      q: 'What is a retry budget?',
      a: 'A cap on retries as a share of requests (e.g. 10%, or a token bucket), so even a total outage only adds about 10% load instead of multiplying it.',
    },
    {
      q: 'Breaker vs bulkhead?',
      a: 'A breaker stops calling a failing dependency; a bulkhead limits how many resources a dependency can hold so a slow one cannot starve others. Use both.',
    },
  ],
  scenarios: [
    {
      prompt:
        'A product page calls price, inventory, reviews and recommendations. Last week reviews slowed down and the whole page timed out. Make the page resilient.',
      level: 'SDE-2',
      clarify: [
        'Which sections are critical to buying (price, inventory) and which are optional (reviews, recs)?',
        'Page latency target and current p99 of each dependency?',
        'Is stale data acceptable for each section, and for how long?',
      ],
      estimate: [
        'Assume 3,000 page views/s over 30 instances: 100 calls/s per dependency per instance.',
        'Reviews at p99 150 ms needs about 15 concurrent calls per instance; a 30-permit bulkhead gives 2x headroom.',
      ],
      design: [
        'Call the four dependencies in parallel with per-call timeouts inside a page deadline (e.g. 800 ms).',
        'Per-dependency time-based breaker (failure and slow-call rate) plus a semaphore bulkhead.',
        'Fallbacks: cached reviews (age-capped) or hide the section; bestsellers for recs; no fallback for price, show an error instead.',
        'At most one retry with jittered backoff, only for idempotent reads, under a retry budget.',
      ],
      failures: [
        'Reviews hangs: timeout ends calls at 300 ms, bulkhead caps threads at 30, breaker opens and the page renders without reviews.',
        'Price service down: page shows a clear error rather than a stale price.',
      ],
      tradeoffs: [
        'Hiding sections reduces engagement briefly but keeps checkout available.',
        'Tighter timeouts cause some false timeouts; pick them from the dependency’s p99.9.',
      ],
      diagram: {
        title: 'Parallel calls, each guarded',
        alt: 'The page calls price, inventory, reviews and recommendations in parallel. Each call has a timeout, a bulkhead and a breaker. Reviews and recommendations have fallbacks, price and inventory do not.',
        art: `
 page (deadline 800 ms)
   |-- price     [T 300][BH][CB] -> no fallback
   |-- inventory [T 300][BH][CB] -> no fallback
   |-- reviews   [T 300][BH][CB] -> cached / hide
   '-- recs      [T 300][BH][CB] -> bestsellers
 T = timeout, BH = bulkhead, CB = circuit breaker
`,
      },
      signal:
        'Separates critical from optional data, bounds every call in time and resources, and chooses fallbacks per data type instead of one global policy.',
    },
    {
      prompt:
        'After a 2-minute database failover, a 300-service platform stayed degraded for an hour because retries kept the database overloaded. Design a platform-wide retry and breaker policy so this cannot recur easily.',
      level: 'SDE-3',
      clarify: [
        'Where do retries happen today (SDKs, mesh, app code, clients) and how many layers deep?',
        'Is there a service mesh, and which languages and client libraries are in use?',
        'Which operations are idempotent, and do write APIs accept idempotency keys?',
      ],
      estimate: [
        'Measure amplification: with 3 attempts at 4 layers the database could see up to 81x normal load during the failover.',
        'Capacity check: the database must absorb about 1.1x peak load after recovery if every client has a 10% budget.',
      ],
      design: [
        'Policy: retry at one layer only (closest to the user or the mesh); inner layers fail fast and propagate the error.',
        'All retries use capped exponential backoff with full jitter plus a per-client retry budget (token bucket); retries require idempotency.',
        'Breakers in the mesh or shared client library with time-based windows, slow-call thresholds and jittered open timers.',
        'Deadline propagation so work for abandoned requests is dropped; adaptive concurrency limits on the database proxy.',
        'Rollout: metrics-only breakers first, dashboards of attempts per request, then enforce service by service.',
      ],
      failures: [
        'Teams keep their own retry loops on top of the mesh: lint for retry libraries and alert on attempts-per-request above 1.1.',
        'Breakers open fleet-wide and probe in sync: open-timer jitter and gradual release from a control plane.',
        'Retry budget hides a real outage: alert on budget exhaustion as a first-class signal.',
      ],
      tradeoffs: [
        'Fewer retries mean some transient errors reach users; in exchange recovery after an outage takes seconds, not an hour.',
        'Mesh-level policy is uniform but cannot provide business fallbacks; those stay in application code.',
        'Central policy reduces team autonomy; provide well-tested defaults with a reviewed override path.',
      ],
      signal:
        'Treats retries as a fleet-wide load multiplier, caps them with budgets and a single retry layer, and plans an observable, gradual rollout instead of a one-shot config change.',
    },
  ],
  sources: [
    { title: 'Resilience4j: CircuitBreaker', url: 'https://resilience4j.readme.io/docs/circuitbreaker' },
    { title: 'Resilience4j: getting started (aspect order)', url: 'https://resilience4j.readme.io/docs/getting-started-3' },
    { title: 'Resilience4j: Bulkhead', url: 'https://resilience4j.readme.io/docs/bulkhead' },
    { title: 'sony/gobreaker README', url: 'https://github.com/sony/gobreaker' },
    { title: 'Envoy: circuit breaking', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/circuit_breaking' },
    { title: 'Envoy: outlier detection', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier' },
    {
      title: 'Amazon Builders’ Library: Timeouts, retries and backoff with jitter',
      url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
    },
    {
      title: 'Amazon Builders’ Library: Avoiding fallback in distributed systems',
      url: 'https://aws.amazon.com/builders-library/avoiding-fallback-in-distributed-systems/',
    },
    { title: 'AWS Architecture Blog: Exponential backoff and jitter', url: 'https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/' },
    { title: 'AWS SDKs and Tools: retry behavior', url: 'https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html' },
    { title: 'Google SRE book: Handling overload', url: 'https://sre.google/sre-book/handling-overload/' },
    { title: 'gRPC: retry', url: 'https://grpc.io/docs/guides/retry/' },
    { title: 'gRPC: request hedging', url: 'https://grpc.io/docs/guides/request-hedging/' },
    { title: 'Netflix Hystrix README', url: 'https://github.com/Netflix/Hystrix' },
    { title: 'Netflix concurrency-limits', url: 'https://github.com/Netflix/concurrency-limits' },
  ],
};

export default c;
