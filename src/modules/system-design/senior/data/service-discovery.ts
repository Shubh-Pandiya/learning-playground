import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'service-discovery',
  framing: {
    clarify: [
      'Is everything on one Kubernetes cluster, or is it a mix of VMs, several clusters and regions? Discovery inside one cluster is a solved problem; across environments it is the design.',
      'How many languages call each other? A client library per language (Eureka-style) costs far more in a polyglot shop than a sidecar or proxy.',
      'How quickly must traffic stop reaching a dead or draining instance: under 5 s, or is a minute acceptable with retries covering the gap?',
      'During a registry outage or partition, should callers keep using the **last known list** (available but possibly stale) or stop routing (correct but down)?',
      'Do you need locality: same-zone routing for latency and cross-AZ cost, or region failover?',
      'What else must ride on the same layer: mTLS, retries, traffic shifting for canaries? That pushes towards a mesh.',
    ],
    drivers: [
      '**Convergence time**: detection + propagation + caller refresh decides how long callers keep hitting a dead instance.',
      '**Failure stance**: discovery should be AP. A stale list with retries beats an empty list.',
      '**Correlated health**: health checks must not remove every instance at once because of a shared dependency.',
      '**Operational ownership**: library per team versus a platform team running a control plane.',
    ],
  },
  variants: {
    caption: 'Component internals (Eureka caches, Consul Raft, EndpointSlices) live in the registry guide; this is about choosing.',
    columns: ['Variant', 'Who picks the instance', 'Convergence', 'Cost', 'Use when'],
    rows: [
      ['**DNS** (A/SRV records)', 'Caller\'s resolver', 'Slow: TTLs plus client caching', 'Lowest; universal', 'Coarse discovery of stable endpoints (an LB, a cluster), not individual instances'],
      ['**Server-side LB** (internal ALB, k8s Service)', 'LB or kube-proxy', 'Seconds (health checks)', 'One extra hop; LB capacity', 'Default inside one platform; clients stay simple'],
      ['**Client-side registry** (Eureka, Consul + client)', 'Library in the caller', 'Seconds to minutes (refresh interval)', 'A library per language', 'Homogeneous stack (e.g. all JVM) that wants per-client balancing'],
      ['**Service mesh sidecar** (Envoy/Istio, Linkerd)', 'Local proxy fed by a control plane (xDS)', 'Seconds; pushed updates', 'Sidecar CPU/memory, platform team', 'Many services and languages needing mTLS, retries and traffic shifting'],
      ['**Proxyless xDS** (gRPC)', 'gRPC client fed by xDS', 'Seconds; pushed', 'gRPC only', 'gRPC-heavy fleets that want mesh features without sidecars'],
    ],
  },
  decisions: [
    {
      title: 'Convergence is a budget, and retries cover the gap',
      hook: 'No discovery system removes a dead instance instantly; the question is how long and who absorbs it.',
      body: [
        'Time until callers stop sending to a dead instance = failure detection (missed heartbeats or probes) + propagation (registry → control plane → callers) + caller refresh. With default Kubernetes probes that is ~30 s to detect; with Eureka defaults it can reach several minutes.',
        'You will never get this to zero, so design for it: callers retry idempotent requests on a **different instance**, and passive health (outlier detection on real traffic) ejects a host after a handful of errors, much faster than any heartbeat.',
      ],
      diagram: {
        type: 'flow',
        title: 'Where the seconds go after a crash',
        nodes: [
          { label: 'Instance dies', tone: 'bad' },
          { label: 'Detect', sub: 'probes/heartbeats: 10–90 s', tone: 'warn' },
          { label: 'Propagate', sub: 'registry → control plane' },
          { label: 'Caller refresh', sub: 'cache/poll interval' },
          { label: 'Traffic stops', tone: 'ok' },
        ],
        caption: 'Passive outlier detection short-circuits the whole chain in a few requests.',
      },
      insight: 'Active health checks tell you about the past; real traffic tells you about now. Use passive ejection plus a retry on another host as the first line, and the registry as the eventual source of truth.',
    },
    {
      title: 'Shallow readiness, and fail open when too many look unhealthy',
      hook: 'A health check that depends on a shared component can remove every instance at once.',
      body: [
        'If every instance\'s readiness check pings the DB, a 20 s DB blip marks the whole fleet unready, the registry empties, and every request fails, including those that never touch the DB. Readiness should mean "this process can serve": started, warmed, not overloaded. Dependency failures belong in the request path, behind breakers.',
        'Build in a fail-open rule. Envoy\'s **panic threshold** (default 50%) ignores health status and balances across all hosts when too few look healthy; Eureka\'s self-preservation stops expiring instances when renewals drop sharply. Both encode the same judgment: mass unhealthiness is more likely a monitoring failure than a mass death.',
      ],
      insight: 'Liveness failures restart pods. A liveness check on a dependency turns a DB blip into a fleet-wide restart storm, with cold caches on the way back.',
    },
    {
      title: 'Graceful shutdown is half of discovery',
      hook: 'Most "discovery errors" happen during deploys, not crashes.',
      body: [
        'On SIGTERM, Kubernetes removes the pod from endpoints and signals the process at roughly the same time, but callers learn about the removal asynchronously. A pod that stops accepting connections at once gets a burst of connection-refused errors from callers that still have it in their list.',
        'The fix is ordering: deregister first, keep serving while the removal propagates (a preStop sleep of a few seconds is the common pragmatic choice), then stop accepting, drain in-flight requests, and exit within the grace period.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Platform', 'Pod', 'Registry', 'Caller'],
        messages: [
          { from: 'Platform', to: 'Pod', label: 'terminate (preStop)' },
          { from: 'Platform', to: 'Registry', label: 'remove endpoint' },
          { from: 'Caller', to: 'Pod', label: 'still routed here', tone: 'warn' },
          { from: 'Registry', to: 'Caller', label: 'updated list', dashed: true },
          { from: 'Pod', to: 'Platform', label: 'drain, then exit', tone: 'ok' },
        ],
        caption: 'Keep serving until every caller has the new list.',
      },
      insight: 'If deploys cause 0.1–1% errors for a few seconds, look at drain ordering before you look at the registry.',
    },
    {
      title: 'The registry must not be a hard dependency of the data path',
      hook: 'A registry outage should freeze the topology, not stop the traffic.',
      body: [
        'Callers cache the last known endpoint list and keep using it when the registry is unreachable. New instances will not be discovered and dead ones will not be removed, but existing traffic flows, and retries plus outlier detection handle the dead ones.',
        'This is the AP choice, and it is right for discovery: briefly stale routing is cheap, an empty routing table is an outage. Keep strongly consistent stores (etcd, ZooKeeper) for leader election and config, where a stale answer is a correctness bug.',
      ],
      insight: 'Ask "what happens to a running request path if the registry is down for 10 minutes?" If the answer is "it fails", the design has turned a control plane into a data-plane dependency.',
    },
    {
      title: 'Locality and multi-cluster routing',
      hook: 'Once you span zones and regions, "any healthy instance" is no longer the right answer.',
      body: [
        'Prefer same-zone instances for latency and cost (on AWS cross-AZ traffic is billed in both directions), and fail over to other zones only when the local zone lacks healthy capacity. Envoy and Istio express this as locality-weighted or priority-based load balancing.',
        'Across clusters, export only the services that need it, and decide whether failover is automatic (a priority list) or manual. Automatic cross-region failover can move a whole region\'s load onto another that cannot carry it.',
      ],
      insight: 'Zone-aware routing needs balanced capacity per zone. If one zone has 2 instances and another 10, strict locality overloads the small zone.',
    },
  ],
  evolution: [
    { scale: 'A few services on VMs', design: 'An internal load balancer per service with health checks; DNS names point at the LBs.', trigger: 'Autoscaling churn and LB cost or hops start to matter; config changes for every new service.' },
    { scale: 'One Kubernetes cluster', design: 'Services + readiness probes + kube-proxy; preStop drain; client retries on idempotent calls.', trigger: 'Need for per-request routing, retries, mTLS and canaries consistently across many languages.' },
    { scale: '50+ services, polyglot', design: 'Service mesh (xDS control plane, sidecars or proxyless gRPC), outlier detection, locality-aware routing.', trigger: 'Multiple clusters or regions, and VM workloads that must join the same discovery.' },
    { scale: 'Multi-cluster / multi-region', design: 'Federated discovery with explicit service export, zone and region failover priorities, capacity-aware failover.', trigger: 'Control-plane scale (watch fan-out) and blast radius of a single global control plane.' },
  ],
  failures: [
    { name: 'Errors on every deploy', symptom: 'Short bursts of connection-refused or 502s during rollouts.', detect: '5xx rate aligned with deploy events; errors concentrated on terminating pods.', mitigate: 'preStop delay longer than propagation, connection draining, and retries on idempotent calls to another instance.' },
    { name: 'Correlated health-check removal', symptom: 'A shared dependency blips and every instance leaves the pool; total outage.', detect: 'Healthy-endpoint count for a service drops sharply at once.', mitigate: 'Shallow readiness checks; panic threshold or self-preservation; dependency handling in the request path.' },
    { name: 'Registry unavailable', symptom: 'New instances get no traffic; scaled-in instances keep getting it.', detect: 'Registry error rate and watch disconnects; endpoint-list age in clients.', mitigate: 'Clients cache last known good; registry deployed with quorum across zones; alert on staleness.' },
    { name: 'Zombie instance', symptom: 'An instance passes health checks but returns errors or very slow responses.', detect: 'Per-host error rate and latency from real traffic.', mitigate: 'Outlier detection on real traffic, with an ejection cap.' },
    { name: 'Control-plane fan-out overload', symptom: 'Registry CPU saturated after a mass restart; updates arrive late everywhere.', detect: 'Watch count, push latency, full-sync rate.', mitigate: 'Incremental (delta) updates, subscribe only to services you call, jittered reconnects.' },
  ],
  numbers: [
    { label: 'Kubernetes readiness probe defaults', value: 'every 10 s, 3 failures', note: '≈ 30 s before an unready pod leaves endpoints' },
    { label: 'Eureka defaults', value: '30 s renew, 90 s expiry, 30 s client fetch', note: 'worst case several minutes before callers stop' },
    { label: 'Pod termination grace period (default)', value: '30 s' },
    { label: 'Envoy panic threshold (default)', value: '50% healthy' },
    { label: 'Envoy outlier ejection (default)', value: '5 consecutive 5xx' },
    { label: 'JVM DNS cache (no security manager)', value: '30 s', note: '`networkaddress.cache.ttl`' },
    { label: 'AWS cross-AZ data transfer', value: '$0.01/GB each way' },
  ],
  capacity: {
    question: '500 services × 20 instances = 10,000 instances, each registry entry ~1 KB. Every instance is also a caller that refreshes its view every 30 s. What does full-list polling cost, and what should you do instead?',
    steps: [
      'Full registry = 10,000 × 1 KB = 10 MB.',
      'Full polling: 10,000 callers / 30 s ≈ 333 fetches/s × 10 MB ≈ 3.3 GB/s from the registry. Not viable.',
      'Deltas: with ~1% of instances changing per minute (100 changes), each caller receives ~100 KB/min, so 10,000 callers ≈ 1 GB/min ≈ 17 MB/s.',
      'Scope: callers subscribe only to the ~10 services they call (10/500 = 2% of changes), so ≈ 0.3 MB/s in total.',
    ],
    answer: 'Full polling needs ~3.3 GB/s; deltas scoped to the services each caller uses need ~0.3 MB/s. Incremental, scoped updates are what make discovery scale (xDS deltas, Eureka delta fetches, k8s EndpointSlices).',
  },
  pitfalls: [
    { trap: '"Just use DNS."', better: 'DNS is fine for stable endpoints like an LB, but TTLs and client caches make it slow for instances, and it has no health semantics. Say what converges how fast.' },
    { trap: 'A readiness check that verifies the DB, cache and downstream services.', better: 'Readiness reflects only this process; dependency failure is handled per request with breakers, and a panic threshold fails open.' },
    { trap: '"The registry is a single point of failure, so make it strongly consistent."', better: 'Make clients cache the last known list so a registry outage freezes topology instead of stopping traffic; discovery should be AP.' },
    { trap: 'Ignoring deploys.', better: 'Deregister, wait for propagation, then drain. Most discovery errors happen at shutdown.' },
    { trap: 'A mesh for five services.', better: 'Kubernetes Services plus probes cover most needs; adopt a mesh when you need mTLS, retries and traffic shifting across many services and languages.' },
  ],
  interview: [
    {
      q: 'Client-side discovery, server-side discovery, or a service mesh: how do you choose?',
      a: 'Server-side (a Kubernetes Service or internal LB) is the default: no client code, one hop, health checks included. Client-side registries remove the hop and allow smarter per-client balancing, but need a library per language, so they fit homogeneous stacks like the Netflix JVM fleet. A mesh gives client-side behaviour without the library, plus mTLS, retries and traffic shifting, at the cost of sidecars and a platform team. I pick by language count, feature needs and who will operate it.',
      followUps: ['What does a mesh cost in latency and resources?', 'How does proxyless gRPC change the trade-off?'],
      seniorSignal: 'Chooses on organisational and operational factors, not on which is newest.',
    },
    {
      q: 'An instance crashes. How long until callers stop sending it traffic, and how do you shorten it?',
      a: 'It is detection plus propagation plus caller refresh: about 30 s with default k8s probes, and minutes with default Eureka settings. Shortening probe intervals helps a little but adds load and false positives. The bigger wins are passive outlier detection on real traffic, which ejects after a few errors, and retrying idempotent calls on another instance, so users never see the window.',
      followUps: ['Why not probe every 100 ms?', 'What about non-idempotent calls during that window?'],
      seniorSignal: 'Breaks the window into stages and closes it with passive health and retries rather than aggressive probing.',
    },
    {
      q: 'Your database has a 20 s blip and the entire service goes dark for two minutes. Explain.',
      a: 'The readiness (or worse, liveness) checks included the DB. Every instance went unready together, the endpoint list emptied, and recovery took longer than the blip because pods had to be re-added, or restarted with cold caches. Fix: shallow readiness, dependency handling in the request path behind a breaker, and a fail-open panic threshold so mass unhealthiness does not empty the pool.',
      followUps: ['What should a readiness check contain?', 'When is a deep health check useful?'],
      seniorSignal: 'Identifies correlated health checks as an outage amplifier and knows about panic thresholds.',
    },
    {
      q: 'Rolling deploys cause a 0.5% error spike every time. What is going on?',
      a: 'Terminating pods stop accepting connections before every caller has dropped them from its endpoint list, because removal propagates asynchronously. I would add a preStop delay longer than the propagation time, keep serving during it, then drain in-flight requests and exit within the grace period. Callers should also retry idempotent requests on another instance.',
      followUps: ['How long should the preStop sleep be?', 'What about long-lived connections such as gRPC or WebSockets?'],
      seniorSignal: 'Knows the shutdown ordering problem and fixes it at the source instead of blaming the registry.',
    },
    {
      q: 'Should a service registry be CP or AP?',
      a: 'For discovery, AP. Callers prefer a slightly stale list over none, and stale entries are handled by retries and outlier detection. Eureka is explicitly AP; Consul\'s catalog is Raft-backed (CP), but clients and DNS can serve stale reads, and Kubernetes clients keep their last state on a watch disconnect. Strong consistency matters for leader election and config, not for "which IPs serve inventory".',
      followUps: ['What would a CP registry do during a partition?', 'Where would you want CP?'],
      seniorSignal: 'Matches the consistency model to the cost of staleness and knows how real systems behave.',
    },
  ],
  takeaways: [
    'Discovery has a **convergence window**; retries on another instance and passive ejection hide it.',
    'Readiness reflects only the process. Dependency-based checks remove the whole fleet at once.',
    'Fail open when too many instances look unhealthy (panic threshold, self-preservation).',
    'Most discovery errors happen during **shutdown**: deregister, wait, drain, exit.',
    'Discovery is AP: a registry outage should freeze topology, not stop traffic.',
    'Pick server-side, client-side or mesh by languages, features and who operates it.',
  ],
};

export default d;
