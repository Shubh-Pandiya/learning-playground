import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'read-model',
  eli5: {
    analogy: 'The library’s card catalogues',
    story: [
      'A library keeps its books on shelves in one order. Finding "every book by this author" by walking the shelves would take all day, so the library keeps card catalogues: one sorted by author, one by title, one by subject.',
      'Each catalogue is a copy of facts about the books, arranged for one kind of question. When a new book arrives, a librarian adds cards to each catalogue, usually a little later.',
      'A **read model** is that catalogue for software. The **source of truth** (tables or events) is arranged for safe writing. A read model is a separate copy shaped for one screen or query, so reads become a single fast lookup.',
      'The price is that copies can be briefly out of date and must be kept in sync. Good designs make that delay small, visible and harmless to the person who just made a change.',
    ],
    mapping: [
      { everyday: 'Books on the shelves', technical: 'The **write model**: normalised tables or an event store, where rules are checked.' },
      { everyday: 'The author catalogue', technical: 'One **read model**: a table, index or cache entry shaped for one query, e.g. `orders_by_customer`.' },
      { everyday: 'The librarian adding cards', technical: 'The **projector** or CDC pipeline that copies changes into each view.' },
      { everyday: '"Cards updated up to Tuesday" note', technical: 'The view’s **checkpoint** or freshness timestamp, used to show or check staleness.' },
      {
        everyday: 'Asking the librarian "is my new book in yet?"',
        technical: 'A **read-your-writes token**: the reader asks the view to be at least as new as their own write.',
      },
      {
        everyday: 'A separate catalogue just for children’s books',
        technical: 'A **specialised store** per view: search engine, key-value table, Redis list, column store.',
      },
    ],
    terms: [
      { term: 'Read model (view)', means: 'A copy of data shaped for a specific query, kept up to date from the source of truth.' },
      { term: 'Denormalised', means: 'Data from several tables copied into one row or document so a read needs no joins.' },
      { term: 'CQRS', means: 'Command Query Responsibility Segregation: separate models (and often stores) for writing and for reading.' },
      { term: 'Materialised view', means: 'A stored query result that is refreshed or maintained instead of being recomputed on every read.' },
      { term: 'Eventual consistency', means: 'The view will match the source once updates stop flowing, but may briefly lag behind it.' },
      { term: 'Staleness', means: 'How old the data in the view is compared with the source, usually measured in seconds.' },
      { term: 'Write amplification', means: 'One change in the source causing many writes in views, such as a rename touching every order row.' },
      { term: 'Fan-out', means: 'Copying one item into many places, for example one post into the timelines of all followers.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'A query with a freshness token, and the write path that feeds it',
      alt: 'A command writes to the source and returns position 9001. The projector copies changes into the view and updates its checkpoint. The client queries with min position 9001; the query API waits briefly until the view checkpoint passes it, checks the cache, reads the view and returns the result with a staleness header.',
      art: `
 WRITE: client -> command API -> source of truth
        <- {ok, position: 9001}
        source --(events / CDC)--> projector
        projector -> view rows + checkpoint (8990..)
 READ:  client -> query API ?minPosition=9001
   1 view checkpoint >= 9001 ? else wait (<= 1 s)
     still behind -> read source for this user
   2 cache hit ? return
   3 view lookup by key (one index probe)
   4 respond + header "data-as-of: pos 9003"
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A view is laid out for its query: primary key = lookup key, rows already joined and sorted, sometimes pre-paged. Typical shapes are a wide row per entity, a list per owner (timeline), an inverted index (search) or pre-aggregated buckets (counts per day).',
      },
      {
        layer: 'Disk',
        detail:
          'Reads become single index probes or short range scans instead of multi-table joins. Writes multiply: each source change may update several views and several rows per view, so view storage and write IOPS are where the cost moves.',
      },
      {
        layer: 'Memory',
        detail:
          'Hot views are often served from memory: a cache in front of the view, Redis lists for timelines, or an in-memory index in a streaming database. Memory size decides how much of the view can be hot, so capping per-user lists (for example the newest 800 items) is common.',
      },
      {
        layer: 'Network',
        detail:
          'One round trip per page instead of one per joined service. In microservices this removes request fan-out on the read path: the view already holds copies of data owned by other services.',
      },
      {
        layer: 'Protocol',
        detail:
          'The query API can accept a freshness parameter (`minPosition`, `minVersion`, a causal session token) and return the data’s position or timestamp in a header, so clients can decide whether to wait, retry or show a "syncing" hint.',
      },
      {
        layer: 'Control plane',
        detail:
          'Each view needs an owner, a schema version, a freshness SLO, lag and drift alerts, and a rebuild runbook. Aliases or routing config decide which version of a view a query hits, which is how views are swapped without downtime.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'How far the read side is separated from the write side',
      intro:
        'Read models range from "the same database, a stored query" to "a different store, fed by events". Move right on this scale only when the simpler step no longer meets the read latency or scale target.',
      strategies: [
        {
          name: 'Read replica (same schema, copied)',
          plain: 'Send reads to copies of the primary database that replay its log, keeping the same tables.',
          how: [
            'The primary streams its write-ahead log or binlog to replicas.',
            'Reads that can tolerate a little lag go to replicas; writes and critical reads go to the primary.',
            'Replica lag is monitored and lagging replicas are taken out of rotation.',
          ],
          diagram: {
            title: 'Same tables, more read capacity',
            alt: 'Writes go to the primary database, which streams its log to two replicas. Reads are spread over the replicas, which may be a little behind.',
            art: `
 writes -> [primary] --WAL--> [replica 1]  <- reads
                     \\-WAL--> [replica 2]  <- reads
 replica lag: 20 ms .. seconds under load
`,
          },
          pros: ['No new code or data model.', 'Scales read throughput quickly.'],
          cons: ['Same schema: joins stay slow.', 'Stale reads unless routed carefully.'],
          useCases: ['Dashboards and list pages on a growing OLTP database.', 'Offloading reporting queries from the primary.'],
          avoidWhen: 'The read is slow because of its shape (joins, search, aggregation), not because of volume.',
        },
        {
          name: 'Database materialized view (refresh on schedule)',
          plain: 'Store the result of a query inside the same database and recompute it every few minutes.',
          how: [
            '`CREATE MATERIALIZED VIEW sales_by_day AS SELECT ...`.',
            'Refresh on a schedule; with `CONCURRENTLY` (Postgres) readers are not locked out, which needs a unique index.',
            'Queries read the stored result.',
          ],
          diagram: {
            title: 'Stored query, refreshed periodically',
            alt: 'Base tables feed a materialized view through a refresh every 15 minutes. Readers query the view; data is up to 15 minutes old.',
            art: `
 orders, items --REFRESH every 15 min--> mv_sales_by_day
 readers -> mv_sales_by_day   (age 0..15 min)
 refresh = re-run the whole query
`,
          },
          pros: ['Pure SQL; no pipeline to operate.', 'Consistent snapshot of the base tables.'],
          cons: ['Each refresh redoes the whole query.', 'Staleness averages half the interval.', 'Stays in the same database.'],
          useCases: ['Reporting and admin pages.', 'Leaderboards and summaries that can be minutes old.'],
          avoidWhen: 'Data must be fresh within seconds, or the query is too expensive to repeat often.',
        },
        {
          name: 'Denormalized table maintained by a projector',
          plain: 'Keep a table that already looks like the page, updated row by row whenever the source changes.',
          how: [
            'Design one table per screen: key = what the page looks up.',
            'Copy in fields from several sources (customer name, item count, totals).',
            'A projector or CDC consumer updates affected rows on each change.',
            'Volatile fields stay out, or are looked up at read time.',
          ],
          diagram: {
            title: 'One row per list entry, no joins',
            alt: 'Order, customer and item changes are applied by a projector to an orders-by-customer table holding the customer name, item count and total in each row.',
            art: `
 orders   --+
 customers -+--> projector --> orders_by_customer
 items    --+    (customer_id, order_id, name,
                  item_count, total, status, ver)
 page: SELECT * WHERE customer_id = ? LIMIT 20
`,
          },
          pros: ['One index probe per page.', 'Updates are incremental, so data is fresh within seconds.'],
          cons: ['Write amplification on shared fields (renames).', 'Code to maintain and replay.'],
          useCases: ['"My orders", "my bookings", account summaries.', 'Lists that join data owned by several services.'],
          avoidWhen: 'A database materialized view refreshed every few minutes is fresh enough.',
        },
        {
          name: 'CQRS read model in a separate store',
          plain: 'Split the system so commands write to one model and queries read from other models, often in different databases, fed by events.',
          how: [
            'Commands go to the write model, which checks rules and emits events.',
            'Projectors build one or more read models in stores chosen per query.',
            'Query services read only from read models.',
            'Each side scales and evolves on its own.',
          ],
          diagram: {
            title: 'Commands on one side, queries on the other',
            alt: 'Commands go to the write model, which emits events. Projectors build a SQL view, a search index and a cache. Queries read only from those read models.',
            art: `
 commands -> [write model] --events--+
                                     | projectors
          +--------------+-----------+--------+
          v              v                    v
   [SQL view]    [search index]        [Redis cache]
          ^              ^                    ^
 queries -+--------------+--------------------+
`,
          },
          pros: ['Each read store fits its query.', 'Read and write sides scale independently.', 'New views without touching the write side.'],
          cons: ['Eventual consistency everywhere.', 'More moving parts and more operational skill needed.'],
          useCases: ['Event-sourced systems.', 'Domains with very different read and write shapes (marketplaces, booking, catalogue search).'],
          avoidWhen: 'Plain CRUD where reads match the write schema; CQRS adds cost without benefit there.',
        },
        {
          name: 'Incrementally maintained materialized view (streaming)',
          plain: 'Declare the view in SQL and let a streaming engine keep it up to date with every change, instead of refreshing it.',
          how: [
            'Feed the engine change streams (Kafka, Postgres CDC).',
            'Define `CREATE MATERIALIZED VIEW ... AS SELECT ...` with joins and aggregates.',
            'Query it directly or sink it to a serving store.',
          ],
          diagram: {
            title: 'Always-maintained query result',
            alt: 'Change streams from Kafka and Postgres feed an engine that maintains the result of a SQL view continuously. Applications query the view or receive its updates.',
            art: `
 CDC / Kafka --> engine keeps SELECT ... GROUP BY
                 result updated per change
 app -> SELECT * FROM totals      (fresh in ~s)
 app -> SUBSCRIBE totals          (push updates)
`,
          },
          pros: ['Fresh within seconds without handler code.', 'Joins across sources.'],
          cons: ['A new stateful system to run and pay for.', 'Limits on which SQL can be maintained cheaply.'],
          useCases: ['Live operational dashboards over CDC.', 'Real-time aggregates feeding APIs (Materialize, RisingWave, ksqlDB, Flink SQL).'],
          avoidWhen: 'A scheduled refresh is fresh enough, or the view is a simple per-entity copy.',
        },
      ],
    },
    {
      name: 'Shape and store per query',
      intro:
        'Pick the store by the question the view answers: lookup by key, full-text search, a per-user list, or counts over time. One source often feeds several of these at once.',
      strategies: [
        {
          name: 'Key-value lookup view',
          plain: 'Store one ready-made document per id so a page is a single get by key.',
          how: [
            'Choose the key the page has (user id, order id).',
            'Store the whole page payload (or most of it) as one item.',
            'Overwrite the whole item on each change, guarded by version.',
          ],
          diagram: {
            title: 'One get per page',
            alt: 'A product page request uses product id 9 to fetch a single document containing title, price, stock and rating from a key-value store.',
            art: `
 GET product:9 -> {title, price, stock, rating, ver 41}
 one key, one read, ~1 ms
 new filter or sort? -> new view (built by replay)
`,
          },
          pros: ['Predictable single-digit-ms reads.', 'Scales horizontally by key.'],
          cons: ['Only one access path per table.', 'Large documents rewrite fully on small changes.'],
          useCases: ['Product pages, profile pages, session data.', 'DynamoDB or Cassandra tables designed one per access pattern.'],
          avoidWhen: 'Queries need ad-hoc filters, sorting or text search.',
        },
        {
          name: 'Search index view',
          plain: 'Copy documents into a search engine so users can filter, sort and type free text.',
          how: [
            'A projector or CDC sink indexes one document per entity, keyed by its id.',
            'Use external versions so older updates are rejected.',
            'New writes become searchable after the next refresh (about 1 s by default in Elasticsearch).',
            'Mapping changes require a reindex into a new index and an alias swap.',
          ],
          diagram: {
            title: 'Filter, sort, full text',
            alt: 'Listing changes are indexed into a search index by id with an external version. A user query with text and filters hits the index, which returns matching ids and facets.',
            art: `
 listing change -> index doc L-9 (version 130)
 query "sea view" + price < 200 + sort rating
   -> inverted index -> ids [L-9, L-3, ...] + facets
 visible after refresh (~1 s), not on ack
`,
          },
          pros: ['Text relevance, facets and geo queries.', 'Offloads heavy filtering from the primary.'],
          cons: ['Near-real-time, not immediate.', 'Reindexing large indexes is slow.', 'Not a source of truth.'],
          useCases: ['Catalogue, listing and message search.', 'Admin search across many entity types.'],
          avoidWhen: 'Lookups are by exact key only; a key-value view is cheaper.',
        },
        {
          name: 'Precomputed timeline (fan-out on write)',
          plain: 'When someone posts, push the post id into a stored list for each follower, so reading a feed is one list read.',
          how: [
            'On post: look up followers and append the post id to each follower’s list.',
            'Cap each list (for example the newest 800 entries).',
            'On read: fetch the list, then hydrate post details in bulk.',
          ],
          diagram: {
            title: 'Pay at write time, read cheaply',
            alt: 'A post from user A is inserted into the timeline lists of followers B, C and D. When B opens the app, one list read returns the latest post ids.',
            art: `
 A posts p7 -> followers(A) = [B, C, D]
   LPUSH tl:B p7   LPUSH tl:C p7   LPUSH tl:D p7
 B opens app -> LRANGE tl:B 0 50 -> [p7, p5, ...]
`,
          },
          pros: ['Fast, predictable reads.', 'Fits read-heavy feeds well.'],
          cons: ['Writes explode for accounts with millions of followers.', 'Delivery delay grows with follower count.'],
          useCases: ['Home feeds where most accounts have modest follower counts.', 'Notification inboxes.'],
          avoidWhen: 'A few accounts have millions of followers and post often, unless you add the hybrid rule.',
        },
        {
          name: 'Merge at read time (fan-out on read)',
          plain: 'Store each author’s own posts only, and build a reader’s feed by merging the latest posts of everyone they follow.',
          how: [
            'On post: append to the author’s own list only.',
            'On read: fetch the followee list and their recent posts.',
            'Merge by time, take the top N, cache briefly.',
          ],
          diagram: {
            title: 'Pay at read time',
            alt: 'When user B opens the app, the system reads the recent posts of A, E and F, whom B follows, merges them by time and returns the top results.',
            art: `
 B opens app -> following(B) = [A, E, F, ... 200]
   read recent(A), recent(E), recent(F) ...
   merge by time -> top 50
`,
          },
          pros: ['Cheap writes, even for celebrities.', 'No stored per-user lists.'],
          cons: ['Each read touches many sources.', 'Read latency grows with following count.'],
          useCases: ['Low read volume or small following counts.', 'The celebrity part of a hybrid feed.'],
          avoidWhen: 'Reads vastly outnumber writes and users follow hundreds of accounts.',
        },
        {
          name: 'Hybrid feed (push for most, pull for celebrities)',
          plain: 'Fan out on write for normal accounts and merge the few very large accounts in at read time.',
          how: [
            'Accounts above a follower threshold are marked "pull".',
            'Posts from normal accounts are pushed to follower lists.',
            'On read: take the stored list plus recent posts of followed "pull" accounts, merge.',
          ],
          diagram: {
            title: 'Bounded writes, bounded reads',
            alt: 'Normal accounts push posts into follower timelines. A celebrity’s posts stay in their own list. On read, the stored timeline is merged with recent posts from the few celebrities the user follows.',
            art: `
 normal A posts -> push to followers' lists
 celebrity C posts -> only C's own list
 B reads: tl:B  +  recent(C1, C2, C3) -> merge -> top 50
`,
          },
          pros: ['Caps the worst-case write per post.', 'Keeps most reads to one list plus a few merges.'],
          cons: ['Two code paths and a threshold to tune.', 'Ranking must work across both.'],
          useCases: ['Social feeds with heavy-tailed follower counts.'],
          avoidWhen: 'Follower counts are all small; plain fan-out on write is simpler.',
        },
        {
          name: 'Pre-aggregated rollups',
          plain: 'Keep running counts and sums per key and time bucket so dashboards never scan raw rows.',
          how: [
            'Choose buckets (per minute, hour, day) and dimensions (country, product).',
            'Each event increments the matching buckets (idempotently).',
            'Queries sum a few buckets instead of millions of rows.',
          ],
          diagram: {
            title: 'Buckets instead of scans',
            alt: 'Sale events increment counters in hourly buckets by country. A dashboard for today reads 24 buckets per country instead of scanning every sale.',
            art: `
 sale(FR, 12:07, 30) -> bucket[FR][12:00] += 30
 sale(DE, 12:09, 15) -> bucket[DE][12:00] += 15
 dashboard "today, FR" = sum of 24 hourly buckets
`,
          },
          pros: ['Tiny, fast queries.', 'Fixed storage per bucket.'],
          cons: ['Only answers the pre-chosen dimensions.', 'Increments need dedup to stay correct.'],
          useCases: ['Live dashboards, rate counters, usage billing.', 'Column stores and real-time OLAP (ClickHouse, Druid, Pinot).'],
          avoidWhen: 'Users need arbitrary slicing on raw data; use a column store over raw events instead.',
        },
      ],
    },
    {
      name: 'Caching in front of a read model',
      intro:
        'A cache is the cheapest read model of all: a copy of an answer kept close to the reader. The questions are who fills it, when it expires and what happens when a hot entry disappears.',
      strategies: [
        {
          name: 'Cache-aside on the view',
          plain: 'The app checks the cache first and, on a miss, reads the view and stores the answer with a time-to-live.',
          how: [
            'GET key from cache; on hit, return.',
            'On miss, read the view or source, then SET with a TTL.',
            'On change, delete the key (or let the TTL expire).',
            'Use single-flight or a short lock so one request refills a hot key.',
          ],
          diagram: {
            title: 'Miss once, hit many times',
            alt: 'A request misses the cache, reads the view, stores the answer with a 60-second time-to-live and returns it. Later requests within 60 seconds hit the cache.',
            art: `
 req -> cache GET k --miss--> view read -> SET k ttl 60
                    <---------- value -------+
 next requests (60 s) -> cache GET k --hit--> value
 change -> DEL k  (or wait for ttl)
`,
          },
          pros: ['Simple and widely understood.', 'Only hot keys take memory.'],
          cons: ['First read after expiry is slow.', 'Stale until TTL or invalidation.', 'Stampedes on hot keys without single-flight.'],
          useCases: ['Product and profile pages in front of a SQL or KV view.', 'Expensive aggregate queries.'],
          avoidWhen: 'Each key is read about once; the hit ratio will be too low to pay off.',
        },
        {
          name: 'Write-populated cache (projector fills the cache)',
          plain: 'Treat the cache itself as the read model: the projector writes the new value into it on every change.',
          how: [
            'The projector computes the page payload on each change.',
            'It SETs the key in the cache (no TTL, or a long one).',
            'Reads hit the cache only; a miss means "rebuild this key".',
          ],
          diagram: {
            title: 'Cache is always warm',
            alt: 'A change event goes to the projector, which writes the new value straight into the cache. Readers only read from the cache.',
            art: `
 change --> projector --SET product:9 {..., ver 42}--> cache
 readers --> cache GET product:9  (no miss path)
 cache lost? -> replay or bulk reload from the view
`,
          },
          pros: ['No cold misses or stampedes.', 'Freshness equals projector lag.'],
          cons: ['Memory for every key, hot or not.', 'Cache loss needs a reload plan.'],
          useCases: ['Timelines and counters in Redis.', 'Small, hot data sets (feature flags, config, prices).'],
          avoidWhen: 'The key space is much larger than memory and mostly cold.',
        },
      ],
    },
    {
      name: 'Freshness for the reader: hiding the lag',
      intro:
        'Most readers never notice a second of lag. The one who does is the person who just made the change. These strategies target that person without making every write synchronous.',
      strategies: [
        {
          name: 'Accept staleness and show it',
          plain: 'Serve the view as it is and tell the user how fresh it is.',
          how: [
            'Return the view’s "as of" time with each response.',
            'Show a hint when it is older than the SLO ("updated 2 min ago").',
            'Alert the team when the SLO is breached.',
          ],
          diagram: {
            title: 'Honest about age',
            alt: 'The API returns data with a data-as-of time. The UI shows "updated 40 seconds ago" when the data is older than a threshold.',
            art: `
 GET /dashboard -> {data..., asOf: 12:00:20}
 now 12:01:00 -> UI: "updated 40 s ago"
 lag > SLO -> page the owner
`,
          },
          pros: ['No extra work on the write path.', 'Users understand a timestamp.'],
          cons: ['Does not help the user who just changed something.', 'Lag numbers must be measured end to end, or the label can mislead.'],
          useCases: ['Dashboards, analytics, other people’s content.'],
          avoidWhen: 'The user is looking at their own change right after making it.',
        },
        {
          name: 'Read your writes with a consistency token',
          plain: 'The write returns a position; the next read passes it back and the view waits until it has caught up to that position.',
          how: [
            'The command returns the event position or entity version it wrote.',
            'The client sends it as `minPosition` on the next read.',
            'The query API waits (bounded, for example 1 s) for the view checkpoint to pass it.',
            'On timeout, read from the source or return "still saving".',
          ],
          diagram: {
            title: 'Wait only for the writer',
            alt: 'A user saves and receives position 9001. Their next read sends min position 9001. The view is at 8990, so the API waits until it reaches 9001 and then returns fresh data.',
            art: `
 save -> {ok, pos 9001}
 GET /profile?minPosition=9001
   view checkpoint 8990 -> wait ...
   view checkpoint 9003 -> read view -> fresh data
   timeout 1 s          -> read source instead
`,
          },
          pros: ['Exact: the writer sees their change.', 'Other readers pay nothing.'],
          cons: ['Token must travel through the client.', 'Waits add latency when lag spikes.'],
          useCases: ['Settings and profile pages after save.', 'Order confirmation pages fed by an async view.'],
          avoidWhen: 'The view is updated inline, or the user never re-reads their own change.',
        },
        {
          name: 'Session-pinned reads (read from the source for a while)',
          plain: 'For a short time after a user writes, send that user’s reads to the source of truth or the primary.',
          how: [
            'On write, set a "recently wrote" flag with an expiry (cookie or session).',
            'While set, route this user’s reads of that entity to the primary or source.',
            'After expiry, go back to the view or replicas.',
          ],
          diagram: {
            title: 'Writer reads the primary briefly',
            alt: 'After a write, the user’s session is marked for 5 seconds. During that time their reads go to the primary; other users and later reads use the replica or view.',
            art: `
 save -> primary; session.pin_until = now + 5 s
 read within 5 s  -> primary   (fresh)
 read after 5 s   -> replica / view
 other users      -> replica / view
`,
          },
          pros: ['No token plumbing.', 'Works with plain read replicas.'],
          cons: ['Pin time is a guess.', 'Extra load on the primary after busy write bursts.'],
          useCases: ['Web apps on primary plus replicas.', 'Forms followed by a redirect to a list page.'],
          avoidWhen: 'The source is expensive to query, or lag regularly exceeds the pin window.',
        },
        {
          name: 'Optimistic UI (client shows its own change)',
          plain: 'The client updates its screen with the change straight away and reconciles when the server view catches up.',
          how: [
            'On save, the client updates its local state immediately.',
            'It keeps the pending change until the server returns a newer version.',
            'On error, it rolls back and shows a message.',
          ],
          diagram: {
            title: 'The screen does not wait for the view',
            alt: 'The client shows the new name immediately and marks it pending. When the view later returns version 8 or higher, the pending marker is cleared.',
            art: `
 click save -> UI shows "Alice B." (pending, v8)
 server view returns v7 -> keep local v8
 server view returns v8 -> clear pending
 error -> roll back + toast
`,
          },
          pros: ['Instant feel.', 'No server changes to the read path.'],
          cons: ['Only the same client benefits.', 'Conflict and rollback handling in the client.'],
          useCases: ['Likes, edits, chat messages, to-do lists.'],
          avoidWhen: 'Other devices or users must see the change immediately, or rollback would confuse users (payments).',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Time travel between replicas',
      plain: 'Consecutive reads from the same user land on copies with different lag, so data appears, disappears and reappears.',
      symptom: 'A comment shows, then vanishes on refresh, then comes back; users report "flicker" and duplicate their actions.',
      detect: 'Log the replica or view position served per request and count sessions where a later response has a lower position.',
      prevent: 'Sticky routing per session, or pass the highest position seen as a token so no replica older than it can answer (monotonic reads).',
      fix: 'Pin sessions to one replica or add position checks in the read path; take chronically lagging replicas out of rotation.',
      diagram: {
        title: 'Newer, then older, on refresh',
        alt: 'A user’s first read goes to replica 1, which already has comment 7. A refresh goes to replica 2, which lags and has not got it yet, so the comment disappears.',
        art: `
 replica 1 at pos 9005 (has comment 7)
 replica 2 at pos 8990 (not yet)
 read #1 -> replica 1 -> comment 7 shown
 read #2 -> replica 2 -> comment 7 gone   <- flicker
 fix: send maxSeen=9005; replica 2 must wait or skip
`,
      },
    },
    {
      name: 'Full refresh blocks or overloads',
      plain: 'A scheduled materialized view refresh locks readers out or takes longer than the interval between refreshes.',
      symptom: 'Reports hang every 15 minutes; refreshes start piling up; database CPU stays near 100%.',
      detect: 'Track refresh duration against the interval, and lock waits on the view during refresh.',
      prevent:
        'Use non-blocking refresh (Postgres `REFRESH MATERIALIZED VIEW CONCURRENTLY` with a unique index), stop overlapping runs, or move to incremental maintenance.',
      fix: 'Lengthen the interval as a stopgap, then rebuild the view as a projector-maintained table or a streaming view.',
    },
    {
      name: 'Deletes never reach the view',
      plain: 'The pipeline handles inserts and updates but not deletes (hard deletes, soft-delete flags or tombstones), so removed items live on in the view.',
      symptom: 'Deleted products still appear in search; GDPR-erased users show up in lists.',
      detect: 'Periodic id-set comparison between source and view; a test that deletes an entity and checks every view.',
      prevent: 'Emit explicit delete events or CDC tombstones, map soft-delete flags to removals, and include deletes in contract tests.',
      fix: 'Run a reconciliation job that removes orphaned ids, then fix the projector and replay deletes.',
    },
    {
      name: 'Thundering herd on an expired view entry',
      plain: 'A very hot cache key expires and thousands of concurrent requests all miss and hit the view or source at once.',
      symptom: 'Periodic latency spikes and database CPU spikes aligned with TTL expiry on popular keys.',
      detect: 'Miss rate per key and backend queries per key per second; spikes at fixed TTL intervals.',
      prevent: 'Single-flight (one refill per key), refresh-ahead before expiry, TTL jitter, or a write-populated cache for hot keys.',
      fix: 'Temporarily extend TTLs on hot keys and add a per-key refill lock.',
    },
    {
      name: 'New query forced onto the wrong view',
      plain: 'A product change adds a filter or sort the existing view was not designed for, and the team bolts it on with a scan.',
      symptom: 'One endpoint’s p99 grows with data size; full scans or scatter-gather queries appear in slow logs.',
      detect: 'Review query plans for every new read path; alert on scans over a row threshold.',
      prevent: 'Treat each new access pattern as a design decision: add an index, a new view or a search index, built by replay.',
      fix: 'Build the right view side by side, switch the endpoint, retire the slow path.',
    },
    {
      name: 'Revoked access still visible in the view',
      plain: 'Permissions are copied into the view (who may see what), and a revocation is applied later than the content, or not at all.',
      symptom: 'A removed team member can still search and open documents for minutes or hours.',
      detect: 'Security tests that revoke access and immediately query every view; audit logs that join reads with current permissions.',
      prevent: 'Check authorisation against the source of truth at read time, or filter by a small, fast-updating ACL view kept separate from content.',
      fix: 'Force-refresh affected ACL entries, then move permission checks to read time for sensitive data.',
    },
    {
      name: 'Indexed but not yet searchable',
      plain: 'The search engine acknowledges a write before the document is visible to queries, so a create-then-search flow misses it.',
      symptom: 'Tests that create and then search are flaky; users do not find an item they just created.',
      detect: 'Measure time from index acknowledgement to first search hit; flaky test reports.',
      prevent:
        'For the writer, read the item by id from the source or use the engine’s refresh-on-write option sparingly; design UX around near-real-time search.',
      fix: 'Change flows to show the created item directly instead of searching for it.',
    },
  ],
  matrix: {
    caption: 'Read-model strategies compared (relative, for typical OLTP-backed products).',
    rows: [
      {
        strategy: 'Read replica',
        latency: 'Same as primary',
        consistency: 'Replica lag',
        complexity: 'Low',
        cost: 'Extra DB nodes',
        bestFor: 'More read volume',
      },
      {
        strategy: 'DB materialized view',
        latency: 'Fast reads',
        consistency: 'Up to one interval old',
        complexity: 'Low',
        cost: 'Full recompute',
        bestFor: 'Reports',
      },
      {
        strategy: 'Denormalized table',
        latency: 'One probe',
        consistency: 'Projector lag (s)',
        complexity: 'Medium',
        cost: 'Write amplification',
        bestFor: 'Per-user lists',
      },
      {
        strategy: 'CQRS separate stores',
        latency: 'Best per query',
        consistency: 'Eventual',
        complexity: 'High',
        cost: 'Many systems',
        bestFor: 'Complex domains',
      },
      {
        strategy: 'Streaming MV',
        latency: 'Fast, fresh',
        consistency: 'Engine-defined, seconds',
        complexity: 'Medium',
        cost: 'New engine',
        bestFor: 'Live aggregates',
      },
      { strategy: 'Key-value view', latency: '~1 ms', consistency: 'Projector lag', complexity: 'Low', cost: 'One table per pattern', bestFor: 'Pages by id' },
      {
        strategy: 'Search index',
        latency: 'Tens of ms',
        consistency: 'Near-real-time',
        complexity: 'Medium',
        cost: 'Cluster + reindexing',
        bestFor: 'Text and facets',
      },
      {
        strategy: 'Fan-out on write',
        latency: 'Fast reads',
        consistency: 'Delay grows with fan-out',
        complexity: 'Medium',
        cost: 'Huge writes',
        bestFor: 'Read-heavy feeds',
      },
      { strategy: 'Hybrid feed', latency: 'Fast, small merge', consistency: 'Mixed', complexity: 'High', cost: 'Two paths', bestFor: 'Heavy-tailed graphs' },
      { strategy: 'Cache-aside', latency: 'Sub-ms on hit', consistency: 'TTL-stale', complexity: 'Low', cost: 'Memory for hot keys', bestFor: 'Hot pages' },
      {
        strategy: 'Read-your-writes token',
        latency: 'Wait only for writer',
        consistency: 'Writer sees own write',
        complexity: 'Medium',
        cost: 'Token plumbing',
        bestFor: 'After-save pages',
      },
      {
        strategy: 'Session pinning',
        latency: 'Primary for a while',
        consistency: 'Mostly fresh',
        complexity: 'Low',
        cost: 'Primary load',
        bestFor: 'Replica setups',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A read model is a replica of the source with its own lag, so in CAP terms it chooses **availability**: during a partition from the source it keeps answering with older data.',
      '**PACELC:** even without partitions it trades consistency for latency (EL). The cost is bounded by keeping lag low and visible, not removed.',
      'Read-your-writes and monotonic reads are **session-level properties** you can add on top: tokens or sticky sessions give one user a consistent view without making the whole system strongly consistent.',
      'Anything that must be correct at decision time (stock, balance, permissions) should be checked against the write model, not a read model.',
    ],
  },
  tools: [
    {
      name: 'PostgreSQL materialized views',
      type: 'Open source',
      pickWhen: 'Reports and summaries inside one database where minutes of staleness are fine; `REFRESH ... CONCURRENTLY` keeps readers unblocked.',
      avoidWhen: 'The view must be fresh within seconds or the query is too heavy to repeat.',
    },
    {
      name: 'OpenSearch / Elasticsearch',
      type: 'Open source',
      pickWhen: 'Full-text search, filters and facets; external versions for idempotent indexing and aliases for zero-downtime reindexing.',
      avoidWhen: 'You need it as the source of truth or need read-after-write by default.',
    },
    {
      name: 'Redis',
      type: 'Open source',
      pickWhen: 'Timelines, counters, leaderboards and caches that must be served from memory.',
      avoidWhen: 'The view is far larger than memory and mostly cold.',
    },
    {
      name: 'Amazon DynamoDB (tables and GSIs)',
      type: 'Managed cloud',
      pickWhen: 'Key-value views per access pattern at any scale; global secondary indexes act as automatically maintained, eventually consistent views.',
      avoidWhen: 'Queries are ad hoc or need joins.',
    },
    {
      name: 'Apache Cassandra',
      type: 'Open source',
      pickWhen: 'Write-heavy, query-first tables (`orders_by_customer`, `events_by_day`) replicated across regions.',
      avoidWhen: 'You need flexible queries or strong consistency without careful tuning.',
    },
    {
      name: 'ClickHouse',
      type: 'Open source',
      pickWhen: 'Analytics views and rollups over billions of rows with fast aggregations.',
      avoidWhen: 'Per-row lookups and frequent updates of single rows.',
    },
    {
      name: 'Materialize',
      type: 'Commercial',
      pickWhen: 'SQL views over CDC or Kafka that must stay fresh within seconds without custom projector code.',
      avoidWhen: 'Simple per-entity copies that a projector handles cheaply.',
    },
  ],
  companies: [
    {
      company: 'Twitter',
      what: 'A 2013 write-up of Raffi Krikorian’s QCon talk describes the home timeline as a read model built by **fan-out on write**: tweet ids are inserted into each follower’s timeline list in a large Redis cluster (capped at **800 entries**). It cites about **300K QPS** on timeline reads against about 6,000 writes per second, and up to 5 minutes to deliver a tweet from an account with 31 million followers.',
      source: {
        title: 'High Scalability: The Architecture Twitter Uses to Deal with 150M Active Users',
        url: 'https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/',
      },
    },
    {
      company: 'GitHub',
      what: 'Code search (**Blackbird**) is a purpose-built search read model over Git content: Kafka events signal what to index, crawlers fetch content, and documents are partitioned across shards by Git blob id. Results are designed to be **consistent per commit**, so a search never mixes files from a half-indexed push. The beta covered about 45 million repositories and 115 TB of code.',
      source: {
        title: 'The technology behind GitHub’s new code search',
        url: 'https://github.blog/engineering/architecture-optimization/the-technology-behind-githubs-new-code-search/',
      },
    },
  ],
  lab: {
    title: 'Read models by the numbers: joins vs views, feeds, read-your-writes, caching, refresh',
    goal: 'Measure five trade-offs on made-up data: how many rows a page touches with joins versus a denormalised view, the write cost of three feed strategies, how often a user sees stale data without a token, what a cache in front of a view buys, and the cost of full versus incremental refresh. A simulation, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'read_model_lab.py',
      code: `"""Read-model lab: query cost, write amplification, timelines, read-your-writes, caching.

A simulation with made-up data. Standard library only, deterministic.
"""
import random

random.seed(11)

print("1) Order list for one customer: normalised joins vs one denormalised view")
CUSTOMERS = 2000
orders = {}            # order_id -> customer
items = {}             # order_id -> list of product ids
for o in range(40000):
    orders[o] = random.randrange(CUSTOMERS)
    items[o] = [random.randrange(5000) for _ in range(random.randint(1, 6))]
by_customer = {}
for o, c in orders.items():
    by_customer.setdefault(c, []).append(o)
view = {}              # customer -> list of ready-made rows
for c, os_ in by_customer.items():
    view[c] = [(o, len(items[o])) for o in os_]
sample = [random.randrange(CUSTOMERS) for _ in range(1000)]
join_reads = 0
view_reads = 0
for c in sample:
    os_ = by_customer.get(c, [])
    join_reads += 1 + len(os_) + sum(len(items[o]) * 2 for o in os_)   # customer + orders + items + products
    view_reads += 1                                                     # one key lookup, one page
print("rows touched per page, joins: %.1f" % (join_reads / len(sample)))
print("rows touched per page, view : %.1f" % (view_reads / len(sample)))
rename = by_customer[42]
print("write amplification: CustomerRenamed(42) rewrites %d view rows" % len(rename))

print("2) Home timelines: fan-out on write vs on read vs hybrid")
USERS = 20000
followers = []
for u in range(USERS):
    r = random.random()
    if r < 0.0005:
        followers.append(random.randint(200000, 2000000))     # celebrities
    elif r < 0.02:
        followers.append(random.randint(2000, 20000))
    else:
        followers.append(random.randint(5, 400))
following_avg = 200
celeb_ids = [u for u in range(USERS) if followers[u] >= 100000]
posts = [random.choice(celeb_ids) if random.random() < 0.02 else random.randrange(USERS) for _ in range(5000)]
reads = 100000
fow_writes = sum(followers[u] for u in posts)
for_reads = reads * following_avg
CELEB = 100000
hyb_writes = sum(followers[u] for u in posts if followers[u] < CELEB)
celebs = sum(1 for f in followers if f >= CELEB)
hyb_reads = reads * (1 + 3)                     # own timeline + about 3 followed celebrities
print("celebrity accounts (>= %d followers): %d of %d" % (CELEB, celebs, USERS))
print("fan-out on write : %10d timeline inserts for 5,000 posts, %7d reads" % (fow_writes, reads))
print("fan-out on read  : %10d inserts, %9d source reads for 100,000 timeline loads" % (5000, for_reads))
print("hybrid           : %10d timeline inserts, %7d reads (celebrities merged at read)" % (hyb_writes, hyb_reads))
worst = max(followers[u] for u in posts)
print("worst single post fan-out on write: %d inserts" % worst)

print("3) Save, then read the view 50 ms later; projector lag averages 120 ms")
lags = [random.expovariate(1 / 120.0) for _ in range(10000)]
stale = sum(1 for g in lags if g > 50)
waits = sorted(max(0.0, g - 50) for g in lags)
capped = sum(1 for g in lags if g - 50 > 1000)
print("no token      : %5.1f%% of users see their old data" % (100.0 * stale / len(lags)))
print("with token    :   0.0%% stale, wait p50 %.0f ms, p99 %.0f ms" % (waits[len(waits) // 2], waits[int(len(waits) * 0.99)]))
print("token timeouts: %d of 10000 fell back to reading the source (wait cap 1 s)" % capped)

print("4) Cache-aside in front of the view, Zipf-like keys, TTL 60 s")
KEYS = 100000
weights = [1.0 / (k + 1) for k in range(KEYS)]
total = sum(weights)
cum = []
acc = 0.0
for w in weights:
    acc += w / total
    cum.append(acc)


def pick():
    x = random.random()
    lo, hi = 0, KEYS - 1
    while lo < hi:
        mid = (lo + hi) // 2
        if cum[mid] < x:
            lo = mid + 1
        else:
            hi = mid
    return lo


cache = {}
hits = 0
N = 200000
for i in range(N):
    t = i * 0.001                                # 1,000 requests per second
    k = pick()
    if k in cache and cache[k] > t:
        hits += 1
    else:
        cache[k] = t + 60
print("hit ratio over %d requests: %.1f%%" % (N, 100.0 * hits / N))
arrivals = sorted(random.uniform(0, 50) for _ in range(500))    # 500 requests in the 50 ms a reload takes
loads_plain = sum(1 for _ in arrivals)                            # every miss reloads
loads_sf = 0
inflight_until = -1.0
for t in arrivals:
    if t >= inflight_until:
        loads_sf += 1
        inflight_until = t + 50
print("hot key expires, 500 requests during one 50 ms reload: %d view loads without single-flight, %d with it" % (loads_plain, loads_sf))

print("5) Database materialised view: full refresh vs incremental, 10,000,000 rows, 0.5% change per hour")
ROWS = 10000000
for interval in (5, 60):
    refreshes = 24 * 60 // interval
    full = refreshes * ROWS
    incr = int(24 * ROWS * 0.005)
    print("refresh every %2d min: full %13d rows/day, incremental %9d rows/day, avg staleness %4.1f min" % (interval, full, incr, interval / 2.0))
print("done")`,
    },
    run: 'python3 read_model_lab.py',
    expect: [
      'rows touched per page, joins: 161.9',
      'rows touched per page, view : 1.0',
      'fan-out on write :  104892404 timeline inserts for 5,000 posts,  100000 reads',
      'hybrid           :    1876445 timeline inserts,  400000 reads (celebrities merged at read)',
      'no token      :  66.4% of users see their old data',
      'hit ratio over 200000 requests: 73.6%',
      '500 view loads without single-flight, 1 with it',
      'done',
    ],
    sample: `1) Order list for one customer: normalised joins vs one denormalised view
rows touched per page, joins: 161.9
rows touched per page, view : 1.0
write amplification: CustomerRenamed(42) rewrites 13 view rows
2) Home timelines: fan-out on write vs on read vs hybrid
celebrity accounts (>= 100000 followers): 10 of 20000
fan-out on write :  104892404 timeline inserts for 5,000 posts,  100000 reads
fan-out on read  :       5000 inserts,  20000000 source reads for 100,000 timeline loads
hybrid           :    1876445 timeline inserts,  400000 reads (celebrities merged at read)
worst single post fan-out on write: 1770313 inserts
3) Save, then read the view 50 ms later; projector lag averages 120 ms
no token      :  66.4% of users see their old data
with token    :   0.0% stale, wait p50 33 ms, p99 506 ms
token timeouts: 1 of 10000 fell back to reading the source (wait cap 1 s)
4) Cache-aside in front of the view, Zipf-like keys, TTL 60 s
hit ratio over 200000 requests: 73.6%
hot key expires, 500 requests during one 50 ms reload: 500 view loads without single-flight, 1 with it
5) Database materialised view: full refresh vs incremental, 10,000,000 rows, 0.5% change per hour
refresh every  5 min: full    2880000000 rows/day, incremental   1200000 rows/day, avg staleness  2.5 min
refresh every 60 min: full     240000000 rows/day, incremental   1200000 rows/day, avg staleness 30.0 min
done`,
    observe: [
      'The joined page touches about **162 rows**; the view touches **1**. The price shows up on writes: one customer rename rewrites 13 rows here, and millions for a big account.',
      'Pure fan-out on write costs about **105 million** inserts for 5,000 posts because a few celebrities post; the hybrid drops that to about **1.9 million** while reads grow only from 100k to 400k. Fan-out on read needs **20 million** source reads.',
      'With a 120 ms average lag, about **two thirds** of users reading 50 ms after saving see old data. With a token, nobody does; most wait a few tens of ms and one in 10,000 falls back to the source.',
      'A 60 s TTL cache over Zipf-like traffic serves about **74%** of requests from memory.',
      'When a hot key expires, single-flight turns **500** backend loads into **1**.',
      'Refreshing a 10M-row materialised view every 5 minutes reads 2.9 billion rows a day to apply 1.2 million changes; incremental maintenance does only the changes.',
    ],
    tryNext: [
      'In section 2, change `CELEB = 100000` to `10000` and watch inserts fall further while read merges rise.',
      'In section 3, raise the lag mean from 120 to 600 ms and see token timeouts climb; that is when you need a faster projector, not a longer wait.',
      'In section 4, change the TTL from 60 to 5 and to 600 and compare hit ratios.',
      'Add a "rename" step in section 1 that updates every order row of the largest customer and count the writes.',
    ],
    realTool: {
      title: 'Optional: materialized view vs projector-style table in Postgres',
      prereqs: ['Docker.', 'About 200 MB for the postgres:16 image.'],
      files: [
        {
          name: 'rm.sql',
          lang: 'sql',
          code: `CREATE TABLE orders (id int PRIMARY KEY, customer int, total int);
INSERT INTO orders SELECT g, g % 1000, (g * 7) % 500 FROM generate_series(1, 200000) g;
CREATE MATERIALIZED VIEW spend AS
  SELECT customer, count(*) AS n, sum(total) AS spent FROM orders GROUP BY customer;
CREATE UNIQUE INDEX ON spend (customer);
INSERT INTO orders VALUES (200001, 42, 999);
SELECT * FROM spend WHERE customer = 42;   -- still the old numbers
\\timing on
REFRESH MATERIALIZED VIEW CONCURRENTLY spend;
\\timing off
SELECT * FROM spend WHERE customer = 42;   -- now includes the new order
-- projector-style table: updated per change instead of recomputed
CREATE TABLE spend_live AS SELECT * FROM spend;
ALTER TABLE spend_live ADD PRIMARY KEY (customer);
INSERT INTO orders VALUES (200002, 42, 1);
UPDATE spend_live SET n = n + 1, spent = spent + 1 WHERE customer = 42;
SELECT * FROM spend_live WHERE customer = 42;`,
        },
      ],
      run: [
        'docker run -d --name rm-pg -e POSTGRES_PASSWORD=pw postgres:16',
        'docker exec rm-pg pg_isready -U postgres   (repeat until it reports "accepting connections")',
        'docker exec -i rm-pg psql -U postgres < rm.sql',
        'docker rm -f rm-pg',
      ],
      expected: [
        'The first SELECT on `spend` does not include order 200001; after the refresh it does (one more order, 999 more spent).',
        '`\\timing` shows the refresh re-reading all 200,000 orders to apply one change.',
        '`spend_live` reflects order 200002 immediately with a single-row update.',
      ],
    },
  },
  math: {
    question:
      'Size a fan-out-on-write home timeline store for 200 million users who create 20 million posts a day with 300 followers on average. Then check how long a post from a 50-million-follower account takes to deliver.',
    assumptions: [
      'Each timeline keeps the newest 800 post ids at 8 bytes each (ids only; post bodies live elsewhere).',
      'Three replicas of the timeline store.',
      'Fan-out workers can sustain about 1 million list inserts per second in total (assumption to benchmark).',
      'Averages only; real traffic peaks at 2-3x the daily average.',
    ],
    steps: [
      { say: 'Timeline inserts per day (20M posts x 300 followers)', expr: '20e6 * 300', value: 6e9, unit: 'inserts/day' },
      { say: 'Average inserts per second', expr: 's1 / 86400', value: 69444, unit: 'inserts/s' },
      { say: 'Bytes per timeline (800 ids x 8 bytes)', expr: '800 * 8', value: 6400, unit: 'bytes' },
      { say: 'Store size for 200M timelines', expr: '200e6 * s3 / 1e12', value: 1.28, unit: 'TB' },
      { say: 'With 3 replicas', expr: 's4 * 3', value: 3.84, unit: 'TB' },
      { say: 'Delivery time for one 50M-follower post at 1M inserts/s', expr: '50e6 / 1e6', value: 50, unit: 's' },
    ],
    answer:
      'About **69k inserts/s** on average (plan for ~200k at peak) and roughly **4 TB** of RAM-class storage with 3 replicas. One celebrity post would occupy the whole fan-out fleet for **50 seconds**, delaying everyone else, so accounts above a threshold should be pulled at read time (hybrid).',
    sanity:
      '4 TB across replicas fits a Redis cluster of a few dozen large nodes, in line with public reports of multi-terabyte timeline clusters. A 50 s worst-case delivery matches the "seconds to minutes" delays reported for very large accounts.',
  },
  practice: [
    {
      q: 'A "My orders" page joins 5 tables and gets slower every month. Reads are 50x writes and the page can lag by 2 seconds. Best fix?',
      options: [
        'A denormalized `orders_by_customer` table maintained from order changes',
        'Bigger database instance',
        'Cache the page for 24 hours',
        'Move to a graph database',
      ],
      answer: 0,
      why: 'The problem is query shape. A view shaped like the page turns joins into one probe, and 2 s of lag is acceptable.',
    },
    {
      q: 'Users edit their display name and the settings page sometimes shows the old one. The view is async with ~200 ms lag. Cheapest correct fix?',
      options: [
        'Make all projections synchronous',
        'Shorter cache TTL',
        'Return the write position and have the settings page wait for the view to pass it',
        'Rebuild the view nightly',
      ],
      answer: 2,
      why: 'A consistency token gives read-your-writes for the writer only, with a bounded wait.',
    },
    {
      q: 'A social app’s fan-out queue backs up every time a few huge accounts post. Which change targets the cause?',
      options: [
        'More Redis memory',
        'Fan out on read for everyone',
        'Shorter timelines',
        'Hybrid: pull posts of accounts above a follower threshold at read time',
      ],
      answer: 3,
      why: 'The cost is concentrated in a few accounts. Pulling those at read time caps write fan-out while keeping most reads cheap.',
    },
    {
      q: 'Shoppers search by text with price and brand filters. Product data lives in Postgres. What read model fits?',
      options: [
        'A Redis hash per product',
        'A search index fed from product changes, with external versions and an alias for reindexing',
        'A Postgres materialized view refreshed hourly',
        'Read replicas',
      ],
      answer: 1,
      why: 'Text relevance and facets need an inverted index; versions keep it idempotent and aliases allow safe reindexing.',
    },
    {
      q: 'A finance report reads a materialized view refreshed every 15 minutes; the refresh now takes 20 minutes. First step?',
      options: [
        'Run refreshes in parallel',
        'Replace the refresh with incremental maintenance (projector table or streaming view) and stop overlapping runs',
        'Add a cache',
        'Refresh every 5 minutes',
      ],
      answer: 1,
      why: 'Full recompute cost grows with data size; incremental maintenance costs only the changes.',
    },
  ],
  rapidFire: [
    {
      q: 'Read model vs cache?',
      a: 'A cache is a read model filled lazily and evicted freely. A read model is usually complete, maintained from changes, and can be rebuilt from the source.',
    },
    {
      q: 'Do you need event sourcing for CQRS?',
      a: 'No. CQRS only splits read and write models. The read side can be fed by CDC from ordinary tables, by an outbox or by domain events.',
    },
    {
      q: 'When is a read model the wrong answer?',
      a: 'When a read replica or an index on the source table fixes the problem, or when the read must be correct at decision time (stock, balance, permissions).',
    },
    {
      q: 'How do you change a view’s schema?',
      a: 'Build a new version beside the old one by replay, compare, switch an alias or route, keep the old one for rollback, then drop it.',
    },
    {
      q: 'What do you monitor on a read model?',
      a: 'Time lag versus its SLO, drift against the source (sampled reconciliation), read latency, and token timeouts for read-your-writes.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design the read side of a marketplace catalogue: product pages, search with filters, and sellers who edit prices and expect to see them at once.',
      level: 'SDE-2',
      clarify: [
        'Catalogue size, page views per second and edits per second?',
        'Which fields must be fresh for shoppers (price, stock) and how fresh?',
        'Do sellers view their own edits through the same pages as shoppers?',
      ],
      estimate: [
        'Assume 20M products, 50k page views/s, 200 edits/s: reads outnumber writes by about 250x.',
        'A 4 KB product document x 20M is about 80 GB per copy: fits a key-value store and a moderate search cluster.',
      ],
      design: [
        'Postgres stays the source of truth; CDC or an outbox feeds a projector.',
        'Key-value view `product:{id}` for pages, with a cache-aside layer and single-flight for hot products.',
        'Search index with external versions and an alias, fed by the same change stream.',
        'Seller edit returns a position; the seller console passes it as `minPosition` and falls back to the source after 1 s.',
        'Stock shown to shoppers is advisory; checkout re-checks stock on the write side.',
      ],
      failures: [
        'Projector lag spike: shoppers see slightly old prices; checkout uses the source price.',
        'Deleted products: CDC delete events remove them from both views; nightly id reconciliation catches misses.',
      ],
      tradeoffs: [
        'Two views from one stream double write work but give each query the right store.',
        'Tokens add plumbing but avoid making every edit synchronous.',
      ],
      signal: 'Chooses the store per query, keeps decisions on the write side, and gives the writer read-your-writes without slowing shoppers.',
    },
    {
      prompt:
        'Design the home feed for 200 million users. The current pure fan-out-on-write system falls minutes behind whenever large accounts post. Propose a redesign and how you would migrate.',
      level: 'SDE-3',
      clarify: [
        'Follower distribution: how many accounts above 100k or 1M followers, and how often do they post?',
        'Ranking: pure time order, or a ranked feed with candidates from several sources?',
        'Freshness target per percentile (for example p50 under 5 s, p99 under 60 s)?',
      ],
      estimate: [
        'From the math: about 69k inserts/s on average and ~4 TB of timeline ids with 3 replicas.',
        'One 50M-follower post at 1M inserts/s takes ~50 s and blocks others; pulling the top accounts at read time removes most of that.',
      ],
      design: [
        'Hybrid: accounts above a follower threshold are "pull"; others push post ids into capped per-user lists.',
        'Read path: fetch the user’s list plus recent posts of followed pull accounts (a small set), merge, rank, hydrate in bulk, cache the first page briefly.',
        'Separate fan-out queues by account size so large fan-outs never delay small ones.',
        'Migrate by shadow-reading: compute hybrid feeds for a sample, compare with current feeds, then ramp traffic by cohort.',
      ],
      failures: [
        'Account crosses the threshold: mark it pull, stop pushing, and let old pushed entries age out naturally.',
        'Timeline store node loss: rebuild affected lists from followees’ recent posts (fan-out on read as fallback).',
      ],
      tradeoffs: [
        'Hybrid caps write cost but makes reads do a small merge; tune the threshold with real data.',
        'Capped lists save memory but mean deep scrolling falls back to a slower path.',
      ],
      diagram: {
        title: 'Hybrid feed: push most, pull a few',
        alt: 'Posts from normal accounts go through a fan-out queue into per-user timeline lists. Posts from large accounts stay in their own recent-post lists. On read, the feed service merges the user’s list with recent posts of followed large accounts, ranks and returns the page.',
        art: `
 post (normal) -> fan-out queue -> tl:{follower} lists
 post (large)  -> recent:{author} only
 read feed(u):
   tl:u (ids) ----------+
   recent(large followed by u) --+--> merge + rank
                                 v
                    hydrate posts -> page 1 (cached)
`,
      },
      signal:
        'Uses the arithmetic to locate the cost in the heavy tail, isolates queues by size, and migrates by shadow comparison rather than a big-bang switch.',
    },
  ],
  sources: [
    { title: 'Martin Fowler: CQRS', url: 'https://martinfowler.com/bliki/CQRS.html' },
    { title: 'Azure Architecture Center: CQRS pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs' },
    { title: 'Azure Architecture Center: Materialized View pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view' },
    { title: 'Azure Architecture Center: Cache-Aside pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside' },
    { title: 'PostgreSQL: REFRESH MATERIALIZED VIEW (CONCURRENTLY)', url: 'https://www.postgresql.org/docs/current/sql-refreshmaterializedview.html' },
    { title: 'Elasticsearch: near real-time search and refresh', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/near-real-time.html' },
    { title: 'Elasticsearch: aliases (atomic swaps)', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/aliases.html' },
    {
      title: 'Amazon DynamoDB: global secondary indexes (eventually consistent)',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html',
    },
    {
      title: 'MongoDB: read isolation, consistency and recency (causal consistency)',
      url: 'https://www.mongodb.com/docs/manual/core/read-isolation-consistency-recency/',
    },
    { title: 'Materialize: views and materialized views', url: 'https://materialize.com/docs/concepts/views/' },
    {
      title: 'High Scalability: The Architecture Twitter Uses to Deal with 150M Active Users',
      url: 'https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/',
    },
    {
      title: 'GitHub Blog: The technology behind GitHub’s new code search',
      url: 'https://github.blog/engineering/architecture-optimization/the-technology-behind-githubs-new-code-search/',
    },
  ],
};

export default c;
