import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'registry',
  eli5: {
    analogy: 'The hospital switchboard and its on-call board',
    story: [
      'In a big hospital, doctors move between wards all day. Nobody memorises which room a cardiologist is in right now. You call the switchboard, and the switchboard reads the on-call board.',
      'Doctors sign in when a shift starts and sign out when it ends. If a doctor stops answering the pager, the board marks them away. Each nurse station keeps a photocopy of the board, so calls still work if the switchboard is busy.',
      'A **service registry** is that board for software. Instances of a service start, move and die all the time. The registry keeps the current list of healthy addresses for each service name. Callers read a local copy and pick one.',
      'Without it you hard-code addresses. Then every scale-out needs a config push, dead machines keep getting calls, and new machines sit idle.',
    ],
    mapping: [
      { everyday: 'The on-call board', technical: 'The **catalog**: service name to a list of instances (IP, port, zone, version, health).' },
      { everyday: 'A doctor signing in and out', technical: '**Registration** and **deregistration**, done by the instance itself or by an orchestrator.' },
      {
        everyday: 'The pager check every few minutes',
        technical: 'A **heartbeat** that renews a **lease** (TTL), or a **health check** that probes the instance.',
      },
      {
        everyday: 'The photocopy at each nurse station',
        technical: 'The **caller-side cache**: a client library, sidecar proxy, kube-proxy rules or a DNS cache.',
      },
      {
        everyday: 'Calling the switchboard to be put through',
        technical: '**Server-side discovery**: call a stable name or virtual IP and a load balancer picks the instance.',
      },
      {
        everyday: 'Board updates phoned to each station',
        technical: '**Propagation**: polling, long-poll, watch streams or push (xDS) that refresh the caches.',
      },
    ],
    terms: [
      { term: 'Service discovery', means: 'Turning a stable service name into the current set of healthy addresses at call time.' },
      { term: 'Lease / TTL', means: 'A registration that expires unless it is renewed in time, so a crashed instance disappears on its own.' },
      { term: 'Health check', means: 'A probe (HTTP, TCP, gRPC or script) that asks an instance if it can serve right now.' },
      { term: 'Staleness window', means: 'How long callers keep using an old list after something changed: detection time plus every cache refresh.' },
      {
        term: 'Control plane vs data plane',
        means: 'The registry is control plane (background updates). The request path only reads the local copy (data plane).',
      },
      { term: 'xDS', means: 'Envoy’s family of gRPC APIs (CDS, EDS, LDS, RDS) that push clusters and endpoints to proxies and gRPC clients.' },
      { term: 'Last-known-good', means: 'Keeping the most recent valid list when the registry is unreachable or answers with nonsense.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Register, stay alive, propagate, call',
      alt: 'An instance registers with the registry and renews its lease. The registry commits the change, bumps an index and pushes it to watchers. The caller keeps a local cache, picks an instance per request and retries on another one if the pick fails.',
      art: `
 [orders pod 10.1.4.17]
   | 1 register(name, ip:port, zone, meta)
   | 2 renew lease every ttl/3  (or agent probes /ready)
   v
 [registry: 3-5 voters]  3 commit, index 41 -> 42
   | 4 push / watch fires / next poll (background)
   v
 [caller cache: orders -> {a, b, c}]   last-known-good
   | 5 pick per request: round robin, p2c, same zone
   v
 [orders instance b]  6 fails? retry on c, eject b
 ------------------------------------------------------
 hot path = steps 5-6 only (microseconds, no registry)
 crash -> lease expires -> removal -> caches refresh
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'The catalog is a map `service -> instances` plus a monotonic **index** (Consul `X-Consul-Index`, etcd revision, Kubernetes `resourceVersion`). Each instance row carries address, port, zone, version tags and health. Readers ask “what changed since index N”, which makes deltas and watches cheap.',
      },
      {
        layer: 'Memory',
        detail:
          'The whole catalog is small: 20,000 instances at about 1 KB each is about 20 MB (approximation). It lives in memory on every registry server and, filtered to the services each caller uses, in every client, sidecar or node agent.',
      },
      {
        layer: 'Network',
        detail:
          'Cost scales with **fan-out**, not storage: watchers x change rate x payload. Full-list polling from thousands of clients can cost tens of MB/s; deltas, scoping (only the services I call) and node-local agents shrink it by orders of magnitude.',
      },
      {
        layer: 'Protocol',
        detail:
          'Registration is HTTP/gRPC (Eureka REST, Consul HTTP, etcd gRPC) or done for you (Kubernetes EndpointSlice controller). Reads arrive by DNS (A/SRV), HTTP long-poll (Consul blocking queries), gRPC watch streams (etcd) or xDS (Envoy, proxyless gRPC).',
      },
      {
        layer: 'Control plane',
        detail:
          'The registry is control plane. Its outage should freeze discovery (no adds or removals), not stop traffic. Callers must cache last-known-good, never block startup on the registry and treat an empty or failed answer as “keep what I have”.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Registration: who puts an instance on the list',
      intro:
        'Somebody must add an instance when it is ready and remove it when it leaves. Who does it decides how much code every service carries and how reliably dead instances get removed.',
      strategies: [
        {
          name: 'Self-registration',
          plain: 'Each instance tells the registry “I am here” when it starts and “I am leaving” when it stops.',
          how: [
            'On startup, after warm-up, the instance calls `register(name, ip, port, meta)`.',
            'It renews its lease on a timer (Eureka every 30 s by default).',
            'On SIGTERM it calls `deregister` (Eureka `cancel`) before draining.',
            'If it crashes, the lease expires and the registry removes it.',
          ],
          diagram: {
            title: 'Self-registration',
            alt: 'The orders instance registers itself with the registry, sends renewals on a timer and cancels its registration on shutdown.',
            art: `
 [orders instance]                    [registry]
   startup  ---- POST register --------->  add
   every 30s --- PUT renew ------------->  lease ok
   SIGTERM  ---- DELETE cancel --------->  remove
   crash    ---- (silence) ------------->  expire later
`,
          },
          pros: [
            'Simple: no extra component.',
            'The instance knows best when it is warm and ready.',
            'Works anywhere the app can reach the registry (VMs, bare metal).',
          ],
          cons: [
            'Every language and framework needs a correct registry client.',
            'A crashed or hung process cannot deregister, so removal waits for lease expiry.',
            'Couples app code and deploys to one registry product.',
          ],
          useCases: ['Spring Cloud services registering with Eureka.', 'Java services on VMs registering with ZooKeeper via Curator.'],
          avoidWhen: 'An orchestrator such as Kubernetes or ECS already knows every instance; let it register them instead.',
        },
        {
          name: 'Third-party registration (orchestrator)',
          plain: 'A separate system that starts the instances also writes them into the registry.',
          how: [
            'The orchestrator watches its own state (pods, tasks, VMs in an autoscaling group).',
            'When an instance becomes ready it adds the address; when it is terminating it removes it.',
            'Kubernetes does this with the EndpointSlice controller; ECS registers tasks with ALB target groups or Cloud Map.',
          ],
          diagram: {
            title: 'Third-party registrar',
            alt: 'Pods do not talk to the registry. A controller watches pod readiness and writes ready pod addresses into EndpointSlices, which callers read.',
            art: `
 [pod a ready] [pod b ready] [pod c terminating]
        \\            |            /
         v           v           v
   [EndpointSlice controller]  watches pods + Services
        | writes ready=true a, b ; ready=false c
        v
   [EndpointSlice objects in etcd] --> watchers
`,
          },
          pros: ['Zero registry code in services; works for any language.', 'Removal is driven by the orchestrator, which sees crashes and terminations.'],
          cons: [
            'Correctness depends on readiness probes you configure.',
            'Deletion and endpoint removal can race (shutdown before every caller has updated).',
          ],
          useCases: [
            'Kubernetes Services and EndpointSlices.',
            'ECS tasks registered into ALB target groups or AWS Cloud Map.',
            'Nomad jobs registered into Consul.',
          ],
          avoidWhen: 'Instances run outside any orchestrator (hand-managed VMs, appliances).',
        },
        {
          name: 'Local agent registration (Nerve, Consul agent)',
          plain: 'A small helper on the same machine checks the app and registers it on the app’s behalf.',
          how: [
            'Ship a service definition file next to the app (name, port, checks).',
            'The node-local agent runs the health checks against `localhost`.',
            'It registers the instance while checks pass and removes it when they fail or the agent stops.',
          ],
          diagram: {
            title: 'Agent on the same host',
            alt: 'A node agent on the host probes the local app on its health endpoint and keeps the registry entry in sync, so the app has no registry code.',
            art: `
 +--------------- host -----------------+
 | [app :8080] <-- GET /health -- [agent]|---> registry
 |                  every 10 s          |  add / remove
 +--------------------------------------+
 app has no registry client; agent is language-neutral
`,
          },
          pros: [
            'Language-neutral like third-party, but works on plain VMs.',
            'Health is checked from the same host, so network blips do not look like crashes.',
          ],
          cons: ['One more process per host to deploy and monitor.', 'If the agent dies, healthy apps may be removed (or dead ones kept).'],
          useCases: ['Airbnb SmartStack Nerve writing ephemeral ZooKeeper nodes.', 'Consul client agents with service definitions and checks.'],
          avoidWhen: 'You are fully on an orchestrator that already registers and probes instances.',
        },
      ],
    },
    {
      name: 'Liveness: how the registry learns an instance died',
      intro:
        'Crashes do not announce themselves. Each liveness method turns silence or a failed probe into a removal, and each trades detection speed against false removals of healthy-but-slow instances.',
      strategies: [
        {
          name: 'Heartbeat with TTL lease',
          plain: 'The instance must keep saying “still here” before a timer runs out, or it is removed.',
          how: [
            'Registration creates a lease with a TTL (etcd `Grant(10)`, Eureka 90 s by default).',
            'The client renews well before expiry, usually every TTL/3.',
            'No renewal before the TTL ends: the lease expires and attached keys are deleted.',
          ],
          diagram: {
            title: 'Lease timeline',
            alt: 'Renewals arrive every few seconds and keep the lease alive. After the crash no renewal arrives and the lease expires one TTL after the last renewal.',
            art: `
 time ->  0    3    6    9   12   15   18   21
 renew    *    *    *    X crash
 lease    [====ttl 10=====]                  (reset each *)
                    last renew at 6 -> expires at 16
 removal visible to callers = 16 + propagation
`,
          },
          pros: ['Crashes clean themselves up with no human action.', 'Cheap: one small request per instance per interval.'],
          cons: [
            'Detection takes up to one TTL.',
            'A short TTL removes healthy instances during GC pauses (our lab: TTL 3 s gives 171 false removals/day on 200 instances).',
            'Proves the process runs, not that it can serve.',
          ],
          useCases: ['etcd leases with `KeepAlive`, Eureka renewals, Consul TTL checks.', 'Service records for batch workers that cannot be probed.'],
          avoidWhen: 'You need to know the instance can actually serve; add an active health check.',
        },
        {
          name: 'Session-bound ephemeral entries',
          plain: 'The entry lives exactly as long as the client’s connection session to the registry.',
          how: [
            'The client opens a session to ZooKeeper; the library heartbeats it.',
            'It creates an **ephemeral znode** such as `/services/orders/10.1.4.17:8080`.',
            'If the session times out, the ensemble deletes every ephemeral node of that session and fires watches.',
          ],
          diagram: {
            title: 'Ephemeral znode',
            alt: 'An instance holds a session with ZooKeeper and owns an ephemeral node under the service path. When the session expires the node disappears and watchers are told.',
            art: `
 /services/orders/
     |-- 10.1.4.17:8080   (ephemeral, session 0x5a)
     |-- 10.1.4.22:8080   (ephemeral, session 0x5b)
 session 0x5a times out (e.g. 10 s)
     -> node deleted -> getChildren watchers fire
`,
          },
          pros: ['Liveness and registration are one atomic concept.', 'Strongly consistent: every reader sees the same set.'],
          cons: ['One-shot watches cause herds on every change.', 'A partitioned but healthy instance loses its session and vanishes.'],
          useCases: ['ZooKeeper plus Curator ServiceDiscovery; Airbnb SmartStack; older Kafka and Hadoop ecosystems.'],
          avoidWhen: 'You do not already operate ZooKeeper; running an ensemble only for discovery is heavy.',
        },
        {
          name: 'Active health checks (probes)',
          plain: 'Something keeps asking the instance “can you serve?” and removes it after a few failed answers.',
          how: [
            'A checker (kubelet, Consul agent, load balancer) calls `/ready` or opens TCP every interval.',
            'After `failureThreshold` failures in a row it marks the instance unhealthy.',
            'After a few successes it marks it healthy again.',
          ],
          diagram: {
            title: 'Probe with thresholds',
            alt: 'A checker probes every five seconds. Two failures in a row mark the instance unhealthy and remove it; two successes later bring it back.',
            art: `
 probe every 5 s:  ok  ok  FAIL FAIL  ->  unhealthy (removed)
                                ...  ok  ok  ->  healthy
 knobs: interval, timeout, failureThreshold, successThreshold
 readiness = traffic on/off ; liveness = restart process
`,
          },
          pros: ['Detects “alive but broken” (stuck thread pool, lost DB pool).', 'Readiness gates traffic during warm-up and drain.'],
          cons: ['Probe load grows with instances x checkers.', 'Checks that test shared dependencies can remove the whole fleet at once.'],
          useCases: ['Kubernetes readiness probes, Consul HTTP/TCP/gRPC checks, AWS target-group health checks.'],
          avoidWhen: 'The check would call shared dependencies (database, cache); keep it local to the instance.',
        },
        {
          name: 'Gossip failure detection (SWIM)',
          plain: 'Machines ping a few random peers and spread rumours about who stopped answering.',
          how: [
            'Each member pings one random peer per interval (Consul: about every second).',
            'No reply: ask a few other members to ping it indirectly.',
            'Still no reply: gossip that it is **suspect**, then **dead** after a timeout.',
            'The registry marks every service on that node unhealthy.',
          ],
          diagram: {
            title: 'Direct and indirect probes',
            alt: 'Node A pings node B and gets no answer. A asks C and D to ping B. They also get no answer, so A gossips that B is suspect, and later dead.',
            art: `
  [A] --ping--> [B]   no ack
  [A] --ping-req--> [C] --ping--> [B]  no ack
  [A] --ping-req--> [D] --ping--> [B]  no ack
  A gossips "B suspect" -> timeout -> "B dead"
  load per node is constant, not O(N)
`,
          },
          pros: ['Detects dead nodes in seconds without a central poller.', 'Indirect probes avoid blaming a node for one bad link.'],
          cons: ['Detects node death, not a broken service on a live node.', 'Tuning suspicion timeouts trades speed for false alarms.'],
          useCases: ['Consul Serf LAN gossip (`serfHealth`), memberlist-based systems, Cassandra-style membership.'],
          avoidWhen: 'An orchestrator already tracks node health (Kubernetes node leases).',
        },
        {
          name: 'Passive outlier detection (caller side)',
          plain: 'Callers watch real responses and stop using an instance that keeps failing, without waiting for the registry.',
          how: [
            'Each caller or sidecar counts errors per upstream host.',
            'After N consecutive 5xx or gateway errors, eject the host for a time.',
            'Ejection time grows on repeat; a cap keeps a minimum share of hosts in use.',
          ],
          diagram: {
            title: 'Outlier ejection',
            alt: 'An Envoy sidecar sees host b return five errors in a row and ejects it for thirty seconds, sending traffic to a and c meanwhile.',
            art: `
 [envoy] -> a ok   b 5xx x5 -> EJECT b for 30 s
         -> c ok   (registry still lists b)
 after 30 s: b back on probation; eject 60 s if bad again
 max_ejection_percent stops ejecting the whole pool
`,
          },
          pros: ['Reacts in under a second under load.', 'Catches failures the registry cannot see (one bad NIC, one bad route).'],
          cons: ['Only works with traffic; idle callers learn nothing.', 'Each caller learns separately.'],
          useCases: ['Envoy and Istio outlier detection.', 'HTTP or gRPC clients that count failures per host and retry on another host.'],
          avoidWhen: 'You would rely on it alone; it complements registry health, it does not replace it.',
        },
      ],
    },
    {
      name: 'Discovery: where the lookup and the pick happen',
      intro:
        'Every caller must turn a name into one address. The four standard answers differ in who holds the list, who picks the instance, and whether balancing is per connection or per request.',
      strategies: [
        {
          name: 'Client-side discovery',
          plain: 'The calling service downloads the list itself and picks an instance.',
          how: [
            'A library fetches `orders -> [a, b, c]` and caches it.',
            'Per request it picks one (round robin, least-request, same zone first).',
            'It refreshes the list in the background and retries on another instance on failure.',
          ],
          diagram: {
            title: 'Client-side discovery',
            alt: 'The cart service contains a discovery library with a cached list. It asks the registry for updates in the background and calls instance b directly.',
            art: `
 [cart | lib cache: a b c] --direct call--> [orders b]
        ^  background refresh
        |
   [registry]
 no extra hop; the pick is per request, in the client
`,
          },
          pros: ['No extra network hop.', 'Smart per-request balancing, zone affinity and retries.', 'No central load balancer to scale.'],
          cons: ['A correct library per language; upgrades take a long time across a fleet.', 'Library caches add to staleness.'],
          useCases: ['Netflix Eureka client with Ribbon or Spring Cloud LoadBalancer.', 'gRPC clients with round_robin over a resolver.'],
          avoidWhen: 'You have many languages and cannot keep a library correct in each one.',
        },
        {
          name: 'Server-side discovery (load balancer or VIP)',
          plain: 'The caller always calls one stable address and a load balancer chooses the instance.',
          how: [
            'Callers use a fixed name or virtual IP (Kubernetes ClusterIP, an internal ALB).',
            'The load balancer (or kernel rules from kube-proxy) holds the instance list.',
            'It picks a backend per connection (L4) or per request (L7).',
          ],
          diagram: {
            title: 'Server-side discovery',
            alt: 'The caller connects to a virtual IP. Kernel rules or a load balancer that reads the registry forward the connection to one healthy instance.',
            art: `
 [cart] --> orders VIP 10.96.0.12:80
                 |  kube-proxy rules / ALB
                 |  (fed by the registry)
          .------+------.
          v      v      v
        [a]    [b]    [c]
 L4 VIP balances connections, not requests
`,
          },
          pros: ['Zero discovery code in callers; any language works.', 'One place to change balancing and health rules.'],
          cons: ['Extra hop or kernel NAT; an L4 VIP pins long-lived connections to one backend.', 'The balancer tier must be scaled and highly available.'],
          useCases: ['Kubernetes ClusterIP Services.', 'AWS internal ALB or NLB in front of ECS or EC2.'],
          avoidWhen: 'Callers hold long-lived HTTP/2 or gRPC connections behind an L4 VIP and you need per-request spread.',
        },
        {
          name: 'DNS-based discovery (A and SRV records)',
          plain: 'The service name is a DNS name, and DNS answers with the current addresses.',
          how: [
            'The registry serves a DNS zone (Consul `orders.service.consul`, CoreDNS `orders.ns.svc.cluster.local`).',
            'A records give IPs; SRV records give target, port, priority and weight.',
            'Only healthy instances are returned; the TTL says how long to cache.',
          ],
          diagram: {
            title: 'DNS discovery and its caches',
            alt: 'An app resolves the service name through a local resolver cache and the registry DNS. Each layer caches the answer, and the connection pool holds connections even longer.',
            art: `
 app -> runtime cache -> node resolver -> registry DNS
        (JVM ttl)       (cache 30 s)     (ttl 0-5 s)
 answer: A 10.1.4.17, 10.1.4.22
 SRV  _orders._tcp  0 50 8080 node7
 pooled connections ignore all TTLs until they close
`,
          },
          pros: ['Universal: every language and tool can resolve DNS.', 'No client library.'],
          cons: [
            'Caches at many layers make staleness hard to bound.',
            'No per-request load or health signal; most HTTP clients ignore SRV ports and weights.',
          ],
          useCases: ['Consul DNS interface, Kubernetes headless Services, AWS Cloud Map DNS namespaces.', 'Legacy apps you cannot change.'],
          avoidWhen: 'Instance sets change every minute and you need fast, bounded failover.',
        },
        {
          name: 'Service mesh sidecar discovery (xDS)',
          plain: 'A proxy next to every app gets endpoint lists pushed to it and does the picking for the app.',
          how: [
            'A control plane (istiod, Consul) watches the registry.',
            'It pushes clusters and endpoints to each sidecar over xDS (CDS, EDS).',
            'The app calls `localhost`; the sidecar balances per request with retries, outlier ejection and mTLS.',
          ],
          diagram: {
            title: 'Mesh sidecars',
            alt: 'The control plane watches the registry and pushes endpoint lists to every Envoy sidecar. The app talks to its local sidecar, which picks the remote instance.',
            art: `
        [control plane: istiod]  <- watches registry
          | EDS push      | EDS push
          v               v
 [cart]->[envoy] ------> [envoy]->[orders]
   localhost    mTLS, per-request LB, retries
`,
          },
          pros: ['Client-side behaviour in every language, with no library.', 'Central policy: retries, timeouts, mTLS, traffic splits.'],
          cons: ['Extra proxy hop and memory per pod.', 'A complex control plane to operate; unscoped pushes grow with fleet size.'],
          useCases: ['Istio and Consul service mesh on Kubernetes.', 'Polyglot fleets that need uniform retries and mTLS.'],
          avoidWhen: 'A small fleet in one or two languages, where a library or a plain Service is enough.',
        },
        {
          name: 'Proxyless xDS clients (gRPC)',
          plain: 'The gRPC library itself speaks the mesh protocol, so there is no sidecar.',
          how: [
            'The gRPC client is configured with an xDS bootstrap file pointing at the control plane.',
            'It receives listeners, routes, clusters and endpoints like a sidecar would.',
            'It balances per request inside the process.',
          ],
          diagram: {
            title: 'Proxyless gRPC',
            alt: 'A gRPC client with built-in xDS support receives endpoint updates from the control plane and calls the server directly without a proxy.',
            art: `
   [control plane]
        | xDS (ADS stream)
        v
 [gRPC client + xDS resolver/LB] --direct--> [server]
 no sidecar hop; only works for gRPC traffic
`,
          },
          pros: ['Mesh-style discovery with no proxy hop or sidecar memory.', 'Same control plane as sidecars.'],
          cons: ['gRPC only, and feature support varies by language.', 'Upgrades ride on application releases again.'],
          useCases: ['Latency-sensitive gRPC services whose control plane already speaks xDS.'],
          avoidWhen: 'Traffic is mostly HTTP/1.1 or you rely on sidecar-only features.',
        },
      ],
    },
    {
      name: 'Propagation: how changes reach every caller',
      intro: 'A change in the catalog is only useful once callers see it. Propagation decides the staleness window and the load the registry carries.',
      strategies: [
        {
          name: 'Periodic polling with deltas',
          plain: 'Callers ask “what changed?” every few seconds and apply the difference.',
          how: [
            'First fetch the full list and remember a version or hash.',
            'Every interval fetch only the delta since that version.',
            'If the hash of the result does not match, fall back to a full fetch.',
          ],
          diagram: {
            title: 'Delta polling',
            alt: 'A client fetches the full registry once, then every thirty seconds fetches only the changes and checks a hash. On mismatch it fetches everything again.',
            art: `
 t=0   GET /apps          -> full list, hash H1
 t=30  GET /apps/delta    -> +d -a, hash H2   apply
 t=60  GET /apps/delta    -> hash mismatch!
       GET /apps          -> full list again
 staleness up to one interval per cache layer
`,
          },
          pros: ['Simple, stateless servers; easy through proxies and firewalls.', 'Deltas keep bandwidth low.'],
          cons: ['Staleness adds up per cache layer (our lab: avg 150 s with Eureka-like defaults).', 'Polls cost the same when nothing changed.'],
          useCases: ['Eureka clients (`/apps/delta` every 30 s by default).', 'Simple config pollers.'],
          avoidWhen: 'You need sub-few-second propagation.',
        },
        {
          name: 'Long-poll blocking queries',
          plain: 'The caller asks “tell me when something changes after version N” and the server holds the request open.',
          how: [
            'Send the last index: `?index=41&wait=5m`.',
            'The server replies as soon as the index moves past 41, or at timeout.',
            'Repeat with the new index; reset to 0 if the index goes backwards.',
          ],
          diagram: {
            title: 'Blocking query loop',
            alt: 'The client sends a request with the last index. The server holds it until a change happens, replies with the new index, and the client immediately asks again.',
            art: `
 client: GET /health/service/orders?index=41&wait=5m
 server: ...holds...  change at index 42 -> reply
 client: GET ...?index=42&wait=5m   (loop)
 server adds jitter (up to wait/16) to spread wake-ups
`,
          },
          pros: ['Near-instant updates over plain HTTP.', 'No streaming protocol needed.'],
          cons: ['Many open requests per server.', 'Every watcher wakes on every change of that service.'],
          useCases: ['Consul blocking queries, consul-template, Nomad.'],
          avoidWhen: 'You can use a real watch stream that resumes from a revision.',
        },
        {
          name: 'Watch streams from a revision',
          plain: 'The caller lists once, then subscribes to every change after that exact version.',
          how: [
            'List the current set and note revision R.',
            'Open a watch starting at R+1, so nothing is missed between list and watch.',
            'Apply add/delete events; if R was compacted away, re-list and start again.',
          ],
          diagram: {
            title: 'List then watch',
            alt: 'The client lists all instances at revision 100, then opens a watch from 101 and receives put and delete events. If the server compacted that revision, it re-lists.',
            art: `
 LIST /services/orders/  -> 3 items @ rev 100
 WATCH from rev 101
   <- PUT    d  (rev 104)
   <- DELETE a  (rev 107, lease expired)
 error: compacted -> LIST again (load spike!)
`,
          },
          pros: ['Ordered, gap-free change stream.', 'Updates within about a second.'],
          cons: ['Re-list storms after compaction or reconnect.', 'Long-lived streams need careful client code.'],
          useCases: ['etcd watches, Kubernetes informers (list + watch on EndpointSlices).'],
          avoidWhen: 'Clients cannot keep long-lived connections (some serverless runtimes).',
        },
        {
          name: 'Node-local caching agent',
          plain: 'One helper per machine watches the registry and serves answers to all local apps.',
          how: [
            'Each host runs an agent or caching resolver.',
            'Local apps ask the agent (HTTP or DNS on localhost).',
            'The agent holds one watch per service for the whole host and serves from memory.',
          ],
          diagram: {
            title: 'Coalescing on each host',
            alt: 'Twenty apps on one host ask the local agent, which holds a single watch per service to the registry. Thousands of watchers become hundreds.',
            art: `
 host: [app1..app20] --localhost--> [agent cache]
                                         | 1 watch/service
 5,000 clients on 250 hosts              v
 = 250 watchers, not 5,000          [registry]
 lab: 2.00 MB/s -> 0.10 MB/s for the same churn
`,
          },
          pros: ['Cuts registry fan-out by the number of apps per host.', 'Answers survive registry outages from the local cache.'],
          cons: ['One more daemon per host.', 'A stuck agent serves stale data to every app on that host.'],
          useCases: ['Consul client agents with agent caching, Kubernetes NodeLocal DNSCache, SmartStack Synapse.'],
          avoidWhen: 'Each host runs only one or two apps; the extra daemon buys little.',
        },
      ],
    },
    {
      name: 'Catalog consistency: what happens during a partition',
      intro:
        'Registries replicate the catalog across servers. Whether they need a majority to answer decides who sees wrong data, or no data, when the network splits.',
      strategies: [
        {
          name: 'AP peer-replicated registry',
          plain: 'Every registry server answers on its own and copies changes to its peers when it can.',
          how: [
            'Each server accepts registrations and renewals locally.',
            'It replicates them to peers asynchronously, with no leader.',
            'If renewals drop sharply, it stops evicting (self-preservation) instead of deleting half the fleet.',
          ],
          diagram: {
            title: 'AP peers under partition',
            alt: 'Three registry peers replicate to each other. When zone C is cut off, its peer keeps answering from its own copy, which may list instances that are unreachable.',
            art: `
 [peer A] <--async--> [peer B]
     ^                   ^
     |   X  partition X  |
     v                   v
 [peer C] keeps answering with its own view
 -> may list dead or unreachable instances
`,
          },
          pros: ['Always answers, even when cut off.', 'Simple scaling: add peers.'],
          cons: ['Views can diverge; callers must retry on another instance.', 'Mass failures can be hidden by self-preservation.'],
          useCases: ['Netflix Eureka in AWS regions and zones.'],
          avoidWhen: 'Callers cannot retry, or you need every caller to see the same set.',
        },
        {
          name: 'CP consensus registry',
          plain: 'Registry servers agree on every change by majority vote before it counts.',
          how: [
            'Run 3 or 5 servers with Raft or ZAB; a leader orders writes.',
            'A write commits when a majority stores it.',
            'Without a majority, writes and consistent reads fail; stale reads may still work.',
          ],
          diagram: {
            title: 'Quorum catalog',
            alt: 'Three servers elect a leader. A registration commits when two of three servers store it. A server cut off from the others cannot accept writes.',
            art: `
 register(x) -> [leader] --append--> [f1]  ack
                    \\----append--> [f2]  ack
 2 of 3 stored -> committed, index++ -> watchers
 minority side: "No cluster leader" for writes
`,
          },
          pros: ['One authoritative order of changes; safe to use for locks and config too.', 'Ordered indexes make watches exact.'],
          cons: ['Minority side cannot register; elections pause writes.', 'Write latency includes a quorum round-trip and fsync.'],
          useCases: ['Consul servers, etcd under Kubernetes, ZooKeeper ensembles.'],
          avoidWhen: 'You would put a quorum read on every request path; that makes the registry a data-plane dependency.',
        },
        {
          name: 'CP core with AP edge caches (last-known-good)',
          plain: 'Keep the registry strict, but let every caller keep working on its last good copy when the registry is gone.',
          how: [
            'Catalog is CP (Consul, etcd).',
            'Every caller, sidecar and agent caches the last good list (optionally persisted to disk).',
            'Ignore empty or failed answers; let outlier detection and panic thresholds override health.',
          ],
          diagram: {
            title: 'Strict core, forgiving edge',
            alt: 'A consensus registry feeds caches at every caller. When the registry is down, callers keep routing on their cached lists and only lose adds and removals.',
            art: `
 [CP registry]  down?  -> freeze: no adds, no removals
     | updates
     v
 [edge caches: sidecars, agents, client libs]
     keep last-known-good; ignore empty answers
     outlier ejection fixes what the cache gets wrong
`,
          },
          pros: ['Authoritative truth plus survival during outages.', 'Matches how Kubernetes, Istio and Consul behave in practice.'],
          cons: ['Staleness grows silently during long outages.', 'Needs discipline in every client (no empty-pool wipes).'],
          useCases: ['Most production setups: kube-proxy rules, Envoy EDS caches, Consul agent caches.'],
          avoidWhen: 'Rarely the wrong pick; the risk is unmonitored cache age, so alert when edge caches stay frozen too long.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Wrong advertised address',
      plain: 'An instance registers an address that only it can reach, such as a container-internal IP or `localhost`, so every caller fails.',
      symptom:
        'The service looks healthy in the registry dashboard, but every call times out or is refused. Often only after moving to containers or a new network.',
      detect:
        'Synthetic checks that resolve the name and connect from another host; alert when registered IPs fall outside known subnets (for example a Docker bridge `172.17.0.0/16`).',
      prevent:
        'Set the advertised address explicitly (Eureka `prefer-ip-address` plus `ip-address`, Consul `advertise_addr`); prefer orchestrator registration, which uses the pod IP.',
      fix: 'Deregister the bad entries, correct the advertise setting and redeploy; add a subnet allow-list check at registration time.',
      diagram: {
        title: 'Registered vs reachable',
        alt: 'An app inside a container registers its bridge IP 172.17.0.5. Callers on other hosts cannot route to that address, so every call fails although the registry shows it healthy.',
        art: `
 container registers 172.17.0.5:8080   (bridge, host-only)
 caller on host 2 -> 172.17.0.5 -> no route / timeout
 should register host IP 10.1.4.17:31544 or pod IP
`,
      },
    },
    {
      name: 'Empty answer wipes the pool',
      plain: 'The registry briefly returns zero instances (bug, ACL change, partial outage) and callers replace a good list with an empty one.',
      symptom: 'A sudden 100% error rate for one dependency, with “no healthy upstream” or “no instances available” errors, while all instances are fine.',
      detect: 'Alert on the endpoint count per service dropping by more than a set share in one update; client metrics for empty-list events and cache age.',
      prevent:
        'Treat empty or failed answers as “keep last-known-good”; cap how much of a pool one update may remove; use panic thresholds (Envoy default 50%).',
      fix: 'Restart or refresh affected callers from a known-good snapshot; fix the registry or ACL issue that returned empty results.',
      diagram: {
        title: 'Replace vs keep',
        alt: 'For twenty seconds the registry returns an empty list. A client that replaces its pool fails every request in that time. A client that keeps last-known-good keeps succeeding.',
        art: `
 registry answer: [a..j]  []  []  []  [a..j]
 replace pool   :  ok    FAIL FAIL FAIL  ok
 keep last good :  ok     ok   ok   ok   ok
 lab: 66.7% vs 100.0% of requests succeed over 60 s
`,
      },
    },
    {
      name: 'Deep health check deregisters the whole fleet',
      plain: 'Every instance’s health check also tests the shared database, so one database blip marks all instances unhealthy at once.',
      symptom: 'A short dependency hiccup becomes a full outage: zero healthy instances, then a flood when they all come back.',
      detect: 'Correlate healthy-instance count with dependency latency; alert when more than a set share of a service turns unhealthy in one interval.',
      prevent:
        'Readiness checks only what this instance controls (process, thread pool, local warm-up); report dependency trouble with metrics and degrade, do not deregister.',
      fix: 'Temporarily relax or bypass the check (or rely on panic mode) to restore traffic, then split shallow readiness from deep diagnostics.',
    },
    {
      name: 'Lease flapping from GC pauses',
      plain: 'The lease TTL is shorter than the worst pause of a healthy instance, so instances fall off and re-register again and again.',
      symptom: 'Instances blink in and out of the catalog; watchers see constant churn; caches and load balancers are rebuilt all the time.',
      detect: 'Count register/expire pairs per instance per hour; compare lease TTL with p99.9 GC pause and heartbeat send latency.',
      prevent:
        'Size TTL to the worst pause, not the average (our lab: TTL 3 s gave 171 false removals/day, TTL 10 s gave 2); renew at TTL/3 on a dedicated thread.',
      fix: 'Raise the TTL, move renewals off the busy thread pool, and add caller-side outlier detection for fast crash handling instead.',
    },
    {
      name: 'IP reuse sends traffic to the wrong service',
      plain: 'A dead instance’s IP is handed to a new pod of another service, and callers with a stale list now talk to the wrong service.',
      symptom: 'Odd 404s, protocol errors or wrong data from a “healthy” address; in bad cases one service writes into another’s API.',
      detect: 'Callers verify identity: mTLS peer identity (SPIFFE ID) or a service-name header returned by the server; alert on mismatches.',
      prevent: 'Use mTLS with identity checks in the mesh; include an instance id in health responses; keep staleness windows short.',
      fix: 'Eject the mismatched endpoint immediately, refresh caches, and audit any writes accepted by the wrong service.',
    },
    {
      name: 'Zone-affinity overload',
      plain: 'Callers prefer instances in their own zone, but one zone has far fewer instances than callers, so those few get crushed.',
      symptom: 'p99 and errors rise in one zone only, while other zones are idle.',
      detect: 'Per-zone request rate per instance; alert when the hottest zone’s per-instance load is much higher than the coldest.',
      prevent:
        'Keep capacity balanced per zone; use zone-aware weights that spill over when local capacity is short (Envoy zone-aware routing keeps only the share the local zone can absorb and sends the rest cross-zone).',
      fix: 'Disable zone affinity for that service temporarily or add capacity in the starved zone.',
    },
    {
      name: 'Re-registration storm after registry recovery',
      plain: 'When the registry comes back, every instance and every watcher reconnects in the same second and knocks it over again.',
      symptom: 'The registry recovers, then fails again within minutes; CPU and connection count spike to many times normal.',
      detect: 'Registration and re-list rate per second, open connections and request queue depth on registry servers.',
      prevent:
        'Jittered exponential backoff on reconnects; server-side rate limits; node agents that coalesce reconnects; persisted caches so clients need not re-list at once.',
      fix: 'Bring servers back behind a firewall rule or rate limit, then reopen traffic gradually; Roblox describes using iptables to block and then slowly let traffic back into its Consul cluster during recovery.',
    },
  ],
  matrix: {
    caption: 'Discovery and liveness choices compared (relative, typical defaults; your timers change the numbers).',
    rows: [
      {
        strategy: 'Self-registration',
        latency: 'Removal on crash = lease TTL',
        consistency: 'Depends on catalog',
        complexity: 'Client lib per language',
        cost: 'Low',
        bestFor: 'VM fleets, one language',
      },
      {
        strategy: 'Third-party registration',
        latency: 'Probe interval x threshold',
        consistency: 'Orchestrator view',
        complexity: 'Low for apps',
        cost: 'Comes with platform',
        bestFor: 'Kubernetes, ECS, Nomad',
      },
      {
        strategy: 'Local agent registration',
        latency: 'Check interval',
        consistency: 'Agent-synced',
        complexity: 'Agent per host',
        cost: 'Small daemon per host',
        bestFor: 'Polyglot VMs',
      },
      {
        strategy: 'Heartbeat + TTL lease',
        latency: 'Up to 1 TTL to detect',
        consistency: 'Lease-based',
        complexity: 'Low',
        cost: '1 req/instance/interval',
        bestFor: 'Crash cleanup',
      },
      {
        strategy: 'Ephemeral session nodes',
        latency: 'Session timeout',
        consistency: 'Strong (ZAB)',
        complexity: 'ZK ensemble',
        cost: 'Herd on change',
        bestFor: 'Existing ZooKeeper shops',
      },
      {
        strategy: 'Active health checks',
        latency: 'Interval x failures',
        consistency: 'Checker view',
        complexity: 'Medium',
        cost: 'Probe load',
        bestFor: 'Alive-but-broken detection',
      },
      {
        strategy: 'Gossip (SWIM)',
        latency: 'Seconds for node death',
        consistency: 'Eventual membership',
        complexity: 'Medium',
        cost: 'Constant per node',
        bestFor: 'Large node fleets',
      },
      {
        strategy: 'Passive outlier detection',
        latency: 'Sub-second under load',
        consistency: 'Per caller',
        complexity: 'Low with a proxy',
        cost: 'None extra',
        bestFor: 'Covering staleness',
      },
      {
        strategy: 'Client-side discovery',
        latency: 'No extra hop',
        consistency: 'Cache staleness',
        complexity: 'Library per language',
        cost: 'Low infra',
        bestFor: 'Few languages, smart LB',
      },
      {
        strategy: 'Server-side (LB/VIP)',
        latency: '+1 hop or kernel NAT',
        consistency: 'LB view',
        complexity: 'Low for callers',
        cost: 'LB tier',
        bestFor: 'Polyglot, simple callers',
      },
      {
        strategy: 'DNS-based',
        latency: 'Resolver cache hit',
        consistency: 'TTL + hidden caches',
        complexity: 'Lowest',
        cost: 'Lowest',
        bestFor: 'Legacy, coarse discovery',
      },
      {
        strategy: 'Mesh sidecar (xDS)',
        latency: '+proxy hop per side',
        consistency: 'Push, ~seconds',
        complexity: 'High (control plane)',
        cost: 'CPU/RAM per pod',
        bestFor: 'Large polyglot fleets',
      },
      {
        strategy: 'Proxyless xDS',
        latency: 'No extra hop',
        consistency: 'Push, ~seconds',
        complexity: 'High, gRPC only',
        cost: 'Low per pod',
        bestFor: 'Latency-critical gRPC',
      },
      {
        strategy: 'Delta polling',
        latency: 'Stale up to interval',
        consistency: 'Eventual',
        complexity: 'Low',
        cost: 'Constant poll load',
        bestFor: 'Simple, firewall-friendly',
      },
      {
        strategy: 'Blocking query / watch',
        latency: '~1 s propagation',
        consistency: 'Ordered by index',
        complexity: 'Medium',
        cost: 'Open connections',
        bestFor: 'Fast propagation',
      },
      {
        strategy: 'Node-local agent cache',
        latency: 'Localhost hit',
        consistency: 'Agent staleness',
        complexity: 'Daemon per host',
        cost: 'Cuts fan-out',
        bestFor: 'Dense hosts',
      },
      {
        strategy: 'AP peer registry',
        latency: 'Always answers',
        consistency: 'Can diverge',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Availability over accuracy',
      },
      {
        strategy: 'CP consensus registry',
        latency: 'Quorum write',
        consistency: 'Linearizable writes',
        complexity: 'Medium',
        cost: '3-5 servers + SSDs',
        bestFor: 'One source of truth',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'The **catalog** must pick: an AP registry (Eureka) keeps answering on both sides of a partition but can list dead or unreachable instances; a CP registry (Consul, etcd, ZooKeeper) refuses writes on the minority side.',
      'The **edges** should always be AP: callers keep last-known-good and route on it, whatever the core does. This is why the hot path keeps working during a registry outage.',
      'A CP registry with session or lease liveness deletes healthy instances on the minority side when their sessions expire, which can shrink capacity during a partition that users never noticed.',
      '**PACELC:** with no partition, the trade-off is latency vs freshness. Consul offers `default`, `consistent` (extra quorum check) and `stale` (any server, check `X-Consul-LastContact`) reads; most discovery reads should be stale or cached.',
      'Discovery data is a hint, not a fact. Retries to another host and outlier detection repair wrong answers from either model.',
    ],
  },
  tools: [
    {
      name: 'Kubernetes Services + EndpointSlices + CoreDNS',
      type: 'Open source',
      pickWhen: 'Everything runs in one Kubernetes cluster; third-party registration and ClusterIP/DNS come for free.',
      avoidWhen: 'You need discovery across many clusters and VMs without a mesh or a multi-cluster add-on.',
    },
    {
      name: 'HashiCorp Consul',
      type: 'Open source',
      pickWhen: 'Mixed VMs, Kubernetes and Nomad, multi-datacenter, DNS plus HTTP plus mesh from one catalog.',
      avoidWhen: 'A pure Kubernetes shop with no VM or multi-platform need; it is another tier-0 system.',
    },
    {
      name: 'Netflix Eureka',
      type: 'Open source',
      pickWhen: 'JVM/Spring Cloud services on VMs that prefer a stale answer over no answer.',
      avoidWhen: 'Polyglot fleets, or you need fast, exact removal of dead instances.',
    },
    {
      name: 'etcd',
      type: 'Open source',
      pickWhen: 'You are building a platform and want leases, watches from revision and a strongly consistent store.',
      avoidWhen: 'You want a ready-made registry with health checks and DNS; etcd is a building block.',
    },
    {
      name: 'Apache ZooKeeper + Curator',
      type: 'Open source',
      pickWhen: 'You already run ZooKeeper; Curator ServiceDiscovery gives ephemeral registration and caching.',
      avoidWhen: 'Starting fresh only for discovery; the herd and session tuning cost is high.',
    },
    {
      name: 'Istio / Envoy (xDS)',
      type: 'Open source',
      pickWhen: 'Large polyglot fleets that want per-request balancing, outlier detection and mTLS everywhere.',
      avoidWhen: 'Small fleets where the control-plane complexity outweighs the benefit.',
    },
    {
      name: 'AWS Cloud Map',
      type: 'Managed cloud',
      pickWhen: 'AWS workloads (ECS, EC2, Lambda targets) that want API or DNS discovery with health filtering and no servers to run.',
      avoidWhen: 'Multi-cloud or on-prem fleets that need one catalog.',
    },
    {
      name: 'Nacos',
      type: 'Open source',
      pickWhen: 'Spring Cloud Alibaba or Dubbo ecosystems that want discovery and dynamic config together.',
      avoidWhen: 'Your stack has no Nacos client support and you would maintain one yourself.',
    },
  ],
  companies: [
    {
      company: 'Netflix',
      what: 'Built **Eureka**, a REST registry used mainly in AWS for mid-tier load balancing and failover. Its Java client has a built-in round-robin balancer, and Netflix wraps it with a more sophisticated weighted balancer (client-side discovery).',
      source: { title: 'Eureka at a glance (Netflix/eureka wiki)', url: 'https://github.com/Netflix/eureka/wiki/Eureka-at-a-glance' },
    },
    {
      company: 'Airbnb',
      what: 'Built **SmartStack**: Nerve runs beside each app, health-checks it and creates ephemeral ZooKeeper nodes (local agent registration); Synapse reads ZooKeeper and configures a local HAProxy, so apps call localhost.',
      source: {
        title: 'SmartStack: Service Discovery in the Cloud',
        url: 'https://medium.com/airbnb-engineering/smartstack-service-discovery-in-the-cloud-4b8a080de619',
      },
    },
    {
      company: 'Roblox',
      what: 'Uses **Consul** for service discovery, health checks, session locking and as a KV store. Its October 2021 outage lasted 73 hours; root causes included a newly enabled Consul streaming feature under unusually high load.',
      source: { title: 'Roblox Return to Service 10/28-10/31 2021', url: 'https://blog.roblox.com/2022/01/roblox-return-to-service-10-28-10-31-2021/' },
    },
  ],
  lab: {
    title: 'Five registry behaviours, measured',
    goal: 'See with numbers how long a dead instance keeps getting picked, how retries hide a zone loss, why short leases hurt healthy instances, what fan-out costs and why last-known-good matters. A simplified simulation with made-up timers, not a benchmark of any product.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'registry_lab.py',
      code: `# Service registry behaviours, simulated (made-up numbers, simplified timers, not a benchmark).
import random, math

rnd = random.Random(7)

def next_tick(t, period, phase):
    # first time >= t on a timer that fires at phase, phase+period, ...
    k = math.ceil((t - phase) / period)
    return phase + max(k, 0) * period

def window(cfg, trials=2000):
    out = []
    for _ in range(trials):
        crash = rnd.uniform(0, 600)
        hb_phase = rnd.uniform(0, cfg["hb"])
        last_hb = hb_phase + math.floor((crash - hb_phase) / cfg["hb"]) * cfg["hb"]
        t = last_hb + cfg["ttl"]
        for p in cfg["timers"]:
            t = next_tick(t, p, rnd.uniform(0, p))
        t += cfg["push"]
        out.append(t - crash)
    out.sort()
    return sum(out) / len(out), out[int(len(out) * 0.99)]

print("1) Instance crashes. Seconds until callers stop picking it")
cfgs = [
    ("poll: hb 30 s, lease 90 s, evict 60 s, 3 caches 30 s", dict(hb=30, ttl=90, timers=[60, 30, 30, 30], push=0)),
    ("watch: hb 3 s, lease 10 s, push ~1 s              ", dict(hb=3, ttl=10, timers=[], push=1)),
    ("probe: every 5 s x 2 fails, push ~1 s             ", dict(hb=5, ttl=10, timers=[], push=1)),
]
for name, c in cfgs:
    avg, p99 = window(c)
    print("%s avg %5.1f s  p99 %5.1f s" % (name, avg, p99))

print()
print("2) Zone loss: 3 of 10 listed instances are dead. Request failure rate")
inst = list(range(10))
dead = {0, 1, 2}
for tries in [1, 2, 3]:
    fail = 0
    n = 20000
    for _ in range(n):
        picks = rnd.sample(inst, tries)  # each retry goes to a different instance
        if all(p in dead for p in picks):
            fail += 1
    print("attempts %d (retry on another host): %5.2f%% fail" % (tries, 100 * fail / n))

print()
print("3) Lease TTL vs GC pauses: healthy instances wrongly removed per day")
pauses = []
for inst_id in range(200):
    for hour in range(24):
        for _ in range(3):  # about 3 noticeable pauses per instance-hour
            pauses.append(rnd.lognormvariate(-1.6, 1.0))  # median ~0.2 s, long tail
for ttl in [3, 5, 10, 30]:
    hb = ttl / 3.0
    false_evictions = sum(1 for p in pauses if p > ttl - hb)
    print("ttl %2d s (hb %4.1f s): %4d false removals/day across 200 instances" % (ttl, hb, false_evictions))

print()
print("4) Registry load: 5,000 clients, one service with 2,000 instances")
clients, instances, rec = 5000, 2000, 200  # bytes per instance record
changes = 2.0  # instance changes per second (deploys, scaling)
full = clients / 30.0 * instances * rec / 1e6
delta = clients / 30.0 * (changes * 30 * rec + 500) / 1e6
watch = changes * clients * rec / 1e6
agents = changes * 250 * rec / 1e6  # 5,000 clients behind 250 node agents
print("poll full list every 30 s : %6.2f MB/s, stale up to 30 s" % full)
print("poll deltas every 30 s    : %6.2f MB/s, stale up to 30 s" % delta)
print("watch push to every client: %6.2f MB/s, stale ~1 s" % watch)
print("watch via 250 node agents : %6.2f MB/s, stale ~1 s" % agents)

print()
print("5) Registry returns an EMPTY list for 20 s during an incident")
for policy in ["replace pool", "keep last-known-good"]:
    ok = 0
    total = 0
    pool = list(range(10))
    for sec in range(60):
        answer = [] if 20 <= sec < 40 else list(range(10))
        if policy == "replace pool" or answer:
            pool = answer
        for _ in range(100):
            total += 1
            if pool:
                ok += 1
    print("%-21s: %5.1f%% of requests succeed" % (policy, 100 * ok / total))
print("done")`,
    },
    run: 'python3 registry_lab.py',
    expect: [
      'avg 150.2 s  p99 205.7 s',
      'attempts 3 (retry on another host):  0.78% fail',
      'ttl  3 s (hb  1.0 s):  171 false removals/day',
      'ttl 30 s (hb 10.0 s):    0 false removals/day',
      'watch via 250 node agents :   0.10 MB/s',
      'replace pool         :  66.7% of requests succeed',
      'keep last-known-good : 100.0% of requests succeed',
      'done',
    ],
    sample: `1) Instance crashes. Seconds until callers stop picking it
poll: hb 30 s, lease 90 s, evict 60 s, 3 caches 30 s avg 150.2 s  p99 205.7 s
watch: hb 3 s, lease 10 s, push ~1 s               avg   9.5 s  p99  11.0 s
probe: every 5 s x 2 fails, push ~1 s              avg   8.5 s  p99  10.9 s
2) Zone loss: 3 of 10 listed instances are dead. Request failure rate
attempts 1 (retry on another host): 29.86% fail
attempts 2 (retry on another host):  6.55% fail
attempts 3 (retry on another host):  0.78% fail
3) Lease TTL vs GC pauses: healthy instances wrongly removed per day
ttl  3 s (hb  1.0 s):  171 false removals/day across 200 instances
ttl  5 s (hb  1.7 s):   45 false removals/day across 200 instances
ttl 10 s (hb  3.3 s):    2 false removals/day across 200 instances
ttl 30 s (hb 10.0 s):    0 false removals/day across 200 instances
4) Registry load: 5,000 clients, one service with 2,000 instances
poll full list every 30 s :  66.67 MB/s, stale up to 30 s
poll deltas every 30 s    :   2.08 MB/s, stale up to 30 s
watch push to every client:   2.00 MB/s, stale ~1 s
watch via 250 node agents :   0.10 MB/s, stale ~1 s
5) Registry returns an EMPTY list for 20 s during an incident
replace pool         :  66.7% of requests succeed
keep last-known-good : 100.0% of requests succeed
done`,
    observe: [
      'With Eureka-like poll defaults (30 s renewals, 90 s lease, 60 s evictor and three 30 s cache layers) a crashed instance stays visible for about **150 s on average** and over 200 s at p99. Lease plus watch, or probes plus push, bring it to about 10 s.',
      'When 3 of 10 listed instances are dead, 30% of requests fail with no retry. One retry on a **different** instance drops that to about 6.5%, two retries to under 1%. Retries hide staleness better than shorter timers do.',
      'Short leases are not free: with the same pause pattern, TTL 3 s wrongly removes healthy instances 171 times a day, TTL 10 s twice. Each false removal churns every watcher.',
      'Polling the full list is expensive (66.67 MB/s here). Deltas and watches cost about the same bytes for the same churn, but watches are fresher. Coalescing through **node agents** cuts the load 20x.',
      'A client that trusts an empty answer fails every request for 20 s. Keeping last-known-good loses nothing.',
    ],
    tryNext: [
      'In section 1, change the poll config to `hb=10, ttl=30, timers=[10, 10], push=0` and see how far tuning alone gets you.',
      'In section 2, make 6 of 10 instances dead (`dead = {0, 1, 2, 3, 4, 5}`) to model losing two of three zones.',
      'In section 3, change `lognormvariate(-1.6, 1.0)` to `(-1.6, 1.4)` to model a service with worse GC tails.',
      'In section 4, raise `changes` from 2.0 to 50.0 to model a big rolling deploy.',
    ],
    realTool: {
      title: 'Optional: Consul dev agent with a TTL check',
      prereqs: ['Docker.', 'Ports 8500 and 8600 free.', '`curl` and `dig`.'],
      files: [
        {
          name: 'web.json',
          lang: 'json',
          code: `{
  "ID": "web1",
  "Name": "web",
  "Address": "127.0.0.1",
  "Port": 8080,
  "Check": { "TTL": "15s" }
}`,
        },
      ],
      run: [
        'docker run -d --name consul -p 8500:8500 -p 8600:8600/udp hashicorp/consul:1.17 agent -dev -client=0.0.0.0',
        'curl -s -X PUT --data @web.json http://127.0.0.1:8500/v1/agent/service/register',
        'curl -s -X PUT http://127.0.0.1:8500/v1/agent/check/pass/service:web1',
        'curl -s "http://127.0.0.1:8500/v1/health/service/web?passing"',
        'dig @127.0.0.1 -p 8600 web.service.consul SRV',
        'sleep 20; curl -s "http://127.0.0.1:8500/v1/health/service/web?passing"',
        'docker rm -f consul',
      ],
      expected: [
        'Right after the `pass` call, the `?passing` query returns web1 and DNS returns an SRV record with port 8080.',
        'After 20 s without another `pass`, the TTL check is critical and `?passing` returns `[]`: the lease-style check removed the instance.',
      ],
    },
  },
  math: {
    question:
      'Size the discovery control plane for 20,000 instances of 400 services, where each instance calls about 10 other services. What load does the registry carry, and what do node agents save?',
    assumptions: [
      'One catalog record (address, port, zone, tags, health) is about 1,000 bytes (approximation).',
      'Each instance renews its lease or reports health every 10 s.',
      'A change event pushed to one watcher is about 300 bytes (delta push).',
      'Peak churn during big deploys is about 50 instance changes per second (assumption; measure deploy waves).',
      'Instances run on 1,000 hosts; one agent per host watches the union of services its apps call, about 40 (assumption).',
    ],
    steps: [
      { say: 'Catalog size in memory', expr: '20000 * 1000 / 1e6', value: 20, unit: 'MB' },
      { say: 'Lease renewals or health updates per second', expr: '20000 / 10', value: 2000, unit: 'updates/s' },
      { say: 'Watch subscriptions if every instance watches directly', expr: '20000 * 10', value: 200000, unit: 'watches' },
      { say: 'Average watchers per service', expr: 's3 / 400', value: 500, unit: 'watchers' },
      { say: 'Bytes pushed per instance change', expr: 's4 * 300 / 1e3', value: 150, unit: 'KB' },
      { say: 'Peak push bandwidth at 50 changes/s', expr: 's5 * 50 / 1e3', value: 7.5, unit: 'MB/s' },
      { say: 'Watchers per service with 1,000 node agents x 40 services', expr: '1000 * 40 / 400', value: 100, unit: 'watchers' },
      { say: 'Peak push bandwidth through agents', expr: 's7 * 300 * 50 / 1e6', value: 1.5, unit: 'MB/s' },
      { say: 'Re-registration rate if all instances return within 60 s after an outage', expr: '20000 / 60', value: 333.3, unit: 'registrations/s' },
    ],
    answer:
      'A **3- or 5-server** CP cluster holds the 20 MB catalog easily. The real load is fan-out: about 7.5 MB/s of pushes at peak with direct watches, about **1.5 MB/s** through node agents. Keep renewals local to agents where possible and spread recovery re-registration (about 333/s even with 60 s of jitter) with backoff.',
    sanity:
      'Storage is tiny compared with any server’s RAM, so the registry is sized by connections and fan-out, not data. 200,000 direct watches is a lot of open streams; 1,000 agents with 40 each (40,000) is far easier to serve.',
  },
  practice: [
    {
      q: 'A polyglot fleet (Go, Python, Node, Java) on Kubernetes needs per-request balancing, retries and mTLS. Which discovery pattern fits best?',
      options: ['Client-side libraries in each language', 'DNS A records with a short TTL', 'Service mesh sidecars fed by xDS', 'Hard-coded IP lists'],
      answer: 2,
      why: 'A mesh gives client-side behaviour (per-request LB, retries, outlier ejection, mTLS) in every language without maintaining four libraries.',
    },
    {
      q: 'Your registry briefly returned an empty instance list for `payments` and every caller failed. What design change prevents this?',
      options: [
        'Keep last-known-good and ignore empty or failed answers; cap how much one update may remove',
        'Lower the DNS TTL',
        'Poll the registry more often',
        'Use a bigger registry cluster',
      ],
      answer: 0,
      why: 'The failure is in how callers apply updates. Faster polling would only spread the bad answer faster.',
    },
    {
      q: 'Instances keep disappearing from etcd for a few seconds and then re-registering. The lease TTL is 3 s. Most likely cause?',
      options: ['Raft quorum loss', 'DNS caching', 'Wrong advertised address', 'GC pauses or a busy thread delaying renewals past the TTL'],
      answer: 3,
      why: 'A 3 s TTL renewed every 1 s tolerates only about 2 s of pause. Size the TTL to the worst pause and renew on a dedicated thread.',
    },
    {
      q: 'A gRPC service behind a Kubernetes ClusterIP scales from 3 to 10 pods, but the new pods get almost no traffic. Why?',
      options: [
        'The registry has not seen the new pods',
        'The L4 VIP balances connections; long-lived HTTP/2 connections stay on the old pods',
        'DNS returned the wrong IPs',
        'Readiness probes failed',
      ],
      answer: 1,
      why: 'Server-side L4 discovery picks a backend per connection. Use per-request balancing (headless Service with client LB, proxyless gRPC or a mesh) or cap connection age.',
    },
    {
      q: 'Every instance’s readiness check pings the shared database. The database has a 10 s hiccup. What happens?',
      options: [
        'Nothing; checks are cached',
        'Only one instance is removed',
        'Every instance is marked unready at once, causing a full outage',
        'The database gets faster',
      ],
      answer: 2,
      why: 'Deep checks make a shared dependency a single switch for the whole fleet. Keep readiness local to the instance.',
    },
  ],
  rapidFire: [
    {
      q: 'Client-side vs server-side discovery in one line each?',
      a: 'Client-side: the caller holds the list and picks (no hop, smart LB, needs a library). Server-side: the caller hits a stable VIP or LB that picks (zero code, extra hop or L4 pinning).',
    },
    {
      q: 'Heartbeat vs health check?',
      a: 'A heartbeat proves the process is alive and can reach the registry. A health check proves it can serve. Use leases for crash cleanup and readiness checks to gate traffic.',
    },
    {
      q: 'Why should the hot path never call the registry?',
      a: 'It would make a control-plane system a per-request dependency with its own latency and availability. Read a local cache and refresh it in the background.',
    },
    {
      q: 'How do you shrink the time a dead instance gets traffic?',
      a: 'Add up detection, propagation and every cache layer, then cut each: push instead of poll, sensible TTLs, fewer caches. Most of all, retry on another host and use outlier ejection.',
    },
    {
      q: 'Self-registration vs third-party registration?',
      a: 'Self-registration puts a registry client in every service. Third-party lets the orchestrator register what it already knows (Kubernetes EndpointSlices), which is language-neutral and sees crashes directly.',
    },
  ],
  scenarios: [
    {
      prompt: 'Add service discovery to 40 services running on autoscaled VMs (no Kubernetes), in Java and Python.',
      level: 'SDE-2',
      clarify: [
        'How often do instances change (deploys per day, autoscaling rate)?',
        'Do callers need per-request balancing or is per-connection fine?',
        'Is there an existing Consul, ZooKeeper or cloud-native option (Cloud Map) already approved?',
      ],
      estimate: [
        'About 400 instances, a few changes per minute; the catalog is well under 1 MB.',
        'Target: callers stop picking a crashed instance within about 15 s; graceful exits within about 2 s.',
      ],
      design: [
        'Consul servers (3, one per zone) with a client agent on each VM; services ship a definition file with an HTTP check (local agent registration, no app code).',
        'Callers use the local agent: DNS on localhost for Python, HTTP blocking queries via a small library or consul-template for Java.',
        'Graceful shutdown: deregister, wait a few seconds, then drain and exit.',
        'Callers retry idempotent calls once on a different instance with a short connect timeout.',
      ],
      failures: [
        'Consul servers lose quorum: agents keep serving cached answers; alert on leader loss and cache age.',
        'Health checks that call the database: keep checks shallow to avoid fleet-wide deregistration.',
      ],
      tradeoffs: [
        'Agent per VM is one more daemon, but avoids two registry libraries.',
        'DNS for Python is simple but coarser than per-request client balancing.',
      ],
      signal: 'Chooses registration and discovery patterns from language mix and churn, and states a target staleness window with the mechanisms that meet it.',
    },
    {
      prompt:
        'Design discovery for 2,000 services across 3 regions, mixing Kubernetes clusters and legacy VMs, where the registry must not become a tier-0 single point of failure.',
      level: 'SDE-3',
      clarify: [
        'Do calls cross regions normally, or only on failover?',
        'Which services must survive a full registry outage for hours?',
        'Do we need mTLS identity and per-request policy, or only addresses?',
      ],
      estimate: [
        'Around 60,000 instances; catalog about 60 MB; peak churn in the hundreds of changes per second during deploy waves (assumption).',
        'Direct watches would be over a million; scoping and node-level coalescing bring them to tens of thousands.',
      ],
      design: [
        'One CP catalog per region (Kubernetes EndpointSlices in-cluster, Consul for VMs), federated; no single global cluster.',
        'A mesh control plane per region pushes scoped, incremental xDS to sidecars and proxyless gRPC clients, so each proxy learns only the services it calls.',
        'Edges are AP: sidecars and agents keep last-known-good, persist it for cold starts, ignore empty updates and use panic thresholds.',
        'Outlier detection and retries with a budget cover staleness; mTLS identity checks catch IP reuse.',
      ],
      failures: [
        'Regional registry outage: freeze deploys and autoscaling there, traffic continues on cached state; recover behind rate limits with jittered reconnects.',
        'Bad push (empty or wrong endpoints): canary control-plane changes and cap the share of endpoints one push may remove.',
      ],
      tradeoffs: [
        'A mesh adds a hop and an operational burden, but gives uniform behaviour across 2,000 services.',
        'Per-region catalogs limit blast radius but need explicit cross-region failover rules.',
      ],
      diagram: {
        title: 'Per-region control planes, AP edges',
        alt: 'Each region has its own catalog and mesh control plane that push to local sidecars. Regions are federated for failover only. Sidecars keep last-known-good if the control plane fails.',
        art: `
 region A                      region B
 [catalog CP]<--federate-->[catalog CP]
      |                          |
 [mesh ctrl] scoped delta xDS [mesh ctrl]
   |    |    |                 |    |
 [sc] [sc] [sc]  LKG cache   [sc] [sc]
 outage = freeze changes, not stop traffic
