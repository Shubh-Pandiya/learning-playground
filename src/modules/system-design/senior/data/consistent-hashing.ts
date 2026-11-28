import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'consistent-hashing',
  framing: {
    clarify: [
      'How often does membership change: autoscaling every few minutes, spot reclamation, or a planned resize twice a year? Frequent change is what justifies a ring.',
      'Is this a **cache** (a moved key is a miss) or a **store** (a moved key is data that must be streamed)? The cost of movement differs by orders of magnitude.',
      'Do queries need **range scans** over keys? Hashing destroys key order; range partitioning may fit better.',
      'Who computes the mapping: every client, a proxy tier, or the storage nodes? Everyone who routes must agree on membership.',
      'How skewed is per-key load? A ring balances keys, not traffic.',
      'Are nodes heterogeneous (different RAM or CPU)? Weights must be part of the design.',
    ],
    drivers: [
      '**Movement on change**: about K/N keys move per node added or removed, versus nearly all keys with modulo hashing.',
      '**Balance**: load variance depends on the points per node (vnodes) or the algorithm; target the max/mean load ratio, not the average.',
      '**Membership agreement**: routers that disagree on the ring misroute; for caches that is misses, for stores it is consistency risk.',
      '**Replica placement**: successors must land on different racks and zones, or one failure takes several replicas.',
    ],
  },
  variants: {
    caption: 'Algorithms are compared in depth in the hash-ring guide; this is the choice per use case.',
    columns: ['Variant', 'Balance', 'Arbitrary removal', 'Lookup', 'Use when'],
    rows: [
      ['**Modulo (hash % N)**', 'Perfect', 'Remaps ~all keys', 'O(1)', 'Fixed N that never changes, or fixed logical shards'],
      ['**Ring + vnodes (Ketama, Dynamo, Cassandra)**', 'Good with 100+ points per node', 'Yes, only that node\'s arcs move', 'O(log V) binary search', 'Caches and KV stores with churning membership'],
      ['**Jump hash (Google 2014)**', 'Near perfect, no memory', 'No, only remove the last bucket', 'O(log N)', 'Numbered shards that only grow or shrink at the end'],
      ['**Rendezvous / HRW**', 'Good', 'Yes', 'O(N) per key', 'Small N, simple weighted placement, top-k replica choice'],
      ['**Maglev hashing**', 'Near perfect', 'Yes, minimal disruption', 'O(1) table lookup', 'L4 load balancers mapping flows to backends'],
      ['**Bounded-load CH**', 'Max load ≤ (1+ε) × mean', 'Yes', 'Ring walk', 'Affinity routing where hot keys must not overload a node'],
    ],
  },
  decisions: [
    {
      title: 'Ring or directory: who owns placement?',
      hook: 'Consistent hashing computes placement; a directory records it. That difference drives operations.',
      body: [
        'A ring needs no metadata beyond the member list, so any client can route, and membership changes move a predictable 1/N of keys automatically. But placement is implicit: you cannot say "put tenant 42 on its own node" or "move this hot range" without changing the hash.',
        'A directory (shard map) records placement explicitly, so operators can move individual partitions, isolate big tenants and keep range order, at the cost of a highly available metadata service and a cache of it in every router. Many systems mix both: hash into a fixed number of logical partitions, then keep a directory from partitions to nodes (Redis Cluster\'s 16,384 slots, Kafka partitions, Vitess keyspace ranges).',
      ],
      insight: 'Pure rings suit caches and leaderless KV stores. Systems that need operator control over placement usually end up with fixed partitions plus a directory.',
    },
    {
      title: 'Virtual nodes trade balance against metadata and streaming fan-in',
      hook: 'One point per node gives wildly uneven arcs; hundreds of points smooth it out.',
      body: [
        'With one point per node, the largest arc is typically several times the mean. With V random points per node, relative load imbalance shrinks roughly as 1/√V: about 10% spread at 100 points, about 6% at 256. Last.fm\'s Ketama uses 160 points per server; Cassandra defaulted to 256 tokens per node before 4.0.',
        'More vnodes is not free. Each node shares token ranges with many peers, so repairs and streaming touch more nodes, and availability under multiple failures gets worse: with many vnodes, almost any two failed nodes share some range. Cassandra 4.0 lowered the default to 16 tokens with a smarter token allocation algorithm for this reason.',
      ],
      insight: 'Vnodes also give weights for free: a node with twice the RAM gets twice the points. That is the clean way to mix instance types.',
    },
    {
      title: 'Membership changes are a protocol, not an event',
      hook: 'If routers disagree about the ring, the same key is written to two different owners.',
      body: [
        'For a cache, a stale ring in some clients only costs misses and duplicate copies. For a store, adding a node must be staged: the new node joins, streams its ranges from current owners while those owners keep serving, then ownership flips once it has caught up. Removal mirrors it. Dynamo-style stores spread membership by gossip and tolerate brief disagreement with hinted handoff and read repair; systems needing strict ownership keep the ring in a consensus store (ZooKeeper, etcd) and version it.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Operator', 'New node', 'Owner', 'Routers'],
        messages: [
          { from: 'Operator', to: 'New node', label: 'join, tokens T' },
          { from: 'New node', to: 'Owner', label: 'stream range T' },
          { from: 'Owner', to: 'New node', label: 'data + live writes', dashed: true },
          { from: 'New node', to: 'Routers', label: 'ring v42: own T', tone: 'ok' },
          { from: 'Owner', to: 'Owner', label: 'drop range T later' },
        ],
        caption: 'Serve from the old owner until the new owner has caught up, then flip ownership.',
      },
      insight: 'Throttle streaming during a join. A new node pulling 1/N of a large dataset at full speed can hurt foreground latency on every peer it streams from.',
    },
    {
      title: 'Replica placement along the ring',
      hook: '"Next N nodes clockwise" can put all three replicas in one rack.',
      body: [
        'The naive preference list takes the next N distinct physical nodes. If node order on the ring is unrelated to topology, several replicas often land in the same rack or zone. Topology-aware placement walks the ring and skips nodes in a rack or zone already used (Cassandra\'s `NetworkTopologyStrategy` does this per data centre).',
        'Quorum math then holds across failure domains: with RF = 3, one per zone, and W = R = 2, losing one zone still allows reads and writes.',
      ],
      insight: 'Replica placement is where consistent hashing meets failure domains. State the rack and zone rule, not just the replication factor.',
    },
    {
      title: 'What the ring cannot fix: hot keys',
      hook: 'Consistent hashing balances key counts; a single key at 100k RPS still lives on one node.',
      body: [
        'A celebrity profile or a viral item maps to one point, so adding nodes does nothing for it. Mitigate above the ring: replicate the hot key under suffixed names (key#1..key#8) and read a random copy, cache it in-process, or use bounded-load consistent hashing so requests overflow to the next node once one exceeds (1+ε) × average load (Google\'s 2016 algorithm, used by Vimeo for video caching and implemented in HAProxy).',
      ],
      insight: 'Always measure max/mean load per node under real traffic, not key counts. Even key distribution with skewed access is still a hot spot.',
    },
  ],
  evolution: [
    { scale: 'Few cache nodes, rare changes', design: 'Client library with Ketama-style ring, ~100–200 points per node; nodes added in maintenance windows.', trigger: 'Autoscaling or spot instances make membership change daily; misses spike on every change.' },
    { scale: 'Dynamic cache fleet', design: 'Membership from service discovery, all clients on the same ring version, warm-up before a new node takes full share.', trigger: 'Data must survive node loss: the cache becomes a store.' },
    { scale: 'Leaderless KV store', design: 'Dynamo-style ring, RF = 3 across zones, gossip membership, hinted handoff, read repair, throttled streaming.', trigger: 'Operators need explicit control of placement, big tenants and range scans.' },
    { scale: 'Large managed store', design: 'Fixed logical partitions plus a versioned directory in a consensus store; automatic split and move of hot partitions.', trigger: 'Hot keys dominate; add bounded-load routing or key replication for the top keys.' },
  ],
  failures: [
    { name: 'Hit-ratio collapse on resize', symptom: 'Adding one cache node sends DB load up many times; latency spikes for minutes.', detect: 'Hit ratio per node and fleet-wide around membership changes.', mitigate: 'Consistent hashing in every client, add nodes one at a time, pre-warm, keep DB headroom for the expected miss rate.' },
    { name: 'Ring disagreement between clients', symptom: 'Same key cached on two nodes with different values; writes not visible to some readers.', detect: 'Ring version reported by each client; duplicate keys found across nodes by sampling.', mitigate: 'Membership from one source of truth, versioned ring, fast propagation and refusal of stale-version writes for stores.' },
    { name: 'Uneven node load', symptom: 'One node at 2× the mean traffic or disk while the fleet looks under-utilised.', detect: 'Max/mean ratio of load and storage per node.', mitigate: 'More vnodes or better token allocation, weights by capacity, bounded-load routing.' },
    { name: 'Correlated replica loss', symptom: 'A rack or zone failure makes some key ranges completely unavailable despite RF = 3.', detect: 'Placement audit: ranges with more than one replica in the same failure domain.', mitigate: 'Topology-aware replica placement (one replica per zone).' },
    { name: 'Streaming storm on node join', symptom: 'Foreground p99 rises across many nodes while a new node bootstraps.', detect: 'Streaming throughput and compaction backlog per node alongside p99.', mitigate: 'Throttle streaming, join one node at a time, schedule large expansions off-peak.' },
  ],
  numbers: [
    { label: 'Keys moved when going from N to N+1 nodes', value: '≈ 1/(N+1)', note: 'modulo moves ≈ N/(N+1)' },
    { label: 'Ketama points per server', value: '160' },
    { label: 'Load spread with V vnodes per node', value: '≈ 1/√V', note: '~10% at 100, ~6% at 256' },
    { label: 'Cassandra default tokens per node', value: '256 → 16 in 4.0' },
    { label: 'Redis Cluster hash slots', value: '16,384', note: 'fixed partitions plus a slot map, not a ring' },
    { label: 'Maglev lookup table size in the paper', value: '65,537 entries', note: 'a prime, much larger than backend count' },
    { label: 'Typical replication factor', value: '3, one per zone' },
  ],
  capacity: {
    question: 'A 20-node cache fleet serves 1M reads/s at a 95% hit ratio; the DB can take 120k reads/s. You add 2 nodes. Compare modulo hashing and a ring.',
    steps: [
      'Steady state: 5% misses = 50k DB reads/s, well within 120k.',
      'Modulo 20 → 22: a key stays only if hash % 20 = hash % 22, which holds for 20 of every 220 hash values (≈ 9%). ~91% of keys move, so the hit ratio briefly approaches ~9%: up to ~900k DB reads/s, 7.5× its capacity.',
      'Ring: ~2/22 ≈ 9% of keys move. Extra misses ≈ 9% × 1M = 90k plus the steady 50k: 140k reads/s at the peak of the refill, which exceeds the DB\'s 120k, so add one node at a time.',
      'One node at a time: ~1/21 ≈ 5% of keys move, so ~48k extra misses: ~98k DB reads/s, within capacity, refilling in seconds to minutes.',
    ],
    answer: 'Modulo hashing turns a routine resize into a DB outage. A ring makes it survivable, but only if the expected miss burst (moved fraction × read rate) fits the DB headroom, which is why you add nodes one at a time and pre-warm.',
  },
  pitfalls: [
    { trap: '"Consistent hashing balances load."', better: 'It balances key ranges, roughly, given enough vnodes. Access skew still needs hot-key handling and bounded-load routing.' },
    { trap: 'Describing the ring with one point per node.', better: 'Use vnodes or a better algorithm, quantify the imbalance, and use weights for heterogeneous nodes.' },
    { trap: 'Treating adding a node as instant.', better: 'For stores, describe staged join: stream, catch up, flip ownership, throttle, and how routers learn the new ring version.' },
    { trap: 'Using a ring where operators need placement control.', better: 'Fixed logical partitions plus a directory for systems that need tenant isolation, range scans or manual moves.' },
  ],
  interview: [
    {
      q: 'Why not just use hash(key) % N for a cache cluster?',
      a: 'Because changing N remaps almost every key: going from 10 to 11 nodes moves about 91% of keys, so the hit ratio collapses and the database receives most of the read load at once. A consistent-hash ring moves only about 1/11. Modulo is fine only when N is fixed for the system\'s lifetime, for example hashing into a fixed number of logical partitions that are then mapped to nodes.',
      followUps: ['How would you compute the fraction that moves?', 'Is hashing into fixed partitions a form of consistent hashing?'],
      seniorSignal: 'Quantifies the movement and recognises fixed partitions plus a map as an equally valid answer.',
    },
    {
      q: 'Design replica placement for a Dynamo-style store across three zones.',
      a: 'RF = 3 with a topology-aware preference list: walk the ring from the key\'s token and choose the first node in each zone not already used, so every key has one replica per zone. Writes and reads use quorum (W = 2, R = 2), so the system survives a full zone loss. During failures, hinted handoff stores writes for the unavailable replica on another node in the same zone where possible, and read repair and anti-entropy fix divergence afterwards.',
      followUps: ['What happens with RF = 3 and only two zones?', 'Why can sloppy quorums return stale reads?'],
      seniorSignal: 'Ties ring walking to failure domains and quorum arithmetic.',
    },
    {
      q: 'One cache node is at 100% CPU after a celebrity post. More nodes did not help. Why, and what now?',
      a: 'The ring places each key on one node; one very hot key cannot be spread by adding nodes. Short term, cache that key in-process in the application with a short TTL, or replicate it under several suffixed keys and read a random copy. Longer term, add hot-key detection and bounded-load routing so a node above (1+ε) × mean overflows to its successor.',
      followUps: ['How do you invalidate the replicated copies?', 'What value of ε would you pick?'],
      seniorSignal: 'Separates key distribution from access skew and layers mitigations above the ring.',
    },
    {
      q: 'Ring, jump hash or rendezvous hashing: how do you choose?',
      a: 'Jump hash needs no memory and balances almost perfectly, but buckets are numbered and you can only add or remove at the end, so it fits numbered shards rather than arbitrary nodes. Rendezvous hashing scores every node per key, simple and naturally weighted, but O(N) per lookup, fine for tens of nodes. A ring with vnodes handles arbitrary removals at O(log V) lookup and is the default for churning caches and leaderless stores. For L4 balancers, Maglev gives O(1) lookups with near-perfect balance.',
      followUps: ['Which would you use for a 5,000-backend L4 balancer?', 'How do weights work in each?'],
      seniorSignal: 'Chooses by operational constraint (removal pattern, N, lookup cost) rather than familiarity.',
    },
    {
      q: 'How do clients agree on ring membership?',
      a: 'For caches, clients take membership from service discovery and tolerate brief disagreement, which costs only misses. For stores, membership must be versioned: either gossip with eventual agreement plus mechanisms that tolerate disagreement (hinted handoff, read repair), or a ring stored in a consensus system that routers watch, with nodes rejecting requests for ranges they no longer own. Joins are staged so old owners keep serving until the new owner has caught up.',
      followUps: ['What happens if a client routes with an old ring version?', 'How fast does gossip converge?'],
      seniorSignal: 'Recognises that the ring itself is replicated state with a consistency model.',
    },
  ],
  takeaways: [
    'Consistent hashing makes membership changes **local**: ~1/N of keys move instead of nearly all.',
    'Use **vnodes or a better algorithm** for balance; imbalance falls roughly as 1/√V.',
    'Vnodes give **weights** for heterogeneous nodes, but too many hurt streaming and multi-failure availability.',
    'Replica placement must be **topology-aware**: one replica per zone.',
    'The ring balances keys, not traffic: handle **hot keys** above it.',
    'For stores, **joins are a protocol**: stream, catch up, flip, throttle.',
    'Fixed logical partitions plus a directory is often the better choice when operators need control.',
  ],
};

export default d;
