import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'metrics',
  title: 'Metrics and monitoring',
  level: 'SDE-3',
  prompt:
    'Design a metrics and alerting platform for a company with about 100,000 hosts. Services emit counters, gauges and histograms; engineers build dashboards, query recent and historical data, and get paged when rules fire.',
  clarify: [
    'How many hosts, how many series per host, and how often is each series sampled?',
    'How long must raw data be kept, and is lower resolution fine for older data?',
    'Push from agents, pull by scraping, or both (for short-lived jobs and hosts behind NAT)?',
    'What alert latency is acceptable from a problem starting to a page being sent?',
    'Is this multi-tenant, and do teams need per-team limits and isolation?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: ingest labelled samples, query by metric and label filters with functions like `rate` and `sum by`, dashboards, alert rules.',
        why: 'Labels and aggregation queries shape the index and storage design; without them it is just a log store.',
        kw: ['labels', 'query', 'dashboard', 'alert rules'],
      },
      {
        text: 'Write path never blocks apps; recent-data queries under about 1 s p95; alerts fire within about 1 minute of a problem.',
        why: 'Monitoring that slows production or alerts late fails at its only job.',
        kw: ['alert latency', 'query latency', 'non-blocking', 'write path'],
      },
      {
        text: 'Retention: raw resolution about 15 days, 5-minute rollups about 90 days, 1-hour rollups about 1 year.',
        why: 'Retention tiers are the biggest lever on storage cost, so they must be agreed early.',
        kw: ['retention', 'rollup', 'downsampling', '15 days'],
      },
      {
        text: 'Availability over strict consistency: a few missing samples are acceptable; the alerting path must keep working when parts fail.',
        why: 'Monitoring is most needed during incidents, exactly when other systems are breaking.',
        kw: ['availability', 'gaps', 'ap', 'during incidents'],
      },
    ],
    estimates: [
      {
        text: '100k hosts x 1,000 series = 100M active series; at a 10 s interval that is 10M samples/s.',
        why: 'Ten million writes per second rules out one row per sample in a general-purpose database.',
        kw: ['100m series', '10m samples', 'samples per second', 'writes'],
      },
      {
        text: 'Raw 16 B/sample would be about 13.8 TB/day; with Gorilla-style compression at about 1.37 B/sample it is about 1.2 TB/day.',
        why: 'An order-of-magnitude saving from compression is what makes keeping weeks of raw data affordable.',
        kw: ['1.37 bytes', 'compression', 'tb per day', '16 bytes'],
      },
      {
        text: '15 days raw is about 18 TB, about 53 TB with 3 replicas; 5-minute rollups for 90 days add about 26 TB at about 10 B per point.',
        why: 'Seeing raw vs rollup cost side by side justifies downsampling and object storage for old blocks.',
        kw: ['18 tb', 'replicas', 'rollups', 'storage'],
      },
      {
        text: 'Reads: 10k open dashboards x 20 panels / 30 s refresh is about 6.7k queries/s; 50k alert rules every 30 s is about 1.7k evals/s.',
        why: 'Read load is small in count but each query may scan thousands of series, so the read path needs its own limits.',
        kw: ['queries per second', 'dashboards', 'rule evaluations', 'refresh'],
      },
    ],
    api: [
      {
        text: '`POST /v1/write` with a compressed batch of `{labels, samples: [ts, value]}`; returns 204; retries are safe because `(series, ts)` is unique.',
        why: 'Batching cuts overhead by orders of magnitude; natural idempotency means retries do not double data.',
        kw: ['post /v1/write', 'batch', 'remote write', 'protobuf'],
      },
      {
        text: '`GET /v1/query_range?expr=...&start=&end=&step=` evaluates an expression such as `sum by (service) (rate(http_requests_total[5m]))`.',
        why: 'A step parameter lets the server return only as many points as the chart can show.',
        kw: ['query_range', 'step', 'promql', 'expr'],
      },
      {
        text: '`POST /v1/rules {name, expr, for: "5m", severity, labels}` and `GET /v1/series?match=...&limit=&cursor=` for label discovery.',
        why: 'The `for` clause prevents paging on one noisy sample; paginated series lookup protects the index.',
        kw: ['rules', 'for', 'severity', 'series'],
      },
    ],
    data: [
      {
        text: 'Series id = hash of metric name + sorted labels; an inverted index maps `label=value` to posting lists of series ids.',
        why: 'Queries filter by labels first; posting-list intersection finds matching series without scanning everything.',
        kw: ['series id', 'inverted index', 'posting list', 'labels'],
      },
      {
        text: 'Samples are stored per series in 2-hour compressed chunks; recent data sits in an in-memory head block protected by a WAL.',
        why: 'Appending in memory and flushing whole chunks turns 10M tiny writes/s into large sequential writes.',
        kw: ['chunk', 'head block', 'wal', 'in-memory'],
      },
      {
        text: 'Ingesters are sharded by series-id hash with replication factor 3; immutable blocks and index are shipped to object storage.',
        why: 'Hash sharding spreads series evenly; object storage makes long retention cheap and nodes replaceable.',
        kw: ['shard', 'hash', 'replication', 'object storage'],
      },
      {
        text: 'Rollups store `min, max, sum, count` per series per 5 minutes and per hour, so averages and rates stay correct.',
        why: 'Storing only an average loses spikes and makes later re-aggregation wrong.',
        kw: ['min max sum count', 'rollup', 'downsample', 'aggregate'],
      },
    ],
    hld: [
      {
        text: 'Agents on each host collect and batch samples, then push to stateless write gateways that check auth and limits.',
        why: 'Gateways are the single place to enforce cardinality and rate limits before bad data hits storage.',
        kw: ['agent', 'gateway', 'push', 'collector'],
      },
      {
        text: 'Gateways write to a partitioned stream keyed by series hash; ingesters consume, build head blocks, and flush compressed chunks.',
        why: 'The stream absorbs bursts and lets ingesters restart without losing data or back-pressuring hosts.',
        kw: ['kafka', 'buffer', 'ingester', 'stream'],
      },
      {
        text: 'A compactor merges blocks and builds 5-minute and 1-hour rollups; retention deletes expired blocks.',
        why: 'Compaction keeps the number of files and index size manageable over months.',
        kw: ['compactor', 'compaction', 'retention'],
      },
      {
        text: 'A query frontend splits long ranges by day, caches results, and fans out to ingesters (recent) and object store (old).',
        why: 'Splitting and caching stop one 30-day query from hogging a node.',
        kw: ['query frontend', 'split', 'fan out', 'query cache'],
      },
      {
        text: 'A rule evaluator runs alert rules every 30 s and sends firing alerts to an alert manager that groups, dedupes and routes pages.',
        why: 'Grouping turns 500 alerts from one outage into one page that a human can act on.',
        kw: ['rule evaluator', 'alert manager', 'dedupe', 'page'],
      },
    ],
    deep: [
      {
        text: 'Gorilla compression: timestamps as delta-of-delta (often one bit when the interval is regular) and values XORed with the previous one.',
        why: 'Regular scrapes and slowly changing values make most samples compress to a few bits, about 12x smaller.',
        kw: ['gorilla', 'delta-of-delta', 'xor', 'compression'],
      },
      {
        text: 'Cardinality: every unique label combination is a new series; enforce per-tenant series limits and reject labels like `user_id` at ingest.',
        why: 'One label with millions of values can multiply series 1000x and take down memory and the index.',
        kw: ['cardinality', 'series limit', 'user_id', 'label explosion'],
      },
      {
        text: 'Alerting: use `for` durations to avoid flapping, alert on symptoms (error rate, latency) not causes, and add a dead-man\'s-switch alert.',
        why: 'Noisy alerts get ignored; a dead-man\'s switch is how you learn that alerting itself has stopped.',
        kw: ['flapping', 'for duration', 'dead man', 'symptoms'],
      },
      {
        text: 'Downsampling tiers: queries pick the coarsest resolution that still gives enough points for the requested range and step.',
        why: 'A 1-year chart needs about 1,000 points, not 3 million raw samples per series.',
        kw: ['downsampling', 'resolution', 'tier', 'step'],
      },
    ],
    tradeoffs: [
      {
        text: 'Pull (scrape) gives free health checks and central control; push suits short-lived jobs and NAT but needs back-pressure and auth.',
        why: 'Both work at scale; the choice depends on network shape and job lifetimes, so state why you chose.',
        kw: ['push vs pull', 'scrape', 'push'],
      },
      {
        text: 'Local SSD gives fast recent queries; object storage gives cheap long retention but slower cold queries. Use both by age.',
        why: 'Putting a year of data on SSD replicas costs far more than needed for rarely read history.',
        kw: ['ssd', 'object storage', 'hot and cold'],
      },
      {
        text: 'Downsampling saves storage and speeds long queries but loses short spikes; keep `max` in rollups to soften that.',
        why: 'A 30-second spike vanishes in a 1-hour average, which can hide the cause of an outage.',
        kw: ['downsampling', 'spikes', 'precision'],
      },
    ],
    failures: [
      {
        text: 'Ingester crash: replay the WAL and the stream from the last committed offset; replicas cover queries during restart.',
        why: 'Without WAL and replay, every restart loses the last two hours of data held in memory.',
        kw: ['wal', 'replay', 'ingester crash', 'replicas'],
      },
      {
        text: 'Cardinality explosion from a bad deploy: per-tenant limits reject new series; alert on series growth rate per tenant.',
        why: 'One team\'s bug should not take down monitoring for the whole company.',
        kw: ['cardinality explosion', 'limits', 'per tenant'],
      },
      {
        text: 'Query of death: cap series scanned, time range and memory per query; run queries apart from ingest so reads cannot stall writes.',
        why: 'During an incident many engineers run heavy queries at once, just when ingest must keep up.',
        kw: ['query limits', 'isolation', 'heavy query'],
      },
      {
        text: 'Monitoring itself fails: a small, independent meta-monitor watches ingest lag and evaluator health and pages separately.',
        why: 'If the only alerting path is down, nobody hears about any other outage.',
        kw: ['meta-monitoring', 'monitor the monitor', 'independent'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Metrics platform',
    layers: [
      { name: 'Hosts and users', items: ['Agents on 100k hosts', 'Dashboards and on-call engineers'], tone: 'accent' },
      { name: 'Ingest', items: ['Write gateway (auth, limits)', 'Stream buffer by series hash'], tone: 'info' },
      {
        name: 'Storage',
        items: ['Ingesters: head block + WAL', 'Gorilla-compressed 2h chunks', 'Object store blocks + index', 'Compactor: 5m and 1h rollups'],
        tone: 'violet',
      },
      { name: 'Query and alerting', items: ['Query frontend (split, cache)', 'Rule evaluator every 30 s', 'Alert manager (group, route)'], tone: 'warn' },
    ],
    caption: 'Writes flow down from agents; queries and alerts read recent data from ingesters and older data from object storage.',
  },
  narration: [
    {
      say: 'Agents on every host collect samples every 10 seconds, batch them, and push compressed batches to the write gateway.',
      focus: ['Hosts and users', 'Ingest'],
    },
    {
      say: 'The gateway checks auth and per-team series limits, then writes into a stream partitioned by series hash. The stream absorbs bursts.',
      focus: ['Ingest'],
    },
    {
      say: 'Ingesters append samples to an in-memory head block and a WAL. Every two hours they cut compressed chunks and ship blocks to object storage.',
      focus: ['Ingest', 'Storage'],
    },
    {
      say: 'The compactor merges blocks and builds 5-minute and 1-hour rollups, then deletes data past its retention tier.',
      focus: ['Storage'],
    },
    {
      say: 'An engineer opens a dashboard. The query frontend splits the range, serves cached parts, and fans out to ingesters and object storage.',
      focus: ['Hosts and users', 'Query and alerting', 'Storage'],
    },
    {
      say: 'Every 30 seconds the rule evaluator runs alert queries. Firing alerts go to the alert manager, which groups them and pages the on-call engineer.',
      focus: ['Query and alerting', 'Hosts and users'],
    },
  ],
  decisions: [
    {
      decision: 'Purpose-built time-series storage: in-memory head block, WAL, and Gorilla-compressed chunks.',
      gain: 'About 1.4 bytes per sample and millions of writes per second per cluster on modest hardware.',
      lose: 'Updates and deletes of single points are hard; ad-hoc joins with business data are not possible.',
      wrongWhen: 'Volume is tiny (thousands of series) and a general database with a time index is simpler.',
    },
    {
      decision: 'Hard per-tenant cardinality limits enforced at the write gateway.',
      gain: 'One bad label cannot take down shared storage and index memory.',
      lose: 'Some teams hit limits and lose data until they fix labels or ask for more quota.',
      wrongWhen: 'A single team owns the whole system and watches cardinality closely already.',
    },
    {
      decision: 'Tiered retention with rollups and object storage for older blocks.',
      gain: 'Storage cost drops by about an order of magnitude and long-range queries are fast.',
      lose: 'Old data has no raw resolution; short spikes in history are smoothed.',
      wrongWhen: 'Compliance or forensics require raw samples for a year or more.',
    },
  ],
  pitfalls: [
    'Storing each sample as a row in a relational table and hoping indexes keep up with 10M writes per second.',
    'Allowing unbounded labels such as `user_id` or `request_id`, which explodes series count.',
    'Running the alerting path on the same overloaded cluster it is meant to watch, with no meta-monitoring.',
    'Downsampling to averages only, so spikes and maximums disappear from historical charts.',
  ],
  followUps: {
    rapid: [
      {
        q: 'A service restarts and its request counter drops back to zero. Why doesn\'t `rate()` show a huge negative spike?',
        a: '`rate()` treats any decrease in a counter as a reset and adjusts for it, so the result stays correct. That only works for counters that otherwise only go up, which is why request totals must be counters, not gauges.',
      },
      {
        q: 'How do you get a correct p99 latency across 500 pods?',
        a: 'You cannot average per-pod percentiles. Export histogram bucket counters, sum the buckets across pods by `le`, then apply `histogram_quantile(0.99, ...)`; accuracy is limited by how the bucket boundaries are chosen.',
      },
      {
        q: 'Each series is written to 3 ingesters. How do writes succeed and reads avoid counting it three times?',
        a: 'A write succeeds once a quorum of 2 of 3 replicas acknowledge it. Reads fetch from the replicas and merge samples by series and timestamp, so the copies collapse into one.',
      },
      {
        q: 'Back-of-envelope: how much RAM do ingesters need for 100M active series?',
        a: 'Assuming about 4 KB per active series for labels, index entry and open chunk, that is about 400 GB, or about 1.2 TB with 3 replicas. That is roughly 20 ingesters with 64 GB each before headroom, so plan for more.',
      },
      {
        q: 'If the stream falls 2 minutes behind, what happens to alerts?',
        a: 'Rules only see ingested data, so alerts fire late or not at all, and `absent()` rules may fire falsely. Alert on ingest lag through the independent meta-monitor so on-call knows alerting is degraded.',
      },
    ],
    scenarios: [
      {
        q: 'During a major incident, 300 engineers open the same 30-day dashboard and query latency goes from 1 s to 40 s. What do you do?',
        a: 'Align query ranges to the step so the frontend can cache results and dedupe identical in-flight queries, and serve 30-day ranges from 1-hour rollups: 720 points per series instead of 259,200 raw 10 s samples. Add per-user and per-tenant concurrency limits so a few heavy queries cannot starve the rest. Watch query queue wait time, cache hit ratio and series scanned per query.',
      },
      {
        q: 'One of three availability zones fails and takes a third of the ingesters with it. Do writes and alerts keep working?',
        a: 'With zone-aware placement each series has one replica per zone, so the two survivors still meet the 2-of-3 quorum and per-ingester load does not change. There is no slack left: one more ingester failure drops some series below quorum, and the stream has to buffer until it recovers. Run rule evaluators and the alert manager in more than one zone, and watch quorum write failures and consumer lag.',
      },
    ],
  },
  kinds: ['monitor', 'stream', 'nosql', 'object-store', 'worker'],
  patterns: ['sharding', 'message-queues', 'caching'],
  read: [
    { title: 'Gorilla: A Fast, Scalable, In-Memory Time Series Database (VLDB 2015)', url: 'https://www.vldb.org/pvldb/vol8/p1816-teller.pdf', note: 'Delta-of-delta timestamps and XOR value compression at about 1.37 bytes per point.', free: true },
    { title: 'Prometheus: Storage', url: 'https://prometheus.io/docs/prometheus/latest/storage/', note: 'Head block, WAL, 2-hour blocks, compaction and retention in a real TSDB.', free: true },
    { title: 'Prometheus: Instrumentation best practices', url: 'https://prometheus.io/docs/practices/instrumentation/', note: 'Why not to overuse labels, and how cardinality multiplies cost.', free: true },
    { title: 'Monitoring Distributed Systems (Google SRE book)', url: 'https://sre.google/sre-book/monitoring-distributed-systems/', note: 'Symptoms vs causes, the four golden signals, and alerts that humans can act on.', free: true },
  ],
};

export default d;
