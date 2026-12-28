import { INCIDENTS_C } from './extra-c';
import { INCIDENTS_D } from './extra-d';
import type { IncidentCase } from '../types';

const BASE: IncidentCase[] = [
  /* ------------------------------------------------------------------ */
  {
    id: 'inc-cache-stampede',
    title: 'The cache restart that took down the database',
    severity: 'SEV1',
    alert: '🔴 PAGE: catalog-api 5xx rate 68% (threshold 1%) · catalog-db CPU 100% · p99 > 2s',
    context:
      'The product catalog serves ~12,000 req/s at peak, 95% reads, with a 90% Redis hit ratio. A platform engineer applied a routine Redis minor-version upgrade during the evening peak; the single Redis node restarted with an empty keyspace. The SQL primary can do ~4,000 load units/s.',
    workload: { qps: 12000, readRatio: 0.95, cacheHit: 0.9 },
    patterns: ['caching', 'circuit-breaker', 'read-replicas'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Catalog API', count: 8, x: 380, y: 120 },
        { id: 'cache', kind: 'cache', label: 'Redis (1 node)', x: 570, y: 40 },
        { id: 'db', kind: 'db', label: 'Catalog DB', x: 570, y: 200 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'cache' },
        { from: 'app', to: 'db' },
      ],
    },
    inject: { down: [{ node: 'cache', count: 1 }] },
    timeline: [
      { t: '19:58', event: 'Redis upgrade started from the change calendar (marked low-risk).' },
      { t: '20:01', event: 'Redis restarts; keyspace empty. Hit ratio drops from 90% to ~0%.' },
      { t: '20:01', event: 'DB connections jump from 180 to 2,000 (pool max). DB CPU 100%.' },
      { t: '20:02', event: 'App threads block on DB calls; LB health checks start failing on app pods.' },
      { t: '20:04', event: 'You are paged. Redis is back up and healthy — but nothing recovers.' },
    ],
    signals: [
      { label: 'API 5xx rate', value: '68%', tone: 'bad' },
      { label: 'Redis hit ratio', value: '2% (normally 90%)', tone: 'bad' },
      { label: 'Redis health', value: 'UP, 0.3 GB used (normally 9 GB)', tone: 'warn' },
      { label: 'DB CPU / connections', value: '100% / 2000 of 2000', tone: 'bad' },
      { label: 'App pod CPU', value: '14%', tone: 'neutral' },
      { label: 'Deploys in last hour', value: 'none (infra change only)', tone: 'neutral' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Redis is up, app CPU is low, the DB is pinned. What is the most likely shape of this incident?',
        options: [
          'A bad app deploy: new catalog code runs heavier DB queries, so roll back the catalog service',
          'A cache stampede: a cold cache sends every read to the DB, which is now overloaded',
          'A network partition between the app and Redis, so every lookup falls through to the DB',
          'A slow query from a recent schema change is holding DB connections and pinning CPU',
        ],
        answer: 1,
        explain:
          'The tell is **Redis is healthy but nearly empty** while the DB is saturated: every request is a miss. Low app CPU says the app is waiting, not working. There was no deploy, so rolling back is a reflex, not a diagnosis. A partition would show Redis errors/timeouts, not a low hit ratio.',
      },
      {
        title: 'Root cause',
        question: 'Why does the system not recover on its own even though Redis came back within seconds?',
        options: [
          'Redis is still replaying its AOF file, so it rejects writes and keys cannot be stored yet',
          'The catalog queries lack the right indexes, so every miss costs the DB far more than it should',
          'Refilling the cache needs DB reads, but the saturated DB times out most misses, so keys never get written back',
          'Pods that failed LB health checks are still out of rotation, so the few left stay overloaded',
        ],
        answer: 2,
        explain:
          'Cache-aside only warms on a **successful** miss. With the DB at 3× its capacity, most misses time out, so keys never get written back and the hit ratio stays near zero. This is a metastable failure: the trigger is gone, but the overload sustains itself. Indexes would not fix a 3× load problem.',
      },
      {
        title: 'Mitigate now',
        question: 'What is the fastest safe way to break the loop?',
        options: [
          'Restart the DB to drop the 2,000 stuck connections, so the cache can refill from a fresh pool',
          'Scale the app tier from 8 to 24 pods right away so requests stop failing the LB health checks',
          'Shed load (degraded static catalog or reject a share at the LB), pre-warm hot keys, then reopen',
          'Flush and restart Redis again so it comes back in a clean, consistent state and refills',
        ],
        answer: 2,
        explain:
          'You need the DB **below** capacity long enough for the cache to fill. Shedding load (and pre-warming the hottest keys) does that. Restarting the DB drops in-flight work and comes back to the same stampede. More app pods means more concurrent DB queries — it makes the overload worse.',
      },
      {
        title: 'Prevent',
        question: 'Which follow-up most directly prevents a repeat?',
        options: [
          'Freeze infrastructure changes during peak hours and require senior sign-off for cache upgrades',
          'Replicate the cache (rolling upgrades, no single node) and coalesce misses to one DB query per key',
          'Double the DB instance size so it can absorb a full cache miss at peak without ever saturating again',
          'Lower the cache TTL so keys refresh often and a restart never leaves a large cold keyspace',
        ],
        answer: 1,
        explain:
          'The design flaw is that the DB was sized for 10% of reads and the cache was a single node. A replicated cache removes the trigger; **coalescing** removes the amplification. Change freezes treat the symptom; a bigger DB still cannot take 3× load; shorter TTLs make stampedes more likely.',
      },
    ],
    lesson:
      'Once a cache absorbs most reads, it is no longer an optimisation — it is **load-bearing**, and the DB behind it is sized for misses only. Treat the cache tier like a database: redundant, upgraded with rolling restarts, warmed before cut-over, and protected by request coalescing so a cold start cannot turn into a self-sustaining overload. The change was reasonable; the system made a routine restart unsafe.',
    realWorld:
      'Facebook, Sept 2010: an automated system for fixing invalid cache/config values caused every client to query the database cluster at once; the feedback loop only stopped when they took the site down to let the databases recover.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-retry-storm',
    title: 'One slow payment pod, a whole checkout outage',
    severity: 'SEV1',
    alert: '🔴 PAGE: checkout success rate 3% (SLO 99.5%) · payments-svc p99 9.8s',
    context:
      'Checkout (3,000 req/s, 70% reads) calls the Payments service through a shared HTTP client that retries failed calls 3× with no backoff and no circuit breaker. Payments runs 3 pods; one pod\'s node started hanging on a degraded disk. The client has a hard-coded endpoint list (no health checking).',
    workload: { qps: 3000, readRatio: 0.7 },
    patterns: ['circuit-breaker', 'service-discovery', 'idempotency'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Checkout', count: 6, x: 380, y: 120 },
        { id: 'retry', kind: 'naive-retry', label: 'HTTP client (retry ×3)', x: 570, y: 40 },
        { id: 'pay', kind: 'service', label: 'Payments', count: 3, x: 760, y: 40 },
        { id: 'db', kind: 'db', label: 'Orders DB', x: 570, y: 220 },
        { id: 'replica', kind: 'replica', x: 760, y: 220 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'retry' },
        { from: 'retry', to: 'pay' },
        { from: 'app', to: 'db' },
        { from: 'app', to: 'replica' },
        { from: 'db', to: 'replica' },
      ],
    },
    inject: { down: [{ node: 'pay', count: 1 }] },
    timeline: [
      { t: '14:10', event: 'payments-2 host disk latency spikes to 4s; the process stays up but hangs.' },
      { t: '14:11', event: 'One third of payment calls time out after 3s. Clients retry each ×3 immediately.' },
      { t: '14:12', event: 'Healthy payments pods see ~3× normal traffic; their p99 climbs past 5s.' },
      { t: '14:13', event: 'Checkout pods exhaust their thread pools waiting on Payments; even cart reads start failing.' },
      { t: '14:14', event: 'You are paged.' },
    ],
    signals: [
      { label: 'Checkout success', value: '3%', tone: 'bad' },
      { label: 'Payments RPS', value: '8,900 (normally 3,000)', tone: 'bad' },
      { label: 'payments-2', value: 'UP (TCP accepts), 100% timeouts', tone: 'bad' },
      { label: 'payments-1/3 CPU', value: '98%', tone: 'warn' },
      { label: 'Checkout threads busy', value: '200 / 200', tone: 'bad' },
      { label: 'Orders DB', value: 'healthy, 40% CPU', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Payments traffic is ~3× normal, but user traffic is flat. What explains the extra load?',
        options: [
          'A bot attack on the checkout endpoint is sending payment calls that never reach the user API',
          'Retries: every timed-out call is re-sent up to 3 times, which piles load on the healthy pods',
          'A marketing campaign started, and checkout conversions spiked while browsing stayed normal',
          'The LB is duplicating requests to Payments after the pod failure changed its target list',
        ],
        answer: 1,
        explain:
          'Flat user traffic + tripled downstream traffic = **amplification inside your system**. Immediate retries without backoff or a budget multiply load exactly when the dependency is weakest. Bots and campaigns would show at the edge too.',
      },
      {
        title: 'Root cause',
        question: 'A single hung pod is 1/3 of capacity. Why did it become a near-total outage?',
        options: [
          'Payments was under-provisioned overall; losing any one pod would push the rest past capacity',
          'The disk failure spread to the other Payments hosts through the shared storage volume',
          'Traffic kept going to the hung pod, retries overloaded the healthy ones, and with no breaker checkout threads blocked',
          'The orders DB ran out of connections because checkout holds one open while it waits on Payments',
        ],
        answer: 2,
        explain:
          'Three missing guards compounded: (1) the hung pod stayed in rotation, (2) retries amplified load ×3, (3) without a **breaker or tight timeout**, checkout threads waited and starved unrelated requests. The DB is healthy; the failure is pure coupling.',
      },
      {
        title: 'Mitigate now',
        question: 'What do you do first?',
        options: [
          'Pull payments-2 from the endpoint list and turn off client retries with a flag',
          'Scale Payments to 12 pods so the healthy capacity can absorb the retry traffic',
          'Restart all checkout pods to clear the blocked threads and start with empty pools',
          'Fail over the orders DB to its replica in case it is the cause of the slow checkouts',
        ],
        answer: 0,
        explain:
          'Cut the **cause** (the hung instance) and the **amplifier** (retries). Scaling Payments may help eventually but new pods take minutes and retries will saturate them too. Restarting checkout just refills thread pools with the same blocked calls.',
      },
      {
        title: 'Prevent',
        question: 'Which change set best prevents this class of incident?',
        options: [
          'Raise the client timeout to 30s so slow calls finish instead of being retried',
          'Remove client retries entirely so a sick dependency never gets extra load',
          'Health-checked discovery, a circuit breaker with a fallback, retries with backoff, jitter and a budget, and idempotency keys',
          'Move Payments onto bigger machines with more threads so one slow pod hurts less',
        ],
        answer: 2,
        explain:
          'Retries are fine when **bounded and safe**: backoff + jitter + budget, behind a breaker, against instances that are health-checked, with idempotency keys so a retried charge is not a double charge. Longer timeouts hold threads even longer; removing retries hurts the 99% case of transient errors.',
      },
    ],
    lesson:
      'A partially failed dependency is more dangerous than a dead one: it accepts connections and holds your threads. Resilience is a stack — health-checked routing, timeouts, retry budgets with backoff, circuit breakers with fallbacks — and missing any layer lets one bad host take the whole flow down. The engineer who wrote the retry helper was optimising for transient blips; the system lacked a budget to make that safe under sustained failure.',
    realWorld:
      'AWS us-east-1, Dec 7 2021: an automated scaling action triggered a surge of connection retries from clients on AWS\'s internal network, congesting the devices between networks and impairing many services for hours.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-primary-down-no-failover',
    title: 'Primary database lost at 3 a.m., no automatic failover',
    severity: 'SEV1',
    alert: '🔴 PAGE: orders-api write errors 100% · "could not connect to server: orders-db-primary"',
    context:
      'An order service (2,000 req/s, 80% reads) runs on a single SQL primary with two async read replicas. Failover is a runbook: an on-call human promotes a replica and updates the app config. The primary\'s host just failed a hardware check and was terminated by the cloud provider.',
    workload: { qps: 2000, readRatio: 0.8 },
    patterns: ['leader-election', 'read-replicas'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Customers', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Orders API', count: 4, x: 380, y: 120 },
        { id: 'db', kind: 'db', label: 'Primary', x: 570, y: 60 },
        { id: 'replica', kind: 'replica', label: 'Async replicas', count: 2, x: 760, y: 200 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'db' },
        { from: 'app', to: 'replica' },
        { from: 'db', to: 'replica' },
      ],
    },
    inject: { down: [{ node: 'db', count: 1 }] },
    timeline: [
      { t: '03:02', event: 'Cloud provider retires the primary\'s host after a hardware fault.' },
      { t: '03:02', event: 'All writes fail; reads routed to the primary (1/3 of reads) time out.' },
      { t: '03:07', event: 'You are paged (alert needed 5 minutes of errors to fire).' },
      { t: '03:15', event: 'You find the runbook; it references a replica that was decommissioned last month.' },
    ],
    signals: [
      { label: 'Write success', value: '0%', tone: 'bad' },
      { label: 'Read success', value: '67%', tone: 'warn' },
      { label: 'Primary', value: 'UNREACHABLE (host terminated)', tone: 'bad' },
      { label: 'replica-1 lag at failure', value: '0.4 s', tone: 'ok' },
      { label: 'replica-2 lag at failure', value: '38 s', tone: 'warn' },
      { label: 'App pods', value: 'healthy', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Why are some reads failing even though both replicas are healthy?',
        options: [
          'Replicas refuse reads while the primary is down, to avoid serving rows that might be rolled back later',
          'The app spreads reads across all SQL nodes, including the dead primary, with no health checks',
          'The internal LB in front of the replicas is dropping connections during the failover',
          'Replication lag on both replicas is past the app\'s staleness limit, so reads are rejected',
        ],
        answer: 1,
        explain:
          'Replicas serve reads fine without a primary. The read errors come from **the app still routing a share of reads to a dead host** with no health check. Lag produces stale reads, not errors.',
      },
      {
        title: 'Root cause',
        question: 'What turned a routine hardware failure into a 15+ minute write outage?',
        options: [
          'The cloud provider terminated the host without notice, so nobody had time to prepare',
          'Async replication, which meant the replicas could not be promoted until they caught up',
          'Failover relied on a human and a stale runbook; nothing elected a new leader automatically',
          'Too few replicas: with only two, neither was safe to promote without a third one to break the tie',
        ],
        answer: 2,
        explain:
          'Hosts **will** die; that is the premise. The gap is that promotion was manual. A quorum (etcd/ZooKeeper/Raft, or a managed DB with automatic failover) detects the dead leader, promotes the most caught-up replica and fences the old one in seconds.',
      },
      {
        title: 'Mitigate now',
        question: 'You are promoting a replica by hand. Which one, and what else must you do?',
        options: [
          'replica-2, because it was added more recently and has the newest configuration',
          'Either one; both stream the same log, so promote one and repoint the app',
          'replica-1 (least lag); repoint the app and the other replica, and fence the old primary',
          'Wait for the provider to restore the old host, so that no acknowledged writes are lost in the switch',
        ],
        answer: 2,
        explain:
          'Promote the **most caught-up** replica to minimise lost writes (async replication means the last ~0.4s may be gone — record it). Fencing matters: if the old primary reappears and accepts writes you have split brain. Waiting for a terminated host is not a plan.',
      },
      {
        title: 'Prevent',
        question: 'Which follow-up is the best investment?',
        options: [
          'Add a third replica in another zone so a caught-up node is always ready for the on-call to promote',
          'Automated quorum-based failover with fencing, health-checked DB endpoints, and failover drills',
          'Tighten alerting to a 1-minute window so the on-call starts the runbook much sooner',
          'Move to multi-master so any node can take writes and there is nothing to fail over',
        ],
        answer: 1,
        explain:
          'More replicas do not promote themselves. Faster pages still leave a human in the loop. Multi-master trades a failover problem for a **write-conflict** problem. Automated, quorum-based election plus practice is what makes failover boring.',
      },
    ],
    lesson:
      'Replicas give you a copy of the data, not availability: someone still has to decide, safely and once, who the new leader is. Runbooks rot; automation that is exercised regularly does not. Automate failover with a quorum and fencing, and test it by actually failing primaries on a schedule. Equally important: automated failover must understand topology (regions, lag) or it can make things worse.',
    realWorld:
      'GitHub, Oct 2018: a 43-second network partition led their automated failover tooling to promote primaries in another region; writes landed on both sides and reconciling them caused over 24 hours of degraded service — a reminder that automation needs fencing and topology awareness.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-hot-shard',
    title: 'One shard falls over and a quarter of users are locked out',
    severity: 'SEV2',
    alert: '🟠 PAGE: profile-api 5xx 24% · shard-3 OOM-killed (restart loop)',
    context:
      'User data is split across 4 shards by `user_id` range. Each shard is a single SQL instance (nightly backups, no replica). Shard 3 owns IDs created during a viral growth month and holds 2.5× the data of the others; its working set no longer fits in RAM. Traffic: 6,000 req/s, 85% reads.',
    workload: { qps: 6000, readRatio: 0.85 },
    patterns: ['sharding', 'consistent-hashing', 'read-replicas'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Users', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Profile API', count: 6, x: 380, y: 120 },
        { id: 'router', kind: 'shard-router', label: 'Range router', x: 570, y: 120 },
        { id: 'shard', kind: 'shard', label: 'Shards 1–4', count: 4, x: 760, y: 120 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'router' },
        { from: 'router', to: 'shard' },
      ],
    },
    inject: { down: [{ node: 'shard', count: 1 }] },
    timeline: [
      { t: 'D-30', event: 'Capacity review shows shard-3 at 81% memory; ticket filed, not prioritised.' },
      { t: '11:20', event: 'Weekly analytics job runs a large scan on every shard.' },
      { t: '11:24', event: 'shard-3 is OOM-killed, restarts, warms its buffer pool, gets killed again.' },
      { t: '11:26', event: 'Every request for a user on shard-3 fails. You are paged.' },
    ],
    signals: [
      { label: 'Error rate', value: '24%', tone: 'bad' },
      { label: 'Errors by shard', value: '100% on shard-3, 0% elsewhere', tone: 'bad' },
      { label: 'shard-3 data size', value: '2.5× median shard', tone: 'warn' },
      { label: 'Other shards CPU', value: '35%', tone: 'ok' },
      { label: 'Router', value: 'healthy', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Errors are ~25% and all for one shard. Can the router just send shard-3\'s traffic to the healthy shards?',
        options: [
          'Yes. The router health-checks each shard and will spread shard-3\'s keys across the healthy ones',
          'No. With key-based partitioning each key lives on one shard; the others lack that data',
          'Yes, but only for reads, since every shard keeps a read cache of recent profiles',
          'Only after a router restart, so it rebuilds its map without shard-3 in it',
        ],
        answer: 1,
        explain:
          'This is the core trade of sharding: it scales writes by giving each key **one owner**. Losing an owner without a replica means that slice of users is down, full stop — health checks cannot conjure data that is not there.',
      },
      {
        title: 'Root cause',
        question: 'What is the real root cause, beyond "OOM"?',
        options: [
          'The analytics job, which ran a full scan on the production shard during the day',
          'Uneven range partitioning let one shard grow 2.5×, with no replica and no rebalancing',
          'Not enough app pods, so each pod held too many open queries against shard-3',
          'The router is a single point of failure and sent a skewed share of traffic to one overloaded shard',
        ],
        answer: 1,
        explain:
          'The analytics scan was the **trigger**, not the cause. Range-by-ID made the shard sizes depend on signup history, there was no rebalancing to fix the skew, and each shard had a single copy so one host failure equals partial outage.',
      },
      {
        title: 'Mitigate now',
        question: 'Fastest way to restore the affected users?',
        options: [
          'Kill the analytics job and restore shard-3 on a bigger instance from backup plus binlogs',
          'Re-shard everything into 8 shards now so no single shard holds this much data or this much traffic',
          'Point shard-3 users at shard-4, which has the most free memory, until it is back',
          'Add more app pods so queries to the healthy shards retry faster and mask the gap',
        ],
        answer: 0,
        explain:
          'Remove the trigger and **scale the one sick shard vertically** — a perfectly good short-term move. Re-sharding live during an outage is a multi-day migration and risks data loss. Pointing users at a shard without their data returns wrong or empty profiles.',
      },
      {
        title: 'Prevent',
        question: 'Which long-term fix addresses both skew and availability?',
        options: [
          'Switch to `user_id % 4` so rows spread evenly across the four existing shards',
          'Hash placement over many small virtual partitions, a replica with auto-failover per shard, and capacity alerts',
          'Bigger shard hosts with more RAM, so no shard can run out of memory again',
          'Move analytics to a weekly off-peak schedule so heavy scans never hit a busy shard',
        ],
        answer: 1,
        explain:
          '`% 4` spreads data but makes adding a 5th shard remap almost every key. Many small partitions on a hash ring (or a lookup map) give even spread **and** cheap rebalancing. Replicas per shard turn host loss into a failover instead of an outage.',
      },
    ],
    lesson:
      'Sharding multiplies your failure domains: N shards means N things that can each take a slice of users offline. Every shard needs the same HA story as a single database (replica + automated failover), and the partitioning scheme must keep shards even and movable as data grows. The capacity ticket was filed; the gap was a process that turned that signal into action.',
    realWorld:
      'Foursquare, Oct 2010: one MongoDB shard grew faster than the others and ran out of RAM; the site was down for about 11 hours while they added a shard and migrated data.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-stale-endpoints',
    title: 'Half the inventory pods vanished, but callers kept calling them',
    severity: 'SEV2',
    alert: '🟠 PAGE: checkout p99 2.1s (SLO 400ms) · checkout errors 52%',
    context:
      'Checkout (2,500 req/s, 60% reads) calls Inventory synchronously. Inventory runs 6 pods spread over 2 availability zones. Checkout reads Inventory addresses from a config file rendered at deploy time — there is no service registry or health-checked load balancing between services. AZ-b just had a networking event.',
    workload: { qps: 2500, readRatio: 0.6 },
    patterns: ['service-discovery', 'load-balancing', 'circuit-breaker'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 120 },
        { id: 'gw', kind: 'api-gateway', count: 2, x: 190, y: 120 },
        { id: 'checkout', kind: 'service', label: 'Checkout', count: 4, x: 380, y: 120 },
        { id: 'inv', kind: 'service', label: 'Inventory (static IP list)', count: 6, x: 570, y: 120 },
        { id: 'db', kind: 'db', label: 'Inventory DB', x: 760, y: 60 },
        { id: 'replica', kind: 'replica', x: 760, y: 220 },
      ],
      edges: [
        { from: 'client', to: 'gw' },
        { from: 'gw', to: 'checkout' },
        { from: 'checkout', to: 'inv' },
        { from: 'inv', to: 'db' },
        { from: 'db', to: 'replica' },
      ],
    },
    inject: { down: [{ node: 'inv', count: 3 }] },
    timeline: [
      { t: '09:40', event: 'AZ-b networking event: 3 of 6 inventory pods unreachable.' },
      { t: '09:41', event: 'Kubernetes reschedules them in AZ-a with new IPs. Checkout config still lists the old ones.' },
      { t: '09:41', event: 'Half of inventory calls hit dead IPs and wait for the 1s connect timeout.' },
      { t: '09:45', event: 'You are paged. Inventory dashboards show all 6 pods "Ready".' },
    ],
    signals: [
      { label: 'Checkout errors', value: '52%', tone: 'bad' },
      { label: 'Checkout p99', value: '2.1 s', tone: 'bad' },
      { label: 'Inventory pods Ready', value: '6 / 6 (3 rescheduled)', tone: 'ok' },
      { label: 'Inventory CPU', value: '22%', tone: 'ok' },
      { label: 'Checkout → inventory connect timeouts', value: '~50% of calls', tone: 'bad' },
      { label: 'Inventory DB', value: 'healthy', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Inventory reports 6/6 pods ready and low CPU, yet checkout sees ~50% connect timeouts. Where do you look?',
        options: [
          'Inventory\'s code: it must be hanging on half its requests without logging any errors or 5xx',
          'The addresses checkout dials: it is likely calling IPs that no longer host inventory',
          'The inventory DB, since slow queries would block requests before they reach the app',
          'The API gateway, which may be dropping half the connections to inventory',
        ],
        answer: 1,
        explain:
          '**Connect** timeouts (not 5xx) while the callee looks healthy means the caller is dialing the wrong place. Low inventory CPU confirms it is not receiving half the traffic it should.',
      },
      {
        title: 'Root cause',
        question: 'What made a routine AZ blip into an outage?',
        options: [
          'Running in only 2 AZs, so losing one blip took half the capacity away at once',
          'Static, deploy-time endpoint lists: callers never see instance churn or health',
          'Too few inventory pods, so the rescheduled ones were overloaded on startup',
          'Kubernetes rescheduled pods too aggressively instead of waiting for the AZ to recover',
        ],
        answer: 1,
        explain:
          'Instances move — that is normal in any cloud. The design assumed they would not. With a **registry or service mesh / internal LB**, callers resolve healthy endpoints continuously and the reschedule would have been a non-event.',
      },
      {
        title: 'Mitigate now',
        question: 'Best immediate action?',
        options: [
          'Re-render checkout\'s config with the current pod IPs and roll checkout',
          'Scale inventory to 12 pods so there is more capacity to answer checkout',
          'Restart the inventory DB to clear any connections left over from the blip',
          'Raise checkout\'s connect timeout to 5s so slow connections can complete',
        ],
        answer: 0,
        explain:
          'Fix the stale data the callers depend on. More inventory pods will not be in checkout\'s list either. A longer timeout just makes each failed call slower and holds more threads.',
      },
      {
        title: 'Prevent',
        question: 'What should the follow-up be?',
        options: [
          'Pin inventory pods to fixed IPs so checkout\'s list never goes stale',
          'Dynamic service discovery with health checks, outlier ejection, short timeouts and a breaker',
          'Alert on config drift so on-call re-renders checkout\'s list within minutes',
          'Merge inventory into checkout so the call is in-process and cannot miss',
        ],
        answer: 1,
        explain:
          'Pinning IPs fights the platform. Drift alerts still need a human. Discovery + health checks make churn invisible; **outlier ejection** and a breaker cover the gap between an instance dying and the registry noticing.',
      },
    ],
    lesson:
      'In elastic infrastructure, the set of healthy instances is live data, and anything that snapshots it (config files, long DNS TTLs, cached connection pools) will eventually route to the dead. Make discovery dynamic and health-aware, and keep callers defensive with fast timeouts and ejection. The engineer who wrote the static config was following the pattern every other service used at the time.',
    realWorld:
      'Roblox, Oct 2021: their Consul cluster (service discovery, plus KV for other systems) degraded under a new streaming feature and a BoltDB performance issue; because nearly every service depended on it, the platform was down for about 73 hours — discovery is critical infrastructure and must be treated that way.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-flash-sale-spike',
    title: 'The influencer post: 5× traffic in 90 seconds',
    severity: 'SEV2',
    alert: '🟠 PAGE: storefront 5xx 20% · app pod CPU 100% · queue for /checkout timing out',
    context:
      'A small fashion store normally peaks at 2,000 req/s (80% reads) on 4 app pods with a Redis cache in front of SQL. A celebrity posted a discount link; traffic went to ~5× in under two minutes. The app tier is a fixed-size group (autoscaling was "on the roadmap"). Order placement writes synchronously to the DB.',
    workload: { qps: 2000, readRatio: 0.8, cacheHit: 0.9 },
    patterns: ['autoscaling', 'message-queues', 'caching', 'cdn'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Storefront', count: 4, x: 380, y: 120 },
        { id: 'cache', kind: 'cache', label: 'Redis', count: 2, x: 570, y: 40 },
        { id: 'db', kind: 'db', label: 'Shop DB', x: 570, y: 220 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'cache' },
        { from: 'app', to: 'db' },
      ],
    },
    inject: { traffic: 5 },
    timeline: [
      { t: '18:00', event: 'Influencer posts a link with a 40%-off code to 6M followers.' },
      { t: '18:01', event: 'Traffic climbs from 2k to 10k req/s. App pods at 100% CPU.' },
      { t: '18:02', event: 'Checkouts write to the DB synchronously; DB write latency rises.' },
      { t: '18:03', event: 'You are paged. Marketing asks in Slack whether the sale is "going well".' },
    ],
    signals: [
      { label: 'Requests/s', value: '10,100 (normal peak 2,000)', tone: 'warn' },
      { label: '5xx rate', value: '20%', tone: 'bad' },
      { label: 'App pod CPU', value: '100% × 4', tone: 'bad' },
      { label: 'Redis hit ratio', value: '91%', tone: 'ok' },
      { label: 'DB CPU', value: '88%', tone: 'warn' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Which tier is the first bottleneck?',
        options: [
          'Redis: every request reads from it, so it saturates first',
          'The app tier: 4 fixed pods (~8k req/s) cannot serve ~10k req/s',
          'The LB, which caps new connections per second at peak',
          'The DB: every checkout writes to it synchronously, and it is already running hot',
        ],
        answer: 1,
        explain:
          'Cache hit ratio is healthy and the LB is far below its ceiling. 4 pods × ~2k req/s is ~8k; offered load is ~10k. The **fixed-size compute tier** saturates first. The DB is hot but not yet the limit.',
      },
      {
        title: 'Root cause',
        question: 'What is the underlying design gap?',
        options: [
          'The discount code was too generous and drew far more traffic than planned',
          'Static capacity sized for normal peak, and every checkout hit the DB synchronously',
          'Redis was too small for the product catalog, so the DB took the misses',
          'Marketing launched without a heads-up, so nobody pre-scaled the system',
        ],
        answer: 1,
        explain:
          'Spikes are a property of the internet, not a mistake by marketing. The system had no way to **add** capacity (autoscaling) or **defer** work (queue for order processing), so a 5× burst became errors.',
      },
      {
        title: 'Mitigate now',
        question: 'What do you do in the next 5 minutes?',
        options: [
          'Scale the app group to ~12 pods, push static pages to the CDN, and shed or queue the rest',
          'Restart the app pods to free memory and let them start again with fresh, empty connection pools',
          'Disable the cache so every request goes straight to the DB with fewer moving parts',
          'Turn off the discount code to bring traffic back to a level the system can handle',
        ],
        answer: 0,
        explain:
          'Add capacity where it is missing and **reduce what reaches origin** (CDN, waiting room, shedding recommendations). Restarts lose capacity during the spike. Killing the discount code destroys the business event you are trying to serve.',
      },
      {
        title: 'Prevent',
        question: 'Which follow-up gives the most protection for the next spike?',
        options: [
          'Permanently run 20 pods so there is always 2× headroom for a burst',
          'Autoscaling with a warm minimum, a queue for order writes, a CDN, and a 5× load test',
          'Move to one bigger server so there is no scale-out lag during a spike',
          'Rate-limit every user to 1 request per second so no burst can overload checkout or the database',
        ],
        answer: 1,
        explain:
          '20 pods forever is expensive and still finite. Autoscaling covers the compute tier; a **queue** decouples the DB from burst writes; the CDN removes most reads. Note that autoscaling takes minutes — a warm minimum and a queue cover the gap. Per-user limits do not stop many real users.',
      },
    ],
    lesson:
      'Capacity planning for consumer traffic is about bursts, not averages. Combine elastic compute (autoscaling with a warm floor), buffers for work that can wait (queues), and offload for what can be cached (CDN). Then prove it with a load test at the spike you fear. The team had correctly prioritised features; the missing piece was making "unexpected success" a tested scenario.',
    realWorld:
      'Pokémon GO launch, July 2016: Google Cloud reported traffic reached about 50× the target estimate (and ~10× the worst-case estimate), forcing rapid capacity additions during launch week.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-credential-stuffing',
    title: 'Login endpoint melts under a credential-stuffing botnet',
    severity: 'SEV2',
    alert: '🟠 PAGE: auth-api 5xx 60% · auth-db write IOPS at limit · failed logins 40×',
    context:
      'The login API normally serves 1,500 req/s (50% reads: session checks; 50% writes: logins that update `last_login` and a failed-attempt counter). There is no rate limiting anywhere: the LB forwards everything to 4 app pods. A botnet started replaying a leaked credential list from thousands of IPs.',
    workload: { qps: 1500, readRatio: 0.5 },
    patterns: ['rate-limiting', 'api-gateway', 'autoscaling'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Users + bots', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Auth API', count: 4, x: 380, y: 120 },
        { id: 'db', kind: 'db', label: 'Auth DB', x: 570, y: 60 },
        { id: 'replica', kind: 'replica', x: 760, y: 200 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'db' },
        { from: 'db', to: 'replica' },
      ],
    },
    inject: { traffic: 4 },
    timeline: [
      { t: '02:10', event: 'Login requests rise from 750/s to 5,000/s; 97% fail authentication.' },
      { t: '02:12', event: 'Each failed login writes a counter row. Auth DB write IOPS hit the provisioned limit.' },
      { t: '02:13', event: 'Session checks for real users time out behind the write backlog.' },
      { t: '02:14', event: 'You are paged.' },
    ],
    signals: [
      { label: 'Login attempts/s', value: '5,000 (normal 750)', tone: 'bad' },
      { label: 'Login failure ratio', value: '97%', tone: 'bad' },
      { label: 'Distinct source IPs', value: '41,000 (residential ASNs)', tone: 'warn' },
      { label: 'Auth DB', value: 'CPU 100%, write IOPS capped', tone: 'bad' },
      { label: 'App pod CPU', value: '72%', tone: 'warn' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'Traffic is up 4× and 97% of logins fail. What is happening?',
        options: [
          'A product launch brought many new users, and they are guessing passwords they have forgotten',
          'Credential stuffing: huge volume, a very high failure ratio, widely spread sources',
          'A bug in the new password hashing makes valid passwords fail verification',
          'The user DB is corrupted, so stored hashes no longer match real passwords',
        ],
        answer: 1,
        explain:
          'Real users do not fail 97% of the time from 41k residential IPs at 2 a.m. This is **abuse traffic**, and it is consuming capacity real users need.',
      },
      {
        title: 'Root cause',
        question: 'Why did abusive traffic cause an outage for legitimate users?',
        options: [
          'The app has a memory leak that the extra login traffic exposed much sooner',
          'Nothing limited requests at the edge, and each failure did a costly hash plus a DB write',
          'Passwords are too short, so attackers succeed often enough to keep trying',
          'The replica is lagging, so lockout checks read old counts and allow more tries',
        ],
        answer: 1,
        explain:
          'Every unauthenticated request got the full, expensive path. Without **admission control** (rate limits, bot scoring, cheap rejection before costly work), anyone can buy your capacity for free.',
      },
      {
        title: 'Mitigate now',
        question: 'Which immediate step protects real users fastest?',
        options: [
          'Scale the auth DB to the largest instance so failed-attempt writes stop queuing',
          'Edge rate limits on `/login` (per IP, per account, global), a bot challenge, cheap failure counting',
          'Block all logins for an hour so the attack gives up and the DB can recover',
          'Turn off the failed-attempt counter to remove the DB write from each login',
        ],
        answer: 1,
        explain:
          'Push rejection to the cheapest point. A bigger DB is just a bigger target; blocking everyone is a self-inflicted outage; turning off lockout counting helps the attacker. Rate limits + challenges at the edge restore capacity for humans.',
      },
      {
        title: 'Prevent',
        question: 'Long-term, what is the right architecture?',
        options: [
          'Autoscale the auth tier on CPU so it can absorb any burst of login traffic',
          'A gateway with layered rate limits, bot management, cheap early rejection and abuse alerts',
          'Require 2FA for every account right away so stolen passwords become useless',
          'Move login to a separate domain and cluster so attacks cannot reach the app',
        ],
        answer: 1,
        explain:
          'Autoscaling against an attacker just converts an outage into a bill. **Layered limits at the edge** keep costs proportional to legitimate use. 2FA is great for account safety but does not stop the load.',
      },
    ],
    lesson:
      'Any endpoint that does expensive work for unauthenticated callers is a capacity liability. Rate limiting is not just fairness between customers — it is availability protection. Put admission control at the edge, make rejection cheap, and alert on abuse signals (failure ratios, source diversity) rather than only on errors.',
    realWorld:
      'GitHub, Feb 28 2018: a 1.35 Tbps memcached-amplification DDoS hit github.com; they routed traffic through Akamai\'s scrubbing edge and were back within about 10 minutes — abuse is handled at the edge, not by scaling origin.',
  },

  /* ------------------------------------------------------------------ */
  {
    id: 'inc-global-config-push',
    title: 'A config change pinned every CPU at once',
    severity: 'SEV1',
    alert: '🔴 PAGE: edge-api 5xx 67% · 6 of 8 app pods failing health checks · CPU 100%',
    context:
      'A request-filtering rule (a new regular expression for blocking a malicious pattern) is shipped as runtime configuration and pushed to all app pods simultaneously — config does not go through the staged deploy pipeline. Traffic: 12,000 req/s, 90% reads, behind a health-checking LB.',
    workload: { qps: 12000, readRatio: 0.9, cacheHit: 0.9 },
    patterns: ['load-balancing', 'autoscaling', 'caching'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Users', x: 0, y: 120 },
        { id: 'lb', kind: 'lb', count: 2, x: 190, y: 120 },
        { id: 'app', kind: 'app', label: 'Edge API', count: 8, x: 380, y: 120 },
        { id: 'cache', kind: 'cache', count: 2, x: 570, y: 40 },
        { id: 'db', kind: 'db', x: 570, y: 200 },
        { id: 'replica', kind: 'replica', x: 760, y: 200 },
      ],
      edges: [
        { from: 'client', to: 'lb' },
        { from: 'lb', to: 'app' },
        { from: 'app', to: 'cache' },
        { from: 'app', to: 'db' },
        { from: 'app', to: 'replica' },
        { from: 'db', to: 'replica' },
      ],
    },
    inject: { down: [{ node: 'app', count: 6 }] },
    timeline: [
      { t: '13:42', event: 'Security engineer merges a new filter rule; config system pushes it to all pods within 30s.' },
      { t: '13:43', event: 'The regex backtracks catastrophically on common inputs; pod CPU hits 100%.' },
      { t: '13:43', event: 'LB health checks time out on 6 of 8 pods; the remaining 2 receive all traffic and saturate.' },
      { t: '13:45', event: 'You are paged. No code deploy is in progress.' },
    ],
    signals: [
      { label: '5xx rate', value: '67%', tone: 'bad' },
      { label: 'Healthy pods', value: '2 / 8', tone: 'bad' },
      { label: 'CPU (all pods)', value: '100%', tone: 'bad' },
      { label: 'Code deploys (2h)', value: 'none', tone: 'neutral' },
      { label: 'Config changes (2h)', value: '1 — waf-rules v812, 13:42', tone: 'warn' },
      { label: 'DB / cache', value: 'healthy, low load', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'No code deploy, every pod at 100% CPU simultaneously. What is the best first hypothesis?',
        options: [
          'A traffic spike that every pod is sharing evenly',
          'A change that reached every pod at once, such as config or a feature flag',
          'A noisy neighbour stealing CPU on the shared hosts',
          'Database slowness making every pod spin on retries',
        ],
        answer: 1,
        explain:
          'Request volume is normal and data stores are idle, so it is not load or dependencies. **Simultaneous** failure across all pods points to something shared and recent: config is code that often skips the safety rails.',
      },
      {
        title: 'Root cause',
        question: 'What allowed a single bad rule to take down the whole fleet?',
        options: [
          'Regexes are inherently dangerous and should not be used in a request path',
          'The engineer did not test the rule against real traffic before shipping it',
          'Config skipped staged rollout: no canary, no auto-halt, and a regex engine with no CPU bound',
          'Too few pods, so there was no spare CPU to absorb one expensive rule',
        ],
        answer: 2,
        explain:
          'Blameless framing: a person will eventually ship a bad rule. The system must make that **cheap**. Global, instant config push meant blast radius = 100%. A canary would have shown the CPU spike on 1 pod; a linear-time regex engine would have prevented the backtracking entirely.',
      },
      {
        title: 'Mitigate now',
        question: 'Fastest path to recovery?',
        options: [
          'Add 16 more pods to spread the regex CPU across more cores',
          'Roll back the config (kill switch for the rule set) and let pods recover',
          'Restart all pods to clear the stuck requests and reset CPU',
          'Fail over to the DR region, which runs the same code but is not affected by this cluster\'s load',
        ],
        answer: 1,
        explain:
          'New pods load the same config and pin their CPUs too. Restarts reload it. DR has the same config. **Revert the change**: the single fastest mitigation for any change-induced incident.',
      },
      {
        title: 'Prevent',
        question: 'Which follow-up best reduces the blast radius of future config changes?',
        options: [
          'Require two approvals on every rule change, including a performance reviewer',
          'Canary rollout for config with auto-rollback, a kill switch, and a linear-time regex engine',
          'Ban regexes in filter rules and allow only exact and prefix string matches',
          'Only change rules on weekdays during business hours when the team is online',
        ],
        answer: 1,
        explain:
          'Reviews help but do not catch performance cliffs. **Progressive delivery** with automatic halt limits blast radius for every class of bad change, and safe-by-construction tools (RE2) remove this specific failure mode.',
      },
    ],
    lesson:
      'Health-checking LBs protect you from one bad instance, not from a change that breaks every instance at once — then the survivors just get the full load and fail too. The defence is limiting how fast a change reaches the fleet: canaries, staged rollout, automatic rollback, and a kill switch. Configuration and feature flags deserve the same pipeline as code.',
    realWorld:
      'Cloudflare, July 2 2019: a WAF rule with a regex that backtracked catastrophically was deployed globally at once, exhausting CPU on every edge machine and causing ~27 minutes of 502s worldwide.',
  },
  /* ------------------------------------------------------------------ */
  {
    id: 'inc-eureka-self-preservation',
    title: 'The AZ died. The registry kept advertising it.',
    severity: 'SEV2',
    alert: '🟠 PAGE: order placement errors 31% · orders p99 2.4s (SLO 500ms)',
    context:
      'Spring Boot services discover each other through Eureka (3 peered servers, one per AZ) with Spring Cloud LoadBalancer on the client side. Orders (3,000 req/s) calls Payments, which runs 9 instances over 3 AZs. Clients use the defaults: 30s heartbeat, 90s lease, 30s registry fetch, 2s connect timeout, no retry on another instance. At 14:02 AZ-c loses power: its 3 Payments instances vanish without closing connections.',
    workload: { qps: 3000, readRatio: 0.8 },
    patterns: ['service-discovery', 'load-balancing', 'circuit-breaker'],
    graph: {
      nodes: [
        { id: 'client', kind: 'client', label: 'Shoppers', x: 0, y: 140 },
        { id: 'gw', kind: 'api-gateway', count: 2, x: 190, y: 140 },
        { id: 'orders', kind: 'service', label: 'Orders', count: 6, x: 380, y: 140 },
        { id: 'registry', kind: 'registry', label: 'Eureka ×3 (self-preservation: not evicting)', count: 3, x: 380, y: 320 },
        { id: 'pay', kind: 'service', label: 'Payments (3 in dead AZ-c)', count: 9, x: 570, y: 140 },
        { id: 'db', kind: 'db', label: 'Payments DB', x: 760, y: 140 },
      ],
      edges: [
        { from: 'client', to: 'gw' },
        { from: 'gw', to: 'orders' },
        { from: 'orders', to: 'pay' },
        { from: 'pay', to: 'registry' },
        { from: 'pay', to: 'db' },
      ],
    },
    inject: { down: [{ node: 'pay', count: 3 }] },
    timeline: [
      { t: '14:02', event: 'AZ-c power loss: 3 of 9 Payments instances (and 1 Eureka peer) gone. No TCP RST, packets just vanish.' },
      { t: '14:03', event: 'Renewals drop to ~66% of expected, below the 85% threshold. Eureka logs "EMERGENCY! EUREKA MAY BE INCORRECTLY CLAIMING INSTANCES ARE UP WHEN THEY’RE NOT" and stops evicting.' },
      { t: '14:04', event: '1 in 3 payment calls waits 2s for a connect timeout and fails. Orders threads pile up.' },
      { t: '14:12', event: 'You are paged. The Eureka dashboard still shows Payments: 9 UP.' },
    ],
    signals: [
      { label: 'Order placement errors', value: '31%', tone: 'bad' },
      { label: 'Orders → payments connect timeouts', value: '~33% of calls', tone: 'bad' },
      { label: 'Eureka: Payments instances UP', value: '9 / 9', tone: 'warn' },
      { label: 'Eureka renews (last min) / threshold', value: '1,080 / 1,377', tone: 'warn' },
      { label: 'Payments CPU (AZ-a, AZ-b)', value: '48%', tone: 'ok' },
      { label: 'Payments DB', value: 'healthy', tone: 'ok' },
    ],
    stages: [
      {
        title: 'Triage',
        question: 'The registry says 9/9 Payments instances are UP, but a third of calls time out on connect. What is the most likely explanation?',
        options: [
          'Payments has a bug that makes a third of requests hang before they are accepted or logged',
          'Registry self-preservation stopped evictions, so dead AZ-c instances are still listed',
          'The Payments DB is overloaded, so a third of requests wait for a connection',
          'The gateway is dropping a third of requests because of a bad routing rule',
        ],
        answer: 1,
        explain:
          '**Connect** timeouts (not 5xx) on exactly ~1/3 of calls while survivors run at normal CPU means callers are dialing addresses that no longer exist. The Eureka EMERGENCY banner and renews below threshold confirm it: the registry is deliberately refusing to evict.',
      },
      {
        title: 'Root cause',
        question: 'Self-preservation did exactly what it was designed to do. What actually made this an outage?',
        options: [
          'Running Eureka instead of ZooKeeper, which would have removed dead instances',
          'Too few Payments instances, so losing one AZ left too little capacity',
          'The clients trusted a stale AP registry with no defence: no fast timeout, retry elsewhere or ejection',
          'The heartbeat interval was too long, so the registry noticed the AZ loss too late',
        ],
        answer: 2,
        explain:
          'Self-preservation cannot tell "an AZ died" from "the registry lost the network", so it chooses to keep stale entries rather than mass-evict healthy ones. That is a sound AP choice **only** if callers tolerate stale endpoints. Shorter heartbeats would just shrink the window, and a CP registry would have its own failure mode (mass deregistration on a registry-side blip).',
      },
      {
        title: 'Mitigate now',
        question: 'Best immediate action?',
        options: [
          'Restart all Eureka servers so they rebuild the registry from fresh heartbeats of live instances',
          'Disable self-preservation cluster-wide so the registry evicts the dead instances now',
          'Mark AZ-c instances OUT_OF_SERVICE (or delete them) via Eureka and shed AZ-c at the gateway',
          'Double the connect timeout so calls have time to reach the slower instances',
        ],
        answer: 2,
        explain:
          'You know which instances are dead, so tell the registry. Clients drop them within one fetch plus cache cycle (≤~60s). Restarting Eureka makes every client re-fetch an empty or partial registry while instances re-register (a self-inflicted outage). Disabling self-preservation in the middle of an incident risks evicting healthy instances if renewals are also flaky. A longer timeout just makes each failure slower.',
      },
      {
        title: 'Prevent',
        question: 'What is the right follow-up?',
        options: [
          'Lower the lease expiry to 10s everywhere so dead instances leave the registry fast',
          'Client resilience: short connect timeout, retry elsewhere, outlier ejection, zone-aware routing; plus deregistration hooks',
          'Replace Eureka with DNS round robin, which has no self-preservation mode to get stuck in',
          'Add more Eureka servers across zones so the registry never loses quorum on renewals',
        ],
        answer: 1,
        explain:
          'Very short leases cause false evictions on every GC pause or network blip. DNS has even longer staleness (TTL plus client caches). More servers do not change the semantics. The durable fix is to make callers tolerant of stale endpoints, shrink the window with explicit deregistration, and alert when the registry stops evicting.',
      },
    ],
    lesson:
      'Every discovery system has a staleness window: detection plus propagation plus caches. AP registries keep it open on purpose during partitions, and CP registries close it by refusing to answer or by deleting everything they cannot hear. Neither is safe without defensive callers: fast connect timeouts, retry on another instance, outlier ejection and zone awareness. Alert on the registry’s own safety modes; they are signals, not noise.',
    realWorld:
      'Netflix built Eureka AP with self-preservation precisely so that a registry-side network problem would not deregister a healthy fleet, and paired it with client-side retries and zone affinity in Ribbon. The tradeoff is the window shown here. Knewton’s 2014 essay "Eureka! Why You Shouldn’t Use ZooKeeper for Service Discovery" makes the same AP-vs-CP argument from the other side.',
  },
];

export const INCIDENTS = [...BASE, ...INCIDENTS_C, ...INCIDENTS_D];
