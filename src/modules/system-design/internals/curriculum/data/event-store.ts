import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'event-store',
  eli5: {
    analogy: 'A bank passbook written in pen',
    story: [
      'An old bank passbook never shows just "balance: 30". It lists every line: deposited 100, withdrew 70. The balance is simply the sum of the lines. Nobody erases a line written in pen.',
      'If the clerk made a mistake, they add a new correction line. So you can always answer "what was my balance last Tuesday?" and "why is it 30?". You just read the lines up to that day.',
      'An **event store** is that passbook for software. Each change is saved as an **event**, a small fact in the past tense, such as `MoneyWithdrawn`. Events are only ever appended. Current state is rebuilt by replaying them in order.',
      'Without it, a normal table keeps only the latest value. Every update overwrites the reason behind it. Audits, bug repair and new reports then depend on data that no longer exists.',
    ],
    mapping: [
      { everyday: 'One passbook per account', technical: 'A **stream**: the ordered events of one entity (an **aggregate**), e.g. `account-42`.' },
      { everyday: 'A line written in pen', technical: 'An immutable **event** with a type, payload, metadata and an id.' },
      {
        everyday: 'The line number in the passbook',
        technical: 'The **stream version** (0, 1, 2 …), used to detect two writers changing the same stream at once.',
      },
      {
        everyday: 'The bank’s master journal of all lines in all passbooks',
        technical: 'The **global log** (often called `$all`) with a **global position** that readers use as a bookmark.',
      },
      {
        everyday: '"Balance carried forward" at the top of a new page',
        technical: 'A **snapshot**: cached state at version N so loading skips earlier events.',
      },
      {
        everyday: 'A monthly statement printed from the journal',
        technical: 'A **projection** (read model) built by replaying events into a query-friendly table.',
      },
    ],
    terms: [
      { term: 'Event', means: 'A fact that already happened, named in the past tense, that is never changed after it is stored.' },
      { term: 'Aggregate', means: 'The unit of business consistency (one account, one order) whose rules are checked against its own events.' },
      { term: 'Stream', means: 'The ordered list of events for one aggregate, identified by a stream id such as `order-77`.' },
      {
        term: 'Expected version',
        means: 'The version a writer read before deciding; the store rejects the append if the stream has moved on since then.',
      },
      { term: 'Rehydrate (fold)', means: 'Rebuild current state by applying each event in order to an empty starting state.' },
      { term: 'Snapshot', means: 'A saved copy of state at some version, used only as a speed-up; it can always be thrown away and rebuilt.' },
      { term: 'Upcaster', means: 'A small function that converts an old event shape into the current shape while it is being read.' },
      { term: 'Subscription', means: 'A reader that follows the log from a saved position and is told about new events as they arrive.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One command: load, decide, append with a version check, fan out',
      alt: 'A command handler loads a snapshot and the newer events for account 42, decides, and appends new events with expected version 41. The store checks the version, writes to the log, updates the stream index, replicates to followers, returns the new version and global position, and then pushes the events to subscribers that update read models.',
      art: `
 client --Withdraw(acc-42, 50)--> command handler
   1 load snapshot(v40) + events v41..         |
   2 fold -> state, check rules, new events     |
   3 Append(acc-42, expected=41, [Withdrawn])   v
 +---------------- event store --------------------+
 | 4 version check: stream at 41? else REJECT      |
 | 5 write to log tail (pos 9001), fsync           |
 | 6 index: acc-42 v42 -> pos 9001                 |
 | 7 replicate to followers, wait for quorum       |
 +------------------------------------------------+
   8 ack {version 42, position 9001} -> client
   9 subscribers read from their checkpoint:
     projector -> read model   saga -> next command
     outbox/bus -> other services
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Two orderings live side by side: **per-stream version** (dense, 0..N, used for concurrency) and **global position** (monotonic across streams, used by subscribers). A stream index maps `(streamId, version) → position`, so loading one aggregate is a short range read instead of a scan of the whole log.',
      },
      {
        layer: 'Disk',
        detail:
          'Writes only ever go to the tail of the log, so the disk sees sequential appends that batch well with group commit (many writers share one `fsync`). Old segments are immutable, which makes them easy to back up, checksum and move to cheaper storage. Deletion is a background rewrite (scavenge or archive), not an in-place update.',
      },
      {
        layer: 'Network',
        detail:
          'A durable append usually costs one replication round trip to a quorum of followers inside a region (low single-digit ms is a typical approximation). Subscriptions are long-lived streams (gRPC, HTTP long poll or a database poll) that push or pull batches from a position, so read fan-out does not slow writers.',
      },
      {
        layer: 'Protocol',
        detail:
          'The append API takes a stream id, an **expected version** (an exact number, or states such as "no stream", "stream exists" or "any") and a batch of events with client-generated ids. The batch is atomic: all events land or none do. The reply carries the new version and position, which callers can hand to readers as a read-your-writes token.',
      },
      {
        layer: 'Control plane',
        detail:
          'Something must elect the single writer per stream or partition (Raft-style leader election in a 3- or 5-node cluster, or the database primary). Around it sit retention rules for transient streams, a schema registry for event types, key management if PII is encrypted, and lag dashboards for every subscription.',
      },
      {
        layer: 'Memory',
        detail:
          'The handler holds one aggregate’s state only for the length of a command. Stores keep recent index entries and hot stream tails in memory, so most loads of active aggregates avoid disk. Projections, not the store, hold the big query-shaped data sets.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Storage models: where the events physically live',
      intro:
        'Every event store is an append-only log plus an index by stream. The products differ in who assigns order, how the version check is enforced and whether a single global order exists at all.',
      strategies: [
        {
          name: 'Append-only log with a global position',
          plain: 'Write every event of every stream to the end of one ordered log and never change it.',
          how: [
            'A single leader assigns each new event the next global position.',
            'Events are written to the active segment file and flushed with group commit.',
            'Full segments become read-only; readers tail the log by position.',
          ],
          diagram: {
            title: 'One log, many streams',
            alt: 'Events from streams acc-1, ord-7 and acc-2 are interleaved in one log with positions 0 to 5. A subscriber reads from position 3 onwards.',
            art: `
 pos:   0      1      2      3      4      5
     [acc-1][ord-7][acc-1][acc-2][ord-7][acc-1] <- append
                           ^
          subscriber checkpoint = 3, reads 3,4,5,...
 segments: [0..1M sealed][1M..2M sealed][2M.. active]
`,
          },
          pros: ['A total order makes projections and audits simple to reason about.', 'Sequential writes and immutable segments are cheap to store and copy.'],
          cons: ['One leader assigns every position, which caps total write throughput.', 'Global order is lost once you shard the log.'],
          useCases: [
            'Purpose-built stores such as KurrentDB (formerly EventStoreDB).',
            'In-memory systems that journal every input event before processing it.',
          ],
          avoidWhen: 'Write volume will clearly exceed what one leader can order; plan per-partition order instead.',
        },
        {
          name: 'Stream per aggregate',
          plain: 'Give each business entity its own small stream so its rules can be checked by reading only its events.',
          how: [
            'Name streams by type and id, e.g. `order-77`, `account-42`.',
            'Load = read that stream (from a snapshot if any), fold, decide.',
            'Keep the aggregate small: everything that must change atomically, nothing more.',
            'Category streams (`order-*`) let readers follow all orders without a scan.',
          ],
          diagram: {
            title: 'Streams are the consistency boundary',
            alt: 'Order 77 and order 78 each have their own stream with their own version numbers. A command on order 77 reads and checks only order 77.',
            art: `
 order-77: v0 Placed  v1 Paid  v2 Shipped
 order-78: v0 Placed  v1 Cancelled
 account-42: v0 Opened ... v41 Withdrawn
 command on order-77 -> read 3 events -> decide
 category "order": order-77, order-78, ...
`,
          },
          pros: [
            'Loads stay small and fast.',
            'Concurrency conflicts only happen between writers of the same entity.',
            'Natural unit for sharding and retention.',
          ],
          cons: ['Rules that span entities need a saga or a reservation stream.', 'Choosing boundaries wrongly is expensive to fix later.'],
          useCases: ['Orders, accounts, carts, licences, bookings.', 'Any DDD aggregate with clear invariants.'],
          avoidWhen: 'Your main rule spans thousands of entities at once (global uniqueness, total stock across a catalogue).',
        },
        {
          name: 'Relational table as an event store',
          plain: 'Store events as rows in an ordinary SQL table with a unique `(stream_id, version)` key.',
          how: [
            'One `events` table: stream id, version, event id, type, schema version, JSON data, metadata.',
            'A unique constraint on `(stream_id, version)` rejects a second writer of the same version.',
            'A sequence gives a global position; readers must handle commit-order gaps.',
          ],
          diagram: {
            title: 'Events as rows',
            alt: 'An events table with columns position, stream id, version, type and data. Two writers both try to insert version 42 for account 42; the unique constraint accepts one and rejects the other.',
            art: `
 events(pos, stream_id, version, type, data)
   9000  acc-42  41  Deposited  {...}
   9001  acc-42  42  Withdrawn  {...}   <- writer A ok
   ----  acc-42  42  Withdrawn  {...}   <- writer B:
                     UNIQUE(stream_id, version) violation
`,
          },
          pros: ['Reuses existing backups, tooling and transactions.', 'The aggregate append and an outbox row can share one transaction.'],
          cons: [
            'Sequence values follow insert order, not commit order, so naive readers can skip events.',
            'Very large tables need partitioning and archiving.',
          ],
          useCases: [
            'Teams already on Postgres with moderate volume (Marten, custom stores).',
            'Adding event sourcing to one bounded context without new infrastructure.',
          ],
          avoidWhen: 'You need many thousands of appends per second with a strict global order and no gap handling code.',
        },
        {
          name: 'Partitioned key-value event store',
          plain: 'Use a partitioned database where the partition key is the stream id and the sort key is the version.',
          how: [
            'Partition key = stream id, sort key = version number.',
            'Append = conditional put that fails if that version already exists.',
            'Multi-event batches use the database’s transaction API (DynamoDB allows up to 100 items per transaction).',
            'Downstream readers use the change feed, which is ordered per key, not globally.',
          ],
          diagram: {
            title: 'Partition by stream, sort by version',
            alt: 'Streams are spread across partitions by hashing the stream id. Inside a partition the events of one stream are sorted by version. There is no single global order.',
            art: `
 hash(stream) -> partition
 P1: acc-1 v0 v1 v2 | ord-9 v0 v1
 P2: acc-7 v0 v1    | ord-3 v0 v1 v2 v3
 P3: acc-4 v0 ...
 append: PutItem(acc-7, v2) IF NOT EXISTS
 order: per stream only, no global $all
`,
          },
          pros: ['Scales writes horizontally with no single leader.', 'Managed services remove most operations work.'],
          cons: ['No global position, so cross-stream projections must tolerate reordering.', 'Item size limits (400 KB per item in DynamoDB) cap event size.'],
          useCases: ['Serverless back ends on DynamoDB or Cosmos DB.', 'Very high-volume streams that never need a total order.'],
          avoidWhen: 'Projections or audits need one total order across all streams.',
        },
        {
          name: 'Kafka topic as the event log',
          plain: 'Use a Kafka topic as the history and route all commands for one key to a single writer.',
          how: [
            'Key = aggregate id, so each aggregate stays in one partition.',
            'One consumer instance owns each partition and keeps state locally (e.g. a Kafka Streams store).',
            'Set retention to keep history (`retention.ms=-1`) and never enable compaction on event topics.',
          ],
          diagram: {
            title: 'Single writer per partition instead of a version check',
            alt: 'Commands for order 77 are routed to partition 2, which only one processor reads and writes. That processor serialises all changes to its keys instead of checking an expected version.',
            art: `
 cmd(order-77) -> hash -> partition 2
 partition 2 --> [processor B + local state] --> appends
 no per-key conditional append in Kafka:
   safety comes from ONE writer per partition
 compaction keeps only the LAST record per key: unsafe
`,
          },
          pros: ['Excellent throughput and fan-out to many consumers.', 'Replay by resetting offsets.'],
          cons: [
            'No per-key optimistic concurrency.',
            'Loading one aggregate needs a scan or a separate state store.',
            'Retention or compaction misconfiguration silently deletes history.',
          ],
          useCases: ['Stream-processing apps already built on Kafka Streams.', 'Distributing events from a real store to many consumers.'],
          avoidWhen: 'Several services may write the same aggregate, or you need ad-hoc per-entity reads.',
        },
      ],
    },
    {
      name: 'Concurrency and write safety',
      intro:
        'Two requests can load the same aggregate and both decide something that is only valid alone. These strategies stop that without long locks, and make retries safe.',
      strategies: [
        {
          name: 'Optimistic concurrency with expected version',
          plain: 'Append only if nobody else wrote to the stream since you read it.',
          how: [
            'Read the stream and remember its version N.',
            'Decide, then append with `expectedVersion = N`.',
            'The store compares atomically; a mismatch returns a conflict error.',
            'On conflict, reload and **re-run the decision**; give up after a few tries.',
          ],
          diagram: {
            title: 'Two writers, one winner',
            alt: 'Writers A and B both read account 42 at version 41. A appends with expected 41 and succeeds, moving the stream to 42. B appends with expected 41 and is rejected, reloads version 42 and decides again.',
            art: `
 A: read v41 ---- decide ---- append(exp=41) -> OK v42
 B: read v41 -- decide -------- append(exp=41) -> REJECT
 B: reload v42 -> balance now 30 -> refuse withdraw 70
 lab: without the check balance = -40, with it = 30
`,
          },
          pros: [
            'No locks held while business logic runs.',
            'Conflicts are rare for well-sized aggregates.',
            'Works with SQL constraints, conditional puts or a leader check.',
          ],
          cons: ['Hot aggregates turn into retry storms.', 'Retries must re-decide; re-sending old events is a bug.'],
          useCases: ['Bank accounts, carts, orders, seat holds.', 'Any command handler on an event-sourced aggregate.'],
          avoidWhen: 'One stream receives hundreds of writes per second; queue its commands to a single writer instead.',
        },
        {
          name: 'Idempotent append with event ids',
          plain: 'Give each event an id chosen by the client so a retried append is recognised and ignored.',
          how: [
            'The handler generates a UUID per new event before the first attempt.',
            'Retries after a timeout send the very same ids.',
            'The store (or a unique index on `event_id`) skips events it already has and returns success.',
          ],
          diagram: {
            title: 'Retry without duplicates',
            alt: 'An append of event e-81 times out at the client but was actually stored. The retry sends e-81 again, the store recognises the id and writes nothing new.',
            art: `
 append [e-81] ---> stored at v2 ---x  (reply lost)
 retry  [e-81] ---> id seen -> no-op, reply v2
 lab: first append written 1, retry written 0
`,
          },
          pros: ['Safe automatic retries across leader failover.', 'Downstream consumers can dedupe by the same id.'],
          cons: ['Ids must be created before the first attempt, not per retry.', 'Dedup windows can be limited in time or scope by the product.'],
          useCases: ['Any client that retries on timeout.', 'Commands relayed from queues with at-least-once delivery.'],
          avoidWhen: 'Never skip it; the only question is whether the store or your schema enforces it.',
        },
        {
          name: 'Single writer per stream',
          plain: 'Send all commands for one stream through one worker so they run one at a time.',
          how: [
            'Route commands by stream id to a partition, actor or queue.',
            'The owner keeps the aggregate in memory and applies commands in order.',
            'It appends without conflicts because nobody else writes that stream.',
            'On failover, the new owner reloads from the store before taking commands.',
          ],
          diagram: {
            title: 'Serialise instead of retry',
            alt: 'Many requests for one hot stream are put into a queue owned by one worker, which processes them in order and appends to the store without version conflicts.',
            art: `
 req req req req --> [queue for stream X] --> worker X
                                               | in order
                                               v
                                         append(exp=v)
 hot stream: 0 conflicts, but max rate = 1 / append time
`,
          },
          pros: ['No conflict retries even under heavy contention.', 'In-memory state makes each command fast.'],
          cons: ['Needs routing, ownership and failover logic (actors, partitions, leases).', 'One stream’s rate is still capped by one worker.'],
          useCases: ['Pekko persistent actors with Cluster Sharding (one active entity per id).', 'Exchange order books and other hot aggregates.'],
          avoidWhen: 'Contention is low; plain optimistic concurrency is far simpler.',
        },
        {
          name: 'Reservation stream for set-wide rules',
          plain: 'Enforce a rule such as "usernames are unique" in a separate small stream or table keyed by that value.',
          how: [
            'Before creating `user-9`, append `Reserved` to stream `username-alice` with expected "no stream".',
            'If that append fails, the name is taken; reject the command.',
            'Then create the user stream; release the reservation if that later fails.',
          ],
          diagram: {
            title: 'Uniqueness via a reservation',
            alt: 'To register alice, the handler first creates stream username-alice expecting it not to exist. A second request for the same name fails that check and is rejected.',
            art: `
 register(alice) -> append username-alice (exp=none) OK
                 -> append user-9 Registered
 register(alice) -> append username-alice (exp=none)
                    REJECT: stream exists -> name taken
`,
          },
          pros: ['Keeps a global rule without a global lock.', 'Uses the same version check as every other stream.'],
          cons: ['Two writes, so failure between them needs cleanup.', 'Only works for rules keyed by one value.'],
          useCases: ['Unique usernames, emails, coupon codes, seat numbers.'],
          avoidWhen: 'The rule is an aggregate over many entities (total stock); model a dedicated aggregate for it instead.',
        },
      ],
    },
    {
      name: 'Loading state and reading the log',
      intro:
        'Writers need one aggregate fast; readers need every event once, in order. These strategies decide how much history each load replays and who keeps track of how far a reader got.',
      strategies: [
        {
          name: 'Full replay (rehydrate from event zero)',
          plain: 'Rebuild an aggregate by applying every one of its events, from the first, each time you load it.',
          how: [
            'Read the whole stream in version order.',
            'Run each event through upcasters, then the pure `apply` function.',
            'Use the final state to decide the command.',
          ],
          diagram: {
            title: 'Fold from zero',
            alt: 'State starts empty and each event is applied in turn: deposited 100 gives 100, withdrawn 70 gives 30. The lab shows an average of about 5,000 events read per load on a 10,037-event stream.',
            art: `
 {} --Opened--> {bal 0} --Dep 100--> {100} --Wd 70--> {30}
 cost grows with stream length:
 lab, 10,037 events: avg 5,073 read per load, worst 10,034
`,
          },
          pros: ['Simplest possible code; nothing can go stale.', 'Every load re-checks that history still folds cleanly.'],
          cons: ['Load time grows linearly with stream length.', 'Long-lived aggregates become slow without a cap.'],
          useCases: ['Short-lived streams: orders, carts, tickets, bookings.', 'Tests and debugging (replay to any point).'],
          avoidWhen: 'Streams routinely reach thousands of events on the hot path.',
        },
        {
          name: 'Snapshot every N events',
          plain: 'Save the aggregate’s state now and then, and on load start from the latest saved copy.',
          how: [
            'After an append crosses a multiple of N, write `(stream, version, state, codeVersion)` asynchronously.',
            'Load = read latest snapshot, then only events after its version.',
            'If the code version changed incompatibly, ignore old snapshots and rebuild.',
          ],
          diagram: {
            title: 'Start from the carried-forward balance',
            alt: 'A stream has a snapshot at version 9,999. Loading reads the snapshot and only the 37 newer events. The lab shows average reads drop from about 5,000 to about 500 with N=1000 and to about 50 with N=100.',
            art: `
 v0 ........................ v9999 | v10000 .. v10036
                         [snapshot] +  37 tail events
 lab, 2,000 random loads:
   no snapshot  avg 5073  worst 10034
   N = 1000     avg  504  worst   999
   N = 100      avg   51  worst    99
`,
          },
          pros: ['Caps load cost at about N events.', 'Pure cache: delete it and only speed is lost.'],
          cons: ['A snapshot built by buggy or old code silently carries the bug forward.', 'Another store and schema to version.'],
          useCases: ['Long-lived accounts, subscriptions, inventory items.', 'Restart of in-memory processors (LMAX takes nightly snapshots).'],
          avoidWhen: 'Streams are short; snapshots add a stale-cache risk for no gain.',
        },
        {
          name: 'Closing the books (period streams)',
          plain: 'End a stream at a natural boundary and start a new one that begins with a summary event.',
          how: [
            'At month end, append `PeriodClosed{balance}` to `account-42-2026-11`.',
            'Start `account-42-2026-12` with `PeriodOpened{balance}`.',
            'Archive closed streams to cheaper storage; they stay readable for audit.',
          ],
          diagram: {
            title: 'One stream per period',
            alt: 'November’s stream ends with a period-closed event carrying the balance; December’s stream starts with a period-opened event carrying the same balance, so loads only read the current month.',
            art: `
 account-42-2026-11: ... Wd  Dep  PeriodClosed{bal 30}
                                         |
 account-42-2026-12: PeriodOpened{bal 30} Dep ...
 load = current period only; old periods -> archive
`,
          },
          pros: ['Short streams without a cache that can go stale.', 'Matches how accountants already think.'],
          cons: ['Needs a domain with natural periods.', 'Cross-period queries must read several streams.'],
          useCases: ['Ledgers, billing cycles, loyalty points per year.'],
          avoidWhen: 'The domain has no natural end points; a snapshot is simpler.',
        },
        {
          name: 'Projection via catch-up subscription',
          plain: 'A reader replays the log from its saved position into a query table, then keeps following new events.',
          how: [
            'Read from the checkpoint (or position 0 for a rebuild).',
            'Apply each event to the read model with idempotent writes.',
            'Save the checkpoint in the same transaction as the read-model update.',
            'At the head, switch to live events; same code path.',
          ],
          diagram: {
            title: 'Catch up, then go live',
            alt: 'A projector reads history from its checkpoint to the head of the log, writing to a read model and saving its checkpoint with each batch, then continues with live events. After a crash it resumes from the checkpoint and ends with the same totals as a full rebuild.',
            art: `
 log: 0 1 2 | 3 4 5 ...  live ->
          ^ checkpoint 2 (stored WITH the view)
 projector --upsert--> read model + checkpoint
 crash at 2 -> resume at 3 -> same result as rebuild
 lab: "resume == full rebuild: True"
`,
          },
          pros: ['Strict log order per reader.', 'Rebuild any view by resetting the checkpoint.', 'Readers never slow down writers.'],
          cons: ['Views are eventually consistent (lag).', 'One reader per view limits throughput unless partitioned by key.'],
          useCases: ['Read models, search indexes, reports.', 'Publishing integration events to a bus.'],
          avoidWhen: 'The consumer is a side effect like sending email that must not repeat on rebuild; guard it or use a work queue.',
        },
        {
          name: 'Persistent (competing-consumer) subscription',
          plain: 'The server tracks progress for a named group and spreads events over several workers like a queue.',
          how: [
            'Create a subscription group on a stream; the server stores its checkpoint.',
            'Workers connect, receive events, and ack or nack each one.',
            'After `maxRetryCount` failures an event is parked in a separate stream for later replay.',
          ],
          diagram: {
            title: 'Server-side checkpoint, many workers',
            alt: 'The store keeps the checkpoint for group emails and hands events to workers W1, W2 and W3. A failing event is retried and then parked in a parked-messages stream.',
            art: `
 stream --> [group "emails", server checkpoint]
               |        |        |
              W1       W2       W3   ack / nack
 retries > maxRetryCount -> parked stream -> replay later
 order across workers is NOT preserved
`,
          },
          pros: ['Parallel processing with built-in retry and parking.', 'Workers stay stateless.'],
          cons: ['Ordering is lost across workers.', 'Not suited to read models that depend on order.'],
          useCases: ['Sending emails, webhooks, PDF generation from events.'],
          avoidWhen: 'Order matters to the consumer, as it does for most read models.',
        },
      ],
    },
    {
      name: 'Evolving and governing history',
      intro:
        'Events are kept for years and are never edited in place. These strategies keep old events readable, fix mistakes and handle deletion laws without breaking replay.',
      strategies: [
        {
          name: 'Weak schema (tolerant reader)',
          plain: 'Readers ignore fields they do not know and use defaults for fields that are missing.',
          how: [
            'Store events as JSON (or a format with optional fields).',
            'Only add optional fields; never reuse a field name for a new meaning.',
            'Readers default missing fields and skip unknown ones.',
          ],
          diagram: {
            title: 'Additive change, no migration',
            alt: 'A version one event lacks a currency field; the reader defaults it to USD. A newer event has an extra field the reader ignores.',
            art: `
 old: {"amount": 70}               -> currency = "USD"
 new: {"amount": 70, "currency": "EUR", "promo": "X"}
 reader knows amount, currency; ignores "promo"
`,
          },
          pros: ['Most changes need no code beyond a default.', 'Old and new producers can coexist.'],
          cons: ['Does not handle renames or changed meaning.', 'Defaults can hide real data problems.'],
          useCases: ['Adding optional context such as channel or locale to an event.'],
          avoidWhen: 'The meaning of a field changes; that needs an upcaster or a new event type.',
        },
        {
          name: 'Upcasting (event versioning on read)',
          plain: 'Convert old event shapes into the current shape as they are read, so the rest of the code only knows the newest version.',
          how: [
            'Put `type` and `schemaVersion` in every event envelope.',
            'Write a pure function per step: v1 → v2, v2 → v3.',
            'The reader chains them before handlers see the event; disk is untouched.',
            'Test the chain against a corpus of real historical events.',
          ],
          diagram: {
            title: 'Upcaster chain',
            alt: 'A stored version one event with an amount in cents passes through an upcaster that produces a version two event with an amount in units, before reaching the handler. The lab mixes both versions and gets one balance.',
            art: `
 disk: {v1, amt: 1250} --upcast v1->v2--> {v2, amount: 12.5}
 disk: {v2, amount: 40.0} ------------------> handler
 handler only knows v2
 lab: v1, v1, v2, v2 on disk -> balance 40.00
`,
          },
          pros: ['History is never rewritten.', 'Handlers stay simple.'],
          cons: ['Upcasters run on every load and every replay, forever.', 'A throwing upcaster blocks rebuilds.'],
          useCases: ['Renames, unit changes, splitting one field into two.', 'Axon Framework and Marten both document upcasting.'],
          avoidWhen: 'The business meaning changed; publish a new event type instead of hiding it in a version bump.',
        },
        {
          name: 'Compensating (correction) events',
          plain: 'Fix a wrong fact by appending a new fact that cancels or adjusts it.',
          how: [
            'Never edit or delete the wrong event.',
            'Append `DepositCorrected{-20, reason, ticket}`.',
            'Projections apply the correction like any other event.',
          ],
          diagram: {
            title: 'Correct by appending',
            alt: 'A deposit of 120 should have been 100. Instead of editing it, a correction event of minus 20 is appended, and the balance and audit trail both stay correct.',
            art: `
 v10 Deposited 120   (wrong, should be 100)
 v11 DepositCorrected -20  reason="typo", by=ops-7
 balance 100, and the audit shows what happened
`,
          },
          pros: ['Full audit trail of the mistake and the fix.', 'Every downstream view converges without manual edits.'],
          cons: ['Consumers must understand correction events.', 'Some mistakes (leaked PII) cannot be fixed by adding facts.'],
          useCases: ['Finance and accounting adjustments.', 'Fixing bad data written by a bug.'],
          avoidWhen: 'The problem is that data must disappear (legal erasure); use crypto-shredding or stream deletion.',
        },
        {
          name: 'Copy-and-transform migration',
          plain: 'Stream every old event through a converter into a new store, then switch over.',
          how: [
            'Run a transformer that reads the old store and writes converted events to a new one.',
            'Keep tailing the old store until the new one is caught up.',
            'Verify counts and rebuilt views, then cut writers over.',
          ],
          diagram: {
            title: 'Old store to new store',
            alt: 'A transformer reads the old event store, rewrites events into a new model and writes them to a new store. A verifier compares projections built from both before cutover.',
            art: `
 [old store] --read--> transformer --write--> [new store]
      ^  writers until cutover          |
      '-------- tail until caught up ---'
 verify: event counts + rebuilt views match -> cut over
`,
          },
          pros: ['Can fix wrong aggregate boundaries or remove bad data.', 'The old store remains as a rollback.'],
          cons: ['A full migration project with verification.', 'Double storage during the move.'],
          useCases: ['Splitting one aggregate into two.', 'Removing embedded PII from years of events.'],
          avoidWhen: 'An upcaster or a new event type would solve the problem.',
        },
        {
          name: 'Crypto-shredding for erasure',
          plain: 'Encrypt personal fields with a key per person, and delete the key when they ask to be forgotten.',
          how: [
            'Store PII fields encrypted with a per-subject key held in a key service.',
            'Readers decrypt with the key (cached for replays).',
            'On erasure, delete the key; every copy of the ciphertext becomes unreadable.',
          ],
          diagram: {
            title: 'Forget by deleting the key',
            alt: 'An event holds the encrypted email of user 9. The key for user 9 lives in a key service. When the key is deleted, the event, its backups and copies in other systems can no longer be decrypted.',
            art: `
 event: {user: 9, email: ENC(k9, "a@b.com"), amount: 50}
 keys:  k9 -> [key service]
 erase user 9: delete k9
 -> event, backups, topic copies: email unreadable
 amount and history stay intact
`,
          },
          pros: ['History stays immutable.', 'Reaches backups and downstream copies of the ciphertext.'],
          cons: ['Key lookups on every read and replay.', 'Any plaintext copied downstream (search, warehouse) still needs its own erasure.'],
          useCases: ['GDPR-style erasure in fintech, health and HR systems.'],
          avoidWhen: 'You can keep PII out of events entirely and reference a deletable profile store instead.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Snapshot built by old code',
      plain: 'The aggregate logic changed, but loads still start from snapshots computed by the previous version, so state is quietly wrong.',
      symptom: 'Aggregates loaded from a snapshot disagree with the same aggregate rebuilt from zero; bugs "come back" after a fix.',
      detect:
        'Shadow-load a sample of aggregates both ways and alert on any mismatch; tag snapshots with `codeVersion` and chart the share served from old versions.',
      prevent:
        'Key snapshots by `(stream, version, snapshotSchemaVersion)` and bump the version on every change to `apply`; reject mismatched snapshots on load.',
      fix: 'Delete affected snapshots and let them regenerate lazily from events; rebuild any projection that was fed from snapshots.',
      diagram: {
        title: 'Snapshot carries an old rule forward',
        alt: 'Code version 1 wrote a snapshot at version 500. Code version 2 changed a rule, but loading still starts from the version 1 snapshot, so the state differs from a full replay with version 2.',
        art: `
 code v1: fold v0..v499 -> snapshot{codeV:1, state S1}
 deploy code v2 (fee rule changed)
 load: S1 + v500.. -> state X   <- old rule baked in
 full replay with v2      -> state Y   (X != Y)
 fix: snapshot key includes codeV; v1 snapshot ignored
`,
      },
    },
    {
      name: 'Non-deterministic fold',
      plain: 'The code that applies events reads the clock, a random number or another service, so replaying the same events gives a different answer.',
      symptom: 'Rebuilt read models differ from the live ones; temporal queries return values users never saw.',
      detect: 'Rebuild a projection in staging from production events and diff it against live; lint `apply` handlers for clock, RNG and I/O calls.',
      prevent: 'Put every decided value (timestamps, prices, exchange rates) into the event at decision time; keep `apply` pure.',
      fix: 'Append correction events for affected aggregates and change handlers to read the stored value instead of recomputing it.',
    },
    {
      name: 'Blind retry after a version conflict',
      plain: 'On a conflict, the handler re-sends the same events with a new expected version instead of re-checking the rules.',
      symptom: 'Rules are broken despite optimistic concurrency: overdrafts, double-booked seats, stock below zero.',
      detect: 'Invariant checks in a projection (negative balance count); audit retry code paths for "catch conflict → append again".',
      prevent: 'Retry by re-running the whole command: reload, fold, decide, append. Cap retries at a small number and return a conflict to the caller.',
      fix: 'Append compensating events for the broken aggregates and fix the retry helper in the shared command pipeline.',
    },
    {
      name: 'Cross-stream uniqueness race',
      plain: 'Two sign-ups for the same username land in two different streams at once; each stream is consistent, but the rule across streams is broken.',
      symptom: 'Duplicate usernames, emails or coupon redemptions despite a "check first" query on a read model.',
      detect: 'Periodic duplicate scan on the projected unique field; alert when the lookup projection holds more than one id per value.',
      prevent:
        'Enforce the rule in a reservation stream or a unique-constrained table written before the entity stream; never check uniqueness against an eventually consistent view.',
      fix: 'Resolve duplicates through a support flow with compensating events, then add the reservation step.',
    },
    {
      name: 'Personal data baked into immutable history',
      plain: 'Names and emails were stored in plain text inside events, so an erasure request cannot be met without rewriting history.',
      symptom: 'Legal asks for deletion and the only options are a full copy-and-transform or ignoring the request.',
      detect: 'Schema-registry checks that flag PII-tagged fields stored unencrypted; periodic scans of event payloads for email or phone patterns.',
      prevent: 'Keep PII in a separate deletable store referenced by id, or crypto-shred it with per-subject keys from the first event.',
      fix: 'Run a copy-and-transform migration that strips or encrypts the fields, then purge downstream copies (indexes, warehouse, topics).',
    },
    {
      name: 'Compaction or retention erases history',
      plain: 'A log used as the event history is configured to keep only recent data or only the latest record per key, so older events disappear.',
      symptom: 'A projection rebuild finishes "successfully" with missing or nonsensical data; aggregates lose old events.',
      detect:
        'Alert on any event topic or table whose retention is not infinite or whose cleanup policy is compaction; compare earliest available position with position 0.',
      prevent: 'Use a real store for history; on Kafka set `retention.ms=-1`, never `cleanup.policy=compact`, and lock configs with policy-as-code.',
      fix: 'Restore history from backups or the upstream store; if none exist, rebuild from the source of truth and accept the gap.',
    },
    {
      name: 'Oversized events hit store limits',
      plain: 'Teams stuff whole documents or files into events until appends fail on item or message size limits.',
      symptom: 'Appends fail for a few large aggregates only; replays and subscriptions slow down as payloads grow.',
      detect: 'Histogram of event size per type with an alert well below the hard limit (for example 400 KB per item in DynamoDB).',
      prevent: 'Keep events as small facts; store blobs in object storage and put only a reference and checksum in the event.',
      fix: 'Introduce a new event type carrying the reference, upcast old large events on read, and archive the bulky payloads.',
    },
  ],
  matrix: {
    caption: 'Event-store strategies compared (relative, for typical OLTP-style event sourcing).',
    rows: [
      {
        strategy: 'Append-only log + global position',
        latency: 'Low (one leader, group commit)',
        consistency: 'Total order',
        complexity: 'Low to use, buy it',
        cost: 'One leader caps writes',
        bestFor: 'Event sourcing as the core',
      },
      {
        strategy: 'Relational table',
        latency: 'Low',
        consistency: 'Per-stream strict; global needs gap care',
        complexity: 'Medium',
        cost: 'Existing DB',
        bestFor: 'Teams already on Postgres',
      },
      {
        strategy: 'Partitioned key-value',
        latency: 'Low, scales out',
        consistency: 'Per stream only',
        complexity: 'Medium',
        cost: 'Pay per request',
        bestFor: 'Serverless, very high volume',
      },
      {
        strategy: 'Kafka as the log',
        latency: 'Low append, slow per-entity read',
        consistency: 'Per partition, single writer',
        complexity: 'High',
        cost: 'Cluster + state stores',
        bestFor: 'Stream-processing apps',
      },
      {
        strategy: 'Optimistic concurrency',
        latency: 'No locks; retries on conflict',
        consistency: 'Per-stream serialisable',
        complexity: 'Low',
        cost: 'Retries on hot streams',
        bestFor: 'Most aggregates',
      },
      {
        strategy: 'Single writer per stream',
        latency: 'Lowest per command (in memory)',
        consistency: 'Serialised by ownership',
        complexity: 'High (routing, failover)',
        cost: 'Actor or partition runtime',
        bestFor: 'Hot aggregates',
      },
      {
        strategy: 'Full replay',
        latency: 'Grows with stream length',
        consistency: 'Exact',
        complexity: 'Lowest',
        cost: 'CPU and I/O per load',
        bestFor: 'Short streams',
      },
      {
        strategy: 'Snapshots',
        latency: 'Capped at ~N events',
        consistency: 'Exact if versioned correctly',
        complexity: 'Medium',
        cost: 'Snapshot storage',
        bestFor: 'Long-lived aggregates',
      },
      {
        strategy: 'Catch-up subscription',
        latency: 'Lag of ms to s',
        consistency: 'Eventual, ordered',
        complexity: 'Medium',
        cost: 'One reader per view',
        bestFor: 'Read models',
      },
      {
        strategy: 'Persistent subscription',
        latency: 'Lag of ms to s',
        consistency: 'Eventual, unordered',
        complexity: 'Low for consumers',
        cost: 'Server-side state',
        bestFor: 'Side-effect workers',
      },
      {
        strategy: 'Upcasting',
        latency: 'Small cost on every read',
        consistency: 'Same facts, new shape',
        complexity: 'Medium',
        cost: 'Code kept forever',
        bestFor: 'Structural schema changes',
      },
      {
        strategy: 'Crypto-shredding',
        latency: 'Key lookup per read',
        consistency: 'History intact, PII gone',
        complexity: 'High',
        cost: 'Key service',
        bestFor: 'Erasure laws',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'The append path with an expected-version check is a **CP** choice: only the current leader (or the partition owner) can accept writes for a stream, so during a network partition the minority side refuses appends instead of accepting conflicting histories.',
      'Reads of a stream from followers and every projection built by subscriptions are **AP-leaning**: they stay available but may lag, so a user can briefly read an older state. Return the append’s version or position so callers can wait for a view to catch up.',
      '**PACELC:** even without partitions, a quorum-acknowledged append trades latency for durability and consistency (one replication round trip). Acknowledging after a local write only is faster but can lose the newest events on failover.',
      'Multi-region active-active on the **same** stream breaks expected-version semantics. The usual approach is one home region per stream (for example by tenant) with asynchronous copies elsewhere for reads and disaster recovery.',
    ],
  },
  tools: [
    {
      name: 'KurrentDB (formerly EventStoreDB)',
      type: 'Commercial',
      pickWhen:
        'Event sourcing is the core architecture and you want native streams, expected-version appends, a global `$all` log, subscriptions that start from any position, and server-side persistent subscriptions.',
      avoidWhen: 'You only need a few event-sourced aggregates inside an existing SQL database.',
    },
    {
      name: 'Marten (PostgreSQL, .NET)',
      type: 'Library',
      pickWhen: '.NET teams on Postgres who want an event store, projections and a projection daemon without new infrastructure.',
      avoidWhen: 'You are not on .NET, or volume needs a horizontally partitioned store.',
    },
    {
      name: 'Axon Framework',
      type: 'Open source',
      pickWhen: 'Java/Spring teams building CQRS and event sourcing with aggregates, upcasters and tracking processors.',
      avoidWhen: 'You want a language-neutral store or only need an outbox.',
    },
    {
      name: 'Apache Pekko Persistence',
      type: 'Open source',
      pickWhen:
        'You use the actor model and want one persistent actor per aggregate; with Cluster Sharding there is one active entity per persistence id (a single writer), with pluggable journals.',
      avoidWhen: 'Your team is not already invested in actors.',
    },
    {
      name: 'Amazon DynamoDB',
      type: 'Managed cloud',
      pickWhen: 'Serverless event sourcing with stream id as partition key, version as sort key and conditional puts.',
      avoidWhen: 'You need a global order across streams or events larger than the item limit.',
    },
    {
      name: 'PostgreSQL (hand-rolled table)',
      type: 'Open source',
      pickWhen: 'A few bounded contexts, moderate volume, and a team that will write and test gap-safe subscription code.',
      avoidWhen: 'You cannot invest in concurrency tests for the global-position reader.',
    },
    {
      name: 'Apache Kafka',
      type: 'Open source',
      pickWhen: 'Distributing events from the store to many consumers, or single-writer stream processing.',
      avoidWhen: 'It would be the only copy of history with several writers per aggregate.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Netflix engineers presented at QCon how the **Downloads** feature was launched on a **Cassandra-backed event sourcing** architecture, describing their event store implementation, what they learned along the way and what they would do differently.',
      source: {
        title: 'InfoQ (QCon talk): Scaling Event Sourcing for Netflix Downloads',
        url: 'https://www.infoq.com/presentations/netflix-scale-event-sourcing/',
      },
    },
    {
      company: 'LMAX',
      what: 'The exchange’s **Business Logic Processor** runs in memory on a single thread and uses event sourcing: its state is derivable from the durable input event stream, it takes **snapshots every night** to restart fast, and replicas process the same events for failover.',
      source: { title: 'Martin Fowler: The LMAX Architecture', url: 'https://martinfowler.com/articles/lmax.html' },
    },
  ],
  lab: {
    title: 'An event store in 120 lines: versions, retries, snapshots, upcasts, checkpoints',
    goal: 'Build a tiny in-memory event store and watch five behaviours with numbers: a lost update without a version check, a deduplicated retry, the load cost of long streams with and without snapshots, upcasting old events, and resuming a projection from a checkpoint. A simulation with made-up data, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'event_store_lab.py',
      code: `# Event store behaviours in one file (a simulation with made-up data, not a benchmark).
import random

class WrongExpectedVersion(Exception):
    pass

class EventStore:
    def __init__(self):
        self.log = []        # the global log: position = index
        self.streams = {}    # stream id -> list of global positions
        self.seen_ids = set()
        self.reads = 0

    def version(self, sid):
        return len(self.streams.get(sid, [])) - 1   # -1 means "no stream yet"

    def append(self, sid, expected, events):
        if expected is not None and self.version(sid) != expected:
            raise WrongExpectedVersion("%s is at %d, caller expected %d" % (sid, self.version(sid), expected))
        fresh = [e for e in events if e["id"] not in self.seen_ids]
        for e in fresh:
            self.seen_ids.add(e["id"])
            self.log.append(dict(e, stream=sid))
            self.streams.setdefault(sid, []).append(len(self.log) - 1)
        return self.version(sid), len(fresh)

    def read(self, sid, from_version=0):
        for p in self.streams.get(sid, [])[from_version:]:
            self.reads += 1
            yield self.log[p]

def upcast(e):
    if e.get("v", 1) == 1:   # v1 stored cents in "amt"; v2 uses "amount" in whole units
        e = dict(e, amount=e["amt"] / 100.0, v=2)
    return e

def apply(state, e):
    e = upcast(e)
    if e["type"] == "Deposited":
        return state + e["amount"]
    if e["type"] == "Withdrawn":
        return state - e["amount"]
    return state

def load(store, sid):
    bal, ver = 0.0, -1
    for e in store.read(sid):
        bal, ver = apply(bal, e), ver + 1
    return bal, ver

ids = iter(range(1, 10 ** 9))
def ev(kind, amount, v=2):
    if v == 1:
        return {"id": next(ids), "type": kind, "amt": int(amount * 100), "v": 1}
    return {"id": next(ids), "type": kind, "amount": amount, "v": 2}

print("1) Two clerks withdraw 70 from a balance of 100 at the same time")
s = EventStore()
s.append("acc-1", -1, [ev("Deposited", 100)])
bal_a, ver_a = load(s, "acc-1")
bal_b, ver_b = load(s, "acc-1")
s.append("acc-1", None, [ev("Withdrawn", 70)])
s.append("acc-1", None, [ev("Withdrawn", 70)])
print("no version check : balance %.0f  (both passed the 'enough money' check)" % load(s, "acc-1")[0])
s = EventStore()
s.append("acc-1", -1, [ev("Deposited", 100)])
bal_a, ver_a = load(s, "acc-1")
bal_b, ver_b = load(s, "acc-1")
s.append("acc-1", ver_a, [ev("Withdrawn", 70)])
try:
    s.append("acc-1", ver_b, [ev("Withdrawn", 70)])
except WrongExpectedVersion as x:
    print("expected version : clerk B rejected: " + str(x))
    bal_b, ver_b = load(s, "acc-1")
    print("clerk B reloads, sees balance %.0f, re-decides: %s" % (bal_b, "withdraw" if bal_b >= 70 else "refuse (insufficient funds)"))
print("final balance    : %.0f" % load(s, "acc-1")[0])

print()
print("2) Retry after a timeout reuses the same event id")
e1 = ev("Deposited", 25)
print("first append  -> version %d, written %d" % s.append("acc-1", 1, [e1]))
print("retry append  -> version %d, written %d (dedup by event id)" % s.append("acc-1", None, [e1]))

print()
print("3) Load cost for one long stream (10,037 events), 2,000 loads at random versions")
rnd = random.Random(7)
big = EventStore()
for i in range(10037):
    big.append("acc-9", None, [ev("Deposited" if rnd.random() < 0.6 else "Withdrawn", rnd.randint(1, 50))])
targets = [rnd.randrange(10037) for _ in range(2000)]
print("full replay        : avg %5.0f events per load, worst %5d" % (sum(t + 1 for t in targets) / 2000.0, max(targets) + 1))
for every in (1000, 100):
    reads = [(t + 1) % every for t in targets]
    print("snapshot every %4d: avg %5.0f events per load, worst %5d" % (every, sum(reads) / 2000.0, max(reads)))
full_bal, full_ver = load(big, "acc-9")
snap_v = (full_ver + 1) // 100 * 100 - 1
snap_bal = 0.0
for v, e in enumerate(big.read("acc-9")):
    if v > snap_v:
        break
    snap_bal = apply(snap_bal, e)
big.reads = 0
b = snap_bal
for e in big.read("acc-9", snap_v + 1):
    b = apply(b, e)
print("head state: full replay %.0f == snapshot(v%d) + %d tail events %.0f" % (full_bal, snap_v, big.reads, b))

print()
print("4) Schema evolution: old v1 events (cents) and new v2 events (units)")
mix = EventStore()
mix.append("acc-7", -1, [ev("Deposited", 12.5, v=1), ev("Withdrawn", 2.5, v=1)])
mix.append("acc-7", 1, [ev("Deposited", 40.0), ev("Withdrawn", 10.0)])
print("raw types on disk : " + ", ".join("v%d" % e["v"] for e in mix.read("acc-7")))
print("balance via upcast: %.2f" % load(mix, "acc-7")[0])

print()
print("5) Temporal query and a projection with a checkpoint")
hist = [0.0]
for e in mix.read("acc-7"):
    hist.append(apply(hist[-1], e))
print("acc-7 balance after each event: " + " -> ".join("%.2f" % h for h in hist))
mix.append("acc-8", -1, [ev("Deposited", 5.0), ev("Deposited", 7.5)])

def project(log, totals, checkpoint, stop=None):
    for pos, e in enumerate(log):
        if pos <= checkpoint:
            continue
        if stop is not None and pos > stop:
            break
        e = upcast(e)
        totals[e["type"]] = totals.get(e["type"], 0) + e["amount"]
        checkpoint = pos
    return totals, checkpoint

t1, cp = project(mix.log, {}, -1, stop=2)
print("projector crashes after position %d, checkpoint saved with the view" % cp)
t1, cp = project(mix.log, t1, cp)
t2, cp2 = project(mix.log, {}, -1)
print("resumed  : " + ", ".join("%s=%.2f" % (k, t1[k]) for k in sorted(t1)) + " (checkpoint %d)" % cp)
print("rebuilt  : " + ", ".join("%s=%.2f" % (k, t2[k]) for k in sorted(t2)) + " (checkpoint %d)" % cp2)
print("resume == full rebuild: %s" % (t1 == t2))
print("done")`,
    },
    run: 'python3 event_store_lab.py',
    expect: [
      'no version check : balance -40',
      'clerk B reloads, sees balance 30, re-decides: refuse (insufficient funds)',
      'retry append  -> version 2, written 0 (dedup by event id)',
      'full replay        : avg  5073 events per load, worst 10034',
      'snapshot every  100: avg    51 events per load, worst    99',
      'balance via upcast: 40.00',
      'resume == full rebuild: True',
      'done',
    ],
    sample: `1) Two clerks withdraw 70 from a balance of 100 at the same time
no version check : balance -40  (both passed the 'enough money' check)
expected version : clerk B rejected: acc-1 is at 1, caller expected 0
clerk B reloads, sees balance 30, re-decides: refuse (insufficient funds)
final balance    : 30
2) Retry after a timeout reuses the same event id
first append  -> version 2, written 1
retry append  -> version 2, written 0 (dedup by event id)
3) Load cost for one long stream (10,037 events), 2,000 loads at random versions
full replay        : avg  5073 events per load, worst 10034
snapshot every 1000: avg   504 events per load, worst   999
snapshot every  100: avg    51 events per load, worst    99
head state: full replay 55781 == snapshot(v9999) + 37 tail events 55781
4) Schema evolution: old v1 events (cents) and new v2 events (units)
raw types on disk : v1, v1, v2, v2
balance via upcast: 40.00
5) Temporal query and a projection with a checkpoint
acc-7 balance after each event: 0.00 -> 12.50 -> 10.00 -> 50.00 -> 40.00
projector crashes after position 2, checkpoint saved with the view
resumed  : Deposited=65.00, Withdrawn=12.50 (checkpoint 5)
rebuilt  : Deposited=65.00, Withdrawn=12.50 (checkpoint 5)
resume == full rebuild: True
done`,
    observe: [
      'Without an expected-version check both clerks pass the "enough money" test and the balance ends at **-40**. With it, clerk B is rejected, reloads, sees 30 and refuses: the retry re-runs the **decision**, not the write.',
      'A retried append with the same event id writes **0** new events, so timeouts can be retried safely.',
      'Average events read per load drop from about **5,073** (full replay) to **504** (snapshot every 1,000) and **51** (every 100). The worst case is capped at N-1.',
      'The snapshot plus 37 tail events gives exactly the same head state as the full replay, which is the property to test whenever snapshot code changes.',
      'Old v1 events are never rewritten; the upcaster converts cents to units on read and the balance is the same **40.00** either way.',
      'Resuming the projection from its checkpoint after a "crash" ends with the same totals as rebuilding from position 0.',
    ],
    tryNext: [
      'Remove the `ver_b` reload in section 1 and make clerk B append again with the new version but the old decision: watch the balance go negative again (the blind-retry failure).',
      'Change the snapshot intervals to `(5000, 10)` and see how average and worst-case reads move.',
      'Add a v3 event that renames `amount` to `value` and extend `upcast` into a chain.',
      'In `project`, forget to skip positions `<= checkpoint` and see the resumed totals double-count.',
    ],
    realTool: {
      title: 'Optional: the version check as a Postgres unique constraint',
      prereqs: ['Docker.', 'About 200 MB for the postgres:16 image.'],
      files: [
        {
          name: 'es.sql',
          lang: 'sql',
          code: `CREATE TABLE events (
  position  bigserial PRIMARY KEY,
  stream_id text  NOT NULL,
  version   int   NOT NULL,
  event_id  uuid  NOT NULL UNIQUE,
  type      text  NOT NULL,
  data      jsonb NOT NULL,
  UNIQUE (stream_id, version)
);
INSERT INTO events (stream_id, version, event_id, type, data)
VALUES ('acc-1', 0, '00000000-0000-0000-0000-000000000001', 'Deposited', '{"amount": 100}');
-- writer A and writer B both read version 0 and append version 1
INSERT INTO events (stream_id, version, event_id, type, data)
VALUES ('acc-1', 1, '00000000-0000-0000-0000-000000000002', 'Withdrawn', '{"amount": 70}');
INSERT INTO events (stream_id, version, event_id, type, data)
VALUES ('acc-1', 1, '00000000-0000-0000-0000-000000000003', 'Withdrawn', '{"amount": 70}');
-- retry of writer A after a timeout: same event id, nothing new is written
INSERT INTO events (stream_id, version, event_id, type, data)
VALUES ('acc-1', 1, '00000000-0000-0000-0000-000000000002', 'Withdrawn', '{"amount": 70}')
ON CONFLICT (event_id) DO NOTHING;
SELECT position, stream_id, version, type, data FROM events ORDER BY position;`,
        },
      ],
      run: [
        'docker run -d --name es-pg -e POSTGRES_PASSWORD=pw postgres:16',
        'docker exec es-pg pg_isready -U postgres   (repeat until it reports "accepting connections")',
        'docker exec -i es-pg psql -U postgres < es.sql',
        'docker rm -f es-pg',
      ],
      expected: [
        'The second version-1 insert fails with `duplicate key value violates unique constraint "events_stream_id_version_key"`: that is the expected-version conflict.',
        'The retry with the same event id prints `INSERT 0 0`.',
        'The final SELECT shows two rows: version 0 Deposited and version 1 Withdrawn.',
      ],
    },
  },
  math: {
    question:
      'An order platform is moving to event sourcing. It handles 1,200 commands/s on average, each appending 1.5 events of about 600 bytes. Size a year of storage, choose a snapshot interval for a 20 ms load budget, and check a flash-sale product stream that will receive 600 commands/s.',
    assumptions: [
      'Average, not peak, rate is used for storage; history is kept forever with 3 replicas (assumption).',
      'Reading and folding one event costs about 0.02 ms including deserialisation (approximation; measure yours).',
      'Snapshot so the worst-case tail uses at most half the load budget, leaving room for I/O variance (a design choice).',
      'One stream’s appends are serialised and take about 4 ms each with quorum replication (typical approximation).',
      'Run a hot stream at no more than 70% of its ceiling.',
    ],
    steps: [
      { say: 'Events per second (1,200 commands x 1.5)', expr: '1200 * 1.5', value: 1800, unit: 'events/s' },
      { say: 'Raw bytes per day at 600 bytes per event', expr: 's1 * 600 * 86400 / 1e9', value: 93.312, unit: 'GB/day' },
      { say: 'Stored per year with 3 replicas', expr: 's2 * 365 * 3 / 1000', value: 102.18, unit: 'TB/year' },
      { say: 'Most events one load can fold in 20 ms', expr: '20 / 0.02', value: 1000, unit: 'events' },
      { say: 'Snapshot interval: half of that', expr: 's4 / 2', value: 500, unit: 'events' },
      { say: 'Snapshot writes this causes across the platform', expr: 's1 / s5', value: 3.6, unit: 'snapshots/s' },
      { say: 'Ceiling of one serialised stream (1 / 4 ms)', expr: '1 / 0.004', value: 250, unit: 'appends/s' },
      { say: 'Streams needed for 600 commands/s at 70% of the ceiling', expr: '600 / (s7 * 0.7)', value: 3.43, unit: 'streams' },
    ],
    answer:
      'About **93 GB/day** of raw events, roughly **102 TB/year** with 3 replicas, so plan tiered storage early. Snapshot every **500 events** (only ~3.6 snapshot writes/s). A single flash-sale stream tops out near 250 appends/s, so split that product’s stock into **4 bucket streams** (round 3.43 up) or route its commands to a single in-memory writer.',
    sanity:
      'Most order streams are short and never reach 500 events, so snapshots matter only for long-lived aggregates. 600 commands/s on one stream is 2.4x its ceiling, which matches the rule of thumb that one serialised stream handles a few hundred writes per second.',
  },
  practice: [
    {
      q: 'Two requests withdraw from the same account at the same moment. Each loads the stream at version 41. What stops an overdraft?',
      options: [
        'Check the balance in the read model first',
        'Append with expected version 41 and re-run the decision on conflict',
        'Use a bigger database instance',
        'Cache the balance in Redis',
      ],
      answer: 1,
      why: 'Only the store’s atomic version check sees both writers. The read model lags, and a cache adds another stale copy.',
    },
    {
      q: 'A yearly ledger stream now holds 50,000 events and loads slowly. The business closes its books every month. Best first fix?',
      options: [
        'Add read replicas',
        'Turn on Kafka log compaction',
        'Close the books: one stream per month that opens with the carried balance',
        'Raise the request timeout',
      ],
      answer: 2,
      why: 'Period streams stay short with no cache to go stale, and they match the domain. Compaction would delete history.',
    },
    {
      q: 'Email addresses must be unique across all users. Users are event-sourced, one stream each. What do you do?',
      options: [
        'Append to a reservation stream `email-<value>` expecting no stream, before creating the user',
        'Query the users read model before appending',
        'Retry on version conflict',
        'Snapshot every user',
      ],
      answer: 0,
      why: 'A per-value reservation stream reuses the atomic version check for a set-wide rule. A read-model check races.',
    },
    {
      q: 'Welcome emails are sent from `UserRegistered` events. You need several parallel workers with retries and a place for failures. Which reader?',
      options: [
        'A catch-up subscription per worker',
        'Full replay on every deploy',
        'Snapshots of the user stream',
        'A persistent subscription group with ack, retry and parking',
      ],
      answer: 3,
      why: 'Persistent subscriptions spread events across workers and park poison events; order does not matter for emails.',
    },
    {
      q: 'Old events store `amt` in cents; new code expects `amount` in units. History must not be edited. What is the standard fix?',
      options: ['An upcaster v1 → v2 applied on read', 'Rewrite the old rows in place', 'A new aggregate type', 'Drop old events'],
      answer: 0,
      why: 'Upcasting changes the shape on read and keeps the stored facts intact.',
    },
  ],
  rapidFire: [
    {
      q: 'Event store vs event sourcing vs transactional outbox?',
      a: 'Event sourcing makes events the source of truth for state. An event store is the database that serves it (append, read stream, subscribe). An outbox only publishes events reliably next to a normal CRUD table; state still lives in the table.',
    },
    {
      q: 'Why is the aggregate the consistency boundary?',
      a: 'The version check covers exactly one stream. Rules inside one aggregate are enforced atomically; rules across aggregates need a saga, a reservation stream or a redesign.',
    },
    {
      q: 'Snapshot vs projection?',
      a: 'A snapshot speeds up loading one aggregate on the write side and can be deleted any time. A projection is a query-shaped read model built from many events for readers.',
    },
    {
      q: 'How do you delete data if events are immutable?',
      a: 'Keep PII out of events, or crypto-shred it with per-subject keys; some stores also support deleting or truncating whole streams followed by a background scavenge.',
    },
    {
      q: 'Can Kafka be your event store?',
      a: 'Only with care: there is no per-key conditional append, per-entity reads need a scan or state store, and retention or compaction can delete history. Most teams keep a store for truth and use Kafka to distribute.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design an event-sourced wallet: top-ups, payments, refunds, a balance screen and a full audit trail.',
      level: 'SDE-2',
      clarify: [
        'Peak payments per second, and how many per single wallet (contention)?',
        'Can the balance screen lag by a second, or must it reflect the user’s own payment instantly?',
        'Retention and audit needs; any erasure requirement on personal data?',
      ],
      estimate: [
        'Assume 2,000 payments/s platform-wide, at most a few per second per wallet: optimistic concurrency is fine.',
        'Around 2 events per payment at ~500 bytes: about 170 GB/day raw (2,000 x 2 x 500 x 86,400).',
      ],
      design: [
        'One stream per wallet: `Opened`, `ToppedUp`, `PaymentAuthorised`, `Refunded`, with an amount and a decided timestamp in each event.',
        'Command handler: load (snapshot every 500 events), check balance, append with expected version and client-generated event ids; retry by re-deciding, at most 3 times.',
        'Catch-up projector writes `wallet_balance` and a transactions list, storing its checkpoint in the same transaction; the API returns the new version so the screen can wait for it.',
        'Personal data lives in a separate profile store; events reference `userId` only.',
      ],
      failures: [
        'Leader failover mid-append: retry with the same event ids; the store dedupes.',
        'Projector lag after a spike: show the balance from the aggregate for the user’s own wallet when the view is behind the returned version.',
      ],
      tradeoffs: [
        'Event sourcing gives audit and replay for free but adds eventual consistency on the read side.',
        'Snapshots cut load cost but must be versioned with the fold code.',
      ],
      signal: 'Keeps the aggregate small, retries by re-deciding, puts decided values in events and gives the UI a read-your-writes path.',
    },
    {
      prompt:
        'Your single-leader event store is near its write ceiling, and EU tenants now need their data kept in the EU. Redesign it without losing per-stream concurrency or the ability to rebuild projections.',
      level: 'SDE-3',
      clarify: [
        'Current and 2-year append rate; share of traffic per region and per tenant.',
        'Which projections need a total order across streams, and which only per stream or per tenant?',
        'Recovery objectives for a regional outage; can a tenant be read-only during failover?',
      ],
      estimate: [
        'If one leader handles ~20k appends/s and growth needs 60k, plan at least 4 partitions per region with headroom (assumptions to benchmark).',
        'Rebuild budget: 30B events at 20k events/s per partition across 16 partitions is about 26 hours; seed rebuilds from verified view snapshots.',
      ],
      design: [
        'Partition by tenant (or stream id hash) into several independent logs; each stream has exactly one owning partition and home region, so the expected-version check stays local.',
        'A small, strongly consistent directory maps tenant to region and partition; routers cache it with a version and partitions reject stale routes.',
        'Each partition has its own global position; projections checkpoint a vector of per-partition positions and must not assume a total order across partitions.',
        'EU tenants live only on EU partitions; cross-region copies hold only anonymised or aggregated events, or none.',
      ],
      failures: [
        'Tenant moving between partitions: freeze its writes briefly, copy, flip the directory entry, then let partitions reject old routes.',
        'A projection that silently assumed global order: detect with a cross-partition reorder test before migration.',
      ],
      tradeoffs: [
        'Per-partition order instead of one total order; acceptable because invariants are per stream.',
        'Home-region pinning keeps concurrency simple but means a regional outage makes those tenants read-only until failover.',
      ],
      diagram: {
        title: 'Partitioned, region-pinned event store',
        alt: 'A router uses a tenant directory to send commands to the home partition. EU tenants go to EU partitions and US tenants to US partitions. Projectors checkpoint one position per partition.',
        art: `
 cmd(tenant) -> router --directory: tenant -> region/part
        |                         |
        v EU                      v US
  [EU-P1][EU-P2]            [US-P1][US-P2][US-P3]
     per-stream OCC local, own global position each
        \\_________________________/
   projectors checkpoint {EU-P1:812, EU-P2:90, US-P1:..}
