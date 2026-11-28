import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'event-sourcing',
  framing: {
    clarify: [
      'Is history a **business requirement** (regulatory audit, "balance as of date X", dispute resolution) or a nice-to-have? Only the first justifies the cost.',
      'What are the aggregates, and how many events will one aggregate accumulate over its life? Ten per order is easy; 50,000 per account needs a plan.',
      'Which invariants span more than one aggregate (unique usernames, total stock across warehouses)? Event sourcing only gives you atomicity inside one stream.',
      'What are the retention and erasure rules (GDPR, seven-year financial retention)? Immutable logs and the right to be forgotten conflict.',
      'Who consumes the events: only internal projections, or other teams? Internal events change freely; published ones are contracts.',
      'Which store: a purpose-built event store, a relational table, DynamoDB, or Kafka? This decides how concurrency control and per-stream reads work.',
    ],
    drivers: [
      '**Auditability and temporal queries** as a first-class product need.',
      '**Per-aggregate concurrency**: optimistic appends on a stream version decide what can be validated atomically.',
      '**Schema evolution over years**: every event ever written must stay readable.',
      '**Replay cost**: rebuild time of projections, and side effects that must not re-run.',
    ],
  },
  variants: {
    caption: 'Most systems that "need an audit log" are well served by the first two rows.',
    columns: ['Variant', 'Source of truth', 'History', 'Complexity', 'Use when'],
    rows: [
      ['**CRUD + audit table** (triggers or app)', 'Current-state tables', 'Best effort; can drift', 'Low', 'Audit is for humans, not for rebuilding state'],
      ['**CRUD + outbox events**', 'Current-state tables', 'Events published, not authoritative', 'Medium', 'Other services need change notifications'],
      ['**Event sourcing on SQL** (append table, unique stream+version)', 'Event table', 'Complete and authoritative', 'Medium–high', 'Moderate volume, team knows SQL, need transactions with other tables'],
      ['**Purpose-built event store** (EventStoreDB/KurrentDB, Axon Server)', 'Event store', 'Complete, with subscriptions', 'High; new infrastructure', 'Event sourcing is central to the domain'],
      ['**Kafka as the log**', 'Topic partitions', 'Complete if retained forever', 'High; no per-stream concurrency', 'Rarely as the primary store; good as the distribution layer'],
    ],
  },
  decisions: [
    {
      title: 'Command handling: load, decide, append with an expected version',
      hook: 'The entire consistency model of event sourcing is one conditional append.',
      body: [
        'A command loads the aggregate (latest snapshot plus later events), checks invariants against that state, and appends the new events with "expected version = N". If another writer appended first, the append fails, and the handler reloads and decides again.',
        'This gives serialisable decisions per aggregate without locks. It also defines the boundary: anything that must be validated atomically must live in one stream.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Command', sub: 'Pay(€12)', tone: 'accent' },
          { label: 'Load stream', sub: 'snapshot + tail' },
          { label: 'Decide', sub: 'balance ≥ 12?' },
          { label: 'Append', sub: 'expected v41', tone: 'warn' },
          { label: 'Projections', sub: 'async', tone: 'ok' },
        ],
        caption: 'A version conflict means reload and decide again, never "last write wins".',
      },
      insight: 'Hot aggregates serialise on their stream. A merchant account receiving 500 payments/s cannot be one stream; split it (per day, per sub-account) or redesign the invariant.',
    },
    {
      title: 'Keep streams short: snapshots and closing the books',
      hook: 'Load cost grows with stream length, and streams only ever grow.',
      body: [
        'Snapshot the folded state every N events (often 100–1,000) and load snapshot plus tail. Snapshots are a cache: they can be deleted and rebuilt, and they must be versioned with the fold code that produced them.',
        'Better still, model lifecycles so streams end. Accounting "closes the books": a new stream per period starts with an opening-balance event carried over from the previous one. Orders, trips and tickets end naturally.',
      ],
      insight: 'If you need snapshots for most aggregates, the aggregate boundary is probably too wide. Short-lived streams are cheaper than clever snapshotting.',
    },
    {
      title: 'Invariants across aggregates',
      hook: 'Unique usernames and global stock limits are where event-sourced designs most often break.',
      body: [
        'Only one stream can be checked atomically. For uniqueness, keep a small reservation table with a unique constraint (claim the username, then append UserRegistered, release on failure) or make the name itself a stream id. For cross-aggregate workflows (transfer between two wallets), use a process manager or saga: debit one stream, credit the other, compensate on failure.',
        'Be explicit about the window: between the debit and the credit the money is "in flight", and projections must show that state rather than pretend it is atomic.',
      ],
      insight: 'Ask the business how strict the invariant really is. "No overselling" often tolerates a small, compensated oversell, which is far cheaper than global serialisation.',
    },
    {
      title: 'Event design and schema evolution',
      hook: 'Events are a permanent API to your future self.',
      body: [
        'Name events as business facts in the past tense (PaymentCaptured, AddressCorrected), not CRUD diffs (CustomerUpdated with a bag of fields). Fact-shaped events survive model changes and are what auditors and new projections need.',
        'Evolve additively. Add optional fields; for breaking changes, introduce a new event type and **upcast** old events to the new shape at read time. Separate private events (inside the service) from public integration events, so internal refactors do not break other teams.',
      ],
      insight: 'Never publish your internal event stream directly to other teams. Translate it into a smaller set of public events, or every refactor becomes a cross-team migration.',
    },
    {
      title: 'Replays must be free of side effects',
      hook: 'Replaying history to build a new view must not resend three years of emails.',
      body: [
        'Projections fold events into state and nothing else. Side effects (emails, payments, calls to partners) are driven by separate subscribers with their own durable checkpoints, which never rewind when a projection is rebuilt.',
        'Long replays are production operations: they compete with live traffic for the store, take hours at scale, and need throttling and progress monitoring.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Projection', points: ['Pure fold into a view', 'Safe to replay from 0', 'Rebuilt blue/green'], tone: 'ok' },
          { name: 'Reactor / process manager', points: ['Sends commands and emails', 'Checkpoint never rewinds', 'Idempotent per event id'], tone: 'warn' },
        ],
      },
      insight: 'Code review rule: any handler that calls the outside world must not be registered as a projection. Make the type system or the framework enforce it.',
    },
  ],
  evolution: [
    { scale: 'Prototype, low volume', design: 'Events in one SQL table (stream_id, version, type, payload) with a unique (stream_id, version) constraint; projections updated in the same transaction.', trigger: 'Projection work slows the write path, or other services want the events.' },
    { scale: 'Hundreds of writes/s', design: 'Async projections from a global position, snapshots for long streams, outbox-style publication of public events.', trigger: 'Rebuilds take hours; global ordering gaps on SQL; stream hot spots.' },
    { scale: 'Thousands of writes/s', design: 'Purpose-built event store or partitioned store (e.g. DynamoDB keyed by stream with conditional writes), Kafka as the distribution layer, partitioned projectors.', trigger: 'Storage growth, erasure requirements, and replay cost dominate.' },
    { scale: 'Years of history', design: 'Archive closed streams to cheap storage, projection snapshots to bootstrap rebuilds, crypto-shredding for personal data.', trigger: 'Ongoing: schema-evolution debt and cost of keeping everything hot.' },
  ],
  failures: [
    { name: 'Concurrency conflict storm', symptom: 'Many appends fail with version conflicts on one stream; latency climbs.', detect: 'Conflict rate per stream; retries per command.', mitigate: 'Split the aggregate, reduce what must be in one stream, or queue commands per stream.' },
    { name: 'Slow aggregate loads', symptom: 'Command latency grows over months for old, busy aggregates.', detect: 'Events read per load (p99); load time per aggregate type.', mitigate: 'Snapshots, closing-the-books streams, shorter lifecycles.' },
    { name: 'Replay triggers side effects', symptom: 'Duplicate emails or payments after a projection rebuild.', detect: 'Spike in outbound side effects that coincides with a replay job.', mitigate: 'Side effects only in checkpointed reactors with idempotency keys; projections are pure.' },
    { name: 'Unreadable old events', symptom: 'A rebuild or load fails on events written years ago.', detect: 'Deserialisation errors during replay; a CI job that replays a sample of historical events.', mitigate: 'Upcasters, additive changes, and a test corpus of every event version.' },
    { name: 'Projection drift', symptom: 'A read model disagrees with what folding the stream gives.', detect: 'Periodic re-fold of sampled aggregates compared with the read model.', mitigate: 'Idempotent, ordered projectors; rebuild the view blue/green.' },
  ],
  numbers: [
    { label: 'Snapshot interval (rule of thumb)', value: 'every 100–1,000 events' },
    { label: 'Typical event size', value: '0.3–2 KB', note: 'JSON with metadata (ids, timestamps, causation)' },
    { label: 'Storage per 1,000 events/s at 1 KB', value: '~86 GB/day, ~31 TB/year', note: 'before replication' },
    { label: 'LMAX order processing', value: '~6M orders/s on one thread', note: 'in-memory, event-sourced business logic (Fowler, 2011)' },
    { label: 'Version conflicts', value: 'should be < 1% of appends', note: 'higher means the aggregate is too hot or too wide' },
    { label: 'Projection rebuild', value: 'total events ÷ (throughput × partitions)' },
  ],
  capacity: {
    question: 'A wallet system appends 1,200 events/s (1 KB each). Busy wallets receive 20 events/day. After 3 years, what is the storage, how slow is a busy wallet load without snapshots, and how long does a projection rebuild take?',
    steps: [
      'Storage: 1,200 × 86,400 ≈ 104M events/day ≈ 104 GB/day ≈ 38 TB/year; ~114 TB after 3 years, ×3 replicas ≈ 340 TB.',
      'Busy wallet: 20 × 365 × 3 ≈ 22,000 events. At ~10 µs to read and fold each, that is ~220 ms per command. Snapshotting every 200 events caps it at ~200 events (~2 ms).',
      'Rebuild: 3 years ≈ 1.1 × 10¹¹ events. At 50k events/s on one projector, that is ~26 days.',
      'With 64 partitions in parallel: ~10 hours. Better: bootstrap from a projection snapshot and replay only the tail.',
    ],
    answer: '~114 TB of history (×3 replicated), snapshots to keep loads in milliseconds, and full rebuilds that are only feasible with heavy partitioning or projection snapshots. Plan archiving of closed streams.',
  },
  pitfalls: [
    { trap: 'Using event sourcing because "we need an audit log".', better: 'An audit table or outbox events give audit cheaply. Event sourcing pays off when history is the source of truth and temporal queries are a product feature.' },
    { trap: 'CRUD-shaped events like CustomerUpdated with changed fields.', better: 'Business facts in the past tense, with intent, versioned and evolved additively.' },
    { trap: 'Validating commands against the read model.', better: 'Validate against the aggregate loaded from its stream; the read model lags and allows double spending.' },
    { trap: 'Assuming invariants can span aggregates.', better: 'One stream is the consistency boundary; use reservations or sagas across streams, and show in-flight states.' },
    { trap: 'Sending emails from projection handlers.', better: 'Projections are pure folds; side effects live in checkpointed, idempotent reactors.' },
  ],
  interview: [
    {
      q: 'How do you prevent two concurrent payments from spending the same balance?',
      a: 'The wallet is one stream. The handler loads it, checks the balance, and appends with the expected version it read. If a second payment appended first, the append fails with a version conflict, and the handler reloads and re-checks, so the second payment is rejected if funds are now insufficient. This is optimistic concurrency per aggregate: no locks, but every invariant that must be atomic has to live in one stream.',
      followUps: ['What if the wallet receives 500 payments a second?', 'How does this work on DynamoDB or Postgres?'],
      seniorSignal: 'Names the stream as the consistency boundary and anticipates hot-aggregate contention.',
    },
    {
      q: 'How do you change an event schema after two years in production?',
      a: 'Additive changes (new optional fields with defaults) need nothing. For breaking changes I add a new event type or version and write an upcaster that converts old events to the new shape at read time, so projections and aggregates only handle the latest shape. Events stored on disk are never rewritten, except in rare, audited migrations. A CI job replays a corpus of every historical version to keep them all readable.',
      followUps: ['When would you rewrite the stored events?', 'How do public integration events differ?'],
      seniorSignal: 'Treats old events as a permanent API and has a test strategy for it.',
    },
    {
      q: 'GDPR asks you to delete a user\'s data, but your log is immutable. What do you do?',
      a: 'Keep personal data out of events where possible, holding references instead. For what must be in events, encrypt it with a per-user key stored outside the log; deleting the key (crypto-shredding) makes those fields unreadable while the event structure and the non-personal history remain. Projections holding personal data are rebuilt or updated on the erasure event.',
      followUps: ['What about backups and Kafka copies?', 'Does crypto-shredding satisfy every regulator?'],
      seniorSignal: 'Separates personal data from facts by design and names crypto-shredding with its limits.',
    },
    {
      q: 'When would you not use event sourcing?',
      a: 'For CRUD domains where history is not a product requirement, for teams without experience operating it, and where most queries are ad hoc over current state. It adds eventual consistency on every read path, permanent schema obligations, and replay operations. An audit table or outbox events usually meet "we need history" at a fraction of the cost.',
      followUps: ['Can you adopt it for one bounded context only?', 'How would you migrate an existing CRUD service?'],
      seniorSignal: 'Recommends against it by default and scopes it to contexts where history is the product.',
    },
    {
      q: 'Rebuilding a projection from three years of events takes weeks. What are your options?',
      a: 'Partition the replay by stream so it runs in parallel. Bootstrap from a snapshot of the projection (or of aggregate states) and replay only the tail. Archive closed streams so they are folded once into summary state. And make sure replays run against a replica or an export, not the live store, with throttling, so they do not hurt production.',
      followUps: ['How do you validate the rebuilt projection?', 'How does ordering work across partitions?'],
      seniorSignal: 'Treats replay as a capacity-planned operation with several levers.',
    },
  ],
  takeaways: [
    'Event sourcing is worth it when **history is the product** (ledgers, audit, temporal queries).',
    'The stream is the **consistency boundary**: one conditional append per decision.',
    'Keep streams short: snapshots, and lifecycles that end (closing the books).',
    'Events are business facts and a permanent API; evolve them additively with upcasters.',
    'Projections must be **pure**; side effects live in checkpointed, idempotent reactors.',
    'Plan for rebuild time, storage growth and erasure from day one.',
  ],
};

export default d;
