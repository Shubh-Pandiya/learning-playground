import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'worker',
  eli5: {
    analogy: 'A restaurant kitchen: order tickets pile up on a rail and cooks each grab the next ticket when their hands are free',
    story: [
      'Waiters clip order tickets to a rail. Several cooks take tickets from the same rail, so no single cook is the bottleneck, and a ticket is only thrown away once its dish has left the kitchen.',
      'A **worker pool** is that kitchen for software. The web app puts **jobs** (send an email, resize an image, charge a card) on a queue and returns quickly; worker processes pull jobs and run them in the background.',
      'Running the kitchen well is mostly about flow. How many tickets may a cook hold at once? Which tickets jump the line? What happens when the rail overflows, or when a cook goes home in the middle of a dish?',
      'If a cook drops a ticket half-cooked, another cook picks it up again. So every job must be safe to run twice, and the kitchen needs rules for tickets that keep burning.',
    ],
    mapping: [
      { everyday: 'The ticket rail', technical: 'The **queue or topic** (SQS, RabbitMQ, Redis list, Kafka partition) holding pending jobs.' },
      { everyday: 'Several cooks sharing one rail', technical: '**Competing consumers**: many workers pull from one queue, each job goes to one of them.' },
      {
        everyday: 'Tickets a cook holds in their apron',
        technical: '**Prefetch**: jobs delivered to a worker but not yet acknowledged (RabbitMQ `basic.qos`).',
      },
      { everyday: 'Binning the ticket after the dish leaves', technical: 'The **ack** or delete, sent only after the job finished.' },
      {
        everyday: 'A ticket unclaimed for too long goes back on the rail',
        technical: '**Visibility timeout** or lease: SQS default 30 seconds, extendable up to 12 hours.',
      },
      {
        everyday: 'Finishing your dish before your shift ends',
        technical: '**Graceful shutdown**: on SIGTERM stop fetching, finish in-flight work within the grace period.',
      },
    ],
    terms: [
      { term: 'Job (task, message)', means: 'A small serialised description of work: a type plus arguments, e.g. `{"type": "send_receipt", "order": 42}`.' },
      { term: 'At-least-once', means: 'A job may run more than once (after a crash or timeout), so handlers must be idempotent.' },
      { term: 'Concurrency', means: 'How many jobs one worker process runs at the same time, via processes, threads or async tasks.' },
      { term: 'Backlog (queue depth)', means: 'Jobs waiting to start. Its growth rate is arrival rate minus processing rate.' },
      { term: 'Little’s law', means: 'Busy workers on average = arrival rate x time per job. 200 jobs/s x 0.05 s = 10 workers busy.' },
      { term: 'Head-of-line blocking', means: 'Fast jobs stuck behind one slow job because they were already assigned to the same worker.' },
      { term: 'Dead-letter queue (DLQ)', means: 'Where a job goes after too many failed attempts, so it stops blocking or wasting capacity.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One job through a worker pool',
      alt: 'The producer enqueues a job. A worker fetches it, which hides it from other workers for a lease period. The worker runs the handler, heartbeats if it is long, and acks on success. On failure or crash the lease expires and the job becomes visible again; after too many attempts it moves to a dead-letter queue.',
      art: `
 producer --enqueue--> [ queue ] --fetch, lease 30 s--> worker
                          ^                              |
                          |          run handler (idempotent)
                          |          heartbeat: extend lease
                          |                              |
                          |   success ------> ack / delete
                          '-- crash or timeout: lease expires,
                              job visible again (attempt + 1)
                              attempts > max --> DLQ
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A job is a small envelope: id, type, arguments, attempt count, enqueue time, optional priority, tenant and deadline. The queue holds envelopes; large payloads live in a database or object store and the job carries a reference.',
      },
      {
        layer: 'Memory',
        detail:
          'Each worker holds its in-flight jobs plus its prefetch buffer. Prefetch x payload size x workers is memory that is neither in the queue nor done. Celery’s default prefetch is `worker_prefetch_multiplier` x concurrency slots, and a multiplier of 0 means no limit.',
      },
      {
        layer: 'CPU',
        detail:
          'CPU-bound jobs (image resize, PDF render) need about one slot per core, often as separate processes. I/O-bound jobs (HTTP calls, emails) can run tens or hundreds per process with threads or async. Mixing both in one pool makes sizing hard.',
      },
      {
        layer: 'Network',
        detail:
          'Every fetch, ack and heartbeat is a round-trip to the broker. Long polling avoids empty polls, prefetch and batching hide round-trip latency, and the downstream calls a job makes are usually the real bottleneck.',
      },
      {
        layer: 'Control plane',
        detail:
          'Configuration decides concurrency per worker, number of replicas (fixed or autoscaled), queue weights, retry policy and DLQ threshold (SQS `maxReceiveCount`), lease length, and the shutdown grace period (Kubernetes default 30 seconds, Sidekiq `-t` default 25 seconds).',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'How jobs reach workers',
      intro:
        'The first decision is the shape of distribution: one shared queue that any worker can drain, or partitions that each belong to one worker so order is kept. Then the transport: workers pull, or the broker pushes up to a limit.',
      strategies: [
        {
          name: 'Competing consumers on a shared queue',
          plain: 'Many identical workers read from one queue; each job is handed to exactly one of them at a time, so adding workers adds throughput.',
          how: [
            'Producers enqueue to one logical queue (SQS queue, RabbitMQ queue, Redis list, Sidekiq queue).',
            'Each worker fetches the next available job; the broker hides it from others until it is acked or its lease expires.',
            'Throughput scales roughly linearly with workers until the broker or a downstream saturates.',
            'There is no order between jobs: two jobs for the same user can run in parallel or out of order.',
          ],
          diagram: {
            title: 'One queue, many workers',
            alt: 'A producer writes jobs one to six into a single queue. Three workers each take the next job when free: worker A takes one and four, B takes two and five, C takes three and six.',
            art: `
 producer --> [ 6 5 4 3 2 1 ] queue
                 |    |    |
                 v    v    v
              wkr A wkr B wkr C     each job -> one worker
              1, 4  2, 5  3, 6      no ordering between them
`,
          },
          pros: [
            'Simple and elastic: add or remove workers without rebalancing.',
            'A slow or dead worker only affects its in-flight jobs.',
            'Natural load balancing: free workers take the next job.',
          ],
          cons: ['No ordering; per-entity order needs another mechanism.', 'Every worker competes for the same downstreams, so scaling can overload them.'],
          useCases: ['Emails, notifications, thumbnails, webhooks: independent jobs where order does not matter.'],
          avoidWhen: 'Jobs for the same entity must be applied in order (account balance updates, state machines).',
        },
        {
          name: 'Partitioned consumers (one owner per partition)',
          plain: 'Jobs are split by key into partitions, and each partition is read by exactly one worker in the group, which preserves order per key.',
          how: [
            'The producer hashes a key (user id, order id) to pick a partition, as in Kafka or Kinesis.',
            'A consumer group assigns each partition to one member; the member processes it in offset order and commits offsets.',
            'Parallelism is capped by the partition count: 32 partitions means at most 32 busy consumers.',
            'Adding or removing a member triggers a rebalance that moves partitions.',
          ],
          diagram: {
            title: 'Order per partition, parallel across partitions',
            alt: 'Keys are hashed into partitions P0, P1 and P2. Consumer one owns P0 and P1, consumer two owns P2. Within each partition jobs run in order.',
            art: `
 hash(user) % 3
   P0: a1 a2 a3  ----> consumer 1  (in order)
   P1: b1 b2     ----> consumer 1  (in order)
   P2: c1 c2 c3  ----> consumer 2  (in order)
 max useful consumers = partitions = 3
`,
          },
          pros: ['Per-key ordering without locks.', 'Replay from an offset is natural; the log keeps history.'],
          cons: [
            'Parallelism limited by partition count; a hot key overloads one consumer.',
            'One slow job blocks every later job in its partition.',
            'Rebalances pause processing.',
          ],
          useCases: ['Event streams, CDC processing, per-account ledgers where order per key matters.'],
          avoidWhen: 'Jobs are independent and vary widely in duration; a shared queue balances them better.',
        },
        {
          name: 'Per-key parallel consumer (key-ordered concurrency)',
          plain: 'Read a partition with one consumer but run many keys in parallel inside it, keeping order only between jobs with the same key.',
          how: [
            'The consumer fetches a batch from its partitions and groups records by key.',
            'Different keys run concurrently on a thread pool; the same key runs one at a time, in order.',
            'Offsets are committed only up to the lowest record not yet finished, so a crash replays unfinished work.',
            'Confluent’s Parallel Consumer library offers key, partition and unordered modes.',
          ],
          diagram: {
            title: 'One partition, many keys in parallel',
            alt: 'A partition holds records for keys a, b and c interleaved. The consumer runs a separate lane per key: a1 then a2, b1 then b2, c1, in parallel across lanes.',
            art: `
 partition: a1 b1 c1 a2 b2
              |
        key-ordered consumer
        lane a: a1 -> a2
        lane b: b1 -> b2     lanes run in parallel
        lane c: c1
 commit offset = lowest unfinished record
`,
          },
          pros: ['Parallelism beyond the partition count while keeping per-key order.', 'Fewer partitions and consumer instances for the same throughput.'],
          cons: ['More complex offset tracking; a crash replays more records.', 'A hot key is still serial.'],
          useCases: ['Kafka consumers calling slow external APIs, where partition count is the bottleneck.'],
          avoidWhen: 'Global order across keys in a partition is required.',
        },
        {
          name: 'Pull with long polling',
          plain:
            'Workers ask the broker for jobs, and the broker holds the request open for a while if the queue is empty instead of answering "nothing" immediately.',
          how: [
            'Worker calls `ReceiveMessage` (SQS) or `BLPOP`/`BRPOP` (Redis) with a wait time, e.g. up to 20 seconds in SQS.',
            'If a job arrives during the wait, the call returns at once with it.',
            'Workers fetch only when they have free capacity, so pull is a natural form of backpressure.',
          ],
          diagram: {
            title: 'Short poll vs long poll',
            alt: 'With short polling the worker sends many empty requests while the queue is empty. With long polling one request waits until a job arrives and then returns it.',
            art: `
 short poll: req->empty, req->empty, req->empty, req->job
 long poll : req .......(waits up to 20 s)....... -> job
 fewer empty calls, lower cost, job delivered as it lands
`,
          },
          pros: ['Worker controls its own intake, so it is never sent more than it asked for.', 'Fewer empty API calls than short polling.'],
          cons: ['One round-trip per fetch adds latency unless you fetch batches.', 'Idle workers still hold connections open.'],
          useCases: ['SQS consumers, Redis-backed queues (Sidekiq, Resque), Kafka `poll()` loops.'],
          avoidWhen: 'Very low latency is needed at high rate and the broker supports a push channel with flow control.',
        },
        {
          name: 'Broker push with a prefetch limit',
          plain: 'The broker sends jobs to connected consumers as they arrive, but stops once a consumer holds N unacknowledged jobs.',
          how: [
            'The consumer sets a prefetch count, e.g. `basic.qos(prefetch_count=10)` in RabbitMQ.',
            'The broker pushes jobs round-robin to consumers that are below their limit.',
            'Each ack frees one slot and the broker pushes another job.',
            'RabbitMQ documentation says values of 100 to 300 usually give optimal throughput, and 1 is the most conservative.',
          ],
          diagram: {
            title: 'Prefetch window per consumer',
            alt: 'The broker has pushed three jobs to consumer A, which has prefetch three, so A is full. Consumer B holds one job, so the broker pushes the next job to B.',
            art: `
 broker queue: [9 8 7]
   consumer A  prefetch 3: [4 5 6]  full, no more pushes
   consumer B  prefetch 3: [3]      next push 7 -> B
 ack from A frees a slot -> broker pushes 8 to A
`,
          },
          pros: ['Low latency: jobs are already local when the worker is ready.', 'Prefetch bounds memory and in-flight work per consumer.'],
          cons: [
            'Jobs already pushed to a busy consumer cannot be taken by an idle one (head-of-line blocking).',
            'The right N depends on job duration and must be tuned.',
          ],
          useCases: ['RabbitMQ and AMQP consumers; Celery workers on RabbitMQ.'],
          avoidWhen: 'Job durations vary from milliseconds to minutes; use prefetch 1 or a separate queue for slow jobs.',
        },
      ],
    },
    {
      name: 'Throughput and flow control',
      intro:
        'Once jobs reach a worker, the questions are how many to run at once, how many to hold, and how to slow down when the worker or a downstream cannot keep up. Getting these wrong shows up as either idle workers or melted dependencies.',
      strategies: [
        {
          name: 'Prefetch and batch sizing',
          plain: 'Fetch, process or ack several jobs per round-trip to cut overhead, and choose the size from job duration and variance.',
          how: [
            'Fetch in batches: SQS returns up to 10 messages per receive; Kafka returns up to `max.poll.records` (default 500) per `poll()`.',
            'Process in batches when the downstream supports it: one bulk insert instead of 100 single inserts.',
            'Short, uniform jobs: larger prefetch hides round-trip latency. Long or variable jobs: prefetch 1 (Celery recommends a multiplier of 1 for long tasks).',
            'Ack per job or per batch; a batch ack replays the whole batch after a crash.',
          ],
          diagram: {
            title: 'Prefetch vs head-of-line blocking',
            alt: 'Worker one holds a slow three-second job and nine fast jobs behind it in its buffer, while worker two is idle. With prefetch one, the fast jobs stay in the queue and the idle worker takes them.',
            art: `
 prefetch 10:
   wkr 1: [SLOW 3s][f][f][f][f][f][f][f][f][f]  fast jobs wait
   wkr 2: idle
 prefetch 1:
   wkr 1: [SLOW 3s]
   wkr 2: [f] -> [f] -> [f] ...  queue stays shared
 lab: fast-job p99 wait 1.8 s (N=1) vs 9.7 s (N=100)
`,
          },
          pros: ['Batching multiplies throughput when per-call overhead dominates.', 'Fewer broker calls lowers cost (SQS charges per request).'],
          cons: ['Large prefetch causes head-of-line blocking and uneven load.', 'Larger batches mean more replay after a crash and more memory.'],
          useCases: ['Log and event ingestion, bulk indexing, analytics loaders: short uniform jobs.'],
          avoidWhen: 'Job duration varies widely or one job can take minutes.',
        },
        {
          name: 'Concurrency model: processes, threads or async',
          plain: 'Choose how one worker runs several jobs at once, based on whether jobs burn CPU or wait on I/O.',
          how: [
            '**Processes (prefork)**: one job per OS process; true CPU parallelism and isolation; Celery’s default pool.',
            '**Threads**: many jobs per process sharing memory; good for I/O waits; Sidekiq runs jobs on threads, 5 per process by default.',
            '**Async / green threads**: hundreds of concurrent I/O-bound jobs on one thread (asyncio, gevent, Node.js).',
            'Size by Little’s law: slots needed = jobs/s x seconds per job, then add headroom.',
          ],
          diagram: {
            title: 'Three ways to run 4 jobs at once',
            alt: 'Prefork runs four processes with one job each. Threads run four jobs in one process. Async runs many jobs on one event loop, switching while each waits on I/O.',
            art: `
 prefork : [proc|job] [proc|job] [proc|job] [proc|job]  CPU
 threads : [ process: job job job job ]      I/O, shared mem
 async   : [ loop: j1 j2 j3 ... j200 ]       many I/O waits
 CPU-bound -> processes; I/O-bound -> threads/async
`,
          },
          pros: [
            'Matching the model to the job type can raise throughput per machine by an order of magnitude for I/O work.',
            'Processes isolate crashes and memory leaks.',
          ],
          cons: ['Threads and async share memory: one leaky or blocking job hurts the rest.', 'Mixed CPU and I/O jobs in one pool are hard to size.'],
          useCases: ['Separate pools for CPU-heavy (video, PDF) and I/O-heavy (API calls, email) jobs.'],
          avoidWhen: 'Running blocking libraries inside an async loop; they stall every job on that loop.',
        },
        {
          name: 'Backpressure: fetch only what you can run',
          plain: 'Never take more work than you have room for, and push the slowdown back towards the producer instead of buffering without limit.',
          how: [
            'Bound every buffer: prefetch count, in-memory channel size, thread-pool queue length.',
            'Fetch only when a slot is free; pull-based consumers do this by construction.',
            'When the queue itself grows too large, slow or reject producers (429, enqueue timeout) or spill to durable storage.',
            'Slack moved jobs to Kafka as a durable buffer after Redis hit its memory limit and could not accept or dequeue jobs; a relay then writes to Redis at a configurable rate.',
          ],
          diagram: {
            title: 'Bounded buffers along the path',
            alt: 'Producer to durable log to rate-limited relay to bounded queue to worker slots. When the slots are full the worker stops fetching; when the queue limit is reached the relay pauses; the durable log absorbs the excess.',
            art: `
 producer -> [durable log] -> relay -> [queue <= N] -> worker
                 ^            |            |            |
          absorbs bursts  rate limit,   bounded   fetches only
                          pauses        size      free slots
 every hop bounded -> overload becomes delay, not a crash
`,
          },
          pros: ['Overload turns into queueing delay instead of out-of-memory crashes.', 'Protects downstreams from sudden bursts.'],
          cons: ['Something must hold the excess: a durable log or the producer.', 'Rejecting work at the edge needs product decisions about what to drop.'],
          useCases: ['Any queue fed by user traffic that can burst far above processing capacity.'],
          avoidWhen: 'Never skip it entirely; at most choose where the bound sits.',
        },
        {
          name: 'Per-downstream rate limits and concurrency caps',
          plain: 'Limit how fast or how many jobs at once may hit a shared dependency, no matter how many workers exist.',
          how: [
            'Use a global token bucket (often in Redis) or a semaphore per downstream, e.g. at most 50 concurrent calls to the payment provider.',
            'Jobs that cannot get a token are re-queued with a delay instead of blocking a worker slot.',
            'Cap Lambda SQS consumers with the event source mapping’s maximum concurrency (2 to 1,000).',
            'Size the cap from what the downstream can take, not from how many workers you have.',
          ],
          diagram: {
            title: 'Many workers, one gate',
            alt: 'Thirty workers want to call a database that can handle six hundred jobs per second. A shared limiter lets only six hundred per second through and defers the rest.',
            art: `
 30 workers x 20/s = 600/s --> [ limiter 600/s ] --> DB ok
 100 workers x 20/s = 2000/s -> [ limiter 600/s ] --> DB ok
                                  |
                           excess re-queued with delay
 lab: 100 workers drain no faster than 30 (DB cap 600/s)
`,
          },
          pros: ['Decouples worker count from downstream safety.', 'Lets you autoscale aggressively for one queue without hurting shared systems.'],
          cons: ['A central limiter is another dependency and a hot key.', 'Deferred jobs add latency and retries.'],
          useCases: ['Third-party APIs with quotas, shared databases, email providers with send limits.'],
          avoidWhen: 'The downstream already enforces fair limits and returns fast 429s you handle with backoff.',
        },
      ],
    },
    {
      name: 'Scheduling and fairness',
      intro:
        'When there is more work than capacity, the scheduler decides who waits. Priorities, per-tenant fairness, delays and retry policy all answer the same question: which job should a free worker take next?',
      strategies: [
        {
          name: 'Strict priority queues',
          plain: 'Always take from the highest-priority non-empty queue; lower queues run only when every higher queue is empty.',
          how: [
            'Use separate queues per priority, e.g. `critical`, `default`, `low`, and let workers check them in order.',
            'Sidekiq does this when queues are listed without weights: a `default` job runs only when `critical` is empty.',
            'Alternatively, a single queue that orders by a priority field (RabbitMQ priority queues, a sorted set).',
          ],
          diagram: {
            title: 'Check queues in order',
            alt: 'A free worker checks the critical queue first, then default, then low. It takes from low only if both higher queues are empty.',
            art: `
 free worker:
   critical [c c c]  -> take c          (always first)
   default  [d d]    -> only if critical empty
   low      [l l l]  -> only if both above empty
 lab: low got 1,172 of 4,797 jobs started in 120 s
`,
          },
          pros: ['Simple, predictable: urgent work is never delayed by bulk work.', 'Easy to reason about in incidents.'],
          cons: ['Low priority **starves** whenever high-priority load stays near capacity.', 'Teams tend to mark everything critical.'],
          useCases: ['Password resets and 2FA codes ahead of newsletters; payment capture ahead of analytics.'],
          avoidWhen: 'Low-priority work has its own deadline (nightly reports, data retention deletes).',
        },
        {
          name: 'Weighted priority queues',
          plain:
            'Give each queue a share: a queue with weight 3 is checked three times as often as one with weight 1, so lower queues always make some progress.',
          how: [
            'Sidekiq: `-q critical,3 -q low,1`; queues are sampled in proportion to their weights.',
            'Alternatives: weighted round-robin, deficit round-robin, or a dedicated small worker pool per queue.',
            'Weights are a share of picks when queues are busy, not a guaranteed throughput.',
          ],
          diagram: {
            title: 'Shares instead of absolute order',
            alt: 'Out of every four picks, three go to the high queue and one to the low queue when both have work. If one queue is empty the other gets every pick.',
            art: `
 picks when both busy:  H H H L  H H H L  H H H L
 high weight 3  -> ~75% of picks
 low  weight 1  -> ~25% of picks (never starves)
 lab: low p99 wait 89.8 s strict -> 0.4 s weighted
`,
          },
          pros: ['No starvation; every queue gets a minimum share.', 'Tunable without code changes.'],
          cons: [
            'High priority now waits behind some low-priority work; in the lab its p99 rose from 0.2 s to 18.8 s when it alone exceeded its share.',
            'Weights interact with job duration: a 10-second low job uses more time than a 10 ms high job.',
          ],
          useCases: ['Shared worker fleets where several product teams’ queues must all progress.'],
          avoidWhen: 'A class of jobs must preempt everything else; give it a dedicated pool instead.',
        },
        {
          name: 'Per-tenant fair scheduling',
          plain: 'Rotate between customers (tenants) so one customer dumping a million jobs cannot delay everyone else.',
          how: [
            'Keep one logical queue per tenant (or a key per tenant in a sorted set) and pick tenants round-robin.',
            'Or cap in-flight jobs per tenant (e.g. at most 20 running for any one tenant) and re-queue the rest.',
            'Give large tenants dedicated queues or pools when their volume justifies it.',
          ],
          diagram: {
            title: 'FIFO vs round-robin by tenant',
            alt: 'Tenant A enqueues a flood of jobs before tenants B and C each enqueue one job. With FIFO, B and C wait behind the flood. With round-robin, workers alternate A, B, C, so B and C run almost at once.',
            art: `
 arrivals: A A A A A A A A B C
 FIFO       : A A A A A A A A B C     B, C wait for the flood
 round-robin: A B C A A A A A A A     B, C start immediately
 lab: quiet tenants p99 wait 24.62 s -> 0.09 s
`,
          },
          pros: ['Isolates noisy neighbours; protects SLOs for small tenants.', 'The flooding tenant still uses all spare capacity.'],
          cons: [
            'More queues or keys to manage; a scheduler that scans thousands of tenants must be efficient.',
            'The flooding tenant finishes later (lab: 35 s to 86.6 s).',
          ],
          useCases: ['Multi-tenant SaaS: imports, exports, webhooks, bulk emails per customer.'],
          avoidWhen: 'There is only one producer or all jobs come from a single internal source.',
        },
        {
          name: 'Delayed and scheduled jobs',
          plain: 'Enqueue a job to run at a later time, for reminders, retries with backoff, or periodic work.',
          how: [
            'Store due time with the job: a Redis sorted set scored by timestamp (Sidekiq, Resque-scheduler), SQS `DelaySeconds` (up to 15 minutes), or a database column.',
            'A poller moves due jobs to the ready queue; precision is usually a second or more.',
            'Periodic jobs (cron) need a single scheduler or a lock so each tick enqueues once.',
            'Long delays (days) belong in a database or a workflow engine timer, not in broker memory.',
          ],
          diagram: {
            title: 'Due-time set feeding the ready queue',
            alt: 'Jobs wait in a scheduled set ordered by due time. A poller runs every second and moves jobs whose due time has passed into the ready queue, where workers pick them up.',
            art: `
 scheduled set (score = run_at)
   10:00:05 reminder
   10:00:30 retry #2      poller every 1 s:
   10:15:00 report        move run_at <= now -> ready queue
                                    |
                                    v
                           [ ready ] -> workers
`,
          },
          pros: ['One mechanism covers reminders, retries and cron.', 'Keeps delayed work out of worker memory.'],
          cons: ['A large due spike (all reminders at 09:00) lands at once.', 'Double enqueue if two schedulers run without a lock.'],
          useCases: ['Trial-expiry emails, retry backoff, nightly cleanup, scheduled reports.'],
          avoidWhen: 'Multi-step processes with waits and compensations; use a workflow engine (Temporal, Step Functions).',
        },
        {
          name: 'Retries with backoff and a dead-letter queue',
          plain: 'Retry a failed job later with growing gaps, and after a fixed number of attempts move it aside for humans instead of retrying forever.',
          how: [
            'On failure, re-enqueue with a delay that grows per attempt (exponential with jitter), and record the error.',
            'After max attempts (SQS: `maxReceiveCount` in the redrive policy) move the job to a DLQ.',
            'Separate retriable errors (timeouts, 503) from permanent ones (validation) and dead-letter permanent ones at once.',
            'Alert on DLQ depth and provide a redrive tool once the bug is fixed.',
          ],
          diagram: {
            title: 'Attempts, backoff, dead letter',
            alt: 'A job fails on attempt one and is retried after two seconds, fails again and is retried after eight seconds, fails again and after the maximum attempts moves to the dead-letter queue.',
            art: `
 attempt 1 --fail--> wait ~2 s
 attempt 2 --fail--> wait ~8 s
 attempt 3 --fail--> wait ~30 s
 attempt 4 --fail--> max reached -> DLQ (alert, redrive)
 permanent error (bad input) -> DLQ immediately
`,
          },
          pros: ['Rides out transient failures without human work.', 'Poison jobs stop consuming capacity.'],
          cons: ['Retries multiply load on a failing dependency unless spaced out.', 'DLQs fill silently unless someone owns them.'],
          useCases: ['Every production job queue; pair with the DLQ component for redrive tooling.'],
          avoidWhen: 'The job is not idempotent; fix that first, because retries will repeat side effects.',
        },
      ],
    },
    {
      name: 'Lifecycle and operations',
      intro:
        'Workers are started, stopped, scaled and killed all day. These strategies keep jobs from being lost or repeated during those transitions, and size the fleet from the backlog.',
      strategies: [
        {
          name: 'Graceful shutdown (drain on SIGTERM)',
          plain: 'When told to stop, a worker stops taking new jobs, finishes the ones it is running, and only then exits.',
          how: [
            'Kubernetes sends SIGTERM, waits `terminationGracePeriodSeconds` (default 30), then sends SIGKILL.',
            'On SIGTERM: stop fetching, let in-flight jobs finish, ack them, close connections, exit 0.',
            'Sidekiq: TERM stops fetching and waits up to `-t` (default 25 seconds); unfinished jobs are pushed back to Redis. Celery: TERM starts a warm shutdown that finishes running tasks.',
            'Set the grace period from the long-job tail; jobs longer than that need checkpoints or must be safe to restart.',
          ],
          diagram: {
            title: 'Drain timeline',
            alt: 'At time zero the pod gets SIGTERM and stops fetching. Its in-flight jobs finish at ten and twenty seconds and are acked. At thirty seconds, the grace period ends and anything still running is killed and redelivered.',
            art: `
 t=0   SIGTERM -> stop fetching new jobs
 t=10  job A done -> ack
 t=20  job B done -> ack
 t=30  grace ends -> SIGKILL; job C still running
       job C lease expires -> redelivered, runs again
 lab: grace 30 s kills 482 of 2,000; 90 s kills 192
`,
          },
          pros: ['Deploys and scale-down stop losing or repeating most jobs.', 'Cheap to implement; most frameworks have it built in.'],
          cons: [
            'Long grace periods slow rolling deploys and node drains.',
            'Jobs longer than the grace still restart; it reduces repeats, it does not remove them.',
          ],
          useCases: ['Every worker deployment on Kubernetes, ECS or VMs.'],
          avoidWhen: 'Never; at minimum handle SIGTERM by stopping fetches.',
        },
        {
          name: 'Visibility timeout with heartbeats',
          plain:
            'A fetched job is hidden for a lease period; long jobs keep extending the lease so no one else starts them, and a dead worker’s job reappears automatically.',
          how: [
            'Set the lease a bit above normal job duration (SQS default 30 seconds).',
            'Long jobs heartbeat: SQS `ChangeMessageVisibility` (total visibility is capped at 12 hours from first receive), Temporal activity heartbeats with a Heartbeat Timeout.',
            'If the worker dies, heartbeats stop, the lease expires and another worker retries.',
          ],
          diagram: {
            title: 'Lease extended while alive',
            alt: 'The worker fetches a job with a thirty-second lease and extends it every ten seconds while working. When the worker crashes, extensions stop and the job becomes visible again thirty seconds later.',
            art: `
 fetch (lease 30 s)
 |--10s--> extend +30 --10s--> extend +30 --> done, ack
 crash case:
 |--10s--> extend +30 --X crash
                        ...30 s later -> job visible again
`,
          },
          pros: [
            'Short leases recover fast from crashes while long jobs stay safe.',
            'Detects hung workers as well as dead ones if heartbeats come from the job’s progress.',
          ],
          cons: ['A heartbeat thread can keep extending a job that is stuck.', 'Extra API calls per long job.'],
          useCases: ['Video transcoding, report generation, ML batch jobs: minutes to hours.'],
          avoidWhen: 'All jobs are short and uniform; one fixed lease is simpler.',
        },
        {
          name: 'Checkpointing long jobs',
          plain: 'Break a long job into steps and save progress, so a restart continues from the last checkpoint instead of from zero.',
          how: [
            'Persist a cursor (last row id, last file offset) every N seconds or N items.',
            'On start, read the cursor and resume; make each step idempotent.',
            'Or split into many small jobs (fan-out), each short enough to finish within the grace period.',
          ],
          diagram: {
            title: 'Restart from the last checkpoint',
            alt: 'A job processing a million rows saves a checkpoint every hundred thousand rows. It is killed at row three hundred fifty thousand and the next attempt resumes at three hundred thousand.',
            art: `
 rows: 0 ---100k---200k---300k--X killed at 350k
                              ^ checkpoint saved
 retry: resume at 300k ---400k--- ... ---1M done
 lab: redone work 28,300 s -> 5,868 s (15 s checkpoints)
`,
          },
          pros: ['Bounds wasted work per restart.', 'Makes long jobs compatible with short grace periods and spot instances.'],
          cons: ['More code and state; checkpoint and effect must be consistent.', 'Not every job can be split cleanly.'],
          useCases: ['Backfills, exports, migrations, large file processing.'],
          avoidWhen: 'Jobs take seconds; restarting from zero is cheaper than the bookkeeping.',
        },
        {
          name: 'Autoscaling on queue backlog',
          plain: 'Add workers when the backlog grows and remove them when it shrinks, using queue depth or age of the oldest job as the signal instead of CPU.',
          how: [
            'KEDA’s SQS scaler sets replicas from messages per pod: with `queueLength` 10 and 30 messages it scales to 3 pods. It counts visible plus in-flight messages by default.',
            'Or scale on **oldest-job age** (latency SLO), which captures slow jobs better than depth.',
            'Set a maximum from downstream capacity, and add scale-down stabilisation so the fleet does not flap.',
            'Account for lag: metric polling plus pod start-up can take a minute or more.',
          ],
          diagram: {
            title: 'Backlog drives replicas',
            alt: 'The autoscaler reads queue depth, divides it by the target per pod, caps it at a maximum, and sets the worker replica count. Workers drain the queue, depth falls, and replicas fall back to the minimum.',
            art: `
 queue depth --> autoscaler: replicas = ceil(depth / target)
                    min 2 <= replicas <= max (DB safe)
                          |
                          v
              [w][w][w][w][w] ... drain queue
 lab: 12 -> 30 workers drains 180k jobs in 8.4 min not 75
`,
          },
          pros: ['Matches cost to demand; burst backlogs drain quickly.', 'Queue-based signals reflect actual work, unlike CPU for I/O-bound jobs.'],
          cons: ['Scaling past downstream capacity adds cost and load but no throughput.', 'Lag means short bursts are over before new workers arrive.'],
          useCases: ['Bursty batch workloads, nightly imports, event-driven processing on Kubernetes or ECS.'],
          avoidWhen: 'The bottleneck is a fixed downstream; scale or protect it first.',
        },
        {
          name: 'Scale-to-zero serverless workers',
          plain: 'Let the platform run a function per batch of messages, so you pay nothing when the queue is empty and the platform handles scaling.',
          how: [
            'AWS Lambda with an SQS event source mapping polls the queue and invokes the function with batches.',
            'In standard mode Lambda starts with five concurrent invokes and adds up to 300 per minute, up to 1,250 by default.',
            'Set the mapping’s maximum concurrency (2 to 1,000) to protect downstreams.',
            'Report partial batch failures so successful messages in a batch are not retried.',
          ],
          diagram: {
            title: 'Platform-managed pollers',
            alt: 'An SQS queue is polled by Lambda-managed pollers, which invoke function instances with batches. Maximum concurrency caps the number of instances; failed messages return to the queue and eventually the DLQ.',
            art: `
 [ SQS ] <-- pollers (managed) --> invoke fn(batch of 10)
                                    fn  fn  fn ... <= max conc
 failed items -> back to queue -> DLQ after maxReceiveCount
 empty queue -> ~0 cost; burst -> +300 invokes per minute
`,
          },
          pros: ['No fleet to run; cost tracks usage.', 'Built-in retries and DLQ integration.'],
          cons: [
            'A per-invocation time limit (check the current Lambda quotas page) and cold starts.',
            'Less control over prefetch, connection reuse and per-tenant fairness.',
          ],
          useCases: ['Spiky, short jobs: webhooks, image thumbnails, notification fan-out.'],
          avoidWhen: 'Jobs run longer than the platform limit, need GPUs, or run at steady high volume where reserved workers are cheaper.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Fast jobs stuck behind a slow prefetched job',
      plain: 'A worker prefetched many jobs, then started one that takes seconds or minutes; the rest sit in its buffer while other workers are idle.',
      symptom: 'p99 queue wait far above average even though the fleet is mostly idle; some workers show a full unacked count while others show zero.',
      detect: 'Per-consumer unacked counts (RabbitMQ management UI), wait-time histograms by job type, and alerts on p99 wait vs p50.',
      prevent: 'Prefetch 1 for long or variable jobs (Celery: multiplier 1), and route slow job types to their own queue and pool.',
      fix: 'Lower prefetch and restart consumers to release their buffers; split the slow job type out.',
      diagram: {
        title: 'Idle worker, waiting jobs',
        alt: 'Worker one is running a slow job with eight fast jobs in its buffer. Worker two is idle because the shared queue is empty: all remaining jobs were prefetched by worker one.',
        art: `
 queue: [ ]  (empty: everything already prefetched)
 wkr 1: running SLOW | buffer f f f f f f f f
 wkr 2: idle
 fix: prefetch 1, or a separate queue for SLOW
`,
      },
    },
    {
      name: 'Low-priority queue starvation',
      plain: 'With strict priority, high-priority load near capacity means low-priority jobs almost never run.',
      symptom: 'Low queue depth and oldest-job age climb for hours; nightly jobs, exports or deletion requests miss their deadlines.',
      detect: 'Alert on oldest-job age per queue, not just depth; compare picks per queue against expected share.',
      prevent: 'Weighted queues or a minimum dedicated pool per queue; capacity planning for high-priority peaks.',
      fix: 'Temporarily add a pool that serves only the starved queue, then switch to weights.',
    },
    {
      name: 'Poison message crash loop',
      plain:
        'One malformed job crashes the worker process (out of memory, segfault, unhandled exception in the runner), the job is redelivered and crashes the next worker too.',
      symptom: 'Workers restart repeatedly (CrashLoopBackOff), throughput collapses, and the same job id appears in every crash log.',
      detect: 'Track receive count per job and crash reasons; alert when a job id is received many times in a short period.',
      prevent: 'A DLQ with a low `maxReceiveCount`, payload validation before processing, memory limits per job, and catching errors per job, not per process.',
      fix: 'Move the job to the DLQ by hand, deploy a validation fix, then redrive.',
      diagram: {
        title: 'Same job kills every worker',
        alt: 'Job X is fetched by worker A, which crashes. The lease expires and worker B fetches X and crashes. The cycle continues until a receive limit moves X to the dead-letter queue.',
        art: `
 X -> wkr A  crash -> lease expires
 X -> wkr B  crash -> lease expires
 X -> wkr C  crash -> ...
 receive count > max -> X to DLQ, fleet recovers
`,
      },
    },
    {
      name: 'Noisy tenant floods the shared queue',
      plain: 'One customer enqueues a huge batch (an import, a bulk email) and everyone else’s jobs wait behind it in FIFO order.',
      symptom: 'Small tenants see delays of minutes while one tenant dominates queue depth; support tickets arrive from unrelated customers.',
      detect: 'Queue depth and in-flight counts broken down by tenant; alert when one tenant exceeds a share threshold.',
      prevent:
        'Per-tenant round-robin, per-tenant in-flight caps, or a separate bulk queue. Lab: quiet tenants’ p99 wait 24.62 s with FIFO vs 0.09 s with round-robin.',
      fix: 'Move the flooding tenant’s jobs to a separate queue and drain it with limited workers.',
    },
    {
      name: 'Shutdown grace period shorter than the longest job',
      plain: 'Every deploy or scale-down kills jobs that were still running, so they restart from zero and some side effects repeat.',
      symptom: 'Spikes of retries and duplicate work after each deploy; long jobs never finish on a fleet that deploys often.',
      detect: 'Count jobs interrupted by SIGKILL (exit code 137) and redeliveries correlated with deploy times.',
      prevent:
        'Set the grace period from the job-duration tail, checkpoint long jobs, and stop fetching at the start of a deploy (Sidekiq: TSTP early, TERM later).',
      fix: 'Raise `terminationGracePeriodSeconds` for the worker deployment and split or checkpoint the long job types.',
    },
    {
      name: 'Retry backlog drowns fresh work',
      plain: 'A dependency fails for a while, thousands of jobs go into retry, and when it recovers the retries arrive together and crowd out new jobs.',
      symptom: 'After recovery, fresh jobs wait behind a wave of retries; the dependency fails again under the retry burst.',
      detect: 'Ratio of retry attempts to first attempts; scheduled-set size; downstream error rate after recovery.',
      prevent: 'Backoff with jitter, a retry budget per queue, a separate lower-priority retry queue, and a rate limit on the downstream.',
      fix: 'Pause retry processing, let fresh work through, then release retries at a capped rate.',
    },
    {
      name: 'Queue memory exhaustion blocks enqueue and dequeue',
      plain: 'An in-memory broker fills up when processing slows, so producers cannot enqueue, and in some designs workers cannot even dequeue.',
      symptom: 'Enqueue errors across every feature that uses the queue; workers idle or erroring while the backlog is huge.',
      detect: 'Broker memory usage vs limit, enqueue error rate, and backlog growth rate (arrivals minus completions).',
      prevent: 'Put a durable log (Kafka, SQS) in front as a buffer, bound the in-memory queue, and rate-limit transfers into it, as Slack did with JQRelay.',
      fix: 'Pause enqueues of non-critical job types, add processing capacity or fix the slow dependency, and free memory to restart dequeues.',
    },
  ],
  matrix: {
    caption: 'Worker distribution, flow-control, scheduling and lifecycle strategies compared (relative, typical background-job workloads).',
    rows: [
      {
        strategy: 'Competing consumers',
        latency: 'Low',
        consistency: 'No ordering',
        complexity: 'Low',
        cost: 'Scales with workers',
        bestFor: 'Independent jobs',
      },
      {
        strategy: 'Partitioned consumers',
        latency: 'Low; slow job blocks partition',
        consistency: 'Order per key',
        complexity: 'Medium',
        cost: 'Partitions cap parallelism',
        bestFor: 'Event streams, ledgers',
      },
      {
        strategy: 'Per-key parallel consumer',
        latency: 'Low',
        consistency: 'Order per key',
        complexity: 'Medium-high',
        cost: 'Fewer partitions',
        bestFor: 'Kafka + slow I/O',
      },
      {
        strategy: 'Long-poll pull',
        latency: '+1 round-trip per fetch',
        consistency: 'Per broker',
        complexity: 'Low',
        cost: 'Fewer empty calls',
        bestFor: 'SQS, Redis queues',
      },
      {
        strategy: 'Push + prefetch limit',
        latency: 'Lowest',
        consistency: 'Per broker',
        complexity: 'Low',
        cost: 'Buffer memory',
        bestFor: 'RabbitMQ, short jobs',
      },
      {
        strategy: 'Batching',
        latency: 'Higher per job',
        consistency: 'Batch replay on crash',
        complexity: 'Low',
        cost: 'Lowest per job',
        bestFor: 'Ingest, bulk writes',
      },
      {
        strategy: 'Processes / threads / async',
        latency: 'Depends on job type',
        consistency: 'N/A',
        complexity: 'Medium',
        cost: 'Memory per slot',
        bestFor: 'CPU vs I/O jobs',
      },
      {
        strategy: 'Backpressure (bounded)',
        latency: 'Delay under load',
        consistency: 'No loss from overflow',
        complexity: 'Medium',
        cost: 'Durable buffer',
        bestFor: 'Bursty producers',
      },
      {
        strategy: 'Downstream rate limit',
        latency: 'Deferred jobs',
        consistency: 'N/A',
        complexity: 'Medium',
        cost: 'Limiter store',
        bestFor: 'Shared DBs, quotas',
      },
      { strategy: 'Strict priority', latency: 'Best for high', consistency: 'N/A', complexity: 'Low', cost: 'None', bestFor: 'Urgent vs bulk' },
      { strategy: 'Weighted priority', latency: 'Shared fairly', consistency: 'N/A', complexity: 'Low', cost: 'None', bestFor: 'Multi-team fleets' },
      {
        strategy: 'Per-tenant fairness',
        latency: 'Protects small tenants',
        consistency: 'N/A',
        complexity: 'Medium',
        cost: 'Queue per tenant',
        bestFor: 'Multi-tenant SaaS',
      },
      {
        strategy: 'Delayed jobs',
        latency: '~1 s precision',
        consistency: 'Lock for cron',
        complexity: 'Low',
        cost: 'Sorted set',
        bestFor: 'Reminders, retries',
      },
      { strategy: 'Retry + DLQ', latency: 'Backoff delays', consistency: 'At-least-once', complexity: 'Low', cost: 'DLQ ownership', bestFor: 'Every queue' },
      {
        strategy: 'Graceful shutdown',
        latency: 'Slower deploys',
        consistency: 'Fewer repeats',
        complexity: 'Low',
        cost: 'Grace time',
        bestFor: 'Every deployment',
      },
      {
        strategy: 'Lease + heartbeat',
        latency: 'Fast crash recovery',
        consistency: 'At-least-once',
        complexity: 'Medium',
        cost: 'Extra API calls',
        bestFor: 'Long jobs',
      },
      {
        strategy: 'Checkpointing',
        latency: 'Small overhead',
        consistency: 'Resume from cursor',
        complexity: 'Medium-high',
        cost: 'State store',
        bestFor: 'Backfills, exports',
      },
      {
        strategy: 'Autoscale on backlog',
        latency: 'Minute-scale lag',
        consistency: 'N/A',
        complexity: 'Medium',
        cost: 'Pay for demand',
        bestFor: 'Bursty batches',
      },
      {
        strategy: 'Serverless workers',
        latency: 'Cold starts',
        consistency: 'At-least-once',
        complexity: 'Low',
        cost: 'Zero when idle',
        bestFor: 'Spiky short jobs',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A worker pool does not store replicated data, so the partition trade-off belongs to the broker and the databases it calls (see the queue, DLQ and database components). The worker’s own guarantees are about delivery: at-least-once with leases, which is why handlers must be idempotent.',
  },
  tools: [
    {
      name: 'Sidekiq',
      type: 'Open source',
      pickWhen: 'Ruby apps: Redis-backed, threaded workers, weighted or strict queues, built-in retries.',
      avoidWhen: 'You need durable storage beyond Redis or a non-Ruby stack.',
    },
    {
      name: 'Celery',
      type: 'Open source',
      pickWhen: 'Python apps on RabbitMQ or Redis: prefork, thread or green-thread pools, `worker_prefetch_multiplier`.',
      avoidWhen: 'Multi-step workflows with long waits; a workflow engine fits better.',
    },
    {
      name: 'BullMQ',
      type: 'Library',
      pickWhen: 'Node.js apps on Redis: priorities, delayed jobs, rate limiting per queue.',
      avoidWhen: 'Redis memory cannot hold your backlog.',
    },
    {
      name: 'Amazon SQS',
      type: 'Managed cloud',
      pickWhen: 'Managed queue with visibility timeouts, long polling, delays up to 15 minutes and DLQ redrive.',
      avoidWhen: 'You need strict priority within one queue or per-key ordering at high throughput.',
    },
    {
      name: 'RabbitMQ',
      type: 'Open source',
      pickWhen: 'Push consumers with per-consumer prefetch, routing, priority queues.',
      avoidWhen: 'Long retention and replay are needed; use a log.',
    },
    {
      name: 'Apache Kafka consumer groups',
      type: 'Open source',
      pickWhen: 'Ordered processing per key with replay; Parallel Consumer for per-key concurrency.',
      avoidWhen: 'Independent jobs of very different durations.',
    },
    {
      name: 'KEDA',
      type: 'Open source',
      pickWhen: 'Kubernetes autoscaling from queue length (SQS, RabbitMQ, Kafka lag, Redis) including scale to zero.',
      avoidWhen: 'Not on Kubernetes.',
    },
    {
      name: 'AWS Lambda event source mappings',
      type: 'Managed cloud',
      pickWhen: 'Spiky short jobs from SQS with no fleet to manage; cap with maximum concurrency.',
      avoidWhen: 'Long-running or steady high-volume jobs.',
    },
    {
      name: 'Temporal',
      type: 'Open source',
      pickWhen: 'Long jobs with heartbeats, timeouts and durable retries as part of a workflow.',
      avoidWhen: 'Simple fire-and-forget jobs where a queue is enough.',
    },
  ],
  companies: [
    {
      company: 'Slack',
      what: 'Slack’s job queue runs every message post, push notification, URL unfurl, calendar reminder and billing calculation, processing over 1.4 billion jobs on its busiest days at a peak of 33,000 per second (2017). After an outage where Redis hit its memory limit and jobs could be neither enqueued nor dequeued, Slack put Kafka in front as durable storage and built JQRelay, a Go service that relays jobs to Redis while respecting rate limits configured in Consul.',
      source: { title: 'Slack Engineering: Scaling Slack’s Job Queue', url: 'https://slack.engineering/scaling-slacks-job-queue/' },
    },
    {
      company: 'GitHub',
      what: 'GitHub built Resque, a Redis-backed library for creating background jobs, placing them on multiple queues and processing them later. The 2009 post lists the systems GitHub had used before (SQS, Starling, ActiveMessaging, BackgroundJob, DelayedJob, beanstalkd), each replaced on hitting a limitation, and notes that BackgroundJob’s priority levels let repository-create and fork jobs run faster than cache-warming jobs.',
      source: { title: 'GitHub Blog: Introducing Resque', url: 'https://github.blog/news-insights/the-library/introducing-resque/' },
    },
  ],
  lab: {
    title: 'Six worker-pool decisions in a discrete-event simulator',
    goal: 'Simulate a worker pool to see how worker count, prefetch, priority rules, tenant fairness, shutdown grace and autoscaling limits change waits, kills and drain times. Made-up workloads in a simplified model, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'worker_lab.py',
      code: `# worker_lab.py - six worker-pool decisions in a tiny discrete-event simulator.
# Standard library only. Numbers come from a simplified model, not a benchmark.
import heapq
import math
import random
from collections import deque


def pct(xs, p):
    xs = sorted(xs)
    return xs[min(len(xs) - 1, int(p * len(xs)))]


def run_pool(jobs, workers, pick):
    # jobs: list of dicts sorted by arrival; pick(queues) removes and returns one job
    free = [0.0] * workers
    heapq.heapify(free)
    queues = {}
    i, n, done = 0, len(jobs), 0
    while done < n:
        f = heapq.heappop(free)
        while i < n and jobs[i]['arr'] <= f:
            queues.setdefault(jobs[i]['q'], deque()).append(jobs[i])
            i += 1
        if not any(queues.values()):
            f = jobs[i]['arr']
            while i < n and jobs[i]['arr'] <= f:
                queues.setdefault(jobs[i]['q'], deque()).append(jobs[i])
                i += 1
        job = pick(queues)
        job['wait'] = f - job['arr']
        heapq.heappush(free, f + job['svc'])
        done += 1
    return jobs


def fifo(queues):
    best = min((q for q in queues.values() if q), key=lambda q: q[0]['arr'])
    return best.popleft()


def poisson_jobs(rng, rate, seconds, svc, q='main'):
    t, out = 0.0, []
    while True:
        t += rng.expovariate(rate)
        if t >= seconds:
            return out
        out.append({'arr': t, 'svc': svc(rng), 'q': q})


print('1) 200 jobs/s, 50 ms each: Little says 10 busy workers on average')
for w in (8, 10, 12, 16):
    rng = random.Random(1)
    jobs = run_pool(poisson_jobs(rng, 200, 300, lambda r: r.expovariate(20)), w, fifo)
    waits = [j['wait'] for j in jobs]
    print('workers %2d: offered load %3d%%, p50 wait %7.3f s, p99 wait %7.3f s' % (w, round(1000 / w), pct(waits, 0.5), pct(waits, 0.99)))


print()
print('2) 4 workers, 50 jobs/s, 1% of jobs take 3 s, the rest 20 ms; broker pushes up to N unacked')
for prefetch in (1, 10, 100):
    rng = random.Random(2)
    jobs = poisson_jobs(rng, 50, 400, lambda r: 3.0 if r.random() < 0.01 else 0.02)
    events = [(j['arr'], k, 'arr', k) for k, j in enumerate(jobs)]
    heapq.heapify(events)
    bufs = [deque() for _ in range(4)]
    busy = [False] * 4
    broker = deque()
    seq = len(jobs)
    rr = 0

    def start(w, t):
        global seq
        j = bufs[w].popleft()
        j['wait'] = t - j['arr']
        busy[w] = True
        seq += 1
        heapq.heappush(events, (t + j['svc'], seq, 'fin', w))

    def dispatch(t):
        global rr
        while broker:
            for step in range(4):
                w = (rr + step) % 4
                if len(bufs[w]) + busy[w] < prefetch:
                    break
            else:
                return
            rr = (w + 1) % 4
            bufs[w].append(broker.popleft())
            if not busy[w]:
                start(w, t)

    while events:
        t, _, kind, x = heapq.heappop(events)
        if kind == 'arr':
            broker.append(jobs[x])
        else:
            busy[x] = False
            if bufs[x]:
                start(x, t)
        dispatch(t)
    waits = [j['wait'] for j in jobs if j['svc'] < 1]
    print('prefetch %3d: fast jobs p50 wait %6.3f s, p99 wait %6.3f s, max %6.2f s' % (prefetch, pct(waits, 0.5), pct(waits, 0.99), max(waits)))


print()
print('3) 10 workers x 20 jobs/s = 200/s capacity; high 190/s + low 40/s arrive for 120 s')
for name in ('strict', 'weighted 3:1'):
    rng = random.Random(3)
    jobs = poisson_jobs(rng, 190, 120, lambda r: 0.05, 'high') + poisson_jobs(rng, 40, 120, lambda r: 0.05, 'low')
    jobs.sort(key=lambda j: j['arr'])
    prng = random.Random(30)

    def pick(queues):
        h, lo = queues.get('high'), queues.get('low')
        if name == 'strict' or not (h and lo):
            return (h if h else lo).popleft()
        return (h if prng.random() < 0.75 else lo).popleft()

    run_pool(jobs, 10, pick)
    for q in ('high', 'low'):
        ws = [j['wait'] for j in jobs if j['q'] == q]
        early = sum(1 for j in jobs if j['q'] == q and j['arr'] + j['wait'] < 120)
        print('%-12s %-4s: started within 120 s %5d of %5d, p99 wait %6.1f s' % (name, q, early, len(ws), pct(ws, 0.99)))


print()
print('4) 10 tenants x 15 jobs/s; tenant T0 dumps 5,000 jobs at t=10 s; 10 workers, 50 ms each')
for name in ('FIFO', 'round-robin per tenant'):
    rng = random.Random(4)
    jobs = []
    for k in range(10):
        jobs += poisson_jobs(rng, 15, 120, lambda r: 0.05, 'T%d' % k)
    jobs += [{'arr': 10.0, 'svc': 0.05, 'q': 'T0', 'flood': True} for _ in range(5000)]
    jobs.sort(key=lambda j: j['arr'])
    order = deque('T%d' % k for k in range(10))

    def rr_pick(queues):
        while True:
            q = order[0]
            order.rotate(-1)
            if queues.get(q):
                return queues[q].popleft()

    run_pool(jobs, 10, fifo if name == 'FIFO' else rr_pick)
    quiet = [j['wait'] for j in jobs if j['q'] != 'T0']
    flood = max(j['arr'] + j['wait'] for j in jobs if j.get('flood'))
    print('%-22s: other tenants p99 wait %6.2f s, max %6.2f s; flood finished at %5.1f s' % (name, pct(quiet, 0.99), max(quiet), flood))


print()
print('5) Rolling deploy: SIGTERM hits 2,000 busy workers; 90% jobs 1-10 s, 9% 10-60 s, 1% 60-300 s')
rng = random.Random(5)
remaining = []
for _ in range(2000):
    t, stop = 0.0, rng.uniform(600, 3600)
    while True:
        u = rng.random()
        d = rng.uniform(1, 10) if u < 0.9 else rng.uniform(10, 60) if u < 0.99 else rng.uniform(60, 300)
        if t + d > stop:
            remaining.append((t + d - stop, stop - t))
            break
        t += d
for label, grace, ckpt in (('grace 10 s', 10, 0), ('grace 30 s (k8s default)', 30, 0), ('grace 90 s', 90, 0), ('grace 30 s + checkpoint 15 s', 30, 15)):
    killed = [(r, e) for r, e in remaining if r > grace]
    lost = sum(min(e, ckpt) if ckpt else e for r, e in killed)
    print('%-29s: jobs killed mid-run %4d, work redone %7.0f s' % (label, len(killed), lost))


print()
print('6) Outage left 180,000 jobs queued; 200 jobs/s keep arriving; 20 jobs/s per worker; DB caps 600 jobs/s')
for cap in (12, 30, 100):
    backlog, ready, pending, t, peak = 180000.0, 12, [], 0, 12
    while backlog > 0 and t < 6 * 3600:
        if t % 30 == 0:
            want = min(cap, max(12, math.ceil(backlog / 1000.0)))
            pending.append((t + 60, want))
        while pending and pending[0][0] <= t:
            ready = pending.pop(0)[1]
        peak = max(peak, ready)
        backlog += 200 - min(ready * 20, 600)
        t += 1
    print('max workers %3d: backlog drained in %5.1f min, peak workers %3d, useful peak %2d' % (cap, t / 60.0, peak, min(peak, 30)))
print('done')`,
    },
    run: 'python3 worker_lab.py',
    expect: [
      'workers 10: offered load 100%',
      'workers 12: offered load  83%',
      'prefetch   1: fast jobs p50 wait  0.000 s, p99 wait  1.808 s',
      'prefetch 100: fast jobs p50 wait  0.000 s, p99 wait  9.665 s',
      'strict       low : started within 120 s  1172 of  4797',
      'weighted 3:1 low : started within 120 s  4795 of  4797',
      'FIFO                  : other tenants p99 wait  24.62 s',
      'round-robin per tenant: other tenants p99 wait   0.09 s',
      'grace 30 s (k8s default)     : jobs killed mid-run  482',
      'max workers  30: backlog drained in   8.4 min',
      'max workers 100: backlog drained in   8.4 min',
      'done',
    ],
    sample: `1) 200 jobs/s, 50 ms each: Little says 10 busy workers on average
workers  8: offered load 125%, p50 wait  35.902 s, p99 wait  73.405 s
workers 10: offered load 100%, p50 wait   0.470 s, p99 wait   1.825 s
workers 12: offered load  83%, p50 wait   0.000 s, p99 wait   0.074 s
workers 16: offered load  62%, p50 wait   0.000 s, p99 wait   0.012 s

2) 4 workers, 50 jobs/s, 1% of jobs take 3 s, the rest 20 ms; broker pushes up to N unacked
prefetch   1: fast jobs p50 wait  0.000 s, p99 wait  1.808 s, max   3.29 s
prefetch  10: fast jobs p50 wait  0.000 s, p99 wait  3.511 s, max   6.18 s
prefetch 100: fast jobs p50 wait  0.000 s, p99 wait  9.665 s, max  15.98 s

3) 10 workers x 20 jobs/s = 200/s capacity; high 190/s + low 40/s arrive for 120 s
strict       high: started within 120 s 22818 of 22829, p99 wait    0.2 s
strict       low : started within 120 s  1172 of  4797, p99 wait   89.8 s
weighted 3:1 high: started within 120 s 19195 of 22829, p99 wait   18.8 s
weighted 3:1 low : started within 120 s  4795 of  4797, p99 wait    0.4 s

