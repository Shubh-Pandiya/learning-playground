import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'cdn',
  eli5: {
    analogy: 'Local corner shops stocked from one central warehouse',
    story: [
      'Imagine one giant warehouse that holds every product a company sells. If every customer in the world had to drive to that warehouse, the queues would be long and most people would spend hours on the road.',
      'So the company opens small corner shops in every town. Each shop keeps the items people nearby buy most. When you ask for something the shop has, you get it at once. When it does not, the shop orders it from a regional depot or the warehouse, keeps a copy, and the next customer gets it straight away.',
      'The shop also needs rules. Milk has a use-by date, so it is thrown out and restocked. When the company recalls a product, every shop must clear it from its shelves. Some items are only for members, so the shop checks a ticket before handing them over.',
      'A CDN (content delivery network) is that chain of corner shops for web content. The warehouse is your **origin** server. The shops are **edge servers** in many cities. They keep copies of images, videos, scripts and even API responses, so users get fast answers and your origin handles only a small share of the traffic.',
    ],
    mapping: [
      { everyday: 'The central warehouse', technical: 'The **origin**: your web servers or object storage, the source of truth for every file.' },
      {
        everyday: 'A corner shop in your town',
        technical: 'An **edge server** inside a **PoP** (point of presence), a data centre location close to users.',
      },
      {
        everyday: 'Asking the regional depot first',
        technical: 'A **tiered cache** or **origin shield**: a middle layer that edge servers ask before the origin.',
      },
      { everyday: 'The use-by date', technical: 'The **TTL** set by `Cache-Control: max-age` or `s-maxage`: how long a copy counts as fresh.' },
      {
        everyday: 'A product recall',
        technical: '**Purge / invalidation**: telling every edge to drop a cached copy now instead of waiting for it to expire.',
      },
      { everyday: 'Checking a member ticket', technical: '**Signed URLs or tokens**: the edge checks a signature and expiry before serving private content.' },
    ],
    terms: [
      { term: 'Cache hit', means: 'The edge already has a fresh copy and answers without contacting the origin.' },
      { term: 'Cache miss', means: 'The edge has no usable copy, so it fetches from the next tier or the origin.' },
      { term: 'Hit ratio', means: 'The share of requests answered from cache; offload ratio is the same idea measured in bytes.' },
      {
        term: 'Cache key',
        means: 'The value the edge uses to decide whether two requests want the same object, usually host plus path plus some query parameters.',
      },
      { term: 'TTL (time to live)', means: 'How many seconds a cached copy stays fresh before the edge must check with the origin again.' },
      {
        term: 'Revalidation',
        means: 'Asking the origin "has this changed?" with `If-None-Match` or `If-Modified-Since`, so an unchanged file costs a tiny `304` reply.',
      },
      { term: 'Anycast', means: 'Many servers in many places announce the same IP address, and the internet routes each user to a nearby one.' },
      { term: 'Edge function', means: 'Small code that runs on the CDN’s edge servers to change requests or responses close to the user.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One request: first a miss through the tiers, then a hit',
      alt: 'A browser resolves the CDN hostname and connects to a nearby edge. The edge builds a cache key and looks it up. On a miss it asks the shield, which asks the origin. The response flows back and is stored at the shield and the edge. The next request for the same key is a hit served directly from the edge.',
      art: `
 Browser       Edge PoP           Shield          Origin
   | DNS/anycast -> nearest PoP
   |--GET /img/a.jpg-->|
   |       1 end TLS, build cache key
   |       2 lookup: MISS
   |                   |--GET---->| 3 MISS
   |                   |          |--GET----->|
   |                   |          |<--200, max-age=86400
   |                   |<--200----| 4 store copy
   |<--200 (MISS)------| 5 store copy, start TTL
   |
   |--GET /img/a.jpg-->| 6 lookup: HIT, fresh
   |<--200 (HIT)-------|   no origin traffic
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'Each edge server keeps a **hash table from cache key to object metadata** (size, freshness time, `ETag`, `Vary` values) plus an eviction structure such as LRU or a segmented LRU. Inside a PoP the key is often hashed again to pick which server holds the object, so the PoP behaves like one big cache instead of many small duplicated ones.',
      },
      {
        layer: 'Memory',
        detail:
          'Hot small objects (scripts, thumbnails, API responses) live in RAM; most bytes live on SSD. RAM is far smaller than the catalogue, so the hit ratio depends on how skewed popularity is. A few percent of objects often take most requests, which is why a cache much smaller than the catalogue still works.',
      },
      {
        layer: 'Disk',
        detail:
          'Large files (video segments, downloads, game patches) are stored on SSD or HDD in chunks. Many CDNs cache **byte ranges** separately, so a user who seeks into a two-hour film does not force the edge to download the whole file first.',
      },
      {
        layer: 'Network',
        detail:
          'The win comes from distance: a round trip to a PoP in the same city can be a few milliseconds versus 100 ms or more across an ocean (approximate). TCP and TLS handshakes end at the edge, and the edge keeps warm, long-lived connections to the shield and origin, which also speeds up responses that cannot be cached.',
      },
      {
        layer: 'Protocol',
        detail:
          'HTTP caching rules (RFC 9111) drive behaviour: `Cache-Control` (`max-age`, `s-maxage`, `private`, `no-store`), `Vary`, `ETag` and `Age`. RFC 5861 adds `stale-while-revalidate` and `stale-if-error`. CDNs add their own headers such as `Surrogate-Control` or `Surrogate-Key` and their own cache status headers.',
      },
      {
        layer: 'Control plane',
        detail:
          'Configuration (routing rules, cache rules, certificates, edge code) and purge requests are pushed from a central control plane to every PoP. This plane decides how fast a purge or a rule change reaches the whole network, and a bad push can affect every PoP at once.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Getting users to a nearby edge (request routing)',
      intro:
        'Before anything is cached, the CDN must send each user to a good PoP. There are two basic tools, **anycast IPs** and **DNS answers that differ by location**, and large customers often add a layer on top that splits traffic across several CDNs.',
      strategies: [
        {
          name: 'Anycast routing',
          plain: 'Every PoP announces the same IP address, and internet routing carries each user to a nearby PoP.',
          how: [
            'The CDN announces one IP prefix with BGP from every PoP.',
            'Each user’s ISP picks the shortest BGP path, which is usually a nearby PoP.',
            'If a PoP stops announcing (failure or maintenance), routers converge on the next nearest one.',
            'Connection-level state stays in the PoP that received the first packet.',
          ],
          diagram: {
            title: 'Same IP, nearest PoP',
            alt: 'Users in London, New York and Tokyo all connect to the same IP address 203.0.113.10. BGP routing sends each to the PoP in their own region.',
            art: `
  user London  --> 203.0.113.10 --> [PoP LHR]
  user NYC     --> 203.0.113.10 --> [PoP JFK]
  user Tokyo   --> 203.0.113.10 --> [PoP NRT]
        every PoP announces 203.0.113.0/24 via BGP
  PoP JFK down -> routes withdrawn -> NYC lands at IAD
`,
          },
          pros: [
            'Failover is automatic and does not wait for DNS caches to expire.',
            'Spreads DDoS traffic across all PoPs instead of one place.',
            'Simple for customers: one IP or hostname everywhere.',
          ],
          cons: [
            'BGP picks the shortest network path, not the least loaded or lowest latency PoP.',
            'Route changes mid-connection can break long TCP sessions (rare but real).',
            'Needs your own IP space and peering relationships, so it is mainly for CDN operators.',
          ],
          useCases: ['Global CDNs and DNS resolvers that want fast failover and DDoS absorption.', 'Short HTTP requests where a rare reroute is harmless.'],
          avoidWhen: 'Avoid relying on it alone when you need fine control over which PoP serves which user, for example for load or cost reasons.',
        },
        {
          name: 'DNS-based request routing (GeoDNS mapping)',
          plain: 'The CDN’s DNS server gives each user a different IP address, chosen for their location and the current load.',
          how: [
            'Your hostname is a `CNAME` to the CDN, such as `www.example.com -> example.cdn.net`.',
            'The CDN’s authoritative DNS sees the resolver’s IP (or the client subnet via EDNS Client Subnet).',
            'A mapping system picks a PoP using location, PoP health, load and network measurements.',
            'It returns that PoP’s IP with a short TTL (seconds to a minute) so it can change its mind quickly.',
          ],
          diagram: {
            title: 'Different answers by location',
            alt: 'A resolver in Paris asks for the CDN hostname and gets the IP of the Paris PoP. A resolver in Sydney asks the same name and gets the Sydney PoP. The mapping system uses health and load data to choose.',
            art: `
  resolver in Paris  --where is img.cdn.net?--> [CDN DNS]
            <-- 198.51.100.7 (PoP CDG), TTL 30
  resolver in Sydney --where is img.cdn.net?--> [CDN DNS]
            <-- 198.51.100.9 (PoP SYD), TTL 30
                      ^
         [mapping: geo + load + health + RTT probes]
`,
          },
          pros: [
            'Fine-grained control: steer by load, cost, health or customer contract.',
            'Can drain a PoP gradually by changing answers.',
            'Works with ordinary unicast IPs at each PoP.',
          ],
          cons: [
            'The DNS server sees the resolver, not the user; public resolvers far from the user cause poor choices unless ECS is used.',
            'Changes only take effect when cached DNS answers expire, and some clients ignore short TTLs.',
            'More moving parts: measurement, mapping and DNS must all stay healthy.',
          ],
          useCases: [
            'Large CDNs with many PoPs inside ISPs where load-aware steering matters.',
            'Video delivery where a PoP must be drained before it fills up.',
          ],
          avoidWhen: 'Avoid it when you need instant failover for clients that cache DNS for a long time.',
        },
        {
          name: 'Multi-CDN steering',
          plain: 'Use two or more CDN providers and decide per user or per region which one serves the request.',
          how: [
            'Configure the same origin, cache rules and certificates on each CDN.',
            'Put a traffic steering layer in front: weighted DNS, a managed steering service, or client-side choice in the player.',
            'Feed it real-user measurements (latency, errors, throughput) and provider health.',
            'Shift traffic away from a provider that degrades, and keep each provider warm with a baseline share.',
          ],
          diagram: {
            title: 'Steering between providers',
            alt: 'A steering DNS sends 60 percent of users to CDN A and 40 percent to CDN B, based on real-user measurements. Both CDNs pull from the same origin shield.',
            art: `
            [steering DNS / player logic]
              60% |               | 40%
                  v               v
            [ CDN A ]         [ CDN B ]
                  \\               /
                   [ origin shield ]--> [origin]
     RUM: latency, errors, rebuffering per CDN + region
`,
          },
          pros: ['Survives a full outage of one provider.', 'Can pick the best-performing provider per country.', 'Gives negotiating power on price.'],
          cons: [
            'Every feature (cache rules, edge code, WAF, purges, signed URLs) must be kept in sync across providers.',
            'Each provider has its own cache, so the hit ratio and origin load get worse.',
            'More cost and operational work; only worth it at large scale.',
          ],
          useCases: ['Large video and gaming platforms where an hour of CDN outage is very expensive.', 'Regions where one provider performs poorly.'],
          avoidWhen: 'Avoid it while one provider meets your needs and you lack the team to keep configs identical.',
        },
      ],
    },
    {
      name: 'How content reaches the edge (fill models)',
      intro:
        'Content gets into edge caches in one of two ways: the edge **pulls** it from the origin on the first request, or you **push** it in advance. Push can be done by uploading to the CDN’s storage or by warming caches before demand arrives.',
      strategies: [
        {
          name: 'Pull CDN (origin pull)',
          plain: 'The edge fetches a file from your origin the first time someone asks for it, then keeps a copy.',
          how: [
            'Point the CDN at your origin hostname and route your public hostname to the CDN.',
            'On a miss, the edge fetches from the origin (or shield) and stores the response.',
            'The origin controls freshness with `Cache-Control` headers.',
            'Unpopular files expire or get evicted; popular ones stay hot.',
          ],
          diagram: {
            title: 'First request fills the cache',
            alt: 'The first user’s request misses at the edge, which fetches from origin and stores the file. The second and third users get hits.',
            art: `
  user1 --GET a.js--> [edge] MISS --GET--> [origin]
                      [edge] <--200, max-age=3600--
  user1 <--200--------[edge] stores a.js
  user2 --GET a.js--> [edge] HIT  (no origin call)
  user3 --GET a.js--> [edge] HIT
`,
          },
          pros: [
            'Almost no setup: the CDN caches whatever users ask for.',
            'Only popular content uses edge storage.',
            'The origin stays the single source of truth.',
          ],
          cons: [
            'The first user per PoP (and after each expiry) pays the origin round trip.',
            'A new release or a cold PoP can send a burst of misses to the origin.',
            'The origin must always be reachable and sized for the miss traffic.',
          ],
          useCases: [
            'Websites, images, scripts and API responses with headers set by the app.',
            'Long-tail catalogues where you cannot predict what will be asked for.',
          ],
          avoidWhen: 'Avoid relying on pull alone for a huge, predictable launch where the first wave of misses would overload the origin.',
        },
        {
          name: 'Push CDN (upload to CDN storage)',
          plain: 'You upload files to the CDN’s own storage ahead of time, and edges serve them from there instead of from your servers.',
          how: [
            'Your build or publishing job uploads files to the CDN storage (or an object store the CDN fronts).',
            'Edges treat that storage as the origin, so your web servers are not involved.',
            'You manage versions and deletions yourself, usually with versioned file names.',
            'Edges still cache hot files close to users.',
          ],
          diagram: {
            title: 'Publish first, serve later',
            alt: 'A build job uploads files to CDN storage. Edge servers in several PoPs read from that storage on a miss. User requests are served from edges; the application servers are not on the path.',
            art: `
  [build job] --upload v42/*.js--> [CDN storage]
                                     ^    ^    ^
                       miss fill    |    |    |
                               [edge A] [edge B] [edge C]
                                  ^        ^        ^
                                users    users    users
       app servers are not on the request path
`,
          },
          pros: [
            'Your servers carry no read traffic for static files.',
            'Files are available the moment the upload finishes.',
            'Good fit for large files that rarely change.',
          ],
          cons: [
            'You must upload and delete content yourself; storage costs grow with the catalogue.',
            'Harder for dynamic or user-specific content.',
            'Changes need a publish step instead of just changing the origin.',
          ],
          useCases: ['Software downloads, game patches and installers.', 'Static sites and front-end bundles uploaded by CI.'],
          avoidWhen: 'Avoid it for content generated per request or changed many times a minute.',
        },
        {
          name: 'Pre-positioning (prefetch before demand)',
          plain: 'Copy the files you expect to be popular into edge caches before users ask for them.',
          how: [
            'Predict demand: tomorrow’s release, a scheduled launch, the top titles per region.',
            'During quiet hours, send warm-up requests or use the provider’s prefetch feature to load each PoP or tier.',
            'Check that the objects are present (cache status headers) before the launch.',
            'Let normal eviction handle what turned out to be unpopular.',
          ],
          diagram: {
            title: 'Warm caches during quiet hours',
            alt: 'A timeline shows a warm-up job loading the new episode into PoPs at 03:00, when traffic is low. At the 09:00 launch, the first viewers get hits instead of misses.',
            art: `
  traffic  ___________/^^^^^^^^^^^^\\_____
  03:00  warm-up job: GET ep9 segments -> every PoP
  08:55  check: X-Cache: HIT in each region
  09:00  launch: first viewers already hit the edge
         origin sees almost no launch spike
`,
          },
          pros: [
            'Removes the cold-start miss wave at launch time.',
            'Moves fill traffic to cheap, quiet hours.',
            'Protects an origin that could not handle every PoP missing at once.',
          ],
          cons: [
            'Wastes storage and bandwidth on content that turns out unpopular.',
            'Needs a forecast; wrong guesses still cause misses.',
            'Eviction can remove warmed objects before launch if the cache is small.',
          ],
          useCases: ['Video catalogues with scheduled releases.', 'Big product launches and game updates with a known start time.'],
          avoidWhen: 'Avoid it for long-tail content where you cannot predict what will be requested.',
        },
      ],
    },
    {
      name: 'Cache hierarchy and origin protection',
      intro:
        'With many PoPs, each PoP missing on its own multiplies origin load. These strategies put **layers and rules between edges and the origin** so most misses are answered inside the CDN and each object is fetched from the origin as few times as possible.',
      strategies: [
        {
          name: 'Tiered cache / origin shield',
          plain: 'Edges ask a middle cache layer first, and only that layer talks to the origin.',
          how: [
            'Pick one or a few upper-tier PoPs, ideally close to your origin.',
            'Edge PoPs send their misses to the upper tier instead of the origin.',
            'The upper tier caches the response and serves the next PoP that misses.',
            'The origin sees roughly one fetch per object per upper tier instead of one per edge PoP.',
          ],
          diagram: {
            title: 'Many edges, one shield',
            alt: 'Five edge PoPs miss on the same object. Instead of five origin fetches, they all ask the shield. The shield fetches once from the origin and serves the other four from its cache.',
            art: `
  [edge A] [edge B] [edge C] [edge D] [edge E]
      \\       \\       |       /       /
       '-------'------+------'-------'
                      v
                [ shield PoP ]  1 MISS, 4 HIT
                      |
                      v  1 fetch
                  [ origin ]
`,
          },
          pros: [
            'Cuts origin requests and egress a lot (the lab shows about 2x with one shield).',
            'Higher overall hit ratio for long-tail content.',
            'Concentrates fills so request collapsing works better.',
          ],
          cons: [
            'An extra hop on misses (edge to shield to origin).',
            'The shield is a hot spot; if it is overloaded or down, all misses suffer.',
            'Extra cost on some providers.',
          ],
          useCases: ['Any origin that is expensive or small compared with global traffic.', 'Video, images and large catalogues with a long tail.'],
          avoidWhen: 'Avoid it when nearly all content is uncacheable, because every request then pays the extra hop for nothing.',
        },
        {
          name: 'Request collapsing (coalescing)',
          plain: 'When many users ask for the same missing file at once, the edge sends one request to the origin and makes the others wait for it.',
          how: [
            'The first miss for a cache key takes a lock and goes upstream.',
            'Later requests for the same key wait for that response instead of going upstream too.',
            'When the response arrives, it is stored and returned to everyone waiting.',
            'A lock timeout lets waiters go upstream if the first fetch hangs.',
          ],
          diagram: {
            title: 'One fetch, many waiters',
            alt: 'Four users request the same expired object within 200 milliseconds. Only the first request goes to the origin; the other three wait. When the response returns, all four get it.',
            art: `
  t=0ms   user1 MISS -> takes lock -> GET origin
  t=40ms  user2 MISS -> waits on lock
  t=90ms  user3 MISS -> waits on lock
  t=150ms user4 MISS -> waits on lock
  t=200ms origin 200 -> store -> answer users 1..4
          origin saw 1 request, not 4
`,
          },
          pros: [
            'Prevents a hot object’s expiry from turning into hundreds of identical origin requests.',
            'Cheap to turn on (for example `proxy_cache_lock` in NGINX).',
            'Works well together with a shield.',
          ],
          cons: [
            'Waiters inherit the first request’s latency.',
            'Must not be applied to private or uncacheable responses, or one user’s answer may be reused for another.',
            'A slow or hung first fetch blocks everyone until the lock timeout.',
          ],
          useCases: ['Hot pages and live video manifests that expire every few seconds.', 'Any object that thousands of users request at the same moment.'],
          avoidWhen: 'Avoid it for responses that differ per user, unless the cache key includes the user.',
        },
        {
          name: 'Cache key normalisation',
          plain: 'Make requests that want the same content share one cache entry, by cleaning up the parts of the URL and headers used as the key.',
          how: [
            'List which query parameters change the content (`lang`, `w`) and drop the rest (`utm_source`, random `r`).',
            'Sort the remaining parameters and lower-case the host.',
            'Collapse noisy headers before using them in the key, for example map `Accept-Encoding` to `br`, `gzip` or none.',
            'Use `Vary` only on headers that truly change the response.',
          ],
          diagram: {
            title: 'Many URLs, one key',
            alt: 'Four URLs differ only by tracking parameters and parameter order. After normalisation they all map to one cache key with lang equal to en.',
            art: `
  /home?utm_source=mail&lang=en  --.
  /home?lang=en&utm_campaign=x   ---+-> key: /home?lang=en
  /home?lang=en&r=81723          ---+     1 entry, hits
  /HOME?lang=en (host EXAMPLE)   --'
  /home?lang=fr                  ----> key: /home?lang=fr
`,
          },
          pros: [
            'Raises hit ratio without changing the application.',
            'Blocks attackers from bypassing the cache with random query strings.',
            'Fewer copies per object means more objects fit in the cache.',
          ],
          cons: [
            'Dropping a parameter that does change the content serves the wrong response.',
            'Rules must be kept in sync with the application as it adds parameters.',
            'Normalisation rules differ between CDN providers.',
          ],
          useCases: ['Marketing pages full of tracking parameters.', 'Image URLs with resize parameters where only some matter.'],
          avoidWhen: 'Avoid aggressive rules when you do not know which parameters the application reads.',
        },
        {
          name: 'Range (slice) caching for large files',
          plain: 'Cache big files in fixed-size pieces, so a user who asks for part of a file does not force the edge to fetch the whole thing.',
          how: [
            'The edge splits a large object into slices, for example 1 MB or 10 MB each.',
            'A `Range` request maps to the slices it covers.',
            'Each slice is fetched and cached separately from the origin with its own range request.',
            'Later users who seek to the same part get hits on those slices.',
          ],
          diagram: {
            title: 'Only the needed slices',
            alt: 'A two gigabyte video file is cached as slices. A user who seeks to minute 40 causes only slices 17 and 18 to be fetched from origin; the rest of the file is not downloaded.',
            art: `
  video.mp4 (2 GB) = slices of 10 MB
  [s0][s1][s2] ... [s17][s18] ... [s199]
   hit hit  -        MISS  MISS       -
  user seeks to 40:00 -> Range bytes=170M-189M
  edge fetches s17, s18 only (20 MB, not 2 GB)
`,
          },
          pros: [
            'Fast first byte on large files and seeks.',
            'Origin egress matches what users actually watch or download.',
            'Big files do not push many small files out of the cache at once.',
          ],
          cons: [
            'More objects and metadata per file.',
            'The origin must support range requests correctly and give stable `ETag` values.',
            'If the file changes mid-way, slices from two versions can mix unless versioned.',
          ],
          useCases: ['Progressive video downloads, large installers and disk images.', 'Any file where users often read only part of it.'],
          avoidWhen: 'Avoid it for small files, where whole-object caching is simpler and just as effective.',
        },
      ],
    },
    {
      name: 'Freshness and invalidation',
      intro:
        'Every cached copy can go out of date. These strategies decide **how long a copy is trusted**, how changes reach users, and what to serve when the origin is slow or down. Most real setups combine long TTLs with versioned URLs for assets, shorter TTLs plus purge for pages, and stale serving for resilience.',
      strategies: [
        {
          name: 'TTL with Cache-Control and s-maxage',
          plain: 'The origin tells caches how long each response stays fresh, with separate times for browsers and for the CDN.',
          how: [
            '`Cache-Control: max-age=60` sets freshness for every cache, including browsers.',
            '`s-maxage=600` overrides it for shared caches such as the CDN only.',
            '`private` or `no-store` keeps personal responses out of shared caches.',
            'After expiry the edge revalidates with `If-None-Match`; an unchanged object costs a `304` with no body.',
          ],
          diagram: {
            title: 'Different TTLs for browser and CDN',
            alt: 'The origin returns max-age 60 and s-maxage 600. The CDN keeps the copy fresh for ten minutes while browsers keep it for one minute. After ten minutes the CDN revalidates and gets a 304 Not Modified.',
            art: `
  origin: Cache-Control: max-age=60, s-maxage=600
                     ETag: "v7"
  browser cache  fresh 0..60 s  -> then asks the CDN
  CDN cache      fresh 0..600 s -> then revalidates:
     CDN --If-None-Match: "v7"--> origin
     CDN <--304 Not Modified----- origin (no body)
`,
          },
          pros: [
            'Standard HTTP: works with every CDN and browser.',
            'Long CDN TTLs give high hit ratios; short browser TTLs let you purge the CDN and have users see the change soon.',
            'Revalidation makes expiry cheap when content has not changed.',
          ],
          cons: [
            'Picking TTLs is a guess between freshness and hit ratio.',
            'A mistake (`public` on a personal page) leaks data to other users.',
            'Browsers and proxies you do not control may keep copies until their TTL ends.',
          ],
          useCases: ['HTML pages, API responses and feeds with known change rates.', 'Any content where some staleness is acceptable.'],
          avoidWhen: 'Avoid long TTLs on content that must change instantly unless you also have a reliable purge.',
        },
        {
          name: 'Versioned (fingerprinted) URLs',
          plain: 'Put a version or content hash in the file name, so a new release uses new URLs and old copies never need to be removed.',
          how: [
            'The build names files by content hash: `app.3f9c1e.js`.',
            'Serve them with a very long TTL, for example `max-age=31536000, immutable`.',
            'The HTML (short TTL) refers to the new names after each deploy.',
            'Old files simply stop being requested and fall out of caches.',
          ],
          diagram: {
            title: 'New release, new names',
            alt: 'Release 41 HTML points to app.a1b2.js. Release 42 HTML points to app.3f9c.js. Both files are cached for a year; switching versions only requires the short-lived HTML to change.',
            art: `
  index.html (max-age=60)
    v41 -> <script src=/app.a1b2.js>  cached 1 year
    v42 -> <script src=/app.3f9c.js>  cached 1 year
  deploy v42: only index.html changes
  rollback: point index.html back to app.a1b2.js
`,
          },
          pros: [
            'No purge needed for assets; every user gets a consistent set of files.',
            'Highest possible hit ratio for static assets.',
            'Rollback is just pointing the HTML at the old names.',
          ],
          cons: [
            'Needs a build step that rewrites references.',
            'Does not work for URLs others link to directly, such as `/logo.png` or article pages.',
            'The HTML that references the files still needs a short TTL or a purge.',
          ],
          useCases: ['JavaScript, CSS, fonts and images built by a front-end pipeline.', 'Mobile app assets downloaded by version.'],
          avoidWhen: 'Avoid it for public, stable URLs such as article pages, where the URL itself must not change.',
        },
        {
          name: 'Purge / invalidation (by URL, by tag, or everything)',
          plain: 'Tell the CDN to drop cached copies now, either for exact URLs, for every object tagged with a label, or for the whole site.',
          how: [
            'By URL: send the exact paths that changed.',
            'By tag (surrogate key / cache tag): the origin labels responses, such as `product-42`; one purge drops every object with that label.',
            '**Soft purge** marks objects stale instead of deleting them, so they can still be served while the edge refetches.',
            'Purge-all is the emergency button; it sends a burst of misses to the origin.',
          ],
          diagram: {
            title: 'One tag purge, many objects',
            alt: 'The product 42 page, its JSON API response and its image all carry the tag product-42. A single purge of that tag sends a message through the control plane to every PoP, which drops all three objects.',
            art: `
  objects tagged "product-42":
    /p/42  /api/p/42.json  /img/42.jpg
  price changes -> app: PURGE tag=product-42
            [control plane] --fan out--> every PoP
  PoP A: drop 3 objects   PoP B: drop 3 objects
  next request per PoP -> MISS -> fresh copy
`,
          },
          pros: [
            'Lets you use long TTLs and still change content quickly.',
            'Tag purge matches how apps think ("product 42 changed") rather than listing every URL.',
            'Soft purge reduces origin load after the purge.',
          ],
          cons: [
            'Purge takes time to reach every PoP and is not atomic across the world.',
            'Providers limit purge rates or charge per path (CloudFront includes 1,000 free invalidation paths per month).',
            'Purge-all or a wide tag purge can stampede the origin.',
          ],
          useCases: ['News articles edited after publishing.', 'E-commerce product pages when price or stock changes.'],
          avoidWhen: 'Avoid using purge for every deploy of static assets; versioned URLs are simpler and cheaper.',
        },
        {
          name: 'Stale-while-revalidate',
          plain: 'When a copy has just expired, serve it anyway and refresh it in the background, so no user waits for the origin.',
          how: [
            'The origin sends `Cache-Control: max-age=60, stale-while-revalidate=30` (RFC 5861).',
            'For 60 s the copy is fresh and served normally.',
            'Between 60 and 90 s it is stale but still served at once, while the cache fetches a new copy in the background.',
            'After 90 s with no refresh, the cache must wait for the origin as usual.',
          ],
          diagram: {
            title: 'Serve stale, refresh behind the scenes',
            alt: 'A timeline: from 0 to 60 seconds the object is fresh. At 65 seconds a request is served the stale copy at once while a background fetch updates the cache. After that the new copy is fresh again.',
            art: `
  age 0s ------- 60s ----------- 90s ------->
      | fresh    | stale but OK  | must wait
  t=65s user GET -> 200 stale copy (5 ms)
               \\--> background GET origin -> 200
  t=66s user GET -> 200 new copy, fresh again
`,
          },
          pros: [
            'Removes the latency spike at each expiry (the lab: 10 slow responses become 1).',
            'Pairs well with collapsing: only one background fetch per object.',
            'Standard header, supported by many CDNs and browsers.',
          ],
          cons: [
            'Users may see content up to `max-age + stale-while-revalidate` old.',
            'Background refreshes still load the origin.',
            'Support and exact behaviour vary between CDNs.',
          ],
          useCases: ['Home pages, product listings, feeds and API reads where a few seconds of staleness is fine.', 'Popular objects with short TTLs.'],
          avoidWhen: 'Avoid it for data where any stale read is wrong, such as stock levels at checkout.',
        },
        {
          name: 'Stale-if-error (serve stale on origin failure)',
          plain: 'If the origin is down or returns errors, keep serving the last good copy for a while instead of showing an error page.',
          how: [
            'The origin sends `stale-if-error=300` (RFC 5861), or the CDN is configured to serve stale on errors.',
            'On a 5xx, timeout or connection failure, the edge returns the expired copy if it is within the window.',
            'It keeps trying the origin in the background and switches back once the origin recovers.',
            'Alert on stale-serving rates so the outage is not hidden.',
          ],
          diagram: {
            title: 'Origin down, users still served',
            alt: 'The origin returns 503 errors for two minutes. The edge keeps serving the last good copy, which grows older, and users see no errors. When the origin recovers, the edge fetches a fresh copy.',
            art: `
  origin   OK  OK | 503 503 503 503 | OK
  edge     hit hit| stale stale ... | MISS -> fresh
  users    200 200| 200 200 200 200 | 200
              copy age grows to ~2 min
  alert: stale_served_rate > 0 -> page the owner
`,
          },
          pros: [
            'Turns many origin outages into "slightly old content" instead of errors (the lab: 80 errors become 0).',
            'Cheap: no extra servers.',
            'Buys time to fix the origin.',
          ],
          cons: [
            'Only works for objects already in cache; cold objects still fail.',
            'Can hide an outage from monitoring that only watches user-facing errors.',
            'Serving old data may be wrong for some content.',
          ],
          useCases: ['Content sites, documentation, catalogues and public API reads.', 'Any origin with occasional deploy or dependency failures.'],
          avoidWhen: 'Avoid it for responses whose old value could cause harm, such as security revocation lists.',
        },
      ],
    },
    {
      name: 'Edge security and compute',
      intro:
        'Modern CDNs do more than cache. They check who may see content, run code next to users and filter attacks before they reach the origin. Doing this at the edge keeps the origin small and keeps most work close to users.',
      strategies: [
        {
          name: 'Signed URLs and signed tokens',
          plain: 'Give each user a link with an expiry time and a signature, so the edge can serve private content without asking your servers.',
          how: [
            'Your app decides the user may see a file and builds a URL with an expiry and an HMAC or RSA signature over the path and expiry.',
            'The edge recomputes or verifies the signature with a shared or public key and checks the expiry.',
            'Valid requests are served from cache; the token is left out of the cache key so everyone shares one copy.',
            'Signed cookies cover many files at once, such as all segments of a video.',
          ],
          diagram: {
            title: 'Check the signature at the edge',
            alt: 'The app gives the user a URL with an expiry and signature. The edge checks the signature and expiry and serves the cached file. A tampered or expired URL gets 403.',
            art: `
  app -> user: /v/ep1.mp4?exp=1700000300&sig=9f2c...
  user --GET signed URL--> [edge]
     sig == HMAC(key, "/v/ep1.mp4|1700000300") ?
     exp > now ?
       yes -> 200 from cache (key = /v/ep1.mp4)
       no  -> 403, origin never contacted
`,
          },
          pros: [
            'Private content stays cacheable at the edge.',
            'Your app only signs URLs; it does not serve the bytes.',
            'Short expiry limits how long a shared link works.',
          ],
          cons: [
            'A valid link can be shared until it expires unless it is bound to an IP or session.',
            'Key rotation needs care: edges must accept old and new keys for a while.',
            'Each provider uses its own signing format.',
          ],
          useCases: ['Paid video and downloads.', 'User-uploaded files in private buckets served through the CDN.'],
          avoidWhen:
            'Avoid it for content that must be revoked the instant access changes; use short-lived tokens or an edge check against your auth service instead.',
        },
        {
          name: 'Edge compute (edge functions)',
          plain: 'Run small pieces of your code on the CDN’s servers to change requests and responses close to the user.',
          how: [
            'Write a function (JavaScript, WebAssembly or a config language) that runs on each request at the edge.',
            'Typical jobs: redirects, A/B bucketing, header changes, auth checks, image resizing, cache key rules.',
            'The function can answer directly, rewrite the request before the cache lookup, or change the response.',
            'Keep state in the provider’s edge storage or call your origin for anything heavier.',
          ],
          diagram: {
            title: 'Code before and after the cache',
            alt: 'A request enters the edge, runs a request function that sets a country header and an A/B bucket, then the cache lookup happens. On the way out a response function adds security headers.',
            art: `
  user --> [edge]
            1 request fn: geo redirect, A/B bucket,
                          normalise cache key
            2 cache lookup --miss--> origin
            3 response fn: add security headers,
                          strip internal headers
  user <-- [edge] in a few ms, close to the user
`,
          },
          pros: [
            'Personalisation and routing without a round trip to the origin.',
            'Lets you fix cache keys and headers without changing the app.',
            'Scales with the CDN, no servers to run.',
          ],
          cons: [
            'Strict CPU time, memory and API limits per request.',
            'Logic is spread between origin and edge, which makes debugging harder.',
            'Lock-in: each provider has its own runtime and APIs.',
          ],
          useCases: ['Geo redirects, A/B tests and feature flags at the edge.', 'Auth checks for signed or JWT-protected content; image transforms.'],
          avoidWhen: 'Avoid it for heavy business logic that needs your database on every request.',
        },
        {
          name: 'Edge WAF and DDoS absorption',
          plain: 'Filter attacks at the CDN’s many PoPs, so bad traffic is dropped far away from your origin.',
          how: [
            'All traffic enters through the CDN; the origin accepts connections only from the CDN.',
            'Network-level floods are absorbed across many PoPs (anycast helps spread them).',
            'A WAF checks HTTP requests against rules (SQL injection, bad bots, known exploits).',
            'Rate limits and challenges slow down abusive clients per IP, path or fingerprint.',
          ],
          diagram: {
            title: 'Drop bad traffic at the edge',
            alt: 'A flood of attack traffic arrives at many PoPs, where WAF rules and rate limits drop most of it. Only clean requests continue to the origin, which only accepts connections from the CDN.',
            art: `
  attack flood ==> [PoP 1][PoP 2][PoP 3] ...
                   WAF rules, rate limits, bot checks
                   99% dropped here
                          |
                   clean requests only
                          v
  [origin] firewall: allow CDN ranges only
`,
          },
          pros: [
            'The CDN’s total capacity is far larger than your origin’s.',
            'One place to apply security rules for every app.',
            'Cached content keeps being served even under attack.',
          ],
          cons: [
            'False positives block real users; rules need tuning.',
            'Heavy regex rules cost CPU on every request at the edge.',
            'Useless if attackers can reach the origin directly.',
          ],
          useCases: ['Public websites and APIs that attract bots and floods.', 'Login and checkout endpoints that need bot protection.'],
          avoidWhen: 'Avoid relying on it while your origin is still reachable from the internet without going through the CDN.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Cache-busting flood hits the origin',
      plain:
        'Attackers (or a buggy client) add a random query string to every request, such as `/home?r=81723`. If the cache key includes the whole query string, every request is a miss and goes to the origin.',
      symptom: 'Edge hit ratio drops sharply for one path while request volume rises; origin CPU and egress spike although the CDN is "up".',
      detect: 'Alert on hit ratio per path and on the number of distinct cache keys per path; look for many unique query values in edge logs.',
      prevent:
        'Normalise cache keys with an allow-list of query parameters, rate limit by client at the edge, and keep the origin reachable only through the CDN.',
      fix: 'Add a rule that ignores unknown query parameters for the attacked path, apply a WAF or rate limit rule for the pattern, then review other paths.',
      diagram: {
        title: 'Every request a new key',
        alt: 'Ten thousand requests carry random r values, so each one has a new cache key and misses. After normalising to the allowed lang parameter, only two keys exist.',
        art: `
  /home?r=11&lang=en  key=/home?r=11&lang=en  MISS
  /home?r=12&lang=en  key=/home?r=12&lang=en  MISS
  ...                 10,000 keys -> 10,000 origin GETs
  normalised key = /home?lang=en | /home?lang=fr
                      2 keys -> 2 origin GETs
`,
      },
    },
    {
      name: 'Error responses cached at the edge',
      plain:
        'The origin briefly returns a `500`, `503` or a wrong `404`, and the CDN caches that error under its default rules. Users keep getting the error after the origin has recovered.',
      symptom: 'An outage lasts longer than the origin problem; some regions or URLs still fail while the origin returns 200 to direct requests.',
      detect: 'Compare edge error rate with origin error rate per path; cache status headers showing `HIT` on 5xx or 404 responses.',
      prevent:
        'Set short or zero TTLs for errors explicitly, add `Cache-Control: no-store` on error pages from the origin, and use stale-if-error to serve the last good copy instead.',
      fix: 'Purge the affected URLs or tags, lower the error TTL in CDN config, and add a test that error responses are not cached for long.',
    },
    {
      name: 'Signed URL shared or replayed beyond its audience',
      plain: 'A signed link is valid for anyone who holds it until it expires. Long expiry times let users paste paid links on forums or into download tools.',
      symptom:
        'Traffic for paid content from many unrelated IPs and countries on the same signature; bandwidth bills rise with no matching rise in subscribers.',
      detect:
        'Count distinct client IPs or ASNs per signature or token in edge logs, and alert when one signature is used far more than a single viewer would.',
      prevent:
        'Short expiry (minutes) refreshed by the app, bind tokens to a session or IP range where possible, and use signed cookies for multi-file content.',
      fix: 'Rotate the signing key to invalidate leaked links, shorten expiry, and block the abusing referrers or networks at the edge.',
    },
    {
      name: 'Stale-if-error hides an origin outage',
      plain:
        'Serving stale content on errors keeps users happy, but if monitoring only watches user-facing errors, nobody notices the origin has been broken for hours.',
      symptom: 'Users report old prices or old articles; edge dashboards look green; the origin has been failing since a deploy long ago.',
      detect: 'Alert on stale-served rate and on origin error rate, measured separately from user-facing status codes; track the age of content served.',
      prevent: 'Page the origin owner when stale serving starts, cap the stale-if-error window, and run synthetic checks that bypass the cache.',
      fix: 'Fix the origin, then let fresh fetches replace stale copies; purge if old content is harmful.',
    },
    {
      name: 'Range requests amplify origin downloads',
      plain:
        'Without slice caching, a request for a small range of a huge file can make the edge download the whole file from the origin. Many seeks across many PoPs multiply that.',
      symptom: 'Origin egress is many times larger than the bytes users receive; large-file downloads have a slow first byte.',
      detect: 'Compare origin bytes to edge bytes per path; look for many `206` responses at the edge with full-size fetches at the origin.',
      prevent:
        'Turn on range or slice caching (for example the NGINX slice module), make sure the origin supports range requests and stable `ETag`s, and use a shield.',
      fix: 'Enable slicing for the large-file paths, then watch origin egress drop to roughly what users read.',
    },
    {
      name: 'Purge API throttled during an incident',
      plain:
        'In an emergency you need to remove bad content quickly, but the purge API has rate limits or per-path charges, and a script that purges thousands of URLs one by one gets throttled.',
      symptom: 'Bad content stays online in some regions while the purge script retries `429` responses; the purge queue grows.',
      detect: 'Track purge API errors and the time from purge request to confirmed removal; run game-day purges to measure it.',
      prevent: 'Tag content with surrogate keys so one call purges many objects, know your provider’s limits, and keep a tested runbook including purge-all.',
      fix: 'Switch from many URL purges to a tag or prefix purge (or purge-all if needed), and protect the origin with a shield before the miss wave.',
    },
    {
      name: 'Shield location overload or outage',
      plain: 'All edge misses flow through the shield. If the shield PoP is overloaded, slow or down, every miss in the world slows down or fails at once.',
      symptom: 'Miss latency rises in every region together while hits stay fast; errors on uncached paths only.',
      detect: 'Monitor latency and errors from edge to shield separately from shield to origin; alert on shield capacity and health.',
      prevent:
        'Use a provider that runs the shield as a redundant tier, or configure a backup shield and failover to origin; size the origin for a shield bypass.',
      fix: 'Move the shield to another location or temporarily bypass it, with request collapsing still on at the edges.',
    },
  ],
  matrix: {
    caption: 'CDN strategies compared. Latency means extra latency for users; figures are approximate and depend on provider and traffic.',
    rows: [
      {
        strategy: 'Anycast routing',
        latency: 'Nearest by network path',
        consistency: 'n/a',
        complexity: 'High to run, simple to use',
        cost: 'Provider-level',
        bestFor: 'Fast failover, DDoS',
      },
      {
        strategy: 'DNS-based routing',
        latency: 'Good with ECS; DNS TTL delay',
        consistency: 'n/a',
        complexity: 'High (mapping system)',
        cost: 'Provider-level',
        bestFor: 'Load-aware steering',
      },
      {
        strategy: 'Multi-CDN steering',
        latency: 'Best provider per region',
        consistency: 'Configs can drift',
        complexity: 'High',
        cost: 'Higher (two contracts, lower hit ratio)',
        bestFor: 'Very large platforms',
      },
      {
        strategy: 'Pull CDN',
        latency: 'First request per PoP is slow',
        consistency: 'Follows origin headers',
        complexity: 'Low',
        cost: 'Pay for what is used',
        bestFor: 'Most websites',
      },
      {
        strategy: 'Push CDN',
        latency: 'Fast from the first request',
        consistency: 'You manage versions',
        complexity: 'Medium (publish step)',
        cost: 'Storage for full catalogue',
        bestFor: 'Downloads, static sites',
      },
      {
        strategy: 'Pre-positioning',
        latency: 'No launch cold start',
        consistency: 'As pushed',
        complexity: 'Medium (forecast)',
        cost: 'Wasted fill on wrong guesses',
        bestFor: 'Scheduled releases',
      },
      {
        strategy: 'Tiered cache / shield',
        latency: 'Extra hop on misses only',
        consistency: 'Same TTL rules',
        complexity: 'Low to enable',
        cost: 'Lower origin egress',
        bestFor: 'Small or costly origins',
      },
      {
        strategy: 'Request collapsing',
        latency: 'Waiters share one fetch',
        consistency: 'Shared response',
        complexity: 'Low',
        cost: 'Free',
        bestFor: 'Hot objects, live manifests',
      },
      {
        strategy: 'Cache key normalisation',
        latency: 'More hits',
        consistency: 'Wrong if a needed parameter is dropped',
        complexity: 'Medium (rules)',
        cost: 'Free',
        bestFor: 'Tracking-heavy URLs',
      },
      {
        strategy: 'Range (slice) caching',
        latency: 'Fast seeks',
        consistency: 'Needs stable ETags',
        complexity: 'Medium',
        cost: 'Lower origin egress',
        bestFor: 'Large files, video',
      },
      {
        strategy: 'TTL with s-maxage',
        latency: 'Hit ratio rises with TTL',
        consistency: 'Stale up to TTL',
        complexity: 'Low',
        cost: 'Free',
        bestFor: 'Pages and API reads',
      },
      {
        strategy: 'Versioned URLs',
        latency: 'Highest hit ratio',
        consistency: 'Consistent per release',
        complexity: 'Low with a build tool',
        cost: 'Free',
        bestFor: 'JS, CSS, images',
      },
      {
        strategy: 'Purge / invalidation',
        latency: 'Miss wave after purge',
        consistency: 'Fresh after propagation',
        complexity: 'Medium (tags, limits)',
        cost: 'Can be per path',
        bestFor: 'Edited articles, prices',
      },
      {
        strategy: 'Stale-while-revalidate',
        latency: 'No expiry spikes',
        consistency: 'Stale for a bounded window',
        complexity: 'Low',
        cost: 'Free',
        bestFor: 'Feeds, listings',
      },
      {
        strategy: 'Stale-if-error',
        latency: 'Normal',
        consistency: 'Old copy during outages',
        complexity: 'Low',
        cost: 'Free',
        bestFor: 'Availability during origin failure',
      },
      {
        strategy: 'Signed URLs / tokens',
        latency: 'Small check at edge',
        consistency: 'n/a',
        complexity: 'Medium (keys)',
        cost: 'Free',
        bestFor: 'Paid or private content',
      },
      {
        strategy: 'Edge compute',
        latency: 'Saves origin round trips',
        consistency: 'Limited edge state',
        complexity: 'Medium to high',
        cost: 'Per request and CPU',
        bestFor: 'Redirects, A/B, auth',
      },
      {
        strategy: 'Edge WAF / DDoS',
        latency: 'Small per request',
        consistency: 'n/a',
        complexity: 'Medium (tuning)',
        cost: 'Often a paid tier',
        bestFor: 'Public sites under attack',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A CDN is a large set of copies far from the source of truth, so freshness is a consistency question. In normal operation (the PACELC "else" branch) a CDN chooses **latency over consistency**: the TTL is the staleness you agreed to.',
      'When a PoP cannot reach the origin (a partition), `stale-if-error` chooses **availability** by serving the last good copy; without it the CDN returns errors, which is choosing consistency.',
      'Purges propagate to PoPs one by one, so for a short time some regions see new content and others old. Treat purge as **eventual** and design pages to tolerate both versions for a moment.',
      'For values where staleness is wrong (stock at checkout, account balance), do not cache them in the CDN, or cache with `no-store` and read from the origin.',
    ],
  },
  tools: [
    {
      name: 'Cloudflare',
      type: 'Managed cloud',
      pickWhen: 'You want an anycast CDN with tiered cache, WAF, DDoS protection and Workers edge compute in one product.',
      avoidWhen: 'You need very detailed control over cache internals or on-premises appliances inside ISPs.',
    },
    {
      name: 'Fastly',
      type: 'Managed cloud',
      pickWhen: 'You need fast, API-driven purges with surrogate keys and programmable edge logic (VCL or Compute).',
      avoidWhen: 'You want the simplest setup with minimal configuration work.',
    },
    {
      name: 'Akamai',
      type: 'Commercial',
      pickWhen: 'Large enterprises and media companies that need very wide PoP coverage, including inside ISPs, and managed security services.',
      avoidWhen: 'Small teams that want self-service setup and simple pricing.',
    },
    {
      name: 'Amazon CloudFront',
      type: 'Managed cloud',
      pickWhen: 'Workloads on AWS with S3 or ALB origins, Origin Shield, signed URLs and Lambda@Edge or CloudFront Functions.',
      avoidWhen: 'You need frequent large purges (invalidation paths beyond the free allowance are charged) or multi-cloud neutrality.',
    },
    {
      name: 'Google Cloud CDN',
      type: 'Managed cloud',
      pickWhen: 'Origins on Google Cloud behind its global external load balancer.',
      avoidWhen: 'Your origins live mostly outside Google Cloud.',
    },
    {
      name: 'Varnish Cache',
      type: 'Open source',
      pickWhen: 'You run your own caching layer and want VCL to control cache keys, grace (stale) and purges.',
      avoidWhen: 'You need TLS termination in the same process or global PoPs without running them yourself.',
    },
    {
      name: 'NGINX (proxy_cache)',
      type: 'Open source',
      pickWhen: 'A self-run edge or origin cache with `proxy_cache_lock`, `proxy_cache_use_stale` and the slice module.',
      avoidWhen: 'You need tag-based purges and a global control plane out of the box.',
    },
    {
      name: 'Apache Traffic Server',
      type: 'Open source',
      pickWhen: 'A large on-disk cache tier you run yourself, for example as a backend layer behind an in-memory cache.',
      avoidWhen: 'Small deployments where its configuration complexity is not worth it.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Runs its own CDN, **Open Connect**. Netflix says it partners with over a thousand ISPs to localise substantial amounts of traffic with **Open Connect Appliances** embedded in ISP networks, plus an open peering policy at its interconnection locations.',
      source: { title: 'Netflix Open Connect', url: 'https://openconnect.netflix.com/en/' },
    },
    {
      company: 'Wikimedia (Wikipedia)',
      what: 'Its CDN cache servers run **HAProxy** for TLS and HTTP/2 termination, **Varnish** as an in-memory front-end cache and **Apache Traffic Server** as an on-disk back-end cache. The back-end layer is distributed by request hash, so the servers act as one larger cache.',
      source: { title: 'Wikitech: CDN', url: 'https://wikitech.wikimedia.org/wiki/CDN' },
    },
    {
      company: 'Wikimedia (purging)',
      what: 'Purges travel as **Kafka** messages: a daemon called `purged` runs on every cache host, reads the purge messages and turns them into HTTP purge requests to the local ATS and Varnish processes.',
      source: { title: 'Wikitech: Purged', url: 'https://wikitech.wikimedia.org/wiki/Purged' },
    },
    {
      company: 'Cloudflare',
      what: 'Replaced NGINX with **Pingora**, an in-house HTTP proxy written in Rust that it says serves over 1 trillion requests a day while using about a third of the CPU and memory of its previous proxy infrastructure.',
      source: {
        title: 'Cloudflare blog: How we built Pingora',
        url: 'https://blog.cloudflare.com/how-we-built-pingora-the-proxy-that-connects-cloudflare-to-the-internet/',
      },
    },
  ],
  lab: {
    title: 'Six CDN behaviours in numbers: fill models, shields, collapsing, stale serving, signed URLs, cache busting',
    goal: 'See how pull and push fills differ, how much a shield cuts origin traffic, how collapsing and stale serving protect the origin and users, how an edge checks signed URLs, and why the cache key matters. A deterministic simulation with modelled latencies, not a benchmark of any provider.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under a second of CPU.'],
    file: {
      name: 'cdn_lab.py',
      code: `# CDN behaviours in one deterministic simulation (standard library only).
# 1 pull vs push fill  2 tiered cache (shield)  3 request collapsing
# 4 TTL vs stale-while-revalidate / stale-if-error  5 signed URLs  6 cache-busting query strings
import bisect, hashlib, hmac, random
from collections import OrderedDict

rng = random.Random(7)


class LRU:
    def __init__(self, cap):
        self.cap, self.d = cap, OrderedDict()

    def get(self, k):
        if k in self.d:
            self.d.move_to_end(k)
            return True
        return False

    def put(self, k):
        self.d[k] = 1
        self.d.move_to_end(k)
        if len(self.d) > self.cap:
            self.d.popitem(last=False)


N_OBJ, N_POP, POP_CAP, N_REQ = 20000, 8, 1000, 160000
cum, acc = [], 0.0
for i in range(N_OBJ):
    acc += 1.0 / (i + 1)  # Zipf: object i is requested in proportion to 1/(i+1)
    cum.append(acc)
reqs = [(rng.randrange(N_POP), bisect.bisect_left(cum, rng.random() * acc)) for _ in range(N_REQ)]


def run(prefill, shield_cap):
    pops = [LRU(POP_CAP) for _ in range(N_POP)]
    shield = LRU(shield_cap) if shield_cap else None
    if prefill:
        for p in pops:
            for o in range(POP_CAP - 1, -1, -1):
                p.put(o)
    hits = origin = early = 0
    for i, (p, o) in enumerate(reqs):
        if pops[p].get(o):
            hits += 1
            continue
        if i < N_REQ // 10:
            early += 1
        if not (shield and shield.get(o)):
            origin += 1
            if shield:
                shield.put(o)
        pops[p].put(o)
    return hits, origin, early


print("1) Pull vs push: %d objects (Zipf), %d PoPs, cache of %d objects each, %d requests" % (N_OBJ, N_POP, POP_CAP, N_REQ))
h1, o1, e1 = run(False, 0)
h2, o2, e2 = run(True, 0)
print("  mode               edge hit  origin fetches  misses in first 10% of traffic")
print("  pull (cold start)    %5.1f%%  %14d  %30d" % (100.0 * h1 / N_REQ, o1, e1))
print("  push top %d        %5.1f%%  %14d  %30d" % (POP_CAP, 100.0 * h2 / N_REQ, o2, e2))
print("  push cost: %d copies (%d objects x %d PoPs) sent before any user asked" % (N_POP * POP_CAP, POP_CAP, N_POP))

print()
print("2) Tiered cache: same pull traffic, PoP misses go to a shield (cache %d) or straight to origin" % (5 * POP_CAP))
h3, o3, _ = run(False, 5 * POP_CAP)
print("  no shield   : origin fetches %6d (%.1f%% of requests)" % (o1, 100.0 * o1 / N_REQ))
print("  with shield : origin fetches %6d (%.1f%% of requests), %.1fx fewer" % (o3, 100.0 * o3 / N_REQ, o1 / o3))

print()
print("3) Request collapsing: a hot object expires; 2,000 req/s arrive; an origin fetch takes 200 ms")
arrivals = sorted(rng.uniform(0, 1.0) for _ in range(2000))
waits = [0.200 - t for t in arrivals if t < 0.200]
print("  without collapsing : %d origin fetches for one object" % len(waits))
print("  with collapsing    : 1 origin fetch, %d requests waited (mean %.0f ms)" % (len(waits), 1000 * sum(waits) / len(waits)))

print()
print("4) Freshness: one page, 1 request/s for 10 min, TTL 60 s, edge 5 ms, origin 250 ms")


def serve(policy, down_from=None, down_to=None):
    cached_at, stale, errors, slow, max_age = None, 0, 0, 0, 0
    for t in range(600):
        down = down_from is not None and down_from <= t < down_to
        age = None if cached_at is None else t - cached_at
        if age is not None and age < 60:
            continue
        if age is not None and policy != "ttl" and age < 60 + 30:
            stale += 1
            max_age = max(max_age, age)
            if not down:
                cached_at = t  # background refresh succeeded
            continue
        if down:
            if age is not None and policy == "swr+sie" and age < 60 + 300:
                stale += 1
                max_age = max(max_age, age)
            else:
                errors += 1
            continue
        slow += 1
        cached_at = t
    return slow, stale, errors, max_age


print("  policy (swr = stale-while-revalidate)  slow 250 ms  stale served  errors  max age s")
for name, pol, d0, d1 in [
    ("max-age=60", "ttl", None, None),
    ("max-age=60, swr=30", "swr", None, None),
    ("max-age=60, origin down 2 min", "ttl", 200, 320),
    ("+ swr=30, stale-if-error=300", "swr+sie", 200, 320),
]:
    s, st, e, m = serve(pol, d0, d1)
    print("  %-37s %11d  %12d  %6d  %9d" % (name, s, st, e, m))

print()
print("5) Signed URLs: HMAC-SHA256 over path and expiry, checked at the edge")
KEY = b"edge-signing-key"
NOW = 1700000000


def sign(path, exp, key=KEY):
    return hmac.new(key, ("%s|%d" % (path, exp)).encode(), hashlib.sha256).hexdigest()[:16]


def check(path, exp, sig):
    if exp < NOW:
        return "403 expired"
    if not hmac.compare_digest(sign(path, exp), sig):
        return "403 bad signature"
    return "200 serve from cache"


good = sign("/v/ep1.mp4", NOW + 300)
for label, p, e, s in [
    ("valid, expires in 5 min", "/v/ep1.mp4", NOW + 300, good),
    ("expired 1 min ago", "/v/ep1.mp4", NOW - 60, sign("/v/ep1.mp4", NOW - 60)),
    ("path changed to ep2", "/v/ep2.mp4", NOW + 300, good),
    ("expiry pushed +1 day", "/v/ep1.mp4", NOW + 86400, good),
    ("signed with wrong key", "/v/ep1.mp4", NOW + 300, sign("/v/ep1.mp4", NOW + 300, b"guess")),
]:
    print("  %-26s -> %s" % (label, check(p, e, s)))
print("  cache key = path only, so every valid signature shares one cached copy")

print()
print("6) Cache-busting flood: 10,000 requests for /home?r=<random>&lang=en|fr")
full_keys, norm_keys = set(), set()
for i in range(10000):
    lang = rng.choice(["en", "fr"])
    full_keys.add("/home?r=%d&lang=%s" % (rng.randrange(10 ** 9), lang))
    norm_keys.add("/home?lang=" + lang)
print("  key = full URL            : %5d origin fetches" % len(full_keys))
print("  key = path + allowed lang : %5d origin fetches" % len(norm_keys))
print("done")`,
    },
    run: 'python3 cdn_lab.py',
    expect: [
      'pull (cold start)     60.6%           63051                            7671',
      'with shield : origin fetches  31853 (19.9% of requests), 2.0x fewer',
      'without collapsing : 366 origin fetches for one object',
      '+ swr=30, stale-if-error=300                    2            87       0        139',
      'expiry pushed +1 day       -> 403 bad signature',
      'key = full URL            : 10000 origin fetches',
      'done',
    ],
    sample: `1) Pull vs push: 20000 objects (Zipf), 8 PoPs, cache of 1000 objects each, 160000 requests
  mode               edge hit  origin fetches  misses in first 10% of traffic
  pull (cold start)     60.6%           63051                            7671
  push top 1000         62.3%           60274                            4913
  no shield   : origin fetches  63051 (39.4% of requests)
  with shield : origin fetches  31853 (19.9% of requests), 2.0x fewer
  without collapsing : 366 origin fetches for one object
  with collapsing    : 1 origin fetch, 366 requests waited (mean 97 ms)
  policy (swr = stale-while-revalidate)  slow 250 ms  stale served  errors  max age s
  max-age=60                                     10             0       0          0
  max-age=60, swr=30                              1             9       0         60
  max-age=60, origin down 2 min                   9             0      80          0
  + swr=30, stale-if-error=300                    2            87       0        139
  valid, expires in 5 min    -> 200 serve from cache
  path changed to ep2        -> 403 bad signature
  expiry pushed +1 day       -> 403 bad signature
  key = full URL            : 10000 origin fetches
  key = path + allowed lang :     2 origin fetches`,
    observe: [
      'Push mainly helps the **cold start**: misses in the first 10% of traffic drop a lot, while the long-run hit ratio is set by cache size and popularity, not by how content arrived.',
      'One shield roughly halves origin fetches here, because a miss at one PoP is often a hit for an object another PoP already pulled.',
      'Without collapsing, every request that arrives during the 200 ms origin fetch becomes its own origin request (hundreds for one object). With it the origin sees one.',
      'Stale-while-revalidate turns each expiry from a slow request into a fast stale one. Stale-if-error turns an outage of 2 minutes into zero errors, at the cost of content about 2 minutes old.',
      'The edge rejects expired, tampered and wrongly signed URLs without asking the origin, and all valid users share one cached copy.',
      'Including a random query parameter in the cache key makes every request a miss; an allow-list of parameters brings it back to two cached objects.',
    ],
    tryNext: [
      'Raise `POP_CAP` to 4000 and watch the gap between pull and push shrink.',
      'In section 3, change the origin fetch time from 200 ms to 1 s and see how many requests pile up without collapsing.',
      'In section 4, extend the outage to 10 minutes: when does stale-if-error run out?',
      'Add a `uid` parameter to the cache key in section 6 for 1,000 users and see the hit ratio fall.',
    ],
    realTool: {
      title: 'Optional: NGINX as a tiny CDN edge with cache status, collapsing, stale-on-error and a normalised cache key (Docker)',
      prereqs: ['Docker with the Compose plugin.', 'Port 8080 free.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  edge:
    image: nginx:1.27
    ports: ["8080:80"]
    volumes: ["./edge.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [origin]
  origin:
    image: hashicorp/http-echo
    command: ["-text=hello from origin"]
`,
        },
        {
          name: 'edge.conf',
          lang: 'nginx',
          code: `proxy_cache_path /var/cache/nginx keys_zone=edge:10m max_size=100m inactive=10m;

server {
    listen 80;
    location / {
        proxy_pass http://origin:5678;
        proxy_cache edge;
        proxy_cache_key "$scheme$host$uri$arg_lang";
        proxy_cache_valid 200 10s;
        proxy_cache_lock on;
        proxy_cache_use_stale error timeout updating http_500 http_502 http_503;
        proxy_cache_background_update on;
        add_header X-Cache-Status $upstream_cache_status always;
    }
}
`,
        },
      ],
      run: [
        'docker compose up -d',
        'curl -s -D - -o /dev/null "localhost:8080/home?lang=en" | grep -i x-cache',
        'curl -s -D - -o /dev/null "localhost:8080/home?lang=en&utm_source=mail&r=123" | grep -i x-cache',
        'docker compose stop origin && sleep 11',
        'curl -s -D - "localhost:8080/home?lang=en" | grep -i -e x-cache -e hello',
        'docker compose down',
      ],
      expected: [
        'The first request shows `X-Cache-Status: MISS`.',
        'The second request, with extra tracking parameters, shows `HIT` because the cache key only uses the path and `lang`.',
        'After the origin is stopped and the 10 s TTL has passed, the request should still return the body with `STALE`, because of `proxy_cache_use_stale error`.',
      ],
    },
  },
  math: {
    question:
      'A photo-sharing app serves 40,000 image requests per second at peak, 150 KB each on average. The edge hit ratio is 92% and an origin shield answers 70% of edge misses. Size edge egress, origin load and monthly CDN transfer, and check the origin during a purge wave.',
    assumptions: [
      '1 KB = 1,000 bytes and 1 GB = 1,000,000 KB to keep the arithmetic simple.',
      'Average traffic over a month is about 40% of peak (approximation; check your own daily curve).',
      'A month is 30 days = 2,592,000 seconds.',
      'During a large purge or PoP failover the edge hit ratio falls to about 80% for a while; the shield still answers 70% of misses.',
    ],
    steps: [
      { say: 'Edge egress at peak: 40,000 × 150 KB × 8 bits, in Gbps', expr: '40000 * 150 * 8 / 1000000', value: 48, unit: 'Gbps' },
      { say: 'Edge misses per second: 8% of requests', expr: '40000 * (1 - 0.92)', value: 3200, unit: 'req/s' },
      { say: 'Origin requests with the shield: 30% of edge misses', expr: 's2 * (1 - 0.7)', value: 960, unit: 'req/s' },
      { say: 'Origin egress with the shield', expr: 's3 * 150 * 8 / 1000000', value: 1.152, unit: 'Gbps' },
      { say: 'Origin egress without a shield (every edge miss hits the origin)', expr: 's2 * 150 * 8 / 1000000', value: 3.84, unit: 'Gbps' },
      {
        say: 'Monthly CDN transfer: 6 GB/s at peak × 40% × 2,592,000 s (about 6.2 PB)',
        expr: '40000 * 150 * 0.4 * 2592000 / 1000000',
        value: 6220800,
        unit: 'GB',
      },
      { say: 'Origin requests during a purge wave: 20% miss, shield answers 70%', expr: '40000 * (1 - 0.8) * (1 - 0.7)', value: 2400, unit: 'req/s' },
      { say: 'Purge-wave load compared with normal origin load', expr: 's7 / s3', value: 2.5, unit: 'x' },
    ],
    answer:
      'About **48 Gbps** of edge egress at peak, about **960 origin requests/s and 1.2 Gbps** of origin egress with a shield (3.8 Gbps without), and roughly **6.2 PB** of CDN transfer a month. Size the origin for at least **2,400 req/s** (2.5x normal) so a purge or failover wave does not take it down.',
    sanity:
      'The CDN carries about 40 times the origin’s bytes, which is the point. Each point of hit ratio is worth 400 origin req/s before the shield here, so cache-key and TTL fixes pay off quickly. If 2,400 req/s is too much, use soft purges, tag purges instead of purge-all, and request collapsing.',
  },
  practice: [
    {
      q: 'You deploy a new JavaScript bundle and some users get the old file for an hour. What is the cleanest fix for future deploys?',
      options: [
        'Purge everything after each deploy',
        'Lower the TTL to 10 seconds',
        'Versioned (content-hashed) file names with long TTLs, and a short TTL on the HTML',
        'Turn off the CDN for scripts',
      ],
      answer: 2,
      why: 'New content gets new URLs, so no purge is needed and old copies stop being requested. Only the HTML that points to the files needs a short TTL.',
    },
    {
      q: 'A hot live-video manifest expires every 2 s and the origin sees hundreds of identical requests each time. What helps most directly?',
      options: ['Request collapsing at the edge and shield', 'A longer DNS TTL', 'Signed URLs', 'Push CDN'],
      answer: 0,
      why: 'Collapsing lets one request per key go upstream while others wait for it. A shield makes it work across PoPs too.',
    },
    {
      q: 'Edge hit ratio for `/home` dropped from 95% to 3% overnight with no deploy. Logs show `/home?r=<random>`. What is happening?',
      options: ['A purge storm', 'A DNS outage', 'TLS certificate expiry', 'A cache-busting flood: the random parameter is part of the cache key'],
      answer: 3,
      why: 'Every new query value is a new cache key, so every request misses. Normalise the key to known parameters and rate limit the source.',
    },
    {
      q: 'Your origin returns errors for 5 minutes during a bad deploy. Which header lets cached pages keep being served?',
      options: ['`Cache-Control: no-store`', '`stale-if-error=600`', '`Vary: User-Agent`', '`private`'],
      answer: 1,
      why: 'RFC 5861 `stale-if-error` allows caches to return a stale copy instead of an error for the given number of seconds. Alert on stale serving so the outage is still noticed.',
    },
    {
      q: 'You sell video lessons and want them cached at the edge but only for paying users. What do you use?',
      options: [
        'Cache-Control private',
        'Signed URLs or signed cookies with a short expiry, token excluded from the cache key',
        'A separate CDN per user',
        'Disable caching and stream from origin',
      ],
      answer: 1,
      why: 'The edge checks the signature and expiry locally and serves one shared cached copy. `private` would stop the CDN caching it at all.',
    },
  ],
  rapidFire: [
    {
      q: 'Pull vs push CDN?',
      a: 'Pull fetches from the origin on the first request and is the default for websites; push uploads content in advance and suits large, rarely changing files or launches.',
    },
    {
      q: 'Anycast vs DNS-based routing?',
      a: 'Anycast lets BGP pick a nearby PoP and fails over fast; DNS routing chooses per resolver with load and health data but depends on DNS TTLs and resolver location.',
    },
    {
      q: 'How do you update cached content?',
      a: 'Versioned URLs for assets, TTLs plus tag or URL purges for pages, and stale-while-revalidate to hide refresh latency.',
    },
    {
      q: 'What is an origin shield?',
      a: 'A cache tier between edges and origin, so the origin sees roughly one fetch per object per shield instead of one per PoP.',
    },
    {
      q: 'What should never be cached in a shared CDN cache?',
      a: 'Personal or session-specific responses, unless the cache key includes the user; mark them `private` or `no-store`.',
    },
  ],
  scenarios: [
    {
      prompt:
        'Design CDN caching for an e-commerce site: product images, JS/CSS bundles, product pages and a product JSON API, 30,000 requests per second at peak.',
      level: 'SDE-2',
      clarify: [
        'How often do prices and stock change, and how stale may a product page be?',
        'Are pages personalised (logged-in prices, cart badge) or the same for everyone?',
        'Which query parameters change the content?',
        'Where is the origin and how much load can it take?',
      ],
      estimate: [
        'If 80% of requests are images and assets at a 98% hit ratio and 20% are pages and API at 80%, the edge misses about 0.8 × 2% + 0.2 × 20% = 5.6%, roughly 1,700 req/s before a shield.',
        'A shield answering half of those leaves about 850 req/s for the origin (approximation).',
      ],
      design: [
        'Assets: content-hashed names with `max-age=31536000, immutable`; images resized at the edge with only `w` and `format` in the key.',
        'Product pages and API: `s-maxage=300, stale-while-revalidate=60, stale-if-error=600`, tagged with `product-<id>`; purge the tag when price or stock changes.',
        'Personal bits (cart count, logged-in price) fetched by a separate uncached API call, so the page stays shareable.',
        'Origin shield in the origin’s region, request collapsing on, origin reachable only from the CDN.',
      ],
      failures: [
        'Price change not visible: tag purge plus a short TTL as a fallback.',
        'Origin outage: stale-if-error keeps product pages up; checkout stays uncached and fails visibly.',
        'Cache busting with random parameters: allow-list query parameters in the key.',
      ],
      tradeoffs: [
        'Longer page TTLs raise the hit ratio but rely on purges working for price changes.',
        'Splitting personal data into another call adds a request but keeps the main page cacheable.',
      ],
      diagram: {
        title: 'Three cache classes, one shield',
        alt: 'Users reach the edge. Assets are cached for a year, pages and API for five minutes with tags, and personal data bypasses the cache. Edge misses go through a shield to the origin.',
        art: `
  users --> [edge PoPs]
      /assets/*.hash.js  1 year, immutable   HIT ~98%
      /p/42, /api/p/42   5 min + swr + tags  HIT ~80%
      /api/me/cart       no-store            bypass
            |
         [shield] -- collapse misses
            |
         [origin]  accepts CDN IPs only
`,
      },
      signal: 'Splits content by how it changes, uses versioned URLs and tag purges instead of one global TTL, and states which data must never be cached.',
    },
    {
      prompt:
        'A sports streaming service expects 5 million concurrent viewers for a final, at about 5 Mbps each, with paid access only. The current single CDN and origin struggled at 1 million. Design the delivery path.',
      level: 'SDE-3',
      clarify: [
        'Live only, or live plus replay? What delay behind real time is acceptable?',
        'Segment and manifest durations (for example 2 s segments)?',
        'How strict is access control: per user, per device, per country?',
        'Which regions hold most viewers, and what does each CDN contract allow?',
      ],
      estimate: [
        '5 million × 5 Mbps = 25 Tbps of edge egress, beyond many single-provider commitments, so plan multi-CDN.',
        'Each 2 s segment is about 1.25 MB per rendition; with collapsing and a shield, the origin serves each segment roughly once per shield per rendition, not once per viewer.',
        'Manifests are refreshed every few seconds by every player: 5 million / 2 s = 2.5 million manifest req/s at the edge, so they must be cached for about one segment duration.',
      ],
      design: [
        'Packager writes segments to origin storage; two shields (one per CDN, near the origin) with request collapsing; segments cached for minutes, manifests for about 1 s with stale-while-revalidate.',
        'Multi-CDN: steering in the player using real-user rebuffering data, with per-region baseline shares so each CDN stays warm.',
        'Access: short-lived signed cookies or tokens issued at login, checked at the edge; tokens excluded from cache keys; per-country rules in an edge function.',
        'Load test and pre-position the first segments and player assets; capacity reservations with each CDN.',
      ],
      failures: [
        'One CDN degrades: steering shifts players within one or two segment intervals; the other CDN’s shield must absorb the extra misses.',
        'Shield overload: collapsing plus a backup shield, and an origin sized for a shield bypass.',
        'Token leak to piracy sites: short expiry, device binding, and key rotation ready to run.',
      ],
      tradeoffs: [
        'Multi-CDN survives provider failures but lowers hit ratio and doubles configuration work.',
        'Longer manifest TTL cuts load but adds live delay; segment length trades delay against request rate.',
        'Strict per-device tokens reduce piracy but add edge CPU and support issues.',
      ],
      signal:
        'Starts from bandwidth and request-rate math, treats manifests and segments differently, designs for a provider failure mid-event, and keeps access control at the edge without breaking cacheability.',
    },
  ],
  sources: [
    { title: 'RFC 9111: HTTP Caching', url: 'https://datatracker.ietf.org/doc/html/rfc9111' },
    { title: 'RFC 5861: HTTP Cache-Control extensions for stale content', url: 'https://datatracker.ietf.org/doc/html/rfc5861' },
    { title: 'MDN: Cache-Control header', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control' },
    { title: 'Cloudflare: Tiered Cache', url: 'https://developers.cloudflare.com/cache/how-to/tiered-cache/' },
    { title: 'Amazon CloudFront: Origin Shield', url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html' },
    {
      title: 'Amazon CloudFront: signed URLs and signed cookies',
      url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html',
    },
    {
      title: 'Amazon CloudFront: invalidation vs versioned file names',
      url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html',
    },
    {
      title: 'Amazon CloudFront: paying for invalidation',
      url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PayingForInvalidation.html',
    },
    { title: 'Fastly: purging', url: 'https://docs.fastly.com/en/guides/purging' },
    { title: 'NGINX: proxy module (proxy_cache_lock, proxy_cache_use_stale)', url: 'https://nginx.org/en/docs/http/ngx_http_proxy_module.html' },
    { title: 'NGINX: slice module', url: 'https://nginx.org/en/docs/http/ngx_http_slice_module.html' },
    { title: 'Cloudflare Workers documentation', url: 'https://developers.cloudflare.com/workers/' },
  ],
};

export default c;
