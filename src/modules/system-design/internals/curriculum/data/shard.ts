import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'shard',
  eli5: {
    analogy: 'One library split across many buildings',
    story: [
      'A city library grows until one building cannot hold all the books or all the visitors. So the city opens more buildings and splits the books between them. Now each building is small and fast again.',
      'But every visitor must know which building has their book. If you split by the first letter of the author, the "S" building is packed and "X" is empty. If you split at random, a reader who wants every book by one author must visit every building.',
      'Sharding is that split for a database. Each shard holds part of the rows. The rule that picks the shard (the **shard key** and the scheme) decides almost everything: speed, hot spots, which queries are cheap and how painful growth will be.',
    ],
    mapping: [
      { everyday: 'One building of the library', technical: 'A **shard**: one database (usually a primary plus replicas) holding a subset of rows.' },
      {
        everyday: 'The rule "authors A–F go to building 1"',
        technical: 'The **partitioning scheme** (range, hash, directory, geo) applied to the **shard key**.',
      },
      {
        everyday: 'The catalogue desk that tells you the building',
        technical: 'The **router**: a smart client, a proxy such as Vitess `vtgate` or MongoDB `mongos`, or any node acting as coordinator.',
      },
      { everyday: 'One building with all the bestsellers and a queue outside', technical: 'A **hot shard**: skewed keys or a huge tenant overload one shard.' },
      { everyday: 'Opening a new building and moving shelves', technical: '**Resharding / rebalancing**: moving data to new shards while serving traffic.' },
      { everyday: 'A reader visiting every building for one query', technical: '**Scatter-gather**: a query that must ask every shard and merge the answers.' },
    ],
    terms: [
      { term: 'Shard key / partition key', means: 'The column (or columns) whose value decides which shard owns a row, such as `user_id` or `tenant_id`.' },
      { term: 'Horizontal partitioning', means: 'Splitting the rows of one table across machines. (Vertical partitioning splits columns or tables instead.)' },
      {
        term: 'Logical shard',
        means: 'A small fixed bucket of data (e.g. one of 1,024). Many logical shards live on each physical database and can be moved as units.',
      },
      { term: 'Hot spot', means: 'A shard that gets far more traffic or data than the others.' },
      { term: 'Fan-out', means: 'How many shards one request must touch. One is cheap; all of them is expensive and slow at the tail.' },
      {
        term: 'Co-location',
        means: 'Storing rows that are used together (a user and their orders) on the same shard so they can be read and changed together.',
      },
      { term: 'Shard map', means: 'The metadata that says which key ranges or buckets live on which physical database.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'A read and a cross-shard query through a routing proxy',
      alt: 'The application sends a query for one user to the router. The router hashes the user id, finds logical shard 517 in the shard map, sees it lives on database 3 and forwards the query there. A query without the shard key is sent to every shard and the router merges the results.',
      art: `
 App ---SELECT ... WHERE user_id=42---> Router
                                         | 1 hash(42) % 1024 = 517
                                         | 2 shard map: 517 -> db3
                                         v
                          [db1] [db2] [db3] [db4]
                                         ^ 3 one shard answers
 App ---SELECT ... WHERE email=x------> Router
                                         | no shard key in query!
                     .-------.------.-------.
                     v       v      v       v
                  [db1]   [db2]  [db3]   [db4]
                     '-------'------'-------'
                     4 scatter-gather: wait for the slowest,
                       merge, sort, apply LIMIT
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The **shard map** is a small table: key ranges or bucket numbers → physical database, with a version (epoch). Routers cache it; shards check the epoch on each request and reject writes for keys they no longer own, so a stale router cannot write to the wrong place.',
      },
      {
        layer: 'Disk',
        detail:
          'Each shard is a normal database with its own WAL, B-tree or LSM files and backups. Smaller shards mean faster backups, restores and index builds; keeping each shard under roughly a few hundred GB to a few TB is a common operational target (approximation, depends on hardware and restore time).',
      },
      {
        layer: 'Network',
        detail:
          'A single-shard query adds one routing hop. A scatter-gather query sends N requests and waits for the slowest, so its latency follows the tail of N servers. Cross-shard joins move rows over the network, which is why designs try hard to keep a request on one shard.',
      },
      {
        layer: 'Control plane',
        detail:
          'Something must own the shard map and moves: Vitess keeps topology in etcd/ZooKeeper/Consul, MongoDB uses config servers and a balancer, CockroachDB stores range descriptors in the database itself. Moves copy data, catch up from the change log, then flip ownership atomically.',
      },
      {
        layer: 'Protocol',
        detail:
          'Transactions are cheap inside one shard (local ACID) and expensive across shards (two-phase commit or a saga). Global unique constraints and secondary indexes either live on one shard per key, or become a separate, usually asynchronous, index.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Partitioning schemes: which shard owns a row',
      intro:
        'Every scheme answers one question: given a key, which shard? The answer trades off even load, cheap range scans and how much data moves when you add shards.',
      strategies: [
        {
          name: 'Range partitioning',
          plain: 'Give each shard a continuous slice of keys, like A–F, G–M, N–Z.',
          how: [
            'Sort the key space and cut it into ranges.',
            'Store the boundaries in the shard map.',
            'Route by finding the range that contains the key (binary search).',
            'Split a range in two when it grows too big or too hot.',
          ],
          diagram: {
            title: 'Range partitioning',
            alt: 'Keys from 0 to 4 million are cut into four ranges, each owned by one shard. New, larger ids all land in the last range.',
            art: `
 key:  0 ...... 1M ...... 2M ...... 3M ...... 4M+
       |---s1---|---s2----|---s3----|---s4------>
                                       ^ every new id
 range scan 1.2M..1.4M -> only s2        lands here
`,
          },
          pros: [
            'Range scans and ordered pagination hit one or few shards.',
            'Easy to split a hot range exactly where it is hot.',
            'Simple to reason about and to debug.',
          ],
          cons: [
            'Monotonic keys (auto-increment ids, timestamps) send all new writes to the last shard.',
            'Ranges drift out of balance; you need a splitter/balancer.',
          ],
          useCases: [
            'Time-series queries by time window (with a prefix such as device id).',
            'HBase, Bigtable and CockroachDB ranges, which split automatically.',
            'Alphabetical or geographic-code catalogues read by range.',
          ],
          avoidWhen: 'The key grows monotonically and you need even write load across shards.',
        },
        {
          name: 'Hash modulo N',
          plain: 'Hash the key and take the remainder by the number of shards.',
          how: ['Compute `h = hash(key)`.', 'Pick shard `h % N`.', 'To add a shard, N changes and almost every key gets a new home.'],
          diagram: {
            title: 'Hash mod N',
            alt: 'A key is hashed and taken modulo 4 to pick shard 2. When N becomes 5, the same key maps to a different shard, so most data must move.',
            art: `
 key "u42" -> hash = 1846 -> 1846 % 4 = 2 -> [s2]
 add a 5th shard:            1846 % 5 = 1 -> [s1]  moved!
 lab result: about 80% of keys move from 4 to 5 shards
`,
          },
          pros: ['Very even spread for well-mixed keys.', 'Stateless routing: no map lookup.'],
          cons: ['Changing N reshuffles most keys (our lab: ~80% move going 4→5).', 'Range scans become scatter-gather.'],
          useCases: ['Fixed-size clusters that never grow (rare).', 'In-process partitioning of work queues or thread pools.'],
          avoidWhen: 'The cluster will ever grow; use fixed logical partitions or consistent hashing instead.',
        },
        {
          name: 'Consistent hashing',
          plain: 'Put shards and keys on a ring; each key belongs to the next shard clockwise.',
          how: [
            'Hash each shard to many points (virtual nodes) on a ring.',
            'Hash the key onto the ring and walk clockwise to the first shard point.',
            'Adding a shard takes over only the arcs just before its points, about 1/N of the keys.',
          ],
          diagram: {
            title: 'Consistent hash ring',
            alt: 'A ring with shards A, B and C placed around it. A key lands on the ring and is owned by the next shard clockwise. A new shard D only takes keys from one arc.',
            art: `
            A
        .-' * '-.         key k -> next point clockwise
      C*         *B       k lands between A and B -> B
      |    ring   |
       '-.  *  .-'        add D between A and B:
            D             only keys in arc A..D move to D
`,
          },
          pros: ['Adding or removing a node moves roughly 1/N of keys.', 'No central map needed; every client can compute ownership.'],
          cons: ['Needs virtual nodes for even load.', 'Ownership changes are still implicit, so moving data is a background process you must manage.'],
          useCases: [
            'Dynamo-style stores: Cassandra token ring, Riak, DynamoDB partitions (internally).',
            'Distributed caches with client-side hashing (memcached ketama).',
          ],
          avoidWhen: 'You need range scans on the key, or you want explicit, auditable control over where each tenant lives.',
        },
        {
          name: 'Fixed logical partitions (hash slots)',
          plain: 'Hash keys into a fixed number of small buckets, then place buckets on machines.',
          how: [
            'Choose many more buckets than machines, e.g. 1,024 or 16,384, and never change that number.',
            'Key → `hash(key) % buckets` → bucket. Bucket → machine via a small map.',
            'To grow, move whole buckets to the new machine; keys never get re-hashed.',
          ],
          diagram: {
            title: 'Logical shards on physical hosts',
            alt: 'Keys hash into 1,024 fixed buckets. Buckets 0 to 255 live on db1, 256 to 511 on db2 and so on. Adding db5 means moving some whole buckets to it.',
            art: `
 key -> hash % 1024 -> bucket 517
 bucket map:   0-255 -> db1   256-511 -> db2
             512-767 -> db3   768-1023 -> db4
 add db5: move buckets 0-51, 256-307, 512-563 ... to db5
          (lab: 204 of 1024 buckets move = 20% of data)
`,
          },
          pros: [
            'Growth moves only the data the new node takes (the ideal 1/N).',
            'Moves are explicit units that can be copied, verified and flipped one at a time.',
            'Simple, predictable routing.',
          ],
          cons: ['Bucket count is fixed up front; too few limits future scale.', 'Needs a reliable map store and a mover tool.'],
          useCases: [
            'Redis Cluster (16,384 hash slots).',
            'Instagram and Notion: many logical shards as Postgres schemas on fewer databases.',
            'Elasticsearch primary shards (fixed per index).',
          ],
          avoidWhen: 'One key is itself too hot or too big; moving buckets cannot split a single key.',
        },
        {
          name: 'Directory (lookup) partitioning',
          plain: 'Keep a table that says exactly where each key or tenant lives.',
          how: [
            'Store `tenant_id → shard` in a small, highly available directory service.',
            'Routers cache the directory and refresh it on a version change.',
            'Move a tenant by copying its data and then updating its row in the directory.',
          ],
          diagram: {
            title: 'Directory-based routing',
            alt: 'The router looks up tenant acme in the directory, which says shard 7. Big tenants can be given their own shard by changing one directory row.',
            art: `
 request(tenant=acme) -> Router --lookup--> Directory
                                  acme   -> s7
                                  globex -> s2
                                  whale  -> s9 (dedicated)
                           |
                           v  forward to s7
`,
          },
          pros: ['Total placement freedom: isolate a whale, pin a tenant to a region.', 'Rebalancing is a per-tenant operation, easy to schedule and audit.'],
          cons: [
            'The directory is on every request path: it must be cached, replicated and fast.',
            'Extra moving part and a consistency problem during moves.',
          ],
          useCases: [
            'B2B SaaS with very uneven tenants.',
            'Data residency: EU tenants on EU shards.',
            'Slack’s older design kept each workspace on one shard.',
          ],
          avoidWhen: 'Keys are tiny and uniform (e.g. user sessions); a hash is simpler and needs no lookup.',
        },
        {
          name: 'Geo partitioning',
          plain: 'Store each user’s data in the region where that user lives.',
          how: [
            'Add a region to the key, e.g. `(region, user_id)`.',
            'Route to the region’s shards; keep a small global table of user → home region.',
            'Move a user’s data when they relocate (rare, scheduled).',
          ],
          diagram: {
            title: 'Geo partitioning',
            alt: 'EU users are stored on EU shards and US users on US shards. A global table records each user’s home region.',
            art: `
  user (home=EU) ---> [EU shards]   low latency, GDPR
  user (home=US) ---> [US shards]
  global: user_id -> home region  (small, replicated)
  cross-region query (EU<->US) = slow path, ~70-150 ms RTT
`,
          },
          pros: ['Low latency for local users.', 'Helps meet data-residency laws.'],
          cons: ['Cross-region interactions (a US user messaging an EU user) are slow or need replication.', 'Regions differ in size, so load is uneven.'],
          useCases: ['Regional SaaS deployments, ride-hailing by city, CockroachDB `REGIONAL BY ROW` tables.'],
          avoidWhen: 'Most interactions are global (e.g. a social graph across continents).',
        },
        {
          name: 'Compound (composite) key',
          plain: 'Shard by one part of the key and sort by another part inside the shard.',
          how: [
            'Choose a partition part that spreads load, e.g. `channel_id`.',
            'Add a sort part for ordered reads, e.g. `message_id` or a time bucket.',
            'Queries that give the partition part hit one shard and read in order.',
          ],
          diagram: {
            title: 'Partition key + sort key',
            alt: 'The key is made of channel id and a time bucket, which decides the shard, followed by message id for ordering within that shard.',
            art: `
 key = ( channel_id, bucket ) | message_id
        \\_ decides shard _/   \\_ order inside shard _/
 "last 50 messages in channel 9" -> one shard, one range read
`,
          },
          pros: ['Gets even spread and cheap ordered reads together.', 'Bucketing by time caps partition size.'],
          cons: ['Queries without the partition part become scatter-gather.', 'Picking the bucket size needs real traffic data.'],
          useCases: ['Chat messages by channel, IoT readings by device and day, order history by customer.'],
          avoidWhen: 'You cannot name one dominant access pattern; you may need several copies or indexes instead.',
        },
        {
          name: 'Tenant-based partitioning',
          plain: 'Keep all of one customer’s data together on the same shard.',
          how: [
            'Use `tenant_id` (workspace, org) as the shard key for every tenant table.',
            'All queries carry `tenant_id`, so they stay on one shard with local joins and transactions.',
            'Give the largest tenants their own shard or split them by a second key.',
          ],
          diagram: {
            title: 'Tenant-based sharding',
            alt: 'Small tenants share shards while one whale tenant fills a shard by itself. The lab shows the whale makes one shard hold 61 percent of the data until it is split.',
            art: `
  [s1: t1 t2 t3 t4]  [s2: t5 t6 t7]  [s3: WHALE.........]
  joins + transactions inside a tenant stay local
  lab: one whale -> biggest shard 61% (ideal 12.5%)
       split the whale by user_id -> biggest 18.8%
`,
          },
          pros: ['Local joins and ACID per tenant.', 'Natural isolation, per-tenant backup and deletion.'],
          cons: ['Tenant sizes follow a power law; whales create hot shards.', 'Cross-tenant features (shared channels) break the model.'],
          useCases: ['B2B SaaS: Notion (workspace id), Slack’s original design (workspace id), Citus multi-tenant apps.'],
          avoidWhen: 'One tenant can outgrow a single machine and you have no plan to split it.',
        },
      ],
    },
    {
      name: 'Rebalancing and resharding: how data moves as you grow',
      intro: 'You will reshard more than once. The method decides whether growth is a routine button press or a quarter-long project with downtime risk.',
      strategies: [
        {
          name: 'Move fixed partitions',
          plain: 'Grow by moving some of the existing small buckets to the new machine.',
          how: [
            'Pick buckets to move so each machine ends with about the same number.',
            'Copy a bucket (snapshot + change stream), let it catch up.',
            'Briefly block writes to that bucket, flip its map entry, unblock.',
          ],
          diagram: {
            title: 'Moving one bucket',
            alt: 'Bucket 517 is copied from db3 to db5 while it keeps serving traffic. After catch-up, the map flips 517 to db5 and the old copy is deleted.',
            art: `
 db3 [517] --snapshot--> db5 [517]
     [517] --changes---> db5 [517]   (catch up)
 pause writes to 517 (ms-s) -> map: 517 -> db5 -> resume
 delete 517 from db3 after verification
`,
          },
          pros: ['Small, repeatable, reversible steps.', 'Moves only what is needed.'],
          cons: ['Bucket count fixed up front.', 'A short write pause per bucket.'],
          useCases: ['Redis Cluster slot migration, Elasticsearch shard relocation, Instagram/Notion logical shards.'],
          avoidWhen: 'A single bucket is already too large for one machine.',
        },
        {
          name: 'Dynamic split and merge',
          plain: 'Split a range automatically when it gets too big or too busy; merge small neighbours.',
          how: [
            'Each range has a size and load threshold (e.g. CockroachDB default range max is 512 MiB).',
            'When exceeded, pick a split point and create two ranges.',
            'A balancer moves ranges to even out load; tiny neighbours merge.',
          ],
          diagram: {
            title: 'Range split',
            alt: 'A range from key a to z grows past the threshold and splits into a to m and m to z, and the balancer moves one half to another node.',
            art: `
 [a ................... z]  size > limit or too hot
        split at m
 [a ....... m) [m ....... z]
                    \\--> balancer moves to node 4
`,
          },
          pros: ['No up-front bucket count.', 'Adapts to hot spots and skew automatically.'],
          cons: ['Harder to predict where data lives.', 'Split storms under sudden load; needs careful throttling.'],
          useCases: ['Bigtable/HBase regions, CockroachDB and TiKV ranges, MongoDB chunk splits.'],
          avoidWhen: 'You run a home-grown sharding layer; building a safe auto-splitter is hard.',
        },
        {
          name: 'Online resharding (dual-write + backfill)',
          plain: 'Write to old and new layouts at the same time, copy history, check, then switch reads.',
          how: [
            'Start double-writing (or stream changes via CDC) to the new layout.',
            'Backfill old rows into the new layout.',
            'Verify counts and checksums; dark-read and compare.',
            'Switch reads, then writes; keep the old layout for rollback.',
          ],
          diagram: {
            title: 'Migration phases',
            alt: 'Four phases: double write, backfill, verify, switch over. Each phase can roll back until the old layout is retired.',
            art: `
 1 double-write  app --> old layout
                     \\-> new layout (or CDC stream)
 2 backfill      old rows ---copy---> new
 3 verify        counts, checksums, shadow reads
 4 switch        reads -> new, then writes -> new
                 keep old for rollback, then retire
`,
          },
          pros: ['Zero downtime and step-by-step rollback.', 'Works when changing the shard key itself.'],
          cons: ['Weeks of work; doubled write load.', 'Ordering and race bugs between double-write and backfill.'],
          useCases: ['Moving a monolith database to shards (Notion’s Postgres sharding).', 'Changing the shard key (e.g. from workspace to channel).'],
          avoidWhen: 'A fixed-bucket move would do; dual-writes are for layout changes.',
        },
        {
          name: 'Split every shard in two',
          plain: 'Double the number of shards by splitting each shard into halves.',
          how: [
            'Add a replica to every shard.',
            'Promote it and give it half the key range (or half the buckets).',
            'Delete the half each side no longer owns.',
          ],
          diagram: {
            title: 'Doubling by split',
            alt: 'Shards s1 and s2 each get a replica. The replicas are promoted and each owns half the original range, giving four shards.',
            art: `
 s1[0-50)  ->  s1[0-25)   s1b[25-50)
 s2[50-100) -> s2[50-75)  s2b[75-100)
 replica -> promote -> delete the other half
`,
          },
          pros: ['Uses existing replication, so the copy is cheap.', 'Predictable: exactly 2x capacity.'],
          cons: ['Capacity can only double, not grow by 10%.', 'Hash mod N requires N to double for this to stay simple.'],
          useCases: ['Vitess horizontal resharding (a `-80` shard split into `-40` and `40-80`); home-grown MySQL fleets that split by promoting a replica.'],
          avoidWhen: 'You need fine-grained growth or only one shard is hot.',
        },
      ],
    },
    {
      name: 'Request routing: who knows where the data lives',
      intro: 'Some component must turn a key into a host. Where that logic lives decides how many hops a query takes and how map changes reach clients.',
      strategies: [
        {
          name: 'Client-side (smart driver)',
          plain: 'The application library knows the shard map and talks directly to the right database.',
          how: [
            'The driver loads the shard map at start and on version change.',
            'It computes the shard and opens a pooled connection to it.',
            'Wrong-shard replies (e.g. Redis `MOVED`) trigger a map refresh.',
          ],
          diagram: {
            title: 'Smart client routing',
            alt: 'The application contains a driver with a cached map and connects straight to shard 3. If shard 3 replies MOVED, the driver refreshes the map.',
            art: `
 [ app | driver + map cache ] ---direct---> [s3]
                ^                             |
                '------ MOVED / refresh ------'
`,
          },
          pros: ['No extra network hop.', 'No proxy fleet to run.'],
          cons: ['Every language needs a correct driver.', 'Many clients x many shards = many connections.'],
          useCases: ['Redis Cluster clients, Cassandra token-aware drivers, Instagram’s app-level routing.'],
          avoidWhen: 'You have many languages or thousands of app instances that would open too many connections.',
        },
        {
          name: 'Routing proxy',
          plain: 'A proxy in front of the shards receives every query and forwards it.',
          how: [
            'Apps speak the normal database protocol to the proxy.',
            'The proxy parses the query, finds the shard key and forwards it.',
            'For queries without the key it scatters and merges.',
          ],
          diagram: {
            title: 'Proxy router',
            alt: 'Applications connect to a stateless proxy tier such as vtgate or mongos, which reads topology from a control store and forwards to shards.',
            art: `
 apps --> [proxy tier: vtgate / mongos] --> [s1][s2][s3]
                    |
              topology store (etcd / config servers)
`,
          },
          pros: ['Apps look unsharded; one place to add pooling, limits and rewrites.', 'Map changes reach one tier, not every app.'],
          cons: ['Extra hop (often sub-millisecond in one zone, approximation).', 'Proxy tier must scale and be highly available.'],
          useCases: ['Vitess `vtgate` at Slack, MongoDB `mongos`, Citus coordinator.'],
          avoidWhen: 'Ultra-low-latency key-value paths where one more hop matters.',
        },
        {
          name: 'Any-node coordinator',
          plain: 'Send the request to any database node; it forwards to the owners.',
          how: [
            'Every node knows the ring via gossip.',
            'The node that receives a request acts as coordinator.',
            'It sends to the replicas that own the key and waits for the required quorum.',
          ],
          diagram: {
            title: 'Coordinator node',
            alt: 'A client sends to node 2, which is not an owner. Node 2 forwards the request to the owning replicas and waits for a quorum.',
            art: `
 client -> [n2 coordinator] --> [n4 owner]
                            \\-> [n5 owner]  wait for quorum
                            \\-> [n6 owner]
`,
          },
          pros: ['No separate router; any node can serve.', 'Naturally highly available.'],
          cons: ['Extra intra-cluster hop if the client is not token-aware.', 'Gossip-based views can be briefly stale.'],
          useCases: ['Cassandra, ScyllaDB, Riak, CockroachDB gateway nodes.'],
          avoidWhen: 'You need a strict, centrally audited placement map.',
        },
      ],
    },
    {
      name: 'Cross-shard operations: queries and writes that span shards',
      intro:
        'The real cost of sharding shows up here. Good designs make the common path single-shard and give the rare cross-shard path a deliberate, slower mechanism.',
      strategies: [
        {
          name: 'Scatter-gather',
          plain: 'Ask every shard and merge the answers.',
          how: ['Send the query to all N shards in parallel.', 'Each shard returns its top results.', 'The router merges, sorts and applies the final limit.'],
          diagram: {
            title: 'Scatter-gather tail',
            alt: 'A query is sent to many shards in parallel and must wait for the slowest. The lab shows that the chance of hitting a slow shard grows from 1 percent with one shard to 47 percent with 64.',
            art: `
 router --> s1 s2 s3 ... sN   (in parallel)
        <-- wait for slowest, merge, sort, LIMIT
 lab: P(at least one slow shard), each 1% slow:
      1 -> 1.0%   4 -> 3.9%   16 -> 14.9%   64 -> 47.4%
`,
          },
          pros: ['Works for any query, no extra storage.', 'Fine for rare admin or analytics queries.'],
          cons: ['Latency follows the slowest shard.', 'Load on every shard grows with each such query.'],
          useCases: ['Search over all shards (Elasticsearch query phase), admin reports, rare lookups.'],
          avoidWhen: 'It is on the hot path at high QPS.',
        },
        {
          name: 'Co-locate and denormalize',
          plain: 'Store data that is used together on the same shard, even if it means copying some data.',
          how: [
            'Shard child tables by the parent key (orders by `customer_id`).',
            'Copy small read-mostly reference tables to every shard.',
            'Duplicate fields to avoid cross-shard joins.',
          ],
          diagram: {
            title: 'Co-location',
            alt: 'Customer 42, its orders and its addresses all live on shard 3, while a small countries table is copied to every shard.',
            art: `
 shard s3: customer 42 | orders(42,*) | addresses(42,*)
 every shard: countries, currencies   (reference copy)
 join customer+orders -> local, one shard, ACID
`,
          },
          pros: ['Local joins and local transactions.', 'Most queries stay single-shard.'],
          cons: ['Copies must be kept in sync.', 'Only one access pattern can be co-located.'],
          useCases: ['Citus distributed + reference tables, Vitess sequences and reference tables, per-tenant SaaS.'],
          avoidWhen: 'There is no dominant parent key to group by.',
        },
        {
          name: 'Global secondary index table',
          plain: 'Keep a second sharded table keyed by the other lookup field.',
          how: [
            'For lookups by email, maintain `email → user_id` sharded by email.',
            'Write it in the same flow (or asynchronously via CDC).',
            'Lookup = one hop to the index shard, one hop to the data shard.',
          ],
          diagram: {
            title: 'Global index',
            alt: 'A lookup by email first reads the email index shard to find user id 42, then reads user 42 from its data shard.',
            art: `
 by email: [idx shard(email)] -> user_id=42
           [data shard(42)]   -> full row
 2 single-shard reads instead of N-way scatter
`,
          },
          pros: ['Turns scatter-gather into two point reads.', 'Can enforce uniqueness on the index key.'],
          cons: ['Index can lag or drift if updated asynchronously.', 'Writes now touch two shards.'],
          useCases: ['Login by email, lookup by phone, DynamoDB GSIs (asynchronous), Vitess lookup vindexes.'],
          avoidWhen: 'The lookup is rare enough that scatter-gather is cheaper than maintaining an index.',
        },
        {
          name: 'Cross-shard transactions (2PC or saga)',
          plain: 'When a change truly spans shards, use a protocol that makes it all-or-nothing or compensates.',
          how: [
            '2PC: coordinator asks all shards to prepare, then commits only if all say yes.',
            'Saga: run local steps in order; on failure run compensating steps.',
            'Prefer redesigning so the change is single-shard.',
          ],
          diagram: {
            title: '2PC vs saga',
            alt: 'Two-phase commit locks rows on both shards until the coordinator decides. A saga commits each step locally and undoes earlier steps on failure.',
            art: `
 2PC : coord --prepare--> s1, s2  (rows locked)
       coord --commit---> s1, s2  (blocked if coord dies)
 saga: s1 commit -> s2 commit -> fail? -> s1 compensate
`,
          },
          pros: ['2PC gives atomicity; sagas keep availability.', 'Correctness for money and inventory moves.'],
          cons: ['2PC adds round-trips and holds locks.', 'Sagas expose intermediate states.'],
          useCases: ['Spanner/CockroachDB distributed transactions, Vitess optional two-phase commit mode, order/payment sagas.'],
          avoidWhen: 'A better shard key would make the operation single-shard.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Scatter-gather tail amplification',
      plain: 'A query that asks every shard is only as fast as the slowest shard, and with many shards one is almost always slow.',
      symptom: 'p99 of list/search endpoints climbs as shards are added, while each shard’s own p99 looks fine.',
      detect: 'Track fan-out per query (shards touched) and compare endpoint p99 with per-shard p99; alert when queries without the shard key exceed a budget.',
      prevent: 'Put the shard key in hot-path queries; add a global index or a search/analytics copy for other patterns; cap fan-out.',
      fix: 'Hedge slow shard requests, return partial results with a flag, or move the query to a denormalized read model.',
    },
    {
      name: 'Stale shard map routes to the wrong shard',
      plain: 'A router keeps using an old map after a move, so it reads missing data or writes to the old owner.',
      symptom: '"Not found" for rows that exist, or writes that vanish after a migration.',
      detect: 'Count wrong-owner rejections (`MOVED`, version mismatch) per router; compare router map versions with the control plane.',
      prevent: 'Version the map; shards reject requests stamped with an old epoch; routers refresh on rejection.',
      fix: 'Force a map refresh, replay rejected writes from the source of truth, and reconcile rows written to the old owner.',
      diagram: {
        title: 'Epoch fencing',
        alt: 'A router with map version 7 sends a write to the old owner, which now knows version 8 and rejects it, so the router refreshes and retries on the new owner.',
        art: `
 router(map v7) --write k--> old owner (now v8): REJECT
 router refresh -> map v8 --write k--> new owner: OK
 (shards check the epoch on every request)
`,
      },
    },
    {
      name: 'Cross-shard uniqueness violation',
      plain: 'Two users sign up with the same email at the same time on different shards, and both succeed.',
      symptom: 'Duplicate emails or usernames; login picks a random account.',
      detect: 'Periodic duplicate scans on the global key; alerts on login lookups that return more than one row.',
      prevent: 'Enforce uniqueness in a table sharded by that key (email → user_id) with a unique constraint, written before the user row.',
      fix: 'Merge or rename duplicates with a support flow, then add the uniqueness table.',
    },
    {
      name: 'Resharding cutover drift',
      plain: 'During migration the old and new layouts slowly disagree because some writes reach only one side.',
      symptom: 'Checksums differ after backfill; users see old values after cutover.',
      detect: 'Continuous row counts and sampled checksums per range; shadow reads comparing old and new before cutover.',
      prevent:
        'Use one ordered change stream (CDC) instead of ad-hoc dual writes; make backfill writes conditional on version so they never overwrite newer data.',
      fix: 'Re-run backfill for drifted ranges from the change log, verify again, and only then cut over.',
    },
    {
      name: 'Partial cross-shard write',
      plain: 'A request updates two shards; the first update succeeds and the second fails, leaving the data half-changed.',
      symptom: 'Order exists but inventory not reserved, or money left one account but never arrived.',
      detect: 'Reconciliation jobs that join both sides; alerts on stuck saga states or orphan rows.',
      prevent: 'Make the change single-shard by design, or use a saga with an outbox, or a database with distributed transactions.',
      fix: 'Run compensations or complete the missing step idempotently from the outbox record.',
    },
    {
      name: 'Shard-key regret',
      plain: 'The chosen key fits last year’s product; new features need a different key and every query fans out.',
      symptom: 'New features add scatter-gather queries; one shard grows hot as usage patterns change.',
      detect: 'Review the percentage of queries that include the shard key and the fan-out per endpoint after each launch.',
      prevent: 'Choose the key from the top access patterns and growth model, not the schema; plan logical shards and a re-keying path early.',
      fix: 'Online reshard to a new key with CDC backfill, or add a second copy keyed differently for the new pattern.',
    },
  ],
  matrix: {
    caption: 'Partitioning schemes and cross-shard techniques compared (relative, for typical OLTP workloads).',
    rows: [
      {
        strategy: 'Range',
        latency: 'Low for point and range reads',
        consistency: 'Local ACID per range',
        complexity: 'Medium (needs splitter)',
        cost: 'Low',
        bestFor: 'Ordered scans, time windows',
      },
      {
        strategy: 'Hash mod N',
        latency: 'Low for point reads',
        consistency: 'Local ACID per shard',
        complexity: 'Low until you resize',
        cost: 'High at resize (~80% moves)',
        bestFor: 'Fixed clusters only',
      },
      {
        strategy: 'Consistent hashing',
        latency: 'Low for point reads',
        consistency: 'Often tunable quorum',
        complexity: 'Medium (vnodes)',
        cost: 'Low at resize (~1/N moves)',
        bestFor: 'Elastic key-value stores',
      },
      {
        strategy: 'Fixed logical partitions',
        latency: 'Low for point reads',
        consistency: 'Local ACID per shard',
        complexity: 'Low to medium',
        cost: 'Low at resize (1/N moves)',
        bestFor: 'Home-grown SQL sharding',
      },
      {
        strategy: 'Directory',
        latency: '+1 cached lookup',
        consistency: 'Map must be consistent',
        complexity: 'Medium to high',
        cost: 'Directory service',
        bestFor: 'Uneven tenants, residency',
      },
      {
        strategy: 'Geo',
        latency: 'Low local, high cross-region',
        consistency: 'Strong in region, weaker across',
        complexity: 'High',
        cost: 'Multi-region infra',
        bestFor: 'Residency, regional apps',
      },
      {
        strategy: 'Compound key',
        latency: 'Low with partition part',
        consistency: 'Local per partition',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Chat, IoT, timelines',
      },
      {
        strategy: 'Tenant-based',
        latency: 'Low, local joins',
        consistency: 'ACID per tenant',
        complexity: 'Low until whales',
        cost: 'Low',
        bestFor: 'B2B SaaS',
      },
      {
        strategy: 'Scatter-gather',
        latency: 'Slowest of N shards',
        consistency: 'Per-shard snapshot only',
        complexity: 'Low',
        cost: 'N x load per query',
        bestFor: 'Rare queries, search',
      },
      {
        strategy: 'Global index table',
        latency: '2 point reads',
        consistency: 'Sync or eventually consistent',
        complexity: 'Medium',
        cost: 'Extra storage + writes',
        bestFor: 'Alternate lookups, uniqueness',
      },
      {
        strategy: '2PC',
        latency: '+2 round-trips, locks held',
        consistency: 'Atomic',
        complexity: 'High',
        cost: 'Lower throughput',
        bestFor: 'Money, inventory moves',
      },
      {
        strategy: 'Saga',
        latency: 'Local steps, async',
        consistency: 'Eventual with compensation',
        complexity: 'High (business logic)',
        cost: 'Orchestration infra',
        bestFor: 'Long business workflows',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Sharding itself does not choose C or A. **Each shard** is a replicated group, and its replication (async primary/replica, Raft, quorum) decides what happens in a partition.',
      'During a network partition, a request whose shard is unreachable must either fail (consistent) or be served from a stale replica (available). Other shards keep working, so failures are **partial**, not all-or-nothing.',
      '**PACELC:** even without partitions, cross-shard reads and writes choose between latency and consistency: a snapshot across shards (Spanner TrueTime, CockroachDB HLC) costs coordination time; reading each shard independently is faster but can show a mix of old and new.',
      'Global secondary indexes are usually **eventually consistent** (DynamoDB GSIs are asynchronous), so a read-after-write by the alternate key can miss.',
      'The **shard map** needs strong consistency (stored in etcd, ZooKeeper, Raft); a split-brain map is worse than a slow one.',
    ],
  },
  tools: [
    {
      name: 'Vitess',
      type: 'Open source',
      pickWhen: 'You run MySQL and want transparent sharding, online resharding workflows and a query router (`vtgate`).',
      avoidWhen: 'You are on Postgres or need rich cross-shard SQL at high rates.',
    },
    {
      name: 'Citus',
      type: 'Open source',
      pickWhen: 'You run Postgres, especially multi-tenant SaaS or real-time analytics, and want distributed + reference tables.',
      avoidWhen: 'Your workload needs automatic range splitting or global strong transactions at very high scale.',
    },
    {
      name: 'MongoDB sharded clusters',
      type: 'Open source',
      pickWhen: 'Document data with hashed or ranged shard keys and a managed balancer (`mongos` + config servers).',
      avoidWhen: 'You need multi-document joins across shards on the hot path.',
    },
    {
      name: 'CockroachDB / YugabyteDB',
      type: 'Open source',
      pickWhen: 'You want SQL with automatic range splits, Raft replication and distributed transactions.',
      avoidWhen: 'Single-region, single-node Postgres still fits; you pay latency for consensus.',
    },
    {
      name: 'Google Cloud Spanner',
      type: 'Managed cloud',
      pickWhen: 'Global, strongly consistent SQL with automatic splits, and you accept the managed cost.',
      avoidWhen: 'Budget is tight or traffic is small and regional.',
    },
    {
      name: 'Amazon DynamoDB',
      type: 'Managed cloud',
      pickWhen: 'Key-value/wide-column access by partition key with automatic partition management.',
      avoidWhen: 'Ad-hoc queries, joins or many access patterns without a clear partition key.',
    },
    {
      name: 'Apache Cassandra / ScyllaDB',
      type: 'Open source',
      pickWhen: 'Write-heavy, partition-key access with tunable consistency across regions.',
      avoidWhen: 'You need transactions or secondary-key queries.',
    },
    {
      name: 'Redis Cluster',
      type: 'Open source',
      pickWhen: 'Sharded in-memory data using 16,384 hash slots and smart clients.',
      avoidWhen: 'Multi-key operations across slots are central (use hash tags or redesign).',
    },
  ],
  companies: [
    {
      company: 'Instagram',
      what: 'Mapped thousands of **logical shards** (Postgres schemas) onto far fewer physical databases, so growth means moving schemas, not re-bucketing data. IDs embed the logical shard: 41 bits of time, 13 bits of shard id and 10 bits of sequence.',
      source: { title: 'Sharding & IDs at Instagram', url: 'https://medium.com/instagram-engineering/sharding-ids-at-instagram-1cf5a71e5a5c' },
    },
    {
      company: 'Notion',
      what: 'Sharded Postgres by **workspace id** into 480 logical shards (Postgres schemas) spread over 32 physical databases, and migrated with double-write, backfill, verification and switch-over.',
      source: { title: 'Herding elephants: lessons learned from sharding Postgres at Notion', url: 'https://www.notion.com/blog/sharding-postgres-at-notion' },
    },
    {
      company: 'Slack',
      what: 'Originally kept each workspace on one MySQL shard, which created hot spots for large enterprise customers. Moved to **Vitess** to shard by other keys (such as channel id) and reported Vitess serving 99% of query load in 2020.',
      source: { title: 'Scaling Datastores at Slack with Vitess', url: 'https://slack.engineering/scaling-datastores-at-slack-with-vitess/' },
    },
  ],
  lab: {
    title: 'Five sharding decisions, measured',
    goal: 'Measure the five decisions that matter most: where new writes land, how many shards a range query hits, how much data moves when you grow, what a whale tenant does, and how fan-out hurts tail latency. Made-up data and a simplified model, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'shard_lab.py',
      code: `# Sharding schemes side by side (a simulation with made-up data, not a benchmark).
import hashlib, bisect, random

def h(s):
    return int(hashlib.md5(str(s).encode()).hexdigest()[:8], 16)

N = 4
KEYS = list(range(1, 200001))  # user ids handed out in order, like AUTO_INCREMENT

def range_shard(k, bounds):
    return bisect.bisect_right(bounds, k)

bounds = [50000, 100000, 150000]  # split the existing ids evenly
def share(owner, keys, n):
    c = [0] * n
    for k in keys:
        c[owner(k)] += 1
    return " ".join("%5.1f%%" % (100 * x / len(keys)) for x in c)

print("1) Where do the next 10,000 new users get written? (4 shards)")
new = range(200001, 210001)
print("range by id : " + share(lambda k: range_shard(k, bounds), new, N))
print("hash(id) % 4: " + share(lambda k: h(k) % N, new, N))

print()
print("2) Query: users with id 1000..1999. How many shards must answer?")
q = range(1000, 2000)
print("range by id : %d shard(s)" % len({range_shard(k, bounds) for k in q}))
print("hash(id) %% 4: %d shard(s)" % len({h(k) % N for k in q}))

print()
print("3) Grow from 4 to 5 shards: share of 200,000 rows that must move")
mv = lambda a, b: 100 * sum(a(k) != b(k) for k in KEYS) / len(KEYS)
print("hash %% N          : %5.1f%%" % mv(lambda k: h(k) % 4, lambda k: h(k) % 5))
def ring(n, v=128):
    pts = sorted((h("shard%d-%d" % (s, i)), s) for s in range(n) for i in range(v))
    ks = [p[0] for p in pts]
    return lambda k: pts[bisect.bisect(ks, h(k)) % len(pts)][1]
print("consistent hashing: %5.1f%%" % mv(ring(4), ring(5)))
SLOTS = 1024
slot_owner4 = [s % 4 for s in range(SLOTS)]
slot_owner5 = list(slot_owner4)
per = SLOTS // 5
taken = 0
for s in range(SLOTS):  # new shard 4 steals ~1/5 of slots, evenly from the others
    if taken < per and s % 5 == 0:
        slot_owner5[s] = 4
        taken += 1
print("1024 fixed slots  : %5.1f%% (moved %d of %d slots)" % (mv(lambda k: slot_owner4[h(k) % SLOTS], lambda k: slot_owner5[h(k) % SLOTS]), taken, SLOTS))

print()
print("4) Multi-tenant SaaS, 2,000 tenants, one huge customer")
rnd = random.Random(42)
rows = []
for t in range(2000):
    size = 400000 if t == 0 else int(rnd.paretovariate(1.5) * 50)
    rows.append((t, size))
total = sum(s for _, s in rows)
by_tenant = [0] * 8
for t, s in rows:
    by_tenant[h(t) % 8] += s
print("shard by tenant_id  : biggest shard holds %4.1f%% (ideal 12.5%%)" % (100 * max(by_tenant) / total))
by_pair = [0] * 8
for t, s in rows:
    if t == 0:
        for b in range(8):  # big tenant split by hash(tenant, user_id)
            by_pair[h("0-%d" % b) % 8] += s / 8
    else:
        by_pair[h(t) % 8] += s
print("split the whale too : biggest shard holds %4.1f%%" % (100 * max(by_pair) / total))

print()
print("5) Scatter-gather: chance a query is slower than one shard's p99")
for n in [1, 4, 16, 64]:
    print("fan-out %3d shards : %5.1f%%" % (n, 100 * (1 - 0.99 ** n)))
print("done")`,
    },
    run: 'python3 shard_lab.py',
    expect: [
      'range by id :   0.0%   0.0%   0.0% 100.0%',
      'hash % N          :  79.9%',
      'consistent hashing:  21.2%',
      'moved 204 of 1024 slots',
      'biggest shard holds 61.0%',
      'fan-out  64 shards :  47.4%',
      'done',
    ],
    sample: `1) Where do the next 10,000 new users get written? (4 shards)
range by id :   0.0%   0.0%   0.0% 100.0%
hash(id) % 4:  25.4%  25.4%  25.2%  23.9%
2) Query: users with id 1000..1999. How many shards must answer?
range by id : 1 shard(s)
hash(id) % 4: 4 shard(s)
3) Grow from 4 to 5 shards: share of 200,000 rows that must move
hash % N          :  79.9%
consistent hashing:  21.2%
1024 fixed slots  :  20.0% (moved 204 of 1024 slots)
4) Multi-tenant SaaS, 2,000 tenants, one huge customer
shard by tenant_id  : biggest shard holds 61.0% (ideal 12.5%)
split the whale too : biggest shard holds 18.8%
5) Scatter-gather: chance a query is slower than one shard's p99
fan-out   1 shards :   1.0%
fan-out   4 shards :   3.9%
fan-out  16 shards :  14.9%
fan-out  64 shards :  47.4%
done`,
    observe: [
      'Range by auto-increment id sends **100%** of new writes to the last shard: the classic monotonic-key hot spot. Hashing spreads them about 25% each.',
      'The same choice flips for range queries: range sharding answers ids 1000..1999 from one shard, hash sharding must ask all four.',
      'Growing from 4 to 5 shards moves about 80% of rows with `hash % N` but about 20% with a ring or fixed slots, close to the ideal 1/5.',
      'One customer with 400,000 rows makes one shard hold 61% of all data. Splitting only that tenant by a second key brings the biggest shard to 18.8%.',
      'If each shard is slow 1% of the time, a 64-shard fan-out query is slow 47% of the time. Fan-out turns rare slowness into common slowness.',
    ],
    tryNext: [
      'Change `N` and the `bounds` list to 8 shards and check that hash % 8 → 9 still moves most rows.',
      'In `ring()`, set `v=1` and see how uneven the moved share becomes.',
      'Change the whale size from 400000 to 40000 and see when tenant sharding is good enough.',
      'Replace `0.99` with `0.999` to see how much a better per-shard p99.9 helps a 64-way fan-out.',
    ],
    realTool: {
      title: 'Optional: Citus (sharded Postgres) in Docker',
      prereqs: ['Docker.', 'Port 5432 free.', 'A `psql` client (or use `docker exec`).'],
      files: [
        {
          name: 'shard.sql',
          lang: 'sql',
          code: `CREATE TABLE orders (customer_id bigint, order_id bigint, total numeric, PRIMARY KEY (customer_id, order_id));