`,
      },
      signal:
        'Separates control plane from data plane, bounds blast radius by region, quantifies fan-out, and designs explicit degraded-mode behaviour and recovery storms.',
    },
  ],
  sources: [
    {
      title: 'Understanding Eureka client/server communication (Netflix/eureka wiki)',
      url: 'https://github.com/Netflix/eureka/wiki/Understanding-eureka-client-server-communication',
    },
    {
      title: 'Spring Cloud Netflix reference (Eureka preferIpAddress)',
      url: 'https://docs.spring.io/spring-cloud-netflix/reference/spring-cloud-netflix.html',
    },
    { title: 'Pattern: Self Registration (microservices.io)', url: 'https://microservices.io/patterns/self-registration.html' },
    { title: 'Pattern: 3rd Party Registration (microservices.io)', url: 'https://microservices.io/patterns/3rd-party-registration.html' },
    { title: 'Kubernetes: EndpointSlices', url: 'https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/' },
    {
      title: 'Kubernetes: configure liveness, readiness and startup probes',
      url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
    },
    { title: 'Consul: blocking queries', url: 'https://developer.hashicorp.com/consul/api-docs/features/blocking' },
    { title: 'Consul: gossip protocol', url: 'https://developer.hashicorp.com/consul/docs/architecture/gossip' },
    { title: 'Envoy: outlier detection', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier' },
    { title: 'Envoy: panic threshold', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/panic_threshold' },
    { title: 'Envoy: zone aware routing', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/zone_aware' },
    { title: 'xDS REST and gRPC protocol (incremental xDS)', url: 'https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol' },
    { title: 'gRPC xDS features', url: 'https://grpc.github.io/grpc/core/md_doc_grpc_xds_features.html' },
    { title: 'etcd: how to create a lease', url: 'https://etcd.io/docs/v3.5/tutorials/how-to-create-lease/' },
    { title: 'What is AWS Cloud Map?', url: 'https://docs.aws.amazon.com/cloud-map/latest/dg/what-is-cloud-map.html' },
  ],
};

export default c;
