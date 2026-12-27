import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'db-basics',
  phase: 'fundamentals',
  title: 'Database basics',
  minutes: 40,
  hook: 'Almost every design stores state. Knowing how indexes and transactions work tells you which store fits and what it will cost.',
  analogy:
    'A database is a library. Tables are shelves of books, the primary key is the call number, and an index is the card catalog that lets you find a book without walking every shelf.',
  plain: [
    'A relational database stores data in **tables**. Each **row** is one record and each column is one field. The **primary key** is a column (or set of columns) that uniquely identifies a row, like `user_id`. Without an index, finding a row means scanning the whole table. An **index** is a separate sorted structure that points to rows, so lookups take a few steps instead of millions.',
    'Two index designs dominate. A **B-tree** keeps keys sorted in fixed-size pages and updates them in place; it gives fast reads and range scans and is the default in PostgreSQL and MySQL. An **LSM tree** first buffers writes in memory, then flushes sorted files to disk and merges them in the background (**compaction**). LSM trees take writes faster, but a read may check several files. Cassandra and RocksDB use LSM trees. Every index speeds reads but slows writes, because each write must update it too.',
    'A **transaction** groups several changes so they all happen or none do. The **ACID** promise: Atomic (all or nothing), Consistent (rules like foreign keys hold), Isolated (concurrent transactions do not see each other half-done) and Durable (committed data survives a crash, thanks to a write-ahead log). **Isolation levels** trade safety for speed: Read Committed is a common default, Serializable is the strictest and slowest.',
    'A simple decision rule: start with **SQL** when data is relational, you need joins, transactions or flexible queries, and it fits on one primary with replicas. Pick **NoSQL** (key-value, document, wide-column) when access is by known keys, you need huge write throughput or easy horizontal scale, and you can live without joins. **Normalization** stores each fact once (fewer anomalies); **denormalization** copies data to make reads fast (more work to keep copies in sync).',
  ],
  terms: [
    { term: 'Primary key', means: 'The column or columns that uniquely identify each row, such as `order_id`.' },
    { term: 'Index', means: 'A separate sorted structure that lets the database find rows by a column without scanning the whole table.' },
    { term: 'B-tree', means: 'A balanced tree of sorted pages, updated in place. Fast point reads and range scans; the default in most SQL databases.' },
    { term: 'LSM tree', means: 'Log-structured merge tree: writes go to memory, then to sorted files merged in the background. Fast writes, slower reads.' },
    { term: 'ACID', means: 'Atomicity, Consistency, Isolation, Durability: the safety promises of a database transaction.' },
    { term: 'Isolation level', means: 'How much concurrent transactions can see of each other, from Read Committed (weaker) to Serializable (strongest).' },
    { term: 'Write-ahead log', means: 'An append-only log the database writes before changing data files, so it can recover after a crash.' },
    { term: 'Denormalization', means: 'Storing copies of data in several places so reads avoid joins, at the cost of keeping copies in sync.' },
  ],
  figures: [
    {
      diagram: {
        type: 'compare',
        title: 'B-tree vs LSM tree',
        columns: [
          {
            name: 'B-tree',
            tone: 'info',
            points: ['Sorted pages, updated in place', 'Read: walk about 3–4 levels', 'Write: rewrite a page plus WAL', 'Great for reads and range scans', 'PostgreSQL, MySQL InnoDB'],
          },
          {
            name: 'LSM tree',
            tone: 'violet',
            points: ['Writes buffered in memory, then flushed', 'Sorted files merged by compaction', 'Very high write throughput', 'Reads may check several files', 'Cassandra, RocksDB, ScyllaDB'],
          },
        ],
        caption: 'B-trees favor reads; LSM trees favor writes. Both are sorted, so both do range scans.',
      },
      words: [
        'A B-tree is like a sorted phone book split into pages; you jump down a few levels to the right page.',
        'To change a value it rewrites that page on disk, which costs random writes.',
        'An LSM tree just appends writes to memory and flushes big sorted files, which is cheap.',
        'The price is paid later: background compaction, and reads that may look in several files.',
      ],
    },
    {
      diagram: {
        type: 'layers',
        title: 'Inside a relational database',
        layers: [
          { name: 'Query layer', tone: 'accent', items: ['SQL parser', 'Query planner', 'Join and sort operators'] },
          { name: 'Transactions', tone: 'info', items: ['Locks or MVCC versions', 'Isolation level rules', 'Commit and rollback'] },
          { name: 'Storage engine', tone: 'violet', items: ['Table pages', 'B-tree indexes', 'Buffer cache in RAM'] },
          { name: 'Durability', tone: 'ok', items: ['Write-ahead log (WAL)', 'fsync to disk', 'Replication from the log'] },
        ],
      },
      words: [
        'Your SQL is parsed and the planner picks a plan, for example which index to use.',
        'The transaction layer decides what each transaction may see and holds locks or row versions.',
        'The storage engine reads pages, mostly from its RAM cache, and walks indexes.',
        'Every change goes to the write-ahead log first; replicas copy that same log.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'A primary key uniquely identifies a row; an index is a sorted side structure that avoids full table scans.',
      why: 'Missing indexes are the most common cause of slow queries as data grows.',
      kw: ['primary key', 'index', 'full scan', 'table scan'],
    },
    {
      text: 'B-trees update sorted pages in place and favor reads; LSM trees buffer and merge files and favor writes.',
      why: 'Choosing a store with the wrong engine for a write-heavy or read-heavy load wastes hardware.',
      kw: ['b-tree', 'lsm', 'compaction', 'write-heavy'],
    },
    {
      text: 'Every extra index speeds some reads but slows every write and uses disk.',
      why: 'Indexing every column can cut write throughput sharply.',
      kw: ['write amplification', 'index cost', 'slower writes'],
    },
    {
      text: 'ACID: atomic all-or-nothing, consistent rules, isolated concurrency, durable via the write-ahead log.',
      why: 'Without transactions, partial failures leave money or stock counts wrong.',
      kw: ['acid', 'atomic', 'durable', 'transaction', 'wal'],
    },
    {
      text: 'Isolation levels trade safety for speed; Read Committed is a common default, Serializable is strictest.',
      why: 'Many race bugs come from assuming Serializable while running at a weaker default.',
      kw: ['isolation', 'read committed', 'serializable', 'mvcc'],
    },
    {
      text: 'Default to SQL for relational data, joins and transactions; choose NoSQL for key-based access at huge scale.',
      why: 'Picking NoSQL for relational data pushes joins and integrity checks into app code.',
      kw: ['sql', 'nosql', 'joins', 'key-value', 'document'],
    },
    {
      text: 'Normalize to store each fact once; denormalize to make hot reads fast, and accept the sync cost.',
      why: 'Copies that drift apart cause users to see conflicting data.',
      kw: ['normalization', 'denormalization', 'duplicate data'],
    },
  ],
  cards: [
    { q: 'What problem does an index solve?', a: 'It lets the database find rows by a column without scanning the whole table.' },
    { q: 'Why does every index slow down writes?', a: 'Each insert or update must also update every index on that table.' },
    { q: 'B-tree or LSM tree for a write-heavy event log?', a: 'LSM tree: it batches writes in memory and appends sorted files.' },
    { q: 'What does compaction do in an LSM tree?', a: 'It merges sorted files in the background, dropping overwritten and deleted values.' },
    { q: 'What does the A in ACID promise?', a: 'Atomicity: all changes in a transaction happen, or none do.' },
    { q: 'How does a database stay durable after a crash?', a: 'It writes changes to a write-ahead log on disk before applying them, then replays the log on restart.' },
    { q: 'Normalization vs denormalization in one line?', a: 'Normalize: one copy of each fact, more joins. Denormalize: copies for fast reads, harder updates.' },
    { q: 'A quick rule for SQL vs NoSQL?', a: 'SQL when you need joins, transactions and flexible queries; NoSQL when access is by key at very large scale.' },
  ],
  mcq: [
    {
      q: 'An IoT platform ingests about 500,000 sensor writes per second and reads mostly recent data by device ID. Which storage fits best?',
      options: ['A single PostgreSQL primary with many B-tree indexes', 'A spreadsheet', 'An in-memory cache only', 'An LSM-based wide-column store partitioned by device ID'],
      answer: 3,
      why: 'LSM stores absorb heavy writes and partitioning by device ID spreads load. One PostgreSQL primary is tempting for simplicity, but in-place B-tree updates and many indexes will not keep up with this write rate on one node.',
    },
    {
      q: 'A banking app moves money between accounts and must never lose half a transfer. What should it rely on?',
      options: ['An ACID transaction in a relational database', 'Eventual consistency between two NoSQL tables', 'Two separate API calls with retries', 'A nightly batch fix-up job'],
      answer: 0,
      why: 'An atomic transaction debits and credits together or not at all. Two calls with retries sound workable but a crash between them leaves money missing.',
    },
    {
      q: 'A query `WHERE email = ?` on a 50 M row users table takes 4 seconds. What is the first fix?',
      options: ['Shard the table across 10 machines', 'Add a cache in front of every query', 'Add an index on email', 'Switch to a document database'],
      answer: 2,
      why: 'Without an index the database scans every row; an index makes it a few page reads. Sharding is tempting but just splits the same full scan across machines.',
    },
    {
      q: 'A product page shows seller name with each listing and is read 1,000 times more than it is written. What schema choice helps reads most?',
      options: ['Fully normalize and join three tables on every read', 'Denormalize the seller name into the listing row and update it on change', 'Store everything as one JSON blob per site', 'Drop the primary key'],
      answer: 1,
      why: 'With reads far above writes, copying the seller name avoids a join on every read. Full normalization is cleaner but pays the join cost on each of those thousand reads.',
    },
  ],
  scenarios: [
    {
      q: 'During a flash sale of 500 units, checkout reads the stock count, checks it is above zero in app code and then writes back stock minus one, all at Read Committed. About 3,000 checkouts per second arrive and the system records 512 sales. What is happening and how do you fix it?',
      a: 'Two transactions can both read the same stock value, both pass the check and both write the same new value, so one decrement is lost: a lost update that Read Committed does not prevent. Make the check and the write one atomic statement, `UPDATE items SET stock = stock - 1 WHERE id = ? AND stock > 0`, and treat zero rows updated as sold out, or lock the row with `SELECT ... FOR UPDATE`. The trade-off is that every buyer of the hot item now queues on one row lock, which caps throughput for that item. Monitor lock waits and reconcile sold count against starting stock after the sale.',
    },
    {
      q: 'An admin page runs `WHERE status = \'PENDING\' AND created_at > now() - interval \'1 day\' ORDER BY created_at` on a 200 M row orders table taking 5,000 inserts per second, and it takes 9 s. A teammate proposes a separate index on each of 8 columns. What do you propose instead?',
      a: 'One composite B-tree index on (status, created_at) matches this query: it jumps to the PENDING rows and reads only the last day in order, so no scan or sort is needed. Eight single-column indexes would make every one of the 5,000 inserts per second update 8 more B-trees, while the planner can combine only a few of them well and `status` alone has few distinct values. The trade-off is still one extra index to maintain per insert and more disk. Verify with `EXPLAIN` that the index is used, and watch insert p99 and index size after adding it.',
    },
  ],
  explain:
    'Explain to a new teammate why adding an index makes one query fast but can make the whole system slower, and how B-trees and LSM trees differ.',
  kinds: ['db', 'nosql'],
  read: [
    {
      title: 'PostgreSQL docs: Index types',
      url: 'https://www.postgresql.org/docs/current/indexes-types.html',
      note: 'Official docs on B-tree, hash, GIN and other index types and when each applies.',
      free: true,
    },
    {
      title: 'PostgreSQL docs: Transaction isolation',
      url: 'https://www.postgresql.org/docs/current/transaction-iso.html',
      note: 'What each isolation level allows, with the anomalies it prevents.',
      free: true,
    },
    {
      title: 'The Log-Structured Merge-Tree (O’Neil et al., 1996)',
      url: 'https://www.cs.umb.edu/~poneil/lsmtree.pdf',
      note: 'The original LSM paper. Read the introduction for the core idea.',
      free: true,
    },
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 2–3: data models and storage engines (B-trees vs LSM trees).',
      free: false,
    },
  ],
};

export default u;
