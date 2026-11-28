import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'notification-fanout',
  framing: {
    clarify: [
      'Which **channels** (push, email, SMS, in-app, WebSocket) and which kinds of message: transactional (OTP, receipts), social, or broadcast marketing?',
      'What is the **largest audience** for one event (a celebrity with 30M followers, or "all users"), and how fast must it arrive?',
      'Which rules apply per user: preferences, quiet hours, frequency caps, unsubscribe and legal opt-in?',
      'Is a **duplicate** worse than a miss? For OTPs and payments, both are bad; for marketing, a miss is fine.',
      'What are the **provider limits** and costs: APNs/FCM throughput, SMS per-message price and throughput, email sending quota?',
    ],
    drivers: [
      '**Write amplification** from the largest audiences, which picks fan-out on write, on read, or hybrid.',
      '**Provider throughput**, which is the real ceiling and sets sender pool size and pacing.',
      '**Priority isolation**, so transactional messages never queue behind broadcasts.',
      '**Dedup and preferences**, so retries do not double-send and users only get what they asked for.',
    ],
  },
  variants: {
    caption: 'The audience shape decides the fan-out model; the channel decides the delivery mechanics.',
    columns: ['Model', 'Write cost', 'Read cost', 'Latency to recipient', 'Use when'],
    rows: [
      ['**Fan-out on write**', 'One job/row per recipient', 'Cheap: read your own inbox', 'Minutes for huge audiences', 'Most users have bounded audiences (personal notifications)'],
      ['**Fan-out on read**', 'One record per event', 'Merge sources at read time', 'Instant to store; computed on open', 'Huge audiences, in-app feeds, pull-based surfaces'],
      ['**Hybrid**', 'Write for normal senders only', 'Merge in a few huge senders', 'Bounded both ways', 'Social graphs with celebrities'],
      ['**Provider topics** (FCM topics, SNS)', 'One API call per broadcast', 'None', 'Provider-controlled', 'Same message to everyone, no per-user rules'],
    ],
  },
  decisions: [
    {
      title: 'The pipeline: accept, expand, deliver',
      hook: 'Each stage scales and fails on its own; none runs inside the request.',
      body: [
        'The API validates, assigns a notification id and writes one event. Fan-out workers page through the audience (10k users per task), apply preferences and emit one job per recipient per channel. Channel senders talk to providers at a paced rate.',
        'Checkpoint expansion per page so a crashed worker resumes rather than restarting the audience, which would double-send to the first pages.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'Notify API', sub: 'one event, 202', tone: 'accent' },
          { label: 'Event log', sub: 'Kafka' },
          { label: 'Fan-out', sub: 'pages + prefs' },
          { label: 'Channel queues', sub: 'per channel, priority' },
          { label: 'Senders', sub: 'token bucket', tone: 'ok' },
          { label: 'APNs / FCM / SMS', sub: 'provider limits', tone: 'warn' },
        ],
        caption: 'Every arrow is a durable buffer, so every stage can retry independently.',
      },
      insight: 'Pagination of the audience is the unit of retry. Without it, a retry of a 40M fan-out is a 40M duplicate.',
    },
    {
      title: 'Hybrid fan-out for huge audiences',
      hook: 'Write amplification is set by your largest sender, not your average one.',
      body: [
        'For in-app inboxes, fan-out on write gives cheap reads, but one post by a 30M-follower account means 30M writes and minutes of lag. Fan-out on read stores the post once but makes every inbox read merge many sources.',
        'Hybrid: fan out on write for senders below a threshold (say 1M followers); for the few above it, merge their recent posts in at read time and cache the merged result. Push notifications for celebrities are usually sampled or throttled anyway.',
      ],
      insight: 'Pick the threshold from measured write capacity and read latency, and revisit it. It is a dial, not a constant.',
    },
    {
      title: 'Pace to the provider, not to your fleet',
      hook: 'Adding senders past the provider limit only buys 429s.',
      body: [
        'APNs and FCM throttle per app or project and return 429 or `Retry-After`; SMS throughput is fixed by number type (US long codes about 1 message/s, short codes about 100/s); email providers enforce per-second quotas and reputation. Each sender pool runs a token bucket per provider account.',
        'Retries use exponential backoff with jitter and a cap. Permanent errors (APNs 410, FCM `UNREGISTERED`, invalid phone) delete the token or address immediately; transient ones go back to the queue; after N attempts the job goes to the DLQ.',
      ],
      table: {
        columns: ['Response', 'Meaning', 'Action'],
        rows: [
          ['APNs 410 / FCM UNREGISTERED', 'Token is dead', 'Delete token, do not retry'],
          ['429 / Retry-After', 'You are over the limit', 'Back off, slow the bucket'],
          ['5xx / timeout', 'Provider trouble', 'Retry with backoff, then DLQ'],
        ],
      },
      insight: 'Provider limits are a shared budget across all your traffic. Reserve part of it for transactional messages before you size any broadcast.',
    },
    {
      title: 'Priority lanes and dedup',
      hook: 'An OTP stuck behind a marketing blast is an outage for the user trying to log in.',
      body: [
        'Separate queues (and reserved sender capacity) per priority: critical (OTP, fraud), transactional (receipts, replies), bulk (marketing, digests). Bulk can be paused or shed; critical never waits.',
        'Before calling a provider, a sender claims `(notification_id, user_id, channel)` with an atomic insert in a sent log. A redelivered job sees the claim and skips. Collapse keys (APNs `apns-collapse-id`, FCM `collapse_key`) let a newer alert replace an undelivered older one on the device.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Queue', 'Sender', 'SentLog', 'APNs'],
        messages: [
          { from: 'Queue', to: 'Sender', label: 'job (notif 9, user 42)' },
          { from: 'Sender', to: 'SentLog', label: 'claim (9, 42, push)' },
          { from: 'SentLog', to: 'Sender', label: 'ok, first claim', dashed: true },
          { from: 'Sender', to: 'APNs', label: 'send' },
          { from: 'Queue', to: 'Sender', label: 'redelivered job', tone: 'warn' },
          { from: 'Sender', to: 'SentLog', label: 'claim → exists, skip', tone: 'ok' },
        ],
        caption: 'A crash between "send" and the ack can still double-send; keep that window small.',
      },
      insight: 'Dedup at the last hop is best-effort. Say which messages tolerate a rare duplicate and which need provider-side idempotency.',
    },
  ],
  evolution: [
    { scale: 'Thousands of users', design: 'API writes jobs to one queue; one worker pool sends push and email.', trigger: 'A slow channel delays the others, or a broadcast takes longer than its usefulness.' },
    { scale: 'Millions of users', design: 'Event log, fan-out workers with paged audiences, per-channel queues and paced senders, sent log, DLQ.', trigger: 'Transactional messages delayed by broadcasts; users complain about duplicates or noise.' },
    { scale: 'Tens of millions, many teams', design: 'Notification platform: priority lanes, preference and frequency-cap service, aggregation, templates, analytics.', trigger: 'Provider limits and user fatigue, not infrastructure, become the binding constraints.' },
  ],
  failures: [
    { name: 'Broadcast starves transactional traffic', symptom: 'OTP and receipt latency jumps during a campaign.', detect: 'Queue age per priority lane; OTP send latency SLO.', mitigate: 'Separate lanes with reserved capacity; pause bulk automatically when critical lag rises.' },
    { name: 'Duplicate notifications', symptom: 'Users receive the same alert two or three times after a deploy or rebalance.', detect: 'Sent-log claim conflicts; duplicate complaints.', mitigate: 'Claim before send; checkpoint audience pages; collapse keys.' },
    { name: 'Provider throttling', symptom: 'Rising 429s and backlog on one channel.', detect: 'Provider response codes per account; token-bucket wait time.', mitigate: 'Back off with jitter, pace to the limit, request higher quotas, spread over accounts where allowed.' },
    { name: 'Dead tokens waste capacity', symptom: 'Large share of sends fail with 410/UNREGISTERED.', detect: 'Failure rate by error code.', mitigate: 'Delete tokens on permanent errors; refresh tokens on app open.' },
    { name: 'Poison message loops', symptom: 'One malformed job retried forever, blocking a partition.', detect: 'Repeated attempts on one job id.', mitigate: 'Bounded retries then DLQ with an alert and replay tool.' },
  ],
  numbers: [
    { label: 'Breaking news to 40M devices in 5 min', value: '~133k sends/s' },
    { label: 'US SMS long code throughput', value: '~1 msg/s', note: 'short codes ~100 msg/s' },
    { label: 'Audience page size per fan-out task', value: '~1k–10k users' },
    { label: 'Inbox row size', value: '~200 B' },
    { label: 'Inbox rows for a 30M-follower post (fan-out on write)', value: '~6 GB' },
    { label: 'Typical retry cap before DLQ', value: '3–8 attempts', note: 'with exponential backoff and jitter' },
  ],
  capacity: {
    question: 'A sports app must push a goal alert to 20M devices within 60 s, while OTPs keep a 5 s SLO. Each sender instance sustains 2,000 sends/s and the provider allows 500k sends/s for your account. Size the push lane.',
    steps: [
      'Broadcast rate: 20M / 60 s ≈ 333k sends/s, within the provider\'s 500k/s.',
      'Reserve provider budget for critical traffic: say 20k/s for OTPs and transactional pushes, leaving 480k/s.',
      'Senders: 333k / 2k ≈ 167 instances; with 30% headroom, about 220.',
      'Fan-out: 20M users / 10k per page = 2,000 tasks; at ~1 s each over 50 workers that is ~40 s, so expansion must start immediately and stream into the queue.',
    ],
    answer: 'About 220 push senders for the bulk lane plus a small reserved pool for OTPs, with fan-out running in parallel with sending. The provider limit allows it; if it did not, the SLO would be impossible regardless of fleet size.',
  },
  pitfalls: [
    { trap: 'Looping over recipients in the API handler.', better: 'Record one event and return 202; expand asynchronously in checkpointed pages.' },
    { trap: 'One queue for all channels and priorities.', better: 'Per-channel and per-priority lanes so slow providers and broadcasts are isolated.' },
    { trap: '"Scale senders to hit the SLO."', better: 'Start from the provider limit and reserve budget for critical messages.' },
    { trap: 'Ignoring duplicates because "queues handle it".', better: 'Queues are at-least-once; claim before send and checkpoint fan-out.' },
  ],
  interview: [
    {
      q: 'Design a notification system for push, email and SMS at 100M users.',
      a: 'API writes one event per request and returns 202. Fan-out workers expand the audience in pages, apply preferences and quiet hours, and emit per-channel jobs into per-channel, per-priority queues. Sender pools pace to provider limits with token buckets, dedupe via a sent log, and send permanent failures to a DLQ. In-app inbox uses hybrid fan-out.',
      followUps: ['How do you avoid duplicates?', 'How do OTPs stay fast during a broadcast?', 'Where do preferences live?'],
      seniorSignal: 'Sizes from provider limits and isolates priorities before scaling workers.',
    },
    {
      q: 'A celebrity with 30M followers posts. What happens?',
      a: 'For the in-app feed, their post is not fanned out on write; followers merge it in at read time. Push notifications go to a subset (those who opted in for this account), paced through the bulk lane. Everything else continues normally.',
      followUps: ['Where is the threshold?', 'How do you cache the merged read?'],
      seniorSignal: 'Uses hybrid fan-out and keeps celebrity traffic from starving others.',
    },
    {
      q: 'How do you stop users getting the same notification twice?',
      a: 'Checkpoint fan-out per audience page so a retry resumes rather than restarts; claim (notification, user, channel) atomically before sending; use collapse keys so devices show only the latest. Accept a tiny window between send and record for non-critical messages.',
      followUps: ['What about SMS, where duplicates cost money?', 'How long do you keep claims?'],
      seniorSignal: 'Identifies both sources of duplicates (fan-out retry and delivery retry) and admits the residual window.',
    },
    {
      q: 'Your SMS provider is down. What happens?',
      a: 'SMS jobs accumulate in their own queue; push and email continue. Jobs carry a TTL so stale ones are dropped. For critical messages, fail over to a second SMS provider or fall back to push or email per user preference.',
      followUps: ['When do you fail over to a second provider?', 'How do you avoid sending through both?'],
      seniorSignal: 'Lane isolation, TTLs and a deliberate failover policy.',
    },
    {
      q: 'How do you avoid annoying users?',
      a: 'Preferences per channel and type, quiet hours by local time zone, frequency caps, and aggregation ("Alice and 12 others…"). Measure opt-outs and disabled push permissions as health metrics.',
      followUps: ['Where do you apply the caps: fan-out or sender?', 'How do you test changes?'],
      seniorSignal: 'Treats user fatigue as a system constraint with metrics.',
    },
  ],
  takeaways: [
    'Never fan out in the request: **accept, expand, deliver** as separate stages.',
    'Use **hybrid fan-out**: write for normal senders, read-time merge for huge ones.',
    '**Per-channel and per-priority lanes** isolate slow providers and broadcasts.',
    'Size from **provider limits**, and reserve budget for critical messages.',
    '**Claim before send** and checkpoint audience pages to avoid duplicates.',
    'Treat permanent errors as data cleanup, and park the rest in a **DLQ**.',
  ],
};

export default d;
