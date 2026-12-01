import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'rate-limiter',
  eli5: {
    analogy: 'A ticket machine at the entrance to a popular ride',
    story: [
      'A theme park ride can only take so many people per hour. If everyone runs in at once, the queue blocks the paths, people faint in the heat and the ride breaks down. So the park puts a **ticket machine** at the entrance.',
      'The machine drops a new ticket into a tray every few seconds, and the tray holds at most 20 tickets. You need a ticket to enter. If the tray has tickets, a group can walk straight in; if it is empty, you are told to come back later. Over an hour, no more people enter than the machine prints, but a small group arriving together is not turned away.',
      'Each family might get its own tray, so one huge school trip cannot take every ticket. VIP guests might get a separate machine. And there is a sign: "Come back in 5 minutes", so people do not stand there pressing the button again and again.',
      'A **rate limiter** does the same for a service. It counts requests per **key** (user, API key, IP address or tenant) and allows each key only so many in a period. Requests over the limit are rejected quickly, usually with HTTP `429 Too Many Requests` and a `Retry-After` hint, so one client cannot overload the system or use up everyone else’s share.',
    ],
    mapping: [
      { everyday: 'The ride’s capacity', technical: 'What the backend can handle safely (requests/s, CPU, database load).' },
      { everyday: 'One ticket tray per family', technical: 'A counter or bucket per **key**: API key, user ID, IP address or tenant.' },
      { everyday: 'Tickets printed at a steady pace, tray of 20', technical: 'The **token bucket**: a refill rate plus a burst capacity.' },
      { everyday: '"Come back in 5 minutes" sign', technical: 'HTTP `429` with `Retry-After` (and rate limit headers) so clients back off.' },
      { everyday: 'Only so many people on the platform at once', technical: 'A **concurrency limiter**: a cap on requests in progress at the same time.' },
      { everyday: 'Separate machine for VIP guests', technical: 'Tiers and priorities: higher limits for paid plans, critical traffic served first.' },
    ],
    terms: [
      { term: 'Limit', means: 'The allowed amount per key per period, such as 100 requests per minute.' },
      { term: 'Key', means: 'What you count by: API key, user ID, IP, tenant, or a combination such as tenant plus endpoint.' },
      { term: 'Burst', means: 'How many requests may arrive at once above the steady rate before being limited.' },
      { term: 'Window', means: 'The time period a count covers, either fixed (each calendar minute) or sliding (the last 60 seconds).' },
      { term: '429 Too Many Requests', means: 'The HTTP status for "you have sent too many requests" (RFC 6585), often with `Retry-After`.' },
      { term: 'Fail open / fail closed', means: 'What the limiter does if its counter store is down: allow everything (open) or reject everything (closed).' },
      { term: 'Load shedding', means: 'Dropping some work when the whole system is overloaded, regardless of which client sent it.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One request through a distributed rate limiter',
      alt: 'A request reaches the gateway, which extracts a key such as the API key and endpoint, looks up the rule, and runs one atomic script in Redis that updates the counter and returns allow or deny. Allowed requests go to the service with rate limit headers; denied requests get 429 with Retry-After.',
      art: `
 client --> [gateway / middleware]
              1 key = api_key + route  (ak_42:/charges)
              2 rule: 100 req/min, burst 20
              3 EVALSHA token_bucket.lua --> [Redis]
                    refill, check, take 1 (atomic)
              <-- allowed, remaining=37, reset=12s
              |
      allowed |--> [service]  + RateLimit headers
      denied  '--> 429 Too Many Requests, Retry-After: 12
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Each algorithm keeps different state per key: a **counter** per window (fixed window), two counters (sliding window counter), a **sorted list of timestamps** (sliding window log, often a Redis sorted set), or **tokens plus last-refill time** (token bucket). GCRA stores a single timestamp. Memory per key ranges from a few bytes to one entry per request.',
      },
      {
        layer: 'Memory',
        detail:
          'State lives in process memory (local limiters) or in a shared in-memory store such as Redis or memcached (distributed limiters). Keys must expire, for example with a TTL equal to the window, or memory grows with every client ever seen.',
      },
      {
        layer: 'Network',
        detail:
          'A distributed limiter adds a round trip to the counter store on each request, usually well under a millisecond inside a data centre but more across zones. Token leases and local caches remove most of those round trips for hot keys.',
      },
      {
        layer: 'Protocol',
        detail:
          'Rejected requests get `429 Too Many Requests` (RFC 6585), optionally with `Retry-After`. Many APIs also return headers such as `x-ratelimit-limit`, `x-ratelimit-remaining` and `x-ratelimit-reset` (GitHub), and an IETF draft defines standard `RateLimit-Policy` and `RateLimit` header fields.',
      },
      {
        layer: 'CPU',
        detail:
          'The check itself is cheap: a few arithmetic operations. The cost is in **atomicity**: read, compute and write must happen as one step, using `INCR`, a Lua script in Redis, or a lock or compare-and-swap in memory. Without it, concurrent requests read the same count and all pass.',
      },
      {
        layer: 'Control plane',
        detail:
          'Rules (limits per plan, per endpoint, per tenant) are stored in config or a database and pushed to limiters, ideally hot-reloaded and versioned. New rules can run in **shadow mode** first: counted and logged, not enforced.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Counting algorithms',
      intro:
        'Every limiter answers "has this key used too much recently?". The algorithms differ in **how they define "recently", how much burst they allow, how accurate they are and how much state they keep**. The lab runs all of them on the same traffic.',
      strategies: [
        {
          name: 'Token bucket',
          plain:
            'Each key has a bucket that fills with tokens at a steady rate up to a maximum; each request takes a token, and requests with no token left are rejected.',
          how: [
            'Store `tokens` and `last_refill` per key.',
            'On a request, add `(now - last_refill) × rate` tokens, capped at the bucket size.',
            'If at least one token is left, take it and allow the request; otherwise reject.',
            'Bucket size sets the allowed **burst**; refill rate sets the long-run average. Expensive requests can take several tokens.',
          ],
          diagram: {
            title: 'Refill steadily, spend in bursts',
            alt: 'Tokens drip into a bucket at 100 per minute up to a capacity of 100. A burst of 20 requests takes 20 tokens at once. When the bucket is empty, further requests get 429 until tokens refill.',
            art: `
   refill 100/min (1.67 per s)
          |
          v
   +-------------+  capacity 100
   | o o o o o o |  tokens now: 37
   +------+------+
          | each request takes 1 (or its cost)
          v
   tokens >= 1 ? allow : 429 + Retry-After
`,
          },
          pros: [
            'Allows short bursts while keeping a long-run average, which suits real client traffic.',
            'Only two numbers of state per key.',
            'Easy to weight requests by cost, and easy to compute `Retry-After`.',
          ],
          cons: [
            'Two parameters (rate and burst) to tune, and their effect is less obvious to customers than "100 per minute".',
            'A full bucket lets a burst of the full capacity through at once (the lab: 103 allowed in about 2 s).',
            'Needs atomic read-modify-write when shared.',
          ],
          useCases: [
            'Public APIs (Stripe describes using token buckets in Redis; AWS API Gateway throttles with a token bucket).',
            'Per-client limits in Envoy’s local rate limit filter.',
          ],
          avoidWhen: 'Avoid it when the downstream needs a perfectly smooth rate with no bursts at all; use a leaky bucket queue.',
        },
        {
          name: 'Leaky bucket (queue or meter)',
          plain: 'Requests go into a bucket that drains at a fixed rate; if the bucket is full, new requests are rejected, so the output is smooth.',
          how: [
            'Keep a queue (or a level counter) per key with a fixed size.',
            'Drain it at the configured rate: one request every `1 / rate` seconds.',
            'A new request joins the queue if there is room; otherwise it is rejected.',
            'As a queue it **delays** requests; as a meter (level only) it rejects anything faster than the drain rate plus the small bucket size.',
          ],
          diagram: {
            title: 'Bursts in, steady stream out',
            alt: 'A burst of requests arrives at the top of a bucket with room for 10. Requests leave at the bottom at a steady 1.67 per second. Requests that arrive when the bucket is full are rejected.',
            art: `
   burst: |||||||||||||||||| arrives at once
           v v v v v v v v v
   +-----------------+
   | | | | | | | | | |  queue size 10
   +--------+--------+   overflow -> rejected
            |
            v  drains at 100/min, evenly spaced
   . . . . . . . . . -> backend sees a smooth rate
`,
          },
          pros: [
            'Smooth, predictable output rate for fragile downstreams.',
            'Queue mode turns short bursts into small delays instead of errors.',
            'Simple to reason about: one rate, one size.',
          ],
          cons: [
            'Punishes bursty but fair clients (in the lab it rejected 45% of a client that averaged only 80/min in bursts of 20).',
            'Queue mode adds latency, and queued requests may time out at the client anyway.',
            'Per-key queues use memory and need timers or lazy draining.',
          ],
          useCases: [
            'NGINX `limit_req`, which documents its method as leaky bucket (with optional `burst` and `nodelay`).',
            'Shaping traffic to a partner API or a legacy system with a strict rate.',
          ],
          avoidWhen: 'Avoid it for interactive APIs where clients naturally send bursts; a token bucket is kinder.',
        },
        {
          name: 'Fixed window counter',
          plain: 'Count requests per key in each calendar window, such as each minute, and reject once the count reaches the limit.',
          how: [
            'Build a key from the client and the window number: `ak_42:2024-06-01T10:15`.',
            '`INCR` the counter and set an expiry of one window on first use.',
            'If the count is above the limit, reject.',
            'At the next window the key changes, so the count starts from zero.',
          ],
          diagram: {
            title: 'Double the limit at the boundary',
            alt: 'With a limit of 100 per minute, a client sends 100 requests at the end of minute 1 and 100 at the start of minute 2. Both batches are allowed, so 200 requests pass within about two seconds.',
            art: `
  limit 100 per calendar minute
  minute 1                      | minute 2
  ......................[100 ok]|[100 ok].........
                         59.0 s | 60.9 s
  200 allowed in ~2 s (lab: 200 vs 100 for a log)
`,
          },
          pros: [
            'Simplest possible: one counter per key per window, one atomic `INCR`.',
            'Very little memory, easy to explain ("1,000 per hour, resets on the hour").',
            'Easy to show remaining count and reset time.',
          ],
          cons: [
            'Allows up to **twice the limit** around a window boundary.',
            'Clients learn the reset time and all retry at once (reset waves).',
            'Coarse: a client blocked early in the window waits for the whole window.',
          ],
          useCases: ['Daily or monthly quotas where boundary bursts do not matter.', 'Simple per-IP abuse limits at moderate scale.'],
          avoidWhen: 'Avoid it when a 2x burst at the boundary could overload the backend.',
        },
        {
          name: 'Sliding window log',
          plain: 'Store the timestamp of every allowed request and count how many fall within the last window.',
          how: [
            'Keep a sorted set of timestamps per key (for example a Redis sorted set).',
            'On a request, remove entries older than `now - window`.',
            'If the remaining count is below the limit, add `now` and allow; otherwise reject.',
            'Set a TTL on the key so idle clients disappear.',
          ],
          diagram: {
            title: 'Exact count of the last 60 s',
            alt: 'A timeline of request timestamps. The window covers the last 60 seconds; older entries are removed. The count inside the window is compared with the limit.',
            art: `
  now = 130 s, window = 60 s, limit 100
  timestamps: 12 40 55 71 72 90 ... 128 129
             [drop <= 70 ]|<---- last 60 s ---->|
  count in window = 97 < 100 -> allow, add 130
`,
          },
          pros: [
            'Exact: never more than the limit in any window of that length.',
            'No boundary bursts and no reset waves.',
            'Can answer "how many in the last N seconds" for any N up to the window.',
          ],
          cons: [
            'Memory grows with the limit: one entry per request per key.',
            'More work per request (trim, count, insert).',
            'Expensive for high limits such as 10,000 per minute per key.',
          ],
          useCases: ['Low limits where exactness matters: login attempts, password resets, SMS sends.', 'Audit-friendly limits on sensitive actions.'],
          avoidWhen: 'Avoid it for high-volume keys; the memory and CPU cost per key grows with the limit.',
        },
        {
          name: 'Sliding window counter',
          plain: 'Keep counts for the current and previous fixed windows and estimate the last-60-seconds count by weighting the previous one.',
          how: [
            'Keep two counters per key: current window and previous window.',
            'Estimate: `previous × (1 - elapsed / window) + current`.',
            'If the estimate is below the limit, increment current and allow.',
            'This assumes the previous window’s requests were spread evenly, so it is an approximation.',
          ],
          diagram: {
            title: 'Weighted previous window',
            alt: 'The previous minute had 42 requests and the current minute, 15 seconds in, has 18. The estimate is 42 times 0.75 plus 18, which is 49.5, compared against the limit.',
            art: `
  previous minute: 42      current minute: 18
  |-----------------------|-----|.................
                     15 s into current minute
  estimate = 42 x (60-15)/60 + 18 = 49.5
  lab: 1.43% of over-limit decisions differ
       from the exact log, mean error 2.7%
`,
          },
          pros: [
            'Nearly as smooth as the log, with only two counters per key.',
            'Works with simple atomic operations (`GET`, `INCR`), even on memcached.',
            'No big boundary burst (the lab: 102 vs 200 for a fixed window).',
          ],
          cons: [
            'Approximate: can be slightly wrong near the limit.',
            'Less intuitive to explain to customers than a fixed window.',
            'Still needs atomic increments when shared.',
          ],
          useCases: [
            'Large-scale per-client limits at an edge network (Cloudflare described this approach).',
            'Default choice for per-key API limits when a log is too expensive.',
          ],
          avoidWhen: 'Avoid it when the exact count matters for compliance or billing; use a log or an exact counter.',
        },
        {
          name: 'GCRA (generic cell rate algorithm)',
          plain: 'A token-bucket-equivalent algorithm that stores just one timestamp per key: the "theoretical arrival time" of the next allowed request.',
          how: [
            'Store `TAT` (theoretical arrival time) per key.',
            'Each request moves `TAT` forward by `emission_interval = period / limit`.',
            'Allow if `TAT - now <= burst_tolerance`; otherwise reject, and `Retry-After` is how far `TAT` is ahead.',
            'One read and one write, easy to do atomically in a Lua script.',
          ],
          diagram: {
            title: 'One timestamp per key',
            alt: 'With 100 requests per minute the emission interval is 0.6 seconds. Each allowed request pushes the theoretical arrival time 0.6 seconds forward. If it is more than the burst tolerance ahead of now, the request is rejected.',
            art: `
  limit 100/min -> interval T = 0.6 s, burst tol = 12 s
  now ----------------|---------- TAT ------>
                      |<--- TAT - now --->|
  TAT - now <= 12 s  -> allow, TAT += 0.6 s
  TAT - now >  12 s  -> 429, Retry-After = gap - 12 s
`,
          },
          pros: ['Same behaviour as a token bucket with less state (one number).', 'Gives an exact `Retry-After` for free.', 'No background refill process.'],
          cons: [
            'Harder to explain and debug than counters.',
            'Fewer off-the-shelf implementations (redis-cell is one, and its author notes it is no longer actively developed).',
            'Weighted costs need care to keep the maths right.',
          ],
          useCases: ['High-scale limiters where memory per key matters.', 'Gateways that want precise `Retry-After` values.'],
          avoidWhen: 'Avoid it when your team will maintain it rarely; a token bucket script is easier to read.',
        },
      ],
    },
    {
      name: 'Where the limiter runs',
      intro:
        'The same algorithm can live **inside each server, in a shared store, or in a mix of both**. The choice trades accuracy against latency and against what happens when the shared store fails.',
      strategies: [
        {
          name: 'Local (in-process) limiter',
          plain: 'Each server keeps its own counters in memory and enforces a share of the limit on its own.',
          how: [
            'Run a token bucket per key inside each process (for example Envoy local rate limit, Guava or Bucket4j).',
            'Give each server `global_limit / number_of_servers`.',
            'No network call: the decision takes microseconds.',
            'Update the per-server share when the fleet size changes.',
          ],
          diagram: {
            title: 'Split the limit across nodes',
            alt: 'A global limit of 1000 requests per second is split across 10 nodes, 100 each. A client whose traffic all lands on one node is limited to 100, while a client spread across all nodes gets the full 1000.',
            art: `
  global 1000 req/s, 10 nodes -> 100 per node
  [n1 100] [n2 100] [n3 100] ... [n10 100]
  sticky client -> only n3 -> gets 100, not 1000
  spread client -> all 10   -> gets up to 1000
  fleet 10 -> 30 nodes, share not updated -> 3000
`,
          },
          pros: [
            'Fastest option and no shared dependency to fail.',
            'Protects each server from overload even if everything else breaks.',
            'Simple to deploy as a library or sidecar setting.',
          ],
          cons: [
            'Inaccurate per client when load balancing is uneven or sticky.',
            'The effective global limit changes with fleet size unless shares are updated.',
            'Clients with few requests per node are hard to limit precisely.',
          ],
          useCases: ['A first line of defence on every server or sidecar.', 'Protecting a service’s own capacity, regardless of client identity.'],
          avoidWhen: 'Avoid it alone for per-customer contractual limits; customers will see inconsistent limits.',
        },
        {
          name: 'Distributed limiter with Redis (atomic scripts)',
          plain: 'All servers keep counters in one shared store, and update them with atomic operations so the limit is shared exactly.',
          how: [
            'Key by client and rule, for example `rl:{ak_42}:charges`.',
            'Run the whole check in one atomic step: `INCR` plus `EXPIRE` for counters, or a Lua script for token buckets and sliding windows.',
            'Shard keys across a Redis Cluster; use hash tags so one client’s keys stay on one shard.',
            'Decide in advance what to do if Redis is slow or down (fail open with local limits as backup is common).',
          ],
          diagram: {
            title: 'Atomic vs read-then-write',
            alt: 'Eight gateway workers read the counter at the same moment. With GET then SET they all see the same value and all allow, and their writes overwrite each other. With atomic INCR each gets a unique count.',
            art: `
  8 workers, limit 100, same moment
  GET then SET: all read n=99 -> all allow
                all write n=100 (lost updates)
      lab: 200 of 200 allowed, counter ends at 25
  INCR (atomic): 100, 101, 102 ... -> 1 allowed
      lab: 100 of 200 allowed, counter ends at 200
`,
          },
          pros: [
            'One accurate limit per client across the whole fleet.',
            'Works for any algorithm via Lua scripts.',
            'Redis handles very high operation rates per shard.',
          ],
          cons: [
            'Adds a network round trip on every request.',
            'Redis becomes a critical dependency: you must choose fail open or fail closed.',
            'Hot keys (one huge client) concentrate load on one shard.',
          ],
          useCases: [
            'Per-API-key limits for public APIs (Stripe describes Redis-backed limiters).',
            'Envoy’s global rate limit service (`envoyproxy/ratelimit`), which uses Redis.',
          ],
          avoidWhen: 'Avoid putting a cross-region round trip on every request; keep the store in the same region as the servers.',
        },
        {
          name: 'Token lease (hybrid local and central)',
          plain: 'Servers fetch tokens from the central store in batches and spend them locally, so only every Nth request needs a network call.',
          how: [
            'A node asks the central store for a lease of, say, 100 tokens for a key.',
            'It spends them locally with no network calls.',
            'When the lease runs low it asks for more; unused tokens expire with the lease.',
            'Choose the lease size so central calls are few but unused tokens are not too many.',
          ],
          diagram: {
            title: 'Batch size trade-off',
            alt: 'Twenty nodes share 10,000 requests per second for one key. With leases of 1 token there are 10,000 central calls per second; with 100 tokens, 100 calls per second, but up to 2,000 tokens can sit unused in node caches.',
            art: `
  20 nodes, 10,000 req/s for one key (lab)
  lease size   central calls/s   idle tokens (max)
       1            10,000              20
      10             1,000             200
     100               100           2,000
     500                20          10,000
`,
          },
          pros: ['Near-local latency for hot keys.', 'Central store load drops by the lease size.', 'Still bounded by a shared global limit.'],
          cons: [
            'Tokens stranded on nodes can make other nodes reject while the limit is not reached.',
            'More code and more state to reason about.',
            'Not useful for keys with few requests (leases expire unused).',
          ],
          useCases: [
            'Very hot tenants or global limits (for example "10,000 req/s to a partner API").',
            'Reducing Redis load when most traffic comes from a few keys.',
          ],
          avoidWhen: 'Avoid it for long-tail keys with a handful of requests each; a direct atomic call is simpler.',
        },
        {
          name: 'Limiting at the edge or gateway',
          plain: 'Enforce limits at the CDN, load balancer or API gateway, before requests reach your services.',
          how: [
            'Define rules by IP, API key, header or path in the edge or gateway product.',
            'The edge rejects over-limit traffic with 429 close to the client.',
            'Services behind keep their own local limits as a backstop.',
            'Pass identity (verified API key or user) to the gateway so it can limit per customer, not just per IP.',
          ],
          diagram: {
            title: 'Reject early, protect everything behind',
            alt: 'Traffic passes through edge rules (per IP), then gateway rules (per API key and route), then each service’s local concurrency limit. Most abusive traffic is rejected at the edge.',
            art: `
  clients
    |
  [edge / CDN]  per-IP rules, bots   -> 429 cheap
    |
  [API gateway] per API key + route  -> 429 + headers
    |
  [service]     local concurrency cap -> 503 fast
`,
          },
          pros: [
            'Abusive traffic never consumes service resources.',
            'One place to configure and observe limits for many services.',
            'Managed products absorb huge floods.',
          ],
          cons: [
            'The edge may not know the real customer identity (only IP).',
            'Per-IP limits hurt users behind shared NAT or corporate proxies.',
            'Gateway limits do not protect services from internal callers.',
          ],
          useCases: ['Public APIs and websites behind a CDN or API gateway.', 'Login and sign-up endpoints targeted by bots.'],
          avoidWhen: 'Avoid relying on edge limits alone for internal service-to-service traffic.',
        },
      ],
    },
    {
      name: 'Limiting work, not just requests',
      intro:
        'Requests are not equal. Some take 1 ms, others take 5 s of database time. These strategies limit **concurrent work, cost or priority**, which protects capacity better than a plain request count.',
      strategies: [
        {
          name: 'Concurrency limiter (cap on in-flight requests)',
          plain: 'Allow only a fixed number of requests to be in progress at once, and reject extras immediately.',
          how: [
            'Increment a counter when a request starts and decrement it when it finishes (or use a semaphore).',
            'If the counter is at the limit, reject at once (often `503` or `429`).',
            'Size it with Little’s law: `in-flight = throughput × latency`.',
            'Apply per server, per endpoint or per client (Stripe gives the example of 20 requests in progress at once).',
          ],
          diagram: {
            title: 'Queue explodes vs fast rejection',
            alt: 'Eight workers handle 200 requests per second at 40 milliseconds each, and 250 arrive per second. With no limit the queue grows and p99 latency reaches about 2.5 seconds. With a limit of 16 in flight, extras are rejected and p99 stays at 80 milliseconds.',
            art: `
  8 workers x 25 req/s = 200 req/s, 250 arrive
  no limit : queue grows   p50 1295 ms  p99 2551 ms
  limit 16 : 567 rejected  p50   71 ms  p99   80 ms
  Little: 200 req/s x 0.04 s = 8 busy + 8 queued
`,
          },
          pros: [
            'Protects real capacity: slow requests count longer than fast ones.',
            'Keeps latency bounded for the requests you accept.',
            'Simple and local; no shared store needed.',
          ],
          cons: [
            'The right limit changes as latency changes (deploys, dependencies).',
            'Rejections happen even for well-behaved clients when the server is slow.',
            'Must decrement reliably on every exit path, including timeouts.',
          ],
          useCases: ['CPU-heavy or slow endpoints (reports, exports, search).', 'Protecting a database connection pool.'],
          avoidWhen: 'Avoid it as your only per-customer control; it limits the server, not how much each customer uses.',
        },
        {
          name: 'Adaptive concurrency limits (AIMD, Vegas, Gradient)',
          plain: 'Let the server find its own concurrency limit by watching latency, the way TCP finds network capacity.',
          how: [
            'Start with a guess for the limit.',
            'If latency stays near its minimum, raise the limit slowly; if latency rises or requests time out, cut it.',
            'Netflix’s concurrency-limits library offers algorithms such as Vegas (estimates queue from `minRTT / sampleRTT`) and Gradient2.',
            'Reject requests above the current limit immediately.',
          ],
          diagram: {
            title: 'Probe up, back off',
            alt: 'A chart of the concurrency limit over time: it rises slowly while latency is flat, drops sharply when latency rises, then rises again.',
            art: `
  limit
   40 |            /|
   30 |         /   |        /
   20 |      /      |     /
   10 |   /         |__/
      +-------------------------------> time
        latency flat -> +1   latency up -> cut
`,
          },
          pros: [
            'No manual tuning per service and per instance size.',
            'Reacts to slow dependencies and noisy neighbours automatically.',
            'Keeps latency low under overload.',
          ],
          cons: [
            'Harder to predict and debug than a fixed number.',
            'Can oscillate or react to latency noise.',
            'Needs good latency signals, which batch or very mixed workloads may not give.',
          ],
          useCases: ['Large microservice fleets with changing instance sizes.', 'Services whose capacity depends on downstream health.'],
          avoidWhen: 'Avoid it on endpoints with naturally wide latency spread (fast cache hits mixed with slow misses) without separating them first.',
        },
        {
          name: 'Cost-based (weighted) limits',
          plain: 'Charge each request a cost based on how much work it does, and limit the total cost instead of the request count.',
          how: [
            'Assign a cost per request: fixed per endpoint, or computed (for example a GraphQL query’s field count).',
            'Take `cost` tokens from the bucket instead of 1.',
            'Return the cost and remaining budget in headers so clients can plan.',
            'Refund the difference if the actual cost was lower than estimated.',
          ],
          diagram: {
            title: 'Bucket of points, not requests',
            alt: 'A bucket holds 1000 points and refills at 50 points per second. A simple read costs 1 point, a list costs 10 and a large GraphQL query costs 250.',
            art: `
  bucket 1000 points, refill 50/s
  GET /order/42            cost   1
  GET /orders?limit=100    cost  10
  GraphQL: 50 orders x 5 lines x fields  cost 250
  remaining = 1000 - 261 = 739
`,
          },
          pros: [
            'Matches limits to real resource use.',
            'Stops a client from doing huge work with few requests.',
            'Natural fit for GraphQL and batch APIs (Shopify limits some APIs by calculated query cost).',
          ],
          cons: ['Costs must be estimated and kept up to date.', 'Harder for clients to predict.', 'Estimation itself has a CPU cost.'],
          useCases: ['GraphQL APIs.', 'Bulk and search endpoints with very different costs.'],
          avoidWhen: 'Avoid it for simple CRUD APIs where costs are similar; a request count is easier for everyone.',
        },
        {
          name: 'Priority load shedding',
          plain: 'When the whole system is overloaded, drop less important traffic first so critical requests still succeed.',
          how: [
            'Label requests by priority: critical (payments), normal, low (analytics, test mode).',
            'Measure overall load: worker use, queue length, or a fleet-wide counter.',
            'Above a threshold, reject the lowest priority first, then the next.',
            'Stripe describes reserving fleet capacity for critical methods such as creating charges, and shedding lower-priority traffic when workers back up.',
          ],
          diagram: {
            title: 'Shed from the bottom',
            alt: 'As utilisation rises past 70, 85 and 95 percent, the system starts rejecting low-priority, then normal, then all but critical traffic.',
            art: `
  utilisation   shed
     < 70%      nothing
     70-85%     low (analytics, test mode)
     85-95%     + normal reads
     > 95%      everything except critical (payments)
`,
          },
          pros: [
            'Keeps the most valuable operations working during incidents.',
            'Works regardless of which client caused the load.',
            'Complements per-client rate limits.',
          ],
          cons: [
            'Requires every request to carry a trustworthy priority.',
            'Low-priority clients see errors even when they did nothing wrong.',
            'Thresholds need testing under real load.',
          ],
          useCases: ['Payment, checkout and login paths that must survive overload.', 'Multi-tenant platforms during incidents.'],
          avoidWhen: 'Avoid it as a replacement for capacity planning; shedding should be rare.',
        },
      ],
    },
    {
      name: 'Policies, clients and rollout',
      intro:
        'A limiter only works well if **limits match customers’ plans, clients know how to react, and new rules are tested safely**. These strategies cover the parts outside the algorithm.',
      strategies: [
        {
          name: 'Quotas and tiers (per plan, per key, hierarchical)',
          plain: 'Give each customer plan its own limits, and layer limits so a tenant, its users and its endpoints each have a cap.',
          how: [
            'Map plans to rules: free 60/min, pro 1,000/min, enterprise custom.',
            'Layer keys: per tenant, per user within the tenant, per endpoint.',
            'Check all applicable rules; reject if any is exceeded.',
            'Add long-period quotas (per day or month) for billing alongside short-period rate limits for protection.',
          ],
          diagram: {
            title: 'Nested limits',
            alt: 'A tenant has 5,000 requests per minute. Each user in it has 500 per minute. The expensive export endpoint has 10 per minute per tenant. A request must pass all three.',
            art: `
  tenant acme        5,000 / min   (plan: pro)
    user u1            500 / min
    user u2            500 / min
    route /export       10 / min per tenant
  request passes only if every level has room
`,
          },
          pros: [
            'Limits match what customers pay for.',
            'Inner limits stop one user using a whole tenant’s share.',
            'Clear upgrade path for customers who need more.',
          ],
          cons: [
            'Several checks per request (more store calls).',
            'Rule sets grow and need a control plane.',
            'Customers find nested limits confusing without good docs and headers.',
          ],
          useCases: [
            'SaaS APIs with paid plans (GitHub, for example, documents 60/hour unauthenticated and 5,000/hour for authenticated users).',
            'Internal platforms with per-team budgets.',
          ],
          avoidWhen: 'Avoid many layers for small internal APIs; one per-client limit is usually enough.',
        },
        {
          name: '429 responses, Retry-After and rate limit headers',
          plain: 'Tell clients clearly that they were limited, how much budget is left and when to try again.',
          how: [
            'Return `429 Too Many Requests` (RFC 6585) for client-over-limit; `503` for server overload.',
            'Add `Retry-After` with seconds or a date.',
            'Add remaining-budget headers on every response, such as `x-ratelimit-remaining` and `x-ratelimit-reset` (GitHub), or the IETF draft `RateLimit` and `RateLimit-Policy` fields.',
            'Document the limits and the headers in the API docs.',
          ],
          diagram: {
            title: 'A helpful rejection',
            alt: 'An HTTP 429 response with Retry-After 12, limit 100, remaining 0 and reset in 12 seconds, plus a JSON error message.',
            art: `
  HTTP/1.1 429 Too Many Requests
  Retry-After: 12
  x-ratelimit-limit: 100
  x-ratelimit-remaining: 0
  x-ratelimit-reset: 1717236912
  {"error":"rate_limited","retry_after":12}
`,
          },
          pros: [
            'Well-behaved clients slow down before hitting the limit.',
            'Fewer support tickets: errors explain themselves.',
            'Standard status codes work with existing retry libraries.',
          ],
          cons: [
            'Headers reveal limits to attackers (usually acceptable).',
            'Computing remaining and reset adds a little work.',
            'Header names are not yet standard across APIs.',
          ],
          useCases: ['Every public API with limits.', 'Internal APIs used by many teams.'],
          avoidWhen: 'Avoid returning `500` or silently dropping requests for limits; clients will retry harder.',
        },
        {
          name: 'Client-side throttling and backoff with jitter',
          plain: 'Clients slow themselves down: they honour `Retry-After`, and retry with growing, random delays instead of all at once.',
          how: [
            'On `429` or `503`, wait `Retry-After` if present.',
            'Otherwise wait a random time between 0 and `base × 2^attempt` (full jitter), capped.',
            'Limit the number of retries and use a retry budget across the client.',
            'Optionally limit locally before sending, using the remaining-budget headers.',
          ],
          diagram: {
            title: 'Synchronised retries vs jitter',
            alt: 'One thousand clients are rejected at the same moment. Retrying every second sends 1,000 requests in each second and 400 clients give up. Exponential backoff with full jitter spreads retries out, peaks at 676 per second and all clients eventually succeed.',
            art: `
  1,000 clients rejected at t=0, server admits 100/s
  retry every 1 s : 1000 1000 1000 ... gave up 400
  backoff + jitter: spread out, peak 676/s, gave up 0
  attempts: 4,500 vs 2,427 (lab)
`,
          },
          pros: ['Turns a retry storm into a spread-out trickle.', 'Fewer total attempts and more eventual successes.', 'Cheap to add in SDKs you ship.'],
          cons: [
            'You cannot force third-party clients to do it.',
            'Long backoff adds user-visible delay.',
            'Retries still add load; budgets are needed to cap them.',
          ],
          useCases: ['Official SDKs and internal client libraries.', 'Batch jobs calling rate-limited APIs.'],
          avoidWhen: 'Avoid retrying non-idempotent requests (such as payments) without idempotency keys.',
        },
        {
          name: 'Shadow mode (dry-run) rollout of rules',
          plain: 'Run a new limit in "count and log only" mode first, to see who would be limited before you enforce it.',
          how: [
            'Deploy the rule with enforcement off (Envoy’s ratelimit service has a shadow mode, for example).',
            'Record "would have limited" events per client and endpoint.',
            'Review: are these abusers, or legitimate heavy users and batch jobs?',
            'Enforce gradually, and tell affected customers first.',
          ],
          diagram: {
            title: 'Measure before you block',
            alt: 'A new rule runs in shadow mode for a week. Logs show three clients would have been limited, one an abuser and two legitimate batch jobs. The rule is adjusted and then enforced.',
            art: `
  week 1  rule 1,000/min SHADOW: log only
          would-limit: bot-7, acme-batch, beta-sync
  review  acme-batch + beta-sync = paying customers
  week 2  raise their tier, enforce for everyone
`,
          },
          pros: ['Avoids blocking real customers by surprise.', 'Gives data to choose sensible limits.', 'Low risk way to change limits.'],
          cons: ['Delays protection while the rule is only logging.', 'Needs good logging and someone to review it.', 'Counting still costs store operations.'],
          useCases: ['Introducing or tightening any customer-facing limit.', 'Migrating from one limiter or algorithm to another.'],
          avoidWhen: 'Avoid waiting for shadow data during an active attack; enforce an emergency rule immediately.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Clients retry 429s immediately (retry storm)',
      plain:
        'Rejected clients retry at once, in a tight loop or on a fixed interval. The limiter now spends its effort rejecting retries, the store sees several times the normal load, and the clients still fail.',
      symptom:
        'Rejected request counts are many times the accepted ones; limiter store CPU and latency rise; the same clients appear thousands of times per minute.',
      detect: 'Track the ratio of 429s to accepted requests per client and the number of attempts per logical operation (via request IDs or idempotency keys).',
      prevent:
        'Always send `Retry-After`; ship SDKs with exponential backoff, full jitter and retry budgets; cache "denied until" locally at the gateway for very abusive keys so they do not hit the store.',
      fix: 'Add a short local deny cache for the noisiest keys, block or tarpit clients that ignore `Retry-After`, and contact the owners of misbehaving integrations.',
      diagram: {
        title: 'Rejections multiply load',
        alt: 'One thousand clients each retry every second after a 429. The server keeps seeing 1,000 requests per second while it can only accept 100, so 400 clients give up after six attempts.',
        art: `
  t=0   1000 rejected
  t=1   1000 retry -> 100 ok, 900 rejected
  t=2    900 retry -> 100 ok, 800 rejected
  ...    the limiter is busy saying "no"
  with jitter: peak 676/s, 0 clients give up (lab)
`,
      },
    },
    {
      name: 'Read-then-write race lets bursts through',
      plain:
        'The limiter reads the count, checks it, then writes the new value in separate steps. Concurrent requests read the same old value, all pass, and their writes overwrite each other.',
      symptom: 'A client sends a burst and gets far more than its limit accepted; the stored count is lower than the number of requests actually served.',
      detect:
        'Compare accepted requests per key (from access logs) with the limit, especially for bursty clients; load test with many concurrent requests on one key.',
      prevent:
        'Use atomic operations only: `INCR`, a Lua script run with `EVAL`/`EVALSHA`, or compare-and-swap; in process, use a lock or atomic integer per key.',
      fix: 'Replace the GET/SET logic with a single atomic script, and add a concurrency test to CI.',
    },
    {
      name: 'Clock skew between nodes breaks windows and refills',
      plain:
        'Each server uses its own clock to compute window numbers or token refills. If clocks differ by seconds, servers disagree about which window it is, and refills can be computed as negative or too large.',
      symptom: 'Limits behave differently depending on which server handled the request; occasional bursts allowed or clients limited too early.',
      detect: 'Monitor clock offset on all hosts (NTP or chrony metrics); log the timestamp each limiter used next to the server ID.',
      prevent:
        'Use the store’s clock (for example Redis `TIME` inside the Lua script) so all decisions use one time source, and keep NTP healthy; clamp negative elapsed times to zero.',
      fix: 'Switch the script to the store’s time, fix NTP on the drifting hosts, and reset affected keys.',
    },
    {
      name: 'Cost-blind limits let cheap-looking requests overload the backend',
      plain:
        'Every request counts as 1, but some requests (exports, big searches, deep GraphQL queries) cost thousands of times more. A client stays under its request limit while using most of the database.',
      symptom: 'Database or CPU saturation while no client is near its request limit; slow queries all come from a few clients.',
      detect: 'Measure resource use (DB time, CPU time) per client and endpoint, not just request counts; alert when one client’s share is large.',
      prevent: 'Weight expensive endpoints with cost-based limits, add per-endpoint concurrency limits, and cap page sizes and query depth.',
      fix: 'Add an emergency per-endpoint concurrency cap, then introduce cost weights and tell heavy clients about them.',
    },
    {
      name: 'One shared bucket lets a noisy tenant starve others',
      plain:
        'A limit is set for the whole service or a whole partner integration, but not per tenant. One tenant’s spike uses the entire budget and every other tenant gets 429s.',
      symptom: 'Many unrelated customers report 429s at the same time while total traffic looks normal; one tenant’s traffic has jumped.',
      detect: 'Break down accepted and rejected requests by tenant inside every shared limit; alert when one tenant takes most of a shared bucket.',
      prevent: 'Add per-tenant limits inside the shared one (hierarchical limits), or fair queuing that gives each tenant a share before anyone gets more.',
      fix: 'Add a temporary per-tenant cap for the noisy tenant and raise the shared limit if capacity allows.',
    },
    {
      name: 'Leaky-bucket queue adds hidden latency and wasted work',
      plain:
        'A queueing limiter delays requests instead of rejecting them. When the queue is long, requests wait past the client’s timeout, the client gives up and retries, but the server still processes the old request later.',
      symptom:
        'Latency rises in steps while error rates look fine; duplicate requests and timeouts at clients; servers busy with requests nobody is waiting for.',
      detect: 'Measure time spent waiting in the limiter queue separately from processing time; track requests completed after the client disconnected.',
      prevent:
        'Keep queues short (the burst setting), reject instead of queueing for interactive traffic (`nodelay` in NGINX), and drop queued requests whose deadline has passed.',
      fix: 'Shrink the queue or switch to reject mode, and propagate client deadlines so servers skip expired work.',
    },
    {
      name: 'New rule blocks legitimate traffic on rollout',
      plain:
        'A new or tighter limit goes live without being measured first. It hits a nightly batch job, a big customer’s sync tool or an internal service that nobody knew sent that much.',
      symptom: 'A spike of 429s right after a config change, concentrated on a few legitimate clients; customer escalations about failed jobs.',
      detect: 'Alert on sudden changes in 429 rates per rule and per client after config deploys; tag metrics with the rule version.',
      prevent: 'Run new rules in shadow mode first, review who would be limited, announce changes, and roll out gradually by percentage or by tier.',
      fix: 'Roll the rule back (config should be versioned and quickly reversible), add exceptions or higher tiers for the affected clients, then re-enable.',
    },
  ],
  matrix: {
    caption:
      'Rate limiting strategies compared. Latency means added latency per request; consistency means how exact the limit is across servers. Figures are approximate.',
    rows: [
      {
        strategy: 'Token bucket',
        latency: 'Tiny (2 numbers)',
        consistency: 'Exact if atomic',
        complexity: 'Low',
        cost: 'Low memory',
        bestFor: 'Most API limits',
      },
      {
        strategy: 'Leaky bucket',
        latency: 'Queue adds delay',
        consistency: 'Smooth output',
        complexity: 'Low',
        cost: 'Queue memory',
        bestFor: 'Fragile downstreams',
      },
      {
        strategy: 'Fixed window',
        latency: 'Tiny (1 INCR)',
        consistency: '2x burst at boundary',
        complexity: 'Lowest',
        cost: 'Lowest',
        bestFor: 'Daily or monthly quotas',
      },
      {
        strategy: 'Sliding window log',
        latency: 'Grows with limit',
        consistency: 'Exact',
        complexity: 'Medium',
        cost: 'One entry per request',
        bestFor: 'Low, strict limits',
      },
      {
        strategy: 'Sliding window counter',
        latency: 'Tiny (2 counters)',
        consistency: 'Close (lab: 1.4% differ)',
        complexity: 'Low',
        cost: 'Low memory',
        bestFor: 'High-scale per-key limits',
      },
      {
        strategy: 'GCRA',
        latency: 'Tiny (1 number)',
        consistency: 'Exact if atomic',
        complexity: 'Medium (maths)',
        cost: 'Lowest memory',
        bestFor: 'Precise Retry-After',
      },
      {
        strategy: 'Local limiter',
        latency: 'Microseconds',
        consistency: 'Per node only',
        complexity: 'Low',
        cost: 'None extra',
        bestFor: 'Server self-protection',
      },
      {
        strategy: 'Redis distributed',
        latency: '+1 store round trip',
        consistency: 'Exact across fleet',
        complexity: 'Medium',
        cost: 'Redis cluster',
        bestFor: 'Per-customer API limits',
      },
      {
        strategy: 'Token lease',
        latency: 'Near local',
        consistency: 'Bounded by idle tokens',
        complexity: 'High',
        cost: 'Fewer store calls',
        bestFor: 'Very hot keys',
      },
      {
        strategy: 'Edge / gateway limits',
        latency: 'Small, early',
        consistency: 'Per product rules',
        complexity: 'Low to medium',
        cost: 'Product fees',
        bestFor: 'Abuse, bots, public APIs',
      },
      {
        strategy: 'Concurrency limiter',
        latency: 'Bounded by design',
        consistency: 'Per server',
        complexity: 'Low',
        cost: 'None extra',
        bestFor: 'Slow or heavy endpoints',
      },
      {
        strategy: 'Adaptive concurrency',
        latency: 'Keeps latency low',
        consistency: 'Limit moves over time',
        complexity: 'Medium to high',
        cost: 'Library',
        bestFor: 'Large microservice fleets',
      },
      {
        strategy: 'Cost-based limits',
        latency: 'Cost estimate per call',
        consistency: 'As good as the costs',
        complexity: 'Medium',
        cost: 'Estimation CPU',
        bestFor: 'GraphQL, bulk APIs',
      },
      {
        strategy: 'Priority shedding',
        latency: 'Protects critical paths',
        consistency: 'Fleet-wide signal',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Incidents, overload',
      },
      {
        strategy: 'Quotas and tiers',
        latency: 'One check per level',
        consistency: 'As the store',
        complexity: 'Medium (control plane)',
        cost: 'More store calls',
        bestFor: 'Paid plans, multi-tenant',
      },
      {
        strategy: '429 + headers',
        latency: 'None',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'None',
        bestFor: 'Every public API',
      },
      {
        strategy: 'Client backoff + jitter',
        latency: 'Delay at client',
        consistency: 'n/a',
        complexity: 'Low in SDKs',
        cost: 'None',
        bestFor: 'Avoiding retry storms',
      },
      {
        strategy: 'Shadow mode rollout',
        latency: 'None (log only)',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Store calls, logs',
        bestFor: 'Changing limits safely',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A distributed limiter is a shared counter, so it faces the usual choice. A single central store gives an **exact (consistent)** limit, but if the store is unreachable (a partition) you must choose: reject (consistency, and an outage) or allow (availability, and no limit). Most teams **fail open** with a local limit as a backstop.',
      'In normal operation (the PACELC "else" branch) the trade-off is **latency vs accuracy**: a round trip per request for an exact count, or local and leased tokens for speed with some over- or under-admission.',
      'Across regions, a single global counter adds cross-region latency to every request. Common choices are per-region shares of the limit, or local counting with asynchronous replication, which can overshoot by roughly rate × replication lag.',
      'Rate limits rarely need perfect accuracy: allowing 102 instead of 100 is usually fine. Choose exactness only where it matters (billing quotas, security limits like login attempts).',
    ],
  },
  tools: [
    {
      name: 'Envoy (local and global rate limiting)',
      type: 'Open source',
      pickWhen:
        'You already run Envoy or a mesh based on it: the local filter is a token bucket per instance, and the global filter calls an external rate limit service.',
      avoidWhen: 'You have no proxy layer and only need a limit inside one application.',
    },
    {
      name: 'envoyproxy/ratelimit',
      type: 'Open source',
      pickWhen: 'You want a Redis-backed global rate limit service with descriptor-based rules and shadow mode, used with Envoy.',
      avoidWhen: 'You need algorithms other than its built-in windowed counters, or you do not use Envoy.',
    },
    {
      name: 'NGINX limit_req / limit_conn',
      type: 'Open source',
      pickWhen: 'Per-IP or per-key request rate (leaky bucket with `burst` and `nodelay`) and connection limits at an NGINX edge.',
      avoidWhen: 'You need one shared limit across many NGINX instances; zones are per instance.',
    },
    {
      name: 'Redis (INCR, Lua scripts)',
      type: 'Open source',
      pickWhen: 'You build your own distributed limiter: atomic `INCR` with `EXPIRE`, or Lua scripts for token buckets, sliding windows and GCRA.',
      avoidWhen: 'You cannot run Redis with high availability; a limiter store outage needs a planned fail-open path.',
    },
    {
      name: 'Amazon API Gateway throttling',
      type: 'Managed cloud',
      pickWhen: 'APIs on AWS that need account, stage, method and usage-plan limits without running anything; it uses a token bucket.',
      avoidWhen: 'You need exact per-customer limits; AWS describes throttling as best-effort targets rather than guaranteed ceilings.',
    },
    {
      name: 'Cloudflare rate limiting rules',
      type: 'Managed cloud',
      pickWhen: 'You want to stop abusive traffic at the edge by IP, header, path or other request properties before it reaches your origin.',
      avoidWhen: 'Limits depend on account state only your application knows.',
    },
    {
      name: 'Netflix concurrency-limits',
      type: 'Library',
      pickWhen: 'JVM services that should discover their own concurrency limit from latency (Vegas, Gradient2 and other algorithms).',
      avoidWhen: 'You need per-customer quotas; it protects a server’s capacity, not customer contracts.',
    },
    {
      name: 'Bucket4j',
      type: 'Library',
      pickWhen: 'Java applications that want token buckets in memory, or backed by Redis, Hazelcast or a database through its integrations.',
      avoidWhen: 'Non-JVM stacks, or when the limit already lives in a gateway.',
    },
  ],
  companies: [
    {
      company: 'Stripe',
      what: 'Describes four kinds of limiters in production: a **request rate limiter**, a **concurrent requests limiter** (for example "only 20 API requests in progress at the same time"), a **fleet usage load shedder** that reserves capacity for critical methods such as creating charges, and a **worker utilization load shedder**. It uses the token bucket algorithm, implemented with Redis, and designs the middleware to fail open if the limiter breaks.',
      source: { title: 'Stripe blog: Scaling your API with rate limiters', url: 'https://stripe.com/blog/rate-limiters' },
    },
    {
      company: 'Cloudflare',
      what: 'Built its rate limiting on a **sliding window counter** stored in memcached clusters (via Twemproxy) in each PoP, because only `GET`, `SET` and `INCR` were available atomically. It reports that in an analysis of 400 million requests from 270,000 sources, 0.003% of requests were wrongly allowed or limited.',
      source: {
        title: 'Cloudflare blog: How we built rate limiting capable of scaling to millions of domains',
        url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/',
      },
    },
    {
      company: 'GitHub',
      what: 'Documents a primary REST API limit of **60 requests per hour** for unauthenticated requests (by IP) and **5,000 per hour** for authenticated users, plus secondary limits. Responses carry `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-used` and `x-ratelimit-reset`; clients are told to wait for `retry-after` when it is present.',
      source: { title: 'GitHub Docs: Rate limits for the REST API', url: 'https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api' },
    },
    {
      company: 'Shopify',
      what: 'States that most of its API rate limits are enforced with a **leaky bucket** algorithm, where each app has a bucket sized by the API and plan, and some APIs are limited by **calculated query cost** rather than request count.',
      source: { title: 'Shopify: API limits', url: 'https://shopify.dev/docs/api/usage/limits' },
    },
  ],
  lab: {
    title: 'Seven rate limiting behaviours in numbers: boundary bursts, fair bursts, approximation error, races, leases, concurrency, retries',
    goal: 'Run five algorithms on the same traffic, measure how close the sliding window counter is to an exact log, see why non-atomic updates fail, size token leases, watch a concurrency limit keep latency bounded, and compare retry policies after 429s. A deterministic simulation, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'A few seconds of CPU (section 3 simulates about 2 million requests).'],
    file: {
      name: 'rate_limit_lab.py',
      code: `# Rate limiting behaviours in one deterministic simulation (standard library only).
# 1 boundary burst per algorithm  2 bursty but fair client  3 sliding counter accuracy
# 4 Redis race: GET+SET vs atomic INCR  5 token leases  6 concurrency limit and Little's law  7 retries after 429
import random
from collections import deque

rng = random.Random(5)
LIMIT, WINDOW = 100, 60.0


class FixedWindow:
    def __init__(self):
        self.win, self.count = -1, 0

    def allow(self, t):
        w = int(t // WINDOW)
        if w != self.win:
            self.win, self.count = w, 0
        if self.count < LIMIT:
            self.count += 1
            return True
        return False


class SlidingLog:
    def __init__(self):
        self.log = deque()

    def allow(self, t):
        while self.log and self.log[0] <= t - WINDOW:
            self.log.popleft()
        if len(self.log) < LIMIT:
            self.log.append(t)
            return True
        return False


class SlidingCounter:
    def __init__(self):
        self.win, self.cur, self.prev = -1, 0, 0

    def allow(self, t):
        w = int(t // WINDOW)
        if w != self.win:
            self.prev = self.cur if w == self.win + 1 else 0
            self.win, self.cur = w, 0
        frac = (t % WINDOW) / WINDOW
        if self.prev * (1 - frac) + self.cur < LIMIT:
            self.cur += 1
            return True
        return False


class TokenBucket:
    def __init__(self, cap=LIMIT, rate=LIMIT / WINDOW):
        self.cap, self.rate, self.tokens, self.last = cap, rate, cap, 0.0

    def allow(self, t):
        self.tokens = min(self.cap, self.tokens + (t - self.last) * self.rate)
        self.last = t
        if self.tokens >= 1:
            self.tokens -= 1
            return True
        return False


class LeakyBucket:
    # queue of size 10, drained at LIMIT/WINDOW per second; returns (accepted, wait seconds)
    def __init__(self, size=10, rate=LIMIT / WINDOW):
        self.size, self.rate, self.level, self.last = size, rate, 0.0, 0.0

    def allow(self, t):
        self.level = max(0.0, self.level - (t - self.last) * self.rate)
        self.last = t
        if self.level + 1 <= self.size:
            self.level += 1
            return True
        return False


def max_in_any_window(times, span=WINDOW):
    best, q = 0, deque()
    for t in times:
        q.append(t)
        while q[0] <= t - span:
            q.popleft()
        best = max(best, len(q))
    return best


ALGOS = [("fixed window", FixedWindow), ("sliding window log", SlidingLog), ("sliding window counter", SlidingCounter),
         ("token bucket (cap 100)", TokenBucket), ("leaky bucket (queue 10)", LeakyBucket)]

print("1) Limit 100 requests/minute. Client sends 150 at t=59.0-59.9 s, then 150 at t=60.0-60.9 s")
burst = [59 + i / 150.0 for i in range(150)] + [60 + i / 150.0 for i in range(150)]
print("  %-24s %8s %22s" % ("algorithm", "allowed", "max in any 60 s window"))
for name, cls in ALGOS:
    lim = cls()
    ok = [t for t in burst if lim.allow(t)]
    print("  %-24s %8d %22d" % (name, len(ok), max_in_any_window(ok)))

print()
print("2) A fair client: 80 requests/minute on average, sent in bursts of 20 every 15 s, for 10 minutes")
fair = []
for k in range(40):
    fair += [k * 15 + i * 0.05 for i in range(20)]
print("  %-24s %10s" % ("algorithm", "rejected"))
for name, cls in ALGOS:
    lim = cls()
    rej = sum(1 for t in fair if not lim.allow(t))
    print("  %-24s %9.1f%%" % (name, 100.0 * rej / len(fair)))

print()
print("3) Is this client over 100/minute right now? Exact sliding log vs sliding window counter")
print("   2,000 clients at 10-200 requests/minute (random arrivals), 10 minutes each, all requests counted")
wrong = total = 0
err = 0.0
for c in range(2000):
    rate = rng.uniform(10, 200) / 60.0
    t, times = 0.0, []
    while t < 600:
        t += rng.expovariate(rate)
        times.append(t)
    log, counts = deque(), {}
    for t in times:
        while log and log[0] <= t - WINDOW:
            log.popleft()
        log.append(t)
        w = int(t // WINDOW)
        counts[w] = counts.get(w, 0) + 1
        est = counts.get(w - 1, 0) * (1 - (t % WINDOW) / WINDOW) + counts[w]
        if (len(log) > LIMIT) != (est > LIMIT):
            wrong += 1
        err += abs(est - len(log)) / len(log)
        total += 1
print("  requests %d, over-limit decisions that differ %d (%.2f%%), mean rate error %.1f%%" % (total, wrong, 100.0 * wrong / total, 100.0 * err / total))

print()
print("4) Shared counter, limit 100: 8 gateway workers check at the same moment, 25 rounds (200 requests)")
for mode in ["GET then SET", "atomic INCR"]:
    n, allowed = 0, 0
    for rnd in range(25):
        if mode == "GET then SET":
            seen = [n] * 8
            for v in seen:
                if v < LIMIT:
                    allowed += 1
            n = seen[-1] + 1
        else:
            for w in range(8):
                n += 1
                if n <= LIMIT:
                    allowed += 1
    print("  %-13s allowed %3d of 200, counter ends at %3d" % (mode, allowed, n))

print()
print("5) Token leases: 20 nodes share 10,000 req/s for one key; each node asks the central store for a batch")
for lease in [1, 10, 100, 500]:
    calls = 10000.0 / lease
    stranded = 20 * lease
    print("  lease %4d tokens: central calls/s %7.0f   tokens idle in node caches up to %5d" % (lease, calls, stranded))

print()
print("6) 8 workers, 40 ms per request (capacity 200 req/s), 250 req/s arrive for 10 s")
for cap in [None, 16]:
    t, free, done, rejected, lat = 0.0, [0.0] * 8, 0, 0, []
    inflight = []
    arrivals = []
    while t < 10:
        t += rng.expovariate(250)
        arrivals.append(t)
    for a in arrivals:
        inflight = [e for e in inflight if e > a]
        if cap is not None and len(inflight) >= cap:
            rejected += 1
            continue
        k = min(range(8), key=lambda j: free[j])
        start = max(a, free[k])
        free[k] = start + 0.04
        inflight.append(free[k])
        lat.append(free[k] - a)
    lat.sort()
    label = "no limit" if cap is None else "limit %d in flight" % cap
    print("  %-20s served %4d  rejected %4d  p50 %6.0f ms  p99 %6.0f ms" % (label, len(lat), rejected, 1000 * lat[len(lat) // 2], 1000 * lat[int(len(lat) * 0.99)]))
print("  Little's law: 200 req/s x 0.04 s = 8 busy workers; a limit of 16 leaves room for 8 queued")

print()
print("7) 1,000 clients get 429 at t=0; the server admits 100 requests/s; each client retries up to 6 times")
for policy in ["retry every 1 s", "exp backoff + full jitter"]:
    per_sec, gave_up = {}, 0
    for c in range(1000):
        t, ok = 0.0, False
        for attempt in range(6):
            if policy == "retry every 1 s":
                t += 1.0
            else:
                t += rng.uniform(0, min(32, 2 * 2 ** attempt))
            s = int(t)
            per_sec[s] = per_sec.get(s, 0) + 1
            if per_sec[s] <= 100:
                ok = True
                break
        if not ok:
            gave_up += 1
    peak = max(per_sec.values())
    print("  %-26s peak %4d req/s  attempts %5d  gave up %4d" % (policy, peak, sum(per_sec.values()), gave_up))
print("done")`,
    },
    run: 'python3 rate_limit_lab.py',
    expect: [
      'fixed window                  200                    200',
      'sliding window log            100                    100',
      'requests 2060962, over-limit decisions that differ 29471 (1.43%), mean rate error 2.7%',
      'GET then SET  allowed 200 of 200, counter ends at  25',
      'limit 16 in flight   served 2005  rejected  567  p50     71 ms  p99     80 ms',
      'exp backoff + full jitter  peak  676 req/s  attempts  2427  gave up    0',
      'done',
    ],
    sample: `1) Limit 100 requests/minute. Client sends 150 at t=59.0-59.9 s, then 150 at t=60.0-60.9 s
  fixed window                  200                    200
  sliding window log            100                    100
  sliding window counter        102                    102
  token bucket (cap 100)        103                    103
  leaky bucket (queue 10)        13                     13
2) A fair client: 80 requests/minute on average, sent in bursts of 20 every 15 s, for 10 minutes
  fixed window                   0.0%
  sliding window log             0.0%
  sliding window counter         0.0%
  token bucket (cap 100)         0.0%
  leaky bucket (queue 10)       45.0%
3) Is this client over 100/minute right now? Exact sliding log vs sliding window counter
  requests 2060962, over-limit decisions that differ 29471 (1.43%), mean rate error 2.7%
4) Shared counter, limit 100: 8 gateway workers check at the same moment, 25 rounds (200 requests)
  GET then SET  allowed 200 of 200, counter ends at  25
  atomic INCR   allowed 100 of 200, counter ends at 200
5) Token leases: 20 nodes share 10,000 req/s for one key; each node asks the central store for a batch
  lease    1 tokens: central calls/s   10000   tokens idle in node caches up to    20
  lease  100 tokens: central calls/s     100   tokens idle in node caches up to  2000
6) 8 workers, 40 ms per request (capacity 200 req/s), 250 req/s arrive for 10 s
  no limit             served 2501  rejected    0  p50   1295 ms  p99   2551 ms
  limit 16 in flight   served 2005  rejected  567  p50     71 ms  p99     80 ms
7) 1,000 clients get 429 at t=0; the server admits 100 requests/s; each client retries up to 6 times
  retry every 1 s            peak 1000 req/s  attempts  4500  gave up  400
  exp backoff + full jitter  peak  676 req/s  attempts  2427  gave up    0
done`,
    observe: [
      'At a window boundary the fixed window let **200** requests through in about 2 seconds for a limit of 100; the log allowed exactly 100 and the sliding counter and token bucket close to it.',
      'The leaky bucket with a small queue rejected 45% of a client that averaged only 80 per minute, because it sent bursts of 20; the token bucket accepted all of them.',
      'The sliding window counter disagreed with the exact log on about 1.4% of over-limit decisions, with a mean rate error under 3%, using two counters instead of a full log.',
      'Non-atomic `GET` then `SET` let **all 200** requests through and left the counter at 25; atomic `INCR` allowed exactly 100.',
      'Without a concurrency limit, 25% overload pushed p99 latency to about 2.5 s for everyone; a cap of 16 in flight rejected the excess and kept p99 at 80 ms.',
      'Fixed 1-second retries kept the server at 1,000 attempts per second and 400 clients gave up; backoff with full jitter needed fewer attempts and every client got through.',
    ],
    tryNext: [
      'In section 1, raise the token bucket capacity to 200 and see the burst it allows.',
      'In section 2, increase the leaky bucket size from 10 to 20 and watch rejections fall.',
      'In section 6, change the cap from 16 to 9 and to 40, and compare rejections with p99 latency.',
      'In section 7, honour a server-provided `Retry-After` of 10 s with jitter and compare the peak.',
    ],
    realTool: {
      title: 'Optional: NGINX limit_req in reject mode and queue mode, returning 429 (Docker)',
      prereqs: ['Docker with the Compose plugin.', 'Port 8080 free.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  limiter:
    image: nginx:1.27
    ports: ["8080:80"]
    volumes: ["./limit.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [origin]
  origin:
    image: hashicorp/http-echo
    command: ["-text=ok"]
`,
        },
        {
          name: 'limit.conf',
          lang: 'nginx',
          code: `limit_req_zone $binary_remote_addr zone=perip:10m rate=2r/s;
limit_req_status 429;

server {
    listen 80;

    # reject mode: up to 5 extra requests at once, the rest get 429
    location / {
        limit_req zone=perip burst=5 nodelay;
        proxy_pass http://origin:5678;
    }

    # queue mode: extra requests wait and are released at 2 per second
    location /queued/ {
        limit_req zone=perip burst=5;
        proxy_pass http://origin:5678/;
    }
}
`,
        },
      ],
      run: [
        'docker compose up -d',
        'for i in $(seq 1 12); do curl -s -o /dev/null -w "%{http_code} " localhost:8080/; done; echo',
        'sleep 3',
        'for i in $(seq 1 12); do curl -s -o /dev/null -w "%{http_code} " localhost:8080/; done; echo',
        'sleep 5',
        'time (for i in $(seq 1 6); do curl -s -o /dev/null localhost:8080/queued/; done)',
        'docker compose down',
      ],
      expected: [
        'The first loop shows about six `200` responses (one plus a burst of 5) followed by `429`s.',
        'After waiting 3 s, a few more `200`s appear because the bucket drained at 2 requests per second.',
        'The queued loop returns only `200`s but takes roughly 2 to 3 seconds, because NGINX delays requests to 2 per second instead of rejecting them.',
        'Raising `rate` or `burst` in `limit.conf` and running `docker compose restart limiter` changes how many succeed.',
      ],
    },
  },
  math: {
    question:
      'A public API has 2 million API keys, about 20% active in any minute, and 50,000 requests/s at peak. The limit is 1,000 requests per minute per key. Compare memory for a sliding window counter vs a sliding window log, size Redis, and see what token leases and a fixed window would change.',
    assumptions: [
      'Each Redis counter key costs about 100 bytes including overhead; each sorted-set entry about 16 bytes of data (approximation; real overhead is higher).',
      'Worst case for the log: every active key at its full limit, so 1,000 timestamps each.',
      'One atomic script call per request; keys spread evenly over 4 Redis shards.',
      'Token leases of 50 tokens are used only for the hottest keys, assumed here to carry all traffic to show the upper bound of the saving.',
    ],
    steps: [
      { say: 'Active keys in a minute: 20% of 2 million', expr: '2000000 * 0.2', value: 400000, unit: 'keys' },
      { say: 'Sliding window counter memory: 2 counters × 100 bytes per active key, in MB', expr: 's1 * 2 * 100 / 1000000', value: 80, unit: 'MB' },
      {
        say: 'Sliding window log memory (worst case): 1,000 entries × 16 bytes per active key, in MB',
        expr: 's1 * 1000 * 16 / 1000000',
        value: 6400,
        unit: 'MB',
      },
      { say: 'How much more memory the log needs', expr: 's3 / s2', value: 80, unit: 'x' },
      { say: 'Redis operations per shard at peak', expr: '50000 / 4', value: 12500, unit: 'ops/s' },
      { say: 'Central calls with 50-token leases', expr: '50000 / 50', value: 1000, unit: 'calls/s' },
      { say: 'Token bucket refill rate for 1,000 per minute', expr: '1000 / 60', value: 16.67, unit: 'tokens/s' },
      { say: 'Worst-case burst one key can get through a fixed window boundary', expr: '2 * 1000', value: 2000, unit: 'requests' },
    ],
    answer:
      'A sliding window counter needs about **80 MB** for the active keys, while a worst-case log needs about **6.4 GB** (80x more). At **12,500 ops/s per shard** across 4 shards, Redis has plenty of headroom; leases could cut central calls to about **1,000/s** for hot keys. A token bucket refills at **16.7 tokens/s**; a fixed window would allow bursts of up to **2,000** requests at a boundary.',
    sanity:
      'Memory decides the algorithm here, not CPU: the counter is cheap and close enough. The real risks are a single huge customer on one shard (hot key) and the Redis round trip on every request, so plan local fallbacks and leases for the top keys.',
  },
  practice: [
    {
      q: 'A customer with a 100/minute limit sends 100 requests at 10:00:59 and 100 at 10:01:00, and all 200 succeed. Which algorithm are you using?',
      options: ['Sliding window log', 'Token bucket with capacity 10', 'Fixed window counter', 'Leaky bucket with a queue of 5'],
      answer: 2,
      why: 'A fixed window resets at the minute boundary, so two full windows can be used back to back. A sliding log or counter would block the second batch.',
    },
    {
      q: 'Your Redis-based limiter uses `GET`, checks the value in application code, then `SET`s the new value. Under load, clients exceed their limit. What is the fix?',
      options: ['Make the whole check atomic with `INCR` or a Lua script', 'Add more Redis replicas', 'Lower the limit', 'Use a longer TTL'],
      answer: 0,
      why: 'Concurrent requests read the same value and all pass. One atomic operation (or script) per request removes the race.',
    },
    {
      q: 'An export endpoint takes 5 seconds and uses lots of database time. Clients stay within 100 requests/minute but the database still overloads. What helps most directly?',
      options: ['A shorter window', 'A concurrency limit and cost weights for that endpoint', 'Fixed window instead of token bucket', 'Bigger burst'],
      answer: 1,
      why: 'Request counts ignore how expensive each request is. Limiting in-flight exports and charging them more tokens matches the limit to real load.',
    },
    {
      q: 'Your limiter’s Redis cluster goes down. What is the most common sensible behaviour?',
      options: [
        'Reject all requests',
        'Crash the gateway',
        'Queue all requests until Redis returns',
        'Fail open, but keep local per-server limits as a backstop',
      ],
      answer: 3,
      why: 'Rejecting everything turns a limiter outage into a full outage. Failing open with local limits keeps service available while still protecting servers. Alert on fail-open.',
    },
    {
      q: 'After a 429 storm, 1,000 SDK clients all retry every second. What should the SDK do instead?',
      options: ['Retry immediately', 'Retry every 100 ms', 'Honour `Retry-After`, then exponential backoff with full jitter and a retry cap', 'Never retry'],
      answer: 2,
      why: 'Fixed-interval retries stay synchronised and keep the server overloaded. Jitter spreads them out; in the lab, attempts dropped and every client succeeded.',
    },
  ],
  rapidFire: [
    {
      q: 'Token bucket vs leaky bucket?',
      a: 'Token bucket allows bursts up to the bucket size with a long-run average; leaky bucket smooths output to a fixed rate and rejects or delays bursts.',
    },
    {
      q: 'Why is a fixed window risky?',
      a: 'Up to twice the limit can pass around a window boundary, and clients tend to retry together at the reset.',
    },
    {
      q: 'How do you make a Redis limiter correct under concurrency?',
      a: 'Do the read, check and write in one atomic step: `INCR` with `EXPIRE`, or a Lua script.',
    },
    {
      q: 'Rate limiter vs concurrency limiter?',
      a: 'A rate limiter caps requests per time per client; a concurrency limiter caps requests in progress at once, protecting server capacity.',
    },
    {
      q: 'What should a 429 response include?',
      a: 'A clear error, `Retry-After`, and ideally limit, remaining and reset headers so clients can slow down.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design rate limiting for a public REST API with free and paid plans: free keys get 60 requests per minute, paid keys 1,000 per minute, about 20,000 requests/s at peak across 30 gateway nodes.',
      level: 'SDE-2',
      clarify: [
        'Is the limit per API key, per user, per IP, or a combination?',
        'Are some endpoints much more expensive than others?',
        'How exact must the limit be (contract or best effort)?',
        'What should happen if the limiter store is down?',
      ],
      estimate: [
        '20,000 req/s means 20,000 atomic Redis calls per second, easily handled by a small Redis Cluster (a few shards).',
        'Paid refill rate 1,000 / 60 ≈ 16.7 tokens/s; free 1 token/s.',
        'With a sliding window counter, memory is two small keys per active API key, likely well under a gigabyte.',
      ],
      design: [
        'Gateway middleware extracts the verified API key and plan, then runs one Lua token bucket (or sliding window counter) script in Redis per request.',
        'Keys like `rl:{key}:global` with TTL of a few windows; hash tags keep one key’s state on one shard.',
        'Separate tighter limits for expensive endpoints such as `/export`, plus a per-node concurrency cap.',
        'Responses include `429`, `Retry-After` and remaining-budget headers; SDKs back off with jitter.',
        'If Redis errors or times out (for example over 5 ms), fail open with a local per-node token bucket set to `limit / 30`.',
      ],
      failures: [
        'Redis outage: fail open with local limits, alert on fail-open rate.',
        'Retry storms: `Retry-After`, SDK jitter, and a short local deny cache.',
        'Shared NAT for free users limited per IP: prefer per-key limits once a key exists.',
      ],
      tradeoffs: [
        'Token bucket is friendlier to bursty clients; sliding window counter is closer to the "per minute" wording.',
        'Central Redis gives exact shared limits at the cost of a round trip; local limits are fast but approximate.',
      ],
      diagram: {
        title: 'Gateway, Redis, fallback',
        alt: 'Requests reach 30 gateway nodes. Each runs a Lua script in a Redis Cluster to check the key’s bucket. If Redis is unavailable, each node uses a local bucket with one thirtieth of the limit.',
        art: `
  clients --> [gateway x30] --EVALSHA--> [Redis Cluster]
                 |    \\                    3 shards
                 |     '-- Redis down? -> local bucket
                 |                       (limit / 30)
            allowed -> [API services]
            denied  -> 429 + Retry-After + headers
`,
      },
      signal:
        'Chooses the key and algorithm deliberately, keeps the check atomic, plans fail-open behaviour, and gives clients the headers they need to behave.',
    },
    {
      prompt:
        'You run a multi-tenant platform in three regions. Some tenants send millions of requests per hour; others a few hundred. Design rate limiting and overload protection so no tenant can hurt others, limits are roughly global per tenant, and the platform survives a traffic spike during an incident.',
      level: 'SDE-3',
      clarify: [
        'Are tenant limits contractual (billing) or protective?',
        'Do tenants stay in a home region or use all three?',
        'What are the critical operations that must survive overload?',
        'How quickly must limit changes take effect?',
      ],
      estimate: [
        'If a tenant limit is 30,000 req/min across regions and traffic splits 50/30/20, per-region shares are 15,000 / 9,000 / 6,000; a shift of traffic between regions makes shares wrong until rebalanced.',
        'Hot tenants at thousands of req/s would make one Redis shard hot; leases of 100 tokens cut central calls for them by about 100x.',
        'Asynchronous cross-region replication with 1 s lag could overshoot by about the tenant’s per-second rate in each other region.',
      ],
      design: [
        'Per-region Redis counters; each region gets a share of each tenant’s limit, rebalanced every few seconds from observed traffic.',
        'Hierarchical limits: tenant, then user, then endpoint; cost weights for expensive endpoints.',
        'Token leases for the top tenants by traffic; direct atomic calls for the long tail.',
        'Server-side adaptive concurrency limits on every service, plus priority load shedding (critical, normal, low) driven by fleet utilisation.',
        'Rules in a versioned control plane, rolled out in shadow mode first, with per-rule 429 dashboards.',
      ],
      failures: [
        'Redis region outage: fail open to local per-node buckets with conservative shares.',
        'Traffic shifts between regions: rebalancing loop, plus a small global over-allowance accepted.',
        'Incident spike: shedding removes low-priority work first; adaptive limits keep latency bounded.',
        'Bad rule rollout: instant rollback by version and shadow mode for new rules.',
      ],
      tradeoffs: [
        'Per-region shares avoid cross-region latency but are approximate; a home-region counter is exact but slow for remote traffic.',
        'Leases cut load but strand tokens; only worth it for hot tenants.',
        'Priority shedding keeps critical paths alive but needs trustworthy priority labels on every request.',
      ],
      signal:
        'Separates customer fairness (rate limits) from server protection (concurrency limits and shedding), accepts approximate global limits with explicit error bounds, handles hot tenants and store failures, and treats rule changes as risky deploys.',
    },
  ],
  sources: [
    { title: 'Stripe blog: Scaling your API with rate limiters', url: 'https://stripe.com/blog/rate-limiters' },
    {
      title: 'Cloudflare blog: How we built rate limiting capable of scaling to millions of domains',
      url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/',
    },
    { title: 'GitHub Docs: Rate limits for the REST API', url: 'https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api' },
    { title: 'Shopify: API limits', url: 'https://shopify.dev/docs/api/usage/limits' },
    { title: 'Netflix concurrency-limits (GitHub)', url: 'https://github.com/Netflix/concurrency-limits' },
    { title: 'Envoy: local rate limit filter', url: 'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/local_rate_limit_filter' },
    { title: 'envoyproxy/ratelimit (GitHub)', url: 'https://github.com/envoyproxy/ratelimit' },
    { title: 'NGINX: limit_req module', url: 'https://nginx.org/en/docs/http/ngx_http_limit_req_module.html' },
    { title: 'Amazon API Gateway: throttle requests', url: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html' },
    { title: 'Redis: INCR (includes rate limiter patterns)', url: 'https://redis.io/docs/latest/commands/incr/' },
    { title: 'Redis: scripting with Lua', url: 'https://redis.io/docs/latest/develop/interact/programmability/eval-intro/' },
    { title: 'RFC 6585: Additional HTTP status codes (429)', url: 'https://datatracker.ietf.org/doc/html/rfc6585' },
    { title: 'IETF draft: RateLimit header fields for HTTP', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/' },
    {
      title: 'AWS Builders’ Library: Timeouts, retries and backoff with jitter',
      url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
    },
    { title: 'redis-cell: GCRA rate limiting module for Redis', url: 'https://github.com/brandur/redis-cell' },
  ],
};

export default c;
