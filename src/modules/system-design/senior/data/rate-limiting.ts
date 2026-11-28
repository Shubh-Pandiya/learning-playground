import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'rate-limiting',
  framing: {
    clarify: [
      'What are we protecting: our own capacity, a fragile downstream, fairness between customers, or revenue (paid tiers)? Each implies a different key and limit.',
      'Who is the caller identity: API key, user, tenant, IP, or a device fingerprint? Unauthenticated traffic can only be limited coarsely.',
      'Are requests uniform in cost? A search export may cost 1,000× a GET by id; counting requests treats them as equal.',
      'How exact must the limit be? "About 100/s per key" allows local approximations; "never more than N payments per minute" needs a central count.',
      'What should happen when the limiter itself is unavailable: fail open (admit) or fail closed (reject)?',
      'Is the limit global across regions or per region?',
    ],
    drivers: [
      '**Key choice** decides fairness: per-IP punishes NAT-shared offices; per-tenant lets one tenant\'s bot starve its own users.',
      '**Cost model**: limit on weighted units (or concurrency) when request costs vary widely.',
      '**Accuracy vs latency**: a central counter adds a network hop per request; local buckets are free but over-admit by up to N×.',
      '**Failure mode**: the limiter is on the hot path; its outage policy must be decided per limit.',
      '**Client contract**: 429 with `Retry-After` and limit headers lets good clients back off instead of hammering.',
    ],
  },
  variants: {
    caption: 'Algorithm mechanics are in the rate-limiter guide; this table is about what each limiter protects.',
    columns: ['Variant', 'Limits', 'Protects against', 'Weakness', 'Use when'],
    rows: [
      ['**Token bucket / GCRA per key**', 'Average rate plus burst', 'Abuse, fair share of a quota', 'Blind to request cost and duration', 'Public API quotas, per-user limits'],
      ['**Sliding-window counter**', 'Count per rolling window', 'Quota overrun at window edges', 'Approximate; memory per key per window', 'Per-minute or per-hour quotas shown to customers'],
      ['**Concurrency limiter**', 'Requests in flight per key', 'Expensive or slow requests hogging workers', 'Needs reliable release on completion', 'Heavy endpoints, long-running calls'],
      ['**Adaptive limit (AIMD, Netflix concurrency-limits)**', 'In-flight requests based on latency', 'Overload of this service regardless of who causes it', 'Not per customer; needs tuning', 'Service-side self-protection'],
      ['**Priority load shedding**', 'Drops lowest-priority work under overload', 'Total collapse during spikes', 'Needs request classification', 'Keep critical paths alive (checkout over recommendations)'],
    ],
  },
  decisions: [
    {
      title: 'Layer limits by what each layer can see',
      hook: 'No single limiter has both the cheap rejection of the edge and the context of the service.',
      body: [
        'The edge (CDN, WAF) sees IPs and request shapes and can drop floods for almost nothing. The gateway sees authenticated identities and routes, so it enforces per-key quotas and plan tiers. The service knows the business cost and can limit per operation ("5 password resets per account per hour") and shed load when it is overloaded, whoever is calling.',
        'Stripe describes four limiters in this spirit: a request-rate limiter per user, a concurrent-requests limiter, a fleet-usage load shedder that reserves capacity for critical requests, and a worker-utilisation load shedder.',
      ],
      diagram: {
        type: 'layers',
        layers: [
          { name: 'Edge / WAF', items: ['per IP', 'bot signatures', 'flood drop'], tone: 'info' },
          { name: 'Gateway', items: ['per API key', 'per plan tier', 'per route'], tone: 'accent' },
          { name: 'Service', items: ['per operation', 'concurrency', 'load shedding'], tone: 'ok' },
          { name: 'Downstream', items: ['client-side budget', 'third-party quotas'], tone: 'neutral' },
        ],
        caption: 'Each layer limits on the key it can see cheaply.',
      },
      insight: 'Rate limiting (fairness per identity) and load shedding (self-protection) are different tools. A system needs both, because a fair share of an overloaded service is still an outage.',
    },
    {
      title: 'Count cost, not requests',
      hook: 'A limit of 100 requests/s means little if one request costs 1,000 times another.',
      body: [
        'Assign each endpoint a weight from measured cost (DB time, CPU) and spend that many tokens per call: GitHub\'s GraphQL API charges points per query based on the nodes it may return rather than counting HTTP requests. For long-running operations, limit concurrency instead of rate: 10 concurrent exports per tenant bounds the resources directly, whatever their duration.',
      ],
      insight: 'If one endpoint dominates your cost, give it its own limit. A single global request limit lets a cheap-request customer and an expensive-request customer consume very different amounts of capacity.',
    },
    {
      title: 'Global accuracy versus local speed',
      hook: 'A central Redis counter is exact and adds a hop; local buckets are free and over-admit.',
      body: [
        'Central counters (Redis with an atomic Lua script, Envoy\'s global rate-limit service) give a single count per key at the cost of ~0.5–1 ms per request and a dependency on the hot path. Local token buckets in each of N gateway instances, each with limit R/N, need no network but drift when traffic is uneven across instances and over-admit by up to N× in the worst case.',
        'The common hybrid: local buckets for coarse protection, plus asynchronous synchronisation of counts (batching increments to Redis every 100 ms or so) for per-customer accuracy within a few percent. Strict business limits (payments per account) stay centrally counted.',
      ],
      insight: 'State the over-admission bound out loud. "Within 5% of the quota, enforced within 100 ms" is a design; "rate limited in Redis" is not.',
    },
    {
      title: 'Fail open or fail closed, per limit',
      hook: 'A limiter outage must not become an API outage, except where it should.',
      body: [
        'For quota and fairness limits, fail open: if Redis is unreachable, admit the request, use local buckets as a fallback and alert. Rejecting all traffic because the limiter is down turns a minor dependency into a total outage. For security-critical limits (login attempts, OTP verification, money movement), fail closed or fall back to a strict local limit, because the limit is the protection.',
        'Either way, wrap the limiter call in a tight timeout (a few ms) and a circuit breaker so a slow limiter cannot add seconds of latency.',
      ],
      insight: 'Write the fail-open/closed decision into each limit\'s definition. Teams usually discover they never decided during the outage.',
    },
    {
      title: 'The client contract',
      hook: 'Rate limiting only reduces load if well-behaved clients slow down.',
      body: [
        'Return 429 with `Retry-After`, and expose remaining quota (`X-RateLimit-Limit`, `-Remaining`, `-Reset`, or the IETF `RateLimit` header fields) so clients can pace themselves. Publish SDKs that back off exponentially with jitter. Without that, rejected clients retry immediately and the rejection path itself becomes the load.',
        'Make the rejection path cheap: no DB lookups, no logging of every rejected request at full detail, and no expensive auth on requests that will be rejected anyway.',
      ],
      insight: 'Measure the cost of a 429. If rejecting is nearly as expensive as serving, the limiter does not protect you during a flood.',
    },
  ],
  evolution: [
    { scale: 'Single service', design: 'In-process token bucket per user or IP; CDN or WAF rules for obvious floods.', trigger: 'Multiple instances: per-instance limits diverge from the advertised quota.' },
    { scale: 'Public API', design: 'Gateway-level per-key quotas backed by Redis, plan tiers, 429 with headers, documented limits.', trigger: 'Expensive endpoints dominate cost; a few customers degrade others within their quota.' },
    { scale: 'Multi-tenant platform', design: 'Weighted cost units, concurrency limits on heavy endpoints, service-side adaptive load shedding with priorities.', trigger: 'Multi-region traffic and global quotas; Redis round trips on every request become a latency and availability concern.' },
    { scale: 'Global', design: 'Local buckets with asynchronous global sync, per-region budgets, edge enforcement for anonymous traffic.', trigger: 'Attackers rotate IPs and keys: add behavioural detection and bot management on top of fixed limits.' },
  ],
  failures: [
    { name: 'Limiter dependency outage', symptom: 'All requests rejected (fail-closed) or a latency jump from slow limiter calls.', detect: 'Limiter call latency and error rate; spike in 429s or 5xx with no traffic change.', mitigate: 'Fail open with local fallback for quota limits, tight timeouts and circuit breaker, replicated counters.' },
    { name: 'Retry amplification on 429', symptom: 'Rejected volume grows after limiting starts; clients hammer in tight loops.', detect: 'Ratio of 429s to unique callers; inter-request gaps from the same key near zero.', mitigate: '`Retry-After`, SDK backoff with jitter, escalating penalties for keys that ignore it.' },
    { name: 'Hot key on the counter store', symptom: 'One Redis shard saturated by a single tenant\'s counter during an attack.', detect: 'Per-shard ops/s; top keys by increment rate.', mitigate: 'Local pre-aggregation of increments, shard counters per key, edge blocking for the attacker.' },
    { name: 'Collateral damage on shared IPs', symptom: 'A whole office, mobile carrier NAT or university blocked.', detect: 'Many distinct user agents or accounts behind one throttled IP; support tickets.', mitigate: 'Prefer authenticated keys; use IP limits only as high coarse caps.' },
    { name: 'Within-quota overload', symptom: 'Every customer is within its limit, yet the service is overloaded.', detect: 'Sum of quotas vs capacity; latency rising while 429 rate is flat.', mitigate: 'Adaptive concurrency limits and priority load shedding; quotas are fairness, not capacity planning.' },
  ],
  numbers: [
    { label: 'Redis INCR / Lua check round trip (same AZ)', value: '~0.3–1 ms' },
    { label: 'Fixed-window worst-case burst', value: '2× the limit', note: 'at the boundary between two windows' },
    { label: 'Local buckets on N instances', value: 'up to N× over-admission', note: 'when traffic is uneven across instances' },
    { label: 'GitHub REST API (authenticated)', value: '5,000 requests/h', note: '60/h unauthenticated' },
    { label: 'Stripe default API limit (live mode)', value: '~100 requests/s' },
    { label: 'Limiter call timeout budget', value: '≤ 5–10 ms', note: 'then fail open or closed by policy' },
    { label: 'Memory for 10M active keys (~100 B each)', value: '~1 GB' },
  ],
  capacity: {
    question: 'An API gateway fleet handles 300k req/s from 2M API keys. Each check is one Redis Lua call. How big is the limiter store, and what would local pre-aggregation save?',
    steps: [
      'Throughput: 300k Lua calls/s; at ~80k complex ops/s per Redis shard (Lua is slower than plain GET), about 4 shards, 6 with headroom, plus replicas.',
      'Memory: 2M keys × ~150 B (key, bucket state, expiry overhead) ≈ 300 MB: trivial.',
      'Latency: +0.5 ms on every request and Redis on the critical path of all traffic.',
      'Local pre-aggregation: each of 50 gateway instances batches increments per key every 100 ms; Redis load becomes at most 50 instances × keys active per 100 ms, typically 10–50× fewer calls, and the request path makes no network call.',
    ],
    answer: 'A small Redis cluster (~6 shards) is enough for exact counting, but the per-request hop is the real cost. Local buckets with 100 ms batched sync cut Redis load by an order of magnitude and remove it from the hot path, at the price of brief over-admission (bounded by sync interval × rate).',
  },
  pitfalls: [
    { trap: '"Rate limit with Redis INCR per request."', better: 'Specify key, algorithm, cost weighting, accuracy bound, fail-open/closed policy and the 429 contract.' },
    { trap: 'Using rate limits as capacity protection.', better: 'Quotas give fairness; add adaptive concurrency limits and priority shedding for overload.' },
    { trap: 'Rate limiting by IP for an authenticated API.', better: 'Limit by API key, user or tenant; keep IP limits as coarse anti-flood caps at the edge.' },
    { trap: 'Fail closed everywhere for safety.', better: 'Fail open for quota limits with alerting; fail closed only where the limit is the security control.' },
  ],
  interview: [
    {
      q: 'Design rate limiting for a public API with free and paid tiers.',
      a: 'Enforce at the gateway, keyed by API key, with a token bucket per key whose rate and burst come from the plan. Expensive endpoints cost more tokens, and long operations (exports) get concurrency limits. Counters live in Redis with an atomic script; gateways keep local buckets as a fallback and fail open on Redis errors. Responses return 429 with `Retry-After` and quota headers, and SDKs back off with jitter. Separately, the services run adaptive load shedding so that even within-quota traffic cannot overload them.',
      followUps: ['How do you handle a customer with 200 gateway instances in front of them?', 'How would you test the limits?'],
      seniorSignal: 'Covers key, cost model, storage, failure policy, client contract and the separate overload story.',
    },
    {
      q: 'Your limiter allows 1,000 req/s per key but a customer is getting 3,000. How?',
      a: 'Most likely local buckets on several gateway instances: with three instances each enforcing 1,000 locally, the customer gets up to 3×. Other causes: a fixed window allowing a 2× burst at boundaries, or the customer spreading across several keys. Fix by central counting for that tier, or by dividing the limit by instance count with periodic rebalancing, and by a sliding window or GCRA instead of fixed windows.',
      followUps: ['What is the cost of making it exact?', 'Is 3× actually a problem for this customer?'],
      seniorSignal: 'Knows the over-admission mechanics and treats exactness as a cost-bearing choice.',
    },
    {
      q: 'Redis behind the rate limiter is down. What happens?',
      a: 'It depends on the policy per limit, which should be decided in advance. For general quotas I fail open: admit requests, switch to local in-memory buckets with conservative limits and page someone. For security limits such as login attempts I fail closed or use strict local limits, because unthrottled password guessing is worse than slower logins. Every limiter call has a few-millisecond timeout and a circuit breaker so a slow Redis does not add latency to all requests.',
      followUps: ['How do local fallback limits differ from normal ones?', 'How do you test this path?'],
      seniorSignal: 'Per-limit fail policy with a degraded mode, not one global answer.',
    },
    {
      q: 'Every customer is under quota, but the service is overloaded. Why, and what then?',
      a: 'Quotas are sized for fairness, and the sum of everyone\'s quota is usually far above capacity, which is fine until many customers are active at once. Rate limiting cannot fix that; load shedding can. I would add adaptive concurrency limits at the service (reject quickly when in-flight work or latency exceeds a threshold), classify requests by priority so critical traffic survives, and plan capacity on actual peak demand.',
      followUps: ['How do you choose which requests to shed?', 'How does this interact with client retries?'],
      seniorSignal: 'Distinguishes quotas (fairness) from overload protection (capacity).',
    },
    {
      q: 'How would you stop credential stuffing on a login endpoint?',
      a: 'Layered limits on several keys at once: per IP (coarse), per account (for example 5 failures in 15 minutes, then slow down or require a challenge), and global failure rate for anomaly alerts. Attackers rotate IPs, so the per-account limit and bot detection (device fingerprinting, CAPTCHA, breached-password checks) do most of the work. This limiter fails closed. Rejected attempts must be cheap: no password hashing for blocked attempts.',
      followUps: ['How do you avoid locking out legitimate users?', 'Why does the per-account key matter more than IP?'],
      seniorSignal: 'Picks keys based on attacker behaviour and treats this limiter as a security control.',
    },
  ],
  takeaways: [
    'Limit on the **identity and cost** that matter: API key or tenant, weighted by endpoint cost.',
    '**Layer** limits: edge for floods, gateway for quotas, service for per-operation limits and shedding.',
    'Quotas give **fairness**; **load shedding** protects capacity. You need both.',
    'State the **accuracy bound**: central counters are exact; local buckets over-admit up to N×.',
    'Decide **fail-open vs fail-closed** per limit, with tight timeouts on the limiter call.',
    'Return **429 + Retry-After** and keep the rejection path cheap.',
  ],
};

export default d;
