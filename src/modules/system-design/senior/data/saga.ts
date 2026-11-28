import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'saga',
  framing: {
    clarify: [
      'Which steps are **reversible**, which only semantically reversible (refund, with fees and a visible statement line), and which are irreversible (an email sent, goods shipped)? That decides the step order and the pivot.',
      'What may other users observe between steps? Is a seat that is held and later released acceptable, or is overbooking a regulatory problem?',
      'Must the user get a synchronous answer, or is "booking pending, we will confirm" acceptable? This decides whether the saga can wait out a dependency outage.',
      'How long can a saga live: seconds (checkout), hours (manual review), or days (a payment that settles later)?',
      'Is the flow owned by one team, or is it a chain of reactions across teams? That is the real orchestration-versus-choreography question.',
      'What happens when a compensation itself fails: retry forever, or escalate to a human?',
    ],
    drivers: [
      '**Compensability** of each step, and where the pivot (point of no return) sits.',
      '**Isolation tolerance**: which intermediate states may leak, and how they appear in the product.',
      '**Durability of saga state**: crash anywhere and resume without losing or duplicating a step.',
      '**Observability**: "where is booking 812 stuck?" must be one query, not a log search across five services.',
    ],
  },
  variants: {
    caption: 'Orchestration on a durable engine is the common default for business-critical flows.',
    columns: ['Variant', 'Coordination', 'Visibility', 'Coupling', 'Use when'],
    rows: [
      ['**2PC / XA**', 'Coordinator; prepare then commit', 'High', 'Participants block while holding locks', 'Inside one database product or a tightly controlled cluster, rarely across services'],
      ['**Choreography** (events)', 'Each service reacts to events', 'Low: the flow is implicit', 'Loose at runtime, tight in understanding', '2–3 steps, owned by different teams, simple failure paths'],
      ['**Orchestration, hand-rolled** (state machine in a DB)', 'Orchestrator service with state table', 'High', 'Orchestrator knows every step', 'A few flows, a team that can own retries and timers'],
      ['**Durable execution** (Temporal/Cadence, Step Functions)', 'Engine persists every step and timer', 'High: history per execution', 'Workflow code coupled to the engine', 'Many long-running, business-critical flows'],
      ['**TCC** (Try-Confirm-Cancel)', 'Reserve in each service, then confirm or cancel', 'High', 'Every participant implements three operations', 'Resources that support explicit reservations (inventory, seats, card holds)'],
    ],
  },
  decisions: [
    {
      title: 'Order steps around the pivot',
      hook: 'The order of steps decides how often you compensate and how expensive each compensation is.',
      body: [
        'Structure a saga as compensable steps, then one **pivot** (the point of no return), then retriable steps that can only move forward. Put the steps most likely to fail early, while undoing them is cheap.',
        'Payments show this clearly. **Authorise** the card early: a hold is compensable by a void that costs nothing and leaves no line on the statement. **Capture** at the pivot, after seat and room are held. Charging first turns every later failure into a refund, with fees and support tickets.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Orchestrator', 'Hotels', 'Payments', 'Flights'],
        messages: [
          { from: 'Orchestrator', to: 'Hotels', label: 'hold room (risky first)' },
          { from: 'Orchestrator', to: 'Payments', label: 'authorise (hold)' },
          { from: 'Orchestrator', to: 'Flights', label: 'reserve seat' },
          { from: 'Orchestrator', to: 'Payments', label: 'capture = pivot', tone: 'accent' },
          { from: 'Orchestrator', to: 'Flights', label: 'issue ticket (retry only)', tone: 'ok' },
        ],
        caption: 'Before the pivot: compensate. After it: retry until done.',
      },
      insight: 'Authorisation holds expire (Stripe defaults to 7 days for online card payments), so the pivot must happen within that window, and long sagas must re-authorise.',
    },
    {
      title: 'A timeout is an unknown outcome, not a failure',
      hook: 'The most common saga bug: compensating a step that actually succeeded, or never undoing one that did.',
      body: [
        'When HoldRoom times out, the hold may exist. Retry with the same idempotency key (saga id plus step) until you get a definite answer. If you give up, send CancelHold anyway.',
        'Compensations must therefore be idempotent and tolerate "nothing to cancel". They must also tolerate arriving **before** the action they cancel (a delayed HoldRoom lands after CancelHold). The participant records a tombstone for the cancelled saga step and rejects the late action. In TCC literature this is the empty-rollback and suspension problem.',
      ],
      insight: 'Design every participant API with an idempotency key, a status query ("what happened to step X of saga Y?"), and a cancel that works in any order. Without the status query, the orchestrator can only guess.',
    },
    {
      title: 'No isolation: decide what users see',
      hook: 'Sagas are ACD without the I. Intermediate states are visible, so make them part of the product.',
      body: [
        'Between steps, other transactions see held seats and authorised amounts. Countermeasures: **semantic locks** (a PENDING status that other flows respect), **commutative updates** (increments rather than read-modify-write), and **re-reading** values before the pivot to catch changes.',
        'Show the state honestly: "booking pending", "payment processing". A visible pending state is far better than a confirmation that is later revoked.',
      ],
      insight: 'Pending states need timeouts. A PENDING hold with no deadline is a resource leak; every semantic lock needs an expiry and an owner that cleans it up.',
    },
    {
      title: 'Durable orchestration and stuck sagas',
      hook: 'The orchestrator\'s state is the most important data in the flow; it must survive crashes and deploys.',
      body: [
        'Persist the saga state before each step and resume from it after a crash. Steps must be invoked reliably (an outbox, or an engine like Temporal that records each activity in its history), and timers (wait 15 minutes for payment) must be durable too.',
        'Operate it as a product: a dashboard of sagas by state and age, alerts on sagas older than their SLA, a manual queue for failed compensations, and a reconciliation job against external systems (for example, the payment provider\'s settlement report).',
      ],
      insight: 'Count stuck sagas as an SLO (e.g. < 0.01% older than 1 hour). Without it, failures accumulate silently as held seats and unreconciled money.',
    },
    {
      title: 'Orchestration or choreography',
      hook: 'Choreography looks decoupled until someone asks "what is the full flow?"',
      body: [
        'Choreography suits short flows across team boundaries where each reaction is independent (OrderPlaced → send email, update loyalty points). Once there are compensations, ordering rules and timeouts, the logic is spread across services and nobody owns it.',
        'Orchestration puts the flow in one place with explicit state, which makes it observable and changeable. The cost is a component that knows every step; keep it thin (sequencing and compensation only) and leave business rules in the participants.',
      ],
      insight: 'A mixed design is common: orchestrate the core transaction, and let non-critical side effects (notifications, analytics) react to events by choreography.',
    },
  ],
  evolution: [
    { scale: 'One service, one DB', design: 'Local ACID transactions. No saga needed.', trigger: 'Data splits across services or external APIs (payments) join the flow.' },
    { scale: 'A few flows', design: 'Orchestrator with a state table, outbox for step commands, idempotent participants, a sweeper for timeouts.', trigger: 'More flows, long waits and timers, and hand-rolled retry logic multiplying.' },
    { scale: 'Many business-critical flows', design: 'Durable execution engine (Temporal/Cadence or Step Functions) with workflow versioning, a stuck-saga SLO and dashboards.', trigger: 'Throughput of the engine, workflow version management, and cross-team ownership.' },
    { scale: 'Org-wide', design: 'Orchestrated core flows per domain, choreographed side effects, reconciliation against external ledgers, on-call runbooks per saga.', trigger: 'Ongoing: governance of compensations and SLAs across teams.' },
  ],
  failures: [
    { name: 'Compensation fails', symptom: 'A seat is still held after the booking failed; money captured without a ticket.', detect: 'Count of sagas in COMPENSATING older than N minutes; failed-compensation queue depth.', mitigate: 'Retry compensations with backoff indefinitely; after a limit, move to a manual queue with an alert and a runbook.' },
    { name: 'Late action after cancel', symptom: 'A hold appears after the saga was cancelled; inventory leaks.', detect: 'Reconciliation finds holds with no live saga.', mitigate: 'Participants keep tombstones for cancelled steps and reject late actions; holds expire automatically.' },
    { name: 'Duplicate step execution', symptom: 'Two holds or two captures for one booking.', detect: 'Per-saga step counts; provider-side duplicate reports.', mitigate: 'An idempotency key per saga step, passed through to external providers.' },
    { name: 'Stuck sagas', symptom: 'Bookings stay "pending" for hours.', detect: 'Age histogram of sagas by state; alert on the tail.', mitigate: 'Durable timers with per-step deadlines; escalation to compensation or manual handling.' },
    { name: 'Orchestrator outage', symptom: 'No new bookings progress; in-flight sagas freeze.', detect: 'Orchestrator health, task-queue backlog, oldest pending task.', mitigate: 'Replicated engine/state store; idempotent resume; participants keep their own timeouts on holds.' },
  ],
  numbers: [
    { label: 'Card authorisation validity (Stripe online default)', value: '7 days', note: 'capture within the window or re-authorise' },
    { label: 'Temporal event-history limit', value: '~50k events or 50 MB per execution', note: 'long sagas use continue-as-new' },
    { label: 'Typical saga length', value: '3–8 steps' },
    { label: 'Per-step timeout', value: 'seconds, with retries', note: 'the overall saga deadline is minutes to days' },
    { label: 'Stuck-saga SLO example', value: '< 0.01% older than 1 h' },
    { label: 'Original Sagas paper', value: '1987', note: 'Garcia-Molina and Salem, for long-lived database transactions' },
  ],
  capacity: {
    question: 'Trip booking starts 750 sagas/s (three steps plus a capture). Holds last until the pivot, which takes 30 s on average. 2% of sagas fail after two steps. Size the orchestrator store and the held inventory.',
    steps: [
      'State writes: each saga records start, each step started and finished (4 steps × 2) and an end ≈ 10 writes. 750 × 10 = 7,500 writes/s on the orchestrator store.',
      'Concurrent sagas: by Little\'s law, 750/s × 30 s ≈ 22,500 in flight, each holding a seat and a room.',
      'Compensations: 2% × 750 = 15 failing sagas/s, each with two compensations = 30 compensation calls/s.',
      'Hold expiry: if the orchestrator is down for 10 minutes, the ~22,500 in-flight holds sit idle for those 10 minutes (or forever, if its state is lost) unless the participants expire holds themselves.',
    ],
    answer: 'About 7.5k durable writes/s for orchestration state, roughly 22.5k held seats and rooms at any time, and 30 compensations/s. Participants must expire holds on their own, so an orchestrator outage cannot strand inventory.',
  },
  pitfalls: [
    { trap: '"Use 2PC for consistency."', better: '2PC blocks participants while they hold locks, and most managed services and third-party APIs do not support it. Use a saga with an explicit pivot and visible pending states.' },
    { trap: 'Treating a timeout as a failure and compensating immediately.', better: 'A timeout is an unknown outcome: retry with the same key or query the status, and make the cancel order-independent.' },
    { trap: 'Charging the card as the first step.', better: 'Authorise early (cheap to void), capture at the pivot, and run the most failure-prone compensable steps first.' },
    { trap: '"Choreography is more decoupled."', better: 'It hides the flow. Orchestrate the core transaction; choreograph only independent side effects.' },
    { trap: 'No plan for failed compensations.', better: 'Retry with backoff, then a manual queue with an alert, plus reconciliation against the external system of record.' },
  ],
  interview: [
    {
      q: 'Design booking of a flight, a hotel and a payment across three services.',
      a: 'An orchestrated saga on a durable engine. Hold the room and authorise the card first, because they fail most often and are cheap to undo; reserve the seat; then capture payment as the pivot, and after that only retry forward (issue the ticket). Every step carries an idempotency key of saga id plus step, every participant offers a status query and an order-independent cancel, and holds expire on their own. The user sees "pending" until the pivot.',
      followUps: ['Where exactly is the pivot and why?', 'What does the user see if Payments is down for 10 minutes?', 'How do you handle a compensation that keeps failing?'],
      seniorSignal: 'Orders steps by risk and cost of undo, names the pivot, and covers unknown outcomes.',
    },
    {
      q: 'HoldRoom times out. What does the orchestrator do?',
      a: 'It does not know whether the hold exists. It retries HoldRoom with the same key, or queries its status, until it has a definite answer. If it decides to abort, it sends CancelHold, which must be idempotent, succeed when there is nothing to cancel, and leave a tombstone so a late HoldRoom is rejected. Treating the timeout as a failure and moving on leaks rooms; treating it as success risks charging for a room that was never held.',
      followUps: ['What if the hotel API has no status query?', 'How long do you keep tombstones?'],
      seniorSignal: 'Handles the unknown outcome explicitly, including the cancel-before-action race.',
    },
    {
      q: 'Orchestration or choreography?',
      a: 'Orchestration for the core transactional flow: the steps, compensations and timeouts are in one place, observable and changeable. Choreography for independent reactions such as notifications and analytics, where no compensation logic is involved. Pure choreography for multi-step flows with compensations spreads the logic across teams and makes "where is order 812?" hard to answer.',
      followUps: ['How do you avoid the orchestrator becoming a god service?', 'Who owns the orchestrator?'],
      seniorSignal: 'Chooses by failure-handling complexity and ownership, and proposes a mixed design.',
    },
    {
      q: 'How do you deal with the lack of isolation in a saga?',
      a: 'First make intermediate states explicit product states (PENDING with an expiry) that other flows respect as semantic locks. Use commutative updates where possible, so concurrent sagas do not overwrite each other, and re-read critical values just before the pivot. Finally order steps so the riskiest come first and the pivot comes as late as possible, which keeps the visible window short.',
      followUps: ['Give an example of a dirty read in a saga.', 'Why must semantic locks expire?'],
      seniorSignal: 'Knows the named countermeasures and connects them to product behaviour.',
    },
    {
      q: 'How would you operate sagas in production?',
      a: 'A dashboard of sagas by state and age, with an SLO on the stuck tail. Alerts on compensation failures and on pending sagas older than their deadline. A manual-resolution queue with runbooks. Nightly reconciliation against external systems, such as the payment provider\'s settlement report against our captures. And workflow versioning, so in-flight sagas finish on the code version that started them.',
      followUps: ['How do you deploy a change to a running workflow?', 'What do you reconcile against?'],
      seniorSignal: 'Treats sagas as an operational system with SLOs, reconciliation and versioning.',
    },
  ],
  takeaways: [
    'A saga is local transactions plus compensations, with **no isolation**.',
    'Order steps around the **pivot**: compensable and risky first, irreversible last.',
    'A timeout is an **unknown outcome**: retry with the same key or query status; cancels must be order-independent.',
    'Make intermediate states visible product states with expiries.',
    'Orchestrate the core flow; choreograph independent side effects.',
    'Operate it: stuck-saga SLO, manual queue, reconciliation, workflow versioning.',
  ],
};

export default d;
