import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'projector',
  eli5: {
    analogy: 'The scoreboard operator at a match',
    story: [
      'At a football match the referee writes every event in a notebook: goal, card, substitution. The big scoreboard is not the notebook. An operator reads the notebook and updates the board.',
      'The operator keeps a sticky note with the last line they copied. After a coffee break they carry on from that line, not from the start and not from the newest line.',
      'A **projector** is that operator for software. It reads an ordered stream of events, turns each one into changes to a query-friendly table (a **read model**), and saves a **checkpoint** so it can resume after a crash.',
      'If the board design changes, say a new column for shots on target, nobody edits history. The operator builds a fresh board by re-reading the notebook from line one, then swaps it in.',
    ],
    mapping: [
      { everyday: 'The referee’s notebook', technical: 'The **source log**: an event store, a Kafka topic or a CDC stream, read in order by position.' },
      { everyday: 'The scoreboard', technical: 'The **read model** (view): rows in SQL, documents in a search index, keys in a cache.' },
      {
        everyday: 'The sticky note with the last copied line',
        technical: 'The **checkpoint**: last fully applied position or offset, ideally saved together with the view rows.',
      },
      {
        everyday: 'Two operators, one per team, each with their own lines',
        technical: '**Partitioned workers**: events are routed by `hash(key)` so each entity is updated in order by exactly one worker.',
      },
      {
        everyday: 'Building a new board from line one',
        technical: 'A **rebuild (replay)**: a new projector version reads from position 0 into a new table, then traffic is switched.',
      },
      {
        everyday: 'A smudged line the operator cannot read',
        technical: 'A **poison event**: bad data or a bug; it is retried a few times, then parked so the rest can flow.',
      },
    ],
    terms: [
      { term: 'Projection', means: 'The function that maps events to view changes; the projector is the process that runs it.' },
      { term: 'Checkpoint', means: 'The saved position of the last event the projector fully applied, used to resume.' },
      { term: 'At-least-once', means: 'Every event is delivered, but some may be delivered again after a crash, so writes must tolerate repeats.' },
      {
        term: 'Idempotent write',
        means: 'A write that has the same effect whether it runs once or five times, such as "set balance to 30 if version is newer".',
      },
      { term: 'Lag', means: 'How far the view is behind the source, in events or, more usefully, in seconds.' },
      { term: 'Catch-up', means: 'Reading old events in big batches as fast as possible until the projector reaches the live end of the log.' },
      { term: 'Poison event', means: 'An event the handler keeps failing on, which would block everything behind it if not handled.' },
      { term: 'Blue-green rebuild', means: 'Building a new copy of the view next to the old one and switching readers only when it has caught up.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One loop: fetch after checkpoint, apply, commit together',
      alt: 'The projector reads its checkpoint, fetches a batch of events after it, routes them by key to a worker, runs handlers that build row changes, and writes the rows and the new checkpoint in one transaction. It then records lag metrics and loops; on a crash it restarts from the stored checkpoint.',
      art: `
 source log  ... [p101][p102][p103][p104] ...
                    ^ checkpoint = 100
 1 read checkpoint (100) from the view database
 2 fetch batch p101..p600 (catch-up) or wait (live)
 3 route: hash(entityId) % workers -> keep key order
 4 handler(event) -> row changes (pure, no I/O)
 +--------- one DB transaction ----------------+
 | 5 upsert rows  WHERE last_pos < event_pos    |
 | 6 UPDATE checkpoint SET pos = 600           |
 +---------------------------------------------+
 7 metrics: lag events, lag seconds, errors
 8 loop. crash at any step -> restart at step 1
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The projector’s whole durable state is one number per source partition: the **checkpoint**. Everything else is derived. Rows usually carry `last_position` or `last_version` so a repeated event can be detected per row, not only per batch.',
      },
      {
        layer: 'Disk',
        detail:
          'Writes land on the **view database**, not the source. Live updates are many small upserts; a rebuild is a bulk load. Batching and `COPY`-style or bulk APIs often turn a rebuild from days into hours, because the per-write round trip dominates.',
      },
      {
        layer: 'Network',
        detail:
          'Two hops per batch: fetch from the source, write to the sink. At 5 ms per sink round trip, one event per transaction caps a worker near 200 events/s; 500 events per transaction moves the cap to the per-event cost instead.',
      },
      {
        layer: 'CPU',
        detail:
          'Deserialising and upcasting events plus running handlers is usually cheap next to I/O. Heavy enrichment (calling other services) belongs outside the handler or in a pre-computed lookup, so replays stay fast and deterministic.',
      },
      {
        layer: 'Control plane',
        detail:
          'Something must decide **who owns which partition**: a Kafka consumer group coordinator, a lease row in the database, or a framework token claim. It also needs a reset command (move the checkpoint to 0 for a rebuild) and alerts on time lag and parked events.',
      },
      {
        layer: 'Memory',
        detail:
          'A worker holds one batch in memory plus, for some projections, a small cache of lookup data. Stream processors (Kafka Streams, Flink) keep larger state in local stores backed by changelogs or snapshots, which must be restored before they resume.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'When the view is updated: inline, async or on read',
      intro:
        'The first decision is timing. Updating the view inside the write gives immediate consistency but slows every write; updating it later keeps writes fast but makes readers see the past for a moment.',
      strategies: [
        {
          name: 'Synchronous (inline) projection',
          plain: 'Update the view in the same database transaction that stores the new events.',
          how: [
            'The command handler appends events and, before commit, runs the projection handlers.',
            'View rows and events commit or roll back together.',
            'Readers see the change as soon as the write returns.',
          ],
          diagram: {
            title: 'Events and view in one transaction',
            alt: 'A command opens one transaction that appends events and upserts the view row, then commits both together, so a read straight after sees the new value.',
            art: `
 command --> BEGIN
               append events (acc-42 v7)
               upsert view row (acc-42 balance 30)
             COMMIT  (both or neither)
 read right after -> balance 30
`,
          },
          pros: ['No lag and no checkpoint to manage.', 'Read-your-writes for free.', 'Simple to test.'],
          cons: [
            'Every view adds latency to every write.',
            'Only works when the view lives in the same database as the events.',
            'A slow or broken projection fails the command.',
          ],
          useCases: [
            'The aggregate’s own summary row (current balance, order status).',
            'Small systems on one Postgres database, such as Marten’s Inline lifecycle.',
          ],
          avoidWhen: 'The view lives in another store (search, cache, warehouse) or there are many views per event.',
        },
        {
          name: 'Asynchronous projection',
          plain: 'Store the events first and let a separate background process update the view a moment later.',
          how: [
            'Writers only append events.',
            'A projector process reads new events after its checkpoint.',
            'It updates the view and moves its checkpoint forward.',
            'APIs return the new position so callers can wait for the view if needed.',
          ],
          diagram: {
            title: 'Write now, view a little later',
            alt: 'Writers append to the log. A separate projector reads from its checkpoint and updates the view. Readers query the view, which may be a short time behind the log.',
            art: `
 writer --append--> [ log ... p900 p901 p902 ]
                                   |
              projector (checkpoint=900) reads
                                   v
 reader <--query-- [ view: up to p900 ]  lag = 2
`,
          },
          pros: ['Writes stay fast whatever the number of views.', 'Views can live in any store.', 'A broken projector does not block writes.'],
          cons: ['Readers may see stale data (eventual consistency).', 'Needs checkpoints, idempotency, lag alerts and replay tooling.'],
          useCases: ['Search indexes, dashboards, notification feeds.', 'Every view fed by Kafka or CDC.'],
          avoidWhen: 'The user must see their own change on the next screen and you have no read-your-writes token.',
        },
        {
          name: 'Live projection (compute on read)',
          plain: 'Do not store a view at all; fold the events into the answer each time someone asks.',
          how: [
            'On each query, load the relevant events (one stream, or a small range).',
            'Run the same projection code in memory.',
            'Return the result; cache it briefly if it is hot.',
          ],
          diagram: {
            title: 'Fold on every query',
            alt: 'A query loads the events of order 77 from the store, folds them in memory into a result, and returns it without writing any view table.',
            art: `
 query(order-77) -> load order-77 events (5)
                 -> fold in memory -> {status: Shipped}
                 -> return (nothing stored)
`,
          },
          pros: ['Always current.', 'Nothing to rebuild or migrate.', 'Good for testing a projection before storing it.'],
          cons: ['Cost grows with events per query.', 'Cannot answer cross-entity queries cheaply.'],
          useCases: ['Admin "explain this entity" pages.', 'Rarely-read views over short streams, such as Marten’s Live aggregation.'],
          avoidWhen: 'The query spans many entities or is on a hot path.',
        },
      ],
    },
    {
      name: 'Tracking progress: checkpoints and redelivery',
      intro:
        'Async projectors almost always get at-least-once delivery. The real design choice is how a repeated or skipped event is prevented from corrupting the view after a crash.',
      strategies: [
        {
          name: 'Checkpoint stored with the view (same transaction)',
          plain: 'Save the "last applied position" in the same database transaction as the view rows it produced.',
          how: [
            'Keep a `projection_checkpoint(name, position)` row in the view database.',
            'For each batch: BEGIN, upsert rows, UPDATE checkpoint, COMMIT.',
            'On restart, read the checkpoint and fetch events after it.',
          ],
          diagram: {
            title: 'Rows and checkpoint move together',
            alt: 'A batch of events 101 to 600 is applied inside one transaction together with the checkpoint update to 600. A crash before commit rolls both back, so restart begins again at 101.',
            art: `
 batch p101..p600
 BEGIN
   upsert rows for p101..p600
   UPDATE checkpoint SET pos = 600
 COMMIT        crash before here -> both rolled back
 restart: read checkpoint (100 or 600), fetch after it
`,
          },
          pros: ['Exactly-once effect on the view without per-row tricks.', 'Increments (counters, sums) stay correct.'],
          cons: ['View and checkpoint must share one transactional store.', 'Long transactions on big batches can hold locks.'],
          useCases: [
            'SQL read models fed from an event store or Kafka.',
            'Marten’s async daemon, which records progress in the same transaction as the batch.',
          ],
          avoidWhen: 'The sink is not transactional with your checkpoint store (search index, cache, external API).',
        },
        {
          name: 'Idempotent writes with a per-row version guard',
          plain: 'Write absolute values with the event’s version, and let the sink ignore anything older than what it already holds.',
          how: [
            'Each event carries the entity version or source position.',
            'The handler writes the full new value, not "+5".',
            'The upsert only applies `WHERE stored_version < event_version`.',
            'The checkpoint can then live anywhere and lag behind safely.',
          ],
          diagram: {
            title: 'Repeat or late events become no-ops',
            alt: 'Row acc-42 holds version 7. A redelivered version 6 event is ignored, a repeated version 7 is ignored, and version 8 is applied.',
            art: `
 row acc-42 {balance 30, ver 7}
 recv v6 (balance 20) -> 6 <= 7 -> ignore
 recv v7 (balance 30) -> 7 <= 7 -> ignore
 recv v8 (balance 45) -> 8 >  7 -> apply, ver 8
`,
          },
          pros: ['Works across stores: SQL, Elasticsearch external versions, DynamoDB conditional writes.', 'Tolerates both duplicates and reordering.'],
          cons: ['Needs a reliable per-entity version in every event.', 'Counters and sums must be redesigned as absolute values.'],
          useCases: ['Search index sinks using external versioning.', 'Upsert-mode JDBC sinks keyed by primary key.'],
          avoidWhen: 'The view is a true aggregate over many entities (a global counter) with no per-row version to compare.',
        },
        {
          name: 'Processed-event id table (dedup set)',
          plain: 'Remember the id of every event already applied and skip any id you have seen.',
          how: [
            'Insert the event id into `processed(event_id)` in the same transaction as the view change.',
            'A unique-key conflict means "already done": skip.',
            'Expire old ids after the maximum redelivery window.',
          ],
          diagram: {
            title: 'Skip ids already applied',
            alt: 'Event e-55 arrives a second time after a restart. Its id is already in the processed table, so the insert conflicts and the view is not changed again.',
            art: `
 recv e-55 -> INSERT processed(e-55)   ok -> apply
 crash, redelivery
 recv e-55 -> INSERT processed(e-55)   conflict -> skip
`,
          },
          pros: ['Works when events have ids but no per-entity version.', 'Easy to add to an existing handler.'],
          cons: ['The id table grows and needs expiry.', 'Still needs a transactional sink.'],
          useCases: ['Consumers of integration events from other teams.', 'Messages from a broker without ordering keys.'],
          avoidWhen: 'You can use the source position as a checkpoint in the same transaction; it is cheaper.',
        },
        {
          name: 'Transactional read-process-write (Kafka Streams exactly-once)',
          plain: 'Let the stream processor commit its input offsets and its output records in one Kafka transaction.',
          how: [
            'Set `processing.guarantee=exactly_once_v2` in Kafka Streams.',
            'Outputs and offset commits are written atomically to Kafka.',
            'Downstream consumers read with `isolation.level=read_committed`.',
            'Anything outside Kafka still needs its own idempotency.',
          ],
          diagram: {
            title: 'Exactly-once inside Kafka only',
            alt: 'A Kafka Streams app reads from an input topic and writes to an output topic and its offsets in one transaction. A database written from a separate consumer is outside that transaction.',
            art: `
 [in topic] -> Streams app --+--> [out topic]
                             +--> offsets   } one Kafka tx
 [out topic] -> sink -> Postgres  <- outside the tx,
                                     needs idempotency
`,
          },
          pros: ['No duplicates in derived topics or state stores.', 'No custom checkpoint code.'],
          cons: ['Ends at the Kafka boundary.', 'Adds transaction overhead and latency.'],
          useCases: ['Topic-to-topic aggregations and joins.', 'Building compacted "current state" topics.'],
          avoidWhen: 'The real view is an external database; design that sink for idempotency instead.',
        },
        {
          name: 'Commit before applying (at-most-once)',
          plain: 'Move the checkpoint forward first and apply the event afterwards, accepting that a crash loses it.',
          how: [
            'Fetch a batch and commit its offset straight away (or let auto-commit do it).',
            'Apply the events.',
            'A crash between the two skips those events for good.',
          ],
          diagram: {
            title: 'A crash between commit and apply loses data',
            alt: 'The projector commits offset 600, then crashes after applying events up to 350. On restart it continues at 601, so events 351 to 600 never reach the view.',
            art: `
 fetch p101..p600
 commit offset 600         (durable)
 apply p101..p350 ... CRASH (view has up to p350)
 restart at 601: p351..p600 never applied
`,
          },
          pros: ['Simplest code.', 'Never double-applies.'],
          cons: ['Silent, permanent loss on every crash or deploy.', 'Hard to detect without reconciliation.'],
          useCases: ['Sampled metrics or debug views where gaps do not matter.'],
          avoidWhen: 'The view is used for money, inventory, permissions or anything a user reads as fact.',
        },
      ],
    },
    {
      name: 'Scaling and ordering: how many workers, in what order',
      intro:
        'Order usually matters per entity, not globally. Most scaling choices are about keeping each entity’s events in order while letting different entities proceed in parallel.',
      strategies: [
        {
          name: 'Single active projector with a lease',
          plain: 'Run one projector instance at a time for a view, with a standby ready to take over.',
          how: [
            'Instances compete for a lease row or advisory lock.',
            'The holder processes the whole log in order; others wait.',
            'On lease expiry a standby takes over from the stored checkpoint.',
          ],
          diagram: {
            title: 'One worker, total order',
            alt: 'Two projector instances compete for a lease. Instance A holds it and processes events in global order; instance B waits as a standby and takes over if the lease expires.',
            art: `
 lease: projector-orders -> holder A (expires 10s)
 A: p1 p2 p3 p4 ... in global order -> view
 B: standby, retries lease every 2s
 A dies -> lease expires -> B resumes at checkpoint
`,
          },
          pros: ['Global order across all entities.', 'Very simple reasoning and checkpoints.'],
          cons: ['Throughput capped by one worker.', 'Failover pause equals lease timeout.'],
          useCases: ['Views that need cross-entity order (running totals, ledgers).', 'Low-volume projections on a single database.'],
          avoidWhen: 'Event rate is above what one worker can apply with batching.',
        },
        {
          name: 'Key-partitioned parallel workers',
          plain: 'Route each entity’s events to the same worker by hashing its id, so many workers run in parallel without reordering any one entity.',
          how: [
            'The source is partitioned by entity key (Kafka partitions, Axon segments, DynamoDB shards).',
            'Each partition has exactly one active consumer at a time.',
            'Each partition keeps its own checkpoint.',
            'Scale by adding partitions and consumers, not threads on one partition.',
          ],
          diagram: {
            title: 'Parallel across keys, ordered per key',
            alt: 'Events for orders 1 to 4 are routed by hash of the order id into partitions 0 and 1. Each partition is processed by one worker in order with its own checkpoint.',
            art: `
 events: o1 o2 o1 o3 o2 o4 o1
 hash(id) % 2:
   P0: o2 o2 o4      -> worker 0 (cp P0=812)
   P1: o1 o3 o1 o1   -> worker 1 (cp P1=455)
 every event of o1 is applied by worker 1, in order
`,
          },
          pros: ['Near-linear scaling up to the partition count.', 'No cross-worker locking on rows.'],
          cons: ['Partition count is hard to change later.', 'One hot key cannot be spread.', 'No global order across partitions.'],
          useCases: ['Kafka consumer groups feeding per-entity views.', 'Lambda on DynamoDB Streams with a parallelisation factor that keeps per-key order.'],
          avoidWhen: 'The view needs a total order across all keys.',
        },
        {
          name: 'Batching with bulk writes',
          plain: 'Apply hundreds of events per database round trip instead of one.',
          how: [
            'Fetch a batch (for example 500 events).',
            'Fold events for the same row in memory so each row is written once.',
            'Write rows with one bulk statement and the checkpoint in the same transaction.',
          ],
          diagram: {
            title: 'Fewer round trips, same result',
            alt: 'A batch of 500 events touching 120 rows is folded in memory to 120 final row values and written in one bulk upsert with the checkpoint.',
            art: `
 500 events -> fold per row in memory -> 120 rows
 1 bulk upsert (120 rows) + checkpoint = 1 round trip
 vs 500 single upserts                = 500 round trips
`,
          },
          pros: ['Often 10-100x faster catch-up.', 'Less load per event on the sink.'],
          cons: ['Latency per event rises by up to one batch interval.', 'A bad event fails the whole batch unless you bisect.'],
          useCases: ['Rebuilds and catch-up.', 'High-volume live projections into SQL or search.'],
          avoidWhen: 'Each event must be visible within a few milliseconds and volume is low.',
        },
        {
          name: 'Notification trigger then re-read the source',
          plain: 'Treat each event only as a hint that "document X changed", then rebuild document X from the source of truth.',
          how: [
            'A first stage turns events or CDC rows into "refresh doc X" messages, keyed by doc id.',
            'Duplicates for the same doc in a batch are collapsed.',
            'A second stage reads current data for X from source services and writes the whole document.',
            'Order and duplicates stop mattering, because the latest read wins.',
          ],
          diagram: {
            title: 'Event = hint, source = truth',
            alt: 'Change events for a listing and its reviews become refresh messages for document L-9. They are deduplicated, then a worker reads the current listing and reviews and writes the full document.',
            art: `
 change(listing L-9) --+
 change(review on L-9) +-> refresh(L-9) x2 -> dedupe
                                   |
            worker: read listing + reviews NOW
                                   v
               write full doc L-9 (version = ts)
`,
          },
          pros: ['Idempotent and order-insensitive.', 'Joins across many sources become simple reads.'],
          cons: ['Extra read load on source services.', 'Views reflect "now", not history; no temporal views.'],
          useCases: ['Denormalised documents joining several services (search, payments read views).', 'Airbnb’s Riverbed materialised views.'],
          avoidWhen: 'Sources cannot take the extra reads, or you need the view as of each event.',
        },
      ],
    },
    {
      name: 'Replay, rebuild and catch-up',
      intro:
        'A projection is disposable code over a durable log. The ability to throw a view away and rebuild it is the main reason to use projectors at all, so plan the rebuild path from day one.',
      strategies: [
        {
          name: 'Catch up, then switch to live tailing',
          plain: 'Read old events in big fast batches until you reach the end of the log, then switch to small low-latency reads of new events.',
          how: [
            'Start from the checkpoint (0 for a new view).',
            'Use large batches and bulk writes while lag is large.',
            'When lag is near zero, switch to live mode: small batches, push or long-poll.',
            'Fall back to catch-up mode automatically if lag grows again.',
          ],
          diagram: {
            title: 'Two speeds, one checkpoint',
            alt: 'The projector reads from position 0 in batches of 1000 until it is near the head of the log at position 2 million, then switches to live mode with batches of about 10 events.',
            art: `
 pos 0 ---------------------------------> 2,000,000 head
 [catch-up: batch 1000, bulk writes] [live: batch ~10]
                                     ^ lag < 100: switch
 lag grows (spike or outage) -> back to catch-up mode
`,
          },
          pros: ['Fast rebuilds without hurting live latency.', 'One code path for new views and recoveries.'],
          cons: ['Catch-up can flood the sink; needs rate limits.', 'Mode switching needs tests.'],
          useCases: ['Every new or reset projection.', 'Recovery after an outage.'],
          avoidWhen: 'Never avoid it outright; at most, cap catch-up speed when the sink is shared with live traffic.',
        },
        {
          name: 'Rebuild by replay into a new table (blue-green)',
          plain: 'Build the next version of the view in a new table from position 0 while the old one keeps serving, then switch readers.',
          how: [
            'Deploy projector v2 writing to `orders_view_v2` with its own checkpoint at 0.',
            'It catches up while v1 keeps serving reads.',
            'When v2 lag is near zero, compare samples, then switch reads (alias, view, or config).',
            'Keep v1 for a rollback window, then drop it.',
          ],
          diagram: {
            title: 'Old view serves while the new one catches up',
            alt: 'Projector v1 keeps the live view current. Projector v2 replays from position 0 into a new table. When v2 reaches the head, the read alias is switched from v1 to v2 and v1 is kept for rollback.',
            art: `
 log  0 ......................... head
 v1 projector ---------------------> view_v1  (serving)
 v2 projector 0 ---> ... ---> head -> view_v2  (building)
 lag(v2) ~ 0 and samples match ?
   yes -> alias "orders_view" : v1 -> v2
   keep view_v1 for rollback, drop later
`,
          },
          pros: ['Zero-downtime schema or logic changes.', 'Instant rollback.'],
          cons: ['Double write load and storage during the rebuild.', 'Needs source history from position 0.'],
          useCases: ['Adding a column or changing a calculation.', 'Re-indexing a search cluster after a mapping change.'],
          avoidWhen: 'The source no longer keeps full history; plan a snapshot-plus-log backfill instead.',
        },
        {
          name: 'In-place reset and replay',
          plain: 'Stop the projector, delete the view, set the checkpoint to 0 and let it rebuild in place.',
          how: ['Stop the projector.', 'Truncate the view and reset its checkpoint.', 'Start it; it catches up from position 0.'],
          diagram: {
            title: 'Simple, but the view is empty for a while',
            alt: 'The view is truncated and the checkpoint is reset to 0. Until the projector catches up, readers see partial data.',
            art: `
 stop projector
 TRUNCATE view; checkpoint = 0
 start -> replays 0 .. head
 readers during rebuild: partial or empty view
`,
          },
          pros: ['No extra storage.', 'Built into many frameworks (token reset).'],
          cons: ['Readers see partial data until it finishes.', 'Side-effecting handlers fire again unless replay-aware.'],
          useCases: ['Internal or low-traffic views.', 'Development and staging environments.'],
          avoidWhen: 'Users read the view in production.',
        },
        {
          name: 'Batch backfill merged with the stream (version-guarded)',
          plain: 'Fill the view from a bulk snapshot (for example a warehouse table) while the live projector keeps running, letting the higher version win.',
          how: [
            'Run a batch job that computes view rows from a snapshot, each with a version or timestamp.',
            'The live projector keeps applying new events with versions too.',
            'The sink accepts a write only if its version is greater than or equal to the stored one.',
            'Reuse the same mapping code in both paths.',
          ],
          diagram: {
            title: 'Batch and stream write the same rows safely',
            alt: 'A Spark job writes rows from yesterday’s snapshot with older versions. The streaming projector writes newer versions. The sink keeps whichever version is higher.',
            art: `
 warehouse snapshot -> batch job -> row L-9 ver 100
 live events        -> projector -> row L-9 ver 130
 sink rule: write if ver >= stored ver
   batch arrives late (100 < 130) -> ignored
`,
          },
          pros: ['Backfills without replaying years of events.', 'Repairs events lost upstream.'],
          cons: ['Two code paths to keep identical.', 'Needs a trustworthy version on every row.'],
          useCases: ['Bootstrapping a new view over a large existing data set.', 'Nightly reconciliation of a streaming view.'],
          avoidWhen: 'A full replay finishes within your rebuild window; one path is simpler.',
        },
        {
          name: 'Generated projector (incremental view maintenance)',
          plain: 'Declare the view in SQL and let a streaming engine work out how each change updates it.',
          how: [
            'Point the engine at sources (Kafka topics, Postgres CDC).',
            'Write `CREATE MATERIALIZED VIEW ... AS SELECT ...`.',
            'The engine keeps the result incrementally updated and serves or sinks it.',
          ],
          diagram: {
            title: 'SQL in, maintained view out',
            alt: 'Kafka and Postgres CDC feed a streaming engine. A SQL materialised view definition is maintained incrementally and served to queries or written to a sink.',
            art: `
 [kafka topic] --+
 [pg CDC]     ---+--> engine: CREATE MATERIALIZED VIEW
                        totals AS SELECT ... GROUP BY
                           | incremental updates
                           v
                query / SUBSCRIBE / sink to a store
`,
          },
          pros: ['No handler or checkpoint code to write.', 'Joins and aggregations are handled for you.'],
          cons: ['Another stateful system to run.', 'Harder to express custom business logic.'],
          useCases: ['Real-time aggregates and joins over CDC streams (Materialize, ksqlDB, RisingWave, Flink SQL).'],
          avoidWhen: 'The mapping is mostly custom code or calls into domain libraries.',
        },
      ],
    },
    {
      name: 'Error policy: stop or park',
      intro:
        'Sooner or later a handler meets an event it cannot apply. The choice is between correctness (stop) and availability (skip and park), and it should be made per view.',
      strategies: [
        {
          name: 'Stop on error (fail closed)',
          plain: 'After a few retries, halt the projector at the bad event and alert a human.',
          how: [
            'Retry with backoff for transient errors.',
            'After N attempts, stop and keep the checkpoint before the bad event.',
            'Page on-call; fix the code or data; restart.',
          ],
          diagram: {
            title: 'Everything waits behind one event',
            alt: 'Events 498 and 499 are applied. Event 500 fails three times, so the projector stops and events 501 onwards wait while lag grows.',
            art: `
 p498 ok
 p499 ok
 p500 FAIL x3 -> STOP, checkpoint stays 499, page
 p501 p502 p503 ... waiting, lag growing
`,
          },
          pros: ['The view is never silently wrong.', 'Order is preserved.'],
          cons: ['One bad event freezes the whole partition.', 'Needs fast human response.'],
          useCases: ['Ledgers, balances, permissions: views where a gap is worse than delay.'],
          avoidWhen: 'Staleness hurts users more than one missing entity would.',
        },
        {
          name: 'Park poison events (dead-letter and continue)',
          plain: 'After a few retries, move the bad event to a parking area and keep processing the rest.',
          how: [
            'Retry transient errors with backoff.',
            'After N attempts, write the event and error to a DLQ topic or table.',
            'Optionally block later events of the same key only.',
            'Replay parked events after a fix.',
          ],
          diagram: {
            title: 'One event parked, the rest flow',
            alt: 'Event 500 fails three times and is written to a dead-letter queue. Events 501 onwards continue to be applied. After a fix, the parked event is replayed.',
            art: `
 p499 ok -> p500 FAIL x3 -> DLQ (event + error)
 p501 ok -> p502 ok -> ...  lag stays low
 after fix: replay DLQ -> p500 applied
`,
          },
          pros: ['Lag stays low for everyone else.', 'Bad events are kept for later repair.'],
          cons: ['The view is temporarily wrong for the affected entity.', 'Later events of that key may apply out of order unless the key is blocked.'],
          useCases: ['Search, feeds and analytics views.', 'Kafka Connect `errors.tolerance=all` with a dead-letter topic; Lambda on-failure destinations.'],
          avoidWhen: 'Later events for the same key depend on the parked one and you cannot block per key.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Older event overwrites a newer row',
      plain: 'Two workers, a retry or a parked-then-replayed event apply changes for the same row out of order, and the last writer wins with stale data.',
      symptom: 'A few rows show an old status (an order back to "Paid" after "Shipped") although the source is correct.',
      detect: 'Reconcile a random sample of rows against the source by version; count writes where incoming version < stored version.',
      prevent:
        'Route by entity key so one worker owns each entity; store `last_version` per row and reject older writes; block a key while one of its events is parked.',
      fix: 'Re-project the affected keys from the source (or a targeted replay), then add the version guard to the sink.',
      diagram: {
        title: 'Round-robin workers reorder one order',
        alt: 'Order 77 has events v1 Paid and v2 Shipped. Round-robin sends them to two workers. The worker with v2 finishes first, then the slow worker writes v1, so the row ends as Paid.',
        art: `
 o77: v1 Paid -> worker A (slow)
 o77: v2 Shipped -> worker B (fast)
 t1: B writes Shipped
 t2: A writes Paid      <- row now stale forever
 guard: UPDATE ... WHERE last_version < 1 -> 0 rows
`,
      },
    },
    {
      name: 'Join against a lagging lookup view',
      plain: 'The handler enriches events by reading another view (customer names, product prices) that is itself behind, so it bakes in old or missing data.',
      symptom: 'New orders show "Unknown customer" or last week’s price, and replays produce different results than live.',
      detect: 'Count lookups that return "not found" or older versions than the event references; compare live rows with a replayed copy.',
      prevent:
        'Carry needed data in the event, keep the lookup as a local table built by the same projector from the same log, or re-read the source of truth.',
      fix: 'Re-project affected rows once the lookup is current; make missing lookups retry or park instead of writing defaults.',
    },
    {
      name: 'Rebuild starves the live view',
      plain: 'A full replay writes as fast as it can into the same database that serves live reads and live projections.',
      symptom: 'Read p99 and live projection lag jump as soon as a rebuild starts.',
      detect: 'Dashboards that put sink CPU, IOPS and lock waits next to the rebuild’s events/s.',
      prevent: 'Rate-limit catch-up, rebuild into a separate table or cluster, and schedule large rebuilds off-peak.',
      fix: 'Throttle or pause the rebuild, then resume from its own checkpoint.',
    },
    {
      name: 'New event type deployed before the projector',
      plain: 'A producer starts emitting a new event type or field before the projector knows how to handle it.',
      symptom: 'The projector crashes or parks every new event; or it silently ignores them and the view misses data.',
      detect: 'Metric of unknown event types per projector, with an alert above zero; contract tests in CI against the schema registry.',
      prevent: 'Deploy consumers before producers, make handlers tolerant (log unknown types), and use compatible schema evolution rules.',
      fix: 'Deploy the handler, then replay parked events or reset the projection from before the first new event.',
    },
    {
      name: 'Stalled projector looks healthy',
      plain: 'The projector stops making progress, but no alert fires because lag is measured only when events flow or in event counts.',
      symptom: 'Users report stale data; dashboards show zero errors and "lag 0".',
      detect: 'Measure **time lag** (now minus timestamp of the last applied event) and a heartbeat event written to the source every minute.',
      prevent: 'Alert on time lag and on "checkpoint unchanged while source head moved"; expose a health check that fails when stalled.',
      fix: 'Restart or reassign the stuck partition; investigate locks, deadlocks or a lost lease.',
    },
    {
      name: 'Hot key pins one worker',
      plain:
        'One entity (a celebrity account, a flash-sale item) produces a large share of events, and since one worker owns it, that partition falls far behind.',
      symptom: 'One partition’s lag climbs while others are idle; adding workers does nothing.',
      detect: 'Per-partition lag and per-key event counts (top-N keys).',
      prevent:
        'Coalesce updates for the same key within a batch, use the notification-and-re-read approach, or split the entity into sub-keys merged at read time.',
      fix: 'Temporarily coalesce aggressively for that key, then redesign the key or move its view to a dedicated projector.',
    },
    {
      name: 'Cutover before the new view caught up',
      plain: 'Readers are switched to the rebuilt view while it is still behind, or the old projector is stopped before the new one has passed the same point.',
      symptom: 'Right after a migration, recent changes vanish from the UI and reappear minutes later, or never.',
      detect: 'Gate the switch on new-view lag below a threshold and on a row-sample diff against the old view.',
      prevent: 'Automate cutover: wait for lag near zero, compare, flip the alias, keep the old view running until a rollback window ends.',
      fix: 'Flip back to the old view, let the new one catch up, retry the cutover.',
    },
  ],
  matrix: {
    caption: 'Projector strategies compared (relative, for typical event-store or Kafka sources).',
    rows: [
      {
        strategy: 'Inline projection',
        latency: 'Adds to every write',
        consistency: 'Immediate',
        complexity: 'Low',
        cost: 'Slower writes',
        bestFor: 'Aggregate’s own summary',
      },
      {
        strategy: 'Async projection',
        latency: 'Ms to seconds of lag',
        consistency: 'Eventual',
        complexity: 'Medium',
        cost: 'Extra process',
        bestFor: 'Most views',
      },
      {
        strategy: 'Live (on read)',
        latency: 'Grows with events',
        consistency: 'Immediate',
        complexity: 'Low',
        cost: 'CPU per read',
        bestFor: 'Rare per-entity reads',
      },
      {
        strategy: 'Checkpoint in same tx',
        latency: 'Low',
        consistency: 'Exactly-once effect',
        complexity: 'Low',
        cost: 'Needs transactional sink',
        bestFor: 'SQL views, counters',
      },
      {
        strategy: 'Version-guarded upserts',
        latency: 'Low',
        consistency: 'Idempotent, reorder-safe',
        complexity: 'Medium',
        cost: 'Version in every event',
        bestFor: 'Search, KV, any sink',
      },
      { strategy: 'Dedup id table', latency: 'Low', consistency: 'Idempotent', complexity: 'Medium', cost: 'Table growth', bestFor: 'Integration events' },
      {
        strategy: 'Kafka Streams EOS',
        latency: 'Higher (tx)',
        consistency: 'Exactly-once inside Kafka',
        complexity: 'Medium',
        cost: 'Tx overhead',
        bestFor: 'Topic-to-topic',
      },
      {
        strategy: 'Single active + lease',
        latency: 'Low',
        consistency: 'Total order',
        complexity: 'Low',
        cost: 'One-worker ceiling',
        bestFor: 'Ledgers, low volume',
      },
      {
        strategy: 'Key-partitioned workers',
        latency: 'Low',
        consistency: 'Order per key',
        complexity: 'Medium',
        cost: 'Fixed partitions',
        bestFor: 'High volume',
      },
      {
        strategy: 'Notify + re-read source',
        latency: 'Higher (extra reads)',
        consistency: 'Latest state, order-free',
        complexity: 'Medium',
        cost: 'Source read load',
        bestFor: 'Multi-source documents',
      },
      {
        strategy: 'Blue-green rebuild',
        latency: 'None for readers',
        consistency: 'Switch when caught up',
        complexity: 'Medium',
        cost: '2x storage for a while',
        bestFor: 'Logic or schema changes',
      },
      {
        strategy: 'Generated (SQL IVM)',
        latency: 'Low',
        consistency: 'Engine-defined',
        complexity: 'Low code, new system',
        cost: 'Engine licence or ops',
        bestFor: 'Joins and aggregates',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'An async projector is a deliberate **AP / EL** choice in PACELC terms: during a partition between projector and source, the view stays readable but stale; in normal operation you trade freshness (lag) for fast writes.',
      'An inline projection moves the view onto the **consistency** side: the write waits for the view, and if the view store is unreachable the write fails.',
      'Lag is the measurable cost of that choice. Return the source position or version from each write so a reader can ask the view "are you past position P?" and wait or fall back to the source.',
      'Multi-region views are usually built by a projector in each region reading a replicated log; each region’s view lags its local copy of the log, not the origin.',
    ],
  },
  tools: [
    {
      name: 'Apache Kafka consumer groups and Kafka Streams',
      type: 'Open source',
      pickWhen: 'Events are already in Kafka and you want partitioned workers, committed offsets, local state stores and exactly-once between topics.',
      avoidWhen: 'Your source is a SQL event store with a few views; a database-polling projector is simpler.',
    },
    {
      name: 'Marten async daemon (PostgreSQL, .NET)',
      type: 'Library',
      pickWhen: '.NET on Postgres: inline, async or live projections with gap-aware "high water mark" tracking and rebuild commands.',
      avoidWhen: 'You are not on .NET and Postgres.',
    },
    {
      name: 'Axon Framework streaming event processors',
      type: 'Open source',
      pickWhen: 'Java/Spring CQRS with tracking tokens per segment, segment split and merge, and replay through a token reset.',
      avoidWhen: 'You want a language-neutral pipeline.',
    },
    {
      name: 'AWS Lambda with DynamoDB Streams or Kinesis',
      type: 'Managed cloud',
      pickWhen:
        'Serverless projections with per-shard checkpoints, a parallelisation factor of 1-10 that keeps per-key order, batch bisecting and on-failure destinations.',
      avoidWhen: 'You need long-running catch-ups of very large histories; stream retention is limited.',
    },
    {
      name: 'Apache Flink',
      type: 'Open source',
      pickWhen: 'Large stateful stream processing with checkpoint barriers and replay from a consistent checkpoint.',
      avoidWhen: 'A handful of simple per-entity views; it is a lot of infrastructure.',
    },
    {
      name: 'Materialize',
      type: 'Commercial',
      pickWhen: 'You want SQL-defined, incrementally maintained views over Kafka or Postgres CDC without writing handlers.',
      avoidWhen: 'The mapping is mostly custom domain code.',
    },
    {
      name: 'Debezium JDBC sink connector (Kafka Connect)',
      type: 'Open source',
      pickWhen: 'Mirroring change events into a relational view with upsert mode, which makes replays idempotent by primary key.',
      avoidWhen: 'The view needs custom business logic per event type.',
    },
  ],
  companies: [
    {
      company: 'Airbnb',
      what: '**Riverbed** builds materialised views from CDC events: a first stage turns changes into deduplicated "notification" triggers keyed by document id, and a second stage re-reads and joins source data to write the whole document. The topic is partitioned by document id so each document is processed serially, sinks only accept writes with a version greater than or equal to the stored one, and a Spark batch path backfills and reconciles. The post reports **2.4B events and 350M documents a day** across 50+ views.',
      source: {
        title: 'Riverbed: Optimizing Data Access at Airbnb’s Scale',
        url: 'https://airbnb.tech/data/riverbed-optimizing-data-access-at-airbnbs-scale/',
      },
    },
    {
      company: 'The New York Times',
      what: 'Publishes every asset since 1851 to the **Monolog**, a single-partition Kafka topic used as the source of truth. Consumers such as the Elasticsearch indexer build their own views; when a schema changes, a new store consumes the log from the beginning until it catches up and the old one is thrown away. A Kafka Streams job builds a denormalised log that allows a fast replay of the whole publication history.',
      source: {
        title: 'Publishing with Apache Kafka at The New York Times (Confluent blog)',
        url: 'https://www.confluent.io/blog/publishing-apache-kafka-new-york-times/',
      },
    },
  ],
  lab: {
    title: 'A projector in 150 lines: checkpoints, ordering, batching, rebuilds, poison events',
    goal: 'Simulate a projector reading 5,000 balance events with 40 injected crashes and compare four ways of tracking progress. Then see why work must be routed by key, how batching changes catch-up speed, what a blue-green cutover needs, and the cost of stopping versus parking on a poison event. A simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'projector_lab.py',
      code: `"""Projector lab: checkpoints, idempotency, ordering, catch-up, rebuild, poison events.

A simulation with made-up data. Standard library only, deterministic.
"""
import random

random.seed(7)

# Source log: (position, account, version_in_account, new_balance, delta)
ACCOUNTS = ["acc-%d" % i for i in range(50)]
LOG = []
bal = {a: 0 for a in ACCOUNTS}
ver = {a: -1 for a in ACCOUNTS}
for pos in range(1, 5001):
    a = random.choice(ACCOUNTS)
    d = random.randint(1, 20)
    bal[a] += d
    ver[a] += 1
    LOG.append((pos, a, ver[a], bal[a], d))
TRUTH = dict(bal)
TRUTH_SUM = sum(TRUTH.values())
CRASH_AT = set(random.sample(range(1, 5001), 40))


def run(mode):
    """Replay LOG with crashes. Each crash loses in-memory work since the last durable step."""
    view = {}           # durable view: account -> (balance, last_version)
    checkpoint = 0      # durable checkpoint
    pos = 0
    while pos < len(LOG):
        p, a, v, nb, d = LOG[pos]
        crash = p in CRASH_AT
        if mode == "commit-first":
            checkpoint = p                      # offset committed first
            if crash:
                CRASH_AT.discard(p)
                pos = checkpoint                # restart after the committed offset
                continue
            cur = view.get(a, (0, -1))[0]
            view[a] = (cur + d, v)
        elif mode == "apply-then-commit":
            cur = view.get(a, (0, -1))[0]
            view[a] = (cur + d, v)              # view write is durable
            if crash:
                CRASH_AT.discard(p)
                pos = checkpoint                # checkpoint lagged: replay from it
                continue
            if p % 10 == 0:
                checkpoint = p                  # committed every 10 events
        elif mode == "same-transaction":
            if crash:
                CRASH_AT.discard(p)
                pos = checkpoint                # tx rolled back: view and checkpoint agree
                continue
            cur = view.get(a, (0, -1))[0]
            view[a] = (cur + d, v)
            checkpoint = p
        elif mode == "version-guard":
            row = view.get(a, (0, -1))
            if v > row[1]:
                view[a] = (nb, v)               # absolute value, applied only if newer
            if crash:
                CRASH_AT.discard(p)
                pos = checkpoint
                continue
            if p % 10 == 0:
                checkpoint = p
        pos += 1
    return sum(b for b, _ in view.values())


print("1) 5,000 events, 40 crashes, four ways to track progress")
print("truth (sum of balances)   : %d" % TRUTH_SUM)
saved = set(CRASH_AT)
for mode, label in [("commit-first", "commit offset, then apply"),
                    ("apply-then-commit", "apply, commit every 10"),
                    ("same-transaction", "checkpoint in same tx"),
                    ("version-guard", "absolute value + version")]:
    CRASH_AT.clear()
    CRASH_AT.update(saved)
    got = run(mode)
    print("%-26s: %d  (%+d)" % (label, got, got - TRUTH_SUM))

print("2) Four parallel workers, events of one account must apply in order")
STATUS = []
for i in range(1, 3001):
    STATUS.append((i, "ord-%d" % random.randint(0, 99)))


def parallel(route):
    """Each worker has its own queue and its own speed; returns rows whose final value is stale."""
    queues = {w: [] for w in range(4)}
    for i, (p, key) in enumerate(STATUS):
        w = route(i, key)
        queues[w].append((p, key))
    speed = {0: 1.0, 1: 1.7, 2: 0.6, 3: 1.3}
    timeline = []
    for w, q in queues.items():
        t = 0.0
        for p, key in q:
            t += speed[w] * random.uniform(0.5, 1.5)
            timeline.append((t, p, key))
    timeline.sort()
    last = {}
    out_of_order = 0
    for _, p, key in timeline:
        if key in last and p < last[key]:
            out_of_order += 1
        last[key] = p                            # blind overwrite
    latest = {}
    for p, key in STATUS:
        latest[key] = p
    stale = sum(1 for k in latest if last[k] != latest[k])
    return out_of_order, stale


ooo, stale = parallel(lambda i, key: i % 4)
print("round-robin  : %4d out-of-order applies, %2d of 100 rows end stale" % (ooo, stale))
ooo, stale = parallel(lambda i, key: sum(map(ord, key)) % 4)
print("hash(key) %% 4: %4d out-of-order applies, %2d of 100 rows end stale" % (ooo, stale))

print("3) Catch-up speed: 5 ms per write round trip + 0.02 ms per event, 1,000,000 events")
for batch in (1, 100, 1000):
    trips = 1000000 // batch
    secs = (trips * 5 + 1000000 * 0.02) / 1000
    print("batch %4d: %7d round trips, %8.1f s  (%7.0f events/s)" % (batch, trips, secs, 1000000 / secs))

print("4) Rebuild a v2 view side by side while live events keep arriving")
live_tail = 0
v1 = {}
for p, a, v, nb, d in LOG:
    v1[a] = nb
v2 = {}
v2_cp = 0
arrived = 0
step = 0
while True:
    step += 1
    for _ in range(300):                         # rebuild reads 300 events per step
        if v2_cp < len(LOG):
            p, a, v, nb, d = LOG[v2_cp]
            v2[a] = {"balance": nb, "tier": "gold" if nb > 1000 else "std"}
            v2_cp += 1
    for _ in range(40):                          # 40 new events arrive per step
        a = random.choice(ACCOUNTS)
        d = random.randint(1, 20)
        nb = v1[a] + d
        v1[a] = nb
        ver[a] += 1
        LOG.append((len(LOG) + 1, a, ver[a], nb, d))
        arrived += 1
    if step == 10:
        early = sum(1 for a in v1 if v2.get(a, {}).get("balance") != v1[a])
        print("cutover at step 10 : v2 lag %d events, %d of 50 rows differ from v1" % (len(LOG) - v2_cp, early))
    if v2_cp == len(LOG) - 40 and step > 10:
        for p, a, v, nb, d in LOG[v2_cp:]:       # drain the last batch, then swap
            v2[a] = {"balance": nb, "tier": "gold" if nb > 1000 else "std"}
        v2_cp = len(LOG)
        break
same = all(v2[a]["balance"] == v1[a] for a in v1)
gold = sum(1 for a in v2 if v2[a]["tier"] == "gold")
print("cutover at lag 0   : after %d steps, %d live events absorbed, v2 == v1: %s, gold rows %d" % (step, arrived, same, gold))

print("5) One poison event at position 500 of 1,000")
for policy in ("stop", "park"):
    applied, parked, lag = 0, 0, 0
    for p in range(1, 1001):
        if p == 500:
            if policy == "stop":
                lag = 1000 - p + 1
                break
            parked += 1
            continue
        applied += 1
    print("%-4s: applied %4d, parked %d, lag %3d" % (policy, applied, parked, lag))
print("done")`,
    },
    run: 'python3 projector_lab.py',
    expect: [
      'truth (sum of balances)   : 51339',
      'checkpoint in same tx     : 51339  (+0)',
      'absolute value + version  : 51339  (+0)',
      'hash(key) % 4:    0 out-of-order applies,  0 of 100 rows end stale',
      'batch 1000:    1000 round trips,     25.0 s  (  40000 events/s)',
      'v2 == v1: True',
      'park: applied  999, parked 1, lag   0',
      'done',
    ],
    sample: `1) 5,000 events, 40 crashes, four ways to track progress
truth (sum of balances)   : 51339
commit offset, then apply : 50873  (-466)
apply, commit every 10    : 53547  (+2208)
checkpoint in same tx     : 51339  (+0)
absolute value + version  : 51339  (+0)
2) Four parallel workers, events of one account must apply in order
round-robin  :  959 out-of-order applies, 70 of 100 rows end stale
hash(key) % 4:    0 out-of-order applies,  0 of 100 rows end stale
3) Catch-up speed: 5 ms per write round trip + 0.02 ms per event, 1,000,000 events
batch    1: 1000000 round trips,   5020.0 s  (    199 events/s)
batch  100:   10000 round trips,     70.0 s  (  14286 events/s)
batch 1000:    1000 round trips,     25.0 s  (  40000 events/s)
4) Rebuild a v2 view side by side while live events keep arriving
cutover at step 10 : v2 lag 2400 events, 50 of 50 rows differ from v1
cutover at lag 0   : after 20 steps, 800 live events absorbed, v2 == v1: True, gold rows 47
5) One poison event at position 500 of 1,000
stop: applied  499, parked 0, lag 501
park: applied  999, parked 1, lag   0
done`,
    observe: [
      'Committing the offset before applying **loses** 466 units of balance across 40 crashes; applying and committing later **double-counts** 2,208. Both look healthy in logs.',
      'Saving the checkpoint in the same transaction, or writing absolute values guarded by version, ends exactly at the truth even with the same 40 crashes.',
      'Round-robin across four workers of different speeds leaves **70 of 100** rows stale; routing by `hash(key)` leaves none, because one worker owns each key.',
      'Batch size, not CPU, decides catch-up speed here: from about 199 events/s at batch 1 to **40,000 events/s** at batch 1,000.',
      'Switching to the rebuilt view early (lag 2,400) would show wrong values for every row; waiting until lag reaches 0 gives an identical view with the new `tier` column.',
      'Stopping on the poison event leaves 501 events waiting; parking it lets 999 through with one event set aside for repair.',
    ],
    tryNext: [
      'In `run`, change the "apply-then-commit" mode to commit every event instead of every 10 and see the overcount shrink but not vanish.',
      'Change the worker `speed` values to all 1.0 in section 2: round-robin still produces stale rows, just fewer.',
      'Try batch 10,000 in section 3: the gain flattens once the per-event cost dominates.',
      'In section 4, make 400 events arrive per step instead of 40 and watch the rebuild never catch up (arrival rate above rebuild rate).',
    ],
    realTool: {
      title: 'Optional: checkpoint and view in one Postgres transaction',
      prereqs: ['Docker.', 'About 200 MB for the postgres:16 image.'],
      files: [
        {
          name: 'proj.sql',
          lang: 'sql',
          code: `CREATE TABLE events (pos bigserial PRIMARY KEY, acc text, ver int, balance int);
