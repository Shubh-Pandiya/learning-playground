import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'web-crawler',
  title: 'Web crawler',
  level: 'SDE-2',
  prompt:
    'Design a web crawler that starts from seed URLs, downloads pages, extracts links, and keeps crawling to build a copy of the web for a search index. It must be polite to websites and recrawl pages as they change.',
  clarify: [
    'How many pages per month, and is the goal search indexing or archiving?',
    'Do we fetch only HTML, or also images, PDFs and JavaScript-rendered pages?',
    'How often must popular pages be recrawled?',
    'What politeness rules apply beyond robots.txt, such as max requests per host?',
    'How long do we keep raw pages, and do we store every version?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: crawl from seeds, extract and follow links, obey robots.txt, skip duplicates, store pages, and schedule recrawls.',
        why: 'robots.txt and dedup are part of the core job, not extras; leaving them out makes the crawler abusive and wasteful.',
        kw: ['seed', 'extract links', 'robots.txt', 'duplicates', 'recrawl'],
      },
      {
        text: 'Non-functional: about 1B pages/month, polite (at most one connection per host at a time), scalable by adding workers, fault tolerant.',
        why: 'Politeness is a hard constraint; crawling one site too fast gets you blocked or harms the site.',
        kw: ['politeness', 'scalable', 'one connection per host', 'fault tolerant'],
      },
      {
        text: 'Survives the hostile web: spider traps, huge pages, slow servers, and malformed HTML.',
        why: 'The web is adversarial; a crawler that assumes well-behaved sites gets stuck forever.',
        kw: ['spider trap', 'malformed', 'slow servers', 'hostile'],
      },
    ],
    estimates: [
      {
        text: '1B pages/month ÷ about 2.6M s is about 390 pages/s on average, roughly 800/s at peak.',
        why: 'Fetch rate sizes the worker fleet and the frontier throughput.',
        kw: ['390', 'pages per second', 'qps', '1b'],
      },
      {
        text: 'At about 100 KB per page, that is roughly 39 MB/s (about 310 Mbps) and 100 TB/month, about 6 PB over 5 years.',
        why: 'Storage dominates cost, so raw pages go to compressed object storage, not a database.',
        kw: ['100 tb', 'bandwidth', 'storage', 'petabytes'],
      },
      {
        text: 'A Bloom filter for 10B URLs at 1% false positives needs about 9.6 bits each, roughly 12 GB of memory.',
        why: 'An exact set of 10B URLs would need hundreds of GB; the Bloom filter makes "seen?" checks fit in RAM.',
        kw: ['bloom filter', '12 gb', 'false positive', 'url seen'],
      },
    ],
    api: [
      {
        text: 'Internal `POST /v1/seeds {urls, priority}` adds seeds; the frontier exposes `lease(worker_id, n)` and `ack(url_id, result)`.',
        why: 'Leasing with acks lets a crashed worker\'s URLs return to the queue instead of being lost.',
        kw: ['seeds', 'lease', 'ack', 'frontier api'],
      },
      {
        text: 'Fetch result `{url, status, headers, content_hash, simhash, links[], fetched_at}` is written to storage and emitted as `page_crawled`.',
        why: 'A clear output contract lets indexers and other consumers subscribe without touching the crawler.',
        kw: ['page_crawled', 'event', 'content_hash', 'result'],
      },
      {
        text: 'Use conditional GETs (`If-Modified-Since`, `ETag`) on recrawls so unchanged pages return 304 with no body.',
        why: 'Most recrawled pages have not changed; 304s save large amounts of bandwidth for you and the site.',
        kw: ['if-modified-since', 'etag', '304', 'conditional get'],
      },
    ],
    data: [
      {
        text: 'Frontier: front queues by priority plus back queues, one per host, and a heap of each host\'s next allowed fetch time.',
        why: 'This two-level design (from the Mercator crawler) gives both priority and per-host politeness.',
        kw: ['frontier', 'priority queue', 'per host queue', 'heap'],
      },
      {
        text: 'URL table in a KV store keyed by hash of the normalized URL: last fetch, next fetch, content hash, change rate.',
        why: 'Recrawl scheduling needs per-URL history; the Bloom filter alone cannot hold it.',
        kw: ['url table', 'kv', 'normalized url', 'next fetch'],
      },
      {
        text: 'Raw pages in object storage, batched into large compressed files; robots.txt and DNS results cached with TTLs.',
        why: 'Billions of tiny objects are costly; batching and caching keep storage and lookups cheap.',
        kw: ['object store', 'warc', 'dns cache', 'robots cache'],
      },
    ],
    hld: [
      {
        text: 'Loop: frontier → fetch workers (DNS cache, robots check) → parser → content dedup → store → link extractor → URL filter → frontier.',
        why: 'Drawing the loop shows you understand the crawler is a pipeline that feeds itself.',
        kw: ['pipeline', 'fetcher', 'parser', 'link extractor', 'loop'],
      },
      {
        text: 'Partition by hash of hostname, so all URLs of a host go to one node that enforces politeness locally.',
        why: 'If many nodes fetch the same host, politeness needs global coordination on every request.',
        kw: ['partition by host', 'hostname hash', 'consistent hashing', 'workers'],
      },
      {
        text: 'Crawled pages are emitted to a stream for the indexer; a recrawl scheduler feeds due URLs back into the frontier.',
        why: 'Decoupling the indexer means a slow indexer never stalls crawling.',
        kw: ['indexer', 'stream', 'recrawl scheduler'],
      },
    ],
    deep: [
      {
        text: 'Politeness: one connection per host, wait about 10x the last fetch time or the robots `Crawl-delay`, back off on 429 and 503.',
        why: 'Fixed global rates ignore how fragile a site is; adaptive delays protect small sites.',
        kw: ['politeness', 'crawl-delay', 'backoff', 'per host'],
      },
      {
        text: 'Dedup: normalize URLs and check the Bloom filter; for content, exact hash plus 64-bit simhash where 3 or fewer differing bits means near-duplicate.',
        why: 'A large share of the web is duplicate or near-duplicate; crawling it again wastes fetches and index space.',
        kw: ['simhash', 'near duplicate', 'content hash', 'normalize'],
      },
      {
        text: 'Traps: cap URL length, path depth and pages per host; detect repeating path segments and calendar-style infinite links.',
        why: 'An infinite calendar or session-ID loop can absorb a worker forever.',
        kw: ['spider trap', 'depth limit', 'url length', 'calendar'],
      },
      {
        text: 'Recrawl: schedule by observed change rate and importance; pages that changed last time are fetched sooner.',
        why: 'Uniform recrawl wastes most fetches on pages that never change.',
        kw: ['recrawl', 'change rate', 'freshness', 'schedule'],
      },
    ],
    tradeoffs: [
      {
        text: 'Bloom filter saves memory but its false positives skip about 1% of new URLs; an exact set never skips but costs far more RAM.',
        why: 'Accepting a small miss rate for a big saving is the standard choice; you should say so explicitly.',
        kw: ['bloom', 'false positive', 'exact set', 'memory'],
      },
      {
        text: 'Priority (by importance) finds good pages sooner than plain BFS but needs a scoring signal and can starve low-priority hosts.',
        why: 'Pure BFS spends crawl budget on low-value pages first.',
        kw: ['bfs', 'priority', 'importance', 'pagerank'],
      },
      {
        text: 'Rendering JavaScript with headless browsers finds more content but costs about 10x more CPU per page.',
        why: 'Render only for hosts that need it, or the fleet cost explodes.',
        kw: ['javascript', 'headless', 'render', 'cost'],
      },
    ],
    failures: [
      {
        text: 'Worker crash: leased URLs time out and return to the frontier; writes are keyed by URL hash so repeats are harmless.',
        why: 'Without leases, a crash silently drops a batch of URLs forever.',
        kw: ['crash', 'lease timeout', 'idempotent', 'requeue'],
      },
      {
        text: 'Slow or hostile hosts: strict connect and read timeouts, a max page size of a few MB, and per-host error budgets.',
        why: 'One slow host can tie up many worker threads if fetches have no limits.',
        kw: ['timeout', 'max size', 'slow host', 'error budget'],
      },
      {
        text: 'DNS becomes a bottleneck; cache results, run local resolvers, and resolve asynchronously.',
        why: 'Blocking DNS lookups take tens to hundreds of ms and can cap the whole crawl rate.',
        kw: ['dns', 'resolver', 'cache', 'bottleneck'],
      },
      {
        text: 'Frontier outgrows memory; keep queues on disk with in-memory buffers at head and tail, and checkpoint them.',
        why: 'The frontier holds billions of URLs; losing it on restart means starting over.',
        kw: ['frontier on disk', 'checkpoint', 'memory', 'restart'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'Web crawler',
    layers: [
      { name: 'Seeds and scheduler', items: ['Seed URL list', 'Recrawl scheduler by change rate'], tone: 'neutral' },
      { name: 'URL frontier', items: ['Priority (front) queues', 'Per-host (back) queues', 'Heap: next allowed time per host'], tone: 'accent' },
      { name: 'Fetchers', items: ['Workers partitioned by host', 'DNS cache', 'robots.txt cache + check'], tone: 'info' },
      { name: 'Processing', items: ['Parse HTML, extract links', 'Normalize + Bloom seen check', 'Content dedup: hash, simhash', 'Trap limits: depth, length'], tone: 'warn' },
      { name: 'Storage', items: ['Object store: raw pages', 'URL metadata KV', 'Stream to indexer'], tone: 'violet' },
    ],
    caption: 'A self-feeding loop: new links flow back into the frontier.',
  },
  narration: [
    { say: 'Seeds and due recrawls enter the system. The scheduler picks pages that change often or matter most to fetch first.', focus: ['Seeds and scheduler'] },
    { say: 'The frontier puts URLs in priority queues, then moves them into one queue per host. A heap tracks when each host may be fetched next.', focus: ['URL frontier'] },
    { say: 'A worker that owns the host resolves DNS from cache, checks robots.txt, and fetches the page with strict timeouts and a size cap.', focus: ['Fetchers'] },
    { say: 'The parser extracts links and hashes the content. Duplicate pages are dropped, and new links are normalized, checked against the Bloom filter and trap limits.', focus: ['Processing'] },
    { say: 'The page goes to object storage, its URL record is updated, and a page_crawled event goes to the indexer. New links loop back to the frontier.', focus: ['Storage', 'URL frontier'] },
  ],
  decisions: [
    {
      decision: 'Partition URLs across workers by hash of hostname.',
      gain: 'Each host lives on one node, so politeness and robots caching are local and simple.',
      lose: 'Very large hosts make one node busier than others.',
      wrongWhen: 'A few giant hosts dominate the crawl and permit high rates, where splitting them by path is better.',
    },
    {
      decision: 'Use a Bloom filter for the URL-seen check.',
      gain: 'Billions of URLs fit in about 12 GB of RAM with fast checks.',
      lose: 'About 1% of genuinely new URLs are skipped as false positives.',
      wrongWhen: 'Completeness matters more than cost, such as a legal archive of one site, where an exact set is better.',
    },
    {
      decision: 'Build the frontier as priority queues feeding per-host queues.',
      gain: 'Important pages first, while never hitting one host too fast.',
      lose: 'More complex than one FIFO queue, with state to checkpoint.',
      wrongWhen: 'A tiny crawl of a few sites, where a single queue with a sleep per host is enough.',
    },
  ],
  pitfalls: [
    'Using one global FIFO queue, which hammers one host with many parallel requests.',
    'Forgetting robots.txt, DNS caching, or URL normalization.',
    'No protection against spider traps, so workers loop on infinite URLs.',
    'Detecting only exact duplicates and missing near-duplicate pages.',
  ],
  followUps: {
    rapid: [
      {
        q: 'What should the crawler do when fetching robots.txt returns a 404, or a 503?',
        a: 'A 4xx means there is no robots.txt, so the host may be crawled without restrictions; a 5xx or network error means treat the host as fully disallowed until it recovers. RFC 9309 also says not to rely on a cached copy for more than 24 hours, so refresh it about daily.',
      },
      {
        q: 'With one connection per host and about 2 s between fetches, how many hosts must be active to hit 800 pages/s?',
        a: 'Each host yields about 0.5 pages/s, so you need at least 1,600 hosts ready at any moment. The frontier must keep enough distinct hosts due for fetching, or workers sit idle no matter how many you add.',
      },
      {
        q: 'How can URL normalization go wrong in either direction?',
        a: 'Too aggressive, such as dropping all query parameters, merges distinct pages and loses content; too weak, such as keeping session IDs and tracking parameters, floods the frontier with duplicates. Apply safe rules (lowercase scheme and host, drop the fragment and default port, sort parameters, strip known tracking parameters) plus per-host parameter rules learned from duplicate content.',
      },
      {
        q: 'How do you find simhash near-duplicates among billions of pages without comparing every pair?',
        a: 'Split each 64-bit fingerprint into four 16-bit blocks; if two fingerprints differ in at most 3 bits, at least one block matches exactly. Index fingerprints by each block and compare fully only against candidates that share a block.',
      },
      {
        q: 'What happens if the Bloom filter sized for 10B URLs ends up holding 20B?',
        a: 'With the same bits and hash count, the false-positive rate climbs from about 1% to roughly 15%, so many genuinely new URLs are silently skipped. Size for growth or rebuild a larger filter from the URL table, and track the observed false-positive rate by sampling.',
      },
    ],
    scenarios: [
      {
        q: 'One site has 50M pages and its owner allows up to 10 requests/s, but your one-connection-per-host worker manages about 5 pages/s. How long will a full crawl take, and what do you change?',
        a: 'At 5 pages/s, 50M pages take 10M seconds, about 116 days. Split this host into sub-queues by path prefix across a few workers that share one token bucket for the host, so the total stays under 10 requests/s, which halves the time to about 58 days. This trades simple local politeness for a small shared rate limiter for big hosts only; watch the host\'s latency and 429/503 rates and back off if they rise.',
      },
      {
        q: 'The frontier grows by 500M URLs a day while you fetch only about 33M pages a day. What is going on, and what do you do?',
        a: 'At 1B pages a month you fetch about 33M a day, so discovery is outpacing fetching about 15x, usually because of traps or parameter explosions on a few hosts. Cap queued URLs per host relative to its importance, drop the lowest-priority URLs on admission, and flag hosts whose fetched pages are mostly near-duplicates. Monitor frontier size per host, top hosts by queued URLs and the duplicate ratio per host.',
      },
    ],
  },
  kinds: ['queue', 'worker', 'bloom', 'dns', 'cache', 'nosql', 'object-store', 'stream', 'hash-ring'],
  patterns: ['message-queues', 'consistent-hashing', 'blob-storage', 'sharding', 'search-indexing'],
  read: [
    {
      title: 'RFC 9309: Robots Exclusion Protocol',
      url: 'https://www.rfc-editor.org/rfc/rfc9309',
      note: 'The standard for robots.txt parsing, caching and error handling.',
      free: true,
    },
    {
      title: 'Detecting near-duplicates for web crawling',
      url: 'https://research.google/pubs/detecting-near-duplicates-for-web-crawling/',
      note: 'Manku et al., WWW 2007: 64-bit simhash with small Hamming distance.',
      free: true,
    },
    {
      title: 'How Google interprets the robots.txt specification',
      url: 'https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt',
      note: 'Practical robots.txt rules from a large production crawler.',
      free: true,
    },
  ],
};

export default d;
