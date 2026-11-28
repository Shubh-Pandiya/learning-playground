import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'outbox',
  framing: {
    clarify: [
      'What breaks if an event is **lost**, and what breaks if it is **delivered twice**? That decides how much rigour you need on each side.',
      'Do consumers need events **in order per entity** (order placed before order shipped), or are events independent?',
      'What latency from commit to consumer is acceptable: 50 ms, 5 s, or a minute?',
      'Which database is it, and can we read its log (Postgres logical replication, MySQL binlog, DynamoDB Streams)?',
      'How many events per second at peak, and how long must they be replayable?',
    ],
    drivers: [
      '**Atomicity of state and event**: the event must exist if and only if the state change committed.',
      '**Broker independence**: the write path must keep working when the broker is down.',
      '**Ordering per aggregate** shapes the relay, the partition key and the consumer.',
      '**Relay cost and lag**: polling load on the primary vs operating a CDC pipeline.',
    ],
  },
  variants: {
    caption: 'All of these exist to avoid a dual write; they differ in what you operate and what consumers receive.',
    columns: ['Approach', 'How events leave', 'Latency', 'Ordering', 'Trade-off'],
    rows: [
      ['**Outbox + polling publisher**', 'Job selects unpublished rows, publishes, marks them', '100 ms–seconds', 'Per poller; parallel pollers can reorder', 'Simple and portable; adds query load and table bloat'],
      ['**Outbox + log tailing**', 'CDC reads outbox inserts from the WAL/binlog', 'Milliseconds', 'Commit order', 'Operate Kafka Connect and replication slots'],
      ['**Plain CDC on business tables**', 'CDC turns row changes into events', 'Milliseconds', 'Commit order', 'Consumers couple to your schema; no business intent in events'],
      ['**Event sourcing**', 'The event log is the source of truth', 'Milliseconds', 'Per stream', 'Big model change; projections for every read'],
      ['**Listen to yourself**', 'Publish first, update own state from the event', 'Broker latency', 'Per partition', 'Your own reads are eventually consistent; broker on the write path'],
    ],
  },
  decisions: [
    {
      title: 'Why the dual write cannot be fixed in place',
      hook: 'Any order of "commit DB" and "publish" has a crash window.',
      body: [
        'Commit then publish: a crash after commit loses the event. Publish then commit: a failed commit leaves a phantom event that consumers act on. Retries narrow the window but never close it, because the process can die between any two instructions.',
        'Two-phase commit is not available: Kafka has no XA support, and its transactions only cover writes to Kafka itself. The fix is to make one system the source of truth and derive the other from it.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Service', 'DB', 'Relay', 'Kafka'],
        messages: [
          { from: 'Service', to: 'DB', label: 'BEGIN; INSERT order' },
          { from: 'Service', to: 'DB', label: 'INSERT outbox row; COMMIT', tone: 'ok' },
          { from: 'DB', to: 'Relay', label: 'WAL: outbox insert', dashed: true },
          { from: 'Relay', to: 'Kafka', label: 'publish (key = order id)' },
          { from: 'Kafka', to: 'Relay', label: 'ack', dashed: true },
          { from: 'Relay', to: 'Relay', label: 'store WAL position' },
        ],
        caption: 'A crash before "store WAL position" republishes on restart: at-least-once.',
      },
      insight: 'The outbox does not make publishing atomic; it makes the intent to publish durable together with the state. Delivery is then an ordinary retryable job.',
    },
    {
      title: 'Polling publisher or log tailing',
      hook: 'Start with polling; move to CDC when load, latency or ordering hurts.',
      body: [
        'A polling publisher is a loop: select a batch of unpublished rows `FOR UPDATE SKIP LOCKED`, publish, mark them published, commit. At a few hundred events/s with a 200 ms interval it is cheap and needs no new infrastructure.',
        'Log tailing (Debezium) reads committed inserts from the WAL or binlog, so it adds no query load and preserves commit order. It needs logical replication enabled, a replication slot, Kafka Connect, and monitoring for slot lag.',
      ],
      code: {
        lang: 'sql',
        code: `-- polling publisher, one batch\nBEGIN;\nSELECT id, aggregate_id, type, payload\n  FROM outbox\n WHERE published_at IS NULL\n ORDER BY id\n LIMIT 500\n FOR UPDATE SKIP LOCKED;\n-- publish batch to Kafka, wait for acks\nUPDATE outbox SET published_at = now() WHERE id = ANY(:ids);\nCOMMIT;`,
        caption: 'SKIP LOCKED lets several pollers share the table, at the cost of cross-batch ordering.',
      },
      insight: 'Parallel pollers with SKIP LOCKED break per-aggregate ordering. If order matters, partition pollers by hash(aggregate_id) or use a single ordered relay.',
    },
    {
      title: 'Consumers: idempotency and the inbox',
      hook: 'At-least-once delivery means every consumer will eventually see a duplicate.',
      body: [
        'Duplicates come from relay restarts, producer retries and consumer rebalances. Each consumer records the event id in a `processed_events` table in the **same transaction** as its side effect; a unique-key violation means "already done".',
        'Where the side effect is idempotent by nature (an upsert keyed by order id with a version check), you may not need an inbox at all. For external calls, pass the event id as the provider\'s idempotency key.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Order + outbox', sub: 'one local txn', tone: 'accent' },
          { label: 'Relay', sub: 'at-least-once' },
          { label: 'Kafka', sub: 'key = aggregate id' },
          { label: 'Consumer', sub: 'inbox check', tone: 'ok' },
          { label: 'Side effect', sub: 'same txn as inbox' },
        ],
        caption: 'Exactly-once effects = durable intent + at-least-once delivery + idempotent consumers.',
      },
      insight: 'Exactly-once is a property of the effect, not of the transport. Design every consumer as if every event arrives twice.',
    },
    {
      title: 'Ordering, versions and cleanup',
      hook: 'Commit order is only preserved if every hop keeps it.',
      body: [
        'Partition Kafka by aggregate id so one order\'s events share a partition. Carry an aggregate `version` in the event so a consumer can drop anything older than what it has applied. That also protects against reordering you did not foresee.',
        'Cleanup depends on the relay. With polling, delete published rows in batches or drop daily partitions; a growing outbox makes every poll slower. With log tailing you can insert and delete the row in the same transaction: the WAL already carries the insert.',
      ],
      insight: 'With CDC, the risk moves from the table to the replication slot. A stopped connector pins WAL on the primary until the disk fills.',
    },
  ],
  evolution: [
    { scale: 'One service, few events', design: 'Outbox table and a polling publisher every 500 ms, one poller, delete after publish.', trigger: 'Polling queries show up in the primary\'s top queries, or lag exceeds a second.' },
    { scale: 'Thousands of events/s', design: 'Debezium outbox router per database, Kafka topics per aggregate type, consumers with inboxes.', trigger: 'Many services each run their own relay; operational load grows.' },
    { scale: 'Many teams', design: 'A shared CDC platform: standard outbox schema, schema registry, slot-lag alerts and replay tooling.', trigger: 'Cross-region consumers or retention needs exceed what the platform provides.' },
  ],
  failures: [
    { name: 'Lost events from a dual write', symptom: 'Rows exist with no downstream effect (paid orders never shipped), clustered around deploys or broker incidents.', detect: 'Reconciliation job comparing source rows with consumer state.', mitigate: 'Adopt the outbox; replay missing events from the reconciliation diff.' },
    { name: 'Replication slot pins WAL', symptom: 'Primary disk fills although the outbox table is small.', detect: 'Slot lag from `pg_replication_slots`; WAL directory size.', mitigate: 'Alert on slot lag, set `max_slot_wal_keep_size`, restart or recreate the connector.' },
    { name: 'Relay stalled', symptom: 'Checkout works but downstream state stops changing.', detect: 'Age of the oldest unpublished event; connector status.', mitigate: 'Alert on lag rather than errors; auto-restart; runbook to resume from the stored position.' },
    { name: 'Out-of-order events', symptom: 'Consumers see `OrderShipped` before `OrderPlaced` and reject or misapply it.', detect: 'Version-gap counters in consumers.', mitigate: 'Partition relay work by aggregate, key by aggregate id, and drop older versions.' },
    { name: 'Poison event blocks a partition', symptom: 'One consumer partition stops; lag grows only there.', detect: 'Per-partition lag and repeated failures on one offset.', mitigate: 'Bounded retries, then a dead-letter topic with an alert.' },
  ],
  numbers: [
    { label: 'Polling interval for a polling publisher', value: '100 ms–1 s' },
    { label: 'Polling batch size', value: '100–1,000 rows' },
    { label: 'Debezium commit-to-Kafka latency', value: 'tens of ms', note: 'typical under normal load' },
    { label: 'Outbox row size', value: '~0.5–2 KB', note: 'id, aggregate, type, JSON payload' },
    { label: 'Kafka retention for replay', value: '3–7 days', note: 'common default range' },
    { label: 'Inbox retention', value: '≥ max redelivery window', note: 'often 7–30 days' },
  ],
  capacity: {
    question: 'An orders service writes 1,500 orders/s at peak, each producing 2 events of 1 KB. You start with a polling publisher. What load does it put on Postgres, and when should you switch to CDC?',
    steps: [
      'Events: 1,500 × 2 = 3,000 rows/s, about 3 MB/s of extra writes (plus index and WAL overhead).',
      'Polling every 200 ms in batches of 1,000: 5 polls/s; each fetches about 600 rows, publishes them, and updates them.',
      'That adds 3,000 updates/s (published_at) and 3,000 deletes/s later, roughly tripling outbox write load, plus vacuum pressure.',
      'With log tailing and insert+delete in the same transaction, the extra cost is the WAL already being written, and the table stays nearly empty.',
    ],
    answer: 'Polling works but adds about 6,000 extra row writes/s and constant vacuum work. At this rate, log tailing is the better default; polling is fine below a few hundred events/s.',
  },
  pitfalls: [
    { trap: '"Publish after commit, and retry on failure."', better: 'Name the crash window and show that only a durable record in the same transaction closes it.' },
    { trap: '"Use Kafka transactions for exactly-once."', better: 'Kafka transactions cover Kafka writes only; the database write is outside them.' },
    { trap: 'Claiming the outbox gives exactly-once delivery.', better: 'It gives at-least-once delivery; consumers must be idempotent.' },
    { trap: 'Adding parallel pollers for throughput without thinking about order.', better: 'Partition by aggregate id end to end and carry versions.' },
  ],
  interview: [
    {
      q: 'An order is saved but sometimes the OrderPlaced event never arrives. Why, and how do you fix it?',
      a: 'It is a dual write: the commit and the publish are separate, so a crash or broker error between them loses the event. Write an outbox row in the same transaction as the order, and have a relay (polling or Debezium) publish it. Consumers dedupe by event id because the relay is at-least-once.',
      followUps: ['Why not publish first?', 'Why not 2PC?', 'How do you find the events already lost?'],
      seniorSignal: 'Explains both crash orders and proposes a reconciliation job for past losses.',
    },
    {
      q: 'Polling or Debezium for the relay?',
      a: 'Polling at low volume: no new infrastructure, easy to reason about. Debezium when polling load, latency or ordering becomes a problem: it reads the WAL in commit order and adds no queries. The cost is Kafka Connect and replication-slot monitoring.',
      followUps: ['What happens if the connector stops for a weekend?', 'How do you scale a polling relay?'],
      seniorSignal: 'Mentions slot lag and `max_slot_wal_keep_size` as the CDC-specific risk.',
    },
    {
      q: 'How do consumers avoid processing an event twice?',
      a: 'An inbox: insert the event id into a processed table in the same transaction as the side effect, with a unique key. A duplicate fails the insert and is acknowledged. For naturally idempotent operations, use upserts with a version check instead.',
      followUps: ['How long do you keep inbox rows?', 'What if the side effect is an HTTP call?'],
      seniorSignal: 'Separates idempotent effects from idempotent delivery and handles external calls with idempotency keys.',
    },
    {
      q: 'How do you keep events for one order in order?',
      a: 'One ordered publisher per aggregate (a single relay, or pollers partitioned by aggregate id), Kafka keyed by aggregate id, and a version in each event so consumers drop older ones.',
      followUps: ['What reorders events in practice?', 'What if a consumer needs order across aggregates?'],
      seniorSignal: 'Treats ordering as an end-to-end property and adds versions as a defensive check.',
    },
    {
      q: 'Outbox or event sourcing?',
      a: 'The outbox keeps the existing state model and adds reliable events, so it is the low-risk default. Event sourcing makes events the source of truth, which pays off when history and temporal queries are product features, at the cost of projections and a new model.',
      followUps: ['Can you migrate from one to the other?', 'What about plain CDC on business tables?'],
      seniorSignal: 'Chooses the smallest change that solves atomicity and reserves event sourcing for when history is the product.',
    },
  ],
  takeaways: [
    'A **dual write** to a DB and a broker always has a crash window; retries do not close it.',
    'Write the event into an **outbox table in the same local transaction** as the state.',
    'Relay by **polling** at low volume, **log tailing** at scale; both are at-least-once.',
    'Make consumers **idempotent** with an inbox, upserts or version checks.',
    'Preserve **per-aggregate order** at every hop and carry a version.',
    'Monitor **relay lag** and replication slots, not just error rates.',
  ],
};

export default d;
