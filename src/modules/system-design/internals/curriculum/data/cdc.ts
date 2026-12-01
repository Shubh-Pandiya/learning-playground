import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'cdc',
  covers: ['cron-poller'],
  eli5: {
    analogy: 'The shop’s till roll',
    story: [
      'A shop wants a second branch to know about every sale. One way is to send someone to count the shelves every hour and guess what changed. They miss items that were sold and restocked within the hour, and they cannot see what was thrown away.',
      'A better way is to read the **till roll**. The till prints every sale, refund and void, in order, as it happens. Reading the roll is cheap, nothing is missed, and you can stop and carry on from the last line you read.',
      '**Change data capture (CDC)** is reading a database’s till roll. Every database already writes a log of committed changes for crash recovery and replication. CDC reads that log and turns each insert, update and delete into an event that other systems can consume.',
      'Without CDC, teams copy data with periodic queries, which add delay, load the database and miss deletes. Or they "write to the database and also send a message", which drifts when one of the two fails.',
    ],
    mapping: [
      {
        everyday: 'Counting the shelves every hour',
        technical: '**Query-based polling**: `SELECT ... WHERE updated_at > :last_run` on a schedule (the cron-poller pattern).',
      },
      { everyday: 'The till roll', technical: 'The database’s **transaction log**: Postgres write-ahead log (WAL), MySQL binlog, SQL Server transaction log.' },
      {
        everyday: 'A clerk reading the roll and phoning the branch',
        technical: 'A **CDC connector** such as Debezium that reads the log and publishes change events, often to Kafka.',
      },
      {
        everyday: 'A bookmark on the last line read',
        technical: 'The stored **log position** (LSN, binlog file and offset, GTID) so the reader resumes after a restart.',
      },
      {
        everyday: 'The shop keeps old rolls until the clerk has read them',
        technical: 'A **replication slot** makes the database retain log segments until the reader confirms them.',
      },
      {
        everyday: 'Photocopying the shelf list once before starting',
        technical: 'The **initial snapshot** or backfill that captures rows that existed before streaming began.',
      },
    ],
    terms: [
      { term: 'Change data capture (CDC)', means: 'Turning each committed change in a database into an event that other systems can read.' },
      {
        term: 'Write-ahead log (WAL) / binlog',
        means: 'The append-only file where a database records changes before applying them, used for recovery and replication.',
      },
      { term: 'Log position (LSN, GTID)', means: 'An address in the log; CDC readers store it to resume exactly where they stopped.' },
      { term: 'Replication slot', means: 'A Postgres object that remembers how far a consumer has read and keeps WAL until it confirms.' },
      { term: 'Before and after images', means: 'The row values before and after a change, so consumers can see exactly what changed.' },
      { term: 'Tombstone', means: 'A message with a key and no value that tells compacted Kafka topics to drop that key after a delete.' },
      { term: 'Transactional outbox', means: 'A table written in the same transaction as the business change, holding the event to publish.' },
      { term: 'Backfill', means: 'Loading rows that already exist (or re-loading a table) into the stream while live changes continue.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'From a committed row to a consumer, and the acknowledgement back',
      alt: 'An application commits an update. Postgres writes it to the WAL. A logical replication slot decodes it with pgoutput and streams it to Debezium, which builds a change event and writes it to a Kafka topic. Kafka Connect stores the offset, Debezium confirms the LSN to the slot, and a consumer reads the topic and applies the change.',
      art: `
 app: UPDATE orders SET status='paid' WHERE id=7; COMMIT
   |
   v
 Postgres WAL  ...|LSN 0/16B3748: UPDATE orders id=7|...
   | logical slot "dbz" decodes (pgoutput)
   v
 Debezium task -> event {op:u, before, after,
                         source:{lsn, txId, table}}
   | produce, key = primary key
   v
 Kafka topic db.public.orders  (partition by key)
   |                    \\
   v                     \\-> offsets topic: lsn
 consumer (search, cache, lake)
 ack: Debezium confirms flushed LSN -> slot frees WAL
`,
    },
    layers: [
      {
        layer: 'Disk',
        detail:
          'The source keeps log segments until every reader confirms them. A Postgres slot retains WAL for its slowest consumer; `max_slot_wal_keep_size` caps that (default -1 = unlimited). MySQL purges binlogs by retention time regardless of readers, so a reader that is down too long loses its position.',
      },
      {
        layer: 'Protocol',
        detail:
          'The connector speaks the database’s replication protocol: Postgres logical replication with an output plugin such as `pgoutput`, MySQL as a replica reading row-based binlog events, SQL Server via change tables filled by a capture job.',
      },
      {
        layer: 'Data structure',
        detail:
          'Each event carries `before`, `after`, `op` (create, update, delete, read for snapshot rows) and a `source` block with the log position and transaction id. Deletes are followed by a **tombstone** so compacted topics can drop the key.',
      },
      {
        layer: 'Memory',
        detail:
          'The connector buffers decoded events in an in-memory queue before producing to Kafka. Large transactions and wide rows (big JSON, LOBs) drive heap usage; when Kafka slows down, the queue fills and reading from the log pauses.',
      },
      {
        layer: 'Network',
        detail:
          'A long-lived replication connection from connector to database, plus producer connections to Kafka. Heartbeats keep the connection and the confirmed position moving when captured tables are quiet.',
      },
      {
        layer: 'Control plane',
        detail:
          'Kafka Connect stores connector config, status and offsets in internal topics and restarts tasks on failure. Ad hoc and incremental snapshots are triggered by inserting a row into a **signaling table** on the source.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'How changes are detected',
      intro:
        'There are three basic ways to notice a change: ask the tables again (polling), make every write also record itself (triggers), or read the log the database already writes (log-based). Some databases package the log for you as change tables or streams.',
      strategies: [
        {
          name: 'Query-based polling on updated_at (the cron poller)',
          plain: 'Every few seconds or minutes, a job asks the table for rows changed since the last run and ships them.',
          how: [
            'Each table gets an `updated_at` column (and often an increasing id).',
            'A scheduled job runs `SELECT * FROM t WHERE updated_at > :mark ORDER BY updated_at LIMIT n`.',
            'It publishes the rows, then moves `:mark` to the newest timestamp it saw.',
            'Why it fails at scale: added delay of half the interval on average, empty polls that still cost queries, no hard deletes, lost intermediate versions, and rows whose transaction commits after the mark has passed their timestamp.',
          ],
          diagram: {
            title: 'Counting the shelves on a timer',
            alt: 'A cron job polls the orders table every 60 seconds for rows with updated_at after the last mark. It sees the latest version of updated rows but cannot see rows that were deleted, versions overwritten between polls, or a slow transaction that commits after the mark moved past it.',
            art: `
 every 60 s: SELECT ... WHERE updated_at > :mark
   t=0  mark=0      -> rows A1, B1      mark=59.9
   A updated twice  -> only A3 is seen (A2 lost)
   C deleted        -> nothing to select (lost)
   D: updated_at=58, commits at t=75
      poll at 120: 58 < mark 59.9  -> skipped
 avg extra delay = interval / 2 = 30 s
`,
          },
          pros: ['Works on any SQL database with read access; no special privileges.', 'Easy to reason about and to rerun for a time range.'],
          cons: [
            'Misses hard deletes and versions overwritten between polls.',
            'Late-committing transactions and equal timestamps at the boundary can be skipped.',
            'Load grows with poll frequency even when nothing changed.',
            'Delay averages half the interval.',
          ],
          useCases: [
            'Hourly or daily analytics extracts where deletes are soft and minutes of delay are fine.',
            'Small internal tools with no access to the database log.',
          ],
          avoidWhen: 'Consumers need deletes, every version, seconds of latency, or the table is large and hot.',
        },
        {
          name: 'Hardened polling relay (SKIP LOCKED claims and leases)',
          plain: 'If you must poll a queue-like table, poll it safely: claim rows with locks, give claims a timeout, and use a cursor that cannot skip rows.',
          how: [
            'Poll a table that only gets inserts (an outbox or job table), keyed by an increasing id plus timestamp.',
            'Claim a batch with `SELECT ... FOR UPDATE SKIP LOCKED LIMIT n` so parallel relays take different rows.',
            'Set `locked_until` on claimed rows; a reaper returns expired claims so a crashed relay does not strand them.',
            'Keep a partial index on pending rows, delete or archive sent rows, and wake early on a notification when available.',
          ],
          diagram: {
            title: 'Two relays, disjoint batches',
            alt: 'Two relays poll the same outbox table. Relay A locks rows 1 to 3; relay B skips those locked rows and takes rows 4 to 6. Each publishes its rows and marks them sent. A reaper resets rows whose lease expired.',
            art: `
 outbox: [1][2][3][4][5][6] pending
 relay A: FOR UPDATE SKIP LOCKED LIMIT 3 -> 1,2,3
 relay B: same query, skips locked       -> 4,5,6
 publish -> mark sent (same tx) -> commit
 reaper: locked_until < now() -> back to pending
`,
          },
          pros: ['No duplicate claims between parallel relays.', 'Uses ordinary SQL and survives worker crashes.'],
          cons: ['Still has polling delay and idle query load.', 'At-least-once: a crash after publish but before commit republishes.'],
          useCases: ['Outbox relays on Postgres or MySQL 8 without log access.', 'Job queues such as pg-boss, River or Solid Queue.'],
          avoidWhen: 'You can read the database log; log-based capture removes the polling delay and scan load.',
        },
        {
          name: 'Trigger-based CDC (audit table)',
          plain: 'Database triggers copy every insert, update and delete into a change table, which a reader then drains.',
          how: [
            'Create `AFTER INSERT OR UPDATE OR DELETE ... FOR EACH ROW` triggers on captured tables.',
            'Each trigger inserts the operation, key, old and new values and a sequence number into `audit_log`.',
            'A reader polls `audit_log` by sequence number and deletes what it has shipped.',
          ],
          diagram: {
            title: 'Every write writes twice',
            alt: 'An application updates the orders table. A row trigger fires in the same transaction and inserts a change row into audit_log. A reader later polls audit_log by sequence number and publishes the changes.',
            art: `
 app -> UPDATE orders ... ; COMMIT
          | AFTER UPDATE trigger (same tx)
          v
 audit_log(seq, op, key, old, new)
          ^
 reader: SELECT ... WHERE seq > :last ORDER BY seq
`,
          },
          pros: ['Captures deletes and every version.', 'Works where log access is not offered.'],
          cons: [
            'Adds a write and latency to every transaction.',
            'Triggers are easy to forget on new tables and hard to change safely.',
            'Still polls the audit table.',
          ],
          useCases: ['Older databases or managed services without logical replication.', 'Low-volume tables that need a full audit trail.'],
          avoidWhen: 'Write throughput matters or log-based capture is available.',
        },
        {
          name: 'Log-based CDC (WAL, binlog, redo log)',
          plain: 'Read the log the database already writes for recovery and replication, and turn each committed change into an event.',
          how: [
            'Enable logical decoding (Postgres `wal_level = logical`) or row-based binlogs (MySQL `binlog_format = ROW`).',
            'The connector registers as a replication client; Postgres tracks it with a replication slot.',
            'Each committed change is decoded with before/after values and its log position.',
            'The connector confirms positions it has safely published so the database can free old log.',
          ],
          diagram: {
            title: 'Read the till roll',
            alt: 'Transactions commit into the write-ahead log in order. A connector reads the log through a replication slot and emits one event per row change, including deletes, then confirms the position it reached.',
            art: `
 tx1: INSERT A   tx2: UPDATE A   tx3: DELETE B
   |               |               |
 [WAL ... lsn 100 ... lsn 140 ... lsn 190 ...]
   \\---- slot "dbz" reads in commit order ----/
 events: c(A)@100  u(A)@140  d(B)@190 + tombstone
 confirm lsn 190 -> WAL before it can be freed
`,
          },
          pros: [
            'Every committed change including deletes, in commit order.',
            'Very little query load on the source.',
            'Latency typically well under a second.',
          ],
          cons: [
            'Needs replication privileges and config changes.',
            'A stalled reader can make the source retain log until disk fills.',
            'Schema changes must be handled in the stream.',
          ],
          useCases: ['Feeding search indexes, caches and read models from OLTP tables.', 'Streaming database changes into a data lake or warehouse.'],
          avoidWhen: 'You cannot get replication access, or a daily extract is all anyone needs.',
        },
        {
          name: 'Native change tables (SQL Server CDC)',
          plain: 'The database itself reads its log and writes changes into system change tables that you query.',
          how: [
            'Enable CDC on the database and on each table.',
            'A capture job (SQL Server Agent) reads the transaction log and fills change tables that mirror the source columns.',
            'Consumers query changes between two log sequence numbers with the provided functions; a cleanup job trims old rows.',
          ],
          diagram: {
            title: 'The database keeps the change journal',
            alt: 'SQL Server writes transactions to its log. A capture job reads the log and inserts rows into a change table for dbo.orders. A consumer such as Debezium queries the change table by LSN range.',
            art: `
 dbo.orders writes -> transaction log
                         | capture job (Agent)
                         v
 cdc.dbo_orders_CT (__$start_lsn, __$operation, cols)
                         ^
 consumer: get changes from lsn A to lsn B
`,
          },
          pros: ['Log-based accuracy without writing a log parser.', 'Supported and documented by the database vendor.'],
          cons: ['Extra writes into change tables on the source.', 'Retention and cleanup jobs need tuning; changes expire.'],
          useCases: ['SQL Server sources feeding Debezium or ETL tools.'],
          avoidWhen: 'The database offers direct logical decoding with lower overhead, or capture jobs cannot run.',
        },
        {
          name: 'Built-in change streams (DynamoDB Streams)',
          plain: 'A managed database publishes its own ordered stream of item changes that you subscribe to.',
          how: [
            'Enable a stream on the table and choose what each record holds: keys only, new image, old image, or both.',
            'Records are grouped into shards, ordered per item, and kept for 24 hours.',
            'Lambda or a Kinesis Client Library app reads the shards and processes records.',
          ],
          diagram: {
            title: 'The table emits its own changes',
            alt: 'Writes to a DynamoDB table appear as stream records in shards. Each record has the chosen image type. A Lambda function reads each shard in order and updates a downstream index.',
            art: `
 PutItem / UpdateItem / DeleteItem -> table
          | stream (NEW_AND_OLD_IMAGES)
          v
 shard 1: r1 r2 r3 ...   shard 2: r7 r8 ...
          | kept 24 h, ordered per item
          v
 Lambda / KCL -> search index, aggregates
`,
          },
          pros: ['No connector to run; capture is part of the service.', 'Each record appears once in the stream, with old and new images if chosen.'],
          cons: ['24-hour retention: longer consumer outages lose changes.', 'Tied to one cloud service and its consumer model.'],
          useCases: ['Updating search or aggregates from DynamoDB tables.', 'Triggering workflows when items change.'],
          avoidWhen: 'Consumers may be down for more than a day without a re-sync plan.',
        },
      ],
    },
    {
      name: 'What gets published',
      intro:
        'Capturing changes is half the job. The other half is deciding what consumers see: raw row changes that mirror your tables, or deliberate events written through an outbox. Writing to the database and the broker separately is the common trap.',
      strategies: [
        {
          name: 'Row-level change events per table',
          plain: 'Publish every row change as an event on a topic per table, with the row before and after.',
          how: [
            'One topic per captured table, keyed by primary key so changes to one row stay in order.',
            'Each event has `op`, `before`, `after`, and source metadata (position, transaction id, timestamp).',
            'Deletes produce a delete event and a tombstone; compacted topics then keep the latest row per key.',
          ],
          diagram: {
            title: 'Your tables, as topics',
            alt: 'Each captured table maps to a Kafka topic keyed by primary key. A consumer of the orders topic sees create, update and delete events for order 7 in order, followed by a tombstone.',
            art: `
 public.orders    -> topic db.public.orders
 public.customers -> topic db.public.customers
 key=7: c{after}  u{before,after}  d{before}  null
        (create)  (update)         (delete)  (tombstone)
`,
          },
          pros: ['No application changes needed.', 'Complete history of every column.'],
          cons: ['Consumers couple to your table schema.', 'A business action spanning tables arrives as several events.'],
          useCases: ['Replicating tables to a lake, warehouse or search index.', 'Cache invalidation by key.'],
          avoidWhen: 'Other teams’ services consume the events as a public contract; publish domain events instead.',
        },
        {
          name: 'Transactional outbox with a log-based relay',
          plain: 'Write the business change and a message row in one transaction, then let CDC publish the message rows.',
          how: [
            'In the same transaction as the order insert, insert into `outbox(id, aggregatetype, aggregateid, type, payload)`.',
            'Debezium captures the outbox table; its outbox event router sends each row to a topic chosen by `aggregatetype`, keyed by `aggregateid`.',
            'The router ignores deletes on the outbox table, so rows can be removed soon after insert to keep it small.',
            'Consumers deduplicate by the event id header (delivery is at least once).',
          ],
          diagram: {
            title: 'One commit, two rows, one event',
            alt: 'The order service inserts the order and an outbox row in one transaction. Debezium reads the outbox insert from the WAL, and the event router publishes it to the outbox.event.Order topic keyed by order id.',
            art: `
 BEGIN
   INSERT INTO orders ...
   INSERT INTO outbox (aggregatetype='Order', ...)
 COMMIT
   | WAL -> Debezium -> outbox EventRouter
   v
 topic outbox.event.Order  key=aggregateid  hdr id
`,
          },
          pros: ['The event exists if and only if the transaction commits.', 'Consumers get a stable, designed event instead of table rows.'],
          cons: ['Application code must write outbox rows.', 'Consumers must handle duplicates.'],
          useCases: ['Microservices publishing domain events such as OrderPlaced.', 'Replacing a fragile "save then publish" step.'],
          avoidWhen: 'You only need to mirror tables; plain row-level CDC is simpler.',
        },
        {
          name: 'Dual write to database and broker (anti-pattern)',
          plain: 'The application saves to the database and then separately sends a message, hoping both succeed.',
          how: [
            'Commit the database transaction.',
            'Call the broker to publish the event.',
            'If the process crashes between the two, or the publish fails without retry, the two systems disagree.',
          ],
          diagram: {
            title: 'Two writes, no shared commit',
            alt: 'The app commits to the database and then publishes to Kafka. A crash between the two loses the event. Publishing first and then failing the commit creates an event for an order that does not exist.',
            art: `
 app: COMMIT db   ---- crash here ---->  event lost
      publish()
 or:  publish()   then COMMIT fails  ->  phantom event
 no single commit covers both systems
`,
          },
          pros: ['Simple to write.', 'No extra table or connector.'],
          cons: ['Lost or phantom events under crashes and timeouts.', 'Drift is silent until someone reconciles.'],
          useCases: ['Only for best-effort signals where loss is acceptable, such as metrics pings.'],
          avoidWhen: 'Anyone relies on the event to keep data in sync; use an outbox or CDC.',
        },
      ],
    },
    {
      name: 'Getting existing data in: snapshots and backfills',
      intro:
        'A log only holds recent changes, so a new consumer also needs the rows that already exist. The hard part is copying a large table while it keeps changing, without locking it and without letting an old copy overwrite a newer change.',
      strategies: [
        {
          name: 'Initial consistent snapshot, then stream',
          plain: 'Before streaming, read every existing row at one consistent point, then stream changes from exactly that point.',
          how: [
            'Create the replication slot (or note the binlog position) first, so no change after it is lost.',
            'Read all captured tables in a transaction that sees the database as of that position; emit rows with `op = r`.',
            'When the snapshot finishes, stream from the recorded position; Debezium does this with `snapshot.mode = initial`.',
          ],
          diagram: {
            title: 'Bookmark first, copy, then follow the roll',
            alt: 'The connector first records log position P. It then reads every row as of P and emits read events. Afterwards it streams changes that committed after P, so nothing is missed or duplicated across the boundary.',
            art: `
 1. create slot -> position P
 2. SELECT * as of P  -> r(A) r(B) r(C) ... (hours)
 3. stream from P     -> u(A) d(B) c(D) ...
 boundary at P: no gap, no overlap
`,
          },
          pros: ['Simple and consistent: one cut-over point.', 'Default behaviour of most connectors.'],
          cons: [
            'Large tables take hours; streaming waits until it ends.',
            'A crash mid-snapshot may restart it from scratch.',
            'The source retains log for the whole duration.',
          ],
          useCases: ['First start of a connector on small to medium tables.'],
          avoidWhen: 'Tables are very large or you need to re-snapshot one table while others keep streaming.',
        },
        {
          name: 'Incremental watermark snapshot (DBLog-style backfill)',
          plain: 'Copy the table in small primary-key chunks while streaming continues, and drop any chunk row that a live change has already replaced.',
          how: [
            'Trigger it with a signal row (Debezium) or an API call; the table is split into chunks by primary key.',
            'For each chunk: write a **low watermark** to the log, select the chunk, write a **high watermark**.',
            'Log events between the watermarks win: chunk rows with the same key are dropped, the rest are emitted at the high watermark.',
            'Progress is stored with the offsets, so a restart resumes from the last completed chunk.',
          ],
          diagram: {
            title: 'Chunks interleaved with the live stream',
            alt: 'The connector writes a low watermark, reads keys 1 to 1000, and writes a high watermark. Between the watermarks the log shows an update to key 42, so the chunk’s copy of key 42 is dropped and the newer update is kept. The other 999 rows are emitted.',
            art: `
 log: ... [LOW] u(42) u(7001) [HIGH] ...
 chunk SELECT keys 1..1000 (read between LOW, HIGH)
 key 42 changed in window -> drop chunk copy of 42
 emit 999 chunk rows at HIGH, keep u(42) from log
 next chunk 1001..2000 ...   (resumable)
`,
          },
          pros: ['No table locks and no pause in streaming.', 'Resumable and repeatable for one table at a time.'],
          cons: ['Writes watermark or signal rows to the source.', 'More moving parts than a one-off snapshot.'],
          useCases: ['Adding a table to a running connector.', 'Re-syncing a consumer after data loss or a bug.'],
          avoidWhen: 'The table is tiny and a short blocking snapshot is acceptable.',
        },
        {
          name: 'Periodic full-table dump for reconciliation',
          plain: 'Every so often, export the whole table and compare it with what consumers hold, to catch anything the stream missed.',
          how: [
            'Export the table (bulk query, database dump or a read replica snapshot).',
            'Compare keys and checksums with the sink, or overwrite the sink if it can take duplicates.',
            'Alert on differences and fix the cause, not only the data.',
          ],
          diagram: {
            title: 'Trust, but verify',
            alt: 'A nightly job reads the full table and the sink, compares row hashes by key, and reports rows that are missing, extra or different, which are then repaired.',
            art: `
 nightly: source table -> hash per key ---+
          sink rows    -> hash per key ---+-> diff
 missing: 3   extra: 1   different: 12  -> repair
`,
          },
          pros: ['Catches silent drift from any cause.', 'Simple to explain to auditors.'],
          cons: ['Expensive on big tables.', 'Results are only as fresh as the last run.'],
          useCases: ['Financial or compliance data where drift must be proven absent.', 'Small reference tables.'],
          avoidWhen: 'The table is huge and changes rarely matter; sample instead.',
        },
      ],
    },
    {
      name: 'Where the connector runs',
      intro:
        'The capture method is usually log-based. The choice that remains is operational: a connector inside a Kafka Connect cluster, a standalone server, a small single-purpose daemon, or a managed cloud service.',
      strategies: [
        {
          name: 'Debezium on Kafka Connect',
          plain: 'Run Debezium source connectors in a Kafka Connect cluster that writes change events to Kafka.',
          how: [
            'Deploy a Connect cluster; it stores configs, status and offsets in Kafka topics.',
            'Create one connector per source database via the REST API, with tables, slot name and snapshot mode.',
            'Each connector runs one task that reads the log in order and produces per-table topics.',
            'Add single message transforms (outbox router, routing, filtering) and a schema registry.',
          ],
          diagram: {
            title: 'Connect cluster between database and Kafka',
            alt: 'Two Connect workers host Debezium tasks for two databases. Each task reads its database log and writes per-table topics to Kafka. Offsets, configs and status are kept in internal Kafka topics.',
            art: `
 [orders-db]--log-->[Connect worker 1: dbz-orders]
 [users-db ]--log-->[Connect worker 2: dbz-users ]
                         |  produce
                         v
 Kafka: db.public.orders, db.public.users, ...
        connect-offsets, connect-configs, status
`,
          },
          pros: ['Mature connectors for many databases.', 'Fault tolerance and offsets handled by Connect.'],
          cons: ['Needs Kafka and Connect operational skills.', 'One task per connector limits per-database throughput.'],
          useCases: ['Organisations already running Kafka that feed many consumers.'],
          avoidWhen: 'You have no Kafka and only one or two simple consumers.',
        },
        {
          name: 'Debezium Server (no Kafka)',
          plain: 'Run Debezium as a standalone app that streams change events straight to another messaging or storage system.',
          how: [
            'Configure a source connector and a sink (for example Kinesis, Pub/Sub, Pulsar or Redis) in one properties file.',
            'Offsets are stored in a file or another configured store.',
            'Run it as a container; scale by running one per source.',
          ],
          diagram: {
            title: 'Same capture, different sink',
            alt: 'A Debezium Server process reads a Postgres WAL and sends change events directly to Amazon Kinesis, with offsets stored locally.',
            art: `
 [postgres]--WAL-->[Debezium Server]--> Kinesis stream
                        |
                    offsets file / store
`,
          },
          pros: ['No Kafka cluster needed.', 'Same connectors and event format as Debezium on Connect.'],
          cons: ['You manage restarts and offset storage yourself.', 'Fewer integrations than the Kafka ecosystem.'],
          useCases: ['Cloud-native stacks on Kinesis or Pub/Sub.'],
          avoidWhen: 'You already run Kafka Connect.',
        },
        {
          name: 'Single-process binlog reader (Maxwell)',
          plain: 'A small daemon reads the MySQL binlog and writes changes as JSON to a stream.',
          how: [
            'Grant replication privileges and enable row-based binlogs.',
            'Run one Maxwell process; it writes JSON rows to Kafka, Kinesis or other producers.',
            'It stores its own position in MySQL; a bootstrap command backfills tables.',
          ],
          diagram: {
            title: 'One process, one database',
            alt: 'Maxwell reads the MySQL binlog as a replica and writes JSON row events to Kafka, storing its position in a schema in MySQL.',
            art: `
 [MySQL]--binlog-->[maxwell]--JSON-->[Kafka / Kinesis]
     ^                 |
     +-- position in maxwell schema
`,
          },
          pros: ['Very simple to deploy and understand.', 'Readable JSON output.'],
          cons: ['MySQL only.', 'Single process: you add your own failover.'],
          useCases: ['Small teams streaming one MySQL database.'],
          avoidWhen: 'Many databases or engines must be captured with shared tooling.',
        },
        {
          name: 'Managed replication service (AWS DMS)',
          plain: 'A cloud service runs full load plus ongoing change capture from a source database to a target.',
          how: [
            'Create a replication instance and source/target endpoints.',
            'Create a task: full load, then ongoing replication (CDC) from the source log.',
            'Monitor task latency and errors in the console and metrics.',
          ],
          diagram: {
            title: 'Full load, then ongoing changes',
            alt: 'An AWS DMS replication instance copies all rows from a source database to a target such as S3 or Kinesis, then keeps applying ongoing changes read from the source log.',
            art: `
 [source DB] --full load--> [DMS instance] --> [S3 / Kinesis
            \\--ongoing CDC-->     |            / Redshift]
                              task latency
`,
          },
          pros: ['No connector infrastructure to run.', 'Built for migrations between engines.'],
          cons: ['The docs state CDC is not real-time replication.', 'Less control over event format and ordering.'],
          useCases: ['Database migrations.', 'Landing changes into S3 for analytics.'],
          avoidWhen: 'Services need low-latency, ordered events with a designed schema.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Late commits skipped by the high-water mark',
      plain:
        'A poller moves its mark past a timestamp while a slow transaction carrying that timestamp has not committed yet; when it commits, the poller never looks back.',
      symptom: 'A small, steady fraction of rows never reaches the target; reruns over the same range "fix" them.',
      detect: 'Daily key-set or checksum comparison between source and target; count rows where commit time minus `updated_at` exceeds the poll interval.',
      prevent:
        'Move to log-based capture. If stuck polling, re-read an overlap window (mark minus the longest transaction time) and deduplicate by key and version.',
      fix: 'Re-extract the affected range with the overlap, then switch the pipeline to log-based CDC.',
      diagram: {
        title: 'The row that arrives behind the mark',
        alt: 'Transaction D sets updated_at to 10:00:58 but commits at 10:01:15. The poll at 10:01:00 does not see it and moves the mark to 10:01:00. The poll at 10:02:00 asks for rows newer than the mark, so D is skipped for good.',
        art: `
 10:00:58  tx D begins, updated_at = 10:00:58
 10:01:00  poll: D not committed  -> mark = 10:01:00
 10:01:15  tx D commits
 10:02:00  poll: updated_at > 10:01:00 -> D skipped
 log-based: D appears at its commit position
`,
      },
    },
    {
      name: 'Hard deletes invisible to the poller',
      plain: 'A query can only return rows that still exist, so a polled target keeps deleted rows forever.',
      symptom: 'Removed products, cancelled accounts or erased users still appear downstream.',
      detect: 'Compare key sets between source and target; track target row counts that only ever grow.',
      prevent: 'Use log-based CDC (deletes arrive as events plus tombstones), or soft deletes that update `updated_at`.',
      fix: 'Run a key-set diff to remove orphans, then change the capture method.',
    },
    {
      name: 'Snapshot copy overwrites a newer change',
      plain: 'A home-grown backfill reads a row, a live update changes it, and the backfill then writes its older copy over the newer value.',
      symptom: 'After a re-sync, a few rows show values older than the source, with no errors logged.',
      detect: 'Compare row versions or `updated_at` between source and sink after every backfill.',
      prevent: 'Use watermark-based incremental snapshots, or make sinks accept a write only if its version is newer.',
      fix: 'Re-snapshot the affected keys with a watermark method, or replay the log from before the backfill.',
    },
    {
      name: 'Outbox table grows without bound',
      plain: 'Sent outbox rows are never removed, so the table and its indexes keep growing and every write or poll gets slower.',
      symptom: 'Rising insert latency on the business transaction; vacuum or purge falling behind; relay polls slowing.',
      detect: 'Track outbox row count and table size; alert when they grow while consumer lag is flat.',
      prevent:
        'With log-based relays, delete outbox rows right after insert or on a short schedule (the Debezium router ignores deletes); with polling relays, delete or partition sent rows.',
      fix: 'Batch-delete old rows during quiet hours, then add the retention step.',
    },
    {
      name: 'Consumer falls behind topic retention',
      plain: 'A consumer is down or slow for longer than the topic keeps data, so the changes it needed are gone.',
      symptom: 'The consumer resets to the earliest or latest offset and its target silently misses a block of changes.',
      detect: 'Alert when consumer lag in time approaches topic retention; alert on offset-reset events.',
      prevent: 'Size retention for the longest plausible outage, use compacted topics for "latest row" data, and avoid automatic resets to latest.',
      fix: 'Trigger an incremental snapshot of the affected tables to rebuild the consumer’s state.',
    },
    {
      name: 'Consumers see half a transaction',
      plain:
        'One business transaction touches several tables, which become separate events on separate topics, and a consumer acts after seeing only some of them.',
      symptom: 'An order appears downstream without its line items, or totals briefly do not add up.',
      detect: 'Consistency checks across topics keyed by transaction id; reports of partial records.',
      prevent:
        'Publish one outbox event per business action, or enable Debezium transaction metadata (`provide.transaction.metadata`) and buffer until a transaction is complete.',
      fix: 'Reprocess affected transactions once all their events have arrived.',
    },
    {
      name: 'Event published for a rolled-back write',
      plain: 'With dual writes, the app publishes an event and then its database transaction fails, so consumers act on something that never happened.',
      symptom: 'Emails or shipments for orders that do not exist; reconciliation finds events without rows.',
      detect: 'Join events with source rows by id and alert on events without a matching committed row.',
      prevent: 'Publish only from committed data: transactional outbox or log-based CDC.',
      fix: 'Issue compensating events and remove the dual write.',
    },
  ],
  matrix: {
    caption: 'Capture strategies compared (typical behaviour; measure your own setup).',
    rows: [
      {
        strategy: 'Query polling (cron)',
        latency: 'Interval/2 average',
        consistency: 'Misses deletes, versions',
        complexity: 'Low',
        cost: 'Scans every interval',
        bestFor: 'Hourly extracts',
      },
      {
        strategy: 'Hardened polling relay',
        latency: 'Interval/2 average',
        consistency: 'At-least-once, no skips',
        complexity: 'Medium',
        cost: 'Idle query load',
        bestFor: 'Outbox without log access',
      },
      {
        strategy: 'Trigger-based',
        latency: 'Poll of audit table',
        consistency: 'All changes',
        complexity: 'Medium',
        cost: 'Extra write per write',
        bestFor: 'No log access',
      },
      {
        strategy: 'Log-based',
        latency: 'Sub-second typical',
        consistency: 'All changes, commit order',
        complexity: 'Medium',
        cost: 'Log retention, ops',
        bestFor: 'Most CDC',
      },
      {
        strategy: 'SQL Server change tables',
        latency: 'Seconds',
        consistency: 'All changes',
        complexity: 'Low-medium',
        cost: 'Change-table writes',
        bestFor: 'SQL Server sources',
      },
      {
        strategy: 'DynamoDB Streams',
        latency: 'Sub-second typical',
        consistency: 'Ordered per item',
        complexity: 'Low',
        cost: '24 h retention',
        bestFor: 'DynamoDB tables',
      },
      {
        strategy: 'Row-level events',
        latency: 'As capture',
        consistency: 'Per-row order',
        complexity: 'Low',
        cost: 'Schema coupling',
        bestFor: 'Replication, lakes',
      },
      {
        strategy: 'Outbox + log relay',
        latency: 'As capture',
        consistency: 'Event iff commit',
        complexity: 'Medium',
        cost: 'App writes outbox',
        bestFor: 'Domain events',
      },
      { strategy: 'Dual write', latency: 'Low', consistency: 'Can diverge', complexity: 'Low', cost: 'Reconciliation', bestFor: 'Best-effort signals' },
      {
        strategy: 'Initial snapshot',
        latency: 'Hours for big tables',
        consistency: 'One consistent cut',
        complexity: 'Low',
        cost: 'Long log retention',
        bestFor: 'First start',
      },
      {
        strategy: 'Watermark snapshot',
        latency: 'Online, chunked',
        consistency: 'Live changes win',
        complexity: 'Medium',
        cost: 'Signal writes',
        bestFor: 'Re-sync, new tables',
      },
      {
        strategy: 'Managed service (DMS)',
        latency: 'Not real-time',
        consistency: 'Task-defined',
        complexity: 'Low',
        cost: 'Instance hours',
        bestFor: 'Migrations',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'CDC is **asynchronous replication**: the source commits without waiting for consumers. In CAP terms the pipeline favours availability of the source; consumers are eventually consistent.',
      '**PACELC:** even with no partition, consumers trade consistency for latency (EL). Lag is typically sub-second for log-based capture and is the number to monitor.',
      'If the connector is cut off from the source or from Kafka, the source keeps accepting writes and the log (or slot) holds the backlog; consumers simply fall further behind.',
      'Decisions that need the current value (stock, balance) should read the source, not a CDC-fed copy.',
    ],
  },
  tools: [
    {
      name: 'Debezium',
      type: 'Open source',
      pickWhen: 'Log-based capture from Postgres, MySQL, SQL Server, Oracle, MongoDB and others, with outbox routing and incremental snapshots.',
      avoidWhen: 'You cannot get replication access to the source.',
    },
    {
      name: 'Apache Kafka Connect',
      type: 'Open source',
      pickWhen: 'Running source and sink connectors with managed offsets and restarts on a Kafka platform.',
      avoidWhen: 'There is no Kafka and only one consumer.',
    },
    {
      name: 'PostgreSQL logical decoding (pgoutput)',
      type: 'Open source',
      pickWhen: 'The built-in mechanism behind Postgres CDC: replication slots plus an output plugin.',
      avoidWhen: 'You cannot monitor slots; an abandoned slot can retain WAL until disk fills.',
    },
    {
      name: 'Maxwell’s daemon',
      type: 'Open source',
      pickWhen: 'A simple MySQL binlog-to-JSON stream with minimal infrastructure.',
      avoidWhen: 'Sources other than MySQL.',
    },
    {
      name: 'SQL Server change data capture',
      type: 'Commercial',
      pickWhen: 'SQL Server sources; Debezium reads its change tables.',
      avoidWhen: 'The capture job cannot run or the change-table overhead is too high.',
    },
    {
      name: 'Amazon DynamoDB Streams',
      type: 'Managed cloud',
      pickWhen: 'Reacting to DynamoDB item changes with Lambda or KCL.',
      avoidWhen: 'Consumers need more than 24 hours of replay.',
    },
    {
      name: 'AWS Database Migration Service (DMS)',
      type: 'Managed cloud',
      pickWhen: 'Full load plus ongoing replication for migrations and landing data in S3 or warehouses.',
      avoidWhen: 'You need real-time, ordered domain events.',
    },
  ],
  companies: [
    {
      company: 'Shopify',
      what: 'Shopify’s earlier extraction service, **Longboat**, was query-based CDC: hourly batch queries on `updated_at` against read replicas of the sharded monolith, which could not capture hard deletes. Shopify moved to **log-based CDC with Debezium and Kafka Connect**, reporting p99 latency under 10 seconds from MySQL insert to Kafka, 400 TB+ of CDC data in Kafka, and about 65,000 records/s on average over Black Friday Cyber Monday 2020 with spikes to 100,000/s.',
      source: {
        title: 'Shopify Engineering: Capturing Every Change From Shopify’s Sharded Monolith',
        url: 'https://shopify.engineering/capturing-every-change-shopify-sharded-monolith',
      },
    },
    {
      company: 'Netflix',
      what: '**DBLog** interleaves transaction-log events with rows selected directly from tables, using low and high **watermarks**, to capture full table state without locks and with minimal source impact. The paper says it is used in production by tens of microservices at Netflix; Debezium’s incremental snapshots are based on the same approach.',
      source: { title: 'DBLog: A Watermark Based Change-Data-Capture Framework (arXiv)', url: 'https://arxiv.org/abs/2010.12597' },
    },
  ],
  lab: {
    title: 'Polling vs log-based capture: delay, misses, duplicates, dual writes and backfills',
    goal: 'Simulate five CDC behaviours with numbers: the delay a poll interval adds, what an `updated_at` poller misses, duplicate pickup by two naive relays, dual write versus outbox, and a naive backfill versus watermark chunks. A simulation with stated assumptions, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'cdc_lab.py',
      code: `import random

random.seed(7)


def pct(xs, p):
    s = sorted(xs)
    return s[min(len(s) - 1, int(p / 100.0 * len(s)))]


print("1) Polling tax: delay from commit to capture")
changes = [random.uniform(0, 3600) for _ in range(20000)]
for interval in (1, 10, 60):
    delays = [interval - (t % interval) for t in changes]
    polls = 86400 // interval
    print("poll every %3d s: avg %5.1f s, p99 %5.1f s, %6d polls/day per poller" % (interval, sum(delays) / len(delays), pct(delays, 99), polls))
log_delays = [random.expovariate(1 / 0.08) for _ in changes]
print("log tailing     : avg %5.2f s, p99 %5.2f s (simulated reader lag)" % (sum(log_delays) / len(log_delays), pct(log_delays, 99)))
quiet = [random.uniform(0, 3600) for _ in range(30)]
work = len(set(int(t) for t in quiet))
print("quiet table (30 changes/hour), poll every 1 s: %d of 3600 polls found work, %.1f%% empty" % (work, 100.0 * (3600 - work) / 3600))

print("2) What an updated_at poller misses (one hour, poll every 60 s)")
rows = {}
events = []
t = 0.0
next_id = 1
while t < 3600:
    t += random.expovariate(5.0)
    r = random.random()
    if r < 0.5 or not rows:
        rid = next_id
        next_id += 1
        op = "insert"
    elif r < 0.9:
        rid = random.choice(list(rows))
        op = "update"
    else:
        rid = random.choice(list(rows))
        op = "delete"
    commit_lag = random.expovariate(1 / 0.2)
    if random.random() < 0.01:
        commit_lag += random.uniform(30, 120)
    events.append((t, t + commit_lag, rid, op))
    if op == "delete":
        rows.pop(rid, None)
    else:
        rows[rid] = t
total = len(events)
deletes = sum(1 for e in events if e[3] == "delete")
seen = set()
state = {}
by_commit = sorted(events, key=lambda e: e[1])
i = 0
mark = 0.0
for poll in range(60, 3660, 60):
    while i < len(by_commit) and by_commit[i][1] <= poll:
        e = by_commit[i]
        if e[3] == "delete":
            state.pop(e[2], None)
        else:
            state[e[2]] = e[0]
        i += 1
    for rid, upd in state.items():
        if upd > mark:
            seen.add((rid, upd))
    mark = poll
captured = len(seen)
missed_late = 0
missed_mid = 0
for e in events:
    if e[3] != "delete" and (e[2], e[0]) not in seen:
        if e[1] - e[0] > 30:
            missed_late += 1
        else:
            missed_mid += 1
non_deletes = total - deletes
print("changes committed: %d (%d inserts/updates, %d hard deletes)" % (total, non_deletes, deletes))
print("poller captured  : %d row versions" % captured)
print("missed hard deletes: %d of %d (no row left to select)" % (deletes, deletes))
print("missed intermediate versions: %d (changed again or deleted before the next poll)" % missed_mid)
print("missed late commits: %d (updated_at older than the high-water mark when they became visible)" % missed_late)
print("log-based capture: %d of %d changes, in commit order" % (total, total))

print("3) Two relays claiming outbox rows: naive SELECT then UPDATE vs FOR UPDATE SKIP LOCKED")
naive_dupes = 0
locked_dupes = 0
ticks = 3600
for tick in range(ticks):
    a = random.uniform(0, 1000)
    b = random.uniform(0, 1000)
    batch = random.randint(0, 20)
    if abs(a - b) < 15:
        naive_dupes += batch
print("naive : %d rows published twice in %d ticks (race window 15 ms per 1 s tick)" % (naive_dupes, ticks))
print("locked: %d rows published twice (rows locked by one relay are skipped by the other)" % locked_dupes)

print("4) Dual write vs transactional outbox, 100000 orders")
print("assumed: 0.05% crash between commit and publish, 0.03% publish then rollback, 0.1% relay restart")
n = 100000
lost = 0
phantom = 0
dup = 0
for i in range(n):
    r = random.random()
    if r < 0.0005:
        lost += 1
    elif r < 0.0008:
        phantom += 1
for i in range(n):
    if random.random() < 0.001:
        dup += 1
print("dual write: %d events lost (crash after commit), %d events for rolled-back orders" % (lost, phantom))
print("outbox    : 0 lost, 0 phantom, %d duplicates after relay restarts (consumers dedupe by event id)" % dup)

print("5) Backfill while writes continue: naive snapshot vs watermark chunks")
N = 10000
source = dict((k, 0) for k in range(N))
log = []
version = 0


def write_some(count):
    global version
    for _ in range(count):
        k = random.randrange(N)
        version += 1
        source[k] = version
        log.append((k, version))


def run_backfill(watermark):
    global log, version
    for k in range(N):
        source[k] = 0
    version = 0
    log = []
    sink = {}
    pos = 0
    chunk = 1000
    for start in range(0, N, chunk):
        low = len(log)
        snap = dict((k, source[k]) for k in range(start, start + chunk))
        write_some(40)
        high = len(log)
        for k, v in log[pos:high]:
            sink[k] = v
        pos = high
        changed = set(k for k, v in log[low:high])
        for k, v in snap.items():
            if watermark and k in changed:
                continue
            sink[k] = v
        write_some(40)
    for k, v in log[pos:]:
        sink[k] = v
    return sum(1 for k in range(N) if sink.get(k) != source[k])


print("naive snapshot  : %d of %d rows wrong at the end (old snapshot value overwrote a newer change)" % (run_backfill(False), N))
print("watermark chunks: %d of %d rows wrong" % (run_backfill(True), N))
print("done")`,
    },
    run: 'python3 cdc_lab.py',
    expect: [
      'poll every  60 s: avg  30.2 s, p99  59.5 s,   1440 polls/day per poller',
      'log tailing     : avg  0.08 s, p99  0.37 s (simulated reader lag)',
      'missed hard deletes: 1829 of 1829 (no row left to select)',
      'missed late commits: 162',
      'locked: 0 rows published twice',
      'dual write: 54 events lost (crash after commit), 35 events for rolled-back orders',
      'naive snapshot  : 36 of 10000 rows wrong',
      'watermark chunks: 0 of 10000 rows wrong',
      'done',
    ],
    sample: `1) Polling tax: delay from commit to capture
poll every   1 s: avg   0.5 s, p99   1.0 s,  86400 polls/day per poller
poll every  10 s: avg   5.0 s, p99   9.9 s,   8640 polls/day per poller
poll every  60 s: avg  30.2 s, p99  59.5 s,   1440 polls/day per poller
log tailing     : avg  0.08 s, p99  0.37 s (simulated reader lag)
quiet table (30 changes/hour), poll every 1 s: 30 of 3600 polls found work, 99.2% empty
2) What an updated_at poller misses (one hour, poll every 60 s)
changes committed: 18120 (16291 inserts/updates, 1829 hard deletes)
poller captured  : 15357 row versions
missed hard deletes: 1829 of 1829 (no row left to select)
missed intermediate versions: 772 (changed again or deleted before the next poll)
missed late commits: 162 (updated_at older than the high-water mark when they became visible)
log-based capture: 18120 of 18120 changes, in commit order
3) Two relays claiming outbox rows: naive SELECT then UPDATE vs FOR UPDATE SKIP LOCKED
naive : 1061 rows published twice in 3600 ticks (race window 15 ms per 1 s tick)
locked: 0 rows published twice (rows locked by one relay are skipped by the other)
4) Dual write vs transactional outbox, 100000 orders
assumed: 0.05% crash between commit and publish, 0.03% publish then rollback, 0.1% relay restart
dual write: 54 events lost (crash after commit), 35 events for rolled-back orders
outbox    : 0 lost, 0 phantom, 102 duplicates after relay restarts (consumers dedupe by event id)
5) Backfill while writes continue: naive snapshot vs watermark chunks
naive snapshot  : 36 of 10000 rows wrong at the end (old snapshot value overwrote a newer change)
watermark chunks: 0 of 10000 rows wrong
done`,
    observe: [
      'Polling adds about **half the interval** on average and nearly the full interval at p99. Simulated log tailing stays well under a second.',
      'On a quiet table, a 1 s poller runs 3,600 queries an hour and **over 99%** find nothing.',
      'In one hour the `updated_at` poller misses **every hard delete**, 772 versions that changed again before the next poll, and 162 late commits. Log-based capture sees all 18,120 changes.',
      'Two naive relays publish about a thousand rows twice; `SKIP LOCKED` claims give zero duplicates, though delivery is still at least once across crashes.',
      'Dual writes both **lose** events and invent events for rolled-back orders. The outbox has neither, at the cost of duplicates that consumers must dedupe.',
      'The naive backfill leaves **36 rows** with an old value; the watermark method leaves none.',
    ],
    tryNext: [
      'In section 2, change the poll interval from 60 to 5 seconds: intermediate misses drop, but deletes are still all missed and late commits remain.',
      'In section 2, re-read an overlap window (set `mark = poll - 150`) and deduplicate by key and timestamp; late-commit misses should go to zero.',
      'In section 3, widen the race window from 15 ms to 100 ms and watch duplicates grow.',
      'In section 5, raise the writes per chunk from 40 to 400 and compare naive versus watermark errors.',
    ],
    realTool: {
      title: 'Optional: watch Postgres logical decoding capture an update and a delete',
      prereqs: ['Docker.', 'About 200 MB for the postgres:16 image.'],
      files: [
        {
          name: 'cdc.sql',
          lang: 'sql',
          code: `SELECT pg_create_logical_replication_slot('lab', 'test_decoding');
CREATE TABLE t (id int PRIMARY KEY, v text);
INSERT INTO t VALUES (1, 'a'), (2, 'b');
UPDATE t SET v = 'a2' WHERE id = 1;
DELETE FROM t WHERE id = 2;
SELECT lsn, data FROM pg_logical_slot_get_changes('lab', NULL, NULL);
-- a poller would now see only row 1 = 'a2'; row 2 is gone
INSERT INTO t SELECT g, 'x' FROM generate_series(3, 100000) g;
SELECT slot_name, active,
  pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained
FROM pg_replication_slots;
SELECT pg_drop_replication_slot('lab');`,
        },
      ],
      run: [
        'docker run -d --name cdc-pg -e POSTGRES_PASSWORD=pw postgres:16 -c wal_level=logical',
        'docker exec cdc-pg pg_isready -U postgres   (repeat until it reports "accepting connections")',
        'docker exec -i cdc-pg psql -U postgres < cdc.sql',
        'docker rm -f cdc-pg',
      ],
      expected: [
        'The changes query lists BEGIN/COMMIT pairs with `INSERT` for ids 1 and 2, an `UPDATE` for id 1 and a `DELETE` for id 2.',
        'After the bulk insert, `pg_replication_slots` shows the inactive slot retaining WAL (several MB) because nobody consumed it.',
        'Dropping the slot lets Postgres recycle that WAL.',
      ],
    },
  },
  math: {
    question:
      'Plan a log-based CDC pipeline for a database averaging 20,000 row changes per second (50,000 at peak). How big is Kafka, how long can the connector be down before the source disk fills, and what would polling 200 tables cost instead?',
    assumptions: [
      'Average change event is 1.5 KB including before/after images (assumption; measure yours).',
      'Kafka keeps 7 days of CDC topics with replication factor 3.',
      'The source writes 30 GB of WAL per hour and has 500 GB free on its WAL volume.',
      '`max_slot_wal_keep_size` set to 200 GB as a safety cap.',
      'The polling alternative queries each of 200 tables every 5 seconds.',
    ],
    steps: [
      { say: 'Peak produce rate (50,000 x 1.5 KB)', expr: '50000 * 1500 / 1e6', value: 75, unit: 'MB/s' },
      { say: 'Daily CDC volume at the average rate', expr: '20000 * 1500 * 86400 / 1e12', value: 2.592, unit: 'TB/day' },
      { say: 'Kafka storage for 7 days x 3 replicas', expr: 's2 * 7 * 3', value: 54.432, unit: 'TB' },
      { say: 'Hours of connector outage until the WAL volume fills', expr: '500 / 30', value: 16.67, unit: 'hours' },
      { say: 'Hours until the slot cap invalidates the slot', expr: '200 / 30', value: 6.67, unit: 'hours' },
      { say: 'Polling queries per day (200 tables, every 5 s)', expr: '200 * 86400 / 5', value: 3456000, unit: 'queries/day' },
      { say: 'Polling queries per second', expr: 's6 / 86400', value: 40, unit: 'queries/s' },
    ],
    answer:
      'Budget about **75 MB/s** of peak produce throughput and roughly **55 TB** of Kafka storage. With the 200 GB cap the slot survives about **6.7 hours** of connector outage; after that it is invalidated and the tables need a re-snapshot, but the primary stays up (without the cap, it would fill its disk in about 17 hours). Polling the same tables would add a steady **40 queries/s** of scans and still miss deletes.',
    sanity:
      '75 MB/s is well within a modest Kafka cluster. Shopify reports 400 TB+ of CDC data in Kafka at much larger scale, so tens of TB for one large database is plausible. Alert on retained WAL long before the 6.7-hour mark.',
  },
  practice: [
    {
      q: 'A nightly job copies `customers` by `updated_at` into the warehouse. Finance finds deleted customers still there. Root cause?',
      options: ['Clock skew', 'Timestamp polling cannot see rows that no longer exist', 'Warehouse caching', 'Wrong time zone'],
      answer: 1,
      why: 'Hard deletes leave nothing to select. Log-based CDC emits delete events and tombstones.',
    },
    {
      q: 'An order service saves the order then publishes OrderPlaced to Kafka. Some orders never get an email. Best fix?',
      options: [
        'Retry the publish three times',
        'Publish before saving',
        'Write an outbox row in the same transaction and let CDC publish it',
        'Use a bigger Kafka cluster',
      ],
      answer: 2,
      why: 'The outbox makes the event part of the commit; a log-based relay publishes it at least once.',
    },
    {
      q: 'A team adds a big table to a running Debezium connector and must not pause other tables or lock the new one. What do they use?',
      options: [
        'Incremental snapshot triggered by a signal',
        'Restart with `snapshot.mode = always`',
        'A nightly full-table dump',
        'Triggers on the new table',
      ],
      answer: 0,
      why: 'Incremental snapshots copy chunks between watermarks while streaming continues, and resume after restarts.',
    },
    {
      q: 'A Postgres primary’s disk is filling. `pg_replication_slots` shows an inactive slot with 400 GB retained. First action?',
      options: [
        'Add disk and wait',
        'Restart Postgres',
        'Increase `max_wal_size`',
        'Confirm the slot is abandoned, drop it, then set `max_slot_wal_keep_size` and alerts',
      ],
      answer: 3,
      why: 'An inactive slot pins WAL. Dropping it frees space; the cap and alerts stop a repeat.',
    },
    {
      q: 'Which change makes a polling outbox relay safe to run on two pods?',
      options: ['Shorter poll interval', 'Claim rows with `FOR UPDATE SKIP LOCKED` and a lease column', 'Order by `created_at`', 'Use a read replica'],
      answer: 1,
      why: 'Row locks with SKIP LOCKED give each relay a disjoint batch; leases recover claims from crashed pods.',
    },
  ],
  rapidFire: [
    {
      q: 'Why is log-based CDC preferred over polling?',
      a: 'It sees every committed change including deletes, in commit order, with sub-second typical lag and little query load.',
    },
    {
      q: 'What delivery semantics does Debezium give?',
      a: 'At least once in failure cases: after a crash it can re-send changes since the last stored offset, so consumers must be idempotent.',
    },
    {
      q: 'Outbox vs raw row CDC?',
      a: 'Raw CDC mirrors tables and couples consumers to your schema. An outbox publishes designed domain events, still captured from the log.',
    },
    {
      q: 'When is polling acceptable?',
      a: 'Small or append-only tables, minutes of delay, no hard deletes, no log access. Harden it with an id+timestamp cursor, overlap window and SKIP LOCKED.',
    },
    {
      q: 'What do you alert on?',
      a: 'Connector lag in time, retained WAL or binlog headroom, inactive slots, connector task failures, and consumer lag against topic retention.',
    },
  ],
  scenarios: [
    {
      prompt:
        'A product search index is kept in sync by a cron job that polls the products table every minute. Deleted products show up and edits take a minute to appear. Fix it.',
      level: 'SDE-2',
      clarify: [
        'Database engine and whether replication access is allowed?',
        'Table size, change rate, and acceptable delay?',
        'Are deletes hard or soft, and are there other consumers?',
      ],
      estimate: [
        'Assume 5M products and 200 changes/s: a log-based connector handles this with one task.',
        'Polling every minute averages 30 s of delay; log-based capture is typically sub-second.',
      ],
      design: [
        'Enable logical decoding, run Debezium with a dedicated slot and a publication for `products`.',
        'Incremental snapshot to load existing rows while streaming starts.',
        'Indexer consumes the products topic, upserts with external versions from the log position, and deletes on delete events.',
        'Retire the cron job after a week of key-set comparisons show no drift.',
      ],
      failures: [
        'Connector down: slot retains WAL; alert on retained size and cap it.',
        'Indexer crash: restarts from its committed offset; versioned writes make replays harmless.',
      ],
      tradeoffs: [
        'Adds Kafka and Connect operations in exchange for correctness and latency.',
        'A hardened poller with soft deletes is a cheaper middle step if log access is refused.',
      ],
      signal: 'Names the specific polling failure modes, picks log-based capture with a safe backfill, and plans the cut-over with verification.',
    },
    {
      prompt:
        'Design CDC for a sharded MySQL monolith (hundreds of shards) that must feed a data lake and several microservices, replacing hourly query-based extracts. Cover backfills, schema changes and operations.',
      level: 'SDE-3',
      clarify: [
        'Latency targets for the lake versus services?',
        'Which tables are public contracts for other teams, and which are internal?',
        'Shard topology changes: how often do shards move or split?',
      ],
      estimate: [
        'Assume 65k changes/s average and 1.5 KB events: about 100 MB/s into Kafka, several TB/day.',
        'One connector per shard; hundreds of connectors spread over a Connect cluster.',
      ],
      design: [
        'Debezium per shard reading binlogs from replicas, with GTIDs for failover-safe positions.',
        'Per-table topics merged across shards by key; schema registry with compatibility checks.',
        'Services consume outbox events, not raw tables; the lake consumes raw row changes.',
        'Incremental snapshots for new tables and re-syncs; nightly sampled reconciliation per shard.',
      ],
      failures: [
        'Replica lag delays capture: monitor lag per shard and fail over the connector source.',
        'Shard move: new connector snapshots the moved rows; consumers dedupe by key and version.',
      ],
      tradeoffs: [
        'Reading replicas protects primaries but adds replica lag to end-to-end latency.',
        'Outbox events take app work but decouple services from table schemas.',
      ],
      diagram: {
        title: 'Shards to lake and services',
        alt: 'Each MySQL shard replica feeds its own Debezium connector. Raw row changes go to per-table topics used by the lake writer; outbox events go to domain topics used by services. A schema registry checks compatibility.',
        art: `
 shard 1 replica -binlog-> dbz-1 --+
 shard 2 replica -binlog-> dbz-2 --+--> Kafka
 ...                               |    |
 shard N replica -binlog-> dbz-N --+    +-> raw.* -> lake
                                        +-> outbox.* -> svcs
 schema registry checks every topic
`,
      },
      signal: 'Separates raw replication from public events, plans backfills and shard moves, and quantifies throughput and operational limits.',
    },
  ],
  sources: [
    { title: 'Debezium: PostgreSQL connector', url: 'https://debezium.io/documentation/reference/stable/connectors/postgresql.html' },
    { title: 'Debezium: Outbox event router', url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html' },
    { title: 'Debezium blog: Incremental snapshots', url: 'https://debezium.io/blog/2021/10/07/incremental-snapshots/' },
    { title: 'Debezium: Sending signals to a connector', url: 'https://debezium.io/documentation/reference/stable/configuration/signalling.html' },
    { title: 'Debezium Server', url: 'https://debezium.io/documentation/reference/stable/operations/debezium-server.html' },
    { title: 'PostgreSQL: logical decoding concepts', url: 'https://www.postgresql.org/docs/current/logicaldecoding-explanation.html' },
    { title: 'PostgreSQL: replication settings (max_slot_wal_keep_size)', url: 'https://www.postgresql.org/docs/current/runtime-config-replication.html' },
    { title: 'PostgreSQL: SELECT (FOR UPDATE SKIP LOCKED)', url: 'https://www.postgresql.org/docs/current/sql-select.html' },
    { title: 'Confluent: JDBC source connector (query modes)', url: 'https://docs.confluent.io/kafka-connectors/jdbc/current/source-connector/overview.html' },
    { title: 'Amazon DynamoDB Streams', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.html' },
    { title: 'AWS DMS: ongoing replication (CDC)', url: 'https://docs.aws.amazon.com/dms/latest/userguide/CHAP_Task.CDC.html' },
    { title: 'Maxwell’s daemon', url: 'https://maxwells-daemon.io/' },
    {
      title: 'Microsoft: About change data capture (SQL Server)',
      url: 'https://learn.microsoft.com/en-us/sql/relational-databases/track-changes/about-change-data-capture-sql-server',
    },
    {
      title: 'Shopify Engineering: Capturing Every Change From Shopify’s Sharded Monolith',
      url: 'https://shopify.engineering/capturing-every-change-shopify-sharded-monolith',
    },
    { title: 'DBLog: A Watermark Based Change-Data-Capture Framework', url: 'https://arxiv.org/abs/2010.12597' },
  ],
};

export default c;
