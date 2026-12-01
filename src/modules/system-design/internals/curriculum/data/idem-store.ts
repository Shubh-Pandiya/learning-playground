import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'idem-store',
  eli5: {
    analogy: 'A cloakroom ticket: show the same ticket twice and you get the same coat, not a second one',
    story: [
      'You hand your coat to a cloakroom and get ticket 42. Later you come back with ticket 42. If the attendant already gave your coat to you, they say "already collected", and nobody hands out a second coat.',
      'An **idempotency store** is that ticket book for an API. The client sends a unique **idempotency key** with a request such as "charge $20". The server writes the key down before doing the work and saves the result afterwards.',
      'If the response is lost and the client sends the same request again with the same key, the server finds the key and returns the saved result instead of charging again.',
      'The hard parts are the edges. Two copies may arrive at the same instant, or a copy may arrive after the ticket book was cleared. A key may be reused for a different request, and a queue may deliver a message twice.',
    ],
    mapping: [
      { everyday: 'The cloakroom ticket number', technical: 'The **idempotency key**, e.g. a UUID in the `Idempotency-Key` header.' },
      {
        everyday: 'Writing the ticket in the book before taking the coat',
        technical: 'An **atomic claim**: `INSERT ... ON CONFLICT DO NOTHING`, a conditional write, or `SET NX`.',
      },
      { everyday: '"Already collected"', technical: 'Replaying the **stored response** for a duplicate request.' },
      { everyday: 'Checking the coat matches the ticket', technical: 'A **request fingerprint**: a hash of the body; a mismatch returns an error.' },
      { everyday: 'Clearing old tickets at closing time', technical: '**TTL**: keys expire after a retention window (Stripe: at least 24 hours).' },
      { everyday: 'A mailroom log of parcels already opened', technical: 'A consumer **inbox** table of processed message IDs.' },
    ],
    terms: [
      { term: 'Idempotent', means: 'Doing it twice has the same effect as doing it once. `SET x = 5` is idempotent; `x = x + 5` is not.' },
      { term: 'Idempotency key', means: 'A client-chosen unique value sent with a request so retries of the same logical request can be recognised.' },
      { term: 'Atomic claim', means: 'A single operation that both checks the key is new and records it, so two concurrent requests cannot both win.' },
      { term: 'Fingerprint', means: 'A hash of the important request fields, stored with the key to detect a key reused for a different request.' },
      { term: 'Replay horizon', means: 'The longest time after the first attempt at which a retry or redelivery can still arrive.' },
      { term: 'Inbox (idempotent consumer)', means: 'A table of message IDs a consumer has processed, written in the same transaction as the effect.' },
      { term: 'Deduplication window', means: 'How long a system remembers IDs to drop duplicates; for SQS FIFO it is 5 minutes.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One POST through an idempotency layer',
      alt: 'The request arrives with a key. The server tries to insert the key with a fingerprint. If the insert wins it runs the handler and stores the response. If the key exists it compares fingerprints and either replays the stored response, returns 409 while in progress, or returns 422 on a mismatch.',
      art: `
 POST /charges  Idempotency-Key: 7f3a...  body{amount:20}
   |
   v
 INSERT key, fp=sha256(body), status=started
   |-- inserted (new) ---> run handler, charge card
   |                       UPDATE status=done, response
   |                       return 201
   '-- conflict (seen) --> load row
          fp differs        -> 422 key reused
          status=started    -> 409 still running
          status=done       -> replay stored 201
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A row keyed by `(tenant_id, idempotency_key)` with `fingerprint`, `status` (started, done), a recovery point for multi-step work, `locked_at`, the stored status code and body, and `created_at` for expiry. The primary key or unique index is what makes the claim atomic.',
      },
      {
        layer: 'Memory',
        detail:
          'Each key costs roughly the key plus fingerprint plus the stored response (often 0.5–2 KB). Retention, not traffic, dominates size: 500 writes/s for 24 hours is 43 million keys. Redis keeps them in RAM; a database keeps them on disk with a hot working set.',
      },
      {
        layer: 'CPU',
        detail:
          'The extra work per request is one indexed insert, one update and a hash of the body (SHA-256 of a few KB is microseconds). The cost that matters is the extra write round-trip on every mutating call.',
      },
      {
        layer: 'Network',
        detail:
          'Keys only help if the client reuses them: generate the key once per logical operation, persist it, and send it on every retry. For downstream calls, derive child keys (e.g. `key + ":charge"`) so every hop is idempotent too.',
      },
      {
        layer: 'Control plane',
        detail:
          'Policy decides the key scope (per account), retention (Stripe: removable after at least 24 hours; Adyen: 7 to 14 days), which status codes are stored as final, and how expired rows are reaped without hurting the primary workload.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Where the key comes from',
      intro:
        'Deduplication is only as good as the key. It must be the same on every retry of one logical operation and different for genuinely new operations. There are four common sources.',
      strategies: [
        {
          name: 'Client-supplied idempotency key (header)',
          plain: 'The client generates a random unique key once per operation and sends it with every attempt.',
          how: [
            'Client creates a UUIDv4 when the user clicks Pay, stores it with the pending operation, and sends `Idempotency-Key: <uuid>`.',
            'Every retry, including after an app restart, reuses the stored key.',
            'Server scopes the key to the caller (account or API credential) so two customers cannot collide.',
            'The IETF `Idempotency-Key` header draft standardises the header name and suggests 409 for in-progress and 422 for a reused key with a different payload.',
          ],
          diagram: {
            title: 'One key, many attempts',
            alt: 'The client creates key K once, then sends attempt one which times out, attempt two which gets a replayed response. The card is charged once.',
            art: `
 client: user taps Pay -> key K = uuid4()  (saved)
   attempt 1  POST K  ---> charged, response lost
   attempt 2  POST K  ---> "seen K" -> replay 201
   attempt 3  POST K  ---> "seen K" -> replay 201
 server charges once; lab: 331 duplicates -> 0
`,
          },
          pros: ['Works for any operation, including ones with no natural unique field.', 'Client controls retry identity across restarts.'],
          cons: [
            'Clients must implement it correctly (one key per operation, not per attempt).',
            'Adds a write and storage on the server for every mutating call.',
          ],
          useCases: ['Public payment and order APIs; Stripe and Adyen accept idempotency keys on POST requests.'],
          avoidWhen: 'The operation already has a natural unique identifier the server can enforce, such as an invoice number.',
        },
        {
          name: 'Natural business key (order id, invoice number)',
          plain: 'Use a field that is already unique in the business domain as the dedup key.',
          how: [
            'Add a unique constraint on the business identifier, e.g. `UNIQUE (merchant_id, invoice_number)`.',
            'A duplicate insert fails with a constraint violation, which the API maps to "already exists" and returns the existing resource.',
            'No separate key table is needed for simple creates.',
          ],
          diagram: {
            title: 'The data is the key',
            alt: 'Two requests to create invoice INV-7 for merchant M arrive. The first inserts. The second violates the unique constraint and the API returns the existing invoice.',
            art: `
 create invoice (M, INV-7) --> INSERT ok      -> 201
 create invoice (M, INV-7) --> unique violation
                               SELECT existing -> 200
 UNIQUE (merchant_id, invoice_number)
`,
          },
          pros: ['No extra store; durability equals the data itself.', 'Never expires, so there is no replay-horizon problem.'],
          cons: ['Only works for creates with a real unique field.', 'Does not store the original response; edits to the request are not detected.'],
          useCases: ['Ledger entries, invoices, user sign-up by email, one active order per cart.'],
          avoidWhen: 'Two genuinely different operations can share the same field (two payments for the same order).',
        },
        {
          name: 'Content-derived key (hash of the request)',
          plain: 'Compute the key from the message content, so identical content is treated as a duplicate.',
          how: [
            'Key = SHA-256 of a canonical form of the important fields.',
            'SQS FIFO content-based deduplication works this way: a SHA-256 of the body becomes the deduplication ID.',
            'Powertools Idempotency can derive the key from a JMESPath selection of the event.',
          ],
          diagram: {
            title: 'Same bytes, same key',
            alt: 'Two messages with the same body produce the same hash and are deduplicated. A message with a different body produces a different hash.',
            art: `
 body {"user":1,"sku":9} --sha256--> 4c1e...  new
 body {"user":1,"sku":9} --sha256--> 4c1e...  duplicate
 body {"user":1,"sku":7} --sha256--> a90b...  new
 danger: two real orders with the same body collapse
`,
          },
          pros: ['No client cooperation needed.', 'Good for retries of identical event payloads.'],
          cons: [
            'Two genuine identical requests (buy the same item twice) are wrongly merged.',
            'Non-canonical serialisation (field order, timestamps) breaks matching.',
          ],
          useCases: ['Event ingestion and webhooks where identical payloads really are duplicates.'],
          avoidWhen: 'Users can legitimately repeat the same action; use a client key.',
        },
        {
          name: 'Server-issued request token (two-step create)',
          plain: 'The server hands out a token first; the client then submits the operation with that token.',
          how: [
            'Client calls `POST /checkout-sessions` and receives a token or resource id in a pending state.',
            'Client confirms with `POST /checkout-sessions/{id}/confirm`; confirming twice is a no-op on an already-confirmed resource.',
            'The resource id is the idempotency key, and it is unique because the server created it.',
          ],
          diagram: {
            title: 'Reserve an id, then act',
            alt: 'The client first creates a pending resource and gets id 81. It then confirms resource 81; a retried confirm finds it already confirmed and returns the same result.',
            art: `
 1. POST /orders          -> 201 {id: 81, PENDING}
 2. POST /orders/81/pay   -> PAID
    retry /orders/81/pay  -> already PAID, same result
 the create step itself may duplicate: harmless
 pending rows expire if never confirmed
`,
          },
          pros: [
            'Uniqueness comes from the server, so clients cannot generate bad keys.',
            'The state machine on the resource makes confirms naturally idempotent.',
          ],
          cons: ['An extra round-trip.', 'Abandoned pending resources need cleanup.'],
          useCases: ['Checkout and payment-intent style flows; multi-step forms.'],
          avoidWhen: 'Latency budget cannot afford an extra call, or the client is a fire-and-forget producer.',
        },
      ],
    },
    {
      name: 'The atomic claim: recording the key safely',
      intro:
        'Checking "have I seen this key?" and recording it must be one atomic operation; otherwise two concurrent copies both see "new". Every store offers a primitive for this.',
      strategies: [
        {
          name: 'Unique constraint claim (INSERT ... ON CONFLICT DO NOTHING)',
          plain: 'Insert the key into a table with a primary key; if the insert affects zero rows, someone else already claimed it.',
          how: [
            "`INSERT INTO idem(key, fp, status) VALUES ($1, $2, 'started') ON CONFLICT DO NOTHING RETURNING key`.",
            'One row returned: you own the key; run the handler.',
            'No row returned: `SELECT` the existing row and decide replay, 409 or 422.',
            'Postgres documents that ON CONFLICT gives an atomic insert-or-alternative outcome even under high concurrency.',
          ],
          diagram: {
            title: 'Only one insert wins',
            alt: 'Request A and request B with the same key both insert at the same time. The unique index lets A insert one row; B gets zero rows and reads the existing row instead.',
            art: `
 A: INSERT k ... ON CONFLICT DO NOTHING -> 1 row  (owner)
 B: INSERT k ... ON CONFLICT DO NOTHING -> 0 rows
 B: SELECT status FROM idem WHERE key=k  -> started
 B: return 409, retry later
 lab: check-then-insert 287 doubles, claim 0
`,
          },
          pros: ['Correct under any concurrency; the database enforces it.', 'Can share a transaction with the business write.'],
          cons: ['An extra write per request on the primary database.', 'Expired rows must be deleted, which creates vacuum or compaction work.'],
          useCases: ['APIs whose business data already lives in Postgres or MySQL.'],
          avoidWhen: 'The business data is in another system, so the claim cannot share a transaction with the effect; consider a recovery-point design.',
        },
        {
          name: 'Conditional write (DynamoDB attribute_not_exists)',
          plain: 'Write the key item only if no item with that key exists, in one conditional request.',
          how: [
            '`PutItem` with `ConditionExpression: attribute_not_exists(pk)`.',
            'On `ConditionalCheckFailedException`, read the item and decide replay, in-progress or mismatch.',
            'Store an epoch `expires_at` attribute and enable DynamoDB TTL to delete old keys.',
            'Powertools Idempotency uses DynamoDB this way by default.',
          ],
          diagram: {
            title: 'Put only if absent',
            alt: 'A conditional put with attribute not exists succeeds for the first request. A second put for the same key fails the condition and the code reads the existing item.',
            art: `
 PutItem pk=K status=INPROGRESS
   ConditionExpression: attribute_not_exists(pk)
     first  -> ok, run handler, then status=COMPLETE
     second -> ConditionalCheckFailed -> GetItem K
               INPROGRESS -> 409 | COMPLETE -> replay
`,
          },
          pros: ['Serverless, scales horizontally, TTL deletes are free of write capacity.', 'Single-digit millisecond claims.'],
          cons: [
            'TTL deletion is lazy (within a few days), so expiry checks must also compare `expires_at` in code.',
            'No transaction with data in other stores.',
          ],
          useCases: ['Lambda and serverless APIs; AWS Powertools Idempotency utility.'],
          avoidWhen: 'Your business write is in a relational database; claim in the same database instead.',
        },
        {
          name: 'Redis SET NX with expiry',
          plain: 'Use `SET key value NX EX ttl` in Redis: it sets the key only if missing, with a built-in expiry.',
          how: [
            '`SET idem:{tenant}:{key} started NX EX 86400` returns OK only for the first caller.',
            'After the handler, overwrite the value with the stored response, keeping the TTL (`KEEPTTL`).',
            'Treat Redis as a fast first line; for money, also enforce uniqueness in the durable store.',
          ],
          diagram: {
            title: 'Fast claim, weaker durability',
            alt: 'A request sets a key with NX and an expiry in Redis. A duplicate gets nil. A note shows that an asynchronous replica may lose recent keys on failover.',
            art: `
 SET idem:acct9:K started NX EX 86400 -> OK   (owner)
 SET idem:acct9:K started NX EX 86400 -> nil  (dupe)
 primary --async--> replica
    failover before replication -> K forgotten
 use for speed; back money paths with a DB constraint
`,
          },
          pros: ['Sub-millisecond, TTL built in.', 'Offloads dedup from the primary database.'],
          cons: ['Asynchronous replication means a failover can forget keys.', 'Cannot share a transaction with the business effect.'],
          useCases: ['High-rate, low-stakes dedup: notifications, analytics events, rate-limited actions.'],
          avoidWhen: 'A duplicate costs money and the key is the only protection.',
        },
        {
          name: 'Claim in the same transaction as the effect',
          plain: 'Insert the key and make the business change in one local database transaction, so they commit or roll back together.',
          how: [
            '`BEGIN; INSERT key; INSERT ledger_entry; UPDATE key SET response; COMMIT;`',
            'A crash anywhere rolls back both: no key without effect, no effect without key.',
            'For external calls (a card network) split the work into atomic phases with recovery points, as in Brandur Leach’s Postgres design.',
          ],
          diagram: {
            title: 'Key and effect commit together',
            alt: 'In one transaction the key row and the ledger row are inserted and the response stored. A crash before commit leaves nothing, so a retry starts cleanly.',
            art: `
 BEGIN
   INSERT idem(K, fp, started)
   INSERT ledger(account 9, -20.00)
   UPDATE idem SET status=done, response=201
 COMMIT          crash before here -> nothing persisted
                 crash after here  -> retry replays 201
`,
          },
          pros: ['Strongest local correctness: no half states.', 'No extra system to operate.'],
          cons: ['Only covers effects inside the same database.', 'Long transactions holding the key row lock hurt throughput.'],
          useCases: ['Ledgers, wallets, internal balance transfers.'],
          avoidWhen: 'The effect is an external API call; you cannot roll that back, so use phases plus the downstream’s own key.',
        },
      ],
    },
    {
      name: 'What to return and how long to remember',
      intro:
        'After the claim, the store decides what a duplicate sees: the original response, an in-progress signal, or an error for misuse. It also decides how long keys live.',
      strategies: [
        {
          name: 'Request fingerprint (body hash check)',
          plain: 'Store a hash of the request with the key; if the same key comes back with a different body, reject it.',
          how: [
            'Fingerprint = SHA-256 of a canonical form of method, path and the fields that affect the outcome.',
            'On a duplicate key, compare fingerprints: equal means replay, different means 422.',
            'Stripe compares incoming parameters with the original request and errors if they differ.',
            'Exclude volatile fields (timestamps, tracing headers) or legitimate retries look like mismatches.',
          ],
          diagram: {
            title: 'Same key, different body',
            alt: 'The first request with key K charges 20 dollars and stores a fingerprint. A second request with the same key but 50 dollars has a different fingerprint and is rejected with 422 instead of silently replaying the 20 dollar response.',
            art: `
 K, {amount: 2000} fp=91ab -> charged 2000, stored
 K, {amount: 5000} fp=c3d7 -> fp != 91ab -> 422
 without fingerprint: replay "charged 2000"
   client thinks 5000 was charged (lab: 200 cases)
`,
          },
          pros: ['Turns a silent client bug into a loud error.', 'Cheap: one hash per request.'],
          cons: ['Canonicalisation must be stable across client versions.', 'Choosing which fields count takes care.'],
          useCases: ['Every public idempotent API; the IETF draft describes an idempotency fingerprint.'],
          avoidWhen: 'Only internal callers with a key derived from the content itself (the key already is the fingerprint).',
        },
        {
          name: 'Stored response replay',
          plain: 'Save the status code and body of the first completed attempt and return exactly that to every duplicate.',
          how: [
            'After the handler finishes, store `status_code` and `response_body` with the key.',
            'Duplicates get the stored bytes, so clients see one consistent answer.',
            'Decide which outcomes are final: successes and deterministic 4xx errors; usually not 5xx or timeouts.',
          ],
          diagram: {
            title: 'Replay the first answer',
            alt: 'Attempt one charges the card and stores a 201 response. Attempts two and three get the same 201 body from the store without touching the payment logic.',
            art: `
 attempt 1 -> handler -> 201 {charge: ch_1} -> store
 attempt 2 -> store hit -> 201 {charge: ch_1}
 attempt 3 -> store hit -> 201 {charge: ch_1}
 do NOT store 503: lab 536 payments stuck -> 0
`,
          },
          pros: ['Clients see the same result regardless of which attempt got through.', 'Downstream systems are not touched again.'],
          cons: ['Response bodies add storage.', 'Caching a transient error as final makes it permanent for that key.'],
          useCases: ['Create and charge endpoints; Adyen returns the original response for a processed key.'],
          avoidWhen: 'The response is huge or personalised per read; store a reference to the created resource instead.',
        },
        {
          name: 'In-progress lock with lease (409 Conflict)',
          plain: 'While the first attempt is still running, tell duplicates to wait, and let a stale lock be taken over after a lease expires.',
          how: [
            'The claim row starts as `started` with `locked_at = now()`.',
            'A duplicate seeing `started` and a fresh lock returns 409 (IETF draft) or a retriable error; Adyen returns a `transient-error: true` header in this race.',
            'If `locked_at` is older than the lease (e.g. 60 s) the worker crashed; a new attempt may take over from the last recovery point.',
          ],
          diagram: {
            title: 'Wait, or take over a stale lock',
            alt: 'Request B arrives while A is still working and gets 409. Much later, A has crashed and its lock is older than the lease, so request C takes over and resumes.',
            art: `
 t=0    A claims K, locked_at=0, status=started
 t=1    B sees started, lock fresh   -> 409, retry
 t=0..  A crashes mid-way
 t=90   C sees started, lock age 90 s > lease 60 s
        C takes the lock and resumes from recovery point
`,
          },
          pros: ['Prevents two attempts from running the same work concurrently.', 'Crashed attempts do not block a key forever.'],
          cons: ['Lease too short: a slow but alive attempt is taken over and work runs twice.', 'Clients must handle 409 with backoff.'],
          useCases: ['Long-running or multi-step handlers that call external services.'],
          avoidWhen: 'The handler is a single local transaction; the database lock already serialises duplicates.',
        },
        {
          name: 'Recovery points (atomic phases)',
          plain: 'Split a request into phases, each committed with a checkpoint, so a retry resumes after the last finished phase.',
          how: [
            'Phase 1 (one transaction): claim key, create ride record, set `recovery_point = ride_created`.',
            'Phase 2: call the payment provider with a derived key; on success commit `recovery_point = charged`.',
            'Phase 3: send receipt via outbox; set `recovery_point = finished` and store the response.',
            'A retry reads the recovery point and skips completed phases (Brandur Leach’s Postgres design).',
          ],
          diagram: {
            title: 'Resume from the checkpoint',
            alt: 'A request goes through three phases with recovery points started, ride created, charged and finished. A crash after the charge means the retry skips straight to sending the receipt.',
            art: `
 started -> ride_created -> charged -> finished
   [tx 1]      [Stripe call,   [tx 3: outbox
               key K:charge]    receipt]
 crash here ---------------^
 retry reads recovery_point=charged -> runs tx 3 only
`,
          },
          pros: ['Handles external side effects that cannot share a transaction.', 'Retries do the minimum remaining work.'],
          cons: ['More schema and state-machine code.', 'Each external call still needs its own idempotency key.'],
          useCases: ['Payment flows mixing local data and third-party APIs.'],
          avoidWhen: 'Everything happens in one database transaction; a single atomic claim is enough.',
        },
        {
          name: 'TTL and key expiry',
          plain: 'Keep keys long enough to outlast every possible retry, then delete them so the store stays small.',
          how: [
            'Choose retention from the replay horizon: client retry window, offline mobile queues, job reruns.',
            'Published examples: Stripe keys removable after at least 24 hours; Adyen 7 to 14 days; Powertools default 1 hour; SQS FIFO 5 minutes.',
            'Delete in small batches by `created_at` index, or use partitioned tables and drop whole partitions.',
          ],
          diagram: {
            title: 'TTL must exceed the replay horizon',
            alt: 'A timeline shows most retries within a minute, some within hours and a few after days. A one hour TTL lets 869 late retries through, 24 hours lets 79 through, seven days lets none through in the lab.',
            art: `
 retries: |||||||||||| ....  .   .     .        .
          0  1 min    6 h          24 h       72 h
 TTL  1 h : 869 late retries become duplicates
 TTL 24 h :  79
 TTL  7 d :   0   (lab, 10,000 retries)
`,
          },
          pros: ['Bounds storage and index size.', 'Explicit retention is easy to document for API clients.'],
          cons: ['Too short reopens the duplicate window.', 'Too long costs storage and reaping work.'],
          useCases: ['Every idempotency store; publish the window in the API docs.'],
          avoidWhen: 'Keys are natural business keys with permanent uniqueness; never expire those.',
        },
      ],
    },
    {
      name: 'Deduplication in messaging pipelines',
      intro:
        'Queues and streams usually deliver at least once, so duplicates are normal. Producers can avoid sending duplicates, and consumers must cope with the ones that arrive anyway.',
      strategies: [
        {
          name: 'Producer-side deduplication (Kafka idempotent producer, SQS FIFO)',
          plain: 'The broker drops a message it has already accepted from the same producer, so send retries do not create copies.',
          how: [
            'Kafka: `enable.idempotence=true`; the producer gets a producer id and sends sequence numbers per partition, so the broker discards retried batches.',
            'SQS FIFO: a `MessageDeduplicationId` (or content-based SHA-256) suppresses duplicates within a 5-minute window.',
            'Only covers producer-to-broker retries, not consumer reprocessing.',
          ],
          diagram: {
            title: 'Broker drops the retried batch',
            alt: 'A producer sends batch with sequence 7, the acknowledgement is lost, and it resends sequence 7. The broker sees it already has 7 for this producer and drops the copy.',
            art: `
 producer pid=12
   send seq=7 --> broker appends 7, ack lost
   send seq=7 --> broker: last seq for pid 12 is 7
                  duplicate -> ack, do not append
 consumer side duplicates still possible
`,
          },
          pros: ['Zero application code for send retries.', 'Cheap: a few integers of state per producer and partition.'],
          cons: [
            'Window or scope is limited (per producer session, or 5 minutes in SQS FIFO).',
            'Does nothing for a consumer that crashes before committing its offset.',
          ],
          useCases: ['Any Kafka producer (enable it by default); FIFO queues for commands.'],
          avoidWhen: 'You think it gives end-to-end exactly-once; consumers still need an inbox or idempotent effects.',
        },
        {
          name: 'Consumer inbox table (idempotent consumer)',
          plain: 'The consumer records each processed message ID in the same transaction as its effect and skips IDs it has already seen.',
          how: [
            'Table `processed(consumer, message_id) PRIMARY KEY`.',
            'In one transaction: insert the message ID; if it conflicts, skip; else apply the effect.',
            'Commit, then ack or commit the offset. A crash before the ack causes redelivery, which the inbox ignores.',
            'microservices.io describes this as the Idempotent Consumer pattern with a PROCESSED_MESSAGES table.',
          ],
          diagram: {
            title: 'Inbox and effect in one transaction',
            alt: 'A message is delivered, the consumer inserts its ID and applies the effect in one transaction, then crashes before ack. The message is redelivered, the insert conflicts, and the effect is skipped.',
            art: `
 deliver m42 -> BEGIN
                INSERT processed(m42)     ok
                UPDATE stock -1
                COMMIT
                crash before ack
 redeliver m42 -> INSERT processed(m42) conflict -> skip
 lab: no inbox 182 dupes, separate tx 94, same tx 0
`,
          },
          pros: ['Turns at-least-once delivery into effectively-once effects.', 'Works with any broker.'],
          cons: ['Only works when the effect is in the same database as the inbox.', 'Inbox grows; needs a retention policy beyond the redelivery horizon.'],
          useCases: ['Event consumers updating their own database: projections, order status, stock.'],
          avoidWhen: 'The effect is an external call; pass a derived idempotency key to that service instead.',
        },
        {
          name: 'Sequence-number high-water mark',
          plain: 'Store the highest sequence number processed per producer or entity, and ignore anything at or below it.',
          how: [
            'Each event carries `(entity_id, version)` with a monotonically increasing version.',
            'Apply with `UPDATE ... SET ..., version = :v WHERE id = :id AND version < :v`.',
            'Zero rows updated means a duplicate or stale event; skip it.',
          ],
          diagram: {
            title: 'Only move forward',
            alt: 'An account row is at version 5. Event version 6 applies. A redelivered version 6 and a late version 4 are both ignored because they are not greater than the stored version.',
            art: `
 account 9 at version 5
   event v6 -> 6 > 5  apply, version = 6
   event v6 -> 6 > 6? no  skip (duplicate)
   event v4 -> 4 > 6? no  skip (stale)
 one integer per entity instead of one row per message
`,
          },
          pros: ['Constant storage per entity; never needs reaping.', 'Also rejects out-of-order stale events.'],
          cons: ['Requires ordered, gap-aware versions from the producer.', 'Cannot dedup events that are not tied to one entity.'],
          useCases: ['CDC streams, replicated state, per-aggregate event streams.'],
          avoidWhen: 'Events from many producers interleave without a shared order; use an inbox of message IDs.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Keys collide across tenants',
      plain: 'Keys are stored in one global namespace, so two customers who happen to send the same key (a counter, an order number) see each other’s results.',
      symptom: 'A customer receives a replayed response containing another customer’s charge or resource, or a valid request is rejected with 422.',
      detect: 'Alert when a replayed response’s owner differs from the caller; audit key formats (short, sequential keys are a red flag).',
      prevent:
        'Scope the primary key as `(tenant_id, key)` or `(api_credential, key)`; Adyen stores keys at company-account level. Require high-entropy keys (UUIDv4).',
      fix: 'Migrate to scoped keys, review any cross-tenant replays as a data exposure incident, and reject non-random keys.',
      diagram: {
        title: 'Global vs scoped key',
        alt: 'Merchant A and merchant B both send key 1001. With a global namespace, B gets A’s stored response. With keys scoped by tenant, both are processed separately.',
        art: `
 global:  A sends key 1001 -> stored {charge A}
          B sends key 1001 -> replay {charge A}   leak!
 scoped:  (A, 1001) -> {charge A}
          (B, 1001) -> {charge B}
`,
      },
    },
    {
      name: 'Transient errors cached as final',
      plain: 'The first attempt failed because a downstream was briefly down, and the store saved that 503 as the final response for the key.',
      symptom: 'Every retry with the same key returns the same 503 forever, even after the downstream recovers; customers must start over with a new key.',
      detect: 'Count stored responses by status code; any stored 5xx or timeout is suspicious. Lab: 536 of 10,000 payments stuck.',
      prevent:
        'Store only final outcomes (2xx and deterministic 4xx). On 5xx or timeout, release the key or mark it retriable; Adyen signals this with a `transient-error` header.',
      fix: 'Delete stored 5xx rows for affected keys so retries can run, after checking the downstream did not actually complete the work.',
    },
    {
      name: 'Inbox written outside the effect’s transaction',
      plain:
        'The consumer applies the effect, commits, then records the message ID in a second step; a crash in between leaves the effect done but the ID missing.',
      symptom: 'Occasional duplicate effects after consumer restarts or deploys, even though an inbox exists.',
      detect: 'Correlate duplicates with consumer restarts; compare effect counts with distinct message IDs.',
      prevent: 'Insert the inbox row and apply the effect in **one** transaction; ack only after commit.',
      fix: 'Merge the two writes into one transaction and reconcile the duplicates created so far.',
    },
    {
      name: 'Two regions accept the same key',
      plain: 'In an active-active setup each region checks its own copy of the store; a retry routed to the other region is not recognised.',
      symptom: 'Duplicate charges whose two attempts were served by different regions, typically during a regional failover or DNS change.',
      detect: 'Daily join of effects by idempotency key across regions; alert on any key with effects in two regions.',
      prevent:
        'Home each tenant (or key range) in one region for writes, or use a strongly consistent global store for the claim. Adyen notes keys are not checked across regions when targeting several regional endpoints.',
      fix: 'Pin clients to a home region with sticky routing and refund or reverse cross-region duplicates.',
    },
    {
      name: 'Idempotency store outage blocks all writes',
      plain: 'Every mutating request needs a claim, so when the store is down or slow the whole write path fails.',
      symptom: 'Checkout or order creation error rate tracks the idempotency store’s latency and availability.',
      detect: 'Separate SLO and dashboards for the claim step; latency percentiles of the claim write.',
      prevent:
        'Keep the claim in the same highly available database as the data, or size and replicate a dedicated store like a tier-0 dependency. Decide explicitly whether to fail closed (reject) or open (process without dedup) per endpoint.',
      fix: 'Fail closed for money paths; for low-stakes paths, temporarily fail open with alerts and reconcile later.',
    },
    {
      name: 'Downstream call made without a propagated key',
      plain:
        'The API is idempotent at the edge, but the service calls a payment provider or another service without passing a key, so a retried internal call duplicates the effect.',
      symptom: 'Edge logs show one request, yet the provider shows two charges after an internal timeout and retry.',
      detect: 'Trace internal calls and check each mutating hop carries an idempotency key; compare provider records with your own.',
      prevent: 'Derive child keys deterministically (`parent_key + ":charge"`) and send them on every downstream mutating call.',
      fix: 'Add keys to internal clients and reconcile historical duplicates with the provider.',
    },
  ],
  matrix: {
    caption: 'Key sources, claim primitives and dedup mechanisms compared (relative, typical API and messaging workloads).',
    rows: [
      {
        strategy: 'Client idempotency key',
        latency: '+1 write per request',
        consistency: 'Exact per logical op',
        complexity: 'Medium (client work)',
        cost: 'Key + response storage',
        bestFor: 'Public mutating APIs',
      },
      {
        strategy: 'Natural business key',
        latency: 'None extra',
        consistency: 'Permanent uniqueness',
        complexity: 'Low',
        cost: 'One unique index',
        bestFor: 'Creates with real unique ids',
      },
      {
        strategy: 'Content hash key',
        latency: 'Hash only',
        consistency: 'Merges identical real ops',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Webhooks, event ingest',
      },
      {
        strategy: 'Server-issued token',
        latency: '+1 round-trip',
        consistency: 'Exact',
        complexity: 'Medium',
        cost: 'Pending rows',
        bestFor: 'Checkout flows',
      },
      {
        strategy: 'Unique constraint claim',
        latency: '~1 DB write',
        consistency: 'Atomic, transactional',
        complexity: 'Low',
        cost: 'Reaping work',
        bestFor: 'Data in the same SQL DB',
      },
      {
        strategy: 'Conditional write',
        latency: 'Single-digit ms',
        consistency: 'Atomic per item',
        complexity: 'Low',
        cost: 'Per-request pricing',
        bestFor: 'Serverless',
      },
      {
        strategy: 'Redis SET NX',
        latency: 'Sub-ms',
        consistency: 'Can lose keys on failover',
        complexity: 'Low',
        cost: 'RAM',
        bestFor: 'Low-stakes, high rate',
      },
      {
        strategy: 'Fingerprint check',
        latency: 'Hash only',
        consistency: 'Detects key misuse',
        complexity: 'Low',
        cost: '32 bytes per key',
        bestFor: 'Every public API',
      },
      {
        strategy: 'Recovery points',
        latency: 'One tx per phase',
        consistency: 'Resumable multi-step',
        complexity: 'High',
        cost: 'State machine code',
        bestFor: 'Local data + external API',
      },
      {
        strategy: 'Producer dedup',
        latency: 'None visible',
        consistency: 'Send retries only',
        complexity: 'Very low',
        cost: 'Broker state',
        bestFor: 'Kafka, SQS FIFO producers',
      },
      {
        strategy: 'Consumer inbox',
        latency: '+1 insert per message',
        consistency: 'Effectively once locally',
        complexity: 'Low',
        cost: 'Inbox table',
        bestFor: 'Consumers writing own DB',
      },
      {
        strategy: 'Version high-water mark',
        latency: 'Conditional update',
        consistency: 'Rejects dupes and stale',
        complexity: 'Low',
        cost: 'One int per entity',
        bestFor: 'CDC and entity streams',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      '**The claim needs consistency.** Two attempts must agree on who owns a key. A store that accepts writes on both sides of a partition (async multi-region, Redis replica promotion) can let both win: that choice favours availability and gives up dedup.',
      '**Single-region home for writes** keeps the claim consistent: during a partition, tenants homed in the unreachable region cannot write (CP for those tenants).',
      '**PACELC:** without partitions, a globally consistent claim costs a cross-region round-trip on every write (PC/EC). Most systems choose a local claim in the tenant’s home region to keep latency low, accepting failover risk handled by reconciliation.',
      'For messaging, dedup windows (SQS FIFO 5 minutes) trade memory for coverage; duplicates outside the window are the consumer’s job.',
    ],
  },
  tools: [
    {
      name: 'PostgreSQL / MySQL unique index',
      type: 'Open source',
      pickWhen: 'Your data is relational: `INSERT ... ON CONFLICT` claims in the same transaction as the effect.',
      avoidWhen: 'Very high write rates on a key table that already strains the primary.',
    },
    {
      name: 'Amazon DynamoDB',
      type: 'Managed cloud',
      pickWhen: 'Serverless APIs: conditional `PutItem` claims plus free TTL deletes.',
      avoidWhen: 'The business write is elsewhere and you need one transaction.',
    },
    {
      name: 'Redis',
      type: 'Open source',
      pickWhen: '`SET NX EX` for fast, low-stakes dedup with built-in expiry.',
      avoidWhen: 'A lost key on failover costs money.',
    },
    {
      name: 'Powertools for AWS Lambda: Idempotency',
      type: 'Library',
      pickWhen: 'Lambda handlers: decorator with DynamoDB or Redis persistence, payload hashing, in-progress handling and expiry.',
      avoidWhen: 'Non-Lambda services; it is built around the Lambda execution model.',
    },
    {
      name: 'Kafka idempotent producer',
      type: 'Open source',
      pickWhen: 'Any Kafka producer: `enable.idempotence=true` removes send-retry duplicates.',
      avoidWhen: 'You expect it to dedup consumer reprocessing; it does not.',
    },
    {
      name: 'Amazon SQS FIFO',
      type: 'Managed cloud',
      pickWhen: 'Command queues needing a 5-minute dedup window by ID or content hash.',
      avoidWhen: 'Throughput needs exceed FIFO limits or duplicates arrive after minutes.',
    },
    {
      name: 'IETF Idempotency-Key header',
      type: 'Protocol',
      pickWhen: 'Designing a public HTTP API: standard header name and 409/422 semantics.',
      avoidWhen: 'Internal RPC where a field in the request message is simpler.',
    },
  ],
  companies: [
    {
      company: 'Stripe',
      what: 'Accepts an `Idempotency-Key` header on POST requests. Keys are up to 255 characters; for API v1 they can be removed after they are at least 24 hours old. Stripe compares parameters with the original request and errors on a mismatch, and does not save a result when validation fails or a concurrent request with the same key is executing.',
      source: { title: 'Stripe API reference: Idempotent requests', url: 'https://docs.stripe.com/api/idempotent_requests' },
    },
    {
      company: 'Amazon',
      what: 'The Builders’ Library describes idempotent APIs built on a unique **client request identifier** (called `ClientToken` in the EC2 API), recorded atomically with the resource, and returning a semantically equivalent response on retries.',
      source: {
        title: 'Amazon Builders’ Library: Making retries safe with idempotent APIs',
        url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
      },
    },
    {
      company: 'Adyen',
      what: 'Accepts an `idempotency-key` header (up to 64 characters). Keys are scoped to the company account and valid for 7 to 14 days; they are not checked across regions when several regional endpoints are used. A concurrent duplicate gets a `transient-error: true` header, meaning retry later with the same key.',
      source: { title: 'Adyen: API idempotency', url: 'https://docs.adyen.com/development-resources/api-idempotency/' },
    },
  ],
  lab: {
    title: 'Six idempotency decisions, measured with SQLite',
    goal: 'Use an in-memory SQLite database to see how keys, atomic claims, fingerprints, TTLs, inboxes and error handling change duplicate counts. Made-up probabilities in a simplified model, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only, includes sqlite3).', 'About one second of CPU.'],
    file: {
      name: 'idem_lab.py',
      code: `# Idempotency store decisions, simulated with SQLite in memory (a toy model, not a benchmark).
import hashlib
import random
import sqlite3

def new_db():
    db = sqlite3.connect(":memory:")
    db.execute("CREATE TABLE charges (id INTEGER PRIMARY KEY, order_id INT, amount INT)")
    db.execute("CREATE TABLE idem (key TEXT PRIMARY KEY, fp TEXT, status TEXT, response TEXT)")
    return db

def fingerprint(body):
    return hashlib.sha256(body.encode()).hexdigest()[:16]

def charge(db, order_id, amount, key=None, use_fp=True):
    body = "order=%d&amount=%d" % (order_id, amount)
    if key is not None:
        cur = db.execute("INSERT OR IGNORE INTO idem VALUES (?, ?, 'started', NULL)", (key, fingerprint(body)))
        if cur.rowcount == 0:
            fp, status, resp = db.execute("SELECT fp, status, response FROM idem WHERE key = ?", (key,)).fetchone()
            if use_fp and fp != fingerprint(body):
                return "422 key reused with a different body"
            return "replay " + str(resp)
    db.execute("INSERT INTO charges (order_id, amount) VALUES (?, ?)", (order_id, amount))
    resp = "200 charged %d" % amount
    if key is not None:
        db.execute("UPDATE idem SET status = 'done', response = ? WHERE key = ?", (resp, key))
    db.commit()
    return resp

print("1) 10,000 payments, 3% of responses lost, client retries up to 3 times")
for mode in ["no key", "same key per payment"]:
    rnd = random.Random(1)
    db = new_db()
    replays = 0
    for order in range(10000):
        for attempt in range(4):
            r = charge(db, order, 100, key=("k-%d" % order) if mode != "no key" else None)
            if r.startswith("replay"):
                replays += 1
            if rnd.random() >= 0.03:
                break
    dupes = db.execute("SELECT COUNT(*) - COUNT(DISTINCT order_id) FROM charges").fetchone()[0]
    print("%-21s: duplicate charges %3d, replayed responses %3d" % (mode, dupes, replays))

print()
print("2) 1,000 pairs of concurrent requests with the same key, random interleaving")
rnd = random.Random(2)
naive_double = 0
atomic_double = 0
for i in range(1000):
    seen = set()
    # naive model: in 30% of pairs both reads happen before either insert
    if rnd.random() < 0.3:
        a_ok = "k" not in seen
        b_ok = "k" not in seen
        seen.add("k")
    else:
        a_ok = "k" not in seen
        seen.add("k")
        b_ok = "k" not in seen
    naive_double += 1 if (a_ok and b_ok) else 0
    db = new_db()
    wins = 0
    for _ in range(2):
        wins += db.execute("INSERT OR IGNORE INTO idem VALUES ('k', '', 'started', NULL)").rowcount
    atomic_double += 1 if wins > 1 else 0
print("check-then-insert     : %3d pairs both executed" % naive_double)
print("INSERT OR IGNORE claim: %3d pairs both executed" % atomic_double)

print()
print("3) A buggy client reuses the order id as key after editing the amount (200 cases)")
for use_fp in [False, True]:
    db = new_db()
    wrong = 0
    rejected = 0
    for order in range(200):
        charge(db, order, 2000, key="order-%d" % order, use_fp=use_fp)
        r = charge(db, order, 5000, key="order-%d" % order, use_fp=use_fp)
        if r.startswith("replay"):
            wrong += 1
        if r.startswith("422"):
            rejected += 1
    print("fingerprint %-3s: silent wrong replays %3d, rejected with 422 %3d" % ("on" if use_fp else "off", wrong, rejected))

print()
print("4) Retry horizon vs key TTL (10,000 retries, some from offline phones)")
rnd = random.Random(4)
delays = []
for _ in range(10000):
    p = rnd.random()
    if p < 0.90:
        delays.append(rnd.uniform(0.1, 60))
    elif p < 0.99:
        delays.append(rnd.uniform(60, 6 * 3600))
    else:
        delays.append(rnd.uniform(6 * 3600, 72 * 3600))
for name, ttl in [(" 1 hour ", 3600), ("24 hours", 86400), (" 7 days ", 7 * 86400)]:
    leaked = sum(1 for d in delays if d > ttl)
    print("TTL %s: %4d retries arrive after the key expired -> duplicates" % (name, leaked))

print()
print("5) Queue consumer, at-least-once delivery, 2% crash after the effect, before the ack")
for mode in ["no inbox", "inbox, separate tx", "inbox, same tx as effect"]:
    rnd = random.Random(5)
    effects = {}
    inbox = set()
    for msg in range(10000):
        delivered = 0
        while True:
            delivered += 1
            crash_after_effect = rnd.random() < 0.02 and delivered == 1
            crash_before_inbox = rnd.random() < 0.5
            if mode != "no inbox" and msg in inbox:
                break
            effects[msg] = effects.get(msg, 0) + 1
            if mode == "inbox, same tx as effect":
                inbox.add(msg)
            elif mode == "inbox, separate tx" and not (crash_after_effect and crash_before_inbox):
                inbox.add(msg)
            if not crash_after_effect:
                break
    dup = sum(v - 1 for v in effects.values())
    print("%-25s: duplicate effects %3d" % (mode, dup))

print()
print("6) 5% of first attempts get a transient 503 from the bank; the client retries once")
for mode in ["store 503 as final", "release key on 5xx"]:
    rnd = random.Random(6)
    stored = {}
    failed = 0
    for order in range(10000):
        first = "503" if rnd.random() < 0.05 else "200"
        if first == "200" or mode == "store 503 as final":
            stored[order] = first
        retry = stored.get(order, "200")
        if retry == "503":
            failed += 1
    print("%-19s: payments still failing after retry %3d" % (mode, failed))
print("done")`,
    },
    run: 'python3 idem_lab.py',
    expect: [
      'no key               : duplicate charges 331',
      'same key per payment : duplicate charges   0',
      'INSERT OR IGNORE claim:   0 pairs both executed',
      'fingerprint on : silent wrong replays   0, rejected with 422 200',
      'TTL 24 hours:   79 retries arrive after the key expired',
      'inbox, same tx as effect : duplicate effects   0',
      'store 503 as final : payments still failing after retry 536',
      'done',
    ],
    sample: `1) 10,000 payments, 3% of responses lost, client retries up to 3 times
no key               : duplicate charges 331, replayed responses   0
same key per payment : duplicate charges   0, replayed responses 331

2) 1,000 pairs of concurrent requests with the same key, random interleaving
check-then-insert     : 287 pairs both executed
INSERT OR IGNORE claim:   0 pairs both executed

3) A buggy client reuses the order id as key after editing the amount (200 cases)
fingerprint off: silent wrong replays 200, rejected with 422   0
fingerprint on : silent wrong replays   0, rejected with 422 200

