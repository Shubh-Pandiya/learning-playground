import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'saga',
  covers: ['two-pc'],
  eli5: {
    analogy: 'A travel agent booking a trip with refundable reservations',
    story: [
      'A travel agent books your flight, then a hotel, then a rental car. Each booking is a separate company with its own system. Nobody can make all three bookings happen in one single instant.',
      'If the car company says "sold out", the agent does not leave you with a flight and a hotel you cannot use. The agent cancels the hotel, then cancels the flight. Each cancel is a new action that undoes an earlier one. That is a **saga**: a chain of small, separate steps, each with an "undo" step called a **compensation**.',
      'The old alternative is to ask every company to hold the seat and wait until the agent says "go" for all of them at once. That is **two-phase commit (2PC)**. It is all-or-nothing, but if the agent faints after everyone said "holding", every company keeps the seats locked and waits.',
      'Sagas trade that all-or-nothing moment for availability: each company keeps working on its own. The price is that, for a short time, you can see a half-finished trip, so the design must expect it.',
    ],
    mapping: [
      { everyday: 'Each booking with one company', technical: 'A **local transaction** in one service and its own database (ACID inside that service only).' },
      {
        everyday: 'Cancelling the hotel because the car failed',
        technical: 'A **compensating transaction** that semantically undoes an earlier committed step.',
      },
      {
        everyday: 'The agent with the checklist',
        technical: 'An **orchestrator** (Temporal workflow, Step Functions state machine) that sends commands and tracks state.',
      },
      {
        everyday: 'Companies phoning each other: "flight booked, your turn"',
        technical: '**Choreography**: each service reacts to the previous service’s event, with no central coordinator.',
      },
      {
        everyday: 'Paying the non-refundable deposit',
        technical: 'The **pivot transaction**: after it succeeds the saga only moves forward and stops compensating.',
      },
      {
        everyday: 'Everyone holds seats until the agent says go',
        technical: '**Two-phase commit**: participants prepare, hold locks and wait for the coordinator’s decision.',
      },
    ],
    terms: [
      {
        term: 'Saga',
        means: 'A business operation split into a sequence of local transactions, where failure is handled by compensations or by retrying forward.',
      },
      {
        term: 'Compensation',
        means: 'A new transaction that cancels the business effect of an earlier one, such as a refund for a charge. It is not a database rollback.',
      },
      { term: 'Pivot transaction', means: 'The go/no-go step. Steps before it can be compensated; steps after it must be retried until they succeed.' },
      { term: 'Orchestration', means: 'One component tells each participant what to do next and records the saga’s state.' },
      { term: 'Choreography', means: 'Participants publish events and subscribe to each other’s events; the flow is spread across services.' },
      { term: 'Transactional outbox', means: 'A table written in the same local transaction as the business change, so the outgoing message cannot be lost.' },
      {
        term: 'Countermeasure',
        means: 'A design technique (semantic lock, commutative update, re-read) that hides the missing isolation between concurrent sagas.',
      },
      { term: 'In-doubt (2PC)', means: 'A participant that voted yes and now must wait, holding locks, until it learns the coordinator’s decision.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One orchestrated order saga, including a failure',
      alt: 'The orchestrator stores saga state and an outbox command in one transaction, then sends commands to Order, Stock and Payment. Payment declines, so the orchestrator runs compensations in reverse: release stock, then cancel the order.',
      art: `
 client --POST /orders--> Orchestrator
   1 tx{ saga=STARTED, outbox: CreateOrder }
   2 relay --CreateOrder--> Order svc  : order PENDING
   3 <-- OrderCreated (reply, deduped by saga_id+step)
   4 tx{ saga=STOCK, outbox: Reserve } --> Stock svc
   5 <-- Reserved
   6 --Charge(key=saga_id:charge)--> Payment (pivot)
   7 <-- Declined
   8 compensate in reverse order:
       --Release--> Stock     <-- Released
       --Cancel---> Order     <-- Cancelled
   9 saga=COMPENSATED ; client sees "payment failed"
 every arrow = at-least-once message; every handler
 is idempotent; every wait has a durable timer
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A saga instance is a row or an event history: `saga(id, type, state, step, data, version, deadline)`. The orchestrator advances it with optimistic concurrency (`UPDATE ... WHERE version = n`) so two workers cannot move the same saga. A compensation log lists completed compensatable steps so undo runs in reverse and only for steps that happened.',
      },
      {
        layer: 'Disk',
        detail:
          'Every step costs at least one durable write in the orchestrator (state + outbox row in one transaction) and one in the participant (business change + processed-message key). Durable-execution engines append each event to a history; Temporal caps one workflow’s history at 51,200 events or 50 MB, and Step Functions Standard at 25,000 events, so very long loops must start a fresh execution.',
      },
      {
        layer: 'Network',
        detail:
          'Commands and replies travel through a broker or task queue with at-least-once delivery. A lost reply is indistinguishable from a slow participant, so the orchestrator retries with the same idempotency key and, on timeout, first **queries** the participant before deciding to compensate.',
      },
      {
        layer: 'Protocol',
        detail:
          '2PC uses prepare/vote then commit/abort, with prepare records fsynced so a participant’s promise survives a crash (Postgres `PREPARE TRANSACTION`, MySQL `XA PREPARE`). A saga has no global commit point: it gives atomicity of the business outcome eventually, but no isolation between concurrent sagas.',
      },
      {
        layer: 'Control plane',
        detail:
          'Timers (payment deadline, overall saga deadline), retry policies and visibility (which sagas are stuck in which state) live in the orchestrator or workflow engine. Operators need tools to retry, skip, or manually compensate a parked saga.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Coordination styles: who decides the next step',
      intro:
        'Every saga needs something that knows the next step and what to undo. That knowledge can live in one orchestrator, be spread across services as event reactions, or travel inside the message itself.',
      strategies: [
        {
          name: 'Orchestration (central coordinator)',
          plain: 'One component holds the plan, tells each service what to do, and decides when to undo.',
          how: [
            'The orchestrator persists the saga state and the next command in one local transaction (outbox).',
            'It sends a command to a participant and waits for a reply event.',
            'On success it moves to the next step; on failure it sends compensations in reverse order.',
            'Durable timers fire if a reply never comes.',
          ],
          diagram: {
            title: 'Orchestrated saga',
            alt: 'An orchestrator in the middle sends commands to Order, Stock and Payment services and receives a reply from each. All flow logic sits in the orchestrator.',
            art: `
             +---------------+
   cmd/reply | Orchestrator  |  state: STOCK_RESERVED
     .-------|  (saga log)   |-------.
     |       +-------+-------+       |
     v               v               v
 [Order svc]    [Stock svc]    [Payment svc]
  local tx       local tx       local tx
 flow lives in ONE place: easy to read, test, trace
`,
          },
          pros: [
            'The whole flow is in one place: easy to reason about, version and test.',
            'Timeouts, retries and compensation order are explicit.',
            'Participants stay simple; they only know their own commands.',
          ],
          cons: [
            'The orchestrator is extra infrastructure that must be durable and highly available.',
            'Risk of a "god service" that accumulates business logic from other teams.',
          ],
          useCases: [
            'Checkout with 4+ steps: order, stock, payment, shipping, notification.',
            'Long-running processes with human waits (KYC review, loan approval).',
            'Media pipelines with branching (Netflix Conductor was built for content ingest and encoding flows).',
          ],
          avoidWhen: 'The flow is two steps with one simple failure path; a single event and one reaction is simpler.',
        },
        {
          name: 'Choreography (event-driven)',
          plain: 'Each service does its part when it hears an event, then announces what it did.',
          how: [
            'Service A commits its change and an outbox event, e.g. `OrderCreated`.',
            'Service B subscribes, does its local transaction, and emits `StockReserved` or `StockFailed`.',
            'Failure events trigger compensations in services that already acted.',
          ],
          diagram: {
            title: 'Choreographed saga',
            alt: 'Order emits OrderCreated, Stock reacts and emits StockReserved, Payment reacts and emits PaymentDeclined, which makes Stock release and Order cancel. There is no central component.',
            art: `
 [Order] --OrderCreated--> [Stock] --Reserved--> [Payment]
    ^                         ^                       |
    |                         '---PaymentDeclined-----+
    '----------------------PaymentDeclined------------'
 Stock: release reservation   Order: mark CANCELLED
 the flow is implicit: read 3 codebases to see it
`,
          },
          pros: [
            'No central component to run or scale.',
            'Loose coupling: services only share event contracts.',
            'Natural fit when an event bus (Kafka, SNS/SQS) already exists.',
          ],
          cons: [
            'The flow is implicit; answering "where is order 42 stuck?" needs tracing across services.',
            'Adding a step means changing several services; cycles and cascades are easy to create.',
            'Compensation logic is spread out and hard to test end-to-end.',
          ],
          useCases: [
            'Two or three steps owned by different teams, e.g. order placed then loyalty points granted.',
            'Fan-out reactions where order does not matter (send email, update search, analytics).',
          ],
          avoidWhen: 'The flow has more than a few steps, branches, or deadlines; Netflix reported pub/sub choreography made flows hard to adapt and observe.',
        },
        {
          name: 'Routing slip',
          plain: 'The message carries its own itinerary: a list of steps, and each step passes it to the next.',
          how: [
            'The initiator builds a slip: an ordered list of activities and their arguments.',
            'Each activity executes, records undo data in the slip’s log, and forwards the slip.',
            'On failure, the slip is sent backwards and each completed activity runs its compensation from the log.',
          ],
          diagram: {
            title: 'Routing slip (MassTransit Courier style)',
            alt: 'A slip listing reserve, charge and ship travels from activity to activity. Each adds an entry to the log. When ship fails, the slip goes back and each earlier activity compensates.',
            art: `
 slip: [reserve, charge, ship]   log: []
   -> reserve OK   log: [reserve(id=9)]
   -> charge  OK   log: [reserve(9), charge(tx=77)]
   -> ship    FAIL
   <- charge  compensate(tx=77)   refund
   <- reserve compensate(id=9)    release
`,
          },
          pros: ['No central state store: the slip is the state.', 'Steps can be decided per request (dynamic itineraries).'],
          cons: ['Hard to see in-flight slips; visibility needs extra tracking.', 'Large slips grow messages; no natural place for long human waits.'],
          useCases: [
            'Per-request pipelines with varying steps (document processing, provisioning a tenant).',
            'Teams on MassTransit (.NET) using its routing slip activities with compensation.',
          ],
          avoidWhen: 'You need durable timers, human approvals, or a queryable view of every running instance.',
        },
      ],
    },
    {
      name: 'Atomic commit protocols: the alternatives a saga replaces',
      intro:
        'Interviewers will ask "why not just use a distributed transaction?". These are the protocols that try to give all-or-nothing across participants, and why they usually lose across service boundaries but can win inside one database system.',
      strategies: [
        {
          name: 'Two-phase commit (2PC / XA)',
          plain: 'A coordinator asks everyone "can you commit?", and only if all say yes, tells everyone "commit".',
          how: [
            'Phase 1: coordinator sends `PREPARE`; each participant writes and fsyncs a prepare record, keeps its locks and votes yes or no.',
            'The coordinator fsyncs its decision (commit if all yes, else abort).',
            'Phase 2: coordinator sends the decision; participants commit or roll back and release locks.',
            'If the coordinator dies after votes, yes-voters are **in doubt** and must wait, holding locks.',
          ],
          diagram: {
            title: '2PC and the in-doubt window',
            alt: 'The coordinator sends prepare to two databases, both vote yes and hold locks. The coordinator crashes before sending commit, so both databases wait with rows locked until it recovers.',
            art: `
 coord --PREPARE--> db1  db2   (write+fsync, keep locks)
       <--YES------ db1  db2
 coord: log COMMIT ... *crash*
               db1  db2  IN DOUBT: rows locked,
                         cannot commit or abort alone
 coord recovers -> reads log -> COMMIT -> locks freed
 availability ~ product of all participants
`,
          },
          pros: [
            'Atomic outcome: every participant commits or none does.',
            'Readers never see a half-done transaction (with proper locking).',
            'Mature support: Postgres `PREPARE TRANSACTION`, MySQL `XA`, JTA managers (Narayana, Atomikos).',
          ],
          cons: [
            'Blocking: a coordinator failure leaves locks held for the whole outage.',
            'Availability and latency are the product of all participants (our lab: 4 x 99.9% gives about 99.6%).',
            'Many participants cannot prepare: HTTP APIs, payment gateways, email, most message brokers.',
            'Forgotten prepared transactions hold Postgres’s xmin horizon; Postgres recommends `max_prepared_transactions = 0` unless you use it.',
          ],
          useCases: [
            'Inside one distributed database where participants are replicated groups (Spanner, CockroachDB).',
            'Kafka transactions writing atomically to several partitions.',
            'Legacy app server plus two XA databases in one data centre, low volume.',
          ],
          avoidWhen: 'Participants are independent microservices or external APIs; use a saga with an outbox instead.',
        },
        {
          name: 'Three-phase commit (3PC)',
          plain: 'Adds an extra "pre-commit" round so participants can decide without the coordinator in some crash cases.',
          how: [
            'CanCommit: participants vote, as in 2PC phase 1.',
            'PreCommit: coordinator tells all "we will commit"; participants acknowledge.',
            'DoCommit: coordinator says commit. With timeouts, a participant that saw PreCommit may commit on its own.',
          ],
          diagram: {
            title: '3PC rounds',
            alt: 'Three rounds of messages: can commit, pre-commit, do commit. The extra round removes blocking only if the network never partitions and delays are bounded.',
            art: `
 coord --CanCommit?--> P1 P2 P3   <-- yes yes yes
 coord --PreCommit---> P1 P2 P3   <-- ack ack ack
 coord --DoCommit----> P1 P2 P3   commit
 assumes bounded delays: a network partition can
 still make two sides decide differently
`,
          },
          pros: [
            'Non-blocking for coordinator crashes under a synchronous-network assumption.',
            'Useful to explain why consensus (Paxos/Raft) is the real fix.',
          ],
          cons: ['One more round-trip on every transaction.', 'Unsafe under network partitions and unbounded delays, which real networks have.'],
          useCases: ['Interview and textbook discussion; production systems instead replicate the coordinator with Paxos or Raft.'],
          avoidWhen: 'Always in practice for new designs: prefer replicated 2PC inside a database or a saga across services.',
        },
        {
          name: 'Try-Confirm/Cancel (TCC)',
          plain: 'Every service offers three calls: try to reserve, confirm the reservation, or cancel it.',
          how: [
            'Try: each participant reserves resources in business terms (hold $50, hold 1 seat) with an expiry.',
            'If all tries succeed, the coordinator calls Confirm on each; otherwise Cancel on each.',
            'Confirm and Cancel must be idempotent and retried until they succeed; reservations expire on their own if the coordinator disappears.',
          ],
          diagram: {
            title: 'TCC: business-level two phases',
            alt: 'The coordinator calls try on wallet and seats, which place holds with expiry. All tries succeed, so it calls confirm on both. If one try fails, it calls cancel instead.',
            art: `
 Try:     wallet.hold($50, ttl=10m)   seats.hold(12A)
           ok                          ok
 Confirm: wallet.capture(hold)        seats.book(12A)
 -- if any Try fails --
 Cancel:  wallet.release(hold)        seats.release(12A)
 holds expire by themselves: no DB locks held
`,
          },
          pros: [
            'Isolation in business terms: held resources are invisible to others, unlike a plain saga.',
            'No database locks across the network; holds expire if the coordinator is lost.',
          ],
          cons: [
            'Every participant must implement three operations plus expiry.',
            'Edge cases: Cancel arriving before Try ("empty rollback") and late Try after Cancel ("suspension") must be handled.',
          ],
          useCases: [
            'Payments with authorize then capture or void (card networks work this way).',
            'Seat, ticket and inventory holds; Apache Seata offers a TCC mode.',
          ],
          avoidWhen: 'Participants are third parties that only offer a single "do it" call and no reservation API.',
        },
      ],
    },
    {
      name: 'Recovery and step design: what happens when a step fails',
      intro:
        'A saga is only as good as its step design. You classify each step, order the steps so that failures are cheap, and pick how to recover: go back (compensate) or go forward (retry).',
      strategies: [
        {
          name: 'Compensating transactions (backward recovery)',
          plain: 'When a later step fails, run "undo" actions for the earlier steps, newest first.',
          how: [
            'For every compensatable step define a compensation: reserve → release, charge → refund, create → cancel.',
            'Record each completed step in the compensation log.',
            'On failure, walk the log backwards and run each compensation, retrying until it succeeds.',
            'Make compensations idempotent and commutative with a late original (cancel before reserve must still end cancelled).',
          ],
          diagram: {
            title: 'Backward recovery',
            alt: 'Steps T1, T2 and T3 succeed, T4 fails. The saga runs C3, C2 and C1 in reverse order, ending in a consistent cancelled state.',
            art: `
 forward:  T1 ---> T2 ---> T3 ---> T4 (fails)
                                    |
 backward: C1 <--- C2 <--- C3 <-----'
 T = local tx   C = compensation (semantic undo)
 lab: 512 of 10,000 orders left half-done without C;
      0 with C (814 compensations run)
`,
          },
          pros: ['Ends in a consistent business state without global locks.', 'Each step stays a short local transaction.'],
          cons: [
            'Not a rollback: the effect was visible (an email sent, a hold shown). Some actions cannot be undone, only offset.',
            'Compensations can fail too; they need retries, alerts and a manual path.',
          ],
          useCases: ['Releasing stock and cancelling an order after a payment decline.', 'Cancelling a hotel booking after a flight booking fails.'],
          avoidWhen: 'The step has an irreversible real-world effect (shipping a parcel); move it after the pivot instead.',
        },
        {
          name: 'Forward recovery (retry to completion)',
          plain: 'After the point of no return, do not undo; keep retrying the remaining steps until they finish.',
          how: [
            'Mark steps after the pivot as retriable: they must eventually succeed.',
            'Retry with exponential backoff and jitter and the same idempotency key.',
            'If retries exceed a ceiling, park the saga and alert a human instead of compensating.',
          ],
          diagram: {
            title: 'Forward recovery after the pivot',
            alt: 'After the card is charged, the shipping step fails twice and is retried with backoff until it succeeds. No compensation runs.',
            art: `
 ... charge OK (pivot) --> ship: fail
                           retry +1s : fail
                           retry +4s : OK --> confirm
 never refund just because shipping API was flaky
 lab: 529 shipping retries, 0 refunds
`,
          },
          pros: ['Simple: no undo logic for steps that cannot or should not be undone.', 'Matches business intent once money has moved.'],
          cons: ['A step that never succeeds blocks the saga; needs a ceiling and an escalation path.', 'Requires idempotent participants.'],
          useCases: ['Shipping, sending a receipt, granting loyalty points after a successful charge.'],
          avoidWhen: 'The failure is a business "no" (out of stock) rather than a transient error; that needs backward recovery.',
        },
        {
          name: 'Pivot transaction and step ordering',
          plain: 'Pick one go/no-go step, put everything that can be undone before it and everything that must finish after it.',
          how: [
            'Classify each step: compensatable, pivot, or retriable.',
            'Order compensatable steps so the most likely to fail runs first (cheap failures, fewer compensations).',
            'Put irreversible actions after the pivot (ship, email).',
          ],
          diagram: {
            title: 'Step classes',
            alt: 'Compensatable steps such as fraud check and stock reserve come before the pivot, which is the card charge. Retriable steps such as ship and notify come after it.',
            art: `
 [fraud] -> [reserve] -> (CHARGE) -> [ship] -> [email]
  comp.       comp.        pivot      retry     retry
 comp. = compensatable, retry = retriable
 lab: fraud(10% fail) first  ->  342 compensations
      fraud last             -> 2079 compensations
`,
          },
          pros: ['Turns an unbounded design problem into a checklist.', 'Fewer compensations and fewer visible half-states.'],
          cons: [
            'Business rules sometimes force an order (charge before reserving scarce stock).',
            'Needs agreement with product owners on what is reversible.',
          ],
          useCases: ['Any checkout or booking flow; Microsoft’s saga guidance names compensable, pivot and retryable transactions.'],
          avoidWhen: 'There is no natural point of no return; then every step must be compensatable.',
        },
        {
          name: 'Semantic lock (pending states)',
          plain: 'Mark a record as "in progress" so other sagas know not to trust or reuse it yet.',
          how: [
            'The first step writes a state such as `order.status = PENDING` or `stock.reserved += 1` atomically.',
            'Other sagas and readers treat PENDING as not final (hide it, wait, or reject).',
            'The final step sets APPROVED; the compensation sets CANCELLED and frees the hold.',
          ],
          diagram: {
            title: 'Reserve instead of read-then-write',
            alt: 'Without a lock, 150 sagas read stock 100 and later all decrement, overselling 50. With an atomic reserve, only 100 succeed.',
            art: `
 naive:   read stock=100 ... later stock -= 1   (x150)
          -> lab: oversold 50
 reserve: UPDATE stock SET reserved = reserved + 1
          WHERE id = 7 AND qty - reserved > 0
          -> lab: oversold 0, 50 sagas fail fast
`,
          },
          pros: ['Prevents lost updates and overselling between concurrent sagas.', 'Cheap: one conditional update in the participant.'],
          cons: ['Readers must understand pending states.', 'Abandoned holds need expiry or a deadline compensation.'],
          useCases: ['Stock reservations, seat holds, `PENDING` orders and payments.'],
          avoidWhen: 'The data is append-only and commutative already (counters, ledgers); a lock adds nothing.',
        },
        {
          name: 'Commutative updates',
          plain: 'Design changes so they give the same result in any order, like adding and subtracting amounts.',
          how: [
            'Express steps as deltas (`balance += 50`, ledger entry) instead of absolute writes (`balance = 150`).',
            'Compensations are inverse deltas (`-50`), so they can interleave with other sagas safely.',
            'Use an append-only ledger when you also need an audit trail.',
          ],
          diagram: {
            title: 'Deltas commute, overwrites do not',
            alt: 'Two sagas add and subtract amounts; any order ends at the same balance. With absolute writes, the last writer wins and one update is lost.',
            art: `
 balance=100   saga A: +50   saga B: -30   A undo: -50
 any order  -> 100 + 50 - 30 - 50 = 70   (correct)
 overwrite  -> A writes 150, B writes 70, A undo
               writes 100  -> B's -30 is lost
`,
          },
          pros: ['Removes many isolation anomalies without locks.', 'Ledgers give a natural audit log.'],
          cons: ['Not every operation is a delta (status changes, unique resources).', 'Invariants like "balance never below 0" still need a check.'],
          useCases: ['Wallet balances, loyalty points, inventory counters, double-entry ledgers.'],
          avoidWhen: 'The resource is unique (one seat, one username); use a semantic lock or TCC hold.',
        },
        {
          name: 'Reread value (optimistic check before the pivot)',
          plain: 'Before the irreversible step, check that the data you based your decision on has not changed.',
          how: [
            'Store the version (or value) you read early in the saga.',
            'Just before the pivot, re-read it with `WHERE version = v` or compare the value.',
            'If it changed, abort or restart the saga instead of committing a stale decision.',
          ],
          diagram: {
            title: 'Version check before pivot',
            alt: 'The saga reads the price at version 3, does other steps, then before charging checks that the price is still version 3. Another saga changed it to version 4, so this saga restarts.',
            art: `
 t0 read price v3 ($20)
 t1 ... other steps ...      (admin sets price v4 $25)
 t2 before CHARGE: SELECT ... WHERE version = 3
    -> 0 rows -> restart saga with v4
`,
          },
          pros: ['Catches dirty and stale reads cheaply.', 'No lock held during long saga steps.'],
          cons: ['Restarts waste work under heavy contention.', 'Only protects data you remembered to version.'],
          useCases: ['Price or quote validation before payment; approval flows where a document can be edited meanwhile.'],
          avoidWhen: 'Contention is very high; restarts will dominate, so use a semantic lock instead.',
        },
      ],
    },
    {
      name: 'Reliable execution: making every step happen exactly once in effect',
      intro:
        'Sagas live on at-least-once messaging and crash-prone workers. These building blocks make "state saved, message lost" and "message delivered twice" harmless.',
      strategies: [
        {
          name: 'Transactional outbox',
          plain: 'Write the outgoing message into a table in the same transaction as the data change, then send it from there.',
          how: [
            '`BEGIN; UPDATE saga ...; INSERT INTO outbox(id, aggregate_id, type, payload); COMMIT;`',
            'A relay reads new outbox rows (CDC such as the Debezium Outbox Event Router, or a poller) and publishes them.',
            'The relay may publish twice after a crash, so consumers dedupe on the message id.',
          ],
          diagram: {
            title: 'Outbox relay',
            alt: 'The service writes the saga row and an outbox row in one local transaction. A CDC relay reads the database log and publishes to Kafka, so a crash cannot lose the command.',
            art: `
 service --tx{ saga row + outbox row }--> [ DB ]
                                            | WAL / binlog
                                   [CDC relay: Debezium]
                                            v
                                      [ Kafka topic ]
 no window where state is saved but message lost
`,
          },
          pros: ['Removes the dual-write bug between database and broker.', 'Ordering per aggregate follows commit order (with CDC).'],
          cons: ['Extra table, relay and cleanup job.', 'Publishing is at-least-once; consumers must dedupe.'],
          useCases: ['Every orchestrator and choreographed participant that both writes data and emits a message.'],
          avoidWhen: 'You use a durable-execution engine whose task queue is already the transactional record of the command.',
        },
        {
          name: 'Idempotent participants (dedupe on saga id + step)',
          plain: 'Every command carries a stable key, and a service that sees the same key again returns the first answer.',
          how: [
            'Derive the key from `(saga_id, step)`, never a fresh random value per retry.',
            'Inside the participant’s local transaction, insert the key into a processed-messages table with the result.',
            'If the insert hits the unique constraint, return the stored result and do nothing else.',
            'Pass the same key to external APIs (e.g. a payment provider’s idempotency key header).',
          ],
          diagram: {
            title: 'Dedup inside the local transaction',
            alt: 'The same charge command arrives twice. The first inserts the key and charges. The second finds the key already present and returns the stored result.',
            art: `
 Charge(key=s42:charge) #1 -> tx{ insert key; charge } OK
 Charge(key=s42:charge) #2 -> insert key -> DUPLICATE
                              return stored result
 lab: 404 redeliveries -> 404 double charges without
      dedup, 0 with dedup
`,
          },
          pros: ['Makes retries and redeliveries safe.', 'Simple unique constraint does the work.'],
          cons: ['Processed-key tables grow; need TTL longer than the longest retry horizon.', 'External APIs must support idempotency keys.'],
          useCases: ['Payment, stock and shipping handlers in any saga; see the idem-store component.'],
          avoidWhen: 'The operation is naturally idempotent (set status to CANCELLED); a key adds little.',
        },
        {
          name: 'Durable execution engine (Temporal, Cadence)',
          plain: 'Write the saga as normal code; the engine records every step so the code can resume after crashes.',
          how: [
            'Workflow code calls activities (side effects) with retry policies and timeouts (Start-To-Close, Schedule-To-Close, heartbeat).',
            'The engine appends each decision and result to an event history.',
            'If a worker dies, another replays the code against the history to rebuild state, so workflow code must be deterministic.',
            'Compensations are ordinary code, e.g. a list of undo functions run in a `finally` block on failure.',
          ],
          diagram: {
            title: 'Replay from history',
            alt: 'Workflow code calls reserve and charge. The history records each result. A worker crash happens; a new worker replays the code, skipping completed activities using the recorded results, and continues with ship.',
            art: `
 history: [Started][Reserve OK][Charge OK]
 worker A crashes here --------------------^
 worker B replays code:
   reserve() -> result from history (not re-run)
   charge()  -> result from history (not re-run)
   ship()    -> scheduled for real now
 limit: 51,200 events / 50 MB per Temporal run
`,
          },
          pros: ['Timers, retries, state and visibility come built in.', 'Complex branching and human waits read like normal code.'],
          cons: [
            'Determinism rules: no random, clock or I/O in workflow code; deploys need versioning.',
            'A cluster (or managed service) to operate; history size limits need continue-as-new.',
          ],
          useCases: ['Many long-running sagas across teams; Cadence lists Uber, DoorDash and NetApp as users.'],
          avoidWhen: 'You have one or two simple sagas and a database plus outbox already does the job.',
        },
        {
          name: 'Declarative state machine (Step Functions)',
          plain: 'Describe steps, retries and error handlers in a JSON state machine that a managed service runs.',
          how: [
            'Define states in Amazon States Language; each Task has `Retry` (`IntervalSeconds`, `MaxAttempts`, `BackoffRate`) and `Catch`.',
            'Point each `Catch` at a compensation state, chaining them in reverse.',
            'The service persists state transitions; Standard workflows have a 25,000-event history quota.',
          ],
          diagram: {
            title: 'Catch chain to compensations',
            alt: 'Reserve, then Charge, then Ship. If Charge fails, Catch goes to Release, then Cancel, then a Fail state. If Ship fails after retries, an alert state handles it.',
            art: `
 Reserve --> Charge --> Ship --> Succeed
               | Catch      | Retry x5, then Catch
               v            v
            Release      AlertOps
               |
               v
            CancelOrder --> Fail
`,
          },
          pros: ['No servers or engine to run; visual execution history.', 'Retry and catch are configuration, not code.'],
          cons: ['Complex logic in JSON gets hard to read and test.', 'Vendor lock-in and per-transition cost at high volume.'],
          useCases: ['AWS-native serverless sagas (AWS Prescriptive Guidance shows a Step Functions saga pattern).'],
          avoidWhen: 'You are multi-cloud or the flow needs rich code-level logic; a code-first engine fits better.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Compensating a step that actually succeeded late',
      plain: 'The orchestrator times out waiting for a reply and compensates, but the original step was only slow and completes afterwards.',
      symptom: 'Order shows CANCELLED but the card was charged, or stock released and then reserved again with no owner.',
      detect: 'Count participant actions that arrive after the saga reached a terminal state; reconcile payments and reservations against saga outcomes daily.',
      prevent:
        'On timeout, **query** the participant for the step status before compensating; participants record a tombstone for a cancelled key so a late original becomes a no-op.',
      fix: 'Run the compensation again for late successes (refund, release) using the same idempotency key, and add the tombstone check.',
      diagram: {
        title: 'Timeout is not failure',
        alt: 'The orchestrator times out at 5 seconds and sends a refund, while the charge completes at 7 seconds. Without a tombstone, the charge stands and the customer pays for a cancelled order.',
        art: `
 t=0  Charge(k) ------------> PSP (slow)
 t=5  timeout -> Refund(k) -> PSP: "no charge yet"
 t=7                          PSP: charge succeeds!
 fix: query status first; Refund(k) leaves a
      tombstone so a late Charge(k) is rejected
`,
      },
    },
    {
      name: 'Out-of-order command delivery',
      plain: 'A cancel or compensation arrives at a service before the action it is meant to undo.',
      symptom: 'Release is a no-op ("nothing reserved"), then the delayed Reserve lands and holds stock forever.',
      detect: 'Reservations or holds with no live saga; alert on holds older than the saga deadline.',
      prevent: 'Make compensations record "cancelled" for the key even when nothing exists yet; process per saga in order (partition by `saga_id`).',
      fix: 'Expire orphan holds with a sweeper that checks the saga’s terminal state.',
    },
    {
      name: 'Recovery storm after an orchestrator outage',
      plain: 'While the orchestrator is down, timers and retries pile up; when it returns they all fire at once and overload participants.',
      symptom: 'Minutes after recovery, payment and stock services hit rate limits or time out, causing a second wave of compensations.',
      detect: 'Backlog of due timers and task-queue depth; burst of activity starts per second after a restart.',
      prevent: 'Rate-limit activity dispatch per participant, add jitter to timers, and use circuit breakers on participant calls.',
      fix: 'Throttle the backlog drain and pause non-urgent saga types until queues are back to normal.',
    },
    {
      name: 'Long-lived sagas outlive a contract change',
      plain: 'Sagas started last week are still running when a participant changes its command format or removes a step.',
      symptom: 'Old sagas fail with deserialization errors or call an endpoint that no longer exists.',
      detect: 'Error rate by saga definition version; count of running instances per version before a deploy.',
      prevent: 'Version saga definitions and message schemas; keep old handlers until no instance of that version is running.',
      fix: 'Patch old instances with a migration step or complete them manually, then retire the old version.',
    },
    {
      name: 'Workflow history limit reached',
      plain: 'A saga that loops (polling, many retries, many items) keeps appending events until the engine refuses more.',
      symptom: 'Executions fail suddenly after running fine for days (Step Functions: 25,000 events; Temporal: 51,200 events or 50 MB).',
      detect: 'Track history length per execution and alert at a fraction of the limit (Temporal warns at 10,240 events or 10 MB).',
      prevent: 'Use continue-as-new or child workflows for loops; keep large payloads in storage and pass references.',
      fix: 'Restart affected sagas from their last business state in a new execution.',
    },
    {
      name: 'Forward step that never succeeds',
      plain:
        'After the pivot, a retriable step keeps failing because of a permanent problem (bad address, closed account), so the saga can neither finish nor undo.',
      symptom: 'Sagas stuck in SHIPPING for days with ever-growing retry counts; customers charged but not served.',
      detect: 'Age of the oldest saga per state; retry-attempt histogram; classify errors as transient or permanent.',
      prevent: 'Cap retries for permanent errors and route to a human queue with repair actions (fix address, refund, store credit).',
      fix: 'Bulk-repair tooling: edit the saga data and resume, or run an explicit business remedy.',
    },
  ],
  matrix: {
    caption: 'Saga styles, atomic commit protocols and building blocks compared (relative, typical microservice workloads).',
    rows: [
      {
        strategy: 'Orchestration',
        latency: 'One hop per step via orchestrator',
        consistency: 'Eventual, explicit compensation',
        complexity: 'Medium',
        cost: 'Orchestrator infra',
        bestFor: '4+ steps, branching, deadlines',
      },
      {
        strategy: 'Choreography',
        latency: 'One event hop per step',
        consistency: 'Eventual, implicit flow',
        complexity: 'Low then high',
        cost: 'Uses existing bus',
        bestFor: '2-3 steps, fan-out reactions',
      },
      {
        strategy: 'Routing slip',
        latency: 'One hop per step',
        consistency: 'Eventual, log-driven undo',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Dynamic per-request steps',
      },
      {
        strategy: '2PC / XA',
        latency: '+2 round-trips, locks held',
        consistency: 'Atomic, isolated',
        complexity: 'High ops',
        cost: 'Low throughput, blocking',
        bestFor: 'Inside one DB system',
      },
      {
        strategy: '3PC',
        latency: '+3 round-trips',
        consistency: 'Atomic only without partitions',
        complexity: 'High',
        cost: 'Rarely worth it',
        bestFor: 'Theory, interviews',
      },
      {
        strategy: 'TCC',
        latency: '2 calls per participant',
        consistency: 'Business-level isolation',
        complexity: 'High (3 APIs each)',
        cost: 'Dev effort',
        bestFor: 'Holds: money, seats, stock',
      },
      {
        strategy: 'Backward recovery',
        latency: 'Extra steps on failure',
        consistency: 'Eventual, half-states visible',
        complexity: 'Medium',
        cost: 'Compensation code',
        bestFor: 'Business failures before pivot',
      },
      {
        strategy: 'Forward recovery',
        latency: 'Retries add delay',
        consistency: 'Eventual completion',
        complexity: 'Low',
        cost: 'Retry capacity',
        bestFor: 'Steps after pivot',
      },
      {
        strategy: 'Semantic lock',
        latency: 'One conditional write',
        consistency: 'Prevents lost updates',
        complexity: 'Low',
        cost: 'Expiry sweeper',
        bestFor: 'Scarce resources',
      },
      {
        strategy: 'Commutative updates',
        latency: 'None extra',
        consistency: 'Order-independent',
        complexity: 'Low',
        cost: 'Ledger storage',
        bestFor: 'Balances, counters',
      },
      {
        strategy: 'Transactional outbox',
        latency: 'Relay lag (ms-s)',
        consistency: 'No lost messages',
        complexity: 'Medium',
        cost: 'Table + relay',
        bestFor: 'Any DB + broker write',
      },
      {
        strategy: 'Durable execution',
        latency: 'Engine round-trips per step',
        consistency: 'Eventual, replayable',
        complexity: 'Medium (determinism)',
        cost: 'Cluster or SaaS',
        bestFor: 'Many long sagas',
      },
      {
        strategy: 'Step Functions',
        latency: 'Managed transitions',
        consistency: 'Standard: exactly-once transitions',
        complexity: 'Low-medium',
        cost: 'Per transition',
        bestFor: 'AWS serverless',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      '**2PC picks consistency.** During a partition between coordinator and participants, in-doubt participants cannot decide and keep locks, so the operation becomes unavailable rather than inconsistent.',
      '**Sagas pick availability.** Each service commits locally and keeps serving; the overall result converges later through compensations. You get atomicity of outcome eventually but not isolation (ACD, no I).',
      '**PACELC:** even with no partition, 2PC pays latency for consistency (two round-trips and lock time on every transaction: PC/EC). A saga returns after its first local commit and accepts temporary inconsistency (PA/EL).',
      'Inside a single distributed database (Spanner, CockroachDB) 2PC participants are replicated by Paxos/Raft, so a single machine failure does not block; that is why distributed SQL can use 2PC where microservices should not.',
    ],
  },
  tools: [
    {
      name: 'Temporal',
      type: 'Open source',
      pickWhen: 'Many long-running sagas written as code with retries, timers and visibility; self-host or use Temporal Cloud.',
      avoidWhen: 'Your team cannot accept workflow determinism rules and versioning discipline.',
    },
    {
      name: 'Cadence',
      type: 'Open source',
      pickWhen: 'Same durable-execution model as Temporal, with Cassandra, MySQL or Postgres persistence.',
      avoidWhen: 'You want a managed service with minimal operations.',
    },
    {
      name: 'AWS Step Functions',
      type: 'Managed cloud',
      pickWhen: 'AWS-native serverless flows with `Retry`/`Catch` compensation chains.',
      avoidWhen: 'Very high transition volume (cost) or complex logic that is awkward in JSON.',
    },
    {
      name: 'Netflix Conductor (Orkes)',
      type: 'Open source',
      pickWhen: 'JSON-defined workflows with polling task workers and a UI to inspect flows.',
      avoidWhen: 'You prefer flows as code with compile-time checks.',
    },
    {
      name: 'Camunda 8 (Zeebe)',
      type: 'Commercial',
      pickWhen: 'Business-visible BPMN flows with compensation events and human tasks.',
      avoidWhen: 'Developers own the flow and BPMN modelling is overhead.',
    },
    {
      name: 'Axon Framework / Eventuate Tram Sagas',
      type: 'Library',
      pickWhen: 'JVM services that want sagas inside the application with event sourcing or outbox messaging.',
      avoidWhen: 'Polyglot fleet; a language-neutral engine is easier.',
    },
    {
      name: 'MassTransit',
      type: 'Library',
      pickWhen: '.NET services: state-machine sagas or routing slips with compensation.',
      avoidWhen: 'Non-.NET services make up most of the flow.',
    },
    {
      name: 'Apache Seata',
      type: 'Open source',
      pickWhen: 'Java microservices that want AT, TCC, Saga or XA transaction modes from one framework.',
      avoidWhen: 'Participants are external APIs that cannot join its protocol.',
    },
    {
      name: 'Debezium Outbox Event Router',
      type: 'Open source',
      pickWhen: 'You need a reliable CDC relay from an outbox table to Kafka.',
      avoidWhen: 'No Kafka Connect; a simple poller may be enough at low volume.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Built **Conductor**, an orchestration engine for Content Platform Engineering flows (content ingest, encoding, deployment to CDN), after pub/sub choreography made flows "embedded" in many apps and hard to answer "what is remaining?". Flows are JSON blueprints and workers are idempotent; the post reports more than 2.6 million process flows orchestrated in its first year.',
      source: {
        title: 'Netflix Conductor: A microservices orchestrator',
        url: 'https://netflixtechblog.com/netflix-conductor-a-microservices-orchestrator-2e8d4771bf40',
      },
    },
    {
      company: 'Uber (Cadence)',
      what: 'Cadence is an open-source durable workflow engine with Cassandra, PostgreSQL or MySQL persistence; its project site says it powers mission-critical workflows at companies like **Uber**, DoorDash and NetApp.',
      source: { title: 'Cadence workflow engine', url: 'https://cadenceworkflow.io/' },
    },
  ],
  lab: {
    title: 'Six saga decisions, measured',
    goal: 'Simulate 10,000 orders to see why compensations, idempotency keys, semantic locks and step ordering matter, and compare 2PC availability and lock time with a saga. Made-up probabilities in a simplified model, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'saga_lab.py',
      code: `# Saga vs 2PC, simulated (made-up probabilities, a model not a benchmark).
import random

rnd = random.Random(7)
ORDERS = 10000
P_STOCK_FAIL = 0.02   # reserve stock fails (out of stock)
P_DECLINE = 0.03      # card declined at the pivot step
P_SHIP_TRANSIENT = 0.05  # shipping API flaky, succeeds on retry

def run_saga(compensate, rng):
    stuck = 0
    comps = 0
    confirmed = 0
    retries = 0
    for _ in range(ORDERS):
        done = ["create_order"]
        if rng.random() < P_STOCK_FAIL:
            if compensate:
                comps += len(done)
            else:
                stuck += 1
            continue
        done.append("reserve_stock")
        if rng.random() < P_DECLINE:  # pivot fails -> undo earlier steps
            if compensate:
                comps += len(done)
            else:
                stuck += 1
            continue
        # after the pivot: retriable steps, never compensated
        while rng.random() < P_SHIP_TRANSIENT:
            retries += 1
        confirmed += 1
    return confirmed, stuck, comps, retries

print("1) 10,000 orders: create -> reserve stock -> charge (pivot) -> ship")
for name, comp in [("no compensation  ", False), ("with compensation", True)]:
    c, s, k, r = run_saga(comp, random.Random(1))
    print("%s: confirmed %d, left half-done %d, compensations %d, ship retries %d" % (name, c, s, k, r))

print()
print("2) At-least-once delivery: 4% of charge commands arrive twice")
msgs = []
for saga_id in range(ORDERS):
    msgs.append((saga_id, "charge"))
    if rnd.random() < 0.04:
        msgs.append((saga_id, "charge"))  # redelivered after a lost ack
def charges(dedup):
    seen = set()
    n = 0
    for key in msgs:
        if dedup and key in seen:
            continue
        seen.add(key)
        n += 1
    return n - ORDERS
print("participant without dedup : %d double charges" % charges(False))
print("dedup on (saga_id, step)  : %d double charges (%d messages, %d sagas)" % (charges(True), len(msgs), ORDERS))

print()
print("3) Availability: order accepted only if every participant is up (99.9% each)")
for n in [2, 4, 6]:
    print("2PC with %d participants : %6.3f%% available, saga entry step: 99.900%%" % (n, 100 * 0.999 ** n))

print()
print("4) Locks: a coordinator crash leaves rows locked until it recovers")
TX = 1000000
crash = 0.0001
recover_s = 120
normal_ms = 8  # assumption: prepare + commit round-trips hold locks ~8 ms
locked = TX * normal_ms / 1000 + TX * crash * recover_s
print("2PC row-lock seconds per 1M tx: %8.0f (normal %d, in-doubt %d)" % (locked, TX * normal_ms / 1000, TX * crash * recover_s))
print("saga row-lock seconds per 1M tx: %7.0f (local commits only)" % (TX * 2 / 1000))  # assumption: ~2 ms local commit

print()
print("5) Isolation: 100 items in stock, 150 sagas try to buy one each")
def oversell(semantic_lock):
    stock = 100
    reserved = 0
    seen = []
    order = list(range(150))
    random.Random(3).shuffle(order)
    sold = 0
    for i in order:
        if semantic_lock:
            if stock - reserved > 0:  # atomic decrement: UPDATE ... WHERE qty > 0
                reserved += 1
                sold += 1
        else:
            seen.append(stock)  # read stock now, decrement much later
    if not semantic_lock:
        sold = sum(1 for s in seen if s > 0)
    return sold - 100 if sold > 100 else 0
print("check now, decrement later : oversold %d" % oversell(False))
print("reserve with atomic update : oversold %d" % oversell(True))

print()
print("6) Step order: put the step most likely to fail first")
def comps_for(order):
    rng = random.Random(5)
    p = {"stock": 0.02, "fraud": 0.10, "loyalty": 0.01}
    total = 0
    for _ in range(ORDERS):
        for i, step in enumerate(order):
            if rng.random() < p[step]:
                total += i  # undo the i steps already done
                break
    return total
print("loyalty -> stock -> fraud : %d compensations" % comps_for(["loyalty", "stock", "fraud"]))
print("fraud -> stock -> loyalty : %d compensations" % comps_for(["fraud", "stock", "loyalty"]))
print("done")`,
    },
    run: 'python3 saga_lab.py',
    expect: [
      'no compensation  : confirmed 9488, left half-done 512',
      'with compensation: confirmed 9488, left half-done 0, compensations 814',
      'participant without dedup : 404 double charges',
      '2PC with 4 participants : 99.601% available',
      'check now, decrement later : oversold 50',
      'fraud -> stock -> loyalty : 342 compensations',
      'done',
    ],
    sample: `1) 10,000 orders: create -> reserve stock -> charge (pivot) -> ship
no compensation  : confirmed 9488, left half-done 512, compensations 0, ship retries 529
with compensation: confirmed 9488, left half-done 0, compensations 814, ship retries 529
2) At-least-once delivery: 4% of charge commands arrive twice
participant without dedup : 404 double charges
dedup on (saga_id, step)  : 0 double charges (10404 messages, 10000 sagas)
3) Availability: order accepted only if every participant is up (99.9% each)
2PC with 2 participants : 99.800% available, saga entry step: 99.900%
2PC with 4 participants : 99.601% available, saga entry step: 99.900%
2PC with 6 participants : 99.401% available, saga entry step: 99.900%
4) Locks: a coordinator crash leaves rows locked until it recovers
2PC row-lock seconds per 1M tx:    20000 (normal 8000, in-doubt 12000)
saga row-lock seconds per 1M tx:    2000 (local commits only)
5) Isolation: 100 items in stock, 150 sagas try to buy one each
check now, decrement later : oversold 50
reserve with atomic update : oversold 0
6) Step order: put the step most likely to fail first
loyalty -> stock -> fraud : 2079 compensations
fraud -> stock -> loyalty : 342 compensations
done`,
    observe: [
      'Without compensations, about **5%** of orders (stock failures plus card declines) are left half-done: stock reserved or an order PENDING forever. With compensations the same failures end cleanly.',
      'Shipping failed transiently 529 times but caused **zero** refunds: steps after the pivot are retried forward, not undone.',
      'At-least-once delivery turns 4% redeliveries into 404 double charges unless the participant dedupes on `(saga_id, step)`.',
      '2PC availability is the product of its participants: six services at 99.9% each give about 99.4%. In this model the saga only needs its first service up to accept the order.',
      'Rare coordinator crashes (0.01% of transactions, 2-minute recovery, assumptions) contribute more lock time than all normal commits combined.',
      'Running the most failure-prone step (fraud check) first cuts compensations about 6x.',
    ],
    tryNext: [
      'Set `P_DECLINE = 0.15` (a bad payment day) and compare compensations with the 2PC lock numbers.',
      'Change `crash = 0.0001` to `0.001` to see how in-doubt time dominates 2PC lock cost.',
      'In `oversell()`, give the naive path a 50% chance to re-read stock before decrementing; how much overselling remains?',
      'Add a fourth step with a 20% failure rate and find the ordering with the fewest compensations.',
    ],
    realTool: {
      title: 'Optional: Postgres two-phase commit by hand (the in-doubt window)',
      prereqs: ['Docker.', 'Port 5432 free.'],
      files: [
        {
          name: 'twopc.sql',
          lang: 'sql',
          code: `CREATE TABLE stock (id int PRIMARY KEY, qty int);
