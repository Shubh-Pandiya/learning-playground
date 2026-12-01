import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'queue',
  eli5: {
    analogy: 'The ticket rail in a busy restaurant kitchen',
    story: [
      'A waiter does not stand next to the cook until the dish is ready. They clip an order ticket on a rail and go back to the tables. Any free cook takes the next ticket. When the dinner rush comes, tickets pile up on the rail, but nobody is turned away at the door.',
      'A cook who takes a ticket flips it face down so no one else cooks the same dish. If that cook walks out halfway, the head chef notices after a few minutes and flips the ticket back up. The ticket is thrown away only when the plate leaves the kitchen.',
      'A message queue is that rail for software. The producer drops a message and returns at once. Workers take messages one at a time, and a message is deleted only after the worker says "done". Without it, a rush of requests lands directly on the slowest part of the system, and a crash in the middle of a job loses the work.',
    ],
    mapping: [
      { everyday: 'Waiter clipping a ticket on the rail', technical: 'A **producer** sending a message; the broker stores it durably before replying "OK".' },
      { everyday: 'The rail of waiting tickets', technical: 'The **ready set**: messages that any consumer may receive next.' },
      {
        everyday: 'A ticket flipped face down by one cook',
        technical: 'An **in-flight** message: leased to one consumer and hidden from others until it is acked or the lease runs out.',
      },
      {
        everyday: 'Head chef flipping a forgotten ticket back up',
        technical: 'The **visibility timeout** (SQS) or channel close (AMQP) returning the message to ready.',
      },
      {
        everyday: 'Throwing the ticket away when the plate leaves',
        technical: 'The **ack** (`DeleteMessage`, `basic.ack`): the only thing that removes a message for good.',
      },
      { everyday: 'A separate rail for VIP tables', technical: 'A **priority** level or a dedicated queue per workload.' },
    ],
    terms: [
      { term: 'Producer / consumer', means: 'The program that sends messages, and the program that receives and processes them.' },
      {
        term: 'Ack (acknowledgement)',
        means: 'The consumer telling the broker "this message is handled, delete it". A nack means "failed, requeue or dead-letter it".',
      },
      { term: 'Lease', means: 'A time-limited claim on a message by one consumer. If the lease expires without an ack, another consumer gets the message.' },
      { term: 'Competing consumers', means: 'Many workers reading the same queue, each message going to only one of them.' },
      { term: 'Backlog / queue depth', means: 'How many messages are waiting. **Age of the oldest message** says how late the work is.' },
      { term: 'Delivery semantics', means: 'How many times a message may be processed: at most once, at least once, or effectively once.' },
      { term: 'Idempotent', means: 'Safe to run twice: the second run changes nothing, for example because a unique key blocks the duplicate.' },
      { term: 'Prefetch', means: 'How many unacked messages a broker may push to one consumer before it waits for acks.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One message from send to delete (SQS-style lease model)',
      alt: 'A producer sends a message and gets an OK after the broker stores it on several hosts. A worker long-polls and receives it with a receipt handle, which hides the message for the visibility timeout. The worker does the job and deletes it. If the worker dies, the timeout expires and the message is delivered again with a higher receive count.',
      art: `
 Producer --1 SendMessage--> Broker (stores on >1 host/AZ)
          <--2 200 OK + MessageId--'
                                  [ready set]
 Worker --3 ReceiveMessage(wait=20s, max=10)-->
        <--4 msg + receipt handle, receiveCount=1
                    msg moves to [in-flight], hidden 30 s
 Worker  5 process job (write DB, call API)
   ok -> 6 DeleteMessage(receipt) -> gone for good
   slow-> ChangeMessageVisibility(+60 s) heartbeat
   dead-> timeout expires -> back to [ready]
          next receive: receiveCount=2
          receiveCount > maxReceiveCount -> DLQ
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Each message is in one of four states: ready, in-flight, deleted or dead-lettered. The broker keeps a ready list (FIFO-ish, or one list per message group / priority level) and an in-flight table of `{receipt or delivery tag, consumer, deadline, receive count}`. A timer wheel or sorted deadlines return expired leases to ready.',
      },
      {
        layer: 'Disk',
        detail:
          'Durable brokers append messages to a log before confirming. RabbitMQ quorum queues write a Raft log on a majority of nodes; classic queues page messages to disk under memory pressure. Acks are also writes (they mark messages deleted), so a queue does about two disk writes per message, plus compaction of deleted entries.',
      },
      {
        layer: 'Network',
        detail:
          'SQS is HTTPS request/response: every send, receive and delete is an API call, which is why batching (up to 10 per call) and long polling (wait up to 20 s) cut calls and cost. AMQP keeps one long-lived TCP connection with many channels and pushes deliveries to consumers.',
      },
      {
        layer: 'Protocol',
        detail:
          'Two acks matter. **Publisher confirms** tell the producer the broker stored the message. **Consumer acks** tell the broker the work is done. Missing the first loses messages silently; acking the second too early (auto-ack) loses work on a crash.',
      },
      {
        layer: 'Control plane',
        detail:
          'Queue attributes are configuration, not code: visibility timeout, retention, delay, max message size, redrive policy (`maxReceiveCount`, DLQ target), max length and overflow, TTL, priority levels. Policies in RabbitMQ apply them by queue-name pattern; in SQS they are queue attributes set through the API or Terraform.',
      },
      {
        layer: 'CPU',
        detail:
          'In RabbitMQ each queue is one Erlang process (a quorum queue is one Raft group), so one queue is limited to roughly one core. Throughput scales by adding queues, not by adding nodes behind one queue. SQS shards each queue across many hosts internally, so the limit there is mostly in-flight count and API calls.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Messaging models: who receives each message',
      intro:
        'A queue is defined by who gets a message. In the classic work queue exactly one consumer handles each message. The variants below add replies, broker-side routing and isolation between workloads.',
      strategies: [
        {
          name: 'Point-to-point (competing consumers)',
          plain: 'Many workers read one queue, and each message is handled by only one of them.',
          how: [
            'Producers send to one named queue.',
            'N workers poll or subscribe to the same queue.',
            'The broker leases each message to one worker; the others never see it while the lease holds.',
            'Add workers to drain faster; remove them when the backlog is gone.',
          ],
          diagram: {
            title: 'Competing consumers',
            alt: 'Three producers send to one queue. Three workers read from it, and each message, m1 to m4, goes to exactly one worker.',
            art: `
 P1 --.                         .--> W1  gets m1, m4
 P2 --+--> [ m4 m3 m2 m1 ] -----+--> W2  gets m2
 P3 --'        one queue        '--> W3  gets m3
 each message -> exactly one worker (while leased)
`,
          },
          pros: [
            'Horizontal scaling: more workers means more throughput.',
            'A slow or dead worker only delays its own leased messages.',
            'Natural load leveling of spikes.',
          ],
          cons: ['No ordering across workers.', 'Each message is consumed once, so a second service cannot read the same stream (use pub/sub for that).'],
          useCases: ['Sending emails and push notifications.', 'Image resizing, PDF rendering, video transcoding jobs.', 'Background billing and report jobs.'],
          avoidWhen: 'Several services must each see every event, or you need to replay history; use pub/sub or a log.',
        },
        {
          name: 'Request-reply over a queue',
          plain: 'Send a request message with a "reply to this address" field, and wait for the answer on another queue.',
          how: [
            'The requester creates or reuses a reply queue and a unique `correlation_id`.',
            'It sends the request with `reply_to` and `correlation_id` set.',
            'The worker processes and sends the result to `reply_to` with the same `correlation_id`.',
            'The requester matches replies by id and times out if none arrives (RabbitMQ Direct Reply-To avoids declaring a queue per request).',
          ],
          diagram: {
            title: 'RPC over a queue',
            alt: 'A client sends a request with reply_to and a correlation id to the request queue. A server processes it and sends the reply to the client reply queue with the same correlation id.',
            art: `
 client --req{reply_to=R, corr=42}--> [requests] --> server
   ^                                                  |
   '---- [R: replies] <---- resp{corr=42} ------------'
 client matches corr=42, gives up after timeout
`,
          },
          pros: [
            'Requests survive a server restart and are load-balanced across servers.',
            'Callers can work with servers that are behind a firewall or only pull.',
          ],
          cons: ['Slower and more moving parts than a direct RPC.', 'Timeouts and late replies need careful handling (late reply = orphan).'],
          useCases: ['Long-running calls to legacy systems that only speak AMQP.', 'Distributing work to workers that cannot accept inbound connections.'],
          avoidWhen: 'A plain HTTP or gRPC call with a timeout would do; a queue adds latency for no durability gain.',
        },
        {
          name: 'Exchange routing (direct, topic, headers)',
          plain: 'Producers send to a router, and rules copy each message into the right queues.',
          how: [
            'Producer publishes to an **exchange** with a routing key, e.g. `order.eu.paid`.',
            'Queues are bound with rules: direct (exact key), topic (`order.*.paid`, `#`), headers (match attributes), fanout (all).',
            'The broker copies the message into every queue whose binding matches.',
            'Unroutable messages are dropped unless `mandatory` is set or an alternate exchange exists.',
          ],
          diagram: {
            title: 'AMQP exchange and bindings',
            alt: 'A producer publishes with routing key order.eu.paid to a topic exchange. A binding order.*.paid sends it to the billing queue, a binding order.eu.# sends it to the EU queue, and a binding order.us.# does not match.',
            art: `
 producer --key=order.eu.paid--> (topic exchange)
           binding order.*.paid  ---> [billing-q]   match
           binding order.eu.#    ---> [eu-ops-q]    match
           binding order.us.#    -x-> [us-ops-q]    no
 no binding matches? drop, or return if mandatory=true
`,
          },
          pros: ['Routing logic lives in the broker, not in every producer.', 'New consumers subscribe by adding a binding, without producer changes.'],
          cons: [
            'Routing mistakes drop messages silently unless you use `mandatory` or an alternate exchange.',
            'Specific to AMQP brokers; SQS has no exchanges (use SNS filters).',
          ],
          useCases: ['Routing tasks by region, tenant tier or event type in RabbitMQ.', 'Sending a copy of selected messages to an audit queue.'],
          avoidWhen: 'You only ever have one producer and one queue; the exchange layer adds configuration with no benefit.',
        },
        {
          name: 'Dedicated queue per workload',
          plain: 'Give each service or job type its own queue and worker pool, so one flood cannot block the others.',
          how: [
            'Create a queue per consumer service (or per job type: email, billing, reports).',
            'Run a separate worker pool for each queue, autoscaled on that queue’s age.',
            'Put critical queues on separate brokers or accounts from bulk ones.',
          ],
          diagram: {
            title: 'Bulkheads between workloads',
            alt: 'Instead of one shared queue where a flood of bulk jobs blocks payment jobs, each workload gets its own queue and worker pool. The bulk queue grows while payments stay fast.',
            art: `
 shared:  [bulk bulk bulk bulk pay bulk] -> workers
          payment job waits behind 1M bulk jobs
 split:   [bulk ..........1M] -> bulk workers (behind)
          [pay  ...]          -> pay workers  (fast)
`,
          },
          pros: ['Failure and backlog in one workload stay in that workload.', 'Per-queue settings: timeout, retention, DLQ, alerts, owners.'],
          cons: ['More queues, dashboards and alerts to own.', 'Idle pools waste capacity unless autoscaled to zero.'],
          useCases: ['Airbnb’s Dynein gives each service its own SQS queue and worker pool.', 'Separating checkout jobs from analytics jobs on RabbitMQ.'],
          avoidWhen: 'You have a handful of low-volume job types; one queue with a type field is simpler.',
        },
      ],
    },
    {
      name: 'Delivery semantics: how many times a message is processed',
      intro:
        'Networks and processes fail between "work done" and "ack received". Where you place the ack decides whether a crash loses a message or repeats it. No setting removes this choice; you pick which side to fix in code.',
      strategies: [
        {
          name: 'At-most-once delivery',
          plain: 'Delete the message as soon as it is handed out, then do the work; a crash loses it, but it never runs twice.',
          how: [
            'Use auto-ack (AMQP `autoAck=true`), Azure Service Bus Receive-and-Delete, or delete right after receive.',
            'Do the work.',
            'If the consumer crashes mid-way, the message is already gone.',
          ],
          diagram: {
            title: 'Ack before work',
            alt: 'The broker delivers and deletes the message at once. The worker then crashes before finishing, so the message is lost. The lab shows 226 of 10,000 messages lost at a 2 percent crash rate.',
            art: `
 broker --deliver+delete--> worker --work--> X crash
 message is gone; nobody retries it
 lab: 2% crash rate -> 226 of 10,000 lost, 0 duplicates
`,
          },
          pros: ['No duplicates, no idempotency code.', 'Highest throughput and lowest broker work.'],
          cons: ['Any crash, deploy or OOM loses in-progress work.', 'Hides failures: nothing is left to retry or inspect.'],
          useCases: [
            'Metrics samples, presence pings, cache-warm hints where loss is acceptable.',
            'Celery’s default (acks before execution unless `task_acks_late` is set), worth knowing.',
          ],
          avoidWhen: 'The message is money, an order, an email the user expects, or anything someone will ask about later.',
        },
        {
          name: 'At-least-once delivery',
          plain: 'Do the work first and ack after; a crash means the message comes back and may run again.',
          how: [
            'Receive with a lease (SQS visibility timeout, AMQP manual ack, Service Bus Peek-Lock).',
            'Do the work, commit side effects.',
            'Ack (delete). If the ack is lost or the worker dies, the lease expires and the message is redelivered.',
          ],
          diagram: {
            title: 'Work, then ack',
            alt: 'The worker receives a leased message, writes to the database, then crashes before acking. The lease expires and another worker processes it again, causing a duplicate side effect.',
            art: `
 broker --lease--> W1: write DB ok --> X crash (no ack)
 lease expires --> W2: write DB again   <- duplicate!
                   ack -> delete
 lab: 2% crash rate -> 0 lost, 233 duplicate effects
`,
          },
          pros: ['No message is lost after the broker confirmed it.', 'The default and recommended mode for SQS, RabbitMQ and Service Bus.'],
          cons: ['Duplicates happen: after crashes, lost acks and lease expiry.', 'Handlers must be idempotent, or duplicates become user-visible bugs.'],
          useCases: ['Order fulfilment, payments follow-up, webhooks, any business job.'],
          avoidWhen: 'Duplicates are harmful and you cannot make the handler idempotent; fix that first.',
        },
        {
          name: 'Effectively-once processing (exactly-once via idempotency)',
          plain: 'Accept that a message may arrive twice, but make the second run do nothing.',
          how: [
            'Give every message a stable id (producer-assigned business key or event id).',
            'In the same DB transaction as the side effect, insert the id into a `processed_messages` table with a unique constraint (an inbox).',
            'If the insert conflicts, skip the work and ack.',
            'For external APIs, pass the id as an idempotency key. SQS FIFO adds a 5-minute producer-side dedup window, which does not cover consumer duplicates on its own.',
          ],
          diagram: {
            title: 'Idempotent consumer (inbox)',
            alt: 'The worker begins a transaction, inserts the message id into a processed table, does the business write and commits. A redelivered copy hits the unique constraint and is skipped.',
            art: `
 msg(id=42) -> BEGIN
               INSERT processed(id=42)   unique key
               UPDATE orders ...          business write
               COMMIT -> ack
 redelivered msg(id=42) -> INSERT conflicts -> skip, ack
 lab: same 2% crash rate -> 0 lost, 0 duplicate effects
`,
          },
          pros: ['Correct results with at-least-once brokers.', 'Works across any broker; no special broker feature needed.'],
          cons: [
            'Needs a transactional store next to the side effect.',
            'Dedup table grows; it needs a TTL or partition drop.',
            'Hard when the side effect is an external call without idempotency keys.',
          ],
          useCases: ['Charging a card (pass the id to the payment API).', 'Crediting loyalty points, inserting ledger rows.'],
          avoidWhen: 'The side effect is naturally idempotent already (overwrite a value by key); a dedup table adds cost for nothing.',
        },
      ],
    },
    {
      name: 'Consumption: how messages reach workers',
      intro:
        'Pull or push decides who controls the rate. The lease decides how long a worker may hold a message. Get these wrong and you see either duplicates (lease too short) or idle workers next to a hoarding one (prefetch too big).',
      strategies: [
        {
          name: 'Pull with long polling',
          plain: 'Workers ask the queue for messages and wait on the line until some arrive, instead of asking again and again.',
          how: [
            'Call receive with a wait time (SQS `WaitTimeSeconds` up to 20) and a batch size (up to 10).',
            'The broker answers as soon as at least one message is ready, or empty when the wait ends.',
            'Process the batch, delete in a batch, loop.',
            'Short polling (wait 0) samples only a subset of SQS servers and can return empty even when messages exist.',
          ],
          diagram: {
            title: 'Short vs long polling',
            alt: 'With short polling a worker asks repeatedly and gets many empty answers. With long polling one call waits up to 20 seconds and returns as soon as messages arrive.',
            art: `
 short: recv -> []  recv -> []  recv -> []  recv -> [m1]
        4 paid calls, 3 empty
 long : recv(wait=20s) ...........waiting.......-> [m1..m10]
        1 call, returns as soon as messages exist
`,
          },
          pros: ['The worker controls its own rate; a slow worker just pulls less.', 'Far fewer empty, billed API calls than short polling.'],
          cons: ['A blocked call holds a connection/thread per poller.', 'Latency is one poll round trip at idle.'],
          useCases: ['SQS consumers on EC2, ECS or Kubernetes.', 'Google Pub/Sub pull subscriptions used as a work queue.'],
          avoidWhen: 'You run serverless functions that should not hold connections; let the platform poll for you (Lambda event source mapping) or use push.',
        },
        {
          name: 'Push with prefetch (consumer credit)',
          plain: 'The broker sends messages to connected workers, but never more than N unacked at a time per worker.',
          how: [
            'Consumer subscribes (`basic.consume`) and sets prefetch with `basic.qos(N)`.',
            'The broker pushes up to N deliveries; each ack frees one slot of credit.',
            'Set N near (worker concurrency x a small factor): too low starves the worker on network round trips, too high lets one worker hoard.',
          ],
          diagram: {
            title: 'Prefetch window',
            alt: 'The broker pushes messages to two workers. Worker 1 has prefetch 3 and holds three unacked messages; it gets a new one only after an ack. Worker 2 is free and receives the next message.',
            art: `
 broker --push--> W1 [m1 m2 m3]  prefetch=3: full
        --push--> W2 [m4 . . ]   has credit
 W1 ack(m1) -> credit 1 -> broker pushes m5 to W1
 prefetch=1000 on a slow worker: hoards, others idle
`,
          },
          pros: ['Lowest latency: no poll loop.', 'Fine-grained flow control per consumer.'],
          cons: ['Needs long-lived connections.', 'Unlimited prefetch (0) or a huge value overloads slow consumers and hides backlog inside them.'],
          useCases: ['RabbitMQ worker pools with manual acks.', 'Low-latency task dispatch inside a data center.'],
          avoidWhen: 'Consumers are short-lived or scale to zero; pull fits better.',
        },
        {
          name: 'Visibility timeout lease with heartbeat',
          plain: 'A received message is hidden for a set time; long jobs keep extending that time while they are still alive.',
          how: [
            'Set the queue visibility timeout above normal job time (SQS default 30 s, max 12 h from first receive).',
            'A background thread in the worker extends it every T/2 (`ChangeMessageVisibility`) while the job runs.',
            'If the worker dies, heartbeats stop and the message returns after at most one timeout.',
            'On a transient failure, set visibility to a backoff delay instead of 0.',
          ],
          diagram: {
            title: 'Lease and heartbeat',
            alt: 'A worker receives a message with a 60 second lease and extends it at 30 and 60 seconds while still working, then deletes it at 80 seconds. A dead worker stops extending, and the message reappears after the lease ends.',
            art: `
 t=0   receive, hidden until t=60
 t=30  extend -> hidden until t=90     (worker alive)
 t=60  extend -> hidden until t=120
 t=80  done -> DeleteMessage
 dead worker: no extend -> visible again at t=60
 lab: 30 s timeout, p99 job 61 s -> 6.95% run twice
`,
          },
          pros: ['Short recovery after a crash without killing long jobs.', 'The same call doubles as a per-message backoff.'],
          cons: ['A paused process (GC, network partition) can lose the lease and run in parallel with the new holder.', 'Extra API calls per long job.'],
          useCases: ['Video transcodes, report generation, ML inference jobs of minutes.', 'Any job whose runtime varies by 10x or more.'],
          avoidWhen: 'Jobs take hours; prefer a workflow engine with checkpoints, or split the job into smaller steps.',
        },
      ],
    },
    {
      name: 'Ordering, scheduling and limits',
      intro:
        'Order, priority and delay all fight parallelism. Each one adds a rule the broker must enforce before handing out the next message, and each rule creates a way for one message to hold up others.',
      strategies: [
        {
          name: 'Standard queue (best-effort order)',
          plain: 'Messages come out roughly in the order they went in, but not exactly, and sometimes twice.',
          how: [
            'The broker stores messages across many hosts or partitions.',
            'Receives sample hosts, so newer messages can come out before older ones.',
            'Design consumers so order does not matter: carry a version or timestamp and ignore older updates.',
          ],
          diagram: {
            title: 'Best-effort order',
            alt: 'Messages m1 to m4 are stored on different hosts. A receive returns m2 and m4 first because it sampled those hosts, then m1 and m3.',
            art: `
 sent:      m1 m2 m3 m4
 stored:    host A: m1 m3      host B: m2 m4
 receive 1 samples B -> m2 m4
 receive 2 samples A -> m1 m3     order: 2 4 1 3
`,
          },
          pros: ['Highest throughput, no head-of-line blocking.', 'No group id to design.'],
          cons: ['No ordering, plus occasional duplicates.', 'Consumers need version checks for state updates.'],
          useCases: ['Independent jobs: emails, thumbnails, notifications.', 'State updates that carry a version number.'],
          avoidWhen: 'Steps for one entity must run strictly in order and cannot carry versions.',
        },
        {
          name: 'FIFO queue with message groups',
          plain: 'Messages with the same group id come out in the order they were sent, one group at a time.',
          how: [
            'Producer sets a group key (SQS `MessageGroupId`, Service Bus `SessionId`, RabbitMQ single active consumer).',
            'The broker hands out messages of one group in order and does not give more of that group to anyone until the current ones are deleted or time out.',
            'Different groups are processed in parallel.',
            'Pick group = entity id (order id, account id) so parallelism grows with the number of entities.',
          ],
          diagram: {
            title: 'Per-group ordering',
            alt: 'Messages for order A and order B are in one FIFO queue. Worker 1 handles A1 then A2 then A3 in order, while worker 2 handles B1 and B2 in parallel. If A2 fails, A3 waits.',
            art: `
 queue: A1 B1 A2 B2 A3
 W1: A1 -> A2 -> A3      (group A, strictly in order)
 W2: B1 -> B2            (group B, in parallel)
 A2 fails? A3 waits until A2 succeeds or is dead-lettered
 lab: 1 group -> 120 s drain; 1,000 groups -> 2.4 s
`,
          },
          pros: ['Per-entity order without a custom lock.', 'SQS FIFO also drops producer retries within a 5-minute dedup window.'],
          cons: [
            'Throughput is capped by the number of active groups and per-queue limits.',
            'A failing or slow message blocks its whole group (head-of-line blocking).',
          ],
          useCases: ['Order state transitions (created, paid, shipped) keyed by order id.', 'Per-account ledger updates.'],
          avoidWhen: 'You would use one group for everything; then you have a single-threaded queue.',
        },
        {
          name: 'Priority queue',
          plain: 'Urgent messages jump ahead of normal ones in the same queue.',
          how: [
            'Declare levels (RabbitMQ classic queues `x-max-priority` 1-255, docs recommend a few levels; quorum queues always support 0-31 with no opt-in).',
            'Producer sets the message priority.',
            'The broker serves higher levels first; SQS has no priorities, so use one queue per level and poll the high one more often.',
            'Weight or age-boost low levels so they still make progress.',
          ],
          diagram: {
            title: 'Strict vs weighted priority',
            alt: 'High and low priority messages wait in two lanes. Strict priority always serves high first, so under overload low waits about 2,100 ticks in the lab. Weighted 3 to 1 keeps low moving.',
            art: `
 high: [h h h h h h]  --.
                        +--> worker
 low : [l l l]        --'
 strict  : h h h h h h ... low only when high is empty
 weighted: h h h l h h h l ...
 lab, 115% load: strict low wait 2102 ticks, weighted 7.5
`,
          },
          pros: ['Paying users or interactive jobs stay fast during backlogs.', 'One queue to operate instead of several.'],
          cons: ['Strict priority starves low levels under sustained load.', 'More levels cost broker CPU and memory; order within a level only.'],
          useCases: ['Interactive exports ahead of nightly batch exports.', 'Password-reset emails ahead of marketing emails.'],
          avoidWhen: 'High-priority traffic can exceed capacity for long; give it its own queue and workers instead.',
        },
        {
          name: 'Delay queue and message timers',
          plain: 'Keep a message hidden for a set time before any worker can receive it.',
          how: [
            'Set a queue-wide delay or a per-message timer (SQS `DelaySeconds`, max 15 minutes).',
            'RabbitMQ: TTL on a wait queue that dead-letters into the work queue, or the delayed-message exchange plugin.',
            'For longer delays, store the job with a `run_at` time in a scheduler or database and enqueue when due.',
          ],
          diagram: {
            title: 'Delay, then deliver',
            alt: 'A message is sent with a 300 second delay. It stays hidden until then and becomes ready at t equals 300. Delays longer than the broker limit go through a scheduler that enqueues the job when due.',
            art: `
 t=0    send(msg, delay=300s) -> [hidden]
 t=300  becomes ready -> worker receives
 need 3 days? -> scheduler(run_at) --when due--> queue
 (Airbnb Dynein: <15 min -> SQS directly, else scheduler)
`,
          },
          pros: ['Simple retry backoff and "do this in 5 minutes" without a scheduler.', 'No polling loop over a database.'],
          cons: ['Short maximum on SQS (15 minutes).', 'Delayed messages cannot be easily edited or cancelled.'],
          useCases: ['Retry after 1, 5, 15 minutes.', 'Send a reminder a few minutes after signup.', 'Debounce bursts of updates.'],
          avoidWhen: 'Delays are hours to months, or must be cancelled and rescheduled; use a scheduler.',
        },
        {
          name: 'Message TTL and expiry',
          plain: 'Give a message a shelf life; if nobody handles it in time, the broker throws it away or dead-letters it.',
          how: [
            'Set a per-queue TTL (RabbitMQ `x-message-ttl`) or a per-message `expiration` in milliseconds.',
            'Expired messages are dropped, or moved to a dead-letter exchange if one is configured.',
            'SQS has queue retention (default 4 days, 1 minute to 14 days) instead of per-message TTL; consumers can also check a `deadline` field.',
          ],
          diagram: {
            title: 'Expire stale work',
            alt: 'A message with a 60 second TTL waits in a backlog. At 60 seconds it expires and is moved to a dead-letter exchange instead of being processed late.',
            art: `
 t=0   msg(ttl=60s) -> [ .... backlog .... msg ]
 t=60  still waiting -> expired
       -> dropped, or -> dead-letter exchange (if set)
 a worker never wastes time on an answer nobody wants
`,
          },
          pros: ['Stops wasting work on results nobody will use.', 'Caps backlog growth during long outages.'],
          cons: ['Silent data loss if set on messages that matter.', 'Expiry timing is approximate in some brokers.'],
          useCases: ['One-time passwords and "your driver is 2 minutes away" pushes.', 'RPC requests whose caller already timed out.'],
          avoidWhen: 'The message is a durable business fact; expire it into a DLQ, never into the void.',
        },
        {
          name: 'Bounded queue with overflow policy',
          plain: 'Cap the queue length and decide in advance what happens when it is full.',
          how: [
            'Set a limit: RabbitMQ `max-length` or `max-length-bytes`; in SQS cap at the producer using queue depth.',
            'Choose overflow: `drop-head` (default, drop oldest), `reject-publish` (producer gets a nack), or `reject-publish-dlx`.',
            'Producers handle rejection: back off, shed, or return 503 to their caller.',
          ],
          diagram: {
            title: 'Overflow choices',
            alt: 'A full queue with max length 5 receives a new message. Drop-head discards the oldest message, while reject-publish refuses the new one and the producer backs off.',
            art: `
 max-length=5: [m1 m2 m3 m4 m5]  <- new m6
 drop-head     : [m2 m3 m4 m5 m6]  m1 discarded
 reject-publish: [m1 m2 m3 m4 m5]  m6 nacked ->
                 producer backs off / sheds / 503
`,
          },
          pros: ['Turns an unbounded memory problem into explicit backpressure.', 'Protects the whole broker from one runaway queue.'],
          cons: ['Something is dropped or refused; callers must handle it.', 'Wrong default (drop-head) loses old messages quietly.'],
          useCases: ['Shared RabbitMQ clusters with many teams.', 'Telemetry queues where the newest data matters most.'],
          avoidWhen: 'Producers cannot handle a rejection and the data is irreplaceable; give it a durable, elastic queue instead.',
        },
      ],
    },
    {
      name: 'Producer-side reliability',
      intro:
        'Most "the queue lost my message" incidents happen before the broker ever stored it. These three patterns close the gap between the producer’s database and the queue.',
      strategies: [
        {
          name: 'Publisher confirms',
          plain: 'Wait for the broker to say "stored" before treating a message as sent.',
          how: [
            'Enable confirm mode on the channel (AMQP `confirm.select`); SQS returns 200 only after storing.',
            'Track unconfirmed messages by sequence number; resend on nack or timeout.',
            'Batch or pipeline confirms; waiting on each one serially is slow.',
          ],
          diagram: {
            title: 'Confirm before forgetting',
            alt: 'A producer publishes messages 1 to 3 and keeps them in an unconfirmed map. The broker confirms 1 and 2 after replicating them. Message 3 times out, so the producer resends it.',
            art: `
 producer --#1 #2 #3--> broker --replicate--> quorum
          <--ack #1, #2 ----'
 unconfirmed: {#3}   timeout -> resend #3
 no confirms = "sent" messages can vanish on a crash
`,
          },
          pros: ['Turns silent loss into a visible retry.', 'Cheap when pipelined.'],
          cons: ['Retries create duplicates; consumers still need idempotency.', 'Adds latency (one replication round) per batch.'],
          useCases: [
            'Every producer of business messages to RabbitMQ.',
            'Gateways like Slack’s Kafkagate that return success or failure of the enqueue to callers.',
          ],
          avoidWhen: 'The message is disposable telemetry and throughput matters more than loss.',
        },
        {
          name: 'Transactional outbox',
          plain: 'Write the message into your own database in the same transaction as the change, then a relay sends it.',
          how: [
            'In one DB transaction: update the order and insert a row into `outbox`.',
            'A relay polls `outbox` (`FOR UPDATE SKIP LOCKED`) or tails the WAL with CDC.',
            'Relay publishes with confirms, then marks or deletes the outbox row.',
          ],
          diagram: {
            title: 'Outbox relay',
            alt: 'The service writes the order and an outbox row in one transaction. A relay reads the outbox and publishes to the queue with confirms, then marks the row sent.',
            art: `
 service: BEGIN; UPDATE orders; INSERT outbox; COMMIT
                                   |
 relay  : read outbox --publish+confirm--> [queue]
          mark row sent
 crash between publish and mark -> resend (duplicate)
`,
          },
          pros: ['No dual write: the message exists if and only if the change committed.', 'Works with any broker.'],
          cons: ['Extra table, relay process and cleanup.', 'Adds relay lag (polling interval or CDC delay).'],
          useCases: ['Publishing "order placed" after the order row commits.', 'Any service that writes a DB and must notify others.'],
          avoidWhen: 'There is no database write in the flow; just publish with confirms.',
        },
        {
          name: 'Claim check (large payloads)',
          plain: 'Put the big file in object storage and send only a small pointer through the queue.',
          how: [
            'Upload the payload to S3/GCS with a unique key.',
            'Send a message with the key, size and checksum.',
            'The consumer downloads by key; a lifecycle rule deletes old payloads.',
            'SQS Extended Client Library automates this for payloads above the SQS limit (1 MiB today).',
          ],
          diagram: {
            title: 'Claim check',
            alt: 'The producer uploads a 50 megabyte file to object storage and sends a 200 byte message with its key. The consumer reads the key and downloads the file.',
            art: `
 producer --PUT 50 MB--> [object store] key=jobs/7.bin
          --send {key, sha256, size} 200 B--> [queue]
 consumer <-- msg -- [queue]
          --GET key--> [object store]
`,
          },
          pros: ['Keeps the queue fast and under its size limit.', 'Cheaper storage for big payloads; payloads can be reused.'],
          cons: ['Two systems to keep consistent (orphans, early deletes).', 'Extra round trip for the consumer.'],
          useCases: ['Video, images, large CSV imports, ML batches.'],
          avoidWhen: 'Payloads are small; an extra hop adds latency and failure modes.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Auto-ack message loss on consumer crash',
      plain: 'The consumer told the broker "done" the moment it received the message, then died before doing the work. The message is gone.',
      symptom: 'After a deploy, OOM kill or node drain, some jobs never ran, with no error, no retry and nothing in the DLQ.',
      detect:
        'Reconciliation (orders created vs jobs completed per hour); compare `deliver` rate with business completion rate; audit consumer configs for `autoAck=true`, Receive-and-Delete or Celery without `task_acks_late`.',
      prevent: 'Manual ack after the side effect commits; graceful shutdown that stops receiving and finishes in-flight work before exit.',
      fix: 'Switch to manual acks plus idempotent handlers; replay missing jobs from the source of truth (outbox or DB query).',
    },
    {
      name: 'FIFO head-of-line blocking on a hot message group',
      plain: 'One group id gets most of the traffic, or one message in it keeps failing, so that group’s messages wait in line while workers sit idle.',
      symptom: 'Queue age grows while worker CPU is low; one customer’s updates are minutes late while others are instant.',
      detect:
        'Per-group backlog and age (log the group id on receive); `ApproximateAgeOfOldestMessage` rising with low consumer utilization; one group id dominating error logs.',
      prevent: 'Pick a high-cardinality group id (entity id, not tenant id or a constant); bound retries per message with a DLQ; keep handlers fast.',
      fix: 'Dead-letter the blocking message, split the hot group by a finer key where order allows (order id instead of customer id).',
      diagram: {
        title: 'One group, one lane',
        alt: 'Group A holds 30 percent of messages and must be processed one at a time, so it takes 36 seconds while the other groups finish in about 2 seconds and their workers sit idle.',
        art: `
 group A (30%): A A A A A A A A ...   one at a time
 groups B..Z  : done in ~2 s, workers now idle
 lab: 1,000 groups, hottest 30% -> 36 s instead of 2.4 s
`,
      },
    },
    {
      name: 'Low-priority starvation',
      plain: 'With strict priority, low-priority messages run only when the high lane is empty. Under sustained load it is never empty.',
      symptom: 'Batch exports or marketing emails are hours late or expire, while dashboards show the queue "healthy" because high-priority latency is fine.',
      detect: 'Age of oldest message **per priority level**; alert on the low level against its own SLO, not on overall averages.',
      prevent: 'Weighted or age-boosted scheduling; cap the high-priority share; separate queues and worker pools when high traffic can exceed capacity.',
      fix: 'Temporarily add workers that consume only the low lane; reclassify jobs whose priority was inflated by callers.',
    },
    {
      name: 'Single hot queue hits a one-core ceiling',
      plain: 'In RabbitMQ one queue is one Erlang process, so one very busy queue cannot use more than about one CPU core, however big the cluster.',
      symptom: 'Publish latency and confirms slow down at a fixed rate; one node’s single core is pegged while others idle; adding nodes does not help.',
      detect:
        'Per-queue publish/deliver rates flat at a ceiling; per-queue process CPU and mailbox length; one node hosting the leader of the hottest quorum queues.',
      prevent: 'Shard the workload over several queues (consistent-hash exchange or producer-side key hashing); spread quorum queue leaders across nodes.',
      fix: 'Split the hot queue into N queues with N consumer groups; move leaders (`rabbitmq-queues rebalance`).',
    },
    {
      name: 'Oversized payload rejected at publish',
      plain: 'A message grows past the broker size limit (SQS 1 MiB today, broker-configured elsewhere) and the send fails.',
      symptom: 'A rare large customer (huge cart, big import) fails at the enqueue step; errors only for some tenants.',
      detect: 'Histogram of message sizes at the producer; alerts on send errors by error code; payload size near 80% of the limit.',
      prevent: 'Claim check: store payloads in object storage and send a pointer; keep messages as references plus small metadata.',
      fix: 'Hot-fix the producer to use the claim check for large payloads; replay failed sends from the outbox.',
    },
    {
      name: 'Empty-receive storm from short polling',
      plain: 'Workers call receive in a tight loop with no wait, so most calls return nothing but still cost money and CPU.',
      symptom:
        'SQS bill dominated by `ReceiveMessage`; high `NumberOfEmptyReceives`; workers busy at 0% useful work; sometimes empty answers while messages exist.',
      detect: 'Ratio of `NumberOfEmptyReceives` to `NumberOfMessagesReceived`; API calls per processed message.',
      prevent: 'Long polling (`ReceiveMessageWaitTimeSeconds=20`), batches of 10, and backoff when the queue is idle.',
      fix: 'Set the queue attribute so all consumers long-poll by default; roll out client config with batch receive and delete.',
    },
    {
      name: 'Autoscaling thrash on queue depth',
      plain: 'Workers scale out on depth, drain the queue, scale in, the queue grows again, and the cycle repeats.',
      symptom: 'Worker count and queue age oscillate every few minutes; cold starts add latency; the downstream DB sees load spikes each cycle.',
      detect: 'Scaling events per hour; correlation of replica count with queue age; database connection spikes aligned with scale-outs.',
      prevent:
        'Scale on **backlog per worker** or age with a stabilization window and slow scale-in; set a max replicas cap equal to what the downstream can absorb.',
      fix: 'Add scale-in cooldown, raise min replicas to cover the base load, and cap concurrency with a token bucket in front of the dependency.',
    },
  ],
  matrix: {
    caption: 'Queue strategies compared (relative, for typical job-processing workloads).',
    rows: [
      { strategy: 'Point-to-point', latency: 'ms to s', consistency: 'Each message to one worker', complexity: 'Low', cost: 'Low', bestFor: 'Background jobs' },
      {
        strategy: 'Request-reply',
        latency: '2 queue hops + work',
        consistency: 'Correlated replies',
        complexity: 'Medium',
        cost: 'Reply queues',
        bestFor: 'Async RPC to pull-only workers',
      },
      {
        strategy: 'Exchange routing',
        latency: 'Same as queue',
        consistency: 'Copies per matching queue',
        complexity: 'Medium',
        cost: 'Bindings to manage',
        bestFor: 'Rule-based routing on RabbitMQ',
      },
      { strategy: 'At-most-once', latency: 'Lowest', consistency: 'May lose, no duplicates', complexity: 'Low', cost: 'Lowest', bestFor: 'Disposable signals' },
      {
        strategy: 'At-least-once',
        latency: 'Low',
        consistency: 'No loss, duplicates possible',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Default for business jobs',
      },
      {
        strategy: 'Effectively-once',
        latency: '+1 DB write',
        consistency: 'No loss, no duplicate effects',
        complexity: 'Medium',
        cost: 'Dedup storage',
        bestFor: 'Money, ledgers',
      },
      {
        strategy: 'Long polling pull',
        latency: 'One poll round trip',
        consistency: 'Lease per message',
        complexity: 'Low',
        cost: 'Few API calls',
        bestFor: 'SQS consumers',
      },
      {
        strategy: 'Push + prefetch',
        latency: 'Lowest',
        consistency: 'Unacked window per consumer',
        complexity: 'Medium',
        cost: 'Long-lived conns',
        bestFor: 'RabbitMQ worker pools',
      },
      { strategy: 'Standard queue', latency: 'Low', consistency: 'Best-effort order', complexity: 'Low', cost: 'Low', bestFor: 'Independent jobs' },
      {
        strategy: 'FIFO groups',
        latency: 'Higher under hot groups',
        consistency: 'Order per group',
        complexity: 'Medium',
        cost: 'Lower max throughput',
        bestFor: 'Per-entity state changes',
      },
      {
        strategy: 'Priority',
        latency: 'Low for high level',
        consistency: 'Order within a level',
        complexity: 'Medium',
        cost: 'Broker CPU per level',
        bestFor: 'Interactive vs batch',
      },
      {
        strategy: 'Delay / TTL',
        latency: 'Deliberately delayed',
        consistency: 'Time-based visibility',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Backoff, expiring work',
      },
      {
        strategy: 'Bounded + overflow',
        latency: 'Bounded',
        consistency: 'Drops or rejects on full',
        complexity: 'Low',
        cost: 'Lost or refused work',
        bestFor: 'Shared brokers',
      },
      {
        strategy: 'Outbox + confirms',
        latency: '+ relay lag',
        consistency: 'No dual-write loss',
        complexity: 'Medium',
        cost: 'Extra table + relay',
        bestFor: 'DB change -> message',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A replicated broker is a small distributed database for messages. RabbitMQ **quorum queues** use Raft: a confirm needs a majority, so during a partition the minority side cannot accept or deliver for that queue (CP).',
      'Managed queues such as SQS store each message on several hosts and favour availability: standard queues may deliver out of order and more than once rather than refuse work (AP-leaning, with at-least-once delivery).',
      '**PACELC:** even without partitions, waiting for replication before confirming (else-latency vs consistency) adds a few milliseconds per publish; async or non-confirmed publishing is faster but can lose acked-looking messages on a crash.',
      'FIFO ordering is a consistency choice: per-group order means a group cannot be served by two consumers at once, trading availability of that group for order.',
    ],
  },
  tools: [
    {
      name: 'Amazon SQS',
      type: 'Managed cloud',
      pickWhen: 'You are on AWS and want a zero-ops, elastic job queue with leases, delay, FIFO groups and DLQs.',
      avoidWhen: 'You need broker-side routing, priorities in one queue, sub-millisecond latency or replay.',
    },
    {
      name: 'RabbitMQ',
      type: 'Open source',
      pickWhen: 'You need AMQP routing (exchanges), priorities, push with prefetch, on-prem or multi-protocol (MQTT, STOMP).',
      avoidWhen: 'One queue must take very high throughput, or you need long retention and replay.',
    },
    {
      name: 'Azure Service Bus',
      type: 'Managed cloud',
      pickWhen: 'You are on Azure and want Peek-Lock, sessions for FIFO per key, scheduled messages and DLQs.',
      avoidWhen: 'Simple fire-and-forget jobs where Storage Queues are cheaper, or you need log-style replay.',
    },
    {
      name: 'Google Cloud Pub/Sub (pull subscription)',
      type: 'Managed cloud',
      pickWhen: 'You are on GCP; one subscription with many pullers acts as a competing-consumer queue.',
      avoidWhen: 'You want queue-only features such as priorities or per-message delay.',
    },
    {
      name: 'Redis-backed job libraries (Sidekiq, BullMQ, RQ)',
      type: 'Library',
      pickWhen: 'You already run Redis and want simple background jobs with retries and a web UI.',
      avoidWhen: 'Backlogs can exceed Redis memory or jobs must survive a Redis failover without loss.',
    },
    {
      name: 'Celery',
      type: 'Library',
      pickWhen: 'Python services that want task routing, retries and scheduling over RabbitMQ, Redis or SQS.',
      avoidWhen: 'You keep the default early ack for jobs that must not be lost; set `task_acks_late` or pick another tool.',
    },
    {
      name: 'Apache Kafka share groups',
      type: 'Open source',
      pickWhen: 'You already run Kafka and want queue-style per-record acks with more consumers than partitions.',
      avoidWhen: 'You need a mature, simple job queue today; check the feature status for your Kafka version first.',
    },
  ],
  companies: [
    {
      company: 'Slack',
      what: 'Its job queue runs every message post, push notification, URL unfurl and billing calculation, with over 1.4 billion jobs on busy days at a peak of 33,000 per second. After Redis hit its memory limit during a database slowdown and new jobs could not be enqueued, Slack put **Kafka in front of Redis** (Kafkagate to enqueue, JQRelay to move jobs into Redis) as a durable buffer.',
      source: { title: 'Scaling Slack’s Job Queue', url: 'https://slack.engineering/scaling-slacks-job-queue/' },
    },
    {
      company: 'Airbnb',
      what: 'Built **Dynein**, a delayed job queue on Amazon SQS, to replace a shared Resque cluster. Each service gets its own SQS queue and worker pool; jobs due within 15 minutes go straight to SQS, longer delays go through a scheduler (Quartz) that enqueues them when due. It targets at-least-once delivery and a p95 scheduling deviation under 10 seconds.',
      source: {
        title: 'Dynein: Building an Open-source Distributed Delayed Job Queueing System',
        url: 'https://medium.com/airbnb-engineering/dynein-building-a-distributed-delayed-job-queueing-system-93ab10f05f99',
      },
    },
  ],
  lab: {
    title: 'Five queue behaviours, measured',
    goal: 'See with numbers what the ack position does to loss and duplicates, how the visibility timeout causes parallel duplicates, how FIFO groups cap throughput, how strict priority starves low lanes, and how a queue turns a burst into backlog age. Simplified simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'queue_lab.py',
      code: `# Message queue behaviours, measured (a simulation with made-up numbers, not a benchmark).
import random

N = 10000

print("1) Delivery semantics: 10,000 orders, consumer crashes 2% of the time")
def run(mode):
    r = random.Random(1)
    done = {}
    lost = 0
    for mid in range(N):
        while True:
            crash = r.random() < 0.02
            if mode == "at-most-once":  # ack (delete) first, then do the work
                if crash:
                    lost += 1
                else:
                    done[mid] = 1
                break
            # at-least-once: do the work, then ack. A crash after the work loses the ack.
            if mode == "effectively-once" and mid in done:
                pass  # idempotency key already recorded: skip the side effect
            else:
                done[mid] = done.get(mid, 0) + 1
            if not crash:
                break
    dup = sum(v - 1 for v in done.values())
    return lost, dup
for mode in ["at-most-once", "at-least-once", "effectively-once"]:
    lost, dup = run(mode)
    print("%-17s lost=%4d  duplicate effects=%4d" % (mode, lost, dup))

print()
print("2) Visibility timeout vs job time (jobs: median 8 s, long tail)")
rnd = random.Random(7)
jobs = [rnd.lognormvariate(2.08, 0.9) for _ in range(N)]
srt = sorted(jobs)
print("job p50=%.1fs p99=%.1fs p99.9=%.1fs" % (srt[N // 2], srt[int(N * 0.99)], srt[int(N * 0.999)]))
for vt in [10, 30, 60, 120]:
    redeliver = sum(1 for j in jobs if j > vt)
    print("timeout %4ds: %5.2f%% of jobs redelivered while still running" % (vt, 100.0 * redeliver / N))

print()
print("3) FIFO message groups: 6,000 messages, 50 workers, 20 ms each")
def fifo_drain(groups, hot_share):
    # only one message per group is in flight, so a group drains serially
    sizes = [0] * groups
    sizes[0] = int(6000 * hot_share)
    for i in range(6000 - sizes[0]):
        sizes[1 + i % (groups - 1)] += 1
    parallel = 6000 * 0.020 / 50
    serial = max(sizes) * 0.020
    return max(parallel, serial)
print("standard queue (no groups)       : %5.1f s" % (6000 * 0.020 / 50))
for g, hs in [(1, 1.0), (10, 0.1), (1000, 0.001), (1000, 0.30)]:
    print("%5d groups, hottest group %5.1f%%: %5.1f s" % (g, hs * 100, fifo_drain(g, hs)))

print()
print("4) Priority: one worker serves 1 message per tick, 5,000 ticks")
def prio(policy, ph, pl, ticks=5000):
    r = random.Random(3)
    hi, lo = [], []
    waits = {"hi": [], "lo": []}
    served = 0
    for t in range(ticks):
        if r.random() < ph:
            hi.append(t)
        if r.random() < pl:
            lo.append(t)
        q = {"hi": hi, "lo": lo}
        if policy == "strict":
            pick = "hi" if hi else ("lo" if lo else None)
        else:  # weighted 3:1 between the two levels
            want = "lo" if served % 4 == 3 else "hi"
            other = "hi" if want == "lo" else "lo"
            pick = want if q[want] else (other if q[other] else None)
        if pick:
            waits[pick].append(t - q[pick].pop(0))
            served += 1
    avg = lambda xs: sum(xs) / len(xs) if xs else 0
    return avg(waits["hi"]), avg(waits["lo"]), len(lo)
for label, ph, pl in [("98% load ", 0.80, 0.18), ("115% load", 0.95, 0.20)]:
    for p in ["strict", "weighted"]:
        h, l, left = prio(p, ph, pl)
        print("%s %-8s: high wait %6.1f, low wait %7.1f ticks, low left %4d" % (label, p, h, l, left))

print()
print("5) Load leveling: 2,000 msg/s burst for 60 s, workers drain 800 msg/s")
backlog = 0
peak = 0
t = 0
while True:
    arrive = 2000 if t < 60 else 0
    backlog = max(0, backlog + arrive - 800)
    peak = max(peak, backlog)
    t += 1
    if t > 60 and backlog == 0:
        break
print("peak backlog %d messages, empty again after %d s, last burst message waited ~%d s" % (peak, t, peak / 800))
print("done")`,
    },
    run: 'python3 queue_lab.py',
    expect: [
      'at-most-once      lost= 226  duplicate effects=   0',
      'at-least-once     lost=   0  duplicate effects= 233',
      'effectively-once  lost=   0  duplicate effects=   0',
      'timeout   30s:  6.95% of jobs redelivered while still running',
      '1000 groups, hottest group  30.0%:  36.0 s',
      '115% load strict  : high wait    0.0, low wait  2102.1 ticks',
      'peak backlog 72000 messages',
      'done',
    ],
    sample: `1) Delivery semantics: 10,000 orders, consumer crashes 2% of the time
at-most-once      lost= 226  duplicate effects=   0
at-least-once     lost=   0  duplicate effects= 233
effectively-once  lost=   0  duplicate effects=   0
2) Visibility timeout vs job time (jobs: median 8 s, long tail)
job p50=8.0s p99=61.0s p99.9=124.1s
timeout   10s: 39.52% of jobs redelivered while still running
timeout   30s:  6.95% of jobs redelivered while still running
timeout   60s:  1.09% of jobs redelivered while still running
timeout  120s:  0.10% of jobs redelivered while still running
3) FIFO message groups: 6,000 messages, 50 workers, 20 ms each
standard queue (no groups)       :   2.4 s
1 groups, hottest group 100.0%: 120.0 s
10 groups, hottest group  10.0%:  12.0 s
1000 groups, hottest group   0.1%:   2.4 s
1000 groups, hottest group  30.0%:  36.0 s
4) Priority: one worker serves 1 message per tick, 5,000 ticks
98% load  strict  : high wait    0.0, low wait    26.2 ticks, low left    6
98% load  weighted: high wait    4.5, low wait     4.8 ticks, low left    1
115% load strict  : high wait    0.0, low wait  2102.1 ticks, low left  725
115% load weighted: high wait  394.6, low wait     7.5 ticks, low left    1
5) Load leveling: 2,000 msg/s burst for 60 s, workers drain 800 msg/s
peak backlog 72000 messages, empty again after 150 s, last burst message waited ~90 s
done`,
    observe: [
      'The only difference between the first two lines is **where the ack sits**: before the work loses 226 messages, after the work duplicates 233. The idempotent inbox gets 0 and 0 with the same crashes.',
      'A 30 s visibility timeout looks safe for jobs with an 8 s median, yet the long tail makes 6.95% of jobs run twice in parallel. Sizing the timeout to p99.9 (about 124 s here) or heartbeating fixes it.',
      'FIFO throughput depends on the number and balance of groups: one group drains in 120 s, 1,000 even groups in 2.4 s, but a single group holding 30% of traffic drags it to 36 s.',
      'At 98% load strict priority is fine. At 115% load it starves the low lane (wait 2,102 ticks, 725 left behind), while weighted 3:1 protects low and makes high pay instead. Overload must be solved with capacity, not priority.',
      'A 60 s burst at 2.5x the drain rate leaves 72,000 messages and a ~90 s wait for the last one: the queue converts overload into **age**, which is the metric to page on.',
    ],
    tryNext: [
      'Change the crash rate `0.02` to `0.10` and see duplicates grow while the idempotent line stays at zero.',
      'Change the lognormal sigma `0.9` to `0.5` and see how much shorter a safe visibility timeout becomes.',
      'Try `(100, 0.05)` in the FIFO list to find how many groups you need before a 5% hot group stops mattering.',
      'Set the drain rate to `1200` in section 5 and compare peak backlog and wait.',
    ],
  },
  math: {
    question:
      'Size the SQS-based worker fleet for a notification service sending 50 million emails per day, and work out what a 1-hour email-provider outage at peak does to the backlog.',
    assumptions: [
      'Traffic is 50 million messages per day; peak is 4x the daily average (an assumption; check your traffic curve).',
      'Each send is about 200 ms of waiting on the provider, so one worker slot handles one send at a time (approximation).',
      'Run slots at about 70% utilization to absorb jitter.',
      'Consumers long-poll with batches of 10 and delete in batches of 10.',
      'Average message is 4 KB including attributes (approximation).',
      'During the outage, messages keep arriving at peak rate and none are processed.',
    ],
    steps: [
      { say: 'Average arrival rate', expr: '50e6 / 86400', value: 578.7, unit: 'msg/s' },
      { say: 'Peak arrival rate (4x)', expr: 's1 * 4', value: 2314.8, unit: 'msg/s' },
      { say: 'Busy slots at peak (Little’s law: rate x 0.2 s)', expr: 's2 * 0.2', value: 463, unit: 'slots' },
      { say: 'Provisioned slots at 70% utilization', expr: 's3 / 0.7', value: 661.4, unit: 'slots' },
      { say: 'Receive calls per second at batch 10', expr: 's2 / 10', value: 231.5, unit: 'calls/s' },
      { say: 'Receive + delete calls per second', expr: 's5 * 2', value: 463, unit: 'calls/s' },
      { say: 'Backlog after a 1-hour outage at peak', expr: 's2 * 3600', value: 8333333, unit: 'messages' },
      { say: 'Backlog size at 4 KB each', expr: 's7 * 4000 / 1e9', value: 33.3, unit: 'GB' },
      { say: 'Time to drain with 661 slots while peak traffic continues', expr: 's7 / (s4 / 0.2 - s2)', value: 8400, unit: 's' },
    ],
    answer:
      'Provision about **660 worker slots** (for example 42 pods x 16 concurrent sends) making roughly **460 SQS API calls/s**. A 1-hour provider outage at peak leaves about **8.3 million messages (~33 GB)**, which takes about **2.3 hours** to drain if traffic stays at peak. That is far inside the 4-day default retention, but too slow for user-facing email, so plan temporary burst capacity (if the provider allows it) or a priority lane for password resets.',
    sanity:
      'Average traffic needs only ~116 busy slots (578.7 x 0.2), so 660 is about 5.7x the average: reasonable for a 4x peak with headroom. The spare 30% gives ~990 msg/s of drain above peak, which is why 8.3M messages take ~8,400 s.',
  },
  practice: [
    {
      q: 'A job takes 5 s at p50 and 90 s at p99.9. The queue uses a 30 s visibility timeout. What do you change first?',
      options: [
        'Lower the timeout so failures retry faster',
        'Heartbeat: extend visibility while the job runs, and make the handler idempotent',
        'Switch to at-most-once delivery',
        'Add more workers',
      ],
      answer: 1,
      why: 'Long-tail jobs exceed the lease and run twice in parallel. Extending the lease while alive keeps crash recovery fast; idempotency covers the duplicates that remain.',
    },
    {
      q: 'Order events must be applied in order per order id, at about 5,000 orders/s. Best design?',
      options: [
        'One FIFO queue with a single message group',
        'A standard queue and sort in the consumer',
        'A FIFO queue (or sessions) with group id = order id',
        'A priority queue keyed by timestamp',
      ],
      answer: 2,
      why: 'Group per order keeps per-order order and lets thousands of orders run in parallel. A single group serializes everything.',
    },
    {
      q: 'A Python service uses Celery defaults. Pods are OOM-killed during a spike and some jobs never run. Why?',
      options: [
        'The broker lost the messages',
        'Visibility timeout too long',
        'Prefetch too low',
        'Tasks are acked before execution by default, so in-progress work is lost on a kill',
      ],
      answer: 3,
      why: 'Celery acks early unless `task_acks_late` is enabled. Ack after the work (and make tasks idempotent) to turn loss into retries.',
    },
    {
      q: 'Your SQS bill is mostly `ReceiveMessage` calls and `NumberOfEmptyReceives` is huge. Fix?',
      options: ['Long polling with WaitTimeSeconds=20 and batches of 10', 'A FIFO queue', 'A larger visibility timeout', 'More consumers'],
      answer: 0,
      why: 'Short polling returns immediately, often empty. Long polling waits for messages and batching cuts calls per message.',
    },
    {
      q: 'Premium exports and free exports share one strict-priority queue. During a sustained spike free exports never finish. Best fix?',
      options: [
        'Raise the free priority to equal premium',
        'Weighted scheduling or separate queues with their own workers',
        'Add a TTL to free exports',
        'Lower prefetch',
      ],
      answer: 1,
      why: 'Strict priority starves lower levels whenever high traffic fills capacity. Weights or separate pools give each lane guaranteed progress.',
    },
  ],
  rapidFire: [
    {
      q: 'Queue vs pub/sub vs log?',
      a: 'Queue: each message to one consumer, deleted on ack. Pub/sub: each subscription gets its own copy. Log (Kafka): messages are kept and each consumer group tracks its own offset, so replay is possible.',
    },
    {
      q: 'Can a queue deliver exactly once?',
      a: 'Not end to end across a network. Brokers offer at-least-once (and some dedup windows); you get effectively-once by making the handler idempotent with a stable message id.',
    },
    {
      q: 'Which metric do you page on?',
      a: 'Age of the oldest message against the SLO (`ApproximateAgeOfOldestMessage`), plus consumers = 0. Depth alone says nothing about lateness.',
    },
    {
      q: 'Why do duplicates happen even with no crashes?',
      a: 'Lease expiry while a slow worker is still running, lost acks on the network, and producer retries after a timeout that actually succeeded.',
    },
    {
      q: 'When is a queue the wrong tool?',
      a: 'When the caller needs the result now (use RPC), many services need every event or replay (use pub/sub or a log), or jobs are scheduled far in the future (use a scheduler).',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the background job system for sending order confirmation emails and SMS for an e-commerce site.',
      level: 'SDE-2',
      clarify: [
        'Volume and peak (sales events), and how fast must the email arrive (SLO)?',
        'Is a duplicate email acceptable? Is a missing one?',
        'Provider rate limits and their idempotency support?',
      ],
      estimate: [
        'From the math above: ~2,300 msg/s at peak, ~660 worker slots, ~460 API calls/s.',
        'A 1-hour provider outage leaves ~8.3M messages (~33 GB), drained in ~2.3 h at peak.',
      ],
      design: [
        'Order service writes the order and an outbox row in one transaction; a relay publishes to an SQS standard queue with retries.',
        'Separate queues for email and SMS (different providers, limits and owners); long polling, batch 10, visibility timeout above p99.9 with heartbeats.',
        'Workers insert `message_id` into a sent table (unique) before calling the provider with the same id as idempotency key, then delete.',
        'Redrive policy with `maxReceiveCount` 5 to a DLQ; autoscale on age with a max replica cap matching provider limits.',
      ],
      failures: [
        'Provider down: circuit breaker pauses consumption instead of burning retries; backlog ages, alerts fire on age.',
        'Lost acks or lease expiry: duplicates absorbed by the sent table.',
      ],
      tradeoffs: [
        'Standard queue over FIFO: order of confirmation emails does not matter, throughput does.',
        'Outbox adds relay lag (~100s of ms) but removes the dual-write gap.',
      ],
      signal: 'Places the ack after the side effect, makes the handler idempotent with a key the provider also honours, and alerts on age rather than depth.',
    },
    {
      prompt:
        'A shared RabbitMQ cluster serves 40 teams. Last month one team’s stuck consumer caused a memory alarm that blocked checkout publishing. Redesign it.',
      level: 'SDE-3',
      clarify: [
        'Which queues are business-critical and what are their rates and latency SLOs?',
        'Are queues classic or quorum, and which have no max-length or TTL today?',
        'Can teams move to a managed queue, or must this stay on-prem?',
      ],
      estimate: [
        'If the largest bulk queue can reach 50M messages x 2 KB = 100 GB, no single node can hold it in memory; it must be bounded or moved.',
        'One queue is roughly one core: any queue needing more than its measured per-queue ceiling must be sharded across several queues.',
      ],
      design: [
        'Split clusters by blast radius: a small critical cluster (checkout, payments) and a bulk cluster; critical producers never share alarms with bulk.',
        'Policies on every queue: quorum type, `max-length` with `reject-publish-dlx`, `delivery-limit`, dead-letter exchange; producers handle nacks with backoff.',
        'Publisher confirms everywhere; per-queue alerts on consumers = 0, age of oldest message and memory per node.',
        'Hot queues sharded via a consistent-hash exchange; quorum leaders rebalanced across nodes.',
      ],
      failures: [
        'Reject-publish pushes the problem to producers: they must buffer in an outbox, not drop.',
        'Quorum queues lose availability when a majority of members is down: spread members across 3 AZs/racks.',
      ],
      tradeoffs: [
        'More clusters cost more and need platform tooling, but isolation removes cross-team outages.',
        'Bounded queues trade silent memory exhaustion for explicit, visible rejection.',
      ],
      diagram: {
        title: 'Blast-radius split',
        alt: 'Checkout and payments publish to a small critical cluster with bounded quorum queues. Bulk producers publish to a separate bulk cluster. A memory alarm in the bulk cluster cannot block checkout.',
        art: `
 checkout, payments --> [critical cluster: 3 nodes]
                           quorum, max-length, DLX
 analytics, audit   --> [bulk cluster: 5 nodes]
                           reject-publish-dlx, TTL
 bulk memory alarm -> only bulk producers blocked
`,
      },
      signal:
        'Reasons about blast radius (cluster-wide memory alarms), makes every queue bounded by policy, and treats backpressure as a contract producers must implement.',
    },
  ],
  sources: [
    { title: 'Amazon SQS visibility timeout', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html' },
    {
      title: 'Amazon SQS short and long polling',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-short-and-long-polling.html',
    },
    {
      title: 'Amazon SQS FIFO queue message ordering (message group ID)',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html',
    },
    {
      title: 'Amazon SQS FIFO exactly-once processing (5-minute dedup)',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html',
    },
    { title: 'RabbitMQ time-to-live and expiration', url: 'https://www.rabbitmq.com/docs/ttl' },
    {
      title: 'Amazon SQS message quotas (size, retention, delay)',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html',
    },
    { title: 'RabbitMQ Direct Reply-To', url: 'https://www.rabbitmq.com/docs/direct-reply-to' },
    { title: 'RabbitMQ consumer acknowledgements and publisher confirms', url: 'https://www.rabbitmq.com/docs/confirms' },
    { title: 'RabbitMQ priority queues', url: 'https://www.rabbitmq.com/docs/priority' },
    { title: 'RabbitMQ queue length limit (overflow behaviour)', url: 'https://www.rabbitmq.com/docs/maxlength' },
    { title: 'RabbitMQ quorum queues', url: 'https://www.rabbitmq.com/docs/quorum-queues' },
    {
      title: 'Azure Service Bus message transfers, locks and settlement',
      url: 'https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement',
    },
    { title: 'Azure Service Bus message sessions (FIFO per SessionId)', url: 'https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions' },
    { title: 'Celery configuration (task_acks_late)', url: 'https://docs.celeryq.dev/en/stable/userguide/configuration.html' },
    { title: 'KIP-932: Queues for Kafka (share groups)', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka' },
  ],
};

export default c;
