import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'distributed-cache',
  title: 'Distributed cache',
  level: 'SDE-3',
  prompt:
    'Design a distributed in-memory cache, like a Memcached or Redis cluster, that many services share. It must serve millions of reads per second at sub-millisecond latency, grow by adding nodes, and survive node failures.',
  clarify: [
    'What is the total data size, average value size, and the read/write ratio?',
    'Is the cache a pure cache in front of a database, or must it never lose data?',
    'How skewed is access: are there celebrity keys that get a large share of traffic?',
    'How stale may a cached value be after the database changes: milliseconds, seconds, or until TTL?',
    'Do clients need only get/set/delete, or richer types like counters, lists and sorted sets?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: `get`, `set` with TTL, `delete`, batch `mget`, and compare-and-set on a version; keys and values are opaque bytes.',
        why: 'A small, precise API keeps the server simple and makes every later decision (routing, eviction) easier to reason about.',
        kw: ['get', 'set', 'delete', 'ttl', 'mget'],
      },
      {
        text: 'Latency p99 under about 1 ms inside a data centre; availability 99.99%; scale out by adding nodes with no downtime.',
        why: 'A cache that is slow or often down is worse than no cache, because callers then hammer the database.',
        kw: ['p99', 'sub-millisecond', 'availability', 'scale out'],
      },
      {
        text: 'It is a cache: losing some entries on failure is acceptable, but serving stale data longer than the agreed bound is not.',
        why: 'Stating durability vs staleness up front justifies async replication and cache-aside invalidation.',
        kw: ['stale', 'not durable', 'acceptable loss', 'source of truth'],
      },
    ],
    estimates: [
      {
        text: 'Assume 2B keys x about 1.2 KB (value plus key and overhead) = about 2.4 TB; with one replica each, about 4.8 TB of RAM.',
        why: 'Memory, not CPU, usually decides node count for a cache, so start from bytes.',
        kw: ['2.4 tb', 'memory', 'ram', 'replica'],
      },
      {
        text: 'At about 50 GB usable per 64 GB node, 4.8 TB needs about 96 nodes, so plan around 100 nodes plus headroom.',
        why: 'Leaving RAM headroom avoids eviction storms and fragmentation when the data set grows.',
        kw: ['100 nodes', '64 gb', 'node count', 'headroom'],
      },
      {
        text: 'Peak 3M ops/s across 100 nodes is about 30k ops/s per node, well below the roughly 100k+ a single node can do.',
        why: 'Average load is easy; the per-node headroom is what absorbs hot keys and failover traffic.',
        kw: ['3m ops', '30k', 'ops per node', 'qps'],
      },
      {
        text: 'Network: 3M ops/s x 1 KB = 3 GB/s, about 24 Gbps in total, roughly 0.25 Gbps per node.',
        why: 'Large values or a hot key can saturate one NIC long before CPU; bandwidth must be checked per node, not only in total.',
        kw: ['gbps', 'bandwidth', 'network', 'nic'],
      },
    ],
    api: [
      {
        text: '`get(key) -> value, version` and `mget(keys[])` that the client splits by node and runs in parallel.',
        why: 'Batching cuts round trips; returning a version enables safe compare-and-set later.',
        kw: ['get', 'mget', 'batch', 'version'],
      },
      {
        text: '`set(key, value, ttlSec)` and `cas(key, value, expectedVersion)` to avoid lost updates between concurrent writers.',
        why: 'Plain set lets a slow writer overwrite a newer value; CAS rejects the stale write.',
        kw: ['cas', 'compare and set', 'set', 'ttl'],
      },
      {
        text: '`delete(key)` used for invalidation after a database write, plus a lease or token returned on a miss to fill the key.',
        why: 'Leases let the cache reject a stale fill that raced with an invalidation, and limit how many callers refill at once.',
        kw: ['delete', 'invalidate', 'lease', 'token'],
      },
      {
        text: 'Binary protocol over persistent TCP connections with pipelining; clients pool connections per node.',
        why: 'Connection setup and text parsing would dominate a sub-millisecond budget.',
        kw: ['tcp', 'binary protocol', 'pipelining', 'connection pool'],
      },
    ],
    data: [
      {
        text: 'Each node: a hash table of items `{key, value, expiresAt, version, lastAccess}` plus an LRU list or sampled-LRU/LFU metadata.',
        why: 'O(1) lookup and O(1) eviction choice are what keep latency flat under load.',
        kw: ['hash table', 'lru', 'item', 'expires'],
      },
      {
        text: 'Placement: `hash(key)` on a consistent-hash ring with about 100–200 virtual nodes per server (or 16,384 fixed slots).',
        why: 'Plain `hash % N` remaps almost every key when N changes; a ring moves only about 1/N of keys.',
        kw: ['consistent hashing', 'virtual nodes', 'vnodes', 'hash slots', 'ring'],
      },
      {
        text: 'Cluster map `{epoch, slot -> primary, replica}` stored in a small consensus-backed config service.',
        why: 'All clients must agree on who owns a key; an epoch number lets them detect and refresh a stale map.',
        kw: ['config service', 'zookeeper', 'etcd', 'epoch', 'membership'],
      },
      {
        text: 'Slab or size-class memory allocation so many small items do not fragment the heap.',
        why: 'Fragmentation can waste a large share of RAM and trigger evictions while memory looks free.',
        kw: ['slab', 'fragmentation', 'allocator', 'memory'],
      },
    ],
    hld: [
      {
        text: 'Apps call a cache client that hashes the key, looks up the owner in the cluster map, and talks to that node directly.',
        why: 'Client-side routing removes a network hop, which matters when the whole budget is about 1 ms.',
        kw: ['client library', 'smart client', 'routing', 'direct'],
      },
      {
        text: 'Each shard has a primary and an async replica; the config service watches heartbeats and promotes a replica on failure.',
        why: 'Replicas turn a node loss from a miss storm on the database into a short blip.',
        kw: ['primary', 'replica', 'failover', 'heartbeat'],
      },
      {
        text: 'Cache-aside: on a miss the app reads the database and fills the cache; on a write it updates the database, then deletes the key.',
        why: 'Delete-after-write is simpler and safer than updating the cached value from many writers.',
        kw: ['cache-aside', 'miss', 'delete on write', 'database'],
      },
      {
        text: 'Optional proxy tier for languages without a smart client, to pool connections and hide topology changes.',
        why: 'Thousands of app processes each opening connections to 100 nodes can exhaust server sockets.',
        kw: ['proxy', 'mcrouter', 'twemproxy', 'connection'],
      },
    ],
    deep: [
      {
        text: 'Hot keys: sample traffic to find them, then add a short-TTL (about 1–5 s) in-process cache, or split into `key#1..key#n` copies.',
        why: 'One celebrity key can send 100k ops/s to a single node; adding nodes does nothing for one key.',
        kw: ['hot key', 'local cache', 'key splitting', 'replicate hot'],
      },
      {
        text: 'Stampede: on a popular miss, coalesce requests (single-flight or leases), add TTL jitter, and serve stale while one caller refreshes.',
        why: 'Without this, an expiring hot key sends thousands of identical queries to the database at once.',
        kw: ['stampede', 'thundering herd', 'jitter', 'single-flight', 'coalesce'],
      },
      {
        text: 'Eviction: approximate LRU by sampling a few keys, or LFU for skewed traffic; TTL expiry is lazy on read plus a background sampler.',
        why: 'Exact LRU on every read costs locks and memory; sampling gets close at a fraction of the cost.',
        kw: ['eviction', 'lru', 'lfu', 'expiry'],
      },
      {
        text: 'Stale-set race: reader misses, writer updates DB and deletes, reader then writes old value. Leases or versioned CAS reject that fill.',
        why: 'This race leaves stale data until TTL; interviewers at senior level often probe exactly this sequence.',
        kw: ['race', 'stale set', 'lease', 'versioned'],
      },
    ],
    tradeoffs: [
      {
        text: 'Client-side routing saves a hop and a tier; a proxy simplifies clients and connection counts but adds latency and another thing to run.',
        why: 'The right answer depends on language mix and connection fan-out, so state both sides.',
        kw: ['client-side', 'proxy', 'extra hop'],
      },
      {
        text: 'Async replication keeps writes fast but loses the last few writes on failover; sync replication doubles write latency.',
        why: 'For a cache, losing a few entries is cheap; for a store of record it is not.',
        kw: ['async replication', 'sync replication', 'lost writes'],
      },
      {
        text: 'Cache-aside is simple and only caches what is read; write-through keeps cache warm and fresher but writes every value twice.',
        why: 'Choosing write-through for write-heavy, rarely read data fills RAM with values nobody asks for.',
        kw: ['write-through', 'cache-aside', 'write-back'],
      },
      {
        text: 'Short TTLs bound staleness but raise miss rate and DB load; long TTLs need reliable invalidation.',
        why: 'TTL is your safety net when invalidation fails, so its length is a real business decision.',
        kw: ['ttl', 'staleness', 'miss rate'],
      },
    ],
    failures: [
      {
        text: 'Node dies: heartbeats miss, the replica is promoted and the map epoch bumps; clients refresh the map on a wrong-owner reply.',
        why: 'Without a fast, agreed failover, clients keep sending to a dead node or to the wrong one.',
        kw: ['node failure', 'promote', 'epoch', 'heartbeat'],
      },
      {
        text: 'Mass miss after failure or cold start: rate-limit refills to the DB, use a small spare "gutter" pool, and warm new nodes gradually.',
        why: 'The database is sized for the miss rate with a warm cache; a cold cache can take it down.',
        kw: ['cold cache', 'gutter', 'warm up', 'protect database'],
      },
      {
        text: 'Network partition: only the config service (with consensus) decides ownership, so two primaries never both accept writes for a slot.',
        why: 'Split brain lets two nodes serve different values for the same key, and clients see flip-flopping data.',
        kw: ['partition', 'split brain', 'consensus'],
      },
      {
        text: 'Memory pressure: alert on eviction rate and fragmentation; cap value size so one huge value cannot evict thousands of small ones.',
        why: 'A sudden eviction spike looks like a cache failure to the database behind it.',
        kw: ['eviction rate', 'memory pressure', 'max value size', 'monitor'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Distributed cache cluster',
    layers: [
      { name: 'App servers', items: ['Cache client library', 'Local L1 cache for hot keys', 'Single-flight on misses'], tone: 'accent' },
      { name: 'Routing', items: ['Consistent-hash ring, 150 vnodes', 'Optional proxy (connection pooling)', 'Config service (map, epoch)'], tone: 'info' },
      {
        name: 'Cache nodes',
        items: ['Primary: hash table + LRU', 'Async replica per shard', 'TTL expiry + eviction', 'Hot-key sampler'],
        tone: 'violet',
      },
      { name: 'Source of truth', items: ['Database (cache-aside reads)', 'Delete key after DB write'], tone: 'neutral' },
    ],
    caption: 'Clients route by key to the owning node; the database stays the source of truth.',
  },
  narration: [
    {
      say: 'An app needs user 42. The cache client first checks a tiny local cache that only holds known hot keys for a second or two.',
      focus: ['App servers'],
    },
    {
      say: 'On a local miss, the client hashes the key onto the ring. The cluster map from the config service says which node owns that slot.',
      focus: ['App servers', 'Routing'],
    },
    {
      say: 'The owning primary looks the key up in its hash table. On a hit it returns the value and bumps recency for LRU. Expired keys are treated as misses.',
      focus: ['Cache nodes'],
    },
    {
      say: 'On a miss, only one caller gets the lease and reads the database; the others wait briefly or get the stale value. The winner fills the key with a jittered TTL.',
      focus: ['App servers', 'Cache nodes', 'Source of truth'],
    },
    {
      say: 'When a service writes user 42, it updates the database and then deletes the cache key, so the next read refills fresh data.',
      focus: ['Source of truth', 'Cache nodes'],
    },
    {
      say: 'If a primary dies, the config service promotes its replica and bumps the epoch. Clients see the new map and carry on with a brief blip.',
      focus: ['Routing', 'Cache nodes'],
    },
  ],
  decisions: [
    {
      decision: 'Consistent hashing with about 150 virtual nodes per server for key placement.',
      gain: 'Adding or removing a node moves only about 1/N of keys, spread evenly across the other nodes.',
      lose: 'Clients need the ring and must stay in sync with membership changes; range scans are impossible.',
      wrongWhen: 'The cluster is a fixed handful of nodes that never change; a simple fixed slot table is easier.',
    },
    {
      decision: 'Async primary-replica replication per shard.',
      gain: 'Writes stay sub-millisecond and a node loss does not empty that shard.',
      lose: 'Doubles memory, and the last few writes before a failover are lost.',
      wrongWhen: 'The cache holds data that exists nowhere else, such as sessions with no backing store.',
    },
    {
      decision: 'Cache-aside with delete-on-write plus TTL as a safety net.',
      gain: 'Simple, caches only what is read, and a failed delete heals itself at TTL.',
      lose: 'First read after each write is a miss; small race windows can still leave stale data without leases.',
      wrongWhen: 'Reads must always see the latest write; then read from the database or use write-through with versions.',
    },
  ],
  pitfalls: [
    'Using `hash(key) % N` so that adding one node remaps almost every key and empties the cache.',
    'Adding more nodes to fix a hot key, which does nothing because one key lives on one node.',
    'Ignoring the stampede on expiry of a popular key, so the database falls over every TTL period.',
    'Treating the cache as a durable store and losing data on the first failover.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Why about 150 virtual nodes per server instead of one point per server on the ring?',
        a: 'With one point each, arc sizes vary widely, so some servers own several times the average share of keys. Many vnodes average this out to within roughly 10% and spread a dead server\'s keys across many survivors instead of dumping them all on one neighbour.',
      },
      {
        q: 'During resharding, how does a client discover that its cluster map is out of date?',
        a: 'The node that no longer owns the slot replies with a wrong-owner redirect carrying the current epoch (like Redis `MOVED`), and the client refetches the map and retries. While a slot is mid-migration, a one-off redirect (like `ASK`) sends just that request to the new owner without changing the map yet.',
      },
      {
        q: 'Why delete the key after a database write instead of setting the new value in the cache?',
        a: 'Two writers can commit to the database in order A then B but reach the cache in order B then A, leaving the older value A cached until TTL. A delete is idempotent and order-independent: whichever arrives last, the next read refills from the database.',
      },
      {
        q: 'How do you detect hot keys without logging every request?',
        a: 'Each node samples a small fraction of requests (say 1 in 1,000) into a heavy-hitters structure such as a space-saving top-k and reports keys over a threshold every few seconds. Clients then turn on the short-TTL local cache only for those keys.',
      },
      {
        q: 'An `mget` of 100 keys fans out to up to 100 nodes. What does that do to tail latency?',
        a: 'The batch is as slow as its slowest node, so if each call has a 1% chance of being slow, about 63% of batches are slow (1 - 0.99^100). Co-locate related keys with a shared hash tag, keep batches small, or hedge slow sub-requests.',
      },
    ],
    scenarios: [
      {
        q: 'A primary holding 1% of keys dies at peak, and failure detection plus promotion takes about 5 seconds. What do callers see, and what can go wrong after the replica takes over?',
        a: 'At about 30k ops/s per node, roughly 150k requests time out or miss in that window, so clients need a short timeout (a few ms) and must fall back to the database instead of queueing. After promotion, any writes or deletes the old primary acknowledged but had not yet replicated are lost; a lost delete means a stale value is served until its TTL, which is why TTL is the real staleness bound. Monitor replication lag, failover duration, client error rate and the database QPS spike during the event.',
      },
      {
        q: 'A product launch sends 200k reads/s to one 10 KB key. The owning node is near 100% CPU and its NIC is saturated. What do you do?',
        a: 'That is 200k x 10 KB = 2 GB/s, about 16 Gbps, more than a typical 10 Gbps NIC, and adding nodes does not help because one key lives on one node. Turn on the in-process L1 cache for that key with a 1-second TTL: with 500 app servers the node then sees at most about 500 refreshes per second, at the cost of up to 1 s of staleness. Verify with the hot-key sampler, per-node NIC throughput and the L1 hit rate, and consider splitting the key into `key#1..key#n` copies if L1 alone is not enough.',
      },
    ],
  },
  kinds: ['cache', 'hash-ring', 'coordinator', 'replica', 'db', 'shard-router'],
  patterns: ['consistent-hashing', 'hot-keys', 'cache-consistency', 'caching'],
  read: [
    { title: 'Scaling Memcache at Facebook (NSDI 2013)', url: 'https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala', note: 'Leases, stale sets, thundering herds and gutter pools at very large scale.', free: true },
    { title: 'Redis Cluster specification', url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/', note: 'Hash slots, redirects, replica promotion and the cluster epoch.', free: true },
    { title: 'Caching challenges and strategies (AWS Builders\' Library)', url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/', note: 'Cold caches, stampedes, negative caching and sizing from real operations.', free: true },
    { title: 'Dynamo: Amazon\'s highly available key-value store', url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf', note: 'Consistent hashing with virtual nodes and replication explained clearly.', free: true },
  ],
};

export default d;
