import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'load-balancing',
  framing: {
    clarify: [
      'What is the **peak-to-average ratio** and how fast does traffic ramp? A 3× spike over 30 s needs pre-provisioned headroom; a 3× rise over an hour can be autoscaled.',
      'What is the unit of failure you must survive: one instance, one AZ, or one region? N+1 instances and N+1 zones lead to very different fleet sizes.',
      'Are connections short HTTP requests or long-lived (gRPC, WebSocket, HTTP/2)? Long-lived connections break connection-level balancing.',
      'Is any state held in the app tier today (sessions, uploads in progress, in-memory caches)? That decides whether instances are really interchangeable.',
      'Are requests uniform in cost, or do a few endpoints cost 100× the median? Skewed cost makes round-robin unfair and drives the algorithm choice.',
      'Who calls this tier: browsers over the internet, or internal services that could balance client-side?',
    ],
    drivers: [
      '**Headroom per failure domain**: with 3 AZs, each must run at ≤ 66% of its capacity so the other two can absorb a lost zone.',
      '**Utilisation vs latency**: queueing delay grows as 1/(1−ρ); past ~70% utilisation p99 climbs steeply, so "100% busy" is never the target.',
      '**Statelessness**: horizontal scaling only works if any instance can serve any request; state must live below (DB, cache) or outside (token).',
      '**Connection model**: request-level (L7) balancing is needed once one connection carries many requests.',
      '**Blast radius of the balancer itself**: the LB tier, its config and its health checks are now on every request path.',
    ],
  },
  variants: {
    caption: 'Pick the layer by what you need to see (packets, connections or requests) and who owns the balancing decision.',
    columns: ['Variant', 'Balances', 'Strength', 'Weakness', 'Use when'],
    rows: [
      ['**DNS round-robin / GeoDNS**', 'Resolvers, per lookup', 'Global, no box in the path', 'TTL caching makes failover slow and uneven', 'Spreading across regions or LB clusters, never across app instances'],
      ['**L4 (NLB, Maglev, IPVS)**', 'TCP/UDP flows', 'Millions of packets/s, low latency, protocol-agnostic', 'Cannot see requests; one HTTP/2 connection pins to one backend', 'Front tier in front of L7 proxies; non-HTTP traffic'],
      ['**L7 proxy (ALB, Envoy, HAProxy, NGINX)**', 'Individual requests', 'Path routing, retries, per-request balancing, outlier ejection', 'More CPU per request; terminates TLS; config is a risk', 'Default for HTTP/gRPC services'],
      ['**Client-side (gRPC LB, Finagle, mesh sidecar)**', 'Requests, chosen by the caller', 'No extra hop; caller sees its own latency', 'Every client needs the logic and fresh endpoint lists', 'East-west service-to-service traffic at scale'],
      ['**Anycast + edge**', 'Users to nearest PoP via BGP', 'Absorbs DDoS; global failover in seconds', 'Needs your own network or a CDN; route flaps move flows', 'Global front door (Cloudflare, Google Front End)'],
    ],
  },
  decisions: [
    {
      title: 'Size for the failure domain, not the average',
      hook: 'N+1 instances is not enough if all instances share one AZ.',
      body: [
        'Start from peak load and the per-instance safe throughput (measured at the latency SLO, typically 60–70% CPU, not at 100%). Then add capacity for the largest failure you promise to survive. Losing one of 20 instances costs 5%; losing one of 3 AZs costs 33%, so each zone must run at two-thirds of its safe capacity.',
        'Deploys are a failure domain too. A rolling deploy with 25% surge and 25% unavailable removes a quarter of capacity for minutes, every day. If a deploy during peak hurts, the fleet is sized for average, not for operations.',
      ],
      table: {
        columns: ['Survive', 'Spare capacity', 'Fleet at 10 units of peak load'],
        rows: [
          ['1 instance of 10', '+10%', '11 instances'],
          ['1 AZ of 3', '+50%', '15 instances (5 per AZ)'],
          ['1 region of 2 (active-active)', '+100%', '20 instances per region pair'],
        ],
      },
      insight: 'State the failure you are sizing for out loud. "N+1" without a failure domain is how a zone outage turns into a regional one.',
    },
    {
      title: 'Health checks: shallow for routing, deep for alerting',
      hook: 'A health check that tests the database can take the whole fleet out when the database blips.',
      body: [
        'If every instance\'s health check queries the DB, a 10-second DB stall marks every instance unhealthy at once and the LB has nowhere to send traffic. The LB health check should answer "can this process serve requests?" (event loop alive, not overloaded). Dependency health belongs in dashboards and alerts, where a human or a circuit breaker reacts.',
        'Add passive checks (outlier ejection on 5xx or latency) because active probes hit a cheap endpoint and miss "up but slow". Cap ejection: Envoy, for example, stops honouring health status when fewer than 50% of hosts are healthy (panic threshold) and spreads load over all of them instead.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Shallow (liveness)', points: ['Process and threads alive', 'Fails one instance at a time', 'Used for LB routing'], tone: 'ok' },
          { name: 'Deep (dependencies)', points: ['Checks DB, cache, downstreams', 'Fails all instances together', 'Use for alerts, not routing'], tone: 'warn' },
        ],
        caption: 'Correlated health-check failure is a classic way to turn a partial outage into a total one.',
      },
      insight: 'When most of the fleet looks unhealthy, the health check is the likeliest thing that is wrong. Fail open past a threshold.',
    },
    {
      title: 'Long-lived connections need request-level balancing',
      hook: 'L4 balancing of HTTP/2 or gRPC puts all of a client\'s requests on one backend.',
      body: [
        'A gRPC client opens one HTTP/2 connection and multiplexes thousands of requests over it. An L4 balancer (or a Kubernetes ClusterIP Service via kube-proxy) picks a backend per connection, so newly scaled-out pods receive nothing while old pods run hot. The fix is an L7 proxy, client-side balancing with a resolver that watches endpoints, or a maximum connection age that forces periodic reconnection.',
        'WebSockets are worse: connections last hours, so a deploy or a scale-out leaves load skewed until clients reconnect. Drain gradually and spread reconnects with jitter, or every client returns in the same second.',
      ],
      insight: 'If autoscaling adds pods but their CPU stays flat, suspect connection-level balancing before suspecting the autoscaler.',
    },
    {
      title: 'Retries and overload: the LB can amplify an outage',
      hook: 'Three layers that each retry three times turn one failure into 27 requests.',
      body: [
        'Retries are cheap insurance against a single bad instance and a disaster during overload. When backends are slow because they are saturated, retries add load exactly when there is none to spare. Bound them globally: a retry budget (for example, retries may add at most 10–20% on top of normal traffic) plus retries only on idempotent requests and only at one layer.',
        'Pair the LB with load shedding on the backends: an instance that is at its concurrency limit should reject fast (503) so the LB tries another instance, rather than queueing work it will finish after the client has timed out.',
      ],
      insight: 'Retry at one layer, with a budget and jittered backoff. Unbounded retries at every hop are the most common outage amplifier.',
    },
    {
      title: 'Zero-downtime deploys are an LB feature',
      hook: 'Killing an instance with requests in flight produces errors no matter how good the code is.',
      body: [
        'The sequence is: mark the instance draining so the LB stops sending new requests, wait for in-flight requests to finish (bounded by the longest request timeout), then stop the process. AWS target groups default to a 300 s deregistration delay; most HTTP APIs need 30–60 s. New instances should get slow start (ramped weight) so a cold JIT or empty local cache does not take full traffic immediately.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Deployer', 'LB', 'Old pod', 'New pod'],
        messages: [
          { from: 'Deployer', to: 'New pod', label: 'start, warm up' },
          { from: 'New pod', to: 'LB', label: 'readiness passes', tone: 'ok' },
          { from: 'Deployer', to: 'LB', label: 'drain old pod' },
          { from: 'LB', to: 'Old pod', label: 'no new requests' },
          { from: 'Old pod', to: 'Deployer', label: 'in-flight done', dashed: true },
          { from: 'Deployer', to: 'Old pod', label: 'SIGTERM' },
        ],
        caption: 'Readiness before traffic, drain before kill.',
      },
      insight: 'Separate readiness (take traffic) from liveness (restart me). Conflating them restarts pods that are merely busy.',
    },
  ],
  evolution: [
    { scale: '~100 RPS', design: 'One instance, maybe a managed PaaS. A second instance mostly buys deploys without downtime.', trigger: 'Deploys cause errors, or one instance failure is a full outage.' },
    { scale: '~1k–10k RPS', design: 'Managed L7 LB (ALB, Cloud Load Balancing) across 2–3 AZs, stateless app tier, autoscaling on CPU or request count.', trigger: 'Service count grows; east-west calls multiply and need retries, timeouts and balancing of their own.' },
    { scale: '~100k RPS', design: 'L4 tier in front of an L7 proxy fleet (Envoy, HAProxy); client-side or mesh balancing for internal traffic; outlier ejection and retry budgets.', trigger: 'Users are global; one region\'s latency and blast radius become the limit.' },
    { scale: '1M+ RPS, multi-region', design: 'Anycast or GeoDNS to regional edges, cell-based backends so one bad deploy or config hits one cell, and global traffic steering by capacity and health.', trigger: 'The LB control plane and config pushes become the main outage source; invest in staged config rollout.' },
  ],
  failures: [
    { name: 'Correlated health-check failure', symptom: 'All targets marked unhealthy at once; LB returns 502/503 for everything while instances are actually fine.', detect: 'Healthy host count drops to near zero across a target group; health-check failures correlate with a dependency alert.', mitigate: 'Shallow liveness checks for routing, panic threshold or fail-open, and dependency checks only in alerting.' },
    { name: 'Uneven load after scale-out', symptom: 'New instances idle, old ones at high CPU; p99 does not improve after adding capacity.', detect: 'Per-instance request rate and CPU spread (max/median > 1.5); connection counts per backend.', mitigate: 'L7 or client-side balancing, max connection age, least-request or P2C instead of round-robin.' },
    { name: 'Retry storm', symptom: 'Backend QPS rises to several times client QPS during an incident; recovery stalls even after the root cause is fixed.', detect: 'Ratio of upstream requests to downstream requests; retry counters per route.', mitigate: 'Retry budgets, retries at one layer only, exponential backoff with jitter, fast load shedding at backends.' },
    { name: 'AZ loss overloads survivors', symptom: 'One zone fails and the remaining zones saturate, turning a partial outage into a full one.', detect: 'Per-AZ utilisation above 66% at peak (3-AZ fleet) on a capacity dashboard, before the incident.', mitigate: 'Size for zone loss, pre-scale or keep warm capacity, and shed low-priority traffic first.' },
    { name: 'Deploy errors from unclean shutdown', symptom: 'A burst of 502s or connection resets at every deploy.', detect: '5xx rate aligned with deploy markers; LB "target connection error" metrics.', mitigate: 'Readiness gates, connection draining with a sane timeout, graceful SIGTERM handling, slow start.' },
  ],
  numbers: [
    { label: 'Queueing delay at utilisation ρ (M/M/1)', value: '∝ 1/(1−ρ)', note: '3.3× service time at 70%, 10× at 90%' },
    { label: 'Safe target CPU per instance', value: '~50–70%', note: 'lower for latency-critical or spiky tiers' },
    { label: 'Spare capacity to survive 1 of 3 AZs', value: '+50%' },
    { label: 'L7 proxy added latency', value: '~0.2–1 ms p50', note: 'more with TLS handshakes and heavy filters' },
    { label: 'Typical active health-check interval', value: '5–10 s, 2–3 failures to eject' },
    { label: 'AWS target group deregistration delay (default)', value: '300 s', note: 'most APIs want 30–60 s' },
    { label: 'Retry budget rule of thumb', value: '≤ 10–20% extra load' },
  ],
  capacity: {
    question: 'An API peaks at 24k RPS with p99 SLO 200 ms. Load tests show one instance holds 1,000 RPS at 65% CPU within the SLO. You run in 3 AZs and must survive losing a zone during a deploy. How many instances?',
    steps: [
      'Base need at peak: 24k / 1,000 = 24 instances at the safe utilisation.',
      'Survive one AZ: the remaining two zones must carry 24 instances\' worth, so each zone needs 12, total 36.',
      'Deploy headroom: rolling deploys with 10% unavailable remove ~1 instance per zone at a time, so add 1 per zone: 13 per zone.',
      'Total: 39 instances, average CPU at peak ≈ 24/39 × 65% ≈ 40% with all zones healthy.',
    ],
    answer: 'About 39 instances (13 per AZ). Running at ~40% CPU on a normal peak looks wasteful, but it is the price of surviving a zone loss mid-deploy; the alternative is cheaper capacity that fails exactly when you need it.',
  },
  pitfalls: [
    { trap: '"Put a load balancer in front and add servers as needed."', better: 'Name the failure domain, size per zone for it, state the safe utilisation from a load test, and say how the tier stays stateless.' },
    { trap: 'Health checks that verify the database and every dependency.', better: 'Liveness for routing, dependency health for alerting, and a panic threshold so a shared dependency cannot eject the whole fleet.' },
    { trap: 'Sticky sessions to "fix" login state.', better: 'Move session state to a shared store or a signed token; reserve affinity for cache locality and use consistent hashing with bounded load for it.' },
    { trap: 'Retries at every layer for resilience.', better: 'Retry once, at one layer, on idempotent calls, under a retry budget with jittered backoff.' },
    { trap: 'Treating the LB as infinitely scalable.', better: 'Know its limits (connections, new connections/s, config size), pre-warm or scale it for known events, and roll config out in stages.' },
  ],
  interview: [
    {
      q: 'How many servers do you need for 30k RPS?',
      a: 'I would not divide by a vendor number; I would load-test one instance to find the RPS at which p99 still meets the SLO, usually around 60–70% CPU. Say that is 1,500 RPS: 20 instances at peak. Then I add capacity for the failure domain I promise to survive: with 3 AZs, each zone must carry half the load, so 30, plus a little for deploys. I would also check whether request cost is skewed, because one heavy endpoint can make a per-instance average meaningless.',
      followUps: ['Why not run at 90% CPU?', 'How does autoscaling change this number?', 'What if one endpoint is 50× more expensive?'],
      seniorSignal: 'Derives capacity from a measured SLO-bound throughput and a named failure domain, not from averages.',
    },
    {
      q: 'Your autoscaler added 10 pods but latency did not improve. Why?',
      a: 'The new pods are probably not getting traffic. With HTTP/2 or gRPC behind L4 balancing (a ClusterIP Service, an NLB), each client connection is pinned to one backend, so existing connections stay on old pods. I would check per-pod RPS and connection counts. Fixes are L7 balancing (Envoy, a mesh, an ALB with gRPC support), client-side balancing with endpoint watching, or a max connection age on the server so clients reconnect and spread.',
      followUps: ['How would you see this in metrics?', 'What does max connection age cost?'],
      seniorSignal: 'Knows the connection-vs-request balancing distinction and checks per-instance distribution before blaming capacity.',
    },
    {
      q: 'Design health checks for a service that depends on a database and a cache.',
      a: 'The LB check is shallow: the process can accept and serve a trivial request and is not at its concurrency limit. It must not check the DB, because a DB stall would eject every instance simultaneously. Dependency health is exported as metrics and drives alerts and circuit breakers. I add passive outlier detection on 5xx and latency to catch "up but slow", with an ejection cap so no more than a fraction of hosts can be removed.',
      followUps: ['What is a panic threshold?', 'How do readiness and liveness differ in Kubernetes?'],
      seniorSignal: 'Reasons about correlated failure: health checks are a fleet-wide control loop that can cause outages.',
    },
    {
      q: 'An AZ goes down and the remaining zones fall over too. Post-mortem?',
      a: 'The fleet was sized for normal peak, not for zone loss: each zone ran above two-thirds of its safe capacity, so the survivors saturated. Autoscaling could not help in time because new instances take minutes and the backlog grew in seconds. Fixes: size each zone for N−1 zones, alert on per-zone peak utilisation as a capacity SLO, shed low-priority traffic under overload, and run game days that actually drain a zone.',
      followUps: ['How do you justify the extra 50% cost?', 'Would cross-zone load balancing have helped?'],
      seniorSignal: 'Turns the failure into a capacity policy with a measurable alert, and tests it with a drill.',
    },
    {
      q: 'L4 or L7 load balancer for a new public HTTP API?',
      a: 'L7 by default: per-request balancing, path routing, retries, header-based canaries and TLS termination are worth the extra CPU. At large scale I put an L4 tier (NLB, Maglev-style) in front of the L7 fleet, because L4 handles raw packets and DDoS volume cheaply and lets me scale and replace L7 proxies without changing the public address. For non-HTTP protocols or when I must not terminate TLS, L4 only.',
      followUps: ['Where does TLS terminate, and why?', 'How does the L4 tier keep flows stable when L7 nodes change?'],
      seniorSignal: 'Treats it as a layered architecture with clear responsibilities, not an either/or.',
    },
  ],
  takeaways: [
    'Size per **failure domain**: surviving 1 of 3 AZs means each zone runs at ≤ 66% of safe capacity.',
    'Safe capacity is measured at the **latency SLO**, not at 100% CPU; queueing makes p99 explode past ~70%.',
    'Shallow health checks for routing, deep checks for alerting, and **fail open** when most of the fleet looks dead.',
    'HTTP/2 and gRPC need **request-level** balancing; L4 pins a connection to one backend.',
    'Bound retries with a **budget** at one layer; unbounded retries amplify outages.',
    'Readiness, draining and slow start make deploys invisible to users.',
  ],
};

export default d;
