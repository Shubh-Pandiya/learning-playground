import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'pub-sub',
  framing: {
    clarify: [
      'Do consumers need to act **before** the user gets a response? If yes, it is not a pub/sub use case; it is a synchronous call or a saga.',
      'How many subscribers now and in two years, and how different are their speeds? Fan-out cost and slow-subscriber isolation follow from this.',
      'Do new subscribers need **history** (replay from last month) or only events from now on?',
      'What ordering do subscribers need, and per what key? Per order, per account, or none?',
      'Who owns the event schema, and how will it evolve without breaking unknown consumers?',
      'Can the event carry the state consumers need, or must they call back to the producer?',
    ],
    drivers: [
      '**Decoupling in identity, time and scale**: the producer must not know or wait for subscribers.',
      '**Per-subscriber isolation**: each subscriber needs its own cursor or queue so a slow one never slows the others.',
      '**Fan-out cost**: delivered bytes = publish rate × message size × subscribers; at scale this, not publish rate, sizes the system.',
      '**Contract stability**: events are a public API with unknown consumers; schema evolution rules matter more than for RPC.',
      '**Reliable publish**: the event must be published if and only if the state change committed.',
    ],
  },
  variants: {
    caption: 'Kafka internals live in the Kafka module; here they are compared as fan-out mechanisms.',
    columns: ['Variant', 'Per-subscriber state', 'Replay', 'Ordering', 'Use when'],
    rows: [
      ['**Topic → queue per subscriber (SNS → SQS, Pub/Sub subscriptions)**', 'A queue or subscription each', 'Limited (Pub/Sub seek to a snapshot or time)', 'Optional per ordering key', 'Independent services reacting to business events'],
      ['**Log with consumer groups (Kafka, Kinesis, Pulsar)**', 'An offset per group per partition', 'Yes, within retention', 'Per partition', 'High volume, replay, stream processing, new consumers needing history'],
      ['**Ephemeral pub/sub (Redis Pub/Sub, NATS core)**', 'None; delivered only to connected subscribers', 'No', 'Per connection', 'Live signals where loss is fine (presence, cache invalidation hints)'],
      ['**Push webhooks**', 'Delivery attempts per endpoint', 'Sometimes via re-send API', 'Usually none', 'External consumers (partners, customers) across the internet'],
      ['**CDC as the event source (Debezium)**', 'Connector offset in the DB log', 'From the retained DB log or topic', 'Per row or table key', 'Publishing changes from systems you cannot modify'],
    ],
  },
  decisions: [
    {
      title: 'Thin events or fat events',
      hook: 'What you put in the event decides whether subscribers stay decoupled from the producer.',
      body: [
        'A thin event (`OrderPlaced {order_id}`) is easy to evolve, but every subscriber calls back to the Orders API to get details. That recreates the coupling and load you tried to remove, and the callback may see a newer state than the event described. A fat event (event-carried state transfer) includes the data subscribers need, so they can act alone, at the cost of a larger payload and a wider contract to keep stable.',
        'A practical rule: include the state of the aggregate as of this event plus a version number, keep it to what most subscribers need, and let rare subscribers call back for the rest.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Thin (notification)', points: ['Just ids', 'Subscribers call back', 'Producer stays in the read path', 'Easy to evolve'], tone: 'warn' },
          { name: 'Fat (state transfer)', points: ['Carries needed state', 'Subscribers act alone', 'Bigger payloads', 'Wider contract'], tone: 'ok' },
        ],
        caption: 'Martin Fowler\'s taxonomy: event notification vs event-carried state transfer.',
      },
      insight: 'Thin events plus synchronous callbacks are often the worst of both: asynchronous complexity with synchronous coupling.',
    },
    {
      title: 'Every subscriber gets its own cursor',
      hook: 'One shared queue for all subscribers splits events between them instead of copying them.',
      body: [
        'Fan-out needs per-subscriber state: an SQS queue per subscriber behind SNS, a subscription per service in Google Pub/Sub, or a consumer group per service on a log. That isolation is the point: Analytics can be down for two hours and replay its backlog, while Inventory stays current.',
        'Retention becomes a per-subscriber budget: an outage longer than retention (SQS default 4 days, Pub/Sub 7 days, Kafka typically 7 days) loses events for that subscriber. Alert on per-subscriber lag and age well before retention.',
      ],
      insight: 'Name a lag SLO per subscriber. "The pipeline is healthy" means nothing if one subscriber is three days behind and about to lose data.',
    },
    {
      title: 'Ordering and duplicates are per subscriber',
      hook: 'Subscribers will see duplicates and, in many systems, reordering.',
      body: [
        'Most brokers deliver at-least-once, so every subscriber must be idempotent, keyed on the event id. Ordering, where offered, is per key (a partition key on Kafka, an ordering key on Pub/Sub, a message group on SNS/SQS FIFO) and only holds if the producer publishes in order for that key.',
        'Make subscribers robust anyway: carry an aggregate version in each event and apply an update only if its version is newer than the stored one. That turns reordering into a no-op and lets you use cheaper unordered delivery.',
      ],
      insight: 'Version-gated updates are the cheapest ordering guarantee: they work across retries, replays and redrives.',
    },
    {
      title: 'Fan-out cost and filtering',
      hook: 'Ten subscribers turn 100 MB/s of publishes into 1 GB/s of deliveries.',
      body: [
        'Broker egress, consumer CPU and per-message pricing scale with deliveries, not publishes. Filter at the broker (SNS filter policies, Pub/Sub subscription filters) so each subscriber receives only what it needs, and split very different event types into separate topics instead of one firehose that every subscriber must parse and discard.',
        'For huge fan-out (millions of mobile clients, every user\'s followers), broker-level pub/sub is the wrong tool; use a fan-out service that writes to per-recipient inboxes or push channels, with its own batching and rate control.',
      ],
      insight: 'Ask "deliveries per second" in capacity planning. Publish rate alone under-estimates cost by the subscriber count.',
    },
    {
      title: 'Choreography has a visibility cost',
      hook: 'With events, nobody owns "is this order fully processed?"',
      body: [
        'Choreography (each service reacts to events) keeps services independent, but the end-to-end flow exists only in people\'s heads. Add trace context to event headers, maintain an event catalogue with owners and consumers, and alert on missing outcomes ("order placed but no receipt after 10 minutes"). When a business process has steps that must all happen, with compensation on failure, an orchestrator (saga) is usually clearer.',
        'Watch for event cycles: service A reacts to B\'s event by emitting one that B reacts to. Include a causation id and refuse to re-emit for events you caused.',
      ],
      insight: 'Use pub/sub for side effects that may happen later. Use orchestration for processes whose completion you must guarantee and report.',
    },
  ],
  evolution: [
    { scale: 'Monolith', design: 'In-process events or a DB table of events; side effects run in background jobs.', trigger: 'A second service needs the same events; the monolith calls it synchronously.' },
    { scale: 'A few services', design: 'Managed topic with a queue per subscriber (SNS → SQS), outbox for reliable publish, idempotent subscribers.', trigger: 'Subscribers need replay or history, or volume reaches tens of thousands of events per second.' },
    { scale: 'Event backbone', design: 'Log-based platform (Kafka, Pulsar) with schema registry, per-team topics, consumer groups and retention per topic.', trigger: 'Dozens of teams; nobody knows who consumes what, and schema changes break consumers.' },
    { scale: 'Many teams', design: 'Event catalogue with ownership, compatibility checks in CI, per-subscriber lag SLOs, tracing through events.', trigger: 'Cross-region consumers and data residency; replicate topics between regions deliberately.' },
  ],
  failures: [
    { name: 'Lost event after commit', symptom: 'Order exists but no receipt or inventory reservation ever happened.', detect: 'Reconciliation job comparing DB state to downstream outcomes; outbox relay lag.', mitigate: 'Transactional outbox or CDC so publish is tied to commit.' },
    { name: 'Slow subscriber exceeds retention', symptom: 'After a long outage one subscriber resumes and silently misses days of events.', detect: 'Per-subscriber lag and oldest-unacked age vs retention.', mitigate: 'Lag alerts at a fraction of retention, longer retention for critical subscribers, backfill from source of truth.' },
    { name: 'Breaking schema change', symptom: 'Some subscribers start failing to deserialise; their DLQs fill up.', detect: 'Deserialisation error rate per subscriber; schema registry compatibility failures.', mitigate: 'Backward-compatible evolution only (add optional fields), compatibility checks in CI, new topic for breaking changes.' },
    { name: 'Duplicate side effects', symptom: 'Customers receive two notifications for one event.', detect: 'Effects per event id greater than one.', mitigate: 'Idempotent subscribers keyed on event id; provider idempotency keys.' },
    { name: 'Event storm or cycle', symptom: 'Publish rate climbs exponentially; brokers and subscribers saturate.', detect: 'Publish rate anomaly; same causation chain repeating.', mitigate: 'Causation ids, do not react to self-caused events, rate limits per producer.' },
  ],
  numbers: [
    { label: 'Fan-out delivery rate', value: 'publish rate × subscribers' },
    { label: 'SNS subscriptions per standard topic', value: 'up to 12.5M' },
    { label: 'Google Pub/Sub ack deadline', value: 'default 10 s, max 600 s' },
    { label: 'Unacked retention: SQS / Pub/Sub / Kafka default', value: '4 d / 7 d / 7 d' },
    { label: 'Availability of 3 synchronous dependencies at 99.9%', value: '≈ 99.7%', note: 'the cost pub/sub removes from the request path' },
    { label: 'Typical managed pub/sub end-to-end latency', value: 'tens of ms', note: 'higher with batching or cross-region' },
  ],
  capacity: {
    question: 'An order platform publishes 5k events/s at peak, 2 KB each, to 12 subscribers. What is the delivery load, and what retention do you need if a subscriber may be down for a weekend?',
    steps: [
      'Publish bandwidth: 5k × 2 KB = 10 MB/s.',
      'Delivery bandwidth: 10 MB/s × 12 = 120 MB/s ≈ 1 Gbps at peak, about 10 TB/day if sustained.',
      'Weekend outage: 60 h × average 2k events/s × 2 KB ≈ 860 GB of backlog for that one subscriber.',
      'Retention: at least 3 days plus margin, so 7 days, with a lag alert at 24 h.',
    ],
    answer: 'Plan for ~1 Gbps of deliveries, not 80 Mbps of publishes, and 7-day retention with lag alerts. Broker-side filtering that cuts the average subscriber to a third of events would cut delivery cost by about two-thirds.',
  },
  pitfalls: [
    { trap: 'Using one queue for several consumers that all need every event.', better: 'One subscription, queue or consumer group per subscriber, each with its own lag SLO.' },
    { trap: '"Publish the event after the DB commit."', better: 'Transactional outbox or CDC, so the event is published if and only if the commit happened.' },
    { trap: 'Thin events and synchronous callbacks for details.', better: 'Event-carried state with a version, so subscribers act without calling the producer.' },
    { trap: 'Assuming global ordering and exactly-once.', better: 'At-least-once, per-key ordering at best, idempotent and version-gated subscribers.' },
    { trap: 'Moving a business process that must complete into choreography.', better: 'Orchestrate processes that need completion guarantees; use events for side effects.' },
  ],
  interview: [
    {
      q: 'Checkout must notify Inventory, Email, Analytics and Fraud. Design it.',
      a: 'Checkout commits the order and writes an `OrderPlaced` event to an outbox table in the same transaction; a relay publishes it to a topic. Each service has its own subscription or queue, so a slow Analytics consumer never delays Email. The event carries what most consumers need (items, amounts, customer id, order version). Consumers are idempotent on event id. If fraud must approve before the order is confirmed, that step is a synchronous call or an orchestrated saga step, not a fire-and-forget subscriber.',
      followUps: ['What if Inventory must reserve stock before confirming?', 'How do you add a fifth subscriber with history?'],
      seniorSignal: 'Separates must-complete steps from side effects and covers reliable publish and per-subscriber isolation.',
    },
    {
      q: 'Subscribers sometimes apply events out of order. Fix it.',
      a: 'Two layers. Ask for per-key ordering from the broker (ordering key or partition key = order id) and make sure the producer publishes per key in commit order, which the outbox relay can do. Then make subscribers immune anyway: each event carries the aggregate version, and a subscriber applies it only if the version is newer than what it has stored. Redrives and replays then cannot regress state.',
      followUps: ['Why is the broker guarantee alone not enough?', 'What about events for different keys that depend on each other?'],
      seniorSignal: 'Uses version gating as the real guarantee and broker ordering as an optimisation.',
    },
    {
      q: 'A subscriber was down for 5 days and retention is 4. What now?',
      a: 'It lost events and must be backfilled from the source of truth: export the affected entities from the producer\'s database or a data lake copy and replay them through the same idempotent handler, then resume from the live subscription. Afterwards: alert on per-subscriber lag at a fraction of retention, raise retention for critical subscribers, and consider a log-based platform where long retention is cheap.',
      followUps: ['How do you avoid double-processing the overlap?', 'Who owns the backfill tooling?'],
      seniorSignal: 'Has a recovery path that does not depend on the broker, and fixes the alerting gap.',
    },
    {
      q: 'Pub/sub or direct calls between services?',
      a: 'Direct calls when the caller needs the answer to continue, or the action must succeed before replying to the user. Pub/sub for side effects that can complete later, when you want to add consumers without changing the producer, and when you want an outage in one consumer to have no effect on the producer. The cost is eventual consistency, harder end-to-end visibility and contracts with unknown consumers.',
      followUps: ['How do you show the user that the side effects have finished?', 'How do you trace a request through events?'],
      seniorSignal: 'States the decision rule and names the costs taken on.',
    },
    {
      q: 'You publish 1k events/s but the broker bill is huge. Why?',
      a: 'Cost scales with deliveries, not publishes. With 30 subscribers that is 30k deliveries/s, and if most subscribers discard most events, you pay for traffic nobody uses. I would add broker-side filters per subscription, split the firehose topic by event type, and slim payloads to what subscribers need. I would also check for retry loops inflating deliveries.',
      followUps: ['Where does filtering happen in SNS vs Kafka?', 'When is splitting topics worse?'],
      seniorSignal: 'Reasons in deliveries per second and finds waste in fan-out rather than in publish volume.',
    },
  ],
  takeaways: [
    'Pub/sub is for **side effects that may complete later**; must-complete steps need a call or a saga.',
    'Each subscriber gets **its own cursor** and its own lag SLO, alerted well before retention.',
    'Publish through an **outbox or CDC** so events exist only for committed changes.',
    'Prefer **event-carried state with a version** over thin events plus callbacks.',
    'Subscribers are **idempotent and version-gated**; broker ordering is an optimisation.',
    'Capacity is **deliveries per second**: publish rate × subscribers; filter at the broker.',
  ],
};

export default d;