4) Retry horizon vs key TTL (10,000 retries, some from offline phones)
TTL  1 hour :  869 retries arrive after the key expired -> duplicates
TTL 24 hours:   79 retries arrive after the key expired -> duplicates
TTL  7 days :    0 retries arrive after the key expired -> duplicates

5) Queue consumer, at-least-once delivery, 2% crash after the effect, before the ack
no inbox                 : duplicate effects 182
inbox, separate tx       : duplicate effects  94
inbox, same tx as effect : duplicate effects   0

6) 5% of first attempts get a transient 503 from the bank; the client retries once
store 503 as final : payments still failing after retry 536
release key on 5xx : payments still failing after retry   0
done`,
    observe: [
      'Losing 3% of responses with up to 3 retries creates **331** duplicate charges without keys; with one key per payment the same retries become 331 harmless replays.',
      'In this model 30% of concurrent pairs read before either writes, so check-then-insert runs both; a single `INSERT OR IGNORE` claim never does.',
      'Without a fingerprint, a reused key silently replays the old $20 response for a $50 request; with it the client gets a 422 and can fix its bug.',
      'TTL must outlast the slowest retry: 1 hour lets 869 late retries through, 24 hours 79, 7 days none, for this made-up retry distribution.',
      'An inbox written in a separate transaction still leaks about half the duplicates; only the same transaction as the effect removes them.',
      'Storing a transient 503 as the final response makes **536** payments fail permanently, even though the bank recovered.',
    ],
    tryNext: [
      'Change the loss rate `0.03` to `0.10` in section 1 and watch duplicates grow while keyed results stay at 0.',
      'In section 4, make 5% of retries come from offline phones (change `0.99` to `0.95`) and find the smallest safe TTL.',
      'In section 5, change the `0.5` in `crash_before_inbox` to `1.0`; the separate-transaction inbox now behaves like no inbox.',
      'Add a `use_fp` check that ignores a `ts=` timestamp field and see how volatile fields cause false mismatches.',
    ],
    realTool: {
      title: 'Optional: a Postgres idempotency claim by hand',
      prereqs: ['Docker.', 'Port 5432 free.'],
      files: [
        {
          name: 'idem.sql',
          lang: 'sql',
          code: `CREATE TABLE idem (
  tenant_id bigint, key text, fp text, status text, response jsonb,
  created_at timestamptz DEFAULT now(),
  PRIMARY KEY (tenant_id, key)
);
-- first attempt: one row returned, this request owns the key
INSERT INTO idem (tenant_id, key, fp, status) VALUES (9, 'k-1', 'fp-a', 'started')
  ON CONFLICT DO NOTHING RETURNING key;