CREATE TABLE balance_view (acc text PRIMARY KEY, balance int, ver int);
CREATE TABLE checkpoint (name text PRIMARY KEY, pos bigint);
INSERT INTO checkpoint VALUES ('balances', 0);
INSERT INTO events (acc, ver, balance) VALUES ('a', 0, 10), ('a', 1, 25), ('b', 0, 5);
-- one batch: rows and checkpoint commit together
BEGIN;
INSERT INTO balance_view (acc, balance, ver)
  SELECT DISTINCT ON (acc) acc, balance, ver FROM events
  WHERE pos > (SELECT pos FROM checkpoint WHERE name = 'balances')
  ORDER BY acc, ver DESC
ON CONFLICT (acc) DO UPDATE SET balance = EXCLUDED.balance, ver = EXCLUDED.ver
  WHERE balance_view.ver < EXCLUDED.ver;
UPDATE checkpoint SET pos = (SELECT max(pos) FROM events) WHERE name = 'balances';
COMMIT;
-- a redelivered old event is ignored by the version guard
INSERT INTO balance_view VALUES ('a', 10, 0)
ON CONFLICT (acc) DO UPDATE SET balance = EXCLUDED.balance, ver = EXCLUDED.ver
  WHERE balance_view.ver < EXCLUDED.ver;
