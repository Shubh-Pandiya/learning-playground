import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'api-gateway',
  framing: {
    clarify: [
      'Who are the clients: our own web and mobile apps, third-party developers, partners, or internal services? Public APIs need keys, quotas, docs and versioning; internal traffic may not need a gateway at all.',
      'Which cross-cutting concerns belong at the edge: TLS, authentication, rate limiting, request validation, response shaping, caching?',
      'How many backend services and teams sit behind it, and who owns its routing config?',
      'What latency budget can the gateway consume per request (p99)?',
      'Do clients need aggregated responses (one call for a whole screen), or is routing enough?',
      'What availability does it need? It sits in front of everything, so it is at least as critical as the most critical API behind it.',
    ],
    drivers: [
      '**Blast radius**: a single gateway is a shared dependency; one bad config or overload affects every API.',
      '**Ownership**: a central team owning every route becomes a bottleneck; teams need self-service config with guard rails.',
      '**Logic creep**: business logic in the gateway couples all services to one deploy and one team.',
      '**Latency**: each hop adds TLS, auth and routing cost, usually ~1–5 ms, plus timeouts that must fit the client budget.',
      '**Client diversity**: mobile, web and partners want different shapes and versions of the same data.',
    ],
  },
  variants: {
    caption: 'Proxy internals (filter chains, plugins) are in the API gateway guide; this table compares where to put edge concerns.',
    columns: ['Variant', 'Handles', 'Best for', 'Risk', 'Examples'],
    rows: [
      ['**Single edge gateway**', 'TLS, auth, quotas, routing for all APIs', 'Small to mid platforms, one public API', 'Shared blast radius; central team bottleneck', 'Kong, AWS API Gateway, Apigee'],
      ['**Gateway per domain / team**', 'Same concerns, scoped to a product area', 'Many teams, independent release cycles', 'Inconsistent policies without shared modules', 'Envoy-based gateways per domain'],
      ['**Backend for frontend (BFF)**', 'Aggregation and shaping per client type', 'Web vs mobile vs TV needing different payloads', 'Duplicated logic across BFFs', 'Netflix and SoundCloud-style BFFs'],
      ['**GraphQL gateway / federation**', 'Client-defined queries across services', 'Many clients composing data from many services', 'Expensive queries; needs cost limits', 'Apollo Federation, GitHub GraphQL API'],
      ['**Service mesh (east-west)**', 'mTLS, retries, routing between services', 'Internal service-to-service traffic', 'Operational complexity; not a public API front', 'Istio, Linkerd'],
    ],
  },
  decisions: [
    {
      title: 'Keep the gateway thin',
      hook: 'Gateways attract logic because every request passes through them.',
      body: [
        'Put in the gateway what is the same for every API and needs no domain knowledge: TLS termination, authentication (verifying a token), coarse authorisation (scopes), quotas, routing, request size limits, observability headers. Keep out business rules, per-entity authorisation ("can this user edit this document?") and data transformations that encode domain logic.',
        'Logic in the gateway means every change to a service needs a gateway deploy owned by another team, and a bug in it breaks every API at once.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Belongs in gateway', points: ['TLS, token verification', 'quotas, size limits', 'routing, canaries', 'request ids, access logs'], tone: 'ok' },
          { name: 'Belongs in services', points: ['per-entity authorisation', 'business validation', 'domain transforms', 'aggregation (in a BFF)'], tone: 'warn' },
        ],
        caption: 'The gateway knows who is calling; the service decides what they may do.',
      },
      insight: 'Services should still authorise every request. Edge authentication verifies identity; trusting the gateway alone fails as soon as someone reaches a service by another path.',
    },
    {
      title: 'Aggregation goes in a BFF, not the edge gateway',
      hook: 'A mobile screen needing 6 calls is real, but the edge gateway is the wrong place to fix it.',
      body: [
        'Aggregation is client-specific: the mobile home screen wants a different shape from the web page. A BFF owned by the client team composes calls in parallel, trims payloads and can ship with the app. The edge gateway stays generic.',
        'GraphQL is the self-service version: clients ask for exactly the fields they need, at the cost of query-cost analysis and per-field resolution performance.',
      ],
      insight: 'A useful test: if a change to one screen needs a gateway change, logic has leaked into the gateway.',
    },
    {
      title: 'Treat gateway config as a production deploy',
      hook: 'Routing rules, WAF rules and plugins change more often than code, and reach every request.',
      body: [
        'Config pushes need the same safety as code: validation, canary to a small share of traffic or one cell, automated rollback on error rate, and the ability to revert in seconds. Cloudflare\'s 2 July 2019 outage came from a WAF rule with a regex that backtracked catastrophically; it was pushed globally at once and drove CPU to 100% across the edge.',
        'Split the gateway into cells (per region, per tenant group, or per domain) so a bad config or noisy tenant affects a fraction of traffic.',
      ],
      insight: 'Most gateway outages are self-inflicted config changes, not traffic. Invest in staged rollout before more capacity.',
    },
    {
      title: 'Timeouts and retries at the edge',
      hook: 'The gateway sees the client\'s budget; services do not.',
      body: [
        'Set a per-route timeout that fits the client budget, and pass a deadline downstream (for example a header with the remaining time) so services stop work the client has abandoned. Retry only idempotent requests, at most once, with a retry budget (say ≤ 10% extra traffic) so a struggling service is not hit by 2–3× its load.',
        'Managed gateways impose their own limits: AWS API Gateway REST APIs default to a 29 s integration timeout and a 10 MB payload, which makes them unsuitable for large uploads (use pre-signed S3 URLs) or long-polling.',
      ],
      insight: 'Retries at the gateway multiply with retries in every service below it: 3 layers × 3 attempts is 27 calls. Retry at one layer.',
    },
    {
      title: 'Versioning and deprecation at the edge',
      hook: 'Public APIs live for years; the gateway is where versions meet.',
      body: [
        'Route versions (path `/v2`, header or dated versions like Stripe\'s) to the right backend or translation layer. Record which keys call deprecated versions so you can contact them, and add `Deprecation` and `Sunset` headers well before removal.',
      ],
      insight: 'Stripe pins each account to the API version current when it first called, and translates responses for older versions, so it rarely breaks clients. The cost is maintaining those translations.',
    },
  ],
  evolution: [
    { scale: 'Monolith', design: 'Load balancer plus the app\'s own middleware for auth and limits; no gateway.', trigger: 'Several services exposed publicly, each reimplementing auth and quotas differently.' },
    { scale: 'Few services', design: 'One managed or self-hosted gateway: TLS, JWT verification, per-key quotas, path routing.', trigger: 'Mobile and web need different payloads; gateway accumulating aggregation code.' },
    { scale: 'Many teams', design: 'Thin edge gateway plus BFFs per client; teams own routes via config-as-code with review and policy checks.', trigger: 'Config changes cause incidents; one tenant or route degrades all.' },
    { scale: 'Global platform', design: 'Cellular gateways per region or domain, staged config rollout, service mesh for east-west traffic, GraphQL or BFFs for composition.', trigger: 'Cross-region latency and data residency push routing decisions to the edge (geo routing, tenant pinning).' },
  ],
  failures: [
    { name: 'Bad config pushed everywhere', symptom: 'All APIs fail or slow at once right after a change.', detect: 'Error rate correlated with config deploy timestamps; per-route health.', mitigate: 'Validation, canary by cell, automatic rollback, fast revert path that does not depend on the broken system.' },
    { name: 'Slow upstream exhausts the gateway', symptom: 'Gateway connections or workers fill up; unrelated routes start timing out.', detect: 'Active upstream connections and pending requests per route; latency by route.', mitigate: 'Per-route timeouts and connection limits (bulkheads), circuit breakers, load shedding.' },
    { name: 'Retry storm', symptom: 'Upstream load doubles or triples during a partial failure.', detect: 'Retry rate vs original request rate; upstream RPS above edge RPS.', mitigate: 'Retry budgets, idempotent-only retries, a single retrying layer.' },
    { name: 'Auth dependency outage', symptom: 'Every authenticated request fails because the token introspection or key lookup service is down.', detect: 'Auth call latency and errors; 401/5xx spike across all routes.', mitigate: 'Verify signed JWTs locally with cached JWKS; cache API-key lookups with a short TTL.' },
    { name: 'Gateway bypass', symptom: 'Services reachable directly without auth or quotas.', detect: 'Traffic to services not originating from gateway addresses; security scans.', mitigate: 'Network policy that only admits the gateway, mTLS identities, services still authorise.' },
  ],
  numbers: [
    { label: 'Gateway proxy overhead (self-hosted, e.g. Envoy/Kong)', value: '~0.5–5 ms p99', note: 'more with plugins and auth calls' },
    { label: 'AWS API Gateway default throttle', value: '10,000 req/s per region', note: '5,000 burst; per account, raisable' },
    { label: 'AWS API Gateway REST integration timeout', value: '29 s' },
    { label: 'AWS API Gateway payload limit', value: '10 MB' },
    { label: 'Local JWT verification (RS256/ES256)', value: '~tens of µs', note: 'vs ~1–5 ms for a remote introspection call' },
    { label: 'Cloudflare 2 July 2019 global WAF outage', value: '~27 minutes', note: 'one regex rule pushed everywhere' },
    { label: 'Retry amplification across 3 layers × 3 attempts', value: 'up to 27×' },
  ],
  capacity: {
    question: 'A public API peaks at 150k req/s with TLS, JWT verification, per-key quotas and routing at the gateway. How many gateway instances, and what headroom?',
    steps: [
      'Per-core throughput: TLS with session resumption plus local JWT verification and routing, roughly 3–5k req/s per vCPU for a typical Envoy or NGINX-based gateway; assume 4k.',
      'Cores at peak: 150k / 4k ≈ 38 vCPUs.',
      'Headroom: target ≤ 50% CPU at peak so a zone failure (losing a third of capacity across 3 zones) and spikes still fit: ~76 vCPUs.',
      'Instances: 8-vCPU nodes → ~10 instances, spread across 3 zones (4 per zone, 12 total for even spread).',
      'Quota checks: 150k Redis calls/s → a small Redis cluster, or local buckets with batched sync.',
    ],
    answer: 'About 12 eight-core instances across three zones, sized at ≤ 50% CPU at peak. The gateway itself is cheap; the real design work is keeping its dependencies (auth, quota store) off the critical path or highly available.',
  },
  pitfalls: [
    { trap: 'Putting aggregation and business rules in the edge gateway.', better: 'Keep the gateway thin; use BFFs or GraphQL for composition and let services own domain logic.' },
    { trap: '"The gateway authenticates, so services trust all requests."', better: 'Services still authorise and only accept traffic from the gateway over mTLS.' },
    { trap: 'One global gateway with globally pushed config.', better: 'Cells by region or domain, with staged config rollout and fast rollback.' },
    { trap: 'Retries at gateway, service and client.', better: 'Retry at one layer with a budget; pass deadlines downstream.' },
  ],
  interview: [
    {
      q: 'What belongs in an API gateway, and what does not?',
      a: 'Cross-cutting concerns that are the same for every API and need no domain knowledge: TLS termination, authentication, coarse scope checks, quotas, request limits, routing, canaries and observability. Business logic, per-entity authorisation and client-specific aggregation stay out: they couple every service to the gateway\'s deploy and team. Aggregation goes in a BFF or GraphQL layer owned by the client team.',
      followUps: ['Where does request validation (schema checks) go?', 'How do you stop the gateway accumulating logic over time?'],
      seniorSignal: 'Draws a clear line based on ownership and blast radius, not just features.',
    },
    {
      q: 'API gateway vs load balancer vs service mesh: how do they differ?',
      a: 'A load balancer spreads connections across healthy instances of one service (L4 or L7). A gateway is an L7 front door for many services with API concerns: identity, quotas, versioning, routing by path. A service mesh handles east-west traffic between services with sidecars or node proxies: mTLS, retries, traffic splitting. A large system often has all three: an LB in front of gateway instances, the gateway for north-south API traffic, and a mesh inside.',
      followUps: ['Could the mesh ingress replace the gateway?', 'Where should retries live?'],
      seniorSignal: 'Separates north-south from east-west and explains why they coexist.',
    },
    {
      q: 'A config change at the gateway took down all APIs. How do you prevent a repeat?',
      a: 'Treat config as code: schema validation and policy checks in CI, tests for regex cost and route conflicts, then a staged rollout to one cell or a small percentage with automatic rollback on error-rate or latency regressions. Split the gateway into cells so a bad change has a bounded blast radius, and make sure rollback does not depend on the system that just broke. Cloudflare\'s 2019 regex outage is the classic example of a global push without staging.',
      followUps: ['How fast should rollback be?', 'How do you allow teams to self-serve safely?'],
      seniorSignal: 'Focuses on blast radius and staged rollout rather than just "more testing".',
    },
    {
      q: 'The auth service the gateway calls is slow. Every API is slow. Fix it.',
      a: 'Remove the remote call from the hot path: use signed JWTs verified locally against cached public keys (JWKS refreshed in the background), with short token lifetimes so revocation lag is bounded. For opaque API keys, cache lookups for a short TTL with negative caching. Add a tight timeout and circuit breaker on any remaining remote check, and decide whether to fail open (only for low-risk routes) or closed.',
      followUps: ['How do you revoke a token before it expires?', 'What TTL would you choose for cached keys?'],
      seniorSignal: 'Moves the dependency off the critical path and states the revocation trade-off.',
    },
    {
      q: 'Mobile clients make 8 calls to render the home screen over a slow network. Options?',
      a: 'Add a mobile BFF that fans out to the 8 services in parallel inside the data centre and returns one trimmed response; latency drops from 8 mobile round trips (or several sequential ones) to one. Alternatively a GraphQL layer lets the client request exactly the fields it needs. I would not put this aggregation in the shared edge gateway, because it is specific to one client and changes with its UI.',
      followUps: ['How does the BFF handle one slow downstream?', 'Who owns the BFF?'],
      seniorSignal: 'Picks BFF or GraphQL for composition and keeps the edge gateway generic.',
    },
  ],
  takeaways: [
    'Keep the gateway **thin**: identity, quotas, routing and observability, not business logic.',
    'Edge **authentication** does not replace service **authorisation**.',
    'Do **aggregation** in a BFF or GraphQL layer owned by the client team.',
    'Gateway **config is a deploy**: validate, canary by cell, roll back fast.',
    'Retry at **one layer** with a budget and propagate deadlines.',
    'Keep **auth and quota dependencies** off the hot path: local JWT checks, cached keys, local buckets.',
  ],
};

export default d;
