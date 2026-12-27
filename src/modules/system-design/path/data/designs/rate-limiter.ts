import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'rate-limiter',
  title: 'API rate limiter',
  level: 'SDE-1',
  prompt:
    'Design a rate limiter for a public API. It should cap how many requests each user or IP can make in a time window, for example 100 requests per minute, across a fleet of many API servers.',
  clarify: [
    'What do we limit by: user ID, API key, IP address, or endpoint, and can rules combine them?',
    'Are limits hard (never exceed) or is a small overshoot acceptable?',
    'Should short bursts be allowed, or must traffic be perfectly smooth?',
    'What is the peak request rate across the whole API, and how many active users or keys?',
    'If the limiter itself fails, should requests be allowed (fail open) or rejected (fail closed)?',
    'Is the API served from one region or several?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: enforce configurable rules such as 100 requests/min per user per endpoint; reject excess with 429 and tell the client when to retry.',
        why: 'Without configurable rules per key and endpoint, every new product limit needs a code change and deploy.',
        kw: ['per user', 'per ip', 'rules', '429', 'endpoint'],
      },
      {
        text: 'Non-functional: add under about 1–2 ms at p99, stay available when the counter store is slow, and be accurate within a few percent.',
        why: 'The limiter sits on every request, so its latency and failures become the whole API\'s latency and failures.',
        kw: ['latency', 'low latency', 'accuracy', 'available', 'p99'],
      },
      {
        text: 'Limits must hold across all servers, so state is shared, not kept only in each server\'s memory.',
        why: 'With N servers and local-only counters, a user can get up to N times their limit.',
        kw: ['distributed', 'shared state', 'across servers', 'global'],
      },
    ],
    estimates: [
      {
        text: 'Assume about 1M requests/s at peak; each needs one counter operation, so the store must handle about 1M ops/s.',
        why: 'This number decides how many counter shards you need, which is the main cost of the design.',
        kw: ['1m', 'requests per second', 'ops/s', 'qps'],
      },
      {
        text: 'A Redis shard handles roughly 100k small script calls/s, so about 10 shards, and about 20 with headroom.',
        why: 'Showing the shard count from the op rate proves the design is feasible and not a single hot node.',
        kw: ['shards', '100k', 'redis', 'nodes'],
      },
      {
        text: 'Token bucket state is 2 numbers, about 100 bytes per key; 10M active keys is roughly 1 GB of memory.',
        why: 'Small per-key state is why token bucket and sliding window counters are the usual choice.',
        kw: ['memory', '1 gb', '10m keys', '100 bytes'],
      },
      {
        text: 'A sliding window log stores one timestamp per request: at 100/min that is up to 100 entries per key, roughly 60 GB for 10M keys.',
        why: 'Comparing memory makes the cost of the exact algorithm concrete instead of hand-waved.',
        kw: ['sliding log', 'timestamps', 'memory cost', '60 gb'],
      },
    ],
    api: [
      {
        text: 'Internal call `allow(key, cost=1) → {allowed, remaining, reset_at}`, run inside the gateway as middleware.',
        why: 'A clear contract lets every service reuse the limiter instead of each team building its own.',
        kw: ['allow', 'remaining', 'middleware', 'check'],
      },
      {
        text: 'Rejected requests get `429 Too Many Requests` with `Retry-After`; all responses carry limit, remaining and reset headers.',
        why: 'Without `Retry-After`, well-behaved clients cannot back off and tend to retry immediately, making overload worse.',
        kw: ['429', 'retry-after', 'headers', 'x-ratelimit'],
      },
      {
        text: 'Admin API `PUT /v1/rules/{id} {match: {route, tier}, limit, window, algorithm}` stores rules; gateways cache them in memory.',
        why: 'Rules change rarely but are read on every request, so they must be cached locally, not fetched each time.',
        kw: ['rules', 'config', 'admin', 'tier'],
      },
    ],
    data: [
      {
        text: 'Redis key `rl:{user_id}:{route}` holds `{tokens, last_refill_ms}` with a TTL of about one window so idle keys disappear.',
        why: 'Without a TTL, keys for users who never return pile up and memory grows forever.',
        kw: ['redis', 'key', 'ttl', 'tokens', 'expire'],
      },
      {
        text: 'Shard the counter store by hashing the key, so one user\'s counter always lives on one node.',
        why: 'If a key could land on different nodes, each node would count separately and the limit would leak.',
        kw: ['shard', 'hash', 'cluster', 'partition'],
      },
      {
        text: 'Rules live in a small durable DB or config store and are pushed or polled into gateways about every 30 s.',
        why: 'Counters are disposable but rules are not; mixing them in the same volatile store risks losing configuration.',
        kw: ['config store', 'rules db', 'poll', 'push'],
      },
    ],
    hld: [
      {
        text: 'Client → load balancer → API gateway with limiter filter → Redis cluster check → backend service if allowed.',
        why: 'Putting the limiter at the gateway rejects excess traffic before it costs any backend work.',
        kw: ['gateway', 'load balancer', 'middleware', 'before backend'],
      },
      {
        text: 'The check is one round trip: a Lua script refills tokens by elapsed time, takes one if available, and returns the result.',
        why: 'One atomic round trip keeps added latency near the network RTT of under 1 ms in the same zone.',
        kw: ['lua', 'atomic', 'script', 'round trip'],
      },
      {
        text: 'Gateways export allowed/rejected counts and limiter latency to monitoring, with alerts on spikes in 429s.',
        why: 'A bad rule can silently block real customers; only metrics on 429s reveal it fast.',
        kw: ['metrics', 'monitoring', 'alert', 'dashboard'],
      },
    ],
    deep: [
      {
        text: 'Token bucket allows bursts up to bucket size and refills at a fixed rate; fixed window is cheapest but allows about 2x the limit at window edges.',
        why: 'Interviewers expect you to compare algorithms and pick one for a reason, not just name one.',
        kw: ['token bucket', 'fixed window', 'leaky bucket', 'burst'],
      },
      {
        text: 'Sliding window counter weights the previous window\'s count by overlap; it is close to exact with only 2 counters per key.',
        why: 'It fixes the fixed-window edge burst without the memory cost of a full log.',
        kw: ['sliding window', 'sliding log', 'weighted', 'previous window'],
      },
      {
        text: 'Read-then-write from two gateways races and both allow; use a Lua script or `INCR` + `EXPIRE` so check and update are atomic.',
        why: 'Non-atomic counters under-count exactly when traffic is highest, which is when the limit matters most.',
        kw: ['race', 'atomic', 'lua', 'incr'],
      },
      {
        text: 'Multi-region: keep per-region counters with a share of the limit, or sync counts asynchronously and accept small overshoot.',
        why: 'A synchronous cross-region check adds tens of ms to every request, which is worse than a slightly loose limit.',
        kw: ['multi-region', 'region', 'approximate', 'sync'],
      },
    ],
    tradeoffs: [
      {
        text: 'Central Redis is accurate but adds a network hop; local in-memory limits (limit / N servers) are fast but drift with uneven load.',
        why: 'Naming this choice shows you understand accuracy versus latency, the core tension in this problem.',
        kw: ['local', 'central', 'in-memory', 'accuracy'],
      },
      {
        text: 'Fail open keeps the API up if Redis fails but drops protection; fail closed protects backends but turns a Redis outage into an API outage.',
        why: 'Most public APIs fail open with a local fallback limit; saying why is a common senior signal.',
        kw: ['fail open', 'fail closed', 'fallback'],
      },
      {
        text: 'Hot keys (one huge customer) can overload one shard; batch locally by taking several tokens at once and syncing less often.',
        why: 'Without local batching, a single tenant can saturate the node that also serves many small tenants.',
        kw: ['hot key', 'batch', 'local tokens', 'tenant'],
      },
    ],
    failures: [
      {
        text: 'Redis slow or down: a short timeout of a few ms plus a circuit breaker, then fall back to local limits (fail open).',
        why: 'Without a timeout, a slow counter store stalls every API request behind it.',
        kw: ['timeout', 'circuit breaker', 'redis down', 'fallback'],
      },
      {
        text: 'Clock skew between gateways breaks refill math; use the Redis server time inside the script, not each gateway clock.',
        why: 'Skewed clocks let a gateway refill tokens early, quietly raising the real limit.',
        kw: ['clock skew', 'time', 'server time'],
      },
      {
        text: 'A bad rule push can block everyone; validate rules, roll out gradually, and allow a shadow mode that logs without rejecting.',
        why: 'A config change is the most common way a limiter causes an outage.',
        kw: ['bad config', 'shadow mode', 'rollout', 'validate'],
      },
      {
        text: 'Clients retrying instantly after 429 create retry storms; return `Retry-After` and document exponential backoff with jitter.',
        why: 'Synchronized retries arrive as a new spike right when the window resets.',
        kw: ['retry storm', 'backoff', 'jitter'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Distributed rate limiter',
    layers: [
      { name: 'Client', items: ['API client / browser', 'Reads 429 + Retry-After'], tone: 'neutral' },
      { name: 'API gateway', items: ['Load balancer', 'Limiter filter per route', 'Local rule cache', 'Local fallback limits'], tone: 'accent' },
      { name: 'Counter store', items: ['Redis cluster, sharded by key', 'Lua: refill + take token', 'TTL ≈ one window'], tone: 'warn' },
      { name: 'Backends and config', items: ['Protected services', 'Rules config store', 'Metrics: 429 rate'], tone: 'info' },
    ],
    caption: 'One atomic counter call per request, at the edge, before any backend work.',
  },
  narration: [
    { say: 'A client sends an API request. It does not know about the limiter until it sees a 429 with a Retry-After header.', focus: ['Client'] },
    { say: 'The load balancer hands the request to a gateway. The limiter filter builds a key such as user plus route and finds the matching rule in its local cache.', focus: ['API gateway'] },
    { say: 'The gateway runs one Lua script on the Redis shard that owns the key. The script refills tokens by elapsed time, takes one if it can, and returns allowed and remaining.', focus: ['API gateway', 'Counter store'] },
    { say: 'If allowed, the request goes to the backend service. If not, the gateway returns 429 right away and the backend never sees it.', focus: ['Backends and config'] },
    { say: 'If Redis is slow, a few-ms timeout trips and the gateway falls back to local limits. Metrics on 429s and limiter latency feed alerts.', focus: ['API gateway', 'Backends and config'] },
  ],
  decisions: [
    {
      decision: 'Use token bucket stored in Redis and updated by an atomic Lua script.',
      gain: 'Small state per key, allows short bursts, and one atomic round trip per request.',
      lose: 'A network hop on every request and a Redis cluster to run.',
      wrongWhen: 'Limits are loose and per-server enough, where a local in-memory limiter avoids the hop.',
    },
    {
      decision: 'Fail open with local fallback limits when the counter store is unavailable.',
      gain: 'A limiter outage does not become an API outage.',
      lose: 'During the outage, abusive clients get more than their limit.',
      wrongWhen: 'The limit protects money or security, such as login attempts or paid quotas, where fail closed is safer.',
    },
    {
      decision: 'Run the limiter in the API gateway rather than inside each service.',
      gain: 'One place to manage rules, and excess traffic is dropped before backend work.',
      lose: 'The gateway cannot easily see business-level cost, such as an expensive query.',
      wrongWhen: 'Limits depend on deep request details only a service knows, which needs service-level limits too.',
    },
  ],
  pitfalls: [
    'Keeping counters only in each server\'s memory, so users get N times the limit across N servers.',
    'Doing GET then SET on the counter, which races under load and lets bursts through.',
    'Picking fixed window without noting the about 2x burst at window boundaries.',
    'Never deciding fail open vs fail closed, so a Redis outage takes down the whole API.',
  ],
  followUps: {
    rapid: [
      {
        q: 'For a limit of 100 requests/min with token bucket, how do you pick capacity and refill rate?',
        a: 'Refill at 100/60, about 1.67 tokens/s, and let capacity set the allowed burst. In the worst case a client can get capacity + 100 requests in any 60 s window, so a capacity of 100 allows about 200 while a capacity of 20 keeps it near 120.',
      },
      {
        q: 'With a fixed window counter, what goes wrong if you call `INCR` and then `EXPIRE` as two separate commands?',
        a: 'If the gateway dies between them, the key has no TTL; when the key is not stamped with the window, the count never resets and that user stays blocked. Run both in one Lua script or `MULTI`, or put the window number in the key.',
      },
      {
        q: 'A request must pass both a per-minute and a per-hour rule. How do you check both atomically in Redis Cluster?',
        a: 'A Lua script can only touch keys in one hash slot, so use a hash tag such as `rl:{user42}:min` and `rl:{user42}:hour` to co-locate them. Then one script checks both and takes tokens only if both allow.',
      },
      {
        q: 'What are the risks of limiting by client IP?',
        a: 'Carrier-grade NAT and corporate proxies put many users behind one IP, so you block innocent users, while attackers rotate IPs cheaply. Prefer API key or user ID, and when you must use IP, read it from your trusted proxy hop rather than a client-supplied `X-Forwarded-For` value.',
      },
      {
        q: 'When Redis is down and you fall back to local limits, how do you size them?',
        a: 'Divide the global limit by the current number of healthy gateways from service discovery, since the load balancer spreads a client roughly evenly. It is approximate and drifts with uneven routing, which is acceptable for a fail-open mode.',
      },
    ],
    scenarios: [
      {
        q: 'An enterprise tenant with a 50k requests/s limit runs at full speed, and its Redis shard reaches 90% CPU, slowing every other key on that shard. How do you fix it?',
        a: 'Have each gateway lease tokens in batches, for example 50 per script call, and spend them locally; that cuts Redis calls for this tenant from 50k/s to about 1k/s. The trade-off is accuracy: with 100 gateways, up to 100 × 50 = 5,000 leased tokens can be in flight, about 10% of one second of quota, so keep leases short-lived. Monitor per-key op rate, shard CPU and the tenant\'s observed rate versus its limit.',
      },
      {
        q: 'After expanding to 3 regions with a static split of each limit, a customer with 900 requests/min complains of 429s at about 300 requests/min. What happened and what do you change?',
        a: 'Geo-routing sends all of that customer\'s traffic to one region, which only owns a third of the quota. Rebalance shares based on observed per-region usage, synced asynchronously every few seconds, or home each tenant\'s limit in the region that serves most of its traffic. Async sync allows a short overshoot between syncs, so monitor 429 rate per region against global usage per tenant.',
      },
    ],
  },
  kinds: ['api-gateway', 'rate-limiter', 'cache', 'lb', 'circuit-breaker', 'monitor'],
  patterns: ['rate-limiting', 'api-gateway', 'circuit-breaker', 'hot-keys', 'multi-region'],
  read: [
    {
      title: 'Scaling your API with rate limiters (Stripe)',
      url: 'https://stripe.com/blog/rate-limiters',
      note: 'Stripe engineering on token bucket limiters and load shedders in production.',
      free: true,
    },
    {
      title: 'How we built rate limiting capable of scaling to millions of domains (Cloudflare)',
      url: 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/',
      note: 'Sliding window counter approximation and its measured error at edge scale.',
      free: true,
    },
    {
      title: 'RFC 6585: Additional HTTP Status Codes',
      url: 'https://www.rfc-editor.org/rfc/rfc6585',
      note: 'Defines 429 Too Many Requests and the use of Retry-After.',
      free: true,
    },
    {
      title: 'Fairness in multi-tenant systems',
      url: 'https://aws.amazon.com/builders-library/fairness-in-multi-tenant-systems/',
      note: 'AWS Builders\' Library on per-tenant quotas, token buckets and admission control.',
      free: true,
    },
  ],
};

export default d;
