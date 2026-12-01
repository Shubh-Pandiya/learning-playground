import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'dlq',
  eli5: {
    analogy: 'The post office’s undeliverable-mail desk',
    story: [
      'A letter carrier who cannot deliver a letter tries again the next day, and maybe the day after. They do not carry the same letter around forever, because that slows down every other delivery on the route.',
      'After a few tries the letter goes to a special desk with a note: "tried 3 times, house empty". A clerk sorts that pile, fixes what can be fixed (a wrong house number) and sends those letters out again. Junk is thrown away with a record.',
      'A dead-letter queue (DLQ) is that desk for software. A message that keeps failing is moved aside after a set number of attempts, with the reason attached, so the rest of the queue keeps flowing. Someone must still work the desk, or the letters expire there.',
    ],
    mapping: [
      { everyday: 'Trying the delivery again tomorrow', technical: 'A **retry**, ideally after a growing wait (**exponential backoff** with jitter).' },
      {
        everyday: '"After 3 tries, stop" rule',
        technical: '**Max attempts**: SQS `maxReceiveCount`, Pub/Sub max delivery attempts, Service Bus `MaxDeliveryCount`.',
      },
      {
        everyday: 'Letter to an address that does not exist',
        technical: 'A **poison message**: it fails the same way every time, so retrying only wastes capacity.',
      },
      { everyday: 'The undeliverable-mail desk', technical: 'The **DLQ**: a separate queue or topic that holds failed messages plus metadata about why.' },
      {
        everyday: 'The note stapled to the letter',
        technical: 'Failure metadata: reason, error text, attempt count, original queue (`x-death`, `DeadLetterReason`, error headers).',
      },
      {
        everyday: 'Clerk re-sending fixed letters',
        technical: '**Redrive / replay**: moving messages back to the source queue after the bug is fixed, at a capped rate.',
      },
    ],
    terms: [
      { term: 'Transient error', means: 'A failure that may succeed later: timeout, 503, throttling, a dependency restarting. Retry it with backoff.' },
      { term: 'Permanent error', means: 'A failure that will repeat: bad schema, missing field, validation error, a code bug. Retrying does not help.' },
      { term: 'Redrive policy', means: 'The rule on a queue that says "after N receives, move the message to this DLQ".' },
      { term: 'Backoff and jitter', means: 'Waiting longer after each failure (backoff) and adding randomness (jitter) so clients do not retry in lockstep.' },
      {
        term: 'Retry topic',
        means: 'On Kafka, a separate topic where failed records wait for a delay before another try, so the main partition keeps moving.',
      },
      { term: 'Parking lot', means: 'A final holding queue that nothing consumes automatically; a human decides what to do with each message.' },
      { term: 'Redrive', means: 'Moving messages from the DLQ back to their source queue (or another queue) so they are processed again.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One failing message, from first try to redrive',
      alt: 'A worker receives a message and fails. The broker increments the receive count and makes the message visible again after a delay. After the count passes the max, the broker moves it to the DLQ with metadata. An alarm fires, an engineer fixes the bug, and a rate-capped redrive moves the message back to the source queue where it now succeeds.',
      art: `
 source queue --1 receive (count=1)--> worker: fails
      ^                                   |
      '---2 visible again after delay ----'
 ... count=2, 3, 4, 5 -> each one fails
 3 count > maxReceiveCount
      broker moves msg --> [ DLQ ] + reason, count
 4 alarm on DLQ inflow/age -> engineer triages
 5 fix deployed
 6 redrive DLQ --(cap 50 msg/s)--> source queue
 7 worker: ok -> delete
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A DLQ is an ordinary queue or topic. What makes it special is the **attempt counter** on each message in the source: a broker-kept receive count (SQS `ApproximateReceiveCount`, Service Bus `DeliveryCount`, Pub/Sub delivery attempt) or, on Kafka, a header the consumer writes itself. The policy compares that counter with the max and moves the message.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Who moves the message:** On SQS, Service Bus, Pub/Sub and RabbitMQ the **broker** moves it. On Kafka there is no broker-side DLQ: the **consumer** catches the error, publishes the record (with error headers) to a retry topic or dead-letter topic, and only then commits the offset. Frameworks such as Spring Kafka `@RetryableTopic` and Kafka Connect `errors.deadletterqueue.topic.name` do this for you.',
      },
      {
        layer: 'Protocol',
        detail:
          '**Metadata:** Good DLQ messages carry: source queue, attempt count, first and last failure time, error class and message, and the consumer version. RabbitMQ adds an `x-death` header (reason is `rejected`, `expired`, `maxlen` or `delivery_limit`); Service Bus sets `DeadLetterReason` such as `MaxDeliveryCountExceeded` or `TTLExpiredException`.',
      },
      {
        layer: 'Disk',
        detail:
          '**Time and retention:** On SQS standard queues a message keeps its **original enqueue time** when moved, so a DLQ with a 4-day retention deletes a message that already spent 1 day retrying after 3 more days. FIFO DLQs reset the timestamp. Retention on the DLQ should be longer than on the source.',
      },
      {
        layer: 'Data structure',
        detail:
          '**Ordering:** Moving a message aside unblocks the messages behind it. In a FIFO group or Kafka partition that means later messages for the same key run **before** the failed one. AWS documents this directly: do not use a DLQ with a FIFO queue when breaking the exact order of operations is not acceptable.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Operations loop:** The DLQ only adds value with tooling around it: alarms on inflow and oldest age, a way to browse and group messages by error, a redrive tool with a rate limit (SQS `StartMessageMoveTask` allows up to 500 msg/s and one active task per queue), and a decision log for messages that are purged.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Retry timing: when to try again',
      intro:
        'Before a message is dead-lettered it is usually retried. How the retries are spaced decides whether a short blip heals itself, or whether thousands of clients hammer a recovering dependency in lockstep.',
      strategies: [
        {
          name: 'Immediate bounded retry in the consumer',
          plain: 'Catch the error and try the same call again right away, a small fixed number of times, before giving the message back.',
          how: [
            'Wrap only the risky call (HTTP, DB) in a loop of 2 or 3 tries.',
            'Retry only on errors known to be transient (timeout, connection reset, 503).',
            'If all tries fail, nack the message (or let the lease expire) so the broker-level policy takes over.',
          ],
          diagram: {
            title: 'Retry inside one delivery',
            alt: 'The worker calls the API, gets a timeout, retries twice with no wait, and on the third failure returns the message to the queue.',
            art: `
 receive msg (count=1)
   call API -> timeout
   call API -> timeout     (same delivery,
   call API -> timeout      no wait)
 nack -> broker counts 1 failed delivery
`,
          },
          pros: ['Fixes one-off network glitches with no extra latency.', 'No broker round trip or extra infrastructure.'],
          cons: [
            'No wait means no help for an overloaded dependency; it adds load at the worst time.',
            'Hidden multiplier: 3 tries per delivery x 5 deliveries = 15 calls per message.',
          ],
          useCases: ['Connection resets and single dropped packets.', 'Idempotent reads from a cache or config service.'],
          avoidWhen: 'The dependency is rate-limiting or down; spacing matters more than speed then.',
        },
        {
          name: 'Fixed-delay retry via redelivery delay',
          plain: 'Give the message back and let the broker hide it for a fixed time (for example 30 s) before the next attempt.',
          how: [
            'On failure, do not delete; the lease or visibility timeout expires and the message reappears.',
            'Or set the delay explicitly: SQS `ChangeMessageVisibility`, Service Bus abandon with a scheduled re-send, Pub/Sub retry policy.',
            'The broker increments the attempt count each time.',
          ],
          diagram: {
            title: 'Same wait every time',
            alt: 'A message fails at time 0 and is retried at 30, 60, 90 and 120 seconds, the same gap every time.',
            art: `
 t=0    try 1  fail
 t=30   try 2  fail
 t=60   try 3  fail
 t=90   try 4  fail
 t=120  try 5  fail -> DLQ
 retry window = 4 x 30 s = 2 min
`,
          },
          pros: ['Simple to reason about and configure.', 'Uses broker features only; no code for timers.'],
          cons: [
            'The retry window is short and fixed, so an outage longer than it dead-letters good messages (lab section 3).',
            'All messages that failed together retry together.',
          ],
          useCases: ['Low-volume queues where outages are rare and short.', 'Lambda-style triggers where the visibility timeout is the only knob.'],
          avoidWhen: 'Failures are caused by dependency outages or throttling that can last longer than the whole retry window.',
        },
        {
          name: 'Exponential backoff with jitter',
          plain: 'Wait longer after each failure (1 s, 2 s, 4 s, 8 s ...) up to a cap, and pick a random point in that wait so clients spread out.',
          how: [
            'Compute `exp = min(cap, base * 2^attempt)`.',
            '**Full jitter**: sleep a random value in `[0, exp]`. **Equal jitter**: `exp/2 + random(0, exp/2)`. **Decorrelated**: `min(cap, random(base, prev * 3))`.',
            'Apply it per message: SQS `ChangeMessageVisibility`, Pub/Sub retry policy (min and max backoff between 0 and 600 s, defaults 10 s and 600 s), or a delay tier.',
            'Stop after max attempts or a total time budget.',
          ],
          diagram: {
            title: 'Backoff spreads the herd',
            alt: 'Without jitter all clients retry at the same instants, 1, 3 and 7 seconds, in big spikes. With full jitter the same retries are spread out across each window.',
            art: `
 no jitter   : |||||       |||||           |||||
               t=1         t=3             t=7
 full jitter : | || |  | | ||  |  |  | | |  || |
               spread across [0, 2^n] each round
 lab peak per 100 ms: 1,000 -> 145 (full jitter)
`,
          },
          pros: [
            'Gives a struggling dependency room to recover.',
            'Jitter removes synchronized spikes; the AWS Architecture Blog measured far less total work than un-jittered backoff.',
          ],
          cons: ['Longer time to recover for each message (lab: last success at ~51 s instead of ~31 s).', 'Needs per-message delay support or a scheduler.'],
          useCases: ['Calling third-party APIs that return 429 or 503.', 'Any fleet of clients that can fail at the same moment (deploys, outages).'],
          avoidWhen: 'The caller is a user waiting on the response; fail fast and let them retry, or the error is permanent.',
        },
        {
          name: 'Delayed retry through a TTL dead-letter cycle (RabbitMQ)',
          plain: 'Send the failed message to a "wait" queue that has a TTL and no consumers; when it expires, it is dead-lettered back to the work queue.',
          how: [
            'Declare `work` with a dead-letter exchange pointing at `wait-30s`.',
            'Declare `wait-30s` with `x-message-ttl=30000` and a dead-letter exchange pointing back at `work`.',
            'The consumer rejects with `requeue=false`; RabbitMQ moves the message to `wait-30s`, then back after 30 s.',
            'Several wait queues (30 s, 5 min, 1 h) give stepped backoff; check `x-death` counts to stop.',
          ],
          diagram: {
            title: 'Wait queue loop',
            alt: 'A rejected message goes from the work queue to a wait queue with a 30 second TTL and no consumers. When the TTL expires it is dead-lettered back to the work queue.',
            art: `
 [work] --reject(requeue=false)--> DLX --> [wait-30s]
   ^                                       ttl=30s
   |                                     no consumers
   '------ DLX on expiry (x-death +1) -----'
 x-death count >= 5 -> route to [parking-lot]
`,
          },
          pros: ['Works on any RabbitMQ version with no plugins.', 'Delays are visible as real queues you can inspect.'],
          cons: [
            'Each cycle rewrites the message; RabbitMQ docs note at-most-once dead-lettering can lose messages if the target is unavailable.',
            'Queue TTL is per queue, so each delay step needs its own queue.',
          ],
          useCases: ['RabbitMQ classic queues needing stepped backoff.', 'Teams that want delays without a scheduler service.'],
          avoidWhen: 'You run recent quorum queues: their native delayed retry is recommended by the RabbitMQ docs and does not rewrite the message.',
        },
      ],
    },
    {
      name: 'Giving up: what sends a message to the DLQ',
      intro:
        'A DLQ needs a trigger. The simplest is "too many attempts". Better systems also look at what kind of error it was, how old the message is, and whether the dependency is down for everyone.',
      strategies: [
        {
          name: 'Max receive count / max delivery attempts',
          plain: 'The broker counts deliveries and moves the message to the DLQ once the count passes a limit you set.',
          how: [
            'SQS: redrive policy with `deadLetterTargetArn` and `maxReceiveCount` (1 to 1,000).',
            'Pub/Sub: dead-letter topic with max delivery attempts between 5 and 100 (approximate, best effort).',
            'Service Bus: `MaxDeliveryCount` (default 10); RabbitMQ quorum queues: `delivery-limit` policy.',
            'Pick the limit from the retry window you need, not a habit: attempts x spacing must cover a typical blip.',
          ],
          diagram: {
            title: 'Counter on every message',
            alt: 'The broker increments a receive count on each delivery. At count 1 to 5 the message goes back to the queue. When the count exceeds 5, the broker moves it to the DLQ.',
            art: `
 deliver -> count=1 fail -> back to queue
 deliver -> count=2 fail -> back to queue
   ...
 deliver -> count=5 fail
 count > maxReceiveCount(5) -> broker moves to DLQ
`,
          },
          pros: [
            'Zero code: the broker does the counting and moving.',
            'Caps the cost of every poison message (lab: 6,000 wasted attempts per hour drop to 250).',
          ],
          cons: [
            'Counts every receive, including timeouts and crashes that were not the message’s fault.',
            'Treats permanent and transient errors the same way.',
          ],
          useCases: ['Default safety net on every production queue.', 'Lambda or serverless triggers where code-level control is limited.'],
          avoidWhen: 'Processing time is close to the visibility timeout or lock duration; healthy slow messages will be counted as failures.',
        },
        {
          name: 'Error classification (poison fast path)',
          plain: 'Look at the error: if it can never succeed, dead-letter it now; if it might succeed later, retry with backoff.',
          how: [
            'Map exceptions to classes: **permanent** (schema, validation, 4xx except 429), **transient** (timeout, 429, 5xx), **unknown**.',
            'Permanent: send to the DLQ explicitly with the error (Service Bus `DeadLetterMessageAsync`, Kafka publish to DLT, RabbitMQ reject to DLX).',
            'Transient: retry with backoff. Unknown: fall back to the max attempts policy.',
            'Record the class in metadata so dashboards group DLQ content by cause.',
          ],
          diagram: {
            title: 'Classify, then route',
            alt: 'A failed message goes to an error classifier. Permanent errors go straight to the DLQ. Transient errors go to backoff and retry. Unknown errors are retried up to the max attempts, then dead-lettered.',
            art: `
                   +--> permanent --> [DLQ] now
 fail -> classify -+--> transient --> backoff, retry
                   '--> unknown   --> retry <= max
                                        '--> [DLQ]
`,
          },
          pros: ['Poison messages stop costing capacity after one attempt.', 'Transient errors get more patience without letting poison loop.'],
          cons: ['Wrong classification can dead-letter good messages or loop on bad ones.', 'Needs discipline across every client library and error type.'],
          useCases: ['Payment, order and webhook handlers with known error codes.', 'Consumers of third-party events with frequent schema surprises.'],
          avoidWhen: 'You cannot tell error types apart reliably (opaque legacy dependencies); rely on max attempts and alerts instead.',
        },
        {
          name: 'Time budget and expiry to DLQ',
          plain: 'Give up based on age, not count: a message older than its useful life is moved aside (or dropped) instead of retried.',
          how: [
            'Set a message TTL and enable dead-lettering on expiry (Service Bus moves expired messages with reason `TTLExpiredException`; RabbitMQ reason `expired`).',
            'Or check `sent_at` in the consumer and dead-letter when `now - sent_at` exceeds the budget.',
            'AWS Lambda async invocations default to retrying throttles and system errors for up to 6 hours, with configurable max event age and an on-failure destination.',
          ],
          diagram: {
            title: 'Age beats count',
            alt: 'A message is retried at increasing intervals. Once its age passes the budget of 1 hour, it is moved to the DLQ even though the attempt limit is not reached.',
            art: `
 sent 09:00
 try 09:00 fail | 09:01 fail | 09:05 fail | 09:20 fail
 10:00 age > budget (1 h) -> DLQ (reason=expired)
 attempts used: 4 of 10, but the result is useless now
`,
          },
          pros: [
            'Matches the business meaning: a one-time password or a price quote has a shelf life.',
            'Bounds total retry time regardless of backoff settings.',
          ],
          cons: [
            'Clock skew between producer and consumer affects the age check.',
            'A long outage expires every message at once (pair with a circuit breaker).',
          ],
          useCases: ['OTPs, notifications, quotes and other time-bound messages.', 'Serverless async invocations with destinations.'],
          avoidWhen: 'The message is a durable business fact (an order, a payment) that must be processed however late.',
        },
        {
          name: 'Circuit breaker pause instead of dead-lettering',
          plain: 'When a dependency is failing for everyone, stop pulling messages so they wait safely in the source queue instead of using up their attempts.',
          how: [
            'Track the error rate per dependency in the consumer.',
            'When it passes a threshold, open the breaker: stop receiving (pause the poller, scale consumers to 0, disable the event source mapping).',
            'Probe with a few messages after a cool-down; close the breaker and ramp up on success.',
            'Messages keep their attempt counts and sit in the source queue, whose retention must cover the outage.',
          ],
          diagram: {
            title: 'Pause the consumer',
            alt: 'While the dependency is healthy, messages flow to the worker. When the error rate spikes, the breaker opens and the worker stops receiving. Messages wait in the queue until a probe succeeds.',
            art: `
 [queue] --> worker --> payments API   (closed: flowing)
 errors 60% -> breaker OPEN -> stop receiving
 [queue: growing, attempts unchanged]
 after 30 s: probe 1 msg -> ok? -> CLOSED, ramp up
 lab: 15 min outage -> 0 good msgs dead-lettered
`,
          },
          pros: ['No mass dead-lettering and no large redrive afterwards.', 'Removes load from the failing dependency instantly.'],
          cons: [
            'Backlog age grows for every message, including ones that would have worked.',
            'Needs shared breaker state when many consumers share a dependency.',
          ],
          useCases: ['Consumers depending on one payment, email or partner API.', 'Any queue where outages are more common than poison messages.'],
          avoidWhen: 'Failures are per message (bad data), not per dependency; the breaker would pause healthy traffic for a data problem.',
        },
      ],
    },
    {
      name: 'Where failed messages go: DLQ topologies',
      intro:
        'Once a message gives up, it needs a home. Brokers offer a built-in side queue, logs need retry topics, and some teams add a final manual parking lot or an archive in object storage.',
      strategies: [
        {
          name: 'Broker-native DLQ (redrive policy)',
          plain: 'Point the source queue at a second queue; the broker moves exhausted messages there for you.',
          how: [
            'SQS: create the DLQ (same type: a FIFO source needs a FIFO DLQ) and set the redrive policy on the source; a redrive allow policy limits which sources may use it.',
            'Service Bus: every queue and subscription has a built-in `$DeadLetterQueue` sub-queue.',
            'Pub/Sub: attach a dead-letter topic and grant the Pub/Sub service account publish and subscribe rights.',
            'RabbitMQ: set `dead-letter-exchange` (and optionally `dead-letter-routing-key`) by policy; quorum queues support at-least-once dead-lettering.',
          ],
          diagram: {
            title: 'One source, one DLQ',
            alt: 'An orders queue has a redrive policy that points at an orders DLQ. The broker moves messages after five failed receives. The DLQ has a longer retention and its own alarm.',
            art: `
 [orders]  redrive: maxReceiveCount=5
     |  retention 4 d
     '--(broker moves)--> [orders-dlq]
                           retention 14 d
                           alarm: inflow > 0
`,
          },
          pros: ['No consumer code needed to move messages.', 'Built-in metrics and console tools (browse, redrive).'],
          cons: [
            'Broker decides only by count or expiry; it knows nothing about error types.',
            'Each broker has its own wiring rules (IAM for Pub/Sub, matching types on SQS) that fail silently when wrong.',
          ],
          useCases: ['Every SQS, Service Bus, Pub/Sub and RabbitMQ production queue.', 'Teams who want the safety net without writing code.'],
          avoidWhen: 'You are on Kafka or another log: there is no broker-side DLQ, so the consumer must do it.',
        },
        {
          name: 'Retry topics with delay tiers, then a dead-letter topic (Kafka)',
          plain: 'Move a failed record off the main partition into a "retry in 1 minute" topic, then a "retry in 10 minutes" topic, then a dead-letter topic.',
          how: [
            'Consumer fails on a record: publish it to `orders-retry-0` with headers (attempt, error, original offset), then commit the main offset.',
            'A retry consumer reads `orders-retry-0`, **pauses** the partition until the head record is due, then processes it.',
            'Failure again: publish to `orders-retry-1` (longer delay), and finally to `orders-dlt`.',
            'Spring Kafka `@RetryableTopic` (2.7+) creates the topics and listeners; it does not support batch listeners.',
          ],
          diagram: {
            title: 'Non-blocking retries',
            alt: 'The main consumer reads the orders topic. A failed record is published to retry topic 0 with a 1 minute delay, then retry topic 1 with a 10 minute delay, then the dead-letter topic. The main partition keeps flowing.',
            art: `
 [orders] --> main consumer --ok--> done
                  | fail: publish, then commit
                  v
 [orders-retry-0] (1 min) --> retry consumer
                  | fail
                  v
 [orders-retry-1] (10 min) --> retry consumer
                  | fail
                  v
 [orders-dlt] --> alert, triage, replay
`,
          },
          pros: [
            'The main partition never stalls on one record (lab: drain 10 s instead of 160 s).',
            'Each tier is a normal topic: replicated, monitored, replayable.',
          ],
          cons: [
            'Per-key order breaks: later records for the key run first (lab: 17 records).',
            'More topics, consumers and offsets to operate; a failed publish to the retry topic must stop the commit.',
          ],
          useCases: ['Kafka consumers calling flaky external services.', 'Event pipelines where throughput matters more than per-key order.'],
          avoidWhen: 'Events for the same key must be applied in order (account balance changes); use blocking retries or park the key.',
        },
        {
          name: 'Park the key (ordered dead-lettering)',
          plain: 'When one message for a key fails, hold back every later message for that key too, so the key stays in order while other keys keep flowing.',
          how: [
            'On failure, write the message to a parked store (table or topic) and record the key as parked.',
            'For each new message, check: if its key is parked, append it to the parked list instead of processing.',
            'After the fix, replay the parked list for that key in original order, then unpark.',
          ],
          diagram: {
            title: 'One key waits, others flow',
            alt: 'Messages for keys A, B and C arrive. A message for key B fails, so key B is parked and its later messages are held in order. Keys A and C keep being processed.',
            art: `
 in : A1 B1 C1 B2 A2 B3 C2
 B1 fails -> parked keys = {B}
 run: A1 C1 A2 C2           (flowing)
 park: B1 B2 B3             (held, in order)
 fix -> replay B1, B2, B3 -> unpark B
`,
          },
          pros: ['Keeps per-key order without stopping the whole partition or queue.', 'Blast radius is one entity, not every customer.'],
          cons: ['Custom code plus a lookup on every message.', 'A parked key gets no updates until someone acts, so it needs alerts and an owner.'],
          useCases: ['Account ledgers, inventory and state machines keyed by entity.', 'CDC consumers applying changes per primary key.'],
          avoidWhen: 'Messages are independent; plain dead-lettering is far simpler.',
        },
        {
          name: 'Parking lot queue (manual-only)',
          plain: 'A last queue after all automatic retries, which nothing reads automatically; a person inspects and decides.',
          how: [
            'Automatic tiers: work queue, then retry or DLQ with automated redrive (for example nightly for known transient classes).',
            'Messages that fail again after redrive go to the **parking lot**.',
            'Parking lot has long retention, restricted access and a runbook: fix, replay, or discard with a record.',
          ],
          diagram: {
            title: 'Automatic tiers, then a human',
            alt: 'Messages flow from the work queue to a retry queue, then to a DLQ that is redriven automatically. Messages that fail after redrive land in a parking lot that only humans process.',
            art: `
 [work] -> [retry] -> [dlq] --auto redrive--> [work]
                        |
             fails again after redrive
                        v
                 [parking-lot]  no consumers
                 human: fix / replay / discard
`,
          },
          pros: [
            'Separates "probably transient, retry later" from "needs a person".',
            'Stops automatic redrive from looping the same broken messages forever.',
          ],
          cons: ['Another queue to own, alert on and clean.', 'Humans are slow: messages can wait days.'],
          useCases: ['RabbitMQ setups with TTL retry loops (route by `x-death` count).', 'Platforms with automated nightly redrive of the DLQ.'],
          avoidWhen: 'You have no automated redrive; then the DLQ already is the parking lot.',
        },
        {
          name: 'Archive to object storage',
          plain: 'Write failed or expired messages to cheap storage (S3, GCS) instead of a queue, and process them later in bulk.',
          how: [
            'When a message exhausts its retry budget, write it with metadata to an object store under `source/date/error-class/`.',
            'Keep the queue or in-memory state small; the archive holds the long tail.',
            'Replay with a batch job that reads the archive and republishes at a controlled rate.',
          ],
          diagram: {
            title: 'Archive after the retry budget',
            alt: 'A delivery service retries failed messages with backoff for up to 4 hours. Messages that expire move to an archiving state and are written to S3. A batch job can replay them later.',
            art: `
 job -> deliver -> 200 -> succeeded
             |  -> 400 -> discarded (permanent)
             '-> 5xx/timeout -> awaiting retry
                    (exp backoff, up to 4 h)
 expired -> archiving -> S3 -> archived
 later: batch replay from S3 at a capped rate
`,
          },
          pros: ['Cheap, near-unlimited retention, no queue limits.', 'Easy to query with batch tools (Athena, Spark) to group failures.'],
          cons: [
            'Not a queue: no per-message ack, so replay jobs must track progress.',
            'Payloads may hold personal data, so access and deletion rules apply.',
          ],
          useCases: [
            'High-volume delivery systems (webhooks, partner APIs) with a long failure tail.',
            'Keeping failed messages beyond broker retention limits (SQS max 14 days).',
          ],
          avoidWhen: 'Failed messages need quick, per-message human handling; a DLQ with a console is faster to work with.',
        },
        {
          name: 'Connector and function failure destinations',
          plain: 'Use the dead-letter option built into a framework (Kafka Connect, AWS Lambda) instead of writing the retry and routing code yourself.',
          how: [
            'Kafka Connect sink: `errors.tolerance=all`, `errors.deadletterqueue.topic.name=dlq-orders`, and `errors.deadletterqueue.context.headers.enable=true` to keep error context.',
            'AWS Lambda async: configure retry attempts, max event age and an on-failure destination (SQS, SNS, another function).',
            'For Lambda with an SQS event source, the source queue’s visibility timeout and redrive policy decide retries and the DLQ.',
          ],
          diagram: {
            title: 'Framework does the routing',
            alt: 'A Kafka Connect sink reads a topic. Records that fail conversion go to a dead-letter topic with error headers instead of stopping the connector.',
            art: `
 [orders topic] --> Connect sink --> database
                      | convert/transform fails
                      v
 [dlq-orders] + headers (error class, stack)
 errors.tolerance=all keeps the task running
`,
          },
          pros: ['Little or no code; behaviour is configuration.', 'Error context headers make triage easier.'],
          cons: [
            '`errors.tolerance=all` without a DLQ topic silently skips bad records.',
            'Coverage varies: Connect’s DLQ handles conversion and transform errors, not every sink failure.',
          ],
          useCases: ['Kafka Connect pipelines into databases or search.', 'Serverless event handlers.'],
          avoidWhen: 'You need custom classification or ordered parking; then own the logic in the consumer.',
        },
      ],
    },
    {
      name: 'Getting messages back: triage, redrive and replay',
      intro:
        'A DLQ is a to-do list. Messages leave it in one of three ways: moved back after a fix, transformed and replayed, or discarded with a record. All three should be deliberate and rate-limited.',
      strategies: [
        {
          name: 'Triage by error fingerprint',
          plain: 'Group DLQ messages by the kind of error so one bug shows up as one item, not 50,000.',
          how: [
            'Normalize the error into a fingerprint: exception type + top stack frame + error code, with ids and numbers stripped.',
            'Count messages per fingerprint, source and consumer version; show first and last seen.',
            'Assign each fingerprint an owner and a decision: fix and redrive, transform, or discard.',
          ],
          diagram: {
            title: 'Group, then decide',
            alt: 'A DLQ with 52,000 messages is grouped into three error fingerprints. Each group gets an action: redrive after fix, discard, or transform and replay.',
            art: `
 [dlq: 52,000 msgs] -> group by fingerprint
   48,900 NullPointer@PriceMapper:88 -> fix, redrive
    3,050 SchemaV1Unsupported        -> transform
       50 TestTenantJunk             -> discard+log
`,
          },
          pros: ['Turns a scary depth number into a short, actionable list.', 'Shows whether a new deploy introduced a new failure class.'],
          cons: [
            'Needs a tool that reads the DLQ without consuming it (peek, copy to a store).',
            'Bad fingerprints merge unrelated errors or split one error into many.',
          ],
          useCases: ['Any DLQ with more than a handful of messages.', 'On-call dashboards for shared platforms.'],
          avoidWhen: 'The DLQ only ever holds a few messages a week; read them one by one.',
        },
        {
          name: 'Redrive to source at a capped rate',
          plain: 'After the fix is live, move the messages back to the original queue slowly enough that live traffic is not hurt.',
          how: [
            'Deploy the fix; redrive a small sample first and check outcomes.',
            'SQS: `StartMessageMoveTask` with `MaxNumberOfMessagesPerSecond` (max 500); only one active task per queue; can target the original source or another queue.',
            'Choose the rate from spare capacity: `capacity - live rate`, minus a margin.',
            'Watch source age and dependency latency; cancel the task if errors come back.',
          ],
          diagram: {
            title: 'Fill only the spare capacity',
            alt: 'Workers handle 2,500 messages per second and live traffic is 2,000. A redrive at 500 per second fits in the spare capacity, while a redrive at 1,500 per second builds a live backlog.',
            art: `
 capacity 2,500/s  ##########################
 live     2,000/s  #####################
 redrive    500/s                       #####  fits
 redrive  1,500/s            backlog +1,000/s  !!!
 lab: 1,500/s for 133 s -> 133,333 live msgs late
`,
          },
          pros: ['Uses broker tooling; the messages keep their payload and attributes.', 'A low cap keeps the replay invisible to users.'],
          cons: [
            'Slow at low caps (200,000 at 100/s takes 33 min).',
            'Replays everything, including stale or already-handled messages, unless you filter first.',
          ],
          useCases: ['After a bug fix for a single error class.', 'After a dependency outage that dead-lettered valid messages.'],
          avoidWhen: 'The fix is not deployed yet, or messages need filtering or transformation first; they will just bounce back.',
        },
        {
          name: 'Selective replay with filter and transform',
          plain: 'Read the DLQ with a small replay tool that drops stale messages, fixes old formats, and republishes the rest.',
          how: [
            'Read (or copy) the DLQ messages, never deleting until the republish succeeds.',
            'Drop messages past their usefulness (an OTP from yesterday) and record the decision.',
            'Transform: upgrade schema versions, fill a missing field from the source of truth.',
            'Republish with the original message id so idempotent handlers can drop duplicates; rate-limit like a redrive.',
          ],
          diagram: {
            title: 'Replay with rules',
            alt: 'A replay tool reads the DLQ, drops messages older than 24 hours, upgrades old schema versions, and republishes the rest to the source queue with the original message ids.',
            art: `
 [dlq] --> replayer
             age > 24 h?   -> drop + audit log
             schema v1?    -> upgrade to v2
             else          -> keep
         --> republish (same msg id, cap 200/s)
 lab: 200,000 -> 133,278 dropped, 66,722 replayed
`,
          },
          pros: ['Avoids harmful replays (late notifications, double actions).', 'Fixes data problems that a code fix alone cannot.'],
          cons: ['Custom tool to build, test and secure.', 'Transforms are code too and can introduce new bugs.'],
          useCases: ['Schema migrations that stranded old events.', 'Time-sensitive messages where some are no longer useful.'],
          avoidWhen: 'All messages are still valid and the fix is purely in the consumer; a plain redrive is simpler.',
        },
        {
          name: 'Discard with an audit record',
          plain: 'Some messages should never be processed. Delete them on purpose, and write down what was deleted and why.',
          how: [
            'Confirm the class is junk: test tenants, deprecated event versions, duplicates already handled.',
            'Export ids (and payloads if policy allows) to an audit store with the reason and approver.',
            'Purge or delete just those messages; fix the producer so they stop arriving.',
          ],
          diagram: {
            title: 'Delete deliberately',
            alt: 'Junk messages in the DLQ are exported to an audit log with a reason and approver, then deleted. The producer is fixed so no more arrive.',
            art: `
 [dlq] -- class=TestTenantJunk --> export ids
                                  + reason + who
                                  -> audit store
       -- delete those messages
 producer fixed -> DLQ baseline back to 0
`,
          },
          pros: ['Keeps the DLQ at a zero baseline so new problems stand out.', 'Leaves a trail for audits and post-incident reviews.'],
          cons: ['Risk of deleting real work if the class is wrong.', 'Needs access control: purging is a destructive action.'],
          useCases: ['Known junk that the producer cannot stop immediately.', 'Messages for deleted accounts or cancelled orders.'],
          avoidWhen: 'You are not sure the messages are junk; park them and ask the owner first.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Synchronized retries without jitter',
      plain:
        'Every client that failed together backs off by the same amounts, so they all retry at the same instants and knock the recovering service over again.',
      symptom: 'The dependency recovers, then falls over in regular spikes at 1 s, 2 s, 4 s ... after each incident; error graphs look like a comb.',
      detect:
        'Request rate on the dependency shows periodic spikes aligned with backoff steps; client retry logs show identical delays; lab: 1,000 calls in one 100 ms slot.',
      prevent:
        'Full or decorrelated jitter on every retry path, a cap on the backoff, and a retry budget per client (for example retries at most 10% of calls).',
      fix: 'Ship jitter in the shared client library; temporarily lower consumer concurrency and let the dependency warm up before ramping.',
      diagram: {
        title: 'The comb',
        alt: 'Requests to the dependency arrive in tall spikes at 1, 3, 7 and 15 seconds because every client uses the same backoff, instead of a smooth spread.',
        art: `
 calls/100ms
 1000 |  #     #       #               #
      |  #     #       #               #
    0 +--#-----#-------#---------------#---> t
         1     3       7              15  (s)
 every client retried at the same instants
`,
      },
    },
    {
      name: 'Layered retries multiply load',
      plain: 'The HTTP client retries, the handler retries, and the queue redelivers, so one failing message causes many times more calls than anyone planned.',
      symptom: 'During a partial outage the dependency gets 10x to 50x its normal traffic, mostly from your own retries, and cannot recover.',
      detect:
        'Compare calls per message during incidents (calls to dependency divided by messages received); trace one message and count attempts at each layer.',
      prevent: 'Retry at one layer only (usually the queue); set client retries to 0 or 1 inside consumers; document the effective max (tries x deliveries).',
      fix: 'Open a circuit breaker to cut the load now, then remove the inner retry loops and redeploy.',
      diagram: {
        title: '3 x 3 x 5',
        alt: 'An SDK retries 3 times, the handler loops 3 times, and the queue redelivers 5 times, so a single message can make 45 calls to the dependency.',
        art: `
 queue deliveries  x5
   handler loop    x3
     SDK retries   x3
 = up to 45 calls to the dependency per message
`,
      },
    },
    {
      name: 'Slow but healthy messages dead-lettered by receive count',
      plain:
        'The receive counter goes up every time a lease or lock runs out, even if the worker was still busy and would have succeeded, so valid messages land in the DLQ.',
      symptom: 'The DLQ fills with messages that process fine when redriven; DLQ inflow rises with load or with large payloads, not with errors.',
      detect:
        'DLQ messages with no error recorded in logs; handler duration p99 close to the visibility timeout or lock duration; Service Bus messages received but never settled.',
      prevent:
        'Visibility timeout or lock above p99.9 processing time with heartbeats or lock renewal; settle each Service Bus message before closing the receiver; maxReceiveCount large enough for crash retries.',
      fix: 'Raise timeouts, add lease extension, redrive the affected messages at a capped rate.',
    },
    {
      name: 'Swallowed exceptions ack poison messages',
      plain: 'To stop a retry loop someone added `catch (e) { log(e) }` and acked, so failing messages are deleted and never reach the DLQ.',
      symptom: 'DLQ is always empty while customers report missing results; logs show the same error thousands of times.',
      detect:
        'Error log rate per consumer compared with DLQ inflow (errors > 0, DLQ = 0 is suspicious); reconciliation of input vs output counts; code review rule for broad catch blocks.',
      prevent:
        'A shared consumer wrapper that maps exceptions to retry, dead-letter or fail, and never acks on an unhandled error; tests that a poison message lands in the DLQ.',
      fix: 'Replace the catch-all with explicit dead-lettering; rebuild lost work from the source of truth or producer logs.',
    },
    {
      name: 'Blocking delay in a Kafka retry consumer triggers rebalances',
      plain:
        'A retry consumer sleeps until the record is due, which takes longer than the allowed gap between polls, so the group keeps kicking it out and reassigning partitions.',
      symptom: 'Retry-topic lag grows, logs show repeated rebalances and "consumer left group", and the same records are retried again and again.',
      detect: 'Rebalance rate and time since last poll on retry consumer groups; delays configured longer than `max.poll.interval.ms`.',
      prevent: 'Pause the partition and keep polling until the head record is due (what Spring’s non-blocking retries do) instead of sleeping in the handler.',
      fix: 'Replace sleeps with pause and resume, or shorten the tier delay; reset the retry group once stable.',
    },
    {
      name: 'Redrive before the fix bounces messages back',
      plain: 'The DLQ is redriven while the bug is still live, so every message fails again, uses up its attempts and returns to the DLQ.',
      symptom: 'DLQ depth drops to zero and returns to the same number minutes later; dependency or logs show a burst of the same error.',
      detect: 'DLQ inflow spike right after a move task; the same message ids appear in the DLQ twice; redrive started before the fix deployment time.',
      prevent:
        'Runbook: deploy fix, replay a small sample, check outcomes, then redrive at a cap; tooling that refuses redrive while the fingerprint’s error rate is non-zero.',
      fix: 'Cancel the move task, deploy and verify the fix, then redrive again.',
    },
    {
      name: 'Stale replay causes harmful side effects',
      plain: 'Messages replayed days later still act as if they were new: expired codes are sent, cancelled orders ship, or charges run twice.',
      symptom: 'Customers get yesterday’s one-time codes, or support sees duplicate charges right after a redrive.',
      detect: 'Age at processing time on replayed messages; duplicate business keys in the ledger after a replay; complaints correlated with redrive windows.',
      prevent: 'Idempotent handlers keyed by the original message id; a staleness rule per message type; replay through a filter step, not a blind redrive.',
      fix: 'Refund or reverse duplicates from the ledger, add the staleness filter, and replay the remainder selectively.',
    },
  ],
  matrix: {
    caption: 'Retry and dead-letter strategies compared (relative, for typical message consumers).',
    rows: [
      { strategy: 'Immediate retry', latency: 'Lowest', consistency: 'Order kept', complexity: 'Low', cost: 'Extra calls on outage', bestFor: 'Network blips' },
      {
        strategy: 'Fixed delay',
        latency: 'Delay x attempts',
        consistency: 'Order lost on retry',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Rare, short failures',
      },
      {
        strategy: 'Backoff + jitter',
        latency: 'Grows per attempt',
        consistency: 'Order lost on retry',
        complexity: 'Medium',
        cost: 'Needs per-msg delay',
        bestFor: 'Throttling, partner APIs',
      },
      {
        strategy: 'TTL retry cycle',
        latency: 'Stepped delays',
        consistency: 'Message rewritten',
        complexity: 'Medium',
        cost: 'Queue per delay',
        bestFor: 'RabbitMQ classic queues',
      },
      {
        strategy: 'Max attempts',
        latency: 'N x lease',
        consistency: 'Unblocks FIFO group',
        complexity: 'Low',
        cost: 'Near zero',
        bestFor: 'Safety net everywhere',
      },
      {
        strategy: 'Classification',
        latency: 'Poison in 1 attempt',
        consistency: 'Per error class',
        complexity: 'Medium',
        cost: 'Code discipline',
        bestFor: 'Known error codes',
      },
      { strategy: 'Time budget', latency: 'Bounded by age', consistency: 'Drops late work', complexity: 'Low', cost: 'Low', bestFor: 'Time-bound messages' },
      {
        strategy: 'Circuit breaker',
        latency: 'All wait during outage',
        consistency: 'Order kept',
        complexity: 'Medium',
        cost: 'Shared breaker state',
        bestFor: 'Single dependency outages',
      },
      {
        strategy: 'Broker DLQ',
        latency: 'Broker-managed',
        consistency: 'Unblocks the rest',
        complexity: 'Low',
        cost: 'One more queue',
        bestFor: 'SQS, Service Bus, Pub/Sub',
      },
      {
        strategy: 'Retry topics + DLT',
        latency: 'Tier delays',
        consistency: 'Per-key order lost',
        complexity: 'High',
        cost: 'Topics + consumers',
        bestFor: 'Kafka consumers',
      },
      {
        strategy: 'Park the key',
        latency: 'Key waits for a fix',
        consistency: 'Per-key order kept',
        complexity: 'High',
        cost: 'Lookup per message',
        bestFor: 'Ledgers, state machines',
      },
      {
        strategy: 'Archive to S3',
        latency: 'Batch replay',
        consistency: 'No per-msg ack',
        complexity: 'Medium',
        cost: 'Cheapest storage',
        bestFor: 'Long failure tails',
      },
      {
        strategy: 'Capped redrive',
        latency: 'Minutes to hours',
        consistency: 'Replays all',
        complexity: 'Low',
        cost: 'Spare capacity',
        bestFor: 'After a consumer fix',
      },
      {
        strategy: 'Selective replay',
        latency: 'Tool run time',
        consistency: 'Filtered, transformed',
        complexity: 'High',
        cost: 'Custom tool',
        bestFor: 'Stale or old-schema msgs',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A DLQ is just another queue or topic, so its consistency comes from the broker behind it (see the queue and stream curricula). The DLQ-specific trade-off is **progress vs order**: moving a message aside lets everything behind it continue, which breaks per-key order, while blocking keeps order and stops progress. A second trade-off is **dead-letter vs pause** during outages: dead-lettering keeps the queue draining but creates redrive work; pausing keeps messages in place but lets age grow.',
  },
  tools: [
    {
      name: 'Amazon SQS dead-letter queues',
      type: 'Managed cloud',
      pickWhen: 'You are on SQS: redrive policy, redrive allow policy, console browsing and `StartMessageMoveTask` give a full loop with no code.',
      avoidWhen: 'You need error-aware routing or ordered parking; the redrive policy only counts receives.',
    },
    {
      name: 'RabbitMQ dead letter exchanges',
      type: 'Open source',
      pickWhen:
        'You need routing of dead letters by reason via an exchange, `x-death` history, and on quorum queues at-least-once dead-lettering and delivery limits.',
      avoidWhen: 'You want built-in browse and redrive tooling; you will need shovels or a custom replayer.',
    },
    {
      name: 'Google Cloud Pub/Sub dead-letter topics',
      type: 'Managed cloud',
      pickWhen: 'You use Pub/Sub subscriptions and want per-subscription max attempts (5 to 100) plus exponential backoff retry policy.',
      avoidWhen: 'You need an exact attempt count; Pub/Sub documents forwarding as best effort and approximate.',
    },
    {
      name: 'Azure Service Bus dead-letter queue',
      type: 'Managed cloud',
      pickWhen:
        'You want a built-in DLQ per queue and subscription with reason codes (`MaxDeliveryCountExceeded`, `TTLExpiredException`) and explicit dead-lettering from code.',
      avoidWhen: 'You cannot disable it: max delivery count dead-lettering always applies, so very long retry plans need a high count.',
    },
    {
      name: 'Spring for Apache Kafka non-blocking retries',
      type: 'Library',
      pickWhen: 'You run Spring Boot Kafka consumers and want retry topics, backoff and a DLT from an annotation (`@RetryableTopic`).',
      avoidWhen: 'You use batch listeners (not supported) or need per-key order.',
    },
    {
      name: 'Kafka Connect error handling',
      type: 'Open source',
      pickWhen: 'Your pipeline is a Connect sink: configure `errors.tolerance` and a dead-letter topic with context headers.',
      avoidWhen: 'You set `errors.tolerance=all` without a DLQ topic; bad records are then skipped silently.',
    },
    {
      name: 'AWS Lambda destinations and retries',
      type: 'Managed cloud',
      pickWhen: 'Async Lambda handlers: configure retry attempts, max event age and an on-failure destination.',
      avoidWhen: 'The trigger is an SQS event source; then the queue’s own redrive policy controls retries and the DLQ.',
    },
  ],
  companies: [
    {
      company: 'Segment (Twilio)',
      what: 'Built **Centrifuge** to deliver events to third-party APIs. A 200 marks a job succeeded, a 400 marks it discarded (permanent), and timeouts or 5xx move it to awaiting retry with exponential backoff; jobs expire after **4 hours** and are archived to **S3**. Segment explains it rejected per-tier dead-letter queues because copying failed messages between topics costs too much storage and network at its scale, and that retries recover roughly 1.5% of data.',
      source: { title: 'Centrifuge: a reliable system for delivering billions of events per day', url: 'https://segment.com/blog/introducing-centrifuge/' },
    },
    {
      company: 'Stripe',
      what: 'Stripe retries webhook event deliveries for **up to three days with exponential backoff** in live mode (three times over a few hours in sandboxes). Failed events can be resent manually from the Dashboard for up to 15 days or with the Stripe CLI for up to 30 days, and Stripe says it does not promise delivery in order, so receivers must be idempotent and order-tolerant.',
      source: { title: 'Stripe docs: receive events in your webhook endpoint', url: 'https://docs.stripe.com/webhooks' },
    },
  ],
  lab: {
    title: 'Retries, backoff and dead-lettering, measured',
    goal: 'See with numbers what a max-attempts limit saves, how jitter flattens retry spikes, which retry policy dead-letters good messages during an outage, what retry topics do to a Kafka partition and to per-key order, and how redrive rate affects live traffic. Simplified simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'dlq_lab.py',
      code: `import random

# Simplified simulations with made-up numbers. Not a benchmark.


def section1():
    print("1) Poison messages: unbounded retries vs maxReceiveCount")
    rng = random.Random(1)
    n = 10000
    poison = set(rng.sample(range(n), 50))
    hours = 1.0
    retry_every = 30.0
    for limit in (None, 10, 5, 3):
        wasted = 0
        dlq = 0
        for i in range(n):
            if i in poison:
                if limit is None:
                    wasted += int(hours * 3600 / retry_every)
                else:
                    wasted += limit
                    dlq += 1
        label = "no limit" if limit is None else "maxReceiveCount=" + str(limit)
        print(f"  {label:<19} wasted attempts in 1 h = {wasted:>6,}  in DLQ = {dlq}")
    print("  50 poison msgs, each retried every 30 s while unbounded")


def backoff_delays(kind, attempts, base, cap, rng):
    out = []
    prev = base
    for a in range(attempts):
        exp = min(cap, base * 2 ** a)
        if kind == "immediate":
            d = 0.0
        elif kind == "fixed 2s":
            d = 2.0
        elif kind == "exponential":
            d = exp
        elif kind == "full jitter":
            d = rng.uniform(0, exp)
        elif kind == "equal jitter":
            d = exp / 2 + rng.uniform(0, exp / 2)
        else:
            d = min(cap, rng.uniform(base, prev * 3))
            prev = d
        out.append(d)
    return out


def section2():
    print("2) Retry timing: 1,000 clients fail at t=0, dependency back at t=20s")
    for kind in ("immediate", "fixed 2s", "exponential", "full jitter", "equal jitter", "decorrelated"):
        rng = random.Random(2)
        buckets = {}
        calls = 0
        finish = []
        for c in range(1000):
            t = 0.0
            for d in backoff_delays(kind, 12, 1.0, 32.0, rng):
                t += d + 0.05
                if t > 120:
                    break
                calls += 1
                b = int(t * 10)
                buckets[b] = buckets.get(b, 0) + 1
                if t >= 20:
                    finish.append(t)
                    break
        peak = max(buckets.values())
        done = len(finish)
        last = f"{max(finish):5.1f}s" if finish else "never"
        print(f"  {kind:<13} calls={calls:>6,} peak per 100ms={peak:>6,} succeeded={done:>5,} last success={last}")
    print("  immediate stops after 12 tries: every client gives up before recovery")


def attempt_times(start, delays):
    t = start
    out = [t]
    for d in delays:
        t += d
        out.append(t)
    return out


def section3():
    print("3) A 15-minute outage: which policy dead-letters good messages?")
    rng = random.Random(3)
    down_from, down_to = 300, 1200
    rate = 100
    policies = {
        "5 tries, 30s apart": [30] * 4,
        "8 tries, exp backoff": [10, 20, 40, 80, 160, 320, 600],
        "breaker + classify": None,
    }
    msgs = []
    for s in range(1800):
        for k in range(rate):
            msgs.append((s, rng.random() < 0.005))
    for name, delays in policies.items():
        good_dlq = 0
        poison_dlq = 0
        attempts = 0
        for start, is_poison in msgs:
            if delays is None:
                attempts += 1
                if is_poison:
                    poison_dlq += 1
                continue
            ok = False
            for t in attempt_times(start, delays):
                attempts += 1
                if not is_poison and not (down_from <= t < down_to):
                    ok = True
                    break
            if not ok:
                if is_poison:
                    poison_dlq += 1
                else:
                    good_dlq += 1
        print(f"  {name:<21} good msgs in DLQ={good_dlq:>6,} poison in DLQ={poison_dlq:>4} attempts={attempts:>7,}")
    print("  breaker: consumption paused while open, poison sent to DLQ on first permanent error")


def section4():
    print("4) Kafka partition with a poison record at offset 100")
    n = 1000
    per_rec = 0.01
    keys = [i % 50 for i in range(n)]
    poison_key = keys[100]
    blocking = 5 * 30.0
    lag_block = blocking + n * per_rec
    lag_free = n * per_rec
    same_key_after = sum(1 for i in range(101, n) if keys[i] == poison_key)
    print(f"  blocking retry (5 x 30s) : partition stalls {blocking:.0f}s, drain time {lag_block:.0f}s, out-of-order for key = 0")
    print(f"  retry topics + DLT      : drain time {lag_free:.0f}s, later records of key {poison_key} processed first = {same_key_after}")
    print(f"  park the key            : drain time {lag_free:.0f}s, {same_key_after} records of key {poison_key} parked, others flow")


def section5():
    print("5) Redrive 200,000 dead-lettered messages")
    backlog = 200000
    live = 2000
    capacity = 2500
    for rate in (100, 500, 1500):
        minutes = backlog / rate / 60
        excess = max(0, live + rate - capacity)
        live_backlog = excess * backlog / rate
        print(f"  redrive at {rate:>4}/s: takes {minutes:6.1f} min, live backlog peak = {live_backlog:>9,.0f} msgs")
    rng = random.Random(5)
    ages = [rng.uniform(0, 72) for _ in range(backlog)]
    stale = sum(1 for a in ages if a > 24)
    print(f"  staleness filter (drop if older than 24 h): {stale:,} discarded, {backlog - stale:,} replayed")


section1()
section2()
section3()
section4()
section5()
print("done")`,
    },
    run: 'python3 dlq_lab.py',
    expect: [
      'no limit            wasted attempts in 1 h =  6,000',
      'maxReceiveCount=5   wasted attempts in 1 h =    250',
      'exponential   calls= 5,000 peak per 100ms= 1,000',
      'full jitter   calls= 5,961 peak per 100ms=   145',
      '5 tries, 30s apart    good msgs in DLQ=77,581',
      'breaker + classify    good msgs in DLQ=     0',
      'later records of key 0 processed first = 17',
      'live backlog peak =   133,333 msgs',
      '133,278 discarded, 66,722 replayed',
      'done',
    ],
    sample: `1) Poison messages: unbounded retries vs maxReceiveCount
  no limit            wasted attempts in 1 h =  6,000  in DLQ = 0
  maxReceiveCount=10  wasted attempts in 1 h =    500  in DLQ = 50
  maxReceiveCount=5   wasted attempts in 1 h =    250  in DLQ = 50
  maxReceiveCount=3   wasted attempts in 1 h =    150  in DLQ = 50
  50 poison msgs, each retried every 30 s while unbounded
2) Retry timing: 1,000 clients fail at t=0, dependency back at t=20s
  immediate     calls=12,000 peak per 100ms= 3,000 succeeded=    0 last success=never
  fixed 2s      calls=10,000 peak per 100ms= 1,000 succeeded=1,000 last success= 20.5s
  exponential   calls= 5,000 peak per 100ms= 1,000 succeeded=1,000 last success= 31.2s
  full jitter   calls= 5,961 peak per 100ms=   145 succeeded=1,000 last success= 50.9s
  equal jitter  calls= 5,098 peak per 100ms=   233 succeeded=1,000 last success= 51.7s
  decorrelated  calls= 5,209 peak per 100ms=    70 succeeded=1,000 last success= 51.5s
  immediate stops after 12 tries: every client gives up before recovery
3) A 15-minute outage: which policy dead-letters good messages?
  5 tries, 30s apart    good msgs in DLQ=77,581 poison in DLQ= 915 attempts=523,794
  8 tries, exp backoff  good msgs in DLQ=     0 poison in DLQ= 915 attempts=693,625
  breaker + classify    good msgs in DLQ=     0 poison in DLQ= 915 attempts=180,000
  breaker: consumption paused while open, poison sent to DLQ on first permanent error
