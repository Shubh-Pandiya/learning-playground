import type { AdrCase, IncidentCase, ReviewCase } from '../types';

export const REVIEWS_C: ReviewCase[] = [
  /* ------------------------------------------------------------------ */
  {
    id: 'rev-breaking-news-fanout',
    title: 'Breaking-news alerts for 40M devices',
    context:
      'A news app sends breaking-news alerts to every opted-in device (about 40M), personal alerts (replies, follows) by push and email, and login OTPs by SMS. The notify API loads the audience from Postgres, builds one job per recipient and puts every job on a single queue. One pool of senders handles all channels and puts failed jobs straight back on the queue. API traffic is 3,000 req/s, mostly inbox reads.',
    workload: { qps: 3000, readRatio: 0.8 },
    level: 'Advanced',
    patterns: ['notification-fanout', 'message-queues', 'idempotency'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Apps + newsroom', x: 0, y: 160 },
        { id: 'gw', kind: 'api-gateway', count: 2, x: 190, y: 160 },
        { id: 'api', kind: 'service', label: 'Notify API (expands audience)', count: 4, x: 380, y: 160 },
        { id: 'cache', kind: 'cache', label: 'Unread counts (Redis)', x: 570, y: 40 },
        { id: 'prefs', kind: 'db', label: 'Prefs + tokens (1 primary)', x: 570, y: 300 },
        { id: 'q', kind: 'queue', label: 'One queue: all channels', x: 570, y: 160 },
        { id: 'senders', kind: 'worker', label: 'Senders: push, email, SMS', count: 6, x: 760, y: 160 },
      ],
      edges: [
        { from: 'client', to: 'gw' },
        { from: 'gw', to: 'api' },
        { from: 'api', to: 'cache' },
        { from: 'api', to: 'prefs' },
        { from: 'api', to: 'q' },
        { from: 'q', to: 'senders' },
        { from: 'senders', to: 'q' },
      ],
    },
    flaws: [
      {
        target: 'api',
        kind: 'latency',
        title: 'Audience expansion inside the request',
        why: 'Building 40M jobs before answering takes minutes: the request times out, the newsroom retries, and the expansion starts again from the top. Users at the start of the audience get the alert two or three times; the rest may get nothing.',
        fix: 'Record one event with a notification id and return 202. Fan-out workers expand the audience asynchronously, in checkpointed pages of about 10k users, so a retry resumes instead of restarting.',
      },
      {
        target: 'q',
        kind: 'coupling',
        title: 'One queue for every channel and priority',
        why: 'A 40M-job broadcast sits in front of every OTP and reply notification, so logins wait 20 minutes for their code. When the SMS gateway throttles, its failing jobs circulate in the same queue and slow push and email too.',
        fix: 'Separate queues and sender pools per channel, plus a priority lane (OTP, fraud) with reserved sender capacity and provider budget.',
      },
      {
        target: 'senders->q',
        kind: 'bottleneck',
        title: 'Failed jobs go straight back on the queue',
        why: 'Immediate retries against a provider that answers 429 push you further over its limit, and a job with a dead token or a bad payload is retried forever. Retries end up crowding out first attempts.',
        fix: 'Pace each provider with a token bucket, retry with exponential backoff and jitter, delete tokens on APNs 410 / FCM UNREGISTERED, and move jobs to a DLQ after N attempts.',
      },
      {
        target: 'senders',
        kind: 'consistency',
        title: 'No dedup before calling the provider',
        why: 'The queue is at-least-once: a sender that crashes after sending but before acking gets the job redelivered, and a rebalance can redeliver whole batches. Neither APNs, FCM nor the SMS gateway dedupes for you, and duplicate SMS also cost money.',
        fix: 'Claim (notification id, user id, channel) with an atomic insert in a sent log before sending; skip the job if the claim exists. Use collapse keys so a newer alert replaces an undelivered older one.',
      },
      {
        target: 'prefs',
        kind: 'bottleneck',
        title: 'Every broadcast reads 40M rows from one primary',
        why: 'Each breaking-news alert scans preferences and tokens for the whole audience on the same Postgres primary that serves inbox writes and preference updates, exactly when traffic peaks.',
        fix: 'Let fan-out workers page through a read replica or a partitioned store (by user id), and precompute "breaking-news opted-in" segments.',
      },
    ],
    fine: {
      cache: 'Keeping unread counts in Redis is a sensible way to serve badge reads cheaply; a lost counter can be recomputed from the inbox.',
      gw: 'An API gateway with per-producer quotas is the right place to stop a buggy producer from flooding the pipeline.',
    },
    takeaway:
      'A notification system is three stages (accept, expand, deliver), each with its own buffer. Isolate channels and priorities, pace to provider limits, and dedupe at the last hop, because every retry in this pipeline is otherwise a duplicate.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'rev-id-service-redis',
    title: 'A central id service on Redis INCR',
    context:
      'An e-commerce platform is splitting its monolith into services and moving orders to 4 MySQL shards. To keep numeric ids, the team built an "id service": every insert in every service calls it over HTTP, and it returns the next value of a Redis `INCR` counter (one primary, one async replica). Orders use the id as their primary key, and the same ids appear in customer-facing order URLs. Peak is 4,000 req/s, 40% writes.',
    workload: { qps: 4000, readRatio: 0.6 },
    level: 'Advanced',
    patterns: ['distributed-ids', 'sharding'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 140 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 140 },
        { id: 'app', kind: 'service', label: 'Orders svc', count: 6, x: 380, y: 140 },
        { id: 'ids', kind: 'service', label: 'Id service (1 pod)', x: 570, y: 300 },
        { id: 'redis', kind: 'redis-lock', label: 'Redis INCR (async replica)', x: 760, y: 300 },
        { id: 'router', kind: 'shard-router', label: 'Shard router', x: 570, y: 60 },
        { id: 'shard', kind: 'shard', label: 'Orders shards', count: 4, x: 760, y: 60 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'ids' },
        { from: 'ids', to: 'redis' },
        { from: 'app', to: 'router' },
        { from: 'router', to: 'shard' },
      ],
    },
    flaws: [
      {
        target: 'ids->redis',
        kind: 'consistency',
        title: 'Async replication can reissue ids after failover',
        why: 'Redis replicates asynchronously. If the primary dies, the promoted replica may be a few hundred increments behind and will hand out ids that were already used. Orders get duplicate keys or, with upserts, silently overwrite each other.',
        fix: 'Do not mint ids from a replicated counter. Mint locally (Snowflake with worker ids leased from etcd, or UUIDv7), or allocate ranges from a durable store with a fenced, synchronous write.',
      },
      {
        target: 'ids',
        kind: 'spof',
        title: 'A single pod on every insert path',
        why: 'Every write in every service now depends on one pod. A deploy, crash or GC pause of the id service stops all writes across the company.',
        fix: 'Take id generation off the network: an in-process library, or at minimum a replicated service that hands out batches.',
      },
      {
        target: 'app->ids',
        kind: 'latency',
        title: 'A network round-trip per id',
        why: 'Each insert pays an extra HTTP hop (about 1 ms, much more at p99) before it can even start its transaction, and bulk imports make thousands of calls.',
        fix: 'Generate ids in-process (about 100 ns), or fetch ranges of 1,000 ids and hand them out from memory.',
      },
      {
        target: 'shard',
        kind: 'security',
        title: 'Sequential ids in public URLs',
        why: 'Consecutive order numbers let anyone estimate daily order volume and walk other customers\' order URLs if an authorisation check is ever missed.',
        fix: 'Expose a non-sequential public id (Snowflake or UUIDv7, which are not guessable by simple increment), and always check ownership.',
      },
    ],
    fine: {
      router: 'Routing by a shard key through a router is the normal sharded setup; the id does not need to encode the shard if lookups go through the router.',
      lb: 'Two health-checking load balancers in front of the orders service are fine.',
    },
    takeaway:
      'An id generator that every write must call becomes the platform\'s most critical service. Partition the id space once (worker ids or ranges) and mint locally, and never derive uniqueness from an asynchronously replicated counter.',
  },
];

