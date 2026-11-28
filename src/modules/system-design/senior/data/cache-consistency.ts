import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'cache-consistency',
  framing: {
    clarify: [
      'What is the **staleness budget per data class**, and who must see their own write at once? "Prices within 1 s everywhere, the seller instantly" is a concrete target; "consistent" is not.',
      'How many **writers** touch the cached tables: one service, several services, batch jobs, manual SQL fixes? Each one is a place where invalidation can be forgotten.',
      'Is the cached value a **projection of one row** or **derived from several tables**? That decides whether the invalidator can update it or must delete it.',
      'How many **cache tiers and copies** exist: per-pod L1, regional Redis, CDN, other regions?',
      'What does a stale read cost: a confused user, a wrong charge, or a security hole (revoked access still granted)?',
    ],
    drivers: [
      '**Coverage**: every committed change must trigger invalidation, which points to the database change log rather than writer code.',
      '**Ordering**: an old value must never overwrite a newer one, which needs versions or leases.',
      '**Fan-out**: each extra cache copy (pods, regions) multiplies invalidation work and the chances of missing one.',
      '**Bounded failure**: when the pipeline breaks, staleness must be capped by TTLs, not unbounded.',
    ],
  },
  variants: {
    caption: 'These stack: most production systems use CDC + versions + TTL, with RYW markers for authors.',
    columns: ['Approach', 'Coverage', 'Ordering', 'Staleness', 'Use when'],
    rows: [
      ['**TTL only**', 'Everything, eventually', 'n/a', 'Up to the TTL', 'Data where minutes of staleness are fine'],
      ['**Delete-on-write in app code**', 'Only writers that remember', 'Races (stale set)', 'Low, with gaps', 'One service owns the table'],
      ['**Leases / versioned fills**', 'Same as the trigger', 'Old values lose', 'Low', 'Always, on hot or correctness-sensitive keys'],
      ['**CDC-driven invalidation**', 'Every committed change', 'Commit order per key', 'Pipeline lag (~0.1–1 s)', 'Several writers, or strict staleness bounds'],
      ['**Write-through with versions**', 'Writers using the library', 'Versions decide', 'Near zero for one-row projections', 'Hot keys you want to keep warm'],
      ['**Read-your-writes markers**', 'The author only', 'n/a', 'Zero for the author', 'Edit flows where users check their own change'],
    ],
  },
  decisions: [
    {
      title: 'Versions turn ordering races into comparisons',
      hook: 'Every stale-cache race is two writes landing out of order. Give them a number.',
      body: [
        'Store the source row\'s version (a row version column, the binlog position or an update counter) with each cached value, and make every cache write a compare-and-set: write only if the new version is higher. A slow reader\'s fill, a reordered invalidator message and a late write-through all lose to the newer value.',
        'Deletes need a memory too: after `DEL`, keep a short-lived tombstone with the deleted version (a few seconds). Without it, a slow fill with an old version finds an empty key and wins. Facebook\'s leases solve the same problem by invalidating outstanding fill tokens on delete.',
      ],
      code: {
        lang: 'lua',
        code: '-- KEYS[1] = cache key, ARGV[1] = version, ARGV[2] = value, ARGV[3] = ttl\nlocal cur = redis.call("HGET", KEYS[1], "v")\nif cur and tonumber(cur) >= tonumber(ARGV[1]) then\n  return 0 -- older or same version: drop the write\nend\nredis.call("HSET", KEYS[1], "v", ARGV[1], "d", ARGV[2])\nredis.call("EXPIRE", KEYS[1], ARGV[3])\nreturn 1',
        caption: 'Versioned SET as a Redis script: atomic on the shard that owns the key.',
      },
      insight: 'Versions must come from the source of truth, not from the clock of the process writing to the cache.',
    },
    {
      title: 'CDC-driven invalidation: the binlog sees every writer',
      hook: 'Writers forget; the commit log does not.',
      body: [
        'Tail the database\'s row-level change log (MySQL binlog, Postgres logical decoding, DynamoDB Streams) with Debezium, Maxwell or a native stream. Every committed change, from any service, migration or manual fix, becomes an event in commit order. Partition the event stream by key so per-key order holds, and have an invalidator delete or version-set the affected cache keys.',
        'Two properties matter. It fires **after commit**, so the delete-before-commit race disappears. It is **at-least-once**, so invalidations must be idempotent (deletes and versioned sets are). Commit consumer offsets only after the cache operation succeeds.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Writers', sub: 'any service, any tool' },
          { label: 'MySQL', sub: 'commit + binlog', tone: 'info' },
          { label: 'Debezium', sub: 'row events' },
          { label: 'Kafka', sub: 'keyed by product id', tone: 'accent' },
          { label: 'Invalidator', sub: 'DEL or versioned SET', tone: 'ok' },
          { label: 'Redis + L1 broadcast', tone: 'ok' },
        ],
        caption: 'Uber\'s CacheFront and Facebook\'s mcsqueal both take this shape.',
      },
      insight: 'Mapping row → cache keys is the hard part. A row may feed several cached views; keep that mapping in one place, next to the invalidator.',
    },
    {
      title: 'Delete or update from the pipeline',
      hook: 'Delete is always safe; update is faster but only safe for one-row projections.',
      body: [
        'Deleting means the next read rebuilds from the source, so derived values (joins, aggregates, rendered views) stay correct. The cost is a refill per change: on a key changed many times per second, that is a herd, so pair it with leases or single-flight.',
        'Updating from the event (versioned SET) keeps hot keys warm and avoids refills, but only works when the event contains the whole cached value. For a value built from several tables, versions from different tables are not comparable and a single event cannot rebuild it.',
      ],
      insight: 'Default to delete. Add versioned updates for specific hot, one-to-one projections where refill load hurts.',
    },
    {
      title: 'L1s and regions multiply the problem',
      hook: 'Every extra copy is another place an invalidation can miss.',
      body: [
        'Per-pod L1 caches need a broadcast: pub/sub, Redis 6 client-side caching (`CLIENT TRACKING` pushes invalidations for keys a client has read), or a per-pod stream consumer. Pub/sub is fire-and-forget, so keep a short L1 TTL and flush the L1 on reconnect.',
        'Across regions, the invalidation for a region must not overtake replication into that region. Otherwise the region\'s cache is cleared, a reader refills from its lagging replica, and the stale value is back. Facebook\'s answer is to run the invalidator in each region off that region\'s own replica log (mcsqueal), so the delete always follows the data.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['US primary', 'EU replica', 'EU cache', 'EU reader'],
        messages: [
          { from: 'US primary', to: 'EU cache', label: 'DEL price (too early)', tone: 'bad' },
          { from: 'EU reader', to: 'EU cache', label: 'GET → miss' },
          { from: 'EU reader', to: 'EU replica', label: 'read old row' },
          { from: 'EU reader', to: 'EU cache', label: 'SET old price', tone: 'bad' },
          { from: 'US primary', to: 'EU replica', label: 'new row arrives', dashed: true },
        ],
        caption: 'Fix: the EU invalidator tails the EU replica, so DEL follows the data.',
      },
      insight: 'Each region\'s cache should be invalidated by that region\'s own copy of the data.',
    },
    {
      title: 'Read-your-writes without global strong consistency',
      hook: 'Most staleness complaints come from the author, and only the author needs the fix.',
      body: [
        'After a user writes, set a short-lived marker (a cookie, session field or per-user key, about the pipeline\'s p99 lag plus margin, e.g. 5 s). While it exists, that user\'s reads of the affected entity bypass caches and go to the primary, or to a replica known to be caught up past the write\'s position (a GTID or LSN in the marker).',
        'Facebook\'s memcache paper uses remote markers for the cross-region variant: a write from a non-primary region sets a marker so subsequent reads in that region go to the primary region until replication catches up.',
      ],
      insight: 'Read-your-writes for the author plus bounded staleness for everyone else covers most product requirements, at a fraction of the cost of strong consistency.',
    },
  ],
  evolution: [
    { scale: 'One service, one cache', design: 'Cache-aside, delete-on-write, TTL on every key.', trigger: 'Staleness tickets traced to a second writer or a race.' },
    { scale: 'Several writers', design: 'CDC from the binlog drives invalidation; writers only commit. Leases or versioned fills on hot keys.', trigger: 'Redis load or p99 drives a per-pod L1.' },
    { scale: 'L1 + L2', design: 'Pub/sub broadcast to L1s with 1 s TTL; flush on reconnect; staleness sampling.', trigger: 'A second region with its own cache.' },
    { scale: 'Multi-region', design: 'Per-region invalidators off local replica logs, remote markers for read-your-writes, per-region lag SLOs.', trigger: 'Derived caches and many key mappings make invalidation logic a product of its own; consider a cache platform (CacheFront-style).' },
  ],
  failures: [
    { name: 'Stale set after delete', symptom: 'A key holds an old value after a write until its TTL.', detect: 'Staleness sampler: compare cache vs DB for random recent writes.', mitigate: 'Leases or versioned fills with tombstones.' },
    { name: 'Invalidation pipeline lag', symptom: 'Changes take seconds to minutes to appear; no errors anywhere.', detect: 'Consumer lag in seconds (event commit time vs now); end-to-end canary writes.', mitigate: 'Autoscale invalidators on lag; alert at the staleness SLO; TTL backstop.' },
    { name: 'Missed L1 broadcast', symptom: 'One pod serves the old value while others are fresh.', detect: 'Per-pod staleness sampling; subscriber reconnect counts.', mitigate: 'Short L1 TTL, full L1 flush on reconnect, versioned entries.' },
    { name: 'Invalidation overtakes replication', symptom: 'A remote region keeps showing old values after updates.', detect: 'Staleness by region correlated with replica lag.', mitigate: 'Invalidate each region from its own replica\'s log.' },
    { name: 'Missing key mapping', symptom: 'A derived view (search card, aggregate) stays stale while the entity is fresh.', detect: 'Staleness sampling per cached view type.', mitigate: 'Central row → keys mapping maintained with the cache schema; short TTL on derived views.' },
  ],
  numbers: [
    { label: 'CDC pipeline lag (binlog → invalidation)', value: '~100 ms–1 s', note: 'p99; more under load' },
    { label: 'In-process L1 TTL for hot data', value: '0.5–2 s' },
    { label: 'Redis pub/sub fan-out latency', value: '< 1 ms in-region' },
    { label: 'Tombstone / lease window after delete', value: '~2–10 s' },
    { label: 'Read-your-writes marker lifetime', value: '~p99 lag + margin (e.g. 5 s)' },
    { label: 'Facebook memcache lease rate per key', value: '1 token / 10 s (default)' },
    { label: 'Uber CacheFront read throughput', value: 'tens of millions of reads/s' },
  ],
  capacity: {
    question: 'A product catalogue has 30k reads/s (97% reads) and 900 writes/s across four writer services, 20 pods with L1s, and one region. Size the invalidation path.',
    steps: [
      'Change events: 900 writes/s, each touching ~2 cached keys (entity plus a derived view) ≈ 1,800 invalidations/s.',
      'Invalidator: ~1,000 cache ops/s per worker with network round trips; 2 workers carry 1,800/s at ~90%, so run 3–4 for headroom and failover.',
      'L1 broadcast: 1,800 messages/s × 20 pods = 36k deliveries/s from pub/sub, which is trivial for Redis pub/sub.',
      'Staleness: binlog read ~50 ms + Kafka ~20 ms + worker ~10 ms + broadcast ~1 ms ≈ 100 ms typical; set the SLO at 1 s p99 and alert on lag.',
    ],
    answer: 'Four invalidator workers, one keyed Kafka topic, Redis pub/sub for L1s, and a 1 s staleness SLO with TTLs as the backstop: modest infrastructure for removing a whole class of bugs.',
  },
  pitfalls: [
    { trap: '"We delete on write, so the cache is consistent."', better: 'Name the stale-set and delete-before-commit races, and close them with leases or versions plus post-commit invalidation.' },
    { trap: 'Relying on every writer to invalidate.', better: 'Drive invalidation from the change log so coverage does not depend on code review.' },
    { trap: 'Invalidating every region from the primary region.', better: 'Invalidate each region from its own replica log so deletes never overtake data.' },
    { trap: 'Removing TTLs because CDC handles invalidation.', better: 'Keep TTLs as the bound on staleness when the pipeline fails.' },
  ],
  interview: [
    {
      q: 'Four services write the products table, and users see stale prices. Fix it.',
      a: 'Stop relying on writers. Tail the binlog with Debezium into a Kafka topic keyed by product id; an invalidator deletes (or version-sets) the Redis keys and broadcasts to pod L1s. Fills are versioned so a slow reader cannot overwrite a newer price. Keep TTLs as a backstop, alert on pipeline lag in seconds, and give the seller read-your-writes with a short marker.',
      followUps: ['What if the invalidator is down for 10 minutes?', 'How do you know which keys a row affects?', 'How do you measure staleness?'],
      seniorSignal: 'Separates coverage (CDC), ordering (versions) and bounding (TTL), and measures staleness.',
    },
    {
      q: 'Explain the stale-set race and two ways to close it.',
      a: 'A reader misses, reads v1, stalls; a writer commits v2 and deletes; the reader sets v1. Leases: the miss returns a token that the delete invalidates, so the late set is rejected. Versions: the fill is a compare-and-set against the stored version, with a short tombstone after deletes so a late fill still loses.',
      followUps: ['Why is a tombstone needed with versions?', 'What do leases add for hot keys?'],
      seniorSignal: 'Knows both mechanisms and why deletes need a memory.',
    },
    {
      q: 'You add a second region with its own Redis. What changes in invalidation?',
      a: 'Each region runs its own invalidator off its own replica\'s change log, so the delete happens after the data arrives there. Authors writing from a remote region get read-your-writes through a marker that routes their reads to the primary region until replication catches up. Staleness SLOs become per region and include replication lag.',
      followUps: ['What if the replica is minutes behind?', 'Could you use a global pub/sub instead?'],
      seniorSignal: 'Spots the "invalidation overtakes replication" race unprompted.',
    },
    {
      q: 'When would you update the cache from the change stream instead of deleting?',
      a: 'For hot keys where refill herds hurt, and only when the event carries the whole cached value (a projection of one row) and versions are comparable. For values derived from several tables I delete and let one reader rebuild under a lease.',
      followUps: ['How would you handle a derived view that is also hot?', 'Where do the versions come from if the table has no version column?'],
      seniorSignal: 'Ties the choice to the shape of the cached value.',
    },
    {
      q: 'How would you prove the cache is consistent enough?',
      a: 'Measure it. A sampler reads random recently-written keys from cache and DB and reports a mismatch rate and age; canary writes measure end-to-end invalidation latency; dashboards show consumer lag in seconds. Set SLOs on those, not on a feeling.',
      followUps: ['What mismatch rate would you accept?', 'How do you avoid the sampler adding load?'],
      seniorSignal: 'Treats staleness as a measurable SLO with tooling.',
    },
  ],
  takeaways: [
    'A cache is a **replica**: give it a replication story (ordered, complete, observable).',
    'Drive invalidation from the **change log**, not from each writer.',
    'Use **versions or leases** so older values always lose; keep tombstones after deletes.',
    '**Delete by default**; update from events only for hot, one-row projections.',
    'Broadcast to **L1s** with a short TTL; invalidate **each region from its own replica**.',
    'Give the **author read-your-writes**; give everyone else a measured staleness SLO.',
    'Keep **TTLs** as the bound when the pipeline fails.',
  ],
};

export default d;