UPDATE idem SET status = 'done', response = '{"charge": "ch_1"}' WHERE tenant_id = 9 AND key = 'k-1';
-- retry: zero rows returned, so read the stored response instead
INSERT INTO idem (tenant_id, key, fp, status) VALUES (9, 'k-1', 'fp-a', 'started')
  ON CONFLICT DO NOTHING RETURNING key;
SELECT status, fp, response FROM idem WHERE tenant_id = 9 AND key = 'k-1';`,
        },
      ],
      run: [
        'docker run -d --name pgidem -p 5432:5432 -e POSTGRES_PASSWORD=pw postgres:16',
        'docker exec -i pgidem psql -U postgres < idem.sql',
        'docker rm -f pgidem',
      ],
      expected: [
        'The first `INSERT ... RETURNING` prints one row (`k-1`); the second prints `(0 rows)`.',
        'The final `SELECT` shows `done`, `fp-a` and the stored response, which a retry would replay.',
      ],
    },
  },
  math: {
    question:
      'A payments API handles 2,000 mutating requests/s at peak and 500/s on average. Keys are kept for 7 days. How much storage does the idempotency table need, how many writes per second does it add, and how much RAM would a 24-hour Redis store need instead?',
    assumptions: [
      'Each record is about 1.3 KB: key, fingerprint, status, timestamps and a 1 KB stored response (assumption).',
      'Indexes and dead-row bloat add about 50% on disk (assumption).',
      'Each request writes twice: the claim insert and the final update.',
      'Expired keys are deleted at the same average rate they are created.',
    ],
    steps: [
      { say: 'Keys created per day at the average rate', expr: '500 * 86400', value: 43200000, unit: 'keys/day' },
      { say: 'Keys retained for 7 days', expr: 's1 * 7', value: 302400000, unit: 'keys' },
      { say: 'Raw storage at 1.3 KB each', expr: 's2 * 1300 / 1e9', value: 393.12, unit: 'GB' },
      { say: 'With 50% index and bloat overhead', expr: 's3 * 1.5', value: 589.68, unit: 'GB' },
      { say: 'Extra writes at peak (claim + update)', expr: '2000 * 2', value: 4000, unit: 'writes/s' },
      { say: 'Average delete rate from expiry', expr: '500', value: 500, unit: 'deletes/s' },
      { say: 'RAM for a 24-hour Redis store instead', expr: 's1 * 1300 / 1e9', value: 56.16, unit: 'GB' },
    ],
    answer:
      'About **590 GB** on disk for 7 days of keys, **4,000 extra writes/s** at peak and about **500 deletes/s** of reaping. Partition the table by day and drop old partitions instead of deleting rows. A 24-hour Redis store would need about **56 GB** of RAM before replication.',
    sanity:
      'Storage is driven by retention x response size: storing only a resource id instead of a 1 KB body would cut it roughly 5x. 4,000 writes/s is well within one tuned Postgres primary, but it competes with the business writes, so measure both together.',
  },
  practice: [
    {
      q: 'A mobile app generates a new UUID on every retry of "Pay". What happens?',
      options: [
        'Retries are deduplicated',
        'Each retry looks new, so lost responses cause duplicate charges',
        'The server returns 422',
        'The fingerprint catches it',
      ],
      answer: 1,
      why: 'The key must be created once per logical operation and reused; a fresh key per attempt defeats the store.',
    },
    {
      q: 'Your ledger and idempotency keys are in the same Postgres. What is the strongest design?',
      options: [
        'Redis SET NX before the transaction',
        'Check then insert in two queries',
        'Insert the key and the ledger row in one transaction',
        'Rely on client retries being rare',
      ],
      answer: 2,
      why: 'One transaction makes key and effect commit or roll back together, with no half state.',
    },
    {
      q: 'The first attempt failed with 503 because a downstream was down. What should the store do with the key?',
      options: ['Release it or mark it retriable', 'Store the 503 as final', 'Delete all keys for the tenant', 'Return 422 to retries'],
      answer: 0,
      why: 'Transient failures are not final outcomes; storing them makes the failure permanent for that key.',
    },
    {
      q: 'A Kafka consumer updates its own database and sometimes crashes before committing the offset. What removes the duplicates?',
      options: [
        '`enable.idempotence=true` on the producer',
        'An inbox table written in the same transaction as the update',
        'A longer session timeout',
        'SQS FIFO',
      ],
      answer: 1,
      why: 'Producer idempotence only covers send retries; consumer reprocessing needs an inbox or idempotent effects.',
    },
    {
      q: 'Offline phones may retry up to 3 days later. Which TTL is safe?',
      options: ['5 minutes', '1 hour', '24 hours', 'At least 3 days plus margin, e.g. 7 days'],
      answer: 3,
      why: 'TTL must exceed the replay horizon; anything shorter lets late retries through as new requests.',
    },
  ],
  rapidFire: [
    {
      q: 'What makes an idempotency claim safe under concurrency?',
      a: 'One atomic operation that checks and records the key: a unique-constraint insert, a conditional write, or `SET NX`. Never a separate read then write.',
    },
    {
      q: 'Why store a request fingerprint?',
      a: 'To detect a key reused with a different request; return 422 instead of replaying a response for a different operation.',
    },
    {
      q: 'How long should keys live?',
      a: 'Longer than the slowest possible retry or redelivery (the replay horizon); Stripe uses at least 24 hours, Adyen 7 to 14 days.',
    },
    {
      q: 'What does a duplicate get while the first attempt is still running?',
      a: 'A retriable conflict (409 in the IETF draft) so the client backs off and retries; a lease lets a crashed attempt be taken over.',
    },
    {
      q: 'Is the Kafka idempotent producer enough for exactly-once processing?',
      a: 'No. It removes duplicates from producer send retries; consumers still need an inbox, version checks or idempotent effects.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design idempotency for a "send money to a friend" API used by a mobile app on unreliable networks.',
      level: 'SDE-2',
      clarify: [
        'How long can a phone stay offline and still retry the same transfer?',
        'Is the ledger in our own database or at a partner bank?',
        'Peak transfers per second?',
      ],
      estimate: [
        'Assume 300 transfers/s peak, 100/s average, 7-day key retention: about 60 million keys, roughly 80 GB with 1.3 KB records.',
        'Two extra writes per transfer: 600 writes/s at peak.',
      ],
      design: [
        'App creates a UUIDv4 when the user confirms, stores it with the pending transfer and sends it as `Idempotency-Key` on every retry.',
        'Server claims `(user_id, key)` with fingerprint in the same Postgres transaction that writes the two ledger entries and the stored response.',
        'Duplicates: same fingerprint replays the stored response; different fingerprint returns 422; in-progress returns 409.',
        'Keys kept 7 days in daily partitions; partitions older than that are dropped.',
      ],
      failures: [
        'Response lost after commit: the retry replays the stored 201; no second transfer.',
        'App reinstalled and loses the key: the user may resend; show recent transfers before allowing a repeat.',
      ],
      tradeoffs: [
        'Same-database claim is simple and transactional but adds load to the ledger primary.',
        'Long retention covers offline phones but costs storage; storing only the transfer id keeps rows small.',
      ],
      diagram: {
        title: 'Transfer with key and ledger in one tx',
        alt: 'The phone sends key K with the transfer. The server, in one transaction, claims K, writes debit and credit entries, and stores the response. A retry with K replays the response.',
        art: `
 phone: K = uuid4() saved -> POST /transfers  K
 server BEGIN
          INSERT idem(user, K, fp)    conflict? replay
          INSERT ledger debit / credit
          UPDATE idem response=201
        COMMIT
 retry K -> replay 201 (no second transfer)
