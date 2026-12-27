import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'partitioning',
  phase: 'distributed',
  title: 'Partitioning',
  minutes: 40,
  hook: 'When data or writes outgrow one machine, you split them. How you split decides hot spots, query cost and how painful growth is.',
  analogy:
    'A library too big for one room is split across rooms. Split by first letter of the author and the "S" room is packed while "X" is empty. Split by a scrambled code and every room is equally busy, but finding "all authors from A to C" means checking every room.',
  plain: [
    '**Partitioning** (also called **sharding**) splits a dataset into pieces, each stored on a different node. Each record belongs to exactly one partition, chosen by its **partition key**. The goal is to spread both data and load evenly, so adding machines adds capacity. Partitioning is usually combined with replication: each partition has its own copies.',
    'There are two main ways to pick the partition. **Key-range** partitioning gives each partition a sorted range of keys, like A–F. Range scans are cheap, but sequential keys such as timestamps pile onto one partition. **Hash** partitioning runs the key through a hash function first. Load spreads evenly, but range queries must ask every partition. A **hot spot** is one partition getting far more load than others, for example one celebrity user. A common fix is **salting**: add a small random suffix to the hot key to spread it, and merge the pieces on read.',
    'Data grows, so partitions must move: this is **rebalancing**. Never use `hash(key) mod N`, because changing N moves almost every key. Better options: create many more **fixed partitions** than nodes (say 1,000 for 10 nodes) and move whole partitions, or use **consistent hashing**, where adding a node only takes keys from its neighbors on a ring.',
    'Secondary indexes get tricky. A **local index** lives with each partition, so writes are cheap but a query by that field must ask every partition (**scatter-gather**). A **global index** is partitioned by the indexed field, so reads hit one place, but each write may update another partition, usually asynchronously. Finally, **request routing** decides who knows where a key lives: the client, a routing tier, or any node that forwards. A coordinator such as ZooKeeper or etcd often stores the partition map.',
  ],
  terms: [
    { term: 'Partition (shard)', means: 'One piece of a split dataset, stored and served by one node or replica group.' },
    { term: 'Partition key', means: 'The field used to decide which partition a record belongs to, such as `user_id`.' },
    { term: 'Hot spot', means: 'A partition that gets far more reads or writes than the rest, so it limits the whole system.' },
    { term: 'Salting', means: 'Adding a small random or computed suffix to a hot key so its load spreads over several partitions.' },
    { term: 'Rebalancing', means: 'Moving data between nodes when nodes are added or removed, ideally moving as little as possible.' },
    { term: 'Consistent hashing', means: 'Placing nodes and keys on a hash ring so adding a node only moves keys from its neighbors.' },
    { term: 'Scatter-gather', means: 'Sending a query to every partition and merging the answers; cost grows with partition count.' },
    { term: 'Request routing', means: 'How a request finds the node that owns its key: client-side, a router tier, or node forwarding.' },
  ],
  figures: [
    {
      diagram: {
        type: 'compare',
        title: 'Key-range vs hash partitioning',
        columns: [
          { name: 'Key-range', tone: 'info', points: ['Partition owns a sorted key range', 'Range scans hit one or few partitions', 'Sequential keys create hot spots', 'Ranges split as they grow'] },
          { name: 'Hash', tone: 'violet', points: ['Partition owns a hash range', 'Load spreads evenly', 'Range queries must ask all partitions', 'One very hot key is still hot'] },
        ],
        caption: 'Many stores combine them: hash the first key part, sort by the rest.',
      },
      words: [
        'Range partitioning keeps keys in order, so "all orders this week" reads one or two partitions.',
        'But if keys are timestamps, all new writes land on the last partition.',
        'Hashing scatters keys evenly, which fixes that, but loses order.',
        'Neither fixes a single extremely hot key; that needs salting or caching.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'Local vs global secondary index',
        columns: [
          { name: 'Local index', tone: 'ok', points: ['Each partition indexes its own rows', 'Write updates one partition', 'Query by index asks every partition', 'Index always in sync'] },
          { name: 'Global index', tone: 'warn', points: ['Index partitioned by indexed field', 'Query by index hits one partition', 'Write may touch another partition', 'Usually updated asynchronously'] },
        ],
      },
      words: [
        'Say orders are partitioned by order ID and you also want to search by customer.',
        'A local index makes writes simple, but a customer search asks every partition.',
        'A global index finds a customer in one hop, but each write must update a second partition, often a bit later.',
      ],
    },
    {
      diagram: {
        type: 'flow',
        title: 'Routing a request to its partition',
        nodes: [
          { label: 'Client request', sub: 'key = user:42', tone: 'accent' },
          { label: 'Router', sub: 'hash(key) → partition 17', tone: 'info' },
          { label: 'Partition map', sub: 'kept in a coordinator', tone: 'violet' },
          { label: 'Node owning p17', sub: 'leader plus replicas', tone: 'ok' },
        ],
      },
      words: [
        'The request carries a key. The router hashes it to find the partition number.',
        'It looks up which node owns that partition in a map kept by a coordinator.',
        'It forwards the request there. When partitions move, only the map changes.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Partitioning splits data by a partition key so each node holds and serves only part of it.',
      why: 'The partition key choice decides balance, query cost and future pain.',
      kw: ['partition key', 'shard', 'sharding', 'split'],
    },
    {
      text: 'Key-range keeps order for cheap range scans but risks hot spots; hash spreads load but breaks range queries.',
      why: 'Picking range partitioning on timestamps sends every new write to one node.',
      kw: ['key-range', 'hash', 'range scan', 'ordering'],
    },
    {
      text: 'Hot keys need special handling: salting the key, caching, or splitting that key across partitions.',
      why: 'Even perfect hashing cannot spread load that all targets one key.',
      kw: ['hot spot', 'hot key', 'salting', 'celebrity'],
    },
    {
      text: 'Rebalance with many fixed partitions or consistent hashing, never hash mod N.',
      why: 'With mod N, adding one node moves almost all data and floods the network.',
      kw: ['rebalancing', 'consistent hashing', 'mod n', 'fixed partitions'],
    },
    {
      text: 'Local secondary indexes make writes cheap but reads scatter-gather; global indexes make reads cheap but writes cross partitions.',
      why: 'Querying by a non-key field on a local index silently fans out to every node.',
      kw: ['secondary index', 'local index', 'global index', 'scatter-gather'],
    },
    {
      text: 'Routing needs a partition map: in the client, a router tier, or nodes that forward, often stored in a coordinator.',
      why: 'Stale maps send requests to the wrong node during rebalancing.',
      kw: ['routing', 'router', 'partition map', 'zookeeper'],
    },
  ],
  cards: [
    { q: 'What is a partition key?', a: 'The field that decides which partition a record lives on.' },
    { q: 'Main benefit and cost of key-range partitioning?', a: 'Cheap range scans; risk of hot spots on sequential keys.' },
    { q: 'Main benefit and cost of hash partitioning?', a: 'Even load; range queries must ask every partition.' },
    { q: 'Why is hash(key) mod N bad for rebalancing?', a: 'Changing N remaps almost every key, so most data must move.' },
    { q: 'How does consistent hashing limit data movement?', a: 'A new node only takes keys from its neighbors on the ring, about 1/N of the data.' },
    { q: 'What is salting a hot key?', a: 'Adding a suffix like `#0..#9` so writes spread over several partitions, then merging on read.' },
    { q: 'Local vs global secondary index?', a: 'Local: cheap writes, reads ask all partitions. Global: one-partition reads, writes touch another partition.' },
    { q: 'Three ways to route a request to its partition?', a: 'Client knows the map, a routing tier forwards, or any node forwards to the owner.' },
  ],
  mcq: [
    {
      q: 'A time-series store partitions by timestamp range. All writes land on one node. What is the best change?',
      options: ['Add more replicas to that node', 'Use a bigger machine for the newest range', 'Partition by a hash of (sensor ID), and sort by time within each partition', 'Switch to hash(key) mod N on the timestamp'],
      answer: 2,
      why: 'Hashing on sensor ID spreads writes while keeping time order inside each partition for range reads. A bigger machine is tempting but only delays the problem; replicas copy writes, they do not split them.',
    },
    {
      q: 'One celebrity account gets 100 times more writes to its follower counter than anyone else. What helps most?',
      options: ['Salt the counter key into several sub-keys and sum on read', 'Re-hash all users with a new hash function', 'Move to key-range partitioning', 'Add a global secondary index'],
      answer: 0,
      why: 'Salting splits one hot key into many keys on different partitions. Re-hashing is tempting, but a single key still maps to a single partition whatever the hash function.',
    },
    {
      q: 'An orders table is sharded by order ID. Support staff search by customer email many times a second. Which index fits?',
      options: ['A local index on email in every shard', 'A global secondary index partitioned by email', 'No index; scan all shards', 'A second copy of the table sharded by order ID'],
      answer: 1,
      why: 'A global index on email answers in one partition, at the cost of async updates on write. A local index looks easy but each search fans out to every shard.',
    },
    {
      q: 'You plan to grow from 8 to 12 cache nodes without moving most keys. Which scheme fits?',
      options: ['hash(key) mod number of nodes', 'Key-range by first letter', 'Random placement', 'Consistent hashing (or many fixed partitions mapped to nodes)'],
      answer: 3,
      why: 'Consistent hashing or fixed partitions move only the share of keys the new nodes take over. hash mod N is the tempting simple choice but changing N remaps nearly every key, emptying the cache.',
    },
  ],
  scenarios: [
    {
      q: 'Orders are hash-partitioned by `order_id` over 32 shards, with a local index on `customer_id`. The "My orders" page has a p99 of 900 ms, yet every shard reports a p99 of only 40 ms. What explains the gap, and how do you fix it?',
      a: 'The page is a scatter-gather over all 32 shards and must wait for the slowest one; if each shard is slow 1% of the time, the chance at least one is slow is 1 - 0.99^32, about 27%, so the page p99 is set by rare per-shard outliers. Since most reads are by customer, partition orders by `customer_id` (and embed the shard in the order ID so lookups by order still hit one shard), or add a global index on `customer_id`. Re-keying makes very large customers potential hot spots, and a global index adds a lagging second write. Track fan-out per query and page p99 after the change; it should drop to roughly a single-shard p99.',
    },
    {
      q: 'Your store has 2 TB spread over 10 nodes using 1,000 fixed partitions, and you are adding 2 nodes. Roughly how much data moves, how long does it take if rebalancing is throttled to 200 MB/s, and how would that compare with `hash(key) mod N`?',
      a: 'With 1,000 partitions on 12 nodes each node ends up with about 83, so the 2 new nodes take about 167 partitions, one sixth of the data, about 333 GB, which takes about 333,000 MB / 200 MB/s ≈ 1,670 s, under 30 minutes. With mod N, a key stays put only when `k mod 10` equals `k mod 12`, which is 1 key in 6, so about 5/6 of the data (about 1.7 TB) would move. The trade-off of fixed partitions is that the count is chosen up front, which caps how many nodes you can ever spread over, and throttling keeps foreground latency safe but makes the move slower. Watch per-node partition counts, disk use and requests sent to the wrong node while the partition map updates.',
    },
  ],
  explain:
    'Explain to a new teammate why choosing a partition key is the most important sharding decision, using a hot spot and a range query as examples.',
  kinds: ['shard', 'hash-ring', 'shard-router'],
  read: [
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 6 Partitioning: range vs hash, secondary indexes, rebalancing, routing.',
      free: false,
    },
    {
      title: 'Consistent Hashing and Random Trees (Karger et al., 1997)',
      url: 'https://www.cs.princeton.edu/courses/archive/fall09/cos518/papers/chash.pdf',
      note: 'The original consistent hashing paper. Read sections 1 and 4 for the ring idea.',
      free: true,
    },
    {
      title: 'Amazon DynamoDB: Designing partition keys',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html',
      note: 'Official guidance on even key distribution and write sharding with suffixes.',
      free: true,
    },
    {
      title: 'Amazon DynamoDB: Global secondary indexes',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html',
      note: 'A real global index: partitioned by the index key and updated asynchronously.',
      free: true,
    },
  ],
};

export default u;
