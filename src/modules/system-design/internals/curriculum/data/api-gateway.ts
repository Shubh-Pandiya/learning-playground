import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'api-gateway',
  eli5: {
    analogy: 'The reception desk of a big office building',
    story: [
      'A big office building has hundreds of departments but only one front entrance. Visitors do not wander the corridors looking for the right room. They stop at reception first.',
      'The receptionist checks your ID badge, looks up who you came to see and sends you to the right floor. They turn away people with no appointment. They also stop one company from sending fifty couriers in a minute, so the lifts stay free for everyone else.',
      'Sometimes the receptionist does more. They collect three parcels from three departments and hand you one bag. Or they translate your request into the form a department understands.',
      'An API gateway is that reception desk for your services. Every outside request enters through it. It checks identity, enforces limits, picks the right service and reshapes requests, so each service can focus on its own job. Without it, every service must rebuild these checks and every client must know your internal layout.',
    ],
    mapping: [
      {
        everyday: 'The single front entrance',
        technical: 'One public hostname and TLS endpoint, such as `api.example.com`, in front of many internal services.',
      },
      {
        everyday: 'Checking the ID badge',
        technical: '**Authentication**: verifying an API key, a JWT signature or a client certificate before any service sees the request.',
      },
      {
        everyday: 'The directory of who sits on which floor',
        technical: 'The **route table**: host, path, method and header rules that map `/orders/*` to the orders service.',
      },
      {
        everyday: 'Limiting couriers per company',
        technical: '**Rate limits and quotas** per API key, user or tenant, answered with HTTP `429` when exceeded.',
      },
      {
        everyday: 'Collecting parcels into one bag',
        technical: '**Aggregation** (API composition): one client call fans out to several services and returns one combined response.',
      },
      {
        everyday: 'Translating a visitor’s request',
        technical: '**Transformation and protocol translation**: rewriting headers or bodies, or turning JSON over HTTP into gRPC.',
      },
    ],
    terms: [
      { term: 'North-south traffic', means: 'Requests that enter from outside clients into your system. The gateway handles these.' },
      { term: 'East-west traffic', means: 'Calls between your own services inside the system. A service mesh usually handles these.' },
      { term: 'JWT (JSON Web Token)', means: 'A signed token that carries claims such as user id and expiry, which anyone with the public key can verify.' },
      { term: 'JWKS', means: 'A JSON Web Key Set: the identity provider’s published list of public keys used to verify JWT signatures.' },
      { term: 'Token introspection', means: 'Asking the identity provider "is this opaque token valid, and for whom?" on a network call (RFC 7662).' },
      { term: 'Filter chain', means: 'The ordered list of steps (auth, limits, transforms) every request passes through inside the gateway.' },
      { term: 'Canary', means: 'Sending a small share of traffic to a new version first, to catch problems before everyone gets it.' },
      {
        term: 'BFF (Backend for Frontend)',
        means: 'A small gateway built for one kind of client, such as the iOS app, shaped to exactly what that client needs.',
      },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One authenticated API call through the gateway',
      alt: 'A client connects through an L4 load balancer to the gateway. The gateway ends TLS, parses HTTP, matches a route, runs cheap rejections and a local rate limit, verifies the JWT with cached keys, checks a global quota in Redis and an authorization service, transforms the request, forwards it on a pooled connection to the service, then adds headers, logs and records metrics on the way back.',
      art: `
 Client     L4 LB     API gateway              Services
   |==TLS====>|======>| 1 end TLS, parse HTTP
   |          |       | 2 match route: host + path
   |          |       | 3 cheap rejects: CORS, size
   |          |       | 4 local token bucket, no I/O
   |          |       | 5 verify JWT (cached JWKS)
   |          |       | 6 global quota ----> [Redis]
   |          |       | 7 authz hook ------> [OPA]
   |          |       | 8 strip/add headers, transcode
   |          |       |--9 pooled conn---> [orders]
   |          |       |<-----200---------- [orders]
   |<=========|=======| 10 log, RED metrics, trace
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The route table is usually compiled into a **prefix tree (radix trie)** keyed by host then path segments, with regex routes checked last because they are slow. Some gateways use first-match order (Envoy checks routes in listed order), others longest-prefix match (NGINX `location` prefixes). Knowing which one you run decides whether a new route can be hidden by an older broad one.',
      },
      {
        layer: 'CPU',
        detail:
          'Typical per-request costs (approximations): HTTP parsing and routing are microseconds; an RSA-2048 signature **verify** is roughly tens of microseconds, while an ECDSA P-256 verify costs somewhat more. Full TLS handshakes cost the most, which is why keep-alive matters. Lua, WebAssembly or JavaScript plugins add their own cost per request.',
      },
      {
        layer: 'Memory',
        detail:
          'A gateway should **stream** bodies, not buffer them. Any filter that must see the whole body (body transforms, request signing, some WAF rules, gRPC-JSON transcoding) holds it in memory, so a few thousand concurrent 10 MB uploads can need tens of GB. Cap body size per route. JWKS keys, route tables and local counters are small by comparison.',
      },
      {
        layer: 'Network',
        detail:
          'Every request uses two connections: client to gateway and gateway to service. Upstream connections are pooled per service and per worker, often HTTP/2 so many requests share one connection. Calls to side services (rate-limit store, authz, introspection) add round trips on the critical path, so each needs a tight timeout and a decision for what happens when it fails.',
      },
      {
        layer: 'Protocol',
        detail:
          'The gateway sets the trust headers services rely on: `X-Forwarded-For` / `Forwarded` (RFC 7239) for the client IP, a `traceparent` header for tracing, and identity headers such as `x-user-id` taken from the verified token. It must **remove** any copy of these headers that the client sent, or services will trust a forged value.',
      },
      {
        layer: 'Control plane',
        detail:
          'Routes, plugins, keys and limits come from a control plane: declarative files in Git, Kubernetes Gateway API objects, or an admin API with a database (Kong, Apigee). Changes are validated, versioned and pushed to every node. Data-plane nodes keep serving from the last good config if the control plane is down.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Where the gateway sits (topologies)',
      intro:
        'The first design choice is **how many gateways and who owns them**. One shared edge is simple but couples every team to it. BFFs, federation and domain gateways split ownership; a mesh handles internal calls. Real systems usually combine two or three of these.',
      strategies: [
        {
          name: 'Single edge gateway (centralised)',
          plain: 'One gateway fleet handles every outside request for every service.',
          how: [
            'Put a fleet of identical gateway nodes behind an L4 load balancer or anycast IP.',
            'Keep one route table for all public APIs, owned by a platform team.',
            'Run shared filters once: TLS, auth, rate limits, logging, CORS.',
            'Services trust the gateway’s identity headers and are not reachable from outside.',
          ],
          diagram: {
            title: 'One front door for all services',
            alt: 'Web, mobile and partner clients all call one gateway, which routes by path to the orders, users and payments services.',
            art: `
  web ----.
  mobile --+--> [ edge gateway ] --/orders--> [orders]
  partner -'       one config    --/users---> [users]
                                 --/pay-----> [payments]
`,
          },
          pros: [
            'One place to enforce security and quotas consistently.',
            'Clients see one stable API while services move or split behind it.',
            'Simple to operate when the number of teams is small.',
          ],
          cons: [
            'Every team’s change goes through one config and one release, which slows teams down.',
            'A bad route or plugin change affects every API at once (big blast radius).',
            'Generic responses force mobile and web clients to make many calls.',
          ],
          useCases: ['Startups and mid-size products with a handful of teams.', 'Public partner APIs with one set of keys and plans.'],
          avoidWhen: 'Avoid it as the only layer when dozens of teams ship independently and fight over one config file.',
        },
        {
          name: 'Backend for Frontend (BFF)',
          plain: 'Build a separate small gateway for each kind of client, shaped to what that client screen needs.',
          how: [
            'Create one BFF per experience: `web-bff`, `ios-bff`, `partner-api`.',
            'The team that owns the client also owns its BFF.',
            'Each BFF calls the shared services and returns exactly the fields its screens use.',
            'Shared concerns (TLS, auth, limits) stay in an edge gateway in front of the BFFs.',
          ],
          diagram: {
            title: 'One backend per client type',
            alt: 'The web app calls a web BFF and the mobile app calls a mobile BFF. Both BFFs call the same shared services but return different response shapes.',
            art: `
  [web app] ---> [web BFF] ----.
                                +--> [catalog] [cart]
  [iOS app] ---> [mobile BFF] -'     [users]  [prices]
                  small payloads,
                  1 call per screen
`,
          },
          pros: [
            'Mobile gets small payloads and one call per screen, saving radio time and battery.',
            'Client teams change their BFF without waiting for a central team.',
            'Different clients can evolve at different speeds.',
          ],
          cons: [
            'Logic gets duplicated across BFFs unless shared pieces move into services.',
            'More deployables to run, monitor and secure.',
            'Business rules can leak into BFFs and become hard to find.',
          ],
          useCases: [
            'Separate web, iOS and Android apps with different screens.',
            'A public partner API that must stay stable while the internal app API changes.',
          ],
          avoidWhen: 'Avoid it when you have one client type, or when the BFFs would just copy the same calls with no shaping.',
        },
        {
          name: 'GraphQL gateway and federation',
          plain: 'Clients send one GraphQL query; the gateway splits it into parts and asks each owning service for its part.',
          how: [
            'Each domain team publishes a GraphQL **subgraph** for the types and fields it owns.',
            'A composition step merges subgraphs into one **supergraph** schema and checks for conflicts.',
            'The gateway (router) builds a **query plan**: which subgraph to call, in what order, with which keys.',
            'It fetches entity fields from each subgraph and stitches one response.',
          ],
          diagram: {
            title: 'Federated query plan',
            alt: 'A client sends one query for a movie with its title and reviews. The router asks the movie subgraph for the title, then the reviews subgraph for reviews using the movie id, and returns one combined result.',
            art: `
  client: { movie(id:7) { title reviews { stars } } }
              |
          [ router ]  query plan
            |  1 fetch title ---------> [movies subgraph]
            |  2 fetch reviews(id 7) -> [reviews subgraph]
            '--> one JSON response, both parts merged
`,
          },
          pros: [
            'Clients ask for exactly the fields they need in one round trip.',
            'Each team owns its part of the schema; the gateway composes it.',
            'Schema checks catch breaking changes before deploy.',
          ],
          cons: [
            'One innocent-looking query can fan out to many services; you need depth and cost limits.',
            'HTTP caching by URL does not work for POSTed queries without extra work (persisted queries).',
            'Query planning and N+1 problems need careful batching (data loaders).',
          ],
          useCases: [
            'Many client screens reading one connected graph (catalog, user, reviews).',
            'Large orgs where many teams contribute fields to shared types.',
          ],
          avoidWhen: 'Avoid it for simple CRUD or file-transfer APIs, or when teams cannot maintain schema ownership rules.',
        },
        {
          name: 'Two-tier gateways (edge plus domain gateways)',
          plain: 'A thin shared edge does security for everyone, then hands each request to a gateway owned by one business domain.',
          how: [
            'The edge tier does TLS, DDoS rules, authentication and coarse limits only.',
            'It routes by a top-level prefix (`/payments/*`) to that domain’s own gateway.',
            'Each domain gateway owns its detailed routes, transforms and per-endpoint limits.',
          ],
          diagram: {
            title: 'Shared edge, owned domains',
            alt: 'The edge gateway handles TLS and authentication and routes by prefix to a payments gateway and a catalog gateway. Each domain gateway routes to its own services.',
            art: `
                  [ edge: TLS, authN, coarse limits ]
                     | /payments/*        | /catalog/*
                     v                    v
             [payments gw]          [catalog gw]
              |        |             |        |
          [charge] [refund]      [search] [items]
`,
          },
          pros: [
            'Security stays central while route changes stay with the owning team.',
            'A domain’s bad config affects only that domain.',
            'Each tier can scale and deploy on its own schedule.',
          ],
          cons: ['An extra hop adds latency (typically sub-millisecond to a few ms).', 'Two places to debug, and timeouts must be budgeted across both tiers.'],
          useCases: [
            'Large companies with many domains and a central platform team.',
            'Kubernetes setups where a shared Gateway delegates routes to team namespaces.',
          ],
          avoidWhen: 'Avoid it for small systems where one config is easy to own; the extra tier is pure cost.',
        },
        {
          name: 'Sidecar service mesh (east-west)',
          plain: 'Put a small proxy next to every service so service-to-service calls get the same routing, retries and security as edge calls.',
          how: [
            'Each pod or VM runs a proxy (usually Envoy) that intercepts its inbound and outbound traffic.',
            'A control plane (such as Istio) pushes routes, certificates and policies to every proxy.',
            'Proxies use mTLS between services, balance per request and emit uniform metrics.',
            'The edge gateway still handles outside traffic; the mesh handles inside traffic.',
          ],
          diagram: {
            title: 'Gateway for outside, mesh for inside',
            alt: 'Outside requests enter the edge gateway. Inside, each service has a sidecar proxy, and services talk to each other through their sidecars with mutual TLS.',
            art: `
  outside --> [edge gateway]
                    |
         [orders | proxy] ==mTLS==> [proxy | stock]
                    ||
                 ==mTLS==> [proxy | payments]
     control plane pushes routes + certs to all proxies
`,
          },
          pros: [
            'Uniform mTLS, retries, timeouts and telemetry for internal calls, with no library per language.',
            'Gradual rollouts and traffic splits also work between internal services.',
          ],
          cons: [
            'One extra proxy per pod: more memory, CPU and a small latency per hop.',
            'A large control plane to operate and upgrade.',
            'Not a replacement for an edge gateway’s API keys, quotas and developer portal.',
          ],
          useCases: ['Many microservices needing zero-trust mTLS between them.', 'Istio sidecar mode, which configures an Envoy proxy next to each workload.'],
          avoidWhen: 'Avoid it when you have a few services that a shared library or a simple internal load balancer already covers.',
        },
      ],
    },
    {
      name: 'Identity at the edge (authentication and authorisation)',
      intro:
        'Checking **who is calling** and **what they may do** is the gateway’s most valuable job. The options trade latency against how quickly you can revoke access, and how much the identity provider is on the hot path.',
      strategies: [
        {
          name: 'API keys',
          plain: 'Each client sends a long secret string; the gateway looks it up to know which customer and plan it belongs to.',
          how: [
            'Issue a random key per client app; store only its hash.',
            'Client sends it in a header such as `x-api-key`.',
            'Gateway hashes it, looks it up in a local cache or store, and attaches the customer and plan.',
            'Quotas and billing use the key as the identity.',
          ],
          diagram: {
            title: 'Key lookup',
            alt: 'A client sends an API key header. The gateway hashes it, finds the customer and plan in its cache, and forwards the request with a customer id header.',
            art: `
  x-api-key: sk_live_9f..  --> [gateway]
                                  | sha256(key)
                                  v
                       cache/store: acme, plan=pro
                                  |
            forward + x-customer-id: acme --> [service]
`,
          },
          pros: ['Simple for server-to-server partners and public APIs.', 'Natural unit for quotas, billing and revoking one integration.'],
          cons: [
            'Identifies an application, not a user; no fine-grained scopes on its own.',
            'Keys leak into code repos and logs and must be rotated.',
            'Needs a lookup (cached) on every request.',
          ],
          useCases: ['Public data APIs and partner integrations with usage plans.', 'Identifying the calling app before a user logs in.'],
          avoidWhen: 'Avoid it as the only control for user data in browsers or mobile apps, where the key can be extracted.',
        },
        {
          name: 'JWT local validation (JWKS)',
          plain: 'The gateway checks a signed token itself with the identity provider’s public key, with no network call per request.',
          how: [
            'Fetch the provider’s JWKS once and cache it; refresh on a timer and when an unknown `kid` (key id) appears.',
            'Split the token, check the signature with the key named by `kid`, and reject `alg: none` or unexpected algorithms.',
            'Check `exp`, `nbf` with a small clock-skew leeway, plus `iss` and `aud`.',
            'Copy trusted claims (such as `sub`, scopes) into headers for the service.',
          ],
          diagram: {
            title: 'Verify locally with cached keys',
            alt: 'The gateway caches the identity provider public keys. Each request token is verified locally: signature, expiry, issuer and audience. Only a key refresh talks to the identity provider.',
            art: `
  [IdP] --JWKS (every few min)--> [gateway key cache]
                                        |
  Bearer eyJ..  --> verify sig(kid) ----+
                    exp/nbf +- leeway
                    iss, aud match?  --> 200 / 401
  no IdP call per request
`,
          },
          pros: [
            'Fast: microseconds of CPU per request in typical setups.',
            'The IdP is off the hot path, so its outage does not stop traffic until keys expire.',
          ],
          cons: [
            'A token stays valid until `exp` even after logout or a stolen-token report, unless you add a denylist.',
            'Key rotation must publish new keys before signing with them, or you get a wave of 401s.',
            'Big tokens with many claims add header bytes to every request.',
          ],
          useCases: ['User-facing APIs with OIDC login.', 'Envoy `jwt_authn` filter with `remote_jwks` and a key cache duration.'],
          avoidWhen: 'Avoid long-lived JWTs when you must revoke access within seconds; use short expiry plus refresh tokens, or introspection.',
        },
        {
          name: 'OAuth 2.0 token introspection',
          plain: 'The token is a random reference; the gateway asks the authorisation server whether it is active and what it allows.',
          how: [
            'Client sends an opaque access token.',
            'Gateway POSTs it to the provider’s introspection endpoint (RFC 7662) with its own credentials.',
            'Provider answers `active: true/false` plus scope, client and expiry.',
            'Gateway caches positive answers briefly (for example 30–60 s) to cut load.',
          ],
          diagram: {
            title: 'Ask the issuer every time (or cache briefly)',
            alt: 'The gateway receives an opaque token and asks the authorization server to introspect it. The server replies active with scopes. The gateway caches the answer for a short time.',
            art: `
  Bearer 8f3a..  --> [gateway] --POST /introspect--> [AS]
                        ^      <--active:true,scope--'
                        |
                 cache 30 s  (revocation delay <= 30 s)
`,
          },
          pros: ['Revocation takes effect immediately (or within the cache TTL).', 'Tokens reveal nothing if leaked from logs; they are just references.'],
          cons: [
            'A network round trip on uncached requests (the lab shows a few ms p50 and a long tail).',
            'The authorisation server becomes a hot dependency that must scale with traffic.',
            'Caching brings back a revocation delay equal to the TTL.',
          ],
          useCases: ['Banking and admin APIs needing instant revocation.', 'Opaque tokens issued by a central OAuth server.'],
          avoidWhen: 'Avoid uncached introspection at high request rates; the provider becomes your bottleneck.',
        },
        {
          name: 'Mutual TLS (client certificates)',
          plain: 'The client proves who it is with its own certificate during the TLS handshake, before any HTTP is sent.',
          how: [
            'Issue each client a certificate from a CA you control.',
            'The gateway requests and validates the client cert against that CA, plus revocation and expiry.',
            'Map the cert subject or SAN to a client identity and forward it in a header.',
            'Optionally bind tokens to the cert (RFC 8705) so a stolen token alone is useless.',
          ],
          diagram: {
            title: 'Both sides show certificates',
            alt: 'During the TLS handshake the gateway presents its certificate and the client presents its certificate. The gateway checks the client certificate against a trusted CA and maps it to a partner identity.',
            art: `
  partner                    gateway
    |---ClientHello------------->|
    |<--server cert, CertRequest-|
    |---client cert + proof----->| check CA, expiry
    |<========= TLS up =========>| subject -> partner-17
`,
          },
          pros: ['Strong identity that cannot be copied from a header.', 'Rejects unknown clients before any HTTP parsing.'],
          cons: [
            'Certificate issuing, rotation and revocation are operational work.',
            'Breaks if a TLS-terminating proxy sits between client and gateway, unless the cert is forwarded.',
            'Hard for browsers and consumer apps.',
          ],
          useCases: ['B2B and banking partner APIs with a small number of known clients.', 'Service-to-service identity in meshes.'],
          avoidWhen: 'Avoid it for public consumer clients that cannot manage certificates.',
        },
        {
          name: 'External authorisation (ext_authz / OPA)',
          plain: 'The gateway asks a separate policy service "may this caller do this action?" before forwarding.',
          how: [
            'After authentication, the gateway sends request facts (path, method, claims) to an authz service.',
            'The service evaluates policies, for example Open Policy Agent rules, and returns allow or deny.',
            'Set a short timeout and decide fail-open or fail-closed per route.',
            'Cache allow decisions only when policies allow it.',
          ],
          diagram: {
            title: 'Policy decision outside the gateway',
            alt: 'The gateway sends the caller identity and the requested action to a policy service. The policy service answers allow or deny, and the gateway forwards or returns 403.',
            art: `
  [gateway] --{sub:u42, POST /refunds}--> [OPA / authz]
      ^                                        |
      '------------- allow | deny -------------'
      allow -> forward      deny -> 403
      timeout 250 ms -> fail closed on money routes
`,
          },
          pros: ['Policies change without redeploying the gateway or services.', 'One audited place for complex rules (roles, tenants, time of day).'],
          cons: ['Another network call on the hot path.', 'If the authz service is down you must choose: let everyone in or block everyone.'],
          useCases: ['Multi-tenant SaaS with per-tenant roles.', 'Envoy `ext_authz` filter calling OPA or a custom service.'],
          avoidWhen: 'Avoid it for simple scope checks that local JWT claims already answer.',
        },
      ],
    },
    {
      name: 'Traffic control and safe releases',
      intro:
        'The gateway sees every request, so it is the natural place to **limit abuse** and to **move traffic gradually** between versions. These strategies decide who gets served and which version answers.',
      strategies: [
        {
          name: 'Rate limiting and quotas at the gateway',
          plain: 'Count requests per key, user or tenant and reject the extra ones with `429` once a limit is reached.',
          how: [
            'Pick the key from a trusted source: API key, verified `sub`, tenant id; avoid raw client IP behind NAT.',
            'Local limit: a token bucket per node, no I/O, for coarse protection.',
            'Global limit: a shared counter (Redis or a rate-limit service) for exact per-tenant quotas.',
            'Return `429` with `Retry-After` and remaining-quota headers.',
          ],
          diagram: {
            title: 'Local first, then global',
            alt: 'Each gateway node first checks a local token bucket. Requests that pass then check a shared counter in Redis for the tenant quota. Requests over either limit get 429.',
            art: `
  req --> [node local bucket] --over--> 429
               | ok
               v
          [Redis: tenant acme = 97/100 per s]
               | ok            | over
               v               v
           forward           429 + Retry-After
`,
          },
          pros: ['Protects services from abusive or buggy clients.', 'Enforces paid plans and fair sharing between tenants.'],
          cons: [
            'Per-node limits split by node count and go wrong when traffic is uneven (the lab rejects 50% of a legal tenant).',
            'Global counters add a store call per request and a new failure mode.',
          ],
          useCases: ['Public APIs with plans (free 10 req/s, pro 100 req/s).', 'Protecting login endpoints from credential stuffing.'],
          avoidWhen: 'Avoid using it as your only overload protection; services still need their own concurrency limits and load shedding.',
        },
        {
          name: 'Weighted canary routing',
          plain: 'Send a small, chosen share of traffic (say 5%) to the new version and the rest to the old one.',
          how: [
            'Define two backends for one route with weights, for example 95 and 5.',
            'Prefer hashing a stable id (user or session) into buckets so each user stays on one version.',
            'Watch the canary’s error rate and latency against the baseline.',
            'Step the weight up (5, 25, 50, 100) or roll back to 0 automatically.',
          ],
          diagram: {
            title: '95 / 5 split, sticky per user',
            alt: 'The gateway hashes each user id into 10,000 buckets. Buckets below 500 go to version 2, the rest to version 1, so about 5% of users see the new version and always the same one.',
            art: `
  hash(user) % 10000
      |
      +-- < 500  (5%) ---> [orders v2]  canary
      '-- >= 500 (95%) --> [orders v1]  stable
  compare: 5xx rate, p99, business metric
`,
          },
          pros: ['Limits the blast radius of a bad release to a small share.', 'Rollback is a config change, not a redeploy.'],
          cons: [
            'Random per-request splits make users bounce between versions (the lab shows 64% of users seeing both).',
            'Low canary traffic gives noisy metrics; small regressions hide.',
            'Both versions must work with the same database schema.',
          ],
          useCases: ['Progressive delivery, where a controller raises the weight step by step.', 'Kubernetes Gateway API `HTTPRoute` `backendRefs` weights.'],
          avoidWhen: 'Avoid it when the change is a breaking schema or protocol change that old and new versions cannot share.',
        },
        {
          name: 'Header and cookie based routing (dark launch)',
          plain: 'Send requests that carry a special header or cookie to a different version, so only chosen people try it.',
          how: [
            'Add a route rule matching, for example, `x-canary: 1` or `cookie: beta=on`.',
            'Put that rule **before** the default route.',
            'Staff, testers or beta customers get the header set by the app or a feature-flag service.',
          ],
          diagram: {
            title: 'Route by header',
            alt: 'Requests with the header x-canary equal to 1 go to version 2. All other requests go to version 1.',
            art: `
  GET /orders  x-canary: 1  --> rule 1 match --> [v2]
  GET /orders  (no header)  --> rule 2 default -> [v1]
  rule order matters: specific rules first
`,
          },
          pros: ['Exact control over who sees the new version.', 'Great for internal testing in production before any public traffic.'],
          cons: ['Testers are not a random sample of real users.', 'Clients can set the header themselves unless the gateway strips and re-adds it.'],
          useCases: ['Employee dogfooding.', 'Beta programs for specific tenants.'],
          avoidWhen: 'Avoid it as proof of safety for everyone; follow it with a weighted canary on real traffic.',
        },
        {
          name: 'Request mirroring (shadow traffic)',
          plain: 'Copy live requests to a new version in the background and throw its answers away, so you can test it with real traffic safely.',
          how: [
            'The gateway forwards each request to the primary as usual.',
            'It also sends a copy (often a sampled share) to the shadow backend, without waiting for it.',
            'The shadow’s response is discarded; you compare its errors, latency or outputs offline.',
          ],
          diagram: {
            title: 'Fire-and-forget copy',
            alt: 'The gateway sends each request to the primary version, whose response goes back to the client. A copy goes to the shadow version, whose response is dropped.',
            art: `
  client --> [gateway] -------> [v1 primary] --> response
                 |
                 '--copy 10%--> [v2 shadow]  --> dropped
  only safe for reads or with side effects disabled
`,
          },
          pros: ['Tests a new version with real request shapes and volume.', 'No user ever sees a shadow error.'],
          cons: ['Writes would happen twice: charges, emails, inventory. Shadows must not cause side effects.', 'Doubles load for the mirrored share.'],
          useCases: ['Validating a rewritten search or pricing service on reads.', 'Envoy `request_mirror_policies`, Istio mirroring.'],
          avoidWhen: 'Avoid it for non-idempotent writes unless the shadow writes to an isolated sandbox.',
        },
      ],
    },
    {
      name: 'Request and response shaping',
      intro:
        'Gateways can change requests on the way in and responses on the way out. This decouples clients from services, but every piece of logic here is code in a shared, critical component, so keep it **thin**.',
      strategies: [
        {
          name: 'Request aggregation (API composition)',
          plain: 'One client call is turned into several service calls in parallel, and the results are merged into one response.',
          how: [
            'Define a composite route such as `GET /home`.',
            'Fan out in parallel to the services it needs (profile, feed, cart).',
            'Give each call its own timeout; return partial data with a flag if an optional part is late.',
            'Merge and return one payload.',
          ],
          diagram: {
            title: 'Fan out, then merge',
            alt: 'A client calls the home endpoint once. The gateway calls profile, feed and cart in parallel, waits up to 80 milliseconds for each, and returns one combined response, marking any part that timed out.',
            art: `
  GET /home --> [gateway]
                 |--> [profile]  18 ms
                 |--> [feed]     25 ms
                 |--> [cart]     300 ms  (timeout 80)
                 v
  200 {profile, feed, cart: null, partial: true}
  latency = slowest call you wait for
`,
          },
          pros: ['Mobile clients make one round trip instead of many.', 'Internal service layout stays hidden.'],
          cons: [
            'Latency is the **maximum** of the calls, so tail latency grows with fan-out (the lab: 1 call 1.1% slow, 10 calls 9.7%).',
            'Business logic creeps into the gateway.',
            'One slow dependency holds gateway memory and connections.',
          ],
          useCases: ['Mobile home screens and dashboards.', 'Legacy clients that cannot change while services split.'],
          avoidWhen: 'Avoid it when the merge needs real business rules; put that in a BFF or a dedicated service.',
        },
        {
          name: 'Protocol translation (REST to gRPC transcoding)',
          plain: 'Clients speak JSON over HTTP, services speak gRPC, and the gateway converts between the two.',
          how: [
            'Annotate gRPC methods with HTTP mappings (`google.api.http` options).',
            'Give the gateway the compiled proto descriptors.',
            'It maps `GET /v1/users/42` to `GetUser(id=42)`, turns JSON into protobuf, and the reply back into JSON.',
          ],
          diagram: {
            title: 'JSON in, gRPC behind',
            alt: 'A browser sends GET /v1/users/42 as JSON over HTTP. The gateway converts it into a gRPC GetUser call over HTTP/2 to the user service and converts the protobuf reply back into JSON.',
            art: `
  browser --GET /v1/users/42 (JSON)--> [gateway]
                                          | transcode
                                          v
                        gRPC GetUser{id:42} over HTTP/2
                                          |
                                     [user-svc]
  reply protobuf --> JSON --> browser
`,
          },
          pros: ['One service implementation serves both gRPC and REST clients.', 'Browsers and partners do not need gRPC tooling.'],
          cons: ['Descriptors must be redeployed with every API change.', 'Bodies are buffered and converted, costing CPU and memory.'],
          useCases: ['Public REST API over internal gRPC services.', 'Envoy `grpc_json_transcoder` filter.'],
          avoidWhen: 'Avoid it for large streaming payloads where buffering and conversion cost too much.',
        },
        {
          name: 'Request and response transformation',
          plain: 'The gateway rewrites paths, headers or small bodies so old clients keep working while services change.',
          how: [
            'Rewrite paths: `/v1/orders` to `/orders` on the new service.',
            'Add or remove headers: strip client-sent `x-user-id`, add the verified one, add `traceparent`.',
            'Optionally map simple body fields or remove internal fields from responses.',
          ],
          diagram: {
            title: 'Rewrite on the way through',
            alt: 'An incoming request for /v1/orders with a forged user header is rewritten to /orders, the forged header is removed and a verified user header is added before reaching the service.',
            art: `
  in : GET /v1/orders   x-user-id: admin (forged)
           | rewrite path, strip, re-add
           v
  out: GET /orders      x-user-id: u42 (from JWT)
                        traceparent: 00-4bf9..
`,
          },
          pros: ['Keeps public URLs stable during migrations.', 'Central place to enforce trusted headers.'],
          cons: ['Hidden logic surprises service owners while debugging.', 'Body rewrites force buffering and break streaming.'],
          useCases: ['API versioning and path migrations.', 'Header hygiene: removing spoofable identity headers.'],
          avoidWhen: 'Avoid heavy body rewriting; it turns the gateway into an unowned application server.',
        },
        {
          name: 'Response caching at the gateway',
          plain: 'Keep copies of answers to popular read requests for a short time and return them without calling the service.',
          how: [
            'Cache only safe methods (`GET`) on routes marked cacheable.',
            'Build the cache key from path, query and the headers that change the answer (tenant, language).',
            'Respect `Cache-Control` TTLs; keep entries short (seconds to minutes).',
          ],
          diagram: {
            title: 'Short-lived response cache',
            alt: 'The first request for a price list misses the gateway cache and goes to the service. Later requests within 30 seconds are served from the gateway cache.',
            art: `
  GET /prices?cur=EUR --> [gateway cache] --miss--> [pricing]
                               ^   store 30 s           |
                               '------------------------'
  next 30 s: same key --> hit, service not called
  key must include tenant/lang or users see others' data
`,
          },
          pros: ['Cuts load and latency for hot, shared reads.', 'Absorbs bursts on read-heavy endpoints.'],
          cons: [
            'A wrong cache key leaks one user’s data to another.',
            'Per-node caches are small and cold after deploys; a CDN is better for public content.',
          ],
          useCases: ['Shared reference data: price lists, config, catalog pages for logged-in users.', 'Short protection against read bursts.'],
          avoidWhen: 'Avoid it for personalised responses unless the key includes the user, or for content a CDN can cache closer to users.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Fan-out tail amplification on composed endpoints',
      plain:
        'An aggregated endpoint waits for the slowest of its N service calls. If each call is slow 1% of the time, a call that fans out to 10 services is slow about 10% of the time.',
      symptom: 'The composite route’s p95 and p99 are far worse than any single service’s; dashboards for each service look healthy.',
      detect:
        'Per-route latency at the gateway next to per-upstream latency; count of upstream calls per client request; alert on composite p99 vs its slowest dependency.',
      prevent:
        'Per-call timeouts with partial responses for optional parts, a total deadline for the route, hedged requests for idempotent reads, and keeping fan-out small.',
      fix: 'Find the dependency that sets the tail, mark it optional or move it to a separate lazy call, and cut the timeout to its p99.',
      diagram: {
        title: 'Waiting for the slowest of N',
        alt: 'One client call fans out to ten services. Nine answer in about 20 milliseconds and one takes 300 milliseconds, so the client waits 300 milliseconds.',
        art: `
  P(at least one slow) = 1 - 0.99^N
    N = 1  ->  1%      N = 10 ->  9.6%
  [svc1] 20ms [svc2] 22ms ... [svc10] 300ms
  client waits for max(...) = 300 ms
`,
      },
    },
    {
      name: 'Route shadowing by a broad prefix',
      plain:
        'A new, specific route is added after an older broad route such as `/api/*`. In a first-match gateway the broad route still wins, so the new route never receives traffic.',
      symptom: 'Requests for the new endpoint reach the old service and return 404 or wrong data; the new service sees no traffic after launch.',
      detect:
        'Per-route request counters (a new route at zero is a red flag), config linting for unreachable routes, and synthetic tests that check which upstream answered.',
      prevent:
        'Know your match semantics (Envoy processes routes in order; NGINX picks the longest prefix location, then regexes in order); lint for overlaps in CI.',
      fix: 'Move the specific route above the broad one, or narrow the broad rule; add a test asserting the upstream for each public path.',
    },
    {
      name: 'Spoofed identity headers passed through',
      plain:
        'Services trust headers like `x-user-id` or `x-tenant` that the gateway is supposed to set. If the gateway does not remove copies sent by the client, an attacker can claim any identity.',
      symptom: 'Security review or bug bounty finds that adding `x-user-id: 1` to a request returns another user’s data.',
      detect: 'Tests that send forged identity headers and expect them to be replaced; logs comparing token `sub` with the forwarded header.',
      prevent:
        'Strip every trusted header on ingress, then set it only from verified credentials; services accept these headers only from the gateway (mTLS or network policy).',
      fix: 'Add the strip rule globally, rotate any exposed data, and audit routes that bypass the gateway.',
    },
    {
      name: 'Path normalisation mismatch (authorisation bypass)',
      plain:
        'The gateway checks rules on one form of the path, the service decodes it differently. `/admin` is blocked, but `/%61dmin`, `/public/../admin` or `//admin` slips through and the service treats it as `/admin`.',
      symptom: 'Protected endpoints are reachable with odd encodings; WAF and access logs show encoded or dot-segment paths returning 200.',
      detect: 'Fuzz tests with encoded, double-slash and dot-segment paths against protected routes; alerts on 2xx for paths containing `%2e`, `%2f` or `..`.',
      prevent:
        'Normalise paths at the gateway (decode once, merge slashes, resolve dot segments) and forward the normalised path; reject ambiguous encodings; enforce authz in the service too.',
      fix: 'Turn on the gateway’s normalisation options, block the bypass patterns, and review logs for past abuse.',
    },
    {
      name: 'Request body buffering exhausts memory',
      plain:
        'A filter that needs the whole body (transform, signature check, transcoding) makes the gateway hold every upload in memory. A burst of large or slow uploads fills RAM.',
      symptom: 'Gateway memory climbs during upload spikes, then nodes are OOM-killed and all routes on them fail.',
      detect: 'Per-node memory and buffered-bytes metrics; requests by body size per route; OOM kill events.',
      prevent:
        'Set per-route body size limits, stream bodies for routes that do not need inspection, send big uploads straight to object storage with presigned URLs.',
      fix: 'Lower the body limit on the offending route, scale out, and move uploads off the gateway path.',
    },
    {
      name: 'Revoked tokens accepted until expiry',
      plain: 'With local JWT checks the gateway never asks the issuer, so a token from a fired employee or a stolen laptop keeps working until its `exp` time.',
      symptom: 'Access continues after logout or account suspension; incident review finds requests with tokens issued before the revocation.',
      detect: 'Compare token issue time (`iat`) with account suspension time in audit logs; track the maximum token lifetime in use.',
      prevent:
        'Short access-token lifetimes (minutes) with refresh tokens; a small denylist of revoked `jti` or user ids pushed to the gateway; introspection for high-risk routes.',
      fix: 'Push the user or `jti` to the denylist, rotate the signing key if it leaked, and shorten token lifetime.',
    },
    {
      name: 'Introspection endpoint becomes the bottleneck',
      plain:
        'Every request with an opaque token triggers a call to the authorisation server. Traffic grows, the server slows, and its latency becomes every API’s latency.',
      symptom: 'All routes slow down together; the authorisation server CPU is high; gateway logs show timeouts on the introspection cluster.',
      detect: 'Introspection calls per second vs gateway requests per second (ratio near 1 means no cache), and introspection p99.',
      prevent: 'Cache positive results for a short TTL, use JWTs for low-risk routes, and scale the authorisation server with traffic.',
      fix: 'Turn on or extend the cache, shed non-critical routes, and add capacity to the authorisation server.',
    },
  ],
  matrix: {
    caption: 'Gateway strategies compared. Latency is the typical extra cost per request; all figures are approximations that depend on your setup.',
    rows: [
      {
        strategy: 'Single edge gateway',
        latency: 'One proxy hop (~sub-ms)',
        consistency: 'One policy for all',
        complexity: 'Low at first, grows with teams',
        cost: 'Low',
        bestFor: 'Small to mid-size orgs',
      },
      {
        strategy: 'BFF',
        latency: 'Extra hop, fewer client calls',
        consistency: 'Per client, can drift',
        complexity: 'Medium (many deployables)',
        cost: 'Medium',
        bestFor: 'Distinct web and mobile clients',
      },
      {
        strategy: 'GraphQL federation',
        latency: 'Query plan + fan-out',
        consistency: 'One composed schema',
        complexity: 'High',
        cost: 'Medium–high',
        bestFor: 'Many teams, one data graph',
      },
      {
        strategy: 'Two-tier gateways',
        latency: 'Two hops',
        consistency: 'Central security, local routes',
        complexity: 'Medium–high',
        cost: 'Medium',
        bestFor: 'Large orgs with domains',
      },
      {
        strategy: 'Sidecar mesh',
        latency: 'Two proxies per call',
        consistency: 'Uniform internal policy',
        complexity: 'High',
        cost: 'Proxy per pod',
        bestFor: 'East-west mTLS and routing',
      },
      {
        strategy: 'API keys',
        latency: 'Cached lookup',
        consistency: 'Revoke by deleting key',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Partner and public APIs',
      },
      {
        strategy: 'JWT local validation',
        latency: 'Microseconds of CPU',
        consistency: 'Valid until exp',
        complexity: 'Low–medium (rotation)',
        cost: 'Low',
        bestFor: 'User APIs at high volume',
      },
      {
        strategy: 'Token introspection',
        latency: 'A network call (cache helps)',
        consistency: 'Revocation within cache TTL',
        complexity: 'Medium',
        cost: 'IdP capacity',
        bestFor: 'High-risk, revocable access',
      },
      {
        strategy: 'mTLS',
        latency: 'Handshake cost only',
        consistency: 'Cert lifetime + revocation',
        complexity: 'High (PKI)',
        cost: 'Medium',
        bestFor: 'B2B and internal identity',
      },
      {
        strategy: 'External authz',
        latency: 'A network call',
        consistency: 'Policy changes instantly',
        complexity: 'Medium',
        cost: 'Authz service',
        bestFor: 'Complex multi-tenant rules',
      },
      {
        strategy: 'Rate limits (local / global)',
        latency: '~0 / one store call',
        consistency: 'Approximate / near-exact',
        complexity: 'Low / medium',
        cost: 'Low / store',
        bestFor: 'Abuse control, paid plans',
      },
      {
        strategy: 'Weighted canary / header routing',
        latency: 'None',
        consistency: 'Sticky if hashed by user',
        complexity: 'Low–medium',
        cost: 'Low',
        bestFor: 'Safe releases',
      },
      {
        strategy: 'Request mirroring',
        latency: 'None for client',
        consistency: 'Shadow output ignored',
        complexity: 'Medium',
        cost: 'Extra load',
        bestFor: 'Testing rewrites on reads',
      },
      {
        strategy: 'Aggregation',
        latency: 'Max of N calls',
        consistency: 'Partial results possible',
        complexity: 'Medium',
        cost: 'Gateway memory',
        bestFor: 'Mobile screens',
      },
      {
        strategy: 'Protocol translation / transforms',
        latency: 'Buffer + convert',
        consistency: 'Exact mapping',
        complexity: 'Medium',
        cost: 'CPU per request',
        bestFor: 'REST over gRPC, migrations',
      },
      {
        strategy: 'Gateway response cache',
        latency: 'Hits skip the service',
        consistency: 'Stale up to TTL',
        complexity: 'Medium (keys)',
        cost: 'Memory',
        bestFor: 'Hot shared reads',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'The gateway is a mostly stateless proxy, so CAP belongs to the stores behind it. The parts with shared state are small: global quota counters, token denylists and config. For them the real choice is **fail-open vs fail-closed** when the store is unreachable, and how stale a node’s view of keys, limits and routes may be.',
  },
  tools: [
    {
      name: 'Envoy / Envoy Gateway',
      type: 'Open source',
      pickWhen:
        'You want a high-performance L7 proxy with dynamic xDS config, `jwt_authn`, `ext_authz`, global rate limiting, mirroring and gRPC transcoding, or a Kubernetes Gateway API implementation.',
      avoidWhen: 'You need a developer portal and API product management out of the box.',
    },
    {
      name: 'Kong Gateway',
      type: 'Open source',
      pickWhen: 'You want a plugin-based gateway with an admin API and a large plugin catalogue for keys, JWT and rate limits.',
      avoidWhen: 'You want everything declared through Kubernetes resources with no extra database or control plane.',
    },
    {
      name: 'AWS API Gateway',
      type: 'Managed cloud',
      pickWhen: 'APIs on AWS (often Lambda) where you want usage plans, API keys and throttling without running servers.',
      avoidWhen: 'Very high steady traffic where per-request pricing beats running your own proxies, or you need custom filters.',
    },
    {
      name: 'Google Apigee',
      type: 'Commercial',
      pickWhen: 'Enterprises selling APIs to partners that need monetisation, analytics and a developer portal.',
      avoidWhen: 'Internal microservice routing where a lightweight proxy is enough.',
    },
    {
      name: 'NGINX',
      type: 'Open source',
      pickWhen: 'A simple, fast gateway with `limit_req`, `split_clients` and path routing in static config.',
      avoidWhen: 'You need API-driven dynamic config across many teams.',
    },
    {
      name: 'Spring Cloud Gateway',
      type: 'Library',
      pickWhen: 'A JVM shop that wants gateway logic in Java with predicates and filters next to its Spring services.',
      avoidWhen: 'Polyglot teams or very high throughput edges where a native proxy fits better.',
    },
    {
      name: 'Apollo Router (GraphQL federation)',
      type: 'Open source',
      pickWhen: 'You run a federated GraphQL supergraph across many subgraph teams.',
      avoidWhen: 'Your APIs are REST or gRPC with no GraphQL clients.',
    },
    {
      name: 'Istio',
      type: 'Open source',
      pickWhen: 'You need a service mesh: mTLS, traffic shifting and mirroring between internal services, plus an ingress gateway.',
      avoidWhen: 'A handful of services where the operational cost of a mesh outweighs its benefits.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Built **Zuul**, which its wiki describes as the front door for all requests from devices and web sites to the backend of the Netflix streaming application, built for dynamic routing, monitoring, resiliency and security, and able to route requests to multiple Amazon Auto Scaling Groups.',
      source: { title: 'Netflix/zuul wiki: What is Zuul?', url: 'https://github.com/Netflix/zuul/wiki' },
    },
    {
      company: 'Netflix (GraphQL)',
      what: 'States that it builds its GraphQL architecture on its open-source **DGS framework**. The DGS federation guide shows the pattern: a Shows DGS owns the Show type, a Reviews DGS adds a reviews field to it, and a federated gateway composes them.',
      source: { title: 'Netflix DGS framework documentation', url: 'https://netflix.github.io/dgs/' },
    },
    {
      company: 'Lyft',
      what: '**Envoy** was originally created at Lyft and is described by the CNCF as a high-performance open source edge, middle and service proxy, so the same software serves as an API gateway and as a mesh sidecar. It graduated in the CNCF in 2018.',
      source: { title: 'CNCF announces Envoy graduation (2018)', url: 'https://www.cncf.io/announcements/2018/11/28/cncf-announces-envoy-graduation/' },
    },
  ],
  lab: {
    title: 'Five gateway behaviours in numbers: JWT checks, auth cost, fan-out tails, canary buckets, split limits',
    goal: 'See exactly which tokens a gateway rejects, how much introspection costs compared with local JWT checks, why aggregation hurts tail latency, why canaries should hash users, and why per-node limits misfire. A deterministic simulation with modelled latencies, not a benchmark of real products.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About two seconds of CPU.'],
    file: {
      name: 'gateway_lab.py',
      code: `# API gateway behaviours in one deterministic simulation (standard library only).
# 1 JWT checks  2 local JWT vs introspection  3 aggregation fan-out tail
# 4 canary bucketing  5 per-node vs global rate limits. Latencies are modelled, not measured.
import base64, hashlib, hmac, json, random

SECRET = b"demo-hs256-key"
NOW = 1700000000


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def unb64(s):
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4))


def sign(claims, key=SECRET):
    head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = b64(json.dumps(claims, sort_keys=True).encode())
    mac = hmac.new(key, (head + "." + body).encode(), hashlib.sha256).digest()
    return head + "." + body + "." + b64(mac)


def verify(tok, aud, now, denylist):
    parts = tok.split(".")
    if len(parts) != 3:
        return "401 malformed"
    mac = hmac.new(SECRET, (parts[0] + "." + parts[1]).encode(), hashlib.sha256).digest()
    if not hmac.compare_digest(b64(mac), parts[2]):
        return "401 bad signature"
    c = json.loads(unb64(parts[1]))
    if c["exp"] + 30 < now:
        return "401 expired"
    if c["aud"] != aud:
        return "403 wrong audience"
    if c["jti"] in denylist:
        return "401 revoked"
    return "200 ok sub=" + c["sub"]


def pct(xs, q):
    xs = sorted(xs)
    return xs[int(q * (len(xs) - 1))]


print("1) JWT checks at the gateway (HS256, 30 s clock-skew leeway)")
good = {"sub": "u42", "aud": "orders", "exp": NOW + 600, "jti": "t1"}
cases = [
    ("valid token", sign(good)),
    ("expired 10 s (leeway)", sign(dict(good, exp=NOW - 10))),
    ("expired 90 s", sign(dict(good, exp=NOW - 90))),
    ("other audience", sign(dict(good, aud="billing"))),
    ("forged signature", sign(good, key=b"attacker-key")),
    ("not a JWT", "abc.def"),
]
for name, tok in cases:
    print("  %-22s -> %s" % (name, verify(tok, "orders", NOW, set())))
print("  %-22s -> %s" % ("revoked, no denylist", verify(sign(good), "orders", NOW, set())))
print("  %-22s -> %s" % ("revoked, denylist", verify(sign(good), "orders", NOW, {"t1"})))

print()
print("2) Auth cost per request: local JWT vs token introspection")
rnd = random.Random(1)
reqs = sorted((rnd.uniform(0, 600), rnd.randrange(2000)) for _ in range(60000))


def idp_rtt():
    return rnd.lognormvariate(1.0, 0.6) + (40.0 if rnd.random() < 0.01 else 0.0)


print("  %-24s %7s %7s %12s" % ("mode", "p50 ms", "p99 ms", "IdP calls/s"))
print("  %-24s %7.2f %7.2f %12.1f" % ("local JWT (JWKS cached)", 0.05, 0.05, 0.0))
for ttl in (0, 30, 300):
    seen, lat, calls = {}, [], 0
    for t, user in reqs:
        if ttl and user in seen and t - seen[user] < ttl:
            lat.append(0.02)
        else:
            seen[user] = t
            calls += 1
            lat.append(idp_rtt())
    label = "introspect, no cache" if ttl == 0 else "introspect, %d s cache" % ttl
    print("  %-24s %7.2f %7.2f %12.1f" % (label, pct(lat, 0.5), pct(lat, 0.99), calls / 600.0))

print()
print("3) Aggregation: one client call fans out to N services in parallel")


def svc():
    return rnd.lognormvariate(3.0, 0.35) + (280.0 if rnd.random() < 0.01 else 0.0)


print("  %-3s %7s %7s %7s %12s %8s" % ("N", "p50 ms", "p95 ms", "p99 ms", "p99 cut 80", "partial"))
for n in (1, 3, 6, 10):
    full, capped, partial = [], [], 0
    for _ in range(20000):
        slowest = max(svc() for _ in range(n))
        full.append(slowest)
        capped.append(min(slowest, 80.0))
        partial += slowest > 80.0
    print("  %-3d %7.1f %7.1f %7.1f %12.1f %7.1f%%" % (n, pct(full, 0.5), pct(full, 0.95), pct(full, 0.99), pct(capped, 0.99), 100.0 * partial / 20000))

print()
print("4) Canary at 5%: random per request vs hash of user id")
users = ["user-%d" % i for i in range(5000)]
flip = 0
for u in users:
    versions = set("v2" if rnd.random() < 0.05 else "v1" for _ in range(20))
    flip += len(versions) == 2


def bucket(u):
    return int(hashlib.sha256(("canary-salt:" + u).encode()).hexdigest()[:8], 16) % 10000


share = sum(bucket(u) < 500 for u in users) / len(users)
flip2 = sum(len(set(bucket(u) < 500 for _ in range(20))) == 2 for u in users)
print("  random per request : %4.1f%% of users saw BOTH versions in 20 calls" % (100.0 * flip / len(users)))
print("  hash(user) < 500   : %4.1f%% of users on v2, %3.1f%% saw both" % (100.0 * share, 100.0 * flip2 / len(users)))

print()
print("5) Tenant limit 100 req/s, 4 gateway nodes, tenant sends 100 req/s")
shares = [0.55, 0.45, 0.0, 0.0]
admitted = sum(min(s * 100, 25) for s in shares)
print("  per-node limit 25 each: node load %s -> admitted %d of 100" % ([int(s * 100) for s in shares], admitted))
print("  one global counter    : admitted 100 of 100 (one store call per request)")
print("done")`,
    },
    run: 'python3 gateway_lab.py',
    expect: [
      'expired 10 s (leeway)  -> 200 ok sub=u42',
      'revoked, no denylist   -> 200 ok sub=u42',
      'introspect, no cache        2.73   22.17        100.0',
      '10     35.1   300.1   311.5         80.0     9.7%',
      'random per request : 64.5% of users saw BOTH versions',
      'admitted 50 of 100',
      'done',
    ],
    sample: `1) JWT checks at the gateway (HS256, 30 s clock-skew leeway)
  valid token            -> 200 ok sub=u42
  expired 10 s (leeway)  -> 200 ok sub=u42
  expired 90 s           -> 401 expired
  forged signature       -> 401 bad signature
  revoked, no denylist   -> 200 ok sub=u42
  revoked, denylist      -> 401 revoked
  mode                      p50 ms  p99 ms  IdP calls/s
  local JWT (JWKS cached)     0.05    0.05          0.0
  introspect, no cache        2.73   22.17        100.0
  introspect, 30 s cache      0.02    9.95         40.7
  N    p50 ms  p95 ms  p99 ms   p99 cut 80  partial
  1      20.2    36.8   291.7         80.0     1.1%
  10     35.1   300.1   311.5         80.0     9.7%
  random per request : 64.5% of users saw BOTH versions in 20 calls
  hash(user) < 500   :  5.3% of users on v2, 0.0% saw both
  per-node limit 25 each: node load [55, 45, 0, 0] -> admitted 50 of 100
  one global counter    : admitted 100 of 100 (one store call per request)`,
    observe: [
      'A token that expired 10 s ago is still accepted because of the 30 s leeway; at 90 s it is rejected. Leeway avoids false 401s from clock skew but stretches every token’s life a little.',
      'A revoked token passes local verification until a denylist is checked. Local JWT checks are fast precisely because they do not ask anyone.',
      'Uncached introspection puts the identity provider on every request (100 calls/s here, all traffic). A 30 s cache cuts calls by more than half and p50 to near zero, but p99 still carries the network call.',
      'With fan-out, p50 barely moves but p95 jumps once N is large: with 10 calls, about 10% of composed requests hit at least one slow service. An 80 ms cut-off bounds p99 at the cost of partial responses.',
      'Splitting a 100 req/s quota into 25 per node rejects half of a tenant’s legal traffic when its connections land on only two nodes.',
    ],
    tryNext: [
      'Change the leeway from 30 to 0 and see which case flips.',
      'In section 3, change the slow probability from 0.01 to 0.001 and watch how p95 for N = 10 recovers.',
      'In section 5, set `shares` to `[0.25, 0.25, 0.25, 0.25]`: per-node limits only work when traffic is spread evenly.',
      'Make the canary bucket salt part of the release name so each release picks a different 5% of users.',
    ],
    realTool: {
      title: 'Optional: NGINX as a tiny gateway with API-key check, rate limit, header stripping and a 5% canary (Docker)',
      prereqs: ['Docker with the Compose plugin.', 'Port 8080 free.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  gw:
    image: nginx:1.27
    ports: ["8080:80"]
    volumes: ["./gateway.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [v1, v2]
  v1: { image: hashicorp/http-echo, command: ["-text=orders-v1"] }
  v2: { image: hashicorp/http-echo, command: ["-text=orders-v2"] }
`,
        },
        {
          name: 'gateway.conf',
          lang: 'nginx',
          code: `limit_req_zone $http_x_api_key zone=perkey:10m rate=5r/s;

split_clients $http_x_user_id $orders {
    5%  v2;
    *   v1;
}

upstream v1 { server v1:5678; }
upstream v2 { server v2:5678; }

server {
    listen 80;
    location /orders {
        if ($http_x_api_key = "") { return 401; }
        limit_req zone=perkey burst=10 nodelay;
        limit_req_status 429;
        proxy_set_header X-Internal-User "";
        proxy_pass http://$orders;
    }
}
`,
        },
      ],
      run: [
        'docker compose up -d',
        'curl -s -o /dev/null -w "%{http_code}\\n" localhost:8080/orders',
        'for i in $(seq 1 20); do curl -s -o /dev/null -w "%{http_code} " -H "X-Api-Key: k1" localhost:8080/orders; done; echo',
        'for u in alice bob carol dave erin; do curl -s -H "X-Api-Key: k2" -H "X-User-Id: $u" localhost:8080/orders; done',
        'docker compose down',
      ],
      expected: [
        'The request without a key returns 401.',
        'In the burst of 20, roughly the first 11 return 200 (1 plus a burst of 10) and the rest 429, because the rate is 5 requests per second per key.',
        'Each user id always gets the same version; across many user ids about 5% get orders-v2.',
      ],
    },
  },
  math: {
    question:
      'Size a self-run gateway tier for 60,000 requests per second at peak across 3 zones, where 20% of requests are composed calls that fan out to 4 services, and every request does a JWT check and a global rate-limit call.',
    assumptions: [
      'Gateway CPU per client request (parse, route, JWT verify, rate-limit call, logging): about 0.2 ms of CPU (approximation; measure your own filters).',
      'Each upstream call costs about 0.05 ms of gateway CPU and has an average latency of 30 ms.',
      'Run CPU at most 60% at peak. Instances have 4 cores. The fleet must survive losing one of 3 zones.',
      'One rate-limit store call per client request.',
    ],
    steps: [
      { say: 'CPU for client requests: 60,000 × 0.2 ms', expr: '60000 * 0.2 / 1000', value: 12, unit: 'cores' },
      { say: 'Upstream calls per second: 80% × 1 call + 20% × 4 calls', expr: '60000 * 0.8 + 60000 * 0.2 * 4', value: 96000, unit: 'calls/s' },
      { say: 'CPU for upstream calls: 96,000 × 0.05 ms', expr: 's2 * 0.05 / 1000', value: 4.8, unit: 'cores' },
      { say: 'Total cores at 60% target: (12 + 4.8) / 0.6', expr: '(s1 + s3) / 0.6', value: 28, unit: 'cores' },
      { say: 'Instances needed while healthy: 28 / 4', expr: 's4 / 4', value: 7, unit: 'instances' },
      {
        say: 'Survive a zone loss: 7 must remain out of 2 zones, so 7 × 3 / 2 = 10.5, round up to 12 (4 per zone)',
        expr: '7 * 3 / 2',
        value: 10.5,
        unit: 'instances',
      },
      { say: 'Upstream calls in flight (Little’s law): 96,000 × 0.030 s', expr: 's2 * 0.03', value: 2880, unit: 'requests' },
      { say: 'Rate-limit store load: one call per client request', expr: '60000 * 1', value: 60000, unit: 'ops/s' },
    ],
    answer:
      'About **12 gateway instances of 4 cores (4 per zone)**, about 2,900 upstream requests in flight (so pools of a few hundred connections per service across the fleet), and a rate-limit store that must handle about **60,000 ops/s** with low latency.',
    sanity:
      'Fan-out raised upstream calls from 60,000 to 96,000 per second, so composed routes cost more than their share of traffic suggests. If the rate-limit store cannot take 60,000 ops/s, use local buckets for coarse limits and global checks only for paid quotas.',
  },
  practice: [
    {
      q: 'You must cut off a stolen session within seconds on an admin API with modest traffic. Which check fits best?',
      options: ['Long-lived JWTs verified locally', 'API keys', 'OAuth token introspection with a very short or no cache', 'IP allow list'],
      answer: 2,
      why: 'Introspection asks the issuer whether the token is still active, so revocation takes effect at once (or within the cache TTL). Local JWT checks keep accepting the token until it expires.',
    },
    {
      q: 'Your iOS app needs 7 calls to draw its home screen over a slow mobile network. What is the usual fix?',
      options: ['A BFF or composed endpoint that returns one payload for the screen', 'Bigger gateway instances', 'Longer timeouts', 'A service mesh'],
      answer: 0,
      why: 'Aggregation in a BFF turns 7 round trips into 1. Set per-call timeouts so one slow dependency does not block the whole screen.',
    },
    {
      q: 'You add a route for `/api/v2/search` but traffic still reaches the old service. The config has `/api/*` listed first. What happened?',
      options: ['DNS caching', 'The rate limiter blocked it', 'JWKS rotation', 'Route shadowing: a first-match gateway picks the earlier broad prefix'],
      answer: 3,
      why: 'In first-match route tables (such as Envoy’s), order decides. Put specific routes first or narrow the broad one, and lint for unreachable routes.',
    },
    {
      q: 'You canary a checkout change at 5% with random per-request weights. Users complain the page changes on every click. What should you do?',
      options: [
        'Lower the weight to 1%',
        'Hash a stable user or session id into buckets so each user stays on one version',
        'Use request mirroring instead',
        'Disable caching',
      ],
      answer: 1,
      why: 'Random per-request choice makes most users see both versions (64.5% in the lab). Hash-based bucketing keeps the same share but makes it sticky per user.',
    },
    {
      q: 'Which change most directly prevents a client from impersonating another user via an `x-user-id` header?',
      options: [
        'Adding TLS',
        'Rate limiting by IP',
        'Stripping client-sent identity headers at the gateway and setting them only from verified tokens',
        'A longer JWKS cache',
      ],
      answer: 2,
      why: 'Services trust that header only because the gateway sets it. The gateway must remove any client-supplied copy first, and services should accept it only from the gateway.',
    },
  ],
  rapidFire: [
    {
      q: 'API gateway vs load balancer?',
      a: 'A load balancer spreads traffic across copies of a service; a gateway is an L7 proxy that also authenticates, limits, routes to many different services and reshapes requests.',
    },
    {
      q: 'API gateway vs service mesh?',
      a: 'The gateway handles north-south traffic from outside clients (keys, quotas, public API); the mesh handles east-west calls between services (mTLS, retries, routing via sidecars).',
    },
    {
      q: 'JWT vs opaque token with introspection?',
      a: 'JWTs are verified locally and fast but stay valid until expiry; opaque tokens need a call to the issuer but can be revoked at once.',
    },
    {
      q: 'Where should rate limits be enforced?',
      a: 'Coarse local limits on every gateway node, exact per-tenant quotas in a shared store, and concurrency limits inside services for overload protection.',
    },
    {
      q: 'How do you stop the gateway becoming a single point of failure?',
      a: 'Run many stateless nodes across zones behind an L4 load balancer, keep last-known-good config when the control plane fails, and decide fail-open or fail-closed for each dependency.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design the API gateway layer for an e-commerce app with a web site, an iOS app and an Android app, 20,000 requests per second at peak.',
      level: 'SDE-2',
      clarify: [
        'Which clients exist and how different are their screens?',
        'How do users log in (OIDC, session cookies) and how fast must logout take effect?',
        'Are there partners or only first-party apps?',
        'Which endpoints are reads that could be cached?',
      ],
      estimate: [
        '20,000 req/s at ~0.2 ms gateway CPU each is about 4 cores; with 60% target and zone loss, roughly 6 small instances (approximation).',
        'If the home screen needs 6 service calls, composing it saves 5 mobile round trips of ~100 ms each on slow networks.',
      ],
      design: [
        'Edge gateway behind an L4 LB: TLS, JWT validation with cached JWKS, coarse per-user limits, header stripping.',
        'Two BFFs (web and mobile) owned by the client teams, each composing screens with per-call timeouts and partial responses.',
        'Short-lived access tokens (about 5–15 min) plus refresh tokens; a small denylist for suspended users.',
        'Weighted canary by hashed user id for each BFF release; header routing for staff.',
      ],
      failures: [
        'A slow recommendations service: mark it optional in the home composite with an 80 ms timeout.',
        'IdP outage: local JWT checks keep traffic flowing until tokens expire; refresh fails gracefully.',
        'Bad gateway config: validate in CI, roll out to one zone first, keep last-known-good.',
      ],
      tradeoffs: [
        'BFFs mean more services to run, but each client team can ship independently.',
        'Short token lifetime limits revocation delay at the cost of more refresh traffic.',
      ],
      diagram: {
        title: 'Edge plus two BFFs',
        alt: 'Web and mobile clients go through an L4 load balancer to the edge gateway, which forwards to a web BFF or a mobile BFF. Both BFFs call the shared services.',
        art: `
  [web] [iOS] [Android]
     \\     |     /
      [ L4 LB ] -> [edge gw: TLS, JWT, limits]
                     |              |
                [web BFF]      [mobile BFF]
                     \\______________/
               [catalog] [cart] [users] [recs]
`,
      },
      signal:
        'Separates shared edge concerns from client-specific shaping, budgets fan-out latency explicitly, and states the revocation delay as a deliberate choice.',
    },
    {
      prompt:
        'You run a public partner API platform: 800 partners, plans from 10 to 2,000 req/s, two regions, and a single shared gateway config edited by 30 teams. Outages from config changes and quota disputes are rising. Redesign it.',
      level: 'SDE-3',
      clarify: [
        'Are quotas per region or global per partner, and do partners pay for them?',
        'What share of incidents came from config changes vs dependencies?',
        'Do partners use API keys, OAuth client credentials or mTLS?',
        'What revocation time does security require for a leaked credential?',
      ],
      estimate: [
        'Sum of plans can exceed real capacity; assume a peak near 100k req/s across both regions.',
        'A global quota check per request means ~100k store ops/s; a regional split with periodic rebalancing removes cross-region calls.',
        '30 teams × several changes a week means hundreds of config pushes a month: change safety is the main reliability lever.',
      ],
      design: [
        'Two tiers: a platform-owned edge (mTLS or OAuth client credentials, keys, quotas, WAF) and team-owned domain gateways with delegated routes.',
        'Quotas: local token bucket per node for bursts, regional Redis counters for plan limits, with each region getting a share rebalanced every few seconds from observed traffic.',
        'Config as code: schema validation, route-overlap lint, per-team ownership, staged rollout by zone and region with automatic rollback on 5xx increase.',
        'Return `429` with `Retry-After` and quota headers; publish per-partner usage so disputes rely on shared data.',
      ],
      failures: [
        'Quota store down: fail open to local buckets with conservative limits, alert, never fail closed for all partners.',
        'Region failover doubles one region’s load: quotas follow the partner, so shares must shift too.',
        'A team’s broad route shadows another’s: lint blocks the change before merge.',
      ],
      tradeoffs: [
        'Regional quota shares are approximate (small over- or under-admission during shifts) but avoid cross-region latency on every request.',
        'Delegated routing speeds teams up but needs strong guard rails at the shared edge.',
        'Fail-open protects partners during store outages but allows short over-use.',
      ],
      signal:
        'Treats config change as the top failure source, designs quota accuracy against latency explicitly, and states fail-open/fail-closed and ownership boundaries instead of adding more features to one shared gateway.',
    },
  ],
  sources: [
    { title: 'Envoy: JWT Authentication filter', url: 'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/jwt_authn_filter' },
    { title: 'Envoy: External Authorization filter', url: 'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/ext_authz_filter' },
    { title: 'Envoy: gRPC-JSON transcoder', url: 'https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/grpc_json_transcoder_filter' },
    {
      title: 'Envoy: route components (routes processed in order, request mirror policies)',
      url: 'https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/route/v3/route_components.proto',
    },
    { title: 'NGINX core module: location matching (longest prefix, then regex)', url: 'https://nginx.org/en/docs/http/ngx_http_core_module.html' },
    { title: 'RFC 7662: OAuth 2.0 Token Introspection', url: 'https://datatracker.ietf.org/doc/html/rfc7662' },
    { title: 'RFC 7519: JSON Web Token (JWT)', url: 'https://datatracker.ietf.org/doc/html/rfc7519' },
    { title: 'Sam Newman: Backends For Frontends pattern', url: 'https://samnewman.io/patterns/architectural/bff/' },
    { title: 'Chris Richardson: API Gateway / Backends for Frontends pattern', url: 'https://microservices.io/patterns/apigateway.html' },
    {
      title: 'AWS API Gateway: throttle requests (token bucket)',
      url: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html',
    },
    { title: 'Kubernetes Gateway API: HTTP traffic splitting', url: 'https://gateway-api.sigs.k8s.io/guides/traffic-splitting/' },
    { title: 'Apollo GraphOS: federation', url: 'https://www.apollographql.com/docs/graphos/schema-design/federated-schemas/federation' },
    { title: 'Istio: traffic management concepts', url: 'https://istio.io/latest/docs/concepts/traffic-management/' },
    { title: 'Netflix DGS: federation guide', url: 'https://netflix.github.io/dgs/federation/' },
  ],
};

export default c;
