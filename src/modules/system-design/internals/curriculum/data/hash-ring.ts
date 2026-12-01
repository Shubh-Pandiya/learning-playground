import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'hash-ring',
  covers: ['mod-hash'],
  eli5: {
    analogy: 'Seats around a round table',
    story: [
      'A library has 10 shelves. The old rule says: take the book number, divide by 10, and use the remainder as the shelf. It is quick, but buying an 11th shelf changes almost every remainder, so nearly every book has to move.',
      'The new rule puts the shelves at seats around a **round table**. Each book also gets a seat number, and it walks clockwise to the first shelf it meets. A new shelf takes a seat, and only the books just before that seat move to it.',
      'One seat per shelf leaves big gaps, so one shelf gets far more books than another. The fix is to give each shelf **many small seats** spread around the table, so every shelf gets a fair share and a broken shelf’s books spread over many neighbours.',
      'Other rules do the same job in other ways. Every shelf can bid for each book, and the top bid wins. Or you print a big seating chart once and look up the answer. This page compares them and shows when each one fits.',
    ],
    mapping: [
      { everyday: 'Book number divided by the shelf count', technical: '**hash(key) mod N**: simple and even, but changing N remaps about N/(N+1) of keys.' },
      {
        everyday: 'Seats around the round table',
        technical: 'The **hash ring**: a circular 64-bit (or 32-bit) hash space; a key belongs to the first node token clockwise.',
      },
      {
        everyday: 'Many small seats for one shelf',
        technical: '**Virtual nodes (tokens)**: each server owns many points on the ring, for balance and spread on failure.',
      },
      { everyday: 'Bigger shelves get more seats', technical: '**Weights**: token count (or table share) proportional to capacity.' },
      {
        everyday: 'The next two shelves keep a copy',
        technical: '**Replica walk**: the next N distinct nodes (ideally distinct racks or zones) clockwise hold copies.',
      },
      { everyday: 'A printed seating chart', technical: 'A **lookup table** such as Maglev’s, built from the member list and read with one array access.' },
    ],
    terms: [
      { term: 'Token', means: 'One point on the ring owned by a node. A node with 160 tokens owns 160 small arcs.' },
      { term: 'Arc (range)', means: 'The part of the ring between a token and the previous token. Keys that hash into it belong to that token’s node.' },
      { term: 'Remap fraction', means: 'The share of keys whose owner changes after a membership change. The ideal for adding 1 node to N is 1/(N+1).' },
      {
        term: 'Peak-to-average load',
        means: 'Busiest node’s load divided by the mean load. 1.0 is perfect; 1.2 means the hottest node does 20% more than average.',
      },
      { term: 'Preference list', means: 'The ordered nodes that hold a key’s replicas, found by walking the ring and skipping duplicates.' },
      {
        term: 'Membership view',
        means: 'The node list (and weights) a client used to build its ring. Two clients with different views route the same key differently.',
      },
      {
        term: 'Hash function',
        means: 'A fast, well-mixed, non-cryptographic function (Murmur3, xxHash, MD5 in ketama). All clients must use the same one with the same input bytes.',
      },
    ],
  },
  internals: {
    lifecycle: {
      title: 'From key to node on a ring with virtual nodes',
      alt: 'The client hashes the key to a 64-bit position, binary-searches the sorted token array for the first token at or after that position, wraps to index zero at the end, and maps that token to its owning node. Replicas come from continuing the walk and skipping nodes already chosen.',
      art: `
 key "user:42"
   | 1 h = murmur3("user:42") -> 0x7A31...
   v
 sorted tokens: [0x05.. A][0x2F.. C][0x6B.. B]
                [0x7F.. A][0xC2.. D][0xE9.. C]
   | 2 binary search: first token >= h
   |   -> 0x7F.. owned by A   (wrap to 0 at end)
   v
 3 primary = A
 4 replicas: keep walking, skip A again
   -> D, then C        (3 distinct nodes)
 ----------------------------------------
 cost: 1 hash + log2(tokens) compares
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A ring is a **sorted array of (token, node)** pairs, searched with binary search. Maglev replaces it with a fixed **lookup table** (Envoy uses 65537 slots); jump hash keeps no table at all, only the bucket count; rendezvous keeps only the node list.',
      },
      {
        layer: 'Memory',
        detail:
          'Memory grows with nodes x tokens. 100 nodes x 256 tokens is 25,600 entries, roughly 400 KB with 16-byte entries: tiny for a server, noticeable for a client in every process or for an L4 balancer that builds many rings. Envoy caps its ring at 8M entries.',
      },
      {
        layer: 'CPU',
        detail:
          'Lookup cost: one hash plus a binary search for a ring; one hash plus an array read for Maglev; about ln(n) cheap loop steps for jump hash; n hashes for rendezvous. **Rebuild cost** on every membership change matters too: sorting millions of tokens on each endpoint update shows up as CPU spikes.',
      },
      {
        layer: 'Control plane',
        detail:
          'The ring is only as consistent as the **membership list** that built it. That list comes from gossip (Cassandra, Dynamo), a config server, service discovery (Envoy EDS) or a static file (twemproxy). Version it, and make every client build the ring from the same sorted input.',
      },
      {
        layer: 'Network',
        detail:
          'A remap is not free: for a cache it costs misses and origin load; for a database it costs **streaming** the moved ranges to the new owner over the network before that owner can serve them.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Placement functions: key in, node out',
      intro:
        'Each function answers “which node owns this key?” from the member list alone. They differ in how many keys move when members change, how even the load is, how much state they keep and how fast a lookup is. The lab measures all seven on the same 30,000 keys.',
      strategies: [
        {
          name: 'Modulo N placement (hash mod N)',
          plain: 'Hash the key and take the remainder after dividing by the node count. Even and fast, but almost every key moves when N changes.',
          how: [
            'node = nodes[hash(key) mod N]. The node list must be in the same order everywhere.',
            'Adding one node to N changes the answer for about N/(N+1) of keys: 91% when going from 10 to 11 in the lab.',
            'Removing a failed node is just as bad: every index after it shifts, so most keys move even though only 1/N lived on the dead node.',
            'It stays fine when N never changes at runtime, or when N is a fixed count of **logical partitions** (Kafka partitions, 16384 Redis slots) that are later assigned to machines.',
          ],
          diagram: {
            title: 'Mod N: going from 3 to 4 nodes',
            alt: 'Eight keys with hashes 0 to 7 are placed with mod 3 and then mod 4. Only keys 0, 1 and 2 keep their node; keys 3 to 7 all move, showing that most keys change owner when N changes.',
            art: `
 hash:   0   1   2   3   4   5   6   7
 mod 3:  A   B   C   A   B   C   A   B
 mod 4:  A   B   C   D   A   B   C   D
 same?   y   y   y   n   n   n   n   n
 ------------------------------------------
 3 of 8 stay; at N=10 -> 11 about 91% move
 every move = a cache miss or a data copy
`,
          },
          pros: [
            'One hash and one division; no state beyond the node list.',
            'Very even when the hash is good (max/avg 1.04 in the lab).',
            'Easy to explain and implement identically in every language.',
          ],
          cons: [
            'Changing N remaps about N/(N+1) of keys, causing a miss storm or mass data movement.',
            'A failed node cannot be skipped without reshuffling everyone else.',
            'Signed integer hashes in some languages give negative remainders unless you mask them.',
          ],
          useCases: [
            'A fixed number of logical partitions (Kafka partition = hash(key) mod partitions).',
            'Hash slots that are assigned to nodes separately (Redis Cluster CRC16 mod 16384).',
            'Small, fixed pools where a full remap on change is acceptable.',
          ],
          avoidWhen:
            'Avoid mapping keys straight to a changing set of cache servers or database nodes; use a fixed logical-partition count or one of the consistent schemes below.',
        },
        {
          name: 'Consistent hash ring, one token per node',
          plain: 'Put each node at one hashed point on a circle. A key walks clockwise to the first node. Adding a node only takes keys from one neighbour.',
          how: [
            'Hash each node name to a position on a 0..2^64 circle; hash each key the same way.',
            'Owner = first node position at or after the key’s position, wrapping round at the top.',
            'Adding node X moves only the keys between X’s predecessor and X; removing X gives all its keys to its one successor.',
            'The weakness is luck: with one random point per node the arcs differ widely in length, so load is uneven (max/avg 2.58 for 10 nodes in the lab).',
          ],
          diagram: {
            title: 'One token per node: uneven arcs',
            alt: 'Four nodes sit at random points on a ring. Node A owns a long arc and node B a short one, so A gets many more keys. When C fails, its whole arc passes to its clockwise successor D alone.',
            art: `
             A (owns a long arc)
          .-'''''-.
        D           B   <- short arc
       |             |
        '.         .'
          '-.....-'
             C
 key walks clockwise to the next node
 C fails -> all of C's keys go to D only
 arcs are random: max/avg 2.58 at n=10
`,
          },
          pros: [
            'Only about 1/N of keys move on a membership change (on average).',
            'Tiny state: one sorted entry per node.',
            'Simple to reason about and draw in an interview.',
          ],
          cons: [
            'Load is very uneven with few nodes.',
            'A failed node’s entire load lands on one successor, which can then overload too.',
            'A new node takes load from only one neighbour, so it cannot relieve the hottest node unless it lands next to it.',
          ],
          useCases: [
            'Teaching the idea before adding virtual nodes.',
            'Systems that assign tokens by hand at evenly spaced positions (early Cassandra with initial_token).',
          ],
          avoidWhen: 'Avoid random single tokens in production; add virtual nodes, place tokens deliberately, or switch to rendezvous, jump or Maglev.',
        },
        {
          name: 'Virtual node ring (ketama, Cassandra vnodes)',
          plain: 'Give every server many points on the ring. Arcs average out, so load is fair and a dead server’s keys spread over many neighbours.',
          how: [
            'Hash "server-0", "server-1", ... "server-159" to get, say, 160 tokens per server; sort all tokens into one array.',
            'Lookup is unchanged: binary-search the first token at or after hash(key). libketama hashes each server to 100 to 200 points on its 2^32 “continuum”.',
            'With 160 tokens per node the lab shows max/avg 1.20, and a dead node’s keys go to 9 different heirs instead of 1.',
            'Cassandra calls them vnodes (`num_tokens`, default 16 in current docs) and pairs a low count with a deterministic token allocator instead of a high random count.',
          ],
          diagram: {
            title: 'Many tokens per server',
            alt: 'Three servers A, B and C each own several interleaved tokens on the ring, so arcs are short and mixed. When B fails, its small arcs are inherited by whichever of A and C comes next, spreading the load.',
            art: `
 ring positions (sorted):
 A1 B1 C1 A2 C2 B2 A3 B3 C3 A4 B4 C4 ...
 |--|--|--|--|--|--|--|--|--|--|--|--
 each arc is small; owners interleave

 B fails: B1 -> C1, B2 -> A3, B3 -> C3,
          B4 -> C4 ...  spread across A, C
 tokens: nodes x vnodes (10 x 160 = 1600)
`,
          },
          pros: [
            'Much better balance than one token per node.',
            'Failure and join load spreads over many peers.',
            'Weights are easy: more tokens for bigger machines.',
            'The default in many memcached clients, Envoy ring_hash, nginx `hash ... consistent` and HAProxy `hash-type consistent`.',
          ],
          cons: [
            'Balance improves slowly with token count (roughly 1/sqrt(tokens)), so still about 20% hot at 160 per node in the lab.',
            'More tokens mean more memory, slower rebuilds and, in databases, more ranges to repair and stream.',
            'In replicated stores, many random tokens couple many nodes together, raising the chance that a double failure loses some range.',
          ],
          useCases: [
            'Client-side memcached sharding (ketama).',
            'L7 proxies with session or cache affinity (Envoy ring_hash).',
            'Dynamo-style databases (Amazon Dynamo’s virtual nodes, Cassandra vnodes).',
          ],
          avoidWhen: 'Avoid very high token counts in replicated databases; prefer fewer tokens with deterministic allocation, or fixed partitions.',
        },
        {
          name: 'Rendezvous hashing (highest random weight)',
          plain: 'Every node scores the key; the node with the highest score wins. No ring at all, and removing a node only moves that node’s keys.',
          how: [
            'score(node, key) = hash(node + key). Owner = node with the highest score. Top-k scores give k replicas.',
            'When a node leaves, only keys where it was the winner move, each to its own second-best node, so the load spreads evenly over all survivors.',
            'Weighted variant: score = -w / ln(u) with u = hash mapped to (0,1), so a node with twice the weight wins about twice as often.',
            'Cost is n hashes per lookup. For large n, group nodes into a skeleton tree or cache results.',
          ],
          diagram: {
            title: 'Highest score wins',
            alt: 'For key k, four nodes compute a score from hash of node and key. Node C has the highest score so it owns k. If C leaves, the next highest, A, takes k, while other keys are untouched.',
            art: `
 key k:  score = hash(node + k)
   A: 0.61   B: 0.12   C: 0.93   D: 0.40
                         ^ winner = C
 replicas (top 2): C, A

 C leaves -> k goes to A (its runner-up)
 keys that C did not win: no change
 lab: 9.3% moved on 10 -> 11, max/avg 1.03
`,
          },
          pros: [
            'Minimal movement and very even load without virtual nodes.',
            'No shared data structure to build or keep in sync, only the node list.',
            'Top-k gives replica sets naturally; weights are a formula change.',
          ],
          cons: [
            'O(n) hashes per lookup; slow for thousands of nodes on a hot path.',
            'Every client must use the same hash and the same node identifiers.',
            'Less widely built into off-the-shelf proxies than ring hash.',
          ],
          useCases: [
            'Choosing a cache or storage node from tens of members.',
            'Picking k replica locations without a ring.',
            'Sticky routing where the node list is small and changes often.',
          ],
          avoidWhen: 'Avoid on a per-packet or per-request hot path with thousands of nodes unless you add a hierarchy or caching.',
        },
        {
          name: 'Jump consistent hash',
          plain:
            'A few lines of arithmetic that map a key to a bucket number 0..n-1 with no memory and near-perfect balance, but buckets can only be added or removed at the end.',
          how: [
            'Loop: b = j; advance a 64-bit LCG seeded by the key; j = floor((b+1) x 2^31 / ((key >> 33) + 1)); stop when j >= n; answer b.',
            'Growing from n to n+1 moves exactly the keys that jump to the new last bucket, about 1/(n+1) of them (9.1% in the lab).',
            'Expected loop steps grow with ln(n), so it is fast even for millions of buckets.',
            'The paper notes the main limitation: buckets must be numbered sequentially, which fits data storage shards better than web caches with arbitrary failures.',
          ],
          diagram: {
            title: 'Buckets are numbered, not named',
            alt: 'Jump hash maps a key to bucket numbers 0 to 4. Adding bucket 5 moves only the keys that now jump to 5. Removing bucket 2 in the middle is not supported directly, so a name-to-bucket mapping or replica bucket is needed.',
            art: `
 jump(key, n) -> 0 .. n-1   (no table)
 buckets: [0][1][2][3][4]
 grow to n=6: some keys jump to [5],
              nobody else moves
 node 2 dies?  cannot remove the middle
   -> keep bucket 2, point it at a
      replacement machine or replica
 lab: 9.1% moved, max/avg 1.03, 0 state
`,
          },
          pros: [
            'No memory beyond n, and no rebuild on change.',
            'Balance and movement close to ideal.',
            'Fast and simple to port identically across languages.',
          ],
          cons: [
            'Only supports adding or removing the highest-numbered bucket.',
            'No built-in weights.',
            'You still need a separate map from bucket number to a live machine.',
          ],
          useCases: ['Sharding data across numbered shards that each have their own replicas.', 'Fixed-size storage pools that grow at the end.'],
          avoidWhen:
            'Avoid when arbitrary members fail and must be dropped from the middle, as in a pool of cache servers, unless a bucket-to-machine map absorbs failures.',
        },
        {
          name: 'Maglev lookup table',
          plain: 'Build a big fixed-size table where each node fills slots in its own pseudo-random order. A lookup is one hash and one array read.',
          how: [
            'Pick a prime table size M (Envoy uses 65537; the lab uses 5003). Each node gets an offset and skip from two hashes, giving its own permutation of slots.',
            'Nodes take turns claiming their next free preferred slot until the table is full, so each node owns almost exactly M/n slots.',
            'Lookup: table[hash(key) mod M]. Rebuild the table when membership changes.',
            'Movement is close to minimal but not exact: the lab moves 10.0% when the ideal is 9.1%.',
          ],
          diagram: {
            title: 'Turn-taking fill of a prime-sized table',
            alt: 'Three backends each have a preference list of slot numbers. They take turns claiming their next free slot until all seven slots are filled. A key is hashed modulo seven and the slot gives the backend.',
            art: `
 M = 7 slots, 3 backends, own permutations
 A prefers: 3 0 4 1 5 2 6
 B prefers: 0 2 4 6 1 3 5
 C prefers: 3 4 5 6 0 1 2
 round 1: A->3  B->0  C->4 (3 taken)
 round 2: A->1  B->2  C->5
 round 3: A->6  (full)
 table: [B A B A C C A]
 lookup: table[hash(key) mod 7]
`,
          },
          pros: [
            'Very even: each backend gets within about one slot of M/n (max/avg 1.02 in the lab).',
            'Constant-time lookup; Envoy reports faster build and selection than its ring hash at large ring sizes.',
            'Weights supported by letting heavier backends take more turns.',
          ],
          cons: [
            'Slightly more disruption than a ring on change.',
            'Memory is M entries per table regardless of node count.',
            'Table size must be prime and much larger than the backend count.',
          ],
          useCases: ['L4 load balancers spreading connections over backends (Google Maglev).', 'Envoy `MAGLEV` policy for header or cookie affinity.'],
          avoidWhen:
            'Avoid when you need strictly minimal movement for a stateful store; pair it with connection tracking if in-flight connections must stay put.',
        },
        {
          name: 'Multi-probe consistent hashing',
          plain:
            'Keep one token per node, but hash each key several times and pick the probe that lands closest to a node. Balance improves without virtual nodes.',
          how: [
            'Hash the key k times (k probes). For each probe, find the next node token clockwise and the distance to it.',
            'Owner = node with the smallest distance over all probes.',
            'The paper reports a peak-to-average load of 1 + epsilon with 1 + 1/epsilon probes; 21 probes target about 1.05.',
            'Memory stays at one token per node; the cost moves to lookups (k hashes and k searches).',
          ],
          diagram: {
            title: 'Several probes, nearest node wins',
            alt: 'A key is hashed three times. Each probe walks clockwise to the next node, with distances 40, 7 and 25. The probe with distance 7 wins, so its node B owns the key.',
            art: `
 ring with 1 token per node: A  B  C  D
 key k hashed 3 times:
   probe 1 ---40---> A
   probe 2 --7-> B          <- closest
   probe 3 ----25----> D
 owner = B
 lab, 21 probes: max/avg 1.06,
   moved 8.1% on 10 -> 11, state 10 tokens
`,
          },
          pros: [
            'Good balance with tiny state.',
            'Membership changes keep the ring property: few keys move.',
            'Probe count is a single tuning knob for balance vs CPU.',
          ],
          cons: [
            'Many hashes per lookup, more CPU than a vnode ring.',
            'Less common in off-the-shelf tools, so you often implement it yourself.',
            'Replica selection by walking is less natural than on a vnode ring.',
          ],
          useCases: ['Memory-tight clients that must hold rings for many pools.', 'Cases where rebuilding big vnode rings on every change is too costly.'],
          avoidWhen: 'Avoid when lookup CPU dominates, such as per-packet decisions; Maglev or jump fits better there.',
        },
      ],
    },
    {
      name: 'Load and weights: making the split fair',
      intro:
        'Hashing spreads keys, not work. Machines differ in size, rings have lucky and unlucky arcs, and a few keys get most of the traffic. These techniques shape the load on top of any placement function.',
      strategies: [
        {
          name: 'Weighted tokens (capacity-proportional share)',
          plain: 'Give a bigger machine more tokens, more table slots or a bigger rendezvous weight, so it gets a proportionally bigger share of keys.',
          how: [
            'Ring: tokens per node = base x weight (100 for a small box, 200 for one twice as big). Envoy ring_hash and ketama scale entries by weight.',
            'Maglev: heavier backends take more turns while filling the table. Rendezvous: use the weighted score formula.',
            'Change weights in small steps: each change moves keys, just like adding or removing tokens.',
            'Weight by the bottleneck resource (memory for a cache, IOPS or disk for a store), not by CPU count alone.',
          ],
          diagram: {
            title: 'Double the tokens, double the share',
            alt: 'Node A is a small machine with 100 tokens, B is a large machine with 200 tokens, C is small with 100 tokens. Out of 400 tokens, B holds half, so it receives about half of the keys.',
            art: `
 node   size    tokens   expected share
 A      small     100       25%
 B      large     200       50%
 C      small     100       25%
 -------------------------------------
 total            400      100%
 raise A to 150: only keys on A's 50
 new tokens move (about 11% of keys)
`,
          },
          pros: [
            'Lets mixed hardware live in one pool.',
            'A gentle way to drain or warm a node: lower or raise its weight step by step.',
            'Supported by most ring and Maglev implementations.',
          ],
          cons: [
            'Every weight change is a membership change for some keys.',
            'Wrong weights quietly overload the bigger machines.',
            'Does nothing for a single hot key.',
          ],
          useCases: ['Mixed instance sizes in one cache or storage cluster.', 'Gradual drain before decommission.'],
          avoidWhen: 'Avoid weights as a fix for hot keys or skewed traffic; they only shape the key share, not per-key request rates.',
        },
        {
          name: 'Consistent hashing with bounded loads',
          plain: 'Cap every node at c times the average load. If a key’s node is full, it moves clockwise to the next node that has room.',
          how: [
            'Pick a balance factor c > 1 (1.25 means no node takes more than 25% above average). Capacity = ceil(c x total load / n).',
            'Look up the key as usual. If that node is at capacity, continue along the ring until a node with spare room is found.',
            'For requests, load means in-flight requests, so placement adapts as load changes; HAProxy `hash-balance-factor` and Envoy `hash_balance_factor` both take a percentage (125 or 150).',
            'The lab caps a badly balanced 1-token ring from max/avg 2.58 to 1.25, but 27.1% of keys land past their first node, so affinity drops.',
          ],
          diagram: {
            title: 'Full node passes keys clockwise',
            alt: 'Capacity is 1.25 times the average. Node A is full, so a new key that hashes to A goes on to B. B is also full, so it goes on to C, which has room and accepts it.',
            art: `
 capacity = ceil(1.25 x avg)
 key k hashes to A
   A [##########] full  -> skip
   B [##########] full  -> skip
   C [######    ] room  -> take k
 ----------------------------------
 lower c -> flatter load, less affinity
 lab: c=1.25 max/avg 1.25, 27% spilled
      c=1.10 max/avg 1.10, 34% spilled
`,
          },
          pros: [
            'Puts a hard ceiling on how hot any node gets.',
            'Keeps most of the affinity of consistent hashing.',
            'Google reported better uniformity in Cloud Pub/Sub; Vimeo used it in HAProxy for its load balancing.',
          ],
          cons: [
            'Placement depends on current load, so the same key can go to different nodes over time (more cache misses).',
            'A factor close to 1 spills many keys and can chain spills around the ring.',
            'Needs live load counts at the balancer; harder across many independent balancers.',
          ],
          useCases: [
            'Cache-affinity load balancing where a few keys get bursts (video segments, popular objects).',
            'Pub/sub or worker assignment that must cap per-node load.',
          ],
          avoidWhen: 'Avoid for durable data placement where a key must always map to the same replica set; the load-dependent answer would lose data.',
        },
        {
          name: 'Deterministic token allocation (Cassandra allocator)',
          plain: 'Instead of random tokens, a joining node picks tokens that split the most loaded ranges, so few tokens per node still give good balance.',
          how: [
            'Set `num_tokens` low (16 is the current Cassandra default) and set `allocate_tokens_for_local_replication_factor` (default 3) or `allocate_tokens_for_keyspace`.',
            'On bootstrap the allocator looks at current ownership, taking replication into account, and chooses tokens that even it out.',
            'Cassandra 2.x only had random allocation, which needed 256 tokens per node to stay balanced; the docs note this coupled many nodes together and raised unavailability risk.',
            'Fewer tokens also means fewer ranges to repair and stream.',
          ],
          diagram: {
            title: 'Split the fattest ranges on join',
            alt: 'An existing ring has ranges of different sizes. A new node E chooses its tokens in the middle of the two largest ranges instead of at random, so after the join all ranges are closer to equal.',
            art: `
 before: |--A--|----B-----|-C-|-----D----|
                  ^ big         ^ big
 random join: E lands anywhere (luck)
 allocator join: E splits the big ones
 after:  |--A--|-B--|-E-|-C-|--D--|-E-|
 result: balance with ~16 tokens/node
         instead of 256 random ones
`,
          },
          pros: [
            'Good balance with low token counts.',
            'Fewer ranges per node: faster repair, streaming and bootstrap.',
            'Lower coupling between nodes, so double failures touch fewer ranges.',
          ],
          cons: [
            'Balance depends on joining nodes one at a time in a sensible order.',
            'Product-specific settings; mixing allocation styles in one datacenter gets messy.',
            'Changing token counts on an existing cluster means rebuilding nodes.',
          ],
          useCases: ['New Cassandra clusters (4.x and later defaults).', 'Any self-managed ring where you control the join process.'],
          avoidWhen: 'Avoid changing `num_tokens` in place on running nodes; plan it when building a new datacenter or replacing nodes.',
        },
        {
          name: 'Hot-key replication across successors',
          plain: 'When one key is far hotter than the rest, serve it from the next few nodes on the ring too, and spread reads across them.',
          how: [
            'Detect hot keys from per-key request counts (sampling, top-k sketches) at the client or proxy.',
            'For a hot key, compute its preference list (primary plus the next k distinct nodes) and send each read to a random member of that list.',
            'Writes or invalidations must reach all k copies, so keep this to read-mostly keys or short TTLs.',
            'An alternative is key splitting: store `key#0` .. `key#k-1` so the copies hash to different nodes.',
          ],
          diagram: {
            title: 'One hot key, three servers',
            alt: 'A hot key normally owned by node B is also copied to the next two nodes, C and D. Clients pick one of the three at random for reads, cutting load on B to about a third. Writes go to all three.',
            art: `
 normal key:  read -> B only
 hot key h:   copies on B, C, D
   client reads: random(B, C, D)
     B ~33%   C ~33%   D ~33%
   writes / invalidate: B + C + D
 --------------------------------
 detection: per-key counters at client
`,
          },
          pros: [
            'Directly fixes the case weights and bounded loads cannot: one key hotter than one node.',
            'Uses the ring’s own successor list, so every client agrees on where the copies are.',
            'Can be switched on per key.',
          ],
          cons: [
            'Extra writes and staleness between copies.',
            'Needs hot-key detection, which adds per-request bookkeeping.',
            'Copies can drift if an invalidation reaches only some of them.',
          ],
          useCases: ['Celebrity profiles, flash-sale items, viral posts in a sharded cache.', 'Config or feature data read by every request.'],
          avoidWhen: 'Avoid for write-heavy keys; prefer splitting the value or aggregating writes (counters per shard summed on read).',
        },
      ],
    },
    {
      name: 'Replication and topology: where the copies go',
      intro:
        'A storage ring places more than the primary. Which nodes hold the copies decides whether a rack or zone outage loses data, and how evenly recovery work spreads.',
      strategies: [
        {
          name: 'Preference list of N distinct successors (Dynamo)',
          plain:
            'The key’s replicas are the first N different physical nodes found walking clockwise. With virtual nodes, you must skip tokens owned by a node already chosen.',
          how: [
            'Walk the ring from the key’s position; add each token’s owner if it is not already in the list; stop at N nodes.',
            'The Dynamo paper calls this the **preference list** and notes that with virtual nodes the first N positions may belong to fewer than N nodes, so it skips repeats.',
            'Any node can compute the list for any key, so any node can coordinate a read or write.',
            'The list is longer than N in practice, so that a healthy fallback node can take a write when one replica is down (sloppy quorum with hinted handoff).',
          ],
          diagram: {
            title: 'Walk clockwise, skip repeats',
            alt: 'A key lands before token A2. Walking clockwise the tokens are A2, A5, C1, B3. A5 is skipped because A is already chosen, giving the preference list A, C, B for N equals 3.',
            art: `
 key k -> walk clockwise from h(k)
   A2  -> take A
   A5  -> skip (A already in list)
   C1  -> take C
   B3  -> take B      N = 3, stop
 preference list: [A, C, B]
 fallback if C is down: next new node D
`,
          },
          pros: [
            'Deterministic: every node and client computes the same list.',
            'No central placement service on the data path.',
            'Natural fallback order for failed replicas.',
          ],
          cons: [
            'Ignores racks and zones: copies can land in one failure domain.',
            'Recovery traffic depends on token layout.',
            'Needs every node to share the same ring view.',
          ],
          useCases: ['Dynamo-style key-value stores.', 'Replicated caches that read from the first healthy successor.'],
          avoidWhen: 'Avoid the plain walk when nodes share racks or zones; use a topology-aware walk so copies span failure domains.',
        },
        {
          name: 'Rack- and zone-aware replica walk (NetworkTopologyStrategy)',
          plain: 'Walk the ring as before, but skip nodes in a rack or zone that already holds a copy, so each copy lands in a different failure domain.',
          how: [
            'Each node is labelled with datacenter and rack (Cassandra’s snitch). Replication factor is set per datacenter.',
            'While walking, skip a node if its rack already has a replica, until every rack is used; then fall back to any new node.',
            'In the lab, 12 nodes in 3 racks with a naive walk put 2+ replicas in one rack for 70.2% of keys; the rack-aware walk gives 0.0%.',
            'Keep racks equal in size and capacity: a small rack gets a copy of everything and fills first.',
          ],
          diagram: {
            title: 'One copy per rack',
            alt: 'Walking the ring from a key the next nodes are n1 in rack 1, n4 in rack 1, n2 in rack 2 and n6 in rack 3. The rack-aware walk takes n1, skips n4 because rack 1 is used, then takes n2 and n6.',
            art: `
 walk:  n1(r1) n4(r1) n2(r2) n6(r3)
 naive N=3:   n1, n4, n2  -> 2 in rack r1
 rack-aware:  n1, skip n4, n2, n6
              -> r1, r2, r3 (one each)
 ----------------------------------------
 lab: naive 70.2% keys share a rack
      rack-aware 0.0%
`,
          },
          pros: [
            'A whole rack or zone can fail without losing every copy of a key.',
            'Matches how clouds fail (zones, power, top-of-rack switches).',
            'Cassandra docs recommend NetworkTopologyStrategy for all production deployments.',
          ],
          cons: ['Unequal racks create uneven load.', 'Needs correct topology labels on every node.', 'Adding a rack shifts many replicas at once.'],
          useCases: ['Cassandra and similar stores across availability zones.', 'Any replicated ring in a cloud region with 3 zones.'],
          avoidWhen: 'Avoid when you have fewer failure domains than replicas and cannot add more; fix the topology first.',
        },
        {
          name: 'CRUSH hierarchical placement (Ceph)',
          plain:
            'Describe the cluster as a tree (root, rack, host, disk) with weights, and let a deterministic function pick, for example, one disk per host in different racks.',
          how: [
            'Objects map to **placement groups** by hash; each placement group maps to disks (OSDs) through the CRUSH function and the CRUSH map.',
            'Rules say how to descend the tree: choose N racks, then one host and one OSD under each.',
            'Clients compute locations themselves, so there is no lookup broker on the data path.',
            'Bucket algorithms matter: `straw2` fixed cases where changing one weight moved data that should not have moved.',
          ],
          diagram: {
            title: 'Descend the failure-domain tree',
            alt: 'An object hashes to placement group 7.1f. The CRUSH rule picks three different racks under the root, then one host and one disk inside each rack, producing three OSDs in three racks.',
            art: `
 object -> hash -> PG 7.1f
 CRUSH rule: 3 replicas, 1 per rack
             root
        /     |      \\
    rack1   rack2   rack3
      |       |       |
    host3   host7   host9
      |       |       |
    osd.12  osd.30  osd.41
 PG 7.1f -> [osd.12, osd.30, osd.41]
`,
          },
          pros: [
            'Expresses rich failure-domain rules and weights in one map.',
            'Clients compute placement, so it scales without a central directory.',
            'Adding capacity moves data roughly in proportion to weight.',
          ],
          cons: ['Many concepts to learn (rules, tunables, bucket types, PG counts).', 'Map edits can move a lot of data at once.', 'Mostly specific to Ceph.'],
          useCases: ['Ceph object, block and file storage.', 'Designing placement for any storage system with nested failure domains.'],
          avoidWhen: 'Avoid copying CRUSH’s full complexity for a simple cache tier; a zone-aware ring is usually enough.',
        },
        {
          name: 'Fixed partitions on the ring (Dynamo strategy 3)',
          plain: 'Cut the ring into Q equal partitions once, and move whole partitions between nodes. Placement and partitioning become separate decisions.',
          how: [
            'Choose Q much larger than the node count (for example 4096). Partition = the equal slice the key hashes into.',
            'Each node owns about Q/S partitions; adding a node steals whole partitions from others.',
            'The Dynamo paper evaluates this as strategy 3 and describes it as decoupling partitioning from placement.',
            'This is the same idea as Redis Cluster’s 16384 hash slots and Kafka partitions: modulo a fixed number, then a movable map.',
          ],
          diagram: {
            title: 'Equal slices, movable owners',
            alt: 'The ring is cut into eight equal partitions. Initially nodes A, B and C own them in turn. When D joins it takes two partitions, one from A and one from B, and no partition boundaries change.',
            art: `
 Q = 8 equal partitions (fixed forever)
 p0 p1 p2 p3 p4 p5 p6 p7
 A  B  C  A  B  C  A  B     before
 A  B  C  D  B  C  A  D     D joins
          ^           ^  whole partitions move
 key -> partition: hash mod Q (fixed)
 partition -> node: small, versioned map
`,
          },
          pros: [
            'Moves happen in whole, known units, easy to stream and track.',
            'Balance is exact up to one partition.',
            'The partition map is small and easy to version and gossip.',
          ],
          cons: [
            'Q must be chosen up front; too small limits growth, too large adds overhead.',
            'Needs a map, so clients must learn it (gossip, config server, redirects).',
            'Partitions are equal in key space, not in traffic.',
          ],
          useCases: [
            'Redis Cluster hash slots, Kafka partitions and other stores that move fixed partitions.',
            'Any system that needs predictable rebalancing.',
          ],
          avoidWhen: 'Avoid when you cannot pick a partition count that will last; range partitioning with splits may fit better.',
        },
      ],
    },
    {
      name: 'Membership and change: keeping every ring the same',
      intro:
        'A ring is a pure function of the member list, so the hard part in production is getting the same list to every client and moving data or traffic safely when the list changes.',
      strategies: [
        {
          name: 'Gossip-propagated ring (Cassandra, Dynamo)',
          plain: 'Nodes tell each other about members and their tokens every second, and each node builds the ring from what it has heard.',
          how: [
            'Each node periodically (Cassandra: every second) exchanges state with a few peers: endpoints, tokens, status (joining, normal, leaving), versioned with logical clocks.',
            'New nodes contact **seed** nodes to learn the cluster, then pick or receive tokens.',
            'Because state has versions, old gossip is ignored and the views converge, usually within seconds.',
            'Clients either learn the ring from nodes (token-aware drivers fetch system tables) or send to any node, which forwards.',
          ],
          diagram: {
            title: 'Rounds of gossip converge the view',
            alt: 'Node A learns that E joined with tokens. In the next round A tells B and C; then B tells D and C tells E. After a few rounds every node has the same versioned member and token list.',
            art: `
 round 0: A knows "E joined, tokens t1..t16, v7"
 round 1: A -> B, A -> C
 round 2: B -> D, C -> E, A -> D
 round 3: all nodes hold v7
 ---------------------------------------------
 each node: ring = build(sorted members v7)
 old versions (v6) are ignored on receipt
`,
          },
          pros: [
            'No single coordinator to fail.',
            'Scales to hundreds of nodes with small, steady traffic.',
            'Status (joining, leaving) travels with tokens, so nodes can route around changes.',
          ],
          cons: [
            'Views differ for a short window after each change.',
            'Bugs or partitions in gossip are hard to debug.',
            'Clients outside the cluster still need a way to learn the ring.',
          ],
          useCases: ['Dynamo-style databases (Cassandra; the Dynamo paper uses gossip for membership).', 'Peer-to-peer caches without a central config.'],
          avoidWhen: 'Avoid gossip for a small, slowly changing pool where a versioned list from service discovery is simpler to reason about.',
        },
        {
          name: 'Versioned ring from a control plane (EDS, config server)',
          plain: 'One place owns the member list and pushes it with a version number; every client rebuilds its ring from that exact list.',
          how: [
            'The control plane (service discovery, Envoy EDS from an xDS server, a config repo for twemproxy) publishes members, weights and a version.',
            'Clients sort the list by a stable id and build the ring with the same hash function and token naming, so the same version always gives the same ring.',
            'Expose the ring version in metrics and logs, and alert if clients report more than one version for long.',
            'Rebuild off the hot path and swap the new ring in atomically.',
          ],
          diagram: {
            title: 'Same version, same ring',
            alt: 'A control plane publishes member list version 42 to three clients. Each client sorts members and builds the same ring. A metric shows every client on version 42; one client still on 41 would be flagged.',
            art: `
 [control plane] members v42: A, B, C, D
      | push       | push       | push
      v            v            v
 [client 1]    [client 2]    [client 3]
  sort, build   sort, build   sort, build
  ring v42      ring v42      ring v41 !
 metric: ring_version{client} -> alert on
 mixed versions lasting > 1 minute
`,
          },
          pros: [
            'One source of truth, easy to audit and roll back.',
            'Version numbers make disagreement visible.',
            'Fits L7 proxies and client libraries well.',
          ],
          cons: [
            'The control plane becomes a dependency; clients must keep the last good ring if it is down.',
            'Push fan-out to thousands of clients needs care.',
            'Clients on old versions route differently until they update.',
          ],
          useCases: ['Envoy ring_hash or Maglev clusters fed by EDS.', 'memcached or Redis pools behind twemproxy or client libraries with a shared config.'],
          avoidWhen: 'Avoid hand-edited per-host config files without a version; drift between hosts is then invisible.',
        },
        {
          name: 'Graceful join and leave (streaming and warm-up)',
          plain: 'A new node first copies its future data (or warms its cache) and only then starts serving; a leaving node hands off before it stops.',
          how: [
            'Joining storage node: announce as joining, compute the ranges it will take (pending ranges), stream them from current owners, and receive writes for them during the stream.',
            'When streaming is complete, mark it normal; reads move to it and old owners clean up the data they no longer own.',
            'Cache tier: add the node with a low weight and raise it in steps, or use slow start, so the misses arrive gradually.',
            'Leaving: decommission streams data away first; never just stop a node and let the ring heal by itself for durable data.',
          ],
          diagram: {
            title: 'Join without a gap',
            alt: 'Node E joins. While it is in the joining state, writes for its future ranges go to both the old owner and E, and data streams from the old owner. Once streaming completes E becomes normal and serves reads.',
            art: `
 t0  E joining: pending ranges = r5, r9
 t1  writes(r5) -> old owner B  AND  E
     stream r5 data: B ======> E
 t2  stream done -> E normal
 t3  reads(r5) -> E ; B deletes r5 later
 ------------------------------------
 cache tier: weight 10% -> 50% -> 100%
`,
          },
          pros: [
            'No window where the new owner serves missing data.',
            'Gradual cache warm-up avoids a miss spike at the origin.',
            'Leaving nodes do not lose data.',
          ],
          cons: [
            'Joins take time: streaming terabytes can take hours.',
            'Double writes and streaming add load during the change.',
            'Joining many nodes at once complicates pending range calculations.',
          ],
          useCases: ['Cassandra bootstrap and decommission.', 'Adding cache servers behind a consistent-hash proxy.'],
          avoidWhen: 'Avoid adding several storage nodes at the same moment unless the product supports it; add them one at a time and let each finish.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Node identity change remaps its tokens',
      plain:
        'Tokens are derived from the node’s IP or hostname. A restart with a new IP gives it brand-new positions, so its keys move as if it were a new node.',
      symptom:
        'After a routine redeploy or pod reschedule, the cache hit rate drops by about 1/N per restarted node and origin load rises, though the node count never changed.',
      detect:
        'Compare the ring before and after a deploy (hash of the sorted token list); alert when keys moved without a membership change; watch hit rate per deploy.',
      prevent:
        'Hash a **stable logical id** (shard name, StatefulSet ordinal, node UUID) instead of the IP; keep the id across restarts; store tokens explicitly for databases.',
      fix: 'Switch the hash input to stable ids during a quiet period (that switch is itself a full remap), then roll the deploys again.',
      diagram: {
        title: 'Same node, new IP, new arcs',
        alt: 'Node B restarts and gets a new IP. Its tokens were hashes of the old IP, so it now sits at different positions on the ring and its old keys belong to other nodes, causing misses.',
        art: `
 before: tokens = hash("10.0.1.7-0..159")
 restart: B gets IP 10.0.4.2
 after:  tokens = hash("10.0.4.2-0..159")
   -> B's old arcs go to neighbours
   -> B gets new arcs (empty cache)
 fix: tokens = hash("cache-b-0..159")
`,
      },
    },
    {
      name: 'Replicas land in one failure domain',
      plain: 'The replica walk picks the next N nodes without looking at racks or zones, so some keys keep all their copies in one place.',
      symptom: 'A single rack or zone outage makes some keys completely unavailable, or loses their data, even though the replication factor is 3.',
      detect:
        'Audit placement: for a sample of keys or ranges, count distinct racks and zones per replica set; Cassandra `nodetool describering` or Ceph `ceph pg dump` show where copies live.',
      prevent: 'Use a topology-aware strategy (NetworkTopologyStrategy, CRUSH rules with a rack or zone failure domain) and keep racks equal in size.',
      fix: 'Correct topology labels, switch the strategy, then run repair or rebalancing so data moves to the new replicas before relying on it.',
    },
    {
      name: 'Middle bucket removed from a jump hash',
      plain: 'Someone used jump hash directly over a list of servers and deleted a failed server from the middle of the list.',
      symptom: 'Removing one of 10 servers moves far more than 10% of keys, because every server after it is renumbered.',
      detect: 'Measure moved keys per membership change in staging; any change above about 1/N for one removal points to renumbering.',
      prevent:
        'Keep bucket numbers stable and map bucket to machine in a separate table; on failure, point the bucket at a replica or replacement. Only add or remove the last bucket.',
      fix: 'Restore the original numbering, add a bucket-to-machine indirection, and replace the failed machine behind the same bucket number.',
    },
    {
      name: 'Table size or token count changed in place',
      plain: 'Changing the Maglev table size, the vnode count or the ring size is not a small tweak: it changes almost every position and remaps most keys.',
      symptom: 'A config change “to improve balance” causes a near-total cache miss storm or a large rebalancing, like a mod N resize.',
      detect:
        'Review config diffs for ring size, table size, token count or hash function; run a remap estimate in CI against a sample of keys before rollout.',
      prevent:
        'Treat these as migrations: roll out to a fresh pool or a canary, or move gradually by weight; change token counts only on new nodes or datacenters.',
      fix: 'Roll back the setting, let caches recover, then plan the change as a staged migration.',
    },
    {
      name: 'Over-tight load bound breaks affinity',
      plain: 'The bounded-load factor is set so close to 1 that many requests spill to the next node, so caches on each node keep missing.',
      symptom: 'Load per node looks flat, but hit rate falls and origin traffic rises; the same key is served by several nodes over a minute.',
      detect:
        'Track the share of requests not served by the first-choice node and per-node hit rate; in the lab, c=1.10 spills 34% of keys versus 27% at 1.25.',
      prevent: 'Start around 1.25 to 1.5 (Envoy and HAProxy take 125 to 150 as a percentage) and lower only while hit rate stays acceptable.',
      fix: 'Raise the factor; for single hot keys, use hot-key replication instead of tightening the bound for everyone.',
    },
    {
      name: 'Ring rebuild CPU spike on endpoint churn',
      plain: 'Each endpoint change rebuilds a very large ring or table, and with frequent pod churn the proxy spends its CPU sorting tokens.',
      symptom: 'Proxy CPU and latency spike during deploys or autoscaling; spikes line up with endpoint update events, not with traffic.',
      detect: 'Profile the proxy during churn; compare ring size gauges (Envoy `min_hashes_per_host`, `max_hashes_per_host`) with update rate.',
      prevent:
        'Set explicit `minimum_ring_size` and `maximum_ring_size`, prefer Maglev with a fixed table, batch or debounce endpoint updates, and limit ring size to what balance needs.',
      fix: 'Lower the ring size, slow the update rate (batching in the control plane), or move to an algorithm with cheaper rebuilds.',
    },
    {
      name: 'Reads hit the new owner before streaming finishes',
      plain: 'A new node is put on the ring and starts serving reads for its ranges before it has copied the data for them.',
      symptom: 'Right after a join, reads for some keys return not found or old values, then fix themselves after a while or after repair.',
      detect: 'Alert on not-found rates per node after joins; check that nodes report joining (not normal) until streaming finishes.',
      prevent:
        'Use the product’s bootstrap process (pending ranges, write to old and new owners) and never mark a node normal before streaming completes; read at a quorum that includes old owners during moves.',
      fix: 'Take the node out of the read path, stream or repair the ranges, then return it.',
    },
  ],
  matrix: {
    caption:
      'Placement functions and add-ons compared. Moved and max/avg figures are from the lab (10 nodes, 30,000 keys); real results vary with hash, key set and node count.',
    rows: [
      {
        strategy: 'Modulo N',
        latency: '1 hash',
        consistency: '~91% of keys move on 10 -> 11',
        complexity: 'Very low',
        cost: 'No state',
        bestFor: 'Fixed logical partition counts',
      },
      {
        strategy: 'Ring, 1 token per node',
        latency: '1 hash + binary search',
        consistency: 'Few keys move, very uneven (2.58)',
        complexity: 'Low',
        cost: '1 entry per node',
        bestFor: 'Teaching; hand-placed tokens',
      },
      {
        strategy: 'Virtual node ring',
        latency: '1 hash + binary search',
        consistency: '~1/N move, max/avg 1.20 at 160',
        complexity: 'Low',
        cost: 'Nodes x tokens entries',
        bestFor: 'Cache clients, proxies, Dynamo-style stores',
      },
      {
        strategy: 'Rendezvous (HRW)',
        latency: 'n hashes',
        consistency: 'Near-minimal move, 1.03',
        complexity: 'Low',
        cost: 'Node list only',
        bestFor: 'Tens of nodes, replica picking',
      },
      {
        strategy: 'Jump hash',
        latency: '~ln(n) loop steps',
        consistency: 'Minimal move, 1.03',
        complexity: 'Very low',
        cost: 'No state',
        bestFor: 'Numbered storage shards',
      },
      {
        strategy: 'Maglev table',
        latency: '1 hash + array read',
        consistency: 'Slightly above minimal (10.0%), 1.02',
        complexity: 'Medium',
        cost: 'M slots per table',
        bestFor: 'L4/L7 balancers',
      },
      {
        strategy: 'Multi-probe',
        latency: 'k hashes + k searches',
        consistency: 'Near-minimal move, 1.06 at 21',
        complexity: 'Medium',
        cost: '1 entry per node',
        bestFor: 'Memory-tight clients',
      },
      {
        strategy: 'Bounded loads add-on',
        latency: 'Extra walk when full',
        consistency: 'Load-dependent owner',
        complexity: 'Medium',
        cost: 'Live load counts',
        bestFor: 'Request affinity with bursts',
      },
      {
        strategy: 'Fixed partitions + map',
        latency: '1 hash + map read',
        consistency: 'Whole partitions move',
        complexity: 'Medium',
        cost: 'Small versioned map',
        bestFor: 'Databases needing planned moves',
      },
      {
        strategy: 'CRUSH',
        latency: 'Tree descent per PG',
        consistency: 'Moves ~ weight change',
        complexity: 'High',
        cost: 'CRUSH map',
        bestFor: 'Storage with nested failure domains',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A placement function keeps no data, so CAP belongs to the store or cache that uses it. The nearby trade-off is membership agreement: clients that build rings from different member lists route the same key to different nodes, which looks like inconsistency. Keep the member list in a strongly consistent or versioned source, and let the replicated store decide C versus A for its replicas.',
  },
  tools: [
    {
      name: 'Envoy (ring_hash, maglev)',
      type: 'Open source',
      pickWhen: 'You need L7 affinity by header, cookie or source IP with ring sizes, Maglev tables and `hash_balance_factor` in config, fed by EDS.',
      avoidWhen: 'You need durable data placement; Envoy balances requests, it does not move data.',
    },
    {
      name: 'HAProxy (hash-type consistent)',
      type: 'Open source',
      pickWhen: 'You want consistent hashing with bounded loads (`hash-balance-factor`) in a classic L7 proxy.',
      avoidWhen: 'Your backend list changes every few seconds from service discovery and you lack automation to update it.',
    },
    {
      name: 'NGINX (hash ... consistent)',
      type: 'Open source',
      pickWhen: 'You already use NGINX and want ketama-style affinity with one directive.',
      avoidWhen: 'You need bounded loads or weights tuned per request rate.',
    },
    {
      name: 'twemproxy',
      type: 'Open source',
      pickWhen: 'A lightweight proxy in front of memcached or Redis pools with ketama distribution and server ejection.',
      avoidWhen: 'You need Redis Cluster features or online resharding.',
    },
    {
      name: 'Ketama-compatible memcached clients',
      type: 'Library',
      pickWhen: 'Client-side sharding with no proxy hop, compatible across languages that implement the same continuum.',
      avoidWhen: 'Clients in different languages use different hash defaults that you cannot align.',
    },
    {
      name: 'groupcache (consistenthash package)',
      type: 'Library',
      pickWhen: 'A Go service needs a small peer-to-peer cache that picks the owner peer by consistent hash.',
      avoidWhen: 'You need expiry, updates or deletes of cached values.',
    },
    {
      name: 'Apache Cassandra',
      type: 'Open source',
      pickWhen: 'You want a ring-based database with vnodes, a token allocator and rack-aware replication built in.',
      avoidWhen: 'You need multi-row transactions or ad hoc queries across partitions.',
    },
    {
      name: 'Ceph (CRUSH)',
      type: 'Open source',
      pickWhen: 'Self-managed object, block or file storage with failure-domain-aware placement.',
      avoidWhen: 'A managed object store meets your needs; Ceph is a significant operational commitment.',
    },
  ],
  companies: [
    {
      company: 'Last.fm',
      what: 'Last.fm wrote libketama to replace modulo mapping in its memcached clients, which had wiped the entire cache when servers were added or removed. Each server is hashed to 100 to 200 points on a 0..2^32 continuum.',
      source: {
        title: 'libketama: consistent hashing library for memcached clients (Richard Jones, 2007)',
        url: 'https://www.metabrew.com/article/libketama-consistent-hashing-algo-memcached-clients',
      },
    },
    {
      company: 'Amazon',
      what: 'The Dynamo paper describes consistent hashing with virtual nodes for partitioning, a preference list of distinct nodes for replication, and an evaluation of token strategies that led to equal-sized partitions; the shopping cart was a motivating always-writable service.',
      source: { title: 'Amazon’s Dynamo (All Things Distributed, 2007)', url: 'https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html' },
    },
    {
      company: 'Vimeo and Google Cloud Pub/Sub',
      what: 'Google researchers report that bounded-load consistent hashing improved load uniformity in Cloud Pub/Sub, and that a Vimeo engineer implemented it in HAProxy for Vimeo’s load balancing project.',
      source: {
        title: 'Consistent Hashing with Bounded Loads (Google Research blog)',
        url: 'https://research.google/blog/consistent-hashing-with-bounded-loads/',
      },
    },
  ],
  lab: {
    title: 'Seven placement functions on the same 30,000 keys',
    goal: 'Measure, on one key set, how many keys move when a node is added, how even the load is, where a dead node’s keys go, what bounded loads cost in affinity, and how a rack-aware walk changes replica spread. A simplified model with one hash function, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About two seconds of CPU.'],
    file: {
      name: 'hash_ring_lab.py',
      code: `# Hash ring lab: compare placement algorithms on the same keys.
# Standard library only. Deterministic: no random module, only hashes.
import bisect
import hashlib
import math

KEYS = ['user:' + str(i) for i in range(30000)]
M64 = 2 ** 64


def h(s):
    return int.from_bytes(hashlib.blake2b(s.encode(), digest_size=8).digest(), 'big')


KH = {k: h(k) for k in KEYS}


def names(n):
    return ['node' + str(i) for i in range(n)]


class Ring:
    def __init__(self, nodes, vnodes):
        pts = []
        for nd in nodes:
            for v in range(vnodes):
                pts.append((h(nd + '-' + str(v)), nd))
        pts.sort()
        self.tokens = [p[0] for p in pts]
        self.owners = [p[1] for p in pts]

    def index(self, x):
        i = bisect.bisect_left(self.tokens, x)
        return 0 if i == len(self.tokens) else i

    def get(self, key):
        return self.owners[self.index(KH[key])]

    def walk(self, key):
        i = self.index(KH[key])
        n = len(self.tokens)
        for step in range(n):
            yield self.owners[(i + step) % n]


def modulo(nodes):
    return lambda k: nodes[KH[k] % len(nodes)]


def rendezvous(nodes):
    return lambda k: max(nodes, key=lambda nd: h(nd + '|' + k))


def jump_hash(key, n):
    b, j = -1, 0
    while j < n:
        b = j
        key = (key * 2862933555777941757 + 1) % M64
        j = int((b + 1) * (float(1 << 31) / float((key >> 33) + 1)))
    return b


def jump(nodes):
    return lambda k: nodes[jump_hash(KH[k], len(nodes))]


def maglev(nodes, m=5003):
    perm = [(h(nd + 'off') % m, h(nd + 'skip') % (m - 1) + 1) for nd in nodes]
    nxt = [0] * len(nodes)
    table = [None] * m
    filled = 0
    while True:
        for i, (off, skip) in enumerate(perm):
            c = (off + nxt[i] * skip) % m
            while table[c] is not None:
                nxt[i] += 1
                c = (off + nxt[i] * skip) % m
            table[c] = nodes[i]
            nxt[i] += 1
            filled += 1
            if filled == m:
                return lambda k: table[KH[k] % m]


def multi_probe(nodes, probes=21):
    r = Ring(nodes, 1)

    def pick(k):
        best, owner = M64, None
        for p in range(probes):
            x = h(k + '#' + str(p))
            i = r.index(x)
            d = (r.tokens[i] - x) % M64
            if d < best:
                best, owner = d, r.owners[i]
        return owner
    return pick


def ring1(nodes):
    return Ring(nodes, 1).get


def ring160(nodes):
    return Ring(nodes, 160).get


ALGOS = [
    ('modulo N', modulo),
    ('ring, 1 token/node', ring1),
    ('ring, 160 vnodes/node', ring160),
    ('rendezvous (HRW)', rendezvous),
    ('jump hash', jump),
    ('maglev M=5003', maglev),
    ('multi-probe, 21 probes', multi_probe),
]


def loads(f, nodes):
    c = {nd: 0 for nd in nodes}
    for k in KEYS:
        c[f(k)] += 1
    return c


print('1) Add an 11th node to 10: share of 30,000 keys that move (ideal 9.1%)')
print('2) Load on 10 nodes: max / average (1.00 is perfect)')
ten, eleven = names(10), names(11)
for label, make in ALGOS:
    f10, f11 = make(ten), make(eleven)
    moved = sum(1 for k in KEYS if f10(k) != f11(k))
    c = loads(f10, ten)
    print('%-24s moved %5.1f%%   max/avg %.2f' % (label, 100.0 * moved / len(KEYS), max(c.values()) / (len(KEYS) / 10.0)))

print('3) node3 dies: who inherits its keys, and the hottest survivor')
for label, v in (('1 token/node', 1), ('160 vnodes/node', 160)):
    before = Ring(ten, v)
    after = Ring([nd for nd in ten if nd != 'node3'], v)
    heirs = {}
    for k in KEYS:
        if before.get(k) == 'node3':
            a = after.get(k)
            heirs[a] = heirs.get(a, 0) + 1
    c = loads(after.get, [nd for nd in ten if nd != 'node3'])
    print('%-16s heirs %d   biggest heir takes %5.1f%% of them   hottest survivor %.2fx avg-before' % (
        label, len(heirs), 100.0 * max(heirs.values()) / sum(heirs.values()), max(c.values()) / (len(KEYS) / 10.0)))

print('4) Bounded loads on the 1-token ring, cap = ceil(c x average)')
r = Ring(ten, 1)
for cf in (None, 1.25, 1.10):
    cap = len(KEYS) if cf is None else math.ceil(cf * len(KEYS) / 10.0)
    c = {nd: 0 for nd in ten}
    spilled = 0
    for k in KEYS:
        for i, nd in enumerate(r.walk(k)):
            if c[nd] < cap:
                c[nd] += 1
                spilled += 1 if i > 0 else 0
                break
    name = 'no bound' if cf is None else 'c=%.2f' % cf
    print('%-9s max/avg %.2f   keys placed past their first node %5.1f%%' % (name, max(c.values()) / (len(KEYS) / 10.0), 100.0 * spilled / len(KEYS)))

print('5) 12 nodes in 3 racks, 3 replicas per key, 160 vnodes/node')
twelve = names(12)
rack = {nd: 'rack' + str(i % 3) for i, nd in enumerate(twelve)}
r = Ring(twelve, 160)
for label, aware in (('next 3 distinct nodes', False), ('rack-aware walk', True)):
    bad = 0
    for k in KEYS:
        picked, racks = [], set()
        for nd in r.walk(k):
            if nd in picked or (aware and rack[nd] in racks):
                continue
            picked.append(nd)
            racks.add(rack[nd])
            if len(picked) == 3:
                break
        bad += 1 if len(racks) < 3 else 0
    print('%-22s keys with 2+ replicas in one rack %5.1f%%' % (label, 100.0 * bad / len(KEYS)))

print('6) State held and hash work per lookup, 10 nodes')
rows = [
    ('modulo N', 'node list (10)', '1 hash'),
    ('ring, 160 vnodes', '1600 tokens', '1 hash + binary search'),
    ('rendezvous', 'node list (10)', '10 hashes'),
    ('jump hash', 'node count only', '1 hash + ~ln(n) loop steps'),
    ('maglev M=5003', '5003-slot table', '1 hash + 1 array read'),
    ('multi-probe, 21', '10 tokens', '21 hashes + 21 searches'),
]
for a, s, w in rows:
    print('%-18s state %-16s lookup %s' % (a, s, w))
print('done')`,
    },
    run: 'python3 hash_ring_lab.py',
    expect: [
      'modulo N                 moved  91.1%   max/avg 1.04',
      'ring, 1 token/node       moved   1.0%   max/avg 2.58',
      'ring, 160 vnodes/node    moved   9.6%   max/avg 1.20',
      'jump hash                moved   9.1%   max/avg 1.03',
      'maglev M=5003            moved  10.0%   max/avg 1.02',
      '1 token/node     heirs 1   biggest heir takes 100.0% of them   hottest survivor 3.98x avg-before',
      '160 vnodes/node  heirs 9   biggest heir takes  16.2% of them   hottest survivor 1.28x avg-before',
      'c=1.25    max/avg 1.25   keys placed past their first node  27.1%',
      'next 3 distinct nodes  keys with 2+ replicas in one rack  70.2%',
      'done',
    ],
    sample: `1) Add an 11th node to 10: share of 30,000 keys that move (ideal 9.1%)
2) Load on 10 nodes: max / average (1.00 is perfect)
modulo N                 moved  91.1%   max/avg 1.04
ring, 1 token/node       moved   1.0%   max/avg 2.58
ring, 160 vnodes/node    moved   9.6%   max/avg 1.20
rendezvous (HRW)         moved   9.3%   max/avg 1.03
jump hash                moved   9.1%   max/avg 1.03
maglev M=5003            moved  10.0%   max/avg 1.02
multi-probe, 21 probes   moved   8.1%   max/avg 1.06
3) node3 dies: who inherits its keys, and the hottest survivor
1 token/node     heirs 1   biggest heir takes 100.0% of them   hottest survivor 3.98x avg-before
160 vnodes/node  heirs 9   biggest heir takes  16.2% of them   hottest survivor 1.28x avg-before
4) Bounded loads on the 1-token ring, cap = ceil(c x average)
no bound  max/avg 2.58   keys placed past their first node   0.0%
c=1.25    max/avg 1.25   keys placed past their first node  27.1%
c=1.10    max/avg 1.10   keys placed past their first node  34.0%
5) 12 nodes in 3 racks, 3 replicas per key, 160 vnodes/node
next 3 distinct nodes  keys with 2+ replicas in one rack  70.2%
rack-aware walk        keys with 2+ replicas in one rack   0.0%
6) State held and hash work per lookup, 10 nodes
modulo N           state node list (10)   lookup 1 hash
ring, 160 vnodes   state 1600 tokens      lookup 1 hash + binary search
rendezvous         state node list (10)   lookup 10 hashes
jump hash          state node count only  lookup 1 hash + ~ln(n) loop steps
maglev M=5003      state 5003-slot table  lookup 1 hash + 1 array read
multi-probe, 21    state 10 tokens        lookup 21 hashes + 21 searches
done`,
    observe: [
      'Modulo N moves 91.1% of keys for one added node; every consistent scheme stays near the ideal 9.1%. Maglev moves a little more (10.0%) in exchange for a flatter table.',
      'One token per node is the trap: max/avg 2.58, and the new node took only 1.0% of keys because its single token landed in a short arc. It cannot relieve the hottest node.',
      'With 1 token, a dead node’s keys all go to one heir, which ends at 3.98x the old average. With 160 vnodes they spread over 9 heirs and the hottest survivor is at 1.28x.',
      'Bounded loads cut the 1-token ring from 2.58 to exactly the cap, but 27.1% of keys (34.0% at c=1.10) no longer sit on their first node: flatter load costs affinity.',
      'Taking the next 3 distinct nodes puts 2+ replicas in one rack for 70.2% of keys with 3 racks; skipping used racks removes that.',
    ],
    tryNext: [
      'In `ring160`, change `Ring(nodes, 160)` to `Ring(nodes, 1000)` and watch max/avg fall slowly while the token count grows.',
      'In section 4, change the loop to `for cf in (None, 1.5, 1.25, 1.10):` and compare spill rates.',
      'Change `probes=21` in `multi_probe` to `probes=5` and see balance get worse.',
      'Change `range(30000)` in `KEYS` to `range(300000)` (slower) and check which numbers are noise and which are stable.',
    ],
    realTool: {
      title: 'Optional: NGINX consistent hashing in Docker',
      prereqs: ['Docker.', 'Port 8080 free.', 'Not run by the author of this page; check the output against your own run.'],
      files: [
        {
          name: 'nginx.conf',
          lang: 'nginx',
          code: `events {}
http {
  default_type text/plain;
  upstream pool {
    hash $arg_key consistent;
    server 127.0.0.1:8001;
    server 127.0.0.1:8002;
    server 127.0.0.1:8003;
  }
  server { listen 8001; return 200 "node-a"; }
  server { listen 8002; return 200 "node-b"; }
  server { listen 8003; return 200 "node-c"; }
  server { listen 8080; location / { proxy_pass http://pool; } }
}`,
        },
        {
          name: 'keys.sh',
          lang: 'bash',
          code: `for i in $(seq 1 30); do
  printf 'user%s ' $i
  curl -s "http://localhost:8080/?key=user$i"
  echo
done`,
        },
      ],
      run: [
        'docker run -d --name hr -p 8080:8080 nginx:1.27',
        'docker cp nginx.conf hr:/etc/nginx/nginx.conf && docker exec hr nginx -s reload',
        'bash keys.sh > before.txt',
        'docker exec hr sed -i "/server 127.0.0.1:8003;/d" /etc/nginx/nginx.conf && docker exec hr nginx -s reload',
        'bash keys.sh > after.txt && diff before.txt after.txt',
        'docker rm -f hr',
      ],
      expected: [
        'before.txt maps each of the 30 keys to node-a, node-b or node-c, and running keys.sh again gives the same mapping.',
        'After removing 8003 from the upstream, `diff` shows only lines that were node-c changing to node-a or node-b; keys on node-a and node-b stay put.',
        'Replace `hash $arg_key consistent;` with `hash $arg_key;` and repeat: many more lines change, as with mod N.',
      ],
    },
  },
  math: {
    question:
      'A memcached tier of 20 nodes serves 1,000,000 reads/s at a 95% hit rate. You add a 21st node. How much load hits the database right after the change with mod N versus a virtual node ring, and what does the ring cost to hold?',
    assumptions: [
      'Misses go to the database. Right after the change, every request for a moved key misses once until it is refilled (upper bound for the first moments).',
      'Keys and traffic are spread evenly; mod N moves N/(N+1) of keys, a ring moves about 1/(N+1).',
      'Ring: 160 tokens per node, 16 bytes per token entry (approximation).',
      'With 160 vnodes the busiest node carries about 1.2x the average (from the lab; varies with hash and node count).',
    ],
    steps: [
      { say: 'Baseline database reads (5% misses)', expr: '1000000 * 5 / 100', value: 50000, unit: 'reads/s' },
      { say: 'Share of keys that move with mod N (20 of 21)', expr: '20 / 21 * 100', value: 95.24, unit: '%' },
      { say: 'Share of keys that move with a ring (1 of 21)', expr: '1 / 21 * 100', value: 4.762, unit: '%' },
      { say: 'Peak database reads with mod N', expr: 's1 + 1000000 * s2 / 100', value: 1002381, unit: 'reads/s' },
      { say: 'Peak database reads with a ring', expr: 's1 + 1000000 * s3 / 100', value: 97619, unit: 'reads/s' },
      { say: 'Average reads per cache node after the change', expr: '1000000 / 21', value: 47619, unit: 'reads/s' },
      { say: 'Busiest node at about 1.2x average', expr: 's6 * 1.2', value: 57143, unit: 'reads/s' },
      { say: 'Ring memory per client (21 x 160 tokens x 16 bytes)', expr: '21 * 160 * 16 / 1024', value: 52.5, unit: 'KB' },
    ],
    answer:
      'Mod N briefly sends about **1,000,000 reads/s** to the database, about 20x its normal 50,000, which most databases cannot absorb. A ring sends about **98,000 reads/s**, about 2x, for a short time. Size each cache node for about 57,000 reads/s rather than the 47,600 average, and expect about 52 KB of ring per client process.',
    sanity:
      'The 2x spike with a ring is still real: add nodes one at a time, ideally with a weight ramp, at off-peak times. The mod N number is an upper bound but shows why a cache resize with mod N often looks like an outage.',
  },
  practice: [
    {
      q: 'A memcached client maps keys with `hash(key) % servers.length`. You add one server to 9. Roughly what share of keys now map to a different server?',
      options: ['10%', '50%', '90%', '1%'],
      answer: 2,
      why: 'Going from N to N+1 with mod N changes about N/(N+1) of keys: 9/10, so about 90%. A consistent scheme moves about 1/10.',
    },
    {
      q: 'A ring with one token per node shows one node at 2.5x average load. What is the most standard fix?',
      options: [
        'Use a cryptographic hash',
        'Give each node many virtual nodes (tokens), or switch to Maglev, rendezvous or jump hash',
        'Add a second ring',
        'Use a smaller hash space',
      ],
      answer: 1,
      why: 'Uneven arcs come from too few random points. Many tokens average them out; table and score-based schemes balance by construction.',
    },
    {
      q: 'You use jump hash over 10 cache servers. Server 4 dies and you remove it from the list. What goes wrong?',
      options: [
        'Nothing; jump hash handles any removal',
        'Only server 4’s keys move',
        'Jump hash cannot run with 9 buckets',
        'Servers 5 to 9 are renumbered, so many more keys than server 4’s move',
      ],
      answer: 3,
      why: 'Jump hash only supports adding or removing the last bucket. Keep bucket numbers stable and remap a bucket to a replacement machine instead.',
    },
    {
      q: 'Your 3-replica store walks the ring for the next 3 distinct nodes. A zone outage made some keys unreadable. What should change?',
      options: [
        'Use a topology-aware walk that puts each replica in a different zone or rack',
        'Raise the replication factor to 4',
        'Add more vnodes',
        'Switch to rendezvous hashing',
      ],
      answer: 0,
      why: 'More copies or a different hash still allow several copies in one zone. Skipping used failure domains during the walk is what spreads them.',
    },
    {
      q: 'You enable bounded loads with a factor of 1.05 in your proxy. Load is now flat, but the cache hit rate fell sharply. Why?',
      options: [
        'The hash function changed',
        'Many requests spill past their first-choice node, so the same key is served from several caches',
        'The ring was rebuilt',
        'Bounded loads disables consistent hashing',
      ],
      answer: 1,
      why: 'A tight cap trades affinity for balance. Start around 1.25 to 1.5 and use hot-key replication for single hot keys.',
    },
  ],
  rapidFire: [
    {
      q: 'Why does mod N fail when the node count changes?',
      a: 'The remainder changes for about N/(N+1) of keys, so almost every key moves. Consistent schemes move about 1/(N+1).',
    },
    {
      q: 'What do virtual nodes buy you?',
      a: 'Better balance, and a failed node’s keys spread across many survivors instead of one neighbour. Weights become token counts.',
    },
    {
      q: 'Rendezvous vs ring in one line?',
      a: 'Rendezvous scores every node per key (O(n), no shared structure, very even); a ring is a sorted token array (O(log n) lookup, needs many tokens to be even).',
    },
    {
      q: 'Main limitation of jump hash?',
      a: 'Buckets must be numbered 0..n-1 and only the last can be added or removed, so it fits numbered shards rather than arbitrary failing servers.',
    },
    {
      q: 'What makes two clients route the same key differently?',
      a: 'Different member lists, different order or ids, different hash function or token naming, or different ring size. Version the member list and build rings from the same sorted input.',
    },
  ],
  scenarios: [
    {
      prompt:
        'A product catalog cache has 12 memcached nodes behind client-side `hash % N`. Every scale-up causes a database overload. Redesign the key placement.',
      level: 'SDE-2',
      clarify: [
        'Which client languages and libraries are in use, and can they share one hashing scheme?',
        'How often do nodes change (autoscaling, failures, deploys)?',
        'What miss rate can the database absorb for a few minutes?',
      ],
      estimate: [
        'Going from 12 to 13 nodes with mod N moves about 92% of keys; a ring moves about 8%.',
        'At 400,000 reads/s and a 95% hit rate, the database sees 20,000 reads/s normally and up to about 51,000 with a ring right after one add (approximation).',
      ],
      design: [
        'Switch all clients to a ketama-compatible ring with 160 tokens per node, hashing stable node names (for example `cache-07`), not IPs.',
        'Publish the node list with a version from service discovery; clients rebuild the ring off the hot path and expose the ring version as a metric.',
        'Do the migration once, off-peak: the switch itself is a full remap, so pre-warm the new mapping or accept one controlled miss spike.',
        'Add nodes one at a time and, if the proxy supports it, ramp weight.',
      ],
      failures: [
        'Clients on different ring versions: monitor version spread and keep the last good list if discovery is down.',
        'A node dies: with vnodes its keys spread over the other 11, each taking about 1/11 extra.',
      ],
      tradeoffs: [
        'Client-side hashing avoids a proxy hop but needs identical logic in every language; a proxy like twemproxy or Envoy centralises it at the cost of a hop.',
        'More tokens improve balance but cost memory and rebuild time in every client process.',
      ],
      signal: 'Quantifies the remap fraction, picks stable node ids, versions the member list, and treats the migration itself as a one-time remap to plan.',
    },
    {
      prompt:
        'Design data placement for a key-value store growing from 30 to 300 nodes across 3 zones with 3 replicas, where a few keys get bursts of 50x normal traffic.',
      level: 'SDE-3',
      clarify: [
        'Read/write ratio, and whether hot keys are read-hot or write-hot?',
        'Data per node and target time to add a node (streaming budget)?',
        'Consistency needed: quorum reads and writes, or eventual?',
      ],
      estimate: [
        'At 300 nodes with 2 TB each, adding one node streams about 2 TB; at 200 MB/s that is about 3 hours per node (approximation).',
        'Fixed 16,384 partitions give about 55 primary partitions per node at 300 nodes and about 546 at 30, enough granularity throughout.',
      ],
      design: [
        'Hash keys into a fixed set of 16,384 partitions; keep a small versioned partition map in a consensus store.',
        'Place each partition’s 3 replicas with a zone-aware rule (one per zone), weighted by node capacity; move whole partitions on joins.',
        'Join flow: new node is joining, partitions are streamed while it receives writes for them, then the map version flips them to it.',
        'Hot keys: detect with per-partition top-k counters; serve read-hot keys from all 3 replicas and an edge cache; split write-hot counters into sub-keys summed on read.',
        'Clients cache the map and refresh on a version mismatch error from a node.',
      ],
      failures: [
        'Zone loss: each partition still has 2 of 3 replicas, so quorum (2) holds; re-replication is throttled to protect foreground latency.',
        'Map store unavailable: nodes and clients keep serving on the last map version; only moves stop.',
      ],
      tradeoffs: [
        'Fixed partitions plus a map give planned, observable moves but add a control plane; a pure vnode ring with gossip avoids it but makes moves harder to track.',
        'Spreading hot reads over replicas adds staleness unless reads are at quorum.',
      ],
      diagram: {
        title: 'Partitions, zone-aware placement, versioned map',
        alt: 'Keys hash into 16,384 fixed partitions. A versioned partition map in a consensus store places each partition’s three replicas in three different zones. Clients cache the map and refresh when a node reports a newer version.',
        art: `
 key -> hash mod 16384 -> partition p
 [map store, v812]  p -> zoneA:n17,
                         zoneB:n92,
                         zoneC:n203
      | push / pull
 [client] cache map v812
   | read p (quorum 2 of 3)
   v
 n17 / n92 / n203
 "map v813 exists" -> client refreshes
`,
      },
      signal:
        'Separates hashing from placement, plans joins with streaming and versions, handles hot keys explicitly, and keeps serving when the control plane is down.',
    },
  ],
  sources: [
    { title: 'A Fast, Minimal Memory, Consistent Hash Algorithm (jump hash)', url: 'https://arxiv.org/abs/1406.2294' },
    { title: 'Multi-probe consistent hashing', url: 'https://arxiv.org/abs/1505.00062' },
    { title: 'Consistent Hashing with Bounded Loads (paper)', url: 'https://arxiv.org/abs/1608.01350' },
    {
      title: 'Maglev: A Fast and Reliable Software Network Load Balancer (NSDI 2016)',
      url: 'https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/eisenbud',
    },
    { title: 'Rendezvous hashing', url: 'https://en.wikipedia.org/wiki/Rendezvous_hashing' },
    { title: 'Consistent hashing', url: 'https://en.wikipedia.org/wiki/Consistent_hashing' },
    { title: 'libketama (Last.fm)', url: 'https://www.metabrew.com/article/libketama-consistent-hashing-algo-memcached-clients' },
    { title: 'Amazon’s Dynamo', url: 'https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html' },
    {
      title: 'Envoy: supported load balancers (ring hash, Maglev)',
      url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers',
    },
    {
      title: 'Envoy cluster config (RingHashLbConfig, hash_balance_factor)',
      url: 'https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto',
    },
    {
      title: 'Cassandra: Dynamo architecture (vnodes, replication, gossip)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html',
    },
    {
      title: 'Cassandra: cassandra.yaml reference (num_tokens, token allocation)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html',
    },
    { title: 'Ceph: CRUSH maps', url: 'https://docs.ceph.com/en/latest/rados/operations/crush-map/' },
    { title: 'HAProxy 2.8 configuration manual (hash-type, hash-balance-factor)', url: 'https://docs.haproxy.org/2.8/configuration.html' },
    { title: 'twemproxy', url: 'https://github.com/twitter/twemproxy' },
  ],
};

export default c;
