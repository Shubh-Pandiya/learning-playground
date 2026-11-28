import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'leader-election',
  framing: {
    clarify: [
      'What does the leader protect: **correctness** (double billing, corrupted data if two act) or only **efficiency** (duplicate work is wasteful but harmless)? That one answer decides whether a simple lock is enough.',
      'Can the protected resource check a **fencing token** on every write (our DB, our storage), or is it a third party that cannot?',
      'What failover time (RTO) and data loss (RPO) are acceptable? Seconds of unavailability and zero lost writes push towards synchronous replication.',
      'What can we assume about clocks and pauses? Can we bound clock drift, GC pauses and VM stalls, or must safety hold without timing assumptions?',
      'Is there already a consensus system we can reuse (etcd under Kubernetes, ZooKeeper next to Kafka), or would we be adding one?',
      'How many sites? With two data centres, no majority survives the loss of either; you need a third site, even if only a witness.',
    ],
    drivers: [
      '**Safety**: at most one leader\'s writes take effect, even with pauses, partitions and clock jumps.',
      '**Liveness**: failover time, set by lease or election timeouts versus the false-failover rate.',
      '**Fencing**: whether the resource can reject a deposed leader.',
      '**Topology**: voter count and placement decide which failures you survive.',
    ],
  },
  variants: {
    caption: 'Safety depends on what the resource enforces, not on how clever the election is.',
    columns: ['Variant', 'Safety basis', 'Failover', 'Split-brain risk', 'Use when'],
    rows: [
      ['**Manual failover**', 'A human checks and promotes', 'Minutes to hours', 'Low, if the runbook fences the old primary', 'Rare failures, small teams, very high cost of mistakes'],
      ['**Lease row in a SQL DB** (UPDATE … WHERE expired)', 'The DB\'s own consistency + clocks', 'Lease TTL', 'Medium; fine with a version-column fence', 'Single-region jobs already tied to that DB'],
      ['**Lease on a consensus store** (etcd lease, ZooKeeper ephemeral node, k8s Lease)', 'Raft/ZAB quorum + fencing via revision/zxid', 'Seconds (TTL)', 'Low when fenced', 'Default for "one active instance" of a service'],
      ['**Consensus inside the data system** (Raft in etcd, CockroachDB, Kafka KRaft)', 'Terms and log matching in the protocol', 'Election timeout (~1–10 s)', 'None for committed data', 'Replicated state where every write goes through the log'],
      ['**Redis lock / Redlock**', 'TTLs and timing assumptions', 'TTL', 'Real under pauses or clock jumps; no fencing token', 'Efficiency locks only (avoid duplicate work)'],
      ['**Heartbeat + self-promotion, no quorum**', 'None', 'Fast', 'High: partitions create two leaders', 'Never for anything that writes'],
    ],
  },
  decisions: [
    {
      title: 'Leases versus consensus',
      hook: 'A lease is time-bound permission; consensus is agreement. You need consensus to grant leases safely, and fencing to survive them expiring.',
      body: [
        '**Consensus** (Raft, ZAB, Paxos) makes a majority agree on an ordered log. Leadership comes from the protocol: a Raft leader wins a term with a majority of votes, and a follower that has not heard from it within the election timeout starts a new term. Any two majorities overlap, so two leaders can never both commit in the same term.',
        'A **lease** (Gray and Cheriton, 1989) grants a holder the right to act until time T without contacting anyone. It is cheap, because the holder needs no round trip per operation, but it depends on bounded clock drift: the holder must stop acting before the grantor considers the lease expired. etcd leases and ZooKeeper sessions are leases stored in a consensus system, so granting them is safe, but expiry is still timing-based.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Consensus (Raft/ZAB)', points: ['Majority agrees per term', 'Safe without timing assumptions', 'Round trip per decision', 'Liveness needs timeouts'], tone: 'ok' },
          { name: 'Lease', points: ['Holder acts until expiry', 'No round trip per action', 'Safety needs bounded drift', 'Needs a fence for pauses'], tone: 'warn' },
        ],
      },
      insight: 'Consensus protects the log. Once a leader acts on something outside the log (a DB, a file, an API), only a fencing token checked by that resource keeps a deposed leader out.',
    },
    {
      title: 'Fencing tokens: make the resource reject the old leader',
      hook: 'A leader cannot reliably know it has stopped being leader; the resource has to tell it.',
      body: [
        'A process can pause for any length of time (a GC pause, a VM migration, a stalled disk) between checking "I hold the lease" and writing. While it is paused, the lease expires and a new leader is elected. When it wakes up it writes, believing it is still the leader.',
        'Fix it with a monotonically increasing token issued with each lease (an etcd revision, a ZooKeeper zxid, a Raft term, a Chubby sequencer). Every write carries the token, and the resource rejects any token lower than the highest it has seen.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Leader A', 'Lock service', 'Leader B', 'Storage'],
        messages: [
          { from: 'Lock service', to: 'Leader A', label: 'lease, token 33' },
          { from: 'Leader A', to: 'Leader A', label: 'GC pause 40 s', tone: 'warn' },
          { from: 'Lock service', to: 'Leader B', label: 'lease expired → token 34' },
          { from: 'Leader B', to: 'Storage', label: 'write (34) ok', tone: 'ok' },
          { from: 'Leader A', to: 'Storage', label: 'write (33) rejected', tone: 'bad' },
        ],
        caption: 'Check-then-write in the leader cannot close this gap; only the resource can.',
      },
      insight: 'If the resource cannot check tokens (a third-party API, an email), make the operation idempotent or use the resource\'s own conditional write. A lock alone does not give correctness.',
    },
    {
      title: 'Split brain and quorum placement',
      hook: 'You cannot tell "the leader is dead" from "I cannot reach it", so never let one node decide.',
      body: [
        'Only a side holding a majority of voters may elect a leader, so a partition leaves at most one side able to make progress. That requires odd voter counts spread across failure domains: 3 voters in 3 zones survive one zone; 5 survive two failures. Two data centres cannot be made safe on their own: whichever holds the majority, losing that site stops everything. Add a third site, even if it only hosts a lightweight witness.',
        'The old leader must also step down by itself. When it cannot renew its lease, it must stop accepting writes before the lease could have expired elsewhere. In October 2018 a 43-second network partition at GitHub led to cross-country failover of MySQL primaries; writes had landed on both sides, and reconciling them caused about 24 hours of degraded service.',
      ],
      insight: 'Ask "after a partition heals, can both sides have accepted writes?" If yes, there is a split-brain path, however short the partition.',
    },
    {
      title: 'Why Redlock is controversial',
      hook: 'It is the canonical example of a lock that looks distributed but is still timing-dependent.',
      body: [
        'Redlock acquires the same key with a TTL on a majority of N (usually 5) independent Redis masters and treats the lock as valid for the TTL minus the time taken minus a clock-drift allowance. It removes the single Redis instance as a point of failure.',
        'Martin Kleppmann\'s 2016 critique: Redlock generates no fencing token, so a paused client still writes after expiry, and its safety relies on bounded network delay, bounded pauses and well-behaved clocks; a clock jump on one Redis node can expire a lock early and let two clients hold it. A node that restarts without persisted state can also forget a lock. Salvatore Sanfilippo (antirez) replied that the timing assumptions are reasonable in practice and that unique random values with check-and-set on the resource can substitute for tokens.',
      ],
      bullets: [
        'Efficiency lock (avoid two workers sending the same daily report): a single Redis `SET key value NX PX ttl` is enough; Redlock adds little.',
        'Correctness lock (never double-bill): use a consensus store with fencing tokens, or make the resource enforce uniqueness itself.',
      ],
      insight: 'The senior answer is not "Redlock is broken" but "it is a timing-based lock without a fence, so I use it only where two holders are harmless".',
    },
    {
      title: 'Tuning failover: fast versus false',
      hook: 'Shorter timeouts mean faster failover and more needless elections.',
      body: [
        'Failover time is detection (lease TTL or election timeout) plus election plus promotion (replaying the replica\'s backlog) plus clients finding the new leader. etcd defaults to a 100 ms heartbeat and a 1 s election timeout; Kubernetes controllers commonly use 15 s leases. Cutting the timeout below normal network jitter or GC pauses produces flapping elections, each a short write outage.',
        'Data loss on failover comes from asynchronous replication: writes acknowledged by the old primary but not yet on the new one. Semi-synchronous or quorum replication trades write latency for RPO near zero.',
      ],
      insight: 'Leader flapping is often worse than a slower failover. Set timeouts a few times above the worst normal pause, and alert on elections per hour.',
    },
  ],
  evolution: [
    { scale: 'One instance runs the cron job', design: 'Manual failover; or a lease row in the existing DB with a version column used as the fence.', trigger: 'Missed jobs when the box dies, or duplicate runs after a slow failover.' },
    { scale: 'Several services need "one active"', design: 'Leases on etcd/ZooKeeper/k8s Lease; fencing tokens passed to the resources; leaders step down when renewal fails.', trigger: 'Database primary failover by hand takes too long at 3 am.' },
    { scale: 'Stateful primary with automatic failover', design: 'Orchestrator/Patroni-style failover backed by a 3- or 5-voter quorum across zones; semi-sync replication; proxy or DNS update for clients.', trigger: 'Need for zero RPO and no client-visible rediscovery.' },
    { scale: 'Multi-region', design: 'Consensus built into the data layer (Spanner, CockroachDB, KRaft) with voters in 3+ regions, or per-region leaders with a witness region.', trigger: 'Cross-region write latency versus regional failure tolerance.' },
  ],
  failures: [
    { name: 'Split brain', symptom: 'Two nodes accept writes; data conflicts after the partition heals.', detect: 'More than one node reporting leader for the same term or epoch; divergent replication positions.', mitigate: 'Majority-only election, a witness in a third site, self-fencing on lease loss, and fencing tokens at the storage layer.' },
    { name: 'Zombie leader after a pause', symptom: 'Stale writes appear after a failover; rows overwritten with old data.', detect: 'Writes rejected for stale tokens (count them); GC pause and VM steal-time metrics.', mitigate: 'Fencing tokens enforced by the resource; leaders check their lease against a monotonic clock before each batch.' },
    { name: 'Election flapping', symptom: 'Repeated short write outages; leader changes several times an hour.', detect: 'Leader changes per hour; term number increasing rapidly.', mitigate: 'Longer election timeouts, dedicated disks for the consensus log, and fixing the pauses that trigger it.' },
    { name: 'Quorum loss', symptom: 'No leader can be elected; writes stop although some nodes are healthy.', detect: 'Healthy voters below majority; etcd "no leader" alerts.', mitigate: 'Spread voters across failure domains; replace failed voters quickly; documented, audited disaster recovery to force a new quorum.' },
    { name: 'Lost writes on async failover', symptom: 'Acknowledged writes missing after promotion.', detect: 'Replica lag at the moment of failover; reconciliation against client-side logs.', mitigate: 'Semi-sync or quorum commit, or bounding promotion to replicas within a lag threshold.' },
  ],
  numbers: [
    { label: 'Voters vs failures tolerated', value: '3 → 1, 5 → 2', note: 'majority = ⌊n/2⌋ + 1; even counts add nothing' },
    { label: 'etcd defaults', value: '100 ms heartbeat, 1 s election timeout' },
    { label: 'Kubernetes leader election (common)', value: '15 s lease, 10 s renew deadline, 2 s retry' },
    { label: 'ZooKeeper session timeout bounds', value: '2–20 × tickTime', note: '4–40 s with the usual 2 s tick' },
    { label: 'Redlock instances', value: 'N = 5, majority 3' },
    { label: 'GitHub 2018 partition', value: '43 s → ~24 h degraded', note: 'cross-site failover with writes on both sides' },
    { label: 'JVM full-GC pause (large heaps)', value: 'seconds, occasionally tens', note: 'longer than many lease TTLs' },
  ],
  capacity: {
    question: 'The orders DB (2,000 req/s, 30% writes) uses async replication with ~0.5 s lag and a 10 s leader lease. Estimate the write outage and the data at risk on a primary crash.',
    steps: [
      'Detection: up to the lease TTL, 10 s (a crash is noticed when renewal stops).',
      'Election and promotion: ~1–2 s to elect, plus replaying ~0.5 s of backlog on the replica.',
      'Client redirection: proxy or DNS update and connection re-establishment, 1–5 s.',
      'Data at risk: 600 writes/s × 0.5 s lag ≈ 300 acknowledged writes that may not have reached the replica.',
    ],
    answer: 'About 12–17 s without writes, and up to ~300 acknowledged writes at risk. To shrink RPO to zero use semi-sync replication (adds a round trip per commit); to shrink RTO, shorten the lease only as far as pauses and jitter allow.',
  },
  pitfalls: [
    { trap: '"Use a Redis SETNX lock so only one instance runs it."', better: 'Ask if two holders are harmful. If yes, use a consensus-backed lease with a fencing token that the resource checks; Redis locks are for efficiency only.' },
    { trap: '"The leader checks it still holds the lock before writing."', better: 'A pause can happen between the check and the write. Only the resource can reject the old leader, by comparing tokens.' },
    { trap: '"Two nodes, one in each DC, for HA."', better: 'Two voters tolerate no failure without split brain. Use 3 or 5 voters across 3 sites, even if one is only a witness.' },
    { trap: '"Heartbeats detect when the leader is dead."', better: 'They detect silence, which could be a partition or a pause. Decisions need a majority, and correctness needs fencing.' },
    { trap: '"Redlock is safe because it uses a majority."', better: 'A majority of TTL-based locks is still timing-dependent and has no fencing token; explain Kleppmann\'s critique and where it does not matter.' },
  ],
  interview: [
    {
      q: 'Design automatic failover for a primary database.',
      a: 'A 3- or 5-voter consensus store across zones (etcd, ZooKeeper, Consul) holds the leader lease. The primary renews it and steps down, refusing writes, if it cannot renew before expiry. On expiry, the most up-to-date replica is promoted under a new term, which is also the fencing token stored with each write or enforced by the proxy. Clients reach the primary through a proxy or service name that follows the lease. Semi-sync replication if we need zero RPO. Failover takes the lease TTL plus a few seconds.',
      followUps: ['How do you choose which replica to promote?', 'What happens to the old primary when it comes back?', 'How would two data centres change this?'],
      seniorSignal: 'Covers quorum, lease, self-fencing, storage fencing, client redirection and RPO in one design.',
    },
    {
      q: 'What is a fencing token and when is it not enough?',
      a: 'A monotonically increasing number issued with each lease (a term, zxid or etcd revision). The leader attaches it to every write, and the resource rejects anything lower than the highest it has seen, so a paused or partitioned former leader cannot overwrite newer data. It is not enough when the resource cannot check it, for example a third-party payment API or sending an email. Then the operation must be idempotent, keyed so that a duplicate is harmless.',
      followUps: ['Where does the token come from in etcd?', 'How would you add fencing to an S3 write?'],
      seniorSignal: 'Places the safety check in the resource and knows the fallback when the resource cannot help.',
    },
    {
      q: 'Is Redlock safe?',
      a: 'It depends on what the lock protects. Redlock takes TTL locks on a majority of independent Redis nodes, which survives one Redis node failing. But it issues no fencing token, and its safety rests on timing assumptions: a long GC pause, network delay or a clock jump on a Redis node can let two clients believe they hold the lock. That was Kleppmann\'s critique; antirez argued the assumptions hold in practice. For efficiency locks I would use a single Redis lock; for correctness I would use etcd or ZooKeeper with fencing, or a uniqueness constraint in the resource itself.',
      followUps: ['What would break if a Redis node restarts without persistence?', 'What is the difference between an efficiency and a correctness lock?'],
      seniorSignal: 'Gives a nuanced answer based on what the lock protects, with both sides of the debate.',
    },
    {
      q: 'Why do consensus clusters use 3 or 5 nodes and not 4?',
      a: 'A majority of 4 is 3, so 4 nodes tolerate one failure, the same as 3, while adding a member that must be replicated to. Odd sizes maximise failures tolerated per node. 5 tolerates 2 failures at the cost of more replication traffic and slightly higher commit latency, because the leader waits for the third-fastest acknowledgement. Placement matters as much as count: voters in three zones, or three regions for regional failure.',
      followUps: ['How does commit latency change with region placement?', 'What are learners or observers for?'],
      seniorSignal: 'Does the quorum arithmetic and ties it to placement and latency.',
    },
    {
      q: 'Your leader election flaps several times an hour. How do you investigate?',
      a: 'Elections start when followers miss heartbeats for an election timeout, so I look at what delays heartbeats: GC pauses or CPU starvation on the leader, slow fsync on the consensus log disk (etcd is very sensitive to disk latency), network jitter between zones. I correlate leader changes with those metrics, fix the cause (dedicated disk, heap tuning, CPU limits) and only then lengthen timeouts, accepting slower failover.',
      followUps: ['Why does disk latency affect elections?', 'What is the user-visible impact of each election?'],
      seniorSignal: 'Diagnoses through the mechanism (missed heartbeats) instead of simply raising timeouts.',
    },
  ],
  takeaways: [
    'Never let one node decide alone: leadership needs a **majority**.',
    'Consensus protects the log; **fencing tokens** protect everything outside it.',
    'A lease is time-bound permission; its safety needs bounded drift and self-fencing on expiry.',
    'Two sites cannot elect safely; add a third, even if only a witness.',
    'Redis locks and Redlock are for **efficiency**; correctness needs consensus plus fencing or idempotency.',
    'Tune timeouts above the worst normal pause; flapping is an outage too.',
  ],
};

export default d;