export const INCIDENTS_C: IncidentCase[] = [
  /* ------------------------------------------------------------------ */
  {
    id: 'inc-orders-dual-write',
    title: 'Kafka maintenance takes checkout down, and orders go missing',
    severity: 'SEV1',
    alert: '🔴 PAGE: orders-api 5xx rate 39% (threshold 1%) · errors: "KafkaTimeoutException: Topic order-events not present in metadata after 60000 ms"',
    context:
      'The Orders service handles 2,000 req/s (40% writes). Each write commits the order to Postgres and then publishes `OrderPlaced` to Kafka inside the same request; Fulfilment and Notifications consume the topic. The platform team started a planned Kafka cluster migration at 14:00. Last month, support also found 312 paid orders that were never shipped.',
    workload: { qps: 2000, readRatio: 0.6 },
    patterns: ['outbox', 'idempotency', 'message-queues'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 140 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 140 },
        { id: 'svc', kind: 'service', label: 'Orders svc', count: 3, x: 380, y: 140 },
        { id: 'db', kind: 'db', label: 'Orders DB', x: 570, y: 40 },
        { id: 'stream', kind: 'stream', label: 'Kafka: order-events', x: 570, y: 240 },
        { id: 'fulfil', kind: 'worker', label: 'Fulfilment', count: 2, x: 760, y: 180 },
        { id: 'notify', kind: 'worker', label: 'Notifications', count: 2, x: 760, y: 300 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'svc' },
        { from: 'svc', to: 'db' },
        { from: 'svc', to: 'stream' },
        { from: 'stream', to: 'fulfil' },
        { from: 'stream', to: 'notify' },
      ],
    },
    inject: { down: [{ node: 'stream', count: 1 }] },
    timeline: [
      { t: '14:00', event: 'Planned Kafka migration starts; producers see metadata timeouts during leader moves.' },
      { t: '14:01', event: 'Checkout requests block for 60 s in `kafka.send()`, then fail with 5xx. Reads are unaffected.' },
      { t: '14:03', event: 'A hotfix from last month catches publish errors on some code paths and returns 200 anyway.' },
      { t: '14:06', event: 'You are paged. Postgres is healthy; Kafka is "under maintenance".' },
      { t: '14:20', event: 'Finance reports card captures for orders that Fulfilment has never seen.' },
    ],
    signals: [
      { label: 'Checkout (write) error rate', value: '96%', tone: 'bad' },
      { label: 'Order page (read) error rate', value: '0.1%', tone: 'ok' },
      { label: 'Postgres commits/s', value: '410 (normally 800)', tone: 'warn' },
      { label: 'Kafka produce latency p99', value: '60 s (timeout)', tone: 'bad' },
      { label: 'Orders in DB without OrderPlaced event (last hour)', value: '1,184', tone: 'bad' },
      { label: 'Deploys in last 24 h', value: 'none', tone: 'neutral' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Reads are fine, Postgres is healthy, writes fail and some orders commit without an event. What is the shape of this incident?',
        options: [
          'Postgres is overloaded by the write load; fail over to the replica and retry the orders',
          'The write path waits on Kafka: a dual write that fails or half-succeeds when the broker is down',
          'A network partition between the load balancer and the service is dropping POST requests mid-flight',
          'A bad deploy of the Orders service broke the publish code path for new orders',
        ],
        answer: 1,
        explain:
          'Only the write path fails, and it fails on `kafka.send()`. Postgres commits are down because requests are stuck waiting on Kafka, not because the database is unhealthy. There was no deploy. The orders without events are the tell: commit and publish are two separate writes.',
      },
      {
        title: 'Root cause',
        question: 'Why do some orders exist in Postgres without any event, both today and last month?',
        options: [
          'Kafka lost messages it had acknowledged when brokers restarted during the upgrade',
          'Consumers crashed and committed offsets past events they never processed',
          'The handler commits, then publishes; a crash, timeout or swallowed error in between loses the event',
          'Postgres replication lag hides the matching event rows from the publisher job',
        ],
        answer: 2,
        explain:
          'This is the dual-write problem. Retrying or catching errors only changes which half-failure you get. Last month\'s 312 orders were the same bug triggered by pods killed during a deploy, between COMMIT and publish.',
      },
      {
        title: 'Mitigate now',
        question: 'Kafka will be unstable for another 40 minutes. What is the best immediate action?',
        options: [
          'Raise the producer timeout to 5 minutes so every publish eventually succeeds',
          'Flip the flag that writes events to a `pending_events` table in the same transaction; replay it later',
          'Restart all Orders pods so they reconnect to the brokers that are still up',
          'Disable checkout until Kafka is back so no order is saved without its event',
        ],
        answer: 1,
        explain:
          'An emergency outbox decouples checkout from Kafka right away and makes the missing events recoverable. A longer timeout holds threads and makes checkout even slower. Restarts change nothing. Disabling checkout is the fallback only if no such flag exists.',
      },
      {
        title: 'Prevent',
        question: 'Which follow-up removes this class of failure?',
        options: [
          'Wrap the DB commit and the Kafka send in one 2PC transaction so both succeed or fail',
          'Add retries with backoff around `kafka.send()` and log every send that finally fails',
          'A transactional outbox relayed by Debezium or a poller, idempotent consumers, and an alert on relay lag',
          'Move Kafka maintenance to the night and pre-scale brokers before each upgrade',
        ],
        answer: 2,
        explain:
          'Kafka cannot join an XA transaction, and retries never close the crash window. The outbox makes the event durable with the order, takes the broker off the request path and turns delivery into a retryable background job. It is at-least-once, so consumers must dedupe.',
      },
    ],
    lesson:
      'Writing to a database and a broker in one request has a crash window that no retry can close, and it ties checkout availability to the broker\'s. Make the database the single source of truth: write the event in the same transaction, relay it asynchronously, and make consumers idempotent. Then broker maintenance only delays events, and nothing is lost or invented.',
    realWorld:
      'Debezium\'s outbox event router and Chris Richardson\'s transactional outbox pattern were both written up because teams kept losing events exactly this way during broker outages and deploys.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-ticket-db-failover',
    title: 'The id sequence failover that overwrote messages',
    severity: 'SEV1',
    alert: '🔴 PAGE: chat-api 5xx 100% on POST /messages · ticket-db primary unreachable · then: support spike "my message was replaced by someone else\'s"',
    context:
      'A chat platform stores messages in Cassandra keyed by (channel, message id). Message ids come from a single MySQL "ticket" table (`REPLACE INTO tickets …; SELECT LAST_INSERT_ID()`) with one asynchronously replicated standby. The API (8 pods) mints an id for every request, including cursor tokens for history reads. Peak is 2,500 req/s, 30% sends.',
    workload: { qps: 2500, readRatio: 0.7 },
    patterns: ['distributed-ids', 'leader-election'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Chat clients', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Chat API', count: 8, x: 380, y: 120 },
        { id: 'nosql', kind: 'nosql', label: 'Cassandra (messages)', count: 2, x: 570, y: 40 },
        { id: 'tickets', kind: 'db', label: 'Ticket DB (id sequence)', x: 570, y: 240 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'nosql' },
        { from: 'app', to: 'tickets' },
      ],
    },
    inject: { down: [{ node: 'tickets', count: 1 }] },
    timeline: [
      { t: '09:12', event: 'Ticket DB primary loses its disk. Every API request that needs an id fails.' },
      { t: '09:14', event: 'You are paged: chat is fully down although Cassandra and the API pods are healthy.' },
      { t: '09:19', event: 'Orchestrator promotes the standby, which was 1,840 transactions behind. Sends recover.' },
      { t: '09:25', event: 'Support tickets: messages in some channels show different text and authors than before.' },
      { t: '09:31', event: 'Logs show no duplicate-key errors anywhere.' },
    ],
    signals: [
      { label: 'POST /messages error rate (09:12–09:19)', value: '100%', tone: 'bad' },
      { label: 'Cassandra health', value: 'all nodes UP, p99 4 ms', tone: 'ok' },
      { label: 'Ticket DB', value: 'primary down; standby lag 1,840 txns', tone: 'bad' },
      { label: 'Max message id in Cassandra vs ticket counter after failover', value: 'counter is 1,840 lower', tone: 'bad' },
      { label: 'Duplicate-key errors', value: '0', tone: 'warn' },
      { label: 'API pod CPU', value: '6%', tone: 'neutral' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Cassandra and the API are healthy, but every request fails while the ticket DB is down. What is the shape of the outage?',
        options: [
          'A Cassandra consistency-level problem that makes every write wait for a quorum',
          'A single point of failure on the id path: every request waits on one DB to mint an id',
          'The load balancer health checks are misconfigured and mark the API as down',
          'A network partition inside the Cassandra cluster that blocks writes to every node in the ring',
        ],
        answer: 1,
        explain:
          'The only failed component is the ticket DB, and every request depends on it. A central sequence makes the whole product exactly as available as one MySQL primary.',
      },
      {
        title: 'Root cause',
        question: 'After the failover, why are messages being replaced without any errors?',
        options: [
          'Cassandra lost writes during the outage and replayed old hints over newer data',
          'The lagging standby re-issued 1,840 used ids, and Cassandra upserts let new messages overwrite old ones',
          'Clients cached old message ids and resent edits against the wrong messages',
          'Clock skew between API pods made later writes carry earlier timestamps',
        ],
        answer: 1,
        explain:
          'Asynchronous replication means the standby\'s counter lagged the primary\'s. Reissued ids collide with existing rows, and Cassandra (unlike a SQL primary key) does not reject the duplicate: last write wins. That is why there are no duplicate-key errors.',
      },
      {
        title: 'Mitigate now',
        question: 'What do you do first, right now?',
        options: [
          'Restart the API pods so they drop any ids they cached from the old sequence',
          'Jump the sequence far past Cassandra\'s max id, then restore the 1,840 overwritten messages from backup',
          'Fail back to the old primary, whose sequence is ahead, once the host responds',
          'Switch Cassandra writes to QUORUM so a reused id is rejected instead of applied',
        ],
        answer: 1,
        explain:
          'Every second, more reused ids overwrite more messages, so stop reissuing first. A large jump leaves a gap, which is harmless. Then repair the known range (1,840 ids) from backups. A higher consistency level does not prevent upserts.',
      },
      {
        title: 'Prevent',
        question: 'Which change removes both the outage and the duplicates?',
        options: [
          'Add a second asynchronous standby so a failover always has a closer, fresher copy to promote',
          'Move to a Redis INCR counter, which is much faster and easier to fail over than MySQL',
          'Snowflake ids minted in the API (worker ids leased from etcd), plus `IF NOT EXISTS` inserts',
          'Cache a block of 10 ids in each pod so short ticket DB outages are hidden',
        ],
        answer: 2,
        explain:
          'Local generation takes the id path off any single database, so a database failure cannot stop sends, and leased worker ids make reuse impossible across failovers. Redis INCR has the same async-replication flaw. More standbys only shorten the outage.',
      },
    ],
    lesson:
      'A central id sequence is a single point of failure, and a replicated one can go backwards on failover. Silent overwrite in an upsert store turns that into data loss. Coordinate once (lease a worker id), mint locally, and make collisions loud where they would be destructive.',
    realWorld:
      'GitHub\'s October 2018 incident: after a cross-region MySQL failover, writes that existed only on the old primary had to be reconciled with new writes on the promoted one, which took over 24 hours to untangle.',
  },
];

