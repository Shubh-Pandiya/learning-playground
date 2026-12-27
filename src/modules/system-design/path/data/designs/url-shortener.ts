import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'url-shortener',
  title: 'URL shortener',
  level: 'SDE-1',
  prompt:
    'Design a service like a link shortener. A user pastes a long URL and gets a short link such as `sho.rt/aZ3kP9x`. Anyone who opens the short link is redirected to the original URL.',
  clarify: [
    'How many new links per month, and what is the read to write ratio?',
    'Do users need custom aliases, and do links expire?',
    'Can the same long URL get a new short code each time, or must it reuse one?',
    'Do we need click analytics, and how fresh must they be?',
    'Is it fine if short codes are guessable, or must they look random?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: create a short link (optional custom alias and expiry), redirect a short link to its long URL, and delete or disable a link.',
        why: 'Without a crisp feature list you cannot size the system or decide which path (create or redirect) to optimize.',
        kw: ['custom alias', 'expiry', 'redirect', 'create short'],
      },
      {
        text: 'Non-functional: redirect p99 under about 50 ms, about 99.99% availability for redirects, and codes that never collide.',
        why: 'A broken redirect breaks every page that embeds the link, so redirect availability matters more than create availability.',
        kw: ['latency', 'availability', '99.99', 'p99'],
      },
      {
        text: 'The workload is read-heavy: roughly 100 redirects for every new link, so the read path drives the design.',
        why: 'Naming the ratio early justifies caching and read replicas instead of tuning writes.',
        kw: ['read heavy', 'read-heavy', '100:1', 'ratio'],
      },
    ],
    estimates: [
      {
        text: '100M new links per month is about 100M / 2.6M s, roughly 40 writes/s on average and about 200/s at a 5x peak.',
        why: 'Write rate this low means a single strongly consistent counter or small DB cluster is enough for ID allocation.',
        kw: ['writes per second', '40', 'writes/s', 'qps'],
      },
      {
        text: 'At 100:1 reads, redirects are about 4k/s on average and roughly 20k/s at peak.',
        why: 'The peak read rate sizes the cache and the stateless redirect fleet, not the database.',
        kw: ['4k', '20k', 'reads per second', 'peak'],
      },
      {
        text: '5 years of links is about 6B records; at about 500 bytes each that is roughly 3 TB before replication.',
        why: 'A few TB fits a modest KV cluster, which tells you sharding is easy and storage is not the hard part.',
        kw: ['3 tb', 'storage', '6 billion', '500 bytes'],
      },
      {
        text: '7 base62 characters give 62^7, about 3.5 trillion codes, far more than 6B, so 7 chars is enough.',
        why: 'Deriving the code length from the record count shows you can size the key space instead of guessing.',
        kw: ['62^7', 'base62', '7 characters', 'key space'],
      },
    ],
    api: [
      {
        text: '`POST /v1/links {long_url, custom_alias?, expires_at?}` with an `Idempotency-Key` header returns 201 with `{code, short_url}`.',
        why: 'The idempotency key stops a client retry after a timeout from creating two different codes for one request.',
        kw: ['post', 'idempotency', 'custom_alias', '201'],
      },
      {
        text: '`GET /{code}` returns 302 (or 301) with a `Location` header, 404 for unknown codes, and 410 for expired or disabled ones.',
        why: 'Clear status codes let browsers, crawlers and caches behave correctly for missing and expired links.',
        kw: ['get /', 'location', '302', '301', '404'],
      },
      {
        text: '`DELETE /v1/links/{code}` and `GET /v1/links?owner=me&cursor=…` for managing links; all write APIs are rate limited per API key.',
        why: 'Unlimited creation invites spam and phishing links, which can get your whole domain blocklisted.',
        kw: ['delete', 'rate limit', 'api key', 'cursor'],
      },
    ],
    data: [
      {
        text: 'Table `links`: `code` (primary key) → `long_url`, `owner_id`, `created_at`, `expires_at`, `status`.',
        why: 'Every redirect is a single lookup by code, so the code must be the partition key.',
        kw: ['code', 'primary key', 'long_url', 'partition key'],
      },
      {
        text: 'Use a KV or wide-column store partitioned by `code`; no joins are needed and it scales out by adding nodes.',
        why: 'A relational DB works at this size, but a KV store matches the single-key access pattern and shards with no extra work.',
        kw: ['kv', 'key-value', 'nosql', 'dynamodb', 'cassandra'],
      },
      {
        text: 'Custom aliases use a conditional insert (put-if-absent) on `code` so two users cannot claim the same alias.',
        why: 'A read-then-write check races under concurrency; only an atomic conditional write prevents duplicates.',
        kw: ['conditional', 'put if absent', 'unique', 'alias'],
      },
      {
        text: 'A small strongly consistent store holds the ID range counter, and a secondary index on `owner_id` supports listing.',
        why: 'The counter must never hand the same range out twice, so it needs a strongly consistent home.',
        kw: ['counter', 'owner_id', 'secondary index', 'range'],
      },
    ],
    hld: [
      {
        text: 'Redirect path: client → load balancer → stateless redirect service → Redis cache → KV store on a miss.',
        why: 'Keeping redirect servers stateless lets you scale them horizontally behind the load balancer.',
        kw: ['load balancer', 'redirect service', 'stateless', 'cache'],
      },
      {
        text: 'Create path: create service gets the next ID from its local range, encodes it in base62, and writes the row.',
        why: 'Local ranges keep the ID allocator off the hot path, so creates do not need a network call per link.',
        kw: ['create service', 'id range', 'encode', 'allocator'],
      },
      {
        text: 'Click events go to a stream asynchronously so analytics never slow down the redirect.',
        why: 'Writing analytics synchronously adds latency and a new failure mode to the most important path.',
        kw: ['analytics', 'async', 'stream', 'kafka', 'click'],
      },
    ],
    deep: [
      {
        text: 'ID generation: each server leases a block of about 1M IDs from a counter and encodes them in base62. Alternatives: Snowflake-style IDs, or hash plus collision check.',
        why: 'Hashing the URL and truncating to 7 chars collides; without a conditional insert and retry you silently overwrite another link.',
        kw: ['counter', 'snowflake', 'hash', 'collision', 'base62'],
      },
      {
        text: 'Sequential codes are guessable; if that matters, scramble the counter with a reversible permutation before encoding.',
        why: 'Guessable codes let anyone enumerate every private link in order.',
        kw: ['guessable', 'enumerate', 'random', 'scramble'],
      },
      {
        text: 'Cache hot redirects with cache-aside and a TTL; also cache "not found" briefly so random codes do not hammer the DB.',
        why: 'A small share of links gets most clicks, so a cache hit rate above 90% removes most DB load.',
        kw: ['cache aside', 'ttl', 'hot', 'negative cache', 'redis'],
      },
      {
        text: '301 lets browsers cache the redirect (less load, lost analytics); 302 sends every click through you (full analytics, more load).',
        why: 'This is the most common follow-up question, and the right answer depends on whether analytics or cost matters more.',
        kw: ['301', '302', 'permanent', 'temporary'],
      },
    ],
    tradeoffs: [
      {
        text: 'Counter ranges: no collisions and short codes, but codes are sequential and need a coordinator. Hashing: no coordinator, but needs collision handling.',
        why: 'Interviewers want the cost of each choice, not just the choice.',
        kw: ['counter', 'hash', 'collision', 'coordinator'],
      },
      {
        text: 'Reusing one code per long URL saves space but needs a second index on `long_url` and leaks that someone already shortened it.',
        why: 'Dedup sounds free, but it adds a lookup on every create and a privacy leak.',
        kw: ['dedup', 'same url', 'long_url index', 'reuse'],
      },
      {
        text: 'Eventual consistency between cache and DB is fine for redirects; a new link that is briefly missing from cache just falls through to the DB.',
        why: 'Reaching for strong consistency everywhere adds cost without user-visible benefit here.',
        kw: ['eventual', 'consistency', 'stale', 'cache'],
      },
    ],
    failures: [
      {
        text: 'Cache node loss sends a burst of misses to the DB; use request coalescing and spread keys with consistent hashing.',
        why: 'A cold cache under 20k reads/s can overload the DB and turn a cache blip into an outage.',
        kw: ['thundering herd', 'cache miss', 'coalescing', 'stampede'],
      },
      {
        text: 'If the ID allocator is down, servers keep creating links from ranges they already hold; unused IDs in a crashed server are simply skipped.',
        why: 'Gaps in IDs are harmless; a hard dependency on the allocator for every create is not.',
        kw: ['allocator down', 'gaps', 'prefetch', 'range'],
      },
      {
        text: 'Abuse: scan new URLs against malware and phishing lists, rate limit creates, and keep a `status` flag to disable bad links fast.',
        why: 'Shorteners are a favorite tool for phishing, and one bad campaign can get your domain blocked by browsers.',
        kw: ['abuse', 'phishing', 'malware', 'spam'],
      },
      {
        text: 'Expired links: check `expires_at` on read and run a background sweeper; replicate the KV store across zones for availability.',
        why: 'Relying only on a sweeper means expired links keep working until it runs.',
        kw: ['expired', 'sweeper', 'ttl', 'replicate'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'URL shortener',
    layers: [
      { name: 'Client', items: ['Browser opens short link', 'API client creates link'], tone: 'neutral' },
      { name: 'Edge', items: ['Load balancer', 'Rate limiter per API key'], tone: 'info' },
      { name: 'Services', items: ['Redirect service (stateless)', 'Create service', 'ID range allocator'], tone: 'accent' },
      { name: 'Data', items: ['Redis cache: code → URL', 'KV store partitioned by code', 'Click events stream'], tone: 'violet' },
    ],
    caption: 'Read path is cache-first; write path takes IDs from leased ranges.',
  },
  narration: [
    { say: 'Two kinds of traffic arrive: lots of browsers opening short links, and fewer API clients creating them. Reads outnumber writes about 100 to 1.', focus: ['Client'] },
    { say: 'The load balancer spreads requests across stateless servers. Create calls pass a per-key rate limiter first, to slow down spammers.', focus: ['Edge'] },
    { say: 'On a redirect, the redirect service looks up the code in Redis. A hit returns a 302 right away. A miss reads the KV store and fills the cache.', focus: ['Services', 'Data'] },
    { say: 'On a create, the create service takes the next ID from a range it leased from the allocator, encodes it in base62, and writes the row with a conditional insert.', focus: ['Services'] },
    { say: 'Every redirect also emits a click event to a stream. Analytics read that stream later, so the redirect never waits for them.', focus: ['Data'] },
  ],
  decisions: [
    {
      decision: 'Generate codes from leased counter ranges encoded in base62.',
      gain: 'No collisions, short 7-char codes, and creates need no network call per link.',
      lose: 'Codes are sequential and guessable, and you run a small coordinator for ranges.',
      wrongWhen: 'Links must be unguessable and you will not add a scrambling step, or you cannot run any coordinated store.',
    },
    {
      decision: 'Return 302 instead of 301 for redirects.',
      gain: 'Every click reaches you, so analytics are complete and you can disable a link instantly.',
      lose: 'More traffic and cost, since browsers do not cache the redirect.',
      wrongWhen: 'You do not need analytics or takedowns and want to cut redirect load as much as possible.',
    },
    {
      decision: 'Store links in a KV store partitioned by code, fronted by Redis.',
      gain: 'Single-key lookups scale out easily and the cache absorbs the hot links.',
      lose: 'Ad-hoc queries such as "all links by domain" need extra indexes or an analytics copy.',
      wrongWhen: 'The scale is tiny and a single relational DB with an index is simpler to run.',
    },
  ],
  pitfalls: [
    'Hashing the long URL and truncating to 7 chars without a collision check, so two links silently share a code.',
    'Spending the interview on write scaling when the system is about 100:1 read-heavy.',
    'Forgetting the 301 vs 302 trade-off and its impact on analytics and takedowns.',
    'Ignoring abuse, so the design has no rate limit on creates and no way to disable a phishing link.',
  ],
  followUps: {
    rapid: [
      {
        q: 'How do you guarantee two create servers never lease the same block of 1M IDs?',
        a: 'The allocator advances a high-water mark with an atomic conditional update (a single-row transaction or compare-and-set in a store like etcd), so every lease returns a disjoint range. A server that crashes just leaves a gap, which is harmless.',
      },
      {
        q: 'If you scramble the counter to make codes unguessable, how do you know codes stay unique?',
        a: 'Use a keyed bijection over the ID space, such as a small Feistel cipher with cycle-walking to stay below 62^7. A permutation maps distinct inputs to distinct outputs, so no collision check is needed and codes stay 7 characters.',
      },
      {
        q: 'Roughly how much Redis memory does the redirect cache need?',
        a: 'Size it by the hot working set, not the full 3 TB: if about 10M links receive most clicks, 10M × ~500 bytes is about 5 GB plus overhead, which fits a small cluster.',
      },
      {
        q: 'With 302 redirects, can a CDN still absorb some of the load?',
        a: 'Yes. A 302 is only cached when you send explicit freshness, so a short edge TTL such as `Cache-Control: s-maxage=60` lets the CDN serve repeats while edge logs still capture clicks. The cost is that a takedown can take up to that TTL to apply at the edge.',
      },
      {
        q: 'What stops a generated code from colliding with a custom alias someone already claimed?',
        a: 'Both paths write with put-if-absent on `code`, so a generated code that hits an existing alias fails and the server simply takes its next ID. Giving aliases a disjoint format, for example 8 or more characters, removes even that retry.',
      },
    ],
    scenarios: [
      {
        q: 'One link goes viral at 50k redirects/s, more than twice your planned 20k/s peak, and every request for it hits the same Redis shard. What do you do?',
        a: 'A single key always lives on one shard, so adding shards does not help; add a small in-process cache in each redirect server with a 5–30 s TTL, which turns 50k/s into roughly one Redis read per server per TTL. Optionally let the CDN cache that code briefly too. The trade-off is that disabling the link takes up to the TTL to apply, so watch per-key request rate, shard CPU and local cache hit ratio.',
      },
      {
        q: 'Security flags a phishing link and you set its `status` to disabled, yet users are still being redirected 10 minutes later. Why, and how do you fix it?',
        a: 'The mapping is still in Redis and any local caches until their TTLs expire, and if you ever served it with a 301, browsers may keep it cached with no way for you to recall it. On a status change, update the DB first, then delete the cache key and broadcast an invalidation to local caches, and keep 302 for exactly this reason. Verify by measuring time from takedown to the first 410 response and alert if it exceeds your target.',
      },
    ],
  },
  kinds: ['lb', 'rate-limiter', 'app', 'cache', 'nosql', 'coordinator', 'stream'],
  patterns: ['distributed-ids', 'caching', 'read-replicas', 'rate-limiting'],
  read: [
    {
      title: 'Snowflake (Twitter archive)',
      url: 'https://github.com/twitter-archive/snowflake/tree/snowflake-2010',
      note: 'Original README for time-ordered 64-bit IDs without a central counter.',
      free: true,
    },
    {
      title: 'Caching challenges and strategies',
      url: 'https://aws.amazon.com/builders-library/caching-challenges-and-strategies/',
      note: 'AWS Builders\' Library on cache-aside, negative caching and cold-cache risks.',
      free: true,
    },
    {
      title: '301 Moved Permanently (MDN)',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/301',
      note: 'How browsers treat permanent redirects, which drives the 301 vs 302 choice.',
      free: true,
    },
  ],
};

export default d;