4) Kafka partition with a poison record at offset 100
  blocking retry (5 x 30s) : partition stalls 150s, drain time 160s, out-of-order for key = 0
  retry topics + DLT      : drain time 10s, later records of key 0 processed first = 17
  park the key            : drain time 10s, 17 records of key 0 parked, others flow
5) Redrive 200,000 dead-lettered messages
  redrive at  100/s: takes   33.3 min, live backlog peak =         0 msgs
  redrive at  500/s: takes    6.7 min, live backlog peak =         0 msgs
  redrive at 1500/s: takes    2.2 min, live backlog peak =   133,333 msgs
  staleness filter (drop if older than 24 h): 133,278 discarded, 66,722 replayed
done`,
    observe: [
      'Fifty poison messages retried every 30 s burn 6,000 worker attempts an hour; a limit of 5 cuts that to 250 and puts them where a human will see them.',
      'Plain exponential backoff halves the calls but keeps every client in lockstep (1,000 calls in one 100 ms slot). Full jitter drops the peak to 145 and decorrelated to 70, at the cost of a later last success (~51 s vs ~31 s).',
      'Five tries 30 s apart cover only 2 minutes, so a 15-minute outage dead-letters 77,581 good messages. Backoff that spans the outage saves them but makes more calls; the breaker saves them with the fewest attempts (180,000).',
      'A blocking retry stalls the partition for 150 s. Retry topics drain in 10 s but run 17 later records of the same key before the failed one; parking the key keeps order for that key only.',
      'Redrive above spare capacity is a self-inflicted incident: 1,500/s for 133 s makes 133,333 live messages late. A staleness rule removes two thirds of this replay entirely.',
    ],
    tryNext: [
      'Change the outage end `down_to = 1200` to `2400` and see when exponential backoff also starts dead-lettering good messages.',
      'Add `"fixed 5s"` handling in `backoff_delays` and compare its peak with full jitter.',
      'Change `keys = [i % 50 ...]` to `i % 500` and see how per-key reordering shrinks with more keys.',
      'Set `capacity = 4000` in section 5 and find the fastest safe redrive rate.',
    ],
  },
  math: {
    question:
      'Size the retry and dead-letter topics for a Kafka payments-events consumer at 20,000 records/s, and work out what a 30-minute outage does to the retry tier if nothing pauses consumption.',
    assumptions: [
      'Input is a steady 20,000 records/s (approximation; peaks are higher).',
      '0.5% of records fail transiently on the first try; 30% of those fail again on the first retry (assumptions).',
      '0.01% of records are poison and go straight to the dead-letter topic.',
      'Average record is 2 KB including headers (approximation).',
      'During a 30-minute dependency outage every record fails and goes to the first retry tier.',
      'Topics use replication factor 3; the DLT keeps 14 days.',
    ],
    steps: [
      { say: 'Normal inflow to retry tier 0', expr: '20000 * 0.005', value: 100, unit: 'records/s' },
      { say: 'Normal inflow to retry tier 1', expr: 's1 * 0.3', value: 30, unit: 'records/s' },
      { say: 'Poison records to the DLT', expr: '20000 * 0.0001', value: 2, unit: 'records/s' },
      { say: 'DLT records per day', expr: 's3 * 86400', value: 172800, unit: 'records/day' },
      { say: 'DLT bytes per day at 2 KB', expr: 's4 * 2000 / 1e6', value: 345.6, unit: 'MB/day' },
      { say: 'DLT data kept for 14 days', expr: 's5 * 14 / 1000', value: 4.84, unit: 'GB' },
      { say: 'Records pushed to retry tier 0 during a 30-min outage', expr: '20000 * 1800', value: 36000000, unit: 'records' },
      { say: 'Retry tier 0 data from the outage', expr: 's7 * 2000 / 1e9', value: 72, unit: 'GB' },
      { say: 'Disk used across replicas (RF 3)', expr: 's8 * 3', value: 216, unit: 'GB' },
    ],
    answer:
      'Normally the retry tiers are small (**100 and 30 records/s**) and the DLT gets about **173,000 records a day (~350 MB, ~4.8 GB over 14 days)**. A 30-minute outage without a breaker copies **36 million records (~72 GB, ~216 GB with replicas)** into retry tier 0, all of which then retry against a just-recovered dependency. Pausing consumption keeps them in the main topic at no extra storage.',
    sanity:
      'Retry tier 0 during the outage receives the full input rate, so its size equals 30 minutes of the main topic: 20,000 x 2 KB = 40 MB/s, times 1,800 s = 72 GB. That matches step 8.',
  },
  practice: [
    {
      q: 'An SQS consumer calls a partner API that sometimes fails for 10 to 20 minutes. Messages are retried 5 times with a 30 s visibility timeout. What happens during such an outage?',
      options: [
        'Nothing; SQS keeps retrying forever',
        'Most messages that arrive during the outage are dead-lettered, even though they are valid',
        'Messages are lost',
        'The queue blocks until the API recovers',
      ],
      answer: 1,
      why: 'The retry window is about 2 minutes, far shorter than the outage. Use backoff that spans it, or pause consumption with a circuit breaker.',
    },
    {
      q: 'Which error should go to the DLQ on the first failure?',
      options: ['HTTP 503 from a dependency', 'A socket timeout', 'JSON that fails schema validation', 'HTTP 429 Too Many Requests'],
      answer: 2,
      why: 'A schema failure is permanent: it will fail the same way every time. 503, 429 and timeouts are transient and should be retried with backoff.',
    },
    {
      q: 'On Kafka, a consumer catches an exception, publishes the record to a retry topic and commits. In which order must it do these?',
      options: [
        'Publish to the retry topic and wait for the ack, then commit the offset',
        'Commit the offset first, then publish',
        'Order does not matter',
        'Commit, then publish asynchronously in the background',
      ],
      answer: 0,
      why: 'If it commits first and the publish fails or the process dies, the record is gone. Publish, confirm, then commit; a duplicate is possible, so retry handlers must be idempotent.',
    },
    {
      q: 'A Standard SQS queue retains 4 days. Its DLQ also retains 4 days. A message fails for 3 days before reaching the DLQ. When is it deleted?',
      options: ['After 4 more days', 'After 14 days', 'Never', 'After about 1 more day'],
      answer: 3,
      why: 'For standard queues the expiry uses the original enqueue time, so the message has about 1 day left. Set DLQ retention longer than the source.',
    },
    {
      q: 'Bank account events per account id must be applied in order. One event fails permanently. Best option?',
      options: [
        'Retry topics with a DLT; continue with later events',
        'Park the key: hold later events for that account until the failed one is resolved',
        'Drop the failing event',
        'Increase max attempts to 1,000',
      ],
      answer: 1,
      why: 'Skipping the event would apply later changes out of order; blocking the whole partition stops all accounts. Parking just that account keeps both order and progress.',
    },
  ],
  rapidFire: [
    {
      q: 'What is a poison message?',
      a: 'A message that fails every time it is processed (bad data, unsupported version, a bug for that input). Retrying does not help; dead-letter it with the reason.',
    },
    {
      q: 'Why add jitter to backoff?',
      a: 'Clients that failed together retry together. Jitter spreads them out so the recovering service sees a smooth load instead of spikes.',
    },
    {
      q: 'Does Kafka have a DLQ?',
      a: 'Not in the broker. The consumer (or a framework like Spring Kafka or Kafka Connect) publishes failed records to retry and dead-letter topics.',
    },
    {
      q: 'What should you alert on for a DLQ?',
      a: 'Inflow rate (messages arriving) and age of the oldest message against retention, for critical flows. Depth alone hides both new incidents and expiring messages.',
    },
    {
      q: 'Dead-letter or pause during an outage?',
      a: 'Pause. A circuit breaker keeps messages in the source with attempts intact; dead-lettering valid messages creates a large redrive job later.',
    },
  ],
  scenarios: [
    {
      prompt: 'Add retries and a DLQ to an SQS worker that sends shipping labels to a carrier API.',
      level: 'SDE-2',
      clarify: [
        'Which carrier errors are permanent (bad address) vs transient (timeouts, 429, 5xx)?',
        'How long can a label be late? Is a duplicate label request harmful?',
        'How long do carrier outages usually last?',
      ],
      estimate: [
        'At 200 labels/s, a 20-minute carrier outage affects 240,000 messages.',
        'With 5 tries 30 s apart, almost all of them would be dead-lettered (the lab shows the same effect).',
      ],
      design: [
        'Classify errors: bad address or validation goes straight to the DLQ with the reason; 429 and 5xx get exponential backoff with full jitter via `ChangeMessageVisibility`.',
        'Redrive policy `maxReceiveCount` 10 as the safety net; DLQ retention 14 days, longer than the source.',
        'Circuit breaker on carrier error rate pauses polling; probe and ramp on recovery.',
        'Idempotency key (shipment id) on the carrier call; alarms on DLQ inflow and oldest age; a redrive runbook with a rate cap.',
      ],
      failures: [
        'Visibility timeout shorter than a slow carrier call: counts climb without real failures, so set it above p99.9 and extend while working.',
        'Redrive before the fix: messages bounce back; require a sample replay first.',
      ],
      tradeoffs: ['Pausing delays all labels during outages but avoids a mass redrive.', 'Error classification needs maintenance as the carrier adds codes.'],
      signal: 'Separates permanent from transient errors, sizes the retry window against real outage lengths, and plans the redrive, not only the DLQ.',
    },
    {
      prompt:
        'You run a shared Kafka event platform for 30 teams. Each team built its own retry logic; some block partitions, some drop events, and one retried 40 million records into a retry topic during an outage. Design a standard.',
      level: 'SDE-3',
      clarify: [
        'Which domains need per-key order (payments, inventory) and which do not (notifications, analytics)?',
        'What languages and frameworks do consumers use?',
        'Who owns triage and redrive: the platform team or each consuming team?',
      ],
      estimate: [
        'From the math above: normal retry tiers are small (100 and 30 records/s per 20k/s consumer) but an unpaused 30-minute outage copies ~72 GB (~216 GB with replicas) per consumer.',
        'DLT volume at 0.01% poison is ~173,000 records/day per consumer: a fingerprint view is required.',
      ],
      design: [
        'A shared consumer library with one error model: permanent, transient, unknown; no inner retry loops.',
        'Two profiles: **unordered** uses retry topics (pause and resume, never sleep) then a DLT; **ordered** uses park-the-key with a parked store and per-key replay.',
        'Breaker per dependency in the library; on open it pauses partitions instead of writing to retry topics.',
        'Standard headers (source topic, partition, offset, attempt, error class, fingerprint, consumer version) and a DLT browser with fingerprint grouping, owner tags, rate-capped replay and audited discard.',
      ],
      failures: [
        'Library bug becomes a fleet-wide bug: canary releases and synthetic poison tests in every pipeline.',
        'Retry topics without matching partition counts break per-key locality; create them with the same count by default.',
      ],
      tradeoffs: [
        'A standard library limits team freedom but makes behaviour predictable during incidents.',
        'Park-the-key costs a lookup per record; only ordered domains pay it.',
      ],
      diagram: {
        title: 'Two profiles, one library',
        alt: 'A shared consumer library classifies errors. Unordered consumers send transient failures to retry topics and then a dead-letter topic. Ordered consumers park the key. A breaker pauses partitions during outages. All failures go to one DLT browser.',
        art: `
 consumer lib: classify(err)
   breaker open? -> pause partitions (no copies)
   profile=unordered:
     transient -> retry-0 -> retry-1 -> DLT
   profile=ordered:
     any fail  -> park key -> parked store
   permanent -> DLT (headers: fp, owner, offset)
 DLT browser: group by fp -> replay cap / discard