4) 10 tenants x 15 jobs/s; tenant T0 dumps 5,000 jobs at t=10 s; 10 workers, 50 ms each
FIFO                  : other tenants p99 wait  24.62 s, max  24.99 s; flood finished at  35.0 s
round-robin per tenant: other tenants p99 wait   0.09 s, max   0.19 s; flood finished at  86.6 s

5) Rolling deploy: SIGTERM hits 2,000 busy workers; 90% jobs 1-10 s, 9% 10-60 s, 1% 60-300 s
grace 10 s                   : jobs killed mid-run  806, work redone   41588 s
grace 30 s (k8s default)     : jobs killed mid-run  482, work redone   28300 s
grace 90 s                   : jobs killed mid-run  192, work redone   13584 s
grace 30 s + checkpoint 15 s : jobs killed mid-run  482, work redone    5868 s

6) Outage left 180,000 jobs queued; 200 jobs/s keep arriving; 20 jobs/s per worker; DB caps 600 jobs/s
max workers  12: backlog drained in  75.0 min, peak workers  12, useful peak 12
max workers  30: backlog drained in   8.4 min, peak workers  30, useful peak 30
max workers 100: backlog drained in   8.4 min, peak workers 100, useful peak 30
done`,
    observe: [
      'Little’s law says 10 busy workers, but at exactly 10 the queue has no slack (p99 1.8 s and growing); 12 workers at 83% load bring p99 wait to 0.074 s. Size for headroom, not the average.',
      'With 1% slow jobs, raising prefetch from 1 to 100 pushes fast-job p99 wait from 1.8 s to 9.7 s: fast jobs sit in the buffer of a worker busy with a slow one.',
      'Strict priority starts only 1,172 of 4,797 low jobs within 120 s when high load is 95% of capacity; weights of 3:1 start nearly all of them but high-priority p99 wait rises to 18.8 s.',
      'A 5,000-job flood from one tenant gives everyone else a 24.62 s p99 wait under FIFO and 0.09 s under per-tenant round-robin; the flood itself takes longer to finish.',
      'A 30-second grace period kills 482 of 2,000 busy workers’ jobs; 90 s kills 192; checkpoints every 15 s cut redone work from 28,300 s to 5,868 s without changing the kill count.',
      'Going from 12 to 30 workers drains the backlog in 8.4 min instead of 75; going to 100 adds 70 pods and no speed, because the database caps throughput at 600 jobs/s.',
    ],
    tryNext: [
      'In section 1, change the service rate `20` to `10` (100 ms jobs) and find the smallest worker count with p99 wait under 0.1 s.',
      'In section 2, change the slow-job chance `0.01` to `0.001` and see how much prefetch hurts now.',
      'In section 3, try weights 9:1 by changing `0.75` to `0.9` and compare both queues’ p99 waits.',
      'In section 6, raise the DB cap `600` to `1200` and the worker cap to 60; see how the drain time changes.',
    ],
    realTool: {
      title: 'Optional: a reliable Redis queue by hand (LMOVE pattern)',
      prereqs: ['Docker.', 'Port 6379 free.'],
      files: [
        {
          name: 'reliable.redis',
          lang: 'text',
          code: `RPUSH jobs job1 job2 job3
