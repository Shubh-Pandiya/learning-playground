import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'pubsub',
  eli5: {
    analogy: 'A newspaper with subscribers, not a letter to one person',
    story: [
      'A newspaper prints each edition once. It does not know who reads it. Anyone who subscribes gets a copy at their door, and a new subscriber can sign up tomorrow without the newsroom changing anything.',
      'Some subscribers only want the sports section, so the paper can send them just that part (a filter). Some read the paper the moment it lands (push); others pick it up from the newsstand when they have time (pull). A subscriber on holiday can ask the newsstand to keep their copies (a durable subscription) or simply miss them (ephemeral).',
      'Publish/subscribe (pub/sub) is that model for software. A publisher sends an event to a **topic** once; the broker gives a copy to every **subscription**. Publisher and subscribers never call each other directly, so teams can add consumers without touching the producer. The cost: more copies, weaker ordering, and the need to handle duplicates.',
    ],
    mapping: [
      {
        everyday: 'The newspaper edition',
        technical: 'An **event** or message published to a **topic** (SNS topic, Pub/Sub topic, Kafka topic, NATS subject).',
      },
      {
        everyday: 'A subscriber’s delivery address',
        technical: 'A **subscription**: the broker’s record of one consumer group, with its own backlog and ack state.',
      },
      {
        everyday: 'Sports-section-only subscribers',
        technical: 'A **filter** on the subscription (SNS filter policy, Pub/Sub attribute filter, Service Bus SQL filter).',
      },
      { everyday: 'Paper thrown at the door', technical: '**Push**: the broker calls your HTTPS endpoint or function.' },
      {
        everyday: 'Picking it up at the newsstand',
        technical: '**Pull**: your consumers fetch batches when they have capacity (Pub/Sub StreamingPull, SQS behind SNS, Kafka poll).',
      },
      {
        everyday: 'Holding papers while you are away',
        technical:
          'A **durable subscription** keeps unacked messages for a retention period; an **ephemeral** one (Redis Pub/Sub, core NATS) drops them if you are offline.',
      },
    ],
    terms: [
      { term: 'Topic', means: 'A named channel. Publishers write to it; they do not know who reads.' },
      {
        term: 'Subscription',
        means:
          'One independent stream of copies from a topic. Each subscription gets every matching message; consumers sharing one subscription split the work.',
      },
      { term: 'Fan-out', means: 'One publish becomes N deliveries, one per subscription.' },
      { term: 'Ack', means: 'The subscriber’s "done" signal. Unacked messages are redelivered after the ack deadline.' },
      { term: 'Ordering key', means: 'A key (such as an order id) that tells the broker to deliver messages with that key in publish order.' },
      {
        term: 'At-least-once',
        means: 'The usual delivery mode: no message is lost while it is retained, but duplicates can arrive. Subscribers must be idempotent.',
      },
      { term: 'Seek / replay', means: 'Moving a subscription back to a time or snapshot so retained messages are delivered again.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One event, three subscriptions',
      alt: 'A publisher sends one event to a topic. The broker stores it durably and records it for three subscriptions. A filter drops it for the analytics subscription. The billing subscription is pushed to an HTTPS endpoint, the search subscription is pulled by workers. Each acks independently; an unacked copy is redelivered after the ack deadline.',
      art: `
 publisher --1 publish(evt, attrs)--> [ topic ]
                2 stored, ack to publisher
       .--------------+---------------.
       v              v               v
 sub: billing    sub: search     sub: analytics
 (push)          (pull)          filter: region=EU
   |                |               3 no match ->
   4 POST /hook     4 worker pulls    auto-acked
   5 HTTP 200=ack   5 ack(id)
 6 no ack before deadline -> redeliver that copy
`,
    },
    layers: [
      {
        layer: 'Disk',
        detail:
          '**Storage:** Durable brokers write the message once and keep **per-subscription state** (which messages are outstanding, acked or due for redelivery). Google Pub/Sub keeps unacked messages for 7 days by default (10 minutes to 31 days). SNS does not store messages for later reads; durability comes from subscribing an SQS queue. Redis Pub/Sub and core NATS keep nothing: a message goes to whoever is connected at that moment.',
      },
      {
        layer: 'Data structure',
        detail:
          '**Subscription state:** Each subscription starts from the moment it is created: Google documents that only messages published **after** the subscription exists are available to it. To read history you need topic retention plus a **seek**, or a log-based system (Kafka, Pulsar) where a new consumer group can start at the earliest offset.',
      },
      {
        layer: 'Network',
        detail:
          '**Delivery:** Push sends each message to an endpoint and treats certain HTTP codes as an ack (Pub/Sub: 102, 200, 201, 202, 204); anything else, or a timeout, is a nack. Pull lets consumers ask for messages and control how many are outstanding (**flow control**). Ack deadlines decide when an unacked copy is resent (Pub/Sub: 10 s default, up to 600 s).',
      },
      {
        layer: 'CPU',
        detail:
          '**Routing and filters:** Filters are evaluated in the broker. Pub/Sub filters on **attributes only**, not the payload; SNS can filter on message attributes or on the JSON body; Service Bus supports SQL, Boolean and correlation filters. A message that matches nothing for a subscription is simply not delivered there (Pub/Sub auto-acks it).',
      },
      {
        layer: 'Protocol',
        detail:
          '**Ordering and duplicates:** Without an ordering key, messages can arrive in any order and more than once. Ordering keys serialise delivery per key, at a throughput cost (Pub/Sub: 1 MBps publish per ordering key). Exactly-once modes exist (Pub/Sub pull subscriptions in one region; SNS FIFO to SQS FIFO), but each has limits, so idempotent subscribers stay the default.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Topology and routing: who gets a copy',
      intro:
        'The first design choice is how events are named and routed. It decides how easy it is to add a subscriber, how much each subscriber receives that it does not need, and how much the broker bill grows with each new consumer.',
      strategies: [
        {
          name: 'Topic-based pub/sub (one topic per event type)',
          plain: 'Publish each kind of event (OrderPlaced, PaymentFailed) to its own named topic. Every subscription on that topic gets every message.',
          how: [
            'Name topics after facts that happened, owned by the producing team: `orders.order-placed.v1`.',
            'Each consuming team creates its own subscription; the publisher does not change.',
            'Put routing fields (type, region, tenant) in attributes or headers so filters can use them later.',
            'Decide per topic who may publish and who may subscribe (IAM), and document the schema.',
          ],
          diagram: {
            title: 'Topics decouple producers from consumers',
            alt: 'The order service publishes to an order-placed topic. Billing, email and analytics each have their own subscription and receive a copy. A new fraud subscription is added later without changing the order service.',
            art: `
 order svc --publish--> [ orders.order-placed ]
                          |      |      |      :
                          v      v      v      v
                       billing email  analytics fraud
                                            (added later,
                                             no producer change)
`,
          },
          pros: ['Adding a consumer needs no producer change or deploy.', 'Clear ownership: the topic is the producer’s public contract.'],
          cons: ['Too many fine-grained topics become hard to discover and govern.', 'Too few coarse topics push filtering work onto every subscriber.'],
          useCases: ['Domain events between microservices.', 'Notifying several systems that an upload, signup or payment happened.'],
          avoidWhen: 'There is exactly one consumer that must do the work once; a plain queue is simpler.',
        },
        {
          name: 'Fan-out to a queue per subscriber (SNS to SQS)',
          plain: 'The topic delivers each message into a separate durable queue for every consumer, so each one reads at its own pace and retries on its own.',
          how: [
            'Create one SQS queue per consuming service and subscribe it to the SNS topic.',
            'Enable raw message delivery if consumers want the original body instead of the SNS envelope.',
            'Give each queue its own visibility timeout, DLQ and alarms.',
            'For strict order and dedup use an SNS FIFO topic with SQS FIFO queues.',
          ],
          diagram: {
            title: 'Topic plus a buffer per consumer',
            alt: 'An SNS topic copies each message into three SQS queues. Each queue has its own consumer and dead-letter queue, so a slow or failing consumer only builds its own backlog.',
            art: `
                 [ SNS topic ]
          .-----------+-----------.
          v           v           v
     [SQS billing] [SQS email] [SQS search]
          |           |           |
     billing svc   email svc   search svc (slow)
          |           |        backlog grows here
         DLQ         DLQ       only; others fine
`,
          },
          pros: [
            'Isolation: one slow or broken consumer cannot block the others.',
            'Each consumer gets queue features: retention, DLQ, batching, scaling on depth.',
          ],
          cons: ['N queues means N copies, N bills and N sets of alarms.', 'Two services to configure and secure (topic policy plus queue policy).'],
          useCases: ['Microservices on AWS reacting to the same event at different speeds.', 'Buffering bursty events in front of Lambda or worker fleets.'],
          avoidWhen: 'Consumers need to replay history from days ago; a log (Kafka, Kinesis, Pulsar) fits better.',
        },
        {
          name: 'Broker-side filter policies (content-based filtering)',
          plain:
            'Each subscription declares which messages it wants, and the broker only delivers those, instead of every subscriber receiving everything and discarding most of it.',
          how: [
            'Publish routing fields as attributes: `type`, `region`, `tier`.',
            'Attach a filter: SNS filter policy on attributes or the JSON body; Pub/Sub filter on attributes only; Service Bus SQL or correlation filter.',
            'Keep filters simple and test them with sample messages before rollout.',
            'Monitor per-subscription delivery counts so a broken filter shows up as a sudden drop.',
          ],
          diagram: {
            title: 'Filtering in the broker',
            alt: 'Events with region and type attributes reach the topic. The EU subscription only receives events with region EU, the refunds subscription only receives type refund. Non-matching messages are not delivered to that subscription.',
            art: `
 evt{region=EU,type=order}  --.
 evt{region=US,type=refund} --+--> [ topic ]
 evt{region=EU,type=refund} --'      |
            .------------------------+-----------.
            v                                    v
  sub eu-ops: region = EU          sub refunds: type = refund
  gets: 1st, 3rd                   gets: 2nd, 3rd
`,
          },
          pros: [
            'Cuts deliveries, egress and consumer compute (the lab shows about 90% fewer deliveries).',
            'Subscribers stay simple; routing lives in config.',
          ],
          cons: [
            'A wrong filter silently drops events for that subscriber.',
            'Limited expressiveness; Pub/Sub cannot filter on the payload, SNS policies have size and complexity limits.',
          ],
          useCases: ['Regional or per-tenant consumers on a shared topic.', 'A team that only needs a few event types out of a busy topic.'],
          avoidWhen: 'The routing decision needs a database lookup or complex logic; do it in a router service instead.',
        },
        {
          name: 'Hierarchical subjects with wildcards (NATS, MQTT)',
          plain: 'Name messages with dotted or slashed paths like `telemetry.eu.device42.temp`, and let subscribers use wildcards to select a whole branch.',
          how: [
            'Design the subject hierarchy from general to specific: domain, region, entity, field.',
            'NATS uses `*` for one token and `>` for the rest; MQTT uses `+` and `#`.',
            'Grant permissions on subject prefixes so tenants only see their branch.',
            'Avoid putting high-cardinality ids too early in the path; it makes wildcards less useful.',
          ],
          diagram: {
            title: 'One subject tree, many views',
            alt: 'Messages are published on subjects such as telemetry.eu.dev1.temp. One subscriber uses telemetry.eu.> to receive everything in the EU branch, another uses telemetry.*.*.temp to receive only temperature readings from every region.',
            art: `
 publish: telemetry.eu.dev1.temp
          telemetry.eu.dev1.hum
          telemetry.us.dev9.temp
 sub A: telemetry.eu.>       -> dev1.temp, dev1.hum
 sub B: telemetry.*.*.temp   -> eu dev1, us dev9
 sub C: telemetry.us.dev9.*  -> us dev9 only
`,
          },
          pros: ['Very cheap routing and very flexible selection.', 'Natural fit for IoT, telemetry and per-tenant isolation.'],
          cons: [
            'Subject naming becomes an API; renaming later is painful.',
            'Core NATS and plain MQTT QoS 0 are fire-and-forget: offline subscribers miss messages.',
          ],
          useCases: ['IoT devices and edge telemetry (MQTT).', 'Low-latency service-to-service signals and request/reply (NATS).'],
          avoidWhen: 'You need durable replay and audit; use JetStream, a Kafka topic or a cloud pub/sub with retention.',
        },
      ],
    },
    {
      name: 'Durability and replay: what happens when a subscriber is away',
      intro:
        'Subscribers crash, deploy and fall behind. Whether they miss events in that time, and whether a new or fixed subscriber can read history, depends on how the broker stores messages per subscription.',
      strategies: [
        {
          name: 'Ephemeral pub/sub (Redis Pub/Sub, core NATS)',
          plain:
            'The broker forwards each message only to subscribers connected at that moment and keeps nothing. It is fast and simple, and offline subscribers miss messages.',
          how: [
            'Clients `SUBSCRIBE` (Redis) or subscribe to a subject (NATS) and receive while connected.',
            'Delivery is at-most-once: no acks, no redelivery.',
            'Redis disconnects a subscriber whose output buffer grows past its limits (default hard 32 MB, soft 8 MB for 60 s).',
            'Use it for signals that can be lost or rebuilt: cache invalidation, presence, live UI updates.',
          ],
          diagram: {
            title: 'Connected now, or never',
            alt: 'A publisher sends messages 1 to 4. Subscriber A is connected the whole time and gets all four. Subscriber B is offline during messages 2 and 3 and never receives them.',
            art: `
 publish:   m1    m2    m3    m4
 sub A:     m1    m2    m3    m4   (connected)
 sub B:     m1    --    --    m4   (offline 2..3)
                  ^ gone: nothing stored, no retry
`,
          },
          pros: ['Sub-millisecond fan-out with almost no configuration.', 'No storage, no backlog to manage.'],
          cons: [
            'Messages are lost during disconnects, deploys and slow-client cutoffs.',
            'No ack or replay, so no way to know a subscriber missed something.',
          ],
          useCases: ['Cache invalidation broadcasts where a miss means a short stale read.', 'Typing indicators, presence, live dashboards.'],
          avoidWhen: 'Losing a message changes money, inventory or user-visible state; use a durable subscription or Redis Streams.',
        },
        {
          name: 'Durable subscription with retention and acks',
          plain:
            'The broker keeps a backlog per subscription until each message is acked or expires, so a subscriber that is down for a while catches up when it comes back.',
          how: [
            'Create the subscription before the first event you care about is published; it does not see older messages.',
            'Set retention longer than your worst outage plus recovery time (Pub/Sub: 10 minutes to 31 days, default 7 days).',
            'Ack only after the work is committed; set the ack deadline above p99 processing time.',
            'Alarm on backlog size and oldest unacked message age.',
          ],
          diagram: {
            title: 'Backlog held while the subscriber is down',
            alt: 'The topic receives 100 events per second. The subscriber is offline from 40 to 70 seconds; the subscription backlog grows to 3,000 messages and drains after it reconnects, with nothing missed.',
            art: `
 backlog
 3000 |            /\\
      |           /  \\
      |          /    \\
    0 |---------/      \\----------
      0        40   70           120 s
      subscriber offline 40..70: held, then drained
`,
          },
          pros: ['Survives subscriber crashes and deploys without loss (within retention).', 'Backlog and age metrics show health clearly.'],
          cons: ['Storage and cost grow with backlog.', 'Unused subscriptions can keep accumulating, or expire if idle (Pub/Sub default 31 days).'],
          useCases: ['Any business event a consumer must not miss.', 'Integrations where the consumer has maintenance windows.'],
          avoidWhen: 'Messages are only useful for a second or two; holding them just delivers stale noise.',
        },
        {
          name: 'Replay with seek and snapshots',
          plain: 'Move a subscription back in time, or to a saved snapshot, so messages are delivered again after a bug fix or to backfill a new consumer.',
          how: [
            'Enable topic message retention, or "retain acknowledged messages" on the subscription.',
            'Before a risky deploy, create a snapshot (Pub/Sub snapshots last at most 7 days).',
            'After the fix, seek the subscription to the snapshot or to a timestamp.',
            'Make the subscriber idempotent, because seek redelivers messages it already processed.',
          ],
          diagram: {
            title: 'Snapshot before deploy, seek after a bug',
            alt: 'Before deploying v2, the team snapshots the subscription. v2 has a bug and acks messages incorrectly. After deploying v3, they seek the subscription to the snapshot and the messages since then are delivered again.',
            art: `
 t0 snapshot(sub)      t1 deploy v2 (bug)
 |---------------------|=========== bad acks ===>
                                       t2 deploy v3
                                       t3 seek(sub, snapshot)
 |<--------- redelivered from t0 ----------------|
 subscriber must be idempotent: t0..t2 seen twice
`,
          },
          pros: ['Recovers from bad deploys without asking the publisher to resend.', 'Lets a new subscription process recent history.'],
          cons: [
            'Bounded by retention; old data must come from a log or archive.',
            'Seek is eventually consistent; some messages before the seek point may still arrive.',
          ],
          useCases: ['Rolling back a subscriber bug that wrongly acked messages.', 'Backfilling a new search index with the last few days.'],
          avoidWhen: 'You need months of history or per-message offsets; use a log with long retention or an archive.',
        },
        {
          name: 'Pulsar subscription types (exclusive, failover, shared, key_shared)',
          plain:
            'Apache Pulsar lets each subscription choose how its consumers share messages: one at a time, a hot standby, round-robin, or round-robin per key.',
          how: [
            '**Exclusive**: one consumer only; a second one is rejected.',
            '**Failover**: one active consumer, others standby; order is kept.',
            '**Shared**: messages spread across consumers; order is not kept; cumulative ack is not allowed.',
            '**Key_Shared**: messages with the same key go to the same consumer, so per-key order is kept while scaling out.',
          ],
          diagram: {
            title: 'Same topic, four ways to share it',
            alt: 'One Pulsar topic with four subscriptions: exclusive with a single consumer, failover with an active and a standby consumer, shared spreading messages across three consumers, and key_shared sending each key to one consumer.',
            art: `
                  [ persistent topic ]
   .-----------+-----------+------------+
   v           v           v            v
 exclusive   failover    shared       key_shared
 C1          C1 active   C1 C2 C3     k=a -> C1
             C2 standby  round-robin  k=b -> C2
 order: yes  yes         no           per key
`,
          },
          pros: [
            'Queue and pub/sub semantics in one system, chosen per subscription.',
            'Key_Shared scales consumers past the partition count while keeping per-key order.',
          ],
          cons: [
            'More concepts for teams to learn and choose correctly.',
            'Shared mode loses ordering; Key_Shared can stall on a slow consumer holding a key.',
          ],
          useCases: ['A platform that serves both work queues and event streams.', 'Per-entity processing that needs more consumers than partitions.'],
          avoidWhen: 'You only need simple fan-out on a cloud; a managed pub/sub is less to operate.',
        },
      ],
    },
    {
      name: 'Delivery: push or pull',
      intro:
        'Once a subscription has a message, it either calls your code (push) or waits for your code to ask (pull). The choice decides who controls the rate, how bursts are absorbed and what infrastructure you need.',
      strategies: [
        {
          name: 'Push subscription to an HTTPS endpoint or function',
          plain:
            'The broker sends each message as an HTTP request to your endpoint. A success status is the ack; an error or timeout means it will be sent again later.',
          how: [
            'Expose an authenticated HTTPS endpoint; verify the broker’s token or signature on each request.',
            'Return a success code only after the work is durable (Pub/Sub treats 102, 200, 201, 202, 204 as ack).',
            'Expect the broker to adapt its rate: Pub/Sub uses slow-start and backs off when pushes fail.',
            'Configure retries and a dead-letter destination; by default SNS retries customer-managed HTTP/S endpoints 50 times over about 6 hours.',
          ],
          diagram: {
            title: 'Broker drives the rate',
            alt: 'The subscription sends HTTP POST requests to an autoscaled service behind a load balancer. 2xx responses ack, 5xx and timeouts cause backoff and later redelivery.',
            art: `
 [ subscription ] --POST msg--> LB --> svc pods
        ^                                |
        |<---- 200/204 = ack ------------|
        |<---- 5xx / timeout = nack -----'
   backoff, slow-start, redeliver later
   (no consumer-side flow control)
`,
          },
          pros: ['No polling code or long-lived consumers; works with serverless.', 'Low latency at low volume; easy to wire to webhooks.'],
          cons: [
            'Bursts hit your endpoint directly; overload looks like failures and triggers backoff for the whole subscription.',
            'Endpoint must be public or reachable, secured and highly available.',
          ],
          useCases: ['Serverless handlers (Cloud Run, Lambda via SNS).', 'Low-to-medium volume webhooks between services.'],
          avoidWhen: 'Throughput is high and bursty, or processing is slow and variable; pull with flow control absorbs that better.',
        },
        {
          name: 'Pull subscription with flow control (StreamingPull)',
          plain: 'Your consumers ask for messages and cap how many they hold at once, so a burst waits in the broker instead of overloading them.',
          how: [
            'Run a consumer pool using the client library’s streaming pull.',
            'Set flow control: max outstanding messages and bytes per client.',
            'Extend ack deadlines while working (client libraries do this automatically) and ack after commit.',
            'Autoscale the pool on backlog size and oldest unacked age.',
          ],
          diagram: {
            title: 'Consumer drives the rate',
            alt: 'A burst of 10,000 messages lands in the subscription. Pull consumers each take at most 100 messages at a time, process them and ack. The backlog drains at the consumers’ pace with no rejected deliveries.',
            art: `
 burst 1,000/s x 10 s --> [ subscription backlog ]
                              |  pull(max 100)
                  .-----------+-----------.
                  v           v           v
               worker 1    worker 2    worker 3
               ack after commit, then pull more
 backlog peaks then drains at worker capacity
`,
          },
          pros: ['Natural backpressure: no rejected or wasted deliveries.', 'Highest throughput and supports exactly-once delivery on Pub/Sub.'],
          cons: ['You run and scale long-lived consumers.', 'Backlog can grow quietly; you need age and size alarms.'],
          useCases: ['High-volume event processing and ETL.', 'Work with uneven cost per message.'],
          avoidWhen: 'Volume is tiny and you want zero consumer infrastructure; push to a function is simpler.',
        },
      ],
    },
    {
      name: 'Ordering and duplicates',
      intro:
        'Most pub/sub systems deliver at-least-once and in no particular order, because that is what scales. When order or uniqueness matters, choose where to pay for it: in the broker, in the subscriber, or both.',
      strategies: [
        {
          name: 'Ordering keys (per-entity order)',
          plain:
            'Tag each message with a key such as the order id. The broker delivers messages with the same key in the order they were published; different keys still flow in parallel.',
          how: [
            'Enable message ordering on the subscription and set an ordering key on publish.',
            'Publish from one region for each key (Pub/Sub requires the same region for ordering).',
            'Choose a key with many distinct values; one key is limited (Pub/Sub: 1 MBps publish per key).',
            'Handle redelivery cascades: if one message is redelivered, later messages for that key are redelivered too, even acked ones.',
          ],
          diagram: {
            title: 'Order per key, parallel across keys',
            alt: 'Messages for keys A and B are published interleaved. The subscriber receives A1, A2, A3 strictly in order and B1, B2 strictly in order, while A and B are processed in parallel.',
            art: `
 publish: A1 B1 A2 A3 B2
 key A: A1 -> A2 -> A3   (strict, one at a time)
 key B: B1 -> B2         (strict, one at a time)
 A and B run in parallel
 if A2 is redelivered -> A3 is redelivered too
`,
          },
          pros: ['Removes the "update arrived before create" class of bugs.', 'Still scales across many keys.'],
          cons: [
            'A hot key caps throughput (lab: 1 MBps at 2 KB = 500 msg/s; 20 ms handler = 50 msg/s).',
            'One slow or failing message delays everything behind it for that key.',
          ],
          useCases: ['State changes for one entity: order, account, document.', 'Change data capture into a pub/sub topic.'],
          avoidWhen: 'Events are independent (logs, clicks); ordering only costs throughput there.',
        },
        {
          name: 'FIFO topics with deduplication (SNS FIFO to SQS FIFO)',
          plain: 'AWS SNS FIFO topics keep order within a message group and drop repeats with the same deduplication id, delivering into SQS FIFO queues.',
          how: [
            'Create an SNS FIFO topic and subscribe SQS FIFO queues (standard queues also work but lose strict order and dedup).',
            'Set `MessageGroupId` to the entity id for order within that entity.',
            'Set `MessageDeduplicationId` (or content-based dedup); repeats within 5 minutes are accepted but not delivered.',
            'Check the lower throughput limits of FIFO compared with standard topics.',
          ],
          diagram: {
            title: 'Order per group, repeats dropped',
            alt: 'A producer publishes group g1 messages 1 and 2, then retries message 2 with the same deduplication id. The SNS FIFO topic delivers 1 and 2 once each, in order, to each SQS FIFO queue.',
            art: `
 producer: g1#1  g1#2  g1#2 (retry, same dedup id)
                 |
          [ SNS FIFO topic ] dedup window 5 min
           .-----+------.
           v            v
     [SQS FIFO A]  [SQS FIFO B]
      g1#1, g1#2    g1#1, g1#2   (once, in order)
`,
          },
          pros: ['Order and dedup handled by the platform end to end.', 'Producer retries are safe within the dedup window.'],
          cons: [
            'Only SQS queues can subscribe (Lambda goes through a queue); strict order and dedup need SQS FIFO.',
            'Dedup is time-bounded; a retry after the window is a duplicate.',
          ],
          useCases: ['Price or inventory updates fanned out to several AWS services.', 'Ledger-style events where order per account matters.'],
          avoidWhen: 'You need HTTP, email or many subscriber types, or very high throughput; use standard topics plus idempotent consumers.',
        },
        {
          name: 'Exactly-once delivery subscriptions (Pub/Sub)',
          plain:
            'Google Pub/Sub can make sure a message acked successfully is not redelivered, for pull subscribers in one region. It removes broker-side redelivery duplicates, not publisher duplicates.',
          how: [
            'Enable exactly-once delivery on a pull or StreamingPull subscription.',
            'Run subscribers in the same region as the subscription.',
            'Use ack with response and treat a failed ack as "may be redelivered".',
            'Still dedupe on an event id if the publisher may retry a publish.',
          ],
          diagram: {
            title: 'What exactly-once covers',
            alt: 'A publisher retry can create two copies of the same event in the topic; exactly-once delivery does not merge them. Within the subscription, once a copy is acked successfully it is not delivered again.',
            art: `
 publisher retry -> 2 copies (id=7, id=7')  <- not covered
                     |
             [ EOD subscription ]
      copy acked OK -> not redelivered      <- covered
      ack failed    -> may be redelivered, retry ack
 push / export subs, other regions          <- not covered
`,
          },
          pros: ['Fewer duplicate side effects for in-region pull consumers.', 'Clear ack success or failure signals.'],
          cons: [
            'Significantly higher publish-to-subscribe latency; with ordering, client throughput is limited to thousands of msg/s.',
            'Narrow scope: pull only, one region, publisher duplicates still possible.',
          ],
          useCases: ['Consumers with expensive or hard-to-dedupe side effects.', 'Simplifying idempotency for in-region pipelines.'],
          avoidWhen: 'You can make the handler idempotent cheaply; that covers every duplicate source.',
        },
        {
          name: 'Idempotent subscriber with an event-id dedup store',
          plain: 'Give every event a unique id and record ids you have processed, so a second copy changes nothing.',
          how: [
            'Publisher sets a stable `event_id` (UUID, or entity id plus version).',
            'Subscriber writes the id and the side effect in one transaction, or uses a conditional write.',
            'Keep ids longer than the maximum redelivery and replay window, then expire them.',
            'For external calls (payments, emails) pass the id as the provider’s idempotency key.',
          ],
          diagram: {
            title: 'Second copy is a no-op',
            alt: 'Event 42 arrives, the subscriber inserts 42 into the processed table and applies the change in one transaction. A duplicate 42 arrives later, the insert conflicts and the subscriber just acks.',
            art: `
 evt 42 --> BEGIN
            INSERT processed(42)   ok
            UPDATE balance += 10
            COMMIT -> ack
 evt 42 --> INSERT processed(42)   conflict
 (dup)      skip side effect -> ack
`,
          },
          pros: ['Covers every duplicate source: publisher retries, redelivery, replay.', 'Works on any broker.'],
          cons: [
            'Extra write and storage per event (the lab stores 100,000 ids for 100,000 events).',
            'Needs care when the side effect is outside the database.',
          ],
          useCases: ['Any consumer that changes money, stock or user-visible state.', 'Consumers that may be replayed with seek.'],
          avoidWhen: 'The operation is naturally idempotent (set status = shipped) and the order of events is handled.',
        },
      ],
    },
    {
      name: 'Event contract and publishing',
      intro:
        'Pub/sub couples teams through the event itself. What goes in the event, how it is described and how it is published reliably decide whether new consumers are easy or every change breaks someone.',
      strategies: [
        {
          name: 'Event notification (thin events)',
          plain: 'The event only says what happened and gives an id; subscribers call the owner’s API if they need details.',
          how: [
            'Publish `{type: OrderPlaced, order_id: 123, version: 4}`.',
            'Subscribers fetch current details from the order service when needed.',
            'Rate-limit and cache that API, because every event can trigger a call.',
          ],
          diagram: {
            title: 'Small event, callback for details',
            alt: 'The order service publishes a thin OrderPlaced event with only an id. The email service receives it and calls the order API to get the details before sending the email.',
            art: `
 order svc --OrderPlaced{id=123}--> [ topic ]
     ^                                 |
     |                                 v
     '--- GET /orders/123 ------- email svc
          (load on order svc per event)
`,
          },
          pros: ['Tiny, stable events; little schema to break.', 'Subscribers always read the current state.'],
          cons: ['Every subscriber calls back, so the producer’s API load grows with fan-out.', 'Producer must be up for subscribers to make progress.'],
          useCases: ['Sensitive data that should not be copied to every consumer.', 'Events where most subscribers only need to know "something changed".'],
          avoidWhen: 'Many subscribers need the data, or must work while the producer is down.',
        },
        {
          name: 'Event-carried state transfer (fat events)',
          plain: 'The event carries the data subscribers need, so they can keep their own copy and never call the producer.',
          how: [
            'Include the fields consumers use, or the full new state, plus a version number.',
            'Subscribers upsert into a local read model, ignoring versions older than what they have.',
            'Evolve the schema with backward-compatible changes and a registry.',
          ],
          diagram: {
            title: 'Each subscriber keeps a local copy',
            alt: 'The customer service publishes CustomerUpdated with the full address and version 7. Shipping and billing each store a local copy and serve reads without calling the customer service.',
            art: `
 customer svc --CustomerUpdated{id,addr,v=7}--> [topic]
                                        .------+------.
                                        v             v
                                  shipping db    billing db
                                  (local copy)   (local copy)
 reads served locally, even if customer svc is down
`,
          },
          pros: ['Subscribers are autonomous and fast; no callback load.', 'Makes replay meaningful: the event alone rebuilds state.'],
          cons: ['Data is copied everywhere and is eventually consistent.', 'Bigger events and a wider contract to keep compatible.'],
          useCases: ['Reference data used by many services (customers, products, prices).', 'Building search indexes and caches from events.'],
          avoidWhen: 'Data is sensitive or very large; send a reference instead.',
        },
        {
          name: 'Standard envelope and schema (CloudEvents plus a registry)',
          plain:
            'Wrap every event in a common envelope (id, source, type, time) and validate the payload against a registered schema, so any subscriber can parse any event.',
          how: [
            'Use CloudEvents attributes: `id`, `source`, `type`, `specversion`, `time`, `datacontenttype`.',
            'Register payload schemas (Avro, Protobuf, JSON Schema) and enforce compatibility rules on change.',
            'Map envelope fields to broker attributes so filters can use `type` and `source`.',
          ],
          diagram: {
            title: 'Envelope plus payload',
            alt: 'An event has a CloudEvents envelope with id, source, type and time, and a data payload validated against schema version 3 from a registry.',
            art: `
 +-- envelope (CloudEvents) ---------------+
 | id: 9f1c   source: /orders              |
 | type: com.shop.order.placed  time: ...  |
 | dataschema: orders/placed/v3            |
 +-- data (validated vs registry v3) ------+
 | { order_id, total, currency, items }    |
 +-----------------------------------------+
`,
          },
          pros: ['One parser, one tracing and dedup approach for all events.', 'Compatibility checks catch breaking changes before production.'],
          cons: ['Governance overhead: someone owns the registry and rules.', 'Some envelope fields duplicate broker metadata.'],
          useCases: ['An event platform shared by many teams.', 'Routing events across clouds and SaaS tools.'],
          avoidWhen: 'Two services exchange one internal event; a documented schema is enough.',
        },
        {
          name: 'Transactional outbox for reliable publishing',
          plain:
            'Write the event into an outbox table in the same database transaction as the business change, then a relay publishes it to the topic. The event is never lost or invented.',
          how: [
            'In one transaction: update the order and insert a row into `outbox`.',
            'A relay (poller or change data capture such as Debezium) reads new outbox rows and publishes them.',
            'Mark rows as sent after the broker acks; resend on restart, so subscribers must dedupe.',
          ],
          diagram: {
            title: 'One transaction, then publish',
            alt: 'The order service writes the order row and an outbox row in one database transaction. A relay reads the outbox and publishes to the topic, marking rows sent after the broker acknowledges.',
            art: `
 order svc
   BEGIN
     UPDATE orders ...
     INSERT outbox(evt) ...
   COMMIT
 relay (poll or CDC) --> read outbox --> [ topic ]
                   <-- broker ack: mark sent
`,
          },
          pros: ['No dual-write gap between the database and the broker.', 'Events follow the commit order of the database.'],
          cons: ['Extra table, relay process and cleanup job.', 'Adds publish latency and at-least-once duplicates.'],
          useCases: ['Domain events that must match the database exactly.', 'Migrating a monolith to event-driven services.'],
          avoidWhen: 'The event is a best-effort signal (cache invalidation); a direct publish is fine.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'New subscription starts empty and misses history',
      plain:
        'A team creates a subscription for a new feature and expects it to process past events, but it only receives messages published after it was created.',
      symptom: 'The new read model or index is missing everything before launch day; counts disagree with the source system.',
      detect: 'Reconcile counts between the source of truth and the new consumer after launch; alert on large gaps.',
      prevent:
        'Create subscriptions before the producer goes live; enable topic retention so a seek can backfill; or plan a backfill from the database or an archive.',
      fix: 'Seek the subscription to a timestamp within topic retention, or run a one-off backfill job that publishes or loads historical data, with idempotent writes.',
      diagram: {
        title: 'Created at t=60s, history before that is not there',
        alt: 'Events flow from t=0. The subscription is created at t=60 seconds and receives only events from 60 onward; the lab shows 6,000 missed events unless topic retention plus seek is used.',
        art: `
 topic:  e(0s) ....... e(59s) | e(60s) ... e(120s)
                              ^ subscription created
 sub:                         | e(60s) ... e(120s)
 missed: 6,000 (lab)          |
 fix: topic retention + seek(sub, t=0) -> 12,000
`,
      },
    },
    {
      name: 'Idle subscription expires or is deleted unnoticed',
      plain:
        'A subscription that receives no traffic for a long time is removed by an expiration policy, or deleted in a cleanup, and its consumer silently stops getting events.',
      symptom: 'A seasonal or low-volume consumer finds no subscription when traffic returns; publishes succeed but nothing arrives.',
      detect:
        'Inventory subscriptions per topic in infrastructure as code; alert when an expected subscription is missing or has zero deliveries for too long.',
      prevent:
        'Set expiration to never for critical subscriptions (Pub/Sub defaults to 31 days of inactivity); manage subscriptions in code; send heartbeat events.',
      fix: 'Recreate the subscription, then backfill the gap with seek (if topic retention covers it) or from the source system.',
    },
    {
      name: 'Filter mismatch silently drops events',
      plain:
        'A filter policy is wrong, or the producer renames or stops sending an attribute, and the broker stops delivering events to that subscription. Nothing errors.',
      symptom: 'Delivery rate on one subscription drops to near zero while the topic’s publish rate is normal.',
      detect: 'Alert on per-subscription delivery rate relative to topic publish rate; contract tests that check events carry the attributes filters rely on.',
      prevent:
        'Treat attributes used in filters as part of the schema; test filters with sample events in CI; roll out filter changes gradually (SNS changes can take up to 15 minutes to take effect).',
      fix: 'Correct the filter or restore the attribute, then replay the missed window with seek or a backfill (filtered-out messages were not stored for that subscription).',
      diagram: {
        title: 'Attribute renamed, subscription goes quiet',
        alt: 'The producer renames the attribute region to Region. The subscription filter still matches region = EU, so every new event is filtered out and its delivery rate drops to zero while the topic rate stays normal.',
        art: `
 v1 publish {region=EU} --> filter region=EU -> deliver
 v2 publish {Region=EU} --> filter region=EU -> no match
 topic publish rate  ======================== normal
 sub delivery rate   ======______________ ~0
                           ^ deploy v2
`,
      },
    },
    {
      name: 'Hot ordering key and redelivery cascade',
      plain:
        'Most traffic shares one ordering key, so it is processed one message at a time. When one message fails, everything behind it for that key waits or is redelivered.',
      symptom: 'Backlog and oldest-message age grow for one key while overall throughput looks low; repeated deliveries of already-acked messages.',
      detect: 'Track publish rate and backlog per ordering key (top N); alert on per-key age; watch for duplicate deliveries after a nack.',
      prevent: 'Choose a high-cardinality key (order id, not merchant id); keep handlers fast; send poison messages to a dead-letter topic quickly.',
      fix: 'Split the hot key (key plus sub-entity), move that entity to its own topic, or relax ordering where only the final state matters (use versions instead).',
      diagram: {
        title: 'One key, one lane',
        alt: 'Keys A, B and C each have their own lane. Key A carries most traffic; its lane is limited to one message at a time, so its backlog grows. When A5 fails, A6 to A9 wait or are redelivered.',
        art: `
 key A: A1 A2 A3 A4 [A5 fails] A6 A7 A8 A9 ... (90%)
 key B: B1 B2                                   (5%)
 key C: C1                                      (5%)
 A lane: 1 MBps publish cap, processed in order
 A5 nack -> A6..A9 redelivered too
`,
      },
    },
    {
      name: 'Slow subscriber disconnected by the output buffer limit',
      plain:
        'In Redis Pub/Sub a subscriber that cannot keep up builds an output buffer on the server; past the limit Redis closes the connection and the messages in between are gone.',
      symptom: 'Subscribers reconnect repeatedly; gaps in received data; Redis logs show client connections closed for exceeding the output buffer limit.',
      detect: 'Monitor `CLIENT LIST` output buffer memory and disconnect counts; add sequence numbers to messages and alert on gaps.',
      prevent:
        'Keep handlers non-blocking (hand off to a local queue); size `client-output-buffer-limit pubsub` deliberately; use Redis Streams or a durable broker when gaps are not acceptable.',
      fix: 'On reconnect, rebuild state from the source (for example reload the cache) instead of assuming nothing was missed.',
    },
    {
      name: 'Fan-out multiplies cost and egress',
      plain:
        'Every new subscription receives a full copy. With many subscribers, large messages or cross-region delivery, delivery volume and bills grow much faster than publish volume.',
      symptom: 'Broker and network costs rise each quarter while publish volume is flat; subscribers discard most of what they receive.',
      detect: 'Report deliveries and bytes per subscription, and the ratio of deliveries to publishes (the math below gets 9.3x).',
      prevent:
        'Use broker-side filters, keep events small (reference large payloads), consolidate consumers that read the same data, and keep subscribers in the topic’s region.',
      fix: 'Add filters to the heaviest subscriptions first, move bulk consumers to batch exports, and delete unused subscriptions.',
    },
    {
      name: 'Dual write: database committed but event never published',
      plain:
        'The service updates its database and then publishes an event in a separate step. If it crashes or the publish fails in between, the database and the subscribers disagree for good.',
      symptom: 'Orders exist with no downstream email, invoice or search entry; rare, hard-to-reproduce gaps that grow with deploys and outages.',
      detect: 'Periodic reconciliation between the source table and downstream systems; count publish errors and crashes after commit.',
      prevent: 'Use a transactional outbox or change data capture so the event is written in the same transaction as the change.',
      fix: 'Republish missing events from the database (by id or time range) with idempotent subscribers, then move the service to the outbox pattern.',
      diagram: {
        title: 'The gap between commit and publish',
        alt: 'The service commits the order to the database, then crashes before publishing the event. The database has the order but subscribers never learn about it.',
        art: `
 svc: BEGIN; INSERT order; COMMIT     ok
 svc: publish(OrderPlaced)   <-- crash here
 db:   order 123 exists
 topic: (nothing)
 subscribers: no email, no invoice, no index entry
`,
      },
    },
  ],
  matrix: {
    caption: 'Pub/sub delivery approaches compared (relative; real numbers depend on the product and setup).',
    rows: [
      {
        strategy: 'Ephemeral (Redis, core NATS)',
        latency: 'Lowest',
        consistency: 'At-most-once, no replay',
        complexity: 'Low',
        cost: 'Lowest',
        bestFor: 'Signals, cache invalidation, presence',
      },
      {
        strategy: 'Durable topic + subscriptions',
        latency: 'Low (ms to tens of ms)',
        consistency: 'At-least-once, unordered',
        complexity: 'Low',
        cost: 'Per delivery',
        bestFor: 'Domain events between services',
      },
      {
        strategy: 'Topic to queue per consumer',
        latency: 'Low plus queue hop',
        consistency: 'At-least-once, isolated',
        complexity: 'Medium',
        cost: 'N copies',
        bestFor: 'AWS fan-out with per-consumer retries',
      },
      {
        strategy: 'Ordering keys / FIFO topics',
        latency: 'Higher per key',
        consistency: 'Ordered per key',
        complexity: 'Medium',
        cost: 'Lower throughput per key',
        bestFor: 'Per-entity state changes',
      },
      {
        strategy: 'Exactly-once delivery mode',
        latency: 'Significantly higher',
        consistency: 'No redelivery after ack (scoped)',
        complexity: 'Medium',
        cost: 'Lower throughput',
        bestFor: 'In-region pull with costly side effects',
      },
      {
        strategy: 'Log-based (Kafka, Pulsar)',
        latency: 'Low',
        consistency: 'Ordered per partition, replayable',
        complexity: 'High',
        cost: 'Cluster or per GB',
        bestFor: 'High volume, replay, many readers',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A pub/sub broker is a replicated store of messages and acks, so CAP applies to it. Managed services such as SNS and Google Pub/Sub lean toward **availability**: they accept publishes and keep delivering during failures, and pay for it with at-least-once delivery and duplicates.',
      'PACELC "else" branch: in normal operation most systems choose **latency over strict order**. Unordered delivery lets the broker use any server and any path; ordering keys and FIFO topics trade throughput and latency for order per key.',
      'Strong options are scoped on purpose: Pub/Sub ordering needs publishes in the same region, and exactly-once delivery needs pull subscribers in the subscription’s region. Across regions you are back to at-least-once and per-key ordering you build yourself.',
      'Metadata is eventually consistent too: SNS filter policy changes can take up to 15 minutes, and a Pub/Sub seek may still deliver some messages from before the seek point.',
      'End to end, the subscriber’s database decides consistency: idempotent, version-checked writes turn at-least-once, out-of-order delivery into a correct final state.',
    ],
  },
  tools: [
    {
      name: 'Google Cloud Pub/Sub',
      type: 'Managed cloud',
      pickWhen: 'You want global, serverless pub/sub with push and pull, attribute filters, ordering keys, exactly-once pull, seek and snapshots.',
      avoidWhen: 'You need long-term replay by offset or per-partition control; a log such as Kafka or Pulsar fits better.',
    },
    {
      name: 'Amazon SNS (with SQS)',
      type: 'Managed cloud',
      pickWhen: 'You are on AWS and want simple fan-out to SQS, Lambda, HTTP, email or SMS, with filter policies and FIFO topics.',
      avoidWhen: 'Subscribers need to read history; SNS does not store messages for later reads.',
    },
    {
      name: 'Amazon EventBridge',
      type: 'Managed cloud',
      pickWhen: 'You want rule-based routing on event content to many AWS targets and SaaS sources, with archive and replay.',
      avoidWhen: 'You need strict per-key order or replay by offset; SNS FIFO or a stream fits better.',
    },
    {
      name: 'Azure Service Bus topics',
      type: 'Managed cloud',
      pickWhen: 'You are on Azure and need durable subscriptions with SQL or correlation filters, sessions for ordering, and dead-lettering.',
      avoidWhen: 'You need streaming-scale throughput and replay; Event Hubs is the log option there.',
    },
    {
      name: 'Apache Pulsar',
      type: 'Open source',
      pickWhen:
        'You want one system for queues and pub/sub with per-subscription types (exclusive, failover, shared, key_shared), tiered storage and multi-tenancy.',
      avoidWhen: 'The team cannot operate brokers plus BookKeeper; use a managed service.',
    },
    {
      name: 'NATS (core and JetStream)',
      type: 'Open source',
      pickWhen: 'You want very low latency subject-based messaging with wildcards and request/reply; add JetStream for persistence and replay.',
      avoidWhen: 'You rely on core NATS for events that must not be lost; core is at-most-once.',
    },
    {
      name: 'Redis Pub/Sub',
      type: 'Open source',
      pickWhen: 'You already run Redis and need fire-and-forget broadcasts such as cache invalidation or live updates.',
      avoidWhen: 'Subscribers may be offline or slow; use Redis Streams or a durable broker.',
    },
    {
      name: 'Apache Kafka as pub/sub',
      type: 'Open source',
      pickWhen:
        'Each consumer group acts as a subscription and you need high throughput, long retention and replay by offset (see the stream curriculum and the Kafka module).',
      avoidWhen: 'You need per-message filters, push delivery or per-message acks out of the box.',
    },
  ],
  companies: [
    {
      company: 'Spotify',
      what: 'Moved its event delivery system from Kafka 0.8 to **Google Cloud Pub/Sub**, citing Mirror Maker data loss and producer instability. Spotify reports a production peak of about **700K events/s**, a producer load test of **2M msg/s** from one data center, and a 5-day consumer test averaging about **800K msg/s**; it relied on Pub/Sub keeping undelivered data for 7 days with at-least-once delivery.',
      source: {
        title: 'Spotify’s Event Delivery – The Road to the Cloud (Part II)',
        url: 'https://engineering.atspotify.com/2016/03/spotifys-event-delivery-the-road-to-the-cloud-part-ii/',
      },
    },
    {
      company: 'Slack',
      what: 'Real-time messaging is a pub/sub system: stateful **Channel Servers** (mapped by consistent hashing, about 16M channels per host at peak) send each message to every **Gateway Server** worldwide that has a subscribed client, and gateways push it over websockets. A failed channel server is replaced in under 20 seconds.',
      source: { title: 'Real-time Messaging (Slack Engineering)', url: 'https://slack.engineering/real-time-messaging/' },
    },
  ],
  lab: {
    title: 'Pub/sub delivery trade-offs, measured',
    goal: 'See with numbers what ephemeral vs durable subscriptions lose, why a late subscription misses history, how push without flow control wastes deliveries during a burst, how much broker-side filtering saves, what unordered delivery does to per-entity state, and how an idempotent subscriber removes duplicate effects. Simplified simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'pubsub_lab.py',
      code: `import random

# Simplified simulations with made-up numbers. Not a benchmark.


def section1():
    print("1) Ephemeral vs durable subscriptions: 100 events/s for 120 s")
    total = 100 * 120
    offline = range(40, 70)
    eph_missed = sum(100 for s in range(120) if s in offline)
    print(f"  ephemeral (Redis-style), offline 40-70s : received {total - eph_missed:>6,}  missed {eph_missed:>5,}")
    print(f"  durable subscription, offline 40-70s    : received {total:>6,}  missed {0:>5,}  peak backlog {len(offline) * 100:,}")
    late = 60
    print(f"  durable, but created at t={late}s           : received {total - late * 100:>6,}  missed {late * 100:>5,} (before it existed)")
    print(f"  created at t={late}s + seek to t=0          : received {total:>6,}  missed {0:>5,} (needs topic retention)")


def section2():
    print("2) Push vs pull: 1,000 msg/s burst for 10 s, subscriber handles 200 msg/s")
    cap = 200
    burst = [1000] * 10 + [0] * 50
    inflight_limit = 400
    sent = 0
    failed = 0
    pending = 0
    for s, arriving in enumerate(burst):
        pending += arriving
        push = pending
        ok = min(push, cap)
        failed += push - ok
        sent += push
        pending -= ok
    print(f"  push, no flow control : delivery attempts {sent:>7,}  rejected (5xx/timeouts) {failed:>7,}")
    window = 10
    pending = 0
    sent = 0
    failed = 0
    drained_at = None
    for s, arriving in enumerate(burst):
        pending += arriving
        push = min(pending, window)
        ok = min(push, cap)
        failed += push - ok
        sent += push
        pending -= ok
        window = min(window * 2, inflight_limit) if push - ok == 0 else max(10, window // 2)
        if drained_at is None and s >= 10 and pending == 0:
            drained_at = s
    print(f"  push, slow-start      : delivery attempts {sent:>7,}  rejected (5xx/timeouts) {failed:>7,}  drained at t={drained_at}s")
    pending = 0
    peak = 0
    drained_at = None
    for s, arriving in enumerate(burst):
        pending += arriving
        pending -= min(pending, cap)
        peak = max(peak, pending)
        if drained_at is None and s >= 10 and pending == 0:
            drained_at = s
    print(f"  pull, flow control    : delivery attempts {10000:>7,}  rejected (5xx/timeouts) {0:>7,}  drained at t={drained_at}s  peak backlog {peak:,}")


def section3():
    print("3) Filtering: 8 subscriptions, each wants about 10% of 1,000,000 events (2 KB)")
    rng = random.Random(3)
    n = 1000000
    wanted = 0
    for _ in range(n):
        for sub in range(8):
            if rng.random() < 0.1:
                wanted += 1
    client = 8 * n
    print(f"  client-side filtering : deliveries {client:>9,}  egress {client * 2000 / 1e9:6.1f} GB  discarded by apps {client - wanted:,}")
    print(f"  broker-side filtering : deliveries {wanted:>9,}  egress {wanted * 2000 / 1e9:6.1f} GB")
    print(f"  saving                : {100 * (1 - wanted / client):.1f}% fewer deliveries")


def section4():
    print("4) Ordering: 200 keys x 10 updates each, delivered with random latency")
    rng = random.Random(4)
    keys = 200
    per = 10
    events = []
    t = 0.0
    for i in range(per):
        for k in range(keys):
            t += 0.001
            events.append((t, k, i))
    arrivals = sorted((ts + rng.expovariate(1 / 0.05), k, i) for ts, k, i in events)
    last = {}
    out_of_order = 0
    for _, k, i in arrivals:
        if i < last.get(k, -1):
            out_of_order += 1
        last[k] = max(last.get(k, -1), i)
    stale_final = sum(1 for k in range(keys) if [i for _, kk, i in arrivals if kk == k][-1] != per - 1)
    print(f"  unordered parallel delivery : out-of-order events {out_of_order:>4}  keys ending on a stale value {stale_final:>3}")
    print(f"  ordering key = entity id    : out-of-order events {0:>4}  keys ending on a stale value {0:>3}")
    per_key = 1.0
    print(f"  hot key: 1 MB/s publish cap per ordering key at 2 KB -> max {per_key * 1e6 / 2000:,.0f} msg/s on that key")
    handler = 0.02
    print(f"  subscriber side: one key at a time, 20 ms handler -> max {1 / handler:,.0f} msg/s per key")


def section5():
    print("5) Duplicates: at-least-once delivery, 2% redelivered, 100,000 events")
    rng = random.Random(5)
    n = 100000
    stream = []
    for i in range(n):
        stream.append(i)
        if rng.random() < 0.02:
            stream.append(i)
    dup = len(stream) - n
    seen = set()
    applied = 0
    for e in stream:
        if e not in seen:
            seen.add(e)
            applied += 1
    print(f"  naive subscriber      : side effects {len(stream):>7,}  duplicate effects {dup:>5,}")
    print(f"  dedup by event id     : side effects {applied:>7,}  duplicate effects {0:>5,}  ids stored {len(seen):,}")


section1()
section2()
section3()
section4()
section5()
print("done")`,
    },
    run: 'python3 pubsub_lab.py',
    expect: [
      'ephemeral (Redis-style), offline 40-70s : received  9,000  missed 3,000',
      'durable, but created at t=60s           : received  6,000  missed 6,000 (before it existed)',
      'push, no flow control : delivery attempts 210,000  rejected (5xx/timeouts) 200,000',
      'pull, flow control    : delivery attempts  10,000  rejected (5xx/timeouts)       0  drained at t=49s',
      'broker-side filtering : deliveries   799,058  egress    1.6 GB',
      'unordered parallel delivery : out-of-order events   21  keys ending on a stale value   2',
      'max 500 msg/s on that key',
      'naive subscriber      : side effects 101,930  duplicate effects 1,930',
      'done',
    ],
    sample: `1) Ephemeral vs durable subscriptions: 100 events/s for 120 s
  ephemeral (Redis-style), offline 40-70s : received  9,000  missed 3,000
  durable subscription, offline 40-70s    : received 12,000  missed     0  peak backlog 3,000
  durable, but created at t=60s           : received  6,000  missed 6,000 (before it existed)
  created at t=60s + seek to t=0          : received 12,000  missed     0 (needs topic retention)
2) Push vs pull: 1,000 msg/s burst for 10 s, subscriber handles 200 msg/s
  push, no flow control : delivery attempts 210,000  rejected (5xx/timeouts) 200,000
  push, slow-start      : delivery attempts  13,240  rejected (5xx/timeouts)   3,240  drained at t=58s
  pull, flow control    : delivery attempts  10,000  rejected (5xx/timeouts)       0  drained at t=49s  peak backlog 8,000
3) Filtering: 8 subscriptions, each wants about 10% of 1,000,000 events (2 KB)
  client-side filtering : deliveries 8,000,000  egress   16.0 GB  discarded by apps 7,200,942
  broker-side filtering : deliveries   799,058  egress    1.6 GB
  saving                : 90.0% fewer deliveries
4) Ordering: 200 keys x 10 updates each, delivered with random latency
  unordered parallel delivery : out-of-order events   21  keys ending on a stale value   2
  ordering key = entity id    : out-of-order events    0  keys ending on a stale value   0
  hot key: 1 MB/s publish cap per ordering key at 2 KB -> max 500 msg/s on that key
  subscriber side: one key at a time, 20 ms handler -> max 50 msg/s per key
5) Duplicates: at-least-once delivery, 2% redelivered, 100,000 events
  naive subscriber      : side effects 101,930  duplicate effects 1,930
  dedup by event id     : side effects 100,000  duplicate effects     0  ids stored 100,000
done`,
    observe: [
      'An ephemeral subscriber offline for 30 s loses 3,000 of 12,000 events and has no way to know. A durable subscription holds them (peak backlog 3,000) and drains later.',
      'Durable is not the same as historical: a subscription created at t=60 s misses 6,000 earlier events. Only topic retention plus seek (or a log) gets them back.',
      'Naive push re-sends everything pending each second: 210,000 attempts and 200,000 rejections for 10,000 messages. Slow-start cuts rejections to 3,240 but drains later (t=58 s); pull never rejects and drains at the consumer’s pace (t=49 s).',
      'Broker-side filtering delivers 799,058 messages instead of 8,000,000: about 90% less delivery and egress for the same useful work.',
      'Random delivery latency reorders 21 of 2,000 updates and leaves 2 entities on a stale final value. Ordering keys fix that, but a hot key is capped (500 msg/s publish at 2 KB, 50 msg/s with a 20 ms handler).',
      'At 2% redelivery a naive subscriber applies 1,930 duplicate side effects; an event-id dedup store applies none but must keep 100,000 ids.',
    ],
    tryNext: [
      'In section 2, change `cap = 200` to `1000` and see push and pull converge when the subscriber can absorb the burst.',
      'In section 3, change `0.1` to `0.5` and see when broker-side filtering stops paying off much.',
      'In section 4, change the latency mean `0.05` to `0.5` and watch out-of-order events and stale final values rise.',
      'In section 5, bound the dedup set to the last 1,000 ids and count duplicates that slip through when redelivery is late.',
    ],
  },
  math: {
    question:
      'Size the fan-out for an order-events topic: 10,000 events/s of 2 KB each, 12 subscriptions, of which 3 use filters that keep 10%. What are the delivery rate, egress, backlog for a subscriber that is down for a day, and push endpoint size?',
    assumptions: [
      'Steady 10,000 events/s (approximation; plan peaks separately).',
      'Average event is 2 KB including attributes (approximation).',
      '9 subscriptions take every event; 3 filtered subscriptions keep 10% each (assumption).',
      'One unfiltered subscriber is down for 24 hours; retention must cover it.',
      'A push endpoint instance handles 500 msg/s; target 70% utilisation.',
    ],
    steps: [
      { say: 'Publish bandwidth', expr: '10000 * 2000 / 1e6', value: 20, unit: 'MB/s' },
      { say: 'Deliveries per second after filters', expr: '10000 * (9 + 3 * 0.1)', value: 93000, unit: 'deliveries/s' },
      { say: 'Delivery bandwidth', expr: 's2 * 2000 / 1e6', value: 186, unit: 'MB/s' },
      { say: 'Delivery volume per day', expr: 's3 * 86400 / 1e6', value: 16.07, unit: 'TB/day' },
      { say: 'Backlog for one subscriber down 24 h', expr: '10000 * 2000 * 86400 / 1e9', value: 1728, unit: 'GB' },
      { say: 'Fan-out amplification (deliveries per publish)', expr: 's2 / 10000', value: 9.3, unit: 'x' },
      { say: 'Deliveries without any filters', expr: '10000 * 12', value: 120000, unit: 'deliveries/s' },
      { say: 'Share of deliveries saved by the 3 filters', expr: '1 - s2 / s7', value: 0.225, unit: 'fraction' },
      { say: 'Push instances for one full subscription', expr: '10000 / (500 * 0.7)', value: 28.57, unit: 'instances' },
    ],
    answer:
      'Publishing is only **20 MB/s**, but subscriptions receive **93,000 deliveries/s (186 MB/s, ~16 TB/day)**, a **9.3x** amplification. A subscriber down for a day leaves **~1.7 TB** of backlog, so retention and replay throughput must be planned. Three filters already save 22.5% of deliveries. One push subscription at full rate needs about **29 instances** at 70% utilisation.',
    sanity:
      'Each unfiltered subscription sees the publish rate, 20 MB/s. Nine of them are 180 MB/s and three at 10% add 6 MB/s, total 186 MB/s, matching step 3. A day of one subscription is 20 MB/s x 86,400 s = 1.73 TB, matching step 5.',
  },
  practice: [
    {
      q: 'A team adds a new Pub/Sub subscription to build a search index and expects last week’s events. What do they get by default?',
      options: [
        'All messages still in topic storage',
        'All messages from the last 7 days',
        'Only messages published after the subscription was created',
        'Nothing until the publisher resends',
      ],
      answer: 2,
      why: 'A subscription only sees messages published after it exists. With topic retention enabled they can seek back to a timestamp; otherwise they need a backfill.',
    },
    {
      q: 'Which Redis feature should you use if subscribers may be offline for a few minutes and must not miss events?',
      options: ['Redis Streams with consumer groups', 'PUBLISH/SUBSCRIBE', 'Sharded pub/sub', 'Keyspace notifications'],
      answer: 0,
      why: 'Redis Pub/Sub (sharded or not, and keyspace notifications) is at-most-once: disconnected subscribers miss messages. Streams store entries and track acks per consumer group.',
    },
    {
      q: 'You fan out to 8 services; each needs about 10% of events from a busy topic. Cheapest fix?',
      options: [
        'Make each service drop events it does not need',
        'Add broker-side filter policies on each subscription',
        'Increase the ack deadline',
        'Enable exactly-once delivery',
      ],
      answer: 1,
      why: 'Broker-side filters stop unwanted copies from being delivered at all; the lab shows about 90% fewer deliveries and egress.',
    },
    {
      q: 'Account updates must be applied in order per account. Which design scales best?',
      options: [
        'One topic with a single subscriber thread',
        'No ordering; apply whichever arrives last',
        'Ordering key = merchant id',
        'Ordering key = account id, with idempotent, version-checked writes',
      ],
      answer: 3,
      why: 'Per-account keys keep order where it matters and spread load across many keys; merchant id would create hot keys. Version checks protect against replays.',
    },
    {
      q: 'What does Google Pub/Sub exactly-once delivery not protect against?',
      options: [
        'Duplicates caused by the publisher retrying a publish',
        'Redelivery of a message after a successful ack',
        'Redelivery to a pull subscriber in the same region',
        'Redelivery of an acked message caused by an ack deadline race',
      ],
      answer: 0,
      why: 'It prevents redelivery after a successful ack for in-region pull subscribers. If the publisher sends the same event twice, those are two different messages; dedupe on an event id.',
    },
  ],
  rapidFire: [
    {
      q: 'Queue vs pub/sub in one line?',
      a: 'A queue gives each message to one consumer; pub/sub gives a copy to every subscription, and consumers inside one subscription share the work like a queue.',
    },
    {
      q: 'Push or pull?',
      a: 'Push for low-volume, serverless or webhook consumers; pull with flow control for high or bursty volume, because the consumer controls the rate.',
    },
    {
      q: 'How do you get ordering in pub/sub?',
      a: 'Ordering keys or FIFO message groups per entity, with idempotent, version-checked writes. Global order across all events is rarely needed and does not scale.',
    },
    {
      q: 'How do you publish an event reliably after a database write?',
      a: 'Transactional outbox or change data capture, so the event is committed with the data and a relay publishes it at-least-once.',
    },
    {
      q: 'What do you monitor on a subscription?',
      a: 'Backlog size, oldest unacked message age, delivery rate vs publish rate, nack or push error rate, and dead-letter inflow.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design notifications for an e-commerce site: when an order is placed, send email, push notification, update loyalty points and feed analytics.',
      level: 'SDE-2',
      clarify: [
        'Peak orders per second, and how fast must each notification go out?',
        'Which consumers must never miss an event (loyalty points) and which can tolerate loss (analytics sampling)?',
        'Does a duplicate email or duplicate points credit matter?',
      ],
      estimate: [
        'At 2,000 orders/s peak and 4 subscribers, 8,000 deliveries/s; at 2 KB that is about 16 MB/s of delivery.',
        'If the email provider is down for 1 hour, the email subscription holds 7.2 million messages (~14 GB); retention of 7 days covers it.',
      ],
      design: [
        'Order service writes the order and an outbox row in one transaction; a relay publishes `OrderPlaced` to one topic.',
        'Four durable subscriptions (or SNS to four SQS queues): email, push, loyalty, analytics; each with its own retry policy and DLQ.',
        'Loyalty uses ordering key = customer id and an idempotent write keyed by order id; email and push dedupe on order id plus template.',
        'Analytics uses a filter or a batch export; alarms on backlog age per subscription.',
      ],
      failures: [
        'Email provider outage: only the email backlog grows; others are unaffected. Pull with flow control drains it at the provider’s rate limit after recovery.',
        'Relay down: outbox rows accumulate, nothing is lost; alert on outbox age.',
      ],
      tradeoffs: [
        'Fat events avoid callbacks to the order service but copy customer data to four systems.',
        'Queue-per-subscriber isolation costs four copies and four sets of alarms.',
      ],
      diagram: {
        title: 'Outbox, one topic, four subscriptions',
        alt: 'The order service writes to its database and outbox in one transaction. A relay publishes to the order-placed topic. Four subscriptions feed email, push, loyalty and analytics, each with its own DLQ.',
        art: `
 order svc -> [db + outbox] -> relay -> [ order-placed ]
                       .-------+-------+-------+-------.
                       v       v       v       v
                     email   push   loyalty  analytics
                     +DLQ    +DLQ   key=cust  filter/
                                    +dedup    export
`,
      },
      signal: 'Separates must-not-lose consumers from best-effort ones, removes the dual-write gap, and isolates slow subscribers.',
    },
    {
      prompt:
        'Your company runs one shared event bus for 40 teams on a cloud pub/sub service. Costs doubled in a year, two incidents were caused by renamed attributes breaking filters, and teams ask for replay. Propose a platform design.',
      level: 'SDE-3',
      clarify: [
        'Total publish rate, average size, and number of subscriptions per topic?',
        'Which teams need replay, and how far back?',
        'Is cross-region delivery common, and who pays for it?',
      ],
      estimate: [
        'From the math above: 20 MB/s published becomes 186 MB/s delivered (9.3x) with 12 subscriptions; cost follows deliveries, not publishes.',
        'Replay of 7 days at 20 MB/s is about 12 TB of topic retention per busy topic.',
      ],
      design: [
        'An event catalog: every topic has an owner, a CloudEvents envelope and a registered schema; attributes used by filters are part of the schema and checked in CI.',
        'Subscription governance in infrastructure as code: required filters for partial consumers, no expiration for critical subscriptions, per-subscription cost reports.',
        'Replay tiers: topic retention plus seek for up to 7 days; an archive to object storage for longer history; a backfill tool with rate caps.',
        'Heavy readers (analytics, search) move to a log (Kafka or Pulsar) or batch exports, keeping the pub/sub service for low-latency service consumers.',
      ],
      failures: [
        'Renamed attribute: schema check fails the producer build; delivery-rate-vs-publish-rate alerts catch anything that slips through.',
        'Replay overload: seek on a large subscription can flood a consumer; require flow control and a replay rate cap.',
      ],
      tradeoffs: [
        'Governance slows teams slightly but prevents silent filter breaks.',
        'Two systems (pub/sub plus log) cost more to operate but each is used where it is cheapest.',
      ],
      signal: 'Treats fan-out cost and event contracts as platform concerns, and picks pub/sub vs log per consumer type instead of one tool for everything.',
    },
  ],
  sources: [
    { title: 'Google Cloud Pub/Sub: subscription overview', url: 'https://cloud.google.com/pubsub/docs/subscription-overview' },
    { title: 'Google Cloud Pub/Sub: ordering messages', url: 'https://cloud.google.com/pubsub/docs/ordering' },
    { title: 'Google Cloud Pub/Sub: exactly-once delivery', url: 'https://cloud.google.com/pubsub/docs/exactly-once-delivery' },
    { title: 'Google Cloud Pub/Sub: filter messages from a subscription', url: 'https://cloud.google.com/pubsub/docs/subscription-message-filter' },
    { title: 'Google Cloud Pub/Sub: replay and seek overview', url: 'https://cloud.google.com/pubsub/docs/replay-overview' },
    { title: 'Google Cloud Pub/Sub: push subscriptions', url: 'https://cloud.google.com/pubsub/docs/push' },
    { title: 'Google Cloud Pub/Sub: subscription properties', url: 'https://cloud.google.com/pubsub/docs/subscription-properties' },
    { title: 'Amazon SNS message filtering', url: 'https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html' },
    { title: 'Amazon SNS message delivery for FIFO topics', url: 'https://docs.aws.amazon.com/sns/latest/dg/fifo-message-delivery.html' },
    { title: 'Amazon SNS message deduplication for FIFO topics', url: 'https://docs.aws.amazon.com/sns/latest/dg/fifo-message-dedup.html' },
    { title: 'Amazon SNS message delivery retries', url: 'https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html' },
    { title: 'Redis Pub/Sub', url: 'https://redis.io/docs/latest/develop/pubsub/' },
    { title: 'NATS: core NATS', url: 'https://docs.nats.io/nats-concepts/core-nats' },
    { title: 'Apache Pulsar: messaging concepts (subscription types)', url: 'https://pulsar.apache.org/docs/next/concepts-messaging/' },
    { title: 'Martin Fowler: What do you mean by "Event-Driven"?', url: 'https://martinfowler.com/articles/201701-event-driven.html' },
  ],
};

export default c;
