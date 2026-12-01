import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'bloom',
  eli5: {
    analogy: 'A wall of light switches at the club door that can say “definitely not here” but only “maybe here”',
    story: [
      'A club has a wall of 1,000 light switches by the door instead of a guest list. When a guest arrives, the doorman runs their name through three different rhymes that each point to one switch, and flips those three switches **on**. Switches are never turned off.',
      'Later a friend calls and asks: “Is Priya inside?” The doorman runs “Priya” through the same three rhymes. If **any** of her three switches is off, Priya never came in: that answer is certain. If all three are on, she **may** be inside, or other guests may simply have flipped those same switches.',
      'The wall is tiny compared with a guest list, and checking it is instant. The price is the occasional “maybe” for someone who never came. The more guests arrive, the more switches are on, and the more often the answer is a useless “maybe”.',
      'So the wall is used as a cheap first check. A “no” saves a walk through the whole club. A “maybe” still means somebody has to go and look.',
    ],
    mapping: [
      { everyday: 'The wall of switches', technical: 'A **bit array** of m bits, all 0 at the start.' },
      { everyday: 'Three rhymes per name', technical: '**k hash functions**; each maps a key to one bit position.' },
      { everyday: 'Flipping switches on', technical: '**Insert**: set the k bits for the key to 1.' },
      { everyday: 'Any switch off means “never came”', technical: '**No false negatives**: if one bit is 0 the key was never inserted.' },
      { everyday: 'All on, but nobody by that name came', technical: '**False positive**: other keys set the same k bits.' },
      {
        everyday: 'Walking through the club to check',
        technical: 'The **expensive lookup** (disk read, database query, network call) that the filter lets you skip.',
      },
    ],
    terms: [
      {
        term: 'Approximate membership',
        means: 'Answering “is x in the set?” with “definitely no” or “probably yes”, using far less memory than storing the set.',
      },
      { term: 'False positive rate (FPR, p)', means: 'The fraction of absent keys that the filter wrongly reports as present.' },
      { term: 'Bits per key (m/n)', means: 'Memory budget per stored key; about 9.6 bits gives a 1% FPR for a well-tuned Bloom filter.' },
      { term: 'Fingerprint', means: 'A few bits of a key’s hash, stored instead of the key (used by cuckoo, xor and similar filters).' },
      {
        term: 'Sketch',
        means:
          'A small summary of a large stream that answers a question approximately: how many distinct items (HyperLogLog), how often an item appeared (Count-Min).',
      },
      {
        term: 'Mergeable',
        means:
          'Two summaries built separately can be combined into one summary of both inputs, such as an OR of Bloom bit arrays or a max of HyperLogLog registers.',
      },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Insert one key, then ask about two others',
      alt: 'A key is hashed into three bit positions, 2, 6 and 11, which are set to 1. A query for a second key hashes to 2, 9 and 11; bit 9 is 0 so the answer is definitely not present and the database is not touched. A query for a third key hashes to 2, 6 and 11, all 1, so the filter says maybe and the database must be checked.',
      art: `
 bit:  0 1 2 3 4 5 6 7 8 9 10 11
       0 0 0 0 0 0 0 0 0 0 0  0    empty, m = 12, k = 3

 add("ann")   h1=2 h2=6 h3=11  -> set bits 2, 6, 11
       0 0 1 0 0 0 1 0 0 0 0  1

 has("bob")   h = 2, 9, 11  -> bit 9 is 0
       => "definitely not"    skip the database

 has("cat")   h = 2, 6, 11  -> all 1 (set by ann)
       => "maybe"             must check the database
                              (here: a false positive)
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A Bloom filter is a bit array plus k hash positions per key. With n keys in m bits the false positive rate is about **(1 − e^(−kn/m))^k**, minimised when **k ≈ (m/n)·ln 2**. That gives the rule of thumb: about 4.8 bits per key for each factor of 10 in FPR (9.6 bits for 1%, 14.4 for 0.1%). Bits are only set, so a plain filter cannot delete.',
      },
      {
        layer: 'CPU',
        detail:
          'Production filters compute one 64-bit hash (xxHash, Murmur3, CityHash) and derive the k positions as h1 + i·h2 (double hashing). The cuckoo filter paper’s benchmark splits one 64-bit CityHash this way. A lookup is k memory probes; a negative answer can stop at the first 0 bit, so absent keys are often cheaper than present ones.',
      },
      {
        layer: 'Memory',
        detail:
          'A standard filter scatters its k probes across the whole array: up to k cache misses per lookup once the filter is bigger than the CPU caches. **Blocked** filters put all k bits of a key into one 64-byte cache line (RocksDB’s full filters keep a key’s probes inside one cache line). Filters guarding disk are usually pinned in RAM, so their size is a real memory budget.',
      },
      {
        layer: 'Disk',
        detail:
          'Storage engines persist a filter next to the data it describes: RocksDB and Cassandra keep one per SSTable file and load it when the file opens. The filter is rebuilt whenever the file is rewritten by compaction, so it does not need deletes. A read checks each candidate file’s filter before touching its index or data blocks.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Sizing and lifecycle**: someone has to choose n and p up front, watch the fill ratio, and rebuild or grow the filter when n is exceeded. The parameters (m, k, hash function, seed, layout version) are part of the format; a filter is only usable by code that hashes exactly the same way.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Membership filters: “definitely not” or “maybe”',
      intro:
        'All of these answer the same question with one-sided error: a “no” is reliable, a “yes” means “maybe”. They differ in whether they can delete, whether they can grow, how many bits they spend per key and how many cache misses a lookup costs. Pick by asking: is the set static or changing, do I need deletes, and do I know n in advance?',
      strategies: [
        {
          name: 'Standard Bloom filter',
          plain: 'One bit array; each key sets k bits; a lookup checks those k bits.',
          how: [
            'Choose the expected key count n and target FPR p; set m = −n·ln p / (ln 2)² bits and k = (m/n)·ln 2 hashes (about 7 for 1%).',
            'Insert: hash once to 64 bits, derive k positions by double hashing, set those bits.',
            'Query: if any of the k bits is 0, answer “no”; otherwise “maybe”.',
            'Union of two filters with the same m, k and hash is a bitwise OR; the result describes both sets.',
          ],
          diagram: {
            title: 'FPR versus bits per key (the lab, n = 20,000)',
            alt: 'A table from the lab shows that 5 bits per key with 3 hashes gives about 9.4% false positives, 10 bits with 7 hashes about 0.85%, and 15 bits with 10 hashes about 0.08%, matching the formula closely.',
            art: `
 bits/key   k    theory   measured   memory for 20k keys
 --------  --   -------   --------   -------------------
     5      3    9.18%      9.41%        12.2 KiB
    10      7    0.82%      0.85%        24.4 KiB
    15     10    0.07%      0.08%        36.6 KiB

 each extra ~4.8 bits/key buys about 10x fewer false
 positives; a 20k-key exact set of 8-byte ids is ~156 KiB
 before any hash-table overhead
`,
          },
          pros: [
            'Very small: about 1.2 bytes per key at 1%, independent of key size.',
            'Simple, fast and easy to merge (OR) across shards or time windows.',
            'No false negatives as long as every insert really happened.',
          ],
          cons: [
            'No deletes: clearing a bit could erase other keys.',
            'FPR grows quickly once more than n keys are inserted (the lab: 1% at n, ~16% at 2n).',
            'Up to k scattered memory accesses per lookup.',
            'About 44% above the information-theoretic space minimum (binary fuse filter paper).',
          ],
          useCases: [
            'Skip disk reads for absent keys in LSM storage engines.',
            'Cheap “seen before?” checks in crawlers, deduplication and recommendation feeds.',
          ],
          avoidWhen: 'Keys must be removed often, n is unknown and unbounded, or a wrong “yes” is unacceptable without a cheap confirmation step.',
        },
        {
          name: 'Blocked (cache-line) Bloom filter',
          plain: 'Use one hash to pick a 64-byte block, then set all k bits inside that block.',
          how: [
            'Split the bit array into 512-bit blocks, the size of a typical CPU cache line.',
            'The first part of the hash picks the block; the remaining bits pick k positions inside it.',
            'A lookup touches one cache line instead of up to k, so it costs about one cache miss.',
            'Keys are not spread perfectly evenly across blocks, so FPR is a little higher for the same memory; add a bit or so per key to compensate.',
          ],
          diagram: {
            title: 'k cache lines versus one',
            alt: 'In a standard filter the seven probes of one key land in seven different cache lines across the array. In a blocked filter all seven probes land in one 64-byte block. The lab measured 6.96 cache lines per lookup for standard and 1.00 for blocked, with FPR 0.89% versus 1.07%.',
            art: `
 standard: 7 probes anywhere in m bits
 [.x....][....x.][x.....][...x..][.x....][x.....][..x...]
  line1   line2   line3   line4   line5   line6   line7

 blocked: hash -> block 3, then 7 probes inside it
 [.......][.......][x.xx.x.xx.x][.......][.......]
                    one 64-byte line

 lab, 10 bits/key: standard FPR 0.89%  ~7 lines/lookup
                   blocked  FPR 1.07%   1 line/lookup
`,
          },
          pros: [
            'One cache miss per lookup: much faster once the filter is bigger than the CPU caches.',
            'Same API and same no-false-negative behaviour as a standard filter.',
            'Fits SIMD and batch probing well.',
          ],
          cons: ['Slightly higher FPR at the same bits per key.', 'Block-selection hash quality matters even more: an overloaded block hurts every key in it.'],
          useCases: [
            'Large in-memory filters probed on every request (storage engines, joins in query engines).',
            'Any filter that no longer fits in L2/L3 cache.',
          ],
          avoidWhen: 'The filter is small enough to stay in cache and every bit of memory counts more than lookup speed.',
        },
        {
          name: 'Counting Bloom filter',
          plain: 'Replace each bit with a small counter so keys can be removed by decrementing.',
          how: [
            'Each of the m cells is a counter, commonly 4 bits wide.',
            'Insert increments the k counters; delete decrements them; lookup checks that all k are non-zero.',
            'Counters that reach their maximum are left “stuck” there rather than wrapping around, so they do not drop to zero by mistake.',
            'Only delete keys that you know were inserted: deleting a false positive decrements counters that belong to real keys.',
          ],
          diagram: {
            title: 'Delete works, until you delete the wrong thing',
            alt: 'Keys A and B share counter 5, which holds 2. Deleting A drops it to 1 and B is still found. Deleting key X, which was never inserted but tested positive, drops counter 5 to 0, and now B is reported absent: a false negative.',
            art: `
 cells:      [3]  [5]  [8]      (counter values below)
 add A, B:    1    2    1       A -> 3,5   B -> 5,8
 del A:       0    1    1       has(B)? 5=1, 8=1 -> maybe
 has(X)? X -> 5,8 (never added) -> maybe (false positive)
 del X:       0    0    0       caller trusted "maybe"
 has(B)? 5=0  -> "definitely not"   <- FALSE NEGATIVE

 lab: deleting 76 such keys made 407 real keys vanish
`,
          },
          pros: ['Supports deletes with the familiar Bloom structure.', 'Lets a filter track a set that changes, such as cache contents.'],
          cons: [
            'About 4 times the memory of a plain filter with 4-bit counters (the lab: 97.7 KiB vs 24.4 KiB).',
            'Deleting a key that was never inserted silently creates false negatives.',
            'A cuckoo filter usually gives deletes with less memory.',
          ],
          useCases: [
            'Summaries of a cache’s current contents shared with peers, where items are evicted.',
            'Sets with churn where you can confirm membership before deleting.',
          ],
          avoidWhen: 'Memory is tight (prefer cuckoo) or callers cannot be sure a key was inserted before deleting it.',
        },
        {
          name: 'Scalable Bloom filter',
          plain: 'When the current filter is full, add a bigger one with a tighter error rate and check them all.',
          how: [
            'Start with a filter for n₀ keys at error p₀.',
            'When it reaches capacity, append a new sub-filter with capacity multiplied by a growth factor (often 2) and error multiplied by a tightening ratio (often 0.5).',
            'Inserts go to the newest sub-filter; lookups check every sub-filter and say “maybe” if any does.',
            'The total FPR stays below p₀ / (1 − ratio), for example 2% with p₀ = 1% and ratio 0.5.',
            'RedisBloom’s `BF.RESERVE` takes an `EXPANSION` factor and `NONSCALING` turns growth off.',
          ],
          diagram: {
            title: 'Growing by stacking sub-filters',
            alt: 'Four sub-filters of capacity 2,000, 4,000, 8,000 and 16,000 have error targets of 1%, 0.5%, 0.25% and 0.125%. A lookup checks all of them. In the lab, after 60,000 keys there are five sub-filters with an overall FPR of 1.96%, while a fixed filter sized for 2,000 keys reports 100% maybe.',
            art: `
 sub 1: cap  2,000  p 1.000%   full
 sub 2: cap  4,000  p 0.500%   full
 sub 3: cap  8,000  p 0.250%   full
 sub 4: cap 16,000  p 0.125%   full
 sub 5: cap 32,000  p 0.063%   <- new inserts go here
 lookup = OR of all five sub-filters
 bound: 1% / (1 - 0.5) = 2%;   lab after 60k keys: 1.96%
 a fixed filter sized for 2,000: 100% "maybe" (useless)
`,
          },
          pros: ['Works when n is unknown or grows over time.', 'Total FPR stays bounded instead of climbing towards 100%.'],
          cons: [
            'Lookups get slower as sub-filters pile up (one probe set per sub-filter).',
            'More bits per key than one right-sized filter (the lab: 14.6 vs ~9.6).',
            'Still no deletes.',
          ],
          useCases: [
            'Per-user or per-tenant “seen” sets whose size is not known up front.',
            'A shared Redis filter that must not fall over when growth beats the forecast.',
          ],
          avoidWhen: 'You can size the filter correctly or rebuild it from the source of truth cheaply.',
        },
        {
          name: 'Cuckoo filter',
          plain: 'A compact hash table that stores short fingerprints in one of two candidate buckets, so items can be deleted.',
          how: [
            'Hash the key to a fingerprint f (say 12 bits) and a bucket i1; the alternate bucket is i2 = i1 XOR hash(f), so either bucket can be computed from the other plus f.',
            'Insert into i1 or i2 if either of its b slots (often 4) is free; otherwise evict a random fingerprint and move it to its own alternate bucket, repeating up to a limit.',
            'Lookup checks the 2·b slots of two buckets; delete removes one matching fingerprint.',
            'FPR is about 2b / 2^f, so 12-bit fingerprints and 4-slot buckets give about 0.2%.',
            'The paper reports less space than Bloom filters when the target FPR is below about 3%, and occupancy near 95%.',
          ],
          diagram: {
            title: 'Two buckets per key, evict and relocate when full',
            alt: 'Key x has fingerprint f in bucket 1 or bucket 6. Both are full, so fingerprint g is kicked out of bucket 6 and moved to its alternate bucket 3, which has space. The lab reached 97% load before the first insert failed.',
            art: `
 key x -> fp f, i1 = 1, i2 = 1 XOR h(f) = 6
 bucket 1: [a][b][c][d]  full
 bucket 6: [e][g][h][k]  full -> kick g, put f
 g's alt  = 6 XOR h(g) = 3
 bucket 3: [m][ ][ ][ ]  -> put g      done
 lookup x: is f in bucket 1 or 6?  (8 slots)
 delete x: remove one f from bucket 1 or 6
 lab: 4,096 x 4 slots, first failure at 97.0% load
`,
          },
          pros: [
            'Deletes with no extra counter memory.',
            'Lookups touch at most two buckets: two cache misses.',
            'Less space than Bloom at FPRs below about 3% (the lab: 13.3 bits/item for ~0.16%).',
          ],
          cons: [
            'Inserts can fail when the table is nearly full; you must grow or rebuild.',
            'Inserting the same item more than 2b times fails if deletes are supported (paper).',
            'Deleting an item that was never inserted can remove someone else’s fingerprint.',
            'Merging two cuckoo filters is not a cheap bitwise OR.',
          ],
          useCases: [
            'Membership sets with churn: active sessions, revoked tokens, items in a cache.',
            'Low-FPR filters where space matters and deletes are needed.',
          ],
          avoidWhen: 'You need inserts that cannot fail at any load, cheap merging across shards, or the set is static (xor or ribbon filters are smaller).',
        },
        {
          name: 'Static filters: xor, binary fuse and Ribbon',
          plain:
            'Build the filter once from a complete key set by solving a small system of equations; the result is smaller than a Bloom filter but cannot take new keys.',
          how: [
            'Each key maps to three (or a few) slots; slot values are chosen so that XOR-ing a key’s slots yields its fingerprint.',
            'Construction peels or solves the system over all keys at once, so every key must be known up front.',
            'Lookup XORs a few slots and compares with the fingerprint.',
            'Papers report xor filters within 23% and binary fuse within 13% of the space lower bound, versus 44% for Bloom; RocksDB’s Ribbon policy saves about 30% of Bloom space for about 3–4x more filter CPU.',
          ],
          diagram: {
            title: 'Build once, query many times',
            alt: 'All keys of an immutable file are collected, a solver assigns fingerprint slots, and the finished filter is written next to the file. New keys need a new file and a new filter, which suits LSM storage engines because their files are immutable.',
            art: `
 immutable SST file: keys k1..kn  (known up front)
        |
        v  solve: slot[a] ^ slot[b] ^ slot[c] = fp(key)
 +-----------------------------+
 | filter (fewer bits per key) |  written with the file
 +-----------------------------+
 query: fp(x) == slot[a] ^ slot[b] ^ slot[c] ?
 new key?  -> it goes in a new file with a new filter
 RocksDB Ribbon(9.9): ~1% FPR at ~7 bits/key (wiki)
`,
          },
          pros: [
            'Smallest practical filters for a fixed FPR.',
            'Fast lookups with a few memory accesses.',
            'A natural fit for immutable files and read-only datasets.',
          ],
          cons: [
            'No inserts or deletes after construction.',
            'More CPU and temporary memory to build (RocksDB documents the extra construction memory for Ribbon).',
            'Fewer mature libraries than Bloom filters in some languages.',
          ],
          useCases: ['Per-file filters in LSM storage engines (RocksDB Ribbon).', 'Read-only blocklists or dictionaries shipped to clients.'],
          avoidWhen: 'Keys arrive one at a time and must be queryable immediately.',
        },
      ],
    },
    {
      name: 'Where filters sit in a system',
      intro:
        'A filter is only useful in front of something expensive. The same structure shows up in different places: inside a storage engine to skip files, in front of a database to stop lookups for keys that do not exist, in a CDN to decide what is worth caching, as a shared service, and as an index type. Each placement has its own rules for keeping the filter in step with the truth.',
      strategies: [
        {
          name: 'Per-file filters in LSM storage engines',
          plain: 'Every immutable data file carries a filter of its keys, so a point read skips files that cannot contain the key.',
          how: [
            'When a memtable is flushed or files are compacted, the engine builds a filter over the new file’s keys and stores it in the file.',
            'A point read walks candidate files from newest to oldest and checks each filter in memory first; only “maybe” files get an index lookup and a block read.',
            'Because files are immutable, the filter does not need deletes; compaction simply builds a new one.',
            'RocksDB defaults to about 10 bits per key (configurable 1 to 20 or more); Cassandra sets `bloom_filter_fp_chance` per table, default 0.01, or 0.1 with LeveledCompactionStrategy.',
            'Prefix filters (RocksDB prefix Bloom) answer “could any key with this prefix be here?” for range-like seeks.',
          ],
          diagram: {
            title: 'A read for a key that is not stored',
            alt: 'A get for key k checks the memtable, then the filters of four SSTables. Three filters say no, so those files are skipped. One filter says maybe, a false positive, so one index and data block read happens and finds nothing. Without filters all four files would be read.',
            art: `
 GET k   memtable: miss
   |
   +-> SST-4 filter: no     skip
   +-> SST-3 filter: no     skip
   +-> SST-2 filter: maybe  -> index + block read -> miss
   +-> SST-1 filter: no     skip
 disk reads: 1 (false positive) instead of 4
 per-file filters live in RAM (Cassandra: off-heap)
`,
          },
          pros: [
            'Turns most absent-key reads into memory-only work.',
            'Filters are rebuilt with the files, so they stay exact for that file.',
            'FPR is a per-table knob traded against memory.',
          ],
          cons: [
            'Filter memory grows with the key count: often several GB per node at billions of keys.',
            'Does not help range scans unless prefix filters fit the access pattern.',
            'Every file’s filter is checked, so many small files multiply probe cost.',
          ],
          useCases: ['RocksDB, Cassandra, ScyllaDB, HBase and LevelDB point reads.', 'Key-value lookups where many requests ask for keys that do not exist.'],
          avoidWhen: 'The workload is dominated by range scans or nearly every looked-up key exists in the newest file.',
        },
        {
          name: 'Cache-penetration guard in front of a database',
          plain: 'Keep a filter of every valid id; requests for ids that are definitely not there are rejected before they hit cache or database.',
          how: [
            'Build the filter from the source of truth (all product ids, all short-link codes) and insert new ids on the same write path.',
            'On a cache miss, check the filter: “no” returns 404 at once; “maybe” goes to the database as usual.',
            'Rebuild periodically from the database to fix drift and to shrink after mass deletes.',
            'Pair it with short-TTL negative caching for ids that pass the filter but are still missing.',
          ],
          diagram: {
            title: 'Stopping random-id floods',
            alt: 'Requests for random ids miss the cache. The filter rejects almost all of them because they were never inserted. Only real ids and about 1% false positives reach the database.',
            art: `
 client GET /item/{id}
        |
        v
  [ cache ] --hit--> 200
        | miss
        v
  [ filter ] --"no"--> 404, database untouched
        | "maybe"   (real ids + ~p of fake ones)
        v
  [ database ] --> 200, or 404 + short negative cache
`,
          },
          pros: [
            'Stops floods of requests for non-existent keys (scrapers, bugs, attacks) from reaching the database.',
            'Costs about 1.2 bytes per id at 1% FPR.',
          ],
          cons: [
            'A missed insert hides real items (a false negative of your own making).',
            'Needs a rebuild path and a policy for when the filter is unavailable (fail open).',
            'Attacker-chosen ids still get through at rate p.',
          ],
          useCases: ['Product, user or short-link lookups exposed to the internet.', 'Deduplication checks before an expensive write path.'],
          avoidWhen: 'The id space is small enough for an exact set, or ids are created faster than you can reliably insert them.',
        },
        {
          name: 'Cache admission: cache on second hit',
          plain: 'Remember recently requested objects in a filter, and only put an object in cache the second time it is asked for.',
          how: [
            'On a request, check the “seen recently” filter.',
            'First request: serve from origin, add the key to the filter, do not cache.',
            'Second request within the window: serve and cache it.',
            'Rotate filters by time window (for example two alternating filters) so old history fades out.',
            'Akamai describes this rule for its CDN disk caches, using a Bloom filter of accessed objects.',
          ],
          diagram: {
            title: 'One-hit wonders never reach the disk cache',
            alt: 'The first request for an object is served from the origin and only recorded in the filter. The second request finds it in the filter and stores it in the cache. Akamai reports that nearly three quarters of objects were requested only once in its measurement.',
            art: `
 req #1 obj A -> filter: no  -> add A, serve, DON'T cache
 req #2 obj A -> filter: yes -> serve, write to cache
 req #1 obj B -> filter: no  -> add B, serve (B never repeats)

  ~3/4 of objects seen once (Akamai, two days, one cluster)
  -> those skip the disk write and evict nothing popular
`,
          },
          pros: [
            'Fewer disk writes and better hit rate, because space goes to objects that repeat.',
            'Tiny memory cost compared with tracking every URL exactly.',
          ],
          cons: [
            'Every object pays an extra origin fetch on its second request.',
            'False positives admit a small share of one-hit objects anyway.',
            'Needs windowing, or the filter fills up and admits everything.',
          ],
          useCases: ['CDN and proxy disk caches with long-tail traffic.', 'SSD caches where write endurance matters.'],
          avoidWhen: 'Most objects are requested many times, or origin fetches are very expensive and the cache has room for everything.',
        },
        {
          name: 'Shared filter service (RedisBloom)',
          plain: 'Keep the filter in Redis so many stateless app servers share one up-to-date filter.',
          how: [
            '`BF.RESERVE key error_rate capacity [EXPANSION n] [NONSCALING]` creates a filter; `BF.ADD`/`BF.MADD` insert and `BF.EXISTS`/`BF.MEXISTS` check.',
            'Cuckoo filters (`CF.RESERVE`, `CF.ADD`, `CF.DEL`) are available when deletes are needed.',
            'App servers call Redis instead of holding their own copies, so a new id is visible to all of them after one insert.',
            'Use Redis replication or persistence as for any Redis data; size `capacity` for peak, not average.',
          ],
          diagram: {
            title: 'Many servers, one filter',
            alt: 'Three app servers send BF.ADD on writes and BF.EXISTS on reads to one Redis primary holding a Bloom filter. A replica copies it. If Redis is unavailable, servers fail open and go to the database.',
            art: `
 app1 --BF.EXISTS--+
 app2 --BF.ADD-----+--> [ Redis primary: bf:items ]
 app3 --BF.EXISTS--+          | replication
                              v
                       [ Redis replica ]
 Redis down?  -> fail open: treat as "maybe", go to DB
`,
          },
          pros: [
            'One copy of the filter, updated by every writer.',
            'Built-in scaling, cuckoo, Count-Min, Top-K and HyperLogLog types in one place.',
            'No custom serialization between services.',
          ],
          cons: [
            'A network round trip per check (batch with `BF.MEXISTS`).',
            'A large filter is one big key: a hot key and a large memory object on one shard.',
            'Availability now depends on Redis; plan the fail-open path.',
          ],
          useCases: ['“Username taken?” or “seen this ad?” checks across a fleet.', 'Shared dedup filters for workers consuming a queue.'],
          avoidWhen: 'The filter is static and small enough to ship inside each process, or per-request latency cannot afford a round trip.',
        },
        {
          name: 'Signature index over many columns (PostgreSQL bloom)',
          plain: 'An index that stores a small Bloom signature per row, so equality filters on any combination of columns can skip most rows.',
          how: [
            '`CREATE EXTENSION bloom;` then `CREATE INDEX ... USING bloom (a, b, c, d)` with a chosen signature length.',
            'Each row gets a lossy signature built from its indexed columns.',
            'A query such as `WHERE b = 7 AND d = 3` scans the compact signatures, keeps the matching rows and rechecks them in the table.',
            'Useful when users filter on arbitrary column combinations and one B-tree per combination would be too many indexes.',
          ],
          diagram: {
            title: 'One small index for many column combinations',
            alt: 'A table with columns a to f has one bloom index. Queries on b and d, or on a, c and f, both scan the signatures, then recheck candidate rows in the heap. Six B-tree indexes would be needed otherwise.',
            art: `
 table t(a, b, c, d, e, f)   index: USING bloom (a..f)
 WHERE b = 7 AND d = 3
   scan signatures (small) -> candidate rows (some false)
   recheck rows in table   -> exact result
 WHERE a = 1 AND c = 2 AND f = 9   -> same index
 B-tree alternative: one index per column combination
`,
          },
          pros: ['One small index serves many equality combinations.', 'Candidates are rechecked, so results stay exact.'],
          cons: [
            'Slower than a B-tree for a query that one B-tree index can serve (the PostgreSQL docs say so directly).',
            'Signatures give false positives, so every candidate row costs a heap recheck.',
            'Equality only: no ranges, no ordering.',
          ],
          useCases: ['Wide tables with ad-hoc equality filters across many columns.', 'Analytics-like filtering where building many B-trees is too costly.'],
          avoidWhen: 'Queries mostly use one or two known columns (a B-tree is faster) or need ranges.',
        },
      ],
    },
    {
      name: 'Sibling sketches: counting without storing',
      intro:
        'Interviewers often move from “is it in the set?” to “how many distinct?” and “how often?” on the same stream. These sketches use the same trick of hashing into a small fixed structure and accepting a bounded error. Unlike membership filters, their error is two-sided or one-sided in a different direction, so learn which way each one is wrong.',
      strategies: [
        {
          name: 'HyperLogLog (distinct counts)',
          plain: 'Estimate how many different items a stream contained by remembering, per bucket, the longest run of leading zero bits seen in their hashes.',
          how: [
            'Hash each item to 64 bits; the first p bits pick one of m = 2^p registers.',
            'Each register stores the maximum “rank” (position of the first 1 bit) seen in the remaining hash bits; a long run of zeros hints that many distinct items were seen.',
            'The estimate combines all registers with a harmonic mean; small counts switch to linear counting from empty registers.',
            'Standard error is about 1.04 / √m: with 2^14 registers (Redis, about 12 KB) that is about 0.81%.',
            'Duplicates do not change the result, and two sketches merge by taking the maximum of each register (`PFMERGE`).',
          ],
          diagram: {
            title: 'Registers, ranks and a merge',
            alt: 'An item hash is split into a 14-bit register index and the remaining bits, whose leading zero count plus one is the rank. The register keeps the maximum rank. Two sketches merge by taking the maximum per register. The lab estimates 300,000 items within about 1.4% using 12 KiB.',
            art: `
 hash(x) = 00101101011101 | 0001 0110...
           register #2909 |  rank = 4 (3 zeros, then 1)
 reg[2909] = max(reg[2909], 4)

 A: [3][7][2][5]...    B: [4][1][6][5]...
 A u B = max per reg  -> [4][7][6][5]...
 PFCOUNT(A u B) ~ |A u B|, duplicates counted once

 lab: 2^14 regs = 12 KiB, errors within about +-1.4%
      exact set of 300k 8-byte ids ~2.3 MiB
`,
          },
          pros: [
            'Fixed, tiny memory regardless of cardinality.',
            'Mergeable across shards, hours and days, which makes rollups cheap.',
            'Insensitive to duplicates and arrival order.',
          ],
          cons: [
            'Approximate (about ±1% at 12 KB), and the error is two-sided.',
            'Cannot list items or answer “was x seen?”.',
            'Intersections derived via inclusion–exclusion get much larger relative errors.',
          ],
          useCases: [
            'Daily active users, unique visitors per page, distinct search queries.',
            'Approximate `COUNT(DISTINCT)` in warehouses (BigQuery `HLL_COUNT`, `APPROX_COUNT_DISTINCT`).',
          ],
          avoidWhen: 'You need an exact number (billing, compliance) or need to know which items were counted.',
        },
        {
          name: 'Count-Min sketch (frequencies)',
          plain: 'Estimate how often each item appeared by adding to one counter per row in a small grid and reading the smallest of them.',
          how: [
            'Keep d rows of w counters, each row with its own hash function.',
            'Increment: add the count to one counter in every row.',
            'Query: take the minimum of the item’s d counters. Collisions only add, so with non-negative updates the estimate is not below the true count.',
            'Sizing: with w = ⌈e/ε⌉ and d = ⌈ln(1/δ)⌉, the overcount is at most ε·N with probability 1 − δ, where N is the total of all counts.',
            'Redis: `CMS.INITBYDIM key width depth` or `CMS.INITBYPROB key error probability`, then `CMS.INCRBY` and `CMS.QUERY`; `CMS.MERGE` combines sketches.',
          ],
          diagram: {
            title: 'Four rows, take the minimum',
            alt: 'Item x maps to one counter in each of four rows, with values 812, 790, 1,204 and 795. Other items collided in some rows. The estimate is the minimum, 790, which is at least the true count. In the lab, popular keys were overcounted by about 2% but keys seen once were overcounted by about 66 times their true count.',
            art: `
            w = 1,000 counters per row
 row 1: [..][812][..]   <- x + collisions
 row 2: [..][790][..]   <- x + fewest collisions
 row 3: [..][1204][..]
 row 4: [..][795][..]
 estimate(x) = min = 790  >= true count

 lab, N = 200,000 events: bound e/w x N = 544
   top-10 keys:  true ~5,183  overcount ~62  (~1.9%)
   keys seen 1x: true 1       overcount ~66  (~66x)
`,
          },
          pros: [
            'Fixed memory and O(d) updates for unbounded key spaces.',
            'One-sided error: estimates are not below the truth for non-negative streams.',
            'Mergeable by adding counter arrays of the same shape.',
          ],
          cons: [
            'Error is absolute (ε·N), so rare items get large relative errors.',
            'Cannot enumerate which items are frequent by itself; pair it with a heap or use Top-K.',
            'Negative updates break the “not below” property.',
          ],
          useCases: ['Per-key request counts for rate limiting or hot-key detection.', 'Frequency features in streaming analytics.'],
          avoidWhen: 'You need accurate counts for rare items, or exact counts for billing.',
        },
        {
          name: 'Top-K heavy hitters',
          plain: 'Track only the most frequent items in a stream, with approximate counts, in fixed memory.',
          how: [
            'Keep a small table of candidate items with counters, plus a heap of the current top K.',
            'Redis Top-K uses HeavyKeeper: counters decay probabilistically when a different item collides, so rare items fade and heavy ones stay.',
            'Alternatives: Count-Min plus a min-heap of size K, or the Space-Saving and Misra-Gries counter algorithms.',
            '`TOPK.RESERVE key k [width depth decay]`, `TOPK.ADD`, `TOPK.LIST key WITHCOUNT`.',
          ],
          diagram: {
            title: 'A stream reduced to its heavy hitters',
            alt: 'A stream of requests for keys passes through a fixed-size sketch. Only the three most frequent keys, with approximate counts, are kept in a heap. Rare keys decay out of the sketch.',
            art: `
 stream: a b a c a d b a e a b f a ...
           |
           v
 [ fixed-size sketch, decays rare keys ]
           |
           v
 top-3 heap:  a ~6   b ~3   c/d/e/f fade out
 used for: hot keys, top pages, abusive clients
`,
          },
          pros: ['Directly answers “what are the hottest keys right now?” in fixed memory.', 'Cheap enough to run on every request at a proxy or cache tier.'],
          cons: [
            'Counts and ranking are approximate near the cut-off.',
            'Merging Top-K results across shards is less straightforward than merging HyperLogLogs.',
          ],
          useCases: ['Hot-key detection in caches and key-value stores.', 'Trending items, top URLs, noisy tenants.'],
          avoidWhen: 'You need a full ranking or exact counts for items outside the top K.',
        },
        {
          name: 'Mergeable sketches for rollups (sketch columns)',
          plain: 'Store the sketch itself per shard or per hour, then merge sketches at query time instead of rescanning raw data.',
          how: [
            'Ingest builds one sketch per group (per page per hour, say) and stores it as a bytes column.',
            'Queries merge the stored sketches for the requested range and extract the estimate.',
            'BigQuery: `HLL_COUNT.INIT(x, precision)` builds a sketch (precision 10–24, default 15), `HLL_COUNT.MERGE` merges and returns the count, `HLL_COUNT.MERGE_PARTIAL` merges into a new sketch, `HLL_COUNT.EXTRACT` reads one.',
            'All sketches that will be merged must use the same algorithm, hash and precision.',
          ],
          diagram: {
            title: 'Unique users per day from hourly sketches',
            alt: 'Each hour of events becomes a small HyperLogLog sketch stored in a table. A daily unique-user query merges 24 sketches instead of scanning billions of raw events. A weekly query merges seven daily sketches.',
            art: `
 raw events (billions)   -> ingest once
 hour 00: sketch (~KB)
 hour 01: sketch (~KB)    MERGE 24 -> daily uniques
   ...                    MERGE 7 days -> weekly uniques
 hour 23: sketch (~KB)
 not possible with plain counts: 24 hourly uniques do
 not add up to daily uniques (users repeat)
`,
          },
          pros: [
            'Distinct counts over any time range without rescanning raw data.',
            'Storage and query cost shrink by orders of magnitude for high-cardinality dimensions.',
          ],
          cons: [
            'Approximate: the merged estimate is only as accurate as the precision chosen at ingest.',
            'Sketch format and precision are now part of your schema; changing them needs a backfill.',
          ],
          useCases: ['Dashboards of unique users per segment and time window.', 'Pre-aggregated tables in data warehouses.'],
          avoidWhen: 'Reports must be exact or raw data is small enough to scan.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Deleting a key that was never inserted',
      plain:
        'A counting Bloom or cuckoo filter is told to delete a key because the filter said “maybe”. The key was a false positive, so the delete removes counts or fingerprints that belong to real keys.',
      symptom:
        'Items that definitely exist start being reported as absent (404s, cache guard rejections) a while after a cleanup job or an “unsubscribe” flow ran.',
      detect:
        'Reconciliation sampling: periodically take known-present keys from the source of truth and check them against the filter; any miss is a false negative and should be zero. Log deletes for keys that the source of truth says do not exist.',
      prevent:
        'Only delete after confirming membership in the source of truth (or keep deletes on the write path that inserted the key). Do not expose delete to callers who only have a filter answer.',
      fix: 'Rebuild the filter from the source of truth and swap it in atomically; then fix the delete path.',
      diagram: {
        title: 'One wrong delete, many lost keys',
        alt: 'A cleanup job asks the filter whether key X exists, gets maybe, and deletes X. X was never inserted, so its counters belonged to other keys. In the lab, deleting 76 such false-positive keys caused 407 real keys to be reported absent.',
        art: `
 cleanup job:  has(X)? -> "maybe"  -> delete(X)
               X was never inserted (false positive)
 counters of X: [2][1][1][3][1][2][1]
 after delete:  [1][0][0][2][0][1][0]   <- zeros!
 real keys sharing those cells now fail the lookup
 lab: 76 such deletes -> 407 real keys "definitely not"
`,
      },
    },
    {
      name: 'Weak or correlated hash functions',
      plain:
        'The k positions are not independent: a poor hash, a hash that ignores part of the key, or k positions derived badly from one value cluster keys onto the same bits.',
      symptom:
        'Measured FPR is several times the configured target even though the filter is not overfilled; some key patterns (sequential ids, common prefixes) are much worse than others.',
      detect:
        'Measure FPR on a sample of keys that are known to be absent and compare with (1 − e^(−kn/m))^k. Check the fill ratio: if it is near 50% at design load but FPR is high, the positions are correlated.',
      prevent:
        'Use a well-tested 64-bit hash (xxHash, Murmur3, CityHash) and derive positions with double hashing (h1 + i·h2 with odd h2). Avoid language-default hashes that are weak, salted per process or differ between versions.',
      fix: 'Switch hash function behind a new format version and rebuild filters; keep test vectors so all readers agree.',
    },
    {
      name: 'Empty filter during cold start or rebuild',
      plain:
        'A new process starts with an empty filter while the source of truth has millions of keys, or a rebuild swaps in a filter before it has loaded everything.',
      symptom:
        'Right after a deploy or restart, valid items are rejected as “definitely not” until the filter catches up; or the guard is disabled and the database takes the full load at the same moment.',
      detect:
        'Expose a “ready” flag and the loaded key count versus the expected count; alert when the filter serves traffic before it is complete. Watch 404 rates right after deploys.',
      prevent:
        'Load from a snapshot (for example a serialized filter in object storage or `BF.SCANDUMP`/`BF.LOADCHUNK` in Redis), and fail open (“maybe”) until loading completes. Build the replacement filter in the background and swap it atomically.',
      fix: 'Fail open immediately (treat every lookup as “maybe”), protect the database with rate limits, then finish loading.',
      diagram: {
        title: 'Fail open until the filter is ready',
        alt: 'At startup the filter is loading. Until it reports ready, lookups return maybe and go to the database. After it is ready, definite no answers are trusted again.',
        art: `
 t=0   start: filter empty   ready = false
       lookup -> treat as "maybe" -> database (rate limited)
 t=40s snapshot loaded (12M keys)  + replay recent ids
       ready = true
       lookup -> "no" trusted -> 404 without database
 wrong order (trust "no" at t=0) = real items look missing
`,
      },
    },
    {
      name: 'Cuckoo insert fails near capacity',
      plain: 'A cuckoo filter is a hash table: as it fills, insertions need longer eviction chains and eventually fail.',
      symptom:
        '`CF.ADD` or the library insert returns failure or becomes slow; with expansion enabled, the filter quietly adds sub-filters and lookups slow down.',
      detect:
        'Track load factor and the insert failure count; alert well before about 90–95% occupancy. In Redis, `CF.INFO` returns information about the filter; record it alongside your own insert-failure metric.',
      prevent:
        'Size for peak plus headroom (the lab hit its first failure at 97% load; plan for less). Choose bucket size 4 for high load, and decide up front whether to expand, rebuild or fall back to a Bloom filter.',
      fix: 'Rebuild into a larger table from the source of truth; meanwhile record failed keys in a small exact side set so they are not lost.',
    },
    {
      name: 'Count-Min overcounts rare keys',
      plain:
        'Count-Min error is an absolute amount (up to ε·N), so a key seen once can appear to have been seen dozens of times because heavy keys collided with it.',
      symptom: 'Rate limiters block light users, “trending” lists include items nobody uses, or per-key counts for rare items are wildly too high.',
      detect:
        'Compare sketch estimates with exact counts for a sample of keys, grouped by true frequency. In the lab, top keys were ~2% high but keys seen once were ~66 times too high.',
      prevent:
        'Use Count-Min only for decisions about heavy keys (thresholds well above ε·N). Widen the rows for a smaller ε, use the conservative-update variant, or track the heavy hitters exactly.',
      fix: 'Raise thresholds to above ε·N, or switch the decision to an exact counter for keys the sketch flags as heavy.',
    },
    {
      name: 'Filter outgrows the CPU cache and lookups slow down',
      plain:
        'A Bloom filter saves memory, but each lookup touches k random places. Once the filter is bigger than the CPU caches, every probe can be a cache miss, and the “fast” filter becomes the bottleneck.',
      symptom:
        'CPU time is dominated by filter lookups; low instructions per cycle; a plain hash set of 64-bit hashes is faster despite using more memory (Cloudflare saw this in a deduplication tool).',
      detect:
        'Profile with `perf stat -d` and look at cache misses and IPC; compare the filter size with L2/L3 cache size; benchmark against a blocked filter and an exact hash set.',
      prevent:
        'Use blocked (cache-line) filters, partition per shard or per file so hot filters fit in cache, and batch lookups. Remember that filters optimise memory use, not memory access.',
      fix: 'Switch to a blocked or cuckoo filter (2 probes), or to an exact hash table if memory allows.',
    },
  ],
  matrix: {
    caption: 'Approximate, typical behaviour; real numbers depend on the implementation, key count and hardware.',
    rows: [
      {
        strategy: 'Standard Bloom',
        latency: 'k probes, up to k cache misses',
        consistency: 'No false negatives; FPR p',
        complexity: 'Low',
        cost: '~9.6 bits/key at 1%',
        bestFor: 'General “definitely not” checks',
      },
      {
        strategy: 'Blocked Bloom',
        latency: '~1 cache miss',
        consistency: 'Slightly higher FPR',
        complexity: 'Low',
        cost: '~10–11 bits/key at 1%',
        bestFor: 'Large filters on hot paths',
      },
      {
        strategy: 'Counting Bloom',
        latency: 'k probes',
        consistency: 'False negatives if misused',
        complexity: 'Medium',
        cost: '~4x a Bloom filter',
        bestFor: 'Sets with deletes, when memory is cheap',
      },
      {
        strategy: 'Scalable Bloom',
        latency: 'k probes per sub-filter',
        consistency: 'FPR bounded by p₀ / (1 − r)',
        complexity: 'Medium',
        cost: 'More bits/key than right-sized',
        bestFor: 'Unknown or growing n',
      },
      {
        strategy: 'Cuckoo filter',
        latency: '2 buckets',
        consistency: 'Inserts can fail when full',
        complexity: 'Medium',
        cost: 'Less than Bloom below ~3% FPR',
        bestFor: 'Deletes with low FPR',
      },
      {
        strategy: 'Xor / binary fuse / Ribbon',
        latency: 'Few probes',
        consistency: 'Static set only',
        complexity: 'Medium',
        cost: 'Smallest; more build CPU',
        bestFor: 'Immutable files, shipped lists',
      },
      {
        strategy: 'Per-file LSM filters',
        latency: 'Memory probe per file',
        consistency: 'Exact per immutable file',
        complexity: 'Low (built in)',
        cost: 'GBs of RAM at billions of keys',
        bestFor: 'Point reads in LSM stores',
      },
      {
        strategy: 'Cache-penetration guard',
        latency: 'One probe before DB',
        consistency: 'Depends on insert path',
        complexity: 'Medium',
        cost: 'Rebuild job',
        bestFor: 'Public id lookups',
      },
      {
        strategy: 'Cache on second hit',
        latency: 'Extra origin fetch on hit 2',
        consistency: 'Admission policy only',
        complexity: 'Low',
        cost: 'Windowed filters',
        bestFor: 'Long-tail CDN caches',
      },
      {
        strategy: 'Shared RedisBloom',
        latency: 'Network round trip',
        consistency: 'As Redis replication',
        complexity: 'Low',
        cost: 'Redis memory',
        bestFor: 'Fleet-wide shared filters',
      },
      {
        strategy: 'PostgreSQL bloom index',
        latency: 'Scan signatures + recheck',
        consistency: 'Exact after recheck',
        complexity: 'Low',
        cost: 'One index',
        bestFor: 'Ad-hoc equality on many columns',
      },
      { strategy: 'HyperLogLog', latency: 'O(1) add', consistency: '±~0.81% at 12 KB', complexity: 'Low', cost: 'Fixed KBs', bestFor: 'Distinct counts' },
      {
        strategy: 'Count-Min sketch',
        latency: 'd counters per add',
        consistency: 'Overcounts by ≤ ε·N (prob. 1 − δ)',
        complexity: 'Low',
        cost: 'w × d counters',
        bestFor: 'Frequencies of heavy keys',
      },
      {
        strategy: 'Top-K (HeavyKeeper)',
        latency: 'O(d) per add',
        consistency: 'Approximate near the cut-off',
        complexity: 'Low',
        cost: 'Fixed',
        bestFor: 'Hot keys, trending items',
      },
      {
        strategy: 'Mergeable sketch columns',
        latency: 'Merge at query time',
        consistency: 'Approximate',
        complexity: 'Medium',
        cost: 'Small stored sketches',
        bestFor: 'Unique counts over any time range',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A filter or sketch is a local data structure inside one process or one storage file, so CAP and PACELC do not describe it. When it is shared (a RedisBloom key, a replicated sketch table) it inherits the consistency and availability of the store that holds it, and the main design decision is what to do when the filter is unavailable or stale: fail open and send the request to the source of truth.',
  },
  tools: [
    {
      name: 'Redis probabilistic data types (RedisBloom)',
      type: 'Open source',
      pickWhen: 'You want shared Bloom, cuckoo, Count-Min, Top-K or HyperLogLog structures over the network with simple commands.',
      avoidWhen: 'The filter is static and can live in-process, or one huge key would overload a single shard.',
    },
    {
      name: 'Guava `BloomFilter`',
      type: 'Library',
      pickWhen: 'In-process filters in JVM services, sized from expected insertions and target FPP.',
      avoidWhen: 'Other languages must read the same filter (define your own portable format instead).',
    },
    {
      name: 'RocksDB filter policies (Bloom, Ribbon)',
      type: 'Open source',
      pickWhen: 'You embed RocksDB and want per-SST filters, prefix filters or Ribbon’s smaller filters.',
      avoidWhen: 'Your workload is scan-heavy and filters would only cost memory.',
    },
    {
      name: 'Apache Cassandra `bloom_filter_fp_chance`',
      type: 'Open source',
      pickWhen: 'Tuning per-table read cost against off-heap memory in Cassandra.',
      avoidWhen: 'Tables are read only by full-partition scans, where filters help less.',
    },
    {
      name: 'PostgreSQL `bloom` extension',
      type: 'Open source',
      pickWhen: 'Equality filters over many column combinations on one wide table.',
      avoidWhen: 'A B-tree on one or two columns serves the queries.',
    },
    {
      name: 'Google BigQuery HLL++ functions',
      type: 'Managed cloud',
      pickWhen: 'Storing and merging distinct-count sketches in a warehouse.',
      avoidWhen: 'You need exact distinct counts.',
    },
    {
      name: 'Apache DataSketches',
      type: 'Library',
      pickWhen: 'Mergeable distinct-count, quantile and frequent-item sketches in Java, C++ or Python pipelines.',
      avoidWhen: 'A database already offers the sketch you need natively.',
    },
  ],
  companies: [
    {
      company: 'Akamai (cache on second hit)',
      what: 'In a 45-server Akamai cluster, nearly three quarters of the 400+ million distinct objects requested over two days were accessed only once. Akamai caches an object only on its second request within a time period, tracking requests in a Bloom filter. With the filter on, byte hit rate rose from about 74% to 83% and disk writes fell from an average of 10,209/s to 5,738/s (44%).',
      source: {
        title: 'Algorithmic Nuggets in Content Delivery (Maggs and Sitaraman, ACM SIGCOMM CCR)',
        url: 'https://people.cs.umass.edu/~ramesh/Site/HOME_files/CCRpaper_1.pdf',
      },
    },
    {
      company: 'Cloudflare (when Bloom filters don’t bloom)',
      what: 'A Bloom-filter tool for deduplicating a 600 MiB, 40-million-line file took about 12 s, dominated by random memory accesses from 8 hash probes. A simple hash table of 64-bit hashes was faster. The post’s lesson: Bloom filters optimise memory usage, not memory access, and work best when they fit in the L3 cache; profile with `perf stat -d`.',
      source: { title: 'When Bloom filters don’t bloom (Cloudflare Blog)', url: 'https://blog.cloudflare.com/when-bloom-filters-dont-bloom/' },
    },
    {
      company: 'Google BigQuery (HLL++ sketches)',
      what: 'BigQuery exposes HyperLogLog++ as SQL functions: `HLL_COUNT.INIT` builds a sketch with precision 10 to 24 (default 15), and `HLL_COUNT.MERGE`, `MERGE_PARTIAL` and `EXTRACT` combine and read stored sketches. `APPROX_COUNT_DISTINCT` is simpler but does not allow partial aggregation or custom precision.',
      source: { title: 'HyperLogLog++ functions (BigQuery documentation)', url: 'https://cloud.google.com/bigquery/docs/reference/standard-sql/hll_functions' },
    },
  ],
  lab: {
    title: 'Bloom, cuckoo, scalable filters and HyperLogLog/Count-Min sketches, measured',
    goal: 'Build each structure from scratch in plain Python and measure it: Bloom FPR against the formula, what overfilling does, the cache-line cost of standard versus blocked layouts, how a counting filter breaks when you delete a false positive, how full a cuckoo filter gets before an insert fails, how a scalable filter keeps FPR bounded, how accurate a 12 KiB HyperLogLog is, and how Count-Min error hits rare keys. All inputs are seeded, so every run prints the same numbers.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About 3 seconds of CPU.'],
    file: {
      name: 'bloom_lab.py',
      code: `import math
import random

MASK = (1 << 64) - 1


def mix(x, seed=0):
    # splitmix64 finalizer: a fast, well-mixed 64-bit hash of an integer key
    z = (x + seed * 0x9E3779B97F4A7C15 + 0x9E3779B97F4A7C15) & MASK
    z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & MASK
    z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & MASK
    return z ^ (z >> 31)


class Bloom:
    def __init__(self, m, k, seed=0):
        self.m, self.k, self.seed = m, k, seed
        self.bits = bytearray((m + 7) // 8)
        self.n = 0

    def positions(self, key):
        h = mix(key, self.seed)
        h1, h2 = h & 0xFFFFFFFF, (h >> 32) | 1
        return [(h1 + i * h2) % self.m for i in range(self.k)]

    def add(self, key):
        for p in self.positions(key):
            self.bits[p >> 3] |= 1 << (p & 7)
        self.n += 1

    def has(self, key):
        for p in self.positions(key):
            if not self.bits[p >> 3] & (1 << (p & 7)):
                return False
        return True

    def fill(self):
        return sum(bin(b).count('1') for b in self.bits) / self.m


class BlockedBloom(Bloom):
    # all k bits of a key live in one 512-bit block (one 64-byte cache line)
    def positions(self, key):
        h = mix(key, self.seed)
        blocks = self.m // 512
        base = (h % blocks) * 512
        h1, h2 = (h >> 20) & 0x1FF, ((h >> 40) & 0x1FF) | 1
        return [base + (h1 + i * h2) % 512 for i in range(self.k)]


def theory(n, m, k):
    return (1 - math.exp(-k * n / m)) ** k


def fpr(f, start, count):
    return sum(1 for x in range(start, start + count) if f.has(x)) / count


ABSENT = 10_000_000
print('1) Standard Bloom filter, n = 20,000 keys, 50,000 absent probes')
print('   bits/key  k   theory FPR  measured FPR  memory')
n = 20_000
for bpk in (5, 10, 15):
    k = max(1, round(bpk * math.log(2)))
    f = Bloom(n * bpk, k, seed=1)
    for x in range(n):
        f.add(x)
    print(f'   {bpk:8d}  {k:2d}  {theory(n, n * bpk, k) * 100:9.2f}%  {fpr(f, ABSENT, 50_000) * 100:11.2f}%  {n * bpk / 8 / 1024:5.1f} KiB')

print('2) Overfill: filter sized for 20,000 keys at 1% (9.6 bits/key, k = 7)')
m = math.ceil(-n * math.log(0.01) / math.log(2) ** 2)
f = Bloom(m, 7, seed=2)
inserted = 0
for target in (10_000, 20_000, 40_000, 80_000):
    while inserted < target:
        f.add(inserted)
        inserted += 1
    print(f'   after {target:6d} keys: bits set {f.fill() * 100:5.1f}%  FPR {fpr(f, ABSENT, 20_000) * 100:6.2f}%')
missed = sum(1 for x in range(inserted) if not f.has(x))
print(f'   false negatives among inserted keys: {missed}')

print('3) Blocked vs standard layout, same memory (10 bits/key, k = 7)')
std = Bloom(n * 10 // 512 * 512, 7, seed=3)
blk = BlockedBloom(n * 10 // 512 * 512, 7, seed=3)
for x in range(n):
    std.add(x)
    blk.add(x)
lines_std = sum(len(set(p // 512 for p in std.positions(x))) for x in range(ABSENT, ABSENT + 5000)) / 5000
lines_blk = sum(len(set(p // 512 for p in blk.positions(x))) for x in range(ABSENT, ABSENT + 5000)) / 5000
print(f'   standard: FPR {fpr(std, ABSENT, 50_000) * 100:.2f}%  cache lines per lookup {lines_std:.2f}')
print(f'   blocked : FPR {fpr(blk, ABSENT, 50_000) * 100:.2f}%  cache lines per lookup {lines_blk:.2f}')


class CountingBloom(Bloom):
    def __init__(self, m, k, seed=0):
        super().__init__(m, k, seed)
        self.c = bytearray(m)

    def add(self, key):
        for p in self.positions(key):
            if self.c[p] < 15:
                self.c[p] += 1
        self.n += 1

    def remove(self, key):
        for p in self.positions(key):
            if 0 < self.c[p] < 15:
                self.c[p] -= 1

    def has(self, key):
        return all(self.c[p] for p in self.positions(key))


print('4) Counting Bloom filter: 4-bit counters, 10 cells/key, k = 7')
cb = CountingBloom(n * 10, 7, seed=4)
for x in range(n):
    cb.add(x)
for x in range(0, n, 2):
    cb.remove(x)
fn = sum(1 for x in range(1, n, 2) if not cb.has(x))
print(f'   inserted 20,000, deleted the 10,000 even keys: kept keys missing = {fn}')
print(f'   memory: {n * 10 * 4 / 8 / 1024:.1f} KiB vs {n * 10 / 8 / 1024:.1f} KiB for a plain filter (4x)')
fakes = [x for x in range(ABSENT, ABSENT + 400_000) if cb.has(x)][:300]
for x in fakes:
    cb.remove(x)
fn = sum(1 for x in range(1, n, 2) if not cb.has(x))
print(f'   then deleted {len(fakes)} never-inserted keys that tested positive: kept keys missing = {fn}')


class Cuckoo:
    def __init__(self, buckets, slots, fp_bits, seed=0):
        self.nb, self.slots, self.fp_bits, self.seed = buckets, slots, fp_bits, seed
        self.t = [[] for _ in range(buckets)]
        self.count = 0
        self.rng = random.Random(seed)

    def _fp_and_i1(self, key):
        h = mix(key, self.seed)
        fp = (h >> 32) % ((1 << self.fp_bits) - 1) + 1
        return fp, (h & 0xFFFFFFFF) % self.nb

    def _alt(self, i, fp):
        return (i ^ mix(fp, 99)) % self.nb

    def add(self, key):
        fp, i1 = self._fp_and_i1(key)
        i2 = self._alt(i1, fp)
        for i in (i1, i2):
            if len(self.t[i]) < self.slots:
                self.t[i].append(fp)
                self.count += 1
                return True
        i = self.rng.choice((i1, i2))
        for _ in range(500):
            j = self.rng.randrange(len(self.t[i]))
            fp, self.t[i][j] = self.t[i][j], fp
            i = self._alt(i, fp)
            if len(self.t[i]) < self.slots:
                self.t[i].append(fp)
                self.count += 1
                return True
        return False

    def has(self, key):
        fp, i1 = self._fp_and_i1(key)
        return fp in self.t[i1] or fp in self.t[self._alt(i1, fp)]

    def remove(self, key):
        fp, i1 = self._fp_and_i1(key)
        for i in (i1, self._alt(i1, fp)):
            if fp in self.t[i]:
                self.t[i].remove(fp)
                self.count -= 1
                return True
        return False


print('5) Cuckoo filter: 4,096 buckets x 4 slots, 12-bit fingerprints')
cf = Cuckoo(4096, 4, 12, seed=5)
key = 0
while cf.add(key):
    key += 1
cap = 4096 * 4
print(f'   first insert failure after {cf.count} items: load {cf.count / cap * 100:.1f}% of {cap} slots')
cf2 = Cuckoo(4096, 4, 12, seed=5)
for x in range(int(cap * 0.9)):
    cf2.add(x)
print(f'   at 90% load: FPR {fpr(cf2, ABSENT, 50_000) * 100:.2f}%  (bound 2 x 4 / 2^12 = {8 / 4096 * 100:.2f}%)  bits/item {4096 * 4 * 12 / int(cap * 0.9):.1f}')
for x in range(0, int(cap * 0.9), 2):
    cf2.remove(x)
fn = sum(1 for x in range(1, int(cap * 0.9), 2) if not cf2.has(x))
print(f'   deleted every even key: kept keys missing = {fn}')

print('6) Scalable Bloom filter: start 2,000 keys at 1%, x2 capacity, tighten 0.5')


class Scalable:
    def __init__(self, cap, p, growth=2, tighten=0.5):
        self.cap, self.p, self.g, self.r = cap, p, growth, tighten
        self.subs = []
        self._grow()

    def _grow(self):
        c = self.cap * self.g ** len(self.subs)
        p = self.p * self.r ** len(self.subs)
        m = math.ceil(-c * math.log(p) / math.log(2) ** 2)
        k = max(1, round(-math.log(p, 2)))
        self.subs.append((Bloom(m, k, seed=60 + len(self.subs)), c))

    def add(self, key):
        f, c = self.subs[-1]
        if f.n >= c:
            self._grow()
            f, c = self.subs[-1]
        f.add(key)

    def has(self, key):
        return any(f.has(key) for f, _ in self.subs)

    def bits(self):
        return sum(f.m for f, _ in self.subs)


sb = Scalable(2_000, 0.01)
fixed = Bloom(math.ceil(-2000 * math.log(0.01) / math.log(2) ** 2), 7, seed=61)
for x in range(60_000):
    sb.add(x)
    fixed.add(x)
print(f'   after 60,000 keys: {len(sb.subs)} sub-filters  FPR {fpr(sb, ABSENT, 20_000) * 100:.2f}%  bits/key {sb.bits() / 60_000:.1f}')
print(f'   fixed filter sized for 2,000: FPR {fpr(fixed, ABSENT, 20_000) * 100:.2f}%')


class HLL:
    def __init__(self, p):
        self.p, self.m = p, 1 << p
        self.reg = bytearray(self.m)

    def add(self, key):
        h = mix(key, 7)
        idx = h >> (64 - self.p)
        rest = (h << self.p) & MASK
        rank = 64 - self.p + 1 if rest == 0 else 65 - rest.bit_length()
        if rank > self.reg[idx]:
            self.reg[idx] = rank

    def merge(self, other):
        for i in range(self.m):
            if other.reg[i] > self.reg[i]:
                self.reg[i] = other.reg[i]

    def count(self):
        m = self.m
        alpha = 0.7213 / (1 + 1.079 / m)
        e = alpha * m * m / sum(2.0 ** -r for r in self.reg)
        zeros = self.reg.count(0)
        if e <= 2.5 * m and zeros:
            e = m * math.log(m / zeros)
        return e


print('7) HyperLogLog, 2^14 registers x 6 bits = 12 KiB; theory std error 1.04/sqrt(m) = 0.81%')
for true_n in (1_000, 50_000, 300_000):
    errs = []
    for trial in range(3):
        h = HLL(14)
        base = trial * 10_000_000 + 50_000_000
        for x in range(base, base + true_n):
            h.add(x)
        errs.append(h.count() / true_n - 1)
    print(f'   true {true_n:7d}: errors ' + ' '.join(f'{e * 100:+5.2f}%' for e in errs) + f'   exact set of 8-byte ids ~{true_n * 8 / 1024:,.0f} KiB')
a, b = HLL(14), HLL(14)
for x in range(0, 200_000):
    a.add(x)
for x in range(100_000, 300_000):
    b.add(x)
a.merge(b)
print(f'   merge: A = 0..199,999, B = 100,000..299,999 -> union estimate {a.count():,.0f} (true 300,000)')

print('8) Count-Min sketch: 4 rows x 1,000 counters, 200,000 Zipf events over 50,000 keys')
rng = random.Random(8)
weights = [1 / (r + 1) for r in range(50_000)]
stream = rng.choices(range(50_000), weights=weights, k=200_000)
true = {}
w, d = 1_000, 4
rows = [[0] * w for _ in range(d)]
for x in stream:
    true[x] = true.get(x, 0) + 1
    h = mix(x, 8)
    for r in range(d):
        rows[r][((h >> (16 * r)) & 0xFFFF) % w] += 1


def cms(x):
    h = mix(x, 8)
    return min(rows[r][((h >> (16 * r)) & 0xFFFF) % w] for r in range(d))


over = [cms(x) - c for x, c in true.items()]
print(f'   bound: overcount <= e/w x N = {math.e / w * 200_000:.0f} with prob ~ 1 - e^-{d} = {(1 - math.exp(-d)) * 100:.0f}%; undercounts: {sum(1 for o in over if o < 0)}')
for name, keys in (('top-10 keys ', sorted(true, key=true.get, reverse=True)[:10]), ('keys seen 1x', [x for x, c in true.items() if c == 1][:2000])):
    rel = sum((cms(x) - true[x]) / true[x] for x in keys) / len(keys)
    print(f'   {name}: avg true {sum(true[x] for x in keys) / len(keys):8.1f}  avg overcount {sum(cms(x) - true[x] for x in keys) / len(keys):6.1f}  relative {rel * 100:7.1f}%')
print('done')`,
    },
    run: 'python3 bloom_lab.py',
    expect: [
      '10   7       0.82%         0.85%   24.4 KiB',
      'after  40000 keys: bits set  76.8%  FPR  15.71%',
      'blocked : FPR 1.07%  cache lines per lookup 1.00',
      'then deleted 76 never-inserted keys that tested positive: kept keys missing = 407',
      'first insert failure after 15888 items: load 97.0% of 16384 slots',
      'after 60,000 keys: 5 sub-filters  FPR 1.96%  bits/key 14.6',
      'keys seen 1x: avg true      1.0  avg overcount   65.8  relative  6579.4%',
      'done',
    ],
    sample: `1) Standard Bloom filter, n = 20,000 keys, 50,000 absent probes
   bits/key  k   theory FPR  measured FPR  memory
          5   3       9.18%         9.41%   12.2 KiB
         10   7       0.82%         0.85%   24.4 KiB
         15  10       0.07%         0.08%   36.6 KiB
2) Overfill: filter sized for 20,000 keys at 1% (9.6 bits/key, k = 7)
   after  10000 keys: bits set  30.6%  FPR   0.01%
   after  20000 keys: bits set  51.7%  FPR   0.97%
   after  40000 keys: bits set  76.8%  FPR  15.71%
   after  80000 keys: bits set  94.7%  FPR  68.27%
   false negatives among inserted keys: 0
3) Blocked vs standard layout, same memory (10 bits/key, k = 7)
   standard: FPR 0.89%  cache lines per lookup 6.96
   blocked : FPR 1.07%  cache lines per lookup 1.00
4) Counting Bloom filter: 4-bit counters, 10 cells/key, k = 7
   inserted 20,000, deleted the 10,000 even keys: kept keys missing = 0
   memory: 97.7 KiB vs 24.4 KiB for a plain filter (4x)
   then deleted 76 never-inserted keys that tested positive: kept keys missing = 407
5) Cuckoo filter: 4,096 buckets x 4 slots, 12-bit fingerprints
   first insert failure after 15888 items: load 97.0% of 16384 slots
   at 90% load: FPR 0.16%  (bound 2 x 4 / 2^12 = 0.20%)  bits/item 13.3
   deleted every even key: kept keys missing = 0
6) Scalable Bloom filter: start 2,000 keys at 1%, x2 capacity, tighten 0.5
   after 60,000 keys: 5 sub-filters  FPR 1.96%  bits/key 14.6
   fixed filter sized for 2,000: FPR 100.00%
7) HyperLogLog, 2^14 registers x 6 bits = 12 KiB; theory std error 1.04/sqrt(m) = 0.81%
   true    1000: errors -1.07% -0.01% +0.84%   exact set of 8-byte ids ~8 KiB
   true   50000: errors -0.05% +1.22% +0.59%   exact set of 8-byte ids ~391 KiB
   true  300000: errors -1.35% +0.76% +0.49%   exact set of 8-byte ids ~2,344 KiB
   merge: A = 0..199,999, B = 100,000..299,999 -> union estimate 297,611 (true 300,000)
8) Count-Min sketch: 4 rows x 1,000 counters, 200,000 Zipf events over 50,000 keys
   bound: overcount <= e/w x N = 544 with prob ~ 1 - e^-4 = 98%; undercounts: 0
   top-10 keys : avg true   5183.4  avg overcount   61.5  relative     1.9%
   keys seen 1x: avg true      1.0  avg overcount   65.8  relative  6579.4%
done`,
    observe: [
      'Measured Bloom FPR tracks the formula closely (0.85% vs 0.82% at 10 bits/key). Each extra ~5 bits per key cuts false positives about tenfold.',
      'A filter sized for 20,000 keys is fine at 20,000 (51.7% of bits set, ~1% FPR) but gives ~16% at 2x and ~68% at 4x, while still reporting no false negatives. Fill ratio near 50% is the healthy sign.',
      'The blocked layout pays a little FPR (1.07% vs 0.89%) to touch one cache line per lookup instead of about seven.',
      'Deleting real keys from a counting filter is safe (0 missing), but deleting 76 false positives made 407 real keys disappear. That is why delete must be confirmed against the source of truth.',
      'The cuckoo filter reached 97% load before an insert failed and gave ~0.16% FPR at 13.3 bits per item, with deletes that removed nothing else. The scalable filter stayed under its 2% bound after growing 30x, while a fixed filter at that load says “maybe” to everything.',
      'HyperLogLog stayed within about ±1.4% from 1,000 to 300,000 items in 12 KiB, and the merge estimated the union without double counting the overlap. Count-Min was ~2% high for popular keys but ~66x high for keys seen once.',
    ],
    tryNext: [
      'In section 1 add 20 to the bits-per-key tuple `(5, 10, 15)` and predict the FPR before running it (theory: about 0.007% with k = 14).',
      'In section 5 change the fingerprint size from 12 to 8 bits (`Cuckoo(4096, 4, 8, seed=5)`) and compare FPR with the 2b / 2^f bound.',
      'In section 7 change `HLL(14)` to `HLL(10)` and check that errors grow by about 4x (1.04 / √1024 ≈ 3.25%).',
      'In section 8 change `w, d = 1_000, 4` to `10_000, 4` and see how the overcount for keys seen once shrinks.',
    ],
    realTool: {
      title: 'Bloom, cuckoo, HyperLogLog and Count-Min in Redis Stack (Docker)',
      prereqs: ['Docker with Compose v2.', 'The `redis/redis-stack-server` image, which bundles the probabilistic data types.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  redis:
    image: redis/redis-stack-server:latest
    ports:
      - "6379:6379"
`,
        },
      ],
      run: [
        'docker compose up -d',
        'docker compose exec redis redis-cli BF.RESERVE users 0.01 1000000',
        'docker compose exec redis redis-cli BF.MADD users alice bob carol',
        'docker compose exec redis redis-cli BF.MEXISTS users alice zed',
        'docker compose exec redis redis-cli CF.RESERVE sessions 100000 && docker compose exec redis redis-cli CF.ADD sessions s1 && docker compose exec redis redis-cli CF.DEL sessions s1 && docker compose exec redis redis-cli CF.EXISTS sessions s1',
        'docker compose exec redis redis-cli PFADD visitors u1 u2 u3 u2 && docker compose exec redis redis-cli PFCOUNT visitors',
        'docker compose exec redis redis-cli CMS.INITBYDIM hits 2000 5 && docker compose exec redis redis-cli CMS.INCRBY hits /home 5 /cart 1 && docker compose exec redis redis-cli CMS.QUERY hits /home /cart /nope',
        'docker compose exec redis redis-cli BF.INFO users',
      ],
      expected: [
        '`BF.MEXISTS` returns 1 for alice and, almost certainly, 0 for zed.',
        'After `CF.DEL`, `CF.EXISTS sessions s1` returns 0: the cuckoo filter supports deletes.',
        '`PFCOUNT visitors` returns 3: the duplicate u2 is counted once.',
        '`CMS.QUERY` returns 5, 1 and 0 (or small overcounts if items collided).',
        '`BF.INFO` returns information about the filter; compare what it reports with the capacity you reserved.',
      ],
    },
  },
  math: {
    question:
      'A Cassandra-style node stores 2 billion partition keys across its SSTables and serves 50,000 point reads/s. How much RAM do Bloom filters need at 1% and at 0.1% FPR, and how many wasted disk reads does each setting cause?',
    assumptions: [
      'Optimal Bloom sizing: bits per key = ln(1/p) / (ln 2)², with ln 100 ≈ 4.60517, ln 1000 ≈ 6.90776 and (ln 2)² ≈ 0.480453.',
      'Each read checks, on average, 8 SSTables that do not contain the key (assumption; depends on compaction strategy).',
      'Every false positive costs one disk read of an index or data block (simplification).',
      'Filter memory is counted per node and ignores per-file overhead.',
    ],
    steps: [
      { say: 'Bits per key at 1% FPR', expr: '4.60517 / 0.480453', value: 9.585, unit: 'bits/key' },
      { say: 'Filter RAM at 1% for 2 billion keys', expr: '2000000000 * s1 / 8 / 1000000000', value: 2.396, unit: 'GB' },
      { say: 'Bits per key at 0.1% FPR', expr: '6.90776 / 0.480453', value: 14.378, unit: 'bits/key' },
      { say: 'Filter RAM at 0.1%', expr: '2000000000 * s3 / 8 / 1000000000', value: 3.594, unit: 'GB' },
      { say: 'Filter checks for files that do not hold the key', expr: '50000 * 8', value: 400000, unit: 'checks/s' },
      { say: 'Wasted disk reads at 1% FPR', expr: 's5 * 0.01', value: 4000, unit: 'reads/s' },
      { say: 'Wasted disk reads at 0.1% FPR', expr: 's5 * 0.001', value: 400, unit: 'reads/s' },
      { say: 'Extra RAM to go from 1% to 0.1%', expr: 's4 - s2', value: 1.198, unit: 'GB' },
    ],
    answer:
      'About 2.4 GB of filter RAM at 1% and 3.6 GB at 0.1%. At 1% the node still does ~4,000 wasted disk reads/s; at 0.1% ~400/s. Paying ~1.2 GB more RAM removes ~3,600 reads/s, which is usually worth it on read-heavy tables. On tables where reads touch only one or two files (for example leveled compaction), a higher FPR is the cheaper choice. Without any filter, the node would attempt ~400,000 extra reads/s, which no disk can serve.',
    sanity:
      'Check: ~9.6 bits ≈ 1.2 bytes per key × 2 billion ≈ 2.4 GB; 0.1% adds ~4.8 bits per key, about 50% more RAM; 10x fewer false positives means 10x fewer wasted reads.',
  },
  practice: [
    {
      q: 'A signup page must show “username taken” instantly for 300 million users without querying the database on every keystroke. What should the filter’s answers mean?',
      options: [
        '“Maybe” means taken: show “taken” without checking',
        '“No” means definitely available; “maybe” triggers a database check; the unique constraint still decides on submit',
        '“No” means taken',
        'Use HyperLogLog to count usernames',
      ],
      answer: 1,
      why: 'Only the “no” answer is certain. A “maybe” can be a false positive, so it must be confirmed, and the database’s unique constraint remains the final word.',
    },
    {
      q: 'You need a membership filter for active session ids that are created and revoked constantly, at about 0.1% FPR and minimal memory. Which structure fits best?',
      options: ['Standard Bloom filter', 'Xor filter', 'HyperLogLog', 'Cuckoo filter'],
      answer: 3,
      why: 'Cuckoo filters support deletes and use less space than Bloom filters at FPRs below about 3%. Standard Bloom and xor filters cannot delete, and HyperLogLog counts rather than tests membership.',
    },
    {
      q: 'A rate limiter uses a Count-Min sketch and starts blocking users who sent only a few requests. Why?',
      options: [
        'Count-Min error is absolute (up to ε·N), so rare keys can be overcounted many times their true value',
        'Count-Min undercounts heavy keys',
        'The sketch has false negatives',
        'Count-Min cannot be updated concurrently',
      ],
      answer: 0,
      why: 'Collisions with heavy keys add to a rare key’s counters. Set thresholds well above ε·N, widen the sketch or use exact counters for decisions about individual users.',
    },
    {
      q: 'Daily unique users must be reported for any date range over two years without rescanning raw events. What should you store?',
      options: [
        'Daily distinct counts as integers',
        'A Bloom filter per day',
        'A HyperLogLog sketch per day, merged at query time',
        'A Count-Min sketch per day',
      ],
      answer: 2,
      why: 'Distinct counts do not add up across days because users repeat; HyperLogLog sketches merge (max per register) into a sketch of the union.',
    },
  ],
  rapidFire: [
    {
      q: 'Why can a Bloom filter have false positives but not false negatives?',
      a: 'Inserts only set bits. A present key’s bits are all still 1, so it is found; an absent key can find all its bits set by other keys, which is a false positive.',
    },
    {
      q: 'How many bits per key and hashes for a 1% FPR?',
      a: 'About 9.6 bits per key and k ≈ 7. Each extra ~4.8 bits per key cuts FPR roughly tenfold.',
    },
    {
      q: 'Bloom or cuckoo filter?',
      a: 'Bloom if you never delete, need cheap merges or want inserts that cannot fail. Cuckoo if you need deletes, or a low FPR (below ~3%) with less space.',
    },
    {
      q: 'How much memory does HyperLogLog need, and how accurate is it?',
      a: 'Redis uses up to 12 KB (2^14 registers) for a standard error of about 0.81%, independent of how many items are counted. Sketches merge by taking the register-wise maximum.',
    },
    {
      q: 'Does Count-Min over- or under-estimate?',
      a: 'With only increments it does not underestimate: collisions add, and taking the minimum across rows limits the overcount to about ε·N with high probability.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design the “is this username available?” check for a signup page with 300 million existing accounts and 50 million new ones a year, answering as the user types.',
      level: 'SDE-2',
      clarify: [
        'How fast must the answer appear (per keystroke, under 50 ms)?',
        'Can the check be wrong for a moment if the final submit is still validated?',
        'Are usernames case-insensitive, and can deleted usernames be reused?',
      ],
      estimate: [
        '350 million names at 1% FPR: ~9.6 bits each, so ~420 MB; at 0.1%, ~630 MB.',
        'Typing traffic of 20,000 checks/s at peak (assumption); about 1% go to the database as false positives plus the real “taken” names.',
        'New names: ~1.6 per second on average, bursts much higher during launches.',
      ],
      design: [
        'A RedisBloom filter `BF.RESERVE usernames 0.001 400000000` (scaling enabled for growth), loaded from the users table by a backfill job.',
        'Normalise names (lowercase, Unicode normalisation) before hashing, exactly as the unique index does.',
        'On each check: “no” shows available at once; “maybe” queries the unique index on a read replica.',
        'On successful signup, `BF.ADD` the name in the same flow; the database unique constraint stays the final authority on submit.',
        'Rebuild the filter monthly from the table to drop deleted names and right-size it.',
      ],
      failures: [
        'Missed `BF.ADD` after a signup: the name looks available, and submit fails on the unique constraint; acceptable, but alert on such conflicts.',
        'Redis down: fail open and send checks to the replica with a rate limit and debounced typing.',
        'Filter filling faster than planned: scaling adds sub-filters; schedule a rebuild with a larger capacity.',
      ],
      tradeoffs: [
        'A filter saves the database from typing traffic at the cost of a rebuild job and a second place where names live.',
        'Lower FPR costs ~50% more memory for 10x fewer database checks.',
        'Deleted names stay “maybe” until the rebuild; that only costs a database check.',
      ],
      diagram: {
        title: 'Typing check with a Bloom filter in front of the unique index',
        alt: 'Each keystroke check goes to a Redis Bloom filter. A no answer shows available. A maybe answer queries the users table unique index on a replica. Signup writes to the primary and adds the name to the filter.',
        art: `
 keystroke --> [ RedisBloom: usernames ]
                  | "no"  -> show "available"
                  | "maybe"
                  v
            [ replica: unique index ] -> taken / available
 submit  --> [ primary: INSERT, unique constraint ]
                  | OK
                  v
            BF.ADD usernames <name>
`,
      },
      signal:
        'Uses the filter only for its certain answer, keeps the database constraint as the source of truth, sizes memory from bits per key, and plans for missed inserts and Redis outages.',
    },
    {
      prompt:
        'An ad platform ingests 2 million impression and click events per second over 200 shards. Design unique reach per campaign (hour, day, any range), the top 100 campaigns by clicks in the last 5 minutes, and a frequency cap of 3 impressions per user per ad per day.',
      level: 'SDE-3',
      clarify: [
        'Which numbers are billed (must be exact) and which are dashboards (approximate is fine)?',
        'How many active campaigns and ads, and how many distinct users per day?',
        'Is showing an ad a 4th time worse than showing it only twice (which way may the cap err)?',
        'Freshness: seconds for the cap, minutes for dashboards?',
      ],
      estimate: [
        '100,000 active campaigns × 24 hourly HLL sketches; at precision 12 (~3 KB, ~1.6% error) about 7 GB/day, less with sparse encoding for small campaigns.',
        'Top-K: one sketch per shard per minute, a few MB in total.',
        'Frequency cap: 500 million users × 50 ads seen per day would be 25 billion exact counters; a Count-Min per ad-day with ε·N kept below 1 needs to be sized per ad.',
      ],
      design: [
        'Each shard keeps an HLL per campaign-hour and flushes it as a bytes column; queries merge sketches for any range (as with BigQuery `HLL_COUNT.MERGE`).',
        'Each shard runs a Top-K sketch over clicks per minute; a coordinator merges the top candidates and recounts them exactly from per-shard exact counters for those candidates only.',
        'Frequency cap: an exact per-user counter in a key-value store with a daily TTL for users near the cap, fronted by a Count-Min per ad-day; Count-Min overcounts, so errors stop ads early rather than showing a 4th time.',
        'Billing counts come from the raw event log with exactly-once aggregation, not from sketches.',
      ],
      failures: [
        'A shard restarts and loses an unflushed hour of HLL: rebuild from the event log for that window; merges tolerate late sketches.',
        'Count-Min saturates for a huge campaign: rare users get capped early; alert when ε·N exceeds the cap and widen the sketch.',
        'Sketch precision changed in a deploy: merges fail or degrade; pin precision in the schema and backfill on change.',
      ],
      tradeoffs: [
        'Sketches cut storage and query cost by orders of magnitude, but every number they produce must be labelled approximate.',
        'Using Count-Min for the cap errs towards under-delivery (lost revenue) instead of over-delivery (bad user experience); exact counters for users near the cap fix most of it.',
        'Recounting Top-K candidates exactly costs extra state but makes the published top 100 trustworthy.',
      ],
      signal:
        'Matches each question to the right sketch (HLL for reach, Top-K for ranking, Count-Min for caps), knows which direction each errs, keeps billing exact, and handles merges, precision and restarts.',
    },
  ],
  sources: [
    {
      title: 'RocksDB wiki: RocksDB Bloom filter (full, partitioned, prefix and Ribbon filters)',
      url: 'https://github.com/facebook/rocksdb/wiki/RocksDB-Bloom-Filter',
    },
    { title: 'Apache Cassandra: Bloom filters', url: 'https://cassandra.apache.org/doc/latest/cassandra/managing/operating/bloom_filters.html' },
    { title: 'Redis: Bloom filter', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/' },
    { title: 'Redis: Cuckoo filter', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/cuckoo-filter/' },
    { title: 'Redis: HyperLogLog', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/' },
    { title: 'Redis: Count-min sketch', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/' },
    { title: 'Redis: Top-K', url: 'https://redis.io/docs/latest/develop/data-types/probabilistic/top-k/' },
    { title: 'PostgreSQL: bloom index access method', url: 'https://www.postgresql.org/docs/current/bloom.html' },
    { title: 'Fan et al., Cuckoo Filter: Practically Better Than Bloom (CoNEXT 2014)', url: 'https://www.cs.cmu.edu/~dga/papers/cuckoo-conext2014.pdf' },
    { title: 'Almeida et al., Scalable Bloom Filters', url: 'https://gsd.di.uminho.pt/members/cbm/ps/dbloom.pdf' },
    {
      title: 'Flajolet et al., HyperLogLog: the analysis of a near-optimal cardinality estimation algorithm',
      url: 'https://algo.inria.fr/flajolet/Publications/FlFuGaMe07.pdf',
    },
    { title: 'Graf and Lemire, Xor Filters: Faster and Smaller Than Bloom and Cuckoo Filters', url: 'https://arxiv.org/abs/1912.08258' },
    { title: 'Graf and Lemire, Binary Fuse Filters: Fast and Smaller Than Xor Filters', url: 'https://arxiv.org/abs/2201.01174' },
    { title: 'Dillinger and Walzer, Ribbon filter: practically smaller than Bloom and Xor', url: 'https://arxiv.org/abs/2103.02515' },
    { title: 'Count–min sketch (Wikipedia)', url: 'https://en.wikipedia.org/wiki/Count%E2%80%93min_sketch' },
  ],
};

export default c;