SELECT create_distributed_table('orders', 'customer_id');
INSERT INTO orders SELECT c, o, 10 FROM generate_series(1,1000) c, generate_series(1,5) o;
-- One shard: the shard key is in the WHERE clause
EXPLAIN SELECT * FROM orders WHERE customer_id = 42;
-- All shards: no shard key
EXPLAIN SELECT count(*) FROM orders WHERE total > 5;`,
        },
      ],
      run: [
        'docker run -d --name citus -p 5432:5432 -e POSTGRES_PASSWORD=pw citusdata/citus:12.1',
        'docker exec -i citus psql -U postgres < shard.sql',
        'docker rm -f citus',
      ],
      expected: [
        'The first EXPLAIN shows a router plan with `Task Count: 1`.',
        'The second EXPLAIN shows `Task Count: 32` (Citus default shard count), one task per shard.',
      ],
    },
  },
  math: {
    question:
      'Size a sharded orders store: 400 million orders are stored today and 20,000 writes/s arrive at peak. Plan for 3 years ahead. How many physical shards and logical shards?',
    assumptions: [
      'Average order row plus its items and indexes ≈ 5,000 bytes (approximation; measure your own).',
      'Data and traffic both grow 1.5x per year, so in 3 years they are 1.5 x 1.5 x 1.5 = 3.375x today (an assumption to check against your growth curve).',
      'Each shard host holds at most 0.5 TB to keep backup and restore fast (an operational choice).',
      'One shard primary sustains about 5,000 writes/s for this row size (approximation; benchmark yours).',
      'Run shards at about 70% of capacity; 3 replicas per shard.',
    ],
    steps: [
      { say: 'Data stored today', expr: '400e6 * 5000 / 1e12', value: 2, unit: 'TB' },
      { say: 'Data in 3 years (1.5x per year)', expr: 's1 * 1.5 * 1.5 * 1.5', value: 6.75, unit: 'TB' },
      { say: 'Shards needed for storage at 0.5 TB each', expr: 's2 / 0.5', value: 13.5, unit: 'shards' },
      { say: 'Peak writes after the same 3.375x growth factor', expr: '20000 * 3.375', value: 67500, unit: 'writes/s' },
      { say: 'Shards needed for writes at 5,000/s each', expr: 's4 / 5000', value: 13.5, unit: 'shards' },
      { say: 'Round up to 14, then keep 30% spare (divide by 0.7)', expr: '14 / 0.7', value: 20, unit: 'shards' },
      { say: 'With 1,024 logical shards, each physical shard holds', expr: '1024 / 20', value: 51.2, unit: 'logical shards' },
      { say: 'Total stored including 3 replicas', expr: 's2 * 3', value: 20.25, unit: 'TB' },
    ],
    answer:
      'Start with **20 physical shards x 3 replicas** and **1,024 logical shards** (about 51 per host). Later growth moves whole logical shards to new hosts; at 1,024 you can grow to hundreds of hosts without re-keying.',
    sanity:
      'Storage and writes both need about 14 shards, so neither dominates; if one did, that resource drives the design. 20 TB total across 60 hosts is about 0.34 TB per host, within the 0.5 TB limit.',
  },
  practice: [
    {
      q: 'An event table uses an auto-increment id as the shard key with range partitioning. What happens at peak?',
      options: ['Writes spread evenly', 'All new writes hit the last shard', 'Reads become scatter-gather', 'Rows are lost on resize'],
      answer: 1,
      why: 'New ids are always the largest, so they all fall in the last range. Hash the id, or prefix it with a well-spread key.',
    },
    {
      q: 'You will grow from 8 to 12 database hosts next year and want to move as little data as possible. Best scheme?',
      options: ['Fixed logical partitions (e.g. 1,024) mapped to hosts', 'hash(key) % N', 'Range by created_at', 'Random placement'],
      answer: 0,
      why: 'Moving whole logical partitions transfers only the share the new hosts take. Mod N would move most keys.',
    },
    {
      q: 'A B2B SaaS has one customer 50x bigger than the next. Tenant-based sharding is in place. First fix?',
      options: [
        'Add more shards',
        'Switch to range by tenant name',
        'Use a directory to give the whale its own shard(s), splitting it by a second key if needed',
        'Cache everything',
      ],
      answer: 2,
      why: 'Adding shards does not split one tenant. A directory gives the whale explicit placement and a second key splits it.',
    },
    {
      q: 'Users log in by email but data is sharded by user_id. Login does scatter-gather over 64 shards. Fix?',
      options: ['Shard by email instead', 'Add replicas', 'Increase the timeout', 'A global index table `email → user_id` sharded by email'],
      answer: 3,
      why: 'Two point reads beat a 64-way fan-out, and the index table can enforce email uniqueness.',
    },
    {
      q: 'A transfer debits an account on shard A and credits one on shard B. What keeps money correct?',
      options: [
        'Two independent writes',
        'A distributed transaction (2PC) or a saga with an outbox and idempotent steps',
        'A bigger timeout',
        'Reading from replicas',
      ],
      answer: 1,
      why: 'Independent writes can half-succeed. 2PC gives atomicity; a saga gives eventual correctness with compensation.',
    },
  ],
  rapidFire: [
    {
      q: 'Sharding vs replication?',
      a: 'Sharding splits data so each node holds a part (scales writes and storage). Replication copies the same data (scales reads and adds availability). Production uses both: each shard is a replica set.',
    },
    {
      q: 'What makes a good shard key?',
      a: 'High cardinality, even spread of traffic and data, present in nearly every hot query, and stable (rarely changes for a row).',
    },
    {
      q: 'Why not hash mod N?',
      a: 'Changing N remaps most keys (about 80% going from 4 to 5). Use consistent hashing or fixed logical partitions so growth moves about 1/N.',
    },
    {
      q: 'How do you handle queries without the shard key?',
      a: 'Avoid them on the hot path: add a global index table, a denormalized read model or a search index; accept scatter-gather only for rare queries.',
    },
    {
      q: 'When should you NOT shard?',
      a: 'When a bigger machine, read replicas, caching, archiving cold data or table partitioning on one node still fits for the next 1–2 years. Sharding adds permanent complexity.',
    },
  ],
  scenarios: [
    {
      prompt: 'Shard the orders table of an e-commerce site that has outgrown one Postgres primary.',
      level: 'SDE-2',
      clarify: [
        'Top queries: order by id, a customer’s order history, seller dashboards, admin reports?',
        'Write rate at peak and growth rate; current data size.',
        'Must checkout be one transaction with inventory and payments?',
      ],
      estimate: [
        'From the math above: ~7 TB in 3 years, ~67k writes/s at peak, so ~20 physical shards.',
        'Customer history is the top read: ~80% of order reads carry `customer_id` (assumption to confirm).',
      ],
      design: [
        'Shard key `customer_id`, hashed into 1,024 logical shards mapped to 20 hosts; co-locate `order_items` and `payments` by customer.',
        'Embed the logical shard in the order id (Instagram-style) so lookups by order id route without an index.',
        'Seller dashboards and admin reports read from a CDC-fed analytics store, not the shards.',
        'Inventory stays its own service; checkout uses a saga with an outbox between orders and inventory.',
      ],
      failures: [
        'A very large B2B customer becomes a hot shard: give it dedicated logical shards via a directory override.',
        'Router map staleness after moves: epoch fencing and refresh on rejection.',
      ],
      tradeoffs: [
        'Seller queries are cross-shard by design; accepted because they go to the analytics copy.',
        'Customer id key makes order-id lookups need the embedded shard bits.',
      ],
      signal: 'Chooses the key from the access patterns, sends non-key queries to a separate read model, and plans growth with logical shards from day one.',
    },
    {
      prompt: 'Migrate a live 10 TB Postgres database to a sharded cluster with zero downtime.',
      level: 'SDE-3',
      clarify: [
        'Which tables are big and which are small reference data?',
        'Allowed write latency increase and rollback window?',
        'Is a schema change to add the shard key to every table acceptable?',
      ],
      estimate: [
        'Backfill 10 TB at ~200 MB/s ≈ 14 hours (approximation; throttle to protect production).',
        'CDC lag budget: seconds, monitored as a cutover gate.',
      ],
      design: [
        'Add the shard key to every sharded table and every query first, while still on one database.',
        'Stream changes with logical replication/CDC into the new shards, then backfill history with version-checked upserts.',
        'Verify with row counts, per-range checksums and shadow reads comparing old vs new responses.',
        'Cut over reads per logical shard, then writes with a brief per-shard write pause; keep reverse replication for rollback.',
      ],
      failures: [
        'Backfill overwrites newer CDC writes: use version/timestamp-guarded writes.',
        'Replication slot growth on the source fills disk: alert on slot lag and retained WAL.',
      ],
      tradeoffs: [
        'CDC beats application double-writes for ordering, at the cost of extra infrastructure.',
        'Per-shard cutover is slower but limits the blast radius of each step.',
      ],
      diagram: {
        title: 'Zero-downtime migration',
        alt: 'The old database streams changes into the new shards while a backfill copies history. A verifier compares both. The router then switches each logical shard to the new cluster.',
        art: `
 app -> router --(old until cutover)--> [old PG 10TB]
                                           | CDC + backfill
                                           v
           verifier <--compare-->   [new shards 1..N]
 cutover per logical shard; reverse CDC for rollback
