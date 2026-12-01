import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'db',
  eli5: {
    analogy: 'The bank’s ledger book with a careful clerk',
    story: [
      'Picture a bank branch with one big ledger book. Every deposit and withdrawal is written in it, and the book is the final word on who owns what. If the book says 40, the balance is 40.',
      'The clerk follows strict habits. Before changing a page, they first jot the change in a pocket diary, so a spilled coffee never loses a deposit. Two customers at the counter never see each other’s half-finished changes. A transfer either happens fully or not at all.',
      'The book has an index at the back, so the clerk can find one customer’s page without reading every page. When the book gets too busy, the bank adds copies for reading, but there is still one book that decides.',
      'A relational database is that ledger plus that clerk. The interesting questions are how the pages are stored, how the diary works, and how strictly the clerk keeps customers apart.',
    ],
    mapping: [
      { everyday: 'The ledger book', technical: 'Tables stored as **pages** (8 KB in Postgres, 16 KB in InnoDB) in a heap or a B+tree.' },
      { everyday: 'The pocket diary written first', technical: 'The **write-ahead log (WAL)**: changes are flushed to the log before the data pages.' },
      { everyday: 'The index at the back of the book', technical: '**Indexes**: B+trees, GIN, hash or BRIN structures that map a value to rows.' },
      {
        everyday: 'Customers never seeing half-done changes',
        technical: '**Isolation**, done with **MVCC** (row versions) and locks, at a chosen isolation level.',
      },
      { everyday: 'A transfer is all or nothing', technical: '**Atomicity**: `COMMIT` makes all changes visible together; `ROLLBACK` or a crash undoes them.' },
      { everyday: 'Copies of the book for reading', technical: '**Read replicas** that replay the WAL; one **primary** still accepts writes.' },
    ],
    terms: [
      { term: 'Transaction', means: 'A group of reads and writes that succeed or fail as one unit (ACID: atomic, consistent, isolated, durable).' },
      { term: 'Page', means: 'The fixed-size block the database reads and writes as a unit, usually 8 or 16 KB.' },
      { term: 'WAL (write-ahead log)', means: 'An append-only file of changes that is flushed to disk before a commit is acknowledged.' },
      { term: 'MVCC', means: 'Multi-version concurrency control: keep old row versions so readers see a stable snapshot without blocking writers.' },
      { term: 'Isolation level', means: 'How much one running transaction can see of others: read committed, repeatable read (snapshot) or serializable.' },
      { term: 'Index', means: 'A sorted side structure that finds matching rows without scanning the whole table, at the cost of slower writes.' },
      { term: 'Query planner', means: 'The part that picks how to run a query (which index, which join order) using table statistics.' },
      { term: 'Anomaly', means: 'A wrong result caused by concurrency, such as a lost update or write skew.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One UPDATE from client to durable commit',
      alt: 'A client sends an UPDATE through a connection pooler to a backend process. The parser and planner choose an index. The executor finds the page in the buffer pool, writes a new row version, appends a WAL record, and on COMMIT flushes the WAL with fsync before replying. Dirty pages are written later by the checkpointer, and replicas stream the WAL.',
      art: `
 client --SQL--> pooler --> backend process
                              | 1 parse + plan (stats)
                              v
                   executor: index lookup
                              | 2 page in buffer pool?
             [buffer pool] <--+--miss--> [data files]
                  | 3 write new row version (MVCC)
                  v
            [WAL buffer] --4 COMMIT: fsync--> [WAL on disk]
                                                 |
 client <--5 "COMMIT" ok-------------------------+
            later: checkpointer writes dirty pages
            async: WAL streams to replicas
`,
    },
    layers: [
      {
        layer: 'Memory',
        detail:
          'The **buffer pool** (Postgres `shared_buffers`, InnoDB `innodb_buffer_pool_size`) caches pages. A query that finds its pages in memory takes microseconds; a miss costs an SSD read of roughly 0.1 ms (typical). Watch the cache hit ratio and the working set, not just the total data size.',
      },
      {
        layer: 'Disk',
        detail:
          'Two write streams: the **WAL** (sequential appends, flushed on commit) and the **data files** (random page writes, flushed lazily at checkpoints). Commit latency is roughly one WAL `fsync`. Group commit lets many transactions share one flush.',
      },
      {
        layer: 'Data structure',
        detail:
          'Most OLTP tables and indexes are **B+trees**: wide pages (hundreds of keys each) keep the tree 3–5 levels deep even at billions of rows. InnoDB stores rows inside the primary-key B+tree (clustered); Postgres stores rows in an unordered heap and every index points to a tuple id.',
      },
      {
        layer: 'CPU',
        detail:
          'Parsing and planning cost CPU on every statement; prepared statements and plan caching help. The planner uses statistics (`ANALYZE`) to estimate row counts; a bad estimate picks a bad plan, which is the most common cause of sudden slow queries.',
      },
      {
        layer: 'Protocol',
        detail:
          'A connection is a session with state (transaction, prepared statements, temp tables). Postgres forks one process per connection, so thousands of idle connections waste memory; poolers such as PgBouncer multiplex many clients onto few server connections.',
      },
      {
        layer: 'Control plane',
        detail:
          'HA tools (Patroni, Orchestrator, RDS/Aurora automation) watch the primary, promote a replica on failure, fence the old one and move the write endpoint. Backups are base snapshots plus archived WAL for point-in-time recovery.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Storage engines: how rows live on disk',
      intro:
        'The storage engine decides what a write costs, what a read costs and how much space is wasted. Interviewers expect you to compare B-trees and LSM trees and to know why Postgres and MySQL behave differently.',
      strategies: [
        {
          name: 'B+tree storage engine',
          plain: 'Keep data in a sorted tree of fixed-size pages and change pages in place.',
          how: [
            'Inner pages hold keys and child pointers; leaf pages hold rows or row pointers, linked left to right.',
            'A lookup walks from the root to a leaf: about one page read per level.',
            'An insert into a full leaf splits it in two and adds a key to the parent.',
            'Every change is first recorded in the WAL, then the page is changed in memory and written later.',
          ],
          diagram: {
            title: 'B+tree lookup for key 57',
            alt: 'A root page with keys 40 and 80 points to three inner pages. The search for 57 goes to the middle child, then to the leaf holding 50 to 59. Leaves are linked so range scans walk sideways.',
            art: `
                 [ 40 | 80 ]             root (level 1)
               /      |      \\
        [10|25]   [50|65]   [90|99]      inner (level 2)
                  /  |  \\
        ... <-> [50..59] <-> [60..64] <-> ...   leaves
                   ^ key 57 found: 3 page reads
 lab: ~400 keys/page -> 1e9 rows in 4 levels
`,
          },
          pros: [
            'Predictable, fast point reads and range scans (3–5 page reads, mostly cached).',
            'Mature: decades of tuning in Postgres, MySQL InnoDB, SQL Server and Oracle.',
            'Reads do not need to merge several files.',
          ],
          cons: [
            'Random in-place writes; each small change rewrites a whole page (write amplification).',
            'Page splits and deletes leave pages partly empty (fragmentation, bloat).',
          ],
          useCases: ['General OLTP: orders, users, payments in Postgres or MySQL.', 'Workloads with many reads and range scans per write.'],
          avoidWhen: 'The workload is overwhelmingly writes of small rows at very high rates; an LSM engine absorbs that more cheaply.',
        },
        {
          name: 'LSM-tree storage engine',
          plain: 'Buffer writes in memory, then write them out as sorted immutable files and merge those files in the background.',
          how: [
            'A write goes to the WAL and to an in-memory sorted table (the memtable).',
            'When the memtable is full it is flushed as a sorted file (SSTable) to level 0.',
            'Background **compaction** merges files into larger, non-overlapping levels and drops old versions.',
            'A read checks the memtable, then files from newest to oldest, skipping files with Bloom filters.',
          ],
          diagram: {
            title: 'LSM write and read path',
            alt: 'Writes go to the WAL and memtable, which flushes to level 0 files. Compaction merges level 0 into level 1 and level 1 into level 2. A read checks memtable, then each level, using Bloom filters to skip files.',
            art: `
 write --> [WAL] + [memtable (sorted, RAM)]
                        | flush when full
                        v
 L0:  [sst][sst][sst]        (may overlap)
          \\ compaction (merge sort, drop old)
 L1:  [sst][sst][sst][sst]   (no overlap)
 L2:  [sst][sst][sst][sst][sst][sst] ... ~10x per level
 read: memtable -> L0 -> L1 -> L2, Bloom filter per file
`,
          },
          pros: [
            'Sequential writes: very high write throughput and good SSD wear.',
            'Better compression and less space waste than half-full B-tree pages.',
            'Natural fit for append-heavy and time-ordered data.',
          ],
          cons: [
            'Reads may touch several levels; Bloom filters and caches are essential.',
            'Compaction uses disk bandwidth and CPU in the background; if it falls behind, reads slow down.',
            'Deletes are tombstones that linger until compaction.',
          ],
          useCases: ['RocksDB-based engines and CockroachDB’s Pebble (an LSM engine inspired by RocksDB).', 'Write-heavy event or metrics tables.'],
          avoidWhen: 'The workload is read-heavy with many range scans and modest write rates; a B+tree is simpler to tune.',
        },
        {
          name: 'Heap table with secondary indexes (Postgres)',
          plain: 'Store rows in no particular order and let every index point at the row’s physical location.',
          how: [
            'Rows go wherever there is free space in the table file (the heap).',
            'Each index, including the primary key, stores `key → tuple id (page, slot)`.',
            'An UPDATE writes a new row version; indexes get new entries unless the change qualifies as a HOT (heap-only tuple) update.',
            'VACUUM later removes dead versions and frees space.',
          ],
          diagram: {
            title: 'Heap plus indexes',
            alt: 'A primary key index and an email index both point directly into heap pages using tuple ids. An update writes a new tuple; old tuples become dead until vacuum.',
            art: `
 pk index    : 42 -> (page 7, slot 3)
 email index : a@x -> (page 7, slot 3)
                        |
 heap page 7: [slot1][slot2][slot3 v1 DEAD][slot4 v2 LIVE]
 UPDATE = new version (slot4) + maybe new index entries
 VACUUM later reclaims slot3
`,
          },
          pros: ['Secondary index lookups go straight to the row: one hop.', 'Primary key choice does not affect physical layout or insert cost much.'],
          cons: ['Every non-HOT update touches every index (write amplification).', 'Dead tuples accumulate; VACUUM tuning becomes an operational job.'],
          useCases: ['Postgres tables with many secondary indexes and read-mostly traffic.', 'Tables keyed by random UUIDs, where clustering would fragment.'],
          avoidWhen: 'A table is updated constantly on indexed columns; expect bloat and heavy index churn unless you redesign.',
        },
        {
          name: 'Clustered index (InnoDB)',
          plain: 'Store the rows inside the primary-key tree itself, so rows are physically sorted by primary key.',
          how: [
            'The primary-key B+tree leaves hold the full rows.',
            'Secondary indexes store `key → primary key`, not a physical address.',
            'A secondary lookup therefore does two tree walks: secondary index, then primary key.',
            'Old row versions live in the undo log; the purge thread removes them.',
          ],
          diagram: {
            title: 'Clustered primary key',
            alt: 'The primary key tree holds full rows in its leaves. A secondary index on email returns a primary key, which is then looked up in the clustered tree.',
            art: `
 secondary(email): a@x -> pk 42
                            |
                            v second tree walk
 clustered PK tree leaves: [40 row][41 row][42 row][43 row]
 range scan by PK = sequential leaf pages (fast)
 random UUID PK  = inserts land anywhere (page splits)
`,
          },
          pros: [
            'Range scans by primary key read neighbouring rows from the same pages.',
            'Updates that do not change indexed columns leave secondary indexes alone.',
          ],
          cons: ['Secondary lookups cost two tree walks.', 'Random primary keys (UUIDv4) cause page splits and poor cache locality; prefer increasing keys.'],
          useCases: ['MySQL InnoDB tables accessed by primary key ranges, e.g. `(user_id, created_at)` composite keys.'],
          avoidWhen: 'You need a random, non-sequential primary key on a write-heavy table; consider a time-ordered id instead.',
        },
        {
          name: 'Columnar storage',
          plain: 'Store each column separately so analytic queries read only the columns they need.',
          how: [
            'Values of one column are stored together in compressed blocks.',
            'A query that sums `total` reads only the `total` column, not whole rows.',
            'Vectorized execution processes thousands of values per CPU instruction batch.',
          ],
          diagram: {
            title: 'Row store vs column store',
            alt: 'A row store keeps id, customer, total and status together for each row. A column store keeps all ids together, all totals together and so on, so SUM(total) reads one column.',
            art: `
 row store : [1,ann,30,paid][2,bob,12,paid][3,cy,99,ref]
 column    : id    [1,2,3]
 store       cust  [ann,bob,cy]
             total [30,12,99]   <- SUM(total) reads only this
             status[paid,paid,ref]  (compresses well)
`,
          },
          pros: ['Scans and aggregates over billions of rows are orders of magnitude cheaper.', 'High compression because similar values sit together.'],
          cons: ['Single-row inserts and updates are expensive.', 'Not a system of record for OLTP transactions.'],
          useCases: ['Analytics and reporting copies fed by CDC (ClickHouse, BigQuery, Redshift, DuckDB).'],
          avoidWhen: 'The workload is many small transactional reads and writes of whole rows.',
        },
      ],
    },
    {
      name: 'Durability and recovery: never lose a committed write',
      intro:
        'Durability is a chain: the log, how often it is flushed, and how you rebuild after losing a disk or a region. Each link has a knob that trades latency for safety.',
      strategies: [
        {
          name: 'Write-ahead logging (WAL) with group commit',
          plain: 'Write every change to an append-only log and flush the log before saying "committed".',
          how: [
            'Each change produces a WAL record with a log sequence number (LSN).',
            'On COMMIT the backend waits until the WAL up to its LSN is flushed with `fsync`.',
            'Concurrent commits are batched into one flush (group commit).',
            'After a crash, recovery replays the WAL from the last checkpoint (redo).',
          ],
          diagram: {
            title: 'WAL and crash recovery',
            alt: 'Transactions append records to the WAL with increasing LSNs. Several commits share one fsync. After a crash, recovery starts at the last checkpoint and replays WAL records to rebuild the data pages.',
            art: `
 T1 T2 T3 commit together
   \\  |  /
 WAL: ..|LSN 101|LSN 102|LSN 103|  -> one fsync (group)
 data pages: written later, out of order
 crash!  restart:
   last checkpoint @LSN 90 --replay 90..103--> consistent
 lab: 1 commit/fsync = 500/s; 32/fsync = 16,000/s (model)
`,
          },
          pros: ['Commit cost is one sequential flush, not many random page writes.', 'The same log feeds replication, point-in-time recovery and CDC.'],
          cons: [
            'Commit latency is bounded below by flush latency (network storage adds ~1 ms or more).',
            'Full-page writes after checkpoints and heavy WAL volume cost disk and network.',
          ],
          useCases: ['Every durable relational engine (Postgres WAL, InnoDB redo log, SQLite WAL mode).'],
          avoidWhen: 'Never disable it for data you must keep; for throwaway data use unlogged tables instead.',
        },
        {
          name: 'Asynchronous commit',
          plain: 'Reply "committed" before the log reaches disk, accepting a small window of possible loss on a crash.',
          how: [
            'Set `synchronous_commit = off` per transaction or session (Postgres).',
            'The WAL writer flushes in the background a short time later.',
            'A crash can lose the last fraction of a second of commits, but never corrupts the database.',
          ],
          diagram: {
            title: 'Sync vs async commit',
            alt: 'With synchronous commit the client waits for fsync before getting OK. With asynchronous commit the client gets OK immediately and the flush happens a little later; a crash in between loses that commit.',
            art: `
 sync : COMMIT -> fsync WAL (1-2 ms) -> "OK"
 async: COMMIT -> "OK" ... WAL writer fsyncs later
                     ^ crash here = this commit lost
                       (database stays consistent)
`,
          },
          pros: ['Much lower commit latency for small transactions.', 'Choosable per transaction: keep payments sync, make telemetry async.'],
          cons: ['A crash loses recently acknowledged commits.', 'Easy to enable globally by mistake.'],
          useCases: ['Click tracking, session touches, audit-of-low-value events stored alongside critical data.'],
          avoidWhen: 'The write is money, inventory or anything a user was told is saved.',
        },
        {
          name: 'Point-in-time recovery (base backup + WAL archive)',
          plain: 'Take a full copy now and then, keep every log file in between, and replay up to any moment.',
          how: [
            'Take a base backup (e.g. `pg_basebackup` or a storage snapshot).',
            'Continuously archive WAL segments to object storage (`archive_command`, pgBackRest, WAL-G).',
            'To recover, restore the base backup and replay WAL up to a target time or LSN.',
            'Test restores regularly and alert when archiving fails.',
          ],
          diagram: {
            title: 'PITR timeline',
            alt: 'A base backup on Sunday is followed by continuous WAL segments. To undo a bad DELETE at Wednesday 14:03, restore Sunday’s backup and replay WAL until 14:02.',
            art: `
 Sun base backup  WAL WAL WAL WAL WAL WAL ... (to S3)
 |----------------|---|---|---|---|---|------> time
                                  ^ Wed 14:03 bad DELETE
 restore Sun + replay WAL until 14:02 -> data before mistake
 RPO ~ archive delay; RTO ~ restore + replay time
`,
          },
          pros: ['Recovers from human error, which replicas faithfully copy.', 'Cheap storage in object stores; recovery to any second.'],
          cons: ['Restore time grows with data size and WAL volume since the base backup.', 'Silent archive failures make it useless unless monitored.'],
          useCases: ['Every production system of record; also seeding staging environments.'],
          avoidWhen: 'Never skip it; replicas are not backups.',
        },
      ],
    },
    {
      name: 'Concurrency control and isolation levels',
      intro:
        'Isolation decides which concurrency bugs are possible. Stronger levels prevent more anomalies but cause more waiting or more aborted transactions that the application must retry.',
      strategies: [
        {
          name: 'MVCC (multi-version concurrency control)',
          plain: 'Keep several versions of a row so readers see a consistent snapshot while writers keep working.',
          how: [
            'Each row version is stamped with the transaction that created it (and the one that deleted it).',
            'A transaction takes a **snapshot**: the set of transactions that were committed when it started (or when each statement started).',
            'Readers pick the newest version visible to their snapshot; they never wait for writers.',
            'Old versions are cleaned up later (Postgres VACUUM, InnoDB purge of the undo log).',
          ],
          diagram: {
            title: 'Two versions, two readers',
            alt: 'Row 42 has version one with balance 100 created by transaction 90 and version two with balance 70 created by transaction 120. A reader whose snapshot was taken before 120 committed sees 100; a newer reader sees 70.',
            art: `
 row 42:  v1 bal=100 (xmin=90,  xmax=120)
          v2 bal=70  (xmin=120, xmax=-)
 reader A snapshot before T120 committed -> sees v1 (100)
 reader B snapshot after  T120 committed -> sees v2 (70)
 writers never block readers; VACUUM removes v1 later
`,
          },
          pros: ['Readers and writers do not block each other.', 'Consistent snapshots make long reports and backups possible on a live system.'],
          cons: [
            'Old versions cost space until cleaned up; long transactions block cleanup.',
            'Two writers on the same row still conflict and one must wait or abort.',
          ],
          useCases: ['Default in Postgres, InnoDB, Oracle, SQL Server (snapshot modes), CockroachDB.'],
          avoidWhen: 'You keep transactions open for minutes or hours; version cleanup falls behind and the table bloats.',
        },
        {
          name: 'Read committed isolation',
          plain: 'Each statement sees only data committed before that statement began.',
          how: [
            'A new snapshot is taken for **every statement**, not once per transaction.',
            'Dirty reads (seeing uncommitted data) are impossible.',
            'Two statements in one transaction may see different values (non-repeatable read).',
            'Read-modify-write in application code can lose updates unless you lock or use atomic SQL.',
          ],
          diagram: {
            title: 'Lost update under read committed',
            alt: 'Two transactions both read a balance of 100, each adds 10 in application code, and each writes 110. One update is lost: the balance should be 120.',
            art: `
 T1: SELECT bal -> 100            T2: SELECT bal -> 100
 T1: app computes 110             T2: app computes 110
 T1: UPDATE bal=110; COMMIT
                                  T2: UPDATE bal=110; COMMIT
 final 110, expected 120  (lab: 504 of 1,000 runs)
 fix: UPDATE ... SET bal = bal + 10, or SELECT FOR UPDATE
`,
          },
          pros: ['Low overhead and few aborts; good default for most web requests.', 'Each statement sees fresh data.'],
          cons: ['Lost updates and write skew are possible in read-then-write code.', 'Reports spanning several statements may be inconsistent.'],
          useCases: [
            'Default in Postgres, Oracle and SQL Server; typical CRUD endpoints with atomic `UPDATE ... SET x = x + 1`.',
            'Note: PostgreSQL treats a request for read uncommitted as read committed.',
          ],
          avoidWhen: 'Correctness depends on a value you read earlier in the same transaction staying true.',
        },
        {
          name: 'Repeatable read / snapshot isolation',
          plain: 'The whole transaction sees one frozen snapshot, and a write to a row someone else changed is rejected.',
          how: [
            'The snapshot is taken at the first statement and kept until commit.',
            'If two transactions update the same row, the later one gets a serialization error (first-committer-wins) and must retry.',
            'In Postgres this level is snapshot isolation. Other engines implement repeatable read with different locking details, so read your engine’s docs.',
            'Write skew is still possible: two transactions read overlapping data but write different rows.',
          ],
          diagram: {
            title: 'Write skew under snapshot isolation',
            alt: 'Two doctors are on call. Each transaction checks that two are on call, then takes a different doctor off call. Neither writes the other’s row, so both commit and nobody is on call.',
            art: `
 rule: at least 1 doctor on call (A and B now on call)
 T1: count on call -> 2 ok     T2: count on call -> 2 ok
 T1: UPDATE A off  COMMIT      T2: UPDATE B off  COMMIT
 different rows -> no write conflict -> both commit
 result: 0 on call  (lab: 504 of 1,000 runs at snapshot)
`,
          },
          pros: ['Consistent reads across a whole transaction (reports, exports).', 'Prevents lost updates on the same row in Postgres.'],
          cons: ['Write skew and phantom-based invariants still break.', 'Applications must catch serialization errors and retry.'],
          useCases: [
            'Multi-statement reports, consistent exports, read-modify-write of one row with retry.',
            'Exports that need one snapshot across many tables (Postgres `pg_dump` takes one consistent snapshot).',
          ],
          avoidWhen: 'An invariant spans several rows (on-call rota, seat count, overlapping bookings) and you do not lock or constrain it.',
        },
        {
          name: 'Serializable isolation (SSI)',
          plain: 'The database makes concurrent transactions behave as if they ran one at a time, aborting any that would break that.',
          how: [
            'Postgres serializable uses **serializable snapshot isolation**: snapshot reads plus tracking of read/write dependencies.',
            'If a dangerous cycle of dependencies appears, one transaction is aborted with a serialization failure.',
            'Other engines use strict two-phase locking (hold read and write locks to commit) to reach the same goal.',
            'The application wraps the transaction in a retry loop.',
          ],
          diagram: {
            title: 'SSI stops write skew',
            alt: 'Both transactions read the on-call rows and write different rows. The database detects that each read data the other wrote and aborts one. The retry sees only one doctor on call and refuses.',
            art: `
 T1 reads {A,B} writes A      T2 reads {A,B} writes B
        \\___ rw-dependency cycle detected ___/
 T1 COMMIT ok                  T2 -> ERROR 40001 serialize
 T2 retries: count on call -> 1 -> refuses
 lab: 0 anomalies, 504 aborts retried (of 1,000 runs)
`,
          },
          pros: ['Removes the whole class of concurrency anomalies.', 'Lets you write simple business rules as plain reads and writes.'],
          cons: ['More aborts under contention; every transaction needs retry logic.', 'Some extra CPU and memory to track dependencies.'],
          useCases: ['Bookings, inventory reservation, ledgers and quota checks where an invariant spans rows.', 'CockroachDB defaults to serializable.'],
          avoidWhen: 'A hot row sees very high contention; aborts and retries can collapse throughput, so serialize via a queue or a single atomic UPDATE.',
        },
        {
          name: 'Pessimistic row locking (SELECT FOR UPDATE)',
          plain: 'Lock the rows you are about to change so others wait until you finish.',
          how: [
            '`SELECT ... FOR UPDATE` takes row locks inside the transaction.',
            'Other writers (and other FOR UPDATE readers) on those rows wait.',
            'Locks are released at COMMIT or ROLLBACK; `NOWAIT` or `SKIP LOCKED` change the waiting behaviour.',
            'Always lock rows in a consistent order to avoid deadlocks.',
          ],
          diagram: {
            title: 'Row lock serializes two buyers',
            alt: 'Two buyers want the last seat. The first locks the seat row and books it. The second waits, then sees the seat is taken and fails cleanly.',
            art: `
 T1: SELECT seat 12A FOR UPDATE -> lock granted
 T2: SELECT seat 12A FOR UPDATE -> waits ...
 T1: UPDATE seat 12A sold_to=ann; COMMIT -> lock released
 T2: (wakes) sees sold_to=ann -> "seat taken"
 queue workers: FOR UPDATE SKIP LOCKED picks free jobs
`,
          },
          pros: ['Simple mental model; no retry loop for the common case.', '`SKIP LOCKED` turns a table into a safe job queue.'],
          cons: ['Waiting transactions hold connections; hot rows become a queue.', 'Deadlocks if lock order differs between code paths.'],
          useCases: ['Seat or stock reservation with low to moderate contention.', 'Job tables polled by many workers with `SKIP LOCKED`.'],
          avoidWhen: 'The locked section includes a slow network call; you will hold locks for that whole time.',
        },
        {
          name: 'Optimistic concurrency (version column)',
          plain: 'Do not lock; instead check at write time that nobody changed the row since you read it.',
          how: [
            'Read the row with its `version` number.',
            'Write with `UPDATE ... SET ..., version = version + 1 WHERE id = ? AND version = ?`.',
            'If zero rows were updated, someone else won: reload and retry or show a conflict to the user.',
          ],
          diagram: {
            title: 'Compare-and-set on a version',
            alt: 'Two editors read version 7. The first writes with version equals 7 and succeeds, making it 8. The second writes with version equals 7, matches zero rows and must reload.',
            art: `
 Ann reads doc v7          Bob reads doc v7
 Ann: UPDATE ... WHERE id=9 AND version=7 -> 1 row (v8)
 Bob: UPDATE ... WHERE id=9 AND version=7 -> 0 rows
 Bob: reload v8, merge or retry
`,
          },
          pros: ['No locks held across user think-time or network calls.', 'Works across services and caches (ETags, DynamoDB conditional writes).'],
          cons: ['Under high contention most attempts fail and retry.', 'Every writer must follow the protocol.'],
          useCases: ['Edit forms and REST `If-Match` updates.', 'ORM optimistic locking (`@Version` in JPA, `lock_version` in Rails).'],
          avoidWhen: 'Many writers update the same row every second; use an atomic increment or a queue instead.',
        },
      ],
    },
    {
      name: 'Indexing strategies: finding rows without scanning',
      intro:
        'Indexes are the biggest lever on read latency and a real cost on every write. The skill is matching each index to a specific query: equality columns first, then range or sort columns, then included payload columns.',
      strategies: [
        {
          name: 'Composite B-tree index (leftmost prefix)',
          plain: 'Index several columns together, in an order that matches how you filter and sort.',
          how: [
            'Put equality filters first, then the range or ORDER BY column: `(customer_id, created_at)`.',
            'The index can serve any **leftmost prefix**: `customer_id` alone, or `customer_id` plus `created_at`.',
            'A filter on `created_at` alone usually cannot use it (lab: full table scan).',
            'Check with `EXPLAIN ANALYZE` that the plan uses the index and that estimated rows are close to actual rows.',
          ],
          diagram: {
            title: 'Leftmost prefix rule',
            alt: 'An index sorted by customer id and then created at answers a query for one customer’s latest orders by jumping to that customer and reading backwards. A query on created at alone cannot jump anywhere.',
            art: `
 index (customer_id, created_at) sorted like:
   (41, 09:00) (41, 09:30) (42, 08:10) (42, 11:45) (43, ..)
 WHERE customer_id=42 ORDER BY created_at DESC LIMIT 10
   -> seek to 42, read backwards, stop after 10 rows
 WHERE created_at > x   -> no seek point -> full scan
`,
          },
          pros: ['One index serves filter, sort and LIMIT, so the query stops early.', 'Turns O(N) scans into a seek plus a short range read.'],
          cons: ['Column order matters; the wrong order makes the index useless for some queries.', 'Each index slows every insert and update of its columns.'],
          useCases: ['"Latest N orders for a customer", "messages in a channel by time", tenant-scoped queries `(tenant_id, ...)`.'],
          avoidWhen: 'The leading column has very few distinct values and queries do not filter on it.',
        },
        {
          name: 'Covering index (index-only scan)',
          plain: 'Put every column a query needs into the index so the table is never touched.',
          how: [
            'Add the selected columns to the index, or use `INCLUDE (...)` payload columns in Postgres.',
            'The engine answers from the index alone (index-only scan).',
            'In Postgres this works only for heap pages marked all-visible in the visibility map, so keep VACUUM healthy.',
          ],
          diagram: {
            title: 'Index-only scan',
            alt: 'A normal index scan reads the index and then fetches each row from the table. A covering index already holds the needed total column, so the table fetch is skipped.',
            art: `
 normal : index (cust, time) --> heap fetch per row --> total
 cover  : index (cust, time) INCLUDE (total) --> total
                           no heap fetch (if page all-visible)
 lab: SQLite reports "USING COVERING INDEX"
`,
          },
          pros: ['Removes random table reads; big win for hot, narrow queries.', 'Smaller working set for those queries.'],
          cons: ['Bigger index; more write cost.', 'Easy to over-do; wide covering indexes duplicate the table.'],
          useCases: ['Feeds and list endpoints that return a few columns at high QPS.', 'COUNT and existence checks on large tables.'],
          avoidWhen: 'The query needs most columns of the row; the index becomes a second copy of the table.',
        },
        {
          name: 'Partial index',
          plain: 'Index only the rows a query cares about, such as unprocessed jobs.',
          how: [
            "Add a `WHERE` clause to the index: `CREATE INDEX ... ON jobs (run_at) WHERE status = 'pending'`.",
            'The planner uses it only for queries whose WHERE clause implies the index predicate.',
            'Also enforces conditional uniqueness: a unique index `WHERE deleted_at IS NULL`.',
          ],
          diagram: {
            title: 'Index just the pending jobs',
            alt: 'A jobs table has 50 million done rows and 20 thousand pending rows. A partial index covers only the pending rows, so it stays tiny and hot in memory.',
            art: `
 jobs: 50,000,000 done  +  20,000 pending
 full index on run_at     : 50,020,000 entries
 partial WHERE pending    :      20,000 entries (fits in RAM)
 unique (email) WHERE deleted_at IS NULL -> re-signup allowed
`,
          },
          pros: ['Tiny, cache-resident index for skewed data.', 'Expresses rules like "one active subscription per user".'],
          cons: [
            'Queries must repeat the predicate exactly enough for the planner to match.',
            'Engine support varies (Postgres and SQLite support it; check yours).',
          ],
          useCases: ['Job queues, soft-deleted rows, "active" flags, status-filtered dashboards.'],
          avoidWhen: 'The predicate matches most of the table; a normal index is simpler.',
        },
        {
          name: 'Inverted index (GIN) for JSON, arrays and full text',
          plain: 'Index each element inside a value, so you can ask "which rows contain this tag or word?".',
          how: [
            'A GIN index maps each key, array element or text lexeme to the list of rows that contain it.',
            'Queries use containment or match operators: `tags @> \'{red}\'`, `doc @> \'{"plan":"pro"}\'`, `tsv @@ to_tsquery(...)`.',
            'Inserts are batched in a pending list (`fastupdate`) and merged later.',
          ],
          diagram: {
            title: 'GIN posting lists',
            alt: 'Rows with tag arrays are indexed so that each tag points to the rows containing it. A query for red returns rows 1 and 3 directly.',
            art: `
 row 1 tags {red, sale}     GIN:  red  -> [1, 3]
 row 2 tags {blue}                sale -> [1]
 row 3 tags {red, new}            blue -> [2]
                                  new  -> [3]
 WHERE tags @> '{red}'  -> rows 1, 3 (no scan)
`,
          },
          pros: ['Fast containment and keyword queries inside one database.', 'Avoids a separate search cluster for modest needs.'],
          cons: ['Slower writes and bigger indexes than B-trees.', 'Relevance ranking and typo tolerance are basic compared with a search engine.'],
          useCases: ['JSONB attribute filters, tag search, simple full-text search in Postgres.'],
          avoidWhen: 'You need relevance tuning, facets at scale or fuzzy matching; use a search engine fed by CDC.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Lost update in read-modify-write code',
      plain: 'Two requests read the same value, both change it in application code and both write it back; one change disappears.',
      symptom: 'Counters, balances or stock levels drift from the sum of their events; customers report missing credits.',
      detect: 'Nightly reconciliation of balances against the event or ledger table; alerts when the difference is not zero.',
      prevent:
        'Use atomic SQL (`SET qty = qty - 1 WHERE qty > 0`), `SELECT ... FOR UPDATE`, a version column, or repeatable read with retry on serialization errors.',
      fix: 'Recompute the value from the source of truth (the ledger), then patch the code path and add a concurrency test.',
    },
    {
      name: 'Write skew breaks a multi-row rule',
      plain: 'Each transaction checks a rule across several rows, then changes a different row; together they break the rule.',
      symptom: 'Double-booked rooms, two active subscriptions, nobody on call, or an over-allocated budget, even though every transaction "checked".',
      detect: 'Invariant checks as scheduled queries (e.g. overlapping bookings per room); alerts on any violation.',
      prevent:
        'Use serializable isolation with retry, lock a parent row (`SELECT ... FOR UPDATE` on the room), or make the database enforce it (unique or exclusion constraint such as Postgres `EXCLUDE USING gist`).',
      fix: 'Resolve the conflicting rows with the business, then add the constraint or lock so the rule lives in the database.',
      diagram: {
        title: 'Constraint beats checking in code',
        alt: 'Two transactions each check that a room is free and insert a booking. Without a constraint both succeed; with an exclusion constraint the second insert fails.',
        art: `
 T1: free? yes -> INSERT booking(room 5, 10-11)
 T2: free? yes -> INSERT booking(room 5, 10-11)
 no constraint : both commit -> double booking
 EXCLUDE (room WITH =, slot WITH &&): T2 -> error, retry
`,
      },
    },
    {
      name: 'Deadlock storm from inconsistent lock order',
      plain: 'Two code paths lock the same rows in opposite order; under load they keep blocking each other and the database kills one each time.',
      symptom: 'Bursts of `deadlock detected` (Postgres 40P01) or `ER_LOCK_DEADLOCK` (MySQL 1213) errors and retries during peaks.',
      detect:
        'Count deadlock errors (`pg_stat_database.deadlocks`, `SHOW ENGINE INNODB STATUS`); log lock waits over `deadlock_timeout` with `log_lock_waits`.',
      prevent: 'Lock rows in a fixed order (e.g. ascending id), keep transactions short, avoid user think-time or network calls inside transactions.',
      fix: 'Read the deadlock report to find the two statements, reorder them, and retry deadlock victims idempotently.',
    },
    {
      name: 'Integer primary key exhaustion',
      plain: 'A 32-bit auto-increment id reaches about 2.1 billion and inserts start failing.',
      symptom: 'Sudden insert errors such as "integer out of range" or duplicate-key errors on the primary key, on one busy table.',
      detect: 'Alert when `max(id)` or the sequence value passes 50% and 80% of the type’s maximum; include sequences used by deleted rows.',
      prevent: 'Use `bigint` (64-bit) ids from day one for any table that can grow; review old tables in audits.',
      fix: 'Online migration to bigint: add a new column, backfill in batches, swap with a short lock, or move to a new table with dual writes.',
    },
    {
      name: 'Idle-in-transaction sessions hold locks and old snapshots',
      plain: 'Application code opens a transaction, then waits on something else; the session sits idle but keeps its locks and snapshot.',
      symptom: 'Other writes queue behind a lock, dead rows pile up because cleanup cannot remove versions the old snapshot might need.',
      detect: "Query `pg_stat_activity` for `state = 'idle in transaction'` and old `xact_start`; alert on the oldest transaction age.",
      prevent:
        'Set `idle_in_transaction_session_timeout` and `statement_timeout`; never call external services inside a transaction; use the pooler in transaction mode carefully.',
      fix: 'Terminate the offending sessions (`pg_terminate_backend`), then find and fix the code path that leaves the transaction open.',
    },
    {
      name: 'Silent WAL archive failure fills the disk',
      plain: 'The job that copies WAL files to backup storage keeps failing, so WAL piles up on the primary until the disk is full and writes stop.',
      symptom: 'Disk usage of the WAL directory grows steadily; eventually the database refuses writes or crashes with "No space left on device".',
      detect: 'Alert on `pg_stat_archiver.failed_count` increasing and on age of `last_archived_time`; alert on WAL directory size and free disk.',
      prevent: 'Monitor archiving as a first-class SLO, keep WAL on a volume with headroom, and test restores so a broken archive is noticed.',
      fix: 'Fix the archive target (credentials, bucket, network), let the backlog drain, then take a fresh base backup because PITR coverage had a gap.',
    },
  ],
  matrix: {
    caption: 'Storage, durability, isolation and indexing choices compared (relative; typical OLTP on SSD).',
    rows: [
      {
        strategy: 'B+tree engine',
        latency: 'Low reads, moderate writes',
        consistency: 'Full ACID',
        complexity: 'Low',
        cost: 'Write amplification per page',
        bestFor: 'General OLTP',
      },
      {
        strategy: 'LSM engine',
        latency: 'Low writes, reads vary',
        consistency: 'Full ACID (engine-dependent)',
        complexity: 'Medium (compaction)',
        cost: 'Background I/O',
        bestFor: 'Write-heavy data',
      },
      {
        strategy: 'Columnar',
        latency: 'Fast scans, slow point writes',
        consistency: 'Batch or snapshot',
        complexity: 'Medium',
        cost: 'Low storage',
        bestFor: 'Analytics copies',
      },
      {
        strategy: 'WAL + sync commit',
        latency: '+1 fsync per commit (batched)',
        consistency: 'Durable on ack',
        complexity: 'Low',
        cost: 'Disk flushes',
        bestFor: 'System of record',
      },
      { strategy: 'Async commit', latency: 'Lowest', consistency: 'May lose last ms of commits', complexity: 'Low', cost: 'Risk', bestFor: 'Low-value events' },
      {
        strategy: 'Read committed',
        latency: 'Low',
        consistency: 'No dirty reads; lost update possible',
        complexity: 'Low',
        cost: 'App must use atomic SQL',
        bestFor: 'CRUD defaults',
      },
      {
        strategy: 'Snapshot / repeatable read',
        latency: 'Low',
        consistency: 'Stable snapshot; write skew possible',
        complexity: 'Medium (retries)',
        cost: 'Some aborts',
        bestFor: 'Reports, single-row RMW',
      },
      {
        strategy: 'Serializable (SSI)',
        latency: 'Low to medium',
        consistency: 'Serializable',
        complexity: 'Medium (retries)',
        cost: 'More aborts',
        bestFor: 'Multi-row invariants',
      },
      {
        strategy: 'SELECT FOR UPDATE',
        latency: 'Waits under contention',
        consistency: 'Serialized per row',
        complexity: 'Low',
        cost: 'Held connections',
        bestFor: 'Reservations, job queues',
      },
      {
        strategy: 'Optimistic version',
        latency: 'Low, retries on conflict',
        consistency: 'Detects conflicts',
        complexity: 'Low',
        cost: 'Retries',
        bestFor: 'Edits, low contention',
      },
      {
        strategy: 'Composite/covering index',
        latency: 'Seek + short range',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Slower writes, disk',
        bestFor: 'Hot list queries',
      },
      { strategy: 'Partial index', latency: 'Seek on tiny index', consistency: 'n/a', complexity: 'Low', cost: 'Very small', bestFor: 'Skewed status filters' },
      {
        strategy: 'GIN inverted index',
        latency: 'Fast containment',
        consistency: 'n/a',
        complexity: 'Medium',
        cost: 'Slow writes, big index',
        bestFor: 'JSON, tags, simple FTS',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A **single-node** relational database is not a distributed system, so CAP does not choose anything for it: it is consistent and is simply down when the node is down.',
      'Once you add replicas, the **replication mode** decides: async replicas keep the primary available during a partition but can lose acknowledged writes on failover; synchronous or quorum commit stays consistent but blocks writes when replicas are unreachable.',
      '**PACELC:** without partitions you still trade latency for consistency. Reading a replica is faster and cheaper but may be stale; reading the primary is fresh but adds load.',
      'Distributed SQL (Spanner, CockroachDB) chooses consistency: a range without a Raft/Paxos majority stops serving writes rather than diverge.',
    ],
  },
  tools: [
    {
      name: 'PostgreSQL',
      type: 'Open source',
      pickWhen: 'Default choice for new OLTP: rich SQL, JSONB, GIN/GiST, partial indexes, strong extension ecosystem.',
      avoidWhen: 'You need horizontal write scaling out of the box or tens of thousands of direct connections without a pooler.',
    },
    {
      name: 'MySQL (InnoDB)',
      type: 'Open source',
      pickWhen: 'Huge operational know-how, clustered primary keys, mature replication and Vitess for sharding.',
      avoidWhen: 'You depend on partial indexes, rich JSON indexing or transactional DDL.',
    },
    {
      name: 'SQLite',
      type: 'Library',
      pickWhen: 'Embedded, single-writer apps, tests, edge devices and read-heavy local data.',
      avoidWhen: 'Many concurrent writers or network clients.',
    },
    {
      name: 'Amazon Aurora / Amazon RDS',
      type: 'Managed cloud',
      pickWhen: 'You want managed Postgres/MySQL with automated backups, failover and (Aurora) a distributed storage layer.',
      avoidWhen: 'You need extensions or tuning knobs the service does not expose, or the cost of IOPS-heavy workloads is a concern.',
    },
    {
      name: 'Google Cloud Spanner',
      type: 'Managed cloud',
      pickWhen: 'Global, externally consistent SQL with horizontal scale and you accept its data-modeling rules.',
      avoidWhen: 'A single-region Postgres fits; consensus adds write latency and cost.',
    },
    {
      name: 'CockroachDB / YugabyteDB',
      type: 'Open source',
      pickWhen: 'Postgres-compatible distributed SQL with serializable transactions and automatic range splitting.',
      avoidWhen: 'Low-latency single-row writes on one node matter more than horizontal scale.',
    },
    {
      name: 'PgBouncer',
      type: 'Open source',
      pickWhen: 'Many app instances need to share a small pool of Postgres connections (transaction pooling).',
      avoidWhen: 'You rely on session state such as session-level prepared statements or advisory locks without checking support.',
    },
    {
      name: 'pgBackRest / WAL-G',
      type: 'Open source',
      pickWhen: 'Base backups plus WAL archiving to object storage for point-in-time recovery.',
      avoidWhen: 'A managed service already does PITR and you would only duplicate it.',
    },
  ],
  companies: [
    {
      company: 'GitHub',
      what: 'Runs MySQL as its relational database of choice: 1,200+ hosts, 300+ TB of data and 5.5 million queries per second across 50+ clusters, each a primary plus replicas, partitioned with horizontal and vertical sharding. Upgraded the fleet from MySQL 5.7 to 8.0 cluster by cluster while keeping the ability to roll back.',
      source: { title: 'Upgrading GitHub.com to MySQL 8.0', url: 'https://github.blog/engineering/infrastructure/upgrading-github-com-to-mysql-8-0/' },
    },
    {
      company: 'Figma',
      what: 'Its database stack grew almost 100x since 2020. It went from a single Postgres on the largest RDS instance to vertically partitioned databases, then horizontally sharded its fastest-growing tables because multi-terabyte tables hurt vacuum reliability and approached RDS IOPS limits.',
      source: {
        title: 'How Figma’s databases team lived to tell the scale',
        url: 'https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/',
      },
    },
  ],
  lab: {
    title: 'Indexes, atomicity and isolation anomalies, measured',
    goal: 'Use Python’s built-in `sqlite3` to see how index design changes the query plan and how a transaction rolls back, then run a small MVCC simulator to count lost updates and write skew under read committed, snapshot and serializable. The simulator is a simplified teaching model, not a real engine.',
    prereqs: ['Python 3.8 or newer (standard library only; `sqlite3` is built in).', 'Under one second of CPU.'],
    file: {
      name: 'db_lab.py',
      code: `# Relational database behaviours, measured with the built-in sqlite3 module
# plus a tiny MVCC simulator (a teaching model, not a real engine).
import sqlite3, random, math

def plan(cur, sql, args=()):
    rows = cur.execute("EXPLAIN QUERY PLAN " + sql, args).fetchall()
    d = " ".join(str(r[-1]) for r in rows).upper()
    if "COVERING INDEX" in d:
        return "index-only (covering index)"
    if "INDEX" in d:
        return "index search + table lookup"
    return "full table scan"

db = sqlite3.connect(":memory:")
cur = db.cursor()
cur.execute("CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_id INT, created_at INT, status TEXT, total INT)")
rnd = random.Random(7)
rows = [(i, rnd.randint(1, 5000), 1700000000 + i * 30, rnd.choice(["paid", "paid", "paid", "refunded"]), rnd.randint(5, 500)) for i in range(1, 100001)]
cur.executemany("INSERT INTO orders VALUES (?,?,?,?,?)", rows)
db.commit()

q1 = "SELECT total FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10"
q2 = "SELECT created_at, total FROM orders WHERE customer_id = ? ORDER BY created_at DESC LIMIT 10"
q3 = "SELECT total FROM orders WHERE created_at > ?"
print("1) Index choice on 100,000 orders (plans from SQLite EXPLAIN QUERY PLAN)")
print("no index, by customer          : " + plan(cur, q1, (42,)))
cur.execute("CREATE INDEX idx_cust_time ON orders (customer_id, created_at)")
print("index (customer_id, created_at): " + plan(cur, q1, (42,)))
cur.execute("CREATE INDEX idx_cover ON orders (customer_id, created_at, total)")
print("covering index adds total      : " + plan(cur, q2, (42,)))
cur.execute("DROP INDEX idx_cover")
print("filter on created_at only      : " + plan(cur, q3, (1700000000,)) + "  (leftmost-prefix rule)")

print()
print("2) Atomicity: a transfer that crashes half-way")
cur.execute("CREATE TABLE acct (id INT PRIMARY KEY, bal INT CHECK (bal >= 0))")
cur.executemany("INSERT INTO acct VALUES (?,?)", [(1, 100), (2, 100)])
db.commit()
try:
    with db:
        db.execute("UPDATE acct SET bal = bal - 80 WHERE id = 1")
        raise RuntimeError("app crashed before crediting account 2")
except RuntimeError as e:
    print("error: %s" % e)
print("balances after rollback: %s, total %d" % (db.execute("SELECT bal FROM acct ORDER BY id").fetchall(), db.execute("SELECT SUM(bal) FROM acct").fetchone()[0]))
try:
    with db:
        db.execute("UPDATE acct SET bal = bal - 150 WHERE id = 1")
except sqlite3.IntegrityError as e:
    print("constraint stops overdraft: %s" % e)

print()
print("3) Isolation anomalies, simulated with 1,000 random interleavings")
def run(level, kind, rng):
    # two transactions T1, T2; each does read then write; interleave steps randomly
    store = {"bal": 100, "a_on": 1, "b_on": 1}
    version = {k: 0 for k in store}
    order = [(1, "r"), (2, "r"), (1, "w"), (2, "w")] if rng.random() < 0.5 else [(1, "r"), (1, "w"), (2, "r"), (2, "w")]
    if rng.random() < 0.5:
        order = [(2 if t == 1 else 1, s) for t, s in order]
    snap, seen, aborted = {}, {}, set()
    for t, s in order:
        if s == "r":
            snap[t] = dict(store)
            seen[t] = dict(version)
        else:
            if kind == "lost_update":
                keys_w = ["bal"]
                new = {"bal": snap[t]["bal"] + 10}
                keys_r = ["bal"]
            else:
                mine = "a_on" if t == 1 else "b_on"
                keys_w = [mine]
                keys_r = ["a_on", "b_on"]
                on = snap[t]["a_on"] + snap[t]["b_on"]
                new = {mine: 0} if on >= 2 else {}
            if level == "snapshot" and any(version[k] != seen[t][k] for k in keys_w):
                aborted.add(t)
                continue
            if level == "serializable" and any(version[k] != seen[t][k] for k in keys_r):
                aborted.add(t)
                continue
            for k, v in new.items():
                store[k] = v
                version[k] += 1
    return store, aborted

for kind in ("lost_update", "write_skew"):
    for level in ("read committed", "snapshot", "serializable"):
        rng = random.Random(11)
        bad = aborts = 0
        for _ in range(1000):
            st, ab = run(level, kind, rng)
            aborts += len(ab)
            if kind == "lost_update" and not ab and st["bal"] != 120:
                bad += 1
            if kind == "write_skew" and st["a_on"] + st["b_on"] == 0:
                bad += 1
        print("%-11s | %-14s | anomalies %4d | aborts to retry %4d" % (kind, level, bad, aborts))

print()
print("4) B+tree depth: page reads to find 1 row (8 KB pages, ~400 keys per page, assumption)")
for n in (1e6, 1e9, 1e12):
    print("%17s rows -> %d levels" % ("{:,}".format(int(n)), math.ceil(math.log(n) / math.log(400))))

print()
print("5) WAL group commit (model: one fsync = 2 ms, assumption)")
for batch in (1, 8, 32):
    print("commits per fsync %2d -> max %6d commits/s per WAL" % (batch, int(batch * 1000 / 2)))
print("done")`,
    },
    run: 'python3 db_lab.py',
    expect: [
      'no index, by customer          : full table scan',
      'covering index adds total      : index-only (covering index)',
      'total 200',
      'constraint stops overdraft',
      'lost_update | read committed | anomalies  504',
      'write_skew  | snapshot       | anomalies  504',
      'write_skew  | serializable   | anomalies    0',
      '1,000,000,000 rows -> 4 levels',
      'done',
    ],
    sample: `1) Index choice on 100,000 orders (plans from SQLite EXPLAIN QUERY PLAN)
no index, by customer          : full table scan
index (customer_id, created_at): index search + table lookup
covering index adds total      : index-only (covering index)
filter on created_at only      : full table scan  (leftmost-prefix rule)
2) Atomicity: a transfer that crashes half-way
error: app crashed before crediting account 2
balances after rollback: [(100,), (100,)], total 200
3) Isolation anomalies, simulated with 1,000 random interleavings
lost_update | read committed | anomalies  504 | aborts to retry    0
lost_update | snapshot       | anomalies    0 | aborts to retry  504
lost_update | serializable   | anomalies    0 | aborts to retry  504
write_skew  | read committed | anomalies  504 | aborts to retry    0
write_skew  | snapshot       | anomalies  504 | aborts to retry    0
write_skew  | serializable   | anomalies    0 | aborts to retry  504
4) B+tree depth: page reads to find 1 row (8 KB pages, ~400 keys per page, assumption)
        1,000,000 rows -> 3 levels
    1,000,000,000 rows -> 4 levels
1,000,000,000,000 rows -> 5 levels
5) WAL group commit (model: one fsync = 2 ms, assumption)
commits per fsync  1 -> max    500 commits/s per WAL
commits per fsync  8 -> max   4000 commits/s per WAL
commits per fsync 32 -> max  16000 commits/s per WAL
done`,
    observe: [
      'Without an index, "latest 10 orders for customer 42" is a **full table scan**. The composite index `(customer_id, created_at)` turns it into a seek, and adding `total` makes it **index-only**.',
      'The same composite index does nothing for a filter on `created_at` alone: the **leftmost-prefix rule**.',
      'The crashed transfer leaves both balances at 100: the debit was rolled back, so money was not lost. A `CHECK` constraint rejects an overdraft no matter which code path tries it.',
      'In about half the random interleavings the two transactions overlap. Read committed loses an update or breaks the on-call rule in every overlap (504). Snapshot isolation fixes the lost update but **not write skew**; serializable fixes both by aborting one transaction, which the app must retry.',
      'B+tree depth grows with the logarithm of row count: a million times more rows adds only two levels. Group commit turns one 2 ms flush into many commits.',
    ],
    tryNext: [
      'Change `q3` to also filter `customer_id = 42` and confirm the plan switches to an index search.',
      'In `run()`, make the write in `lost_update` read the current store value instead of the snapshot (like `SET bal = bal + 10`) and watch read committed anomalies drop to 0.',
      'Change 400 keys per page to 100 (bigger keys) and see how depth grows.',
      'Run the same transfer in Postgres with `BEGIN ISOLATION LEVEL SERIALIZABLE` in two `psql` windows and reproduce error 40001.',
    ],
    realTool: {
      title: 'Optional: reproduce write skew in real Postgres (Docker)',
      prereqs: ['Docker.', 'Two terminal windows.'],
      files: [
        {
          name: 'setup.sql',
          lang: 'sql',
          code: `CREATE TABLE oncall (doctor text PRIMARY KEY, on_call bool);
INSERT INTO oncall VALUES ('alice', true), ('bob', true);
-- In BOTH sessions run, step by step, interleaved:
--   BEGIN ISOLATION LEVEL REPEATABLE READ;
--   SELECT count(*) FROM oncall WHERE on_call;   -- both see 2
--   UPDATE oncall SET on_call = false WHERE doctor = 'alice';  -- session 1
--   UPDATE oncall SET on_call = false WHERE doctor = 'bob';    -- session 2
--   COMMIT;  -- both succeed: write skew
-- Repeat with SERIALIZABLE: the second COMMIT fails with SQLSTATE 40001.`,
        },
      ],
      run: [
        'docker run -d --name pg -e POSTGRES_PASSWORD=pw postgres:16',
        'docker exec -i pg psql -U postgres < setup.sql',
        'docker exec -it pg psql -U postgres   (open twice and interleave)',
        'docker rm -f pg',
      ],
      expected: [
        'Under REPEATABLE READ both commits succeed and `SELECT count(*) FROM oncall WHERE on_call` returns 0.',
        'Under SERIALIZABLE one transaction fails with `could not serialize access due to read/write dependencies among transactions`.',
      ],
    },
  },
  math: {
    question:
      'Size a single Postgres primary for an orders service: peak 600 write transactions/s, 12,000 read queries/s, about 50 new orders/s on average. Keep 7 days of WAL for point-in-time recovery. What WAL rate, storage per year, hot set and connection pool do you plan for?',
    assumptions: [
      'Each write transaction produces about 2 KB of WAL including index changes (approximation; measure with `pg_stat_wal`).',
      'Average write rate is half of peak (assumption).',
      'Each order row plus its share of indexes takes about 1 KB on disk (approximation).',
      'Read queries take about 2 ms of server time on average (assumption from `pg_stat_statements`).',
      'The hot set is the last 90 days of orders; older orders are rarely read.',
      'Run the connection pool at about 70% busy at peak.',
    ],
    steps: [
      { say: 'Peak WAL rate', expr: '600 * 2 / 1000', value: 1.2, unit: 'MB/s' },
      { say: 'WAL per day at half the peak rate', expr: 's1 * 0.5 * 86400 / 1000', value: 51.84, unit: 'GB/day' },
      { say: 'WAL kept for 7 days of PITR', expr: 's2 * 7', value: 362.88, unit: 'GB' },
      { say: 'New orders per year', expr: '50 * 86400 * 365', value: 1576800000, unit: 'rows' },
      { say: 'Table plus index growth per year', expr: 's4 * 1000 / 1e12', value: 1.5768, unit: 'TB' },
      { say: 'Hot set: last 90 days', expr: 's5 * 90 / 365', value: 0.3888, unit: 'TB' },
      { say: 'Busy server connections at peak (Little’s law: rate x time)', expr: '12000 * 0.002', value: 24, unit: 'connections' },
      { say: 'Pool size at 70% target (round up to 35)', expr: 's7 / 0.7', value: 34.29, unit: 'connections' },
    ],
    answer:
      'WAL is only about **1.2 MB/s** at peak; storage grows about **1.6 TB per year** plus about **0.36 TB** of retained WAL, so plan 3–4 TB of disk for the first year with headroom. The hot set is about **390 GB**, so a primary with roughly 256–512 GB RAM keeps most of it cached (approximation). A PgBouncer pool of about **35 server connections** serves 12,000 queries/s, no matter how many app pods connect.',
    sanity:
      '24 busy connections is below a typical 32-core primary, so CPU is not the first limit; storage growth is. Partition `orders` by month so old partitions can be detached and archived before the table reaches several TB, the size at which Figma reported vacuum trouble.',
  },
  practice: [
    {
      q: 'Two requests each run `SELECT stock` then `UPDATE stock = <value - 1>` from application code at read committed. Stock sometimes goes wrong. Simplest fix?',
      options: [
        'Add an index on stock',
        'Use a single atomic `UPDATE ... SET stock = stock - 1 WHERE stock > 0`',
        'Increase the connection pool',
        'Read from a replica',
      ],
      answer: 1,
      why: 'The bug is a lost update in read-modify-write code. An atomic UPDATE (or a row lock) makes the check and the change one step.',
    },
    {
      q: 'An on-call rota requires at least one doctor. Each transaction checks the count, then sets one doctor off duty. It runs at repeatable read in Postgres. What can happen?',
      options: ['Nothing; repeatable read prevents it', 'A dirty read', 'Write skew: both commit and nobody is on call', 'A deadlock every time'],
      answer: 2,
      why: 'Snapshot isolation only rejects writes to the same row. The two transactions write different rows, so both commit. Use serializable or lock a shared row.',
    },
    {
      q: "Query: `WHERE tenant_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 20`. Best single index?",
      options: ['(created_at)', '(status, created_at, tenant_id)', '(tenant_id)', '(tenant_id, status, created_at)'],
      answer: 3,
      why: 'Equality columns first (tenant_id, status), then the sort column, so the engine seeks and reads 20 entries in order.',
    },
    {
      q: 'An engineer deletes 2 million rows by mistake. Replicas copied the delete within a second. How do you recover?',
      options: ['Point-in-time recovery from a base backup plus WAL to just before the delete', 'Promote a replica', 'Run VACUUM FULL', 'Restart the primary'],
      answer: 0,
      why: 'Replicas replay mistakes. PITR restores a backup and replays WAL up to a chosen time, then you copy the missing rows back.',
    },
    {
      q: 'A write-heavy metrics table ingests 200,000 small rows/s and is rarely updated. Which engine family fits best?',
      options: [
        'B+tree heap with five secondary indexes',
        'Columnar store as the system of record for row updates',
        'An LSM-tree engine (e.g. RocksDB-based) with few indexes',
        'SQLite',
      ],
      answer: 2,
      why: 'LSM engines turn writes into sequential appends and merge later, which suits high-rate inserts. Index count is the other big lever.',
    },
  ],
  rapidFire: [
    {
      q: 'B-tree or LSM tree?',
      a: 'B-tree for read-heavy OLTP with range scans and predictable latency; LSM for write-heavy workloads where sequential writes and compression matter, at the cost of compaction and multi-level reads.',
    },
    {
      q: 'What does the WAL buy you?',
      a: 'Durable commits with one sequential flush, crash recovery by replay, and a single ordered change stream that feeds replicas, PITR and CDC.',
    },
    {
      q: 'Read committed vs repeatable read vs serializable?',
      a: 'Read committed: a fresh snapshot per statement, lost updates possible in app code. Repeatable read (snapshot): one snapshot per transaction, write skew possible. Serializable: as if one at a time; the app must retry aborts.',
    },
    {
      q: 'Why can an index make writes slower?',
      a: 'Every insert and every update of an indexed column must also change each index B+tree, adding page writes, WAL and possible page splits.',
    },
    {
      q: 'How do you stop two users booking the same seat?',
      a: 'Let the database enforce it: a unique or exclusion constraint, or `SELECT ... FOR UPDATE` on the seat row, or serializable isolation with retry. Checks in application code alone race.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the relational schema and indexes for a ticket-booking service where thousands of users race for the same seats.',
      level: 'SDE-2',
      clarify: [
        'Seat map per event: assigned seats or general admission counts?',
        'Hold-then-pay flow: how long may a seat be held before payment?',
        'Peak: how many concurrent buyers on one popular event?',
      ],
      estimate: [
        'Popular on-sale: ~50,000 buyers in the first minute for 20,000 seats (assumption), so ~800 hold attempts/s.',
        'Each hold is one short transaction (~2 ms); one primary handles it if contention is per seat, not per event.',
      ],
      design: [
        '`seats(event_id, seat_id, status, held_by, hold_expires_at, version)` with primary key `(event_id, seat_id)`.',
        "Hold with one atomic statement: `UPDATE seats SET status='held', held_by=?, hold_expires_at=now()+interval '10 min' WHERE event_id=? AND seat_id=? AND status='free'`; 1 row = success.",
        "Partial index `(event_id, hold_expires_at) WHERE status = 'held'` for the expiry sweeper using `FOR UPDATE SKIP LOCKED`.",
        'Payment writes an `orders` row and flips the seat to sold in one transaction; an idempotency key prevents double charge.',
      ],
      failures: [
        'Counting free seats per event in a single "event" row would make that row a hot lock: keep contention per seat.',
        'Sweeper and payment race on an expiring hold: both use conditional updates on `status` and `held_by`.',
      ],
      tradeoffs: [
        'Atomic conditional UPDATE instead of serializable isolation: fewer aborts, but each rule must be written carefully.',
        'Holds add complexity (sweeper), but avoid charging cards for seats that are gone.',
      ],
      signal:
        'Puts the invariant in the database with conditional writes and constraints, keeps lock scope tiny (one seat), and handles expiry with SKIP LOCKED.',
    },
    {
      prompt:
        'A 6 TB Postgres primary is near its limits: p99 latency is rising, VACUUM cannot keep up on two hot tables, and the instance is already the largest available. Plan the next 2 years.',
      level: 'SDE-3',
      clarify: [
        'Which resource is saturated: CPU, IOPS, WAL volume, connections or vacuum throughput?',
        'Which tables drive load and growth? Are reads or writes the problem?',
        'RPO/RTO targets and appetite for a new database technology?',
      ],
      estimate: [
        'From `pg_stat_statements`: e.g. top 10 queries = 70% of time (typical); fix those first.',
        'Hot tables growing ~150 GB/month (assumption): 2 years = ~3.6 TB more on those tables alone.',
      ],
      design: [
        'Quick wins: fix top queries and indexes, PgBouncer transaction pooling, move read-only traffic and reports to replicas or a CDC-fed warehouse.',
        'Tune autovacuum per hot table (`autovacuum_vacuum_scale_factor`, cost limits) and partition append-heavy tables by time so old partitions are detached instead of vacuumed.',
        'Vertical partitioning: move groups of unrelated tables to their own databases (Figma’s first step).',
        'Then horizontal sharding of the hottest tables by a key present in most queries, through a routing layer, rolled out table by table.',
      ],
      failures: [
        'Cross-database joins appear after vertical splits: find them first in query logs and replace with application joins or denormalised columns.',
        'Long transactions during migration block vacuum: set `idle_in_transaction_session_timeout` and watch the oldest `xmin`.',
      ],
      tradeoffs: [
        'Staying on Postgres keeps team expertise (Figma’s reason) versus adopting distributed SQL with higher latency and migration risk.',
        'Partitioning and vertical splits buy time cheaply; sharding buys scale but makes every cross-shard query and transaction harder.',
      ],
      diagram: {
        title: 'Scaling ladder for a relational primary',
        alt: 'A ladder from cheapest to most complex: tune queries and indexes, add a pooler and replicas, partition tables by time, split tables into separate databases, and finally shard the hottest tables horizontally.',
        art: `
 5 horizontal sharding of hottest tables   (most cost)
 4 vertical split: table groups -> own DBs
 3 time partitions; detach/archive old data
 2 pooler + read replicas + CDC to warehouse
 1 fix top queries, indexes, autovacuum     (cheapest)
 climb only as far as the measured bottleneck needs
`,
      },
      signal:
        'Starts from measurements, climbs the cheapest rungs first, names the exact Postgres knobs, and treats sharding as a staged, reversible migration rather than the first answer.',
    },
  ],
  sources: [
    { title: 'PostgreSQL: Transaction isolation', url: 'https://www.postgresql.org/docs/current/transaction-iso.html' },
    { title: 'PostgreSQL: Write-ahead logging (WAL)', url: 'https://www.postgresql.org/docs/current/wal-intro.html' },
    { title: 'PostgreSQL: Asynchronous commit', url: 'https://www.postgresql.org/docs/current/wal-async-commit.html' },
    { title: 'PostgreSQL: Continuous archiving and point-in-time recovery', url: 'https://www.postgresql.org/docs/current/continuous-archiving.html' },
    { title: 'PostgreSQL: Index-only scans and covering indexes', url: 'https://www.postgresql.org/docs/current/indexes-index-only-scans.html' },
    { title: 'PostgreSQL: Partial indexes', url: 'https://www.postgresql.org/docs/current/indexes-partial.html' },
    { title: 'PostgreSQL: GIN indexes', url: 'https://www.postgresql.org/docs/current/gin.html' },
    { title: 'PostgreSQL: Explicit locking and deadlocks', url: 'https://www.postgresql.org/docs/current/explicit-locking.html' },
    { title: 'PostgreSQL: Routine vacuuming', url: 'https://www.postgresql.org/docs/current/routine-vacuuming.html' },
    { title: 'RocksDB overview (memtable, SST files, compaction)', url: 'https://github.com/facebook/rocksdb/wiki/RocksDB-Overview' },
    { title: 'CockroachDB: storage layer (Pebble, MVCC)', url: 'https://www.cockroachlabs.com/docs/stable/architecture/storage-layer' },
    { title: 'CockroachDB: transactions (SERIALIZABLE by default)', url: 'https://www.cockroachlabs.com/docs/stable/transactions.html' },
    {
      title: 'Percona: Tuning InnoDB primary keys (clustered index, secondary indexes store the PK)',
      url: 'https://www.percona.com/blog/tuning-innodb-primary-keys/',
    },
    { title: 'SQLite: Partial indexes', url: 'https://www.sqlite.org/partialindex.html' },
    { title: 'PgBouncer: pooling modes', url: 'https://www.pgbouncer.org/features.html' },
  ],
};

export default c;
