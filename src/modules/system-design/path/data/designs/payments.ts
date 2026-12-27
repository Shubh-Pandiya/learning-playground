import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'payments',
  title: 'Payment system',
  level: 'SDE-3',
  prompt:
    'Design the payment backend for an online marketplace. Charge buyers\' cards through an external payment service provider (PSP), record every money movement, and pay sellers later. A customer must never be charged twice and no payment may be lost.',
  clarify: [
    'How many payments per day, and what peak during sales events?',
    'Do we store card numbers, or does the PSP tokenise them for us (keeping us mostly out of PCI scope)?',
    'Is the charge synchronous at checkout, or can confirmation arrive later by webhook?',
    'One PSP or several, and which currencies?',
    'Are refunds, partial captures and seller payouts in scope?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: create a payment for an order, handle 3-D Secure and async results, refund, record ledger entries, pay sellers out.',
        why: 'Payments are a lifecycle, not a single call; scoping the lifecycle shows where state and failures live.',
        kw: ['charge', 'refund', 'ledger', 'payout'],
      },
      {
        text: 'Correctness first: exactly-once effect per payment, no lost money, every cent traceable in the ledger and auditable for years.',
        why: 'A payment system that is fast but sometimes double-charges is unusable; correctness is the main requirement.',
        kw: ['exactly once', 'no double charge', 'auditable', 'correctness'],
      },
      {
        text: 'API p99 under about 3 s including the PSP; availability 99.95%+; strong consistency for balances and payment state.',
        why: 'PSP latency dominates; strong consistency on balances rules out eventually consistent stores for the core.',
        kw: ['latency', 'availability', 'strong consistency', 'balances'],
      },
    ],
    estimates: [
      {
        text: 'Assume 10M payments/day: about 116/s on average and about 1,200/s at a 10x sale peak.',
        why: 'A thousand-odd writes per second fits a well-tuned relational primary, so you can keep ACID transactions.',
        kw: ['10m payments', '116', 'tps', 'peak'],
      },
      {
        text: 'With PSP calls taking about 2 s, peak in-flight calls are about 1,200 x 2 = 2,400; size connection pools and timeouts for that.',
        why: 'Little\'s law on a slow dependency is what sizes threads and pools; ignoring it causes pool exhaustion at peak.',
        kw: ['in-flight', 'little', 'concurrency', 'connection pool'],
      },
      {
        text: 'About 4 ledger entries per payment is 40M rows/day; at about 200 B that is about 8 GB/day, roughly 3 TB/year.',
        why: 'Years of retention (often 7+) make ledger storage tens of TB, so plan partitioning by time and archiving.',
        kw: ['ledger rows', '8 gb', 'per year', 'storage'],
      },
    ],
    api: [
      {
        text: '`POST /v1/payments` with `Idempotency-Key` header and `{orderId, amount: 4999, currency: "USD", paymentMethodToken}`.',
        why: 'The key makes retries safe; integer minor units (cents) avoid floating-point rounding errors.',
        kw: ['idempotency-key', 'post /v1/payments', 'minor units', 'cents'],
      },
      {
        text: 'Response `{paymentId, status: pending | requires_action | succeeded | failed}`; `GET /v1/payments/{id}` to poll.',
        why: 'Explicit non-final states let clients handle 3-D Secure and slow PSPs without guessing.',
        kw: ['status', 'pending', 'requires_action', 'get payment'],
      },
      {
        text: '`POST /v1/payments/{id}/refunds {amount}` with its own `Idempotency-Key`; partial refunds allowed up to the captured amount.',
        why: 'Refunds move money too, so they need the same retry safety as charges.',
        kw: ['refund', 'partial refund', 'idempotency'],
      },
      {
        text: '`POST /v1/webhooks/psp` verifies the PSP signature and dedupes by PSP event id before acting.',
        why: 'Webhooks can be forged or delivered more than once; both must be handled.',
        kw: ['webhook', 'signature', 'event id', 'dedupe'],
      },
    ],
    data: [
      {
        text: '`idempotency_keys(merchant_id, key, request_hash, status, response, locked_until)`, unique on `(merchant_id, key)`.',
        why: 'The unique insert is the atomic "first writer wins"; the request hash catches a reused key with a different body.',
        kw: ['idempotency table', 'unique', 'request hash', 'stored response'],
      },
      {
        text: '`payments(payment_id, order_id, amount, currency, state, psp_ref, version)`; state changes are conditional on the current state.',
        why: 'A versioned state machine stops a late failure webhook from overwriting a success.',
        kw: ['payments table', 'state', 'version', 'psp_ref'],
      },
      {
        text: '`ledger_entries(entry_id, txn_id, account_id, amount_signed, currency, created_at)` append-only; each `txn_id` sums to zero.',
        why: 'Double-entry means money is only moved, never created; any bug shows up as a non-zero sum.',
        kw: ['double-entry', 'ledger', 'append-only', 'sums to zero', 'debit credit'],
      },
      {
        text: '`outbox(id, topic, payload, created_at, published_at)` written in the same transaction as the state change; relational DB for all core tables.',
        why: 'ACID transactions across payment, ledger and outbox rows are the simplest way to keep them consistent.',
        kw: ['outbox', 'same transaction', 'relational', 'acid'],
      },
    ],
    hld: [
      {
        text: 'Client -> API gateway -> payment service: claim the idempotency key, insert payment `pending` + outbox row, then call the PSP adapter.',
        why: 'Recording intent before calling out means a crash can always be recovered by looking at pending rows.',
        kw: ['payment service', 'pending', 'psp adapter', 'record intent'],
      },
      {
        text: 'PSP adapter calls the provider with an idempotency key derived from `payment_id`, with timeouts, retries and a circuit breaker.',
        why: 'Deriving the PSP key from our id means our own retries can never create a second charge at the provider.',
        kw: ['psp', 'adapter', 'circuit breaker', 'retry'],
      },
      {
        text: 'On result (response or webhook), one transaction updates payment state, writes ledger entries and an outbox event.',
        why: 'Doing these in one transaction removes the "paid but no ledger entry" class of bugs.',
        kw: ['transaction', 'ledger entries', 'webhook', 'update state'],
      },
      {
        text: 'An outbox relay publishes events to a queue for orders, notifications and payouts; a daily reconciliation job checks the PSP settlement file.',
        why: 'Downstream systems get every event at least once, and reconciliation catches whatever slipped through.',
        kw: ['outbox relay', 'reconciliation', 'settlement', 'events'],
      },
    ],
    deep: [
      {
        text: 'Idempotency end to end: client key -> our key table -> PSP key from `payment_id` -> webhook dedupe by event id -> unique ledger `txn_id`.',
        why: 'One missing link (for example, a new PSP key on retry) is enough to charge a customer twice.',
        kw: ['end to end', 'idempotency', 'psp key', 'dedupe'],
      },
      {
        text: 'Unknown outcome on PSP timeout: mark `unknown`, never retry with a new key; retry the same key with backoff and jitter or query the PSP.',
        why: 'A timeout does not mean failure; the card may already be charged.',
        kw: ['timeout', 'unknown', 'backoff', 'jitter'],
      },
      {
        text: 'Recovery worker scans payments stuck in `pending` or `unknown` beyond about 5–10 minutes and asks the PSP for the true status.',
        why: 'Webhooks can be lost; a sweep is the safety net that moves every payment to a final state.',
        kw: ['stuck', 'recovery job', 'sweep', 'pending'],
      },
      {
        text: 'Reconciliation: match each PSP settlement line to ledger entries by `psp_ref` and amount; mismatches go to a queue for humans.',
        why: 'It is the only way to detect missing, duplicated or wrong-amount movements that every other check missed.',
        kw: ['reconciliation', 'settlement file', 'mismatch', 'match'],
      },
    ],
    tradeoffs: [
      {
        text: 'A relational DB gives ACID across payment, ledger and outbox; a NoSQL store scales writes further but needs careful single-item designs.',
        why: 'At about 1k TPS the relational choice is safe and simpler; say when you would shard.',
        kw: ['sql vs nosql', 'acid', 'scale'],
      },
      {
        text: 'Async confirmation (return `pending`, finish by webhook) survives slow PSPs; synchronous gives simpler UX but ties checkout to PSP latency.',
        why: 'Real PSP flows like 3-D Secure are async anyway, so the design must handle both.',
        kw: ['async', 'synchronous', 'webhook', 'pending'],
      },
      {
        text: 'Multiple PSPs add failover and better rates but multiply integrations and reconciliation work.',
        why: 'A second PSP is only worth it once one provider\'s outages or fees cost more than the extra engineering.',
        kw: ['multiple psp', 'failover', 'routing'],
      },
    ],
    failures: [
      {
        text: 'Crash after the PSP charged but before our DB update: the payment stays `pending`; webhook or recovery job finalises it.',
        why: 'This is the classic gap; without a recovery path the customer is charged and the order never completes.',
        kw: ['crash', 'charged but not recorded', 'recovery'],
      },
      {
        text: 'Duplicate or out-of-order webhooks: dedupe by event id and apply only valid state transitions using the version.',
        why: 'PSPs retry webhooks; applying "failed" after "succeeded" would refund or cancel a good order.',
        kw: ['duplicate webhook', 'out of order', 'state transition'],
      },
      {
        text: 'PSP outage: circuit breaker opens fast; new payments route to a backup PSP if configured, in-flight ones wait for recovery.',
        why: 'Without a breaker, threads pile up waiting on a dead provider and the whole checkout goes down.',
        kw: ['psp outage', 'circuit breaker', 'backup psp'],
      },
      {
        text: 'DB primary failure: synchronous replica with zero data loss; alert on any ledger transaction that does not sum to zero.',
        why: 'Losing a committed ledger row means losing track of real money.',
        kw: ['synchronous replica', 'failover', 'ledger alert', 'rpo'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Payment backend',
    layers: [
      { name: 'Clients', items: ['Checkout web and mobile', 'Order service (internal)'], tone: 'accent' },
      { name: 'Payment API', items: ['API gateway (auth, rate limit)', 'Payment service + idempotency', 'Webhook handler (signed)'], tone: 'info' },
      {
        name: 'Core state',
        items: ['Payments DB: state machine', 'Double-entry ledger', 'Outbox table to queue'],
        tone: 'violet',
      },
      {
        name: 'External and batch',
        items: ['PSP adapter (retry, breaker)', 'Payment provider (PSP)', 'Recovery job for stuck payments', 'Daily reconciliation'],
        tone: 'neutral',
      },
    ],
    caption: 'Record intent first, call the PSP with a stable key, then update state, ledger and outbox in one transaction.',
  },
  narration: [
    {
      say: 'The checkout sends a payment request with an idempotency key. The payment service inserts the key; a retry with the same key gets the stored response.',
      focus: ['Clients', 'Payment API'],
    },
    {
      say: 'The service records the payment as pending, in the same transaction as an outbox row. Intent is now saved before any money moves.',
      focus: ['Payment API', 'Core state'],
    },
    {
      say: 'The PSP adapter calls the provider with a key derived from the payment id, with a timeout and a circuit breaker.',
      focus: ['Payment API', 'External and batch'],
    },
    {
      say: 'The result comes back directly or by a signed webhook. One transaction moves the state to succeeded, writes balanced ledger entries, and adds an outbox event.',
      focus: ['Payment API', 'Core state'],
    },
    {
      say: 'The outbox relay publishes the event so orders and notifications can react. A recovery job settles any payment stuck in pending.',
      focus: ['Core state', 'External and batch', 'Clients'],
    },
    {
      say: 'Each day, reconciliation matches the PSP settlement file line by line against the ledger, and flags any mismatch for a human.',
      focus: ['External and batch', 'Core state'],
    },
  ],
  decisions: [
    {
      decision: 'Idempotency keys at every hop, with the PSP key derived from our payment id.',
      gain: 'Retries anywhere in the chain can never cause a second charge.',
      lose: 'Extra storage, a lookup on every request, and rules for key expiry and reuse.',
      wrongWhen: 'Never for money movement; only read-only calls can skip it.',
    },
    {
      decision: 'Append-only double-entry ledger in a relational database.',
      gain: 'Every cent is traceable; errors show up as unbalanced transactions; corrections are explicit reversing entries.',
      lose: 'More rows than a single balance column, and balances must be computed or cached carefully.',
      wrongWhen: 'You only forward money to a PSP and never hold balances; the PSP records may then be enough early on.',
    },
    {
      decision: 'Transactional outbox for downstream events instead of publishing directly.',
      gain: 'Events are never lost or sent for changes that rolled back.',
      lose: 'A relay process to run, and consumers must handle duplicates.',
      wrongWhen: 'Nothing downstream depends on payment events, or the database offers built-in change capture you already trust.',
    },
  ],
  pitfalls: [
    'Retrying a timed-out PSP call with a new key, so the customer is charged twice.',
    'Storing amounts as floating point instead of integer minor units.',
    'Updating a balance column in place with no ledger, so there is no audit trail when numbers disagree.',
    'Skipping reconciliation and trusting that webhooks always arrive.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Two requests with the same idempotency key arrive at the same moment. What does the second one get?',
        a: 'Only one unique insert succeeds; the other finds the row still in progress (`locked_until` in the future) and gets a 409 "retry later" instead of running the payment again. Once the first finishes, any retry gets the stored response.',
      },
      {
        q: 'How long do you keep idempotency keys, and what goes wrong if they expire too early?',
        a: 'Keep them longer than any client\'s retry window, typically 24 hours to several days. If a key expires first, a late retry looks new, so also enforce a unique constraint allowing only one successful payment per `order_id`.',
      },
      {
        q: 'With an append-only ledger growing by 40M rows a day, how do you read an account balance quickly?',
        a: 'Keep a balance row updated in the same transaction as the ledger entries, or take periodic checkpoints and add only the entries since the last one. A nightly job checks that each stored balance equals the sum of its entries.',
      },
      {
        q: 'The marketplace fee account gets an entry on every payment. Is that a hot row at 1,200 TPS?',
        a: 'Yes: updating one balance row 1,200 times a second serialises on its row lock. Split it into N sub-accounts chosen by hash and sum them on read, or skip a running balance for that account and derive it from entries in batches.',
      },
      {
        q: 'Do integer minor units always mean cents (amount / 100)?',
        a: 'No. The ISO 4217 exponent varies: JPY has 0 decimals, USD has 2, and KWD or BHD have 3. Store the integer amount with its currency and look up the exponent; never hard-code 100.',
      },
    ],
    scenarios: [
      {
        q: 'Reconciliation finds 312 payments the PSP settled but your database marks `failed`. What happened and what do you do?',
        a: 'The usual cause is code that moved a payment to `failed` on a PSP timeout, so the later success webhook was rejected because `failed` was treated as final. Fix the rule so a timeout only ever leads to `unknown`, then correct each case with an explicit, audited transition plus balancing ledger entries, and either fulfil the order or refund. Alert on the daily mismatch count and on how long payments sit in `unknown`.',
      },
      {
        q: 'During a flash sale at 1,200 TPS, PSP p99 latency climbs from 2 s to 8 s. How does the system cope?',
        a: 'By Little\'s law in-flight calls jump from about 2,400 to about 9,600, which drains connection pools and stalls unrelated requests. Cap concurrent PSP calls with a bulkhead, return `pending` to the client after a short wait and finish via webhook, and trip the circuit breaker on latency as well as errors so new payments can go to a backup PSP. Watch in-flight count, pool saturation and the age of `pending` payments.',
      },
    ],
  },
  kinds: ['idem-store', 'db', 'saga', 'queue', 'circuit-breaker', 'api-gateway', 'worker'],
  patterns: ['idempotency', 'outbox', 'saga', 'circuit-breaker'],
  read: [
    { title: 'Stripe engineering blog: APIs with idempotency', url: 'https://stripe.com/blog/idempotency', note: 'Why idempotency keys make payment retries safe, from a payment provider.', free: true },
    { title: 'Making retries safe with idempotent APIs (AWS Builders\' Library)', url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-apis/', note: 'Client request tokens, stored responses and key reuse with different parameters.', free: true },
    { title: 'Stripe: Receive events with webhooks', url: 'https://docs.stripe.com/webhooks', note: 'Signature checks, retries and duplicate events from a real PSP.', free: true },
    { title: 'Pattern: Transactional outbox', url: 'https://microservices.io/patterns/data/transactional-outbox.html', note: 'Writing events in the same transaction as state, then relaying them.', free: true },
  ],
};

export default d;
