import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'app',
  eli5: {
    analogy: 'The restaurant kitchen with interchangeable cooks',
    story: [
      'Picture a busy restaurant. Orders come in on tickets and cooks prepare them. Every cook can make any dish, because the recipes, ingredients and open tabs live in shared places, not in one cook’s head. If a cook goes home sick, another picks up the next ticket and no customer notices. That is a **stateless app server**.',
      'Now picture a kitchen where each cook memorises their own tables’ orders. It works until that cook leaves; then those tables start over. The kitchen also has a fixed number of stoves (threads) and a fixed number of fridge doors (database connections). If one slow dish blocks a stove for ten minutes, the line backs up even though most dishes are quick.',
      'Running app servers well is mostly about those limits and about change. How many cooks and stoves do you need (Little’s law)? What do you do when there are more orders than stoves (shed load early)? How do you swap a cook without dropping plates (graceful shutdown)? How do you try a new recipe on a few tables first (canary release)?',
    ],
    mapping: [
      { everyday: 'Interchangeable cooks', technical: '**Stateless instances** behind a load balancer; any instance can serve any request.' },
      {
        everyday: 'The shared order board',
        technical: 'An **external session store** (Redis, a database) or a **signed token** the customer carries, so no instance owns user state.',
      },
      { everyday: 'Stoves', technical: '**Worker threads**, event-loop turns or worker processes: the slots that actually execute requests.' },
      { everyday: 'Fridge doors', technical: 'A **connection pool** to the database; a request waits if every connection is in use.' },
      {
        everyday: 'Finishing the plate before going home',
        technical: '**Graceful shutdown**: on `SIGTERM`, stop taking new work, finish in-flight requests, then exit.',
      },
      { everyday: 'A new recipe for two tables first', technical: 'A **canary**: the new version serves a small share of traffic while metrics are compared.' },
    ],
    terms: [
      { term: 'Stateless', means: 'The instance keeps nothing between requests that another instance would need; it can be killed and replaced at any time.' },
      { term: 'Little’s law', means: 'Average items in a system = arrival rate × average time each spends inside (L = λW). It sizes pools and thread counts.' },
      { term: 'Connection pool', means: 'A fixed set of open database connections that requests borrow and return, instead of opening a new one each time.' },
      {
        term: 'Readiness',
        means: 'Whether an instance should receive traffic right now. Failing it removes the instance from the load balancer without killing it.',
      },
      { term: 'Liveness', means: 'Whether the process is stuck and should be restarted. Failing it makes the orchestrator kill and restart the container.' },
      { term: 'Grace period', means: 'How long the platform waits after `SIGTERM` before force-killing the process (Kubernetes defaults to 30 s).' },
      { term: 'Blast radius', means: 'How many users a bad change or a failed instance can hurt before it is stopped.' },
      { term: 'Load shedding', means: 'Rejecting excess requests quickly so the requests you do accept still finish on time.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One request through an app instance',
      alt: 'A request passes the load balancer to an instance. The listener accepts it into a bounded queue; a worker picks it up, runs middleware, reads the session from Redis, borrows a database connection from the pool, calls a dependency with a timeout, returns the connection and writes the response. Each step has a limit that decides behaviour under load.',
      art: `
 LB --> [ instance                                 ]
        | accept --> queue (max 100) --> worker    |
        |                     full? 503 fast       |
        | worker (1 of 200 threads / 1 event loop) |
        |   1 middleware: auth, trace id, deadline |
        |   2 session: GET sess:abc  --> Redis     |
        |   3 pool.get() (wait <= 30 s) --> DB     |
        |     query 5 ms, pool.put()               |
        |   4 call dep with timeout 300 ms         |
        |   5 write response, free the worker      |
        [ readiness=OK  liveness=OK  SIGTERM->drain ]
`,
    },
    layers: [
      {
        layer: 'CPU',
        detail:
          'A request uses CPU only while it computes; most of its life is often spent waiting on I/O. Thread-per-request servers park a thread during that wait (cheap in memory with virtual threads, about 1 MB of reserved stack per platform thread by default on many JVMs). Event loops run one thread per core and must never block. In containers, a CPU **limit** is enforced by CFS throttling, so a busy instance can stall for part of every 100 ms period even when the node is idle.',
      },
      {
        layer: 'Memory',
        detail:
          'Heap, thread stacks, native buffers and caches all count against the container limit; exceeding it gets the process OOM-killed by the kernel. The JVM’s default maximum heap is 25% of available memory (`-XX:MaxRAMPercentage`), so teams usually set it explicitly, leaving headroom for non-heap memory. Garbage collection pauses add tail latency, and a cold process (empty caches, unjitted code) is slower for its first minutes.',
      },
      {
        layer: 'Network',
        detail:
          'Each instance holds inbound keep-alive connections from the load balancer and outbound pools to every dependency. Total database connections = instances × pool size, so scaling out the app can overload the database. Timeouts on every outbound call, shorter than the caller’s own deadline, stop one slow dependency from tying up every worker.',
      },
      {
        layer: 'Data structure',
        detail:
          'Inside the process: a bounded accept queue, a worker pool, a connection pool (a free list with a wait queue and a max-wait timeout), and per-request context (deadline, trace id, user). Anything else kept between requests, such as a local cache, must be safe to lose.',
      },
      {
        layer: 'Control plane',
        detail:
          'The orchestrator starts instances, runs startup, readiness and liveness probes, routes traffic only to ready instances, and on scale-in or deploy sends `SIGTERM`, waits the grace period, then `SIGKILL`. Kubernetes runs a `preStop` hook before `SIGTERM` and removes the pod from endpoints in parallel, so a short sleep there avoids refusing requests that are still being routed.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'State: where user and request state lives',
      intro:
        'An app tier scales out and survives failures only if no instance owns data another instance needs. These four options decide where session state goes. Interviewers expect you to say "stateless app servers" and then explain where the state went.',
      strategies: [
        {
          name: 'Stateless (shared-nothing) app servers',
          plain: 'Every instance is identical and keeps nothing between requests, so any instance can serve any request.',
          how: [
            'Push durable data to databases, sessions to a shared store or token, files to object storage.',
            'Keep only safe-to-lose data in memory: caches, compiled templates, connection pools.',
            'Load balancer uses round robin or least-requests; no affinity needed.',
            'Instances are created and killed freely by deploys and the autoscaler.',
          ],
          diagram: {
            title: 'Any instance, any request',
            alt: 'A load balancer spreads requests from one user across three identical instances. All three read and write the same Redis and database, so killing one instance loses nothing.',
            art: `
           +------- LB (round robin) -------+
           |              |                 |
        [app-1]        [app-2]         [app-3]  (x killed)
           |              |                 |
           +------+-------+--------+--------+
                  |                |
               [Redis]          [DB]   <- all state
`,
          },
          pros: [
            'Horizontal scaling is just "add instances".',
            'Instance loss, deploys and scale-in do not lose user data.',
            'Even load spreading without session affinity.',
          ],
          cons: [
            'Every request pays a network hop for state it might have had locally.',
            'Shared stores become the new bottleneck and single point of failure.',
          ],
          useCases: ['Web and API tiers of almost every product.', 'Workloads on autoscaling groups, Kubernetes, serverless.'],
          avoidWhen:
            'Avoid forcing it on inherently stateful servers such as game sessions, WebSocket gateways or databases; design those as stateful tiers on purpose.',
        },
        {
          name: 'Externalized session store (Redis or database)',
          plain: 'The browser keeps only a random session id; the session data lives in a shared fast store every instance can read.',
          how: [
            'On login, write `sess:<random id> -> {userId, roles, cart}` with a TTL.',
            'Send the id in an `HttpOnly`, `Secure` cookie.',
            'Each request reads the session by id; writes update it and refresh the TTL.',
            'Logout or ban deletes the key, so revocation is immediate.',
          ],
          diagram: {
            title: 'Session id in the cookie, data in Redis',
            alt: 'The browser sends a cookie with sid=abc. Whichever instance receives the request reads sess:abc from Redis and gets the user id and roles.',
            art: `
 browser --Cookie: sid=abc--> LB --> [app-2]
                                       |
                              GET sess:abc
                                       v
                       [Redis] {user:42, roles:[admin]}
                               TTL 30 min, refreshed
 logout: DEL sess:abc  -> next request is logged out
`,
          },
          pros: ['Instant revocation and server-side control of session size.', 'Simple for apps that already run Redis.', 'Small cookie.'],
          cons: [
            'An extra lookup per request (sub-millisecond in-region, typically).',
            'The store is now on the critical path: it needs replicas and failover.',
          ],
          useCases: ['Logged-in web apps with carts or admin roles.', 'Systems that need "log out everywhere".'],
          avoidWhen: 'Avoid when many independent services must validate users without calling a shared store; a signed token scales better there.',
        },
        {
          name: 'Client-side session token (JWT or signed cookie)',
          plain:
            'The server signs the session data and hands it to the client, which sends it back on every request; any instance can verify the signature without a lookup.',
          how: [
            'On login, sign `{sub, roles, exp}` with a private key (or HMAC secret).',
            'Client sends it as a cookie or `Authorization: Bearer` header.',
            'Each instance verifies the signature and `exp` locally.',
            'Keep tokens short-lived (minutes) and use a refresh token for renewal.',
          ],
          diagram: {
            title: 'Verify locally, no shared store',
            alt: 'The browser sends a signed token. Each instance checks the signature with a public key it already holds and reads the user id, with no call to a session store.',
            art: `
 login: auth svc --signs--> token {sub:42, exp:+15m}.SIG
 browser --Bearer token--> [app-1]  verify SIG with key
                           [app-2]  verify SIG with key
                           no Redis lookup on the hot path
 revoke? wait for exp, or keep a small deny-list
`,
          },
          pros: ['No session store on the hot path; scales with no shared state.', 'Works across many services and regions.'],
          cons: [
            'Revocation is hard until the token expires.',
            'Tokens grow with claims and are sent on every request.',
            'Key rotation and clock skew need care.',
          ],
          useCases: ['APIs consumed by mobile apps and microservices.', 'Federated login (OIDC id and access tokens).'],
          avoidWhen: 'Avoid long-lived tokens that carry permissions that change often; you will not be able to take them back.',
        },
        {
          name: 'Sticky sessions with in-memory state',
          plain: 'The load balancer sends a user to the same instance every time, and that instance keeps the user’s session in its own memory.',
          how: [
            'LB sets an affinity cookie or hashes the client IP.',
            'The instance stores the session in a local map.',
            'If the instance dies or is drained, that user’s session is gone.',
          ],
          diagram: {
            title: 'Affinity ties users to one box',
            alt: 'Users A and B are pinned to app-1 and user C to app-2. When app-1 dies, A and B lose their sessions and the load balancer moves them to other instances logged out.',
            art: `
 user A --+                     user C --+
 user B --+--> [app-1] {A,B}             +--> [app-2] {C}
                 x dies
 A, B -> rerouted to app-2/app-3 -> session not found
 (lab: 1 of 10 instances dies -> ~10,000 of 100k logged out)
`,
          },
          pros: ['Zero extra infrastructure; fastest possible session read.', 'Useful as a cache-locality hint even with an external store.'],
          cons: [
            'Instance loss, deploys and scale-in log users out.',
            'Uneven load: a few heavy users can overload one instance.',
            'The Twelve-Factor App calls sticky sessions a violation of its process model.',
          ],
          useCases: ['Legacy apps during migration to an external store.', 'Affinity purely for cache warmth, with state stored elsewhere.'],
          avoidWhen: 'Avoid as the only copy of anything a user would miss after a deploy.',
        },
      ],
    },
    {
      name: 'Concurrency models: how one instance runs many requests',
      intro:
        'The concurrency model decides what a slow dependency does to you, how much memory each in-flight request costs, and what sizing rule to use. Know all four and their failure shapes.',
      strategies: [
        {
          name: 'Thread-per-request with a bounded thread pool',
          plain: 'Each request gets its own operating-system thread from a fixed pool, and that thread waits whenever the request waits.',
          how: [
            'The server keeps N worker threads (Tomcat’s default maximum is 200) and a bounded accept queue.',
            'A request occupies one thread from start to finish, including every blocking I/O wait.',
            'Max throughput ≈ threads / average request time (Little’s law).',
            'When all threads are busy, new requests queue, then get refused.',
          ],
          diagram: {
            title: 'Slow dependency eats the pool',
            alt: 'With 200 threads and a 50 ms dependency the pool can handle 4000 requests per second. When the dependency slows to 2 seconds the same pool only handles 100 per second and the rest are rejected.',
            art: `
 200 threads, every request calls one dependency
 dep 50 ms : 200 / 0.05 = 4000 req/s   ok
 dep 2 s   : 200 / 2.0  =  100 req/s   93% rejected
                                       at 1500 offered
 [T][T][T][T] ... all 200 parked on the slow call
 fix: timeouts, bulkheads, or fewer blocking waits
`,
          },
          pros: ['Simple, linear code and stack traces.', 'Huge library ecosystem assumes blocking I/O.', 'One bad request cannot block others’ CPU.'],
          cons: ['Memory per thread limits concurrency to hundreds or low thousands.', 'Slow dependencies exhaust threads (the lab shows this).'],
          useCases: ['Classic Spring MVC, Rails with Puma threads, ASP.NET.', 'CRUD services with fast, predictable dependencies.'],
          avoidWhen:
            'Avoid for high fan-out or long-wait workloads (many slow downstream calls, long polling) unless you move to virtual threads or async I/O.',
        },
        {
          name: 'Event loop with non-blocking I/O',
          plain: 'One thread per core runs many requests by switching between them whenever one is waiting for I/O.',
          how: [
            'An event loop polls sockets with `epoll`/`kqueue` and runs callbacks or `await` continuations.',
            'Requests waiting on I/O cost only a small state object, not a thread.',
            'CPU-heavy work goes to a separate worker pool so the loop never blocks.',
            'Measure event-loop lag: if a callback runs 200 ms, every request waits 200 ms.',
          ],
          diagram: {
            title: 'One loop, many waiting requests',
            alt: 'A single event loop thread cycles through requests r1 to r4, running each only when its I/O is ready. A CPU-heavy JSON parse blocks the loop and delays all of them.',
            art: `
 loop: | r1 run | r2 run | r3 run | r1 cont | r4 run |
         r1 waits DB      r3 waits HTTP
 thousands in flight, one thread per core

 BAD:  | r2: JSON.parse(50 MB) ............ | r1 r3 r4 late
       a blocking step stalls everyone
`,
          },
          pros: ['Tens of thousands of concurrent waits per instance.', 'Low memory per in-flight request.', 'Natural fit for proxies, gateways, streaming.'],
          cons: [
            'One blocking call or CPU spike stalls every request on that loop.',
            'Callback and async code is harder to debug.',
            'Mixing in blocking libraries silently ruins it.',
          ],
          useCases: ['Node.js APIs and BFFs.', 'Netty, Vert.x, Envoy and NGINX.', 'Services that mostly wait on other services.'],
          avoidWhen: 'Avoid for CPU-bound request work (image processing, heavy computation) unless offloaded to worker threads or processes.',
        },
        {
          name: 'Virtual threads and goroutines',
          plain: 'The runtime gives each request a very cheap thread, so you write simple blocking code but can have hundreds of thousands in flight.',
          how: [
            'Go goroutines and Java 21 virtual threads (JEP 444) are scheduled by the runtime onto a few OS threads.',
            'A blocking call unmounts the lightweight thread instead of parking an OS thread.',
            'You keep blocking-style code and stack traces.',
            'Limit concurrency with semaphores and pools, because threads are no longer the limit.',
          ],
          diagram: {
            title: 'Many cheap threads on few carriers',
            alt: 'Thousands of virtual threads are multiplexed onto four carrier OS threads. When a virtual thread blocks on I/O it is unmounted and another runs; a pinned one keeps its carrier busy.',
            art: `
 virtual threads:  v1 v2 v3 ... v100000
                      \\  |  /
 carriers (OS):    [c1] [c2] [c3] [c4]   ~1 per core
 v7 blocks on socket -> unmounted, c2 runs v8
 v9 in synchronized + blocking I/O -> pinned (JDK 21)
 the DB pool (20) is now the real limit, not threads
`,
          },
          pros: ['Blocking-style code with event-loop-like concurrency.', 'Removes thread-pool sizing as a tuning problem.'],
          cons: [
            'Downstream limits (DB pools, rate limits) must now be enforced explicitly.',
            'Pinning (in JDK 21, inside `synchronized` or native calls) can still block carriers.',
            'Thread-local heavy libraries can use a lot of memory.',
          ],
          useCases: ['Go HTTP services.', 'Java services migrating from thread pools on JDK 21+.'],
          avoidWhen: 'Avoid assuming it fixes a slow database: the requests still queue, now on the connection pool instead.',
        },
        {
          name: 'Pre-fork worker processes',
          plain: 'A master process starts several worker processes; each handles one or a few requests at a time, and a crashed worker is simply replaced.',
          how: [
            'Gunicorn, uWSGI, PHP-FPM or Puma (cluster mode) fork N workers that share the listen socket.',
            'Gunicorn’s docs suggest starting around (2 × cores) + 1 workers.',
            'Workers can be recycled after N requests to contain memory leaks.',
            'Concurrency per instance = workers × threads per worker.',
          ],
          diagram: {
            title: 'Master and workers share one socket',
            alt: 'A master process holds the listening socket and supervises five worker processes. A crashed worker is restarted by the master while the others continue serving.',
            art: `
            [master]  holds :8000, supervises
          /   |    |    |   \\
       [w1] [w2] [w3] [w4] [w5]   (2 x cores + 1)
              x crash -> master forks new w3
 each worker: 1 request (sync) or a few threads
 recycle after max_requests to cap leaks
`,
          },
          pros: ['Process isolation: a crash or leak hurts one worker.', 'Uses all cores in runtimes with a global interpreter lock.'],
          cons: ['Memory is duplicated per process.', 'Low concurrency per worker; slow clients and slow calls block workers.'],
          useCases: ['Python (Django, Flask) and PHP web apps.', 'Ruby apps under Puma cluster mode.'],
          avoidWhen: 'Avoid synchronous workers for long-lived connections (WebSockets, streaming); use async workers or a different tier.',
        },
      ],
    },
    {
      name: 'Resources and self-protection',
      intro:
        'An instance has fixed slots: threads, connections, memory. These strategies size those slots from arithmetic, refuse work it cannot finish, and tell the platform the truth about its health.',
      strategies: [
        {
          name: 'Connection pool sized with Little’s law',
          plain: 'Keep a small, fixed set of database connections, sized from how many requests use one at the same time.',
          how: [
            'Measure rate λ and average hold time W of a connection (not the whole request).',
            'Busy connections L = λ × W; add headroom so utilisation stays below ~70–80%.',
            'Set a short max wait (fail fast) instead of a 30 s default if your SLO is 300 ms.',
            'Check the database side: instances × pool size must stay under its connection limit.',
            'HikariCP’s sizing guide starts from `(cores × 2) + effective spindles` on the database host.',
          ],
          diagram: {
            title: 'Pool below, at and above Little’s number',
            alt: 'At 800 requests per second and 20 ms hold, about 16 connections are busy on average. A pool of 12 or 16 builds a growing queue with seconds of wait; 20 keeps p99 wait under 20 ms; 32 has no measurable wait.',
            art: `
 800 req/s x 20 ms hold = 16 busy connections (L)
 pool   util   p99 wait (lab)
  12    100%   20,214 ms  queue grows forever
  16    100%      534 ms  at the edge
  20     80%       18 ms  ok
  32     50%        0 ms  wasteful x 50 instances?
 DB side: 50 instances x 32 = 1,600 connections
`,
          },
          pros: ['Predictable database load.', 'Bounded wait turns overload into fast errors.', 'Sizing is arithmetic, not guesswork.'],
          cons: ['Must be re-checked when hold time or instance count changes.', 'Oversized pools across many instances overload the database.'],
          useCases: ['Every app talking to PostgreSQL or MySQL.', 'Any pooled client: HTTP, Redis, gRPC channels.'],
          avoidWhen:
            'Avoid relying on per-instance pools alone when instance count is large or bursty (serverless); put a proxy pooler such as PgBouncer or RDS Proxy in front.',
        },
        {
          name: 'Load shedding with bounded concurrency',
          plain: 'When more work arrives than the instance can finish in time, reject the extra quickly so the accepted requests stay fast.',
          how: [
            'Cap in-flight requests (a semaphore, `maxConnections`, Envoy or NGINX limits) near measured capacity.',
            'Reject beyond the cap with `503` or `429` in microseconds, before doing expensive work.',
            'Drop requests whose deadline has already passed.',
            'Prioritise: shed low-value traffic (prefetch, batch) before user-facing calls.',
          ],
          diagram: {
            title: 'Reject early instead of serving everyone late',
            alt: 'Without shedding, all 1500 requests per second are accepted and all of them time out. With a concurrency cap, 1000 are served on time and 500 are rejected immediately with 503.',
            art: `
 capacity 1,000 req/s, offered 1,500 req/s
 no cap  : accept 1,500 -> queue grows -> latency > timeout
           goodput -> near 0 (all late)
 cap     : accept 1,000 -> on time
           reject   500 -> 503 in < 1 ms, client retries
           with backoff or fails over
`,
          },
          pros: ['Keeps goodput near capacity under overload.', 'Protects dependencies behind the instance.', 'Cheap to implement at the edge.'],
          cons: ['Needs a good capacity estimate or an adaptive limit.', 'Rejections still cost something; clients must back off or they amplify load.'],
          useCases: ['APIs with bursty traffic.', 'Services behind fan-out callers that would otherwise pile up.'],
          avoidWhen: 'Avoid shedding work that cannot be retried and has no fallback, such as a payment confirmation; queue it durably instead.',
        },
        {
          name: 'Liveness, readiness and startup probes',
          plain: 'Three different health questions: is it started, should it get traffic now, and is it stuck so badly it needs a restart?',
          how: [
            '**Startup**: allows slow boots; liveness and readiness do not run until it succeeds.',
            '**Readiness**: failing removes the pod from endpoints; use it for "warming up", "draining" or "overloaded".',
            '**Liveness**: failing restarts the container; check only the process itself, never shared dependencies.',
            'Tune period, timeout and failure threshold per app; size the startup probe as `failureThreshold × periodSeconds` ≥ worst-case boot time.',
          ],
          diagram: {
            title: 'Three probes, three actions',
            alt: 'A timeline of a pod: the startup probe passes after boot, then readiness gates traffic and liveness watches for deadlock. When the database is down, readiness may fail but liveness stays green so the pod is not restarted.',
            art: `
 boot ----[startup ok]---------------------------->
          readiness: ok   ok  FAIL(draining) ...
          liveness : ok   ok  ok   ok   (process alive)

 DB down: liveness must stay OK (restart won't fix DB)
 deadlock: liveness FAIL x3 -> kubelet restarts pod
 warm-up : readiness FAIL until caches are loaded
`,
          },
          pros: ['Traffic goes only to instances that can serve it.', 'Real deadlocks recover automatically.'],
          cons: ['Wrong probes cause restart loops or remove every pod at once.', 'Probes that call dependencies turn one outage into a fleet-wide one.'],
          useCases: ['Every Kubernetes, ECS or Nomad service.', 'JVM apps with slow start (use a startup probe).'],
          avoidWhen: 'Avoid adding a liveness probe at all if you cannot write one that only fails when a restart would help.',
        },
      ],
    },
    {
      name: 'Lifecycle: shipping and retiring instances safely',
      intro:
        'Most outages start with a change. These strategies limit how many users a bad version can hurt and make sure routine restarts drop nothing. The lab computes failed requests for each deploy style.',
      strategies: [
        {
          name: 'Graceful shutdown (drain on SIGTERM)',
          plain: 'When told to stop, the instance stops taking new requests, finishes the ones it has, and only then exits.',
          how: [
            'Optional `preStop` sleep (a few seconds) while load balancers stop routing to the pod.',
            'On `SIGTERM`: fail readiness, stop accepting, close idle keep-alive connections.',
            'Let in-flight requests finish within a budget below the grace period (default 30 s).',
            'Close pools and flush logs and metrics, then exit 0. `SIGKILL` follows if you overrun.',
          ],
          diagram: {
            title: 'Kubernetes termination timeline',
            alt: 'At time zero the pod is marked terminating. The preStop hook sleeps five seconds while endpoints are updated, then SIGTERM triggers draining of in-flight requests, and the process exits before the 30 second grace period ends with SIGKILL.',
            art: `
 t=0   pod Terminating  -> endpoints removal starts
       preStop: sleep 5   (LB still sends traffic)
 t=5   SIGTERM -> stop accept, readiness=FAIL
       finish in-flight requests (budget ~20 s)
 t=25  close pools, flush, exit 0
 t=30  SIGKILL if still running (grace period)
 lab: exit at once -> 129 cut + 1,235 refused
      preStop + drain -> 0 cut, 0 refused
`,
          },
          pros: ['Deploys and scale-in become invisible to users.', 'Cheap: a signal handler and a sleep.'],
          cons: ['Slower rollouts and scale-in.', 'Long requests (uploads, streams) need a longer grace period or resumability.'],
          useCases: ['Every HTTP service on Kubernetes or autoscaling groups.', 'Queue consumers: stop polling, finish or release the message.'],
          avoidWhen: 'Never skip it for user-facing services; for batch workers, prefer checkpointing so a kill loses little work.',
        },
        {
          name: 'Rolling deployment',
          plain: 'Replace instances a few at a time with the new version, keeping enough old ones serving throughout.',
          how: [
            'Kubernetes Deployments default to `maxSurge: 25%` and `maxUnavailable: 25%`.',
            'Each new pod must pass readiness before the next batch starts.',
            'Old and new versions serve side by side, so APIs and schemas must be compatible both ways.',
            'Rollback is another rolling update back to the previous version.',
          ],
          diagram: {
            title: 'Batches of 25%',
            alt: 'Eight instances are replaced in four batches of two. During each step both v1 and v2 serve traffic until all eight run v2.',
            art: `
 step 0: v1 v1 v1 v1 v1 v1 v1 v1
 step 1: v2 v2 v1 v1 v1 v1 v1 v1   (readiness gate)
 step 2: v2 v2 v2 v2 v1 v1 v1 v1
 step 3: v2 v2 v2 v2 v2 v2 v1 v1
 step 4: v2 v2 v2 v2 v2 v2 v2 v2
 mixed versions live together for minutes
`,
          },
          pros: ['No extra fleet; built into every orchestrator.', 'A bad version hurts only the first batch if caught early.'],
          cons: [
            'Rollback is slow (another full roll).',
            'Mixed versions at the same time need backward-compatible changes.',
            'Readiness alone may not detect a bad version.',
          ],
          useCases: ['The default for most stateless services.', 'Routine dependency and config updates.'],
          avoidWhen: 'Avoid for changes that cannot run alongside the old version, such as an incompatible message format; use expand-and-contract first.',
        },
        {
          name: 'Blue-green deployment',
          plain:
            'Run a full copy of the new version next to the old one, then switch all traffic at once, keeping the old copy ready for an instant switch back.',
          how: [
            'Blue (live) serves traffic; deploy green (new) alongside and test it privately.',
            'Flip the router, DNS or load balancer target to green.',
            'Keep blue idle for a while; rollback is flipping back in seconds.',
            'Databases are shared, so schema changes must work for both colours.',
          ],
          diagram: {
            title: 'Flip the router, flip back if needed',
            alt: 'A router points at the blue fleet running v1. Green runs v2 and is tested privately. The router flips to green; if alarms fire it flips back to blue in seconds.',
            art: `
                [router]
               /        \\
     live -> [blue v1]   [green v2] <- smoke tests
     flip:   [blue v1]   [green v2] <- 100% traffic
     alarm?  flip back in ~5 s (blue kept warm)
     shared DB: schema must suit v1 AND v2
`,
          },
          pros: ['Fast, simple rollback.', 'Full pre-release testing on production infrastructure.', 'No mixed versions serving users at once.'],
          cons: [
            'Double capacity during the switch.',
            'Every user hits the new version at once (the lab: 37,500 failed requests vs 1,875 for a 5% canary).',
            'Cold caches and connection pools on green.',
          ],
          useCases: ['Releases needing instant rollback.', 'Infrastructure-level swaps (new cluster, new runtime).'],
          avoidWhen: 'Avoid as the only safety net for risky code; pair it with a canary step so a bad version does not reach 100% at once.',
        },
        {
          name: 'Canary release with automated analysis',
          plain: 'Send a small slice of real traffic to the new version, compare its metrics with the old version, and promote or roll back automatically.',
          how: [
            'Deploy one instance or a small percentage (Amazon calls this a "one box" stage).',
            'Compare canary against a same-size baseline on error rate, latency and business metrics.',
            'Promote in steps (1% → 5% → 25% → 100%) after a bake time at each step.',
            'Any alarm rolls back automatically, without a human in the loop.',
          ],
          diagram: {
            title: 'Small slice, compared, then promoted',
            alt: 'The router sends 95 percent of traffic to v1 and 5 percent to the v2 canary, plus a v1 baseline of the same size. A judge compares their metrics and either promotes v2 to more traffic or rolls it back.',
            art: `
 [router] --95%--> [v1 fleet]
     |---- 5%--> [v2 canary]  --+
     |---- 5%--> [v1 baseline] -+--> judge: errors,
                                    p99, business KPIs
 score ok  -> 25% -> 100%
 score bad -> rollback (lab: 1,875 failed vs 126,000)
`,
          },
          pros: ['Smallest blast radius for bad releases.', 'Real traffic catches what tests miss.', 'Automatable end to end.'],
          cons: ['Needs good metrics and enough traffic for statistics.', 'Slower full rollout.', 'Mixed versions live together, as with rolling deploys.'],
          useCases: ['High-traffic services with frequent deploys.', 'Config and feature changes with real risk.'],
          avoidWhen: 'Avoid relying on it for low-traffic services where 1% is a handful of requests; use synthetic tests and longer bake times.',
        },
        {
          name: 'Feature flags and dark launches',
          plain: 'Ship the new code turned off, then turn it on for chosen users at runtime without a deploy.',
          how: [
            'Wrap new behaviour in `if flags.enabled("new-checkout", user)`.',
            'Deploy with the flag off; enable for staff, then 1%, then everyone.',
            'Dark launch: run the new path in the background and discard its result, to load-test it.',
            'Remove the flag once fully rolled out to avoid flag debt.',
          ],
          diagram: {
            title: 'Deploy and release are separate steps',
            alt: 'Code is deployed to all instances with a flag off. A flag service then turns the feature on for staff, then one percent, then everyone, and can turn it off instantly.',
            art: `
 deploy v2 (flag OFF)  -> 100% of instances, no change
 flag service: new-checkout
   staff  -> ON
   1%     -> ON  (watch metrics)
   100%   -> ON
   kill switch -> OFF in seconds, no redeploy
`,
          },
          pros: ['Instant kill switch for a feature.', 'Targeted rollout by user, region or plan.', 'Lets teams merge unfinished work safely.'],
          cons: [
            'Combinations of flags multiply test cases.',
            'Stale flags become dead code and risk.',
            'The flag service is a dependency; cache flags locally.',
          ],
          useCases: ['Product experiments and gradual launches.', 'Kill switches for expensive features during incidents.'],
          avoidWhen: 'Avoid using flags for changes that alter shared data formats; old and new paths must still agree on the data.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Container OOM kill from a heap and limit mismatch',
      plain:
        'The runtime’s heap fits inside the container limit, but heap plus thread stacks, native buffers, metaspace and off-heap caches does not. The kernel kills the process with no stack trace.',
      symptom: 'Pods restart with reason `OOMKilled` (exit code 137) under load; application logs simply stop; no `OutOfMemoryError` is printed.',
      detect: 'Container memory working set vs limit, restart reason in `kubectl describe pod`, and the gap between heap used and resident set size (RSS).',
      prevent:
        'Set heap explicitly (for example `-XX:MaxRAMPercentage=60–75` or `-Xmx`), leave headroom for non-heap, cap thread counts and direct buffers, and load-test at the real limit.',
      fix: 'Raise the limit or lower the heap and thread caps, then roll the fleet; capture native memory tracking for the next occurrence.',
    },
    {
      name: 'CPU throttling from a CFS quota',
      plain:
        'A container with a CPU limit gets a time budget each 100 ms period. A burst of parallel work (GC threads, a thread pool) spends the budget early and the whole process is paused for the rest of the period.',
      symptom: 'p99 latency jumps in steps of tens of milliseconds while average CPU looks low; GC pauses seem far longer than the GC log says.',
      detect: '`container_cpu_cfs_throttled_periods_total` vs `container_cpu_cfs_periods_total`; latency spikes correlated with throttled periods.',
      prevent:
        'Size runtime thread counts to the CPU limit (the JVM reads container limits), set limits with headroom or use requests without limits where policy allows, and avoid many busy threads per small container.',
      fix: 'Raise or remove the CPU limit for latency-critical services, or reduce parallelism (GC threads, worker pool size).',
    },
    {
      name: 'Mixed-version incompatibility during rollout',
      plain:
        'During a rolling or canary deploy, v1 and v2 serve at the same time and share caches, queues and the database. If v2 writes something v1 cannot read, v1 instances start failing, and rolling back does not remove the data v2 already wrote.',
      symptom: 'Errors on the **old** version that begin exactly when the new version starts; rollback does not fully stop them.',
      detect: 'Error rate split by version label; deserialisation and schema errors in logs; canary analysis that also watches the baseline.',
      prevent:
        'Expand-and-contract changes: add fields as optional, deploy readers before writers, migrate data, then remove old fields in a later release. Test N and N-1 together in CI.',
      fix: 'Roll back, then repair or re-write the incompatible records; add a compatibility test for that format.',
    },
    {
      name: 'Session store as a single point of failure',
      plain:
        'Moving sessions out of app memory into one Redis node made the app stateless, but now every request needs that node. When it fails, every user is logged out or every request errors.',
      symptom: 'All instances are healthy, yet all logged-in requests fail with 401 or 500 at the same moment.',
      detect: 'Session-store latency and error rate as a top-level SLO signal; synthetic logged-in checks.',
      prevent:
        'Replicated store with automatic failover (Redis Sentinel or Cluster, a managed service across zones), short timeouts on session reads, or signed tokens so verification does not need the store.',
      fix: 'Fail over the store; if sessions were lost, force a re-login with a clear message rather than erroring.',
    },
    {
      name: 'Connection leak drains the pool',
      plain:
        'A code path borrows a database connection and never returns it, often on an error branch. Each leak shrinks the pool by one until every request waits for a connection that never comes back.',
      symptom: 'Slowly rising "connection is not available, request timed out" errors over hours, fixed by a restart, then coming back.',
      detect: 'Pool metrics: active connections climbing while request rate is flat; HikariCP `leakDetectionThreshold` logs the stack trace of the borrower.',
      prevent: 'Use try-with-resources, `with`, `defer` or framework-managed transactions; enable leak detection in staging and production.',
      fix: 'Restart to recover, then find the borrowing stack from leak-detection logs and close the connection on every path.',
    },
    {
      name: 'Clock skew rejects tokens',
      plain:
        'Signed tokens carry issued-at and expiry times. If an instance’s clock drifts, it rejects fresh tokens as "not yet valid" or accepts expired ones.',
      symptom: '401 errors from one or a few instances only, often right after login.',
      detect: 'Per-instance auth failure rate; NTP offset metrics (`chronyc tracking`, node exporter `node_timex_offset_seconds`).',
      prevent: 'Run NTP or chrony everywhere, allow a small leeway (seconds) in token validation, and alert on clock offset.',
      fix: 'Drain the skewed instance, fix time sync, and add the offset alert.',
    },
  ],
  matrix: {
    caption: 'App-tier strategies compared. Numbers are typical approximations or lab results, not guarantees.',
    rows: [
      {
        strategy: 'Stateless + external session store',
        latency: '+ ~1 ms store read',
        consistency: 'Strong per session (single store)',
        complexity: 'Low',
        cost: 'A replicated store',
        bestFor: 'Web apps needing revocation',
      },
      {
        strategy: 'Signed token sessions',
        latency: 'No lookup',
        consistency: 'Stale until expiry',
        complexity: 'Medium (keys, refresh)',
        cost: 'Lowest',
        bestFor: 'APIs, many services',
      },
      {
        strategy: 'Sticky in-memory sessions',
        latency: 'Fastest',
        consistency: 'Lost on instance loss',
        complexity: 'Low',
        cost: 'Uneven load',
        bestFor: 'Legacy, migration only',
      },
      {
        strategy: 'Thread-per-request',
        latency: 'Good until pool exhausts',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Memory per thread',
        bestFor: 'CRUD with fast dependencies',
      },
      {
        strategy: 'Event loop',
        latency: 'Great unless loop blocks',
        consistency: 'n/a',
        complexity: 'Medium',
        cost: 'Lowest per connection',
        bestFor: 'I/O-heavy, gateways, BFFs',
      },
      {
        strategy: 'Virtual threads / goroutines',
        latency: 'Good; limited by pools',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Low per request',
        bestFor: 'Modern Java and Go services',
      },
      {
        strategy: 'Pre-fork workers',
        latency: 'Good for short requests',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Memory per process',
        bestFor: 'Python, PHP, Ruby apps',
      },
      {
        strategy: 'Load shedding',
        latency: 'Keeps accepted fast',
        consistency: 'n/a',
        complexity: 'Low–medium',
        cost: 'Some rejected users',
        bestFor: 'Bursty, overload-prone APIs',
      },
      {
        strategy: 'Rolling deploy',
        latency: 'No change',
        consistency: 'Mixed versions for minutes',
        complexity: 'Low',
        cost: 'Surge capacity only',
        bestFor: 'Default for stateless services',
      },
      {
        strategy: 'Blue-green',
        latency: 'Cold caches after flip',
        consistency: 'One version at a time',
        complexity: 'Medium',
        cost: '2× fleet during switch',
        bestFor: 'Instant rollback needs',
      },
      {
        strategy: 'Canary + analysis',
        latency: 'No change',
        consistency: 'Mixed versions',
        complexity: 'Medium–high (metrics, judge)',
        cost: 'Small extra fleet',
        bestFor: 'High-traffic, frequent deploys',
      },
      {
        strategy: 'Feature flags',
        latency: 'Flag lookup (cached)',
        consistency: 'Per-user variation',
        complexity: 'Medium (flag debt)',
        cost: 'Flag service',
        bestFor: 'Gradual launches, kill switches',
      },
    ],
  },
  cap: {
    applies: false,
    why: 'A stateless app tier stores no shared data, so CAP does not apply to it directly. The trade-off moves to whatever holds its state: the session store, the database and caches. Choose CP or AP for those (for example, a session store that refuses writes during a partition vs one that may serve stale sessions), and size app timeouts so the app degrades gracefully when that store is unavailable.',
  },
  tools: [
    {
      name: 'Kubernetes Deployments and probes',
      type: 'Open source',
      pickWhen: 'You run containers and want rolling updates, readiness gating, graceful termination and autoscaling hooks built in.',
      avoidWhen: 'A tiny app where a managed platform (Cloud Run, App Runner, Heroku) removes the cluster work.',
    },
    {
      name: 'Argo Rollouts or Flagger',
      type: 'Open source',
      pickWhen: 'You want canary and blue-green steps with automated metric analysis on Kubernetes.',
      avoidWhen: 'You have no reliable per-version metrics yet; build those first.',
    },
    {
      name: 'Spinnaker with Kayenta',
      type: 'Open source',
      pickWhen: 'Multi-cloud delivery pipelines with statistical canary judging.',
      avoidWhen: 'A small team that would spend more time running Spinnaker than shipping.',
    },
    {
      name: 'AWS CodeDeploy / ECS deployment controllers',
      type: 'Managed cloud',
      pickWhen: 'Blue-green or linear/canary traffic shifting for ECS, Lambda or EC2 with alarm-based rollback.',
      avoidWhen: 'You are not on AWS or need custom analysis.',
    },
    {
      name: 'HikariCP / PgBouncer / RDS Proxy',
      type: 'Library',
      pickWhen: 'HikariCP for in-process JVM pooling; PgBouncer or RDS Proxy when many instances or functions must share fewer database connections.',
      avoidWhen: 'Transaction-mode PgBouncer with session-level features (session prepared statements, advisory locks) unless your driver supports it.',
    },
    {
      name: 'Gunicorn / Puma / PHP-FPM',
      type: 'Open source',
      pickWhen: 'Pre-fork process servers for Python, Ruby and PHP apps, with graceful reload signals.',
      avoidWhen: 'Long-lived connections on sync workers.',
    },
    {
      name: 'LaunchDarkly / Unleash / OpenFeature',
      type: 'Commercial',
      pickWhen: 'Runtime feature flags with targeting, gradual rollout and kill switches (Unleash is open source; OpenFeature is a vendor-neutral API).',
      avoidWhen: 'Flags that never get removed; budget time to delete them.',
    },
  ],
  companies: [
    {
      company: 'Amazon',
      what: 'Amazon’s deployment pipelines release in **waves**, starting with one low-traffic Region and one Availability Zone or cell at a time. Each wave begins with a **one-box** stage that typically serves at most ten percent of a Region’s or zone’s requests; on negative impact the pipeline rolls back automatically, otherwise it continues with rolling deployments to the main fleet.',
      source: {
        title: 'Automating safe, hands-off deployments (Amazon Builders’ Library)',
        url: 'https://aws.amazon.com/builders-library/automating-safe-hands-off-deployments/',
      },
    },
    {
      company: 'Netflix and Google',
      what: 'Netflix and Google released **Kayenta**, an automated canary analysis service integrated with Spinnaker. It compares control and experiment metric time series, scores the canary from 0 to 100 with weighted metrics, and promotes on success, asks for human approval on a marginal score, or fails the canary.',
      source: {
        title: 'Introducing Kayenta (Google Cloud Blog, 2018)',
        url: 'https://cloud.google.com/blog/products/gcp/introducing-kayenta-an-open-automated-canary-analysis-tool-from-google-and-netflix',
      },
    },
    {
      company: 'Google',
      what: 'Google’s SRE book describes **adaptive client-side throttling**: each client tracks its requests and the backend’s accepts over the last two minutes, and once requests exceed K times accepts it rejects new requests locally with rising probability, so overloaded backends do not spend their CPU just rejecting work.',
      source: { title: 'Handling Overload (Google SRE book)', url: 'https://sre.google/sre-book/handling-overload/' },
    },
  ],
  lab: {
    title: 'Pools, thread starvation, deploy blast radius, graceful shutdown and sessions',
    goal: 'Put numbers on the app-tier decisions interviewers probe: how big a connection pool must be, what a slow dependency does to a thread pool and how a bulkhead helps, how many requests each deploy style fails, what proper draining saves, and what in-memory sessions cost on instance loss. This is a simplified seeded simulation, not a benchmark of real servers.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'A few seconds of CPU.'],
    file: {
      name: 'app_lab.py',
      code: `# App server lab: pool sizing, thread starvation, bulkheads, deploy blast radius,
# graceful shutdown and session state. A simplified, seeded simulation, not a benchmark.
import heapq
import random


def pool_wait(size, rate, hold, secs, seed):
    # FIFO pool: each request takes the connection that frees up first.
    rnd = random.Random(seed)
    free = [0.0] * size
    t, waits = 0.0, []
    while t < secs:
        t += rnd.expovariate(rate)
        use = rnd.expovariate(1.0 / hold)
        start = max(t, heapq.heappop(free))
        waits.append(start - t)
        heapq.heappush(free, start + use)
    waits.sort()
    n = len(waits)
    return waits[n // 2] * 1000, waits[int(n * 0.99)] * 1000


RATE, HOLD = 800.0, 0.020
print("1) DB pool: %d req/s, each holds a connection %d ms on average" % (RATE, HOLD * 1000))
print("   Little's law: busy connections = rate x hold = %.0f" % (RATE * HOLD))
print("pool  utilisation  p50 wait ms  p99 wait ms")
for size in (12, 16, 20, 24, 32, 64):
    p50, p99 = pool_wait(size, RATE, HOLD, 60.0, 7)
    util = min(1.0, RATE * HOLD / size)
    print("%4d  %10.0f%%  %11.1f  %11.1f" % (size, util * 100, p50, p99))

print()
print("2) 200 worker threads, 1500 req/s offered, every request calls one dependency")
print("dep latency  max req/s  rejected")
THREADS, OFFER = 200, 1500.0
for lat in (0.05, 0.2, 0.5, 2.0):
    cap = THREADS / lat
    rej = max(0.0, 1 - cap / OFFER)
    print("%8.0f ms  %9.0f  %7.0f%%" % (lat * 1000, cap, rej * 100))

print("   bulkhead: 80% of traffic calls fast A (50 ms), 20% calls B, now slow (2 s)")
a_rate, b_rate = OFFER * 0.8, OFFER * 0.2
mix = 0.8 * 0.05 + 0.2 * 2.0
shared = THREADS / mix
print("shared pool       A served %5.1f%%   B served %5.1f%%" % (min(1, shared * 0.8 / a_rate) * 100, min(1, shared * 0.2 / b_rate) * 100))
a_cap, b_cap = 160 / 0.05, 40 / 2.0
print("bulkhead 160/40   A served %5.1f%%   B served %5.1f%%" % (min(1, a_cap / a_rate) * 100, min(1, b_cap / b_rate) * 100))

print()
print("3) Bad release: 30% of its requests fail, alarm fires after 120 s, 1000 req/s")
print("strategy                 share  rollback s  failed requests")
for name, share, rb in (("big bang redeploy", 1.0, 300), ("blue-green flip", 1.0, 5), ("rolling 25% batches", 0.25, 60), ("canary 5%", 0.05, 5), ("canary 1%", 0.01, 5)):
    bad = 1000 * share * 0.30 * (120 + rb)
    print("%-22s %5.0f%%  %10d  %15d" % (name, share * 100, rb, bad))

print()
print("4) Pod gets SIGTERM; load balancer keeps sending for 3 s more (endpoint lag)")
rnd = random.Random(2)
reqs, t = [], 0.0
while t < 20.0:
    t += rnd.expovariate(400.0)
    reqs.append((t, rnd.expovariate(1 / 0.3)))
SIG, LAG = 10.0, 3.0


def shutdown(stop_accept_at, exit_at):
    cut = refused = 0
    for at, dur in reqs:
        if at >= SIG + LAG:
            continue
        if at >= stop_accept_at:
            refused += 1
        elif at + dur > exit_at:
            cut += 1
    return cut, refused


print("policy                         cut in-flight  refused")
for name, stop_at, exit_at in (("exit on SIGTERM", SIG, SIG), ("stop accepting, drain 30 s", SIG, SIG + 30), ("preStop sleep 5 s + drain", SIG + 5, SIG + 35)):
    cut, refused = shutdown(stop_at, exit_at)
    print("%-30s %13d  %7d" % (name, cut, refused))

print()
print("5) 100,000 logged-in users on 10 instances; one instance dies")
rnd = random.Random(3)
on_dead = sum(1 for u in range(100000) if rnd.randrange(10) == 0)
print("in-memory sessions (sticky)   users logged out: %6d" % on_dead)
print("Redis session store           users logged out: %6d" % 0)
print("signed token (JWT/cookie)     users logged out: %6d" % 0)
print("done")
`,
    },
    run: 'python3 app_lab.py',
    expect: [
      'busy connections = rate x hold = 16',
      '  12         100%      10054.8      20214.4',
      '  20          80%          0.0         17.5',
      '    2000 ms        100       93%',
      'shared pool       A served  30.3%   B served  30.3%',
      'bulkhead 160/40   A served 100.0%   B served   6.7%',
      'big bang redeploy        100%         300           126000',
      'canary 1%                  1%           5              375',
      'exit on SIGTERM                          129     1235',
      'preStop sleep 5 s + drain                  0        0',
      'users logged out:  10022',
      'done',
    ],
    sample: `   Little's law: busy connections = rate x hold = 16
pool  utilisation  p50 wait ms  p99 wait ms
  12         100%      10054.8      20214.4
  16         100%        231.9        533.7
  20          80%          0.0         17.5
  24          67%          0.0          4.6
  32          50%          0.0          0.0
dep latency  max req/s  rejected
      50 ms       4000        0%
     200 ms       1000       33%
     500 ms        400       73%
    2000 ms        100       93%
shared pool       A served  30.3%   B served  30.3%
bulkhead 160/40   A served 100.0%   B served   6.7%
strategy                 share  rollback s  failed requests
big bang redeploy        100%         300           126000
blue-green flip          100%           5            37500
rolling 25% batches       25%          60            13500
canary 5%                  5%           5             1875
canary 1%                  1%           5              375
policy                         cut in-flight  refused
exit on SIGTERM                          129     1235
stop accepting, drain 30 s                 0     1235
preStop sleep 5 s + drain                  0        0
in-memory sessions (sticky)   users logged out:  10022
Redis session store           users logged out:      0
signed token (JWT/cookie)     users logged out:      0`,
    observe: [
      'A pool exactly at Little’s number (16) is already in trouble: with random arrivals it queues for hundreds of milliseconds. A pool of 20 (80% utilisation) brings p99 wait under 20 ms; doubling beyond that buys almost nothing for this instance but multiplies database connections across the fleet.',
      'The same 200 threads handle 4,000 req/s at 50 ms and only 100 req/s at 2 s. A slow dependency, not CPU, decides capacity.',
      'With a shared pool, one slow dependency used by 20% of traffic drags the fast path down to 30% success. A 40-thread bulkhead for B keeps A at 100% while only B degrades.',
      'Deploy style changes failed requests by more than 300× for the same bad release. Fast rollback alone (blue-green) helps less than limiting exposure (canary).',
      'Draining without a `preStop` delay still refuses about 1,200 requests that the load balancer sent during the 3 s endpoint lag.',
    ],
    tryNext: [
      'Change `HOLD` to 0.040 (a slower query) and find the smallest pool with p99 wait under 20 ms; compare with Little’s number.',
      'In section 2, give B a 300 ms timeout instead of a bulkhead (replace 2.0 with 0.3 in `mix`) and compare A’s success rate.',
      'Set the alarm delay to 30 s instead of 120 s and see which deploy style benefits most.',
      'Raise `LAG` to 8 s and find the shortest `preStop` sleep that still refuses nothing.',
    ],
    realTool: {
      title: 'Optional: graceful vs quick shutdown with Gunicorn',
      prereqs: ['Python 3.8+ and `pip`.', 'curl.', 'Port 8000 free.'],
      files: [
        {
          name: 'slow_app.py',
          lang: 'python',
          code: `import time


def app(environ, start_response):
    time.sleep(5)  # pretend this request takes 5 s
    start_response("200 OK", [("Content-Type", "text/plain")])
    return [b"finished after 5 s"]
`,
        },
      ],
      run: [
        'python3 -m venv .venv && . .venv/bin/activate && pip install gunicorn',
        'gunicorn -w 2 -b 127.0.0.1:8000 --pid gunicorn.pid slow_app:app &',
        'curl -sS localhost:8000/ & sleep 1; kill -TERM $(cat gunicorn.pid); wait',
        'gunicorn -w 2 -b 127.0.0.1:8000 --pid gunicorn.pid slow_app:app &',
        'curl -sS localhost:8000/ & sleep 1; kill -INT $(cat gunicorn.pid); wait',
      ],
      expected: [
        'With `TERM` (graceful), the in-flight curl still prints "finished after 5 s" and then Gunicorn exits; graceful_timeout defaults to 30 s.',
        'With `INT` (quick shutdown), the in-flight curl fails with an error such as "Empty reply from server" or a connection reset.',
        'New requests sent after either signal are refused, which is why a load balancer must stop routing first (the lab’s `preStop` case).',
      ],
    },
  },
  math: {
    question:
      'Size an app tier for 12,000 req/s at peak across 3 zones that must survive losing a zone, and check the database connection budget (max 500 connections).',
    assumptions: [
      'Each request uses 10 ms of CPU, takes 80 ms end to end, and holds a database connection for 15 ms (measure yours; these are illustrative).',
      'Instances have 4 vCPU and run at a 60% CPU target to leave headroom for bursts and GC.',
      'Each instance gets a pool of 5 connections (about 2× its expected busy connections).',
    ],
    steps: [
      { say: 'Busy CPU cores at peak: 12,000 × 10 ms', expr: '12000 * 0.010', value: 120, unit: 'cores' },
      { say: 'vCPU at a 60% target: 120 / 0.6', expr: 's1 / 0.6', value: 200, unit: 'vCPU' },
      { say: 'Instances of 4 vCPU: 200 / 4', expr: 's2 / 4', value: 50, unit: 'instances' },
      { say: 'Survive losing 1 of 3 zones: 50 × 3 / 2', expr: 's3 * 3 / 2', value: 75, unit: 'instances (25 per zone)' },
      { say: 'In-flight requests per instance (Little): 12,000 × 0.08 / 75', expr: '12000 * 0.08 / s4', value: 12.8, unit: 'requests' },
      { say: 'Busy DB connections fleet-wide: 12,000 × 15 ms', expr: '12000 * 0.015', value: 180, unit: 'connections' },
      { say: 'Busy connections per instance: 180 / 75', expr: 's6 / s4', value: 2.4, unit: 'connections' },
      { say: 'Total pool size: 75 × 5', expr: 's4 * 5', value: 375, unit: 'connections (of 500)' },
    ],
    answer:
      'About **75 instances (25 per zone)** with ~13 requests in flight each, so even a modest thread pool or event loop is enough. A pool of **5 per instance** gives 375 connections in total, under the 500 limit, with ~2× headroom over the 180 busy on average. After a zone loss the 50 survivors run at the 60% CPU target (about 40% normally) and carry ~3.6 busy connections each, which still fits.',
    sanity:
      'If the team had used a default pool of 10 or 20 per instance, the fleet would open 750–1,500 connections and break the database long before the app ran out of CPU. Instance count × pool size is the number to check whenever the autoscaler adds instances.',
  },
  practice: [
    {
      q: 'A Spring service with 200 threads starts rejecting requests whenever a partner API slows to 2 s, though CPU is at 15%. Best first fix?',
      options: [
        'Double the thread pool to 400',
        'A tight timeout plus a separate bulkhead pool for the partner call',
        'Add more instances until rejections stop',
        'Switch to blue-green deployment',
      ],
      answer: 1,
      why: 'Threads are parked on the slow call. A timeout bounds each wait and a bulkhead stops that dependency from taking every thread; more threads or instances just park more requests.',
    },
    {
      q: 'A team must ship a risky checkout change to a service doing 50,000 req/s, and a bad release must hurt as few users as possible. Which rollout?',
      options: [
        'Big-bang redeploy',
        'Blue-green flip of 100% at once',
        'Canary at 1% with automated analysis, then staged promotion',
        'Rolling update with maxUnavailable 50%',
      ],
      answer: 2,
      why: 'Exposure size dominates the blast radius; the lab shows a 1% canary failing about 375 requests where a big-bang redeploy fails 126,000 for the same bug.',
    },
    {
      q: 'After every deploy, users see a burst of 502s for about 3 s per pod even though the app handles SIGTERM correctly. What is missing?',
      options: ['A liveness probe', 'A larger connection pool', 'Sticky sessions', 'A short preStop sleep so endpoints update before the app stops accepting'],
      answer: 3,
      why: 'Kubernetes removes the pod from endpoints in parallel with sending SIGTERM, so traffic keeps arriving for a moment. A preStop sleep covers that lag.',
    },
    {
      q: 'A liveness probe calls the database. During a 2-minute database blip, what happens?',
      options: [
        'Every pod is restarted, adding a restart storm to the outage',
        'Nothing, liveness only affects traffic',
        'Only the leader pod is restarted',
        'Pods are marked not ready but kept running',
      ],
      answer: 0,
      why: 'Liveness failures restart containers. Restarting cannot fix the database, so liveness should check only the process; readiness or degraded responses handle dependencies.',
    },
    {
      q: 'An API is called by mobile apps and 30 internal services. It must verify users without a shared store on the hot path, and tokens may live 10 minutes. Which session model?',
      options: [
        'Sticky in-memory sessions',
        'Short-lived signed tokens with refresh tokens',
        'One Redis session store read on every call',
        'Basic auth with a password per request',
      ],
      answer: 1,
      why: 'Signed tokens are verified locally by every service. A 10-minute lifetime bounds the revocation gap, and refresh tokens handle renewal.',
    },
  ],
  rapidFire: [
    {
      q: 'What does "stateless app server" really mean?',
      a: 'No instance holds data another instance needs between requests; sessions, files and durable data live in shared stores or signed tokens, so any instance can be killed.',
    },
    {
      q: 'How do you size a connection pool?',
      a: 'Little’s law: rate × average hold time gives busy connections; add headroom to ~70–80% utilisation and check instances × pool against the database limit.',
    },
    {
      q: 'Readiness vs liveness?',
      a: 'Readiness decides whether the pod gets traffic; liveness decides whether it is restarted. Never make liveness depend on shared dependencies.',
    },
    {
      q: 'Blue-green vs canary?',
      a: 'Blue-green switches all traffic at once with instant rollback; canary exposes a small slice first and promotes on metrics. Canary limits blast radius, blue-green limits rollback time.',
    },
    {
      q: 'What happens on Kubernetes when a pod is deleted?',
      a: 'It is marked terminating and removed from endpoints, the preStop hook runs, then SIGTERM; after the grace period (default 30 s) the kubelet sends SIGKILL.',
    },
  ],
  scenarios: [
    {
      prompt: 'Every deploy of your checkout service causes a short spike of 5xx errors and some users get logged out. Fix it.',
      level: 'SDE-2',
      clarify: [
        'Where do sessions live today: app memory, Redis, or a token?',
        'Orchestrator and load balancer: Kubernetes with an ALB or NGINX ingress? Current grace period and probes?',
        'How long are the slowest requests, and are there long-lived connections?',
      ],
      estimate: [
        'With in-memory sessions on 10 instances, each pod restart logs out ~10% of active users (the lab: ~10,000 of 100,000).',
        'At 400 req/s per pod and a ~3 s endpoint lag, an abrupt stop refuses about 1,200 requests per pod (lab section 4).',
      ],
      design: [
        'Move sessions to a replicated Redis (or short-lived signed tokens) and remove stickiness.',
        'Add a `preStop` sleep of about 5 s, handle SIGTERM by failing readiness and draining, and keep total drain under `terminationGracePeriodSeconds`.',
        'Use a readiness probe that passes only after warm-up; use rolling updates with `maxUnavailable: 0` and a small surge.',
        'Add a canary step with error-rate and latency analysis before full rollout.',
      ],
      failures: [
        'Redis down would now log everyone out: replicate it across zones and use short timeouts.',
        'Long uploads exceed the grace period: raise it for this service or make uploads resumable.',
      ],
      tradeoffs: [
        'Signed tokens remove Redis from the hot path but make revocation slower.',
        '`maxUnavailable: 0` makes rollouts slower and needs surge capacity.',
      ],
      diagram: {
        title: 'Deploy without dropping requests or sessions',
        alt: 'The old pod receives preStop and sleeps while the load balancer stops sending traffic, then drains and exits. A new pod becomes ready after warm-up. Both read sessions from Redis, so users stay logged in.',
        art: `
 old pod: preStop sleep 5s -> SIGTERM -> drain -> exit
             LB stops routing ^
 new pod: start -> warm-up -> readiness OK -> traffic
            \\                                  /
             +------> [Redis sessions] <------+
 users stay logged in; no requests refused
`,
      },
      signal:
        'Separates the two causes (session state in memory and ungraceful termination), knows the Kubernetes endpoint-propagation race, and checks the new dependency it introduces.',
    },
    {
      prompt:
        'Design the app tier for an API doing 12,000 req/s at peak, deployed 20 times a day by 15 teams, that must stay up during a zone loss and during bad releases.',
      level: 'SDE-3',
      clarify: [
        'Latency SLO and error budget? Which endpoints are critical (checkout) and which are sheddable (recommendations)?',
        'Dependency latencies and which are slow or flaky?',
        'Database connection limits and whether there is a pooler?',
        'How are releases verified today, and do per-version metrics exist?',
      ],
      estimate: [
        '75 instances of 4 vCPU across 3 zones at a 60% CPU target (math section).',
        'Pool of 5 per instance → 375 database connections of 500; scale-out beyond ~100 instances needs a pooler.',
        '~13 requests in flight per instance: concurrency model is not the bottleneck; dependencies are.',
      ],
      design: [
        'Stateless instances, sessions as short-lived signed tokens plus a refresh endpoint backed by a replicated store.',
        'Per-dependency timeouts below the caller deadline, bulkheads for slow partners, a concurrency limit per instance with priority-based shedding of non-critical endpoints.',
        'Graceful shutdown with preStop, readiness that reflects warm-up and draining, liveness that checks only the process.',
        'Delivery pipeline: one-box canary with automated analysis, then zone-by-zone rolling waves with bake time and automatic rollback; risky features behind flags.',
        'Expand-and-contract schema and API changes, and N/N-1 compatibility tests in CI.',
      ],
      failures: [
        'Zone loss: survivors must absorb 50% more load; keep CPU target and pool headroom for that, and shed sheddable endpoints first.',
        'Bad release passes the canary on low-traffic endpoints: use per-endpoint and business metrics, and longer bake times for rare paths.',
        'Pool or thread exhaustion from a slow partner: bulkhead plus timeout keeps the rest of the API healthy.',
      ],
      tradeoffs: [
        'Canary plus waves slows a deploy from minutes to an hour or more, in exchange for a far smaller blast radius.',
        'Shedding protects the SLO for critical calls while failing some low-priority ones on purpose.',
        'Signed tokens trade instant revocation for no shared store on the hot path.',
      ],
      signal:
        'Sizes with arithmetic, treats change as the main source of risk, and makes every limit explicit (threads, pools, concurrency, grace periods) with a plan for what happens when it is hit.',
    },
  ],
  sources: [
    { title: 'Kubernetes: Pod lifecycle (termination, preStop, grace period)', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/' },
    {
      title: 'Kubernetes: Configure liveness, readiness and startup probes',
      url: 'https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/',
    },
    {
      title: 'Kubernetes: Deployments (rolling update, maxSurge, maxUnavailable)',
      url: 'https://kubernetes.io/docs/concepts/workloads/controllers/deployment/',
    },
    {
      title: 'Kubernetes: Resource management (CPU throttling, OOM kills)',
      url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/',
    },
    { title: 'The Twelve-Factor App: Processes', url: 'https://12factor.net/processes' },
    { title: 'The Twelve-Factor App: Disposability', url: 'https://12factor.net/disposability' },
    { title: 'HikariCP wiki: About Pool Sizing', url: 'https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing' },
    { title: 'Apache Tomcat: Executor (maxThreads default 200)', url: 'https://tomcat.apache.org/tomcat-10.1-doc/config/executor.html' },
    { title: 'JEP 444: Virtual Threads', url: 'https://openjdk.org/jeps/444' },
    { title: 'Java 21 `java` command (-Xss, MaxRAMPercentage defaults)', url: 'https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html' },
    { title: 'Gunicorn: Design (worker count formula)', url: 'https://gunicorn.org/design/' },
    { title: 'Gunicorn: Signal handling', url: 'https://gunicorn.org/signals/' },
    { title: 'Martin Fowler: BlueGreenDeployment', url: 'https://martinfowler.com/bliki/BlueGreenDeployment.html' },
    { title: 'Martin Fowler: CanaryRelease', url: 'https://martinfowler.com/bliki/CanaryRelease.html' },
    {
      title: 'Amazon Builders’ Library: Using load shedding to avoid overload',
      url: 'https://aws.amazon.com/builders-library/using-load-shedding-to-avoid-overload/',
    },
  ],
};

export default c;