LMOVE jobs processing LEFT RIGHT
LREM processing 1 job1
LMOVE jobs processing LEFT RIGHT
LRANGE processing 0 -1
LMOVE processing jobs RIGHT LEFT
LRANGE jobs 0 -1`,
        },
      ],
      run: ['docker run -d --name rq -p 6379:6379 redis:7', 'docker exec -i rq redis-cli < reliable.redis', 'docker rm -f rq'],
      expected: [
        'The first `LMOVE` returns `job1`, moving it to the `processing` list; `LREM` (the ack) returns `1`.',
        'The second `LMOVE` returns `job2`; with no ack it stays in `processing`, as if the worker crashed.',
        'Moving it back with `LMOVE processing jobs RIGHT LEFT` (what a reaper does) leaves `jobs` as `job2`, `job3`: the job is retried, not lost.',
      ],
    },
  },
  math: {
    question:
      'A notification service peaks at 1,200 jobs/s; each job takes 80 ms on average and is I/O-bound. Each worker pod runs 10 threads and you target 70% utilisation. How many pods do you need, and after a 20-minute outage how long does the backlog take to drain with 40 pods?',
    assumptions: [
      'Jobs keep arriving at 1,200/s during and after the outage, and none are dropped.',
      'During the drain all 40 pods run at full utilisation with no extra latency from downstreams (assumption to check).',
      'Each job makes 2 database writes.',
    ],
    steps: [
      { say: 'Busy slots on average (Little’s law)', expr: '1200 * 0.08', value: 96, unit: 'slots' },
      { say: 'Slots at 70% utilisation', expr: 's1 / 0.7', value: 137.14, unit: 'slots' },
      { say: 'Pods at 10 threads each (round up to 14)', expr: 's2 / 10', value: 13.71, unit: 'pods' },
      { say: 'Backlog after 20 minutes of outage', expr: '1200 * 20 * 60', value: 1440000, unit: 'jobs' },
      { say: 'Capacity of 40 pods at full utilisation', expr: '40 * 10 / 0.08', value: 5000, unit: 'jobs/s' },
      { say: 'Net drain rate', expr: 's5 - 1200', value: 3800, unit: 'jobs/s' },
      { say: 'Drain time', expr: 's4 / s6 / 60', value: 6.32, unit: 'minutes' },
      { say: 'Database writes during the drain', expr: 's5 * 2', value: 10000, unit: 'writes/s' },
    ],
    answer:
      'About **14 pods** in steady state. With 40 pods the 1.44 million-job backlog drains in about **6.3 minutes**, but only if the database can take about **10,000 writes/s**, roughly 4x its normal 2,400. If it cannot, cap workers or rate-limit the drain and accept a longer catch-up.',
    sanity:
      'Little’s law gives the average only; the 70% target leaves room for bursts and slow jobs. The drain estimate is a lower bound: in practice downstream latency rises as load rises, which lowers per-pod throughput.',
  },
  practice: [
    {
      q: 'Jobs take 20 ms to 10 minutes. Workers use RabbitMQ with prefetch 200 and p99 wait is minutes while many workers are idle. First fix?',
      options: ['Add more workers', 'Set prefetch to 1 or move long jobs to their own queue', 'Increase the visibility timeout', 'Switch to strict priority'],
      answer: 1,
      why: 'Large prefetch traps fast jobs behind slow ones in a busy worker’s buffer; prefetch 1 or a separate queue keeps them shared.',
    },
    {
      q: 'Updates for each account must be applied in order, at 50,000 per second. Which distribution fits?',
      options: [
        'Competing consumers on one shared queue',
        'Partitioned consumers keyed by account id',
        'Strict priority queues',
        'Serverless with maximum concurrency 1,000',
      ],
      answer: 1,
      why: 'Partitioning by account keeps per-account order and still scales across partitions.',
    },
    {
      q: 'Pods are killed during deploys and some 5-minute reports restart. Grace period is the default. What is the best change?',
      options: [
        'Raise the grace period above the long-job tail and checkpoint long reports',
        'Disable SIGTERM handling',
        'Lower the visibility timeout',
        'Increase prefetch',
      ],
      answer: 0,
      why: 'Kubernetes defaults to 30 seconds; jobs longer than the grace are killed unless the grace covers them or they can resume.',
    },
    {
      q: 'Autoscaling from 30 to 100 workers did not speed up the drain, and DB CPU is at 100%. What next?',
      options: ['Scale to 200 workers', 'Cap workers or add a DB rate limit and fix the DB bottleneck', 'Use strict priority', 'Increase batch size of acks'],
      answer: 1,
      why: 'Throughput is bounded by the database; extra workers only add contention. Scale or protect the bottleneck instead.',
    },
  ],
  rapidFire: [
    {
      q: 'How many workers do I need?',
      a: 'Little’s law: arrival rate x time per job gives busy slots; divide by a target utilisation (often 60–80%) for headroom, then by slots per worker.',
    },
    {
      q: 'Why must job handlers be idempotent?',
      a: 'Queues deliver at least once: crashes, lease expiry and shutdown kills cause redelivery, so a job can run twice.',
    },
    {
      q: 'What should a worker do on SIGTERM?',
      a: 'Stop fetching, finish in-flight jobs within the grace period, ack them, and exit; anything unfinished must be safe to retry.',
    },
    {
      q: 'Strict or weighted priority?',
      a: 'Strict when urgent work must never wait behind bulk work and capacity leaves room for low priority; weighted when every queue must progress.',
    },
    {
      q: 'What metric should drive autoscaling?',
      a: 'Backlog per worker or oldest-job age, capped by downstream capacity; CPU is misleading for I/O-bound jobs.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the background job system for an e-commerce site: order confirmation emails, invoice PDFs and search-index updates.',
      level: 'SDE-2',
      clarify: [
        'Peak orders per second, and how quickly must each job type complete (email in seconds, PDF in minutes)?',
        'Do index updates for the same product need to be applied in order?',
        'Which job types are allowed to be delayed during a sale?',
      ],
      estimate: [
        'Assume 500 orders/s peak, 3 jobs per order = 1,500 jobs/s.',
        'Email 100 ms, PDF 2 s, index 20 ms: busy slots = 500 x 0.1 + 500 x 2 + 500 x 0.02 = 1,060; at 70% utilisation about 1,500 slots.',
      ],
      design: [
        'Three queues and three worker pools: emails (I/O, threads), PDFs (CPU, processes, prefetch 1), index updates (partitioned by product id for order).',
        'Workers pull with long polling, run idempotent handlers keyed by order id, ack after success.',
        'Retries with jittered backoff, DLQ after 5 attempts, alerts on DLQ depth and oldest-job age per queue.',
        'KEDA scales each pool on backlog per pod with a max set from SMTP and search-cluster limits.',
        'Graceful shutdown with a grace period above the PDF p99 duration.',
      ],
      failures: [
        'Email provider down: jobs back off and wait; fresh emails resume first when it recovers because retries go to a delayed set.',
        'One malformed order crashes PDF workers: receive limit sends it to the DLQ instead of crash-looping the pool.',
      ],
      tradeoffs: [
        'Separate pools cost more idle capacity but stop slow PDFs delaying emails.',
        'Partitioned index updates keep order but cap parallelism at the partition count.',
      ],
      diagram: {
        title: 'Three queues, three pools',
        alt: 'The order service enqueues to three queues: email, PDF and index. Each has its own worker pool sized for its job type, scaled by KEDA, with failures going to a shared dead-letter queue.',
        art: `
 order svc --> [email q] --> email pool (threads)  --> SMTP
           --> [pdf q]   --> pdf pool (procs, N=1) --> S3
           --> [index p0..p7] --> index consumers  --> search
 each pool: KEDA on backlog, max = downstream limit
 failures (attempts > 5) --> DLQ --> alert, redrive
