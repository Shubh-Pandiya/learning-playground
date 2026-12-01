import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'nosql',
  eli5: {
    analogy: 'A warehouse of labelled lockers instead of one big ledger',
    story: [
      'A relational database is like one carefully kept ledger: any question can be asked, and the clerk keeps every page consistent. That works until millions of people want answers at once and one clerk cannot keep up.',
      'A NoSQL store is more like a giant warehouse of lockers. Each locker has a label (the **key**). A label maker turns the label into a row and shelf number, so a worker walks straight to it. Lockers are spread over many aisles (machines), and each locker has copies in two other aisles in case one aisle closes.',
      'The catch: you must decide the labels up front. "Find every locker that holds a red scarf" means opening every locker. So you design labels around the questions you will ask, and you sometimes keep the same item in two lockers so that both questions are fast.',
      'The other catch: copies can be briefly out of step. You choose, per request, how many copies must agree before you trust an answer. Ask fewer copies and it is faster; ask more and it is fresher.',
    ],
    mapping: [
      { everyday: 'The locker label', technical: 'The **partition key**: hashed to decide which nodes own the item.' },
      {
        everyday: 'Row and shelf inside one locker',
        technical: 'The **sort key** (DynamoDB) or **clustering key** (Cassandra): orders items inside a partition.',
      },
      { everyday: 'Many aisles, each with copies', technical: 'Data is **partitioned** across nodes and **replicated** to N nodes (often 3).' },
      { everyday: 'How many copies must agree', technical: 'The **consistency level** or quorum: W replicas ack a write, R replicas answer a read.' },
      { everyday: 'Same item in two lockers', technical: '**Denormalization**: duplicate data per query pattern, or a secondary index that does it for you.' },
      { everyday: '"Find every red scarf"', technical: 'A **scan**: reads every partition. Fine for analytics, slow and costly on the request path.' },
    ],
    terms: [
      { term: 'Partition key', means: 'The part of the primary key that is hashed to pick the partition (and so the nodes) that store an item.' },
      {
        term: 'Sort / clustering key',
        means: 'The part of the primary key that orders items inside one partition, enabling range queries such as "latest 20".',
      },
      { term: 'Replication factor (N)', means: 'How many copies of each partition the cluster keeps.' },
      { term: 'Quorum', means: 'A majority of replicas: 2 of 3, 3 of 5. Reading and writing a quorum makes the two sets overlap.' },
      { term: 'Eventual consistency', means: 'If writes stop, all replicas converge, but a read in the meantime may return an older value.' },
      { term: 'Tombstone', means: 'A marker written for a delete, kept for a while so that replicas learn about the delete.' },
      { term: 'Access pattern', means: 'A concrete question the app asks, such as "orders for user X, newest first"; NoSQL schemas are designed from these.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One QUORUM write and read in a Dynamo-style cluster (N=3)',
      alt: 'A client sends a write to a coordinator node. The coordinator hashes the partition key on the token ring, finds three replicas, and sends the write to all three. Each replica appends to its commit log and memtable. After two acks the coordinator replies OK. A later read asks two replicas, compares timestamps, returns the newest value and repairs the stale replica.',
      art: `
 client --PUT k=v--> coordinator (any node)
                      | 1 token = hash(partition key)
                      v
            ring: replicas = A, B, C   (N=3)
          +-----------+-----------+
          v           v           v
       [A] log+mem [B] log+mem [C] (slow)
          | ack       | ack
          +-----+-----+   2 of 3 acks = W met
                v
 client <--3 OK-- coordinator
 later:  client --GET k--> coordinator
          asks A and C (R=2), C has older ts
          4 return newest (A), repair C in background
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Most wide-column and key-value engines (Cassandra, ScyllaDB, HBase, Bigtable, RocksDB-based stores) use **LSM trees**: commit log plus memtable, flushed to immutable SSTables, merged by compaction. Each SSTable carries a Bloom filter so a read can skip files that cannot hold the key.',
      },
      {
        layer: 'Network',
        detail:
          'Every request lands on a **coordinator** (any node in Cassandra, a request router in DynamoDB or a sharded MongoDB cluster). The coordinator fans out to replicas and waits for the consistency level. Token-aware client drivers can send the request straight to a replica to save one hop.',
      },
      {
        layer: 'Protocol',
        detail:
          'Consistency is chosen per request. Cassandra levels include `ONE`, `QUORUM`, `LOCAL_QUORUM`, `EACH_QUORUM` and `ALL`; DynamoDB offers eventually consistent reads and strongly consistent reads (which cost twice the read units); MongoDB uses write concern (`w: "majority"` is the default) and read concern.',
      },
      {
        layer: 'Disk',
        detail:
          'Writes are sequential appends (commit log, SSTable flush), so write throughput is high. The cost moves to reads (several SSTables per read until compaction catches up) and to compaction I/O. Deletes and TTL expiry create tombstones that are only purged later.',
      },
      {
        layer: 'Control plane',
        detail:
          'Membership and failure detection by gossip (Cassandra) or a config service (MongoDB config servers, a managed service’s internal metadata). The control plane moves partitions when nodes join, rebalances hot or large partitions (DynamoDB adaptive capacity), and runs repair to fix replicas that missed writes.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Data models: the five NoSQL families',
      intro:
        '“NoSQL” is not one thing. Interviewers expect you to name the family that fits the access pattern and say what it gives up compared with a relational database. Many products span families (DynamoDB is key-value and document; Redis has many types), so pick by data model, not by brand.',
      strategies: [
        {
          name: 'Key-value store',
          plain: 'Store an opaque value under a key and fetch it back by that exact key, very fast.',
          how: [
            'The key is hashed to a partition; the partition lives on N replicas.',
            '`GET key` and `PUT key value` are the main operations; the store does not look inside the value.',
            'Some stores add a sort key so one partition key holds an ordered list of items (DynamoDB).',
          ],
          diagram: {
            title: 'Key-value lookup',
            alt: 'A client asks for key cart:42. The key is hashed to partition 7, which is stored on three nodes. The value comes back as a blob the store never parses.',
            art: `
 GET "cart:42"
      |
      v
 hash("cart:42") -> partition 7
      |
      v
 +--------------+   copies on 3 nodes
 | partition 7  |   (N = 3)
 | cart:42 ->   |
 |  [opaque     |
 |   blob]      |
 +--------------+
 no joins, no query on fields inside the blob
`,
          },
          pros: [
            'Lowest, flattest latency at very large scale: one hash, one partition, one read.',
            'Scales out almost linearly when keys are spread evenly.',
            'Simple capacity planning: requests per key per second.',
          ],
          cons: [
            'Only lookups by key; any other question needs another table, an index or a scan.',
            'One very popular key still lands on one partition (hot key).',
          ],
          useCases: [
            'Shopping carts and sessions keyed by user or session id.',
            'Feature flags, idempotency keys and rate-limit counters.',
            'Amazon’s original Dynamo use case: most retail lookups were by primary key returning one row.',
          ],
          avoidWhen: 'You need ad-hoc queries, joins or aggregates across many records.',
        },
        {
          name: 'Document store',
          plain: 'Store each record as a self-contained JSON-like document that the database can index and query by field.',
          how: [
            'A document (BSON in MongoDB) holds nested fields and arrays; related data is often embedded.',
            'Secondary indexes on any field, including fields inside arrays and sub-documents.',
            'Sharding uses a shard key; a query router sends each query only to the shards that can hold matching documents.',
          ],
          diagram: {
            title: 'One order as one document',
            alt: 'An order document embeds the customer name and an array of line items. An index on items.sku lets the database find orders by product without a join.',
            art: `
 orders collection
 {
   _id: "o-981",
   user: { id: 42, name: "Asha" },   <- embedded
   items: [
     { sku: "A1", qty: 2 },          <- array
     { sku: "B7", qty: 1 }
   ],
   status: "paid"
 }
 index on items.sku -> find orders by product
 read the whole order in 1 fetch, no join
`,
          },
          pros: [
            'Natural fit for objects with nested parts; one read returns the whole aggregate.',
            'Flexible schema: new fields roll out without a migration.',
            'Rich queries and secondary indexes on fields, unlike a pure key-value store.',
          ],
          cons: [
            'Documents have a size limit (16 MiB in MongoDB) and big documents are slow to rewrite.',
            'Data shared across many documents is duplicated or needs application-side joins.',
            'Schema flexibility shifts validation to the application unless rules are enforced.',
          ],
          useCases: [
            'Product catalogs where each category has different attributes.',
            'User profiles and content management records.',
            'Mobile backends that store one screen’s data as one document.',
          ],
          avoidWhen: 'The data is highly relational with many-to-many links that change often; joins in SQL are simpler.',
        },
        {
          name: 'Wide-column store',
          plain: 'Group rows into partitions that are sorted by a clustering key, so “all events for X, in order” is one sequential read.',
          how: [
            'Primary key = partition key (which nodes) + clustering columns (sort order inside the partition).',
            'Rows in a partition are stored together on disk, sorted, in LSM SSTables.',
            'Queries must give the partition key; ranges and `LIMIT` work on the clustering key.',
            'Cassandra, ScyllaDB, HBase and Bigtable use this model, with different replication designs.',
          ],
          diagram: {
            title: 'Partition key plus clustering key',
            alt: 'A messages table has partition key channel_id and day, and clustering key message time descending. All messages for one channel and day are stored together, newest first, so the latest 50 is a single slice.',
            art: `
 PRIMARY KEY ((channel_id, day), ts DESC)
 partition ("c9", 2026-05-01)  -> node B, D, F
 +-----------+------------------------+
 | ts        | author | text          |
 +-----------+------------------------+
 | 10:59:58  | u4     | "ship it"     | <- newest
 | 10:59:41  | u2     | "lgtm"        |
 | ...       | ...    | ...           |
 | 00:00:03  | u9     | "morning"     |
 +-----------+------------------------+
 "latest 50" = one partition, one slice
`,
          },
          pros: [
            'Very high write throughput (sequential LSM writes) across many nodes.',
            'Ordered range reads inside a partition: time lines, feeds, logs.',
            'Linear scale-out and multi-datacenter replication (Cassandra).',
          ],
          cons: [
            'Queries are fixed by the primary key; new questions need new tables.',
            'Partitions that grow without bound hurt reads, repair and compaction.',
            'Deletes create tombstones that slow reads until compaction purges them.',
          ],
          useCases: [
            'Chat messages, activity feeds and notification inboxes.',
            'IoT and metrics ingestion bucketed by device and time.',
            'Large, sparse tables read by row-key ranges (the Bigtable and HBase model).',
          ],
          avoidWhen: 'Access patterns are unknown or change often, or you need multi-row transactions.',
        },
        {
          name: 'Graph database',
          plain: 'Store things as nodes and the links between them as first-class relationships, so “friends of friends” is a walk, not a pile of joins.',
          how: [
            'Data is stored as nodes, relationships and properties (the property-graph model).',
            'A traversal follows stored relationships from node to node instead of joining tables on keys.',
            'Queries describe patterns to match, for example `(a)-[:FOLLOWS]->(b)`.',
          ],
          diagram: {
            title: 'Two-hop traversal',
            alt: 'Asha follows Ben and Chen. Ben follows Dev, and Chen follows Dev and Eli. A two-hop query from Asha reaches Dev and Eli by walking relationships instead of joining tables.',
            art: `
         (Asha)
        /      \\
  FOLLOWS     FOLLOWS
      v          v
   (Ben)       (Chen)
      \\        /    \\
   FOLLOWS  FOLLOWS  FOLLOWS
        v    v         v
        (Dev)        (Eli)
 2 hops from Asha: {Dev, Eli}
 cost ~ edges walked, not table size
`,
          },
          pros: [
            'Multi-hop questions (paths, recommendations, fraud rings) are short queries and fast traversals.',
            'Schema follows the whiteboard model of the domain.',
          ],
          cons: [
            'Harder to shard: a traversal that crosses machines is slow.',
            'Supernodes (one account with millions of edges) make some traversals explode.',
            'Smaller ecosystem and fewer people know the query languages.',
          ],
          useCases: [
            'Fraud detection: accounts that share devices, cards or addresses.',
            'Recommendation and “people you may know” candidate generation.',
            'Network, dependency and access-permission graphs.',
          ],
          avoidWhen: 'Queries are mostly single-entity lookups or big aggregations; a key-value or column store is cheaper.',
        },
        {
          name: 'Time-series database',
          plain: 'Store numbers stamped with time, append-only, in compressed blocks by time range, so recent data is fast and old data is cheap to drop.',
          how: [
            'A series is identified by a metric name plus labels (for example `http_requests_total{route="/pay"}`).',
            'Samples are appended to an in-memory head plus a write-ahead log, then cut into time blocks (two-hour blocks in Prometheus).',
            'Blocks are compacted and compressed; whole blocks are deleted when they pass retention.',
            'Queries aggregate over time windows: rate, sum, percentiles.',
          ],
          diagram: {
            title: 'Time-blocked storage',
            alt: 'Incoming samples go to an in-memory head block with a WAL. Every two hours the head is cut into a block on disk. Older blocks are merged into larger blocks and dropped as a whole once they pass retention.',
            art: `
 samples (t, value) for series {job="api"}
        |
        v
 [ head block in RAM + WAL ]  last ~2 h
        | cut every 2 h
        v
 [2h][2h][2h] -> compact -> [ 6h ] [ 6h ] ...
 <------------ retention (e.g. 15 d) ------->
 oldest block past retention: delete file
 (no per-row deletes, no tombstones)
`,
          },
          pros: [
            'High ingest rates and strong compression for regular numeric samples.',
            'Retention is cheap: drop whole blocks instead of deleting rows.',
            'Built-in time functions (rate, downsampling, windows).',
          ],
          cons: [
            'High cardinality (labels such as user id) multiplies series and memory.',
            'Poor fit for updates, deletes of single points or relational queries.',
          ],
          useCases: ['Service metrics and alerting with Prometheus.', 'Sensor telemetry, trading ticks and capacity dashboards.'],
          avoidWhen: 'Each “point” is a business record with many fields and updates; use a document or wide-column store.',
        },
      ],
    },
    {
      name: 'Replication and consistency: how copies agree',
      intro:
        'Every distributed NoSQL store keeps N copies and must decide who accepts writes and how many copies must answer. Know both families (leaderless Dynamo style and leader-per-partition) and the repair machinery that makes eventual consistency converge.',
      strategies: [
        {
          name: 'Tunable quorum reads and writes (N, R, W)',
          plain: 'For each request, choose how many of the N copies must confirm a write (W) or answer a read (R).',
          how: [
            'The coordinator sends the write to all N replicas and replies after W acks.',
            'A read asks R replicas and returns the value with the newest timestamp.',
            'If R + W > N, the read set and the last successful write set share at least one replica.',
            'Common settings for N = 3: `QUORUM`/`QUORUM` (2+2), `ONE`/`ONE` for speed, `LOCAL_QUORUM` per datacenter.',
          ],
          diagram: {
            title: 'Why R + W > N overlaps',
            alt: 'Three replicas A, B and C. A write with W equals 2 reached A and B. A read with R equals 2 asks B and C. B is in both sets, so the read sees the new value. With R equals 1 the read could ask only C and miss it.',
            art: `
 N = 3 replicas:    A      B      C
 write W=2:        [v2]   [v2]   [v1]  (C lagging)
 read  R=2 asks:           ^      ^
                     B has v2 -> newest wins: v2
 read  R=1 asks:                  ^
                     only C -> stale v1
 lab (0-40 ms lag, read 5 ms after ack):
   W=1 R=1 stale 54%   W=2 R=2 stale 0%
`,
          },
          pros: [
            'One cluster serves both fast-and-loose and stricter requests.',
            'Quorum on both sides survives one replica down out of three with no stale reads in the simple model.',
            '`LOCAL_QUORUM` keeps latency inside one region while still overlapping locally.',
          ],
          cons: [
            'R + W > N is not linearizability: concurrent writes, sloppy quorums and clock-based LWW can still surprise you.',
            'Higher R or W means higher tail latency (wait for the slower replica).',
            'Easy to misconfigure per query; a stray `ONE` read silently returns stale data.',
          ],
          useCases: [
            'Cassandra tables where most reads are `LOCAL_QUORUM` and analytics jobs read at `ONE`.',
            'User profile reads that tolerate slight staleness at `ONE` while writes use `QUORUM`.',
          ],
          avoidWhen: 'You need compare-and-set or uniqueness across concurrent writers; quorums alone do not give that.',
        },
        {
          name: 'Leader per partition (replica set or Raft group)',
          plain: 'Each partition has one leader that orders all writes, and followers copy the leader’s log.',
          how: [
            'Writes go to the partition leader, which appends to its log and replicates to followers.',
            'The write is committed once a majority has it (MongoDB `w: "majority"`, Raft commit index).',
            'Reads from the leader see the latest committed data; follower reads may lag.',
            'If the leader fails, followers elect a new one; uncommitted writes on the old leader may be rolled back.',
          ],
          diagram: {
            title: 'Leader-ordered writes',
            alt: 'A client writes to the leader of partition 3. The leader appends entry 57 to its log and sends it to two followers. When one follower acknowledges, a majority of two out of three holds it, so the leader commits and replies.',
            art: `
 client --write--> [ LEADER p3 ] log: ..55 56 57
                     |        \\
             append 57        append 57
                     v          v
               [follower]   [follower]
               log ..57 ok  log ..56 (slow)
 majority (2 of 3) has 57 -> commit -> reply
 leader dies? followers elect; entries not on
 a majority may be rolled back
`,
          },
          pros: [
            'Clear write order per partition: no sibling versions or LWW surprises.',
            'Read-your-writes from the leader; conditional updates are simple.',
            'Majority commit survives a minority of replicas failing.',
          ],
          cons: [
            'A leader election pauses writes on that partition for a few seconds (typical).',
            'All writes for a partition go through one node, so hot partitions hit the leader.',
            'Cross-region writes pay a round trip to the leader’s region.',
          ],
          useCases: [
            'MongoDB replica sets and sharded clusters.',
            'Records that need read-your-writes and simple conditional updates, such as account settings.',
            'Raft-based key-value stores, where each key range is its own consensus group.',
          ],
          avoidWhen: 'Every region must accept writes locally with low latency during a network partition.',
        },
        {
          name: 'Sloppy quorum with hinted handoff',
          plain: 'When a replica is down, another node accepts its writes and keeps a note to hand them over later.',
          how: [
            'The coordinator cannot reach replica C, so it stores a **hint** for C locally (Cassandra) or on the next healthy node (Dynamo paper).',
            'The write can still meet its consistency level from the remaining replicas.',
            'When gossip sees C come back, the hints are replayed to C.',
            'Hints are kept only for a window (Cassandra `max_hint_window_in_ms`, default 3 h); after that, repair is needed.',
          ],
          diagram: {
            title: 'Hinted handoff while a replica is down',
            alt: 'Replica C is down. The coordinator writes to A and B and stores a hint for C. When C returns, the coordinator replays the hint. If C stays down longer than the hint window, the hint is dropped and only repair can fix C.',
            art: `
 write k=v2 -> coordinator
               |--> A  ok
               |--> B  ok
               x--> C  DOWN -> keep hint "C: k=v2"
 ... 10 min later C rejoins (gossip) ...
 coordinator --replay hint--> C  now has v2
 C down longer than the hint window (3 h)?
   hint dropped -> run repair before trusting C
`,
          },
          pros: ['Keeps writes available through short node outages and restarts.', 'Shrinks the amount of repair needed after rolling restarts.'],
          cons: [
            'Best effort: hints can be lost if the coordinator dies too.',
            'A pile of hints after a long outage adds load to the returning node.',
            'In a true sloppy quorum, the W acks may not be on the key’s home replicas, so R + W > N overlap is weakened.',
          ],
          useCases: ['Rolling restarts and short node failures in Cassandra or ScyllaDB.', 'Write-always workloads such as carts and event ingestion.'],
          avoidWhen: 'You treat hints as durability; for long outages plan repair, not hints.',
        },
        {
          name: 'Read repair and Merkle-tree anti-entropy',
          plain: 'Fix stale replicas either when a read notices a difference, or by comparing compact hash summaries of whole ranges in the background.',
          how: [
            '**Read repair**: a read that sees different versions returns the newest and writes it back to the stale replicas.',
            '**Anti-entropy repair**: each replica builds a Merkle tree (hashes of hashes) of a token range.',
            'Replicas compare trees from the root down and stream only the ranges whose hashes differ.',
            'Run full repair on every range more often than the tombstone grace period (`gc_grace_seconds`) to stop deleted data returning.',
          ],
          diagram: {
            title: 'Merkle trees find the differing range',
            alt: 'Two replicas build hash trees over the same token range. Root hashes differ, so they compare children: the left halves match, the right halves differ. Going down, only one small leaf range differs, and only that range is streamed.',
            art: `
 replica A              replica B
   [h 9f]       !=        [h 3c]
   /    \\                 /    \\
 [h12] [h7a]   vs     [h12] [h40]
  same   |                    |
        / \\                  / \\
     [h1] [h2]            [h1] [h8]
      same  differs -> stream only leaf 2 range
 cost ~ log(ranges) hash compares + 1 small stream
`,
          },
          pros: [
            'Read repair fixes hot keys for free as they are read.',
            'Merkle comparison moves little data when replicas mostly agree.',
            'Repair is the only defence against data missed beyond the hint window.',
          ],
          cons: [
            'Repair is heavy on CPU, disk and network; schedule it (full or incremental repair) and throttle it.',
            'Cold keys are never read-repaired; only full repair reaches them.',
          ],
          useCases: ['Weekly or more frequent repair schedules in Cassandra clusters.', 'After a node returns from a long outage or a disk replacement.'],
          avoidWhen: 'The store is leader-based with log replication; followers catch up from the log instead.',
        },
        {
          name: 'Lightweight transactions (compare-and-set)',
          plain:
            'Make a write conditional (“only if it does not exist” or “only if version is still 7”) so concurrent writers cannot silently overwrite each other.',
          how: [
            'Cassandra: `INSERT ... IF NOT EXISTS` or `UPDATE ... IF version = 7` runs a Paxos round among replicas.',
            'DynamoDB: a `ConditionExpression` on `PutItem` or `UpdateItem`; if the condition is false the write is rejected (“The conditional request failed”).',
            'MongoDB: `updateOne` with the version in the filter; 0 matched means someone else won.',
            'The loser re-reads and retries, or reports a conflict to the user.',
          ],
          diagram: {
            title: 'Two writers, one conditional update',
            alt: 'Writers X and Y both read version 7. X writes “set 8 if version is 7” and succeeds. Y sends the same condition but the version is now 8, so its write is rejected and Y re-reads and retries.',
            art: `
 X: read  (balance 50, v7)
 Y: read  (balance 50, v7)
 X: UPDATE ... SET bal=40, v=8 IF v=7  -> applied
 Y: UPDATE ... SET bal=30, v=8 IF v=7  -> rejected
 Y: re-read (40, v8), retry IF v=8     -> applied
 lab: blind writes lost 794 of 2000 increments;
      conditional writes lost 0 (1067 retries)
`,
          },
          pros: ['Stops lost updates and enforces uniqueness (usernames, idempotency keys).', 'No external lock service needed.'],
          cons: [
            'Cassandra LWT uses Paxos, which the docs call a non-negligible cost, so use it sparingly.',
            'Contended keys cause retry storms; design so conflicts are rare.',
            'Only covers one partition or item (multi-item changes need a transaction API).',
          ],
          useCases: [
            'Claiming a unique username or an idempotency key.',
            'Optimistic locking on a document with a `version` field.',
            'Seat or inventory reservation on one item.',
          ],
          avoidWhen: 'The key is written thousands of times per second by many clients; restructure (sharded counters, append-only events) instead.',
        },
      ],
    },
    {
      name: 'Data modelling: design keys from the queries',
      intro:
        'In NoSQL the schema is the list of access patterns. Write the queries first, then pick keys so each query hits one partition, spreads load evenly and keeps partitions bounded. These are the moves interviewers look for.',
      strategies: [
        {
          name: 'Partition key plus sort key design',
          plain: 'Pick a partition key that spreads load across many values and a sort key that orders items for the range queries you need.',
          how: [
            'List access patterns with their rates: “orders for user, newest first, 20 per page”.',
            'Partition key = the thing every query filters on with equality and that has many distinct, evenly used values (`user_id`).',
            'Sort key = what the query ranges or orders by (`order_ts`, or a composite such as `ORDER#2026-05-01#o-981`).',
            'Check the busiest key against the per-partition limit (DynamoDB: 3,000 read units and 1,000 write units per second).',
          ],
          diagram: {
            title: 'Good and bad partition keys',
            alt: 'With partition key status, all writes go to two values, paid and shipped, so two partitions are hot. With partition key user_id, writes spread across millions of values and every partition gets a small share.',
            art: `
 PK = status        (2-3 distinct values)
   "paid"    ####################  HOT
   "shipped" ##########            HOT
   "refund"  #
 PK = user_id       (millions of values)
   u1 #  u2 #  u3 #  u4 #  u5 #  ...  even
 SK = order_ts -> "latest 20 orders" = 1 Query
`,
          },
          pros: ['Every main query is a single-partition `Query` with predictable latency.', 'Even key distribution lets the store scale out partitions.'],
          cons: ['Queries not planned for need new indexes or tables.', 'Changing the key later means migrating data.'],
          useCases: ['Order history per user.', 'Device readings per device and time.', 'Comments per post, sorted by time.'],
          avoidWhen: 'The access patterns are still unknown; start relational until they settle.',
        },
        {
          name: 'Single-table design',
          plain: 'Store several entity types in one DynamoDB table with generic keys, so related items share a partition and one query returns them together.',
          how: [
            'Use generic key names (`PK`, `SK`) and prefix values by type: `USER#42`, `ORDER#981`.',
            'Put a user and that user’s orders under the same `PK` so one `Query` fetches the user plus recent orders.',
            'Add overloaded GSIs (`GSI1PK`, `GSI1SK`) for the other access patterns.',
            'AWS guidance: keep as few tables as possible, with exceptions for high-volume time series or very different access patterns.',
          ],
          diagram: {
            title: 'One partition, two entity types',
            alt: 'Partition USER#42 contains a profile item with sort key PROFILE and order items with sort keys ORDER#2026-05-01 and ORDER#2026-04-12. One Query on PK USER#42 returns the profile and orders in sort order.',
            art: `
 table: app  (PK, SK)
 PK=USER#42 +----------------------+----------+
            | SK                   | attrs    |
            +----------------------+----------+
            | ORDER#2026-05-01#981 | total 40 |
            | ORDER#2026-04-12#977 | total 12 |
            | PROFILE              | name Asha|
            +----------------------+----------+
 Query PK=USER#42 -> profile + orders, 1 call
 GSI1: PK=ORDER#981 -> find order by its id
`,
          },
          pros: ['“Pre-joined” reads: one request instead of several.', 'Fewer tables to provision, secure and monitor.'],
          cons: [
            'Hard to read and to change; the design is tied to today’s queries.',
            'Analytics and exports are awkward (one table full of mixed item shapes).',
            'Mistakes in key overloading are hard to undo.',
          ],
          useCases: [
            'A service with a stable set of entity relationships (user, orders, addresses).',
            'Latency-sensitive APIs where each page should be one DynamoDB call.',
          ],
          avoidWhen: 'Entities have very different traffic or retention, or the team needs flexible ad-hoc queries.',
        },
        {
          name: 'Denormalized query tables (one table per query)',
          plain: 'Write the same data into several tables, each keyed for one query, instead of joining at read time.',
          how: [
            'For each access pattern, create a table whose primary key answers it directly: `videos_by_user`, `videos_by_tag`.',
            'On write, update every table (batch, or an event stream / change data capture).',
            'Accept that the copies are eventually consistent with each other.',
            'Rebuild a table from the source of truth if it drifts.',
          ],
          diagram: {
            title: 'One write, two query tables',
            alt: 'An upload service writes a video record to videos_by_user and videos_by_tag. Each table is keyed for its own query, so both reads are single-partition. A drift check compares them with the source of truth.',
            art: `
 upload video v7 (user u1, tags cats, funny)
        |
        +--> videos_by_user  PK=u1   SK=ts
        |                    v7 ...
        +--> videos_by_tag   PK=cats SK=ts  v7
        +--> videos_by_tag   PK=funny SK=ts v7
 read "u1's videos"   -> 1 partition
 read "#cats newest"  -> 1 partition
`,
          },
          pros: ['Each read is a cheap single-partition slice.', 'Write throughput scales, since each table is independent.'],
          cons: [
            'More storage and more write cost per item (one write per table).',
            'Partial failures leave tables out of step; you need retries or a stream.',
          ],
          useCases: ['Cassandra data models (“query-first” design).', 'Feeds and lists that are read far more than written.'],
          avoidWhen: 'Data changes constantly and every copy must agree instantly.',
        },
        {
          name: 'Time-bucketed partition keys',
          plain: 'Add a time bucket (day, hour) to the partition key so that one busy entity’s data is split into bounded partitions.',
          how: [
            'Estimate bytes per entity per day; pick a bucket so each partition stays small (tens to hundreds of MB, typical target).',
            'Partition key `(channel_id, day)`; clustering key `ts DESC`.',
            'Reads for “latest 50” start at today’s bucket and walk back if needed.',
            'With TTL data, align buckets with Cassandra `TimeWindowCompactionStrategy` windows so whole SSTables expire.',
          ],
          diagram: {
            title: 'Unbounded vs bucketed partitions',
            alt: 'Without a bucket, one channel’s partition grows forever, reaching hundreds of GB in a year at 50 messages per second. With a day bucket each partition holds about 864 MB, and with an hour bucket about 36 MB.',
            art: `
 PK = channel_id         [=========== ... ==>
                          315 GB after 1 year
 PK = (channel_id, day)  [==][==][==][==]
                          864 MB each
 PK = (channel_id, hour) [][][][][][][][][]
                          36 MB each
 (lab: 50 msgs/s x 200 B, one busy channel)
`,
          },
          pros: ['Keeps partitions bounded, so compaction, repair and reads stay fast.', 'Old buckets can expire as a unit.'],
          cons: [
            'Range queries that cross buckets need several queries.',
            'Quiet entities get many tiny partitions; you may need different bucket sizes per tier.',
          ],
          useCases: ['Chat channels, IoT devices and per-user activity logs.', 'Any append-heavy entity whose data grows with time.'],
          avoidWhen: 'Each entity’s total data is small and bounded (a user profile).',
        },
        {
          name: 'Write sharding of hot keys',
          plain: 'Split one very busy key into several keys with a suffix, spread writes across them, and merge on read.',
          how: [
            'Append a suffix to the key: `2026-12-02#1` … `2026-12-02#10` (random, or computed from an attribute).',
            'Reads query every suffix and combine (scatter-gather), or a computed suffix lets readers find one item directly.',
            'Size the suffix count from rate ÷ per-partition limit, with headroom.',
          ],
          diagram: {
            title: 'One hot key into ten',
            alt: 'Five thousand writes per second to key 2026-12-02 exceed a 1,000 per second partition limit. With ten random suffixes each key gets about 500 writes per second and nothing is throttled; reads must fan out to ten keys.',
            art: `
 5,000 writes/s -> "2026-12-02"   limit 1,000/s
                     80% throttled (lab)
 add suffix 1..10:
   "2026-12-02#1"  ~500/s
   "2026-12-02#2"  ~500/s
   ...                        0% throttled (lab)
   "2026-12-02#10" ~500/s
 read: query #1..#10 and merge (10x read calls)
`,
          },
          pros: ['Removes a single-partition throughput ceiling.', 'Simple to add for counters, leaderboards and daily buckets.'],
          cons: [
            'Reads fan out across all suffixes, multiplying read cost and latency.',
            'Too few suffixes still throttle; the lab shows 5 suffixes still near the limit.',
          ],
          useCases: ['Global daily counters and event logs keyed by date.', 'Vote and like counters on viral items.'],
          avoidWhen: 'The hot traffic is reads of one item; cache it instead of splitting it.',
        },
        {
          name: 'Local and global secondary indexes',
          plain: 'Let the store maintain a second copy of the data keyed differently, so you can query by another attribute.',
          how: [
            '**Local secondary index (LSI)**: same partition key, different sort key; stored with the base partition.',
            '**Global secondary index (GSI)**: any partition key; a separate structure updated asynchronously.',
            'DynamoDB: LSI and table reads can be strongly consistent; GSI reads are always eventually consistent.',
            'DynamoDB limits LSI tables to 10 GB per partition key value (base items plus index items).',
          ],
          diagram: {
            title: 'LSI vs GSI',
            alt: 'The base table is keyed by user and order time. An LSI keeps the same user partition but sorts by total. A GSI is keyed by status and is filled asynchronously from the base table, so a read just after a write may not see the new item.',
            art: `
 base:  PK=user   SK=order_ts
   |
   +-- LSI: PK=user   SK=total     same partition,
   |                               sync, 10 GB/PK
   |
   +~~ GSI: PK=status SK=order_ts  separate,
        (async copy)               eventually
                                   consistent
 write order -> base ok -> GSI catches up (ms+)
`,
          },
          pros: ['Adds a new access pattern without writing a second table by hand.', 'GSIs can be added to existing DynamoDB tables.'],
          cons: [
            'Every index adds write cost: each base write may update each index.',
            'GSI reads can be stale; a slow GSI can throttle base-table writes.',
            'LSIs cap the size of an item collection.',
          ],
          useCases: ['Look up an order by its id (GSI) while the table is keyed by user.', 'Sort a user’s items by a second attribute (LSI).'],
          avoidWhen: 'The new query is rare or analytical; export to a warehouse instead of indexing the hot table.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Full scans on the request path (Scan or ALLOW FILTERING)',
      plain:
        'A query that does not give the partition key reads every partition in the cluster. It works in testing on 1,000 items and falls over at 1 billion.',
      symptom: 'One endpoint’s latency grows with table size; read units or CPU climb on every node at once; timeouts on unrelated queries.',
      detect:
        'Alert on DynamoDB `Scan` calls from online services (CloudTrail / client metrics) and on consumed read units per operation; in Cassandra, log and alert on queries using `ALLOW FILTERING` and on coordinator read latency across all nodes.',
      prevent:
        'Design a table or index for every online access pattern; ban `Scan` and `ALLOW FILTERING` in service code reviews and lint rules; send analytics to an export or warehouse.',
      fix: 'Add a GSI or a query table keyed for the pattern, backfill it, then switch reads; rate-limit the scan job meanwhile.',
      diagram: {
        title: 'Keyed query vs scan',
        alt: 'A keyed query goes to one partition on three replicas. A query that filters on a non-key column has to visit every partition on every node and discard most rows.',
        art: `
 Query PK=u42            Scan WHERE color='red'
      |                        |
      v                  +--+--+--+--+--+--+
   [p17] -> 20 rows      v  v  v  v  v  v  v
                        p1 p2 p3 ... p9999
   cost ~ rows returned  cost ~ whole table
                         (most rows thrown away)
`,
      },
    },
    {
      name: 'Lost update from blind writes',
      plain: 'Two clients read the same item, change it in memory and write it back. The second write silently replaces the first, so one change disappears.',
      symptom: 'Counters, balances or arrays end up lower or shorter than the number of operations; users report “my change vanished”.',
      detect:
        'Reconcile against an event log (expected vs stored totals); track the version attribute: two writes with the same base version indicate a race; in tests, run concurrent clients and compare totals (the lab lost 794 of 2,000 increments).',
      prevent:
        'Use atomic operations (`ADD`, `$inc`, counter columns) or conditional writes on a `version` attribute (DynamoDB condition expressions, Cassandra `IF`, MongoDB filter on version).',
      fix: 'Rebuild the affected values from the event log or source of truth, then deploy conditional writes with retry and jitter.',
    },
    {
      name: 'Quorum unavailable after two replicas fail',
      plain:
        'With 3 copies, `QUORUM` needs 2. Lose two nodes that share some ranges and those ranges reject quorum reads and writes, even though most of the cluster is up.',
      symptom:
        'Unavailable errors or timeouts for some keys only; error rate equals the share of ranges whose replicas are mostly down (the lab: 18.8% of partitions with 2 of 6 nodes down).',
      detect:
        'Alert on nodes down per rack or zone, not just per cluster; per-range replica availability from `nodetool status` or the operator; client-side unavailable error rate by consistency level.',
      prevent:
        'Spread replicas across racks or zones (`NetworkTopologyStrategy`) so one failure domain holds at most one copy; avoid maintenance on two nodes at once; consider RF=5 for critical data.',
      fix: 'Restore a node quickly; if a write must not wait, a temporary downgrade to `ONE` is a conscious decision that is followed by repair.',
      diagram: {
        title: 'Two of six nodes down, RF = 3',
        alt: 'Six nodes on a ring with three copies per range. Nodes 1 and 4 are down. Ranges whose three replicas include both down nodes have only one live copy, so QUORUM fails there; other ranges still have two live copies.',
        art: `
 ring of 6, RF=3, n1 and n4 DOWN
 range X: replicas n0 n1 n2 -> 2 alive, QUORUM ok
 range Y: replicas n1 n3 n4 -> 1 alive, QUORUM FAIL
 range Z: replicas n2 n3 n5 -> 3 alive, QUORUM ok
 lab: QUORUM ok 81.2% of partitions, ONE ok 100%
 fix: replicas in 3 zones -> 2 nodes in 1 zone
      down still leaves 2 live copies per range
`,
      },
    },
    {
      name: 'Item or document size limit exceeded',
      plain: 'An item keeps growing (a list of followers, a cart history, embedded comments) until the database refuses the write.',
      symptom: 'Writes for a few large items start failing with validation errors; their reads and updates also get slower and costlier as size grows.',
      detect:
        'Track item size percentiles and the largest items per table (sample on write); alert well before the limit: DynamoDB items max 400 KB, MongoDB documents max 16 MiB.',
      prevent:
        'Bound arrays by design; move unbounded children into their own items keyed by parent id plus sort key; store blobs in object storage and keep a pointer.',
      fix: 'Split the oversized item into child items with a migration that writes children first, then trims the parent.',
    },
    {
      name: 'Schema drift in schemaless documents',
      plain:
        'Different app versions write the same field with different names or types (`price` as number vs string). Nothing fails on write; readers break later.',
      symptom: 'Sporadic deserialization errors, null values in reports, queries and indexes that silently skip documents of the “wrong” shape.',
      detect:
        'Profile the collection: counts of each type per field and of documents missing required fields; contract tests that read production samples; error rate by app version.',
      prevent:
        'Version documents (`schema_version`), validate on write in a shared data-access layer or with database validation rules, and make readers tolerant of old versions.',
      fix: 'Write a background migration that upgrades old versions in batches, then remove the fallback reader code.',
    },
    {
      name: 'Clock skew between writers reorders updates',
      plain: 'Last-write-wins picks the value with the highest timestamp. If one coordinator’s or client’s clock is ahead, its older write beats a newer one.',
      symptom: 'An update “does not stick”: reads return an older value even after a successful later write; deletes that do not delete.',
      detect:
        'Alert on NTP offset per node; in Cassandra compare `WRITETIME(col)` with the app’s own event time for suspicious keys; watch writes with timestamps in the future.',
      prevent:
        'Tight clock sync on all nodes and clients; do not set `USING TIMESTAMP` from app clocks unless they are trusted; use conditional writes or a leader-based store where order matters.',
      fix: 'Rewrite the affected rows with a corrected timestamp (higher than the bad one), then fix the clock source.',
      diagram: {
        title: 'A fast clock wins the tie-break',
        alt: 'Coordinator A has a clock 2 seconds ahead. It writes v1 with timestamp 12:00:05. Coordinator B writes v2 later in real time but with timestamp 12:00:04. Last-write-wins keeps v1 even though v2 is newer.',
        art: `
 real time ->      t=1            t=2
 coord A (+2 s):   write v1
                   ts 12:00:05
 coord B (ok):                    write v2
                                  ts 12:00:04
 LWW per cell keeps max ts -> v1 (older!)
 reads return v1; v2 was "lost" silently
`,
      },
    },
    {
      name: 'Expired items still returned after TTL',
      plain:
        'TTL deletes are background work. DynamoDB deletes expired items “within a few days” of expiry, so a read can still return an item whose time has passed.',
      symptom: 'Expired sessions or offers still visible; counts of “active” items higher than expected; storage not dropping right after expiry.',
      detect: 'Count items returned with `expires_at < now` in reads; track TTL deletion metrics and storage size against the expected expiry curve.',
      prevent: 'Filter on the expiry attribute in every read (AWS recommends filter expressions), and never rely on TTL for security-sensitive expiry.',
      fix: 'Add the read-time filter, and for urgent cases delete explicitly with a batch job instead of waiting for TTL.',
    },
  ],
  matrix: {
    caption: 'Approximate, typical behaviour; real numbers depend on product, item size and cluster.',
    rows: [
      {
        strategy: 'Key-value store',
        latency: 'Single-digit ms or less',
        consistency: 'Per product; often tunable',
        complexity: 'Low',
        cost: 'Low per request',
        bestFor: 'Lookups by exact key',
      },
      {
        strategy: 'Document store',
        latency: 'Low ms',
        consistency: 'Leader per shard; majority writes',
        complexity: 'Medium',
        cost: 'Medium',
        bestFor: 'Nested aggregates, flexible fields',
      },
      {
        strategy: 'Wide-column store',
        latency: 'Low ms writes, reads vary with SSTables',
        consistency: 'Tunable per request',
        complexity: 'High (modelling, repair)',
        cost: 'Low per write',
        bestFor: 'Huge write volume, ordered partitions',
      },
      {
        strategy: 'Graph database',
        latency: 'Low ms per hop',
        consistency: 'Usually leader-based',
        complexity: 'Medium',
        cost: 'High at scale',
        bestFor: 'Multi-hop relationship queries',
      },
      {
        strategy: 'Time-series database',
        latency: 'Fast recent windows',
        consistency: 'Append-only; little contention',
        complexity: 'Low to medium',
        cost: 'Low with compression',
        bestFor: 'Metrics and telemetry',
      },
      {
        strategy: 'Tunable quorum (R + W > N)',
        latency: 'Wait for the slower of R or W',
        consistency: 'Overlapping reads; not linearizable',
        complexity: 'Medium',
        cost: 'More replica I/O',
        bestFor: 'Fresh reads without a leader',
      },
      {
        strategy: 'Leader per partition',
        latency: 'Leader round trip; failover pauses',
        consistency: 'Strong on leader',
        complexity: 'Medium',
        cost: 'Leader is the bottleneck',
        bestFor: 'Ordered writes, read-your-writes',
      },
      {
        strategy: 'Sloppy quorum + hinted handoff',
        latency: 'Low; writes keep flowing',
        consistency: 'Weaker during outages',
        complexity: 'Medium',
        cost: 'Hint storage, replay load',
        bestFor: 'Always-writable data',
      },
      {
        strategy: 'Read repair + Merkle repair',
        latency: 'Background',
        consistency: 'Converges replicas',
        complexity: 'High to operate',
        cost: 'Heavy I/O and network',
        bestFor: 'Leaderless clusters',
      },
      {
        strategy: 'Lightweight transactions',
        latency: 'Several round trips (Paxos)',
        consistency: 'Linearizable per partition',
        complexity: 'Medium',
        cost: 'Higher per write',
        bestFor: 'Uniqueness, compare-and-set',
      },
      {
        strategy: 'Partition + sort key design',
        latency: 'One-partition queries',
        consistency: 'n/a (modelling)',
        complexity: 'Medium',
        cost: 'Lowest per query',
        bestFor: 'Known access patterns',
      },
      {
        strategy: 'Single-table design',
        latency: 'One call per page',
        consistency: 'n/a (modelling)',
        complexity: 'High',
        cost: 'Low',
        bestFor: 'Stable DynamoDB APIs',
      },
      {
        strategy: 'Denormalized query tables',
        latency: 'Fast reads',
        consistency: 'Copies drift briefly',
        complexity: 'Medium',
        cost: 'Extra storage and writes',
        bestFor: 'Read-heavy feeds',
      },
      {
        strategy: 'Time-bucketed keys',
        latency: 'Fast; more queries across buckets',
        consistency: 'n/a (modelling)',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Growing per-entity data',
      },
      {
        strategy: 'Write sharding',
        latency: 'Fan-out reads',
        consistency: 'Merge on read',
        complexity: 'Medium',
        cost: 'Multiplied read cost',
        bestFor: 'Hot write keys',
      },
      {
        strategy: 'Secondary indexes (LSI/GSI)',
        latency: 'Like the table',
        consistency: 'GSI eventually consistent',
        complexity: 'Low to use',
        cost: 'Extra writes and storage',
        bestFor: 'A second query by another attribute',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'NoSQL stores replicate across machines, so a network partition forces a choice per request: answer (and risk stale or conflicting data) or refuse.',
      '**Dynamo-style (Cassandra, Dynamo paper)**: roughly **PA/EL** under PACELC. During a partition it stays available with `ONE` or sloppy quorums; otherwise it trades consistency for latency with low R and W. Raising R and W moves it towards consistency per request.',
      '**Leader per partition (MongoDB with majority writes)**: roughly **PC/EC**. The minority side cannot elect a leader, so writes there stop; reads from secondaries can be configured to trade freshness for availability.',
      'Labels are approximations: most products are tunable, and the right label depends on the consistency settings you choose per query.',
      'CAP is about partitions; the everyday trade-off is PACELC’s “else”: every extra replica you wait for adds latency even when the network is healthy.',
    ],
  },
  tools: [
    {
      name: 'Amazon DynamoDB',
      type: 'Managed cloud',
      pickWhen: 'Serverless key-value/document workloads on AWS with known access patterns and spiky traffic.',
      avoidWhen: 'You need ad-hoc queries, joins or portability off AWS.',
    },
    {
      name: 'Apache Cassandra',
      type: 'Open source',
      pickWhen: 'Write-heavy, multi-datacenter data with query-first tables and a team that can run repair and compaction.',
      avoidWhen: 'Small data, many ad-hoc queries, or no capacity to operate a cluster.',
    },
    {
      name: 'MongoDB Atlas',
      type: 'Managed cloud',
      pickWhen: 'Document data with secondary indexes and rich queries, with sharding when it grows.',
      avoidWhen: 'Highly relational data with many cross-document transactions.',
    },
    {
      name: 'Google Cloud Bigtable',
      type: 'Managed cloud',
      pickWhen: 'Very large wide-column tables on GCP read by row-key ranges (time series, analytics serving).',
      avoidWhen: 'Small datasets or queries that need secondary indexes.',
    },
    {
      name: 'Apache HBase',
      type: 'Open source',
      pickWhen: 'Wide-column storage on an existing Hadoop/HDFS platform.',
      avoidWhen: 'You do not already run HDFS and ZooKeeper-style infrastructure.',
    },
    {
      name: 'Neo4j',
      type: 'Open source',
      pickWhen: 'Relationship-heavy queries (fraud rings, recommendations, permissions).',
      avoidWhen: 'Mostly single-record lookups or very large write volumes.',
    },
    {
      name: 'Prometheus',
      type: 'Open source',
      pickWhen: 'Metrics and alerting with local time-series storage and short retention.',
      avoidWhen: 'Long-term or high-cardinality storage without a remote storage backend.',
    },
  ],
  companies: [
    {
      company: 'Amazon.com (Dynamo, 2007)',
      what: 'Amazon’s shopping cart had to stay writable and readable even with failing disks, flapping networks or lost data centers. Dynamo answered with sloppy quorums, hinted handoff and vector clocks with reconciliation on read.',
      source: { title: 'Amazon’s Dynamo (All Things Distributed, 2007)', url: 'https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html' },
    },
    {
      company: 'Amazon (why DynamoDB exists)',
      what: 'An internal review found about 70% of database operations were key-value lookups by primary key returning one row, and about 20% returned a set of rows from a single table, which pointed to a non-relational design.',
      source: { title: 'A Decade of Dynamo (All Things Distributed, 2017)', url: 'https://www.allthingsdistributed.com/2017/10/a-decade-of-dynamo.html' },
    },
    {
      company: 'Amazon Prime Day 2024',
      what: 'DynamoDB served Alexa, the Amazon.com sites and all Amazon fulfillment centers: tens of trillions of API calls over the event, peaking at 146 million requests per second with single-digit millisecond responses.',
      source: {
        title: 'How AWS powered Prime Day 2024 (AWS News Blog)',
        url: 'https://aws.amazon.com/blogs/aws/how-aws-powered-prime-day-2024-for-record-breaking-sales/',
      },
    },
  ],
  lab: {
    title: 'Quorums, hot keys, partition sizes and lost updates, simulated',
    goal: 'Run a small Dynamo-style model to see how R and W change stale reads, how many partitions survive node failures at QUORUM vs ONE, how write sharding removes throttling on a hot key, why time buckets bound partition size, and how conditional writes stop lost updates. All numbers come from a seeded simulation with made-up parameters, not from a real database.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'nosql_lab.py',
      code: `# Dynamo-style NoSQL behaviours, simulated (made-up numbers, a teaching model, not a benchmark).
import random, hashlib, bisect

rnd = random.Random(2024)

print("1) Tunable quorum, N=3: chance a read misses the latest write")
print("   (other replicas apply the write after a random 0-40 ms lag; read 5 ms after the ack)")
def stale_rate(w, r, trials=20000):
    stale = 0
    for _ in range(trials):
        lags = sorted(rnd.uniform(0, 40) for _ in range(3))
        ack_time = lags[w - 1]  # coordinator acks once W replicas have it
        t = ack_time + 5
        have = [lag <= t for lag in lags]
        picked = rnd.sample(range(3), r)
        if not any(have[i] for i in picked):
            stale += 1
    return 100.0 * stale / trials
for w, r in [(1, 1), (2, 1), (1, 2), (2, 2), (3, 1), (1, 3)]:
    tag = "R+W>N" if r + w > 3 else "R+W<=N"
    print("W=%d R=%d (%-6s): stale reads %5.1f%%" % (w, r, tag, stale_rate(w, r)))

print()
print("2) Six nodes, RF=3 on a token ring: share of partitions still usable")
def h(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)
nodes = ["n%d" % i for i in range(6)]
ring = sorted((h("%s-%d" % (n, v)), n) for n in nodes for v in range(16))
keys = [p[0] for p in ring]
def replicas(k):
    i = bisect.bisect(keys, h(k)) % len(ring)
    out = []
    while len(out) < 3:
        n = ring[i % len(ring)][1]
        if n not in out:
            out.append(n)
        i += 1
    return out
parts = ["p%d" % i for i in range(3000)]
for down in ([], ["n1"], ["n1", "n4"]):
    q = one = 0
    for p in parts:
        alive = sum(1 for n in replicas(p) if n not in down)
        q += alive >= 2
        one += alive >= 1
    print("nodes down %-12s QUORUM ok %5.1f%%   ONE ok %5.1f%%" % (",".join(down) or "none", 100.0 * q / len(parts), 100.0 * one / len(parts)))

print()
print('3) Hot partition: 5,000 writes/s to partition key "2026-12-02" (limit 1,000/s per partition)')
for suffixes in (1, 5, 10, 20):
    per = [0] * suffixes
    for _ in range(5000):
        per[rnd.randrange(suffixes)] += 1
    throttled = sum(max(0, x - 1000) for x in per)
    print("write sharding with %2d suffixes: busiest %4d/s, throttled %5.1f%%" % (suffixes, max(per), 100.0 * throttled / 5000))

print()
print("4) Partition size for one busy chat channel (50 msgs/s, 200 bytes each)")
per_day = 50 * 86400 * 200 / 1e6
print("partition key = channel_id           : %7.1f GB after 1 year" % (per_day * 365 / 1000))
print("partition key = (channel_id, day)    : %7.1f MB per partition" % per_day)
print("partition key = (channel_id, hour)   : %7.1f MB per partition" % (per_day / 24))

print()
print("5) Two clients add +1 to the same counter 1,000 times each")
def counter(mode):
    value, version = 0, 0
    retries = 0
    todo = [1] * 1000 + [2] * 1000
    rnd.shuffle(todo)
    pending = {}
    for c in todo:
        if c in pending:  # second half of a read-modify-write: write it back
            seen_val, seen_ver = pending.pop(c)
            if mode == "blind write" or seen_ver == version:
                value, version = seen_val + 1, version + 1
            else:
                retries += 1
                todo.append(c)
        else:
            pending[c] = (value, version)
            todo.append(c)
    return value, retries
for mode in ("blind write", "conditional write"):
    v, r = counter(mode)
    print("%-17s: final %4d (expected 2000), retries %d" % (mode, v, r))
print("done")`,
    },
    run: 'python3 nosql_lab.py',
    expect: [
      'W=1 R=1 (R+W<=N): stale reads  54.1%',
      'W=2 R=2 (R+W>N ): stale reads   0.0%',
      'nodes down n1,n4        QUORUM ok  81.2%   ONE ok 100.0%',
      'write sharding with  1 suffixes: busiest 5000/s, throttled  80.0%',
      'write sharding with 10 suffixes: busiest  553/s, throttled   0.0%',
      '315.4 GB after 1 year',
      'blind write      : final 1206 (expected 2000), retries 0',
      'conditional write: final 2000 (expected 2000), retries 1067',
      'done',
    ],
    sample: `1) Tunable quorum, N=3: chance a read misses the latest write
W=1 R=1 (R+W<=N): stale reads  54.1%
W=2 R=1 (R+W<=N): stale reads  22.1%
W=2 R=2 (R+W>N ): stale reads   0.0%
2) Six nodes, RF=3 on a token ring: share of partitions still usable
nodes down n1           QUORUM ok 100.0%   ONE ok 100.0%
nodes down n1,n4        QUORUM ok  81.2%   ONE ok 100.0%
3) Hot partition: 5,000 writes/s to partition key "2026-12-02" (limit 1,000/s per partition)
write sharding with  1 suffixes: busiest 5000/s, throttled  80.0%
write sharding with  5 suffixes: busiest 1035/s, throttled   1.0%
write sharding with 10 suffixes: busiest  553/s, throttled   0.0%
4) Partition size for one busy chat channel (50 msgs/s, 200 bytes each)
partition key = channel_id           :   315.4 GB after 1 year
partition key = (channel_id, day)    :   864.0 MB per partition
partition key = (channel_id, hour)   :    36.0 MB per partition
5) Two clients add +1 to the same counter 1,000 times each
blind write      : final 1206 (expected 2000), retries 0
conditional write: final 2000 (expected 2000), retries 1067
done`,
    observe: [
      'With `W=1 R=1` more than half the reads 5 ms after the ack miss the write; as soon as **R + W > N** the read set overlaps the write set and the model shows 0% stale. Real clusters add concurrent writes, clock skew and sloppy quorums, so treat 0% as “no overlap gap”, not a promise.',
      'One node down out of six costs nothing at RF=3. Two nodes down break `QUORUM` for the ranges where both were replicas (18.8% here), while `ONE` still serves every key. This is why replica placement across zones matters more than node count.',
      'A single date key at 5,000 writes/s is 80% throttled against a 1,000/s partition limit. Five suffixes is not enough (random spread puts one at 1,035/s); ten gives headroom. Reads now fan out to ten keys.',
      'An unbucketed busy channel reaches ~315 GB in one partition in a year; a day bucket keeps it under 1 GB and an hour bucket at 36 MB.',
      'Blind read-modify-write lost 794 of 2,000 increments. Conditional writes kept all 2,000 at the price of 1,067 retries, which is why hot counters should use atomic increments or sharded counters.',
    ],
    tryNext: [
      'Change the lag in section 1 from `uniform(0, 40)` to `uniform(0, 400)` and the read delay to 50 ms; see how stale reads at `W=1 R=1` change.',
      'Set RF to 5 in section 2 (`while len(out) < 5`, quorum `>= 3`) and take down three nodes.',
      'Replace the random suffix with `hash(user_id) % 10` and think about how a reader could then fetch one user’s item without fan-out.',
      'Make client 1 do 1,900 of the 2,000 increments and see how retries change when contention is lopsided.',
    ],
    realTool: {
      title: 'Try tunable consistency on a real 3-node Cassandra cluster (Docker)',
      prereqs: ['Docker with about 6 GB of free memory.', 'The official `cassandra` image from Docker Hub.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  c1:
    image: cassandra:5.0
    environment:
      CASSANDRA_CLUSTER_NAME: lab
      CASSANDRA_SEEDS: c1
      MAX_HEAP_SIZE: 512M
      HEAP_NEWSIZE: 128M
  c2:
    image: cassandra:5.0
    environment:
      CASSANDRA_CLUSTER_NAME: lab
      CASSANDRA_SEEDS: c1
      MAX_HEAP_SIZE: 512M
      HEAP_NEWSIZE: 128M
    depends_on: [c1]
  c3:
    image: cassandra:5.0
    environment:
      CASSANDRA_CLUSTER_NAME: lab
      CASSANDRA_SEEDS: c1
      MAX_HEAP_SIZE: 512M
      HEAP_NEWSIZE: 128M
    depends_on: [c1]`,
        },
        {
          name: 'lab.cql',
          lang: 'sql',
          code: `CREATE KEYSPACE IF NOT EXISTS shop
  WITH replication = {'class': 'NetworkTopologyStrategy', 'datacenter1': 3};
CREATE TABLE IF NOT EXISTS shop.carts (
  user_id text, sku text, qty int, PRIMARY KEY ((user_id), sku));
CONSISTENCY QUORUM;
INSERT INTO shop.carts (user_id, sku, qty) VALUES ('u1', 'A1', 2);
SELECT * FROM shop.carts WHERE user_id = 'u1';
INSERT INTO shop.carts (user_id, sku, qty) VALUES ('u1', 'B7', 1) IF NOT EXISTS;`,
        },
      ],
      run: [
        'docker compose up -d c1   # then wait until: docker compose exec c1 nodetool status   shows one UN line',
        'docker compose up -d c2   # wait for two UN lines, then: docker compose up -d c3   (nodes should join one at a time)',
        'docker compose exec c1 nodetool status   # wait for three UN (up, normal) lines',
        'docker compose cp lab.cql c1:/lab.cql && docker compose exec c1 cqlsh -f /lab.cql',
        'docker compose stop c3 c2 && docker compose exec c1 cqlsh -e "CONSISTENCY QUORUM; SELECT * FROM shop.carts WHERE user_id = \'u1\';"',
        'docker compose exec c1 cqlsh -e "CONSISTENCY ONE; SELECT * FROM shop.carts WHERE user_id = \'u1\';"',
      ],
      expected: [
        '`nodetool status` lists three nodes with state UN.',
        'With all nodes up, the QUORUM insert and select succeed; the `IF NOT EXISTS` insert returns an `[applied]` column.',
        'With two of three nodes stopped, the QUORUM read fails with an unavailable error, while the ONE read still returns the rows.',
      ],
    },
  },
  math: {
    question:
      'Size a DynamoDB product-catalog table for 60,000 strongly consistent reads/s of 6 KB items and 8,000 writes/s of 2.5 KB items, and check the hottest item.',
    assumptions: [
      'Read unit: one strongly consistent read per second of up to 4 KB (two eventually consistent reads); write unit: one write per second of up to 1 KB; sizes round up (AWS docs).',
      'Per-partition ceiling: 3,000 read units and 1,000 write units per second (AWS docs).',
      'The hottest item gets 5% of all reads (assumption, a flash-sale product).',
      'Traffic is otherwise spread evenly across many partition keys (assumption).',
    ],
    steps: [
      { say: 'Read units per read: 6 KB / 4 KB = 1.5, rounded up to 2', expr: '2', value: 2, unit: 'RCU per read' },
      { say: 'Total read units at peak', expr: '60000 * s1', value: 120000, unit: 'RCU/s' },
      { say: 'Write units per write: 2.5 KB / 1 KB, rounded up to 3', expr: '3', value: 3, unit: 'WCU per write' },
      { say: 'Total write units at peak', expr: '8000 * s3', value: 24000, unit: 'WCU/s' },
      { say: 'Minimum partitions to serve reads (3,000 RCU each)', expr: 's2 / 3000', value: 40, unit: 'partitions' },
      { say: 'Minimum partitions to serve writes (1,000 WCU each)', expr: 's4 / 1000', value: 24, unit: 'partitions' },
      { say: 'Read units on the hottest item (5% of reads, 2 RCU each)', expr: '60000 * 0.05 * s1', value: 6000, unit: 'RCU/s' },
      { say: 'Hot-item load vs one partition’s 3,000 RCU ceiling', expr: 's7 / 3000', value: 2, unit: 'x the partition limit' },
      { say: 'Same hot item with eventually consistent reads (half the units)', expr: 's7 / 2', value: 3000, unit: 'RCU/s' },
    ],
    answer:
      'The table needs about 120,000 RCU and 24,000 WCU, i.e. at least ~40 partitions of throughput. Spread traffic is fine, but the hot item needs 2x what one partition can serve with strong reads, and is exactly at the limit with eventually consistent reads. Put an in-memory cache in front of hot catalog items or accept eventual reads plus headroom; one item cannot be split by adding partitions.',
    sanity:
      'Check: 60,000 × 2 = 120,000 RCU over 3,000 per partition is 40; 3,000 hot reads/s × 2 RCU is 6,000, double the 3,000 ceiling. Rounding item size up is what makes 6 KB cost 2 units, not 1.5.',
  },
  practice: [
    {
      q: 'A chat app stores messages with partition key `channel_id`. Big channels now time out on reads and repair. What is the best change?',
      options: [
        'Raise the replication factor to 5',
        'Add a time bucket to the partition key, such as `(channel_id, day)`',
        'Switch reads to `ALL`',
        'Add a GSI on `channel_id`',
      ],
      answer: 1,
      why: 'The problem is unbounded partitions. A time bucket bounds each partition; more replicas or stronger reads make it worse, and a GSI with the same key has the same shape.',
    },
    {
      q: 'You need “a username can be claimed only once” in Cassandra. Which tool fits?',
      options: ['`QUORUM` writes', 'A lightweight transaction: `INSERT ... IF NOT EXISTS`', 'Hinted handoff', 'A materialized view on username'],
      answer: 1,
      why: 'Quorums do not stop two concurrent inserts; `IF NOT EXISTS` runs Paxos so only one claim is applied. Use it sparingly because of its cost.',
    },
    {
      q: 'N = 3. Which setting gives overlapping read and write sets while keeping single-node outages invisible?',
      options: ['W = 1, R = 1', 'W = 3, R = 1', 'W = 2, R = 2', 'W = 1, R = 2'],
      answer: 2,
      why: '2 + 2 > 3 so the sets overlap, and both still succeed with one replica down. W = 3 fails writes when any replica is down.',
    },
    {
      q: 'A DynamoDB table throttles on writes for the key `2026-12-02` during a sale, though the table has spare capacity. What do you do?',
      options: [
        'Write-shard the key with a suffix and merge on read',
        'Add a GSI on the date',
        'Switch to strongly consistent reads',
        'Increase the item size limit',
      ],
      answer: 0,
      why: 'One partition key value is capped near 1,000 write units/s. Spreading it across suffixes removes the ceiling; GSIs and read settings do not change write distribution.',
    },
  ],
  rapidFire: [
    {
      q: 'When is NoSQL the right call over a relational database?',
      a: 'When access patterns are known and simple (mostly by key), scale or availability needs exceed one primary, and you can live without joins and multi-row transactions on the hot path.',
    },
    {
      q: 'Does R + W > N mean strong consistency?',
      a: 'No. It means the read and write sets overlap. Concurrent writes, last-write-wins with clock skew, sloppy quorums and failed writes that partly applied can still return surprising values.',
    },
    {
      q: 'How do you pick a partition key?',
      a: 'High cardinality, evenly used, present in every main query as an equality filter, and bounded in size per value; add a sort key for ranges and a time bucket if one value grows without limit.',
    },
    {
      q: 'GSI vs LSI in DynamoDB?',
      a: 'LSI: same partition key, different sort key, strongly consistent reads allowed, 10 GB per partition key value. GSI: any key, separate capacity, always eventually consistent, can throttle base writes if under-provisioned.',
    },
    {
      q: 'Why are deletes risky in Cassandra?',
      a: 'They write tombstones that slow reads until compaction, and if a replica misses the delete and repair does not run within `gc_grace_seconds` (default 10 days), the deleted data can come back.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the storage for a shopping cart and order history service on DynamoDB for an e-commerce site.',
      level: 'SDE-2',
      clarify: [
        'Access patterns: view cart, add/remove item, checkout, list my orders newest first, look up an order by id.',
        'Traffic: average and peak (sale events), and the size of a cart and an order.',
        'Consistency: must a user always see the item they just added? Is checkout allowed to fail on a race?',
      ],
      estimate: [
        '10 million daily users, peak 20,000 cart writes/s and 50,000 reads/s during a sale (assumption).',
        'Cart item ~0.5 KB (1 WCU per write); order ~3 KB (1 RCU strongly consistent, 3 WCU per write).',
        'No single user writes more than a few times per second, so per-key limits are not a concern for carts.',
      ],
      design: [
        'Single table: `PK=USER#id`, `SK=CART#sku` for cart lines and `SK=ORDER#ts#id` for orders, so one `Query` shows cart or recent orders.',
        'GSI1 on `ORDER#id` for “look up order by id” from support tools.',
        'Checkout: a transaction that writes the order item and deletes cart lines, with a condition on inventory version.',
        'Cart lines get a TTL attribute for abandoned carts; reads filter expired items.',
      ],
      failures: [
        'Double-click checkout: an idempotency key item written with a condition that it does not exist.',
        'Sale-day hot product inventory counter: shard it or reserve stock in batches rather than one hot item.',
        'Region outage: decide whether carts need global tables (multi-Region) and accept their conflict rules.',
      ],
      tradeoffs: [
        'Single-table saves calls but makes analytics harder; export to a warehouse for reports.',
        'Strongly consistent reads for the cart cost 2x read units; eventually consistent may show a just-added item a moment late.',
      ],
      diagram: {
        title: 'Cart and orders in one table',
        alt: 'The app reads and writes one DynamoDB table. Partition USER#42 holds cart lines and orders. A GSI maps order ids to their user. Checkout is a transaction that writes the order and deletes cart lines.',
        art: `
 app --Query PK=USER#42--> [ table ]
                           PK=USER#42
                             CART#A1   qty 2
                             CART#B7   qty 1
                             ORDER#2026-05-01#981
 checkout = transaction:
   put ORDER#...  + delete CART#*  + check stock
 support --GSI1 PK=ORDER#981--> USER#42
`,
      },
      signal:
        'Starts from access patterns and per-item unit costs, uses conditions and transactions only where races matter, and names TTL lag and hot inventory as edge cases.',
    },
    {
      prompt:
        'Design telemetry storage for 5 million IoT devices that each report every 10 seconds, kept for 90 days, with “last 24 hours for device X” as the main query.',
      level: 'SDE-3',
      clarify: [
        'Query patterns besides per-device history: fleet-wide aggregates, alerts, exports?',
        'Payload size and fields; are late or duplicate readings common?',
        'Durability and freshness: can we lose a few seconds of readings during a node failure?',
        'Single region or multi-region, and is there a budget per device per month?',
      ],
      estimate: [
        '5M devices / 10 s = 500,000 writes/s steady (assumption: no batching), 200 bytes each = ~100 MB/s raw.',
        'Per day ~8.6 TB raw; 90 days ~780 TB raw before compression and before RF=3 (~2.3 PB stored).',
        'Per device per day: 8,640 readings × 200 B = ~1.7 MB, so a `(device_id, day)` partition is small and bounded.',
      ],
      design: [
        'Wide-column store (Cassandra/ScyllaDB or Bigtable). Table `readings` with `PRIMARY KEY ((device_id, day), ts)`.',
        'Write at `LOCAL_QUORUM` (or `ONE` if a few lost readings are acceptable) with client-side batching per partition.',
        'Table TTL of 90 days and time-window compaction (TWCS) with windows of a few days, so whole SSTables expire without tombstone scans.',
        'Fleet-wide aggregates go to a stream processor and a separate rollup table or time-series system, not to scans of `readings`.',
      ],
      failures: [
        'A firmware bug makes 100k devices report every 100 ms: per-device rate limits at the ingest tier.',
        'Late readings land in old windows and block SSTable expiry: reject or route very late data separately.',
        'Two nodes down in one zone: replicas across three zones keep `LOCAL_QUORUM` working.',
      ],
      tradeoffs: [
        '`ONE` writes are cheaper and more available but can lose readings during failures; `LOCAL_QUORUM` costs latency and capacity.',
        'Day buckets make “last 24 h” two partitions at most; hour buckets would make partitions tiny but queries many.',
        'Self-run Cassandra is cheaper at this scale but needs a team for repair and upgrades; a managed wide-column service shifts that to the vendor.',
      ],
      signal:
        'Derives the partition key from per-partition size math, aligns TTL with compaction, keeps aggregates off the hot table and states what data loss is acceptable.',
    },
  ],
  sources: [
    {
      title: 'DynamoDB: provisioned capacity mode (read and write units)',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/provisioned-capacity-mode.html',
    },
    {
      title: 'DynamoDB: designing partition keys to distribute workload',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html',
    },
    { title: 'DynamoDB: NoSQL design for DynamoDB', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-general-nosql-design.html' },
    { title: 'DynamoDB: global secondary indexes', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html' },
    { title: 'DynamoDB: local secondary indexes', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/LSI.html' },
    { title: 'DynamoDB: constraints (item size)', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html' },
    { title: 'DynamoDB: time to live (TTL)', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html' },
    { title: 'DynamoDB: condition expressions', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html' },
    {
      title: 'Apache Cassandra: Dynamo architecture (replication, consistency levels, repair)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html',
    },
    { title: 'Apache Cassandra: hints', url: 'https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html' },
    {
      title: 'Apache Cassandra: CQL data manipulation (LWT, ALLOW FILTERING, TIMESTAMP)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html',
    },
    {
      title: 'Apache Cassandra: compaction overview (tombstones, gc_grace_seconds, TWCS)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html',
    },
    { title: 'MongoDB: limits and thresholds', url: 'https://www.mongodb.com/docs/manual/reference/limits/' },
    { title: 'MongoDB: write concern', url: 'https://www.mongodb.com/docs/manual/reference/write-concern/' },
    { title: 'Prometheus: storage', url: 'https://prometheus.io/docs/prometheus/latest/storage/' },
  ],
};

export default c;
