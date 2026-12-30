import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'hot-keys',
  framing: {
    clarify: [
      'Is the hot spot **read-heavy** (a viral post), **write-heavy** (a like counter, a stock row), or both? The fixes barely overlap.',
      'How **predictable** is it: known in advance (a sale at noon, a match final) or sudden (a celebrity post)? Pre-splitting works for the first; the second needs automatic detection.',
      'How stale may the hot value be, and for whom? One second on a like count is invisible; one second on stock or permissions may not be.',
      'Does the hot value carry an **invariant** (do not oversell, do not go negative), or is it an approximate aggregate?',
      'What does one partition or shard sustain in this store (Redis thread, DynamoDB partition, SQL row lock)? That number sets how far you must split.',
    ],
    drivers: [
      '**Per-key ceiling**: one key is served by one owner, so the limit is one Redis thread (~100k ops/s), one DynamoDB partition (~3,000 reads/s, ~1,000 writes/s) or one contended row (a few hundred updates/s).',
      '**Skew, not total load**: a cluster at 15% average can be down because one node is at 100%.',
      '**Staleness tolerance** decides whether reads can be absorbed by L1 copies.',
      '**Invariants** decide whether writes can be split freely (counters) or need admission control (stock).',
    ],
  },
  variants: {
    caption: 'Read fixes multiply copies; write fixes split the key. Most real incidents need one of each.',
    columns: ['Technique', 'Fixes', 'Cost', 'Staleness / correctness', 'Use when'],
    rows: [
      ['**In-process L1 + single-flight**', 'Hot reads', 'Memory per pod; invalidation fan-out', 'Bounded by L1 TTL (0.5–2 s)', 'Default for detected hot read keys'],
      ['**Replicated key** (`k#1..N`)', 'Hot reads', 'N× writes and invalidations', 'Copies may differ briefly', 'Hot keys that need a shared cache, not per-pod'],
      ['**Read replicas** of the shard', 'Hot reads', 'Replica nodes; replication lag', 'Replica lag', 'Whole hot slots, not single keys'],
      ['**Sub-counters** (write sharding)', 'Hot writes', 'N reads plus a sum per read', 'Exact sum, read cost grows with N', 'Likes, views, votes'],
      ['**Batched deltas**', 'Hot writes', 'Buffer in each pod; flush every 100–500 ms', 'Lose the buffer on a crash', 'Approximate counters at very high rates'],
      ['**Admission control + pre-split stock**', 'Hot writes with invariants', 'Queueing latency for users', 'Exact; no oversell', 'Flash sales, ticket drops'],
    ],
  },
  decisions: [
    {
      title: 'Detect first, automatically',
      hook: 'A viral key peaks within minutes; mitigations that need a human arrive after the outage.',
      body: [
        'Watch skew, not averages: per-shard ops/s and CPU with an alert on max/median, per-partition throttles in DynamoDB, and per-row lock waits in SQL. To name the key, sample keys in the client library (cheap and works for any store), keep a streaming top-K with a count-min sketch, or use server tools such as `redis-cli --hotkeys` (needs an LFU policy).',
        'Publish the current hot-key set to every pod (a config channel, refreshed every few seconds). Pods then switch the mitigation on for those keys only: L1 caching, replicated reads, coalescing. When a key cools down, it drops out of the set and its special handling ends.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Client sampling', sub: '1% of key accesses' },
          { label: 'Top-K sketch', sub: 'count-min + heap', tone: 'info' },
          { label: 'Hot-key set', sub: 'refreshed every 5 s', tone: 'accent' },
          { label: 'Pods', sub: 'L1 + coalesce hot keys', tone: 'ok' },
        ],
        caption: 'Detection drives the mitigation, so it scales with the next viral key.',
      },
      insight: 'Static "VIP key" lists cover yesterday\'s celebrities. Automatic detection covers tomorrow\'s.',
    },
    {
      title: 'Absorbing hot reads: L1, coalescing and replicated keys',
      hook: 'Turn O(requests) on one key into O(pods × refreshes).',
      body: [
        'An in-process L1 with a 1 s TTL makes the shared cache see one read per pod per second for the hot key. Single-flight inside each pod collapses concurrent misses into one call. Together they turn 100k req/s for one key into roughly 70 req/s on Redis for 70 pods.',
        'When a per-pod copy is not acceptable (memory, or many hot keys), replicate the key in the shared cache: write `post:42#0..7` to slots on different shards and read a random copy. Reads scale with N; each update or delete now costs N operations, so keep N small and only for detected hot keys.',
        'The 70 req/s figure rests on two assumptions: each pod already holds the key, and single-flight lets only one request per pod refresh it per TTL. Load on the shared tier is then O(pods / TTL), not O(requests), so it grows when autoscaling adds pods, not when traffic grows. Three cases break the steady state. Synchronized expiry: pods that start together expire together, so 70 refreshes land in the same few milliseconds every second; add random jitter to the TTL to spread them out. Shared-cache miss: if `post:42` itself expires or Redis restarts, each pod\'s single fetch now falls through to the database, about 70 queries at once instead of 1, and without single-flight every waiting request would go (100k req/s with a 5 ms fetch is roughly 500 in flight). Serve the stale value while one caller refreshes, or refresh before expiry. Cold fleet: a deploy or a new cluster starts with every L1 empty, so the first second behaves like the shared-cache-miss case; warm the hot set before taking traffic, or ramp traffic gradually.',
      ],
      code: {
        lang: 'go',
        code: 'func GetPost(ctx context.Context, id string) (Post, error) {\n  if hot.Contains(id) {\n    if p, ok := l1.Get(id); ok { return p, nil } // ~100 ns\n    v, err, _ := flight.Do(id, func() (any, error) {\n      return redis.Get(ctx, fmt.Sprintf("post:%s#%d", id, rand.Intn(8)))\n    })\n    if err != nil { return Post{}, err }\n    l1.Set(id, v.(Post), time.Second)\n    return v.(Post), nil\n  }\n  return redis.Get(ctx, "post:"+id)\n}',
        caption: 'Hot keys only: L1 first, one in-flight fetch per pod, a random replica of the key.',
      },
      insight: 'Scope L1 to hot, staleness-tolerant keys. A blanket L1 becomes an uninvalidated second cache that eventually serves a stale permission.',
    },
    {
      title: 'Splitting hot writes: sub-counters and batched deltas',
      hook: 'One row with 2,000 increments/s is a lock queue; 16 rows with 125/s each are not.',
      body: [
        'Write sharding replaces one counter with N sub-counters (`likes:42#0..N-1`). Each write increments a random bucket; each read sums all N, and the sum is cached briefly. Choose N as peak writes divided by what one row or partition sustains, with 2× headroom, and make sure the sub-keys hash to different partitions.',
        'Batched deltas go further for approximate counters: each pod accumulates increments in memory and flushes `+137` every few hundred ms. Writes to the store drop by orders of magnitude; a pod crash loses its unflushed buffer. Use it for views and likes, not for anything billed.',
      ],
      table: {
        columns: ['N sub-counters', 'Write capacity (500/s each)', 'Reads per uncached count'],
        rows: [
          ['1', '500/s', '1'],
          ['8', '4,000/s', '8'],
          ['16', '8,000/s', '16'],
          ['64', '32,000/s', '64 (cache the sum)'],
        ],
      },
      insight: 'Split adaptively: N = 1 for 99.99% of keys and a larger N only for keys the detector flags. Splitting every key multiplies read cost everywhere.',
    },
    {
      title: 'When the hot key carries an invariant: flash sales',
      hook: 'You cannot cache your way out of 200k buyers for 5,000 units.',
      body: [
        'Reads (product page, "sold out" flag) are cached as usual. The scarce resource needs admission control: a per-SKU token bucket or queue lets buyers try at the rate the inventory path sustains, and everyone else gets a fast "you are in the queue" or "sold out" from cache.',
        'Pre-split stock into buckets (5,000 units as 20 × 250) decremented with conditional writes (`stock > 0`). A buyer tries a random bucket and falls back to others when one empties. No bucket is hot, and no oversell is possible because each decrement is atomic.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: '200k buyers/s', tone: 'bad' },
          { label: 'Admission gate', sub: 'token bucket per SKU', tone: 'warn' },
          { label: '2k attempts/s', tone: 'ok' },
          { label: 'Stock buckets', sub: '20 × 250, conditional', tone: 'ok' },
        ],
      },
      insight: 'Admission control is a product decision: a fair queue with a clear message beats a crashed checkout for everyone.',
    },
    {
      title: 'What managed stores do and do not fix',
      hook: 'Adaptive capacity spreads hot partitions, not a hot item.',
      body: [
        'DynamoDB adaptive capacity lends unused table throughput to a hot partition and splits partitions for heat, which helps when many keys on one partition are hot. A single item still lives in one partition and is capped at ~3,000 reads/s and ~1,000 writes/s. On-demand mode changes billing, not that ceiling.',
        'Redis Cluster moves slots between nodes, but a slot is the unit: one key never spans nodes. Bigtable and HBase split tablets by load but not below one row. Every store has a per-key ceiling; know its number.',
      ],
      insight: 'In an interview, quote the per-key ceiling of the store you chose. It shows you know where sharding stops helping.',
    },
  ],
  evolution: [
    { scale: 'Normal traffic', design: 'Hash-sharded cache and store; no special handling.', trigger: 'Per-shard skew alerts or a single partition throttling.' },
    { scale: 'Occasional viral keys', design: 'Client-side key sampling, hot-key set pushed to pods, L1 + single-flight for those keys.', trigger: 'Write hot spots: counters or stock rows with lock waits.' },
    { scale: 'Celebrity-scale social', design: 'Sub-counters or batched deltas for hot counters, replicated keys in the shared cache, celebrity-aware fan-out (pull for huge accounts).', trigger: 'Planned spikes with invariants: sales, ticket drops, live events.' },
    { scale: 'Flash-sale and live-event platform', design: 'Pre-split stock, per-SKU admission queues, pre-warmed L1s and capacity before the event.', trigger: 'Regular events justify a dedicated event-mode playbook and load tests.' },
  ],
  failures: [
    { name: 'One cache shard melts', symptom: 'One Redis node at 100% CPU; timeouts for every key on it, including unrelated ones.', detect: 'Per-node ops/s and CPU skew; key sampling naming the key.', mitigate: 'L1 + single-flight for the key, replicated key copies, read replicas.' },
    { name: 'Counter row lock contention', symptom: 'Writes on one row time out; DB lock waits and deadlocks rise.', detect: 'Lock-wait metrics per table and row; slow-query log on one statement.', mitigate: 'Sub-counters or batched deltas; move counters out of the transactional row.' },
    { name: 'Retry amplification on throttling', symptom: 'A throttled partition gets more load as clients retry immediately.', detect: 'Throttle count rising with retry rate; request rate above user rate.', mitigate: 'Exponential backoff with jitter, retry budgets, and fixing the hot item itself.' },
    { name: 'Hot-key stampede on expiry', symptom: 'A popular key expires and thousands of misses rebuild it at once.', detect: 'Miss spikes aligned with TTL expiry for one key.', mitigate: 'Single-flight, leases, soft TTL with background refresh.' },
    { name: 'Stale data from blanket L1', symptom: 'Users see old permissions or prices for seconds after changes.', detect: 'Consistency sampling; user reports after revocations.', mitigate: 'Restrict L1 to hot, staleness-tolerant keys; invalidate via pub/sub; short TTLs.' },
  ],
  numbers: [
    { label: 'Redis ops/s per shard (single thread)', value: '~100k–200k' },
    { label: 'DynamoDB per-partition ceiling', value: '3,000 RCU / 1,000 WCU' },
    { label: 'Contended SQL row updates', value: 'a few hundred/s', note: 'lock hold time bound' },
    { label: 'Redis Cluster hash slots', value: '16,384' },
    { label: 'In-process L1 read', value: '~100 ns' },
    { label: 'Hot-key L1 TTL', value: '0.5–2 s' },
    { label: 'Skew alert threshold', value: 'max/median > 3×' },
    { label: 'Batched delta flush interval', value: '100–500 ms' },
  ],
  capacity: {
    question: 'A celebrity post draws 100k req/s (98% reads, 2% likes). There are 70 API pods, Redis shards sustain ~80k ops/s, and a counter row ~500 updates/s. Design the absorption.',
    steps: [
      'Reads: 98k/s on one key exceed one Redis shard (80k ops/s). With a 1 s L1 in 70 pods, the key costs Redis ~70 reads/s; the long tail of other keys stays as before.',
      'Writes: 2k likes/s on one row is 4× what it sustains. Sub-counters: N = 2,000 / 500 × 2 headroom = 8; choose 16 for spikes, spread over 4 shards.',
      'Count reads: summing 16 sub-counters per read is too expensive at 98k/s, so cache the sum for 1 s (in L1): 70 sums per second.',
      'Failure: if the Redis node owning the post fails over (~10 s), pods keep serving L1 copies with a soft TTL; the DB sees only the long tail.',
    ],
    answer: 'L1 + single-flight cuts the hot read from 98k/s to ~70/s on Redis, and 16 sub-counters spread 2k likes/s at ~125/s each. No resharding and no bigger machines were needed.',
  },
  pitfalls: [
    { trap: '"Add more shards" or "get a bigger Redis".', better: 'One key lives on one owner. Copy the key (L1, replicas) for reads and split it for writes.' },
    { trap: 'An L1 cache for every key with a long TTL.', better: 'L1 only for detected hot keys with a 1 s TTL, and say exactly how stale they may be.' },
    { trap: 'A distributed lock around the hot counter.', better: 'Atomic increments on random sub-counters, or batched deltas; a lock serialises everything.' },
    { trap: 'Treating a flash sale like a cache problem.', better: 'Cache the reads, then admission control plus pre-split stock with conditional decrements for the writes.' },
  ],
  interview: [
    {
      q: 'A celebrity posts and one Redis shard hits 100% CPU. What do you do now, and what do you build?',
      a: 'Now: confirm the hot key with per-node metrics and key sampling, then enable the L1 path for that key (most mature systems have a flag). Build: automatic hot-key detection that pushes a hot set to pods, L1 + single-flight for those keys, replicated key copies for cases where per-pod copies are too big, and sub-counters for the like count.',
      followUps: ['Why does resharding not help?', 'How stale can the L1 copy be?', 'How do you detect hot keys cheaply?'],
      seniorSignal: 'Separates immediate mitigation from the durable fix, and quantifies load before and after.',
    },
    {
      q: 'Design a like counter for posts that can receive 50k likes per second.',
      a: 'Sub-counters on hot posts: N buckets chosen from the per-partition write ceiling (e.g. 64 × ~1,000/s on DynamoDB), each like incrementing a random bucket. Reads sum the buckets and cache the total for a second. For even higher rates, batch deltas in each pod. Idempotency: store (user, post) in a separate set so double-likes are rejected, and keep the counter as an approximation reconciled from that set.',
      followUps: ['How do you show a user their own like immediately?', 'How do you reconcile the counter with the set?'],
      seniorSignal: 'Separates the exact relationship (who liked) from the approximate aggregate (how many).',
    },
    {
      q: 'Flash sale: 5,000 units, 200k buyers at noon. Design the purchase path.',
      a: 'Cache the product page and a sold-out flag. Put a per-SKU admission gate (token bucket or queue) in front of checkout at what the inventory path sustains. Pre-split stock into buckets decremented with conditional writes so no single item is hot and oversell is impossible. Hold a reservation with a timeout during payment, and return unsold reservations to the buckets.',
      followUps: ['How do you keep it fair?', 'What happens if payment fails after the decrement?'],
      seniorSignal: 'Treats admission control and reservation expiry as part of the design, not an add-on.',
    },
    {
      q: 'Your DynamoDB table throttles on one item even after switching to on-demand. Why?',
      a: 'On-demand and adaptive capacity raise table-level and partition-level headroom, but one item lives in one partition, capped at about 3,000 reads/s and 1,000 writes/s. Fix the access pattern: cache reads (DAX or L1), split writes across items with a suffix, and back off with jitter instead of retrying immediately.',
      followUps: ['How would you pick the suffix count?', 'What does DAX add for this case?'],
      seniorSignal: 'Knows the per-partition ceiling and that throttling is a data-modelling problem.',
    },
    {
      q: 'How do you invalidate a hot key that is cached in 70 pods and replicated 8 times in Redis?',
      a: 'The write path updates the source, then deletes all 8 replicated copies (or version-sets them) and publishes the key on a pub/sub channel that every pod subscribes to so L1 entries are evicted. The short L1 TTL bounds staleness when a broadcast is missed. Because this is costly, the special handling applies only while the key is in the hot set.',
      followUps: ['What if a pod misses the broadcast?', 'Why not just use a 100 ms TTL?'],
      seniorSignal: 'Recognises that every read copy multiplies invalidation work and bounds it with the hot set and TTLs.',
    },
  ],
  takeaways: [
    'Sharding spreads **keys, not requests for one key**: every store has a per-key ceiling.',
    'Detect hot keys **automatically** (skew, sampling, top-K) and switch mitigations on per key.',
    'Hot reads: **L1 + single-flight**, or replicated keys; state the staleness.',
    'Hot writes: **split the key** (sub-counters) or batch deltas; merge on read and cache the sum.',
    'Invariants such as stock need **admission control** and pre-split buckets, not a lock.',
    'Bigger machines, more shards and locks do not fix a hot key.',
  ],
};

export default d;