export const ADRS_C: AdrCase[] = [
  /* ------------------------------------------------------------------ */
  {
    id: 'adr-outbox-relay',
    title: 'Outbox relay: polling publisher or Debezium?',
    context:
      'The Orders service is adopting a transactional outbox on Postgres. It produces about 1,200 events/s at peak (2,500 during sales), consumers need events in order per order id, and Fulfilment wants them within a second. The platform team already runs Kafka Connect with Debezium for two other databases. The Orders team is 5 engineers.',
    patterns: ['outbox', 'idempotency', 'message-queues'],
    options: [
      { name: 'Polling publisher', summary: 'A job selects unpublished outbox rows `FOR UPDATE SKIP LOCKED` every 200 ms, publishes them and marks or deletes them.' },
      { name: 'Debezium outbox router (log tailing)', summary: 'Debezium reads outbox inserts from the WAL through a logical replication slot and routes them to Kafka, keyed by aggregate id.' },
      { name: 'Plain CDC on the orders table', summary: 'Skip the outbox table and stream row changes from `orders` directly to Kafka.' },
    ],
    recommended: 1,
    considerations: [
      { label: 'Per-aggregate ordering', keywords: ['order', 'ordering', 'sequence', 'partition key', 'aggregate', 'version'], why: 'Log tailing preserves commit order; parallel pollers with SKIP LOCKED can reorder events for one order.' },
      { label: 'Load on the primary', keywords: ['load', 'poll', 'query', 'vacuum', 'bloat', 'primary'], why: 'At 2,500 events/s a poller adds thousands of selects, updates and deletes per second, plus vacuum work.' },
      { label: 'Latency', keywords: ['latency', 'lag', 'delay', 'second', 'real-time'], why: 'Log tailing delivers in tens of ms; polling adds up to one interval plus batch time.' },
      { label: 'Operational burden and existing platform', keywords: ['ops', 'operat', 'platform', 'kafka connect', 'team', 'maintain', 'on-call'], why: 'The platform team already runs Debezium, which removes most of its operational cost for this team.' },
      { label: 'Replication slot risk', keywords: ['slot', 'wal', 'disk', 'max_slot_wal_keep_size', 'retention'], why: 'A stopped connector pins WAL on the primary; this must be monitored and capped.' },
      { label: 'Event contract vs schema coupling', keywords: ['contract', 'schema', 'coupl', 'business event', 'payload', 'intent'], why: 'Plain CDC exposes table structure to consumers; an outbox carries deliberate business events.' },
    ],
    expert: {
      decision: 'Use the Debezium outbox event router on a dedicated outbox table, keyed by order id, with the outbox row deleted in the same transaction. Keep a polling publisher as a documented fallback.',
      rationale: [
        'Ordering per order and sub-second latency are hard requirements, and log tailing gives both without extra queries on the primary.',
        'The platform team already operates Kafka Connect, so the incremental operational cost is low.',
        'An outbox table keeps the event contract deliberate (business events with versions), unlike plain CDC on `orders`.',
        'Consumers dedupe by event id, because the relay is at-least-once either way.',
      ],
      consequences: [
        'A replication slot on the Orders primary: alert on slot lag and set `max_slot_wal_keep_size`.',
        'Debezium connector upgrades and failovers become part of the platform runbook.',
        'The outbox table stays nearly empty, so there is no cleanup job.',
      ],
      revisitWhen: 'The platform stops supporting Kafka Connect, or the database moves to one without log access, in which case fall back to the polling publisher partitioned by aggregate id.',
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'adr-id-scheme',
    title: 'Primary keys for a new service: UUIDv7, Snowflake or a sequence?',
    context:
      'A new Payments service on Postgres will start with one database and expects to shard within two years. Ids appear in public URLs and webhooks, and are read by a JavaScript dashboard. Peak is about 2,000 inserts/s. Pods autoscale from 4 to 80, and there is no existing worker-id infrastructure.',
    patterns: ['distributed-ids', 'sharding'],
    options: [
      { name: 'UUIDv7', summary: '128-bit, 48-bit ms timestamp prefix plus random bits; generated in-process with no coordination.' },
      { name: 'Snowflake (64-bit)', summary: '41-bit time, 10-bit worker id, 12-bit sequence; needs worker-id leases and clock guards.' },
      { name: 'Postgres sequence (BIGSERIAL)', summary: 'Strictly ordered 64-bit integers from the database.' },
    ],
    recommended: 0,
    considerations: [
      { label: 'Coordination and future sharding', keywords: ['shard', 'coordinat', 'central', 'sequence', 'single point'], why: 'A database sequence breaks once data spans shards; UUIDv7 needs no coordination at all.' },
      { label: 'Index locality', keywords: ['index', 'b-tree', 'btree', 'locality', 'insert', 'page split'], why: 'Time-ordered keys append to the index; UUIDv4 would scatter inserts.' },
      { label: 'Size and storage', keywords: ['size', 'bytes', '128', '64-bit', 'storage', 'bigint'], why: '16-byte keys cost more storage and index space than 8-byte ones; at 2,000 inserts/s that is affordable.' },
      { label: 'Clock and worker-id operations', keywords: ['clock', 'worker', 'lease', 'ntp', 'skew', 'etcd'], why: 'Snowflake needs worker-id leasing for autoscaled pods and rollback guards; UUIDv7 tolerates both.' },
      { label: 'Leakage and enumeration', keywords: ['leak', 'enumerat', 'guess', 'public', 'volume', 'security'], why: 'Sequential ids in public URLs reveal volume and invite enumeration.' },
      { label: 'Client compatibility', keywords: ['javascript', 'json', 'string', 'precision', '2^53'], why: '64-bit integers lose precision in JavaScript numbers; UUIDs are already strings.' },
    ],
    expert: {
      decision: 'Use UUIDv7 primary keys generated in the service, stored as native `uuid`, with no separate public id.',
      rationale: [
        'No coordination: works unchanged after sharding and with autoscaled pods, and there is no worker-id service to build.',
        'Time-ordered prefix keeps B-tree inserts near-sequential, avoiding the UUIDv4 penalty.',
        'Not enumerable by increment, and safe for JavaScript clients as strings.',
        '2,000 inserts/s makes the extra 8 bytes per key a negligible cost.',
      ],
      consequences: [
        'Larger indexes and foreign keys than BIGINT.',
        'Ordering across pods is only within clock skew; anything needing a strict order uses a separate sequence or timestamp.',
        'The id reveals creation time to the millisecond, which is acceptable here.',
      ],
      revisitWhen: 'Keys must fit 64 bits (e.g. a downstream system with BIGINT columns) or index size becomes a measured problem; then move to Snowflake with leased worker ids.',
    },
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'adr-inbox-fanout-model',
    title: 'In-app inbox: fan-out on write, on read, or hybrid?',
    context:
      'A social app is building an in-app notification inbox ("Alice posted", "Bob replied"). 50M users; the median account has 300 followers, but 2,000 accounts have more than 1M and the largest has 30M. Inbox opens peak at 80k/s. Writes go to Cassandra, which the team operates.',
    patterns: ['notification-fanout', 'caching', 'hot-keys'],
    options: [
      { name: 'Fan-out on write', summary: 'Write one inbox row per follower when an event happens; reads are a single partition scan.' },
      { name: 'Fan-out on read', summary: 'Store each event once per author; on open, merge recent events from everyone the user follows.' },
      { name: 'Hybrid', summary: 'Fan out on write for authors below a follower threshold; merge the few huge authors in at read time.' },
    ],
    recommended: 2,
    considerations: [
      { label: 'Write amplification from the largest audiences', keywords: ['amplification', 'celebrit', 'million', 'followers', 'write cost', 'large audience'], why: 'One 30M-follower post is 30M writes (about 6 GB) under pure fan-out on write.' },
      { label: 'Read cost and latency', keywords: ['read', 'merge', 'latency', 'open', 'scan'], why: 'Pure fan-out on read makes every open merge hundreds of sources at 80k opens/s.' },
      { label: 'Threshold choice', keywords: ['threshold', 'cutoff', 'tier', 'dial'], why: 'The hybrid needs a tunable follower threshold based on measured write capacity and read latency.' },
      { label: 'Caching the merged result', keywords: ['cache', 'cached', 'precompute', 'hot'], why: 'Huge-author posts are read by millions; caching them makes the read-time merge cheap.' },
      { label: 'Delivery lag', keywords: ['lag', 'delay', 'minutes', 'freshness'], why: 'Fanning out a 30M audience on write takes minutes; read-time merge is instant.' },
      { label: 'Operational complexity', keywords: ['complex', 'two paths', 'operat', 'maintain'], why: 'Two code paths need consistent ranking, dedup and pagination.' },
    ],
    expert: {
      decision: 'Hybrid: fan out on write to per-user inbox partitions for authors under 1M followers; for authors above it, store events once and merge them into inbox reads from a cached "recent posts by big authors" set.',
      rationale: [
        'Most events have small audiences, where fan-out on write gives single-partition reads at 80k opens/s.',
        'The 2,000 big authors are the only source of pathological write amplification, and they are few enough to merge at read time.',
        'Their recent posts are hot by definition, so caching them makes the merge cheap.',
      ],
      consequences: [
        'Two code paths, and the merge must dedupe and paginate consistently with the stored inbox.',
        'Crossing the threshold changes an author\'s path; the transition must not drop or duplicate events.',
        'Bounded write cost for any single event.',
      ],
      revisitWhen: 'Read latency for users who follow many big authors exceeds the SLO, or write capacity grows enough to raise the threshold.',
    },
  },
];
