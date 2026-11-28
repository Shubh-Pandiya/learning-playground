import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'sharding',
  framing: {
    clarify: [
      'What are the top 5 queries by volume, and what key does each one filter on? The partition key must serve the dominant access path.',
      'Is the limit **write throughput, data size, or both**? Size alone can sometimes be solved with archiving or a bigger disk.',
      'How skewed is the key distribution? Is there a tenant, user or channel that is 1,000× the median?',
      'Which operations must be transactional across entities (transfers, inventory across warehouses)? Those entities should share a shard.',
      'How fast is the dataset growing, and what is the plan to add capacity without downtime?',
      'Have the cheaper options been exhausted: query and index tuning, read replicas, caching, vertical partitioning (moving tables to their own DB)?',
    ],
    drivers: [
      '**Partition key fit**: the share of queries that hit exactly one shard; below ~90% the system spends its life in scatter-gather.',
      '**Skew**: the largest key must fit comfortably in one shard, or the design needs a split strategy for it.',
      '**Resharding cost**: how much data moves and whether it moves online; this is decided on day one by the logical-shard count.',
      '**Cross-shard semantics**: which invariants become eventually consistent or need sagas once data is split.',
      '**Operational load**: N shards means N primaries, N replica sets, N backups and N failovers to automate.',
    ],
  },
  variants: {
    caption: 'Mechanics are in the shard and shard-router guides; this is the choice at design level.',
    columns: ['Variant', 'Key → shard', 'Good at', 'Bad at', 'Examples'],
    rows: [
      ['**Hash partitioning**', 'hash(key) into fixed logical shards', 'Even spread of writes and data', 'Range scans across keys; locality', 'DynamoDB, Cassandra, Vitess hash vindex'],
      ['**Range partitioning**', 'Sorted key ranges, split when large', 'Range scans, time-ordered data, ordered pagination', 'Hot tail on monotonically increasing keys', 'Bigtable, HBase, Spanner, CockroachDB'],
      ['**Directory / lookup**', 'Explicit map key → shard', 'Moving single tenants, placing big customers alone', 'Extra lookup and a critical metadata store', 'Multi-tenant SaaS shard maps'],
      ['**Entity-group / compound**', 'Parent id prefix, e.g. (tenant_id, …)', 'Single-shard transactions within a group', 'Groups that outgrow a shard', 'Spanner interleaving, Citus co-location'],
      ['**Vertical (functional) split**', 'Whole tables to separate DBs', 'First step; no routing logic', 'One table that is itself too big', 'Moving audit logs or analytics out'],
    ],
  },
  decisions: [
    {
      title: 'Choose the key from the query mix, then test it against skew',
      hook: 'The partition key is the hardest decision to change later.',
      body: [
        'List the dominant queries and the key each one filters on. A chat app reads messages by channel, so `channel_id` (often with a time bucket) keeps a conversation on one shard. A multi-tenant SaaS app scopes nearly everything by tenant, so `tenant_id` keeps joins and transactions local. A key that serves 95% of traffic from one shard is worth a lot of awkwardness for the other 5%.',
        'Then test the key against the largest value. A tenant with 30% of all data or a channel with millions of messages a day breaks "one key per shard". Plan the escape hatch up front: compound keys that split a big entity by time bucket (Discord buckets messages per channel by time window), or a directory that can give the biggest tenants dedicated shards.',
      ],
      insight: 'Always ask "what happens to the biggest customer?" A key that is even on average and catastrophic for the top 1% is the usual way sharded systems fail.',
    },
    {
      title: 'Many logical shards on few physical hosts',
      hook: 'Pre-splitting into thousands of logical shards turns resharding into moving files, not rehashing rows.',
      body: [
        'If keys map directly to physical databases, adding a host means rehashing and copying a large share of rows. Instead, map keys to a fixed, large number of logical shards (Instagram used thousands of logical Postgres schemas; Notion started with 480 logical shards across 32 physical databases) and map logical shards to hosts. Growing means moving whole logical shards to new hosts with replication-based copy and a short cutover.',
        'Pick the logical count once and generously: enough that each physical host carries many of them for years of growth, and divisible in convenient ways (480 divides evenly by 32, 48, 96 and many other host counts).',
      ],
      diagram: {
        type: 'layers',
        layers: [
          { name: 'Key', items: ['user_id', 'hash mod 4096'], tone: 'accent' },
          { name: 'Logical shards', items: ['0–1023', '1024–2047', '2048–3071', '3072–4095'], tone: 'info' },
          { name: 'Physical hosts', items: ['db-a', 'db-b', 'db-c', 'db-d'], tone: 'neutral' },
        ],
        caption: 'Keys never move between logical shards; logical shards move between hosts.',
      },
      insight: 'The key → logical-shard function should never change in the system\'s lifetime. Only the logical → physical map changes.',
    },
    {
      title: 'Plan for cross-shard queries and invariants',
      hook: 'Every query that does not carry the partition key becomes a fan-out to all shards.',
      body: [
        'Scatter-gather latency is the slowest shard\'s latency, and the chance of hitting at least one slow shard grows with shard count: if each shard has a 1% chance of a slow response, a 64-shard fan-out hits one on about 47% of requests. Serve secondary access paths from a separately maintained index: a global secondary index, a lookup table (email → user_id), or a search index fed by CDC.',
        'Cross-shard transactions (move money between users on different shards) need either co-location by design, a saga with compensations, or a distributed SQL store that provides them (Spanner, CockroachDB, YugabyteDB) at a latency cost. Choose consciously and write down which invariants are now eventually consistent.',
      ],
      insight: 'Shard count multiplies tail latency for every fan-out query. Keep fan-out off the hot path, or the p99 will grow as you add shards.',
    },
    {
      title: 'IDs, uniqueness and global constraints',
      hook: 'Auto-increment and UNIQUE constraints are per-database; after sharding they are per-shard.',
      body: [
        'Generate ids that are unique without coordination and sortable by time: Twitter\'s Snowflake (41-bit milliseconds, 10-bit worker, 12-bit sequence) or Instagram\'s scheme (41-bit milliseconds, 13-bit logical shard id, 10-bit sequence). Embedding the shard id in the id lets you route a lookup by id with no directory.',
        'Global uniqueness (one account per email) needs its own table partitioned by the unique value, written with a conditional insert before or alongside the main record.',
      ],
      insight: 'Put the shard id inside the primary key. It makes "fetch by id" a single-shard lookup forever, even after the shard moves hosts.',
    },
    {
      title: 'Before you shard',
      hook: 'Sharding is a one-way door with a permanent operational cost.',
      body: [
        'Sharding multiplies primaries, backups, migrations and failovers, and makes every schema change a fleet-wide rollout. Before committing, check the cheaper ladder: fix the top queries and indexes, add caching and replicas for reads, move cold data to an archive, split unrelated tables into separate databases, and move to larger hardware (a modern single node with hundreds of GB of RAM and NVMe handles far more than most teams assume).',
        'When you do shard, prefer an existing routing layer (Vitess, Citus, a managed distributed SQL store) over a hand-written one; Slack moved its MySQL fleet onto Vitess rather than extending custom application-level sharding.',
      ],
      insight: 'A strong answer gives a numeric trigger for sharding ("writes above ~70% of measured primary capacity at projected 12-month growth"), not "when it gets big".',
    },
  ],
  evolution: [
    { scale: 'One primary', design: 'Single DB with replicas and caching; ids already generated in a shard-friendly format.', trigger: 'Write load or storage growth projects past a single primary within 12–18 months.' },
    { scale: 'Vertical split', design: 'Move unrelated high-volume tables (events, audit, notifications) into their own databases.', trigger: 'One core table family alone exceeds a single node\'s write or size limit.' },
    { scale: 'Horizontal sharding', design: 'Thousands of logical shards on a handful of hosts, routing layer, per-shard replicas, global lookup tables for secondary keys.', trigger: 'Hot tenants or hot keys dominate individual shards; operations toil grows linearly with shards.' },
    { scale: 'Fleet scale', design: 'Automated shard moves and splits, dedicated shards for large tenants, cell-based isolation, or migration to a distributed SQL store.', trigger: 'Cross-shard transactions or global secondary indexes become central to the product.' },
  ],
  failures: [
    { name: 'Hot shard', symptom: 'One shard at 100% CPU or IOPS while others idle; errors for a subset of users only.', detect: 'Per-shard QPS, CPU and p99; top keys by traffic per shard.', mitigate: 'Move the hot logical shard to its own host, split the hot entity with a compound key, or cache it.' },
    { name: 'Scatter-gather tail latency', symptom: 'p99 of list or search endpoints grows as shards are added.', detect: 'Fan-out width per request; p99 vs shard count over time.', mitigate: 'Secondary index or search index fed by CDC; hedged requests; restrict fan-out queries off the hot path.' },
    { name: 'Botched resharding cutover', symptom: 'Duplicate or missing rows for keys that moved; brief write errors during migration.', detect: 'Row-count and checksum diff between source and target; writes rejected by the router during cutover.', mitigate: 'Copy, catch up via replication, verify, then a short write freeze and atomic map flip; keep a rollback path.' },
    { name: 'Shard primary failure', symptom: 'All keys on that shard fail writes; other shards fine.', detect: 'Per-shard availability SLO, not just fleet-wide averages.', mitigate: 'Replicas and automated failover per shard; alert per shard so a 1/64 outage is not hidden in the average.' },
    { name: 'Schema change drift', symptom: 'A migration applied to some shards but not others; queries fail on a subset.', detect: 'Schema version per shard in the control plane.', mitigate: 'Orchestrated, resumable migrations with backward-compatible expand-then-contract changes.' },
  ],
  numbers: [
    { label: 'Single SQL primary write ceiling (commodity)', value: '~5k–30k writes/s', note: 'depends on row size, indexes, durability settings' },
    { label: 'Comfortable shard size', value: '~0.5–2 TB', note: 'keeps backup restore and replica rebuild to hours' },
    { label: 'P(any slow) in a 64-shard fan-out at 1% per shard', value: '≈ 47%', note: '1 − 0.99^64' },
    { label: 'Snowflake id layout', value: '41 + 10 + 12 bits', note: 'ms timestamp, worker, sequence; ~69 years of ids' },
    { label: 'Notion\'s initial layout', value: '480 logical / 32 physical' },
    { label: 'Target single-shard query share', value: '≥ 90–95%' },
    { label: 'Rebuild 1 TB at ~150 MB/s', value: '~2 h' },
  ],
  capacity: {
    question: 'A messaging service takes 60k message writes/s at peak (average 40% of peak), ~1.5 KB per message including indexes. Users mostly read the last 30 days; history is kept for 2 years. One primary safely handles 8k writes/s and 2 TB. How many shards?',
    steps: [
      'Throughput: 60k / 8k = 7.5, so 8 primaries, about 12 with headroom.',
      'Volume: 24k/s average × 86,400 s ≈ 2.1B messages/day × 1.5 KB ≈ 3 TB/day.',
      'Hot 30 days: ≈ 93 TB; at 2 TB per shard that is ~47 shards. Storage, not writes, sets the shard count.',
      'Two years: ≈ 2.2 PB, or ~1,100 shards if all of it stays in SQL. That is not sensible; tier history to cheaper storage (an LSM store or object storage plus an index).',
    ],
    answer: 'About 50 hot shards (size-bound, roughly 4× what throughput alone needs), with older messages tiered out. Throughput math alone would have suggested 12; the storage math changed the architecture, which is the point of doing both.',
  },
  pitfalls: [
    { trap: '"Shard by user_id" without checking the query mix.', better: 'Show the top queries, the share that stays on one shard, and how the remaining ones are served (lookup tables, search index).' },
    { trap: 'hash(key) % number_of_hosts.', better: 'Fixed logical shards mapped to hosts, so growth moves whole shards and the key mapping never changes.' },
    { trap: 'Ignoring the largest tenant or entity.', better: 'Name the escape hatch: compound keys with time buckets, or dedicated shards via a directory.' },
    { trap: 'Sharding as the first scaling step.', better: 'Walk the cheaper ladder first and give a numeric trigger for when sharding becomes necessary.' },
    { trap: 'Assuming cross-shard transactions still work.', better: 'Co-locate entities that must change together, and use sagas or a distributed SQL store for the rest.' },
  ],
  interview: [
    {
      q: 'Shard a multi-tenant SaaS database. What is the key and what goes wrong?',
      a: 'tenant_id, because nearly every query is tenant-scoped, which keeps joins and transactions on one shard. The risk is skew: a few enterprise tenants can be thousands of times larger than the median. I would map tenants to logical shards through a directory, so the biggest tenants can be placed on dedicated hosts and moved without rehashing. Cross-tenant features (admin reporting, global search) are served from a warehouse or search index fed by CDC, not by scatter-gather.',
      followUps: ['How do you move one tenant online?', 'What if a single tenant outgrows a host?'],
      seniorSignal: 'Pairs the obvious key with a skew plan and a separate path for cross-tenant queries.',
    },
    {
      q: 'How do you add capacity to a sharded database without downtime?',
      a: 'Design for it on day one: many logical shards on few hosts. To grow, pick logical shards to move, copy them to the new host with a snapshot plus replication catch-up, verify with checksums, then briefly block writes for those shards, flip the shard map atomically, and resume. Routers must pick up the new map quickly and reject writes routed by the old map. Vitess automates this flow (MoveTables, Reshard).',
      followUps: ['How long is the write freeze?', 'What if the copy cannot keep up with writes?'],
      seniorSignal: 'Describes copy, catch-up, verify and cutover, and treats the shard map as versioned state.',
    },
    {
      q: 'A product manager wants "search users by email" on a database sharded by user_id. How?',
      a: 'Email is not the partition key, so a naive query fans out to all shards. I would add a lookup table partitioned by email (email → user_id), written in the same flow as sign-up with a conditional insert that also enforces uniqueness. For fuzzy search, a search index fed by CDC from all shards. Both are eventually consistent with the primary data unless written synchronously, so I would decide which lag is acceptable.',
      followUps: ['How do you keep the lookup table consistent if the second write fails?', 'When is scatter-gather acceptable?'],
      seniorSignal: 'Treats secondary access paths as separate, partitioned indexes with an explicit consistency model.',
    },
    {
      q: 'When would you not shard?',
      a: 'When the cheaper ladder has not been exhausted: slow queries and missing indexes, read load that replicas or caching can absorb, cold data that can be archived, unrelated tables that can move to separate databases, or hardware that can still scale up. Sharding permanently multiplies operational work and removes cross-entity transactions and constraints. I want a projection that says the primary exceeds ~70% of its measured write capacity within about a year.',
      followUps: ['What would make you choose a distributed SQL store instead?', 'How do you prepare a single DB for future sharding?'],
      seniorSignal: 'Treats sharding as a one-way door with a numeric trigger and cheaper alternatives.',
    },
    {
      q: 'One shard is at 100% CPU and the rest are at 20%. What do you do now and later?',
      a: 'Now: find the hot keys on that shard. If it is a single huge entity, cache its reads and rate-limit abusive callers; if it is several hot logical shards, move some to an idle host. Later: fix the key design for that entity class with a compound key (for example channel plus time bucket), or give large tenants dedicated shards via the directory, and alert on per-shard skew so it is caught before saturation.',
      followUps: ['How do you find the hot keys quickly?', 'Why will adding shards not help?'],
      seniorSignal: 'Separates immediate mitigation from structural fix and knows that more shards do not fix one hot key.',
    },
  ],
  takeaways: [
    'Choose the partition key from the **dominant queries**, then stress it with the **largest entity**.',
    'Use **many logical shards on few hosts**; the key → logical mapping never changes.',
    'Serve non-key access paths with **lookup tables or search indexes**, not scatter-gather.',
    'Put the **shard id in the primary key** so lookups by id never need a directory.',
    'Cross-shard invariants need co-location, sagas or a distributed SQL store; write down which.',
    'Shard only with a **numeric trigger**, after replicas, caching, archiving and vertical splits.',
  ],
};

export default d;
