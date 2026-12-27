import type { RateAlgorithm } from '../../internals/labs/rateLimitModel';
import type { ConceptUnit } from '../types';

export interface RateLesson {
  id: string;
  algorithm: RateAlgorithm;
  title: string;
  analogy: string;
  mechanism: string[];
  state: string;
  /** Per-algorithm request flow: 4 steps from caller to decision, where the state lives, and where admission is decided. */
  architecture: { flow: string[]; stateLives: string; decides: string };
  failures: string[];
  tradeoff: string;
  tools: { title: string; url: string; note: string }[];
  experiment: string;
  math: string;
  rapid: { q: string; a: string }[];
  scenarios: { q: string; a: string }[];
}

export const RATE_LESSONS: RateLesson[] = [
  {
    id: 'token-bucket', algorithm: 'token', title: 'Token bucket',
    analogy: 'A cafe gives you a jar of prepaid coffee tickets. Tickets appear steadily, but the jar has a lid: unused tickets cannot pile up forever. A group can spend the saved tickets together.',
    state: 'Available tokens + last refill time, O(1) per identity.',
    architecture: {
      flow: [
        'Caller: authenticated user, API key or tenant, plus the route.',
        'Gateway: build the key (for example `rl:{tenant:user}:route`) and look up the policy: capacity B and refill rate r.',
        'Redis Lua script: refill from elapsed time, check tokens >= cost, deduct, and refresh an idle TTL of at least B/r.',
        'Forward to the service, or return 429 with Retry-After = ceil((cost - tokens)/r).',
      ],
      stateLives: 'One small record per identity in shared Redis: the token count and the last refill time, both based on the Redis server clock. Nothing runs between requests; the state changes only when a request arrives, so idle users cost memory but no CPU.',
      decides: 'Synchronously, in the gateway request path, inside one Redis script, before the service sees the request. A per-gateway in-memory bucket is a useful cheap pre-filter, but on its own it gives each gateway the full quota.',
    },
    mechanism: [
      'Choose capacity B and refill rate r tokens per second. Start full. Before each request, refill tokens = min(B, tokens + elapsed seconds x r).',
      'A request costs one token: accept only if tokens >= 1, then subtract one. Weighted operations can spend more than one; a cost greater than B can never pass.',
      'Compute refill lazily on arrival rather than running one timer per user. In Redis, read tokens/time, refill, check and deduct in one Lua script; set an idle expiry no shorter than B/r so eviction behaves like a naturally full bucket.',
    ],
    failures: [
      'A burst B can hit the backend immediately. This is intentional, not a bug: in an interval T the envelope is at most B + rT, not rT. Add a concurrency limiter for slow expensive calls.',
      'Two gateways reading one available token can both spend it. Atomic Lua prevents this race; separate GET and SET do not.',
      'Backward wall-clock jumps can remove tokens; forward jumps can refill early. Use a monotonic clock locally and one authoritative Redis clock for shared state, clamp negative elapsed time, and monitor time jumps.',
    ],
    tradeoff: 'Gain cheap O(1) state and controlled bursts; lose a strict rolling-window guarantee. Prefer sliding log for an exact last-minute quota, or leaky bucket when the downstream needs evenly spaced output.',
    tools: [
      { title: 'Envoy local rate-limit filter', url: 'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/local_rate_limit_filter', note: 'Local token bucket; distinguish per-process limits from a global service.' },
      { title: 'AWS API Gateway throttling', url: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html', note: 'Rate plus burst targets; throttling is best effort, not a hard billing quota.' },
    ],
    experiment: 'Set capacity 8 and rate 2/s. Fire a burst of 8, then one request: the extra request fails. Step twice (0.5 s total) and one ticket is back. Try steady 4/s and explain the long-run rejections.',
    math: 'B=20, r=5/s: an idle client can send 20 immediately, refills fully in 20/5=4 s, and has an envelope of 20+5x10=70 requests in 10 s. Two 8-byte values x 1M keys = 16 MB raw payload, before Redis key/object/TTL/allocator and replica overhead.',
    rapid: [
      { q: 'What do rate and capacity control?', a: 'Rate controls sustained throughput; capacity controls saved burst credit.' },
      { q: 'Does the bucket need a refill timer?', a: 'No. Lazy refill from elapsed time is equivalent and cheaper.' },
      { q: 'What is the worst short burst?', a: 'B immediate requests; over T seconds the envelope is B+rT.' },
      { q: 'How do weighted requests work?', a: 'Deduct endpoint cost atomically; reject costs larger than bucket capacity.' },
      { q: 'When may idle state expire?', a: 'After at least the full-refill duration, so recreated full state grants no extra credit.' },
    ],
    scenarios: [
      { q: 'A photo API allows quick page loads but only 10 requests/s sustained. Choose settings.', a: 'Use an authenticated-key token bucket, r=10/s and a measured burst B (say 30). Benchmark 30 simultaneous requests; add concurrency protection for uploads and a Redis atomic check across gateways.' },
      { q: 'Three gateways each use r=10/s and B=30. Why does one client exceed the advertised quota?', a: 'They have independent credit: together up to 30/s and burst 90. Share state or allocate bounded budgets; dividing by three sacrifices capacity under uneven routing.' },
    ],
  },
  {
    id: 'leaky-bucket', algorithm: 'leaky', title: 'Leaky bucket',
    analogy: 'People join a small boarding queue. A gate releases exactly one passenger per beat. The queue absorbs a short rush; when it is full, new people must come back later.',
    state: 'FIFO pending queue + next release time, O(B) buffered requests. A virtual-schedule policer can use O(1), but does not store work.',
    architecture: {
      flow: [
        'Caller sends work for an identity.',
        'Ingress: try to enqueue into that identity\'s bounded FIFO of size B; if it is full, reject immediately.',
        'Releaser: one owner per key dequeues one item every 1/r seconds.',
        'Backend receives evenly spaced requests; the caller waits, or gets 202 and a later completion.',
      ],
      stateLives: 'The queue itself (up to B buffered requests per key) plus the next release time. It must have exactly one owner per key, such as a single node or a broker partition keyed by identity. If each gateway keeps its own queue, the fleet releases at r per gateway, not r overall.',
      decides: 'Twice. Admission into the queue is decided at the edge (is there room?), but forwarding is decided later by the releaser\'s schedule. Caller timeouts must exceed the worst queue wait B/r, or callers give up on work that will still run.',
    },
    mechanism: [
      'This lesson models the queueing/shaping variant. Accept into a bounded FIFO of capacity B; schedule each accepted request at max(now, last release) + 1/r seconds.',
      'Release work at evenly spaced service slots. Acceptance into the queue is not completion or immediate forwarding. A full queue rejects without adding work.',
      'Keep queue reservation and scheduling atomic. A Redis Lua script can reserve a virtual release time, but Redis counters alone do not execute requests. Use a bounded worker queue for real work, cancellation, deadlines and ownership.',
    ],
    failures: [
      'Queueing delay can exceed a client deadline even when no requests are rejected. Export queue age, depth and p99 wait; reject early when the estimated wait exceeds the deadline.',
      'A dead worker can lose buffered requests or stall output. Durable jobs need acknowledgement, lease expiry and idempotent handlers; an in-memory gateway queue is not durable.',
      'A burst that fills the queue can starve newer work. Use per-tenant queues or fair scheduling rather than one global FIFO.',
    ],
    tradeoff: 'Gain smooth output and downstream protection; pay in queue memory and waiting time. Token bucket lets bursts through without waiting. The leaky-bucket meter/policer variant rejects instead of buffering: name the variant in interviews.',
    tools: [
      { title: 'NGINX request limiting', url: 'https://nginx.org/en/docs/http/ngx_http_limit_req_module.html', note: 'Leaky-bucket-based limiting with burst and delay/nodelay options; configure limit_req_status 429 because the default rejection status is 503.' },
    ],
    experiment: 'Set queue capacity 8 and drain rate 2/s. Fire 8 together: all are admitted but none is forwarded at time 0 in this model. Step 0.5 s: one leaves. The ninth arrival at time 0 must be rejected.',
    math: 'B=20 at r=5/s means the last queued request waits 20/5=4 s in this model. If each buffered request uses 2 KB, 10,000 full tenant queues need 20x2 KBx10,000 = 400 MB of payload alone. Virtual release timestamps are not the whole request footprint.',
    rapid: [
      { q: 'Is admitted the same as forwarded?', a: 'No. Queue admission happens first; forwarding occurs at the reserved release time.' },
      { q: 'What is the maximum queue wait?', a: 'Approximately B/r seconds with this service convention, excluding backend processing.' },
      { q: 'What happens when the queue is full?', a: 'Reject new arrivals; do not silently grow the queue.' },
      { q: 'Can leaky bucket use constant memory?', a: 'A policing/virtual-schedule variant can; a real buffer needs space for queued work.' },
      { q: 'Why is nodelay different?', a: 'It allows eligible burst requests immediately instead of smoothing their actual forwarding times.' },
    ],
    scenarios: [
      { q: 'A partner accepts exactly 5 calls/s but users send bursts of 20. What would you do?', a: 'Shape with a bounded queue and 200 ms release slots, with explicit deadlines. At capacity 20 the last call waits 4 s; use async jobs if that exceeds the HTTP latency budget.' },
      { q: 'A retry arrives after a gateway crashed while holding queued work. How do you avoid double effects?', a: 'Use idempotency keys at the downstream, and a durable acknowledged queue if loss is unacceptable. A shared admission counter alone cannot ensure delivery.' },
    ],
  },
  {
    id: 'fixed-window', algorithm: 'fixed', title: 'Fixed window counter',
    analogy: 'A gym gives you four entries per calendar hour. The receptionist starts a new sheet at the top of each hour, even if you used every entry in the final minute.',
    state: 'Window ID + admitted count, O(1) per identity.',
    architecture: {
      flow: [
        'Caller: authenticated identity plus the route.',
        'Gateway: window ID = floor(now/W) from the shared clock; key `rl:{tenant:user:route}:windowId`.',
        'Redis Lua script: INCR, set an expiry on the first increment, return the new count.',
        'Forward if count <= L; otherwise return 429 with Retry-After = time until the window ends.',
      ],
      stateLives: 'One integer per identity per window in Redis, expiring shortly after the window ends. Because the window ID is part of the key, a stale counter can only leak memory; it never blocks the next window.',
      decides: 'At the gateway, from the single value the script returns, in one round trip with no separate read-then-write race. Rejected attempts still increment the stored count, which is harmless because any count above L means reject until the window changes.',
    },
    mechanism: [
      'Choose quota L and window W seconds. The window ID is floor(now/W). Reset count when the ID changes; admit if count+1 <= L.',
      'Redis can use a key such as rl:{tenant:user:route}:windowId. Execute INCR and conditional EXPIRE in one Lua script so a crash cannot leave an immortal counter. Rejected INCR attempts may increase the stored count; enforce by comparing the result to L.',
      'Expiry is cleanup, not window alignment: the key contains the epoch. Set expiry through the window end plus a safety margin; use server time for consistent epoch selection.',
    ],
    failures: [
      'Boundary burst: L requests just before reset and L just after yield 2L in a tiny interval. Per-window counts are valid while downstream traffic doubles.',
      'INCR followed by EXPIRE as two calls has a crash gap. A pipeline reduces round trips but is not atomic; use Lua or a correctly constructed transaction.',
      'If gateways choose different window IDs from skewed clocks, a client can spend two quotas. Choose the epoch and count on the same authoritative clock.',
    ],
    tradeoff: 'Gain the simplest cheap counter and clear calendar reset time; lose rolling-window fairness. Useful for coarse hourly quotas, not a promise of at most L in every W-second interval.',
    tools: [
      { title: 'Redis INCR rate-limiter patterns', url: 'https://redis.io/docs/latest/commands/incr/', note: 'Read the race between counter increment and expiry, and the Lua fix.' },
    ],
    experiment: 'Use the Boundary burst button with quota 8 and W=2 s. It sends 8 at 1.99 s and 8 at 2.01 s. Observe 16 admissions within 0.02 s, then compare the same replay in sliding log.',
    math: 'L=100, W=60 s: 100 at t=59.99 plus 100 at t=60.01 means 200 in 20 ms, although each minute has only 100. Two 8-byte values x 1M active identities = 16 MB raw state; Redis overhead and overlapping epoch keys increase this.',
    rapid: [
      { q: 'How is the current window found?', a: 'floor(authoritative time / W), with agreed time units.' },
      { q: 'What is the boundary amplification?', a: 'Up to 2L requests across adjacent window edges in a very short interval.' },
      { q: 'Does pipelining fix INCR/EXPIRE races?', a: 'No. It saves network round trips; Lua provides atomicity.' },
      { q: 'What should Retry-After represent?', a: 'Time until the current window ends, rounded up to seconds.' },
      { q: 'Does a per-minute quota guarantee a per-second maximum?', a: 'No. The full minute quota can arrive together.' },
    ],
    scenarios: [
      { q: 'An API advertises 100/minute, but its backend sees 200 in 20 ms. Is Redis broken?', a: 'Reproduce around the calendar boundary. Fixed windows allow this by design. Use a sliding log for a strict rolling quota, or a token bucket with a deliberately small burst to protect capacity.' },
      { q: 'Some users remain blocked for hours after a deploy. What would you inspect?', a: 'Check TTLs and key naming. A process may have crashed after INCR before EXPIRE, leaving a non-expiring counter. Fix atomic expiry and repair affected keys with an audited procedure.' },
    ],
  },
  {
    id: 'sliding-window-log', algorithm: 'log', title: 'Sliding window log',
    analogy: 'A security guard keeps the exact entry time of every visitor. For each new visitor, the guard erases entries older than one hour and counts the remaining names.',
    state: 'One timestamp per admitted request in (now-W, now], O(L) per identity.',
    architecture: {
      flow: [
        'Caller: authenticated identity plus the route.',
        'Gateway: key `rl:{tenant:user:route}`, a sorted set of admitted request timestamps.',
        'Redis Lua script: remove entries older than now - W, count the rest, and if count < L add now with a unique member.',
        'Forward, or return 429 with Retry-After = oldest timestamp + W - now.',
      ],
      stateLives: 'A sorted set per identity holding up to L admitted timestamps. Members must be unique (timestamp plus request ID) so two requests in the same millisecond are not merged. Memory grows with the limit: L = 1,000 means up to 1,000 entries per active key.',
      decides: 'Inside one script at the gateway; if trim, count and add run as separate commands, two gateways can both see L-1 and both admit. The cost per decision grows with L, so keep the log for low-limit, high-value quotas such as logins or payouts.',
    },
    mechanism: [
      'Remove timestamps <= now-W. If fewer than L remain, add this request timestamp; otherwise reject. Rejected requests do not extend the log in this policy.',
      'Redis uses ZREMRANGEBYSCORE, ZCARD and conditional ZADD in one Lua script. Give each member a unique request ID: equal timestamps must not overwrite one another.',
      'Use Redis time consistently, expire inactive keys after W, and bound per-key size by L. Sorted-set work is roughly O(log L + removed entries) per cleanup plus insert; cleanup costs can spike after idle periods.',
    ],
    failures: [
      'Memory grows with admitted rate times window across active users. High-cardinality keys or a large quota can exhaust Redis; cap quotas, measure overhead and expire idle keys.',
      'Using the timestamp itself as a sorted-set member merges simultaneous requests. A timestamp score plus unique member preserves every admission.',
      'Separate prune/count/add calls race under concurrency: two gateways can both see one free slot. Keep them atomic and use one clock.',
    ],
    tradeoff: 'Gain exact rolling counts under one serialized authoritative store; pay O(L) memory and sorted-set CPU. Exact algorithm semantics do not imply durable counts through asynchronous Redis failover.',
    tools: [
      { title: 'Redis sorted sets', url: 'https://redis.io/docs/latest/develop/data-types/sorted-sets/', note: 'Timestamp scores, unique members and range pruning for rolling request histories.' },
    ],
    experiment: 'Replay the boundary burst: only 8 pass with quota 8/W. Advance to the exact expiry of the first batch and fire again. Each timestamp disappears when it reaches the open left edge.',
    math: 'L=1,000 per 60 s and 1M active identities: at quota, 1 billion timestamps x 8 bytes = 8 GB raw timestamps. Unique IDs, sorted-set nodes, keys, replication and allocator overhead make actual usage much larger; benchmark representative keys.',
    rapid: [
      { q: 'Which interval does the log count?', a: 'This model uses (now-W, now]: timestamps exactly W seconds old expire.' },
      { q: 'Why must members be unique?', a: 'Redis ZADD updates an existing member; equal timestamp members would undercount concurrent arrivals.' },
      { q: 'Do rejected arrivals enter the log?', a: 'Not for this admitted-request quota; counting all attempts is a different policy.' },
      { q: 'What is the memory complexity?', a: 'O(L) timestamps per saturated active identity, plus store overhead.' },
      { q: 'Is a sorted set alone concurrency safe?', a: 'Individual commands are atomic, but the multi-command decision needs a Lua script.' },
    ],
    scenarios: [
      { q: 'A sensitive API must allow no more than 5 accepted operations in any 60 s. Choose an algorithm.', a: 'Use sliding log with atomic prune/count/add, unique request IDs and authoritative time. Define Redis outage and failover semantics; financial invariants may need a durable transactional ledger rather than a best-effort gateway quota.' },
      { q: 'Load tests at identical millisecond timestamps allow too many requests. Why?', a: 'Sorted-set members may be timestamps, so concurrent entries overwrite each other. Use unique IDs as members with timestamps only as scores, and verify Lua atomically decides admission.' },
    ],
  },
  {
    id: 'sliding-window-counter', algorithm: 'counter', title: 'Sliding window counter',
    analogy: 'A shop has only this hour and last hour on two tally sheets. Halfway through this hour, it guesses half of last hour still belongs in the last 60 minutes.',
    state: 'Previous count + current count + window ID, O(1) per identity.',
    architecture: {
      flow: [
        'Caller: authenticated identity plus the route.',
        'Gateway: current window ID = floor(now/W); keys for the previous and current counts share one cluster hash slot.',
        'Redis Lua script: rotate on rollover, estimate previous x (1 - f) + current, check estimate + cost <= L, then increment current.',
        'Forward, or return 429 with an estimated Retry-After.',
      ],
      stateLives: 'Two counters plus the window ID per identity: constant memory no matter how high the limit. Each counter expires only once it can no longer be weighted, about 2W after its window starts.',
      decides: 'Inside one script, using the Redis server clock so every gateway computes the same elapsed fraction f. The result is an estimate, so document the quota as approximate and expose remaining quota as approximate too.',
    },
    mechanism: [
      'Let f be the fraction of the current window elapsed. Estimate rolling usage as previous x (1-f) + current. Admit only if estimate + request cost <= L.',
      'At one window rollover, move current to previous and clear current. If two or more windows were skipped, clear both. The simulator uses this conservative candidate-cost check; some implementations check only estimate < L and can overshoot by nearly one extra request.',
      'In Redis, rotate windows, calculate overlap, check and increment in one Lua script. Keep both windows together on one cluster hash slot and expire only after both windows can no longer contribute.',
    ],
    failures: [
      'The uniform-arrival assumption is false for concentrated bursts. If all prior requests arrived near the end, weighted counts underestimate actual rolling usage; if they arrived near the start, the estimate can over-reject.',
      'A stale previous count survives long idle periods if rollover handles only one elapsed window. Explicitly handle skipped epochs.',
      'Rounding the weighted count early changes decisions. Retain fractional precision through the comparison, and agree on server time and rounding for client-visible remaining quota.',
    ],
    tradeoff: 'Gain near-rolling smoothing with constant state; lose exactness. There is no universal tiny error percentage for adversarial traffic. Use sliding log for strict rolling quotas; use token bucket when the contract is rate plus burst.',
    tools: [
      { title: 'Cloudflare rate-limiting engineering', url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/', note: 'Weighted-window approximation at scale; workload observations are not worst-case accuracy guarantees.' },
      { title: 'Redis scripting', url: 'https://redis.io/docs/latest/develop/programmability/eval-intro/', note: 'Atomic window rotation and admission; keep scripts bounded because they block other server work.' },
    ],
    experiment: 'Quota 8, W=2 s. Burst 8 at time 0, advance to 3 s: previous overlap is 0.5, estimated usage is 4. Four new requests fit. Compare a burst near the previous window end to see why this is approximate.',
    math: 'Previous=80, current=20, W=60 s, elapsed=45 s: estimate=80x0.25+20=40. A quota of 100 has 60 estimated slots left. Three 8-byte values x 1M identities = 24 MB raw payload, much less than storing every timestamp.',
    rapid: [
      { q: 'What is the weighted formula?', a: 'previous x (1-elapsed/W) + current.' },
      { q: 'What assumption makes it approximate?', a: 'Previous-window requests are treated as uniformly distributed through that window.' },
      { q: 'What if several windows pass with no traffic?', a: 'Clear previous and current; do not carry a stale count into the new epoch.' },
      { q: 'Can it over-admit and over-reject?', a: 'Yes. Both happen when actual arrival placement differs from the uniform assumption.' },
      { q: 'Is an observed low error rate a guarantee?', a: 'No. Validate against your traffic and state an explicit acceptable approximation policy.' },
    ],
    scenarios: [
      { q: 'You need approximate 100/minute for millions of keys with little memory. What would you propose?', a: 'Two-counter sliding windows, atomic rotation/check/increment and TTL cleanup. Quantify error using bursty replay, not only steady load, and expose remaining quota as an estimate.' },
      { q: 'A customer says their exact rolling quota is violated. Can you tune the weights to guarantee it?', a: 'Not with only two aggregate counts: arrival placement has been discarded. Change the contract to approximate, or store timestamps/use finer subwindows with a documented error bound.' },
    ],
  },
];

export const rateLesson = (id: string) => RATE_LESSONS.find((l) => l.id === id);

export function rateConcept(l: RateLesson): ConceptUnit {
  return {
    id: l.id, phase: 'distributed', title: l.title, minutes: 30,
    hook: l.tradeoff, analogy: l.analogy, plain: l.mechanism,
    terms: [{ term: 'State per key', means: l.state }, { term: 'Identity', means: 'The authenticated user, API key, tenant or coarse IP whose quota is being checked.' }],
    figures: [{ diagram: { type: 'layers', layers: [
      { name: 'Caller', items: ['identity + route'], tone: 'info' },
      { name: 'Gateway', items: ['authenticate', l.title], tone: 'accent' },
      { name: l.algorithm === 'leaky' ? 'Per-key queue owner' : 'Shared Redis', items: l.algorithm === 'leaky' ? ['bounded FIFO', 'paced releaser'] : ['atomic decision', 'authoritative clock'], tone: 'neutral' },
      { name: 'Result', items: ['allowed to backend', '429 + Retry-After'], tone: 'ok' },
    ], caption: l.algorithm === 'leaky' ? 'One queue owner per identity paces work for the whole gateway fleet.' : 'One atomic decision per identity across the gateway fleet.' }, words: [l.architecture.stateLives, l.architecture.decides] }],
    keyPoints: [l.mechanism[0], l.state, l.tradeoff, ...l.failures.slice(0, 2)].map((text) => ({ text, why: 'Explain the mechanism, its bound and the failure it prevents.', kw: text.toLowerCase().match(/[a-z]{5,}/g)?.slice(0, 4) ?? [] })),
    cards: l.rapid,
    mcq: [
      { q: `Which state belongs to ${l.title}?`, options: [l.state, 'A complete copy of the backend database', 'No state or time reference'], answer: 0, why: l.mechanism[0] },
      { q: 'How should multiple gateways share a quota?', options: ['Read then update in separate calls', 'Atomic check and update on shared state', 'Give every gateway the entire quota independently'], answer: 1, why: 'Separate read/check/update operations race; independent full quotas multiply the effective limit.' },
      { q: l.scenarios[0].q, options: ['Choose solely on memory usage', 'Ignore request identity', 'Specify semantics, state, atomicity and outage policy'], answer: 2, why: l.scenarios[0].a },
    ],
    scenarios: l.scenarios,
    explain: `Explain ${l.title.toLowerCase()} to a new teammate: use the analogy, a worked example and one reason to choose a different algorithm.`,
    numbers: [{ label: 'Worked capacity estimate', value: 'Try the numbers in the guide', note: l.math }],
    kinds: ['rate-limiter'], read: l.tools.map((t) => ({ ...t, free: true })),
  };
}
