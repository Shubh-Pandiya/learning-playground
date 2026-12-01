import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'service',
  eli5: {
    analogy: 'From one big shop to a street of specialist shops',
    story: [
      'A small town starts with one general store. One owner, one till, one stock room. It is simple: a customer buys bread and nails at the same counter, and stock is always consistent because it is all in one room. That is a **monolith**.',
      'As the town grows, the store gets crowded. Every change to the bakery shelf needs the hardware team’s sign-off, and one broken freezer closes the whole shop. So the town splits it into a bakery, a hardware shop and a pharmacy. Each has its own staff, stock room and opening hours. That is **microservices**.',
      'Now new problems appear. A customer who wants bread and nails must visit two shops. If the bakery is closed, does the hardware shop refuse to sell nails? Shops talk by phone (a synchronous call) or by leaving notes in a shared mailbox (asynchronous events). Most of service design is choosing where to draw shop boundaries and how shops talk when one of them is slow or closed.',
    ],
    mapping: [
      { everyday: 'One general store', technical: 'A **monolith**: one deployable, one process type, usually one database.' },
      { everyday: 'Separate specialist shops', technical: '**Microservices**: independently deployable services, each owning one business capability.' },
      { everyday: 'Each shop’s own stock room', technical: '**Database per service**: only the owning service reads and writes its tables.' },
      { everyday: 'Phoning another shop and waiting', technical: 'A **synchronous call** (REST or gRPC) with a timeout.' },
      { everyday: 'Leaving a note in the mailbox', technical: 'An **asynchronous event or message** on Kafka, SQS or RabbitMQ.' },
      { everyday: 'Fire doors between shops', technical: '**Bulkheads** and **circuit breakers**: one failing shop cannot burn down the street.' },
    ],
    terms: [
      {
        term: 'Bounded context',
        means: 'A part of the business with its own words and rules, such as Billing or Shipping. A good service boundary usually follows one.',
      },
      { term: 'Coupling', means: 'How much one part must change, or stop, when another part changes or fails.' },
      { term: 'Contract', means: 'The API or message format a service promises its consumers. Changing it carelessly breaks them.' },
      {
        term: 'Eventual consistency',
        means: 'Different services may disagree for a short time after a change, but they converge once all messages are processed.',
      },
      { term: 'Saga', means: 'A multi-service business process made of local steps, each with an undo step (compensation) if a later step fails.' },
      { term: 'Sidecar', means: 'A helper process (often a proxy) deployed next to each service instance that handles network concerns for it.' },
      { term: 'Blast radius', means: 'How much of the system one failure or bad change can take down.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One checkout request across services',
      alt: 'The gateway calls the order service with a 900 ms deadline. Order calls inventory and payment synchronously through sidecar proxies, each with a shorter deadline. Order commits its own database and an outbox row; a relay publishes OrderPlaced to the event bus, and email and analytics consume it later.',
      art: `
 client -> [gateway] deadline 900 ms, trace id t1
              |
           [order svc]--sidecar--> [inventory] 200 ms
              |      \\--sidecar--> [payment]   400 ms
              | commit: orders + outbox (one local tx)
              v
           [outbox relay] --OrderPlaced--> [event bus]
                                      /          \\
                               [email svc]  [analytics]
           sync: on the critical path   async: off it
`,
    },
    layers: [
      {
        layer: 'Network',
        detail:
          'Every in-process call that becomes a service call gains serialisation, a network round trip (typically ~0.5–1 ms in one zone), a timeout, and a new way to fail. Long-lived HTTP/2 connections (gRPC) multiplex many calls per connection, which is why L7-aware balancing (a mesh or client-side balancing) is needed to spread load evenly.',
      },
      {
        layer: 'Protocol',
        detail:
          'REST/JSON is universal and debuggable; gRPC uses Protobuf over HTTP/2 with generated stubs, deadlines and streaming. gRPC sets no deadline by default, so a client can wait forever unless one is set. Async messaging adds delivery semantics: at-least-once delivery means consumers must be idempotent.',
      },
      {
        layer: 'Data structure',
        detail:
          'Each service owns its schema. Cross-service consistency uses an **outbox table** (event rows written in the same local transaction as the state change), consumer-side de-duplication tables keyed by message id, and saga state records with the current step and compensations still owed.',
      },
      {
        layer: 'Control plane',
        detail:
          'Service discovery, mesh configuration (routes, retries, mTLS certificates), deployment pipelines per service, and a service catalog that records owners, dependencies and SLOs. A mesh control plane (for example Istio’s `istiod`) pushes config to every sidecar; the data plane is the proxies themselves.',
      },
      {
        layer: 'CPU',
        detail:
          'Serialisation, TLS and sidecar proxies cost CPU on every hop; a chatty request with 30 internal calls pays that 30 times. Coarse-grained APIs, batching and keeping hot paths inside one service usually save more than tuning any single hop.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Architecture styles: how many deployables',
      intro:
        'Interviewers rarely want "microservices" as a reflex. They want you to know the spectrum from one deployable to many, what each costs, and how to move between them safely.',
      strategies: [
        {
          name: 'Monolith (single deployable)',
          plain: 'All features live in one codebase that is built, tested and deployed as one unit, usually with one database.',
          how: [
            'One repository, one build artifact, one process type scaled horizontally behind a load balancer.',
            'Modules call each other as in-process function calls; one database transaction can span features.',
            'Every deploy ships everything; every team shares one release train.',
          ],
          diagram: {
            title: 'One process, one database',
            alt: 'Three identical copies of one application, each containing orders, payments and catalog modules, sit behind a load balancer and share a single database.',
            art: `
          [load balancer]
         /       |        \\
 [orders|pay|catalog] x3 identical instances
         \\       |        /
             [one database]
 call = function call (ns), one ACID transaction
`,
          },
          pros: ['Simplest to build, test, debug and deploy.', 'Function calls are fast and cannot partially fail.', 'Real ACID transactions across features.'],
          cons: [
            'Coupling grows without enforced boundaries.',
            'One bad change or memory leak takes everything down.',
            'Large teams queue behind one release.',
          ],
          useCases: ['Start-ups and new products.', 'Small teams (one or two pizzas).', 'Domains whose boundaries are not yet clear.'],
          avoidWhen: 'Avoid staying fully monolithic when many teams block each other on releases or parts need very different scaling or reliability.',
        },
        {
          name: 'Modular monolith',
          plain: 'Still one deployable, but the code is split into modules with enforced boundaries and public interfaces, as if they were services.',
          how: [
            'Group code by business component (checkout, shipping, billing) with an explicit public API per component.',
            'Enforce boundaries with tooling: dependency rules, package privacy, static checks (Shopify built Packwerk for Ruby).',
            'Give each component its own tables, accessed only through its API.',
            'Extract a component into a service later if it really needs independent scaling or deploys.',
          ],
          diagram: {
            title: 'Boundaries inside one process',
            alt: 'One deployable contains checkout, shipping and billing components. Each exposes a public API; a static checker blocks calls into private internals.',
            art: `
 [ one deployable                               ]
 |  [checkout] --api--> [shipping] --api--> ... |
 |      |  x private call blocked by checker    |
 |  [billing ] tables: billing_* only           |
 [______________________________________________]
 later: extract shipping -> its own service
`,
          },
          pros: ['Most of the design benefits of services with none of the network costs.', 'Cheap path to extraction later.'],
          cons: ['Needs discipline and tooling; boundaries erode otherwise.', 'Still one release and one failure domain.'],
          useCases: ['Growing products with 10–100 engineers.', 'Preparing a monolith for selective extraction.'],
          avoidWhen: 'Avoid when one component needs a different runtime, language, scaling profile or isolation level that one process cannot give.',
        },
        {
          name: 'Microservices',
          plain: 'Split the system into small services, each owning one business capability and its data, deployed independently by one team.',
          how: [
            'Draw boundaries around bounded contexts and team ownership (Conway’s law).',
            'Each service has its own repo or directory, pipeline, database and on-call.',
            'Services talk only through APIs and events, never shared tables.',
            'Invest in the platform: discovery, observability, deploys, service templates.',
          ],
          diagram: {
            title: 'Independent services, independent data',
            alt: 'Orders, payments and catalog services each have their own database and pipeline. They communicate through APIs and an event bus.',
            art: `
 [orders]--API-->[payments]     [catalog]
    |               |              |
  (db-o)          (db-p)         (db-c)
    |                              ^
    +----OrderPlaced--> [bus] -----+
 each: own team, own deploy, own on-call
`,
          },
          pros: ['Teams deploy and scale independently.', 'Failures can be isolated per service.', 'Freedom to pick the right store or language per service.'],
          cons: [
            'Network calls fail partially and add latency.',
            'No cross-service ACID transactions.',
            'Heavy platform and observability cost; debugging spans many services.',
          ],
          useCases: ['Large organisations with many teams.', 'Parts with very different load or compliance needs (payments vs catalog).'],
          avoidWhen: 'Avoid for a small team or an unclear domain; you pay the distributed-systems tax before you get the benefits.',
        },
        {
          name: 'Strangler fig migration',
          plain: 'Replace a legacy system gradually by routing one feature at a time to new code, until the old system can be switched off.',
          how: [
            'Put a routing layer (proxy, gateway or facade) in front of the legacy system.',
            'Build one capability new; route its traffic to the new service.',
            'Sync or migrate its data; keep the rest on legacy.',
            'Repeat by slice; retire the legacy code when nothing routes to it.',
          ],
          diagram: {
            title: 'Route slices away from legacy',
            alt: 'A facade receives all traffic. Requests for search and accounts go to new services, everything else still goes to the legacy monolith, whose share shrinks over time.',
            art: `
             [facade / gateway]
            /         |          \\
   /search -->  /accounts -->   everything else
   [new svc]    [new svc]       [legacy monolith]
 month 1: 5% new   month 6: 60% new   month 12: off
`,
          },
          pros: ['Delivers value continuously; each step is reversible.', 'Avoids a risky big-bang rewrite.'],
          cons: ['Two systems to run during the migration.', 'Data sync between old and new is the hard part.'],
          useCases: ['Breaking up a monolith.', 'Replacing a vendor system or old platform.'],
          avoidWhen: 'Avoid when the system is small enough to rewrite and cut over in a few weeks with low risk.',
        },
      ],
    },
    {
      name: 'Data ownership across services',
      intro:
        'Splitting code is easy; splitting data is where service designs succeed or fail. These options decide who owns each table and how cross-service queries and transactions work.',
      strategies: [
        {
          name: 'Database per service',
          plain: 'Each service has private tables that only it reads and writes; others ask through its API or listen to its events.',
          how: [
            'Separate schema, database or cluster per service, with credentials only that service holds.',
            'Other services get data through the owner’s API or a replicated read model fed by events.',
            'Schema changes are internal; only the API or event contract is public.',
          ],
          diagram: {
            title: 'Private tables, public contracts',
            alt: 'The orders service owns the orders database. The shipping service cannot query it directly; it calls the orders API or consumes OrderPlaced events into its own copy.',
            art: `
 [orders svc] ---owns---> (orders db)
     |  ^                    ^
  events|API          x shipping SQL blocked
     v  |
 [shipping svc] ---owns---> (shipping db)
                 keeps a copy of what it needs
`,
          },
          pros: ['Teams change schemas freely.', 'Loose coupling at runtime and deploy time.', 'Each service picks the right store.'],
          cons: ['Joins across services become API calls or read models.', 'Cross-service consistency is eventual or needs sagas.'],
          useCases: ['Every microservice architecture that wants independent deploys.', 'Services with different storage needs.'],
          avoidWhen: 'Avoid splitting data that must change atomically together; that usually means the boundary is wrong.',
        },
        {
          name: 'Shared database (integration anti-pattern)',
          plain: 'Several services read and write the same tables directly.',
          how: [
            'Services connect to one database with broad credentials.',
            'They coordinate through table rows rather than APIs.',
            'Any schema change needs every team to agree and redeploy.',
          ],
          diagram: {
            title: 'Coupled through tables',
            alt: 'Orders, billing and shipping services all read and write the same orders table, so renaming a column breaks all three.',
            art: `
 [orders]   [billing]   [shipping]
     \\          |          /
      +---> (orders table) <---+
 rename column status -> state:
   3 services break, 3 teams must redeploy together
`,
          },
          pros: ['Quick to start; real ACID transactions and joins.', 'Useful as a temporary step during a migration.'],
          cons: [
            'Hidden coupling: services cannot change schema or deploy alone.',
            'One heavy query from one team slows everyone.',
            'No clear owner for data quality.',
          ],
          useCases: ['Short migration phases with a plan to split.', 'Read-only reporting replicas, clearly marked.'],
          avoidWhen: 'Avoid as a long-term design for services owned by different teams.',
        },
        {
          name: 'Saga (orchestration or choreography)',
          plain: 'Run a business process across services as a series of local transactions, and undo earlier steps with compensations if a later step fails.',
          how: [
            '**Orchestration**: a coordinator sends commands (reserve stock, charge card, ship) and tracks state.',
            '**Choreography**: each service reacts to the previous service’s event, with no central coordinator.',
            'Each step has a compensating action (release stock, refund).',
            'Steps and compensations must be idempotent because messages are retried.',
          ],
          diagram: {
            title: 'Orchestrated saga with compensation',
            alt: 'The orchestrator reserves stock, then charges payment. Payment fails, so the orchestrator runs the compensation release stock and marks the order failed.',
            art: `
 [orchestrator] state: order 42
   1 reserve stock  -> [inventory] ok
   2 charge card    -> [payment]   FAIL
   3 compensate:  release stock -> [inventory] ok
   4 mark order 42 FAILED, tell the user
 lab: 784 of 10,000 orders needed step 3
`,
          },
          pros: ['Business consistency across services without distributed locks.', 'Each service keeps local ACID transactions.'],
          cons: [
            'Intermediate states are visible (stock reserved before payment).',
            'Compensations are business logic and can fail too.',
            'Choreography is hard to follow at scale.',
          ],
          useCases: ['Order, payment and fulfilment flows.', 'Travel bookings across hotel, flight and car services.'],
          avoidWhen: 'Avoid when the steps really need isolation (no one may see the intermediate state); keep them in one service and one transaction.',
        },
        {
          name: 'API composition and CQRS read models',
          plain: 'Answer queries that span services either by calling each owner and joining the results, or by building a dedicated read copy fed by events.',
          how: [
            '**API composition**: a composer (BFF or gateway) calls orders, users and shipping in parallel and merges.',
            '**CQRS read model**: a query service consumes events from all owners into one denormalised view.',
            'Composition is fresh but slow and fragile; read models are fast but eventually consistent.',
          ],
          diagram: {
            title: 'Two ways to join across services',
            alt: 'On the left, a composer calls three services in parallel and merges results. On the right, a read model consumes events from three services into one table that answers queries directly.',
            art: `
 composition:            read model (CQRS):
 [composer]              [orders] [users] [ship]
  /   |    \\                \\      |      /
 [o]  [u]  [s]                 [event bus]
  parallel calls                    |
  merge in memory           [order view table]
  fresh, slower              fast, seconds stale
`,
          },
          pros: ['Keeps data ownership while still answering cross-cutting queries.', 'Read models scale reads independently.'],
          cons: ['Composition multiplies tail latency and failure points.', 'Read models need replay and backfill tooling.'],
          useCases: ['"My orders" pages joining orders, payments and shipments.', 'Search and reporting views.'],
          avoidWhen: 'Avoid composing many services on a hot path when a few seconds of staleness is acceptable; build a read model instead.',
        },
      ],
    },
    {
      name: 'Communication between services',
      intro:
        'Synchronous calls put the callee on the caller’s critical path; asynchronous messages take it off. Choose per interaction, not per system, and make contracts explicit either way.',
      strategies: [
        {
          name: 'Synchronous request-response (REST or gRPC)',
          plain: 'The caller sends a request and waits for the answer before continuing.',
          how: [
            'REST/JSON over HTTP for public and simple APIs; gRPC with Protobuf for internal, typed, high-volume calls.',
            'Set a deadline on every call and propagate the remaining budget downstream.',
            'Retry only idempotent calls, with backoff, jitter and a budget.',
            'Availability of a chain multiplies: 10 services at 99.9% each is about 99.0% (lab).',
          ],
          diagram: {
            title: 'Deadline shrinks hop by hop',
            alt: 'The gateway gives order 900 ms. Order spends 50 ms, then calls payment with 800 ms left; payment calls the fraud service with 600 ms left.',
            art: `
 gateway -- 900 ms --> [order]   uses 50 ms
          [order] -- 800 ms --> [payment]
                    [payment] -- 600 ms --> [fraud]
 deadline passed? stop work, return DEADLINE_EXCEEDED
 chain availability = product: 0.999^10 = 99.0%
`,
          },
          pros: ['Simple mental model; immediate answer and error.', 'Easy to trace and debug.', 'Natural for reads and user-facing queries.'],
          cons: [
            'Temporal coupling: if the callee is down or slow, so is the caller.',
            'Latency and failure add up along chains and fan-outs.',
            'Retries can multiply load.',
          ],
          useCases: ['Reads that the user waits for (prices, profile, stock check).', 'Commands needing an immediate yes/no (authorise payment).'],
          avoidWhen: 'Avoid for side effects the user does not need to wait for (emails, analytics, search indexing).',
        },
        {
          name: 'Asynchronous event-driven pub/sub',
          plain: 'A service announces that something happened, and any interested services react in their own time.',
          how: [
            'The owner writes state and an event to its outbox in one local transaction.',
            'A relay publishes `OrderPlaced` to a topic (Kafka, SNS, Pub/Sub).',
            'Each subscriber consumes at its own pace and keeps its own offset.',
            'Consumers de-duplicate by event id, because delivery is at least once.',
          ],
          diagram: {
            title: 'Publish once, many react',
            alt: 'The order service publishes OrderPlaced to a topic. Email, analytics and loyalty services each consume it independently; email is down but its events wait in the topic.',
            art: `
 [order] --OrderPlaced--> [topic: orders]
                         /      |       \\
                    [email]  [analytics] [loyalty]
                     x down     ok          ok
 email's events wait in the topic; orders keep flowing
 lab: sync = 6,000 failed orders, async = 0 failed
`,
          },
          pros: [
            'Producer does not depend on consumers being up.',
            'Adding a consumer needs no producer change.',
            'Absorbs bursts with backlog instead of errors.',
          ],
          cons: ['Eventual consistency; users may see stale data.', 'Harder to trace and to reason about ordering.', 'Event schemas are contracts too.'],
          useCases: ['Notifications, analytics, search indexing.', 'Propagating state changes to read models.'],
          avoidWhen: 'Avoid when the caller needs the result to continue (fraud decision before shipping); use a synchronous call with a fallback.',
        },
        {
          name: 'Asynchronous commands on a work queue',
          plain: 'One service asks another to do a job by putting a message on a queue, and a pool of workers processes jobs one by one.',
          how: [
            'Producer sends `GenerateInvoice{orderId}` to a queue (SQS, RabbitMQ).',
            'Competing consumers take messages; each is processed by one worker.',
            'Failed messages are retried, then moved to a dead-letter queue.',
            'Results come back as an event or are stored for polling.',
          ],
          diagram: {
            title: 'Point-to-point with competing workers',
            alt: 'The billing service puts invoice jobs on a queue. Three workers take jobs; a job that keeps failing moves to a dead-letter queue.',
            art: `
 [billing] --GenerateInvoice--> [queue] --> [worker 1]
                                    |-----> [worker 2]
                                    |-----> [worker 3]
                       fails x5 --> [dead-letter queue]
 scale workers on queue depth, not CPU
`,
          },
          pros: ['Smooths load; workers scale on backlog.', 'Retries and dead-lettering are built in.', 'Clear single owner per job.'],
          cons: ['Ordering is usually per queue or group only.', 'Poison messages need handling.', 'Callers need a way to learn the result.'],
          useCases: ['Invoices, image processing, exports.', 'Calls to slow or rate-limited partners.'],
          avoidWhen: 'Avoid for fan-out to many independent reactions; publish an event instead.',
        },
        {
          name: 'Consumer-driven contracts and API versioning',
          plain: 'Consumers write down exactly what they rely on, and the provider’s build checks every change against those expectations before it ships.',
          how: [
            'Each consumer publishes a contract (for example with Pact) describing the requests it sends and fields it reads.',
            'The provider’s CI verifies every contract before deploying.',
            'Make additive changes; never reuse or retype a Protobuf field number.',
            'For breaking changes, run `v1` and `v2` side by side and migrate consumers, then retire `v1`.',
          ],
          diagram: {
            title: 'Contracts block breaking changes in CI',
            alt: 'Two consumers publish contracts to a broker. The provider pipeline verifies them; a change that removes a field used by the mobile consumer fails the build before deploy.',
            art: `
 [web]    contract: GET /orders/42 reads id,total
 [mobile] contract: reads id,total,currency
        \\           /
        [contract broker]
              |
 provider CI: remove "currency"? -> mobile FAILS
              -> fix or add v2 before deploy
`,
          },
          pros: ['Catches breaking changes before production.', 'Lets teams deploy independently with confidence.'],
          cons: ['Needs buy-in from every consumer team.', 'Contracts must be kept current.'],
          useCases: ['Internal APIs with many consumer teams.', 'Event schemas via a schema registry with compatibility rules.'],
          avoidWhen: 'Avoid heavyweight contract tooling for one provider with one consumer owned by the same team; a shared test suite is enough.',
        },
      ],
    },
    {
      name: 'Resilience and platform patterns',
      intro: 'Services fail partially and often. These patterns limit how far one failure spreads, from one connection pool up to whole cells of the system.',
      strategies: [
        {
          name: 'Bulkhead isolation',
          plain: 'Give each dependency or tenant its own limited pool of threads or connections, so one slow part cannot use up everything.',
          how: [
            'Separate thread pools, connection pools or concurrency limits per dependency.',
            'Size each from its rate × latency with headroom.',
            'When a bulkhead is full, fail fast or serve a fallback for that dependency only.',
            'At larger scale, separate instances or clusters per tenant tier.',
          ],
          diagram: {
            title: 'One slow dependency stays contained',
            alt: 'Without bulkheads, slow calls to B fill all 200 threads and calls to A fail too. With separate pools of 160 for A and 40 for B, A keeps working while only B degrades.',
            art: `
 shared pool (200):  [B B B B B B B B B B ...] full
   A served 30%  B served 30%            (lab)
 bulkheads:
   pool A (160): [A A A . . . ]  A served 100%
   pool B  (40): [B B B B B B ]  B served 6.7%
`,
          },
          pros: ['Contains slow dependencies and noisy tenants.', 'Simple to reason about and monitor.'],
          cons: ['Idle capacity in one bulkhead cannot help another.', 'More pools to size and tune.'],
          useCases: ['Calls to partners or legacy systems.', 'Separating free and paid tenants.'],
          avoidWhen: 'Avoid hundreds of tiny pools that waste capacity; group dependencies by criticality.',
        },
        {
          name: 'Circuit breaker with timeouts and retry budgets',
          plain: 'Stop calling a dependency that keeps failing, fail fast for a while, then test it with a few calls before resuming.',
          how: [
            'States: **closed** (normal), **open** (fail fast), **half-open** (let a few trial calls through).',
            'Trip on failure or slow-call rate over a sliding window (count- or time-based, as in Resilience4j).',
            'Pair with a timeout below the caller’s deadline and a retry budget (for example retries ≤ 10% of calls).',
            'Return a fallback when open: cached value, default, or a clear error.',
          ],
          diagram: {
            title: 'Closed, open, half-open',
            alt: 'In the closed state calls pass. After 20 failures the breaker opens and rejects calls instantly. After a wait it goes half-open and lets a trial call through; success closes it, failure opens it again.',
            art: `
   [CLOSED] --failure rate > threshold--> [OPEN]
      ^                                    |
      | trial ok                  wait 5 s |
      |                                    v
      +-------------- [HALF_OPEN] <--------+
                 trial fails -> back to OPEN
 lab: 12,000 thread-seconds held -> 31 with breaker
`,
          },
          pros: ['Frees threads and connections during outages.', 'Gives the failing service room to recover.', 'Fast, predictable errors.'],
          cons: ['Thresholds need tuning per dependency.', 'A breaker on a shared client can trip for everyone on one bad host.'],
          useCases: ['Every synchronous dependency on a critical path.', 'Calls to third-party APIs.'],
          avoidWhen: 'Avoid as a substitute for timeouts; a breaker without timeouts still parks threads until it trips.',
        },
        {
          name: 'Service mesh with sidecar proxies',
          plain: 'Put a small proxy next to every service instance that handles retries, timeouts, encryption and metrics, configured centrally.',
          how: [
            'A sidecar proxy (Envoy in Istio; Linkerd’s own proxy) intercepts all traffic of its pod.',
            'The control plane pushes routes, retry and timeout policy, and mTLS certificates.',
            'Every hop gets uniform metrics and tracing headers without code changes.',
            'Sidecar-less modes (for example Istio ambient with per-node ztunnel) reduce per-pod overhead.',
          ],
          diagram: {
            title: 'Data plane and control plane',
            alt: 'Each service pod contains the app and a sidecar proxy. Proxies talk to each other with mTLS. A control plane pushes configuration and certificates to every proxy.',
            art: `
            [control plane: routes, mTLS certs]
               |  push config     |
 [pod: app A + proxy] ==mTLS==> [pod: app B + proxy]
        |                              |
     metrics, traces, retries, timeouts per hop
 app talks to localhost; proxy does the network
`,
          },
          pros: ['Language-independent resilience, security and telemetry.', 'Zero-trust mTLS between services.', 'Traffic shifting for canaries in config.'],
          cons: ['Extra hop, CPU and memory per pod.', 'A complex control plane to operate and upgrade.', 'Mesh retries plus app retries can multiply.'],
          useCases: ['Polyglot fleets with dozens or hundreds of services.', 'Compliance needs for encrypted, authorised service traffic.'],
          avoidWhen: 'Avoid for a handful of services in one language; a shared client library is cheaper.',
        },
        {
          name: 'Cell-based architecture',
          plain: 'Run several complete, independent copies of the service stack, each serving a subset of customers, so one failure hits only one cell.',
          how: [
            'Each cell has its own instances, databases and queues: a full, isolated stack.',
            'A thin routing layer maps each customer or tenant to one cell.',
            'Deploys go cell by cell; a bad change hits one cell first.',
            'Grow by adding cells rather than growing one huge fleet.',
          ],
          diagram: {
            title: 'Independent cells behind a thin router',
            alt: 'A thin router sends tenants A to F to cell 1, G to M to cell 2 and N to Z to cell 3. Each cell has its own services and database. Cell 2 fails and only its tenants are affected.',
            art: `
                 [thin cell router]
               /         |          \\
   tenants A-F       G-M            N-Z
  [cell 1]        [cell 2] x      [cell 3]
  svc+db+queue    svc+db+queue    svc+db+queue
  ok              1/3 of users hit  ok
`,
          },
          pros: ['Bounded blast radius per failure or deploy.', 'Predictable scaling unit with tested limits.'],
          cons: ['Router and cell mapping are critical infrastructure.', 'Cross-cell features (global search) are harder.', 'More copies to run.'],
          useCases: ['Large multi-tenant SaaS.', 'Control planes and services with strict availability goals.'],
          avoidWhen: 'Avoid while the whole system fits comfortably in one well-tested deployment; the operational cost is high.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Chatty N+1 calls across the network',
      plain:
        'Code written for in-process calls is moved behind an API unchanged, so rendering one page makes one call per item. Fifty items become fifty round trips, each with its own tail latency.',
      symptom: 'Page latency grows with list size; traces show long ladders of identical calls to the same service.',
      detect: 'Calls per request (span count) by endpoint in tracing; alerts when a request makes more than N calls to one service.',
      prevent: 'Coarse-grained or batch endpoints (`GET /prices?ids=1,2,3`), DataLoader-style batching, or a read model owned by the caller.',
      fix: 'Add a batch endpoint and switch the hot caller first; cache stable lookups.',
    },
    {
      name: 'Circular synchronous dependency',
      plain:
        'Service A calls B, and B (directly or through C) calls A. Under load each waits for the other, threads fill on both sides, and neither can start cleanly after an outage.',
      symptom: 'Two services degrade together and recover only when both are restarted; cold start hangs because each needs the other to be ready first.',
      detect: 'Build a dependency graph from traces or mesh telemetry and alert on cycles; check readiness probes that call other services.',
      prevent: 'Enforce a layered dependency direction; replace one direction with events; make readiness depend only on the service itself.',
      fix: 'Break the cycle by moving the shared logic into one owner, or by turning the back-call into a subscription to events.',
    },
    {
      name: 'Poison message stalls a consumer',
      plain:
        'One malformed or unexpected message makes the consumer crash or throw every time. It is redelivered forever, and on ordered partitions everything behind it waits.',
      symptom: 'Consumer lag climbs on one partition or queue while others are fine; the same message id appears in errors again and again.',
      detect: 'Per-partition lag, redelivery count per message (`ApproximateReceiveCount` on SQS), and error logs grouped by message id.',
      prevent: 'Max-retry then dead-letter queue, schema validation at the producer, and consumers that skip and record messages they cannot parse.',
      fix: 'Move the message to a DLQ, deploy a fix, and replay the DLQ once the consumer handles it.',
    },
    {
      name: 'Non-idempotent saga compensation',
      plain:
        'A saga step or its compensation is retried after a timeout, but the first attempt actually succeeded. The customer is refunded twice, or stock is released twice.',
      symptom: 'Negative stock, double refunds or duplicate shipments that line up with timeouts and redeliveries.',
      detect: 'Reconciliation jobs comparing saga state with each service’s ledger; alerts on duplicate operation ids.',
      prevent:
        'Give every command an idempotency key, store processed keys in the same transaction as the effect, and make compensations check current state first.',
      fix: 'Reconcile and correct the affected records; add idempotency keys to the step that duplicated.',
    },
    {
      name: 'Sidecar lifecycle ordering drops traffic',
      plain:
        'With a mesh, the app’s traffic goes through a sidecar proxy. If the app starts before the proxy is ready, or the proxy exits before the app finishes draining, calls fail at startup and shutdown.',
      symptom:
        'Connection errors in the first seconds after pod start and during deploys only; batch jobs that never finish because the sidecar keeps the pod alive.',
      detect: 'Errors correlated with pod start and termination timestamps; proxy logs showing it exited while the app still had requests.',
      prevent:
        'Use native sidecar containers (init containers with `restartPolicy: Always` on recent Kubernetes) or mesh settings that hold the app until the proxy is ready, and drain the proxy after the app.',
      fix: 'Enable the hold-until-proxy-ready setting, align preStop hooks so the app drains first, then roll the fleet.',
    },
    {
      name: 'Lost trace context across async hops',
      plain:
        'Trace ids travel in HTTP headers, but nobody copies them into message headers. Every queue or topic hop starts a new trace, so incidents that cross async boundaries cannot be followed end to end.',
      symptom: 'Traces stop at the producer; on-call has to guess which consumer handled a given order.',
      detect: 'Share of consumer spans with a parent; sample an order id through every service and check one trace covers it.',
      prevent:
        'Propagate W3C `traceparent` in message headers (OpenTelemetry instrumentation for Kafka, SQS, RabbitMQ) and log the trace id with business ids.',
      fix: 'Add propagation in the shared messaging library and backfill correlation by business id in logs.',
    },
    {
      name: 'Flat network allows lateral movement',
      plain:
        'Every service can call every other service. One compromised or buggy service can read customer data or trigger payments it never needed to touch.',
      symptom: 'Security review finds services calling endpoints far outside their role; an incident spreads from a low-risk service to a sensitive one.',
      detect: 'Service-to-service call graph from mesh or network logs compared with an approved allow-list.',
      prevent:
        'Mutual TLS with service identities, deny-by-default authorization policies per service, and network policies generated from observed and approved paths.',
      fix: 'Block unexpected paths, rotate credentials of the compromised service, and roll out allow-lists service by service.',
    },
  ],
  matrix: {
    caption: 'Service-architecture strategies compared. Figures are typical approximations or lab results.',
    rows: [
      {
        strategy: 'Monolith',
        latency: 'In-process calls (ns–µs)',
        consistency: 'ACID across features',
        complexity: 'Low',
        cost: 'Lowest ops cost',
        bestFor: 'Small teams, new products',
      },
      {
        strategy: 'Modular monolith',
        latency: 'In-process',
        consistency: 'ACID, boundaries in code',
        complexity: 'Low–medium',
        cost: 'Tooling for boundaries',
        bestFor: 'Growing teams, pre-extraction',
      },
      {
        strategy: 'Microservices',
        latency: '+ ~1 ms per hop (typical, in-zone)',
        consistency: 'Eventual across services',
        complexity: 'High',
        cost: 'Platform + observability',
        bestFor: 'Many teams, divergent needs',
      },
      {
        strategy: 'Strangler fig',
        latency: '+ facade hop',
        consistency: 'Sync old and new data',
        complexity: 'Medium',
        cost: 'Two systems for a while',
        bestFor: 'Incremental migration',
      },
      {
        strategy: 'Database per service',
        latency: 'Joins become calls',
        consistency: 'Eventual between owners',
        complexity: 'Medium',
        cost: 'More databases',
        bestFor: 'Independent deploys',
      },
      {
        strategy: 'Shared database',
        latency: 'Fast joins',
        consistency: 'ACID',
        complexity: 'Low now, high later',
        cost: 'Coordination between teams',
        bestFor: 'Short migration phases',
      },
      {
        strategy: 'Saga',
        latency: 'Multiple steps, async',
        consistency: 'Eventual + compensations',
        complexity: 'High',
        cost: 'State store, idempotency',
        bestFor: 'Cross-service business flows',
      },
      {
        strategy: 'Sync REST/gRPC',
        latency: 'Sum of chain; tail multiplies',
        consistency: 'Immediate answer',
        complexity: 'Low',
        cost: 'Coupled availability',
        bestFor: 'User-facing reads, decisions',
      },
      {
        strategy: 'Async events',
        latency: 'ms to seconds lag',
        consistency: 'Eventual, at-least-once',
        complexity: 'Medium',
        cost: 'Broker, schemas',
        bestFor: 'Side effects, read models',
      },
      {
        strategy: 'Work queue',
        latency: 'Backlog-dependent',
        consistency: 'At-least-once, one worker',
        complexity: 'Low–medium',
        cost: 'Queue + DLQ',
        bestFor: 'Jobs, slow partners',
      },
      {
        strategy: 'Bulkhead',
        latency: 'Unchanged for healthy paths',
        consistency: 'n/a',
        complexity: 'Low',
        cost: 'Idle capacity',
        bestFor: 'Slow or noisy dependencies',
      },
      {
        strategy: 'Circuit breaker',
        latency: 'Fast fail when open',
        consistency: 'Fallback may be stale',
        complexity: 'Low–medium',
        cost: 'Tuning',
        bestFor: 'Critical sync dependencies',
      },
      {
        strategy: 'Service mesh',
        latency: '+ proxy hop each side',
        consistency: 'n/a',
        complexity: 'High',
        cost: 'CPU/memory per pod, ops',
        bestFor: 'Large polyglot fleets',
      },
      {
        strategy: 'Cells',
        latency: '+ thin router lookup',
        consistency: 'Per cell',
        complexity: 'High',
        cost: 'Multiple full stacks',
        bestFor: 'Multi-tenant, strict availability',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Splitting one database into one per service turns a local transaction into a distributed one. Most designs choose availability and eventual consistency between services (events, sagas), and keep strong consistency inside each service’s own store.',
      'A synchronous call during a network partition is a CP-style choice: the caller fails the request rather than act without the callee. An async event is AP-style: the caller succeeds and the other service catches up later.',
      'PACELC, else branch: even with no partition, a sync composition gives fresher data at higher latency, while a CQRS read model answers fast but may be seconds stale.',
      'Pick per interaction: payment authorisation usually needs the synchronous, consistent answer; sending the receipt email does not.',
    ],
  },
  tools: [
    {
      name: 'gRPC + Protobuf',
      type: 'Protocol',
      pickWhen: 'Internal, typed, high-volume calls with deadlines and streaming across languages.',
      avoidWhen: 'Public browser-facing APIs without a gateway, or teams that need human-readable payloads.',
    },
    {
      name: 'Apache Kafka',
      type: 'Open source',
      pickWhen: 'Durable, replayable event streams with many consumer groups and per-partition ordering.',
      avoidWhen: 'Simple job queues with per-message retries and delays; SQS or RabbitMQ fit better.',
    },
    {
      name: 'Amazon SQS / SNS',
      type: 'Managed cloud',
      pickWhen: 'Managed work queues with dead-letter queues (SQS) and fan-out topics (SNS) on AWS.',
      avoidWhen: 'You need long retention and replay of history.',
    },
    {
      name: 'Istio / Linkerd',
      type: 'Open source',
      pickWhen: 'Mesh-wide mTLS, traffic policy and telemetry for many services; Linkerd for simplicity, Istio for richer traffic control.',
      avoidWhen: 'A small fleet where the control plane costs more than it saves.',
    },
    {
      name: 'Resilience4j / Polly',
      type: 'Library',
      pickWhen: 'In-process circuit breakers, bulkheads, retries and rate limiters for JVM (Resilience4j) or .NET (Polly).',
      avoidWhen: 'A mesh already applies the same retries; pick one layer to avoid multiplying them.',
    },
    {
      name: 'Pact',
      type: 'Open source',
      pickWhen: 'Consumer-driven contract tests for HTTP and message APIs between teams.',
      avoidWhen: 'One team owns both sides and integration tests already cover them.',
    },
    {
      name: 'Temporal / AWS Step Functions',
      type: 'Open source',
      pickWhen: 'Orchestrated sagas and long-running workflows with durable state and retries (Step Functions is the managed AWS option).',
      avoidWhen: 'Two-step flows that a simple outbox and consumer handle fine.',
    },
    {
      name: 'OpenTelemetry',
      type: 'Open source',
      pickWhen: 'Vendor-neutral traces, metrics and context propagation across HTTP, gRPC and messaging.',
      avoidWhen: 'Never skip tracing in a multi-service system; the choice is only which backend.',
    },
  ],
  companies: [
    {
      company: 'Shopify',
      what: 'Shopify chose to evolve one of the largest Ruby on Rails codebases into a **modular monolith**: all code stays in one codebase, but boundaries between components are defined and respected. It released Packwerk, a Ruby gem that enforces those package boundaries in Rails apps.',
      source: {
        title: 'Deconstructing the Monolith (Shopify Engineering, 2019)',
        url: 'https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity',
      },
    },
    {
      company: 'Monzo',
      what: 'Monzo reported over **1,500 services** with more than 9,300 unique service-to-service connections, and built network isolation so that services may only call explicitly approved services, as a step towards a zero-trust platform.',
      source: {
        title: 'We built network isolation for 1,500 services (Monzo, 2019)',
        url: 'https://monzo.com/blog/we-built-network-isolation-for-1-500-services',
      },
    },
    {
      company: 'AWS',
      what: 'AWS’s Well-Architected guidance describes **cell-based architecture** as coming from the bulkhead idea: a workload is split into isolated cells, each a full copy serving a subset of requests, so a failure is contained to one cell.',
      source: {
        title: 'Reducing the Scope of Impact with Cell-Based Architecture (AWS)',
        url: 'https://docs.aws.amazon.com/wellarchitected/latest/reducing-scope-of-impact-with-cell-based-architecture/what-is-a-cell-based-architecture.html',
      },
    },
  ],
  lab: {
    title: 'Call chains, fan-out tails, retry storms, circuit breakers, sync vs async and sagas',
    goal: 'Put numbers on the forces behind service design: how availability and tail latency compound across calls, how retries multiply, what a circuit breaker saves, why async messaging protects the producer, and what a saga’s compensation step prevents. This is a simplified seeded simulation, not a benchmark of real systems.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under a second of CPU.'],
    file: {
      name: 'service_lab.py',
      code: `# Service architecture lab: call chains, fan-out tails, retry storms, circuit breakers,
# sync vs async coupling and sagas. A simplified, seeded simulation, not a benchmark.
import random

print("1) Availability of a synchronous call chain (each service 99.9%)")
print("services in chain  availability  downtime min/month")
for n in (1, 3, 5, 10, 20):
    a = 0.999 ** n
    print("%17d  %11.3f%%  %18.0f" % (n, a * 100, (1 - a) * 30 * 24 * 60))
print("   fan-out: each backend answers slower than its p99 on 1% of calls")
print("backends called  requests that wait for a slow one")
for n in (1, 10, 50, 100):
    print("%15d  %32.1f%%" % (n, (1 - 0.99 ** n) * 100))

print()
print("2) Retry storms: every layer tries up to 3 times, the bottom service is down")
print("layers  calls reaching the bottom per user request")
for d in (1, 2, 3, 4):
    print("%6d  %42d" % (d, 3 ** d))
print("   with a retry budget (retries <= 10% of requests per layer)")
for d in (1, 2, 3, 4):
    print("%6d  %42.2f" % (d, 1.1 ** d))

print()
print("3) Dependency down for 60 s, 200 calls/s, 1 s timeout")
RATE, DOWN, TIMEOUT = 200, 60, 1.0


def breaker(enabled, trip=20, probe_every=5.0):
    held, fast, fails, open_at = 0.0, 0, 0, None
    for i in range(RATE * DOWN):
        t = i / RATE
        if enabled and open_at is not None:
            if t - open_at >= probe_every:
                held += TIMEOUT
                open_at = t
            else:
                fast += 1
            continue
        held += TIMEOUT
        fails += 1
        if enabled and fails >= trip:
            open_at = t
    return held, fast


print("policy               thread-seconds held  failed fast")
for name, on in (("no circuit breaker", False), ("breaker, trip at 20", True)):
    held, fast = breaker(on)
    print("%-20s %20.0f  %11d" % (name, held, fast))
print("   threads busy on average: %d without breaker" % (RATE * TIMEOUT))

print()
print("4) Email service down for 120 s; 50 orders/s; email consumer drains 100/s")
ORD, OUT, DRAIN = 50, 120, 100
print("sync call  : failed orders %d, email backlog 0" % (ORD * OUT))
backlog, t, peak = 0, 0, 0
while True:
    backlog += ORD
    if t >= OUT:
        backlog = max(0, backlog - DRAIN)
    peak = max(peak, backlog)
    t += 1
    if t > OUT and backlog == 0:
        break
print("async event: failed orders 0, backlog peak %d, cleared at t=%d s" % (peak, t))

print()
print("5) 10,000 orders: reserve stock -> charge payment -> ship; payment fails 8%")
rnd = random.Random(4)


def run(compensate):
    stock, stuck, undo = 20000, 0, 0
    for _ in range(10000):
        stock -= 1
        if rnd.random() < 0.08:
            if compensate:
                stock += 1
                undo += 1
            else:
                stuck += 1
    return stock, stuck, undo


for name, comp in (("no compensation", False), ("saga + compensate", True)):
    rnd.seed(4)
    stock, stuck, undo = run(comp)
    print("%-18s stock left %5d  stuck orders %4d  undo steps %4d" % (name, stock, stuck, undo))
print("done")
`,
    },
    run: 'python3 service_lab.py',
    expect: [
      '               10       99.004%                 430',
      '            100                              63.4%',
      '     3                                          27',
      '     3                                        1.33',
      'no circuit breaker                  12000            0',
      'breaker, trip at 20                    31        11969',
      'sync call  : failed orders 6000',
      'async event: failed orders 0, backlog peak 6000, cleared at t=240 s',
      'no compensation    stock left 10000  stuck orders  784',
      'saga + compensate  stock left 10784  stuck orders    0  undo steps  784',
      'done',
    ],
    sample: `services in chain  availability  downtime min/month
                1       99.900%                  43
                5       99.501%                 216
               10       99.004%                 430
               20       98.019%                 856
backends called  requests that wait for a slow one
             10                               9.6%
            100                              63.4%
layers  calls reaching the bottom per user request
     3                                          27
     4                                          81
   with a retry budget (retries <= 10% of requests per layer)
     3                                        1.33
policy               thread-seconds held  failed fast
no circuit breaker                  12000            0
breaker, trip at 20                    31        11969
sync call  : failed orders 6000, email backlog 0
async event: failed orders 0, backlog peak 6000, cleared at t=240 s
no compensation    stock left 10000  stuck orders  784  undo steps    0
saga + compensate  stock left 10784  stuck orders    0  undo steps  784`,
    observe: [
      'Ten services at 99.9% each give about 99.0% for the chain: roughly 430 minutes of downtime a month instead of 43. Every synchronous hop on the critical path spends availability.',
      'With 100 backends per request, 63% of requests wait for at least one backend’s slowest 1%. Fan-out turns rare tail latency into the common case.',
      'Three layers of "try 3 times" send 27 calls to a dead service for each user request. A 10% retry budget keeps the multiplier near 1.33.',
      'Without a breaker, a dead dependency keeps about 200 threads busy just waiting on timeouts; with a breaker the waste drops from 12,000 to 31 thread-seconds.',
      'The synchronous design fails 6,000 orders during a 2-minute email outage; the async design fails none and catches up two minutes after the outage ends.',
    ],
    tryNext: [
      'In section 1, change 0.999 to 0.9999 and see how long a chain can be while staying above 99.9%.',
      'In section 3, set `probe_every` to 0.5 and compare held thread-seconds; why do half-open probes need limits?',
      'In section 4, set `DRAIN` to 60 and see how long the backlog takes to clear; what does that mean for consumer sizing?',
      'Add a step to section 5 where compensation itself fails 1% of the time and count orders that need manual repair.',
    ],
  },
  math: {
    question:
      'A checkout API must reach 99.9% availability and calls 5 critical services synchronously, each through 3 layers of clients. Check the availability budget and the load on a failed bottom service at 2,000 req/s.',
    assumptions: [
      'Failures of the 5 services are independent (an optimistic assumption; shared infrastructure correlates them).',
      'Each client layer makes up to 3 attempts, or follows a 10% retry budget.',
      'A 30-day month.',
    ],
    steps: [
      { say: 'Availability each critical service needs: 0.999^(1/5)', expr: '0.999 ** (1 / 5)', value: 0.9998, unit: 'fraction (99.98%)' },
      { say: 'Allowed downtime per service per month', expr: '(1 - s1) * 30 * 24 * 60', value: 8.64, unit: 'minutes' },
      { say: 'Chance a 20-way fan-out hits a slow backend (1% each)', expr: '1 - 0.99 ** 20', value: 0.182, unit: 'fraction of requests' },
      { say: 'Retry multiplier with 3 layers × 3 attempts', expr: '3 ** 3', value: 27, unit: '×' },
      { say: 'Load on the failed bottom service: 2,000 × 27', expr: '2000 * s4', value: 54000, unit: 'req/s' },
      { say: 'With a 10% retry budget per layer: 2,000 × 1.1^3', expr: '2000 * 1.1 ** 3', value: 2662, unit: 'req/s' },
    ],
    answer:
      'Each critical dependency needs about **99.98%** (under 9 minutes of downtime a month) for the chain to reach 99.9%, which is why critical paths should be short and non-critical calls moved to async or given fallbacks. Unbudgeted retries turn 2,000 req/s into **54,000 req/s** on a struggling service; a retry budget keeps it near 2,700.',
    sanity:
      'If 99.98% per service is unrealistic, shorten the chain: cache or precompute reads, make side effects async, and degrade gracefully when an optional dependency is down. Independence is optimistic, so real availability is usually lower than this estimate.',
  },
  practice: [
    {
      q: 'A 6-engineer start-up is building its first product and the domain is still changing weekly. Which architecture?',
      options: ['Microservices from day one', 'A modular monolith', 'Cell-based architecture', 'A service mesh with 20 services'],
      answer: 1,
      why: 'One deployable keeps change cheap while boundaries are unclear; enforced modules make later extraction easier.',
    },
    {
      q: 'After an order is placed, the system must send an email, update analytics and award loyalty points. The user should not wait. How should order talk to these?',
      options: [
        'Three synchronous REST calls in sequence',
        'A shared database table they all poll',
        'Publish an OrderPlaced event they each consume',
        'A distributed two-phase commit',
      ],
      answer: 2,
      why: 'These are side effects; publishing one event decouples the order path from their availability, as the lab’s email outage shows.',
    },
    {
      q: 'Calls to a flaky partner API make your service’s 200 threads hang, and unrelated endpoints start failing. Which pair of patterns fixes the spread?',
      options: ['Shared database and saga', 'Strangler fig and CQRS', 'Bigger thread pool and longer timeout', 'Timeout plus bulkhead, with a circuit breaker'],
      answer: 3,
      why: 'The timeout bounds each wait, the bulkhead keeps the partner from taking every thread, and the breaker stops calling it while it is down.',
    },
    {
      q: 'Booking a trip reserves a hotel, a flight and a car in three services. If the car fails, the others must be undone. What do you use?',
      options: ['A saga with compensating actions', 'One shared database transaction', 'Retry the car forever', 'Sticky sessions'],
      answer: 0,
      why: 'Each service commits locally; the saga runs compensations (cancel hotel, cancel flight) when a later step fails.',
    },
    {
      q: 'You must replace a 10-year-old monolith without a risky cut-over weekend. Approach?',
      options: [
        'Big-bang rewrite',
        'Strangler fig behind a routing facade, one capability at a time',
        'Add a service mesh first',
        'Split the database first, code later',
      ],
      answer: 1,
      why: 'The strangler fig moves traffic slice by slice, each step reversible, while the legacy system keeps serving the rest.',
    },
  ],
  rapidFire: [
    {
      q: 'Monolith or microservices?',
      a: 'Start with a (modular) monolith; split out services when team independence, scaling or isolation needs clearly outweigh the cost of distribution.',
    },
    { q: 'Why database per service?', a: 'So each team can change its schema and deploy alone; others use its API or events, never its tables.' },
    {
      q: 'Sync or async between services?',
      a: 'Sync when the caller needs the answer to continue; async for side effects and propagation, so the caller does not depend on the callee being up.',
    },
    {
      q: 'What is a saga?',
      a: 'A cross-service workflow of local transactions with compensating actions, coordinated by an orchestrator or by events (choreography).',
    },
    {
      q: 'What does a service mesh do?',
      a: 'Sidecar or node proxies handle mTLS, retries, timeouts, traffic shifting and telemetry for every call, configured by a control plane, at the cost of extra hops and operational complexity.',
    },
  ],
  scenarios: [
    {
      prompt: 'The order service calls inventory, payment, email and analytics synchronously. Email outages fail checkouts. Redesign the interactions.',
      level: 'SDE-2',
      clarify: [
        'Which calls must finish before the user sees "order placed"?',
        'Delivery requirements for email: within seconds, minutes? Can it be retried?',
        'Current traffic and the length of typical email outages?',
      ],
      estimate: [
        'At 50 orders/s, a 2-minute email outage fails ~6,000 checkouts today (lab section 4).',
        'Async backlog at peak is the same 6,000 messages, a few MB, which any broker holds easily.',
        'Five services at 99.9% in a sync chain is ~99.5%; removing two optional calls lifts it to ~99.7% (illustrative).',
      ],
      design: [
        'Keep inventory reservation and payment authorisation synchronous, with deadlines and circuit breakers.',
        'Write the order and an `OrderPlaced` outbox row in one local transaction; a relay publishes it.',
        'Email and analytics consume `OrderPlaced` independently with retries, DLQs and idempotency by order id.',
        'Show "confirmation email on its way" rather than waiting for the send.',
      ],
      failures: [
        'Broker unavailable: the outbox keeps events until the relay can publish.',
        'Duplicate events: consumers de-duplicate by event id.',
        'Email permanently failing: DLQ plus an alert and a replay tool.',
      ],
      tradeoffs: [
        'Users get the email seconds or minutes later in exchange for checkouts that do not depend on email.',
        'More moving parts: an outbox relay and consumers to monitor.',
      ],
      diagram: {
        title: 'Critical path sync, side effects async',
        alt: 'Order calls inventory and payment synchronously, then commits the order and an outbox row. A relay publishes OrderPlaced; email and analytics consume it independently.',
        art: `
 [order] --sync--> [inventory]  reserve
    |    --sync--> [payment]    authorise
    | commit order + outbox row (one tx)
    v
 [relay] --OrderPlaced--> [bus] --> [email]  retry, DLQ
                                --> [analytics]
`,
      },
      signal: 'Separates the critical path from side effects, uses the outbox to avoid dual writes, and plans for duplicates and poison messages.',
    },
    {
      prompt:
        'Your company has 40 engineers on one Rails monolith; deploys queue for hours and a bug in reporting took checkout down last month. Plan the next two years of architecture.',
      level: 'SDE-3',
      clarify: [
        'What hurts most: release contention, failure isolation, scaling cost, or onboarding?',
        'Which domains change most often and which are most critical (checkout, payments)?',
        'Team structure today and planned growth?',
        'Platform maturity: CI/CD, observability, on-call?',
      ],
      estimate: [
        '40 engineers in ~6 teams; aim for each team to deploy independently daily.',
        'If checkout calls 5 services synchronously, each needs ~99.98% for 99.9% overall (math section), so keep its sync chain short.',
        'Expect 2–3 extracted services in year one, not 30.',
      ],
      design: [
        'Year 1: make it a **modular monolith** with enforced component boundaries and per-component tables; move reporting to a read replica or CQRS read model so it cannot hurt checkout.',
        'Build the platform before splitting: tracing with context propagation, per-service pipelines, service templates with timeouts, breakers and bulkheads.',
        'Extract by **strangler fig** behind a routing layer, starting with the components with the most independent change or the strongest isolation need (for example payments).',
        'Database per service for extracted parts; events via outbox; sagas for order to payment to fulfilment.',
        'Year 2: consider a mesh only once there are many services in several languages; consider cells only if blast radius per tenant becomes the main risk.',
      ],
      failures: [
        'Distributed monolith risk: services that must deploy together mean the boundary is wrong; merge or redraw.',
        'Data sync bugs during extraction: dual-run and compare before switching reads.',
        'Retry storms across new hops: retry budgets and deadline propagation from day one.',
      ],
      tradeoffs: [
        'Slower to "look like microservices", but each step pays off on its own and is reversible.',
        'Platform investment delays feature work early in exchange for safer extraction later.',
        'Some cross-component queries become eventual.',
      ],
      signal:
        'Diagnoses the real pain first, isolates the failure cause cheaply before any split, sequences platform before services, and keeps every step reversible.',
    },
  ],
  sources: [
    { title: 'Martin Fowler & James Lewis: Microservices', url: 'https://martinfowler.com/articles/microservices.html' },
    { title: 'Martin Fowler: MonolithFirst', url: 'https://martinfowler.com/bliki/MonolithFirst.html' },
    { title: 'Martin Fowler: StranglerFigApplication', url: 'https://martinfowler.com/bliki/StranglerFigApplication.html' },
    { title: 'microservices.io: Database per service', url: 'https://microservices.io/patterns/data/database-per-service.html' },
    { title: 'microservices.io: Saga', url: 'https://microservices.io/patterns/data/saga.html' },
    { title: 'microservices.io: API composition', url: 'https://microservices.io/patterns/data/api-composition.html' },
    { title: 'Azure Architecture Center: Bulkhead pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead' },
    { title: 'Azure Architecture Center: Circuit Breaker pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker' },
    { title: 'Resilience4j: CircuitBreaker (states, sliding windows)', url: 'https://resilience4j.readme.io/docs/circuitbreaker' },
    { title: 'gRPC: Deadlines (no deadline by default)', url: 'https://grpc.io/docs/guides/deadlines/' },
    { title: 'Istio: Architecture (Envoy sidecars, control plane)', url: 'https://istio.io/latest/docs/ops/deployment/architecture/' },
    { title: 'Linkerd: Architecture (linkerd2-proxy)', url: 'https://linkerd.io/2-edge/reference/architecture/' },
    { title: 'Envoy: What is Envoy (out-of-process architecture)', url: 'https://www.envoyproxy.io/docs/envoy/latest/intro/what_is_envoy' },
    { title: 'Shopify Packwerk (GitHub)', url: 'https://github.com/Shopify/packwerk' },
    { title: 'Dean & Barroso: The Tail at Scale (Google Research)', url: 'https://research.google/pubs/the-tail-at-scale/' },
  ],
};

export default c;