INSERT INTO stock VALUES (1, 10);
BEGIN;
UPDATE stock SET qty = qty - 1 WHERE id = 1;
PREPARE TRANSACTION 'order-42';
-- the session is now free, but the row lock is held by the prepared transaction
SELECT gid, prepared FROM pg_prepared_xacts;
-- the decision a coordinator would send in phase 2:
COMMIT PREPARED 'order-42';
SELECT qty FROM stock WHERE id = 1;`,
        },
      ],
      run: [
        'docker run -d --name pg2pc -p 5432:5432 -e POSTGRES_PASSWORD=pw postgres:16 -c max_prepared_transactions=10',
        'docker exec -i pg2pc psql -U postgres < twopc.sql',
        'docker rm -f pg2pc',
      ],
      expected: [
        '`pg_prepared_xacts` lists `order-42` after `PREPARE TRANSACTION`.',
        'After `COMMIT PREPARED`, `qty` is 9. Before it, another session running `UPDATE stock ... WHERE id = 1` would wait on the lock.',
      ],
    },
  },
  math: {
    question:
      'Size the saga store for an orchestrator handling 5,000 checkout sagas per second at peak (1,000/s on average). Each saga has 6 steps. How many database shards for the orchestrator, how many sagas are in flight, and how much history storage for 7 days?',
    assumptions: [
      'Each step produces 2 history events (command sent, reply received) of about 1 KB each (approximation).',
      'Each step also inserts one outbox row; every event and outbox row is one durable write.',
      'One orchestrator database shard sustains about 15,000 writes/s (assumption; benchmark your own).',
      'Run shards at 70% of capacity.',
      'An average saga takes 30 seconds end to end (most steps are fast; a few wait on slow APIs).',
    ],
    steps: [
      { say: 'History events per saga (6 steps x 2)', expr: '6 * 2', value: 12, unit: 'events' },
      { say: 'Peak history writes per second', expr: '5000 * s1', value: 60000, unit: 'writes/s' },
      { say: 'Peak outbox inserts per second (one per step)', expr: '5000 * 6', value: 30000, unit: 'writes/s' },
      { say: 'Total peak durable writes', expr: 's2 + s3', value: 90000, unit: 'writes/s' },
      { say: 'Shards at 15,000 writes/s each', expr: 's4 / 15000', value: 6, unit: 'shards' },
      { say: 'With 30% headroom (divide by 0.7); round up to 9', expr: 's5 / 0.7', value: 8.57, unit: 'shards' },
      { say: 'Sagas in flight at peak (Little’s law: rate x duration)', expr: '5000 * 30', value: 150000, unit: 'sagas' },
      { say: 'History per day at the 1,000/s average, 1 KB per event', expr: '1000 * s1 * 1000 * 86400 / 1e12', value: 1.0368, unit: 'TB/day' },
      { say: 'History kept for 7 days', expr: 's8 * 7', value: 7.2576, unit: 'TB' },
    ],
    answer:
      'About **9 orchestrator shards** (sharded by `saga_id`), roughly **150,000 sagas in flight** at peak, and about **7.3 TB** of history for a 7-day retention (before replication). Archive older histories to object storage.',
    sanity:
      'Writes per saga (12 events + 6 outbox rows = 18) dominate; halving them (one combined state row per step) would halve the shard count. 150,000 open sagas x a few KB of state is well under a GB, so memory for active state is not the bottleneck.',
  },
  practice: [
    {
      q: 'A checkout spans Order, Stock, Payment and Shipping services, each with its own database. What is the usual choice?',
      options: [
        'XA two-phase commit across all four',
        'An orchestrated saga with outbox and idempotent steps',
        'One shared database for all services',
        'Fire four HTTP calls and hope',
      ],
      answer: 1,
      why: '2PC across services couples their availability and holds locks; a saga keeps local transactions and recovers with compensations.',
    },
    {
      q: 'Payment is the pivot. After it succeeds, the shipping API returns 503. What should the saga do?',
      options: [
        'Refund the card and cancel',
        'Ask the user to retry checkout',
        'Retry shipping with backoff and the same key; escalate if it keeps failing',
        'Mark the order delivered',
      ],
      answer: 2,
      why: 'Steps after the pivot are retriable: you recover forward. Refunding because of a flaky API is the wrong business outcome.',
    },
    {
      q: 'Two concurrent sagas both read "1 seat left" and both book it. Which countermeasure fits best?',
      options: ['Semantic lock: atomically reserve the seat as PENDING', 'Longer timeouts', 'Choreography instead of orchestration', 'Compensate both'],
      answer: 0,
      why: 'Sagas lack isolation. A conditional reserve makes the second saga fail fast instead of overselling.',
    },
    {
      q: 'An orchestrator saves state, then crashes before publishing the command. What prevents a stuck saga?',
      options: [
        'A bigger broker',
        'Retrying the HTTP call from the client',
        'Two-phase commit between DB and broker',
        'Transactional outbox written in the same transaction as the state',
      ],
      answer: 3,
      why: 'The outbox row is committed with the state, and the relay publishes it after restart.',
    },
    {
      q: 'Where is two-phase commit a reasonable choice?',
      options: [
        'Across a payment provider and your DB',
        'Inside a distributed database whose participants are replicated Raft or Paxos groups',
        'Across five microservices owned by different teams',
        'Between your app and an email API',
      ],
      answer: 1,
      why: 'When one system controls all participants and replicates the coordinator, blocking is rare; Spanner and CockroachDB do this.',
    },
  ],
  rapidFire: [
    {
      q: 'Saga vs 2PC in one line?',
      a: '2PC: atomic and isolated, but blocking and coupled availability. Saga: local commits plus compensations, available but eventually consistent and not isolated.',
    },
    {
      q: 'Orchestration or choreography?',
      a: 'Choreography for 2–3 loosely coupled steps; orchestration once there are more steps, branches, deadlines or a need to answer "where is this order stuck?".',
    },
    {
      q: 'What is a pivot transaction?',
      a: 'The go/no-go step. Before it, failures are compensated; after it, remaining steps are retried until they succeed.',
    },
    {
      q: 'How do you make a saga step safe to retry?',
      a: 'Send a stable idempotency key `(saga_id, step)` and have the participant store it with the business change in one local transaction, returning the stored result on duplicates.',
    },
    {
      q: 'What if a compensation fails?',
      a: 'Compensations must be idempotent and retried with backoff; after a ceiling the saga parks in a visible state with alerts and repair tooling, never silently stopping.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the order flow for a food-delivery app: place order, charge card, assign restaurant, assign courier.',
      level: 'SDE-2',
      clarify: [
        'Can the restaurant reject an order, and how long do we wait for it?',
        'Do we authorize the card first and capture later, or charge immediately?',
        'Peak orders per second and acceptable time to confirm?',
      ],
      estimate: [
        'Assume 500 orders/s at dinner peak, 4 steps, about 4,000 durable writes/s for state + outbox: one well-sized database.',
        'Restaurant acceptance can take up to a few minutes, so sagas are long-lived: about 500 x 120 s = 60,000 in flight.',
      ],
      design: [
        'Orchestrated saga: create order PENDING, **authorize** card (TCC-style hold), wait for restaurant accept with a durable timer, then **capture** (pivot), then assign courier as a retriable step.',
        'State and commands written with a transactional outbox; each participant dedupes on `(saga_id, step)`.',
        'Restaurant reject or timeout before the pivot: void the authorization and cancel the order.',
        'Courier assignment after capture retries forward; after N minutes escalate to ops instead of refunding automatically.',
      ],
      failures: [
        'Authorization reply lost: retry with the same key, so the provider returns the original authorization.',
        'Restaurant accepts after the timeout fired: the cancel left a tombstone, so the late accept is rejected and the restaurant is notified.',
      ],
      tradeoffs: [
        'Authorize-then-capture adds a step but avoids refunds for rejected orders.',
        'Orchestration adds a component but gives support staff one place to see each order’s state.',
      ],
      diagram: {
        title: 'Food order saga',
        alt: 'Create order, authorize card and wait for restaurant are compensatable. Capture is the pivot. Courier assignment is retriable afterwards.',
        art: `
 create PENDING -> authorize -> wait restaurant (timer)
       |               |              | reject/timeout
       |               |              v
       |               '-------> void auth -> cancel
       v
 capture (PIVOT) -> assign courier (retry forward)
