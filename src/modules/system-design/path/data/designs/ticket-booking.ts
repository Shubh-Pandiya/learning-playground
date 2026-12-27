import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'ticket-booking',
  title: 'Ticket booking',
  level: 'SDE-3',
  prompt:
    'Design a ticketing system like Ticketmaster. Users browse events, pick specific seats, hold them for a few minutes while paying, and get tickets. A popular concert can bring millions of users the moment sales open.',
  clarify: [
    'Assigned seats, general admission, or both?',
    'How long may a user hold seats before paying, and how many seats per order?',
    'How big is the largest on-sale: venue size and expected number of users at opening?',
    'Is fairness (first come, first served or lottery) a requirement, and how do we treat bots?',
    'Do we take payment ourselves through a provider, and is resale in scope?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: browse events, view a live seat map, hold up to about 8 seats for 10 minutes, pay, receive tickets, release on expiry.',
        why: 'The hold-then-pay flow is the heart of the problem; missing it leads to designs that sell seats nobody paid for.',
        kw: ['hold', 'seat map', 'checkout', 'release'],
      },
      {
        text: 'Hard rule: a seat is never sold twice. Seat-map views may be a second or two stale; the hold itself must be strongly consistent.',
        why: 'Naming exactly where strong consistency is needed lets you relax it everywhere else and scale reads.',
        kw: ['double booking', 'strong consistency', 'never sold twice', 'stale'],
      },
      {
        text: 'Survive on-sale spikes of millions of users without falling over; hold request p99 under about 500 ms; fair ordering.',
        why: 'The spike, not average load, is what breaks ticketing systems; it must be a stated requirement.',
        kw: ['spike', 'on-sale', 'fairness', 'latency'],
      },
    ],
    estimates: [
      {
        text: 'Normal load: about 100M tickets/year at about 3 per order is about 33M orders/year, roughly 1 order/s on average.',
        why: 'Average load is tiny, which tells you the design is about the spike, not steady throughput.',
        kw: ['orders per second', 'average', '100m tickets'],
      },
      {
        text: 'Hot on-sale: 2M users in 10 min x about 10 requests each is about 20M requests, roughly 33k requests/s, mostly seat-map reads.',
        why: 'Tens of thousands of reads per second for one event need caching and a waiting room in front of the database.',
        kw: ['33k', 'requests per second', '2m users', 'spike'],
      },
      {
        text: 'Supply is tiny: 50k seats at about 3 per order is about 17k orders; admitting about 3,000 users/min sells out in roughly 6 minutes.',
        why: 'Comparing demand (millions) to supply (thousands of orders) shows why most users must wait, not hit the booking path.',
        kw: ['50k seats', 'admit rate', 'sell out', '17k orders'],
      },
      {
        text: 'Inventory: 10k events x 20k seats x about 100 B is about 20 GB, which fits one relational primary per region.',
        why: 'Small data plus strict correctness points to a relational database, not a sharded NoSQL store.',
        kw: ['20 gb', 'inventory size', 'fits'],
      },
    ],
    api: [
      {
        text: '`GET /v1/events/{id}/seats?section=` returns seat ids and status, served from a cache refreshed every 1–2 s.',
        why: 'The seat map is the hottest read; caching it briefly protects the inventory database.',
        kw: ['get seats', 'seat map', 'cache'],
      },
      {
        text: '`POST /v1/events/{id}/holds {seatIds}` with `Idempotency-Key` returns `{holdId, expiresAt}` or `409` with seats already taken.',
        why: 'The idempotency key makes a retried tap safe; a clear 409 lets the client pick other seats.',
        kw: ['post holds', 'idempotency-key', '409', 'holdid'],
      },
      {
        text: '`POST /v1/holds/{holdId}/checkout {paymentToken}` with `Idempotency-Key` returns `{orderId, status: pending}`.',
        why: 'Checkout calls a payment provider; without an idempotency key a retry can charge twice.',
        kw: ['checkout', 'payment', 'orderid', 'idempotency'],
      },
      {
        text: '`GET /v1/queue/{eventId}/status` returns position and, when admitted, a signed short-lived access token.',
        why: 'The gateway checks this token on hold and checkout calls, so nobody can skip the queue.',
        kw: ['waiting room', 'queue position', 'access token'],
      },
    ],
    data: [
      {
        text: '`seats(event_id, seat_id, status, hold_id, hold_expires_at, version)` with primary key `(event_id, seat_id)` in a relational DB.',
        why: 'One row per seat makes the "is it free?" check and the update a single atomic statement.',
        kw: ['seats table', 'event_id', 'status', 'relational'],
      },
      {
        text: '`holds(hold_id, user_id, event_id, seat_ids, expires_at, state)` and `orders(order_id, hold_id UNIQUE, user_id, amount, state)`.',
        why: '`hold_id UNIQUE` on orders makes it impossible to create two orders from the same hold.',
        kw: ['holds table', 'orders table', 'unique', 'hold_id'],
      },
      {
        text: '`idempotency_keys(key, user_id, request_hash, response)` so retried requests return the first response.',
        why: 'Storing the response, not just the key, lets the retry return the same holdId or orderId.',
        kw: ['idempotency key', 'stored response', 'request hash'],
      },
      {
        text: 'Partition by `event_id` if needed; one hot event lives on one primary, which is fine because the waiting room caps its write rate.',
        why: 'Splitting one event across shards would need distributed transactions for multi-seat holds.',
        kw: ['partition', 'event_id', 'shard by event'],
      },
    ],
    hld: [
      {
        text: 'CDN serves event pages; a virtual waiting room holds users before the on-sale and admits them at a fixed rate with signed tokens.',
        why: 'The waiting room turns an unbounded spike into a steady flow the booking path is sized for.',
        kw: ['waiting room', 'virtual queue', 'cdn', 'admit'],
      },
      {
        text: 'API gateway checks the access token, rate-limits per user and IP, and routes to seat-map, hold and checkout services.',
        why: 'Bots ignore client rules; limits must be enforced at the server edge.',
        kw: ['api gateway', 'rate limit', 'bots', 'token check'],
      },
      {
        text: 'Hold service runs one conditional update in a transaction; checkout service creates the order and runs payment; a sweeper releases expired holds.',
        why: 'Splitting hold and checkout keeps the contended write tiny and fast.',
        kw: ['hold service', 'checkout service', 'sweeper', 'expiry'],
      },
      {
        text: 'Payment provider confirms by response or webhook; the order flips to paid and seats to `sold` in one transaction; tickets are issued async.',
        why: 'Webhooks cover the case where the client disconnects after paying.',
        kw: ['webhook', 'sold', 'confirm', 'tickets'],
      },
    ],
    deep: [
      {
        text: 'Hold: `UPDATE seats SET status=held, hold_id=? WHERE event_id=? AND seat_id IN (...) AND (status=available OR hold expired)`; commit only if rows = seats requested.',
        why: 'A conditional update is atomic per row, so two users can never both win the same seat; checking the row count makes multi-seat holds all-or-nothing.',
        kw: ['conditional update', 'where status', 'row count', 'atomic'],
      },
      {
        text: 'Alternatives: `SELECT ... FOR UPDATE` row locks (pessimistic) or a `version` column with compare-and-set (optimistic).',
        why: 'Knowing all three and when each fits is what separates senior answers; optimistic retries badly under heavy contention.',
        kw: ['select for update', 'optimistic', 'version', 'pessimistic lock'],
      },
      {
        text: 'Expiry: `hold_expires_at` in the row makes expiry correct even if the sweeper is late; the sweeper just tidies status for the seat map.',
        why: 'Relying only on a background job means a crashed sweeper locks seats forever.',
        kw: ['ttl', 'expires', 'lazy expiry', 'sweeper'],
      },
      {
        text: 'Payment near expiry: move the hold to `paying` (extends its life) before calling the provider; if payment lands after release, refund automatically.',
        why: 'Otherwise a seat can be released and resold while the first buyer is being charged.',
        kw: ['paying', 'extend hold', 'refund', 'race'],
      },
    ],
    tradeoffs: [
      {
        text: 'Conditional update in SQL is simple and correct; holding seats in Redis with TTL is faster but needs care to stay in sync with the DB.',
        why: 'Two sources of truth for seat status is how double bookings happen.',
        kw: ['redis', 'sql', 'source of truth', 'ttl'],
      },
      {
        text: 'A waiting room makes users wait but keeps the system up and the order fair; no waiting room means a stampede and random winners.',
        why: 'Users prefer a visible queue to errors; stating this shows product judgement.',
        kw: ['waiting room', 'fairness', 'user experience'],
      },
      {
        text: 'A slightly stale seat map (1–2 s) cuts DB reads a lot but causes some 409s on hold; the hold check is the real guard.',
        why: 'Trying to make the map perfectly live costs far more than handling a few conflicts.',
        kw: ['stale seat map', 'conflict', '409', 'cache'],
      },
    ],
    failures: [
      {
        text: 'Payment succeeded but our confirm failed: webhook retries and a reconciliation job match provider records to orders and fix them.',
        why: 'Without reconciliation, a customer is charged and gets no ticket, which is the worst outcome.',
        kw: ['webhook', 'reconciliation', 'charged no ticket'],
      },
      {
        text: 'Client retries after a timeout: the same `Idempotency-Key` returns the original hold or order instead of creating a second one.',
        why: 'Mobile networks drop responses often; every retry must be safe.',
        kw: ['retry', 'timeout', 'idempotency', 'duplicate'],
      },
      {
        text: 'DB primary failure: failover to a synchronous replica so no confirmed sale is lost; pause the waiting room admits during failover.',
        why: 'Async replication could lose a sold seat and resell it after failover.',
        kw: ['failover', 'synchronous replica', 'primary', 'pause'],
      },
      {
        text: 'Bot traffic: signed queue tokens, per-account limits, and challenges; alert on unusual hold-to-purchase ratios.',
        why: 'Bots holding seats without buying starve real fans and look like a sell-out.',
        kw: ['bots', 'captcha', 'limits', 'abuse'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Ticket booking',
    layers: [
      { name: 'Users', items: ['Web and mobile apps', 'Bots (filtered at the edge)'], tone: 'accent' },
      { name: 'Front door', items: ['CDN for event pages', 'Virtual waiting room', 'API gateway: token + rate limit'], tone: 'info' },
      {
        name: 'Booking services',
        items: ['Seat map service (1–2 s cache)', 'Hold service (conditional update)', 'Checkout and payment saga', 'Hold-expiry sweeper'],
        tone: 'violet',
      },
      { name: 'Data and partners', items: ['Inventory DB (row per seat)', 'Orders DB + idempotency keys', 'Payment provider + webhooks'], tone: 'neutral' },
    ],
    caption: 'The waiting room meters traffic; one conditional update is the only thing standing between two buyers and one seat.',
  },
  narration: [
    {
      say: 'Before sales open, millions of users land on the event page from the CDN and join the virtual waiting room. Bots are filtered at the edge.',
      focus: ['Users', 'Front door'],
    },
    {
      say: 'The waiting room admits about 3,000 users per minute, each with a signed token. The API gateway rejects any booking call without one.',
      focus: ['Front door'],
    },
    {
      say: 'An admitted user loads the seat map, served from a cache that is at most a couple of seconds old.',
      focus: ['Users', 'Booking services'],
    },
    {
      say: 'The user picks two seats. The hold service runs one conditional update; if both rows change, the hold commits with a 10-minute expiry, else it returns 409.',
      focus: ['Booking services', 'Data and partners'],
    },
    {
      say: 'At checkout, the hold moves to paying and the payment provider is called with an idempotency key. On success, seats flip to sold and the order is paid.',
      focus: ['Booking services', 'Data and partners'],
    },
    {
      say: 'If the user walks away, the hold expires. The sweeper marks the seats available again, and the next user can take them.',
      focus: ['Booking services', 'Data and partners'],
    },
  ],
  decisions: [
    {
      decision: 'Relational DB with one row per seat and an atomic conditional update for holds.',
      gain: 'No double booking by construction, with simple, well-understood transactions.',
      lose: 'All writes for one event go to one primary, which caps write rate per event.',
      wrongWhen: 'General-admission events with huge counts; then a counter decrement per ticket class is simpler.',
    },
    {
      decision: 'Virtual waiting room in front of hot on-sales.',
      gain: 'Predictable load on booking services, fairness, and a clear user message instead of errors.',
      lose: 'Extra infrastructure and a queue that frustrates users when supply is far below demand.',
      wrongWhen: 'Demand never exceeds capacity; then rate limiting alone is enough.',
    },
    {
      decision: 'Hold with TTL before payment, confirmed with idempotent payment calls.',
      gain: 'Users can pay without losing seats, and retries never double-charge.',
      lose: 'Seats are locked by people who never pay, which reduces sell-through during the rush.',
      wrongWhen: 'Payment is instant and pre-authorised (saved wallet); then book and pay in one step.',
    },
  ],
  pitfalls: [
    'Checking seat availability with a read and then writing in a separate step, which lets two users book the same seat.',
    'Relying only on a background job to expire holds, so a crashed job locks seats forever.',
    'Letting the full on-sale spike hit the inventory database instead of metering it with a waiting room.',
    'Calling the payment provider without an idempotency key, so a client retry charges the card twice.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Two users race for the same seat with the conditional update. What does the database actually do with the loser?',
        a: 'The second update waits on the row lock; once the first commits, PostgreSQL in READ COMMITTED re-checks the `WHERE` against the new row version, which no longer matches. Its row count comes back short, so the hold rolls back and returns 409.',
      },
      {
        q: 'Can two multi-seat holds deadlock, and how do you prevent it?',
        a: 'Yes, if they lock overlapping seats in different orders, each waits for the other until the database aborts one. Lock rows in a fixed order (for example `ORDER BY seat_id ... FOR UPDATE`) and treat a deadlock abort as a retryable conflict.',
      },
      {
        q: 'Back-of-envelope: what write rate does one hot event put on its primary once the waiting room admits 3,000 users per minute?',
        a: 'That is 50 users/s; even at three hold attempts plus a checkout each, it is roughly 200 small transactions per second. A single relational primary handles that easily, which is why one event can live on one primary.',
      },
      {
        q: 'How do you serve the seat map at tens of thousands of reads per second while keeping it only 1–2 s stale?',
        a: 'One refresher per event reads seat status every 1–2 s and writes a compact snapshot (about 2 bits per seat, so 20k seats is about 5 KB) to the cache. Every reader hits the snapshot, so database load is about one query per second per event, no matter how many people watch.',
      },
      {
        q: 'A user holds 8 seats, lets the hold expire, and repeats to block others. How do you stop it?',
        a: 'Allow one active hold per account per event, add a cooldown after an expired hold, and shorten the hold window during hot on-sales. Alert on accounts with many holds and no purchases, which is the same signal used for bots.',
      },
    ],
    scenarios: [
      {
        q: 'During an on-sale, 70% of hold attempts in the front sections return 409 even though the seat map shows those seats as free. What do you change?',
        a: 'With thousands of admitted users chasing the same best seats, a 1–2 s old map is almost always wrong for those sections, so users burn their time on conflicts. Offer a "best available" option where the server picks seats atomically with `SELECT ... FOR UPDATE SKIP LOCKED LIMIT n`, and push seat deltas so taken seats grey out sooner. Users lose some choice but finish faster; monitor 409 rate per section and time to first successful hold.',
      },
      {
        q: 'Mid on-sale, the payment provider\'s latency jumps from 2 s to 30 s. What happens to the checkout path?',
        a: 'By Little\'s law, 50 checkouts/s x 30 s is 1,500 calls in flight instead of 100, which exhausts connection pools and threads if they were sized for normal latency. Cap concurrent provider calls with a bulkhead, keep holds in `paying` so seats are not resold, and lower the waiting room admit rate until latency recovers. Watch provider p99, in-flight calls, the number of `paying` holds, and refunds issued for payments that land after release.',
      },
    ],
  },
  kinds: ['db', 'rate-limiter', 'idem-store', 'saga', 'api-gateway', 'cdn', 'cache', 'worker'],
  patterns: ['idempotency', 'rate-limiting', 'saga', 'caching'],
  read: [
    { title: 'PostgreSQL: Explicit Locking', url: 'https://www.postgresql.org/docs/current/explicit-locking.html', note: 'Row locks, `FOR UPDATE` and how concurrent updates on the same row behave.', free: true },
    { title: 'Stripe engineering blog: APIs with idempotency', url: 'https://stripe.com/blog/idempotency', note: 'Idempotency keys for safe retries around payments.', free: true },
    { title: 'Cloudflare Waiting Room', url: 'https://blog.cloudflare.com/cloudflare-waiting-room/', note: 'How a virtual waiting room meters users into an origin during spikes.', free: true },
    { title: 'Using load shedding to avoid overload (AWS Builders\' Library)', url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/', note: 'Why rejecting excess work early keeps a service healthy under spikes.', free: true },
  ],
};

export default d;
