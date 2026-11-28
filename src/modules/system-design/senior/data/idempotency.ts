import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'idempotency',
  framing: {
    clarify: [
      'Which operations have **side effects that must not repeat** (charging, sending money, shipping), and which are naturally idempotent (setting a value, deleting by id)?',
      'Who generates the key: the client (so retries across our own crashes are covered) or the server (which only dedups server-side retries)?',
      'How long can a retry arrive after the original? Mobile clients retry after hours; queues redeliver for days. That sets key retention.',
      'Where does the side effect live: in our own DB (one transaction can cover key and effect) or in a third party (we need their idempotency key too)?',
      'What should a retry with the **same key but a different body** do: return the old result, or fail loudly?',
    ],
    drivers: [
      '**Atomicity**: recording the key and performing the effect must succeed or fail together.',
      '**Concurrency**: two in-flight requests with the same key must not both run.',
      '**Retention**: keys must outlive the longest realistic retry window.',
      '**End-to-end coverage**: every hop (client, API, queue, processor) either dedups or passes the key on.',
    ],
  },
  variants: {
    caption: 'Pick by where the side effect lives and how long retries can arrive.',
    columns: ['Technique', 'How duplicates are caught', 'Cost', 'Weak spot'],
    rows: [
      ['**Natural idempotency** (PUT /x = value, DELETE by id)', 'Repeating has the same effect', 'Free', 'Only fits "set" operations, not "add" or "send"'],
      ['**Idempotency-key table in the same DB**', 'Unique constraint on (tenant, key) in the effect\'s transaction', 'One indexed insert', 'Effects outside this DB are not covered'],
      ['**Idempotency key in a separate cache** (Redis)', 'SET NX before running', 'Fast', 'Not atomic with the effect; lost on eviction or failover'],
      ['**Conditional write / version check**', 'UPDATE … WHERE version = n', 'Free with optimistic locking', 'Only for updates to existing rows'],
      ['**Consumer dedup (inbox table)**', 'Store processed message ids with the effect', 'One insert per message', 'Retention must exceed the redelivery window'],
      ['**Broker-level** (Kafka idempotent producer, SQS FIFO dedup)', 'Sequence numbers or a dedup window', 'Built in', 'Covers only the broker hop, for a limited window'],
    ],
  },
  decisions: [
    {
      title: 'Store the key in the same transaction as the effect',
      hook: 'If the key and the effect can be separated by a crash, you have only reduced duplicates, not removed them.',
      body: [
        'The safe shape: begin a transaction, insert the key with status IN_PROGRESS (a unique constraint makes a concurrent duplicate fail or wait), perform the effect, store the response against the key, commit. A retry finds the stored response and returns it without running again.',
        'With the key in Redis and the effect in Postgres, a crash between the two writes, or a Redis eviction or failover, loses the key while the effect stays (or the reverse). Each gap is small, but at millions of requests a day it happens.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Client', 'API', 'DB'],
        messages: [
          { from: 'Client', to: 'API', label: 'POST /charge, key k1' },
          { from: 'API', to: 'DB', label: 'BEGIN; insert key k1 (unique)' },
          { from: 'API', to: 'DB', label: 'insert charge; save response; COMMIT', tone: 'ok' },
          { from: 'API', to: 'Client', label: '201 (response lost)', tone: 'warn' },
          { from: 'Client', to: 'API', label: 'retry, key k1' },
          { from: 'API', to: 'DB', label: 'key k1 exists → load response' },
          { from: 'API', to: 'Client', label: 'same 201, no new charge', tone: 'ok' },
        ],
        caption: 'The retry is answered from the stored result; the effect runs once.',
      },
      insight: 'When the effect is in a third party, pass a key derived from yours (for example the charge id) as their idempotency key. The chain is only as strong as its weakest hop.',
    },
    {
      title: 'Concurrent duplicates and in-progress keys',
      hook: 'A retry often arrives while the original is still running.',
      body: [
        'A client with a 5 s timeout retries a request that takes 8 s. Without care, both run. The key row must be claimed before work starts: the second request hits the unique constraint and finds status IN_PROGRESS. It should then return 409 (Stripe returns a conflict telling the client to retry later) or wait briefly for the result; it must not run the effect.',
        'If the original crashes mid-way, an IN_PROGRESS key could block retries forever. Give in-progress claims a lease (a locked_until timestamp) and design steps so that resuming is safe, for example by recording which external calls have already succeeded.',
      ],
      insight: 'Three states, not two: absent (run it), in progress (conflict or wait), done (replay the stored response).',
    },
    {
      title: 'Same key, different request',
      hook: 'A reused key with a different body is a client bug; returning the old result hides it.',
      body: [
        'Store a fingerprint (hash of method, path and canonical body) with the key. On a match, replay. On a mismatch, reject with an error (Stripe returns 400 for this) rather than silently returning a response for a different request.',
        'Decide what gets stored. Stripe saves the result even when the request failed with a 500, so retries see the same outcome; it does not save the key when validation failed before execution or when the request conflicted with another in-flight one. Mirroring that avoids replaying transient errors forever while keeping outcomes stable.',
      ],
      insight: 'The key identifies an intent. Same intent, same answer; different intent under the same key is an error.',
    },
    {
      title: 'Retention and scope of keys',
      hook: 'Dedup only works inside the window you remember.',
      body: [
        'Keep keys at least as long as the longest retry path: client retry policies, offline mobile queues, message redelivery (SQS retention can be up to 14 days). Stripe keeps keys for at least 24 hours. Scope keys per tenant or per account so one client cannot collide with or probe another\'s keys.',
        'Partition the key table by day so expiry is dropping a partition rather than a massive DELETE. Keep the stored response small; store a pointer to the created resource rather than a large payload.',
      ],
      insight: 'If a retry can arrive after the key has expired, the effect itself needs a second line of defence: a business-level unique constraint (one payout per invoice).',
    },
    {
      title: 'Idempotent consumers under at-least-once delivery',
      hook: 'Exactly-once delivery is not on offer; exactly-once effect is something you build.',
      body: [
        'Brokers redeliver after a consumer crash, a lost ack or a rebalance. Kafka\'s idempotent producer (producer id plus sequence number) stops duplicates from producer retries, and transactions make consume-transform-produce atomic within Kafka; SQS FIFO dedups within a 5-minute window. None of this covers your database.',
        'The consumer pattern: in one DB transaction, insert the message id into an inbox table (unique) and apply the effect. A redelivered message fails the insert and is acked without effect. Ordering-sensitive updates also need a version check so an old message cannot overwrite a newer state.',
      ],
      insight: 'Broker guarantees end at the broker. The final hop into your state is always your job.',
    },
  ],
  evolution: [
    { scale: 'Single service, one DB', design: 'Client-generated UUID key, unique table in the same DB, stored response, 24 h+ retention.', trigger: 'A payment provider or queue enters the path.' },
    { scale: 'External side effects', design: 'Propagate derived keys to every third party; record each external call\'s outcome so resumption skips completed steps.', trigger: 'Multi-step flows that must resume after crashes.' },
    { scale: 'Event-driven services', design: 'Inbox tables per consumer, outbox for publishing, version-guarded updates.', trigger: 'Volume makes the key table hot and large.' },
    { scale: 'High volume', design: 'Key table partitioned by day and sharded by tenant; compact responses; business-level unique constraints as backstop.', trigger: 'Retention or storage cost forces shorter windows.' },
  ],
  failures: [
    { name: 'Key store not atomic with effect', symptom: 'Rare double charges, clustered around cache failovers or deploys.', detect: 'Reconciliation finds two effects for one key or intent; spikes after Redis restarts.', mitigate: 'Move the key into the effect\'s transaction; keep Redis only as an optional fast path.' },
    { name: 'Concurrent duplicate both run', symptom: 'Duplicates when client timeouts are shorter than processing time.', detect: 'Two effects with the same key milliseconds apart.', mitigate: 'Claim the key (unique insert) before doing the work; return 409 or wait for in-progress keys.' },
    { name: 'Stuck in-progress keys', symptom: 'Retries keep getting 409 after a crash.', detect: 'Count of IN_PROGRESS keys older than the max request time.', mitigate: 'Lease on the claim; a recovery job that resumes or fails stale claims safely.' },
    { name: 'Expired key, late retry', symptom: 'A duplicate effect days later from an offline client or queue redelivery.', detect: 'Business-level duplicate detection (same order, same amount).', mitigate: 'Retention longer than the redelivery window; natural unique constraints as a backstop.' },
    { name: 'Key not propagated downstream', symptom: 'We dedup, but the processor charged twice after our retry to it.', detect: 'Processor-side duplicate reports; reconciliation mismatches.', mitigate: 'Pass a deterministic key to every external call; never generate a fresh one on retry.' },
  ],
  numbers: [
    { label: 'Stripe key retention', value: '≥ 24 h' },
    { label: 'SQS FIFO dedup window', value: '5 min' },
    { label: 'SQS max message retention', value: '14 days', note: 'redeliveries can arrive this late' },
    { label: 'Kafka idempotent producer', value: 'producer id + sequence', note: 'max.in.flight.requests ≤ 5' },
    { label: 'UUIDv4 randomness', value: '122 bits', note: 'collision risk negligible' },
    { label: 'Key insert cost', value: '~1 indexed row per request', note: 'in the same transaction' },
  ],
  capacity: {
    question: 'An API takes 600 writes/s. How big is the idempotency-key table with 24 h retention, and how should it be stored?',
    steps: [
      'Keys per day: 600 × 86,400 ≈ 52M.',
      'Row size: key (36 B) + tenant + fingerprint hash (32 B) + status + timestamps + small response pointer ≈ 200–1,000 B with index overhead.',
      'Storage: 52M × ~1 KB ≈ 52 GB/day at the high end; with 24–48 h retention, ~50–100 GB live.',
      'Expiry: partition by day and drop partitions; a DELETE of 52M rows per day would bloat and lock.',
    ],
    answer: 'Roughly 50–100 GB live, held in daily partitions in the same database as the effect. It is a modest table, but expiry must be a partition drop, and responses should be pointers rather than full bodies.',
  },
  pitfalls: [
    { trap: '"We put the key in Redis with SETNX before charging."', better: 'Redis and the DB can disagree after a crash or failover. Put the key in the same transaction as the effect, with a unique constraint.' },
    { trap: '"Generate the idempotency key on the server."', better: 'Then a client retry after a lost response gets a new key. The client must create the key once per intent and reuse it on every retry.' },
    { trap: '"Kafka has exactly-once, so the consumer is safe."', better: 'Kafka\'s guarantees cover Kafka. Writes to your DB need an inbox table or version checks.' },
    { trap: '"Same key returns the cached response, whatever the body."', better: 'Fingerprint the request and reject mismatches; otherwise client bugs are silently hidden.' },
  ],
  interview: [
    {
      q: 'Design idempotent payment creation.',
      a: 'The client generates a UUID per payment intent and sends it in an Idempotency-Key header on every retry. In one DB transaction we insert (merchant, key, fingerprint, IN_PROGRESS); a unique constraint stops concurrent duplicates, which get a 409. We create the payment row and call the processor with a key derived from the payment id, record its outcome, store the response and mark the key DONE. Retries replay the stored response; a different body with the same key gets a 400. Keys live at least 24 h, in daily partitions.',
      followUps: ['What if the processor call times out?', 'How do you recover a key stuck IN_PROGRESS?', 'Why not Redis for the keys?'],
      seniorSignal: 'Atomic key and effect, concurrency, fingerprinting, downstream propagation and retention, all in one answer.',
    },
    {
      q: 'The processor call timed out. Did the charge happen?',
      a: 'Unknown, and that is the point. We must not create a fresh charge. We retry the call with the same idempotency key, which either returns the original result or performs it once, or we query the processor by our reference. Until it is resolved the payment stays PENDING, and a background job finishes the resolution if the client gives up.',
      followUps: ['What if the processor has no idempotency support?', 'How long do you keep retrying?'],
      seniorSignal: 'Treats a timeout as "unknown outcome" and resolves it rather than guessing.',
    },
    {
      q: 'How do you make a Kafka consumer idempotent?',
      a: 'Assume redelivery. In the same DB transaction as the effect, insert the message\'s unique id (or a business key) into an inbox table with a unique constraint; a duplicate fails the insert and is skipped. For state updates, also guard with a version or offset so older messages cannot overwrite newer state. Keep inbox rows longer than the maximum redelivery horizon.',
      followUps: ['What about effects outside the DB, like emails?', 'What does Kafka\'s transactional API cover?'],
      seniorSignal: 'Knows where broker guarantees stop and builds the last hop.',
    },
    {
      q: 'Which HTTP methods are idempotent, and does that make your API safe?',
      a: 'GET, PUT and DELETE are defined as idempotent, POST and PATCH are not. But that is a contract, not an implementation: a PUT that increments a counter or sends an email on each call is not idempotent. POSTs that create things need an idempotency key, and every handler should be reviewed for side effects that repeat on retry.',
      followUps: ['Is DELETE returning 404 on the second call still idempotent?', 'How would you make PATCH safe to retry?'],
      seniorSignal: 'Separates HTTP semantics from what the code really does.',
    },
    {
      q: 'Keys expire after 24 h, but a mobile client retried after 3 days and double-ordered. What now?',
      a: 'Two fixes. Extend retention to cover the client\'s real retry horizon, or make the client discard queued requests past an age. And add a business-level guard independent of key retention, such as a unique constraint on (cart_id, checkout_attempt) so the same cart cannot be checked out twice. Idempotency keys are the first line; domain uniqueness is the backstop.',
      followUps: ['How would you find the real retry horizon?', 'What is the storage cost of 30-day retention?'],
      seniorSignal: 'Recognises that a time-windowed mechanism needs a domain-level backstop.',
    },
  ],
  takeaways: [
    'Store the key in the **same transaction** as the effect; otherwise duplicates are only rarer.',
    'The **client** creates the key once per intent and reuses it on every retry.',
    'Three states: absent, **in progress** (conflict), done (replay).',
    'Fingerprint the request; same key with a different body is an error.',
    'Propagate derived keys to every downstream service and third party.',
    'Retention must cover the longest retry path; add domain uniqueness as a backstop.',
  ],
};

export default d;