`,
      },
      signal:
        'Classifies steps into compensatable, pivot and retriable, uses a business hold instead of charge-and-refund, and treats timeouts as unknown outcomes rather than failures.',
    },
    {
      prompt:
        'A legacy platform uses XA transactions across the order DB, payment DB and a message broker. Checkout stalls whenever the payment DB fails over. Migrate it to sagas without losing or double-charging money.',
      level: 'SDE-3',
      clarify: [
        'Which invariants are hard (never charge without an order, never ship unpaid) and which can be eventually true?',
        'Current volume, peak, and the longest acceptable time an order may stay PENDING?',
        'Does the payment provider support idempotency keys and authorize/capture?',
      ],
      estimate: [
        'Measure in-doubt duration during past failovers (e.g. minutes) times checkout rate = orders blocked per failover.',
        'Saga store writes: about 3 steps x (2 events + 1 outbox) = 9 writes per order (assumption) times peak rate.',
      ],
      design: [
        'Replace XA with local transactions plus an outbox in order and payment services; stop enlisting the broker in transactions.',
        'Run an orchestrated saga (Temporal or a saga table) with steps: order PENDING → payment authorize → capture (pivot) → fulfil.',
        'Use `(saga_id, step)` idempotency keys end to end, including the provider’s idempotency header.',
        'Migrate behind a feature flag per merchant: shadow-run the saga, compare outcomes with XA results, then switch traffic gradually.',
        'Daily reconciliation between provider settlements, payments and orders to catch any drift during migration.',
      ],
      failures: [
        'Old XA in-doubt branches left during cutover: drain them using the transaction manager’s recovery log before disabling XA.',
        'Late capture after a saga timed out: query provider status before compensating; tombstones on cancelled keys.',
        'Isolation: two sagas for the same cart; enforce one active saga per cart with a unique constraint.',
      ],
      tradeoffs: [
        'Loses isolation: users can briefly see PENDING orders; product must accept it.',
        'Gains independent availability: a payment DB failover delays sagas instead of blocking every checkout.',
        'More code (compensations, reconciliation) in exchange for removing the blocking coordinator.',
      ],
      signal:
        'Starts from invariants, plans a reversible migration with shadow comparison and reconciliation, and handles the leftover 2PC state explicitly instead of assuming a clean switch.',
    },
  ],
  sources: [
    { title: 'Garcia-Molina and Salem: Sagas (1987)', url: 'https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf' },
    { title: 'microservices.io: Saga pattern', url: 'https://microservices.io/patterns/data/saga.html' },
    { title: 'microservices.io: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html' },
    { title: 'Microsoft Learn: Saga distributed transactions pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/saga' },
    {
      title: 'Microsoft Learn: Compensating Transaction pattern',
      url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction',
    },
    { title: 'MassTransit: routing slips with compensation', url: 'https://masstransit.io/documentation/concepts/routing-slips' },
    { title: 'Debezium: Outbox Event Router', url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html' },
    { title: 'Temporal: detecting activity failures (timeouts)', url: 'https://docs.temporal.io/encyclopedia/detecting-activity-failures' },
    { title: 'Temporal: workflow execution limits', url: 'https://docs.temporal.io/workflow-execution/limits' },
    {
      title: 'AWS Step Functions: handling errors (Retry and Catch)',
      url: 'https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html',
    },
    { title: 'AWS Step Functions: service quotas', url: 'https://docs.aws.amazon.com/step-functions/latest/dg/service-quotas.html' },
    { title: 'AWS Step Functions: Standard vs Express workflows', url: 'https://docs.aws.amazon.com/step-functions/latest/dg/choosing-workflow-type.html' },
    {
      title: 'AWS Prescriptive Guidance: serverless saga with Step Functions',
      url: 'https://docs.aws.amazon.com/prescriptive-guidance/latest/patterns/implement-the-serverless-saga-pattern-by-using-aws-step-functions.html',
    },
    { title: 'PostgreSQL: PREPARE TRANSACTION', url: 'https://www.postgresql.org/docs/current/sql-prepare-transaction.html' },
    { title: 'Apache Seata: AT, TCC, Saga and XA modes', url: 'https://seata.apache.org/docs/overview/what-is-seata/' },
  ],
};

export default c;
