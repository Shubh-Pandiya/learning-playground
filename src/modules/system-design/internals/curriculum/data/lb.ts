import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'lb',
  covers: ['sticky-lb'],
  eli5: {
    analogy: 'The host at a busy restaurant',
    story: [
      'A busy restaurant has one front door and ten waiters. If every guest picked a waiter themselves, the friendly waiter by the door would get swamped while others stood idle. So a host stands at the door and sends each new party to a table and a waiter.',
      'A simple host goes around in turn: waiter 1, 2, 3, and back to 1. A smarter host looks at who has the fewest tables, or who is serving fastest. A careful host also notices when a waiter has gone home sick and stops seating guests in that section.',
      'A load balancer is that host. It owns one public address, spreads requests across many servers, and stops sending traffic to servers that look unhealthy. The hard part is choosing well when servers are not equal and when "healthy" is hard to judge.',
    ],
    mapping: [
      {
        everyday: 'The front door everyone uses',
        technical: 'The **VIP** (virtual IP) or DNS name clients connect to. Servers behind it can change without clients noticing.',
      },
      {
        everyday: 'The host choosing a waiter',
        technical: 'The **balancing algorithm**: round robin, least connections, power of two choices, consistent hashing and so on.',
      },
      {
        everyday: 'Noticing a waiter went home',
        technical: '**Health checks**: active probes such as `GET /healthz`, plus watching real responses for errors.',
      },
      {
        everyday: 'A regular who always wants the same waiter',
        technical: '**Session affinity** (sticky sessions): the same client goes to the same server, by cookie or by hashing its IP.',
      },
      {
        everyday: 'Letting a waiter finish current tables before leaving',
        technical: '**Connection draining**: stop sending new requests to a server, but let in-flight ones complete.',
      },
      {
        everyday: 'A second host ready if the first faints',
        technical: 'LB **high availability**: an active-passive pair sharing a VIP, or many active nodes behind ECMP/anycast.',
      },
    ],
    terms: [
      { term: 'Backend / upstream / target', means: 'One of the servers the load balancer forwards requests to.' },
      { term: 'L4 load balancer', means: 'Balances TCP or UDP connections using only IP addresses and ports. It does not read HTTP.' },
      { term: 'L7 load balancer', means: 'Reads the HTTP request (host, path, headers, cookies) and balances each request, not just each connection.' },
      { term: 'In-flight request', means: 'A request that has been sent to a backend and has not finished yet.' },
      { term: 'p99 latency', means: 'The time under which 99% of requests finish. The slowest 1% sets it, so one bad server can ruin it.' },
      { term: 'Gray failure', means: 'A server that is not dead but is slow or partly broken, so simple health checks still say it is fine.' },
      { term: 'Ejection', means: 'Temporarily removing a backend from the pool because it failed checks or returned too many errors.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One HTTPS request through an L7 load balancer',
      alt: 'The client resolves DNS to the VIP and opens a TLS connection to the load balancer. The LB terminates TLS, parses the HTTP request, matches a route, picks a healthy backend with its algorithm, reuses a pooled keep-alive connection to it, forwards the request, then streams the response back and records latency for the next decision.',
      art: `
 Client        DNS        L7 LB                    Backend pool
   |--resolve-->|           |                      [b1][b2][b3]
   |<--VIP------|           |
   |==TCP+TLS handshake====>|  1 accept, TLS, SNI cert
   |--GET /api/cart-------->|  2 parse HTTP, match route
   |                        |  3 filter: healthy only
   |                        |  4 pick: P2C / least-conn
   |                        |--5 pooled keep-alive--> b2
   |                        |<-------200 + body-------b2
   |<--200 + body-----------|  6 record latency, errors
   |                        |  7 outlier? eject b2 a while
`,
    },
    layers: [
      {
        layer: 'Network',
        detail:
          'An L4 balancer forwards packets. In NAT mode it rewrites addresses and keeps a **connection-tracking table** (5-tuple → backend) so every packet of a flow goes to the same host. An L7 proxy instead ends the client TCP connection and opens a second one to the backend, so it costs two sockets and an extra hop.',
      },
      {
        layer: 'CPU',
        detail:
          'Proxies like NGINX and Envoy run one event loop per core (`epoll`), each handling thousands of connections. The expensive parts are TLS handshakes (public-key crypto) and HTTP parsing; plain byte copying is cheap. Session resumption and keep-alive cut the number of full handshakes.',
      },
      {
        layer: 'Memory',
        detail:
          'Memory grows with **open connections**, not request rate: each connection needs socket buffers and TLS state (often tens of KB). A million idle WebSocket connections can need many GB even at low traffic, which is why connection count is a first-class sizing number.',
      },
      {
        layer: 'Data structure',
        detail:
          'The pool of healthy endpoints is usually an immutable snapshot swapped atomically when health or config changes, so the hot path never locks. Hash-based balancers precompute a ring or a Maglev lookup table so picking a backend is O(log n) or O(1).',
      },
      {
        layer: 'Protocol',
        detail:
          'HTTP/1.1 keep-alive carries one request at a time per connection; HTTP/2 and gRPC multiplex many streams on one connection. That is why an L4 balancer spreads HTTP/2 traffic badly: it balances the connection once, then every stream on it lands on the same backend.',
      },
      {
        layer: 'Control plane',
        detail:
          'Something must tell the proxies which backends exist: a config file and reload (NGINX, HAProxy), an API such as Envoy’s xDS, or a cloud controller (AWS target groups, Kubernetes EndpointSlices). Data-plane speed is useless if the control plane pushes a stale or broken list.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Static algorithms (no feedback from servers)',
      intro:
        'These pick a backend from a fixed rule. They are cheap, predictable and need no shared state, but they **cannot see** that a server is slow. They work well only when servers and requests are roughly equal.',
      strategies: [
        {
          name: 'Round robin',
          plain: 'Send each new request to the next server in the list, then wrap around to the start.',
          how: ['Keep a counter `i`.', 'Pick `servers[i % n]`, then `i = i + 1`.', 'Skip servers marked unhealthy.'],
          diagram: {
            title: 'Round robin: strict turns',
            alt: 'Requests one to six go to servers A, B, C, A, B, C in order, regardless of how busy each server is.',
            art: `
  req: 1   2   3   4   5   6
       |   |   |   |   |   |
       v   v   v   v   v   v
      [A] [B] [C] [A] [B] [C]

  each server gets 1/n of requests,
  even if C is twice as slow
`,
          },
          pros: [
            'Simplest possible: O(1), no state shared between LB nodes.',
            'Perfectly even request **counts** when servers are identical.',
            'Easy to reason about and debug.',
          ],
          cons: [
            'Ignores server speed and current load: a slow or degraded server gets the same share and its queue grows without limit.',
            'Even counts are not even load when request costs differ (a 2 s report vs a 2 ms lookup).',
            'Several LB nodes each doing their own round robin can briefly line up on the same server.',
          ],
          useCases: ['Identical stateless servers with similar, short requests.', 'The default in NGINX upstreams and AWS ALB target groups.'],
          avoidWhen: 'Avoid it when servers differ in size, requests differ a lot in cost, or one host can degrade without failing health checks.',
        },
        {
          name: 'Weighted round robin',
          plain: 'Like round robin, but a server with weight 3 gets three turns for every one turn of a server with weight 1.',
          how: [
            'Give each server a weight proportional to its capacity.',
            'Smooth WRR (NGINX’s method): each pick, add every server’s weight to its running score, choose the highest score, then subtract the total weight from the winner.',
            'This interleaves picks (A A B A A B) instead of bursts (A A A A B B).',
          ],
          diagram: {
            title: 'Weighted round robin with weights 5:5:2',
            alt: 'Servers A and B have weight 5 and C has weight 2. Out of every twelve requests, A and B get five each and C gets two, spread evenly.',
            art: `
  weights   A=5      B=5      C=2
  12 reqs:  A B A B C A B A B A C B
  share:    A 5/12   B 5/12   C 2/12

  bigger box -> more turns, but still
  blind to a box that slows down later
`,
          },
          pros: [
            'Handles mixed instance sizes (8-core and 2-core boxes in one pool).',
            'Still cheap and stateless.',
            'Weights are a clean knob for canary releases (send 5% to v2).',
          ],
          cons: ['Weights are static guesses: a server that degrades keeps its full share.', 'Someone must keep weights correct as instance types change.'],
          useCases: ['Mixed hardware pools.', 'Canary and blue-green traffic splits.', 'Draining a host gradually by lowering its weight.'],
          avoidWhen: 'Avoid it as the only signal when load per request varies or servers suffer gray failures; pair it with a dynamic algorithm.',
        },
        {
          name: 'Random',
          plain: 'Pick any healthy server at random for each request.',
          how: ['Draw a random index from the healthy set.', 'Forward the request.', 'Optionally weight the draw by capacity.'],
          diagram: {
            title: 'Random choice',
            alt: 'Each request picks one of three servers at random, so over many requests the shares even out, but in the short term some servers get more.',
            art: `
  req --> roll a die --> [A] [B] [C]
            |
            '-- over 1M requests: about 1/3 each
                over 10 requests: could be 6,3,1
`,
          },
          pros: ['No counter, no state: perfect for many independent LB nodes or clients.', 'Long-run shares match round robin.'],
          cons: ['Short-term imbalance: queues form by chance.', 'Same blindness to slow servers as round robin.'],
          useCases: ['Client-side balancing in thousands of clients that cannot coordinate.', 'The base step of power of two choices.'],
          avoidWhen: 'Avoid pure random on small pools with long requests, where chance pile-ups hurt tail latency.',
        },
        {
          name: 'IP hash (source hash)',
          plain: 'Hash the client’s IP address and use the result to choose a server, so the same client keeps landing on the same server.',
          how: ['Compute `hash(client_ip)`.', 'Pick `servers[hash % n]`.', 'The same IP always maps to the same server while the pool is unchanged.'],
          diagram: {
            title: 'IP hash: same client, same server',
            alt: 'Client IP 10.0.0.7 always hashes to server B, and 10.0.0.9 to server A. If a server is added, most clients move because the modulo changes.',
            art: `
  10.0.0.7 --hash % 3 = 1--> [B]
  10.0.0.7 --hash % 3 = 1--> [B]   (every time)
  10.0.0.9 --hash % 3 = 0--> [A]

  add server D: hash % 4 -> ~3/4 of clients move
`,
          },
          pros: ['Affinity without cookies; works at L4 for any TCP protocol.', 'No per-client state stored on the LB.'],
          cons: [
            'Many users behind one corporate NAT or mobile carrier share an IP, so one server gets a huge share (the lab shows 63% on one host).',
            'With `hash % n`, adding or removing a server remaps most clients and breaks their sessions or local caches.',
            'IPv6 privacy addresses and mobile handovers change the IP, breaking affinity anyway.',
          ],
          useCases: ['Legacy apps with in-memory sessions that cannot be changed yet.', 'Simple L4 affinity, e.g. NGINX `ip_hash`.'],
          avoidWhen:
            'Avoid it when clients sit behind big NATs or the pool scales often; use consistent hashing on a better key, or move the session out of the server.',
        },
      ],
    },
    {
      name: 'Dynamic algorithms (use live load signals)',
      intro:
        'These look at what each server is doing **right now**: open connections, in-flight requests or recent latency. They route around slow servers automatically, which is what protects p99 latency in real fleets.',
      strategies: [
        {
          name: 'Least connections (least outstanding requests)',
          plain: 'Send the request to the server that currently has the fewest requests in progress.',
          how: [
            'Track an in-flight counter per server: +1 when forwarding, -1 when the response finishes.',
            'Pick the server with the lowest counter; break ties with round robin.',
            'Weighted version: pick the lowest `in_flight / weight`.',
            'At L7 this counts requests (AWS ALB calls it least outstanding requests); at L4 it counts connections.',
          ],
          diagram: {
            title: 'Least connections',
            alt: 'Server A has four requests in flight, B has one, C has three. The new request goes to B, the least busy server.',
            art: `
            in-flight
   [A] ####      4
   [B] #         1   <-- new request goes here
   [C] ###       3

   a slow server keeps requests longer,
   so its count rises and it gets fewer
`,
          },
          pros: ['Adapts to slow servers and uneven request costs with no tuning.', 'Great for long or variable requests (uploads, reports, WebSockets).'],
          cons: [
            'A server that fails **fast** (returns 500 in 1 ms) has the fewest in-flight requests and attracts more traffic: the black-hole effect.',
            'Each LB node only sees its own counters, so many LB nodes have a partial view.',
            'A brand-new server with zero connections receives a flood unless slow start is enabled.',
          ],
          useCases: ['Long-lived connections and variable-cost requests.', 'HAProxy `balance leastconn`, NGINX `least_conn`, ALB least outstanding requests.'],
          avoidWhen: 'Avoid it without outlier ejection on error rate, or with very short identical requests where round robin is just as good and simpler.',
        },
        {
          name: 'Least response time (EWMA latency)',
          plain: 'Prefer the server that has been answering fastest recently, adjusted for how busy it is.',
          how: [
            'Keep an exponentially weighted moving average (EWMA) of each server’s latency: `ewma = 0.8 * ewma + 0.2 * latest`.',
            'Score = `ewma * (in_flight + 1)`; pick the lowest score.',
            'Variants: NGINX Plus `least_time`, Finagle and Linkerd "peak EWMA" which reacts to spikes quickly and decays slowly.',
          ],
          diagram: {
            title: 'Least response time',
            alt: 'Server A averages 12 milliseconds with 2 in flight, B averages 40 milliseconds with 1 in flight, C averages 10 milliseconds with 1 in flight. Scores are 36, 80 and 20, so C wins.',
            art: `
          ewma ms  in-flight  score=ewma*(n+1)
   [A]      12        2           36
   [B]      40        1           80   slow host
   [C]      10        1           20   <-- pick
`,
          },
          pros: ['Reacts to gray failures (GC pauses, noisy neighbours) that health checks miss.', 'Usually the best tail latency in heterogeneous fleets.'],
          cons: [
            'Can starve a server entirely (the lab sends only 1.2% to the slow host), so it gets no traffic to prove it recovered unless you add decay or probes.',
            'Fast errors look like fast responses: count errors as high latency.',
            'Needs careful tuning of the decay rate; too fast flaps, too slow lags.',
          ],
          useCases: ['RPC meshes with mixed hardware or multi-tenant hosts.', 'Latency-sensitive APIs where p99 matters more than even spread.'],
          avoidWhen: 'Avoid it when latency is dominated by the request itself (big uploads) rather than the server, since the signal becomes noise.',
        },
        {
          name: 'Power of two choices (P2C)',
          plain: 'Pick two servers at random and send the request to the less busy of the two.',
          how: [
            'Draw two different servers at random.',
            'Compare a load signal: in-flight count, EWMA latency or server-reported utilisation.',
            'Send to the lower one.',
            'No global scan and no shared state, yet the worst-case queue is far shorter than with pure random.',
          ],
          diagram: {
            title: 'Power of two choices',
            alt: 'Out of eight servers two are sampled at random: one with five in flight and one with two. The request goes to the one with two.',
            art: `
   pool: [1] [2] [3] [4] [5] [6] [7] [8]
                  ^               ^
             sample two at random
                 [3]=5           [7]=2
                                   |
                         request --'  lower load wins
`,
          },
          pros: [
            'O(1) per request even with thousands of servers.',
            'Works with stale or partial load data, so many independent LB nodes avoid herding onto the same "least loaded" server.',
            'Proven to cut maximum load sharply compared with one random choice (Mitzenmacher’s balls-into-bins result).',
          ],
          cons: ['Slightly worse than perfect least-connections in a tiny pool with one LB.', 'Still needs a good load signal and outlier ejection.'],
          useCases: [
            'Envoy’s default `LEAST_REQUEST` uses P2C.',
            'Netflix Zuul edge balancing (choice of 2 plus server-reported utilisation).',
            'Large client-side load balancers.',
          ],
          avoidWhen: 'Avoid it only when you need affinity (same key to same server); then use a hash-based method.',
        },
      ],
    },
    {
      name: 'Hash-based affinity (same key, same server)',
      intro:
        'Sometimes you **want** a key to keep hitting one server: its cache is warm there, or it holds a session or a connection. These methods give affinity while keeping the reshuffle small when servers come and go.',
      strategies: [
        {
          name: 'Consistent hashing (ring hash)',
          plain:
            'Place servers and keys on the same circle of hash values; each key goes to the next server clockwise, so adding a server only moves the keys next to it.',
          how: [
            'Hash each server many times (virtual nodes, e.g. 100–200 each) onto a ring of 2^32 points.',
            'Hash the request key (user id, URL, session id).',
            'Walk clockwise to the first server point: that server owns the key.',
            'Adding a server steals only the arcs before its points: about `1/n` of keys move, not most of them.',
          ],
          diagram: {
            title: 'Ring hash with virtual nodes',
            alt: 'A circle with points for servers A, B and C repeated several times. A key hashes to a point and walks clockwise to the next server point, B. Adding server D moves only the keys between D and the previous point.',
            art: `
             A1 . . . B1
           .             .
         C2      key*     C1      key* walks clockwise
         .         '-->    .      to the next point: B2
         B2                A2
           .             .        add D: only keys in the
             C3 . . . A3          arc before each D point move
`,
          },
          pros: [
            'Only about `1/n` of keys move when the pool changes (the lab measures 15.8% for 5→6 servers).',
            'Keeps per-server caches warm; good for cache tiers and sharded state.',
          ],
          cons: [
            'Hot keys still overload one server; hashing cannot split one key.',
            'Needs enough virtual nodes for an even spread; lookup is O(log n) on the ring.',
            'Uneven request costs per key are ignored.',
          ],
          useCases: ['Routing to cache nodes (Memcached client libraries, Envoy `RING_HASH`).', 'Sticky routing for chat rooms or game sessions by room id.'],
          avoidWhen: 'Avoid it when requests have no natural key or any server can serve any request; load-aware algorithms balance better.',
        },
        {
          name: 'Maglev hashing',
          plain: 'A consistent-hash method from Google that builds a fixed lookup table, so picking a server is one array read and the spread is very even.',
          how: [
            'Each server gets a permutation of table slots derived from two hashes of its name.',
            'Servers take turns claiming their next preferred empty slot until the table (a prime size such as 65,537) is full.',
            'A packet’s 5-tuple hash indexes the table: O(1) per lookup.',
            'When a server leaves, the table is rebuilt; most slots keep their owner.',
          ],
          diagram: {
            title: 'Maglev lookup table',
            alt: 'A row of table slots filled with server letters in a near-even mix. The hash of a connection picks a slot, and that slot names the backend.',
            art: `
 slot:  0  1  2  3  4  5  6  7  8  9 10 ...
 owner: B  A  C  A  B  C  B  A  C  A  B ...
                  ^
   hash(5-tuple) % 65537 = 3 --> backend A

 near-perfect balance, small disruption on change
`,
          },
          pros: ['Constant-time lookup; very even load.', 'Small disruption when backends change, which suits L4 balancers that must keep flows on one host.'],
          cons: [
            'Slightly more keys move than with a ring on changes (it trades some stability for balance).',
            'Rebuilding the table costs CPU on every membership change.',
          ],
          useCases: ['Software L4 balancers: Google Maglev, Envoy `MAGLEV` policy, Cilium.', 'Any balancer that runs per packet at high rates.'],
          avoidWhen: 'Avoid it when you need weighted bounded load per key; use bounded-load consistent hashing instead.',
        },
        {
          name: 'Consistent hashing with bounded loads',
          plain:
            'Consistent hashing with a cap: if the chosen server is already above, say, 125% of the average load, skip it and try the next server on the ring.',
          how: [
            'Compute the average load and a cap `c * average` (c around 1.25).',
            'Walk the ring from the key’s point as usual.',
            'Skip servers already at the cap; take the first one under it.',
          ],
          diagram: {
            title: 'Bounded loads: overflow to the next server',
            alt: 'A key maps to server B, which is above the load cap, so the request moves clockwise to server C, which is under the cap.',
            art: `
  cap = 1.25 x average load
  key --> [B] load 140%  over cap, skip
            '-> [C] load  90%  <-- serve here

  affinity for most keys, no single overload
`,
          },
          pros: ['Keeps most affinity while capping hot servers.', 'Used in practice for cache-friendly routing (e.g. HAProxy `hash-balance-factor`).'],
          cons: ['Some keys move to a cold server during spikes, lowering cache hits.', 'Needs a shared or approximate view of each server’s load.'],
          useCases: ['Video or image cache tiers with skewed popularity.', 'Routing by tenant where a big tenant can spike.'],
          avoidWhen: 'Avoid it when strict affinity is a correctness need (a session that exists only on one host); then fix the state instead.',
        },
        {
          name: 'Sticky sessions (cookie affinity)',
          plain: 'The load balancer sets a cookie naming the server, and later requests with that cookie go back to the same server.',
          how: [
            'First response: LB adds a cookie such as `SERVERID=b2` (or the app sets one the LB reads).',
            'Next requests: the LB reads the cookie and forwards to `b2` if it is healthy.',
            'If `b2` is gone, the LB picks a new server and the in-memory session is lost.',
          ],
          diagram: {
            title: 'Cookie stickiness',
            alt: 'The first request goes through the LB to server B, which returns a cookie naming B. Every later request with that cookie goes to B. If B dies, the user is moved and loses their session.',
            art: `
  1st:  user --> LB --> [B]   Set-Cookie: SERVERID=B
  2nd:  user(SERVERID=B) --> LB --> [B]
  3rd:  user(SERVERID=B) --> LB --> [B]
  B dies: LB --> [C]   session that lived on B is gone
`,
          },
          pros: ['Quick fix for apps that keep sessions in local memory.', 'Keeps per-user local caches warm.'],
          cons: [
            'Uneven load: heavy users pin to one host and new hosts take a long time to fill.',
            'A server crash or deploy logs users out or loses carts.',
            'Rolling deploys and autoscaling become slow because draining must wait for sessions.',
          ],
          useCases: ['Legacy stateful web apps during migration.', 'WebSocket fallback transports that need the same server for a short handshake.'],
          avoidWhen: 'Avoid it as a design choice: put sessions in a shared store (Redis) or a signed token so any server can serve any user.',
        },
      ],
    },
    {
      name: 'Layers, placement and keeping the LB itself up',
      intro:
        'Where the balancer runs matters as much as its algorithm. Large systems stack several kinds: DNS or anycast picks a region, an L4 tier spreads packets, an L7 tier routes requests, and clients or sidecars may balance again.',
      strategies: [
        {
          name: 'L4 (transport-layer) load balancing',
          plain: 'Balance TCP or UDP connections by IP and port, without reading the data inside.',
          how: [
            'Pick a backend for each new connection (often by hashing the 5-tuple).',
            'Remember the choice in a connection table so all packets of the flow follow it.',
            'Forward by NAT, by tunnelling, or by direct server return (backend replies straight to the client).',
          ],
          diagram: {
            title: 'L4: one decision per connection',
            alt: 'A TCP connection from a client is assigned to backend B by hashing its address and port tuple. Every packet of that connection goes to B. The LB never reads HTTP.',
            art: `
  client:5123 -> VIP:443   hash 5-tuple -> [B]
   pkt 1 ------------------------------> [B]
   pkt 2 ------------------------------> [B]
   pkt 3 ------------------------------> [B]
  LB sees IPs and ports only: no URL, no cookie
`,
          },
          pros: [
            'Very fast: millions of packets per second per node; with DSR the return traffic skips the LB.',
            'Works for any protocol (databases, MQTT, gRPC, game UDP).',
            'TLS can stay end-to-end to the backend.',
          ],
          cons: [
            'No routing by path, header or cookie; no retries of a single request.',
            'Balances connections, not requests: long-lived HTTP/2 or gRPC connections create hot backends.',
          ],
          useCases: ['The first tier in front of an L7 fleet (AWS NLB, Maglev, Katran, IPVS).', 'Non-HTTP protocols and very high packet rates.'],
          avoidWhen: 'Avoid it as the only tier for HTTP/2 or gRPC services that need even per-request balancing or content-based routing.',
        },
        {
          name: 'L7 (application-layer) load balancing',
          plain: 'Read each HTTP request and choose a backend per request, using the host, path, headers or cookies.',
          how: [
            'Terminate the client connection (and usually TLS).',
            'Parse the request and match a route: `/api/*` to the API pool, `/img/*` to the image pool.',
            'Pick a backend per request and reuse pooled upstream connections.',
            'Apply retries, timeouts, header rewrites and observability per request.',
          ],
          diagram: {
            title: 'L7: one decision per request',
            alt: 'One HTTP/2 connection from a client carries three requests. The L7 balancer sends the API request to the API pool and the image requests to the image pool, and spreads them across backends.',
            art: `
  one HTTP/2 conn --> L7 LB
   GET /api/cart  --route /api--> [api-1] [api-2]
   GET /img/a.png --route /img--> [img-1]
   GET /api/user  --route /api--> [api-2] (P2C)
  sees URL, headers, cookies; can retry one request
`,
          },
          pros: [
            'Content-based routing, canary by header, per-request retries and timeouts.',
            'Even spread of multiplexed HTTP/2 and gRPC traffic.',
            'One place for TLS, auth hooks, metrics and tracing.',
          ],
          cons: [
            'More CPU per request and an extra hop (roughly sub-millisecond to a few milliseconds).',
            'Must hold TLS keys; becomes a large, shared blast radius for config mistakes.',
          ],
          useCases: ['HTTP APIs and microservices (Envoy, NGINX, HAProxy, AWS ALB).', 'Ingress controllers in Kubernetes.'],
          avoidWhen: 'Avoid it for raw TCP/UDP protocols or when you need the absolute lowest latency per packet.',
        },
        {
          name: 'DNS load balancing (GSLB)',
          plain: 'Answer the same DNS name with different IP addresses, so clients spread across servers or regions before they even connect.',
          how: [
            'Return several A/AAAA records, or one chosen by the client’s location, latency or region health (GeoDNS, latency-based routing).',
            'Use a short TTL (e.g. 30–60 s) so changes spread.',
            'Health-check each region and stop returning a dead one.',
          ],
          diagram: {
            title: 'DNS picks the region',
            alt: 'A user in Europe asks DNS for api.example.com and receives the Frankfurt address; a user in the US receives the Virginia address. Each region then has its own load balancers.',
            art: `
  EU user --api.example.com?--> DNS --> 18.1.1.1 (eu)
  US user --api.example.com?--> DNS --> 54.2.2.2 (us)
                                 |
              health checks: drop a dead region
  caveat: resolvers and apps may cache past the TTL
`,
          },
          pros: ['Global reach with no extra hop on the data path.', 'Simple multi-region failover and geo-routing.'],
          cons: [
            'Coarse and slow: caches ignore or stretch TTLs, so failover can take minutes for some clients.',
            'Cannot see per-server load; one resolver can send a whole ISP to one IP.',
          ],
          useCases: ['Choosing a region or a CDN edge (Route 53, Cloudflare, NS1).', 'Spreading clients across several LB IPs.'],
          avoidWhen: 'Avoid it for fast failover inside a region or for per-request balancing.',
        },
        {
          name: 'Anycast and ECMP',
          plain:
            'Announce the same IP address from many places; the network itself sends each user to the nearest one and spreads flows across many LB machines.',
          how: [
            'Several sites (or several LB nodes) announce the same prefix with BGP.',
            'Internet routing delivers packets to the nearest announcing site.',
            'Inside a site, routers use ECMP (equal-cost multi-path) to hash flows across LB nodes.',
            'If a node stops announcing, routers send its flows elsewhere within seconds.',
          ],
          diagram: {
            title: 'Anycast VIP with ECMP inside the site',
            alt: 'Users in two cities connect to the same IP and reach different nearby sites. Inside one site a router hashes flows across three L4 balancer nodes.',
            art: `
 user (Paris) --1.2.3.4--> [site PAR]
 user (NYC)   --1.2.3.4--> [site NYC]
                                |
                          router (ECMP)
                     /         |         .
               [L4 node] [L4 node] [L4 node]
               all active; lose one, flows rehash
`,
          },
          pros: ['Active-active LB tier with no single VIP owner.', 'Built-in proximity routing and DDoS absorption across sites.'],
          cons: [
            'When a route or node set changes, some flows rehash to a different node; L4 nodes need consistent hashing to keep connections alive.',
            'Needs BGP operations skill and network control.',
          ],
          useCases: ['CDNs and DNS providers; large L4 tiers such as Maglev and Katran.', 'Global front doors (anycast IPs in cloud global load balancers).'],
          avoidWhen: 'Avoid it in small setups without BGP; a managed LB gives the same effect.',
        },
        {
          name: 'Active-passive LB pair (VRRP / keepalived)',
          plain:
            'Two load balancers share one virtual IP; only the active one answers, and the standby takes the IP if the active one stops sending heartbeats.',
          how: [
            'Both nodes run `keepalived`; the active one sends VRRP adverts about once a second.',
            'If the standby misses adverts for about 3 intervals, it claims the VIP and sends gratuitous ARP.',
            'Connection state can be synced (`conntrackd`) so in-flight TCP flows survive.',
          ],
          diagram: {
            title: 'VRRP failover',
            alt: 'The active load balancer owns the virtual IP and sends heartbeats to the standby. When heartbeats stop, the standby takes over the virtual IP.',
            art: `
             VIP 10.0.0.100
                  |
   [LB-1 active] --VRRP advert 1/s--> [LB-2 standby]
        X dies
                   ~3 s no adverts
   [LB-2] claims VIP, gratuitous ARP -> traffic moves
   risk: partition -> both claim VIP (split-brain)
`,
          },
          pros: ['Simple HA for self-hosted NGINX or HAProxy.', 'Fast failover (seconds) on one network segment.'],
          cons: [
            'Half the capacity sits idle.',
            'A network partition can make both nodes active (split-brain), causing ARP flapping and resets.',
            'Limited to one L2 segment; not a scaling solution.',
          ],
          useCases: ['On-premises or VM setups without a cloud load balancer.', 'Protecting a small HAProxy pair in front of databases.'],
          avoidWhen: 'Avoid it at large scale or across zones; use an active-active fleet behind ECMP or a managed LB.',
        },
        {
          name: 'Client-side load balancing',
          plain: 'Each client holds the list of servers and picks one itself, so there is no load balancer box in the middle.',
          how: [
            'Clients get the endpoint list from service discovery (Consul, Eureka, Kubernetes, xDS).',
            'A library or sidecar picks a server per request (P2C, round robin, hashing).',
            'The client also does health tracking, retries and circuit breaking.',
          ],
          diagram: {
            title: 'No middle box: clients choose',
            alt: 'Two clients each receive the server list from a registry and pick servers directly, with no load balancer in between.',
            art: `
       [registry: a, b, c]
          |            |
      list|            |list
          v            v
   [client 1]       [client 2]
     |  P2C            | P2C
     v                 v
    [b]               [a]     no extra hop, no LB to fail
`,
          },
          pros: ['No extra network hop or central bottleneck.', 'Per-request decisions with rich signals (gRPC, Finagle, Envoy sidecars).'],
          cons: [
            'Every client must run the same smart library in every language, or a sidecar.',
            'Thousands of clients each see only their own traffic; stale endpoint lists cause errors.',
          ],
          useCases: ['Internal service-to-service RPC.', 'Service meshes where each sidecar is the load balancer.'],
          avoidWhen: 'Avoid it for public, untrusted clients; you cannot control their logic.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Fast-failing black hole',
      plain:
        'One broken server answers every request with an error in 1 ms. Least-connections sees it as the least busy server and sends it more and more traffic.',
      symptom: 'Error rate jumps to a large share of traffic while only one host is broken; that host shows the highest request rate in the fleet.',
      detect: 'Per-backend error rate and request share on one dashboard; alert when one host’s share of 5xx is far above its share of traffic.',
      prevent:
        'Passive outlier detection (eject after N consecutive 5xx), count errors as slow responses in latency-based scores, and cap ejection to a share of the pool.',
      fix: 'Eject the host, then find why it fails fast (bad deploy, full disk, lost DB credentials) before letting it back.',
      diagram: {
        title: 'Why fast errors attract traffic',
        alt: 'Healthy servers each hold several requests in flight because real work takes time. The broken server returns errors instantly, so it always has zero in flight and keeps winning least-connections.',
        art: `
  [A] ###   3 in flight (real work, 40 ms)
  [B] ###   3 in flight
  [X]       0 in flight (500 in 1 ms)  <-- always "least"
  least-connections keeps choosing X
`,
      },
    },
    {
      name: 'Cold-start pile-on (no slow start)',
      plain:
        'A new or restarted server joins with zero connections, so a dynamic algorithm sends it a burst before its caches, JIT and connection pools are warm.',
      symptom: 'Latency and error spikes right after scale-out or deploys, always on the newest instances.',
      detect: 'Compare p99 by instance age; alert on errors in the first minutes after an instance turns healthy.',
      prevent:
        'Enable slow start (ramp weight over 30–120 s in HAProxy, Envoy, AWS ALB), warm-up requests before readiness, and readiness probes that test real dependencies.',
      fix: 'Lower the new instances’ weight, extend slow start, and add a warm-up phase to the deploy.',
    },
    {
      name: 'Gray failure passes health checks',
      plain:
        'A server is up and `/healthz` returns 200, but real requests are slow or fail because of a bad disk, a stuck thread pool or a broken dependency path.',
      symptom: 'Fleet p99 rises while every health check is green; a fraction of users see timeouts.',
      detect: 'Per-host latency and error metrics from real traffic (passive checks), plus synthetic canary requests that exercise real paths.',
      prevent: 'Use latency-aware balancing (P2C on in-flight or EWMA), outlier detection on latency as well as errors, and timeouts with budgets.',
      fix: 'Eject or drain the outlier host, capture diagnostics, then replace it.',
    },
    {
      name: 'Sticky sessions pin load and lose sessions',
      plain: 'Cookie or IP stickiness keeps heavy users on old servers; new servers stay idle, and a crash on one server logs out everyone pinned to it.',
      symptom: 'Wide CPU spread across identical hosts after scale-out; spikes of "please log in again" after a host dies or a deploy.',
      detect: 'Per-host active sessions and CPU spread; login rate after deploys.',
      prevent:
        'Store sessions in Redis or a signed token so any host can serve any user; if stickiness is unavoidable, use short affinity lifetimes and drain before deploys.',
      fix: 'Move session state out of process, then switch off stickiness.',
    },
    {
      name: 'Hash remap storm on scale events',
      plain:
        'With `hash % n` routing, adding or removing one server moves most keys to new servers at once, emptying their local caches or breaking their affinity.',
      symptom: 'After an autoscale or a single host failure, cache hit ratio drops sharply and the database spikes.',
      detect: 'Hit ratio and backend database QPS correlated with pool membership changes.',
      prevent: 'Use consistent hashing (ring or Maglev) so about `1/n` keys move; add capacity before peaks; avoid flapping membership with hysteresis.',
      fix: 'Pin the pool size temporarily, warm caches, and migrate to consistent hashing.',
    },
    {
      name: 'Stale DNS pins clients to old LB addresses',
      plain:
        'Clients or runtimes cache DNS answers far longer than the TTL, so they keep connecting to load balancer IPs that were removed or to a region that is down.',
      symptom: 'Some clients time out after an LB scale event or regional failover, while new clients work fine.',
      detect: 'Traffic arriving at decommissioned IPs; error rates by client version or runtime.',
      prevent:
        'Respect TTLs in clients (for example the JVM `networkaddress.cache.ttl` setting), keep old IPs serving for a grace period, and prefer anycast for fast failover.',
      fix: 'Keep the old addresses alive until traffic drains to zero, and fix client DNS caching.',
    },
  ],
  matrix: {
    caption:
      'Balancing strategies compared. Latency means added decision cost plus effect on tail latency; numbers are typical approximations, not guarantees.',
    rows: [
      {
        strategy: 'Round robin',
        latency: 'Tiny decision cost; bad p99 with a slow host',
        consistency: 'No affinity',
        complexity: 'Very low',
        cost: 'Lowest',
        bestFor: 'Identical servers, short uniform requests',
      },
      {
        strategy: 'Weighted round robin',
        latency: 'Tiny; blind to degradation',
        consistency: 'No affinity',
        complexity: 'Low (manage weights)',
        cost: 'Low',
        bestFor: 'Mixed instance sizes, canaries',
      },
      {
        strategy: 'Random',
        latency: 'Tiny; chance pile-ups',
        consistency: 'No affinity',
        complexity: 'Very low',
        cost: 'Lowest',
        bestFor: 'Many uncoordinated clients',
      },
      {
        strategy: 'Least connections',
        latency: 'Small; good p99 if errors are ejected',
        consistency: 'No affinity',
        complexity: 'Low–medium',
        cost: 'Low',
        bestFor: 'Long or variable requests',
      },
      {
        strategy: 'Least response time (EWMA)',
        latency: 'Small; best p99 with gray failures',
        consistency: 'No affinity',
        complexity: 'Medium (tuning)',
        cost: 'Low',
        bestFor: 'Heterogeneous RPC fleets',
      },
      {
        strategy: 'Power of two choices',
        latency: 'O(1); near least-conn p99',
        consistency: 'No affinity',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Large pools, many LB nodes',
      },
      {
        strategy: 'IP hash',
        latency: 'Tiny; hot spots behind NAT',
        consistency: 'Affinity by client IP, breaks on resize',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Legacy stateful apps (temporary)',
      },
      {
        strategy: 'Consistent hashing / Maglev',
        latency: 'O(log n) / O(1)',
        consistency: 'Affinity by key; ~1/n keys move',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Cache tiers, L4 flow stability',
      },
      {
        strategy: 'Bounded-load hashing',
        latency: 'Small',
        consistency: 'Mostly affinity, overflow on spikes',
        complexity: 'Medium',
        cost: 'Low',
        bestFor: 'Skewed cache workloads',
      },
      {
        strategy: 'Sticky cookie',
        latency: 'Tiny',
        consistency: 'Strong per-user affinity until host dies',
        complexity: 'Low now, high later',
        cost: 'Hidden cost in uneven load',
        bestFor: 'Migration stopgap only',
      },
      {
        strategy: 'L4',
        latency: 'Lowest (microseconds per packet)',
        consistency: 'Per-connection',
        complexity: 'Medium (network)',
        cost: 'Low per Gbps',
        bestFor: 'First tier, non-HTTP',
      },
      {
        strategy: 'L7',
        latency: 'Adds ~0.1–few ms',
        consistency: 'Per-request routing',
        complexity: 'Medium–high (config)',
        cost: 'More CPU per request',
        bestFor: 'HTTP APIs, gRPC, routing rules',
      },
      {
        strategy: 'DNS / GSLB',
        latency: 'None on data path; slow failover',
        consistency: 'Cached answers can be stale',
        complexity: 'Low–medium',
        cost: 'Low',
        bestFor: 'Region choice',
      },
      {
        strategy: 'Client-side',
        latency: 'No extra hop',
        consistency: 'Each client has its own view',
        complexity: 'High (libraries everywhere)',
        cost: 'No LB boxes',
        bestFor: 'Internal RPC, meshes',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A load balancer forwards requests and keeps mostly soft state, so CAP is about the data stores behind it, not the balancer. The related trade-off is freshness: every LB node acts on a slightly stale view of health and load, and the HA pair must avoid split-brain over who owns the VIP.',
  },
  tools: [
    {
      name: 'NGINX',
      type: 'Open source',
      pickWhen: 'You want a fast, familiar L7 proxy and web server with simple file config (`upstream`, `least_conn`, `hash ... consistent`).',
      avoidWhen: 'You need dynamic API-driven config at scale or rich per-request load signals without the commercial edition.',
    },
    {
      name: 'HAProxy',
      type: 'Open source',
      pickWhen: 'You need a battle-tested L4/L7 balancer with many algorithms, deep health checks, stick tables and a runtime API.',
      avoidWhen: 'You want a full service mesh control plane built in.',
    },
    {
      name: 'Envoy',
      type: 'Open source',
      pickWhen: 'Service mesh or API gateway with xDS dynamic config, P2C least-request, outlier detection and first-class HTTP/2 and gRPC.',
      avoidWhen: 'A small static setup where its configuration complexity is not worth it.',
    },
    {
      name: 'AWS Application Load Balancer',
      type: 'Managed cloud',
      pickWhen: 'HTTP/HTTPS on AWS with host/path routing, autoscaling and no servers to run.',
      avoidWhen: 'Non-HTTP protocols, static IP needs, or extreme per-packet latency.',
    },
    {
      name: 'AWS Network Load Balancer',
      type: 'Managed cloud',
      pickWhen: 'TCP/UDP/TLS at very high throughput with static IPs per zone and client IP preservation.',
      avoidWhen: 'You need path routing, header rules or per-request retries.',
    },
    {
      name: 'Linux IPVS / Katran',
      type: 'Open source',
      pickWhen: 'Self-run L4 at high packet rates (IPVS in the kernel; Katran uses XDP/eBPF).',
      avoidWhen: 'You lack network engineering skills or BGP control; use a managed L4 instead.',
    },
    {
      name: 'keepalived (VRRP)',
      type: 'Open source',
      pickWhen: 'Making a self-hosted LB pair highly available on one network segment.',
      avoidWhen: 'Multi-zone or large fleets; use ECMP/anycast or managed LBs.',
    },
    {
      name: 'gRPC / Finagle client-side balancing',
      type: 'Library',
      pickWhen: 'Internal RPC where clients can run a smart balancer fed by service discovery.',
      avoidWhen: 'Polyglot fleets without a sidecar, or untrusted clients.',
    },
  ],
  companies: [
    {
      company: 'Google',
      what: 'Runs **Maglev**, a software L4 network load balancer on commodity Linux servers. Routers spread packets across Maglev machines with ECMP, and each machine uses consistent hashing plus connection tracking to keep flows on the same backend. It has served Google traffic since 2008.',
      source: {
        title: 'Maglev: A Fast and Reliable Software Network Load Balancer (NSDI 2016)',
        url: 'https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/eisenbud',
      },
    },
    {
      company: 'Netflix',
      what: 'Reworked the Zuul edge balancer to use a **choice-of-2** algorithm instead of round robin, combining join-the-shortest-queue with **server-reported utilisation**, plus probation and warm-up for new servers. Slower servers received less traffic.',
      source: {
        title: 'Rethinking Netflix’s Edge Load Balancing (Netflix TechBlog, 2018)',
        url: 'https://netflixtechblog.com/rethinking-netflixs-edge-load-balancing-695308b5548c',
      },
    },
    {
      company: 'Meta (Facebook)',
      what: 'Open-sourced **Katran**, a C++ library and eBPF/XDP program for a high-performance L4 forwarding plane whose performance scales with the number of NIC receive queues.',
      source: { title: 'Katran (GitHub, facebookincubator)', url: 'https://github.com/facebookincubator/katran' },
    },
  ],
  lab: {
    title: 'Race seven balancing algorithms on a fleet with one slow server',
    goal: 'See with your own numbers why round robin wrecks p99 when one host degrades, why IP hash creates hot spots, how few keys consistent hashing moves, and why L4 spreads HTTP/2 badly. This is a simplified simulation, not a benchmark of real products.',
    prereqs: ['Python 3.8 or newer (standard library only, no installs).', 'About one second of CPU.'],
    file: {
      name: 'lb_lab.py',
      code: `# Load-balancing algorithms on a fleet with one slow host (a simulation, not a benchmark).
# 5 backends, each serves one request at a time. Host e is degraded: 40 req/s instead of 100.
# 300 req/s arrive (68% of total capacity). Same random seed for every algorithm.
import hashlib, heapq, random, bisect

CAP = {"a": 100, "b": 100, "c": 100, "d": 100, "e": 40}
NAMES = list(CAP)
N_REQ, RATE = 30000, 300.0

def h(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)

def workload(seed=7):
    rnd = random.Random(seed)
    t, out = 0.0, []
    for i in range(N_REQ):
        t += rnd.expovariate(RATE)
        client = "client-%d" % min(int(rnd.paretovariate(1.2)), 400)
        out.append((t, client, rnd.expovariate(1.0)))
    return out

def run(algo, seed=7):
    rnd = random.Random(seed + 1)
    free = {n: 0.0 for n in NAMES}
    inflight = {n: [] for n in NAMES}
    ewma = {n: 0.0 for n in NAMES}
    done = []
    rr = [0]
    cur = {n: 0 for n in NAMES}
    lat, count = [], {n: 0 for n in NAMES}
    for t, client, work in workload(seed):
        while done and done[0][0] <= t:
            _, n, l = heapq.heappop(done)
            ewma[n] = l if ewma[n] == 0 else 0.8 * ewma[n] + 0.2 * l
        for n in NAMES:
            q = inflight[n]
            while q and q[0] <= t:
                heapq.heappop(q)
        if algo == "round robin":
            n = NAMES[rr[0] % len(NAMES)]; rr[0] += 1
        elif algo == "weighted RR":
            tot = sum(CAP.values())
            for k in NAMES:
                cur[k] += CAP[k]
            n = max(NAMES, key=lambda k: cur[k]); cur[n] -= tot
        elif algo == "random":
            n = rnd.choice(NAMES)
        elif algo == "least connections":
            n = min(NAMES, key=lambda k: (len(inflight[k]), k))
        elif algo == "power of two":
            x, y = rnd.sample(NAMES, 2)
            n = x if len(inflight[x]) <= len(inflight[y]) else y
        elif algo == "least resp. time":
            n = min(NAMES, key=lambda k: ((len(inflight[k]) + 1) * ewma[k], k))
        else:
            n = NAMES[h(client) % len(NAMES)]
        start = max(t, free[n])
        end = start + work / CAP[n]
        free[n] = end
        heapq.heappush(inflight[n], end)
        heapq.heappush(done, (end, n, end - t))
        lat.append((end - t) * 1000)
        count[n] += 1
    lat.sort()
    p = lambda q: lat[int(q * (len(lat) - 1))]
    return p(0.5), p(0.99), count["e"] / N_REQ, max(count.values()) / N_REQ

print("1) Algorithms vs one slow host (e = 40% speed)")
print("%-18s %8s %9s %8s %8s" % ("algorithm", "p50 ms", "p99 ms", "to e", "busiest"))
for a in ["round robin", "random", "IP hash", "weighted RR", "least connections", "power of two", "least resp. time"]:
    p50, p99, se, mx = run(a)
    print("%-18s %8.1f %9.1f %7.1f%% %7.1f%%" % (a, p50, p99, se * 100, mx * 100))

print()
print("2) Add a 6th server: how many of 10,000 clients change backend?")
clients = ["client-%d" % i for i in range(10000)]
mod5 = [h(c) % 5 for c in clients]
mod6 = [h(c) % 6 for c in clients]
print("mod-N hash        : %5.1f%% moved" % (100 * sum(x != y for x, y in zip(mod5, mod6)) / 10000))
def ring(nodes, vnodes=100):
    pts = sorted((h("%s#%d" % (n, v)), n) for n in nodes for v in range(vnodes))
    keys = [p[0] for p in pts]
    return lambda c: pts[bisect.bisect(keys, h(c)) % len(pts)][1]
r5, r6 = ring(NAMES), ring(NAMES + ["f"])
print("consistent hashing: %5.1f%% moved (ideal 1/6 = 16.7%%)" % (100 * sum(r5(c) != r6(c) for c in clients) / 10000))

print()
print("3) 3 clients, each one long-lived HTTP/2 connection, 10 backends")
l4 = len({h("conn-%d" % i) % 10 for i in range(3)})
print("L4 (per connection): %d of 10 backends get traffic" % l4)
print("L7 (per request)   : 10 of 10 backends get traffic")
print("done")
`,
    },
    run: 'python3 lb_lab.py',
    expect: [
      'least connections      10.1      76.2',
      'IP hash             76502.4',
      'mod-N hash        :  83.7% moved',
      'consistent hashing:  15.8% moved',
      'L4 (per connection): 3 of 10 backends get traffic',
      'done',
    ],
    sample: `1) Algorithms vs one slow host (e = 40% speed)
algorithm            p50 ms    p99 ms     to e  busiest
round robin            16.3   46919.6    20.0%    20.0%
IP hash             76502.4  366735.3    62.8%    62.8%
weighted RR            15.6     107.3     9.1%    22.7%
least connections      10.1      76.2     8.0%    27.6%
power of two           14.1     120.3    11.7%    22.2%
least resp. time       13.9      85.0     1.2%    25.1%
mod-N hash        :  83.7% moved
consistent hashing:  15.8% moved (ideal 1/6 = 16.7%)
L4 (per connection): 3 of 10 backends get traffic
L7 (per request)   : 10 of 10 backends get traffic`,
    observe: [
      'Round robin and random send about 20% of traffic (60 req/s) to host e, which can serve only 40 req/s. Its queue grows for the whole run, so p99 reaches tens of **seconds** even though the fleet as a whole is only 68% busy.',
      'IP hash is worst: the workload has a few very heavy clients (a Pareto distribution, like users behind a big NAT), and one of them hashes to the slow host.',
      'Weighted RR fixes the share only because we told it host e is slow. Least connections, P2C and least response time discover it by themselves.',
      'Least response time sends just 1.2% to host e. That protects latency but means e gets almost no traffic to prove it has recovered.',
      'Adding a sixth server moves 83.7% of clients with `hash % n` but only 15.8% with a ring of 100 virtual nodes per server.',
    ],
    tryNext: [
      'Change `CAP["e"]` to 100 (all hosts equal). Round robin should now be close to the best, which shows when the simple choice is enough.',
      'Raise `RATE` to 400 (91% of capacity) and watch which algorithms survive.',
      'In `ring()`, set `vnodes=1` and compare the moved share and the balance between servers.',
      'Make P2C sample three servers instead of two and see how little extra it gains.',
    ],
    realTool: {
      title: 'Optional: NGINX in front of three echo servers (Docker)',
      prereqs: ['Docker with the Compose plugin.', 'Port 8080 free on your machine.'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  lb:
    image: nginx:1.27
    ports: ["8080:80"]
    volumes: ["./nginx.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [a, b, c]
  a: { image: hashicorp/http-echo, command: ["-text=backend-a"] }
  b: { image: hashicorp/http-echo, command: ["-text=backend-b"] }
  c: { image: hashicorp/http-echo, command: ["-text=backend-c"] }
`,
        },
        {
          name: 'nginx.conf',
          lang: 'nginx',
          code: `upstream app {
    # default is round robin; try one of these instead:
    # least_conn;
    # hash $remote_addr consistent;
    server a:5678;
    server b:5678;
    server c:5678;
}
server {
    listen 80;
    location / { proxy_pass http://app; }
}
`,
        },
      ],
      run: [
        'docker compose up -d',
        'for i in 1 2 3 4 5 6; do curl -s localhost:8080; done',
        'docker compose stop b   # then repeat the curl loop',
        'docker compose down',
      ],
      expected: [
        'The six responses rotate through backend-a, backend-b and backend-c (round robin).',
        'With b stopped, requests go only to a and c after NGINX marks b as failed (passive check, `max_fails` default 1 within `fail_timeout` 10 s).',
        'With `hash $remote_addr consistent;` every curl from your machine returns the same backend.',
      ],
    },
  },
  math: {
    question:
      'Size a self-run L7 load balancer tier for an API with 200,000 requests per second at peak, across 3 availability zones, that must survive losing a whole zone.',
    assumptions: [
      'One proxy core handles about 10,000 HTTP requests per second on kept-alive connections (approximation; measure your own proxy and config).',
      'Clients send 10 requests per connection on average, so 1 in 10 requests starts a new TLS connection.',
      'A full TLS handshake costs about 0.5 ms of CPU (approximation: ECDSA is cheaper, RSA-2048 is more expensive; session resumption is cheaper still).',
      'Run CPU at most 70% at peak. Instances have 8 cores. The average response is 20 KB.',
    ],
    steps: [
      { say: 'Cores for request handling: 200,000 / 10,000', expr: '200000 / 10000', value: 20, unit: 'cores' },
      { say: 'New TLS connections per second: 200,000 / 10', expr: '200000 / 10', value: 20000, unit: 'handshakes/s' },
      { say: 'Cores for handshakes: 20,000 × 0.0005 s of CPU', expr: 's2 * 0.0005', value: 10, unit: 'cores' },
      { say: 'Total cores at 70% target: (20 + 10) / 0.7', expr: '(s1 + s3) / 0.7', value: 42.857, unit: 'cores' },
      { say: 'Instances: 42.9 / 8 = 5.4, round up to 6 that must stay up', expr: 's4 / 8', value: 5.357, unit: 'instances' },
      { say: 'To keep 6 alive after losing 1 of 3 zones, run 6 × 3/2 (3 per zone)', expr: '6 * 3 / 2', value: 9, unit: 'instances' },
      { say: 'Egress bandwidth: 200,000 × 20,000 bytes × 8 bits', expr: '200000 * 20000 * 8 / 1e9', value: 32, unit: 'Gbit/s' },
      { say: 'Per instance with one zone down (6 left): 32 / 6', expr: 's7 / 6', value: 5.333, unit: 'Gbit/s' },
    ],
    answer:
      'About **9 instances of 8 cores (3 per zone)**. Each instance pushes about 5.3 Gbit/s when a zone is down, so it needs at least a 10 Gbit/s network. TLS handshakes alone took a third of the CPU, which is why keep-alive and session resumption matter.',
    sanity:
      'Without the zone-loss rule we would buy 6 instances and fall over exactly when a zone fails. If handshakes were ignored, we would under-size by a third. A managed ALB or NLB removes this sizing work, but you pay for capacity units instead.',
  },
  practice: [
    {
      q: 'A pool has eight identical stateless API servers and short requests of similar cost. One LB node. Which algorithm is enough?',
      options: ['Consistent hashing', 'Round robin', 'IP hash', 'Sticky cookies'],
      answer: 1,
      why: 'With equal servers and equal requests, round robin is simplest and as good as anything. The lab shows its problem appears only when hosts or requests differ.',
    },
    {
      q: 'A gRPC service sits behind an AWS NLB. After scaling from 10 to 20 pods, the new pods stay idle. Why?',
      options: [
        'NLB uses round robin',
        'gRPC uses HTTP/2: one long-lived connection carries many requests, and L4 balances only connections',
        'The pods failed health checks',
        'DNS TTL is too long',
      ],
      answer: 1,
      why: 'L4 picks a backend per connection. Existing clients keep their connections, so new pods get nothing. Use an L7 proxy, client-side balancing, or a max connection age.',
    },
    {
      q: 'You route requests to 50 Memcached nodes. Which method keeps hit ratio high when one node is added?',
      options: ['`hash(key) % n`', 'Round robin', 'Consistent hashing', 'Least connections'],
      answer: 2,
      why: 'Consistent hashing moves about 1/n of keys; modulo moves most of them and empties the caches. Round robin and least connections ignore the key entirely.',
    },
    {
      q: 'One host in a least-connections pool returns HTTP 500 in 1 ms for every request. What happens?',
      options: ['It gets fewer requests', 'It gets more requests, because it always has the fewest in flight', 'Nothing changes', 'The LB restarts it'],
      answer: 1,
      why: 'This is the fast-failing black hole. Add passive outlier ejection on error rate and treat errors as slow in the score.',
    },
    {
      q: 'Thousands of clients balance requests themselves with stale load data. Which pick avoids everyone stampeding the same "least loaded" server?',
      options: ['Global least connections', 'Power of two random choices', 'Round robin from the same start index', 'IP hash'],
      answer: 1,
      why: 'Sampling two at random spreads choices even when the data is stale, while still avoiding the busiest servers.',
    },
  ],
  rapidFire: [
    {
      q: 'L4 vs L7 in one sentence?',
      a: 'L4 balances connections using IPs and ports and is very fast; L7 reads each HTTP request and can route, retry and balance per request at more CPU cost.',
    },
    {
      q: 'Why can round robin hurt p99 badly?',
      a: 'It gives a degraded server the same share as healthy ones; if that share exceeds its capacity, its queue grows without limit and those requests set the tail.',
    },
    {
      q: 'What is power of two choices?',
      a: 'Pick two servers at random and send to the less loaded one; it gives near-best balance at O(1) cost and tolerates stale load data.',
    },
    {
      q: 'How do you remove a server without dropping requests?',
      a: 'Mark it draining: stop new requests, let in-flight ones finish within a timeout, then remove it; the app should also stop accepting keep-alive reuse.',
    },
    {
      q: 'How is the load balancer itself made highly available?',
      a: 'An active-passive pair sharing a VIP (VRRP), or better, many active nodes behind ECMP or anycast, or a managed LB spread across zones.',
    },
  ],
  scenarios: [
    {
      prompt: 'Design load balancing for a chat service with 2 million concurrent WebSocket connections and frequent deploys.',
      level: 'SDE-2',
      clarify: [
        'Messages per second per user and fan-out per message?',
        'Do users need to land on a specific server (room state) or is state shared?',
        'Allowed reconnect rate during deploys?',
      ],
      estimate: [
        '2M connections at roughly 30 KB of buffers and TLS state each ≈ 60 GB of memory across the gateway fleet (approximation).',
        'At 100k connections per gateway, about 20 gateways plus headroom per zone loss (≈ 30).',
        'A deploy that drops 1/30 of connections at once triggers ~67k reconnects; spread them out.',
      ],
      design: [
        'L4 (NLB or Maglev-style) in front, because WebSockets are long-lived and the L4 tier only needs to place connections.',
        'Balance new connections with least connections so newer gateways fill up.',
        'Keep room membership in a shared pub/sub (Redis, Kafka) so any gateway can serve any user; no stickiness needed.',
        'Draining: on deploy, stop accepting, send a reconnect hint with random jitter, then close after a timeout.',
      ],
      failures: [
        'Reconnect storm after a gateway crash: clients back off with jitter; LB rate-limits new connections per gateway.',
        'Imbalance after scale-out: cap connections per gateway and ask old gateways to shed a few percent gently.',
      ],
      tradeoffs: [
        'L4 is cheap and fast but cannot route by path; that is fine because the protocol is one long stream.',
        'Shared pub/sub adds a hop per message but removes sticky sessions and makes deploys safe.',
      ],
      diagram: {
        title: 'WebSocket fleet',
        alt: 'Clients connect through an L4 balancer to many WebSocket gateways, which publish and subscribe to a shared pub/sub bus.',
        art: `
  clients ==WSS==> [L4 LB: least-conn on new conns]
                     |        |        |
                   [gw1]    [gw2]    [gw3] ... ~30
                     |________|________|
                          [pub/sub bus]
`,
      },
      signal: 'Sizes by connections and memory rather than QPS, designs draining and reconnect jitter, and removes stickiness by moving state to a shared bus.',
    },
    {
      prompt:
        'Your p99 doubled although every health check is green. One zone runs on a noisy hardware batch where some hosts are 3× slower. Redesign load balancing so gray failures do not wreck the tail.',
      level: 'SDE-3',
      clarify: [
        'Is the slowness per host or per zone?',
        'Which tier balances: edge L7, sidecars, or clients?',
        'Do retries exist today, and how many tiers retry?',
      ],
      estimate: [
        'If 10% of hosts are 3× slower and round robin gives them 10% of traffic, and they run near capacity, their queues set p99 for the whole service.',
        'A retry at each of 3 tiers can multiply load up to 27× during the incident, so retries must be budgeted.',
      ],
      design: [
        'Switch to P2C on in-flight requests (or peak EWMA latency) so slow hosts receive less work automatically; the lab shows p99 falling from tens of seconds to under about 120 ms for this pattern.',
        'Add passive outlier detection on latency and 5xx, with a maximum ejection share (e.g. 20%) so a shared dependency blip cannot eject everyone.',
        'Retry budgets (e.g. retries ≤ 10% of requests) only at one tier, with deadlines propagated downstream; hedge idempotent reads after the p95.',
        'Zone-aware routing with spill-over: prefer local zone, move traffic out when its error or latency budget is exceeded.',
        'Slow start for hosts returning from ejection, and probe traffic so starved hosts can prove recovery.',
      ],
      failures: [
        'Latency-based balancing starves recovered hosts: keep a minimum share or probe them.',
        'Outlier ejection cascades on a shared dependency: cap ejection and fail open.',
        'Hedging doubles load if unbounded: cap hedges with a token bucket.',
      ],
      tradeoffs: [
        'Latency-aware balancing improves p99 but makes load less even and harder to predict.',
        'Ejection caps keep capacity but accept some bad traffic during real host failures.',
        'One retry tier is safer but gives less resilience to transient errors.',
      ],
      signal:
        'Names gray failure explicitly, picks a load signal that degrades gracefully, bounds every protective mechanism (ejection cap, retry budget, hedge budget) and plans for the starvation side effect.',
    },
  ],
  sources: [
    {
      title: 'NGINX: ngx_http_upstream_module (round robin, least_conn, hash, ip_hash, random)',
      url: 'https://nginx.org/en/docs/http/ngx_http_upstream_module.html',
    },
    { title: 'HAProxy configuration manual: balance', url: 'https://docs.haproxy.org/2.8/configuration.html#4.2-balance' },
    { title: 'Envoy: supported load balancers', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers' },
    {
      title: 'AWS: ALB target group attributes (routing algorithms: round robin, least outstanding requests, weighted random)',
      url: 'https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html',
    },
    {
      title: 'Mitzenmacher: The Power of Two Choices in Randomized Load Balancing (PhD thesis, 1996)',
      url: 'https://www.eecs.harvard.edu/~michaelm/postscripts/mythesis.pdf',
    },
    { title: 'Mirrokni, Thorup, Zadimoghaddam: Consistent Hashing with Bounded Loads (arXiv 2016)', url: 'https://arxiv.org/abs/1608.01350' },
    { title: 'Maglev (NSDI 2016)', url: 'https://www.usenix.org/conference/nsdi16/technical-sessions/presentation/eisenbud' },
    { title: 'Rethinking Netflix’s Edge Load Balancing', url: 'https://netflixtechblog.com/rethinking-netflixs-edge-load-balancing-695308b5548c' },
    { title: 'Katran', url: 'https://github.com/facebookincubator/katran' },
  ],
};

export default c;