`,
      },
      signal: 'Separates job types by duration and ordering needs, sizes pools with Little’s law, and ties autoscaling limits to downstream capacity.',
    },
    {
      prompt:
        'A multi-tenant SaaS runs one shared worker fleet. A large customer’s bulk import delayed every other customer’s webhooks by 40 minutes. Redesign the scheduling.',
      level: 'SDE-3',
      clarify: [
        'How many tenants, and how skewed is volume (top 1% share)?',
        'What latency SLO do webhooks have vs imports?',
        'Are there contractual tiers (paid priority) to honour?',
      ],
      estimate: [
        'Assume 20,000 tenants, steady 3,000 jobs/s, and a single import of 5 million jobs.',
        'At 3,000 jobs/s capacity with FIFO, 5 million jobs ahead of a webhook is about 28 minutes of delay.',
      ],
      design: [
        'Split by job class: interactive (webhooks) and bulk (imports) queues with weighted picks (e.g. 4:1) and a minimum pool for each.',
        'Within each class, fair scheduling by tenant: a ready-set of tenants with work, picked round-robin, with an in-flight cap per tenant.',
        'Per-tenant and per-downstream rate limits, so an import cannot exhaust the shared database.',
        'Dedicated pools for the few tenants whose volume justifies isolation; route them by tenant id.',
        'SLO alerts on oldest-job age per class and per top tenant.',
      ],
      failures: [
        'Scheduler hot spot from scanning many tenants: keep an active-tenant list instead of scanning all.',
        'In-flight caps leak when a worker dies: tie cap counters to job leases so they expire too.',
        'Big tenant complains about slower imports: expose progress and offer a dedicated pool tier.',
      ],
      tradeoffs: [
        'Fairness costs throughput for the biggest tenant and adds scheduler complexity.',
        'Dedicated pools give isolation but waste capacity when idle.',
        'Weights protect webhooks while still letting imports use spare capacity.',
      ],
      signal: 'Quantifies the head-of-line delay, separates job classes, adds per-tenant fairness and caps, and backs it with per-class SLO alerts.',
    },
  ],
  sources: [
    { title: 'Slack Engineering: Scaling Slack’s Job Queue', url: 'https://slack.engineering/scaling-slacks-job-queue/' },
    { title: 'GitHub Blog: Introducing Resque', url: 'https://github.blog/news-insights/the-library/introducing-resque/' },
    {
      title: 'Microsoft Azure Architecture Center: Competing Consumers pattern',
      url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers',
    },
    {
      title: 'Microsoft Azure Architecture Center: Priority Queue pattern',
      url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue',
    },
    { title: 'RabbitMQ: Consumer Prefetch', url: 'https://www.rabbitmq.com/docs/consumer-prefetch' },
    { title: 'RabbitMQ: Consumer Acknowledgements and Publisher Confirms', url: 'https://www.rabbitmq.com/docs/confirms' },
    { title: 'Celery: Optimizing (prefetch limits)', url: 'https://docs.celeryq.dev/en/stable/userguide/optimizing.html' },
    { title: 'Celery: Workers guide (shutdown)', url: 'https://docs.celeryq.dev/en/stable/userguide/workers.html' },
    { title: 'Sidekiq wiki: Signals', url: 'https://github.com/sidekiq/sidekiq/wiki/Signals' },
    { title: 'Sidekiq wiki: Advanced Options (queues, weights, concurrency)', url: 'https://github.com/sidekiq/sidekiq/wiki/Advanced-Options' },
    { title: 'Amazon SQS: visibility timeout', url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html' },
    { title: 'AWS Lambda: scaling behaviour for SQS event source mappings', url: 'https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html' },
    { title: 'KEDA: AWS SQS Queue scaler', url: 'https://keda.sh/docs/latest/scalers/aws-sqs/' },
    { title: 'Kubernetes: Pod lifecycle (termination)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/' },
    { title: 'Confluent Parallel Consumer (README)', url: 'https://github.com/confluentinc/parallel-consumer' },
  ],
};

export default c;