`,
      },
      signal: 'Treats migration as a reversible, verified pipeline with explicit gates (lag, checksums, shadow-read diff) rather than a big-bang switch.',
    },
  ],
  sources: [
    { title: 'Sharding & IDs at Instagram', url: 'https://medium.com/instagram-engineering/sharding-ids-at-instagram-1cf5a71e5a5c' },
    { title: 'Herding elephants: lessons learned from sharding Postgres at Notion', url: 'https://www.notion.com/blog/sharding-postgres-at-notion' },
    { title: 'Scaling Datastores at Slack with Vitess', url: 'https://slack.engineering/scaling-datastores-at-slack-with-vitess/' },
    { title: 'Redis Cluster specification (hash slots)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/' },
    { title: 'Citus: distributed tables and reference tables', url: 'https://docs.citusdata.com/en/stable/develop/reference_ddl.html' },
    { title: 'CockroachDB: replication layer and ranges', url: 'https://www.cockroachlabs.com/docs/stable/architecture/distribution-layer' },
    { title: 'CockroachDB: replication zones (range_max_bytes default 512 MiB)', url: 'https://www.cockroachlabs.com/docs/stable/configure-replication-zones' },
    { title: 'Amazon DynamoDB: global secondary indexes', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html' },
    { title: 'Vitess: resharding', url: 'https://vitess.io/docs/user-guides/configuration-advanced/resharding/' },
  ],
};

export default c;