`,
      },
      signal:
        'Puts the claim and the ledger write in one transaction, sizes TTL from the offline retry horizon, and handles mismatch and in-progress cases explicitly.',
    },
    {
      prompt:
        'A marketplace runs active-active in two regions. Payouts to sellers are occasionally duplicated during regional failovers. Redesign the idempotency layer.',
      level: 'SDE-3',
      clarify: [
        'Does the payout provider accept idempotency keys, and for how long?',
        'Can a seller be homed in one region, or must any region accept writes for any seller?',
        'What is the acceptable delay for a payout during a failover?',
      ],
      estimate: [
        'Assume 50 payouts/s; even a 0.1% cross-region duplicate rate during failover is real money, so the target is zero duplicates.',
        'A cross-region consistent write adds roughly one inter-region round-trip (tens of ms) per payout, acceptable for a batch-like flow.',
      ],
      design: [
        'Home each seller in one region for payout writes; route requests by seller id, and forward from the other region rather than writing locally.',
        'Claim `(seller_id, payout_id)` with a unique constraint in the home region’s database in the same transaction as the payout record.',
        'Call the provider with a derived key (`payout_id + ":send"`) so even a duplicate internal attempt is deduplicated at the provider, within its key window.',
        'Failover: move a seller’s home only after its in-progress payouts are resolved (query provider status by key) and the key table is replicated.',
        'Daily reconciliation of provider payouts against payout records, keyed by the derived key.',
      ],
      failures: [
        'Region lost with in-progress payouts: the new home queries the provider by key before retrying, never blindly resends.',
        'Provider key window shorter than our retry horizon: keep our own claim as the source of truth and alert on retries near the provider window.',
        'Async replication lag hides a recent claim: block payouts for migrating sellers until replication catches up.',
      ],
      tradeoffs: [
        'Homing sellers loses some availability during a regional outage (payouts wait) in exchange for no duplicate payouts.',
        'Forwarding adds cross-region latency for misrouted requests.',
        'Two layers of keys (ours and provider’s) add complexity but protect against either side forgetting.',
      ],
      signal:
        'Recognises that the claim needs a single consistent owner, chooses consistency over availability for money, propagates keys to the provider, and plans failover around unknown outcomes.',
    },
  ],
  sources: [
    { title: 'Stripe API reference: Idempotent requests', url: 'https://docs.stripe.com/api/idempotent_requests' },
    { title: 'Stripe blog: Designing robust and predictable APIs with idempotency', url: 'https://stripe.com/blog/idempotency' },
    { title: 'Brandur Leach: Implementing Stripe-like idempotency keys in Postgres', url: 'https://brandur.org/idempotency-keys' },
    { title: 'IETF draft: The Idempotency-Key HTTP header field', url: 'https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/' },
    {
      title: 'Amazon Builders’ Library: Making retries safe with idempotent APIs',
      url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
    },
    { title: 'Adyen: API idempotency', url: 'https://docs.adyen.com/development-resources/api-idempotency/' },
    {
      title: 'Amazon SQS: message deduplication ID',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/using-messagededuplicationid-property.html',
    },
    {
      title: 'Amazon SQS: exactly-once processing in FIFO queues',
      url: 'https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-exactly-once-processing.html',
    },
    { title: 'Powertools for AWS Lambda (Python): Idempotency', url: 'https://docs.powertools.aws.dev/lambda/python/latest/utilities/idempotency/' },
    {
      title: 'Confluent: Kafka producer configuration (enable.idempotence)',
      url: 'https://docs.confluent.io/platform/current/installation/configuration/producer-configs.html',
    },
    { title: 'PostgreSQL: INSERT ... ON CONFLICT', url: 'https://www.postgresql.org/docs/current/sql-insert.html' },
    { title: 'Redis: SET command (NX, EX)', url: 'https://redis.io/docs/latest/commands/set/' },
    {
      title: 'Amazon DynamoDB: condition expressions',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Expressions.ConditionExpressions.html',
    },
    { title: 'Amazon DynamoDB: Time to Live', url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/howitworks-ttl.html' },
    { title: 'microservices.io: Idempotent Consumer', url: 'https://microservices.io/patterns/communication-style/idempotent-consumer.html' },
  ],
};

export default c;
