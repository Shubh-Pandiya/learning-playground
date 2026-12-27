import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'notifications',
  title: 'Notification system',
  level: 'SDE-2',
  prompt:
    'Design a notification system that other services call to send users push notifications, emails and SMS. It must respect user preferences, handle provider failures, and avoid sending the same message twice.',
  clarify: [
    'Which channels: mobile push (iOS and Android), email, SMS, in-app?',
    'Roughly how many notifications per day per channel, and how big are marketing campaigns?',
    'Which messages are time-critical, such as one-time passcodes, versus bulk marketing?',
    'Can users opt out per channel and per category, and do we need quiet hours?',
    'Is a rare duplicate acceptable, or must each notification be delivered at most once per user?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: send push, email and SMS from templates; honor per-user, per-category opt-outs; track delivery status.',
        why: 'Sending to users who opted out breaks trust and, for email and SMS, can break anti-spam laws.',
        kw: ['push', 'email', 'sms', 'opt out', 'preferences'],
      },
      {
        text: 'Non-functional: OTP and security alerts delivered within a few seconds at p99; bulk messages within minutes; no lost messages.',
        why: 'Different latency targets per priority is what drives separate queues later in the design.',
        kw: ['latency', 'otp', 'priority', 'seconds', 'reliable'],
      },
      {
        text: 'Delivery is at-least-once with deduplication, so users almost never see duplicates and no message is silently dropped.',
        why: 'Exactly-once to an external provider is not possible; you must say how you get close to it.',
        kw: ['at least once', 'dedup', 'duplicate', 'exactly once'],
      },
    ],
    estimates: [
      {
        text: 'Assume 10M push, 5M email and 1M SMS per day: 16M/day is about 185/s on average.',
        why: 'The average is small; the hard part is bursts, which you only see if you compute both.',
        kw: ['16m', '185', 'per second', 'per day'],
      },
      {
        text: 'A campaign of 10M pushes sent over 10 minutes is about 17k/s, roughly 90x the average.',
        why: 'Campaign bursts size the queues and worker fleet, and show why they need their own lane.',
        kw: ['campaign', 'burst', '17k', 'peak'],
      },
      {
        text: 'At about 1 KB per notification log row, 16M/day is about 16 GB/day, roughly 6 TB per year.',
        why: 'Log growth decides retention and TTL policy, and why the log lives in a store that scales out.',
        kw: ['16 gb', '6 tb', 'storage', 'log size'],
      },
      {
        text: 'Providers cap throughput (SMS and push have per-account limits), so plan send rates per provider, not just total.',
        why: 'Ignoring provider limits means your workers get throttled and the backlog grows anyway.',
        kw: ['provider limit', 'throughput', 'throttle', 'quota'],
      },
    ],
    api: [
      {
        text: '`POST /v1/notifications {user_ids, template_id, params, category, priority}` with `Idempotency-Key` returns 202 and a `notification_id`.',
        why: 'Returning 202 keeps callers fast; the idempotency key stops a caller retry from sending twice.',
        kw: ['post', '202', 'idempotency key', 'template_id'],
      },
      {
        text: '`PUT /v1/users/{id}/preferences {channel, category, enabled, quiet_hours}` for opt-in and opt-out.',
        why: 'Preferences must be first-class data, not flags scattered across calling services.',
        kw: ['preferences', 'put', 'opt in', 'quiet hours'],
      },
      {
        text: '`POST /v1/devices {user_id, platform, token}` registers push tokens; provider webhooks report delivered, bounced or invalid.',
        why: 'Push needs a fresh device token; without registration and cleanup you keep sending to dead devices.',
        kw: ['device token', 'register', 'webhook', 'callback'],
      },
    ],
    data: [
      {
        text: 'Relational DB for `preferences (user_id, channel, category, enabled)`, `devices (user_id, token, platform)` and versioned `templates`.',
        why: 'This data is small, read often and needs constraints, which a relational DB with a cache handles well.',
        kw: ['preferences table', 'devices', 'templates', 'sql'],
      },
      {
        text: 'Notification log `(user_id, notification_id) → channel, status, attempts, timestamps` in a wide-column store with a TTL.',
        why: 'The log is write-heavy and append-only, and it is queried per user, so partition by `user_id`.',
        kw: ['notification log', 'status', 'nosql', 'user_id', 'ttl'],
      },
      {
        text: 'Dedup store: `idempotency_key` or `(notification_id, channel)` in Redis with about a 24 h TTL.',
        why: 'Workers need a fast check-and-set before sending; a DB round trip per message is too slow at campaign rates.',
        kw: ['dedup', 'redis', 'idempotency', 'set if not exists'],
      },
    ],
    hld: [
      {
        text: 'Caller → notification API (validate, dedup, preferences, render) → one queue per channel and priority → channel workers → provider.',
        why: 'Separating accept from send lets callers return fast and lets each channel scale and fail on its own.',
        kw: ['queue', 'per channel', 'workers', 'provider'],
      },
      {
        text: 'Workers call APNs and FCM for push, an email provider and an SMS provider, then write the status to the log.',
        why: 'Naming the real providers shows you know push goes through platform gateways, not directly to phones.',
        kw: ['apns', 'fcm', 'email provider', 'sms provider'],
      },
      {
        text: 'Failed sends retry with exponential backoff and jitter; after about 5 attempts the message moves to a dead-letter queue.',
        why: 'Without a DLQ, a poison message is retried forever and blocks or wastes the workers.',
        kw: ['retry', 'backoff', 'dlq', 'dead letter'],
      },
    ],
    deep: [
      {
        text: 'Idempotency: the worker does an atomic set-if-absent on the dedup key before calling the provider, and marks it sent after.',
        why: 'Queues redeliver after a worker crash; without the dedup check, a user gets the same OTP or email twice.',
        kw: ['idempotent', 'dedup key', 'redelivery', 'set if absent'],
      },
      {
        text: 'Priority: OTP and security alerts use their own high-priority queue and workers, so a campaign backlog cannot delay them.',
        why: 'One shared FIFO queue means a 10M-message campaign delays a login code by many minutes.',
        kw: ['priority queue', 'separate queue', 'otp', 'marketing'],
      },
      {
        text: 'Provider limits: workers pace sends with a token bucket per provider and honor 429s; a second SMS or email provider takes over on outage.',
        why: 'Ignoring provider throttling turns a burst into a wave of failures and retries.',
        kw: ['provider rate limit', 'failover', 'second provider', '429'],
      },
      {
        text: 'Fan-out of a campaign: expand the audience in batches into per-user messages, applying preferences and per-user frequency caps.',
        why: 'Expanding a huge audience in one request times out and cannot resume after a crash.',
        kw: ['fan out', 'batch', 'frequency cap', 'audience'],
      },
    ],
    tradeoffs: [
      {
        text: 'At-least-once plus dedup accepts rare duplicates in edge cases; at-most-once would never duplicate but can silently lose messages.',
        why: 'For OTPs and alerts, a lost message is worse than a rare duplicate.',
        kw: ['at least once', 'at most once', 'trade-off', 'duplicates'],
      },
      {
        text: 'One queue per channel and priority adds moving parts but isolates failures; a single queue is simpler but couples everything.',
        why: 'An SMS provider outage should not stall push and email.',
        kw: ['queue per channel', 'isolation', 'single queue'],
      },
      {
        text: 'Rendering templates before enqueue makes workers simple; rendering in workers keeps queue messages small and uses the latest template.',
        why: 'Either works; the senior signal is naming what each costs.',
        kw: ['template', 'render', 'enqueue', 'worker'],
      },
    ],
    failures: [
      {
        text: 'Provider outage: circuit breaker opens, messages stay queued or fail over to a backup provider; alert on queue age, not just depth.',
        why: 'Queue age shows how late users are getting messages, which is what actually hurts.',
        kw: ['circuit breaker', 'outage', 'queue age', 'alert'],
      },
      {
        text: 'Worker crash mid-send: the message becomes visible again after its timeout and is retried; the dedup key prevents a double send.',
        why: 'This is the exact case where at-least-once queues cause duplicates.',
        kw: ['crash', 'visibility timeout', 'redelivered', 'retry'],
      },
      {
        text: 'Invalid device tokens (provider says unregistered) are removed; hard email bounces suppress that address.',
        why: 'Sending to dead tokens and bounced emails wastes quota and hurts your sender reputation.',
        kw: ['invalid token', 'bounce', 'unregistered', 'cleanup'],
      },
      {
        text: 'DLQ messages are inspected, fixed, and replayed with the same idempotency key.',
        why: 'A DLQ nobody reads is just a slower way to lose messages.',
        kw: ['dlq', 'replay', 'poison message'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Notification system',
    layers: [
      { name: 'Callers', items: ['Auth service (OTP)', 'Order service', 'Marketing campaigns'], tone: 'neutral' },
      { name: 'Notification service', items: ['API + idempotency check', 'Preferences + opt-out', 'Template render', 'Per-user frequency cap'], tone: 'accent' },
      { name: 'Queues', items: ['High-priority queue (OTP)', 'Push queue', 'Email queue', 'SMS queue', 'Dead-letter queue'], tone: 'warn' },
      { name: 'Workers and providers', items: ['Push workers → APNs / FCM', 'Email workers → provider', 'SMS workers → provider', 'Status log + dedup store'], tone: 'info' },
    ],
    caption: 'Accept fast, queue per channel and priority, send with retries and dedup.',
  },
  narration: [
    { say: 'Other services are the callers. The auth service sends one-time passcodes, the order service sends receipts, and marketing sends large campaigns.', focus: ['Callers'] },
    { say: 'The notification service checks the idempotency key, drops channels the user opted out of, renders the template, and applies frequency caps. It then returns 202.', focus: ['Notification service'] },
    { say: 'Each message goes onto a queue for its channel. OTPs go on a separate high-priority queue so a campaign backlog cannot delay them.', focus: ['Queues'] },
    { say: 'Workers pull messages, check the dedup store, and call APNs, FCM, the email provider or the SMS provider at a paced rate. They record the status in the log.', focus: ['Workers and providers'] },
    { say: 'Failures retry with backoff and jitter. After about 5 tries the message goes to the dead-letter queue, where it is inspected and replayed.', focus: ['Queues', 'Workers and providers'] },
  ],
  decisions: [
    {
      decision: 'Use at-least-once queues plus a dedup check before each provider call.',
      gain: 'No message is silently lost, and duplicates become rare.',
      lose: 'A dedup store to run, and a tiny window where a crash after send but before marking can still duplicate.',
      wrongWhen: 'Messages are low value and a lost one is fine, where simpler fire-and-forget sending is enough.',
    },
    {
      decision: 'Separate queues per channel and per priority.',
      gain: 'OTPs stay fast during campaigns, and one provider outage does not block other channels.',
      lose: 'More queues, workers and dashboards to run.',
      wrongWhen: 'Volume is tiny and there is a single channel, where one queue is simpler.',
    },
  ],
  pitfalls: [
    'Sending synchronously from the API, so callers wait on slow providers and a provider outage cascades upstream.',
    'Using one shared queue, so a marketing campaign delays login codes by minutes.',
    'Claiming exactly-once delivery without explaining dedup and idempotency keys.',
    'Forgetting user preferences, opt-out and provider rate limits.',
  ],
  followUps: {
    rapid: [
      {
        q: 'A worker claims the dedup key and then crashes before calling the provider. Is the message lost?',
        a: 'It would be if the claim were permanent, so the claim is written as `in_progress` with a short TTL longer than the provider timeout. When it expires the redelivered message can claim again, and only a confirmed send writes `sent` with the 24 h TTL.',
      },
      {
        q: 'How can you make a rare duplicate push invisible to the user?',
        a: 'Send it with a collapse identifier derived from `notification_id`, such as `apns-collapse-id` on iOS or a notification `tag` on Android. A duplicate then replaces the first notification on the device instead of showing twice.',
      },
      {
        q: 'Where do you enforce quiet hours, and do OTPs respect them?',
        a: 'Check at send time in the user\'s local time zone and move non-urgent messages to a delayed queue until the window ends. OTPs and security alerts bypass quiet hours because the user is waiting for them or must see them.',
      },
      {
        q: 'An OTP SMS was accepted by the provider but the user says it never arrived. How would you know?',
        a: 'Provider delivery-report webhooks move the log status from `sent` to `delivered` or `failed`. If no delivered status arrives within about 30 s, let the user resend and route the retry through a backup provider or another channel.',
      },
      {
        q: 'How do you enforce a per-user marketing frequency cap across many service instances?',
        a: 'Keep a shared counter per user, category and day in Redis, incremented atomically with a TTL, and check it before enqueue. Messages over the cap are dropped or deferred, never sent and counted afterwards.',
      },
    ],
    scenarios: [
      {
        q: 'A 2M-SMS campaign runs over 20 minutes and OTP p99 jumps from 2 s to 40 s, even though OTPs have their own queue. What is likely shared, and how do you fix it?',
        a: 'The campaign is about 1.7k SMS/s, and both lanes probably share the same provider account rate limit or worker connection pool, so OTPs wait behind campaign sends in the per-provider token bucket. Reserve capacity for the high-priority lane, for example a separate sender account or a guaranteed share of the bucket, and have campaign workers back off when OTP queue age rises. Monitor OTP queue age and provider 429s split by lane.',
      },
      {
        q: 'Your primary SMS provider starts timing out on 30% of requests. How do failover and dedup interact so users are not spammed?',
        a: 'A timeout is ambiguous because the provider may have sent the message, so retrying on a backup provider can duplicate it. For OTPs, fail over after one timeout and resend the same code, since a duplicate is harmless; for marketing, wait for delivery reports before resending. Let a circuit breaker move all traffic to the backup once the error rate crosses a threshold, and monitor delivery rate per provider and OTP login success.',
      },
    ],
  },
  kinds: ['service', 'queue', 'dlq', 'worker', 'idem-store', 'db', 'nosql', 'circuit-breaker'],
  patterns: ['notification-fanout', 'message-queues', 'idempotency', 'rate-limiting', 'circuit-breaker'],
  read: [
    {
      title: 'Timeouts, retries, and backoff with jitter',
      url: 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
      note: 'AWS Builders\' Library on safe retry design and why jitter matters.',
      free: true,
    },
    {
      title: 'Making retries safe with idempotent APIs',
      url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
      note: 'How client request tokens make retried sends safe.',
      free: true,
    },
    {
      title: 'Firebase Cloud Messaging',
      url: 'https://firebase.google.com/docs/cloud-messaging',
      note: 'Official docs for push delivery, device tokens and message priority.',
      free: true,
    },
    {
      title: 'Sending notification requests to APNs',
      url: 'https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns',
      note: 'Apple docs on the push gateway, headers and error responses.',
      free: true,
    },
  ],
};

export default d;
