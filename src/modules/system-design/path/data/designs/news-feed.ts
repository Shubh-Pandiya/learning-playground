import type { DesignProblem } from '../../types';

const d: DesignProblem = {
  id: 'news-feed',
  title: 'News feed',
  level: 'SDE-2',
  prompt:
    'Design the home feed for a social app. Users follow other users, publish posts with text and photos, and open a feed showing recent posts from people they follow, newest or most relevant first.',
  clarify: [
    'How many daily active users, and how often does each open the feed?',
    'What is the average follower count, and how large are the biggest accounts?',
    'Is the feed chronological or ranked by relevance?',
    'How fresh must the feed be: is a few seconds of delay after posting fine?',
    'Do posts include photos or video, and how large on average?',
  ],
  ref: {
    requirements: [
      {
        text: 'Functional: publish a post, follow and unfollow, and fetch a paginated home feed of posts from followed accounts.',
        why: 'Scoping to these three keeps you off comments, likes and search, which eat time without changing the core design.',
        kw: ['publish', 'follow', 'home feed', 'paginated'],
      },
      {
        text: 'Non-functional: feed load p99 under about 200 ms, new posts visible to followers within a few seconds, high availability.',
        why: 'Stating that a few seconds of staleness is fine unlocks asynchronous fan-out and caching.',
        kw: ['latency', '200 ms', 'eventual', 'fresh', 'availability'],
      },
      {
        text: 'The system is read-heavy: feed reads far outnumber posts, and follower counts are highly skewed.',
        why: 'Skew is what creates the celebrity problem; missing it leads to a design that breaks on the biggest accounts.',
        kw: ['read heavy', 'skew', 'celebrity', 'followers'],
      },
    ],
    estimates: [
      {
        text: '200M DAU × 10 feed loads/day = 2B reads/day, about 23k/s average and roughly 50k/s at peak.',
        why: 'Feed read QPS sizes the feed cache and the feed service fleet.',
        kw: ['2b', '23k', 'reads per second', 'qps', 'dau'],
      },
      {
        text: '100M posts/day is about 1.2k/s; with about 200 followers each, push fan-out is 20B feed inserts/day, roughly 230k/s.',
        why: 'The fan-out multiplier shows writes to feeds dwarf post writes, which is the core cost of push.',
        kw: ['fan-out', '230k', '20b', 'inserts', 'followers'],
      },
      {
        text: 'Caching 500 post IDs × 8 bytes per user is 4 KB; for 200M users that is about 800 GB raw, roughly 1.6 TB with overhead.',
        why: 'This tells you the feed cache is a sharded cluster and that caching only active users matters.',
        kw: ['feed cache', '800 gb', 'memory', 'post ids'],
      },
      {
        text: 'If 10% of posts have a 200 KB photo, media is about 2 TB/day, served through a CDN.',
        why: 'Media bandwidth dwarfs text; it must come from object storage and a CDN, not the API servers.',
        kw: ['media', '2 tb', 'cdn', 'photos', 'bandwidth'],
      },
    ],
    api: [
      {
        text: '`GET /v1/feed?cursor=<opaque>&limit=20` returns `{items, next_cursor}`, where the cursor encodes the last seen rank or post ID.',
        why: 'Offset pagination shows duplicates or skips posts when new posts arrive between pages.',
        kw: ['cursor', 'pagination', 'next_cursor', 'limit', 'get /feed'],
      },
      {
        text: '`POST /v1/posts {text, media_ids}` with `Idempotency-Key` returns the new `post_id`.',
        why: 'Mobile clients retry on flaky networks; without the key, users see their post twice.',
        kw: ['post /posts', 'idempotency', 'media_ids', 'create post'],
      },
      {
        text: '`POST /v1/media` returns a presigned upload URL; the client uploads straight to object storage, then references the `media_id`.',
        why: 'Routing large uploads through API servers wastes their bandwidth and memory.',
        kw: ['presigned', 'upload', 'object storage', 'media'],
      },
      {
        text: '`PUT /v1/follows/{user_id}` and `DELETE /v1/follows/{user_id}` to follow and unfollow.',
        why: 'Follow changes must update the graph and, for push, backfill or trim the follower\'s feed.',
        kw: ['follow', 'unfollow', 'put', 'delete'],
      },
    ],
    data: [
      {
        text: 'Posts: `post_id` (time-sortable, Snowflake-style) → author, text, media, created_at, in a NoSQL store partitioned by `post_id`.',
        why: 'Time-sortable IDs let you sort and paginate by ID without a separate timestamp index.',
        kw: ['post_id', 'snowflake', 'posts table', 'nosql'],
      },
      {
        text: 'Follow graph stored both ways: `followers(user_id)` and `following(user_id)`, each partitioned by `user_id`.',
        why: 'Fan-out needs followers of X, and pull needs who X follows; one direction alone forces a scatter query.',
        kw: ['follow graph', 'followers', 'following', 'adjacency'],
      },
      {
        text: 'Feed cache: per-user list or sorted set of the newest about 500 post IDs in Redis, sharded by `user_id`.',
        why: 'Storing only IDs keeps the cache small; post bodies are hydrated from a separate post cache.',
        kw: ['feed cache', 'redis', 'sorted set', 'post ids'],
      },
      {
        text: 'Photos and video in object storage, served through a CDN by URL.',
        why: 'Blobs in the database bloat it and make replication and backups slow.',
        kw: ['object store', 's3', 'blob', 'cdn'],
      },
    ],
    hld: [
      {
        text: 'Write: post service stores the post and emits `post_created`; fan-out workers read followers and push the ID into each follower\'s feed cache.',
        why: 'Doing fan-out asynchronously keeps posting fast no matter how many followers the author has.',
        kw: ['fan-out workers', 'post service', 'event', 'async', 'queue'],
      },
      {
        text: 'Read: feed service reads the feed cache, merges recent posts from followed celebrities, hydrates posts, ranks, and returns a page.',
        why: 'The read path is where latency is measured, so every step must hit caches, not the main stores.',
        kw: ['feed service', 'hydrate', 'merge', 'rank'],
      },
      {
        text: 'Clients load images and video from the CDN using URLs in the post, never through the feed service.',
        why: 'Keeping media off the API path is the easiest large bandwidth saving.',
        kw: ['cdn', 'media url', 'images'],
      },
    ],
    deep: [
      {
        text: 'Hybrid fan-out: push for normal accounts; for accounts above a threshold (for example 100k followers) skip push and pull their posts at read time.',
        why: 'Pushing one celebrity post to tens of millions of feeds creates a huge write spike and delays everyone\'s feed.',
        kw: ['hybrid', 'celebrity', 'fan-out on write', 'fan-out on read', 'threshold'],
      },
      {
        text: 'Skip fan-out to inactive users; rebuild their feed by pull when they return.',
        why: 'Most fan-out writes would otherwise go to feeds nobody reads.',
        kw: ['inactive users', 'rebuild', 'skip', 'lazy'],
      },
      {
        text: 'Ranking: gather a few hundred candidates, score them with features (recency, affinity, engagement), and cache the ranked page briefly.',
        why: 'Ranking every post ever is too slow; candidate generation then scoring is the standard two-stage design.',
        kw: ['ranking', 'candidates', 'score', 'relevance', 'ml'],
      },
      {
        text: 'Cursor pagination over (score, post_id) avoids duplicates and gaps when new posts arrive between pages.',
        why: 'Offset-based pages shift when items are inserted at the top.',
        kw: ['cursor', 'duplicates', 'stable pagination', 'offset'],
      },
    ],
    tradeoffs: [
      {
        text: 'Fan-out on write makes reads fast but costs writes and storage; fan-out on read is cheap to write but slow and costly per feed load.',
        why: 'This is the central trade-off of the problem; the hybrid answer only makes sense after stating both.',
        kw: ['fan-out on write', 'fan-out on read', 'push', 'pull'],
      },
      {
        text: 'Ranked feeds raise engagement but are harder to paginate and explain; chronological feeds are simple and predictable.',
        why: 'The choice changes caching, pagination and how stale a cached page can be.',
        kw: ['ranked', 'chronological', 'relevance'],
      },
      {
        text: 'Feeds are eventually consistent: a new post may take a few seconds to appear, accepted in exchange for availability and speed.',
        why: 'Demanding read-after-write for followers forces synchronous fan-out, which does not scale.',
        kw: ['eventual consistency', 'delay', 'seconds'],
      },
    ],
    failures: [
      {
        text: 'Fan-out backlog: monitor queue lag, autoscale workers, and let readers fall back to pull for the newest posts.',
        why: 'A growing backlog means feeds are minutes stale without any error being raised.',
        kw: ['backlog', 'lag', 'autoscale', 'queue'],
      },
      {
        text: 'Feed cache loss: rebuild a user\'s feed on miss by pulling recent posts from followed accounts, and warm caches gradually.',
        why: 'If a cache shard dies and you cannot rebuild, those users see empty feeds.',
        kw: ['cache miss', 'rebuild', 'cache loss', 'warm'],
      },
      {
        text: 'Deleted or hidden posts still sit in feed caches; filter them at hydration time instead of trying to purge every feed.',
        why: 'Purging a post from millions of feeds is slow; checking at read time is immediate.',
        kw: ['delete', 'hydration', 'filter', 'tombstone'],
      },
      {
        text: 'A viral post becomes a hot key in the post cache; replicate hot posts or keep a small local cache in feed servers.',
        why: 'One hot key can overload a single cache node and slow every feed that includes it.',
        kw: ['hot key', 'viral', 'replicate', 'local cache'],
      },
    ],
  },
  diagram: {
    type: 'layers',
    title: 'News feed (hybrid fan-out)',
    layers: [
      { name: 'Client', items: ['Mobile / web app', 'Images and video via CDN'], tone: 'neutral' },
      { name: 'API services', items: ['Load balancer', 'Post service', 'Feed service: merge + rank', 'Media upload (presigned URL)'], tone: 'accent' },
      { name: 'Async fan-out', items: ['post_created event stream', 'Fan-out workers', 'Skip celebrities and inactive'], tone: 'warn' },
      { name: 'Storage', items: ['Feed cache: user → post IDs', 'Post store + post cache', 'Follow graph store', 'Object store for media'], tone: 'violet' },
    ],
    caption: 'Push for most authors, pull for celebrities, merge at read time.',
  },
  narration: [
    { say: 'A user publishes a post. The app first uploads any photo straight to the object store with a presigned URL, then calls the post service.', focus: ['Client', 'API services'] },
    { say: 'The post service saves the post with a time-sortable ID and emits a post_created event. Posting returns right away.', focus: ['API services', 'Storage'] },
    { say: 'Fan-out workers read the author\'s followers and push the post ID into each follower\'s feed cache. They skip celebrities and inactive users.', focus: ['Async fan-out', 'Storage'] },
    { say: 'When a follower opens the app, the feed service reads their cached IDs, merges recent posts from followed celebrities, hydrates and ranks them, and returns a page with a cursor.', focus: ['API services', 'Storage'] },
    { say: 'The app renders the page and loads images and video from the CDN, so media never passes through the API.', focus: ['Client'] },
  ],
  decisions: [
    {
      decision: 'Hybrid fan-out: push for normal accounts, pull for accounts above a follower threshold.',
      gain: 'Fast feed reads for almost everyone, without huge write spikes from celebrity posts.',
      lose: 'Two code paths and a merge step at read time.',
      wrongWhen: 'Follower counts are small and even, such as a team chat feed, where pure push is simpler.',
    },
    {
      decision: 'Store only post IDs in the feed cache and hydrate from a post cache.',
      gain: 'Small feed entries, and edits or deletes apply everywhere at once.',
      lose: 'An extra multi-get on every feed load.',
      wrongWhen: 'Posts are immutable and tiny, where storing them inline saves a round trip.',
    },
  ],
  pitfalls: [
    'Choosing pure fan-out on write and never addressing accounts with millions of followers.',
    'Using offset pagination, so users see duplicates when new posts arrive.',
    'Serving images through the API servers instead of object storage and a CDN.',
    'Skipping the numbers, so the fan-out multiplier (posts × followers) never appears.',
  ],
  followUps: {
    rapid: [
      {
        q: 'Why is a threshold around 100k followers sensible rather than 10M?',
        a: 'One post to 100k followers is 100k feed writes, about 0.4 s of the fleet\'s 230k/s average throughput, which is easy to absorb. A 10M-follower post would be about 43 s of that whole capacity from a single post, delaying everyone else\'s feeds.',
      },
      {
        q: 'How do you merge pushed feed IDs with pulled celebrity posts without slowing the read?',
        a: 'Keep a cached recent-posts list per celebrity, multi-get them in parallel, and k-way merge with the user\'s feed by time-sortable `post_id`. Cap each author at a few dozen candidates so merge cost stays bounded.',
      },
      {
        q: 'A fan-out worker crashes and the event is redelivered. Do followers see the post twice?',
        a: 'Not if the feed is a Redis sorted set with `post_id` as the member, because `ZADD` of an existing member just updates it. A plain list with `LPUSH` would duplicate, so you would need a dedup check.',
      },
      {
        q: 'A user unfollows someone. What happens to that author\'s posts already pushed into their feed?',
        a: 'Filter at read time by checking each author against the current following set during hydration, and let old entries age out of the 500-item list. Trimming every pushed entry asynchronously also works but costs extra writes.',
      },
      {
        q: 'An account crosses the 100k threshold. How do you switch it from push to pull safely?',
        a: 'Flip a flag on the author so new posts skip fan-out and readers start pulling them; already-pushed posts stay valid, so nothing needs backfilling. Add hysteresis, such as switching back only below 80k, so accounts near the line do not flap.',
      },
    ],
    scenarios: [
      {
        q: 'During a major sports final, posting triples and fan-out queue lag climbs to 5 minutes. What do you do right now?',
        a: 'Shed fan-out work: temporarily lower the celebrity threshold (for example to 10k) and skip users inactive for several days, since the read path already merges pulled posts and stays fresh. This moves cost to reads, so watch feed p99 and post-cache hit rate while lag drains, and autoscale workers on lag rather than CPU.',
      },
      {
        q: 'A feed-cache shard holding about 4M users\' feeds is lost at peak. What happens to the post store, and how do you protect it?',
        a: 'Every miss rebuilds by pulling from about 200 followed accounts; if 10% of those users open the app within a minute, that is 400k rebuilds × 200 = 80M reads, about 1.3M reads/s. Coalesce concurrent rebuilds per user, serve a short partial feed from the most-engaged authors first, and rate-limit rebuilds. Monitor post-store latency and rebuild backlog, and consider a replica per feed-cache shard so a single node loss does not trigger this.',
      },
    ],
  },
  kinds: ['lb', 'service', 'stream', 'worker', 'cache', 'nosql', 'object-store', 'cdn'],
  patterns: ['notification-fanout', 'caching', 'cdn', 'blob-storage', 'hot-keys', 'distributed-ids', 'sharding'],
  read: [
    {
      title: 'Timelines at Scale (Twitter, QCon)',
      url: 'https://www.infoq.com/presentations/Twitter-Timeline-Scalability/',
      note: 'Talk on push-based timelines in Redis and handling very large accounts.',
      free: true,
    },
    {
      title: 'TAO: Facebook\'s Distributed Data Store for the Social Graph',
      url: 'https://www.usenix.org/conference/atc13/technical-sessions/presentation/bronson',
      note: 'USENIX ATC 2013 paper on caching a read-heavy social graph.',
      free: true,
    },
    {
      title: 'Designing Data-Intensive Applications',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 1 uses home timelines to explain fan-out on write vs read.',
      free: false,
    },
  ],
};

export default d;
