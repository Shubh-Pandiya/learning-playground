import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'cache',
  covers: ['local-cache'],
  eli5: {
    analogy: 'The chef’s prep counter',
    story: [
      'A restaurant keeps most food in a big walk-in fridge at the back. Every trip there takes a minute. So the chef keeps the things used most, like chopped onions and sauces, on a small counter right next to the stove. Grabbing from the counter takes one second.',
      'The counter is small, so the chef must decide what stays on it and what goes back. Food on the counter can also go stale: if the fridge gets a fresh batch, the counter still has the old one until someone swaps it.',
      'A cache is that counter. The database is the fridge. Most of the speed comes from a few popular items, and most of the bugs come from the counter and the fridge disagreeing.',
    ],
    mapping: [
      {
        everyday: 'Walk-in fridge at the back',
        technical: 'The database: complete and durable, but each read costs 1–10 ms and a share of a limited resource.',
      },
      {
        everyday: 'Prep counter by the stove',
        technical: 'The cache: a small, fast copy in RAM (Redis, Memcached or in-process memory), about 0.1–0.5 ms per read over the network.',
      },
      { everyday: 'Deciding what to put back when the counter is full', technical: 'The **eviction policy**: LRU, LFU, FIFO, ARC and so on.' },
      { everyday: 'Throwing out food after a few hours', technical: '**TTL** (time to live): an entry expires after a fixed time.' },
      { everyday: 'Fresh batch in the fridge, old batch on the counter', technical: '**Stale data**: the DB changed but the cache still holds the old value.' },
      {
        everyday: 'Fifty cooks running to the fridge for the same sauce',
        technical: 'A **stampede**: many requests miss at once and all hit the DB together.',
      },
    ],
    terms: [
      { term: 'Hit / miss', means: 'A hit means the value was in the cache. A miss means we had to go to the database.' },
      { term: 'Hit ratio', means: 'Hits divided by all lookups. 95% means only 1 in 20 reads reaches the database.' },
      { term: 'TTL', means: 'How long an entry may live before the cache deletes it automatically.' },
      { term: 'Eviction', means: 'Removing an entry because the cache is full, not because it expired.' },
      { term: 'Invalidation', means: 'Deleting or updating a cached entry because the source data changed.' },
      { term: 'Working set', means: 'The set of keys that gets most of the traffic during a period.' },
      { term: 'Cold cache', means: 'A cache that is empty or nearly empty, for example right after a restart, so most reads miss.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Cache-aside read, then write with invalidation',
      alt: 'The app first asks Redis for the key. On a hit it returns in about half a millisecond. On a miss it reads the database, writes the value into Redis with a TTL and returns. On a write the app updates the database first, then deletes the cache key so the next read reloads it.',
      art: `
 READ  user:42
  App ----GET user:42----------------> Redis
   |  <---- hit: value (~0.3 ms) ------'
   |  <---- miss: nil -----------------'
   |----SELECT * FROM users id=42----> DB   (~2-10 ms)
   |  <---- row ----------------------'
   |----SET user:42 <json> EX 300----> Redis
   '----> respond to client

 WRITE user:42
  App ----UPDATE users ... id=42-----> DB   (commit first)
  App ----DEL user:42----------------> Redis
  next read misses and reloads the fresh row
`,
    },
    layers: [
      {
        layer: 'Memory',
        detail:
          'Every byte lives in RAM. Redis adds about 50–90 bytes of bookkeeping per key (hash-table entry, object header, allocator rounding), so a million 100-byte values need well over 100 MB. Measure with `MEMORY USAGE key` instead of guessing.',
      },
      {
        layer: 'Data structure',
        detail:
          'Redis keeps all keys in one big hash table that it resizes gradually (incremental rehashing), so lookups stay O(1). The eviction policy does not keep a perfect LRU list: it samples a few random keys (`maxmemory-samples`, default 5) and evicts the best candidate among them.',
      },
      {
        layer: 'CPU',
        detail:
          'Redis runs commands on one main thread. A command is fast if it is O(1), but `KEYS *`, a huge `HGETALL` or a big `DEL` blocks every other client until it finishes. Network I/O threads (since 6.0) help with parsing and writing replies, not with slow commands.',
      },
      {
        layer: 'Network',
        detail:
          'Inside one data centre a round trip is about 0.1–0.5 ms, which is usually more than Redis spends executing the command. Pipelining and `MGET` batch many keys into one round trip, and connection pools avoid TCP and TLS handshakes per request.',
      },
      {
        layer: 'Disk',
        detail:
          'A cache does not need disk. Redis can still snapshot (RDB, via `fork()` and copy-on-write) or log writes (AOF) for faster warm restarts. The fork can briefly double memory on a write-heavy node, so leave headroom.',
      },
      {
        layer: 'Protocol',
        detail:
          'Redis speaks RESP, a simple text-framed protocol over TCP. Memcached has a text and a binary/meta protocol. Both clients usually choose the server for a key: Redis Cluster maps the key to one of 16,384 hash slots, and Memcached clients use consistent hashing.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Read and write strategies',
      intro:
        'These decide **who** loads data into the cache and **when** the database gets written. Pick per data type, not one for the whole system: a product page and a bank balance need different rules.',
      strategies: [
        {
          name: 'Cache-Aside (lazy loading)',
          plain: 'The application checks the cache first and, on a miss, loads from the database and puts the result into the cache itself.',
          how: [
            'Read: `GET key`. If found, return it.',
            'On a miss, read the database, then `SET key value EX ttl`.',
            'Write: update the database, then **delete** the cache key (do not overwrite it).',
            'The next read misses and loads the fresh value.',
          ],
          diagram: {
            title: 'Cache-aside: the app does the work',
            alt: 'The app talks to both the cache and the database. On a miss it reads the database and fills the cache. The cache never talks to the database.',
            art: `
   +-------+  1 GET   +-------+
   |       |--------->| cache |
   |  App  |<---------|       |  2 miss
   |       |          +-------+
   |       |  3 SELECT         ^
   |       |------------>+----+|4 SET key EX ttl
   |       |<------------| DB ||
   +-------+             +----+|
       '-----------------------'
`,
          },
          pros: [
            'Only data that is actually read gets cached, so memory is not wasted.',
            'If the cache is down, reads still work (slower) from the database.',
            'Simple and works with any cache and any database.',
          ],
          cons: [
            'The first read of each key is slow (a miss costs a cache round trip plus a DB read).',
            'Stale reads are possible: a slow reader can put an old value back after a writer deleted it.',
            'Every service that reads the data must repeat the same caching logic.',
          ],
          useCases: [
            'User profiles, product pages and configuration read far more often than written.',
            'The default for most web back ends using Redis or Memcached.',
          ],
          avoidWhen:
            'Avoid it when a stale read is unacceptable (balances, inventory decrements), or when misses are so expensive that you cannot afford any cold reads.',
        },
        {
          name: 'Read-Through',
          plain: 'The application only talks to the cache, and the cache itself loads missing data from the database.',
          how: [
            'The app calls `cache.get(key)`.',
            'On a miss, the cache library or service calls a loader function you registered.',
            'The cache stores the result and returns it.',
            'Many concurrent misses for one key can share one load (built into Caffeine, Guava and NCache-style loaders).',
          ],
          diagram: {
            title: 'Read-through: the cache owns loading',
            alt: 'The app only calls the cache. The cache calls the database through a loader when a key is missing.',
            art: `
   +-------+  get(k)  +---------------+  load(k)  +----+
   |  App  |--------->| cache + loader|---------->| DB |
   |       |<---------|               |<----------|    |
   +-------+  value   +---------------+   row     +----+
                       stores value, then returns
`,
          },
          pros: [
            'Caching logic lives in one place, so callers cannot forget it.',
            'Easy to add request coalescing so a miss storm becomes one database read.',
            'Clean code: callers never see a miss.',
          ],
          cons: [
            'The cache must know how to read your data, which couples it to the schema.',
            'If the cache layer fails, reads fail unless you add a fallback.',
            'Remote caches such as Redis do not do this natively; you need a library or a sidecar.',
          ],
          useCases: [
            'In-process caches (Caffeine, Guava `LoadingCache`) in front of a repository.',
            'DynamoDB Accelerator (DAX), which is a read-through and write-through cache for DynamoDB.',
          ],
          avoidWhen: 'Avoid it when many services with different access patterns share the cache and you cannot put one loader in charge.',
        },
        {
          name: 'Write-Through',
          plain: 'Every write goes to the cache and the database together, so the cache always has the latest value.',
          how: [
            'The app writes to the cache layer.',
            'The cache layer writes the database synchronously.',
            'The write succeeds only after both succeed.',
            'Reads then almost always hit fresh data.',
          ],
          diagram: {
            title: 'Write-through: both copies updated in the write path',
            alt: 'A write goes to the cache, which synchronously writes the database, then acknowledges the app.',
            art: `
   +-------+  write   +-------+  write   +----+
   |  App  |--------->| cache |--------->| DB |
   |       |<---------|       |<---------|    |
   +-------+   ack    +-------+   ack    +----+
        ack is sent only after BOTH have the value
`,
          },
          pros: [
            'Reads after writes see fresh data.',
            'No cold miss for recently written keys.',
            'Simple mental model for read-heavy data that changes occasionally.',
          ],
          cons: [
            'Every write pays two writes, so write latency goes up.',
            'You cache data that may never be read (write-heavy keys waste memory).',
            'Not atomic across two systems: if the DB write fails after the cache write, you must roll back or delete.',
          ],
          useCases: ['User settings and session data that are read right after being written.', 'DAX and some ORM second-level caches.'],
          avoidWhen: 'Avoid it for write-heavy data that is rarely read, such as logs or counters, where you pay twice for nothing.',
        },
        {
          name: 'Write-Behind (write-back)',
          plain: 'Writes go to the cache immediately, and the cache saves them to the database later in batches.',
          how: [
            'The app writes to the cache and gets an immediate ack.',
            'The cache queues the change.',
            'A background flusher batches and coalesces changes (10 updates to one key become 1 DB write).',
            'The database catches up seconds later.',
          ],
          diagram: {
            title: 'Write-behind: acknowledge first, persist later',
            alt: 'The app writes to the cache and is acknowledged. A queue inside the cache flushes batched writes to the database asynchronously.',
            art: `
   +-------+  write  +-------+   queue   +---------+  batch  +----+
   |  App  |-------->| cache |---------->| flusher |-------->| DB |
   |       |<--------|       |  k1,k2,k1 |  merges |  later  |    |
   +-------+  ack    +-------+           +---------+         +----+
        fast ack            <-- data at risk until flushed -->
`,
          },
          pros: [
            'Lowest write latency for the caller.',
            'Absorbs write bursts and merges repeated writes to the same key.',
            'Shields the database from spikes.',
          ],
          cons: [
            'If the cache node dies before flushing, those writes are **lost**.',
            'The database is behind, so other readers of the DB see old data.',
            'Harder to debug ordering and to handle a failed flush.',
          ],
          useCases: [
            'View counters, like counts and "last seen" timestamps where losing a few updates is acceptable.',
            'Game state or metrics aggregation that is flushed every few seconds.',
          ],
          avoidWhen:
            'Avoid it for money, orders or anything you must never lose, unless the cache itself is durable and replicated (for example Amazon MemoryDB).',
        },
        {
          name: 'Write-Around',
          plain: 'Writes go straight to the database and skip the cache, so only data that is later read gets cached.',
          how: [
            'Writes update the database only.',
            'The cache key is deleted (or left to expire).',
            'Reads use cache-aside or read-through to load on demand.',
          ],
          diagram: {
            title: 'Write-around: writes skip the cache',
            alt: 'Writes go directly to the database. Reads go through the cache, which loads from the database on a miss.',
            art: `
   write: App ------------------------------> DB
                     (optional DEL key) -> cache
   read : App --> cache --miss--> DB --fill--> cache
`,
          },
          pros: ['Does not fill the cache with data written once and never read.', 'Simple write path.', 'Pairs naturally with cache-aside.'],
          cons: ['A read right after a write is a miss (slower).', 'If you forget the delete, readers see stale data until the TTL.'],
          useCases: ['Uploads, audit logs, chat history and bulk imports where most written items are rarely re-read soon.'],
          avoidWhen: 'Avoid it when users usually read what they just wrote, such as editing a profile and viewing it.',
        },
        {
          name: 'Refresh-Ahead',
          plain: 'The cache reloads popular entries shortly before they expire, so readers never see the miss.',
          how: [
            'Each entry has a TTL and a refresh threshold, for example 80% of the TTL.',
            'A read after the threshold returns the current value and triggers a background reload.',
            'A probabilistic variant (XFetch) makes each request refresh early with a small, rising probability.',
            'Cold, unread keys are not refreshed and expire normally.',
          ],
          diagram: {
            title: 'Refresh-ahead: reload before the TTL runs out',
            alt: 'A timeline of an entry. Before 80 percent of the TTL, reads are plain hits. After it, a read still returns the cached value but starts a background reload, so the entry is renewed before it expires.',
            art: `
   t=0          t=0.8*TTL             t=TTL
   |---- hit ----|--- hit + reload ---|  (would expire)
                 '-> background load -> new value, TTL reset
   readers keep getting hits; no one waits on a miss
`,
          },
          pros: ['Removes miss latency for hot keys.', 'Prevents expiry-driven stampedes.', 'Works with any read strategy.'],
          cons: [
            'Wastes work if a key is refreshed but never read again.',
            'Needs a background worker or async loader.',
            'Still serves slightly stale data between change and refresh.',
          ],
          useCases: ['Home-page feeds, price lists and configuration with predictable heavy reads.', 'Caffeine `refreshAfterWrite`.'],
          avoidWhen: 'Avoid it for long-tail keys where most entries are read once; you would refresh things nobody needs.',
        },
      ],
    },
    {
      name: 'Eviction policies',
      intro:
        'When the cache is full, the eviction policy decides which entry to drop. The right one depends on your traffic: steady popularity, one-off scans or a hot set that changes over time. Run the lab below to see all of these change the hit ratio.',
      strategies: [
        {
          name: 'LRU (Least Recently Used)',
          plain: 'Throw away the item that has not been used for the longest time.',
          how: [
            'Keep a hash map from key to a node in a doubly linked list.',
            'On every hit, move the node to the front.',
            'When full, remove the node at the back.',
            'Both operations are O(1).',
          ],
          diagram: {
            title: 'LRU list: hits move to the front, evict from the back',
            alt: 'A list of keys from most to least recent. A hit on key C moves it to the front. When a new key arrives and the cache is full, the key at the back is evicted.',
            art: `
  most recent                      least recent
   [ A ] <-> [ B ] <-> [ C ] <-> [ D ]
   hit C:   [ C ] <-> [ A ] <-> [ B ] <-> [ D ]
   put E:   [ E ] <-> [ C ] <-> [ A ] <-> [ B ]   D evicted
   map: key -> node, so find + move is O(1)
`,
          },
          pros: ['Simple, O(1), and good for most web traffic where recent items are popular.', 'Adapts quickly when popularity changes.'],
          cons: [
            'A one-off scan (a batch job reading every row) flushes the hot set.',
            'An exact LRU list costs two pointers per entry and a lock on every hit in multi-threaded caches.',
          ],
          useCases: ['Default choice for sessions, pages and API responses.', 'Redis `allkeys-lru` (an approximation using random sampling).'],
          avoidWhen: 'Avoid pure LRU when big scans or crawlers share the cache with interactive traffic; use a scan-resistant policy.',
        },
        {
          name: 'LFU (Least Frequently Used)',
          plain: 'Throw away the item that has been used the fewest times.',
          how: [
            'Count uses per key.',
            'Group keys into buckets by count; track the lowest bucket.',
            'Evict the oldest key in the lowest bucket (O(1)).',
            'Real systems decay counts over time so old popularity fades (Redis uses an 8-bit logarithmic counter with decay).',
          ],
          diagram: {
            title: 'LFU buckets by use count',
            alt: 'Keys are grouped in buckets by how many times they were used. Eviction takes the oldest key from the lowest-count bucket.',
            art: `
   count 1 : [ F ] [ G ]       <- evict F (oldest, lowest)
   count 3 : [ C ]
   count 9 : [ A ] [ B ]
   hit on G: G moves from bucket 1 to bucket 2
`,
          },
          pros: ['Keeps steadily popular items even after a burst of new keys.', 'Scan resistant: one-off keys have count 1 and leave first.'],
          cons: [
            'Without decay, yesterday’s popular items stay forever (cache pollution); the lab shows LFU falling below FIFO when the hot set shifts.',
            'New items start with a low count and can be evicted before they prove themselves.',
          ],
          useCases: ['Stable popularity such as a product catalogue or reference data.', 'Redis `allkeys-lfu` with `lfu-decay-time`.'],
          avoidWhen: 'Avoid LFU without decay when trends change daily (news, social feeds).',
        },
        {
          name: 'FIFO (First In, First Out)',
          plain: 'Throw away whatever was added first, no matter how often it is used.',
          how: ['Append new keys to a queue.', 'When full, drop the head of the queue.', 'Hits do not change the order.'],
          diagram: {
            title: 'FIFO queue',
            alt: 'Keys enter at the back of a queue and are evicted from the front. Hits do not move anything.',
            art: `
   newest                         oldest
   in --> [ E ] [ D ] [ C ] [ B ] [ A ] --> evict A
   put F: [ F ] [ E ] [ D ] [ C ] [ B ]     A is gone
   hits on A never moved it: age alone decides
`,
          },
          pros: [
            'Cheapest: no work on hits, so no lock contention; good for flash and very high throughput.',
            'Predictable. A large study of Twitter’s caches found FIFO close to LRU for many workloads.',
          ],
          cons: ['Evicts hot items just because they are old.', 'Usually a lower hit ratio than LRU on skewed traffic.'],
          useCases: ['Very high-throughput caches where hit bookkeeping is the bottleneck.', 'As a building block (S3-FIFO, segmented FIFO queues).'],
          avoidWhen: 'Avoid it when a small set of keys stays hot for a long time and memory is tight.',
        },
        {
          name: 'ARC (Adaptive Replacement Cache)',
          plain: 'Keep two lists, recently used and frequently used, and let the cache learn how much space each one deserves.',
          how: [
            'T1 holds keys seen once recently; T2 holds keys seen at least twice.',
            'B1 and B2 are "ghost" lists that remember recently evicted keys (keys only, no values).',
            'A hit in ghost B1 means "recency was undervalued", so grow T1’s share; a hit in B2 grows T2.',
            'The balance point `p` adapts on its own, with no tuning.',
          ],
          diagram: {
            title: 'ARC: two real lists, two ghost lists, one moving divider',
            alt: 'Four lists side by side: ghost B1, real T1, real T2 and ghost B2. A divider p between T1 and T2 moves left or right depending on which ghost list is getting hits.',
            art: `
   ghost B1   |   T1 (seen once)  p  T2 (seen 2+)   |  ghost B2
   [x][y][z]  |  [ ][ ][ ][ ]     |  [ ][ ][ ][ ]   |  [u][v]
   hit in B1 --> move p right (more room for recency)
   hit in B2 --> move p left  (more room for frequency)
`,
          },
          pros: ['Scan resistant and adapts to shifting popularity; in the lab it stays near the top in every workload.', 'No tuning knob.'],
          cons: [
            'More memory (ghost lists) and more complex code.',
            'Was covered by an IBM patent (now expired), which is why some projects chose alternatives.',
          ],
          useCases: ['ZFS ARC file-system cache.', 'Storage controllers and databases with mixed scans and lookups.'],
          avoidWhen: 'Avoid it in a distributed cache where you cannot change the server’s policy; you usually choose between the policies the product offers.',
        },
        {
          name: 'W-TinyLFU',
          plain: 'Only let a new item into the cache if it looks more popular than the item it would replace.',
          how: [
            'A small LRU "window" (about 1%) admits every new key.',
            'A compact frequency sketch (Count-Min) estimates how often each key was asked for.',
            'When the window evicts a key, it competes with the main cache’s victim; the more frequent one stays.',
            'Counts are halved periodically so popularity ages.',
          ],
          diagram: {
            title: 'W-TinyLFU admission filter',
            alt: 'New keys enter a small window. When a candidate leaves the window it is compared with the main cache victim using a frequency sketch, and the less popular one is dropped.',
            art: `
   new key -> [ window LRU ~1% ] --candidate--+
                                              v
              freq sketch: f(candidate) vs f(victim)
                                              |
   [ main cache: segmented LRU ~99% ] <-- winner stays
                              loser is dropped
`,
          },
          pros: ['Near-optimal hit ratio across many traces with tiny memory overhead.', 'Default in Caffeine (Java), and influential in Ristretto (Go).'],
          cons: ['Harder to reason about and to explain.', 'Only available in libraries; you do not get it in Redis or Memcached.'],
          useCases: ['In-process caches in JVM and Go services (Caffeine, Ristretto).'],
          avoidWhen: 'Avoid hand-rolling it; use the library or keep a simpler policy.',
        },
        {
          name: 'CLOCK (second chance)',
          plain: 'An LRU approximation: give each item a "recently used" bit and sweep a hand around a circle, evicting the first item whose bit is off.',
          how: [
            'Entries sit in a circular array, each with a reference bit.',
            'A hit sets the bit to 1, with no list movement and no lock.',
            'To evict, the hand moves forward: a bit of 1 is cleared (second chance), a bit of 0 is evicted.',
          ],
          diagram: {
            title: 'CLOCK hand sweeping reference bits',
            alt: 'Entries arranged in a circle with reference bits. The hand clears bits that are 1 and evicts the first entry whose bit is 0.',
            art: `
            [A:1]
     [F:0]        [B:1]      hand -> B: bit 1 -> clear, move on
    ^                         C: bit 0 -> evict C
  hand [E:1]      [C:0]
            [D:1]
`,
          },
          pros: ['Close to LRU hit ratio with almost no cost per hit.', 'Easy to make concurrent.'],
          cons: ['Still not scan resistant on its own.', 'Eviction can take a long sweep when most bits are 1.'],
          useCases: ['OS page caches and database buffer pools (PostgreSQL uses a clock-sweep).'],
          avoidWhen: 'Avoid it when you need frequency awareness; pair it with an admission filter or use ARC/TinyLFU.',
        },
        {
          name: 'TTL-only and random eviction',
          plain: 'Let entries simply expire after a fixed time, and when memory runs out, drop random keys.',
          how: [
            'Every key gets an expiry time.',
            'Redis removes expired keys lazily on access and with a background sampler.',
            'Redis policies `volatile-ttl` (soonest-to-expire first), `allkeys-random` and `volatile-random` exist for this.',
            '`noeviction` rejects writes when full, which is right for data you must not silently lose.',
          ],
          diagram: {
            title: 'TTL expiry vs memory eviction',
            alt: 'Two separate mechanisms. TTL removes keys when their time is up. Eviction removes keys when memory is full, using the chosen policy.',
            art: `
   time-based : key -- EX 300 --> gone after 300 s
   memory-full: used > maxmemory --> policy picks victim
                allkeys-lru | allkeys-lfu | volatile-ttl
                allkeys-random | noeviction (reject writes)
`,
          },
          pros: [
            'TTL bounds staleness, which is a correctness tool, not only a memory tool.',
            'Random eviction is cheap and surprisingly decent with uniform traffic.',
          ],
          cons: ['Many keys with the same TTL expire together (see avalanche).', 'Random eviction ignores popularity.'],
          useCases: [
            'TTL on almost every cache entry as a safety net against missed invalidations.',
            '`noeviction` for a Redis used as a primary store or a queue.',
          ],
          avoidWhen: 'Avoid relying on TTL alone for data that must update immediately after a write; delete the key on write too.',
        },
      ],
    },
    {
      name: 'Invalidation and consistency',
      intro:
        'Caching is easy; keeping the copy correct is the hard part. These techniques decide how a change in the database reaches the cache, and how wrong a reader can be in the meantime.',
      strategies: [
        {
          name: 'Delete on write',
          plain: 'After changing the database, delete the cached key so the next reader loads the new value.',
          how: [
            'Commit the database transaction.',
            '`DEL key` in the cache.',
            'Delete instead of overwriting: two concurrent overwrites can land in the wrong order.',
            'Optionally delete again after a short delay ("double delete") to catch a racing reader.',
          ],
          diagram: {
            title: 'The race delete-on-write still has',
            alt: 'A reader misses and reads the old row. A writer then updates the database and deletes the key. The reader finally writes the old row into the cache, which stays stale until the TTL.',
            art: `
   reader: GET miss --- SELECT (old v1) ---------- SET v1 !!
   writer:            UPDATE v2 -- DEL key
   time ------------------------------------------------>
   result: cache holds v1 while DB holds v2 (until TTL)
   fix: leases / versioned SET / short TTL / double delete
`,
          },
          pros: ['Simple and works with cache-aside.', 'Never writes a computed value that could be wrong.'],
          cons: ['A slow reader can still re-insert old data (shown above).', 'If the delete fails (network blip), the key stays stale until the TTL.'],
          useCases: ['The default for cache-aside systems; combine it with a TTL as a backstop.'],
          avoidWhen: 'Avoid relying on it alone when many services write the same table; use change-data-capture invalidation instead.',
        },
        {
          name: 'CDC / event-driven invalidation',
          plain: 'A separate process watches the database’s change log and deletes the matching cache keys.',
          how: [
            'The database writes every commit to its log (MySQL binlog, Postgres WAL).',
            'A CDC tool (Debezium, Maxwell, or Meta’s McSqueal) tails the log.',
            'For each changed row it computes affected keys and sends deletes.',
            'Deletes are retried until they succeed.',
          ],
          diagram: {
            title: 'Invalidation from the commit log',
            alt: 'Writers only write to the database. A CDC reader tails the commit log and sends delete messages to the cache, so every writer is covered.',
            art: `
   any writer --> DB --commit log--> CDC reader --> DEL keys
                                     (retries)      |
   readers ------------------------------> cache <--'
`,
          },
          pros: ['Covers every writer, including scripts and other services.', 'Retries make lost deletes rare.', 'Decouples writers from cache code.'],
          cons: ['Adds pipeline lag (usually tens of ms to seconds).', 'Another system to run and monitor.'],
          useCases: ['Meta’s memcache invalidation from MySQL commit logs.', 'Large shared databases with many writers.'],
          avoidWhen: 'Avoid it for a single small service where delete-on-write in one code path is enough.',
        },
        {
          name: 'Versioned keys',
          plain: 'Put a version number in the key, so a change creates a new key and old entries are simply never read again.',
          how: [
            'Store a version per entity, for example `user:42:v7`.',
            'A write bumps the version in the database (or in a tiny version key).',
            'Readers build the key from the current version.',
            'Old versions expire by TTL.',
          ],
          diagram: {
            title: 'Versioning makes stale entries unreachable',
            alt: 'Readers build the key from the current version number. After a write bumps the version from 7 to 8, readers ask for v8 and never see the old v7 entry.',
            art: `
   version(user:42) = 7  -> GET user:42:v7  (hit)
   write: version -> 8    -> GET user:42:v8  (miss, load)
   user:42:v7 is never read again; TTL cleans it up
`,
          },
          pros: ['No race: an old value can never be served for a new version.', 'Great for immutable assets (`app.3f9a.js`) and whole-namespace flushes.'],
          cons: ['Needs a reliable way to read the current version (itself a hot key).', 'Old versions waste memory until they expire.'],
          useCases: ['CDN asset fingerprinting, template and config caches.', 'Bumping a namespace version to invalidate a whole tenant at once.'],
          avoidWhen: 'Avoid it when the version lookup costs as much as the data itself.',
        },
        {
          name: 'Leases',
          plain:
            'On a miss, the cache hands one client a ticket to refill the key; everyone else waits briefly, and a refill with an outdated ticket is rejected.',
          how: [
            'First miss gets a lease token; others get "wait and retry" or a stale value.',
            'The lease holder loads from the database and sets the value with its token.',
            'A delete in the meantime invalidates the token, so a stale set is rejected.',
            'Meta described this in "Scaling Memcache at Facebook".',
          ],
          diagram: {
            title: 'Lease: one refill, stale sets rejected',
            alt: 'Client A misses and gets a lease token. Clients B and C are told to wait. A writer deletes the key, which invalidates token A, so when A tries to set an old value the cache rejects it.',
            art: `
   A: GET miss -> lease T1      B,C: GET miss -> "wait"
   writer: UPDATE DB, DEL key  (T1 now invalid)
   A: SET key v_old token=T1  --> rejected
   B: retry GET -> miss -> lease T2 -> SET v_new -> ok
`,
          },
          pros: ['Solves both the stale-set race and the stampede.', 'Bounded database load per key.'],
          cons: ['Needs cache support (Memcached meta commands) or a custom protocol.', 'Waiters add a little latency.'],
          useCases: ['Very high-read systems such as social feeds at Meta scale.'],
          avoidWhen: 'Avoid it when a simple TTL and a single-flight lock already meet your staleness and load goals.',
        },
      ],
    },
    {
      name: 'Where the cache lives (topology)',
      intro:
        'The same policy behaves very differently depending on whether the cache is inside each process, a shared cluster, or both. This is also where the **local cache** distractor from the playground belongs.',
      strategies: [
        {
          name: 'In-process (local) cache',
          plain: 'Each server keeps its own small cache in its own memory.',
          how: [
            'A hash map with eviction (Caffeine, Guava, an LRU dict) inside the app process.',
            'Lookup costs nanoseconds: no network.',
            'Each instance fills its own copy independently.',
          ],
          diagram: {
            title: 'Every instance has its own copy',
            alt: 'Three app instances behind a load balancer, each with its own cache. A write invalidates one instance’s copy while the other two still serve the old value.',
            art: `
            LB
     .------+------.
     v      v      v
   [app1] [app2] [app3]
   [ c1 ] [ c2 ] [ c3 ]   write via app1 clears c1 only
   c2, c3 still stale until TTL or a broadcast
`,
          },
          pros: ['Fastest possible reads, no extra infrastructure.', 'Survives a remote cache outage.'],
          cons: [
            'N copies: N times the memory and N times the misses.',
            'Copies disagree after writes, so users see values flip between requests.',
            'Lost on every deploy or restart.',
          ],
          useCases: ['Tiny, rarely changing data: feature flags, config, currency tables, compiled templates.'],
          avoidWhen: 'Avoid it as the only cache for data users change and then read back (profiles, carts); it is the playground’s "local cache" mistake.',
        },
        {
          name: 'Distributed (remote) cache',
          plain: 'All servers share one cache cluster over the network.',
          how: [
            'Clients hash the key to a shard (Redis Cluster slots or consistent hashing in Memcached clients).',
            'Each shard has replicas for failover.',
            'All app instances see the same value.',
          ],
          diagram: {
            title: 'One shared cache tier, sharded by key',
            alt: 'Many app instances talk to a sharded cache cluster. Each key maps to one shard, and each shard has a replica.',
            art: `
   [app1] [app2] [app3] ... [appN]
      \\      |      |       /
       hash(key) -> slot -> shard
   [shard A + replica] [shard B + replica] [shard C + replica]
`,
          },
          pros: ['One copy per key, so one invalidation is enough.', 'Scales memory by adding shards.', 'Survives app deploys.'],
          cons: ['Network hop on every read.', 'A new failure domain: an outage can push all traffic to the database.', 'Hot keys still land on one shard.'],
          useCases: ['Sessions, user and product data, rate-limit counters, leaderboards.'],
          avoidWhen: 'Avoid it for data needed in a tight loop thousands of times per request; use a local cache for that.',
        },
        {
          name: 'Near cache (two-tier L1 + L2)',
          plain: 'Keep a tiny, short-lived local cache in front of the shared cache.',
          how: [
            'L1: in-process, small, TTL of seconds.',
            'L2: shared Redis or Memcached.',
            'Misses go L1 -> L2 -> DB.',
            'Invalidation can be broadcast (Redis client-side caching with tracking, or pub/sub).',
          ],
          diagram: {
            title: 'L1 in the process, L2 shared',
            alt: 'A request checks the local L1 cache, then the shared L2 cache, then the database. Writes publish an invalidation that clears every L1.',
            art: `
   request -> L1 (local, ~1 s TTL) -> L2 (Redis) -> DB
                ^                        |
                '-- invalidate msg <-----' on write
`,
          },
          pros: ['Takes hot-key load off the shared cache.', 'Cuts latency for the hottest keys to nanoseconds.'],
          cons: ['Two places to be stale.', 'Invalidation broadcast adds complexity.'],
          useCases: ['Hot keys (celebrity profiles, global config) in high-QPS services.', 'Redis 6 client-side caching (`CLIENT TRACKING`).'],
          avoidWhen: 'Avoid it if you cannot tolerate even one second of staleness for the data.',
        },
        {
          name: 'Replicated cache',
          plain: 'Copy the whole data set to every cache node, so any node can answer any read.',
          how: ['Every write is sent to all nodes.', 'Reads go to the nearest or least busy node.', 'Capacity is limited to one node’s memory.'],
          diagram: {
            title: 'Full copy on every node',
            alt: 'A write fans out to three cache nodes, each holding the full data set. Reads can go to any node.',
            art: `
           write k=v
      .------+------.
      v      v      v
   [all]  [all]  [all]   each node holds every key
   reads: any node; capacity = one node's RAM
`,
          },
          pros: ['Reads scale with the number of nodes.', 'Hot keys are spread naturally.'],
          cons: ['Writes cost N times.', 'The data set must fit on one node.'],
          useCases: ['Small, very hot reference data, read replicas of a Redis primary.'],
          avoidWhen: 'Avoid it for large or write-heavy data; shard instead.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Cache stampede (thundering herd)',
      plain: 'A popular key expires and hundreds of requests miss at the same moment, all running the same expensive database query.',
      symptom: 'A sudden DB CPU and latency spike every time a hot key expires, often every N minutes like clockwork.',
      detect:
        'Alert on DB queries per second for one statement fingerprint, and on miss counts per key prefix. Spikes aligned to TTL boundaries are the giveaway.',
      prevent:
        'Single-flight (one loader per key, others wait), a short Redis lock (`SET lock:k 1 NX PX 3000`), refresh-ahead or probabilistic early refresh (XFetch), and serve-stale-while-revalidate.',
      fix: 'Temporarily raise the TTL of the hot key or pin it, and shed or queue the duplicate loads. Add coalescing before the next expiry.',
      diagram: {
        title: 'One expiry, 500 identical DB queries',
        alt: 'At expiry, every request that arrives during the 50 millisecond rebuild misses and queries the database, making 500 queries instead of one.',
        art: `
   10,000 req/s on key K, rebuild = 50 ms
   t=0 expire
   |<---------- 50 ms rebuild ---------->|
   req req req ... (500 requests) ...    | SET K
    |   |   |                             
    v   v   v   500 x same SELECT -> DB overload
   with single-flight: 1 SELECT, 499 wait or read stale
`,
      },
    },
    {
      name: 'Cache penetration',
      plain: 'Requests ask for keys that do not exist, so they miss the cache every time and always hit the database.',
      symptom: 'High miss ratio and DB load from lookups that return no rows, often from scrapers or attackers iterating random ids.',
      detect: 'Track "miss and DB returned nothing" as its own metric; alert when that share rises.',
      prevent:
        'Cache the "not found" result with a short TTL (negative caching), put a Bloom filter of valid ids in front, and validate id formats at the edge.',
      fix: 'Rate-limit the offending clients and enable negative caching immediately; it needs no new infrastructure.',
      diagram: {
        title: 'Misses for keys that never exist',
        alt: 'A request for a non-existent id misses the cache and queries the database, which returns nothing, so nothing is cached and the next request repeats it. A Bloom filter or negative cache stops this.',
        art: `
   GET user:999999 -> cache miss -> DB: 0 rows -> nothing cached
   (repeat forever: every request reaches the DB)
   fix A: cache "NULL" for 60 s
   fix B: bloom.might_have(id)? no -> return 404 at once
`,
      },
    },
    {
      name: 'Cache avalanche',
      plain: 'Many keys expire at the same time, or the whole cache restarts, and the database suddenly receives all the traffic.',
      symptom: 'DB overload right after a deploy, a cache restart, or a bulk load that set the same TTL on millions of keys.',
      detect: 'Watch hit ratio as a time series; a drop from 95% to 40% in seconds, together with DB saturation, is an avalanche.',
      prevent:
        'Add jitter to TTLs (for example 300 s plus or minus 10%), warm the cache before routing traffic, keep replicas so a node loss does not empty the shard, and protect the DB with a circuit breaker and connection limits.',
      fix: 'Shed load (serve stale or degraded pages), throttle at the gateway, and warm the hottest keys from logs before reopening.',
    },
    {
      name: 'Hot key',
      plain: 'One key gets so much traffic that the single shard holding it melts, even though the rest of the cluster is idle.',
      symptom: 'One Redis node at 100% CPU or network while others are quiet; latency for unrelated keys on that node rises.',
      detect: '`redis-cli --hotkeys` (with an LFU policy), per-node CPU and network graphs, and key-level sampling in the client.',
      prevent: 'Add a near cache (L1) for the key, replicate it as `key#1..key#N` and read a random copy, and read from replicas for that key.',
      fix: 'Turn on the L1 cache or key splitting for that key prefix and rate-limit the caller if the traffic is abusive.',
      diagram: {
        title: 'Split one hot key into N copies',
        alt: 'A single hot key on one shard is copied into ten keys, each hashing to a different shard. Readers pick one copy at random, spreading the load.',
        art: `
   before: celeb:1 ----------------> shard B (100% CPU)
   after : celeb:1#0..#9 (copies)
           reader picks #r = rand(10)
           #0 -> A   #1 -> C   #2 -> B   ...  load / 10
   writes must update or delete all 10 copies
`,
      },
    },
    {
      name: 'Big key',
      plain: 'One value is huge (a 50 MB list or hash), so reading, deleting or migrating it blocks the cache.',
      symptom: 'Periodic latency spikes on one shard; slow log shows `HGETALL` or `DEL` on one key taking hundreds of ms.',
      detect: '`redis-cli --bigkeys`, `MEMORY USAGE`, and the slow log.',
      prevent: 'Keep values small (under about 100 KB is a common guideline), split big collections into buckets, paginate with `HSCAN`/`ZRANGE` ranges.',
      fix: 'Delete big keys with `UNLINK` (background free), then split them.',
    },
    {
      name: 'Cache poisoning by bad data',
      plain: 'A bug or an error page gets cached, and every user gets the wrong answer until it expires.',
      symptom: 'Many users suddenly see the same wrong value or an error response, which persists after the bug is fixed.',
      detect: 'Validate before caching and log what you cache; compare cached responses against the source in a sampled check.',
      prevent: 'Never cache error responses (or cache them very briefly), version the cache format, validate size and schema before `SET`.',
      fix: 'Bump the key version or delete by prefix, then fix the writer.',
    },
  ],
  matrix: {
    caption: 'Read and write strategies compared (typical, not guaranteed: depends on your data and setup)',
    rows: [
      {
        strategy: 'Cache-aside',
        latency: 'Hit fast; miss = cache + DB',
        consistency: 'Eventual; stale until delete or TTL',
        complexity: 'Low',
        cost: 'Low: caches only read data',
        bestFor: 'Read-heavy general web data',
      },
      {
        strategy: 'Read-through',
        latency: 'Same as cache-aside',
        consistency: 'Eventual',
        complexity: 'Medium: loader in the cache layer',
        cost: 'Low',
        bestFor: 'One owner of loading; coalesced misses',
      },
      {
        strategy: 'Write-through',
        latency: 'Writes slower (two writes)',
        consistency: 'Strong-ish for reads after writes',
        complexity: 'Medium',
        cost: 'Higher: caches unread writes',
        bestFor: 'Read-after-write data',
      },
      {
        strategy: 'Write-behind',
        latency: 'Fastest writes',
        consistency: 'DB lags; risk of loss',
        complexity: 'High',
        cost: 'Low DB cost',
        bestFor: 'Counters, metrics, loss-tolerant data',
      },
      {
        strategy: 'Write-around',
        latency: 'Read after write misses',
        consistency: 'Eventual',
        complexity: 'Low',
        cost: 'Lowest memory use',
        bestFor: 'Write-once, read-rarely data',
      },
      {
        strategy: 'Refresh-ahead',
        latency: 'No misses for hot keys',
        consistency: 'Bounded staleness',
        complexity: 'Medium',
        cost: 'Extra loads for unread keys',
        bestFor: 'Predictable hot keys',
      },
      {
        strategy: 'Near cache (L1 + L2)',
        latency: 'Nanoseconds for L1 hits',
        consistency: 'Two staleness windows',
        complexity: 'High',
        cost: 'Memory per instance',
        bestFor: 'Hot keys at very high QPS',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A cache is a second copy of data, so it is a consistency question: during normal operation (PACELC "else" branch) caches choose **latency over consistency**. That is the whole point.',
      'Redis replication is asynchronous. If a primary fails, acknowledged writes not yet copied can be lost, and Redis Cluster favours availability during partitions. `WAIT` reduces but does not remove that window.',
      'Write-through and leases move you toward read-your-writes consistency, but only for clients that go through the cache. Anything that reads the database directly can still disagree.',
      'If correctness matters, the database stays the source of truth: never decide money or inventory from a cached value alone.',
    ],
  },
  tools: [
    {
      name: 'Redis / Valkey',
      type: 'Open source',
      pickWhen: 'You need rich data types (hashes, sorted sets, streams), TTLs, Lua scripts, pub/sub or replication. The default choice.',
      avoidWhen: 'You need multi-threaded throughput on one huge node, or you only cache simple blobs at massive scale.',
    },
    {
      name: 'Memcached',
      type: 'Open source',
      pickWhen: 'Simple key/value blobs, multi-threaded, very predictable memory (slab allocator), huge fleets.',
      avoidWhen: 'You need persistence, replication, data structures or server-side scripts.',
    },
    {
      name: 'Amazon ElastiCache / Azure Cache / Memorystore',
      type: 'Managed cloud',
      pickWhen: 'You want managed Redis/Valkey or Memcached with failover, patching and backups handled.',
      avoidWhen: 'You need features or versions the provider does not offer, or the cost per GB is too high for your scale.',
    },
    {
      name: 'Amazon MemoryDB',
      type: 'Managed cloud',
      pickWhen: 'You want Redis-compatible storage that is durable (multi-AZ transaction log) and can be the primary database.',
      avoidWhen: 'You only need a cache; it is slower on writes and costs more than plain ElastiCache.',
    },
    {
      name: 'Caffeine (Java) / Ristretto (Go)',
      type: 'Library',
      pickWhen: 'In-process caching with an excellent eviction policy (W-TinyLFU), loaders and refresh-ahead.',
      avoidWhen: 'Many instances must see the same value immediately after a write.',
    },
    {
      name: 'Dragonfly / KeyDB',
      type: 'Open source',
      pickWhen: 'Redis-compatible but multi-threaded, to get more throughput per node.',
      avoidWhen: 'You depend on exact Redis behaviour, modules or a large ecosystem of tooling.',
    },
    {
      name: 'Varnish / CDN edge cache',
      type: 'Open source',
      pickWhen: 'Caching whole HTTP responses in front of the app; see the CDN guide.',
      avoidWhen: 'You need per-object application logic or partial updates.',
    },
  ],
  companies: [
    {
      company: 'Meta (Facebook)',
      what: 'Described a memcached fleet serving billions of requests per second. Writers commit to MySQL and a daemon (McSqueal) reads the commit log to send deletes. **Leases** stop stale sets and thundering herds, and regional pools plus a "gutter" pool absorb failures.',
      source: { title: 'Scaling Memcache at Facebook (NSDI 2013)', url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala' },
    },
    {
      company: 'Twitter',
      what: 'Analysed traces from 153 in-memory cache clusters. Many workloads are write-heavy rather than read-heavy, TTLs are short and essential, and in their simulations **FIFO worked best for a large number of workloads**, which challenges the habit of always choosing LRU.',
      source: {
        title: 'A large scale analysis of hundreds of in-memory cache clusters at Twitter (OSDI 2020)',
        url: 'https://www.usenix.org/conference/osdi20/presentation/yang',
      },
    },
    {
      company: 'Netflix',
      what: 'Built **EVCache**, a memcached-based cache replicated across availability zones, so that losing one zone does not empty the cache; clients write to all zone replicas and read from their local one.',
      source: { title: 'Netflix EVCache (GitHub)', url: 'https://github.com/Netflix/EVCache' },
    },
  ],
  lab: {
    title: 'Compare eviction policies, then stop a stampede and a penetration attack',
    goal: 'See with your own numbers why LRU beats FIFO, why LFU collapses when popularity shifts, how ARC adapts, how much load a stampede adds, and how negative caching and a Bloom filter stop penetration.',
    prereqs: ['Python 3.8 or newer (`python3 --version`).', 'No packages to install: only the standard library.', 'About one second of run time.'],
    file: {
      name: 'cache_lab.py',
      code: `"""Cache lab: eviction policies, stampede protection and penetration defences.
Python 3 standard library only. Deterministic: same output on every run."""
import bisect
import math
import hashlib
import random
from collections import OrderedDict, defaultdict

KEYS = 10_000          # distinct keys in the database
REQUESTS = 60_000     # requests per workload


def zipf_sampler(n, alpha, rng):
    """Popular keys are asked for far more often (like real traffic)."""
    weights = [1 / (rank ** alpha) for rank in range(1, n + 1)]
    total, acc, cdf = sum(weights), 0.0, []
    for w in weights:
        acc += w
        cdf.append(acc / total)
    return lambda: bisect.bisect_left(cdf, rng.random())


def workload(kind):
    """normal: steady popularity. scans: a batch job reads one-time keys. shift: the hot set changes halfway."""
    rng = random.Random(42)
    draw = zipf_sampler(KEYS, 0.9, rng)
    out, scan_key = [], KEYS
    for i in range(REQUESTS):
        if kind == "scans" and i % 15_000 == 7_500:
            out.extend(range(scan_key, scan_key + 2_000))
            scan_key += 2_000
        k = draw()
        if kind == "shift" and i >= REQUESTS // 2:
            k = (k + KEYS // 2) % KEYS                             # yesterday's hits go cold
        out.append(k)
    return out


class FIFO:
    def __init__(self, cap): self.cap, self.d = cap, OrderedDict()
    def get(self, k): return k in self.d
    def put(self, k):
        if len(self.d) >= self.cap: self.d.popitem(last=False)   # evict the oldest insert
        self.d[k] = 1


class LRU(FIFO):
    def get(self, k):
        if k in self.d:
            self.d.move_to_end(k)                                  # touched: now most recent
            return True
        return False


class LFU:
    """O(1) LFU: buckets of keys per use-count; evict the oldest key in the lowest bucket."""
    def __init__(self, cap): self.cap, self.freq, self.buckets, self.min = cap, {}, defaultdict(OrderedDict), 0
    def get(self, k):
        if k not in self.freq: return False
        f = self.freq[k]
        del self.buckets[f][k]
        if not self.buckets[f]:
            del self.buckets[f]
            if self.min == f: self.min = f + 1
        self.freq[k] = f + 1
        self.buckets[f + 1][k] = 1
        return True
    def put(self, k):
        if len(self.freq) >= self.cap:
            victim, _ = self.buckets[self.min].popitem(last=False)
            if not self.buckets[self.min]: del self.buckets[self.min]
            del self.freq[victim]
        self.freq[k], self.min = 1, 1
        self.buckets[1][k] = 1


class ARC:
    """Adaptive Replacement Cache (Megiddo & Modha, FAST 2003).
    T1 = seen once recently, T2 = seen at least twice; B1/B2 = ghost lists of evicted keys.
    p is the target size of T1 and moves toward whichever ghost list keeps getting hits."""
    def __init__(self, cap):
        self.c, self.p = cap, 0
        self.t1, self.t2, self.b1, self.b2 = OrderedDict(), OrderedDict(), OrderedDict(), OrderedDict()
        self.hit = False

    def _replace(self, in_b2):
        if self.t1 and (len(self.t1) > self.p or (in_b2 and len(self.t1) == self.p)):
            k, _ = self.t1.popitem(last=False); self.b1[k] = 1
        else:
            k, _ = self.t2.popitem(last=False); self.b2[k] = 1

    def get(self, k):
        self.hit = k in self.t1 or k in self.t2
        if k in self.t1: del self.t1[k]; self.t2[k] = 1
        elif k in self.t2: self.t2.move_to_end(k)
        return self.hit

    def put(self, k):
        c = self.c
        if k in self.b1:
            self.p = min(c, self.p + max(len(self.b2) // max(len(self.b1), 1), 1))
            self._replace(False); del self.b1[k]; self.t2[k] = 1; return
        if k in self.b2:
            self.p = max(0, self.p - max(len(self.b1) // max(len(self.b2), 1), 1))
            self._replace(True); del self.b2[k]; self.t2[k] = 1; return
        l1 = len(self.t1) + len(self.b1)
        if l1 == c:
            if len(self.t1) < c: self.b1.popitem(last=False); self._replace(False)
            else: self.t1.popitem(last=False)
        elif l1 < c and l1 + len(self.t2) + len(self.b2) >= c:
            if l1 + len(self.t2) + len(self.b2) == 2 * c: self.b2.popitem(last=False)
            self._replace(False)
        self.t1[k] = 1


def hit_ratio(policy, cap, reqs):
    cache, hits = policy(cap), 0
    for k in reqs:
        if cache.get(k): hits += 1
        else: cache.put(k)                                         # cache-aside: miss -> load -> fill
    return hits / len(reqs)


def part1():
    print("PART 1  Hit ratio by eviction policy (cache-aside, Zipf 0.9 traffic)")
    print("  workload            size    FIFO    LRU    LFU    ARC")
    for kind in ("normal", "scans", "shift"):
        reqs = workload(kind)
        for pct in (1, 10):
            cap = KEYS * pct // 100
            row = [hit_ratio(p, cap, reqs) for p in (FIFO, LRU, LFU, ARC)]
            print(f"  {kind:<8} {len(reqs):>7,} req  {pct:>3}%  " + "  ".join(f"{r:5.1%}" for r in row))


def part2():
    print("PART 2  Stampede on one hot key (10,000 req/s, rebuild takes 50 ms)")
    qps, rebuild_ms = 10_000, 50
    arrivals = [i * 1000 / qps for i in range(int(qps * 0.2))]   # 200 ms of traffic after expiry
    naive = sum(1 for t in arrivals if t < rebuild_ms)            # every miss before refill rebuilds
    print(f"  no protection        : {naive} DB queries for the same key")
    print(f"  single-flight lock   : 1 DB query, {naive - 1} requests wait or get stale data")
    rng = random.Random(7)
    ttl_ms, beta, early, now = 60_000, 1.0, None, 0.0
    while now < ttl_ms:                                            # XFetch: refresh early, randomly
        if now - rebuild_ms * beta * math.log(rng.random()) >= ttl_ms:
            early = now
            break
        now += 1000 / qps
    print(f"  probabilistic early  : 1 DB query, refreshed {ttl_ms - early:.0f} ms before expiry")


class Bloom:
    def __init__(self, bits, hashes): self.m, self.k, self.bits = bits, hashes, bytearray(bits // 8 + 1)
    def _idx(self, key):
        h = hashlib.sha256(str(key).encode()).digest()
        a, b = int.from_bytes(h[:8], "big"), int.from_bytes(h[8:16], "big")
        return [(a + i * b) % self.m for i in range(self.k)]
    def add(self, key):
        for i in self._idx(key): self.bits[i // 8] |= 1 << (i % 8)
    def might_have(self, key): return all(self.bits[i // 8] >> (i % 8) & 1 for i in self._idx(key))


def part3():
    print("PART 3  Penetration: 20,000 lookups, 30% for ids that do not exist (unbounded cache)")
    rng = random.Random(3)
    real = set(range(KEYS))
    lookups = [rng.randrange(KEYS) if rng.random() < 0.7 else KEYS + rng.randrange(2_000) for _ in range(20_000)]
    def run(negative_cache, bloom):
        cache, db = set(), 0
        for k in lookups:
            if bloom and not bloom.might_have(k): continue        # definitely absent: stop here
            if k in cache: continue
            db += 1
            if k in real or negative_cache: cache.add(k)           # cache "not found" too
        return db
    bf = Bloom(KEYS * 10, 7)
    for k in real: bf.add(k)
    fp = sum(bf.might_have(KEYS + i) for i in range(2_000)) / 2_000
    print(f"  plain cache-aside    : {run(False, None):>6} DB queries")
    print(f"  + negative caching   : {run(True, None):>6} DB queries")
    print(f"  + Bloom filter       : {run(False, bf):>6} DB queries (false-positive rate {fp:.2%})")


if __name__ == "__main__":
    part1()
    part2()
    part3()
    print("done")
`,
    },
    run: 'python3 cache_lab.py',
    expect: [
      'PART 1  Hit ratio by eviction policy',
      'shift     60,000 req    1%  22.3%  25.9%  20.1%  37.3%',
      'no protection        : 500 DB queries for the same key',
      'single-flight lock   : 1 DB query',
      '+ Bloom filter       :   7581 DB queries',
      'done',
    ],
    sample: `PART 1  Hit ratio by eviction policy (cache-aside, Zipf 0.9 traffic)
  workload            size    FIFO    LRU    LFU    ARC
  normal    60,000 req    1%  22.3%  25.9%  36.9%  37.5%
  normal    60,000 req   10%  50.6%  55.1%  61.5%  61.3%
  scans     68,000 req    1%  19.7%  22.8%  32.6%  33.1%
  shift     60,000 req    1%  22.3%  25.9%  20.1%  37.3%
  shift     60,000 req   10%  50.5%  54.8%  48.1%  59.4%
PART 2  Stampede on one hot key (10,000 req/s, rebuild takes 50 ms)
  no protection        : 500 DB queries for the same key
  single-flight lock   : 1 DB query, 499 requests wait or get stale data
PART 3  Penetration: 20,000 lookups, 30% for ids that do not exist (unbounded cache)
  plain cache-aside    :  13481 DB queries
  + negative caching   :   9398 DB queries
  + Bloom filter       :   7581 DB queries (false-positive rate 1.10%)`,
    observe: [
      'LRU beats FIFO everywhere because hits keep popular keys alive; FIFO evicts them just for being old.',
      'In the **shift** workload LFU drops below FIFO: old counts protect keys nobody wants any more. ARC stays on top because its ghost lists notice the change.',
      'Going from 1% to 10% of the keys in cache roughly doubles the hit ratio: skewed traffic means a small cache buys a lot.',
      'The stampede costs 500 identical DB queries for one key; single-flight turns that into one.',
      'Negative caching removes repeat misses for missing ids; the Bloom filter stops them before the cache at a ~1% false-positive cost.',
    ],
    tryNext: [
      'Change the Zipf exponent from 0.9 to 0.6 (flatter traffic) and watch every policy’s hit ratio fall.',
      'Make the LFU class halve all counts every 10,000 requests (decay) and rerun the shift workload.',
      'Change the Bloom filter to 4 bits per key and see the false-positive rate climb.',
    ],
    realTool: {
      title: 'Watch Redis eviction live with Docker',
      prereqs: ['Docker Desktop running.', 'About 200 MB of disk for the image.'],
      files: [
        {
          name: 'terminal',
          lang: 'bash',
          code: 'docker run -d --name lab-redis -p 6379:6379 redis:7 \\\n  redis-server --maxmemory 20mb --maxmemory-policy allkeys-lru\n\n# fill it past the limit\ndocker exec lab-redis redis-cli DEBUG POPULATE 200000 key 100\ndocker exec lab-redis redis-cli INFO stats | grep evicted_keys\ndocker exec lab-redis redis-cli INFO memory | grep used_memory_human',
        },
      ],
      run: ['Run the commands above, one by one.', 'Repeat with `--maxmemory-policy noeviction` and try `SET x y`.', '`docker rm -f lab-redis` to clean up.'],
      expected: [
        '`evicted_keys` is greater than 0 and `used_memory_human` stays near 20M.',
        'With `noeviction`, writes fail with an OOM error instead of evicting.',
      ],
    },
  },
  math: {
    question:
      'An e-commerce site has 500 million products. The hottest 20% get about 95% of reads. Each cached product is a 1 KB JSON blob with a 50-byte key. Peak traffic is 200,000 reads per second. How much Redis memory do you need, how many shards, and how many reads still reach the database?',
    assumptions: [
      'About 70 bytes of Redis overhead per key (an approximation; measure with `MEMORY USAGE`).',
      '30% extra for fragmentation, replication buffers and fork copy-on-write headroom.',
      'Keep each shard at or under about 25 GB so failover and resync stay quick (a common operational choice, not a Redis limit).',
      'One replica per primary.',
      'Hit ratio of 95% once warm.',
    ],
    steps: [
      { say: 'Products to cache (hottest 20%)', expr: '500e6 * 0.2', value: 100e6, unit: 'items' },
      { say: 'Bytes per item: value + key + overhead', expr: '1024 + 50 + 70', value: 1144, unit: 'bytes' },
      { say: 'Raw memory', expr: 's1 * s2 / 1e9', value: 114.4, unit: 'GB' },
      { say: 'With 30% headroom', expr: 's3 * 1.3', value: 148.72, unit: 'GB' },
      { say: 'Primaries at 25 GB each (round up to 6)', expr: 's4 / 25', value: 5.95, unit: 'shards' },
      { say: 'Nodes including one replica each', expr: '6 * 2', value: 12, unit: 'nodes' },
      { say: 'Reads per second still reaching the DB at 95% hits', expr: '200000 * (1 - 0.95)', value: 10000, unit: 'reads/s' },
    ],
    answer:
      'About **150 GB** of usable cache memory: **6 primaries plus 6 replicas** at about 25 GB each. Even warm, the database must still handle about **10,000 reads/s**. If the cache goes cold (an avalanche), it would face all 200,000, so plan a warm-up or a load-shedding path.',
    sanity:
      'Read load per shard is 200,000 / 6 ≈ 33,000 ops/s, well within one Redis core’s typical 100k+ simple ops/s, so memory, not CPU, decides the shard count here. If values were 10 KB, network bandwidth per shard would become the limit instead.',
  },
  practice: [
    {
      q: 'A news site’s hot articles change every hour, and a nightly job reads every article once. Which eviction policy fits best?',
      options: ['Pure LFU without decay', 'FIFO', 'ARC or W-TinyLFU', 'No eviction'],
      answer: 2,
      why: 'You need both scan resistance (the nightly job) and fast adaptation to new popularity. LFU without decay keeps yesterday’s articles; FIFO and LRU get flushed by the scan. ARC and W-TinyLFU handle both.',
    },
    {
      q: 'A page counter is updated 50,000 times a second. Losing a few seconds of counts is acceptable. Which write strategy?',
      options: ['Write-through', 'Write-behind', 'Write-around', 'Cache-aside with delete on write'],
      answer: 1,
      why: 'Write-behind absorbs the burst and merges thousands of increments into one database write per flush. Losing a few seconds of counts is acceptable here, which is exactly the risk write-behind brings.',
    },
    {
      q: 'Users edit their profile and immediately reload it, but sometimes see the old version for up to 5 minutes. You use cache-aside with a 5-minute TTL. What is the most likely bug?',
      options: [
        'The TTL is too short',
        'The write path updates the DB but does not delete the cache key',
        'Redis is evicting too aggressively',
        'The Bloom filter has false positives',
      ],
      answer: 1,
      why: 'A staleness window equal to the TTL means nobody removed the old entry after the write. Delete the key after the DB commit (and keep the TTL as a backstop).',
    },
    {
      q: 'A product goes viral and one Redis node hits 100% CPU while the rest are at 10%. What is the fastest effective mitigation?',
      options: [
        'Add more shards',
        'Put a short-TTL in-process L1 cache (or key copies) in front of that key',
        'Switch the policy to allkeys-lfu',
        'Increase maxmemory',
      ],
      answer: 1,
      why: 'Adding shards does not help: one key always lives on one shard. An L1 cache or N copies of the key spreads or absorbs the traffic.',
    },
    {
      q: 'An attacker requests random user ids that do not exist, and the DB is overloaded even though the cache is healthy. Which fix stops it at the cheapest point?',
      options: ['Increase the cache size', 'Write-through caching', 'Negative caching plus a Bloom filter of valid ids', 'Use LRU instead of LFU'],
      answer: 2,
      why: 'This is cache penetration: the keys never exist, so normal caching never stores them. Cache the "not found" result briefly and check a Bloom filter before touching the DB.',
    },
  ],
  rapidFire: [
    {
      q: 'Why delete the cache key on write instead of updating it?',
      a: 'Two concurrent writers can update the cache in the opposite order to the database, leaving a permanently wrong value. A delete is idempotent: the next reader loads whatever the DB has.',
    },
    {
      q: 'What is the difference between TTL expiry and eviction?',
      a: 'Expiry removes a key because its time is up (a freshness rule). Eviction removes a key because memory is full (a capacity rule chosen by the policy, such as LRU).',
    },
    {
      q: 'Why does Redis use approximated LRU?',
      a: 'An exact LRU list needs extra pointers per key and work on every access. Redis samples a few keys (default 5) and evicts the oldest of them, which is close to LRU at far lower cost.',
    },
    {
      q: 'How do you stop a cache avalanche?',
      a: 'Add random jitter to TTLs, warm the cache before taking traffic, keep replicas so a node loss does not empty a shard, and protect the database with rate limits and a circuit breaker.',
    },
    {
      q: 'When should you not add a cache?',
      a: 'When data is read about as often as it is written, when every read must be strictly fresh, or when the database already meets the latency target. A cache adds a consistency problem and another system to run.',
    },
  ],
  scenarios: [
    {
      prompt:
        'A celebrity posts, and their profile suddenly gets 100x normal traffic: 500,000 reads per second on one key. The cache cluster is fine overall, but one shard is melting. How do you handle it?',
      level: 'SDE-2',
      clarify: [
        'How fresh must the profile be: is a few seconds of staleness acceptable?',
        'Is the traffic read-only, or are follower counts updated on the same key?',
        'Do we know hot keys ahead of time (verified accounts) or only after the spike starts?',
      ],
      estimate: [
        'One Redis core handles roughly 100k simple ops/s, so 500k/s on one key needs at least 5x spreading.',
        'A local L1 cache with a 1-second TTL across 200 app instances turns 500k/s into at most 200 Redis reads/s for that key.',
      ],
      design: [
        'Detect hot keys in the client (sampled counters) or with `--hotkeys`, and flag them automatically.',
        'Serve flagged keys from an in-process L1 cache with a 1–2 second TTL and single-flight refill.',
        'Optionally replicate the key as `profile:42#0..#9` across shards and read a random copy.',
        'Split fast-changing counters (followers) into a separate key updated with write-behind, so the profile body stays cacheable.',
      ],
      failures: [
        'L1 copies go stale for a second, which is acceptable for a profile but not for a balance.',
        'When the spike ends, demote the key so L1 memory is not wasted.',
        'If the L1 refill fails, keep serving the stale value rather than falling through to the DB.',
      ],
      tradeoffs: [
        'L1 vs key copies: L1 is simpler and fastest but stale per instance; copies keep one staleness window but multiply writes.',
        'Adding shards does nothing for one key; recognising that is the senior part.',
      ],
      diagram: {
        title: 'Hot key absorbed by L1, then spread',
        alt: 'Half a million requests per second reach two hundred app instances. Each instance answers from its local one-second cache, so only about two hundred requests per second reach Redis, spread over ten key copies.',
        art: `
   500k req/s
      |
   [ 200 app instances, each with L1 TTL 1 s ]
      |   at most 1 refill / s / instance = 200/s
      v
   profile:42#0..#9 spread over shards A..J
`,
      },
      signal:
        'The senior answer starts from the physics (one key lives on one shard, one core) and makes an explicit staleness trade, instead of "add more Redis".',
    },
    {
      prompt:
        'Your product catalogue cache restarts during a deploy and the database falls over. Design the caching layer so that a full cache loss cannot take down the site.',
      level: 'SDE-3',
      clarify: [
        'What hit ratio do we normally run at, and what is the DB’s safe maximum QPS?',
        'Which pages must work during degradation (product detail, checkout) and which can show a simpler version?',
        'Is the deploy a rolling restart or a full flush?',
      ],
      estimate: [
        'At 200k reads/s and a 95% hit ratio the DB normally sees 10k/s; cold it would see 200k/s, about 20 times its normal load.',
        'If the DB safely handles 25k/s, the cache must recover to above about 88% hits before full traffic is allowed (1 - 25k/200k).',
      ],
      design: [
        'Run the cache with replicas and do rolling restarts one shard at a time, failing over to a warm replica, so a deploy never empties a shard.',
        'Use TTL jitter so keys never expire together.',
        'Warm the cache from the top-N keys in access logs before shifting traffic, and ramp traffic gradually.',
        'Protect the DB: cap connections per app, a circuit breaker that serves stale or simplified pages, and request coalescing so each key loads once.',
        'Optionally add a CDN or near cache for anonymous product pages, so the shared cache is not the only shield.',
      ],
      failures: [
        'A warm-up job itself can overload the DB, so rate-limit it.',
        'Serving stale is only safe for display data; prices at checkout must be re-read from the source.',
        'Make sure the circuit breaker does not stay open forever: half-open probes.',
      ],
      tradeoffs: [
        'Replicas double cache cost but turn a cache restart into a non-event.',
        'Serve-stale improves availability at the price of correctness for a few minutes; get product sign-off on which fields may be stale.',
      ],
      signal:
        'Treats the cache as a load-bearing dependency with its own failure plan (capacity math for the cold case, warm-up, shedding), not as an optional speed-up.',
    },
  ],
  sources: [
    { title: 'Redis docs: key eviction (maxmemory policies, approximated LRU/LFU)', url: 'https://redis.io/docs/latest/develop/reference/eviction/' },
    {
      title: 'AWS ElastiCache: caching strategies (lazy loading, write-through, TTL)',
      url: 'https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html',
    },
    {
      title: 'Megiddo & Modha, ARC: A Self-Tuning, Low Overhead Replacement Cache (FAST 2003)',
      url: 'https://www.usenix.org/conference/fast-03/arc-self-tuning-low-overhead-replacement-cache',
    },
    { title: 'Einziger, Friedman, Manes: TinyLFU, a highly efficient cache admission policy', url: 'https://arxiv.org/abs/1512.00727' },
    { title: 'Caffeine wiki: efficiency of W-TinyLFU', url: 'https://github.com/ben-manes/caffeine/wiki/Efficiency' },
    {
      title: 'Vattani, Chierichetti, Lowenstein: Optimal Probabilistic Cache Stampede Prevention (VLDB 2015)',
      url: 'https://cseweb.ucsd.edu/~avattani/papers/cache_stampede.pdf',
    },
    { title: 'Scaling Memcache at Facebook (NSDI 2013)', url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala' },
  ],
};

export default c;
