import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'multi-region',
  framing: {
    clarify: [
      'Why multi-region: **latency** for distant users, **availability** through a region outage, or **residency** law? Each leads to a different design, and "all three" is the most expensive answer.',
      'What are the **RPO and RTO per data class**? "Notes: lose ≤ 5 s, back within 5 min" and "payments: lose nothing" need different replication.',
      'Who writes a given record, and from where? If a user\'s data is edited almost only by that user, home-region ownership removes write conflicts entirely.',
      'Which invariants span users or regions (unique usernames, inventory, balances)? Those need a single writer or a consensus round, wherever the user is.',
      'Which "global" dependencies actually live in one region today: identity, config, CI/CD, DNS provider, the failover tooling itself?',
      'What is the budget? Two regions cost at least 2× the compute, plus per-GB inter-region transfer and the engineering time to drill failovers.',
    ],
    drivers: [
      '**RPO** decides sync vs async replication: RPO = 0 across regions means a cross-region quorum on every commit (tens to hundreds of ms).',
      '**Write locality and conflict tolerance** decide the topology: active-passive, active-active with home-region ownership, or multi-writer with LWW or CRDTs.',
      '**Failover headroom**: each surviving region must absorb the failed region\'s traffic, so steady-state utilisation is capped at about 1/N of capacity per region.',
      '**Residency** constrains where replicas, backups, logs and caches may live, not just the primary.',
    ],
  },
  variants: {
    caption: 'Most products want active-active with home-region ownership; true multi-writer is reserved for data that merges.',
    columns: ['Variant', 'Writes', 'Failover', 'Conflicts', 'Use when'],
    rows: [
      ['**Backup & restore** (pilot light)', 'One region', 'Hours: restore and redeploy', 'None', 'Internal tools; RTO of hours is acceptable'],
      ['**Active-passive** (warm standby)', 'One primary region', 'Minutes, if drilled; often fails when not drilled', 'None', 'Simple apps that need a regional DR story'],
      ['**Active-active, home-region ownership**', 'Each record in its home region', 'Promote that partition\'s standby elsewhere', 'None by construction', 'User- or tenant-scoped data; the default for SaaS and consumer apps'],
      ['**Multi-writer, LWW / CRDT**', 'Any region, any record', 'Nothing to promote', 'Resolved after the fact (drops or merges)', 'Carts, presence, counters, social signals'],
      ['**Global consensus** (Spanner, CockroachDB)', 'Any region, through a quorum', 'Automatic, no data loss', 'Prevented (serialisable)', 'Money and inventory where RPO = 0; you pay a cross-region RTT per commit'],
    ],
  },
  decisions: [
    {
      title: 'Who may write a record: ownership beats conflict resolution',
      hook: 'Multi-region design is mostly the question "which region is allowed to write this key?".',
      body: [
        'With home-region ownership every record has one writer. A small, replicated directory (user or tenant → region) tells any region where to forward a write. Local users get local-latency writes; travelling users pay one cross-region hop for writes only, and their reads can still be served from a local replica if slight staleness is acceptable.',
        'Moving a user\'s home is a controlled migration: freeze writes for that user briefly, wait for the replica to catch up, flip the directory entry, then unfreeze. Doing it automatically on every trip turns a rare event into a constant source of races.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['EU user in NYC', 'US region', 'Directory', 'EU primary', 'US standby'],
        messages: [
          { from: 'EU user in NYC', to: 'US region', label: 'PUT /notes/7' },
          { from: 'US region', to: 'Directory', label: 'home(user)?' },
          { from: 'Directory', to: 'US region', label: 'EU', dashed: true },
          { from: 'US region', to: 'EU primary', label: 'forward write (+80 ms)' },
          { from: 'EU primary', to: 'US region', label: 'committed', dashed: true, tone: 'ok' },
          { from: 'EU primary', to: 'US standby', label: 'async binlog', dashed: true },
        ],
        caption: 'One writer per record: travellers pay latency, not conflicts.',
      },
      insight: 'If you cannot explain in one sentence what happens when two regions write the same key concurrently, that key needs a single owner.',
    },
    {
      title: 'Async replication: lag is your RPO, and lag is not constant',
      hook: 'The RPO you publish is the lag at the worst moment, not the median.',
      body: [
        'Cross-region replication is almost always asynchronous: a synchronous commit would add 70–90 ms (US–EU) or 150+ ms (US–Asia) to every write. Typical lag is under a second, but backfills, schema migrations, large transactions and network brownouts push it to minutes, and those are exactly the days failures happen.',
        'Treat lag as an SLO: alert on seconds behind, throttle bulk jobs that push it above the RPO, and make the failover controller lag-aware. If lag exceeds the RPO, automation stops and a human chooses between waiting and promoting with a known loss.',
      ],
      bullets: [
        'Keep the failed primary\'s unreplicated binlog tail for reconciliation; never just discard it.',
        'Fence the old primary (revoke its write role, STONITH, or bump an epoch checked by writers) before promoting, or both sides take writes.',
      ],
      insight: 'Fast detection shortens RTO. Only synchronous replication shortens RPO. Interviewers notice when candidates mix them up.',
    },
    {
      title: 'Multi-writer: LWW, CRDTs and application merges',
      hook: 'Accepting the same key in two regions means choosing which update to lose, or proving none needs to be lost.',
      body: [
        '**Last-write-wins** (DynamoDB global tables, Cassandra) keeps the version with the highest timestamp. It is simple and silently loses concurrent updates; clock skew decides the winner. **CRDTs** merge deterministically: G-counters (per-region sub-counts summed), OR-sets, LWW-registers per field, sequence CRDTs for text. They only exist for data shaped that way. **Application merges** (the Dynamo cart keeps sibling versions and unions them) push the complexity into product code.',
        'A practical pattern is mixed: one-writer ownership for the entity, CRDT fields for counters and sets inside it, and a consensus-backed store for the rare global invariant such as unique handles.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'LWW', points: ['Any type', 'Drops one update', 'Clock-dependent'], tone: 'warn' },
          { name: 'CRDT', points: ['Counters, sets, text', 'Never drops', 'Data model constrained'], tone: 'ok' },
          { name: 'Single owner', points: ['Any type', 'No conflicts', 'Remote writes pay RTT'], tone: 'info' },
        ],
      },
      insight: 'Unique constraints cannot be resolved after the fact: two regions both said "yes, username taken by you". Route those through one writer or a consensus store.',
    },
    {
      title: 'Routing and failover control',
      hook: 'The failover path must not depend on the region that is failing.',
      body: [
        'Geo-DNS (latency or geolocation records with health checks) is the common front door; TTLs of 30–60 s mean a region drains in a few minutes, though some resolvers ignore TTLs. Anycast (Global Accelerator, Cloudflare) reroutes in seconds through BGP. Either way, health checks must test a real dependency path, not just "the LB answers".',
        'Put the decision in a control plane that is spread across regions and quorum-backed (Route 53 Application Recovery Controller is built this way). In the AWS us-east-1 incident of December 2021, many teams found their failover tooling, consoles or IAM paths depended on the impaired region.',
      ],
      insight: 'Prefer static stability: pre-scaled capacity and pre-provisioned routing that only need a flag flip, not API calls that create resources during the outage.',
    },
    {
      title: 'Residency and cost are design inputs, not afterthoughts',
      hook: 'Residency covers every copy; cost scales with every byte crossing a region boundary.',
      body: [
        'Residency rules (GDPR transfer restrictions, sector regulators, customer contracts) apply to replicas, backups, logs, analytics exports, caches and support tooling. Pair regions within a jurisdiction (Ireland plus Frankfurt), keep tenant pinning in the directory, and tag every data pipeline with where it may run.',
        'Inter-region transfer is billed per GB, roughly $0.02/GB between AWS regions, on both replication and chatty cross-region RPC. A service that makes 10 cross-region calls per page multiplies latency and the bill. Keep request paths region-local and replicate state, not calls.',
      ],
      insight: 'A design review question that finds real money: "which of our calls cross a region boundary on the hot path?"',
    },
  ],
  evolution: [
    { scale: 'One region, multi-AZ', design: 'Multi-AZ database with synchronous standby, stateless app across AZs, cross-region backups.', trigger: 'A regional outage costs more than a second region, or distant users\' latency hurts conversion.' },
    { scale: 'Warm standby region', design: 'Async replica and scaled-down stack in a second region; DNS failover runbook.', trigger: 'Drills show RTO is too long or the standby keeps rotting; you want it to carry real traffic.' },
    { scale: 'Active-active, home regions', design: 'Both regions serve traffic; user/tenant directory; each partition replicated to the other region; lag-aware controller.', trigger: 'Residency demands a third jurisdiction, or a few data types need multi-writer semantics.' },
    { scale: 'N regions, mixed consistency', design: 'Cell-based regions, CRDT fields for social signals, a consensus store for global invariants, regular region evacuations.', trigger: 'Cross-region transfer and duplicated capacity dominate cost; optimise per data class.' },
  ],
  failures: [
    { name: 'Lost writes after promotion', symptom: 'After failover, users report edits from the last seconds or minutes missing.', detect: 'Replication lag at promotion time; reconciliation diff between old binlog tail and new primary.', mitigate: 'Lag-aware promotion gate, keep and replay the old tail, publish RPO per data class.' },
    { name: 'Split brain', symptom: 'Both regions accept writes for the same partition; data diverges.', detect: 'Two primaries reporting the same partition; epoch mismatch alerts.', mitigate: 'Fencing tokens or epochs checked on every write, STONITH, quorum-based leadership.' },
    { name: 'Survivor overload', symptom: 'Failover succeeds and then the surviving region falls over under double load.', detect: 'Region utilisation above 1/N of capacity at steady state; failover drill load tests.', mitigate: 'Pre-scale for N−1, load shedding by priority, static stability.' },
    { name: 'Hidden single-region dependency', symptom: 'The "healthy" region also fails because auth, config or deploy tooling lives in the dead one.', detect: 'Dependency maps; game days that block a region at the network level.', mitigate: 'Regionalise control planes, cache credentials and config locally, and test evacuation regularly.' },
    { name: 'Silent LWW data loss', symptom: 'Counters undercount, toggles flip back, carts lose items under concurrent updates.', detect: 'Conflict metrics from the store; invariant checkers on aggregates.', mitigate: 'CRDT counters and sets, or route those keys to one home region.' },
    { name: 'DNS that does not drain', symptom: 'Traffic keeps arriving at the dead region long after it was withdrawn.', detect: 'Per-region request rate after failover; resolver TTL analysis.', mitigate: 'Short TTLs, anycast front door, and client-side retry to an alternate endpoint.' },
  ],
  numbers: [
    { label: 'RTT US-East ↔ EU-West', value: '~70–90 ms' },
    { label: 'RTT US-East ↔ Asia-Pacific', value: '~150–250 ms' },
    { label: 'Async cross-region lag (typical)', value: '< 1 s', note: 'minutes during backfills or brownouts' },
    { label: 'DynamoDB global tables replication', value: '~1 s typical' },
    { label: 'Inter-region data transfer (AWS)', value: '~$0.02/GB' },
    { label: 'DNS failover time', value: '1–5 min', note: 'health-check interval × threshold + TTL' },
    { label: 'Anycast failover time', value: 'seconds', note: 'BGP withdrawal' },
    { label: 'Steady-state utilisation, 2 active regions', value: '≤ 50%', note: '≤ 66% with 3 regions' },
  ],
  capacity: {
    question: 'A notes app has 5k req/s at peak (15% writes, ~1 KB per write) and wants two active regions with cross-region replication. How much capacity per region, and what does replication cost?',
    steps: [
      'Each region must carry 100% of peak: 5k req/s. At ~2k req/s per app instance, that is 3 instances per region (6 total) rather than 3 total.',
      'Writes: 5k × 15% = 750 writes/s × ~1 KB = 0.75 MB/s per direction of replication, plus binlog overhead (×2) ≈ 1.5 MB/s.',
      'Monthly transfer: 1.5 MB/s × 2.6M s ≈ 3.9 TB, × $0.02/GB ≈ $80/month. Replication is cheap; duplicated compute is the real cost.',
      'Chatty cross-region RPC: if each read made one 20 KB cross-region call, 4,250 reads/s × 20 KB ≈ 85 MB/s ≈ 220 TB/month ≈ $4,400/month, plus 80 ms per call.',
    ],
    answer: 'Each region is sized for the full 5k req/s (about 2× the single-region compute). Replication costs tens of dollars a month; the expensive mistakes are under-sized regions and hot-path cross-region calls.',
  },
  pitfalls: [
    { trap: '"Active-active with multi-master replication" with no conflict strategy.', better: 'Name the writer for each data class: home-region owner by default, CRDT for counters and sets, consensus for global invariants.' },
    { trap: 'Quoting an RTO of seconds and an RPO of zero with async replication.', better: 'RPO equals replication lag at failure time; state it, monitor it, and gate promotion on it.' },
    { trap: 'Sizing each region for half the traffic.', better: 'Size for N−1 regions carrying the full load, or plan explicit load shedding by priority.' },
    { trap: 'Assuming failover works because it was configured.', better: 'Run evacuation drills on a schedule and measure the real RTO, as Netflix does.' },
  ],
  interview: [
    {
      q: 'Design a multi-region deployment for a collaborative notes app with users in the US and EU.',
      a: 'Active-active with home-region ownership. Geo-DNS with health checks sends users to the nearest region; app tiers are stateless and each region is sized for full load. A small replicated directory maps users to a home region, writes go to that region\'s primary, and each primary streams asynchronously to a standby in the other region. A multi-region control plane fences and promotes, gated on lag versus our 5 s RPO. Shared documents with co-editors on both continents use a CRDT for the document body.',
      followUps: ['What happens to a user travelling from Paris to New York?', 'How do you handle a document shared across regions?', 'What is your RPO and how do you enforce it?'],
      seniorSignal: 'Starts with write ownership and RPO/RTO, not with boxes; separates per-user data from cross-user data.',
    },
    {
      q: 'The EU primary fails with 45 s of replication lag. Walk through the decision.',
      a: 'Automation should stop, because 45 s is above our 5 s RPO. Options: wait for the EU primary if the failure looks transient, or promote the US standby and accept the 45 s of writes, keeping the old binlog to replay or reconcile once the EU primary is reachable. I would fence the old primary either way, communicate the data window, and then fix why lag reached 45 s (likely an unthrottled backfill).',
      followUps: ['How do you reconcile the lost tail?', 'Who makes the call at 3 a.m.?'],
      seniorSignal: 'Treats it as a business trade-off with a pre-agreed policy, and fixes the cause of the lag afterwards.',
    },
    {
      q: 'Why not just use multi-master replication everywhere?',
      a: 'Because it trades latency for conflicts. Two regions can update the same row concurrently; LWW silently drops one, and constraints like unique usernames or non-negative balances break. It also does not add write throughput, since every region applies every write. I use multi-writer only for data that merges (CRDT counters, sets) and keep a single owner for everything else.',
      followUps: ['Which data in a social app is safe for LWW?', 'How does Spanner avoid the conflict?'],
      seniorSignal: 'Explains why invariants break and mentions that multi-master does not scale writes.',
    },
    {
      q: 'How do you make sure failover actually works when you need it?',
      a: 'Exercise it: regular region evacuations in production with a gradual traffic shift, chaos tests that block a region at the network level, and dependency audits for global services that live in one region. Design for static stability, so failover is a routing change, not a provisioning event.',
      followUps: ['How often would you evacuate a region?', 'What would you measure during a drill?'],
      seniorSignal: 'Talks about drills and static stability rather than trusting configuration.',
    },
    {
      q: 'An EU customer requires that their data never leaves the EU. What changes?',
      a: 'Tenant pinning in the directory, primaries and standbys in two EU regions, and every copy (backups, logs, analytics, search indexes, caches, support exports) tagged and constrained to the EU. Cross-region features such as global search must use region-local indexes and federate queries instead of replicating data.',
      followUps: ['What about metadata such as the tenant directory itself?', 'How do you prove compliance to an auditor?'],
      seniorSignal: 'Remembers the secondary copies and designs federation instead of replication for global features.',
    },
  ],
  takeaways: [
    'Start with **RPO and RTO per data class**; they decide sync vs async and the failover policy.',
    'The key question is **who may write each record**: home-region ownership avoids conflicts by construction.',
    'Async replication means **lag is your RPO**: monitor it and gate promotion on it.',
    'Size every region for the **whole load** (N−1), and design failover as a routing change, not provisioning.',
    'Use **LWW or CRDTs** only for data that merges; global invariants need one writer or consensus.',
    'Residency covers **every copy**, and cross-region bytes cost money: keep hot paths region-local.',
    'An undrilled failover is broken: **evacuate regions regularly**.',
  ],
};

export default d;