`,
      },
      signal: 'Separates what needs strict order (one stream) from what does not, makes residency a routing rule, and plans rebuild time with arithmetic.',
    },
  ],
  sources: [
    { title: 'Martin Fowler: Event Sourcing', url: 'https://martinfowler.com/eaaDev/EventSourcing.html' },
    { title: 'Azure Architecture Center: Event Sourcing pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing' },
    {
      title: 'KurrentDB .NET client: appending events (stream states, optimistic concurrency)',
      url: 'https://docs.kurrent.io/clients/dotnet/v1.0/appending-events.html',
    },
    { title: 'KurrentDB .NET client: subscribing to a stream or $all from a position', url: 'https://docs.kurrent.io/clients/dotnet/v1.0/subscriptions.html' },
    {
      title: 'KurrentDB: persistent subscriptions (retries and parked messages)',
      url: 'https://docs.kurrent.io/server/latest/features/persistent-subscriptions.html',
    },
    { title: 'KurrentDB repository (formerly EventStoreDB)', url: 'https://github.com/kurrent-io/KurrentDB' },
    { title: 'Axon Framework: event versioning and upcasting', url: 'https://docs.axoniq.io/axon-framework-reference/4.10/events/event-versioning/' },
    { title: 'Marten: events versioning and upcasting', url: 'https://martendb.io/events/versioning.html' },
    { title: 'Apache Pekko: Event Sourcing (EventSourcedBehavior)', url: 'https://pekko.apache.org/docs/pekko/current/typed/persistence.html' },
    {
      title: 'Amazon DynamoDB: service, account and table quotas (400 KB items, 100-item transactions)',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html',
    },
    { title: 'Apache Kafka design: log compaction', url: 'https://kafka.apache.org/41/design/design/' },
    { title: 'Martin Fowler: The LMAX Architecture', url: 'https://martinfowler.com/articles/lmax.html' },
    {
      title: 'InfoQ (QCon talk): Scaling Event Sourcing for Netflix Downloads',
      url: 'https://www.infoq.com/presentations/netflix-scale-event-sourcing/',
    },
  ],
};

export default c;
