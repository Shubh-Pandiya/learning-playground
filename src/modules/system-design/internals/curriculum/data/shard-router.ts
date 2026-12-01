import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'shard-router',
  eli5: {
    analogy: 'The post office sorting desk',
    story: [
      'A city has one post office per district. A letter only says a street address, not which post office holds it. Somebody has to read the address and send the letter to the right district.',
      'That somebody can be the writer, who keeps a district map at home. It can be a **sorting desk** that every letter passes through. Or any post office can forward a letter it does not own to the right one.',
      'The map changes when a district is split. If you keep an old map, letters go to the wrong office. So each map has an **edition number**, and an office can say “your map is old, here is the new owner”.',
      'Some questions need every district, like “how many parcels citywide?” The desk asks all offices at once and adds up the answers. It must not wait forever for one slow office.',
    ],
    mapping: [
      { everyday: 'Street address on the letter', technical: 'The **shard key** in the query (user_id, tenant_id, a Redis key).' },
      { everyday: 'District map', technical: 'The **routing table**: key ranges, hash slots or a directory that maps keys to shards and shards to hosts.' },
      { everyday: 'Edition number on the map', technical: 'A **map version or epoch** checked by the shard, so stale routers are told to refresh.' },
      { everyday: 'Writer with a map at home', technical: 'A **smart client** library that routes directly with a cached map.' },
      {
        everyday: 'Central sorting desk',
        technical: 'A **routing proxy** fleet (Vitess VTGate, mongos, twemproxy, Envoy Redis) that speaks the database protocol.',
      },
      { everyday: 'Asking every office and adding up', technical: '**Scatter-gather**: fan out to all relevant shards, then merge, sort and aggregate.' },
    ],
    terms: [
      { term: 'Targeted query', means: 'A query that includes the shard key, so the router sends it to one shard (or a few).' },
      { term: 'Broadcast (scatter) query', means: 'A query without the shard key, sent to every shard; its latency is the slowest shard’s latency.' },
      {
        term: 'Topology store',
        means: 'The strongly consistent store that holds the authoritative map (Vitess topo in etcd or ZooKeeper, MongoDB config servers).',
      },
      { term: 'Redirect', means: 'A reply from a shard that says “not mine, try that node”, such as Redis Cluster `-MOVED` and `-ASK`.' },
      { term: 'Pushdown', means: 'Running filters, limits and partial aggregates on each shard so less data comes back to the router.' },
      { term: 'Multiplexing', means: 'Many client connections share a small pool of connections from the router to each shard.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One query through a routing proxy',
      alt: 'An app sends SQL to the router. The router parses and plans it, looks up the shard key in its cached map with a version, picks the primary or a replica, sends it over a pooled connection, and returns the result. If the shard says the version is stale, the router refreshes the map and retries.',
      art: `
 app: SELECT * FROM orders WHERE user_id=42
   v
 [router]
   1 parse + plan (plan cache)
   2 key 42 -> hash -> range 40-80 -> shard s3
     (cached map, version 117)
   3 pick target: primary (write) or replica
   4 send on pooled connection, tag v117
   v
 [shard s3] 5 check v117 is current
   | ok -> rows        | stale -> "v118"
   v                   v
 6 stream back       refresh map, retry once
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The routing table is a **sorted list of ranges** (or a 16,384-slot array for Redis Cluster, or a key-to-shard directory) mapping to shards, then a per-shard list of healthy hosts with role and lag. Range lookup is a binary search; slot lookup is an array read.',
      },
      {
        layer: 'Control plane',
        detail:
          'The authoritative map lives in a **topology store** (etcd, ZooKeeper, config server replica set). Routers cache it, refresh by watch, poll or on a stale-version error, and must keep serving on the cached copy if the store is down.',
      },
      {
        layer: 'Protocol',
        detail:
          'Proxies speak the database’s own wire protocol (MySQL, Postgres, MongoDB, Redis) so apps keep their drivers. Shard nodes add routing signals to it: Redis `-MOVED` / `-ASK`, MongoDB stale-config errors, Vitess buffering during failover.',
      },
      {
        layer: 'CPU',
        detail:
          'Router CPU goes to parsing, planning and **merging**: sorting rows from many shards, re-applying LIMIT, combining partial aggregates. Plan caches remove repeated parse cost; big scatter queries cost the most.',
      },
      {
        layer: 'Network',
        detail:
          'A proxy adds one network hop each way (typically a fraction of a millisecond in one zone). A scatter query sends one request per shard, and its latency is the slowest reply, so hedging and deadlines matter.',
      },
      {
        layer: 'Memory',
        detail:
          'Each router holds the map, plan cache, connection pools and in-flight result buffers. Large unbounded scatter results can exhaust router memory; streaming merges and row limits keep it bounded.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Where the router lives',
      intro:
        'Every sharded system has a router; the question is which process runs it. The choice sets the hop count, who must be upgraded when routing logic changes, and who holds connections to the shards.',
      strategies: [
        {
          name: 'Smart client (client-side routing library)',
          plain: 'The application’s database library holds the routing table and sends each request straight to the right shard.',
          how: [
            'On start, the library loads the map (Redis Cluster `CLUSTER SHARDS`, Cassandra driver system tables, or an app-owned config).',
            'Per request: compute the shard from the key, pick a host for that shard, send on a pooled connection.',
            'On a redirect or stale-version error, refresh the map and retry once.',
            'Every language in the company needs the same hash function, key encoding and refresh rules.',
          ],
          diagram: {
            title: 'No hop in the middle',
            alt: 'Two application processes each hold a cached routing table. They compute the shard for each key and connect directly to shard 1, 2 or 3. A topology store feeds the map to each library.',
            art: `
 [app A: lib + map v40]   [app B: lib + map v40]
      |    \\                 /    |
      |     \\               /     |
      v      v             v      v
   [shard 1] [shard 2]   [shard 3]
 ------------------------------------------
 map source: topology store / cluster cmd
 latency: shard time only (lab p50 2.01 ms)
`,
          },
          pros: [
            'Lowest latency: no extra hop (lab: p50 2.01 ms vs 2.51 ms through a proxy).',
            'No proxy fleet to run or scale.',
            'Load spreads naturally with the app fleet.',
          ],
          cons: [
            'Routing logic lives in every service and language; upgrades need every team to redeploy.',
            'Every app process opens connections to every shard (300 pods x 10 = 3,000 per shard in the lab).',
            'A buggy library version can misroute silently.',
          ],
          useCases: ['Redis Cluster and Cassandra with mature official drivers.', 'One or two languages and a platform team that owns the library.'],
          avoidWhen: 'Avoid when many languages and teams talk to the database, or when shard connection limits are tight; a proxy centralises both.',
        },
        {
          name: 'Sidecar router on each app host',
          plain: 'Run a small router next to each app (same host or pod). The app talks to localhost; the sidecar knows the shards.',
          how: [
            'Deploy the router as a sidecar or host agent: MongoDB docs note the most common practice is running mongos on the same systems as application servers; Envoy can run a Redis proxy filter in a sidecar.',
            'The app uses a plain non-sharded driver pointed at localhost.',
            'The sidecar caches the map, handles redirects and pools connections to shards.',
            'Upgrade routing logic by rolling sidecars, not by changing every app.',
          ],
          diagram: {
            title: 'Router on localhost',
            alt: 'Each host runs an app and a sidecar router. The app connects to the router on localhost, and the router connects to the shards using its cached map, so there is no remote proxy hop.',
            art: `
 +---------- host 1 ----------+
 | [app] --localhost--> [mongos] ---> shards
 +----------------------------+
 +---------- host 2 ----------+
 | [app] --localhost--> [mongos] ---> shards
 +----------------------------+
 router upgrade = roll sidecars only
 hop cost: a loopback call (tiny)
`,
          },
          pros: ['Language-agnostic like a proxy, with almost no hop cost.', 'Failure is contained to one host.', 'Scales with the app fleet automatically.'],
          cons: [
            'Connections to shards still grow with app hosts.',
            'Many router instances to watch and upgrade.',
            'Each sidecar uses memory for the map and pools.',
          ],
          useCases: ['mongos beside app servers.', 'Envoy Redis proxy in a service mesh.'],
          avoidWhen: 'Avoid when shard connection limits are the bottleneck; a smaller central proxy fleet multiplexes better.',
        },
        {
          name: 'Routing proxy fleet (VTGate, mongos, DBProxy)',
          plain: 'A pool of stateless servers between apps and shards. They speak the database protocol, route, merge and pool connections.',
          how: [
            'Apps connect to a load-balanced address; the proxy looks like a single database (Vitess VTGate speaks the MySQL protocol and gRPC).',
            'The proxy parses the query, plans it (single shard, scatter, join), executes and merges results.',
            'It holds a small pool per shard and multiplexes many client sessions onto it.',
            'Central place for buffering during failovers, load shedding, query rules and metrics; Figma’s DBProxy added load shedding and request hedging.',
          ],
          diagram: {
            title: 'Stateless proxies in the middle',
            alt: 'Many app instances connect through a load balancer to three stateless routing proxies. Each proxy has a cached map and small connection pools to each of four shards. A topology store pushes map updates to the proxies.',
            art: `
 [app] [app] [app] ... [app]  (300 pods)
           |  load balancer
   +-------+-------+
   v       v       v
 [proxy] [proxy] [proxy]   <- map v117, pools
   |  \\     |     /  |
   v   v    v    v   v
 [s1]  [s2]  [s3]  [s4]
       ^ topo store pushes map changes
`,
          },
          pros: [
            'One routing implementation for every language and team.',
            'Far fewer connections per shard (lab: 42 vs 3,000).',
            'Central control: buffering, shedding, query blocking, observability.',
          ],
          cons: [
            'Extra hop each way (lab: about +0.5 ms per request).',
            'Another tier to size, deploy and keep highly available.',
            'Proxy CPU and memory grow with scatter and merge work.',
          ],
          useCases: ['Vitess (VTGate) for MySQL.', 'Figma DBProxy in front of PgBouncer and Postgres.', 'twemproxy or Envoy in front of memcached or Redis.'],
          avoidWhen: 'Avoid for the very lowest-latency key lookups where a mature smart client exists and connection counts are fine.',
        },
        {
          name: 'Any-node coordinator (Cassandra, CockroachDB gateway)',
          plain: 'The database nodes themselves route. A client can talk to any node; that node finds the owners, forwards the work and returns the answer.',
          how: [
            'In Cassandra, the node that receives a request becomes the **coordinator**: it hashes the partition key to a token range and sends the mutation to the replicas.',
            'In CockroachDB, the gateway node’s DistSender splits a batch by range, uses cached range locations and retries with an updated leaseholder when needed.',
            'Token-aware or locality-aware drivers send to a node that owns the data, removing the extra forward hop.',
            'Without token awareness, the forward hop happens whenever the chosen node is not a replica (9 of 12 times with 12 nodes and 3 replicas in the lab).',
          ],
          diagram: {
            title: 'Any node can take the request',
            alt: 'A client sends a request to node N5, which does not own the key. N5 acts as coordinator, forwards to the three replicas N2, N7 and N9, collects acknowledgements and replies. A token-aware client would have sent directly to N2.',
            art: `
 client --> [N5] coordinator (not a replica)
              | hash key -> replicas N2 N7 N9
       +------+------+
       v      v      v
     [N2]   [N7]   [N9]
       ack    ack    (slow)
 N5: 2 of 3 acks -> reply to client
 token-aware client: send to N2 directly
`,
          },
          pros: [
            'No separate router tier; every node is a router.',
            'Clients stay simple; any node is a valid entry point.',
            'Built-in retries on moved ranges or leases happen inside the cluster.',
          ],
          cons: [
            'Extra hop when the entry node is not an owner.',
            'Coordinator work (fan-out, merges) adds load on storage nodes.',
            'A hot coordinator node can bottleneck if clients do not spread.',
          ],
          useCases: ['Cassandra and ScyllaDB clusters.', 'CockroachDB and similar distributed SQL databases.'],
          avoidWhen: 'Avoid assuming it is free: without token- or locality-aware drivers most requests pay a forward hop.',
        },
        {
          name: 'Coordinator node with a metadata catalog (Citus)',
          plain:
            'One or a few coordinator nodes store the shard catalog in tables, rewrite each query into per-shard pieces, and push as much as possible down to workers.',
          how: [
            'Shard metadata lives in catalog tables on the coordinator (Citus `pg_dist_shard`, `pg_dist_placement`).',
            'The distributed planner classifies a query: single-shard router query, co-located join pushed down, repartition join or multi-shard aggregate.',
            'Limits and partial aggregates are pushed to workers when possible; the coordinator does the final merge.',
            'Every query passes through the coordinator, so its CPU and connections need headroom and a standby for failover.',
          ],
          diagram: {
            title: 'Plan once, push down, merge',
            alt: 'An app sends SQL to the Citus coordinator. The coordinator checks its catalog, rewrites the query into fragments for three worker shards, pushes filters and partial counts down, and sums the partial results.',
            art: `
 app SQL -> [coordinator: catalog + planner]
             | rewrite per shard
   +---------+---------+
   v         v         v
 [w1:s1]   [w2:s2]   [w3:s3]
 COUNT(*)  COUNT(*)  COUNT(*)   <- pushdown
   | 410     | 388     | 402
   +----> coordinator: SUM = 1200
`,
          },
          pros: [
            'Full SQL with distributed planning in a familiar database.',
            'Strong pushdown for co-located tables.',
            'Metadata changes are transactional in catalog tables.',
          ],
          cons: [
            'The coordinator is a stateful bottleneck and failover target.',
            'Complex queries (repartition joins) can be expensive.',
            'Product-specific planner behaviour to learn.',
          ],
          useCases: ['Multi-tenant SaaS on Postgres with tenant-colocated tables.', 'Real-time analytics on sharded Postgres.'],
          avoidWhen: 'Avoid when a simple key-value access pattern only needs routing; a lighter proxy or smart client is cheaper.',
        },
      ],
    },
    {
      name: 'Finding the shard for a key',
      intro:
        'Once the router has the key, it needs the owning shard. The partitioning page covers how to split data; here the focus is the data structures a router keeps and how it reads them on every request.',
      strategies: [
        {
          name: 'Range routing table (sorted ranges to shards)',
          plain: 'Keep an ordered list of key ranges, each pointing to a shard. Find the range with a binary search.',
          how: [
            'Hashed keyspaces store ranges of the hash (Vitess keyspace ids: `-40`, `40-80`, `80-c0`, `c0-`); ranged keyspaces store ranges of the key itself (MongoDB chunks, CockroachDB ranges).',
            'Lookup: binary-search the start key, then read that range’s shard and host list.',
            'CockroachDB stores range locations in a two-level meta index (meta1, meta2) and caches lookups, so most requests need no extra RPC.',
            'Splits and merges change entries; each change bumps a version.',
          ],
          diagram: {
            title: 'Binary search over ranges',
            alt: 'The router holds four hash ranges mapped to shards s1 to s4, each with a primary and replica. Key 42 hashes to 0x5C, which falls in range 40 to 80, so it routes to shard s2.',
            art: `
 routing table v117 (keyspace id ranges)
   [  -40 ] -> s1  primary h11, replica h12
   [40-80 ] -> s2  primary h21, replica h22
   [80-c0 ] -> s3  primary h31, replica h32
   [c0-   ] -> s4  primary h41, replica h42
 key 42 -> hash 0x5C.. -> range 40-80 -> s2
 split 40-80 -> 40-60, 60-80 : version 118
`,
          },
          pros: ['Small and fast: log2(ranges) compares.', 'Splits only touch one entry.', 'Works for both hashed and ordered keys.'],
          cons: [
            'Must be versioned and distributed to every router.',
            'Ordered keys can create hot ranges at the tail.',
            'Large clusters need hierarchical lookup or caching.',
          ],
          useCases: ['Vitess, MongoDB, CockroachDB, HBase-style range-sharded systems.'],
          avoidWhen: 'Avoid hand-maintaining range tables in app config; keep them in a topology store with versions.',
        },
        {
          name: 'Directory lookup service (key to shard table)',
          plain: 'Store an explicit mapping, such as tenant to shard, in a small table or service, and look it up (with a cache) before routing.',
          how: [
            'A directory table maps an entity id (tenant, account, workspace) to a shard; new tenants get placed by a placement policy.',
            'Routers cache entries with a version and refresh on a stale-version error or a change event.',
            'Moving one big tenant is a directory update after copying its data, without touching the others.',
            'Make the directory highly available and cheap to read: it is on the critical path of every uncached request.',
          ],
          diagram: {
            title: 'Look up, then route',
            alt: 'A request for tenant acme first checks the router cache. On a miss it asks the directory, which says shard s7 at version 12. The router caches that and sends the query to s7.',
            art: `
 request(tenant=acme)
   | 1 router cache?  miss
   v
 [directory]  acme -> s7 (v12)
   | 2 cache acme -> s7 v12
   v
 [shard s7]  3 run query, check v12
 move acme to s9: copy, then v13 -> s9
`,
          },
          pros: [
            'Full control over placement: pin, isolate or move single tenants.',
            'Handles uneven tenant sizes better than pure hashing.',
            'Moves are per entity, small and targeted.',
          ],
          cons: [
            'Another service on the critical path; must be cached and highly available.',
            'Cache invalidation after moves needs versions.',
            'Directory size grows with the number of entities.',
          ],
          useCases: ['Multi-tenant SaaS with a few very large customers.', 'Systems that need to move individual accounts between shards.'],
          avoidWhen: 'Avoid for billions of tiny keys where a hash function maps keys without any stored state.',
        },
        {
          name: 'Lookup vindex (secondary key to shard)',
          plain: 'A side table maps a non-shard column, like email, to the shard key, so queries by email go to one shard instead of all.',
          how: [
            'In Vitess, a **Lookup Vindex** stores associations between a column value and a keyspace id; it is sometimes called a cross-shard index.',
            'On insert, the router writes the main row and the lookup row; on query by that column, it reads the lookup first, then routes.',
            'Unique lookups give one shard; non-unique lookups give a small set of shards.',
            'The lookup table is itself sharded by the lookup column.',
          ],
          diagram: {
            title: 'Two targeted reads instead of a scatter',
            alt: 'A query by email first reads the lookup table, which is sharded by email, to find keyspace id 0x5C. The router then sends the main query to shard s2 only, instead of scattering to all shards.',
            art: `
 SELECT ... WHERE email='a@x.com'
 without lookup: scatter to s1..s4
 with lookup vindex:
   1 lookup table (sharded by email)
     'a@x.com' -> keyspace id 0x5C
   2 route main query -> s2 only
 cost: 2 targeted reads, extra write per insert
`,
          },
          pros: [
            'Turns frequent secondary-key scatters into targeted reads.',
            'Managed by the router, so apps do not maintain it by hand.',
            'Uniqueness checks across shards become possible.',
          ],
          cons: [
            'Extra write on every insert and update of the column.',
            'The lookup and the row can disagree after partial failures.',
            'More storage and another sharded table to operate.',
          ],
          useCases: ['Login by email or username on a user table sharded by user_id.', 'Order lookup by external reference.'],
          avoidWhen: 'Avoid for columns that change very often or queries that are rare; a scatter or a separate search index is cheaper.',
        },
        {
          name: 'Shard id embedded in the key',
          plain: 'Put the shard number inside every generated id, so the router reads the shard straight from the id with no lookup.',
          how: [
            'An id generator packs bits for time, logical shard and sequence into a 64-bit id.',
            'Routing: extract the logical shard bits, then map logical shard to physical host through a small config.',
            'Children (comments of a post) reuse the parent’s logical shard so they stay together.',
            'Moving a logical shard to another host changes only the small logical-to-physical map.',
          ],
          diagram: {
            title: 'Read the shard from the id',
            alt: 'A 64-bit id is split into 41 bits of time, 13 bits of logical shard and 10 bits of sequence. The router extracts logical shard 1234 and maps it to physical host db-07 using a small table.',
            art: `
 64-bit id:
 | 41 bits time | 13 bits shard | 10 bits seq |
                    = 1234
 logical 1234 -> physical db-07 (small map)
 no directory lookup per request
 move logical 1234: copy, then map -> db-11
`,
          },
          pros: ['No lookup per request, no stored map per entity.', 'Ids sort roughly by time.', 'Related rows co-locate by reusing the parent shard bits.'],
          cons: [
            'Requests by other attributes still need a lookup or a scatter.',
            'Logical shard count is fixed once chosen.',
            'All id generators must agree on the bit layout.',
          ],
          useCases: ['Social and content apps generating their own ids.', 'Systems with a clear parent entity for co-location.'],
          avoidWhen: 'Avoid when ids come from outside (emails, external order numbers); use a hash or a directory instead.',
        },
      ],
    },
    {
      name: 'Keeping the map fresh',
      intro:
        'Shards split, move and fail over. Routers hold a cached copy of the map, so the real design question is how a router learns that its copy is wrong, and what happens to requests in the meantime.',
      strategies: [
        {
          name: 'Map cache with version check',
          plain:
            'Routers cache the map and send its version with each request. A shard that no longer owns the data rejects the request, and the router refreshes.',
          how: [
            'The topology store holds the authoritative map with a version (MongoDB config servers hold metadata that mongos caches; Vitess keeps it in its topology service).',
            'The router tags each request with the version it used; the shard compares it with its own view of ownership.',
            'On mismatch, the shard returns a stale-version error instead of serving; the router reloads the affected entries and retries.',
            'Only routers that actually hit moved data pay a refresh, so the store is not polled constantly.',
          ],
          diagram: {
            title: 'Shard rejects a stale router',
            alt: 'A router with map version 40 sends a request for chunk C to old shard s1. Shard s1 knows C moved to s3 at version 41 and rejects the request. The router reloads, gets version 41 and resends to s3.',
            art: `
 [router map v40] --(C, v40)--> [s1]
                                 | C moved at v41
       <---- STALE_VERSION ------+
 [router] -- reload C --> [topology store]
          <-- C -> s3, v41 ---
 [router map v41] --(C, v41)--> [s3] ok
 lab: 0 served by old shard, 20 retries
`,
          },
          pros: [
            'Stale routing is caught at the shard, so wrong-shard reads and writes are rejected (lab: 0 served by the old shard).',
            'Refresh cost is lazy and proportional to change.',
            'Works with long cache lifetimes.',
          ],
          cons: [
            'Shards must track ownership versions, which is extra engine logic.',
            'Each stale request costs a round trip and a retry.',
            'Needs care during migration windows when two shards briefly hold data.',
          ],
          useCases: ['MongoDB sharded clusters.', 'Any custom router where shards can validate ownership.'],
          avoidWhen: 'Avoid relying on TTL-only caches when wrong-shard writes are costly; a TTL alone left 16,935 requests on the old shard in the lab.',
        },
        {
          name: 'Redirect-driven refresh (Redis Cluster MOVED and ASK)',
          plain: 'The wrong node answers “not mine, try node X”. The client follows the redirect and updates its map.',
          how: [
            'Redis Cluster splits keys into 16,384 hash slots; nodes do not proxy, so a node that does not serve a slot replies `-MOVED slot host:port`.',
            'On MOVED, the cluster spec suggests refreshing the whole layout (for example `CLUSTER SHARDS`), because many slots usually move together.',
            'During a live migration, a node returns `-ASK`; the client sends `ASKING` then the command to the target, without updating its map.',
            'Clients should cap redirects per request to stop loops during churn.',
          ],
          diagram: {
            title: 'MOVED updates the map; ASK does not',
            alt: 'A client sends a command for slot 5000 to node A. A replies MOVED to node B, so the client refreshes its full slot map. During a migration, node B replies ASK to node C, and the client sends ASKING plus the command to C once, keeping its map.',
            art: `
 GET k (slot 5000) -> [A]
   <- -MOVED 5000 B   => refresh full map
 GET k -> [B]  (slot 5000 MIGRATING to C)
   <- -ASK 5000 C     => one-off, keep map
 ASKING ; GET k -> [C] (IMPORTING) ok
 lab: per-slot fix 892 redirects
      full refresh  10 redirects
`,
          },
          pros: [
            'No separate topology service needed by clients.',
            'Correct even with a stale map: nodes refuse slots they do not own.',
            'Full refresh on MOVED converges quickly when slots move in batches.',
          ],
          cons: [
            'Each redirect adds a round trip.',
            'Client quality varies: one-slot updates cause many redirects (lab: 892 vs 10).',
            'Mishandling ASK as MOVED can point the map at a half-migrated node.',
          ],
          useCases: ['Redis Cluster and Valkey cluster clients.', 'Envoy Redis proxy for clients that do not speak cluster mode.'],
          avoidWhen: 'Avoid in hot paths with weak client libraries; use a proxy that handles redirects centrally.',
        },
        {
          name: 'Watch and push from the topology store',
          plain: 'Routers subscribe to the topology store. When the map changes, the store tells every router at once.',
          how: [
            'The store (etcd, ZooKeeper, Consul or a control plane like Envoy xDS) keeps the map under versioned keys.',
            'Routers hold a watch or stream; on change they receive the new entries or a notification to reload.',
            'Routers apply updates atomically (swap the whole table) so a request never sees half a map.',
            'Add jitter and incremental updates so a big change does not make every router reload everything at the same instant.',
          ],
          diagram: {
            title: 'One change, pushed to all routers',
            alt: 'An operator splits a range. The topology store bumps the version to 118 and pushes the change over open watch streams to three routers, which each swap in the new table atomically.',
            art: `
 operator: split 40-80 -> v118
        v
 [topology store v118]
   | watch   | watch   | watch
   v         v         v
 [r1 v118] [r2 v118] [r3 v118]
 each router: build new table, swap atomically
 add jitter on reload to avoid a stampede
`,
          },
          pros: [
            'Seconds-level freshness without per-request checks.',
            'Central visibility: which router has which version.',
            'Fewer stale requests than lazy refresh.',
          ],
          cons: [
            'Store load spikes when thousands of routers reconnect or reload at once.',
            'A missed or lagging watch still needs a fallback (version check or periodic resync).',
            'More moving parts in the control plane.',
          ],
          useCases: ['Proxy fleets fed by etcd, ZooKeeper or Consul.', 'Envoy fleets fed by an xDS control plane.'],
          avoidWhen: 'Avoid as the only safety net for writes; pair it with a version check at the shard.',
        },
        {
          name: 'Request buffering during failover and cutover',
          plain: 'When a shard primary changes, the router briefly holds requests instead of failing them, then sends them to the new primary.',
          how: [
            'Vitess VTGate can buffer requests to a shard during a planned primary failover and also during MoveTables or Reshard SwitchTraffic.',
            'Buffering is bounded by time (`--buffer-window` default 10 s, `--buffer-max-failover-duration` default 20 s) and by count.',
            'When the new primary is known, buffered requests are drained to it; on timeout they fail with a clear error.',
            '`--buffer-min-time-between-failovers` (default 1 m) stops repeated buffering in a flapping incident.',
          ],
          diagram: {
            title: 'Hold briefly instead of failing',
            alt: 'Timeline of a planned failover. The old primary stops at t equals zero. The router buffers incoming requests for about four seconds while a new primary is promoted, then drains the buffer to the new primary.',
            art: `
 t=0s   old primary s2a demoted
 t=0-4s router BUFFERS writes for s2
        [r1 buffer: 812 requests]
 t=4s   new primary s2b promoted, map v42
 t=4s+  drain buffer -> s2b (in order)
 limit: window 10 s, max 20 s, then error
 client sees +4 s latency, not errors
`,
          },
          pros: [
            'Planned failovers and cutovers become near-invisible to clients.',
            'Avoids a thundering herd of client retries.',
            'Bounded by time and size, so it does not grow forever.',
          ],
          cons: [
            'Requests see added latency during the window.',
            'Router memory holds buffered requests.',
            'Unplanned outages longer than the window still surface as errors.',
          ],
          useCases: ['Vitess planned reparents and resharding cutovers.', 'Proxies doing maintenance-time primary switches.'],
          avoidWhen: 'Avoid buffering for latency-critical reads that should fail fast and fall back elsewhere.',
        },
      ],
    },
    {
      name: 'Executing across shards',
      intro:
        'Routing one key to one shard is the easy case. Queries that touch many shards need fan-out, merging, deadlines and careful pooling, and this is where routers burn most CPU and hide most bugs.',
      strategies: [
        {
          name: 'Single-shard routing with pushdown',
          plain: 'If the query names the shard key, send the whole query, including filters, sorts and limits, to that one shard.',
          how: [
            'The planner checks if WHERE pins the shard key (equality or a range inside one shard).',
            'It forwards the full query; the shard does all filtering, sorting and limiting.',
            'Joins between tables sharded on the same key (co-located) can also run on one shard, as Citus does for co-located joins.',
            'Make this the default path: design schemas so most hot queries carry the shard key.',
          ],
          diagram: {
            title: 'Whole query to one shard',
            alt: 'A query filters by tenant_id 42. The router computes shard s2 and forwards the whole query including ORDER BY and LIMIT to s2 only. The other three shards receive nothing.',
            art: `
 SELECT * FROM orders
 WHERE tenant_id=42 ORDER BY ts LIMIT 20
   | router: tenant 42 -> s2
   v
 [s1] idle  [s2] runs all  [s3] idle  [s4] idle
 router work: pass bytes through
`,
          },
          pros: [
            'Cost close to an unsharded database.',
            'Correct semantics: the shard engine does the sorting and limiting.',
            'Router stays cheap and simple.',
          ],
          cons: [
            'Only works when the query carries the shard key.',
            'Hot keys still overload their one shard.',
            'Schema design must be disciplined to keep queries on this path.',
          ],
          useCases: ['Tenant-scoped SaaS queries.', 'User-scoped feeds and carts.'],
          avoidWhen: 'Avoid forcing cross-tenant analytics through this path; route them to a warehouse or replica set built for scans.',
        },
        {
          name: 'Scatter-gather with merge',
          plain: 'Send the query to every relevant shard, then combine the answers correctly: merge sorted lists, re-apply limits, and recompute aggregates.',
          how: [
            'Rewrite per shard: push `ORDER BY` plus `LIMIT offset+limit` (mongos passes the limit to shards and re-applies it on the merged result).',
            'Merge sorted streams with a k-way heap, then apply the real offset and limit.',
            'Rewrite aggregates: AVG becomes SUM and COUNT per shard; COUNT DISTINCT needs the distinct values or a sketch such as HyperLogLog.',
            'Stream results when possible so router memory stays bounded.',
          ],
          diagram: {
            title: 'Rewrite, fan out, merge',
            alt: 'A query for the average price is rewritten into sum and count per shard. Four shards return partial sums and counts. The router adds them and divides, giving 108.02, instead of averaging the shard averages, which would give 83.97.',
            art: `
 AVG(price)  -> rewrite: SUM, COUNT per shard
   +------+------+------+
   v      v      v      v
  [s1]   [s2]   [s3]   [s4]
  n=10  n=100  n=1000 n=10000
 wrong: avg of avgs        = 83.97
 right: sum(SUM)/sum(COUNT) = 108.02
`,
          },
          pros: ['Answers queries that do not carry the shard key.', 'Shards work in parallel.', 'Correct when the rewrite rules are right.'],
          cons: [
            'Latency follows the slowest shard (lab p99: 76.3 ms over 32 shards).',
            'Every shard pays for every scatter, so capacity does not scale.',
            'Easy to get merges wrong (lab: naive OFFSET pushdown gave 10 of 10 wrong rows).',
          ],
          useCases: ['Admin and search screens across tenants.', 'Occasional reports when a warehouse is overkill.'],
          avoidWhen: 'Avoid on hot user-facing paths; add a lookup index, a denormalised copy or a search system instead.',
        },
        {
          name: 'Scatter-gather with deadlines, partial results and hedging',
          plain:
            'Do not let one slow shard hold the whole answer: set a deadline, resend slow requests to a replica, and decide if a partial answer is acceptable.',
          how: [
            'Give the whole fan-out a deadline and pass the remaining budget to each shard call.',
            '**Hedging:** if a shard has not answered by about its p95, send the same read to a replica and use the first reply (Figma’s DBProxy added request hedging).',
            '**Partial results:** for search-like reads, return what arrived and mark the response incomplete.',
            'Cap hedges as a percent of traffic so a cluster-wide slowdown does not double the load.',
          ],
          diagram: {
            title: 'Cut the tail',
            alt: 'A router fans out to 32 shards. Shard s17 is slow. At 10 milliseconds the router sends a hedge to the s17 replica, which answers at 12 milliseconds. Overall p99 falls from 76.3 to 12.9 milliseconds.',
            art: `
 fan-out to 32 shards, deadline 15 ms
 s1..s32 reply in 2-4 ms, except:
   s17 primary ...............(70 ms)
   at 10 ms: hedge -> s17 replica (2 ms)
 use first reply, cancel the other
 lab p99: wait-all 76.3 ms
          hedge    12.9 ms (+0.5% requests)
`,
          },
          pros: [
            'Large tail-latency cut for a small extra load (lab: p99 76.3 to 12.9 ms, +0.5% requests).',
            'Deadlines keep slow shards from tying up router resources.',
            'Partial results keep pages usable during a shard incident.',
          ],
          cons: [
            'Hedges add load exactly when the system may be struggling.',
            'Only safe for idempotent reads.',
            'Partial answers need product agreement and clear labelling.',
          ],
          useCases: ['Search and feed fan-out reads.', 'Read-heavy dashboards over many shards.'],
          avoidWhen: 'Avoid hedging writes or non-idempotent calls, and avoid partial results for money totals or counts users rely on.',
        },
        {
          name: 'Replica read routing with lag limits',
          plain: 'Send reads to replicas to spread load, but skip replicas that are too far behind, and keep a user’s own recent writes visible.',
          how: [
            'Tag routes by intent: primary for writes and read-after-write, replica for tolerant reads.',
            'Use a lag bound: MongoDB `maxStalenessSeconds` (minimum 90 s) excludes secondaries estimated to lag more than that.',
            'For read-your-writes, pin the user to the primary for a short window after a write, or wait for the replica to reach the write position.',
            'Measure lag per replica and remove lagging ones from rotation.',
          ],
          diagram: {
            title: 'Pick a fresh enough replica',
            alt: 'A read for shard s2 can go to the primary or two replicas. Replica r1 lags 2 seconds and is allowed. Replica r2 lags 300 seconds and is excluded by the staleness limit. A user who just wrote is routed to the primary.',
            art: `
 read(shard s2), intent = replica ok
   [s2 primary]  lag 0
   [s2 r1]       lag 2 s    -> allowed
   [s2 r2]       lag 300 s  -> excluded (>90)
 user wrote 1 s ago -> pin to primary
 everyone else    -> r1
`,
          },
          pros: ['Multiplies read capacity per shard.', 'Lag limits keep very stale replicas out.', 'Intent tags make consistency explicit per query.'],
          cons: [
            'Replica reads can be stale; users may not see their own writes without pinning.',
            'Lag estimates are approximate.',
            'More routing rules to test.',
          ],
          useCases: ['Profile and catalogue reads.', 'Reporting reads that tolerate seconds of lag.'],
          avoidWhen: 'Avoid for reads that decide money or permissions right after a write; use the primary.',
        },
        {
          name: 'Connection pooling and multiplexing in the router',
          plain: 'Many app connections share a few real connections to each shard, so shards are not drowned in idle sessions.',
          how: [
            'The router keeps a small pool per shard primary and replica and lends a connection per query or per transaction.',
            'Size pools with Little’s law: in-flight = rate x service time (6,000 qps x 2 ms = 12 in flight per shard), plus headroom.',
            'ProxySQL calls this multiplexing; it disables it for a connection while state ties it to one backend, for example an active transaction, `LOCK TABLES`, or queries using `@` session or user variables.',
            'Queue with a timeout when the pool is busy rather than opening more backend connections.',
          ],
          diagram: {
            title: 'Thousands in, dozens out',
            alt: 'Three hundred app pods with ten connections each would open 3,000 connections to every shard. Through six proxies with seven pooled connections each, each shard sees 42 connections.',
            art: `
 direct:  300 pods x 10 conns = 3000 / shard
 pooled:
 [300 pods] -> [6 proxies] -> [shard]
               7 conns each = 42 / shard
 in flight = 6000 qps x 2 ms = 12
 pool = 12 / 6 proxies x 3 + 1 = 7
`,
          },
          pros: [
            'Cuts shard connection count by orders of magnitude (lab: 3,000 to 42).',
            'Protects shards from connection storms during app deploys.',
            'Queueing at the router gives a natural back-pressure point.',
          ],
          cons: [
            'Session state (transactions, locks, variables) limits sharing.',
            'Pool exhaustion shows up as router queueing latency.',
            'One more layer to tune.',
          ],
          useCases: ['Large app fleets on MySQL or Postgres shards.', 'Serverless or autoscaling apps with bursty connection counts.'],
          avoidWhen: 'Avoid transaction-level pooling for apps that depend on session state unless the router handles it.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Redirect storm during a slot migration',
      plain: 'Slots move in a batch, but clients fix their map one slot at a time, so almost every request for moved keys bounces once before it lands.',
      symptom:
        'During a Redis Cluster rebalance, client latency and node CPU jump; `MOVED` counts in client metrics climb into the hundreds or thousands while error rates stay low.',
      detect:
        'Client-side redirect counters (MOVED and ASK per second), node `INFO stats` command rates against business traffic, and a spike that lines up with `redis-cli --cluster rebalance` or reshard runs.',
      prevent:
        'Use clients that refresh the whole slot map on MOVED and rate-limit refreshes; treat ASK as a one-off hop with `ASKING`, never as a map update; move slots in planned batches off-peak.',
      fix: 'Upgrade or reconfigure the client library, pause the rebalance if node CPU is saturated, and resume in smaller batches.',
      diagram: {
        title: 'One bounce per moved slot',
        alt: 'One hundred slots move from node A to node B. A client that updates only the slot named in each MOVED reply bounces once for every slot it touches. A client that refreshes the full map bounces once and then routes every slot correctly.',
        art: `
 slots 0-99 move A -> B in one batch
 per-slot client:
   slot 3  -> A -MOVED-> B   (fix slot 3)
   slot 7  -> A -MOVED-> B   (fix slot 7)
   ... up to 100 bounces
 full-refresh client:
   slot 3  -> A -MOVED-> refresh all -> B
   slot 7  -> B directly
 lab: 892 vs 10 redirects
`,
      },
    },
    {
      name: 'Topology refresh stampede',
      plain:
        'A single map change makes thousands of routers reload the full map from the topology store at the same second, and the store slows down or falls over.',
      symptom:
        'Right after a reshard step or failover, the topology store’s latency and CPU spike; routers time out reading the map and keep serving old routes or fail requests.',
      detect:
        'Topology store request rate per second against router count, watch reconnect counts, and router logs showing repeated full reloads after one version bump.',
      prevent:
        'Push deltas instead of full maps, add random jitter to reloads, cache the map in a read-only replica tier, and let routers keep serving the last known map while refreshing in the background.',
      fix: 'Throttle reloads (rate-limit at the store or add jitter in router config), scale the store’s read path, and stagger router restarts.',
    },
    {
      name: 'Wrong answers from naive cross-shard merging',
      plain: 'The router merges shard results the easy way, and the totals, averages or pages it returns are silently wrong.',
      symptom: 'Dashboards disagree with the warehouse; page 3 of a sorted list shows rows that belong on page 1; distinct counts are higher than reality.',
      detect:
        'Compare a sample of router results with a single-node reference (a replica copy or warehouse) in a nightly job; unit-test the query rewriter with uneven shard sizes.',
      prevent:
        'Rewrite AVG as SUM and COUNT, push `LIMIT offset+limit` and apply the offset after the merge, compute COUNT DISTINCT from values or a sketch, and reject query shapes the router cannot merge correctly.',
      fix: 'Patch the rewrite rule, recompute affected reports, and add the failing query shape to the router’s test suite.',
      diagram: {
        title: 'Same data, two answers',
        alt: 'Four shards with 10, 100, 1000 and 10000 rows each return their own average. Averaging those four averages gives 83.97. Summing all values and dividing by the total count gives 108.02, which is the true average.',
        art: `
 shard rows   avg
  s1     10   ...
  s2    100   ...
  s3   1000   ...
  s4  10000   ...
 avg of 4 avgs          = 83.97  (wrong)
 sum(sums) / sum(counts) = 108.02 (right)
 OFFSET 20 per shard: 10 of 10 rows wrong
`,
      },
    },
    {
      name: 'Read-your-writes lost on replica routing',
      plain: 'A user saves something, the next read goes to a lagging replica, and the change looks lost.',
      symptom:
        'Support tickets like “my edit disappeared then came back”; duplicate submissions because users retry; bugs that vanish when replica lag is low.',
      detect:
        'Track replica lag per shard and correlate with “not found after create” errors; log the route (primary or replica) on reads that follow a write in the same session.',
      prevent:
        'Route reads that follow a user’s write to the primary for a short window, or carry a write position (GTID or LSN) and wait for the replica to catch up; set a staleness limit for replica reads.',
      fix: 'Pin affected endpoints to the primary, remove lagging replicas from rotation, and fix the slow replica (I/O, long queries, apply threads).',
    },
    {
      name: 'Router out of memory on a large merge',
      plain: 'A scatter query returns far more rows than expected, the router buffers them all to sort or aggregate, and it runs out of memory.',
      symptom:
        'Router processes restart with OOM kills; all queries through that router fail, not just the big one; it often follows a new report or a missing filter.',
      detect: 'Router memory and per-query rows-returned metrics, slow-query logs with high fan-out, and OOM events on router hosts.',
      prevent:
        'Stream merges with a k-way heap, enforce per-query row and memory limits, require a LIMIT or shard key on user-facing paths, and send heavy analytics to a warehouse.',
      fix: 'Kill the offending query, add a limit rule (for example a query rule or a planner setting that rejects unbounded scatters), and add capacity headroom to the router fleet.',
    },
    {
      name: 'Hedging amplifies an overload',
      plain: 'Hedged requests that help with one slow shard double the load when the whole cluster is slow, which makes it slower.',
      symptom:
        'During an incident, shard QPS rises while user traffic is flat; p99 gets worse after hedging kicks in; replicas that were healthy start to lag.',
      detect: 'Hedge rate as a percent of requests, alerting when it rises above its normal level (the lab sits at 0.5%), alongside shard CPU and queue depth.',
      prevent:
        'Cap hedges with a token bucket (for example at most a few percent of requests), only hedge idempotent reads, and disable hedging when many shards are slow at once.',
      fix: 'Turn hedging off with a runtime flag, shed low-priority traffic at the router, and restore capacity before re-enabling.',
    },
    {
      name: 'Two client libraries, two shard functions',
      plain: 'Two services route the same keys with different hash functions or key encodings, so they read and write different shards for the same entity.',
      symptom:
        'Data written by service A is “missing” when read by service B; duplicates appear on two shards; the bug follows one language or one library version.',
      detect: 'A shared test vector (key to expected shard) run in every client’s CI; periodic audits that scan shards for keys that do not belong to them.',
      prevent:
        'Put routing in one place (proxy or sidecar) or one shared library, pin the hash function and byte encoding in a spec with test vectors, and reject writes whose key does not belong to the shard.',
      fix: 'Freeze writes from the wrong client, move misplaced rows to their correct shard, then fix the library and add the test vectors.',
      diagram: {
        title: 'Same key, different bytes',
        alt: 'Service A in Go hashes the UTF-8 bytes of the key and routes to shard s2. Service B in Java hashes the key with a different encoding and routes to shard s4. The same user ends up with data on two shards.',
        art: `
 key "user:42"
 service A (Go):   murmur3(utf8)  -> s2
 service B (Java): murmur3(utf16) -> s4
 A writes s2, B reads s4 -> not found
 fix: one routing tier or shared lib
      + test vectors in every CI
`,
      },
    },
  ],
  matrix: {
    caption: 'Typical behaviour of each routing approach. Numbers are from this page’s lab model, not from any one product.',
    rows: [
      {
        strategy: 'Smart client',
        latency: 'No extra hop',
        consistency: 'As fresh as client map',
        complexity: 'High across languages',
        cost: 'Connections per app pod',
        bestFor: 'Few languages, low latency',
      },
      {
        strategy: 'Sidecar router',
        latency: 'Loopback hop',
        consistency: 'As fresh as sidecar map',
        complexity: 'Medium',
        cost: 'Router per host',
        bestFor: 'Polyglot apps, mongos',
      },
      {
        strategy: 'Routing proxy fleet',
        latency: '+1 hop (~0.5 ms lab)',
        consistency: 'Central map, versioned',
        complexity: 'Medium',
        cost: 'Proxy fleet',
        bestFor: 'Many teams, tight conn limits',
      },
      {
        strategy: 'Any-node coordinator',
        latency: 'Forward hop unless token-aware',
        consistency: 'Per database rules',
        complexity: 'Low for apps',
        cost: 'Load on data nodes',
        bestFor: 'Cassandra, CockroachDB',
      },
      {
        strategy: 'Coordinator with catalog',
        latency: '+1 hop plus planning',
        consistency: 'Transactional catalog',
        complexity: 'Medium',
        cost: 'Coordinator capacity',
        bestFor: 'Sharded Postgres SQL',
      },
      {
        strategy: 'Range routing table',
        latency: 'Binary search, in memory',
        consistency: 'Versioned ranges',
        complexity: 'Low',
        cost: 'Small memory',
        bestFor: 'Range or hash keyspaces',
      },
      {
        strategy: 'Directory lookup',
        latency: 'Extra read on cache miss',
        consistency: 'Versioned entries',
        complexity: 'Medium',
        cost: 'HA directory store',
        bestFor: 'Big tenants that move',
      },
      {
        strategy: 'Lookup vindex',
        latency: '2 targeted reads',
        consistency: 'Can drift on failures',
        complexity: 'Medium',
        cost: 'Extra write per insert',
        bestFor: 'Login by email',
      },
      {
        strategy: 'Shard id in key',
        latency: 'Bit extraction',
        consistency: 'Static logical map',
        complexity: 'Low',
        cost: 'Id generator',
        bestFor: 'Own-id systems',
      },
      {
        strategy: 'Map cache with version check',
        latency: 'Retry only when stale',
        consistency: 'Shard rejects stale',
        complexity: 'Medium (engine support)',
        cost: 'Version tracking',
        bestFor: 'Correct writes after moves',
      },
      {
        strategy: 'Redirect-driven refresh',
        latency: 'Extra RTT per redirect',
        consistency: 'Node refuses foreign slots',
        complexity: 'Client-dependent',
        cost: 'Redirect traffic',
        bestFor: 'Redis Cluster',
      },
      {
        strategy: 'Watch and push',
        latency: 'Map fresh in ms to s',
        consistency: 'Ordered versions',
        complexity: 'Medium',
        cost: 'Store fan-out',
        bestFor: 'Large proxy fleets',
      },
      {
        strategy: 'Request buffering',
        latency: '+seconds during switch',
        consistency: 'Writes go to new primary',
        complexity: 'Medium',
        cost: 'Router memory',
        bestFor: 'Planned failovers',
      },
      { strategy: 'Single-shard pushdown', latency: 'One shard', consistency: 'Shard-local', complexity: 'Low', cost: 'Lowest', bestFor: 'Hot OLTP paths' },
      {
        strategy: 'Scatter-gather with merge',
        latency: 'Slowest shard (p99 76.3 ms)',
        consistency: 'Correct if rewrite is right',
        complexity: 'High',
        cost: 'Every shard per query',
        bestFor: 'Rare cross-shard reads',
      },
      {
        strategy: 'Deadlines and hedging',
        latency: 'p99 12.9 ms in lab',
        consistency: 'Maybe partial',
        complexity: 'Medium',
        cost: '+0.5% requests in lab',
        bestFor: 'Search and feeds',
      },
      {
        strategy: 'Replica read routing',
        latency: 'Spreads read load',
        consistency: 'Stale within lag bound',
        complexity: 'Medium',
        cost: 'Replicas',
        bestFor: 'Read-heavy tolerant reads',
      },
      {
        strategy: 'Pooling and multiplexing',
        latency: 'Queue when pool busy',
        consistency: 'Unchanged',
        complexity: 'Medium',
        cost: 'Router CPU',
        bestFor: 'Large app fleets',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'The topology store that owns the map is usually a consensus system (etcd, ZooKeeper, MongoDB config server replica set), so it picks **C over A**: during a partition, the minority side cannot change the map.',
      'Routers keep serving their cached map when the store is unreachable. That keeps routing **available** but means a move or failover that happened meanwhile is invisible to them until a shard rejects a stale version.',
      'PACELC: with no partition, version checks, redirects and primary-only reads pay latency for consistency (**EC**); replica reads with a lag limit choose latency over freshness (**EL**).',
      'Scatter-gather with deadlines and partial results is an availability choice: the answer arrives, but it may be missing some shards.',
    ],
  },
  tools: [
    {
      name: 'Vitess (VTGate)',
      type: 'Open source',
      pickWhen: 'Sharding MySQL with a proxy that speaks the MySQL protocol, plans cross-shard queries, buffers during failovers and manages vindexes.',
      avoidWhen: 'A small database that fits one primary; Vitess adds a topology service, tablets and gates to run.',
    },
    {
      name: 'MongoDB mongos',
      type: 'Open source',
      pickWhen: 'You run a MongoDB sharded cluster; mongos routes targeted and broadcast operations using metadata from the config servers.',
      avoidWhen: 'You expect it to make scatter queries cheap; queries without the shard key still go to every shard.',
    },
    {
      name: 'Citus',
      type: 'Open source',
      pickWhen: 'Sharding Postgres with SQL, co-located joins and pushdown of filters, limits and aggregates.',
      avoidWhen: 'Workloads dominated by non-co-located joins or a single hot coordinator you cannot scale.',
    },
    {
      name: 'ProxySQL',
      type: 'Open source',
      pickWhen: 'MySQL fleets that need query rules, read/write splitting and connection multiplexing in a proxy layer.',
      avoidWhen: 'You need automatic resharding or cross-shard query planning; ProxySQL routes by rules, it does not plan scatters.',
    },
    {
      name: 'Envoy Redis proxy',
      type: 'Open source',
      pickWhen: 'Clients that do not speak Redis Cluster, or you want ketama, prefix routing, hash tags or request mirroring in a mesh.',
      avoidWhen: 'A mature cluster-aware client already exists and you want the lowest latency path.',
    },
    {
      name: 'Redis Cluster clients (redis-py, Lettuce, go-redis)',
      type: 'Library',
      pickWhen: 'Direct, no-hop access to Redis Cluster with slot maps and MOVED and ASK handling in the client.',
      avoidWhen: 'Your client version updates one slot per MOVED or handles ASK poorly; check its refresh behaviour first.',
    },
  ],
  companies: [
    {
      company: 'Figma',
      what: 'Figma built DBProxy, a Go service between the application and PgBouncer, with a query engine that parses, plans and executes queries across shards, plus load shedding, request hedging, transaction support and topology management. They first sharded logically with views (for example four logical shards on two physical shards) before moving data.',
      source: {
        title: 'How Figma’s databases team lived to tell the scale',
        url: 'https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/',
      },
    },
    {
      company: 'GitHub',
      what: 'GitHub grouped tables into schema domains enforced with SQL linters, then moved them to separate clusters. They used Vitess so VTGate, speaking the MySQL protocol, routes queries and looks like a normal database to the application, with VReplication moving tables.',
      source: {
        title: 'Partitioning GitHub’s relational databases to handle scale',
        url: 'https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/',
      },
    },
  ],
  lab: {
    title: 'Six routing-tier behaviours, measured',
    goal: 'Measure what the routing tier itself costs and gets wrong: the hop each placement adds, stale routes after a move, redirect counts by client style, scatter tail latency with hedging and deadlines, naive merge errors, and connection counts with pooling. A seeded model with assumed timings, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under a second of CPU.'],
    file: {
      name: 'shard_router_lab.py',
      code: `# Shard router lab: six routing-tier behaviours with assumed timings.
# Standard library only. Seeded random, so every run prints the same numbers.
import random


def pct(xs, p):
    s = sorted(xs)
    return s[min(len(s) - 1, int(p / 100.0 * len(s)))]


def shard_time(rnd):
    # most shard queries take 1-3 ms; 0.5% hit a slow path of 20-80 ms
    if rnd.random() < 0.005:
        return rnd.uniform(20, 80)
    return rnd.uniform(1, 3)


print('1) Where the router sits: latency of one single-shard read (ms)')
rnd = random.Random(1)
HOP = 0.25  # one LAN hop, each way
rows = []
for label in ('smart client (direct)', 'routing proxy (+1 hop)', 'any node, token-unaware', 'any node, token-aware'):
    lat = []
    for _ in range(50000):
        t = shard_time(rnd)
        if label.startswith('routing proxy'):
            t += 2 * HOP
        elif label == 'any node, token-unaware':
            # 12 nodes, 3 replicas: 3 in 12 chance to land on a replica
            if rnd.random() >= 3 / 12.0:
                t += 2 * HOP
        lat.append(t)
    print('%-26s p50 %5.2f   p99 %5.2f' % (label, pct(lat, 50), pct(lat, 99)))

print('2) A chunk moves to a new shard. Requests for it that reach the OLD shard')
routers, rate = 20, 50  # 20 routers, each sends 50 req/s for the moved chunk
rnd = random.Random(2)
for ttl in (30, 5):
    wrong = 0
    for _ in range(routers):
        refresh_in = rnd.uniform(0, ttl)
        wrong += int(refresh_in * rate)
    print('cache TTL %2d s, no version check : %5d requests served by the old shard' % (ttl, wrong))
print('version check (shard rejects stale): %5d served by old shard, %d retries (1 per router)' % (0, routers))

print('3) Redis Cluster client: 1000 slots move in 10 batches during 100,000 requests')
rnd = random.Random(3)
SLOTS = 16384
for mode in ('update one slot per MOVED', 'refresh whole map on MOVED'):
    owner = [0] * SLOTS
    client = [0] * SLOTS
    moved = rnd.sample(range(SLOTS), 1000)
    redirects = refreshes = 0
    for i in range(100000):
        if i % 10000 == 0:
            b = i // 10000
            for s in moved[b * 100:(b + 1) * 100]:
                owner[s] = 1
        s = rnd.randrange(SLOTS)
        if client[s] != owner[s]:
            redirects += 1
            if mode.startswith('update'):
                client[s] = owner[s]
            else:
                client = owner[:]
                refreshes += 1
    print('%-28s redirects %4d   full map refreshes %3d' % (mode, redirects, refreshes))

print('4) Scatter-gather over 32 shards, 20,000 queries (ms)')
rnd = random.Random(4)
waits, hedged, partial_ok, missing, extra = [], [], 0, 0, 0
for _ in range(20000):
    first = [shard_time(rnd) for _ in range(32)]
    waits.append(max(first))
    h = []
    for t in first:
        if t > 10:
            extra += 1
            h.append(min(t, 10 + shard_time(rnd)))
        else:
            h.append(t)
    hedged.append(max(h))
    late = sum(1 for t in first if t > 15)
    partial_ok += 1 if late == 0 else 0
    missing += late
print('wait for all shards         p50 %5.1f   p99 %5.1f' % (pct(waits, 50), pct(waits, 99)))
print('hedge to a replica at 10 ms p50 %5.1f   p99 %5.1f   extra requests %.1f%%' % (pct(hedged, 50), pct(hedged, 99), 100.0 * extra / (20000 * 32)))
print('deadline 15 ms, partial     complete answers %.1f%%   avg shards missing %.2f' % (100.0 * partial_ok / 20000, missing / 20000.0))

print('5) Merging results from 4 shards (sizes 10, 100, 1000, 10000 rows for AVG)')
rnd = random.Random(5)
sizes = [10, 100, 1000, 10000]
shards = [[round(rnd.uniform(0, 100) + 20 * i, 1) for _ in range(n)] for i, n in enumerate(sizes)]
avg_of_avgs = sum(sum(s) / len(s) for s in shards) / 4
true_avg = sum(sum(s) for s in shards) / sum(sizes)
print('AVG as average of shard averages %.2f   SUM/COUNT merge %.2f' % (avg_of_avgs, true_avg))
pages = [[round(rnd.uniform(0, 100), 2) for _ in range(200)] for _ in range(4)]
allv = sorted([v for s in pages for v in s], reverse=True)
want = allv[20:30]
pushed = sorted([v for s in pages for v in sorted(s, reverse=True)[20:30]], reverse=True)[:10]
fixed = sorted([v for s in pages for v in sorted(s, reverse=True)[:30]], reverse=True)[20:30]
print('page 3 (OFFSET 20 LIMIT 10) naive pushdown: %d of 10 rows wrong' % sum(1 for a, b in zip(pushed, want) if a != b))
print('page 3 with LIMIT 30 per shard, then offset:  %d of 10 rows wrong' % sum(1 for a, b in zip(fixed, want) if a != b))

print('6) Connections per shard primary (max_connections 1000)')
pods, pool = 300, 10
print('300 app pods, pool 10 each, direct      : %5d per shard' % (pods * pool))
qps, svc = 6000, 0.002
inflight = qps * svc
proxies = 6
per_proxy = int(inflight / proxies * 3) + 1
print('6 proxies, Little: %d qps x %.0f ms = %d in flight; pool %d per proxy: %3d per shard' % (qps, svc * 1000, inflight, per_proxy, per_proxy * proxies))
print('done')`,
    },
    run: 'python3 shard_router_lab.py',
    expect: [
      'smart client (direct)      p50  2.01   p99  2.99',
      'routing proxy (+1 hop)     p50  2.51   p99  3.49',
      'cache TTL 30 s, no version check : 16935 requests served by the old shard',
      'version check (shard rejects stale):     0 served by old shard, 20 retries (1 per router)',
      'update one slot per MOVED    redirects  892   full map refreshes   0',
      'refresh whole map on MOVED   redirects   10   full map refreshes  10',
      'wait for all shards         p50   3.0   p99  76.3',
      'hedge to a replica at 10 ms p50   3.0   p99  12.9   extra requests 0.5%',
      'AVG as average of shard averages 83.97   SUM/COUNT merge 108.02',
      'page 3 (OFFSET 20 LIMIT 10) naive pushdown: 10 of 10 rows wrong',
      '300 app pods, pool 10 each, direct      :  3000 per shard',
    ],
    sample: `1) Where the router sits: latency of one single-shard read (ms)
smart client (direct)      p50  2.01   p99  2.99
routing proxy (+1 hop)     p50  2.51   p99  3.49
any node, token-unaware    p50  2.38   p99  3.48
any node, token-aware      p50  2.00   p99  2.99
2) A chunk moves to a new shard. Requests for it that reach the OLD shard
cache TTL 30 s, no version check : 16935 requests served by the old shard
cache TTL  5 s, no version check :  2396 requests served by the old shard
version check (shard rejects stale):     0 served by old shard, 20 retries (1 per router)
3) Redis Cluster client: 1000 slots move in 10 batches during 100,000 requests
update one slot per MOVED    redirects  892   full map refreshes   0
refresh whole map on MOVED   redirects   10   full map refreshes  10
4) Scatter-gather over 32 shards, 20,000 queries (ms)
wait for all shards         p50   3.0   p99  76.3
hedge to a replica at 10 ms p50   3.0   p99  12.9   extra requests 0.5%
deadline 15 ms, partial     complete answers 85.1%   avg shards missing 0.16
5) Merging results from 4 shards (sizes 10, 100, 1000, 10000 rows for AVG)
AVG as average of shard averages 83.97   SUM/COUNT merge 108.02
page 3 (OFFSET 20 LIMIT 10) naive pushdown: 10 of 10 rows wrong
page 3 with LIMIT 30 per shard, then offset:  0 of 10 rows wrong
6) Connections per shard primary (max_connections 1000)
300 app pods, pool 10 each, direct      :  3000 per shard
6 proxies, Little: 6000 qps x 2 ms = 12 in flight; pool 7 per proxy:  42 per shard
done`,
    observe: [
      'A proxy adds one hop each way (+0.5 ms here) to every request; a token-aware any-node driver matches the smart client because it lands on a replica.',
      'A TTL-only cache keeps sending requests to the old shard until each router’s timer fires: 16,935 at 30 s and 2,396 at 5 s. A version check at the shard serves none there and costs one retry per router.',
      'With slots moving in batches, fixing one slot per MOVED costs 892 redirects; refreshing the whole map costs 10 redirects and 10 refreshes.',
      'With 32 shards and a 0.5% slow path per shard, waiting for all shards pushes p99 to 76.3 ms. Hedging at 10 ms cuts it to 12.9 ms for 0.5% extra requests; a 15 ms deadline returns a complete answer 85.1% of the time.',
      'Uneven shard sizes make the average of averages wrong (83.97 vs 108.02), and pushing OFFSET to each shard returns 10 wrong rows out of 10.',
      'Pooling through 6 proxies turns 3,000 connections per shard into 42.',
    ],
    tryNext: [
      'Change `HOP = 0.25` to `HOP = 1.0` (cross-zone proxy) and compare the proxy row with the smart client.',
      'Change `rnd.random() < 0.005` in `shard_time` to `rnd.random() < 0.02` and watch the wait-for-all p99 and the hedge rate grow.',
      'Change `range(32)` in section 4 to `range(128)` to see how fan-out width hurts tail latency.',
      'Change `for ttl in (30, 5):` to `for ttl in (60, 1):` and `routers, rate = 20, 50` to `routers, rate = 200, 50` to see stale traffic scale with routers.',
      'Change `qps, svc = 6000, 0.002` to `qps, svc = 6000, 0.02` (slow queries) and see the pool size needed per proxy.',
    ],
    realTool: {
      title: 'Optional: watch MOVED and ASK in a local Redis Cluster',
      prereqs: ['Docker.', 'About 300 MB of RAM.', 'Not run by the author of this page; check the output against your own run.'],
      files: [
        {
          name: 'cluster.sh',
          lang: 'bash',
          code: `docker network create rc
