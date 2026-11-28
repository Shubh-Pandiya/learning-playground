import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'cqrs',
  framing: {
    clarify: [
      'How stale may each view be, and for whom? "The author sees their edit at once, others within 2 s" needs read-your-writes for one user, not a synchronous projection for all.',
      'How many genuinely different read shapes exist (dashboard aggregates, search, per-user feeds)? One extra shape is often a materialised view, not CQRS.',
      'What is the write rate, and how many read-model rows does one write touch? That is the projector\'s real throughput requirement.',
      'What feeds the projector: CDC from the database log, or domain events from an outbox? Who owns that contract?',
      'Must views be rebuildable from scratch? Then how long is history retained, and how long may a rebuild take?',
      'Could a read replica, an index, or a materialised view in the same database do the job first?',
    ],
    drivers: [
      '**Freshness SLO** per view, and the read-your-writes requirement for the writer.',
      '**Shape divergence**: how far read queries are from the normalised write schema (joins, aggregates, text search).',
      '**Feed reliability**: changes must come from committed data, never from dual writes.',
      '**Rebuild time**: a view you cannot rebuild in hours is a second source of truth by accident.',
    ],
  },
  variants: {
    caption: 'From cheapest to most decoupled. Move down the table only when the row above stops working.',
    columns: ['Variant', 'Read store', 'Freshness', 'Ops cost', 'Use when'],
    rows: [
      ['**Read replicas**', 'Copy of the write schema', 'Replica lag (ms–s)', 'Low', 'Read volume is the problem, not query shape'],
      ['**Materialised view in the same DB**', 'Same DB, precomputed table', 'Refresh interval, or synchronous', 'Low–medium; load stays on the primary', 'One or two heavy aggregates, modest write rate'],
      ['**Async projection via CDC**', 'Separate store shaped per query', 'Typically sub-second to seconds', 'Medium: CDC, stream, projector', 'Read shapes diverge; no changes to writers wanted'],
      ['**Async projection via domain events (outbox)**', 'Separate store(s)', 'Sub-second to seconds', 'Medium–high: event contracts', 'Many consumers need business events, not table diffs'],
      ['**Inline projection** (same transaction)', 'Same DB, separate tables', 'Immediate', 'Write latency and coupling', 'Strict read-your-writes on a small, local view'],
      ['**Streaming database** (Materialize, ksqlDB)', 'Incrementally maintained SQL views', 'Seconds', 'New infrastructure', 'Many SQL-expressible views over streams'],
    ],
  },
  decisions: [
    {
      title: 'Feed the read side from CDC or from domain events',
      hook: 'The feed decides what the read side is coupled to: your table layout or your business vocabulary.',
      body: [
        'CDC (Debezium on the WAL or binlog) needs no change to writers and captures everything that commits, including back-office scripts. But it exposes table structure: a column rename in the write model breaks every projector.',
        'Domain events (OrderPlaced, OrderShipped) written through a **transactional outbox** carry intent and form a stable contract, but every writer must emit them, and anything that bypasses the application is invisible.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'CDC', points: ['No writer changes', 'Captures every commit', 'Coupled to table schema', 'Row diffs, not intent'], tone: 'info' },
          { name: 'Outbox events', points: ['Stable business contract', 'Carries intent', 'Every writer must emit', 'Misses out-of-band writes'], tone: 'violet' },
        ],
        caption: 'Common middle ground: CDC on an outbox table (the Debezium outbox event router).',
      },
      insight: 'Use CDC for views internal to the owning team, and outbox events when other teams consume them. Never let another team\'s projector depend on your table layout.',
    },
    {
      title: 'Read-your-writes without making projection synchronous',
      hook: 'Only the writer notices lag in most products, so fix it for the writer.',
      body: [
        'Return a **version** (an LSN, an event position, or the aggregate version) from the command. The writer\'s next query passes it, and the query side either waits briefly until the projector\'s checkpoint passes that version, or reads that one entity from the write model.',
        'Everyone else reads the projection with normal lag. That keeps the write path independent of the read store, which is the point of CQRS.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Seller', 'Command API', 'Projector', 'Query API'],
        messages: [
          { from: 'Seller', to: 'Command API', label: 'update order' },
          { from: 'Command API', to: 'Seller', label: 'ok, version 812', dashed: true },
          { from: 'Command API', to: 'Projector', label: 'change (async)', dashed: true },
          { from: 'Seller', to: 'Query API', label: 'GET, min version 812' },
          { from: 'Query API', to: 'Seller', label: 'wait ≤ 500 ms, or fall back', tone: 'ok' },
        ],
      },
      insight: 'Optimistic UI (show the edit locally) handles most cases for free. Server-side version waits are for flows where the next screen depends on the result.',
    },
    {
      title: 'Ordering and idempotency inside the projector',
      hook: 'Parallel projectors that ignore keys produce views that are wrong forever, not eventually right.',
      body: [
        'Feeds are at-least-once and ordered only per key (Kafka partition, CDC table and key). Partition the projector by the aggregate or view key so updates for one key apply in order, and make every write idempotent.',
        'Guard upserts with the source version, so a replayed or reordered older event is a no-op. Then redelivery, rebalances and replays cannot move a row backwards.',
      ],
      code: {
        lang: 'sql',
        code: "INSERT INTO seller_daily (seller_id, day, revenue, src_version)\nVALUES (:seller, :day, :revenue, :v)\nON CONFLICT (seller_id, day) DO UPDATE\n  SET revenue = EXCLUDED.revenue, src_version = EXCLUDED.src_version\n  WHERE seller_daily.src_version < EXCLUDED.src_version;",
        caption: 'Version-guarded upsert: older or duplicate events change nothing.',
      },
      insight: 'Prefer projecting absolute values (the new total) over deltas (+ 20). Deltas make every duplicate a bug; absolute values make duplicates harmless.',
    },
    {
      title: 'Rebuild time is a design constraint',
      hook: 'Every read model will be rebuilt: a bug fix, a new field, a new view.',
      body: [
        'A rebuild replays history into a new copy of the view (blue/green), then switches reads. If the feed retains only 7 days, a rebuild needs a snapshot of the write model plus the stream from the snapshot\'s position.',
        'Estimate it before you ship: events of history ÷ projector throughput ÷ partitions. If the answer is days, you need more partitions, bulk-load paths, or periodic snapshots of the view itself.',
      ],
      insight: 'Record the stream offset before taking the snapshot, not after. Replaying a little extra is harmless with idempotent upserts; a gap is silent data loss.',
    },
    {
      title: 'When CQRS is overkill',
      hook: 'Two models and a pipeline is a permanent tax; make sure the reads pay for it.',
      body: [
        'If reads differ from writes only in volume, add replicas and caching. If one report is slow, a materialised view or a summary table maintained in the same transaction is cheaper. Reach for full CQRS when several read shapes diverge strongly from the write model, or when reads need a different engine (search, columnar analytics).',
        'Apply it per bounded context, not per system. A seller dashboard can be CQRS while the settings page stays plain CRUD.',
      ],
      insight: 'Say the lag number out loud in a design review. If the product cannot tolerate a 1–2 s stale view anywhere, CQRS with async projection is the wrong tool.',
    },
  ],
  evolution: [
    { scale: 'One DB, light reporting', design: 'Indexes, a read replica for reports, and a cache for hot views.', trigger: 'Dashboard joins pin the replica, or the same aggregates are recomputed thousands of times a second.' },
    { scale: 'One heavy read shape', design: 'Summary tables or materialised views maintained in the same DB (inline or by a job).', trigger: 'Write latency grows from inline maintenance, or the view needs a different engine.' },
    { scale: 'Several divergent views', design: 'CDC or outbox → Kafka → partitioned projectors → per-view stores; version-guarded upserts; lag SLOs.', trigger: 'Other teams want the feed; rebuilds become slow; schema changes break projectors.' },
    { scale: 'Org-wide derived data', design: 'Published domain events with schemas and a registry, per-team read models, blue/green rebuild tooling, reconciliation jobs.', trigger: 'Ongoing: contract governance and cost of many copies.' },
  ],
  failures: [
    { name: 'Projection lag grows', symptom: 'Dashboards are minutes behind; users report missing updates.', detect: 'Consumer lag (events and seconds) per projector; age of the last applied event.', mitigate: 'More partitions and projector instances, batch writes to the view, and alert on a freshness SLO.' },
    { name: 'Poison event blocks a partition', symptom: 'Lag rises on one partition only; the projector restarts in a loop.', detect: 'Repeated failures at the same offset; one partition\'s lag rising alone.', mitigate: 'Bounded retries then park the event in a DLQ, alert, fix and replay.' },
    { name: 'Out-of-order apply', symptom: 'A small share of rows hold older values than the source, and they never heal.', detect: 'A reconciliation job comparing samples of the view with the write model.', mitigate: 'Partition by key and use version-guarded upserts.' },
    { name: 'Schema change breaks the feed', symptom: 'Projector errors after a write-side migration; the view freezes.', detect: 'Deserialisation errors; lag alerts right after a deploy.', mitigate: 'Outbox events with versioned schemas, compatibility checks in CI, and expand-then-contract migrations.' },
    { name: 'CDC slot retains WAL', symptom: 'The primary\'s disk fills while the CDC connector is down.', detect: 'Replication slot lag in bytes; disk usage on the primary.', mitigate: 'Alert on slot lag; cap retention (`max_slot_wal_keep_size` on Postgres 13+) and plan a re-snapshot if exceeded.' },
  ],
  numbers: [
    { label: 'Typical CDC end-to-end lag', value: '100 ms – 2 s', note: 'log read + Kafka + projector write' },
    { label: 'Kafka default retention', value: '7 days', note: 'too short for rebuilds without snapshots or compaction' },
    { label: 'Read-your-writes wait budget', value: '≤ 200–500 ms', note: 'then fall back to the write model' },
    { label: 'Projector throughput per partition', value: '~1k–10k events/s', note: 'bounded by the view store\'s write latency; measure it' },
    { label: 'Rebuild time', value: 'events ÷ (throughput × partitions)' },
    { label: 'Freshness SLO example', value: 'p99 lag < 5 s', note: 'alert on lag in seconds, not only in messages' },
  ],
  capacity: {
    question: 'The seller dashboard receives 800 order writes/s. Each write updates three aggregate rows (by product/day, region/day, seller/day). History is 2 billion orders. What must the projector sustain, and how long does a full rebuild take?',
    steps: [
      'Steady state: 800 × 3 = 2,400 view upserts/s, comfortably within a single store but worth spreading over 8–16 partitions for headroom.',
      'Hot rows: a large seller with 100 orders/s updates one seller/day row 100 times a second. Aggregate in the projector over a short window (e.g. 1 s) and write once.',
      'Rebuild at 20k events/s on one partition: 2 × 10⁹ / 20,000 = 100,000 s ≈ 28 hours.',
      'With 32 partitions in parallel and batched writes: 2 × 10⁹ / (32 × 20,000) ≈ 3,100 s ≈ 52 minutes, into a blue/green copy of the view.',
    ],
    answer: '~2,400 upserts/s steady (with hot-row batching), and a rebuild of about an hour only if you plan for 32-way parallel replay. Single-threaded, the rebuild would take more than a day.',
  },
  pitfalls: [
    { trap: '"Use CQRS for scalability" on a CRUD app.', better: 'Name the diverging read shape and the tolerated lag; try replicas and materialised views first.' },
    { trap: 'The app writes to the DB and then to the read store.', better: 'Feed the read side from committed data (CDC or outbox). Dual writes diverge on the first partial failure.' },
    { trap: '"It\'s eventually consistent, so it will catch up."', better: 'Only with ordered, idempotent, version-guarded applies. Out-of-order writes never converge.' },
    { trap: 'Fixing read-your-writes by projecting synchronously.', better: 'Return a version and make only the writer\'s next read wait or fall back to the write model.' },
    { trap: 'No rebuild plan.', better: 'Blue/green rebuild from snapshot plus stream, with a computed rebuild time and retention to match.' },
  ],
  interview: [
    {
      q: 'When would you introduce CQRS, and when not?',
      a: 'When the read side needs shapes or engines the write model cannot serve efficiently: aggregated dashboards, search, per-user feeds, and when the business accepts a measured lag. Not when reads merely outnumber writes (replicas and caches fix that), and not for simple CRUD screens. I apply it per bounded context and state the freshness SLO and the rebuild plan up front.',
      followUps: ['What is the cheapest step before CQRS?', 'How do you justify the operational cost?'],
      seniorSignal: 'Treats CQRS as a cost to justify with a specific diverging read shape and a lag budget.',
    },
    {
      q: 'A user edits something and the page they land on shows the old value. How do you fix it?',
      a: 'That is read-your-writes on an async projection. The command returns a version; the next query carries it, and the query side waits up to a few hundred milliseconds for the projector checkpoint to pass it, or reads that entity from the write model. Other users keep reading the projection with normal lag. Optimistic UI covers many cases without any server work.',
      followUps: ['Where does the version come from with CDC?', 'What if the projector is minutes behind?'],
      seniorSignal: 'Scopes the consistency fix to the writer and keeps the write path independent of the read store.',
    },
    {
      q: 'CDC or domain events to feed the read model?',
      a: 'CDC needs no writer changes and captures every commit, but couples consumers to the table schema. Domain events through an outbox give a stable, intention-revealing contract but rely on every writer emitting them. I use CDC for the owning team\'s internal views, and outbox events (often captured by CDC from the outbox table) for anything other teams consume.',
      followUps: ['How do you handle a column rename?', 'What is the outbox pattern and why is it atomic?'],
      seniorSignal: 'Frames the choice as a coupling and ownership decision.',
    },
    {
      q: 'Reconciliation shows 0.1% of view rows are stale and never fix themselves. Diagnose.',
      a: 'Most likely out-of-order application: events for the same key processed by different workers, or a retry applying an old event after a newer one. Eventual consistency does not help, because no later event arrives to fix the row. I would partition the projector by key, apply version-guarded upserts of absolute values, and rebuild the affected view from the stream.',
      followUps: ['How would you find affected rows?', 'Why prefer absolute values over deltas?'],
      seniorSignal: 'Knows that ordering and idempotency are what make eventual consistency actually converge.',
    },
    {
      q: 'How do you add a new read model to a system that has been running for three years?',
      a: 'Build it blue/green: snapshot the source (or start from a retained or compacted log), note the stream position first, bulk-load, then replay from that position with idempotent upserts until lag is near zero, and switch reads. I estimate the rebuild time first (history divided by throughput times partitions) and size partitions so it takes hours, not days.',
      followUps: ['What if the stream only retains 7 days?', 'How do you validate the new view before switching?'],
      seniorSignal: 'Has a concrete backfill procedure with ordering of snapshot and offset, and does the time estimate.',
    },
  ],
  takeaways: [
    'CQRS is justified by a **diverging read shape** and an accepted lag, not by read volume.',
    'Feed views from committed data: **CDC or outbox**, never dual writes.',
    'Partition projectors by key and use **version-guarded upserts** so views converge.',
    'Fix read-your-writes for the writer with a version token, not with synchronous projection.',
    'Compute the **rebuild time** before shipping, and keep retention or snapshots to match.',
    'Apply it per bounded context; most screens should stay plain CRUD.',
  ],
};

export default d;
