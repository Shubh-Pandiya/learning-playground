import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'message-queues',
  framing: {
    clarify: [
      'What is the latency budget from enqueue to completion: seconds, minutes, or "by tomorrow"? That sets worker count and how much backlog is acceptable.',
      'Can a job run twice without harm? If not, what makes it idempotent (a natural key, a dedup table, a conditional write)?',
      'Does order matter, and at what scope: globally, per user, per entity? Global order caps throughput at one consumer.',
      'What is the shape of load: steady, daily peaks, or bursts 10× the average? Queues absorb bursts, not sustained deficits.',
      'What happens to a job that can never succeed (bad input, deleted entity)? Who looks at the DLQ, and how is it replayed?',
      'Does the producer need to know the result? If yes, you need a status store or callback, not just a queue.',
    ],
    drivers: [
      '**Delivery semantics**: at-least-once is the practical default, so idempotent consumers are a requirement, not an optimisation.',
      '**Throughput vs arrival rate**: average consumer capacity must exceed average arrival rate; Little\'s law sizes concurrency.',
      '**Ordering scope**: the narrower the ordering key, the more parallelism you keep.',
      '**Failure handling**: retry budget, backoff, poison-message isolation and a DLQ with an owner.',
      '**Backpressure**: what producers do when the backlog is too old to be useful.',
    ],
  },
  variants: {
    caption: 'Broker internals live in the queue guide and the Kafka module; this is the choice at pattern level.',
    columns: ['Variant', 'Delivery model', 'Ordering', 'Strength', 'Use when'],
    rows: [
      ['**Work queue (SQS standard, RabbitMQ)**', 'Per-message lease and ack; deleted when done', 'Best effort', 'Simple scaling, per-message retry, delays, DLQ built in', 'Independent background jobs'],
      ['**FIFO / grouped queue (SQS FIFO, RabbitMQ single active consumer)**', 'Lease per message group', 'Strict within a group', 'Per-entity order with parallelism across groups', 'Per-account or per-order workflows'],
      ['**Log as queue (Kafka, Kinesis)**', 'Consumer group commits offsets per partition', 'Strict per partition', 'Replay, very high throughput, many consumer groups', 'High-volume event processing, replay needs'],
      ['**DB-backed job queue (`SKIP LOCKED`, Sidekiq on Redis)**', 'Row or entry claimed by a worker', 'Usually none', 'Enqueue in the same transaction as business data', 'Moderate volume, already on Postgres or Redis'],
      ['**Workflow engine (Temporal, Step Functions)**', 'Durable state machine with retries per step', 'Per workflow', 'Multi-step jobs, timers, compensation, visibility', 'Long-running business processes'],
    ],
  },
  decisions: [
    {
      title: 'Effectively-once = at-least-once + idempotent consumer',
      hook: 'Exactly-once delivery across a network is not on offer; exactly-once effect is something you build.',
      body: [
        'A consumer can crash after doing the work but before acking, so the broker redelivers. Lease expiry while a slow consumer is still working produces two concurrent executions. Design every consumer so a duplicate has no extra effect: derive a deterministic key from the message (order id plus step), record it in the same transaction as the side effect (`INSERT … ON CONFLICT DO NOTHING` into a processed-messages table), and skip if it already exists.',
        'For external side effects (charge a card, send an email), pass an idempotency key to the provider; Stripe and most payment APIs accept one. Where the provider does not, accept a small duplicate rate and say so.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Broker', 'Worker', 'DB'],
        messages: [
          { from: 'Broker', to: 'Worker', label: 'deliver m42' },
          { from: 'Worker', to: 'DB', label: 'BEGIN; insert m42 key' },
          { from: 'Worker', to: 'DB', label: 'apply effect; COMMIT' },
          { from: 'Worker', to: 'Broker', label: 'ack lost (crash)', tone: 'bad', dashed: true },
          { from: 'Broker', to: 'Worker', label: 'redeliver m42' },
          { from: 'Worker', to: 'DB', label: 'key exists: skip', tone: 'ok' },
        ],
        caption: 'Record the dedup key and the effect in one transaction, then ack.',
      },
      insight: 'Ack after commit, never before. Acking first turns at-least-once into at-most-once, and lost work is usually worse than duplicate work.',
    },
    {
      title: 'Retries, poison messages and the DLQ',
      hook: 'Without a retry limit, one bad message can consume a worker forever.',
      body: [
        'Classify failures. Transient ones (timeouts, 503s, throttling) deserve retries with exponential backoff and jitter. Permanent ones (validation error, entity deleted, a bug triggered by this payload) should go to the DLQ immediately, not after ten retries that each block a worker.',
        'A DLQ is only useful with an owner, an alert on depth and age, enough context in the message (error, attempt count, original timestamp) and a tested redrive tool. Redrive after the fix, at a throttled rate, through the same idempotent consumer.',
      ],
      bullets: [
        'Set `maxReceiveCount` (SQS) or a delivery limit from the expected transient-failure duration, typically 3–10 attempts.',
        'Make the lease (visibility timeout) longer than the p99 processing time, or extend it with heartbeats for long jobs.',
      ],
      insight: 'A DLQ nobody reads is just a slower way to lose data. Alert on the age of the oldest DLQ message, not just its depth.',
    },
    {
      title: 'Ordering: narrow the key, keep the parallelism',
      hook: 'Global order means one consumer; per-entity order can scale to thousands.',
      body: [
        'Most "must be in order" requirements are per entity: events for one account, one order, one document. Use message groups (SQS FIFO `MessageGroupId`) or a partition key so each entity\'s messages are processed sequentially while different entities proceed in parallel.',
        'Ordered processing interacts badly with retries: a failing message blocks its group or partition (head-of-line blocking). Decide what happens then: block the group until fixed (correct but stalls that entity), or park the message and later messages for that key in a retry queue together. Moving only the failed message to a DLQ while processing continues silently breaks order.',
      ],
      insight: 'Often you can drop the ordering requirement by making consumers check a version: apply an update only if its version is newer than the stored one. Ordering then becomes an optimisation.',
    },
    {
      title: 'Backpressure: depth is a symptom, age is the SLO',
      hook: 'A queue with 1M messages may be fine; a queue whose oldest message is 2 hours old is not.',
      body: [
        'Queues absorb bursts by converting overload into latency. Measure that latency directly: age of the oldest message, compared with the business deadline. Scale consumers on backlog per worker or on age, not on CPU, because workers waiting on a slow downstream look idle.',
        'When the backlog cannot be drained in time, decide explicitly: shed low-priority work, reject at the producer (429), or let the deadline slip. Scaling consumers is only useful if the downstream they call (a DB, a third-party API) can take the extra load; otherwise more workers just move the queue downstream.',
      ],
      insight: 'Cap consumer concurrency at what the slowest downstream can take. The queue is meant to protect the downstream, not to aim a bigger fire hose at it.',
    },
    {
      title: 'Enqueue reliably: the dual-write problem',
      hook: 'Commit the order, then enqueue the job: a crash in between loses the job.',
      body: [
        'Writing to the database and the broker are two independent operations. Use a transactional outbox: insert the job into an outbox table in the same transaction as the business change, and have a relay (poller or CDC such as Debezium) publish it. Alternatively use a DB-backed queue in the same database, which makes enqueue part of the transaction for free.',
      ],
      insight: 'If you cannot say what happens when the process dies between the commit and the publish, the design loses messages.',
    },
  ],
  evolution: [
    { scale: '~10 jobs/s', design: 'DB-backed job queue (`SELECT … FOR UPDATE SKIP LOCKED`) or Sidekiq; enqueue in the same transaction.', trigger: 'Polling load on the primary, or job volume competing with OLTP queries.' },
    { scale: '~1k jobs/s', design: 'Managed queue (SQS, RabbitMQ quorum queues) with DLQ, idempotent consumers, autoscaling on backlog age, outbox for enqueue.', trigger: 'Multiple teams need the same events, or replay of past messages is required.' },
    { scale: '~100k msgs/s', design: 'Log-based broker (Kafka, Kinesis) partitioned by entity key for ordered, replayable processing; separate retry topics and DLQ.', trigger: 'Multi-step jobs with timers and compensation become tangled chains of queues.' },
    { scale: 'Complex workflows', design: 'Workflow engine for multi-step processes; queues remain for simple fire-and-forget work.', trigger: 'Cross-region processing, data residency, or cost of idle capacity.' },
  ],
  failures: [
    { name: 'Poison message loop', symptom: 'One message fails forever; a worker is permanently busy and throughput drops.', detect: 'Receive count per message; the same message id in error logs repeatedly.', mitigate: 'Delivery limit with DLQ, classify permanent errors and dead-letter them immediately.' },
    { name: 'Duplicate side effects', symptom: 'Customers receive two emails or two charges.', detect: 'Count of side effects per business key; redelivery rate metric.', mitigate: 'Idempotency keys recorded transactionally; provider idempotency keys for external calls.' },
    { name: 'Visibility timeout shorter than processing', symptom: 'The same job runs concurrently on two workers; duplicate rate rises with load.', detect: 'Processing-time p99 versus lease duration; concurrent executions per message id.', mitigate: 'Lease longer than p99, heartbeat to extend, idempotent consumer as the backstop.' },
    { name: 'Backlog never drains', symptom: 'Queue age grows every day; deadlines missed.', detect: 'Age of oldest message vs SLO; arrival rate vs completion rate.', mitigate: 'Add consumers if the downstream can take it; otherwise optimise the job, batch, or shed low-priority work.' },
    { name: 'Retry storm against a recovering dependency', symptom: 'Downstream recovers and is immediately knocked over by the backlog plus retries.', detect: 'Downstream error rate vs consumer concurrency after an incident.', mitigate: 'Concurrency cap, exponential backoff with jitter, gradual ramp-up after recovery.' },
  ],
  numbers: [
    { label: 'Little\'s law', value: 'L = λ × W', note: 'concurrency = arrival rate × time in system' },
    { label: 'SQS visibility timeout', value: 'default 30 s, max 12 h' },
    { label: 'SQS retention', value: 'default 4 days, max 14 days' },
    { label: 'SQS FIFO dedup window', value: '5 min' },
    { label: 'SQS FIFO throughput (default)', value: '300 API calls/s per action', note: '~3,000 msgs/s with batches of 10; high-throughput mode is higher' },
    { label: 'Typical delivery limit before DLQ', value: '3–10 attempts' },
    { label: 'Backlog drain time', value: 'backlog / (capacity − arrival)', note: 'zero headroom means it never drains' },
  ],
  capacity: {
    question: 'Thumbnail jobs arrive at 2,000/s on average with a 10-minute burst at 5,000/s. Each job takes 200 ms of wall time. How many concurrent workers, and how long until the burst backlog drains?',
    steps: [
      'Steady concurrency (Little\'s law): 2,000/s × 0.2 s = 400 jobs in progress. At 70% target utilisation: ~570 worker slots.',
      'Burst: 570 slots handle 570 / 0.2 = 2,850 jobs/s. Arrivals of 5,000/s for 600 s build a backlog of (5,000 − 2,850) × 600 ≈ 1.3M jobs.',
      'Drain after the burst: spare capacity is 2,850 − 2,000 = 850 jobs/s, so 1.3M / 850 ≈ 25 minutes.',
      'If the SLO is "thumbnail within 5 minutes", autoscale on backlog age: doubling to ~1,140 slots during the burst keeps up at 5,700 jobs/s, provided storage and CPU downstream can take it.',
    ],
    answer: 'About 570 worker slots steady state. A 10-minute 2.5× burst costs ~25 minutes of backlog unless workers scale on backlog age; whether that is acceptable is a product decision, so state it.',
  },
  pitfalls: [
    { trap: '"The queue guarantees exactly-once."', better: 'At-least-once delivery plus an idempotent consumer with a transactional dedup key gives exactly-once effect.' },
    { trap: 'Alerting on queue depth only.', better: 'Alert on age of the oldest message against the business deadline, and on DLQ age.' },
    { trap: 'Global ordering "to be safe".', better: 'Order per entity key, or remove the need with version checks, so the system can scale.' },
    { trap: 'Scaling workers whenever the backlog grows.', better: 'Cap concurrency by what the downstream can take; otherwise the queue just moves to the database.' },
    { trap: 'Writing to the DB and then publishing to the queue.', better: 'Transactional outbox or a DB-backed queue so the job and the business change commit together.' },
  ],
  interview: [
    {
      q: 'How do you guarantee an email is sent exactly once?',
      a: 'You cannot guarantee exactly-once delivery, so I aim for exactly-once effect. The consumer derives a key such as (user_id, template, event_id) and inserts it into a sent-emails table with a unique constraint before calling the provider, passing the same key as the provider\'s idempotency key if supported. If the insert conflicts, it skips. The remaining gap is a crash after the provider accepted but before the commit; provider idempotency closes it, otherwise I accept a tiny duplicate rate.',
      followUps: ['Insert before or after the provider call, and why?', 'How long do you keep dedup keys?'],
      seniorSignal: 'Names the remaining gap precisely instead of claiming a perfect guarantee.',
    },
    {
      q: 'The queue backlog is growing and workers show 10% CPU. What is happening?',
      a: 'Workers are waiting, not computing: probably blocked on a slow downstream (a DB, a third-party API) or on a concurrency limit. Adding workers will make it worse if the downstream is the bottleneck. I would look at per-call latency to dependencies, connection-pool waits and throttling responses. Fixes are on the dependency (capacity, batching, caching) or accepting a slower drain; autoscaling on CPU was the wrong signal and should switch to backlog age with a concurrency cap.',
      followUps: ['Which metric would you autoscale on?', 'How do you prevent workers from overwhelming the DB?'],
      seniorSignal: 'Diagnoses I/O-bound consumers and protects the downstream instead of scaling blindly.',
    },
    {
      q: 'A message keeps failing and blocks a FIFO group. What do you do?',
      a: 'First classify the failure. If it is transient, retry with backoff, accepting that the group waits. If it is permanent, the choice is between correctness and progress for that entity: either stop the group and alert (correct order, stalled entity), or move the failed message and the rest of that key\'s messages to a parking queue and process them together after the fix. Moving only the failed message to the DLQ while later ones continue silently breaks order.',
      followUps: ['How would you redrive the parked messages?', 'Could version checks remove the ordering requirement?'],
      seniorSignal: 'Understands head-of-line blocking and that DLQ plus ordering needs a per-key parking strategy.',
    },
    {
      q: 'Queue or Kafka for a job system?',
      a: 'For independent jobs that each need retries, delays and a DLQ, a work queue (SQS, RabbitMQ) is simpler: per-message acks, built-in redrive and no partition management. Kafka fits when throughput is very high, several consumer groups need the same stream, or replay matters; but per-message retry means retry topics, and one slow message delays its partition. The detailed Kafka mechanics belong in its own module; here the question is semantics: per-message lifecycle versus an ordered, replayable log.',
      followUps: ['How do you retry a single message in Kafka without blocking the partition?', 'What does replay give you in practice?'],
      seniorSignal: 'Chooses on delivery semantics and operational fit, not on popularity.',
    },
    {
      q: 'How do you size workers for a queue?',
      a: 'Little\'s law: in-flight jobs = arrival rate × processing time. At 2,000 jobs/s and 200 ms per job that is 400 concurrent jobs; at a 70% utilisation target, about 570 slots. Then check burst behaviour: the backlog grows at (arrival − capacity) and drains at (capacity − arrival), so I compare drain time with the deadline. Autoscale on backlog age with a concurrency cap set by the downstream.',
      followUps: ['Why does zero headroom mean the backlog never drains?', 'How do threads vs processes change this?'],
      seniorSignal: 'Uses Little\'s law and drain-time arithmetic and connects them to an SLO.',
    },
  ],
  takeaways: [
    'At-least-once is the default; build **exactly-once effect** with idempotent consumers and transactional dedup keys.',
    '**Ack after commit**; acking first silently converts to at-most-once.',
    'Retry transient failures with **backoff and jitter**; dead-letter permanent ones at once, and give the DLQ an owner.',
    'Order **per entity**, not globally; version checks can remove the need.',
    'Alert on **age of the oldest message**, and scale on backlog with a concurrency cap.',
    'Use an **outbox** or a DB-backed queue so enqueue commits with the business change.',
  ],
};

export default d;