for p in 7001 7002 7003; do
  docker run -d --name r$p --net rc redis:7.2 redis-server --port $p --cluster-enabled yes --cluster-config-file nodes.conf --appendonly no
done
IPS=$(for p in 7001 7002 7003; do printf '%s:%s ' $(docker inspect -f '{{.NetworkSettings.Networks.rc.IPAddress}}' r$p) $p; done)
docker run --rm --net rc redis:7.2 redis-cli --cluster create $IPS --cluster-replicas 0 --cluster-yes`,
        },
      ],
      run: [
        'bash cluster.sh',
        'docker exec r7001 redis-cli -p 7001 CLUSTER KEYSLOT user:42',
        'docker exec r7001 redis-cli -p 7001 SET user:42 hello',
        'docker exec r7001 redis-cli -c -p 7001 SET user:42 hello',
        'docker exec r7001 redis-cli -p 7001 CLUSTER SHARDS',
        'docker rm -f r7001 r7002 r7003 && docker network rm rc',
      ],
      expected: [
        '`CLUSTER KEYSLOT user:42` prints a slot number between 0 and 16383.',
        'Without `-c`, if that slot lives on another node, `SET` returns `(error) MOVED <slot> <ip>:<port>`; nodes do not proxy.',
        'With `-c`, redis-cli follows the redirect and prints `OK`, often with a "Redirected to slot" line.',
        '`CLUSTER SHARDS` lists each node with its slot ranges: the same map a smart client caches.',
      ],
    },
  },
  math: {
    question:
      'A routing proxy fleet serves 60,000 queries/s at peak over 32 shards. 90% of queries carry the shard key; 10% scatter to all 32 shards. Each proxy handles about 20,000 shard calls/s at its CPU target, and a shard call takes 2 ms. How many proxies do you need, and how many connections should each shard expect?',
    assumptions: [
      'One shard call per single-shard query; 32 shard calls per scatter query.',
      'Proxy cost scales with shard calls (parse, send, merge), so 20,000 calls/s per proxy is an assumed planning number.',
      'Calls spread evenly across shards; in flight per shard follows Little’s law (rate x service time).',
      'Pool size per shard is 3x the average in flight to absorb bursts, as in the lab.',
    ],
    steps: [
      { say: 'Single-shard calls per second (90% of 60,000)', expr: '60000 * 90 / 100', value: 54000, unit: 'calls/s' },
      { say: 'Scatter calls per second (10% x 32 shards)', expr: '60000 * 10 / 100 * 32', value: 192000, unit: 'calls/s' },
      { say: 'Total shard calls per second', expr: 's1 + s2', value: 246000, unit: 'calls/s' },
      { say: 'Share of shard work caused by scatters', expr: 's2 / s3 * 100', value: 78.05, unit: '%' },
      { say: 'Proxies needed for CPU at 20,000 calls/s each', expr: 's3 / 20000', value: 12.3, unit: 'proxies' },
      { say: 'Calls per shard per second', expr: 's3 / 32', value: 7687.5, unit: 'calls/s' },
      { say: 'Average in flight per shard (x 2 ms)', expr: 's6 * 0.002', value: 15.375, unit: 'queries' },
      { say: 'Pooled connections per shard (3x headroom)', expr: 's7 * 3', value: 46.125, unit: 'connections' },
      { say: 'Proxies if the top scatter became a lookup (single-shard only)', expr: 's1 / 20000', value: 2.7, unit: 'proxies' },
    ],
    answer:
      'Round 12.3 up to **13 proxies** for CPU, then add headroom for a zone loss and rolling deploys, for example about 16 across 3 zones. Each shard sees about **46 pooled connections** across the fleet (about 3 per proxy), far below a typical `max_connections`. The big lever is the 10% of scatter queries: they cause **78% of shard work**, and turning them into targeted reads would cut the fleet need to about 3 proxies.',
    sanity:
      'Scatter cost grows with shard count: at 64 shards the same 10% scatters would be about 88% of the work. If proxies spend most CPU on fan-out, fix the query shape (lookup index, denormalised copy, search system) before adding proxies.',
  },
  practice: [
    {
      q: 'Your Redis Cluster client logs thousands of MOVED replies during a rebalance even though slots move in a few large batches. What client change helps most?',
      options: [
        'Refresh the whole slot map on MOVED (rate-limited)',
        'Retry the same node until it answers',
        'Treat ASK like MOVED and update the map',
        'Lower the client timeout',
      ],
      answer: 0,
      why: 'Slots usually move together, so one full refresh fixes many slots at once (lab: 892 vs 10 redirects). ASK is a one-off hop during migration and should not update the map.',
    },
    {
      q: 'A proxy runs `SELECT ... ORDER BY score DESC LIMIT 10 OFFSET 20` on 4 shards by forwarding the query unchanged and merging. What is wrong?',
      options: [
        'Nothing; each shard applies the offset correctly',
        'The router must send `LIMIT 30` without offset to each shard, merge, then skip 20',
        'The router should only ask one shard',
        'It should use AVG instead of ORDER BY',
      ],
      answer: 1,
      why: 'The global rows 21–30 can come from any shard’s top 30. Pushing OFFSET per shard skips rows that belong on the page (lab: 10 of 10 wrong).',
    },
    {
      q: 'A chunk moved from shard A to shard B. Routers cache the map with a 30 s TTL. Which addition stops writes landing on A after the move?',
      options: [
        'A shorter TTL of 5 s',
        'More routers',
        'Shards reject requests tagged with an older map version, and the router refreshes and retries',
        'Client-side retries on timeout',
      ],
      answer: 2,
      why: 'A shorter TTL only shrinks the window (lab: 2,396 still served by the old shard). A version check at the shard closes it, at the cost of one retry per router.',
    },
    {
      q: 'Users sometimes do not see their own comment right after posting. Reads go to replicas. Which fix is the most targeted?',
      options: [
        'Turn off replicas entirely',
        'Increase the replica count',
        'Add a cache with a long TTL',
        'Route a user’s reads to the primary for a short window after they write, or wait for the replica to reach the write position',
      ],
      answer: 3,
      why: 'Read-your-writes needs only the writer’s next reads to be fresh. Pinning or position-waiting keeps replica offload for everyone else.',
    },
    {
      q: 'You add hedged reads to a 32-shard scatter. During a cluster-wide slowdown, shard QPS rises and latency gets worse. What is missing?',
      options: [
        'A cap on hedges (token bucket) and an automatic switch-off when many shards are slow',
        'A longer deadline',
        'Hedging writes too',
        'More shards',
      ],
      answer: 0,
      why: 'Hedges help with one slow shard but add load when all are slow. Budget them as a small percent of requests and stop when the slowness is widespread.',
    },
  ],
  rapidFire: [
    {
      q: 'Smart client vs proxy in one line?',
      a: 'Smart client: no hop, but routing logic and connections in every app. Proxy: one implementation and pooled connections, at the cost of a hop and a fleet to run.',
    },
    {
      q: 'What is the difference between MOVED and ASK in Redis Cluster?',
      a: 'MOVED means the slot now lives elsewhere: update the map. ASK means it is mid-migration: send `ASKING` then the command to the target once, and keep the map.',
    },
    {
      q: 'Why can a scatter-gather p99 be much worse than any single shard’s p99?',
      a: 'The query waits for the slowest of N shards, so a rare slow path on each shard becomes common across 32 of them. Hedging and deadlines cut that tail.',
    },
    {
      q: 'How do you size router-to-shard pools?',
      a: 'Little’s law: in flight = rate x service time per shard, times a burst factor, divided by the number of routers. Queue at the router rather than opening more connections.',
    },
    {
      q: 'What does a router do while the topology store is down?',
      a: 'Keeps routing with its last known map; shards that reject stale versions catch moves it missed. Map changes (moves, splits) stop until the store recovers.',
    },
  ],
  scenarios: [
    {
      prompt:
        'A user service has moved from one MySQL primary to 8 shards keyed by user_id. Go, Java and Python services all query it, and login looks users up by email. Design the routing.',
      level: 'SDE-2',
      clarify: [
        'Read and write rates, and the share of queries that carry user_id?',
        'How many app pods per language, and the shards’ `max_connections`?',
        'Is it acceptable for a profile read to be a second stale?',
      ],
      estimate: [
        '600 pods with a pool of 10 connecting directly would open 6,000 connections per shard; a proxy tier with small pools brings that to tens.',
        'If login is 5% of 40,000 queries/s, scattering it to 8 shards adds 2,000 x 8 = 16,000 shard calls/s; a lookup turns that into 4,000.',
      ],
      design: [
        'Put a routing proxy (for example Vitess VTGate) in front of the shards so all three languages share one routing implementation and pooled connections.',
        'Route by user_id with a hash vindex; add a unique lookup vindex on email so login is two targeted reads instead of an 8-shard scatter.',
        'Keep the map in the topology store; proxies watch it, and shards reject stale versions during moves.',
        'Send profile reads to replicas with a lag limit, but route a user’s reads to the primary for a few seconds after they update their profile.',
      ],
      failures: [
        'Proxy fleet loss: run proxies in each zone behind a load balancer and size for one zone down.',
        'Email lookup and user row disagree after a partial failure: write both in one router-managed flow and run a periodic consistency check.',
      ],
      tradeoffs: [
        'A proxy adds a hop (about +0.5 ms in the lab model) but removes per-language routing code and thousands of connections.',
        'The lookup vindex adds an extra write per signup and per email change in exchange for cheap logins.',
      ],
      signal:
        'Chooses router placement from the language and connection constraints, removes the hot scatter with a lookup, and handles stale maps and read-your-writes explicitly.',
    },
    {
      prompt:
        'Design the routing tier for a multi-tenant SaaS on 64 Postgres shards, 200,000 queries/s, where a few tenants are 1,000x larger than the median and must be movable between shards without downtime.',
      level: 'SDE-3',
      clarify: [
        'Share of queries scoped to one tenant vs cross-tenant (admin, analytics)?',
        'Largest tenant’s data size and write rate, and the target move time?',
        'Latency budget per query and any data-residency rules per tenant?',
      ],
      estimate: [
        'At 20,000 shard calls/s per proxy and 98% single-tenant queries plus 2% scatters to 64 shards: 196,000 + 256,000 = 452,000 shard calls/s, so about 23 proxies before headroom. Scatters are 57% of the work.',
        'Directory: 100,000 tenants x about 100 bytes is about 10 MB, small enough to cache fully in every proxy.',
      ],
      design: [
        'A stateless proxy fleet per zone (in the style of Figma’s DBProxy or Vitess VTGate) that parses queries, routes by tenant_id and pools connections to PgBouncer or the shards.',
        'A directory maps tenant to shard with a version, stored in a consensus-backed store; proxies cache it fully and watch for changes with jitter.',
        'Shards check the directory version on each request and reject stale routes, so a move cannot write to the old shard.',
        'Tenant move: copy with logical replication, catch up, then a short cutover where proxies buffer that tenant’s writes, bump the version, and drain to the new shard.',
        'Cross-tenant queries go to a separate path with deadlines, row limits and correct merge rewrites, or to a warehouse; hedging only for idempotent reads, capped as a percent.',
      ],
      failures: [
        'Directory store outage: proxies keep serving from the cached directory; moves pause until it recovers.',
        'Cutover exceeds the buffer window: buffered writes fail with a retryable error, and the move rolls back to the old version.',
        'A huge tenant overloads one shard: give it a dedicated shard and per-tenant rate limits at the proxy.',
      ],
      tradeoffs: [
        'A directory gives per-tenant control and isolation at the cost of a highly available metadata store; pure hashing needs no store but cannot place big tenants.',
        'Buffering hides cutovers but adds latency and router memory during the switch.',
      ],
      diagram: {
        title: 'Directory-routed proxies with versioned moves',
        alt: 'Apps send queries to a proxy fleet. Proxies cache a tenant directory that is watched from a consensus store. Tenant acme routes to shard 7 at version 12. During a move, proxies buffer acme’s writes, the version becomes 13 pointing at shard 9, and the buffer drains to shard 9.',
        art: `
 [apps] -> LB -> [proxy fleet, per zone]
                   | cache: acme -> s7 v12
                   | watch
                 [directory store (consensus)]
 normal:  acme query --(v12)--> [s7]
 move acme: copy s7 -> s9, catch up
   1 proxies buffer acme writes
   2 directory: acme -> s9 v13
   3 drain buffer --(v13)--> [s9]
   s7 now rejects acme (stale v12)
