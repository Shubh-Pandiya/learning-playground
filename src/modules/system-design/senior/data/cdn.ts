import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'cdn',
  framing: {
    clarify: [
      'What fraction of responses are **identical across users**: static assets, public pages, API responses that vary only by locale or device?',
      'How fresh must content be after a change? Seconds (breaking news, prices), minutes (catalogue), or never changes (hashed assets)?',
      'Where are the users, and what is the origin\'s distance from them? The latency win is mostly RTT, so a single-region user base gains far less.',
      'What is the byte volume and object-size mix? Video and downloads are a bandwidth-cost problem; HTML and APIs are a latency and origin-load problem.',
      'Can the origin survive a **full purge** or a CDN outage at peak? That decides whether you need a shield tier, multi-CDN or stale-if-error.',
      'Is any content private or licensed (signed URLs, geo-restrictions, auth headers)?',
    ],
    drivers: [
      '**Cacheability**: the share of requests whose response can be keyed and shared decides everything else; per-user responses gain only TLS and routing benefits.',
      '**Freshness budget** picks the invalidation model: immutable versioned URLs, TTL plus stale-while-revalidate, or explicit purge by tag.',
      '**Origin offload** sizes the origin: at a 95% hit ratio the origin sees 1/20 of traffic, and loses that protection on every purge or cold PoP.',
      '**Egress cost**: at petabyte scale, the CDN bill and its byte hit ratio matter more than latency.',
    ],
  },
  variants: {
    caption: 'Most real deployments combine two or three of these; the choice is per path, not per site.',
    columns: ['Variant', 'What sits at the edge', 'Freshness model', 'Use when'],
    rows: [
      ['**Pull CDN (origin pull)**', 'Cached copies fetched on first miss', 'TTL from Cache-Control, purge on change', 'Default for assets, images, public HTML and cacheable APIs'],
      ['**Push / pre-positioned**', 'Content uploaded or pre-warmed before demand', 'Versioned objects, replaced on publish', 'Large known releases (game patches, video catalogues)'],
      ['**Dynamic acceleration (no caching)**', 'TLS and TCP termination near the user, warm connections to origin', 'Always fresh; nothing stored', 'Per-user APIs and checkout pages where caching is impossible'],
      ['**Edge compute (Workers, Lambda@Edge, Compute@Edge)**', 'Code that personalises, routes or assembles cached fragments', 'Mix of cached fragments and computed parts', 'Personalisation, A/B routing, auth checks at the edge'],
      ['**ISP-embedded caches (Netflix Open Connect)**', 'Appliances inside ISP networks, filled off-peak', 'Catalogue pushed nightly by popularity prediction', 'Video at a scale where you can justify your own CDN'],
    ],
  },
  decisions: [
    {
      title: 'Design the cache key before the TTL',
      hook: 'A sloppy cache key quietly turns a 95% hit ratio into 40%.',
      body: [
        'Every unique key is a separate cached object. Tracking parameters (`utm_*`, `fbclid`), unordered query strings, a `Vary: User-Agent` or a cookie in the key can fragment one page into thousands of variants, each missing to origin. Normalise: strip irrelevant parameters, sort the rest, vary on a small derived value (device class, not User-Agent) and never on raw cookies.',
        'The opposite mistake is worse: leaving something user-specific out of the key. A response containing a session-specific value cached under a shared key leaks one user\'s data to everyone. Mark personalised responses `Cache-Control: private` or `no-store` by default and opt public paths in, not the other way round.',
      ],
      insight: 'Make caching opt-in per route with an explicit key definition. Accidental public caching of a personalised response is a security incident, not a performance bug.',
    },
    {
      title: 'Freshness: versioned URLs, TTL with SWR, or purge by tag',
      hook: 'Pick the invalidation model per content class; one global TTL is always wrong for someone.',
      body: [
        'Assets with a content hash in the URL get `max-age=31536000, immutable`: nothing ever needs purging, a deploy just references new URLs. Shared but changing content (articles, product pages) gets a short TTL plus `stale-while-revalidate`, so users get an instant response while one request refreshes the object. Content whose change must show quickly everywhere gets tagged (Fastly surrogate keys, Cloudflare cache tags) and purged by tag when the source changes.',
        'Purge is a write path with its own failure modes: purge APIs are rate-limited, propagation takes from ~150 ms (Fastly) to minutes depending on provider, and a purge of everything is a self-inflicted stampede.',
      ],
      table: {
        columns: ['Content', 'Cache-Control', 'Change mechanism'],
        rows: [
          ['Hashed JS/CSS/images', 'public, max-age=31536000, immutable', 'New URL per build'],
          ['Article / product HTML', 'public, s-maxage=60, stale-while-revalidate=300', 'Purge by tag on publish'],
          ['Public API list', 'public, s-maxage=5, stale-if-error=600', 'Short TTL only'],
          ['Account pages', 'private, no-store', 'Not cached at the edge'],
        ],
      },
      insight: 'Use `s-maxage` for the CDN and a shorter `max-age` for browsers: you can purge your CDN, but you cannot purge a user\'s browser cache.',
    },
    {
      title: 'Protect the origin from the CDN',
      hook: 'Without request collapsing and a shield tier, every PoP misses independently.',
      body: [
        'With 200 PoPs and a pull CDN, a newly published object can generate 200 origin fetches, and an object read at high rate that expires can send many concurrent misses from each PoP. Enable request collapsing (one in-flight fetch per object per PoP) and an origin shield (a mid-tier cache that all PoPs fill from), so the origin sees roughly one fetch per object per TTL.',
        'Plan for the day the hit ratio drops: a mass purge, a cache-key change in a deploy, or failover to a second CDN with cold caches. Size the origin, or its autoscaling and rate limits, for that load, and serve `stale-if-error` when it cannot cope.',
      ],
      diagram: {
        type: 'flow',
        nodes: [
          { label: 'User', tone: 'neutral' },
          { label: 'Edge PoP', sub: 'hit ~90–95%', tone: 'ok' },
          { label: 'Origin shield', sub: 'collapses PoP misses', tone: 'info' },
          { label: 'Origin', sub: 'one fetch per TTL', tone: 'accent' },
        ],
        caption: 'Tiered caching turns N PoP misses into one origin request.',
      },
      insight: 'The origin must be locked to accept traffic only from the CDN (allow-listed IPs, a secret header or mTLS), or attackers simply bypass the edge.',
    },
    {
      title: 'Request hit ratio vs byte hit ratio, and who pays',
      hook: 'The metric that matters depends on whether the problem is latency or the bandwidth bill.',
      body: [
        'Request hit ratio drives origin CPU and user latency. Byte hit ratio drives egress cost: a 99% request hit ratio can still have a poor byte hit ratio if the misses are large video segments. Track both, per content class, at the edge and at the shield.',
        'Long-tail content (old videos, user uploads read once) will miss no matter what. For it, the levers are cheaper origin egress (object storage behind the CDN, provider interconnect discounts) and tiered storage, not longer TTLs.',
      ],
      insight: 'When someone says "our CDN hit ratio is 95%", ask "requests or bytes, at which tier?" The answer changes the cost model by an order of magnitude.',
    },
    {
      title: 'One CDN or several',
      hook: 'A CDN is a shared dependency: its outage is your outage.',
      body: [
        'Major CDN outages (Fastly in June 2021, a bad customer config triggering a bug that took down many large sites for about an hour; Cloudflare in July 2019, a WAF rule pushed globally that exhausted CPU) show the edge is a single point of failure at the provider level. Multi-CDN with DNS-based steering removes it, at the cost of duplicated configuration, weaker per-provider discounts and cold caches on the secondary.',
        'A middle ground is a primary CDN plus a tested failover path: a second CDN kept partly warm with a small share of traffic, or direct-to-origin with aggressive rate limiting.',
      ],
      insight: 'A failover path that never carries traffic does not work when you need it. Keep 5–10% of traffic on the secondary.',
    },
  ],
  evolution: [
    { scale: 'One region, small', design: 'Hashed static assets behind a pull CDN with long TTLs; HTML and APIs served from origin.', trigger: 'Global users report slow pages, or the origin spends real CPU on repeated public responses.' },
    { scale: 'Global, read-heavy', design: 'Public HTML and cacheable APIs at the edge with short TTLs, SWR and tag purge; origin shield; origin locked to the CDN.', trigger: 'Personalised pages dominate latency, or egress spend becomes a top-three infra cost.' },
    { scale: 'Large media or high stakes', design: 'Edge compute assembling cached fragments, signed URLs, multi-CDN steering by performance and cost.', trigger: 'Bandwidth at the scale of major ISPs\' peering; contracts make your own edge cheaper.' },
    { scale: 'Hyperscale video', design: 'Own CDN or ISP-embedded appliances (Open Connect, Google Global Cache), filled off-peak by popularity prediction.', trigger: 'Operating hardware in hundreds of ISPs is now cheaper than buying bandwidth.' },
  ],
  failures: [
    { name: 'Personalised response cached publicly', symptom: 'Users see someone else\'s name, cart or account page.', detect: 'Canary checks fetching a known account page through the edge; alerts on `Set-Cookie` in cached responses.', mitigate: 'Private by default, explicit per-route cache policies, strip `Set-Cookie` from cacheable routes, purge immediately.' },
    { name: 'Purge or key change empties the cache', symptom: 'Origin RPS jumps 10–20× within seconds; origin errors cascade into 5xx at the edge.', detect: 'Edge hit ratio and shield-to-origin RPS alerts; deploy markers next to hit-ratio drops.', mitigate: 'Purge by tag, never all; shield plus request collapsing; stale-if-error; staged purges.' },
    { name: 'Cache-key fragmentation', symptom: 'Hit ratio falls slowly after a marketing campaign or a new query parameter.', detect: 'Unique keys per URL path rising; top missed URLs show tracking parameters.', mitigate: 'Normalise query strings, allow-list key parameters, vary on derived device class.' },
    { name: 'CDN provider outage', symptom: 'Global 5xx or timeouts while the origin is healthy.', detect: 'Synthetic probes from many networks; provider status alongside origin health.', mitigate: 'Multi-CDN or tested direct-to-origin failover with low DNS TTLs and origin rate limits.' },
    { name: 'Origin bypass attack', symptom: 'Origin overloaded while edge traffic looks normal.', detect: 'Origin requests not carrying the CDN secret header or not from CDN IP ranges.', mitigate: 'Firewall origin to CDN ranges, require a secret header or mTLS from the CDN.' },
  ],
  numbers: [
    { label: 'Edge hit RTT', value: '~10–30 ms', note: 'versus 150–300 ms for an intercontinental round trip' },
    { label: 'Origin load at 95% vs 99% hit ratio', value: '5×' },
    { label: 'Immutable asset TTL', value: '1 year (31,536,000 s)' },
    { label: 'Fastly global purge', value: '~150 ms', note: 'other providers range from seconds to minutes' },
    { label: 'Major PoP count (large CDNs)', value: 'hundreds of cities', note: 'Cloudflare reports 300+ cities' },
    { label: 'Video share of downstream internet traffic', value: '>50%', note: 'why video providers build their own edges' },
    { label: 'Target request hit ratio for static assets', value: '>95–99%' },
  ],
  capacity: {
    question: 'A media site serves 40k req/s at peak, average response 150 KB (images and HTML), 95% request hit ratio, 90% byte hit ratio. What does the origin see, and what is the monthly egress?',
    steps: [
      'Edge egress at peak: 40k × 150 KB = 6 GB/s ≈ 48 Gbps.',
      'Origin requests: 5% of 40k = 2k req/s. Origin bytes: 10% of 6 GB/s = 600 MB/s ≈ 4.8 Gbps (misses skew to large images).',
      'Monthly edge egress at an average of ~40% of peak: 6 GB/s × 0.4 × 2.6M s ≈ 6.2 PB.',
      'Cold-cache scenario: a full purge sends up to 40k req/s and 48 Gbps to the origin until the edge refills.',
    ],
    answer: 'Origin sized for ~2k req/s and ~5 Gbps steady state, with a shield and stale-if-error so a purge does not push it towards 20× that. About 6 PB/month at the edge, so the CDN price per GB (and the byte hit ratio) is a major line item to negotiate and monitor.',
  },
  pitfalls: [
    { trap: '"Put everything behind a CDN."', better: 'Classify routes: immutable assets, shared-but-changing, per-user. Give each an explicit cache key, TTL and invalidation model.' },
    { trap: 'Purging everything on every deploy.', better: 'Hash asset URLs so deploys need no purge, and purge content by tag only when its source changes.' },
    { trap: 'Ignoring the origin once the CDN is in place.', better: 'Size the origin for the worst realistic hit ratio (purge, cold secondary CDN) and lock it to CDN traffic only.' },
    { trap: 'Long browser `max-age` on content that may need correction.', better: 'Long `s-maxage` at the edge (purgeable), short `max-age` in browsers (not purgeable).' },
  ],
  interview: [
    {
      q: 'How do you serve a breaking-news page to 1M concurrent readers with edits every few minutes?',
      a: 'Cache the article HTML at the edge with a short `s-maxage` (say 60 s) and `stale-while-revalidate`, tag it with the article id, and purge by tag on every publish so corrections appear in well under a second on providers with fast purge. An origin shield and request collapsing keep the origin at roughly one fetch per PoP per change. Live elements (comment counts, live blog updates) come from a separate short-TTL API or SSE so the main page stays cacheable.',
      followUps: ['What if purge takes 30 s on your provider?', 'How do you keep comments fresh without breaking caching?'],
      seniorSignal: 'Separates the cacheable shell from live fragments and combines short TTL, SWR and tag purge with origin protection.',
    },
    {
      q: 'Your CDN hit ratio dropped from 96% to 70% after a release. Diagnose.',
      a: 'Something changed the cache key or the cacheability. I would compare the top missed URLs before and after: new query parameters, a new `Vary` header, a cookie being set on public routes (many CDNs bypass cache when a response sets a cookie), or `Cache-Control` changing to private. I would also check if the release changed asset hashes for every file, which is expected and temporary. Fix the header or key normalisation, then purge the fragmented variants.',
      followUps: ['How would you catch this before release?', 'Why does `Set-Cookie` matter?'],
      seniorSignal: 'Goes straight to cache-key and header diffs, and proposes a pre-release check of cache headers.',
    },
    {
      q: 'Can you put an authenticated API behind a CDN?',
      a: 'Yes, for several benefits: TLS termination close to users, connection reuse to the origin, DDoS and WAF protection. Responses that are per-user stay `private` and uncached. Some parts of an authenticated API are actually shared (catalogues, configuration, feature flags) and can be cached with keys that exclude the user, provided authorisation does not differ per user. Edge compute can validate a JWT at the edge and then serve a shared cached object.',
      followUps: ['How do you prevent cross-user leaks?', 'What does the edge gain for uncacheable requests?'],
      seniorSignal: 'Distinguishes caching from the other CDN benefits and is explicit about the authorisation boundary.',
    },
    {
      q: 'Should we go multi-CDN?',
      a: 'It depends on the cost of an edge outage versus the operational cost. Multi-CDN removes the provider as a single point of failure (Fastly 2021 and Cloudflare 2019 both took down many large sites) and gives negotiating leverage, but it doubles configuration, splits volume discounts and leaves the secondary cold. If the business loses a lot per hour of downtime, I would run two providers with DNS steering and keep real traffic on both; otherwise a tested direct-to-origin fallback may be enough.',
      followUps: ['How do you keep configurations consistent across providers?', 'How fast can DNS steering move traffic?'],
      seniorSignal: 'Frames it as a cost of downtime vs cost of complexity decision, and insists the fallback carries real traffic.',
    },
    {
      q: 'A game patch of 20 GB is released to 5M players at the same moment. Plan the delivery.',
      a: 'Total demand is about 100 PB, so this is a bandwidth-capacity problem. Pre-position the files at the CDN (pre-warm or push) before release so the first wave does not miss to origin, split the patch into content-addressed chunks so clients can resume and the CDN caches mid-sized objects, and stagger the rollout or use a download queue to cap peak bandwidth. Reserve capacity with the CDN in advance; some providers need notice for multi-Tbps events.',
      followUps: ['Why chunk instead of one big file?', 'How do you stop the origin melting at release time?'],
      seniorSignal: 'Does the bandwidth math first, then shapes demand (staggering) as well as supply (pre-warming).',
    },
  ],
  takeaways: [
    'Classify content into **immutable, shared-changing and per-user**; each gets its own cache policy.',
    'Design the **cache key** deliberately: normalise query strings, vary on derived values, never on raw cookies.',
    'Use **versioned URLs** for assets, **TTL + SWR + tag purge** for content, `private` for per-user responses.',
    'Protect the origin with a **shield and request collapsing**, and size it for a purge or cold failover.',
    'Track **request and byte hit ratio** separately: one is latency and origin load, the other is cost.',
    'The CDN is a shared dependency; decide explicitly whether its outage is acceptable.',
  ],
};

export default d;