SELECT * FROM balance_view ORDER BY acc;
SELECT * FROM checkpoint;`,
        },
      ],
      run: [
        'docker run -d --name proj-pg -e POSTGRES_PASSWORD=pw postgres:16',
        'docker exec proj-pg pg_isready -U postgres   (repeat until it reports "accepting connections")',
        'docker exec -i proj-pg psql -U postgres < proj.sql',
        'docker rm -f proj-pg',
      ],
      expected: [
        'The redelivered insert prints `INSERT 0 0`: the guard skipped it.',
        '`balance_view` shows `a | 25 | 1` and `b | 5 | 0`.',
        '`checkpoint` shows `balances | 3`.',
      ],
    },
  },
  math: {
    question:
      'A projector feeds a product search index from an order and catalogue event stream that peaks at 3,000 events/s. History holds 2 billion events. Size the live workers, estimate a full rebuild, and work out how long a 2-minute outage takes to drain.',
    assumptions: [
      'One bulk request to the index costs 4 ms plus 0.5 ms per document (approximation; measure yours).',
      'Batches of 200 events; one worker per partition.',
      'Live workers run at no more than 70% of their capacity.',
      'The rebuild uses a separate consumer group of 12 workers (12 partitions).',
    ],
    steps: [
      { say: 'Time for one batch of 200 (4 ms + 200 x 0.5 ms)', expr: '4 + 200 * 0.5', value: 104, unit: 'ms' },
      { say: 'Events per second for one worker', expr: '200 / s1 * 1000', value: 1923.08, unit: 'events/s' },
      { say: 'Live workers needed at 70% utilisation', expr: '3000 / (s2 * 0.7)', value: 2.23, unit: 'workers' },
      { say: 'Rebuild rate with 12 workers', expr: '12 * s2', value: 23076.9, unit: 'events/s' },
      { say: 'Full rebuild time for 2 billion events', expr: '2e9 / s4 / 3600', value: 24.07, unit: 'hours' },
      { say: 'Backlog after a 2-minute outage at peak', expr: '3000 * 120', value: 360000, unit: 'events' },
      { say: 'Drain time with 3 workers while peak traffic continues', expr: 's6 / (3 * s2 - 3000)', value: 130, unit: 's' },
    ],
    answer:
      'Run **3 live workers** (round 2.23 up) over 12 partitions so a rebuild can use 12. A full rebuild takes about **24 hours**, so either accept a day-long blue-green rebuild, raise batch size, or seed from a snapshot. A 2-minute outage at peak drains in about **2 minutes** (130 s) with 3 workers.',
    sanity:
      'Drain rate is only capacity minus incoming traffic (5,769 - 3,000 = 2,769 events/s), which is why lightly over-provisioned projectors recover slowly from spikes. 24 hours for 2B events at ~23k events/s is in line with real-world reindexing times for large search clusters.',
  },
  practice: [
    {
      q: 'A projector writes per-account totals to Postgres and stores its checkpoint in Redis. After deploys, totals drift upward. Best fix?',
      options: [
        'Commit the Redis checkpoint more often',
        'Store the checkpoint in a Postgres table and update it in the same transaction as the totals',
        'Add more projector instances',
        'Enable Kafka auto-commit',
      ],
      answer: 1,
      why: 'Same-transaction checkpoints make the update and the progress atomic, so a crash cannot apply events twice.',
    },
    {
      q: 'Order-status events are processed by 8 workers pulling from one shared queue. Some orders show "Paid" after "Shipped". What fixes the root cause?',
      options: ['Bigger batches', 'Retry failed writes', 'Route by `hash(orderId)` so one worker owns each order, plus a version guard', 'A longer lease'],
      answer: 2,
      why: 'Order matters per entity; key routing keeps it, and the guard protects against late retries.',
    },
    {
      q: 'You add a "lifetime value" column to a customer view used by the app. History is in the event store. How do you ship it without downtime?',
      options: [
        'Truncate the view and reset the checkpoint',
        'Compute it in the API on each request',
        'Edit old events to include the value',
        'Build `customer_view_v2` from position 0, switch readers when lag is near zero, keep v1 for rollback',
      ],
      answer: 3,
      why: 'Blue-green rebuild keeps serving the old view until the new one is complete and verified.',
    },
    {
      q: 'A search index projector hits one malformed event. Search freshness matters more than one missing document. Which policy?',
      options: [
        'Park the event in a DLQ after a few retries and continue',
        'Stop the projector and page',
        'Skip it with no record',
        'Restart the projector in a loop',
      ],
      answer: 0,
      why: 'Parking keeps lag low and keeps the bad event for repair; skipping silently loses it.',
    },
    {
      q: 'A user saves their profile and is redirected to a page that reads an async view. Sometimes they see the old name. Cheapest correct fix?',
      options: [
        'Make every projection inline',
        'Return the write’s position and have the page wait until the view’s checkpoint passes it (or read from the source)',
        'Cache the profile in the browser for a day',
        'Poll the view every second forever',
      ],
      answer: 1,
      why: 'A position token gives read-your-writes for the one user who needs it without slowing all writes.',
    },
  ],
  rapidFire: [
    {
      q: 'Projector vs read model?',
      a: 'The read model is the data (a table, an index). The projector is the process that keeps it up to date from events, with a checkpoint and an error policy.',
    },
    {
      q: 'Can you get exactly-once into an external database?',
      a: 'Not from the broker alone. You get at-least-once delivery plus an exactly-once **effect** by making the write idempotent or committing the checkpoint in the same transaction.',
    },
    {
      q: 'What is the single most useful projector metric?',
      a: 'Time lag: now minus the timestamp of the last applied event, per partition. Event-count lag hides stalls when traffic is low.',
    },
    {
      q: 'Why must handlers be pure?',
      a: 'So that replays give the same result. Clock reads, random numbers and remote calls make a rebuilt view differ from the live one.',
    },
    {
      q: 'How do you scale a projector?',
      a: 'Partition by entity key and add consumers up to the partition count; batch writes; coalesce hot keys. Threads on one partition break per-key order.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the "My orders" page for an e-commerce site: order list with status and totals, fed from order events in Kafka.',
      level: 'SDE-2',
      clarify: [
        'Peak order events per second and orders per customer?',
        'How fresh must the page be, and must a customer see their order right after checkout?',
        'Which store does the page read from today, and do we need search or filtering?',
      ],
      estimate: [
        'Assume 1,500 events/s at peak (5 per order lifecycle) and 50 million orders: about 50M rows of ~1 KB, so ~50 GB in the view.',
        'One worker doing batches of 200 at ~2 ms per bulk write handles far more than 1,500/s; use 6 partitions for headroom and rebuilds.',
      ],
      design: [
        'Kafka topic keyed by `orderId`; a consumer group of projector workers, one per partition.',
        'Handlers write absolute status and totals to `orders_by_customer(customer_id, order_id, status, total, ver)` with `WHERE ver < :ver`.',
        'Checkpoint per partition in the same Postgres transaction as the rows.',
        'Checkout returns the order’s position; the page waits up to 1 s for the checkpoint to pass it, otherwise reads the order from the order service.',
      ],
      failures: [
        'Poison event: retry 3 times, then park in a DLQ table and alert; block only that order id.',
        'Projector down: page keeps serving slightly old data; alert on time lag above 30 s.',
      ],
      tradeoffs: [
        'Async view keeps checkout fast at the cost of a short staleness window.',
        'Version guard costs one column but makes redelivery and retries safe.',
      ],
      signal: 'Keys by entity, makes writes idempotent, measures time lag and gives the one user who just wrote a read-your-writes path.',
    },
    {
      prompt:
        'You own 40 projections over a 5-billion-event store. A pricing bug means 12 of them must be rebuilt, and the business wants it done overnight with no visible downtime. Plan it.',
      level: 'SDE-3',
      clarify: [
        'Which projections share a sink, and how much spare capacity does each sink have at night?',
        'Is full history still in the source, or does part of it live only in a warehouse snapshot?',
        'Can any projection be rebuilt from a snapshot plus recent events instead of from zero?',
      ],
      estimate: [
        'At ~25k events/s per projection (batched), one pass over 5B events takes ~55 hours: too slow for overnight.',
        'Reading the log once and fanning out to 12 projections, split across 24 partitions at ~25k events/s each, gives ~600k events/s, or about 2.3 hours (5e9 / 600k / 3600).',
      ],
      design: [
        'One shared "replay reader" per partition fans each event out to the 12 new projections, so the log is read once.',
        'Each projection writes to a new `_v2` table or index with its own checkpoint; old views keep serving.',
        'Rate-limit writes per sink to the measured night-time headroom; prioritise customer-facing views.',
        'Cutover per projection when lag is near zero and a sampled diff against the source passes; alias swap, keep v1 for 48 hours.',
      ],
      failures: [
        'A sink saturates: throttle that projection only; others continue.',
        'Replay triggers side effects: reactions are separate processors that are not reset; replay mode is flagged in metadata.',
      ],
      tradeoffs: [
        'Shared reader saves source I/O but couples the 12 rebuilds; a slow one must not hold back others (per-projection buffers).',
        'Snapshot-seeded rebuilds are faster but depend on the snapshot being correct for the fixed pricing rule.',
      ],
      diagram: {
        title: 'Read once, rebuild many, switch per view',
        alt: 'A replay reader per partition reads the event store once and fans out to twelve v2 projections, each writing a new table with its own checkpoint. Old v1 views keep serving until each v2 catches up and is switched.',
        art: `
 event store (24 partitions)
        | read once per partition
 replay reader --+--> proj A v2 -> table A_v2 (cp)
                 +--> proj B v2 -> index B_v2 (cp)
                 +--> ... 12 projections
 live: v1 projectors -> A_v1, B_v1 ... (serving)
 per view: lag ~0 and diff ok -> alias v1 -> v2
