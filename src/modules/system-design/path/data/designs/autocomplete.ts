import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'autocomplete',
  title: 'Search autocomplete',
  level: 'SDE-2',
  prompt:
    'Design search autocomplete. As a user types in a search box, show the top 10 most popular completions for the current prefix, fast enough to feel instant.',
  clarify: [
    'How many daily users and searches per user per day?',
    'How many suggestions, and ranked by what: popularity, recency, personalization?',
    'How fresh must suggestions be: do trending queries need to appear within minutes?',
    'Which languages and locales, and do we match only prefixes or also typos?',
    'Must we filter offensive or unsafe suggestions?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: return the top 10 completions for a prefix, ranked by popularity, per locale, with unsafe terms filtered out.',
        why: 'Fixing K and the ranking signal up front is what makes precomputing answers possible.',
        kw: ['top 10', 'prefix', 'popularity', 'locale', 'filter'],
      },
      {
        text: 'Non-functional: end-to-end under about 100 ms so it keeps up with typing; server time about 10–20 ms; highly available.',
        why: 'Suggestions that arrive after the next keystroke are useless; the latency budget drives everything.',
        kw: ['100 ms', 'latency', 'fast', 'available'],
      },
      {
        text: 'Suggestions may lag popularity by hours for normal queries, but trending events should appear within minutes.',
        why: 'Splitting freshness needs allows a cheap daily batch plus a small real-time layer.',
        kw: ['freshness', 'trending', 'stale', 'minutes'],
      },
    ],
    estimates: [
      {
        text: '10M DAU × 10 searches × about 10 prefix requests (after debouncing) = 1B requests/day, about 12k/s average and about 25k/s at peak.',
        why: 'Per-keystroke traffic multiplies search volume many times, which is why client debounce and caching matter.',
        kw: ['1b', '12k', 'requests per second', 'keystroke', 'qps'],
      },
      {
        text: 'Top 10M queries × up to about 20 prefixes each is at most 200M prefix entries; at about 300 bytes each that is roughly 60 GB.',
        why: 'An index of tens of GB fits in memory on a few sharded, replicated nodes, so lookups can be pure memory reads.',
        kw: ['60 gb', 'prefix entries', 'memory', 'index size'],
      },
      {
        text: '100M searches/day × about 20 bytes is about 2 GB/day of raw query text to aggregate offline.',
        why: 'Log volume sizes the aggregation pipeline, which runs offline, not on the request path.',
        kw: ['query logs', '2 gb', 'per day', 'aggregation'],
      },
    ],
    api: [
      {
        text: '`GET /v1/suggest?q=<prefix>&locale=en&limit=10` returns `{suggestions: [{text, score}]}`.',
        why: 'A tiny GET with the prefix in the URL is cacheable by browsers and CDNs.',
        kw: ['get /suggest', 'q=', 'limit', 'prefix'],
      },
      {
        text: 'Responses carry `Cache-Control: max-age` of a few minutes so browsers and the edge reuse them.',
        why: 'Short prefixes like "a" or "the" are requested millions of times; caching them removes most load.',
        kw: ['cache-control', 'max-age', 'browser cache', 'edge'],
      },
      {
        text: 'Client debounces about 50 ms, cancels stale requests, and ignores responses for prefixes the user already typed past.',
        why: 'Without this, out-of-order responses flash wrong suggestions and traffic grows per keystroke.',
        kw: ['debounce', 'cancel', 'out of order', 'client'],
      },
    ],
    data: [
      {
        text: 'Serving table: `(locale, prefix) → top-10 list`, precomputed, held in memory and sharded by hash of prefix.',
        why: 'Hashing avoids skew; sharding by first letter puts far more load on "s" than on "x".',
        kw: ['prefix table', 'top-k', 'hash shard', 'in memory'],
      },
      {
        text: 'Alternative: a trie where each node caches its top-10 completions, built offline and loaded as a snapshot.',
        why: 'Without cached top-K per node, a trie must walk the whole subtree on every request, which is far too slow.',
        kw: ['trie', 'node', 'top-k per node', 'snapshot'],
      },
      {
        text: 'Query logs land in object storage; an aggregate table `(query, day) → count` feeds the builder.',
        why: 'Keeping raw logs lets you rebuild with new scoring or filters without collecting data again.',
        kw: ['logs', 'object store', 'count', 'aggregate'],
      },
    ],
    hld: [
      {
        text: 'Online: browser cache → CDN → load balancer → suggest service, which answers from an in-memory prefix table.',
        why: 'Each layer catches part of the traffic, so the service only sees cache misses.',
        kw: ['suggest service', 'cdn', 'load balancer', 'in-memory'],
      },
      {
        text: 'Offline: query logs → aggregation job (hourly or daily) → top-K builder → versioned snapshot → services load it.',
        why: 'Building offline keeps writes away from the read path, which must stay fast.',
        kw: ['offline', 'batch', 'pipeline', 'snapshot', 'builder'],
      },
      {
        text: 'A streaming job counts the last few minutes of queries and feeds a small trending overlay merged at serve time.',
        why: 'A daily batch alone misses breaking news until the next day.',
        kw: ['streaming', 'trending', 'overlay', 'real-time'],
      },
    ],
    deep: [
      {
        text: 'Score = count with time decay (for example recent days weigh more); keep top 10 per prefix during the build.',
        why: 'Raw all-time counts keep old queries on top forever and hide new interests.',
        kw: ['time decay', 'score', 'weight', 'ranking'],
      },
      {
        text: 'Trie vs prefix table: trie shares prefixes and saves memory; a flat KV of prefix → list is simpler to shard and cache.',
        why: 'Interviewers expect you to compare both and choose with a reason.',
        kw: ['trie', 'prefix table', 'kv', 'compare'],
      },
      {
        text: 'Filtering: apply a blocklist at build time and again at serve time, so a new bad term is removed in minutes.',
        why: 'Offensive or harmful suggestions are a real risk; waiting for the next daily build is too slow.',
        kw: ['blocklist', 'offensive', 'filter', 'safety'],
      },
      {
        text: 'Snapshot rollout: build, validate, then swap atomically; keep the previous version for instant rollback.',
        why: 'A bad build would otherwise serve broken or unsafe suggestions to everyone at once.',
        kw: ['rollback', 'version', 'swap', 'validate'],
      },
    ],
    tradeoffs: [
      {
        text: 'Precomputing top-K per prefix makes reads O(1) but uses more memory and adds pipeline delay; computing at query time is fresher but slower.',
        why: 'The 100 ms budget is why precompute wins for most systems.',
        kw: ['precompute', 'query time', 'memory', 'latency'],
      },
      {
        text: 'Longer cache TTLs cut load but delay trending terms; shorter TTLs are fresher but cost more.',
        why: 'Freshness versus cost is the main dial you can tune in production.',
        kw: ['ttl', 'freshness', 'cost', 'cache'],
      },
      {
        text: 'Personalized suggestions help relevance but cannot be shared through the CDN; blend a small personal list on top of global results.',
        why: 'Fully personal results throw away the biggest caching win.',
        kw: ['personalization', 'cdn', 'blend', 'global'],
      },
    ],
    failures: [
      {
        text: 'Short prefixes are hot keys; serve them from the edge and replicate them on every shard.',
        why: 'One shard owning "a" would take a large share of all traffic.',
        kw: ['hot key', 'short prefix', 'replicate', 'edge'],
      },
      {
        text: 'Pipeline delay or failure: keep serving the last good snapshot and alert on snapshot age.',
        why: 'Stale suggestions are acceptable; empty suggestions are not.',
        kw: ['stale snapshot', 'pipeline failure', 'alert', 'last good'],
      },
      {
        text: 'Service restart: load the snapshot before passing readiness checks so cold nodes never serve empty results.',
        why: 'A node joining the load balancer before loading returns nothing and looks like an outage.',
        kw: ['cold start', 'readiness', 'warm up'],
      },
      {
        text: 'Overload: drop to cached or shorter results rather than queuing; the user keeps typing anyway.',
        why: 'Queued autocomplete requests are stale by the time they finish.',
        kw: ['load shedding', 'overload', 'degrade'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Search autocomplete',
    layers: [
      { name: 'Client', items: ['Search box: debounce ~50 ms', 'Browser cache per prefix'], tone: 'neutral' },
      { name: 'Edge', items: ['CDN cache for hot prefixes', 'Load balancer'], tone: 'info' },
      { name: 'Serving', items: ['Suggest service', 'Prefix → top-10 table in memory', 'Trending overlay', 'Blocklist filter'], tone: 'accent' },
      { name: 'Offline pipeline', items: ['Query log stream', 'Batch aggregation (hourly/daily)', 'Top-K builder + snapshot', 'Object store: logs, snapshots'], tone: 'violet' },
    ],
    caption: 'Reads hit memory or cache; all heavy work happens offline.',
  },
  narration: [
    { say: 'The user types. The search box waits about 50 ms for a pause, checks the browser cache, and only then sends the prefix.', focus: ['Client'] },
    { say: 'Popular short prefixes are answered by the CDN. Other requests pass through the load balancer to a suggest service.', focus: ['Edge'] },
    { say: 'The suggest service looks up the prefix in its in-memory table, merges any trending terms, removes blocked ones, and returns the top 10.', focus: ['Serving'] },
    { say: 'Every search is logged to a stream. Batch jobs count queries with time decay and build a new top-10 table as a versioned snapshot.', focus: ['Offline pipeline'] },
    { say: 'Suggest services load the validated snapshot and swap to it atomically. The previous version stays ready for rollback.', focus: ['Offline pipeline', 'Serving'] },
  ],
  decisions: [
    {
      decision: 'Precompute top-10 per prefix offline and serve from memory.',
      gain: 'Single lookups that fit the 100 ms budget easily.',
      lose: 'Extra memory and suggestions that lag reality by hours.',
      wrongWhen: 'Results must reflect every new item instantly, such as searching your own fresh documents.',
    },
    {
      decision: 'Add a small streaming trending layer on top of the daily batch.',
      gain: 'Breaking news appears within minutes without rebuilding everything.',
      lose: 'A second pipeline and a merge step at serve time.',
      wrongWhen: 'The query set is stable, such as a product catalog, where the batch alone is fine.',
    },
  ],
  pitfalls: [
    'Walking a trie subtree per request instead of caching top-K at each node.',
    'Sharding by first letter, creating hot shards for common letters.',
    'Writing to the index on every search request instead of aggregating offline.',
    'No client debounce or caching, so every keystroke hits the servers.',
  ],
  followUps: {
    rapid: [
      {
        q: 'How do you swap in a new snapshot without running out of memory on a serving node?',
        a: 'An in-place atomic swap needs the old and new tables loaded together, so budget about 2x the shard size in RAM. If that is too costly, drain the node from the load balancer, load the new snapshot, pass readiness, and roll through replicas one at a time.',
      },
      {
        q: 'How is the trending overlay merged with a prefix\'s batch top 10 at serve time?',
        a: 'The overlay is small (thousands of terms), so it keeps its own prefix map; the service takes the union of overlay matches and the batch list, rescores with a weighted blend of batch score and recent rate, and cuts back to 10. Overlay entries expire once the next batch build has absorbed them.',
      },
      {
        q: 'What CDN hit ratio would you expect, and why?',
        a: 'High for short prefixes and low for long ones: there are only 26^3 = 17,576 three-letter Latin prefixes per locale, yet they carry a large share of keystrokes. Long prefixes are a long tail that mostly misses and reaches the suggest service.',
      },
      {
        q: 'The user types "amazn". How do you still return useful suggestions?',
        a: 'A pure prefix table returns nothing, so on zero or few results fall back to a fuzzy index (edit distance 1 or 2) at a somewhat higher latency. Cheaper still, mine common misspelling-to-correction pairs from query logs offline and map them during the build.',
      },
      {
        q: 'How do you stop a small group, or a single user, from pushing a query into suggestions?',
        a: 'Rank by distinct users per query rather than raw searches, cap each user and IP contribution, and require a minimum number of distinct users before a query is eligible. The threshold also protects privacy, so a rare query such as someone\'s phone number never surfaces.',
      },
    ],
    scenarios: [
      {
        q: 'A breaking news name starts trending. The streaming overlay picks it up within 2 minutes, but users still do not see it for a while. Why, and what do you change?',
        a: 'Short prefixes are cached in browsers and at the CDN with a `max-age` of a few minutes, so with a 5-minute TTL users can see the old list for up to 5 more minutes. When a term is flagged as trending, purge just its few short prefixes at the CDN (around 10 keys) instead of lowering TTLs everywhere, which would raise origin load for every prefix. Measure time from first spike to visible suggestion, CDN hit ratio and origin QPS after purges.',
      },
      {
        q: 'A nightly build silently loses 30% of its prefix entries because one log partition was truncated. How do you catch it before users do?',
        a: 'Validate each snapshot against the previous one before swapping: entry count, total size, and overlap of the top 10 for the 1,000 most popular prefixes, rejecting the build if any moves beyond a set threshold such as 5%. Roll it to a canary set of nodes first and watch the zero-result rate and suggestion click-through rate. If anything slips through, swap back to the retained previous version and alert on snapshot age while the pipeline is fixed.',
      },
    ],
  },
  kinds: ['cdn', 'lb', 'cache', 'service', 'stream', 'worker', 'object-store', 'search'],
  patterns: ['caching', 'cdn', 'sharding', 'search-indexing', 'hot-keys'],
  read: [
    {
      title: 'How Google autocomplete works in Search',
      url: 'https://blog.google/products/search/how-google-autocomplete-works-search/',
      note: 'Official post on predictions, freshness and policy filtering.',
      free: true,
    },
    {
      title: 'Suggesters (Elasticsearch reference)',
      url: 'https://www.elastic.co/guide/en/elasticsearch/reference/current/search-suggesters.html',
      note: 'Completion suggester built on in-memory prefix structures.',
      free: true,
    },
    {
      title: 'Using load shedding to avoid overload',
      url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/',
      note: 'AWS Builders\' Library on dropping work that will be stale anyway.',
      free: true,
    },
  ],
};

export default d;