`,
      },
      signal:
        'Treats retry behaviour as a platform contract, chooses order vs progress per domain, and stops outages from turning into storage and replay incidents.',
    },
  ],
  sources: [
    { title: 'Amazon SQS dead-letter queues', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html' },
    {
      title: 'Amazon SQS StartMessageMoveTask API',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/APIReference/API_StartMessageMoveTask.html',
    },
    { title: 'RabbitMQ dead letter exchanges', url: 'https://www.rabbitmq.com/docs/dlx' },
    { title: 'Google Cloud Pub/Sub: handle message failures (dead-letter topics)', url: 'https://cloud.google.com/pubsub/docs/handling-failures' },
    { title: 'Google Cloud Pub/Sub subscription retry policy', url: 'https://cloud.google.com/pubsub/docs/subscription-retry-policy' },
    { title: 'Azure Service Bus dead-letter queues', url: 'https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues' },
    { title: 'Spring for Apache Kafka: non-blocking retries', url: 'https://docs.spring.io/spring-kafka/reference/retrytopic.html' },
    {
      title: 'Confluent: Kafka Connect error handling and dead letter queues',
      url: 'https://www.confluent.io/blog/kafka-connect-deep-dive-error-handling-dead-letter-queues/',
    },
    {
      title: 'AWS Lambda: error handling for asynchronous invocation',
      url: 'https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html',
    },
    { title: 'AWS Architecture Blog: exponential backoff and jitter', url: 'https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/' },
    {
      title: 'Amazon Builders’ Library: timeouts, retries and backoff with jitter',
      url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
    },
  ],
};

export default c;
