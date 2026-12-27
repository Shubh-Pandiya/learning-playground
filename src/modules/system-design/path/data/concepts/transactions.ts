import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'transactions',
  phase: 'distributed',
  title: 'Transactions across boundaries',
  minutes: 45,
  hook: 'Inside one database a transaction keeps data correct. Once a workflow spans services, queues and databases, you must build that safety yourself.',
  analogy:
    'Booking a trip means a flight, a hotel and a car from three companies. No single clerk can book all three at once. If the car fails, you cancel the hotel and flight yourself. That is a saga. Calling the airline twice must not buy two seats; that is idempotency.',
  plain: [
    'Even inside one database, concurrent transactions can interfere. A **dirty read** sees another transaction’s uncommitted change. A **lost update** happens when two transactions read a value, both change it, and one overwrites the other, like two clerks both decrementing stock from 5 to 4. **Write skew** happens when two transactions read the same condition and each writes a different row, breaking a rule together, like two doctors both going off call because each saw the other on call. Atomic updates, `SELECT ... FOR UPDATE` or Serializable isolation prevent these.',
    'Across several databases, the classic tool is **two-phase commit** (2PC). A **coordinator** asks every participant to **prepare**; each one makes the change durable, holds its locks and votes yes or no. If all vote yes, the coordinator says **commit**. The problem: if the coordinator crashes after prepare, participants are stuck holding locks until it recovers. That **blocking** and the extra round trips are why 2PC is rare between microservices.',
    'A **saga** splits the workflow into local transactions, one per service. If a later step fails, earlier steps are undone by **compensating actions**, such as "refund the charge". Sagas avoid long locks but give up isolation: others may see the half-done state. To publish an event reliably after a local commit, use the **outbox pattern**: write the business row and an event row in the same local transaction, and let a relay or **CDC** (change data capture) process ship events to the queue. This avoids the **dual write** problem, where the DB commit succeeds but the publish fails.',
    'Networks force retries, so messages and requests arrive more than once. Make handlers **idempotent**: the client sends an **idempotency key**, and the server stores the result per key and returns it on repeats. True "exactly-once delivery" over a network is not available; what systems call **exactly-once** is really at-least-once delivery plus idempotent processing, so duplicates have no extra effect.',
  ],
  terms: [
    { term: 'Lost update', means: 'Two transactions read, modify and write the same value; one write silently overwrites the other.' },
    { term: 'Write skew', means: 'Two transactions check the same condition, then each update different rows, together breaking a rule.' },
    { term: 'Two-phase commit (2PC)', means: 'A coordinator asks all participants to prepare, then tells them all to commit or abort.' },
    { term: 'Saga', means: 'A chain of local transactions where each failed step triggers compensating actions for earlier steps.' },
    { term: 'Compensating action', means: 'A new action that semantically undoes an earlier step, such as a refund for a charge.' },
    { term: 'Outbox pattern', means: 'Writing an event to an outbox table in the same transaction as the data, then publishing it separately.' },
    { term: 'Idempotency key', means: 'A unique request ID used to detect duplicates and return the first result instead of acting again.' },
    { term: 'Exactly-once processing', means: 'At-least-once delivery plus idempotent handling, so each message has its effect once.' },
  ],
  figures: [
    {
      diagram: {
        type: 'sequence',
        title: 'Two-phase commit and where it blocks',
        actors: ['Coordinator', 'Orders DB', 'Payments DB'],
        messages: [
          { from: 'Coordinator', to: 'Orders DB', label: 'prepare', tone: 'info' },
          { from: 'Coordinator', to: 'Payments DB', label: 'prepare', tone: 'info' },
          { from: 'Orders DB', to: 'Coordinator', label: 'yes (locks held)', dashed: true, tone: 'warn' },
          { from: 'Payments DB', to: 'Coordinator', label: 'yes (locks held)', dashed: true, tone: 'warn' },
          { from: 'Coordinator', to: 'Orders DB', label: 'commit', tone: 'ok' },
          { from: 'Coordinator', to: 'Payments DB', label: 'commit (if it crashes before this…)', tone: 'bad' },
        ],
        caption: 'After voting yes, a participant cannot decide alone; it waits for the coordinator.',
      },
      words: [
        'The coordinator asks both databases to prepare the change.',
        'Each one writes it durably, holds its locks and votes yes.',
        'Then the coordinator sends commit to each.',
        'If the coordinator crashes between those steps, a participant that voted yes must wait, still holding locks.',
      ],
    },
    {
      diagram: {
        type: 'flow',
        title: 'Saga with compensation',
        nodes: [
          { label: 'Create order', sub: 'status = pending', tone: 'ok' },
          { label: 'Reserve stock', sub: 'inventory service', tone: 'ok' },
          { label: 'Charge card', sub: 'fails: card declined', tone: 'bad' },
          { label: 'Release stock', sub: 'compensation', tone: 'warn' },
          { label: 'Cancel order', sub: 'compensation', tone: 'warn' },
        ],
        caption: 'Each step is a local transaction; failures run compensations in reverse order.',
      },
      words: [
        'The order service creates a pending order in its own database.',
        'The inventory service reserves stock in its own database.',
        'The payment fails, so there is nothing to commit across services.',
        'The saga runs compensations backwards: release the stock, then cancel the order.',
      ],
    },
    {
      diagram: {
        type: 'layers',
        title: 'Outbox + idempotent consumer',
        layers: [
          { name: 'Service transaction', tone: 'accent', items: ['UPDATE orders SET status', 'INSERT INTO outbox (event)', 'One local commit'] },
          { name: 'Relay or CDC', tone: 'info', items: ['Reads outbox or the DB log', 'Publishes to the queue', 'Retries until acked'] },
          { name: 'Queue', tone: 'violet', items: ['At-least-once delivery', 'Duplicates possible'] },
          { name: 'Consumer', tone: 'ok', items: ['Check processed-keys table', 'Apply effect once', 'Record key in same txn'] },
        ],
      },
      words: [
        'The service writes its data change and the event in one local transaction, so both happen or neither does.',
        'A relay or CDC process reads new outbox rows and publishes them, retrying on failure.',
        'Retries mean the queue may deliver an event twice.',
        'The consumer records each event ID with its effect, so a duplicate is detected and skipped.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Know the anomalies: dirty read, lost update and write skew, and that stronger isolation or explicit locks prevent them.',
      why: 'Double-booking and negative balances usually come from lost updates or write skew.',
      kw: ['dirty read', 'lost update', 'write skew', 'isolation', 'for update'],
    },
    {
      text: '2PC gives atomic commit across databases but blocks if the coordinator fails after prepare.',
      why: 'Participants holding locks while waiting can stall the whole system.',
      kw: ['2pc', 'two-phase commit', 'prepare', 'coordinator', 'blocking'],
    },
    {
      text: 'Sagas run local transactions per step and undo failures with compensating actions, without global isolation.',
      why: 'Forgetting that others can see intermediate states leads to anomalies like selling reserved stock.',
      kw: ['saga', 'compensation', 'compensating', 'orchestration'],
    },
    {
      text: 'The outbox pattern writes data and event in one local transaction, then a relay or CDC publishes it.',
      why: 'Writing to the DB and the queue separately can commit one and lose the other.',
      kw: ['outbox', 'dual write', 'cdc', 'relay'],
    },
    {
      text: 'Make every retried operation idempotent with an idempotency key and a stored result.',
      why: 'Without it, client retries cause double charges and duplicate orders.',
      kw: ['idempotency key', 'idempotent', 'dedupe', 'retry'],
    },
    {
      text: '"Exactly-once" in practice is at-least-once delivery plus idempotent processing.',
      why: 'Believing the network delivers exactly once leads to missing dedup logic.',
      kw: ['exactly-once', 'at-least-once', 'duplicates'],
    },
  ],
  cards: [
    { q: 'What is a lost update?', a: 'Two read-modify-write cycles race and one silently overwrites the other.' },
    { q: 'Give an example of write skew.', a: 'Two doctors each see the other on call and both go off call, leaving nobody.' },
    { q: 'Name two fixes for a lost update.', a: 'An atomic update like `SET stock = stock - 1`, or `SELECT ... FOR UPDATE` before changing.' },
    { q: 'What are the two phases of 2PC?', a: 'Prepare (participants make it durable and vote) and commit or abort.' },
    { q: 'Why is 2PC called blocking?', a: 'If the coordinator dies after prepare, participants that voted yes wait with locks held.' },
    { q: 'What does a saga give up compared with a transaction?', a: 'Isolation: other requests can see intermediate states before compensation.' },
    { q: 'What problem does the outbox pattern solve?', a: 'The dual write: DB commit and message publish cannot be made atomic directly.' },
    { q: 'What is "exactly-once" really?', a: 'At-least-once delivery plus idempotent processing, so duplicates have no extra effect.' },
  ],
  mcq: [
    {
      q: 'An order flow spans order, inventory and payment services, each with its own database. Which approach fits best?',
      options: ['A saga with compensating actions', 'One 2PC transaction across all three services', 'A single shared database for all services', 'No coordination; hope steps succeed'],
      answer: 0,
      why: 'A saga keeps each service autonomous and undoes failed workflows with compensations. 2PC is tempting because it feels like a real transaction, but it blocks on coordinator failure and couples service availability.',
    },
    {
      q: 'A service updates an order row, then publishes "OrderPaid" to Kafka. Sometimes the event is missing after a crash. What is the fix?',
      options: ['Publish to Kafka first, then update the DB', 'Retry the publish three times', 'Write the event to an outbox table in the same DB transaction and relay it', 'Use a bigger Kafka cluster'],
      answer: 2,
      why: 'The outbox makes the data change and the event atomic, and the relay retries until published. Publishing first is tempting but just moves the gap: the DB update can then fail after the event is out.',
    },
    {
      q: 'Two users buy the last ticket at the same moment. Both read "1 left" and both succeed. Which fix targets the cause?',
      options: ['Add a cache in front of the tickets table', 'Show a loading spinner', 'Retry the purchase on failure', 'Use an atomic conditional update (`UPDATE ... SET left = left - 1 WHERE left > 0`) or a row lock'],
      answer: 3,
      why: 'The conditional update makes the check and the write one atomic step, so only one buyer wins. A cache is tempting for speed but makes stale reads, and the race, worse.',
    },
    {
      q: 'A consumer reads payment events from a queue with at-least-once delivery. How do you avoid charging twice?',
      options: ['Turn off retries in the queue', 'Store each processed event ID with the effect in one transaction and skip known IDs', 'Process messages faster', 'Use UDP'],
      answer: 1,
      why: 'Recording the event ID together with the effect makes the handler idempotent, so redeliveries are harmless. Turning off retries is tempting but then crashes lose payments instead of duplicating them.',
    },
  ],
  scenarios: [
    {
      q: 'A meeting-room service runs PostgreSQL at its default Read Committed level. To book, it counts overlapping bookings for the room and inserts a new row if the count is zero. Every Monday at 9:00 about 0.3% of bookings end up double-booked. What is the anomaly, and why does adding `FOR UPDATE` to the count not fix it?',
      a: 'Two transactions both see zero overlapping rows and each inserts its own new row, so together they break the rule; this is write skew caused by a phantom, and `FOR UPDATE` cannot lock rows that do not exist yet. Fix it with a database rule that rejects overlaps (a PostgreSQL exclusion constraint on room and time range), or lock a row that does exist, such as the room row, before checking, or run the booking at Serializable and retry on serialization failure. Each option makes concurrent bookings of the same room wait or fail and retry, which adds latency on busy rooms at 9:00. Monitor constraint violations or serialization retries, and run a periodic query that looks for overlapping bookings to confirm the count is zero.',
    },
    {
      q: 'Your payments API takes 2,000 requests/s. Mobile clients time out and retry after 3 s, but the card processor p99.9 is about 4 s, so some retries arrive while the first attempt is still running. How do you design idempotency keys to handle that, and how much storage do keys need if kept for 24 hours?',
      a: 'Atomically insert the key with status "in progress" (a unique constraint) before calling the processor; a retry that finds it in progress gets a "still processing" reply instead of charging again, and once done you store the response so later retries get that exact result. Pass the same key to the processor too, so a crash between charging and recording the result cannot cause a second charge. Storage is 2,000 × 86,400 ≈ 173 million keys per day, about 35 GB at 200 bytes each; the trade-off is an extra write per request and no protection for retries after the 24 h window. Monitor the duplicate-key hit rate and alert on keys stuck "in progress" for minutes, which point to crashed requests to reconcile with the processor.',
    },
  ],
  explain:
    'Explain to a new teammate why "update the database, then publish an event" can lose events, and how the outbox pattern and idempotent consumers fix it.',
  kinds: ['saga', 'idem-store', 'cdc', 'queue'],
  read: [
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 7 Transactions (anomalies, isolation) and ch. 9 (2PC and its limits).',
      free: false,
    },
    {
      title: 'Sagas (Garcia-Molina and Salem, 1987)',
      url: 'https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf',
      note: 'The original saga paper: long-lived transactions split into steps with compensations.',
      free: true,
    },
    {
      title: 'Transactional outbox pattern (microservices.io)',
      url: 'https://microservices.io/patterns/data/transactional-outbox.html',
      note: 'Short description of the outbox, its relay options and trade-offs.',
      free: true,
    },
    {
      title: 'Stripe engineering blog: idempotency keys for safe retries',
      url: 'https://stripe.com/blog/idempotency',
      note: 'How a payments API uses idempotency keys to make client retries safe.',
      free: true,
    },
  ],
};

export default u;
