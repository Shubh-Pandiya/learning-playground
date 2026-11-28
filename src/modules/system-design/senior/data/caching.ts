import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'caching',
  framing: {
    clarify: [
      'What is the **read:write ratio** and the key-popularity skew? A cache only pays off when a small hot set serves most reads (Zipfian, top 1% of keys ≈ 50–80% of reads).',
      'How stale may a read be, and for whom? "The author sees their own edit at once; everyone else within 30 s" is a different design from "never stale".',
      'What happens on a total cache loss? Can the database absorb a cold start at full traffic, or is the cache now **load-bearing**?',
      'How big is the working set compared with RAM? Does it fit on one node, or does it need sharding from day one?',
      'Are values expensive to compute (fan-out joins, ML scores) or just expensive to fetch? That decides whether you cache rows or rendered results.',
    ],
    drivers: [
      '**Hit ratio** drives everything: at a 95% hit ratio the DB sees 1/20 of reads; at 80% it sees 1/5, which is four times the load for a "small" drop.',
      '**Staleness budget** picks the invalidation strategy: TTL only, delete-on-write, or CDC-driven invalidation.',
      '**Blast radius of a miss storm**: if the DB cannot serve the cold-cache load, you need stampede protection and warm-up before you need anything else.',
      '**Write pattern**: write-heavy keys gain little from caching and add invalidation traffic.',
    ],
  },
  variants: {
    caption: 'Cache-aside is the default; the rest trade write latency, consistency or complexity for something specific.',
    columns: ['Variant', 'Read path', 'Write path', 'Consistency', 'Use when'],
    rows: [
      ['**Cache-aside** (lazy)', 'App reads cache, on a miss reads DB and fills', 'App writes DB, then **deletes** the key', 'Stale until TTL or delete; race windows exist', 'Default for read-heavy data; the cache can die safely'],
      ['**Read-through**', 'Cache library loads from DB on a miss', 'Usually paired with write-through or delete', 'Same as cache-aside; logic is centralised', 'You want one loader and built-in request coalescing (Caffeine, DAX)'],
      ['**Write-through**', 'Always hits after the first write', 'Write cache and DB synchronously', 'Fresher, but dual-write failure can still diverge', 'Read-after-write matters and write volume is modest'],
      ['**Write-behind** (write-back)', 'Always hits', 'Write cache; flush to DB asynchronously', '**Data loss** if the cache dies before the flush', 'Counters and metrics where loss is tolerable and write absorption matters'],
      ['**Refresh-ahead**', 'Served from cache; refreshed before expiry', 'Independent of writes', 'Bounded staleness, no miss spikes for hot keys', 'Hot keys that are expensive to rebuild (home feeds, configs)'],
    ],
  },
  decisions: [
    {
      title: 'Delete on write, not update on write',
      hook: 'Updating the cache on write is the classic source of permanent staleness.',
      body: [
        'Two concurrent writers A and B update the DB in order A→B, but their cache SETs can land in order B→A. The cache now holds A\'s value forever (until TTL), while the DB holds B\'s. Deleting the key instead makes the next read repopulate it from the DB, which is the source of truth.',
        'Delete is not race-free either. A reader misses, reads the old row, stalls, and the writer commits and deletes; then the reader SETs the old value. Facebook\'s memcache paper fixes this with **leases**: a miss hands out a token, and a SET is rejected if a delete happened after the token was issued.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Reader', 'Cache', 'DB', 'Writer'],
        messages: [
          { from: 'Reader', to: 'Cache', label: 'GET k → miss' },
          { from: 'Reader', to: 'DB', label: 'read v1' },
          { from: 'Writer', to: 'DB', label: 'commit v2' },
          { from: 'Writer', to: 'Cache', label: 'DEL k' },
          { from: 'Reader', to: 'Cache', label: 'SET k=v1 (stale!)', tone: 'bad' },
        ],
        caption: 'Stale-set race: fixed with leases or a version check (SET only if version ≥ cached).',
      },
      insight: 'Always keep a TTL even with perfect invalidation. It is the safety net that bounds every race you have not thought of.',
    },
    {
      title: 'Stampede protection is not optional for hot keys',
      hook: 'One expiring hot key can send 10,000 identical queries to the DB in the same millisecond.',
      body: [
        'When a key read at 50k RPS expires, every request in the rebuild window (say 200 ms) misses: that is 10k identical DB queries. Fix it in layers. **Request coalescing** (single-flight) lets one loader per key per process run while the others wait. A **distributed lock or lease** gives one loader cluster-wide. **Probabilistic early expiration** (XFetch) has each reader refresh early with a probability that rises near expiry.',
        'For the hottest keys, serve stale while revalidating: keep a soft TTL (refresh after it passes) and a hard TTL (never serve after it passes). Users get slightly old data instead of an outage.',
      ],
      bullets: ['Add **jitter** to TTLs (±10–20%) so keys written together do not expire together.', 'After a cache flush or deploy, warm the top N keys before taking traffic.'],
      insight: 'Ask "what is the DB QPS at a 0% hit ratio?" If the DB cannot survive it, the cache is a critical dependency and needs the same HA story as the DB.',
    },
    {
      title: 'What to cache: rows, objects or rendered results',
      hook: 'The granularity you cache at decides invalidation fan-out.',
      body: [
        'Caching raw rows is easy to invalidate (one key per row) but the app still pays for joins and serialisation. Caching a rendered result (a whole product page) saves the most CPU, but one row change must invalidate every result that embeds it.',
        'A common senior answer is two tiers: entity caches keyed by id with delete-on-write, and short-TTL result caches with no explicit invalidation. Staleness on results is bounded by the TTL rather than by tracking dependencies.',
      ],
      insight: 'If you cannot list every key a write must invalidate, use short TTLs for that tier and say so. That is a deliberate choice, not a gap.',
    },
    {
      title: 'Local (L1) plus distributed (L2) caching',
      hook: 'An in-process cache removes the network hop but multiplies the staleness problem by the number of pods.',
      body: [
        'An L1 cache (Caffeine/Guava) answers in about 100 ns versus about 0.5 ms for Redis, and absorbs hot keys that would otherwise overload one Redis shard. But every pod holds its own copy, so a write must reach N pods. That needs a pub/sub invalidation broadcast, or acceptance of TTL-bounded staleness (typically 1–5 s).',
        'Use L1 for hot, small and rarely-changing data (feature flags, configs, celebrity profiles). Keep L2 as the shared source for everything else.',
      ],
      insight: 'L1 is the standard fix for a hot key. Two seconds of staleness on 0.01% of keys is cheap compared with a melted Redis shard.',
    },
    {
      title: 'Sizing, eviction and the hit-ratio curve',
      hook: 'Hit ratio vs memory is a curve with a knee; buy memory up to the knee, not past it.',
      body: [
        'For Zipf-like access, doubling memory past the knee adds only a few points of hit ratio. Measure it: replay a day of key traces against simulated cache sizes (Mattson\'s stack algorithm) instead of guessing.',
        'LRU is fine for recency-driven data. **LFU** or **W-TinyLFU** resist scan pollution, where a batch job reads every key once and evicts the hot set. Redis offers `allkeys-lfu`; Caffeine uses W-TinyLFU by default.',
      ],
      insight: 'Watch the eviction rate together with the hit ratio. Rising evictions with a flat key count means the working set has outgrown memory.',
    },
  ],
  evolution: [
    { scale: '~1k RPS, one DB', design: 'No cache. Add indexes and a connection pool first; the DB serves this load comfortably.', trigger: 'DB CPU above ~60% on reads, or p99 driven by repeated identical queries.' },
    { scale: '~10k RPS', design: 'One Redis primary plus replica, cache-aside with TTL and delete-on-write. Hit ratio around 90%.', trigger: 'The working set exceeds one node\'s RAM, or one node\'s ~100k ops/s ceiling comes into view.' },
    { scale: '~100k RPS', design: 'Redis Cluster (16,384 hash slots) sharded by key, single-flight on misses, TTL jitter, and a warm-up job.', trigger: 'Hot keys saturate one shard, and staleness complaints start because of the race windows.' },
    { scale: '1M+ RPS, multi-region', design: 'L1 in-process for hot keys, L2 regional clusters, CDC-driven invalidation (DB binlog → Kafka → invalidator), and leases against stale sets.', trigger: 'Cross-region invalidation lag and cost dominate; consider per-region ownership of data.' },
  ],
  failures: [
    { name: 'Cache stampede on a hot key', symptom: 'DB QPS and CPU spike exactly at a key\'s expiry; p99 latency jumps for seconds.', detect: 'DB QPS per query fingerprint; a miss-rate spike for one key prefix; lock-wait metrics.', mitigate: 'Single-flight coalescing, soft TTL with stale-while-revalidate, TTL jitter, and early probabilistic refresh.' },
    { name: 'Cold cache after flush or failover', symptom: 'Hit ratio drops to 0%; the DB saturates and requests time out until the cache refills.', detect: 'Hit-ratio alert (e.g. below 80% for 2 min); DB connection-pool exhaustion.', mitigate: 'Warm the top keys before cut-over; ramp traffic gradually; keep replicas for failover instead of restarting empty nodes.' },
    { name: 'Stale data that never heals', symptom: 'Users see old prices or profiles long after an update; support tickets about "my edit disappeared".', detect: 'Sampled consistency checker that compares cache and DB for random keys and reports a mismatch rate.', mitigate: 'Delete instead of update, leases or version checks, and a TTL on every key as a backstop.' },
    { name: 'Hot key overloads one shard', symptom: 'One Redis node at 100% CPU while the others idle; timeouts only for keys on that slot.', detect: 'Per-node ops/s and CPU; `redis-cli --hotkeys` (with LFU) or client-side key sampling.', mitigate: 'L1 cache for that key, key replication (k#1..k#N, read a random copy), or read from replicas.' },
    { name: 'Cache penetration (misses for keys that do not exist)', symptom: 'High DB load from lookups of non-existent ids (bots, bugs, enumeration attacks).', detect: 'Miss rate high while the DB returns mostly empty results.', mitigate: 'Cache negative results with a short TTL, or put a Bloom filter of valid ids in front.' },
  ],
  numbers: [
    { label: 'Redis GET latency in the same AZ', value: '0.2–0.5 ms', note: 'versus ~1–10 ms for an indexed DB read under load' },
    { label: 'Redis ops/s per node (single-threaded)', value: '~100k–200k', note: 'more with pipelining or io-threads' },
    { label: 'In-process (L1) lookup', value: '~100 ns' },
    { label: 'Typical target hit ratio', value: '90–99%' },
    { label: 'DB load at 95% vs 99% hit ratio', value: '5×', note: '5% of reads vs 1% of reads reach the DB' },
    { label: 'TTL jitter', value: '±10–20%' },
    { label: 'Redis memory overhead per small key', value: '~50–100 B', note: 'dictEntry, robj, SDS header; budget for it' },
  ],
  capacity: {
    question: 'A product catalogue serves 200k reads/s, 2k writes/s, 50M products of ~2 KB each, and the top 5M products receive 95% of reads. How much cache do you need, and what does the DB see?',
    steps: [
      'Working set: 5M × 2 KB ≈ 10 GB of values, plus about 100 B overhead per key (0.5 GB). Add 30% headroom for fragmentation: about 14 GB.',
      'Throughput: 200k reads/s divided by ~100k ops/s per node is 2 nodes minimum. With 50% headroom and HA, use 3 shards with 1 replica each.',
      'DB reads at a 95% hit ratio: 200k × 5% = 10k reads/s, plus 2k writes/s.',
      'Cold-cache risk: at a 0% hit ratio the DB would see 200k reads/s, 20× its steady load. Warm-up and stampede protection are mandatory.',
    ],
    answer: 'About 14 GB across 3 Redis shards plus replicas (6 nodes of ~8 GB). The DB is sized for ~12k QPS steady state, not 200k, which is why losing the cache is an outage scenario you must design for.',
  },
  pitfalls: [
    { trap: '"Add Redis in front of the DB" with no invalidation story.', better: 'State the strategy (cache-aside, delete-on-write, TTL backstop), the staleness bound, and the race you are accepting or fixing with leases.' },
    { trap: 'Treating the cache as optional when the DB cannot handle cold load.', better: 'Do the 0% hit-ratio math, then call the cache load-bearing and give it replicas, warm-up and gradual failover.' },
    { trap: 'Updating the cache on write ("write-through fixes staleness").', better: 'Explain the out-of-order SET race, choose delete-on-write, and use write-through only with versioning.' },
    { trap: 'Ignoring hot keys because "Redis is fast".', better: 'One key lives on one shard, and one shard is one thread. Name L1 or key replication as the mitigation.' },
  ],
  interview: [
    {
      q: 'How do you keep the cache consistent with the database?',
      a: 'Cache-aside with the DB as the source of truth. Writes commit to the DB, then delete the key; every key has a TTL as a backstop. That still leaves the stale-set race (a slow reader re-populating the old value after the delete), which I close with leases or a version check on SET. For strict cross-service invalidation I tail the DB binlog (CDC → Kafka → invalidator), so invalidation does not depend on every writer remembering to delete.',
      followUps: ['What if the delete fails after the DB commit?', 'Why not update the cache instead of deleting?', 'How would you measure staleness in production?'],
      seniorSignal: 'Names the specific race and the fix (leases or versions), and treats the TTL as a deliberate safety net rather than the strategy.',
    },
    {
      q: 'A key read at 100k RPS expires. What happens and how do you prevent it?',
      a: 'Every request in the rebuild window misses and hits the DB: a stampede. Coalesce per process with single-flight, add a cluster-wide lease so one loader rebuilds, and for very hot keys serve stale while refreshing in the background (soft TTL). Add TTL jitter so related keys do not expire together.',
      followUps: ['What if the loader holding the lease crashes?', 'How does XFetch decide when to refresh early?'],
      seniorSignal: 'Layers the fixes (local coalescing, global lease, stale-while-revalidate) and gives the lease a timeout so a dead loader cannot block the key.',
    },
    {
      q: 'Redis CPU is 100% on one node and idle elsewhere. Diagnose and fix.',
      a: 'That is a hot key or hot slot, not a capacity problem; adding shards will not help because the key maps to one slot. Confirm with per-node metrics and hot-key sampling. Then add an in-process L1 with a short TTL for that key, or replicate it across N suffixed keys and read a random copy, or serve reads from replicas.',
      followUps: ['How do you invalidate N copies of a replicated key?', 'What staleness does L1 add, and who will notice?'],
      seniorSignal: 'Knows Redis is single-threaded per shard, so resharding does not fix one key, and quantifies the staleness that the L1 fix introduces.',
    },
    {
      q: 'When would you NOT add a cache?',
      a: 'When the data is write-heavy or rarely re-read (low hit ratio), when strong read-after-write is required everywhere and the DB can serve the load, or when the real problem is a missing index or an N+1 query. A cache adds a consistency problem and a new failure mode; it should buy a measured latency or load win.',
      followUps: ['How would you decide from metrics?', 'What about caching for cost reasons only?'],
      seniorSignal: 'Treats a cache as a liability with a cost, and checks the hit-ratio estimate and the DB headroom first.',
    },
    {
      q: 'You flush the cache during a deploy and the site goes down. Walk through the post-mortem.',
      a: 'Root cause: the cache had become load-bearing (the DB was sized for about 5% of reads), and the flush took the hit ratio to 0%. Fixes: never flush globally; version the key namespace instead (v2:product:123) and let old keys age out; warm the top keys before switching; add an alert on hit ratio and DB QPS; and load-test cold-cache behaviour.',
      followUps: ['How does key versioning interact with memory limits?', 'How do you choose which keys to warm?'],
      seniorSignal: 'Frames it as capacity planning (cold load vs DB headroom) and proposes namespace versioning plus warm-up rather than "be careful".',
    },
  ],
  takeaways: [
    'Default to **cache-aside, delete-on-write, TTL on everything**; use leases or versions to close the stale-set race.',
    'Do the **0% hit-ratio math**: if the DB cannot survive it, the cache is load-bearing and needs HA and warm-up.',
    'Hot keys are a **per-shard** problem: fix them with L1 or key replication, not more shards.',
    'Stampede defence is layered: single-flight, lease, stale-while-revalidate, and TTL jitter.',
    'Pick granularity on purpose: entity caches get explicit invalidation; result caches get short TTLs.',
    'Measure the hit-ratio curve and eviction rate before buying more memory.',
  ],
};

export default d;