`,
      },
      signal:
        'Quantifies scatter cost, uses a versioned directory for large tenants, makes moves safe with shard-side version checks and bounded buffering, and keeps routing alive when the metadata store is down.',
    },
  ],
  sources: [
    { title: 'Vitess: VTGate', url: 'https://vitess.io/docs/concepts/vtgate/' },
    { title: 'Vitess: VTGate buffering', url: 'https://vitess.io/docs/reference/features/vtgate-buffering/' },
    { title: 'Vitess: Vindexes (functional and lookup)', url: 'https://vitess.io/docs/reference/features/vindexes/' },
    { title: 'MongoDB: mongos query routing', url: 'https://www.mongodb.com/docs/manual/core/sharded-cluster-query-router/' },
    { title: 'MongoDB: config servers', url: 'https://www.mongodb.com/docs/manual/core/sharded-cluster-config-servers/' },
    { title: 'MongoDB: read preference maxStalenessSeconds', url: 'https://www.mongodb.com/docs/manual/core/read-preference-staleness/' },
    { title: 'Redis Cluster specification (slots, MOVED, ASK)', url: 'https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/' },
    { title: 'Citus: query processing', url: 'https://docs.citusdata.com/en/stable/develop/reference_processing.html' },
    { title: 'Envoy: Redis proxy', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_protocols/redis' },
    { title: 'ProxySQL: multiplexing', url: 'https://proxysql.com/documentation/multiplexing/' },
    { title: 'Cassandra: Dynamo architecture (coordinator, replication)', url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html' },
    { title: 'CockroachDB: distribution layer', url: 'https://www.cockroachlabs.com/docs/stable/architecture/distribution-layer' },
    { title: 'How Figma’s databases team lived to tell the scale', url: 'https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/' },
    {
      title: 'Partitioning GitHub’s relational databases to handle scale',
      url: 'https://github.blog/engineering/infrastructure/partitioning-githubs-relational-databases-scale/',
    },
  ],
};

export default c;
