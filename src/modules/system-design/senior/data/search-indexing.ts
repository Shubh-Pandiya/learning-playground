import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'search-indexing',
  framing: {
    clarify: [
      'What kind of search: full-text relevance (products, documents), structured filters and facets, autocomplete, or vector similarity? Each shapes the index differently.',
      'How fresh must results be after a write: under a second, under a minute, or hourly? Freshness drives the indexing pipeline more than the engine.',
      'Corpus size and growth, document size, and query rate (peak QPS, p99 target)?',
      'Which fields change often (price, stock, view counts) and which are stable (title, description)?',
      'Is per-user permission filtering needed in results (document search inside an enterprise)?',
      'Is the search index allowed to be the source of truth for anything? (It should not be.)',
    ],
    drivers: [
      '**Freshness versus indexing cost**: refresh intervals, bulk sizes and update churn.',
      '**Ordering and correctness**: out-of-order updates leave stale documents forever.',
      '**Shard sizing**: drives query fan-out, recovery time and rebalancing.',
      '**Reindexability**: mapping changes require rebuilding from the source of truth.',
    ],
  },
  variants: {
    caption: 'How changes get from the database into the index.',
    columns: ['Pipeline', 'Freshness', 'Ordering/consistency', 'Cost', 'Use when'],
    rows: [
      ['**Dual write from the app**', 'Immediate', 'Poor: either write can fail; races between instances', 'Low to build', 'Prototypes only'],
      ['**Outbox + indexer**', 'Seconds', 'Good: event committed with the data', 'Moderate', 'Most product search'],
      ['**CDC from the DB log** (Debezium → Kafka → indexer)', 'Seconds', 'Good: log order per key, versions from LSN', 'Platform cost', 'Many tables, many teams, legacy apps'],
      ['**Periodic batch rebuild**', 'Hours', 'Simple: whole snapshot', 'High per run', 'Small or slow-changing corpora; also as a repair path'],
      ['**Search built into the DB** (Postgres FTS, pgvector)', 'Transactional', 'Perfect', 'Limits on relevance and scale', 'Modest corpora, simple ranking'],
    ],
  },
  decisions: [
    {
      title: 'Feed the index from a log, not dual writes',
      hook: 'Dual writes fail independently and race; a log gives order and replay.',
      body: [
        'With dual writes, the DB commit can succeed while the index call fails (stale forever) or the reverse (phantom results). Two app instances updating the same product can also reach the index in the opposite order from the DB.',
        'Instead, capture changes from the DB\'s log (CDC) or an outbox table, publish them to a partitioned stream keyed by document id, and have indexers apply them in bulk. The index lags by seconds but converges, and the stream can be replayed from any point to repair or rebuild.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Primary DB', sub: 'source of truth', tone: 'accent' },
          { label: 'CDC / outbox', sub: 'ordered by commit' },
          { label: 'Kafka', sub: 'partitioned by doc id', tone: 'info' },
          { label: 'Indexer', sub: 'bulk, versioned', tone: 'ok' },
          { label: 'Search cluster', sub: 'derived, rebuildable' },
        ],
        caption: 'The index is a projection of the DB that can be rebuilt at any time.',
      },
      insight: 'Treat the search index like a cache you can always rebuild. If losing it would lose data, the design is wrong.',
    },
    {
      title: 'Ordering and external versioning',
      hook: 'Parallel indexing without versions lets old updates overwrite new ones.',
      body: [
        'If an indexer fans updates out to parallel threads, two updates to the same product can reach Elasticsearch in reverse order, leaving the older price indexed until the next change, which may never come.',
        'Two defences: keep per-document order (partition the stream by id and process each partition serially), and make writes conditional using the source version, for example Elasticsearch `version_type=external` with the DB\'s row version or log sequence number. The index then rejects any write older than what it holds, so retries and replays are safe too.',
      ],
      insight: 'Versioned writes turn "eventually consistent" into "eventually correct". Without them, eventual consistency can converge on the wrong value.',
    },
    {
      title: 'Near-real-time refresh and update cost',
      hook: 'Segments are immutable: an update is a delete plus a full reindex of the document.',
      body: [
        'Lucene writes documents into immutable segments. A new document becomes searchable when a refresh opens a new segment (every 1 s by default in Elasticsearch, for indices that are being searched). Updating one field re-analyses and rewrites the entire document and marks the old copy deleted; merges later reclaim the space.',
        'So high-churn fields are expensive. A `view_count` or `stock_count` updated thousands of times a second turns into thousands of full reindexes and constant merging. Keep volatile values out of the index (or index a coarse version like an `in_stock` flag) and fetch the exact value from the DB or cache when rendering results.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Index it', points: ['Text and fields you search, filter or sort on', 'Changes rarely (title, brand, category)', 'Coarse buckets of volatile values'], tone: 'ok' },
          { name: 'Hydrate at read time', points: ['Exact stock, live price, counters', 'Changes many times a second', 'Needed only for display'], tone: 'warn' },
        ],
      },
      insight: 'For bulk loads, set refresh_interval to -1 and replicas to 0, then restore them; that alone often speeds a rebuild several times over.',
    },
    {
      title: 'Shard sizing and cluster layout',
      hook: 'Shard count is fixed when you create an index; get it roughly right and plan to reindex.',
      body: [
        'Each query fans out to one copy of every shard and merges the results, so many tiny shards cost overhead per query and per node, while huge shards make recovery and rebalancing slow. A common guide is 10–50 GB per shard, and a heap of no more than ~31 GB so the JVM keeps compressed object pointers, with the rest of RAM left to the OS page cache.',
        'Replicas add read throughput and availability, but every replica indexes every document too, so they do not help a write-bound cluster. Time-based data (logs) uses rolling indices (one per day or by size) so old data is dropped by deleting an index.',
      ],
      insight: 'Size shards by data and recovery time, scale reads with replicas, and remember replicas multiply indexing work.',
    },
    {
      title: 'Zero-downtime reindexing with aliases',
      hook: 'Mapping changes need a new index; aliases let you switch atomically.',
      body: [
        'Most mapping changes (new analyser, changed field type) cannot apply to an existing index. Create `products_v2` with the new mapping, backfill it from the source of truth (snapshot, then replay the change stream from the snapshot\'s position), let it catch up, compare counts and sample queries, then move the `products` alias from v1 to v2 in one atomic call.',
        'Queries always use the alias, so the switch is invisible, and v1 stays around for a quick rollback.',
      ],
      insight: 'Design for reindexing from day one: you will change analysers, add fields and fix mistakes, and each time you need a replayable source.',
    },
  ],
  evolution: [
    { scale: 'Small catalogue', design: 'Postgres full-text search or a single small search node; synchronous or simple batch indexing.', trigger: 'Relevance needs (typo tolerance, synonyms, facets) or query load exceed the DB.' },
    { scale: 'Dedicated search', design: 'Elasticsearch/OpenSearch cluster, outbox or CDC to Kafka, versioned bulk indexing, aliases for reindexing.', trigger: 'Indexing churn and query latency compete for the same nodes.' },
    { scale: 'Large scale', design: 'Separate hot fields from the index, dedicated ingest vs query capacity, rolling indices for time data, shard sizing reviews.', trigger: 'Multi-region users and per-tenant isolation.' },
    { scale: 'Global / multi-tenant', design: 'Per-region clusters fed from the same stream, tenant routing or index-per-large-tenant, learning-to-rank layers.', trigger: 'Ranking quality becomes the competitive lever.' },
  ],
  failures: [
    { name: 'Out-of-order updates', symptom: 'A few documents permanently show old values.', detect: 'Periodic sampled comparison of index vs DB by version.', mitigate: 'Partition by id, external versioning, and a repair job that reindexes mismatches.' },
    { name: 'Indexing lag', symptom: 'New or edited items take minutes to appear.', detect: 'Consumer lag and the age of the newest indexed change.', mitigate: 'Larger bulks, more partitions/indexers, fewer high-churn fields, longer refresh during spikes.' },
    { name: 'Merge and update storm', symptom: 'Indexing and query latency rise; disk I/O saturated.', detect: 'Merge time, segment counts, update rate per field.', mitigate: 'Remove volatile fields from the index; batch updates; throttle merges.' },
    { name: 'Oversharding', symptom: 'High heap, slow cluster state updates, slow queries over many tiny shards.', detect: 'Shards per node and average shard size.', mitigate: 'Reindex into fewer shards (shrink), rolling indices sized by data, not by day only.' },
    { name: 'Deep pagination', symptom: 'Page 500 times out; heap spikes.', detect: 'Slow log with large from+size.', mitigate: 'Cap pages; use search_after with a point-in-time for deep scrolling.' },
  ],
  numbers: [
    { label: 'Default refresh interval', value: '1 s', note: 'new documents searchable after a refresh' },
    { label: 'Target shard size', value: '10–50 GB' },
    { label: 'Max JVM heap', value: '≤ ~31 GB', note: 'keeps compressed oops; rest of RAM for page cache' },
    { label: 'Bulk request size', value: '~5–15 MB', note: 'tune by measuring' },
    { label: 'Update cost', value: 'full document reindex', note: 'segments are immutable' },
    { label: 'Default max result window', value: 'from + size ≤ 10,000' },
    { label: 'Typical indexing lag via CDC', value: '1–5 s' },
  ],
  capacity: {
    question: '50M products at ~2 KB of source each, 1 replica, 2,000 queries/s. Size the index, shards and a full reindex.',
    steps: [
      'Raw source: 50M × 2 KB = 100 GB.',
      'On disk with inverted index and doc values: roughly 1–1.5× source, so ~150 GB of primary data.',
      'Shards: 150 GB ÷ 30 GB ≈ 5 primary shards; with 1 replica, 10 shards and ~300 GB in total.',
      'Reindex: at 10k docs/s, 50M ÷ 10,000 = 5,000 s ≈ 1.4 h; replay the change stream from the snapshot position afterwards.',
    ],
    answer: 'About 300 GB across 5 primaries and 5 replicas, on 3+ nodes for availability, with a full rebuild in under 2 hours. Queries hit all 5 shards each, so p99 depends on the slowest shard; add replicas, not shards, if query rate grows.',
  },
  pitfalls: [
    { trap: '"After saving to the DB, the app also writes to Elasticsearch."', better: 'Feed the index from CDC or an outbox, partitioned by id, with versioned writes.' },
    { trap: '"Index the stock count so we can sort by it."', better: 'Index a coarse in_stock flag; hydrate exact stock at read time. Each update reindexes the whole document.' },
    { trap: '"Add replicas to speed up indexing."', better: 'Replicas index every document too. They help reads, not writes; for bulk loads, set replicas to 0 temporarily.' },
    { trap: '"Use the search index as our product database."', better: 'The index is a rebuildable projection. Keep the source of truth in a DB.' },
    { trap: '"We will just change the field type in the mapping."', better: 'Create a new index, backfill and replay, then flip an alias.' },
  ],
  interview: [
    {
      q: 'Design search for an e-commerce catalogue.',
      a: 'Products stay in Postgres as the source of truth. CDC (or an outbox) publishes changes to Kafka partitioned by product id; indexers enrich them and bulk-write to Elasticsearch with external versions from the DB. Queries go through a search service using an alias, with filters, facets and relevance tuning; results are hydrated with live price and stock from a cache. Mapping changes use a new index, backfill plus replay, then an alias swap. Freshness is a few seconds.',
      followUps: ['How do you handle stock that changes every second?', 'How do you know the index matches the DB?', 'How would you add typo tolerance and synonyms?'],
      seniorSignal: 'Log-fed, versioned, rebuildable index with volatile fields kept out.',
    },
    {
      q: 'Why is an update in Elasticsearch expensive?',
      a: 'Lucene segments are immutable. Updating one field means fetching the source, re-analysing the whole document, writing it to a new segment and marking the old one deleted, with merges cleaning up later. So update cost is the same as indexing the full document, and frequent updates to hot fields drive merge I/O and latency.',
      followUps: ['What are doc values and how do they differ from the inverted index?', 'When would you use a separate index for volatile data?'],
      seniorSignal: 'Explains the storage mechanism, not just "it is slow".',
    },
    {
      q: 'Users report that search shows an old price for a few products.',
      a: 'Likely out-of-order or lost updates. I would compare a sample of index versions with DB versions, check whether the indexer processes updates to the same id in parallel, and look for failed bulk items that were not retried. Fix with per-id ordering and external versioning, retry failed items, and run a reconciliation job that reindexes mismatches. Also hydrate price from the source at render time so a stale index can only affect ranking, not the displayed price.',
      followUps: ['How do you detect failed items inside a bulk response?', 'How often would you reconcile?'],
      seniorSignal: 'Goes straight to ordering, versioning and partial bulk failures.',
    },
    {
      q: 'How many shards would you create?',
      a: 'Work back from data: estimate the on-disk size (source times ~1–1.5), divide by a 10–50 GB target, and allow for growth until the next planned reindex. Fewer, larger shards beat many tiny ones, because each query pays a per-shard cost. Scale query throughput with replicas. For time-series data, use rolling indices so shards stay in range.',
      followUps: ['What breaks with thousands of tiny shards?', 'How do you change shard count later?'],
      seniorSignal: 'Sizes from data and query fan-out, and plans for reindexing.',
    },
    {
      q: 'How do you change an analyser on a live index without downtime?',
      a: 'Create a new index with the new mapping, take a consistent snapshot of the source (or note the CDC position), bulk load with refresh off and no replicas, replay changes from that position until it catches up, restore refresh and replicas, validate counts and a query set, then atomically switch the alias. Keep the old index for rollback.',
      followUps: ['What if writes happen during the backfill?', 'How do you validate relevance before switching?'],
      seniorSignal: 'Backfill plus replay from a known position, then an atomic alias switch.',
    },
  ],
  takeaways: [
    'The index is a **rebuildable projection**; the DB is the source of truth.',
    'Feed it from a **log** (CDC or outbox), never from dual writes.',
    'Use per-id ordering and **external versions** so old updates cannot win.',
    'An update reindexes the whole document; keep volatile fields out and hydrate them at read time.',
    'Size shards at 10–50 GB; replicas scale reads, not writes.',
    'Change mappings with a new index, backfill plus replay, and an alias swap.',
  ],
};

export default d;