`,
      },
      signal: 'Does the arithmetic first, reads the log once, protects sinks, separates reactions from projections and cuts over per view with a rollback.',
    },
  ],
  sources: [
    { title: 'Marten: Async Daemon (high water mark and progress tracking)', url: 'https://martendb.io/events/projections/async-daemon.html' },
    { title: 'Marten: projections overview (Inline, Async, Live)', url: 'https://martendb.io/events/projections/' },
    {
      title: 'Axon Framework: streaming event processors and tracking tokens',
      url: 'https://docs.axoniq.io/axon-framework-reference/4.10/events/event-processors/streaming/',
    },
    {
      title: 'Apache Kafka: consumer configuration (enable.auto.commit, max.poll.records)',
      url: 'https://kafka.apache.org/41/configuration/consumer-configs/',
    },
    { title: 'Apache Kafka Streams: core concepts and processing guarantees', url: 'https://kafka.apache.org/41/streams/core-concepts/' },
    { title: 'AWS Lambda: using Lambda with DynamoDB Streams', url: 'https://docs.aws.amazon.com/lambda/latest/dg/with-ddb.html' },
    {
      title: 'Apache Flink: stateful stream processing and checkpoints',
      url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/stateful-stream-processing/',
    },
    { title: 'Materialize: views and materialized views', url: 'https://materialize.com/docs/concepts/views/' },
    { title: 'Debezium JDBC sink connector (upsert mode, idempotent writes)', url: 'https://debezium.io/documentation/reference/stable/connectors/jdbc.html' },
    { title: 'Elasticsearch: index API and external version types', url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/docs-index_.html' },
    {
      title: 'Riverbed: Optimizing Data Access at Airbnb’s Scale',
      url: 'https://airbnb.tech/data/riverbed-optimizing-data-access-at-airbnbs-scale/',
    },
    { title: 'Publishing with Apache Kafka at The New York Times', url: 'https://www.confluent.io/blog/publishing-apache-kafka-new-york-times/' },
  ],
};

export default c;
