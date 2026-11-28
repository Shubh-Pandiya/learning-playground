import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'read-replicas',
  framing: {
    clarify: [
      'Which reads must see the user\'s own writes immediately, and which tolerate seconds of lag? This decides how much traffic can actually leave the primary.',
      'What is the **RPO** (how much acknowledged data may be lost on failover) and the **RTO** (how long writes may be unavailable)?',
      'Is the read load many small indexed queries, or a few heavy analytical queries? Heavy queries belong on isolated replicas, not in the OLTP pool.',
      'What is the write rate? Every replica must replay every write, so write volume caps how far replicas can help.',
      'Are readers in other regions? Cross-region replicas cut read latency but lag by hundreds of milliseconds or more.',
    ],
    drivers: [
      '**Read fraction that tolerates staleness**: only that share can move to replicas; the rest stays on the primary.',
      '**Durability target**: async replication can lose the last few hundred milliseconds of acknowledged writes on failover; semi-sync or quorum commit avoids that for one extra RTT per commit.',
      '**Replay capacity**: a replica that cannot apply writes as fast as the primary produces them falls behind forever, whatever its read load.',
      '**Failover story**: replicas are copies; promotion, fencing and client re-routing are separate machinery you must own.',
    ],
  },
  variants: {
    caption: 'The family is defined by when the primary acknowledges a commit and where copies live.',
    columns: ['Variant', 'Commit waits for', 'Read freshness', 'Data loss on failover', 'Use when'],
    rows: [
      ['**Async replicas**', 'Primary only', 'Lag of ms to seconds', 'Last un-shipped writes', 'Default read scaling (MySQL, Postgres streaming)'],
      ['**Semi-sync (MySQL)**', 'At least one replica received the change', 'Receiver may still be applying', 'None if a semi-sync replica is promoted', 'Payments, orders: no acknowledged-write loss'],
      ['**Sync / quorum (Postgres `ANY 1`)**', 'Quorum of standbys flushed (or applied)', 'Can read-after-write on applied standbys', 'None', 'Strict RPO = 0 inside a region'],
      ['**Shared-storage replicas (Aurora, AlloyDB)**', 'Storage quorum, not the replicas', 'Typically < 100 ms lag', 'None (storage is shared)', 'Many replicas, fast failover, managed'],
      ['**Cross-region replicas**', 'Primary only (async)', 'Hundreds of ms to seconds', 'Seconds of writes', 'Regional read latency and disaster recovery'],
    ],
  },
  decisions: [
    {
      title: 'Route reads by consistency need, not by verb',
      hook: '"All SELECTs go to replicas" breaks read-your-writes on day one.',
      body: [
        'Split reads into three classes. Reads after the user\'s own write (profile edit, checkout confirmation) go to the primary or to a replica that has applied that write. Reads that feed a later write (check balance, then debit) go to the primary inside the transaction. Everything else (feeds, search results, other people\'s profiles) goes to replicas.',
        'To route "has applied my write" precisely, return the commit position (MySQL GTID, Postgres LSN) to the client after a write, store it in the session, and have the router pick a replica whose replayed position is at least that value, falling back to the primary. A cheaper approximation is pinning a user to the primary for a few seconds after any write.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Client', 'Router', 'Primary', 'Replica'],
        messages: [
          { from: 'Client', to: 'Router', label: 'UPDATE bio' },
          { from: 'Router', to: 'Primary', label: 'commit' },
          { from: 'Primary', to: 'Client', label: 'ok, LSN 0/5A20', dashed: true },
          { from: 'Client', to: 'Router', label: 'GET bio, LSN 0/5A20' },
          { from: 'Router', to: 'Replica', label: 'replayed ≥ LSN?' },
          { from: 'Router', to: 'Replica', label: 'yes: read here', tone: 'ok' },
        ],
        caption: 'Position-token routing gives read-your-writes without sending all reads to the primary.',
      },
      insight: 'A read that is used to decide a write must come from the primary. Stale reads are fine for display and dangerous for decisions.',
    },
    {
      title: 'Choose the commit rule from the RPO',
      hook: 'Async replication quietly makes "acknowledged" mean "probably durable".',
      body: [
        'With async replication, the primary acknowledges a commit before any replica has it. If the primary dies and a replica is promoted, writes in flight are gone even though clients saw success. For a social feed that is acceptable; for payments it is not.',
        'Semi-sync (MySQL) or quorum commit (Postgres `synchronous_standby_names = \'ANY 1 (s1, s2)\'`) waits for at least one replica, adding one round trip (~0.5–2 ms inside a region) per commit. Use a quorum of two or more standbys so one slow or dead replica does not stall all writes, and make the failover tool promote only a replica that was in the quorum.',
      ],
      insight: 'RPO = 0 is a property of the promotion rule as much as of replication: promote a replica that might be missing writes and you lose them anyway.',
    },
    {
      title: 'Replica lag is a capacity signal',
      hook: 'Lag that grows under load means replay, not reads, is the bottleneck.',
      body: [
        'A replica applies the primary\'s changes, historically with a single apply thread in MySQL, while the primary committed them with many concurrent threads. Under heavy write load the replica falls behind steadily. Long-running analytical queries on a Postgres standby can also block replay (or get cancelled) because of conflicts with vacuum cleanup.',
        'Mitigations: enable parallel apply (MySQL multi-threaded replication with `replica_parallel_type=LOGICAL_CLOCK`), give replicas the same disk IOPS as the primary, move heavy reporting to a dedicated replica or a warehouse, and throttle bulk writes (batch backfills with a lag check between batches, as GitHub\'s `gh-ost` and `freno` do).',
      ],
      insight: 'Gate every batch job on replica lag. Backfills that ignore lag are a common cause of "the site shows stale data for an hour".',
    },
    {
      title: 'Failover is a separate system',
      hook: 'Adding replicas gives you copies; it does not give you a new primary.',
      body: [
        'Automatic failover needs detection (from more than one vantage point), choosing the most up-to-date eligible replica, fencing the old primary so it cannot accept writes, repointing other replicas, and moving clients (DNS, proxy or VIP). Tools: Orchestrator for MySQL, Patroni (with etcd/Consul) for Postgres, or a managed service.',
        'Cross-region automatic failover is risky. GitHub\'s October 2018 incident started with a 43-second network partition; automated failover promoted a primary in another region, writes landed on both sides, and reconciling them took about 24 hours of degraded service. Many teams automate failover inside a region and require a human for cross-region promotion.',
      ],
      insight: 'Decide in advance which failovers are automatic and which need a human. Automating a cross-region promotion without fencing trades minutes of downtime for days of data reconciliation.',
    },
    {
      title: 'Replicas versus a cache',
      hook: 'Both offload reads; they fail and go stale in different ways.',
      body: [
        'A cache serves hot keys in sub-millisecond time but only for exact keys, with application-managed invalidation. A replica serves any query, including ad-hoc ones, with bounded and measurable lag and no invalidation code. If the load is a small hot set, cache it; if it is broad (many different queries, filters, pagination), add replicas.',
      ],
      insight: 'Replica staleness is uniform and measurable (seconds of lag); cache staleness is per key and often unbounded until a TTL. That difference matters to product owners.',
    },
  ],
  evolution: [
    { scale: 'One primary', design: 'Single primary plus one standby for HA, both in different AZs; backups with point-in-time recovery.', trigger: 'Primary CPU above ~60% from reads, or reporting queries hurting OLTP latency.' },
    { scale: '2–5 replicas', design: 'Read pool behind a proxy (ProxySQL, PgBouncer, RDS Proxy) with lag-aware routing; a dedicated replica for analytics.', trigger: 'Read-your-writes complaints; lag spikes during batch jobs.' },
    { scale: 'Many replicas, cross-region', design: 'Position-token routing, semi-sync or quorum commit for critical data, regional read replicas, automated in-region failover.', trigger: 'Write throughput, not reads, saturates the primary; replicas cannot keep up with replay.' },
    { scale: 'Write-bound', design: 'Shard the data (each shard keeps its own replicas), or move to a distributed SQL store.', trigger: 'Single-primary write ceiling, or storage size makes replica rebuilds take days.' },
  ],
  failures: [
    { name: 'Read-your-writes violation', symptom: 'Users edit something, refresh, and see the old value; duplicate submissions follow.', detect: 'Replica lag p99 per replica; support tickets with "my change disappeared".', mitigate: 'Position-token routing or primary pinning after writes; send read-then-write flows to the primary.' },
    { name: 'Replica lag runaway', symptom: 'Lag grows from seconds to hours during a backfill or traffic peak.', detect: 'Lag seconds and replay position delta; alert at, e.g., > 5 s for 2 min.', mitigate: 'Parallel apply, throttle batch writes on lag, remove lagging replicas from the read pool automatically.' },
    { name: 'Lost writes on failover', symptom: 'Orders acknowledged before the crash are missing after promotion.', detect: 'Compare the old primary\'s last committed position with the promoted replica\'s position during the post-mortem.', mitigate: 'Semi-sync or quorum commit for critical data and a promotion rule that picks the most advanced quorum member.' },
    { name: 'Split brain', symptom: 'Two nodes accept writes; IDs collide and rows diverge.', detect: 'More than one writable node in topology checks; duplicate-key errors after a network blip.', mitigate: 'Fencing (STONITH, revoke the old primary\'s VIP or storage), consensus-based leader election, human approval for cross-region.' },
    { name: 'Dead replica stalls the app', symptom: 'Threads block on connections to a dead replica; even primary traffic fails as pools fill up.', detect: 'Connection-acquire latency, pool saturation, per-replica error rate.', mitigate: 'Health-checking proxy or driver, short connect timeouts, separate pools for primary and replicas.' },
  ],
  numbers: [
    { label: 'In-region async lag (healthy)', value: '~1–100 ms' },
    { label: 'Aurora replica lag', value: 'typically < 100 ms', note: 'shared storage; up to 15 replicas' },
    { label: 'Cross-region replica lag', value: '~0.1–1 s+', note: 'Aurora Global Database targets < 1 s' },
    { label: 'Semi-sync / quorum commit cost', value: '+1 RTT per commit', note: '~0.5–2 ms across AZs' },
    { label: 'Replica rebuild from a 2 TB snapshot at ~200 MB/s', value: '~3 h', note: 'plus catch-up on the WAL written meanwhile' },
    { label: 'Typical in-region failover (managed)', value: '~30–120 s' },
    { label: 'Write amplification per replica', value: '1×', note: 'every replica applies every write' },
  ],
  capacity: {
    question: 'A service does 60k reads/s and 3k writes/s on Postgres. One node serves ~12k simple reads/s at the target utilisation. 30% of reads need read-your-writes. How many replicas?',
    steps: [
      'Primary read load: 30% of 60k = 18k reads/s that must see fresh data. With position-token routing, maybe half can be served by caught-up replicas, leaving ~9k on the primary plus 3k writes.',
      'Replica read load: 60k − 9k = 51k reads/s; 51k / 12k ≈ 4.3, so 5 replicas.',
      'Failure headroom: survive one replica down and one in maintenance: 7 replicas, spread across 3 AZs.',
      'Replay check: each replica applies 3k writes/s; confirm with a load test that apply keeps up (parallel apply on MySQL, enough IOPS).',
    ],
    answer: 'About 7 replicas plus the primary. If the read-your-writes share were served entirely by the primary, it would need ~18k reads/s plus writes, beyond one node; that is why consistency-aware routing is part of the capacity plan, not a detail.',
  },
  pitfalls: [
    { trap: '"Add read replicas" with no mention of lag.', better: 'Classify reads by staleness tolerance, route accordingly, and give a lag SLO with an alert.' },
    { trap: 'Assuming replicas provide automatic failover.', better: 'Describe the failover system: detection, promotion of the most advanced replica, fencing and client re-routing.' },
    { trap: 'Using replicas to fix a write-bound primary.', better: 'Replicas add write work. For write-bound loads, batch writes, shard, or change the store.' },
    { trap: 'Running analytics on the same replica pool as user traffic.', better: 'Dedicated analytics replica or CDC into a warehouse, so long queries neither block replay nor steal OLTP capacity.' },
  ],
  interview: [
    {
      q: 'A user updates their profile and immediately sees the old version. Fix it without sending all reads to the primary.',
      a: 'This is read-your-writes over async replication. After a write I return the commit position (GTID or LSN) to the client, keep it in the session, and route that user\'s reads to a replica whose replayed position is at least that value, falling back to the primary. If the proxy cannot do position checks, pinning the user to the primary for a few seconds after a write is a good approximation. Other users\' reads stay on replicas because seconds of lag are fine for them.',
      followUps: ['Where would you store the position token?', 'What if the user writes on mobile and reads on web?'],
      seniorSignal: 'Uses commit positions for precise routing and limits the fix to the user who wrote.',
    },
    {
      q: 'Can you promise zero data loss with read replicas?',
      a: 'Only with synchronous or quorum replication and a matching promotion rule. With async replication, commits acknowledged in the last few hundred milliseconds may not be on any replica. Semi-sync or quorum commit waits for at least one replica to receive or flush the change, costing one round trip per commit. Then the failover tool must promote a replica that was in the quorum; otherwise the guarantee is lost at promotion time.',
      followUps: ['What happens to write latency if a sync replica is slow?', 'Why use a quorum of two out of three standbys?'],
      seniorSignal: 'Connects commit rules, quorum size and promotion logic into one durability argument.',
    },
    {
      q: 'Replica lag jumps to 20 minutes every night. What is going on?',
      a: 'Likely a nightly batch job (backfill, bulk update, large delete) generating writes faster than replicas can apply, or a long analytical query on a Postgres standby holding back replay. I would correlate lag with the job schedule and check replay rate versus WAL generation. Fixes: batch the job with a lag check between batches, enable parallel apply, and move reporting queries to a dedicated replica or warehouse.',
      followUps: ['How do you throttle a batch job on lag?', 'What is `hot_standby_feedback` and what does it cost?'],
      seniorSignal: 'Treats lag as replay throughput vs write generation and fixes the writer, not just the replica.',
    },
    {
      q: 'Should failover across regions be automatic?',
      a: 'Usually not for the primary database. A cross-region network blip looks like a regional outage, and automatic promotion without perfect fencing gives two primaries; GitHub\'s 2018 incident started with a 43-second partition and took about a day to reconcile. I would automate failover within a region, keep cross-region replicas warm, and make cross-region promotion a one-command, human-approved runbook with a clear RPO statement.',
      followUps: ['How would you fence the old primary across regions?', 'What RTO does a human-in-the-loop give you?'],
      seniorSignal: 'Weighs the cost of a false failover against downtime and uses a real incident as evidence.',
    },
    {
      q: 'Replicas or a cache for a read-heavy service?',
      a: 'It depends on the shape of the reads. A small hot set of exact-key reads (product by id) is a cache problem: sub-millisecond reads and high hit ratio. Broad reads (search filters, pagination, many distinct queries) do not cache well, so replicas fit better and need no invalidation logic. Often both: a cache for hot entities, replicas for the long tail and for durability.',
      followUps: ['How would you measure which kind of read load you have?', 'Which goes stale in a worse way?'],
      seniorSignal: 'Chooses based on access-pattern data and contrasts the two staleness models.',
    },
  ],
  takeaways: [
    'Replicas scale **reads and durability**, never writes: each replica replays every write.',
    'Route reads by **consistency need**; reads that drive a write go to the primary.',
    'Use **commit positions** (GTID/LSN) for read-your-writes instead of sending all reads to the primary.',
    'RPO = 0 needs **semi-sync or quorum commit plus a matching promotion rule**.',
    '**Lag is a capacity metric**: throttle batch jobs on it and alert on it.',
    'Failover is its own system; keep cross-region promotion human-approved unless fencing is airtight.',
  ],
};

export default d;
