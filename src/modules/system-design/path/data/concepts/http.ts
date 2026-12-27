import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'http',
  phase: 'fundamentals',
  title: 'HTTP and APIs',
  minutes: 35,
  hook: 'HTTP is the language most services speak. Its methods, status codes and headers decide what is safe to retry and cache.',
  analogy:
    'HTTP is like ordering at a counter with a fixed menu of verbs. "Show me" (GET) can be asked twice with no harm. "Place an order" (POST) asked twice may get you two meals unless the shop checks your ticket number.',
  plain: [
    'An HTTP request has a **method**, a path, headers and maybe a body. The response has a **status code**, headers and a body. A method is **idempotent** if doing it twice has the same effect as doing it once. GET, PUT and DELETE are idempotent by definition; POST is not. This matters because networks fail and clients retry. Retrying a POST can create a second order unless you add an **idempotency key**.',
    'Status codes come in classes. 2xx means success, 3xx means go elsewhere, 4xx means the client did something wrong, and 5xx means the server failed. A few matter a lot in design: **429** Too Many Requests (rate limited, slow down), **503** Service Unavailable (overloaded or down, retry later) and **504** Gateway Timeout (a proxy gave up waiting for the backend). Clients should retry 503 and 504 with backoff, but not most 4xx.',
    'HTTP/1.1 sends one request at a time per connection, so browsers open several connections. **HTTP/2** multiplexes many requests as streams over one TCP connection. **HTTP/3** runs on QUIC over UDP, so one lost packet no longer stalls every stream. For API style: **REST** (resources over plain HTTP) is the simple public default, **gRPC** (binary, typed contracts over HTTP/2) suits internal service-to-service calls, and **GraphQL** lets clients ask for exactly the fields a screen needs.',
    'Caching headers let browsers and CDNs skip work. `Cache-Control: max-age=60` says the response may be reused for 60 seconds. An **ETag** is a version tag; the client sends it back in `If-None-Match` and gets a tiny **304 Not Modified** if nothing changed. For server push, pick the simplest that works: **polling** (ask every N seconds), **long polling** (server holds the request until news), **SSE** (one-way server stream over HTTP) or **WebSocket** (two-way persistent connection).',
  ],
  terms: [
    { term: 'Idempotent', means: 'Doing the operation twice leaves the system in the same state as doing it once. GET, PUT and DELETE are; POST is not.' },
    { term: 'Idempotency key', means: 'A unique ID the client sends with a non-idempotent request so the server can detect and ignore duplicates on retry.' },
    { term: 'Status code class', means: '2xx success, 3xx redirect, 4xx client error, 5xx server error. The class tells the client whether a retry can help.' },
    { term: 'Multiplexing', means: 'Sending many requests at once as separate streams over one connection, as HTTP/2 and HTTP/3 do.' },
    { term: 'Cache-Control', means: 'A header that says who may cache a response and for how long, for example `max-age=60` or `no-store`.' },
    { term: 'ETag', means: 'A version tag for a response. The client sends it back so the server can answer 304 Not Modified if nothing changed.' },
    { term: 'SSE', means: 'Server-Sent Events: a long-lived HTTP response that the server keeps writing events to, one way, server to client.' },
    { term: 'WebSocket', means: 'A persistent two-way connection, started by an HTTP upgrade, for chat, games and live collaboration.' },
  ],
  figures: [
    {
      diagram: {
        type: 'compare',
        title: 'HTTP/1.1 vs HTTP/2 vs HTTP/3',
        columns: [
          { name: 'HTTP/1.1', tone: 'neutral', points: ['Text protocol over TCP', 'One request at a time per connection', 'Browsers open about 6 connections', 'Simple, still everywhere'] },
          { name: 'HTTP/2', tone: 'info', points: ['Binary frames over TCP', 'Many streams on one connection', 'Header compression (HPACK)', 'TCP packet loss stalls all streams'] },
          { name: 'HTTP/3', tone: 'ok', points: ['Runs on QUIC over UDP', 'Streams independent on loss', 'TLS 1.3 built in', 'Faster setup, survives network change'] },
        ],
        caption: 'Each version mainly fixes how requests share a connection.',
      },
      words: [
        'HTTP/1.1 handles one request at a time per connection, so a slow response blocks the next one.',
        'HTTP/2 splits requests into frames and interleaves them on one TCP connection.',
        'But TCP delivers bytes in order, so one lost packet still pauses every HTTP/2 stream.',
        'HTTP/3 moves to QUIC, which orders each stream separately, so a loss only pauses its own stream.',
      ],
    },
    {
      diagram: {
        type: 'sequence',
        title: 'Revalidating with an ETag',
        actors: ['Browser', 'CDN', 'Origin'],
        messages: [
          { from: 'Browser', to: 'CDN', label: 'GET /logo.png' },
          { from: 'CDN', to: 'Origin', label: 'GET /logo.png (cache miss)' },
          { from: 'Origin', to: 'CDN', label: '200, ETag "v7", max-age=60', dashed: true },
          { from: 'CDN', to: 'Browser', label: '200 + body (cached 60 s)', dashed: true, tone: 'ok' },
          { from: 'CDN', to: 'Origin', label: 'After 60 s: If-None-Match "v7"', tone: 'info' },
          { from: 'Origin', to: 'CDN', label: '304 Not Modified (no body)', dashed: true, tone: 'ok' },
        ],
        caption: 'max-age avoids the request entirely; the ETag makes the recheck cheap.',
      },
      words: [
        'The first request misses the CDN, so the CDN fetches from the origin.',
        'The origin returns the file with a version tag and says it is fresh for 60 seconds.',
        'For 60 seconds the CDN serves copies without asking the origin at all.',
        'After that it asks "still v7?" and gets a tiny 304 instead of the full file.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'REST vs gRPC vs GraphQL',
        columns: [
          { name: 'REST', tone: 'neutral', points: ['Resources and HTTP verbs', 'JSON, easy to debug with curl', 'HTTP caching works well', 'Default for public APIs'] },
          { name: 'gRPC', tone: 'info', points: ['Typed contracts (protobuf)', 'Binary, compact, fast', 'Streaming over HTTP/2', 'Best for internal service calls'] },
          { name: 'GraphQL', tone: 'violet', points: ['One endpoint, client picks fields', 'Fewer round trips for rich screens', 'Harder to cache and rate limit', 'Fits many clients, varied UIs'] },
        ],
      },
      words: [
        'REST maps resources to URLs and uses HTTP verbs, so proxies and CDNs understand it.',
        'gRPC uses a schema and binary encoding, which is fast and type-safe between services.',
        'GraphQL lets each client ask for exactly the fields it needs, at the cost of harder caching.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'GET, PUT and DELETE are idempotent; POST is not, so retried POSTs need an idempotency key.',
      why: 'Clients retry on timeouts; without idempotency a retry can double-charge or double-create.',
      kw: ['idempotent', 'idempotency key', 'post', 'retry'],
    },
    {
      text: 'Status classes guide retries: 429 means slow down, 503 and 504 are retryable with backoff, most 4xx are not.',
      why: 'Retrying a 400 wastes capacity; not backing off on 429 or 503 makes an overload worse.',
      kw: ['429', '503', '504', 'status code', 'backoff'],
    },
    {
      text: 'HTTP/2 multiplexes streams over one TCP connection; HTTP/3 uses QUIC over UDP to avoid TCP head-of-line blocking.',
      why: 'Picking the protocol version explains real latency on lossy mobile links.',
      kw: ['http/2', 'http/3', 'quic', 'multiplexing'],
    },
    {
      text: 'REST for public and simple APIs, gRPC for internal typed service calls, GraphQL for many clients with varied data needs.',
      why: 'Each style has a cost; GraphQL everywhere complicates caching, gRPC for browsers needs a proxy.',
      kw: ['rest', 'grpc', 'graphql', 'protobuf'],
    },
    {
      text: 'Cache-Control sets freshness, and ETag with If-None-Match lets the server reply 304 when nothing changed.',
      why: 'Good caching headers let CDNs and browsers absorb most read traffic for free.',
      kw: ['cache-control', 'etag', '304', 'max-age'],
    },
    {
      text: 'Push options from simple to rich: polling, long polling, SSE (one-way), WebSocket (two-way).',
      why: 'WebSockets add stateful connections to manage; one-way updates often only need SSE.',
      kw: ['polling', 'long poll', 'sse', 'websocket'],
    },
  ],
  cards: [
    { q: 'Which HTTP methods are idempotent by definition?', a: 'GET, HEAD, PUT, DELETE (and OPTIONS). POST and PATCH are not guaranteed to be.' },
    { q: 'What does 429 mean and what should a client do?', a: 'Too Many Requests: you are rate limited. Back off, honoring Retry-After if present.' },
    { q: '503 vs 504?', a: '503: the server is overloaded or down. 504: a gateway or proxy timed out waiting for the backend.' },
    { q: 'What does HTTP/2 add over HTTP/1.1?', a: 'Many concurrent streams on one TCP connection, binary framing and header compression.' },
    { q: 'Why does HTTP/3 use QUIC over UDP?', a: 'So a lost packet only stalls its own stream, not every stream, and setup takes fewer round trips.' },
    { q: 'How does an ETag save bandwidth?', a: 'The client sends If-None-Match with the tag; if unchanged the server replies 304 with no body.' },
    { q: 'SSE vs WebSocket?', a: 'SSE is a one-way server-to-client stream over plain HTTP. WebSocket is a two-way persistent connection.' },
    { q: 'When is gRPC a good fit?', a: 'Internal service-to-service calls where typed contracts, small payloads and streaming help.' },
  ],
  mcq: [
    {
      q: 'A payment API times out and the mobile client retries POST /charges. Some users are charged twice. What is the right fix?',
      options: ['Switch the endpoint to GET', 'Require an Idempotency-Key header and store results per key', 'Raise the client timeout to 60 s', 'Return 503 on duplicates'],
      answer: 1,
      why: 'An idempotency key lets the server return the stored result for a repeated request. A longer timeout is tempting but only makes duplicates rarer; any retry can still double-charge.',
    },
    {
      q: 'A stock-price page needs one-way live updates to many browsers, with no messages from the client. Which push method fits best?',
      options: ['WebSocket', 'Server-Sent Events', 'Polling every 100 ms', 'gRPC unary calls'],
      answer: 1,
      why: 'SSE is a simple one-way server stream over HTTP that reconnects automatically. WebSocket also works but adds two-way state you do not need. Fast polling wastes requests.',
    },
    {
      q: 'Fifty internal microservices call each other at high volume and want strict, typed contracts. Which API style fits best?',
      options: ['GraphQL', 'REST with hand-written JSON', 'gRPC with protobuf', 'SOAP over SMTP'],
      answer: 2,
      why: 'gRPC gives a shared schema, compact binary encoding and HTTP/2 streaming between services. REST works but has no enforced contract and bigger payloads. GraphQL is aimed at varied client UIs, not service meshes.',
    },
    {
      q: 'Your API gateway returns 504 for some requests. Where should you look first?',
      options: ['The client sent a bad request body', 'The client exceeded its rate limit', 'The gateway certificate expired', 'A backend behind the gateway is too slow and the gateway gave up waiting'],
      answer: 3,
      why: '504 Gateway Timeout means a proxy did not get a backend reply in time. A bad body would be 400, and a rate limit would be 429, so those are the tempting but wrong readings.',
    },
    {
      q: 'Product images rarely change but are fetched millions of times a day. Which headers cut origin load most?',
      options: ['Cache-Control with a long max-age, plus versioned URLs or ETags', 'Cache-Control: no-store', 'Connection: close', 'A new random query string per request'],
      answer: 0,
      why: 'A long max-age lets the CDN and browser reuse the image without asking; versioned URLs or ETags handle changes. no-store sounds safe but forces every request back to the origin.',
    },
  ],
  scenarios: [
    {
      q: 'A backend behind your API gateway slows down, and the 504 rate climbs from 0.1% to 20%. User traffic is flat, yet the backend now receives about three times its normal request rate and never recovers. What is happening and how do you fix it?',
      a: 'Clients and possibly the gateway retry every 504 immediately, so each slow request turns into several more, and the extra load keeps the backend slow: a retry storm. Retry with exponential backoff and jitter, cap retries with a budget (for example at most 10% extra requests), only retry idempotent requests or POSTs that carry an idempotency key, and have the overloaded backend shed load with 503 plus Retry-After. The trade-off is that some requests fail fast instead of eventually succeeding. Monitor backend requests divided by user requests; it should drop back near 1.',
    },
    {
      q: 'Two million mobile clients poll `GET /config` every 60 s. The response is 50 KB and changes about once a day. Estimate the load and say how you would cut it with HTTP features.',
      a: 'That is 2,000,000 ÷ 60 ≈ 33,000 requests per second and 33,000 × 50 KB ≈ 1.7 GB/s (about 13 Gbps) of mostly identical bytes. Return an ETag so clients send `If-None-Match` and get a 304 with no body, which at roughly 300 bytes of headers is about 10 MB/s, and add `Cache-Control: max-age=60` so a CDN answers most requests without touching the origin. The trade-off is that a config change can take up to about a minute (plus CDN freshness) to reach clients. Watch the 304 share, CDN hit ratio and origin QPS after the change.',
    },
  ],
  explain:
    'Explain to a new teammate why a client may safely retry a GET or PUT after a timeout but not a plain POST, and how an idempotency key fixes it.',
  kinds: ['api-gateway', 'cdn', 'ws-gateway'],
  read: [
    {
      title: 'MDN: An overview of HTTP',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview',
      note: 'Clear official reference for requests, responses and how HTTP versions differ.',
      free: true,
    },
    {
      title: 'MDN: HTTP caching',
      url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Caching',
      note: 'Cache-Control, freshness, ETag and revalidation explained with examples.',
      free: true,
    },
    {
      title: 'RFC 9110: HTTP Semantics',
      url: 'https://www.rfc-editor.org/rfc/rfc9110',
      note: 'The primary spec. Read the sections on safe and idempotent methods and status codes.',
      free: true,
    },
    {
      title: 'AWS Builders Library: Making retries safe with idempotent APIs',
      url: 'https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/',
      note: 'How a large API platform uses client request tokens to make retries safe.',
      free: true,
    },
  ],
};

export default u;
