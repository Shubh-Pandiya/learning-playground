import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'top-k',
  title: 'Top-K / trending',
  level: 'SDE-3',
  prompt:
    'Design a service that shows the top 100 most-viewed items (videos, songs or hashtags) for the last 1 minute, 1 hour and 1 day. Billions of view events arrive per day and the lists should refresh every few seconds.',
  clarify: [
    'How many events per day, and how many distinct items appear in a day?',
    'Must the ranking be exact, or is a small counting error acceptable for the live view?',
    'Which windows: fixed buckets (this hour) or sliding (the last 60 minutes, updated continuously)?',
    'How fresh must results be, and how late can events arrive from mobile clients?',
    'Global only, or also per region, per category or per user segment?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: `topK(window, k)` for 1 min, 1 h and 1 day windows, k up to about 1,000, optionally per region or category.',
        why: 'Each extra dimension (region, category) multiplies state, so scope must be fixed before sizing.',
        kw: ['top k', 'window', 'per region', 'trending'],
      },
      {
        text: 'Freshness under about 10 s for the live lists; read latency under about 50 ms p99; high availability for reads.',
        why: 'A freshness target is what rules out a batch-only design and forces a streaming path.',
        kw: ['freshness', 'real-time', 'latency', 'seconds'],
      },
      {
        text: 'Approximate counts are fine for the live view; exact counts are needed later for reports or payouts.',
        why: 'Separating "live and approximate" from "exact and late" is the key insight that unlocks sketches.',
        kw: ['approximate', 'exact', 'accuracy'],
      },
    ],
    estimates: [
      {
        text: 'Assume 10B events/day: about 116k events/s on average and about 350k/s at a 3x peak.',
        why: 'Hundreds of thousands of events per second means a partitioned stream and many consumers, not one counter table.',
        kw: ['10b', '116k', 'events per second', 'qps'],
      },
      {
        text: 'At about 100 bytes per event that is about 1 TB/day of raw events, kept in object storage for batch recompute.',
        why: 'The raw log lets you replay and compute exact answers; it is cheap in object storage and costly in a database.',
        kw: ['1 tb', 'per day', 'storage', 'raw events'],
      },
      {
        text: 'Exact counts for 100M distinct items/day at about 64 bytes each is about 6.4 GB per window, and you need many windows.',
        why: 'Exact hash maps fit for one window but multiply across windows, regions and categories.',
        kw: ['6.4 gb', 'distinct items', 'hash map', 'memory'],
      },
      {
        text: 'A count-min sketch with error 1e-5 x N and 5 rows is about 272k x 5 counters x 4 B, about 5.4 MB per window.',
        why: 'For a 1-hour window with about 417M events the overcount is at most about 4,200, tiny next to top items with millions of views.',
        kw: ['count-min', 'sketch', '5 mb', 'error'],
      },
    ],
    api: [
      {
        text: '`GET /v1/topk?window=1h&k=100&region=global` returns `[{itemId, count, rank}]`, `computedAt` and an `approximate` flag.',
        why: 'Returning `computedAt` lets clients and on-call see staleness; the flag stops anyone treating live counts as exact.',
        kw: ['get /v1/topk', 'window', 'computedat', 'approximate'],
      },
      {
        text: 'Ingest is a stream, not an API: producers write `{eventId, itemId, userId, ts}` to a topic in batches.',
        why: 'A synchronous HTTP call per view would add latency to the product and couple it to the counter service.',
        kw: ['kafka', 'topic', 'producer', 'event'],
      },
      {
        text: 'Event time `ts` comes from the client; `eventId` allows dedupe of retries and per-user dedupe limits abuse.',
        why: 'Without event time, late events land in the wrong window; without dedupe, retries and bots inflate counts.',
        kw: ['event time', 'dedupe', 'eventid', 'bots'],
      },
    ],
    data: [
      {
        text: 'Topic with about 64 partitions; events spread randomly (not by `itemId`) so a viral item cannot overload one partition.',
        why: 'Keying by item puts all of a viral item\'s events on one consumer, the classic hot-partition failure.',
        kw: ['partitions', 'random partition', 'hot partition', 'partition key'],
      },
      {
        text: 'Per-minute buckets `(window_start, item_id) -> count` from the aggregator, kept for 24 h to build sliding windows.',
        why: 'Small fixed buckets can be added up into any longer window without re-reading raw events.',
        kw: ['bucket', 'per minute', 'window_start', 'counts'],
      },
      {
        text: 'Results stored as `topk:{window}:{region}` in Redis sorted sets or a KV store, replaced atomically every few seconds.',
        why: 'Readers only ever read a small precomputed list, so read cost is independent of event volume.',
        kw: ['sorted set', 'redis', 'precomputed', 'zset'],
      },
      {
        text: 'Raw events land in object storage as hourly Parquet files for the exact batch job.',
        why: 'Columnar files partitioned by hour make a daily exact recount cheap and replayable.',
        kw: ['parquet', 'object storage', 's3', 'hourly'],
      },
    ],
    hld: [
      {
        text: 'Producers -> stream -> stage 1 consumers pre-aggregate counts per item per second -> re-key by `itemId` -> stage 2 sums.',
        why: 'Two-stage aggregation turns a million events for one hot item into a few partial sums before the shuffle.',
        kw: ['pre-aggregate', 'combiner', 'two-stage', 'shuffle'],
      },
      {
        text: 'Stage 2 keeps a sketch plus a min-heap of candidates per window and emits a partial top list per partition.',
        why: 'A heap of size k keeps memory tiny; the sketch answers "how many so far" for any item cheaply.',
        kw: ['heap', 'min-heap', 'sketch', 'candidates'],
      },
      {
        text: 'A merger combines partial lists into the global top-k and writes it to the serving store; the API only reads that store.',
        why: 'Because stage 2 is keyed by item, each item lives in one partition, so merging partial lists is correct.',
        kw: ['merge', 'global top k', 'serving', 'api'],
      },
      {
        text: 'In parallel, a nightly batch job (Spark or similar) recomputes exact daily top lists from raw files and overwrites them.',
        why: 'The batch path corrects sketch error and any streaming bugs, which matters for reports.',
        kw: ['batch', 'spark', 'mapreduce', 'nightly', 'exact'],
      },
    ],
    deep: [
      {
        text: 'Count-min sketch: d hash rows of w counters; add to one cell per row; estimate is the min. It only overcounts, by at most about e/w x N.',
        why: 'Knowing the error bound and that it never undercounts lets you size it and explain why top items stay correct.',
        kw: ['count-min', 'hash rows', 'overcount', 'min of counters'],
      },
      {
        text: 'Windows: 1-minute tumbling buckets; the 1-hour sliding view sums the last 60 buckets and drops the oldest each minute.',
        why: 'True per-event sliding windows are costly; bucketed hopping windows give minute-level precision cheaply.',
        kw: ['tumbling', 'sliding', 'hopping', 'buckets'],
      },
      {
        text: 'Merging top lists across buckets is not exact, so keep about 10x k candidates per bucket, or keep full counts and only cut at the end.',
        why: 'An item ranked 101st in every bucket can be 1st overall; keeping only k per bucket loses it.',
        kw: ['merge error', 'candidates', '10x k', 'not mergeable'],
      },
      {
        text: 'Late events: use event time with a watermark and about 1 minute allowed lateness; later events go only to the batch path.',
        why: 'Processing time puts delayed mobile events in the wrong window and makes counts jumpy.',
        kw: ['watermark', 'late events', 'event time', 'lateness'],
      },
    ],
    tradeoffs: [
      {
        text: 'Approximate (sketch + heap) uses MBs and is fast; exact (hash maps or batch) uses GBs or hours. Use each where it fits.',
        why: 'Choosing exact everywhere wastes memory; approximate everywhere breaks billing-grade use cases.',
        kw: ['approximate vs exact', 'memory', 'accuracy'],
      },
      {
        text: 'Lambda (stream + batch) is accurate in the end but runs two code paths; Kappa (stream only, replay to fix) runs one but needs long retention.',
        why: 'Two pipelines drift apart over time; one pipeline makes reprocessing slow and stream retention costly.',
        kw: ['lambda', 'kappa', 'replay'],
      },
      {
        text: 'Shorter refresh intervals give fresher lists but more writes to the serving store and more merge work.',
        why: 'Refreshing every second when users reload every 30 s spends compute for nothing.',
        kw: ['refresh', 'freshness', 'cost'],
      },
    ],
    failures: [
      {
        text: 'Aggregator crash: state and stream offsets are checkpointed together, so it restores and replays from the last checkpoint.',
        why: 'Without aligned checkpoints, a restart either double-counts or drops a chunk of events.',
        kw: ['checkpoint', 'offsets', 'replay', 'crash'],
      },
      {
        text: 'Consumer lag: alert on lag; the API keeps serving the last list with its `computedAt`, and you add consumers or partitions.',
        why: 'Silent lag shows an old list as "trending now"; visible staleness is better than wrong freshness.',
        kw: ['consumer lag', 'stale', 'alert', 'computedat'],
      },
      {
        text: 'Spam and bots inflating an item: per-user and per-IP dedupe before counting, and anomaly checks on sudden spikes.',
        why: 'Trending lists are a target for manipulation; counting raw events invites abuse.',
        kw: ['spam', 'bots', 'abuse', 'dedupe'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Streaming top-K',
    layers: [
      { name: 'Clients', items: ['Trending page and API callers', 'Event producers (views, likes)'], tone: 'accent' },
      { name: 'Ingest', items: ['Stream topic, 64 partitions', 'Random partitioning + dedupe'], tone: 'info' },
      {
        name: 'Stream processing',
        items: ['Pre-aggregate per partition', 'Re-key by item_id, sum counts', 'Count-min sketch + top-k heap', '1-min buckets to sliding windows'],
        tone: 'violet',
      },
      {
        name: 'Serving and batch',
        items: ['Top-K store (sorted sets)', 'Top-K API reads precomputed', 'Raw events in object store', 'Nightly exact batch recompute'],
        tone: 'neutral',
      },
    ],
    caption: 'Fast approximate path on top, exact batch path underneath; readers only read precomputed lists.',
  },
  narration: [
    {
      say: 'Every view becomes a small event. Producers write events in batches to a stream topic, spread randomly over 64 partitions.',
      focus: ['Clients', 'Ingest'],
    },
    {
      say: 'Stage one consumers sum counts per item every second inside their own partition. A viral item\'s million events become a few partial sums.',
      focus: ['Ingest', 'Stream processing'],
    },
    {
      say: 'Partial sums are re-keyed by item id, so each item lives in one place. Stage two updates a count-min sketch and a small heap per 1-minute bucket.',
      focus: ['Stream processing'],
    },
    {
      say: 'Every few seconds, a merger sums the last 60 buckets for the hour view, picks the top 100, and swaps it into the top-K store.',
      focus: ['Stream processing', 'Serving and batch'],
    },
    {
      say: 'The trending page calls the API, which reads one precomputed list with its computedAt time. Reads never touch the stream.',
      focus: ['Clients', 'Serving and batch'],
    },
    {
      say: 'Meanwhile raw events are archived to object storage. A nightly batch job counts exactly and overwrites the daily lists.',
      focus: ['Serving and batch', 'Ingest'],
    },
  ],
  decisions: [
    {
      decision: 'Count-min sketch plus a candidate heap for live windows.',
      gain: 'Megabytes of state per window instead of gigabytes, with a known, one-sided error.',
      lose: 'Counts are approximate; low-count items can look bigger than they are.',
      wrongWhen: 'Counts drive money or legal reporting, or the number of distinct items is small enough for an exact map.',
    },
    {
      decision: 'Random partitioning with two-stage aggregation instead of partitioning by item id.',
      gain: 'Hot items cannot overload a single partition; load stays even.',
      lose: 'An extra shuffle stage and a bit more latency and complexity.',
      wrongWhen: 'Traffic is flat with no viral items; then key by item and skip the first stage.',
    },
    {
      decision: 'Lambda: streaming for freshness plus a nightly exact batch.',
      gain: 'Fresh lists now and exact numbers later, from the same raw log.',
      lose: 'Two code paths that must agree, and twice the operational surface.',
      wrongWhen: 'Approximate is fine forever, or the stream engine can replay history cheaply (then prefer Kappa).',
    },
  ],
  pitfalls: [
    'Running `SELECT ... ORDER BY count DESC LIMIT 100` on a database that receives every event.',
    'Partitioning the stream by item id and then being surprised when one viral item stalls one consumer.',
    'Keeping only the top k per partition or per bucket and merging, which silently drops true winners.',
    'Using processing time instead of event time, so late mobile events land in the wrong window.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Why can a count-min sketch alone not give you the top k?',
        a: 'It only answers "about how many for this item?" and cannot list which items it has seen. You still need a candidate set or heap of item IDs, updated with each item\'s estimate as its events arrive.',
      },
      {
        q: 'Can you build the 1-hour sketch by combining sixty 1-minute sketches?',
        a: 'Yes, if they share width, depth and hash seeds: adding them cell by cell gives exactly the sketch of the combined stream, with the error bound scaling with the hour\'s total N. Heaps do not merge that way, so the candidate set must be the union of each bucket\'s candidates.',
      },
      {
        q: 'What does stage 1 pre-aggregation cost you in latency and correctness?',
        a: 'It adds up to one flush interval (about 1 s) of delay. A crash between flushing partial sums and committing offsets can double-send them, so emit and commit atomically or tag sums with `(partition, window, flushSeq)` so stage 2 can drop repeats.',
      },
      {
        q: 'Should the 1-day view sum 1,440 one-minute buckets every few seconds?',
        a: 'That is wasteful; roll minute buckets up into hourly ones. The sliding day is then 23 full hourly buckets plus minute buckets for the two partial hours at its edges, under 150 buckets per refresh instead of 1,440.',
      },
      {
        q: 'Product adds 10 regions and 50 categories. What happens to live state?',
        a: 'At about 5.4 MB per sketch, 10 x 50 segments x 3 windows = 1,500 sketches, about 8.1 GB, plus a heap each. That is fine spread across stage 2, but compute only segments someone actually reads, or key one larger sketch by `(segment, itemId)`.',
      },
    ],
    scenarios: [
      {
        q: 'An item gets 2M views in one minute and tops the list, then the bot classifier finds 60% of them were bots. What do users see, and how do you correct it?',
        a: 'The live list already counted about 1.2M bot views, and the sketch cannot cleanly remove them after the fact. Apply a denylist or demotion at the merger so the item leaves published lists within one refresh, add cheap per-user and per-IP rate caps before stage 1 to stop the next attack, and let the nightly batch recount with the full classifier. Alert when a top item\'s ratio of unique users to views falls sharply.',
      },
      {
        q: 'At a 350k events/s peak, consumer lag reaches 5 minutes. How long until it recovers, and what do you do meanwhile?',
        a: 'The backlog is 300 s x 350k = 105M events; if consumers can process 400k/s, they drain only 50k/s net, which takes about 2,100 s, roughly 35 minutes. The API keeps serving the last list with its old `computedAt`, and because windows use event time, counts become correct once caught up. Scale consumers up to the 64-partition limit, check stage 2 for a skewed key, and if needed shed the 1-minute view temporarily; monitor lag per partition and events in versus events processed.',
      },
    ],
  },
  kinds: ['stream', 'worker', 'cache', 'object-store', 'nosql'],
  patterns: ['hot-keys', 'sharding', 'message-queues', 'caching'],
  read: [
    { title: 'An Improved Data Stream Summary: The Count-Min Sketch', url: 'https://dsf.berkeley.edu/cs286/papers/countmin-latin2004.pdf', note: 'The original count-min paper by Cormode and Muthukrishnan; error bounds and sizing.', free: true },
    { title: 'Efficient Computation of Frequent and Top-k Elements in Data Streams', url: 'https://www.cs.ucsb.edu/sites/default/files/documents/2005-23.pdf', note: 'The Space-Saving algorithm, a common alternative to sketch plus heap.', free: true },
    { title: 'Apache Flink: Windows', url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/', note: 'Tumbling, sliding and session windows, triggers and allowed lateness.', free: true },
    { title: 'Kafka Streams DSL: windowing', url: 'https://kafka.apache.org/documentation/streams/developer-guide/dsl-api.html', note: 'Hopping and tumbling windows, grace periods and aggregations on a stream.', free: true },
  ],
};

export default d;
