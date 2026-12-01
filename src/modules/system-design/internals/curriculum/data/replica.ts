import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'replica',
  covers: ['multi-master'],
  eli5: {
    analogy: 'One head chef, several sous-chefs copying the order tickets',
    story: [
      'A busy restaurant has one **head chef** who decides every change to the menu and every order. To serve more people, the restaurant hires **sous-chefs** who keep an exact copy of the order book by reading each ticket the head chef writes. Customers who only want to look at the menu can ask any sous-chef; anyone who wants to place an order must go to the head chef.',
      'The copies are not instant. A sous-chef who is busy or far away may be a few tickets behind. If you just ordered and immediately ask that sous-chef “what did I order?”, you might be told “nothing yet”. That gap is **replication lag**.',
      'The head chef can choose how careful to be before telling a customer “your order is in”. Saying it right away is fast, but if the head chef collapses, the last tickets may be lost. Waiting until a sous-chef has copied the ticket is slower, but the order survives.',
      'If the head chef collapses, a sous-chef is promoted. The danger is that the old head chef wakes up still thinking they are in charge, and now two people take orders that disagree. Kitchens that let **several** head chefs take orders at once (multi-leader) must settle those disagreements every day, not just after an accident.',
    ],
    mapping: [
      { everyday: 'Head chef', technical: 'The **primary** (leader): the only node that accepts writes in single-leader replication.' },
      { everyday: 'Sous-chefs copying tickets', technical: '**Replicas** (standbys, followers) replaying the primary’s **write-ahead log** or binlog.' },
      { everyday: 'A sous-chef a few tickets behind', technical: '**Replication lag**: the replica’s applied log position trails the primary’s.' },
      {
        everyday: '“Order is in” only after a copy exists',
        technical: '**Synchronous or semi-synchronous** commit: the primary waits for replica acks before replying.',
      },
      { everyday: 'Promoting a sous-chef', technical: '**Failover**: a replica becomes the new primary; clients are redirected to it.' },
      { everyday: 'Two head chefs at once', technical: '**Split brain**, or by design **multi-leader** replication with conflict resolution.' },
    ],
    terms: [
      { term: 'Primary / replica', means: 'The node that accepts writes, and the nodes that copy its changes and usually serve reads.' },
      { term: 'WAL / binlog', means: 'The ordered log of changes the primary writes; replicas replay it to stay in step.' },
      {
        term: 'LSN / GTID',
        means: 'A position in the log (PostgreSQL log sequence number, MySQL global transaction id) used to say “a replica has applied up to here”.',
      },
      { term: 'Replication lag', means: 'How far a replica is behind the primary, in bytes, transactions or seconds.' },
      { term: 'RPO / RTO', means: 'How much recent data you can afford to lose in a failure (recovery point) and how long you can be down (recovery time).' },
      { term: 'Fencing', means: 'Making sure an old primary can no longer accept writes once another node has been promoted.' },
      { term: 'Conflict', means: 'Two leaders changed the same record without seeing each other’s change; something has to decide the final value.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One write and one replica read in single-leader replication',
      alt: 'The application sends a write to the primary. The primary appends it to its write-ahead log and flushes it, then streams the log record to two replicas. In synchronous mode it waits for an ack before replying OK. A later read goes to a replica, which answers from data replayed up to its current log position.',
      art: `
 app --INSERT--> PRIMARY
                  | 1 append to WAL, fsync (LSN 0/5A0)
                  | 2 stream WAL record
          +-------+--------+
          v                v
     REPLICA A         REPLICA B
     recv 0/5A0        recv 0/598  (behind)
          | 3 ack (sync / semi-sync only)
          v
 app <--4 OK-- PRIMARY
 later: app --SELECT--> REPLICA B
        5 replays WAL in order, answers from 0/598
          -> may not show the INSERT yet (lag)
`,
    },
    layers: [
      {
        layer: 'Disk',
        detail:
          'Every change is first written to the primary’s log (PostgreSQL WAL, MySQL binlog plus InnoDB redo). Replication ships that log, so the primary must keep log segments until every replica that needs them has received them: by replication slots, `wal_keep_size` or an archive. Otherwise a slow replica must be rebuilt from a new base backup.',
      },
      {
        layer: 'Network',
        detail:
          'Replicas hold a long-lived streaming connection to the primary (or to an upstream replica in cascading setups). In-region round trips are typically well under a few milliseconds; cross-region round trips are tens of milliseconds, which every synchronous commit pays at least once.',
      },
      {
        layer: 'Protocol',
        detail:
          'The primary sends log records in order; the replica reports its received, flushed and replayed positions back. PostgreSQL shows these in `pg_stat_replication` (`sent_lsn`, `write_lsn`, `flush_lsn`, `replay_lsn`); MySQL tracks GTID sets. Comparing positions tells you whether lag is in the network or in replay.',
      },
      {
        layer: 'CPU',
        detail:
          'Replay is often less parallel than the primary’s original work (PostgreSQL replays physical WAL in one startup process; MySQL replicas can use parallel applier workers). A burst of writes or a huge single transaction can therefore make replicas fall behind even when the network is fine.',
      },
      {
        layer: 'Control plane',
        detail:
          'Something must decide when the primary is dead and which replica to promote: a human, or a manager such as Patroni (with etcd, Consul or ZooKeeper), orchestrator for MySQL, or the managed service. It also has to redirect clients (DNS, proxy, service discovery) and fence the old primary.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Topologies: who may accept writes',
      intro:
        'The first question in any replication design is how many nodes accept writes for the same record. One leader keeps ordering simple; several leaders buy local writes and availability at the price of conflicts; no leader at all moves the work to quorums and repair; consensus makes a group behave like one leader that survives failures.',
      strategies: [
        {
          name: 'Single-leader (primary-replica) replication',
          plain: 'One node takes all writes and streams its change log to read-only copies.',
          how: [
            'Clients send every write to the primary, which orders them in its log.',
            'Replicas stream the log and replay it in the same order, so they pass through the same states, only later.',
            'Reads can go to the primary (fresh) or to replicas (scaled out, possibly stale).',
            'If the primary fails, one replica is promoted and the others follow it.',
          ],
          diagram: {
            title: 'Single leader with read replicas',
            alt: 'All writes go to one primary. The primary streams its log to three replicas. Reads are spread over the replicas. Each replica has a slightly different lag.',
            art: `
   writes                 reads
     |              +-------+-------+
     v              v       v       v
 +---------+   +-------+ +-------+ +-------+
 | PRIMARY |-->| rep 1 | | rep 2 | | rep 3 |
 |  (log)  |-->| 5 ms  | | 40 ms | | 2 s!  |
 +---------+-->+-------+ +-------+ +-------+
     one order of writes; replicas lag by different amounts
`,
          },
          pros: [
            'No write conflicts: one node decides the order of all changes.',
            'Simple to reason about; supported by every mainstream relational database.',
            'Read capacity scales by adding replicas.',
          ],
          cons: [
            'Write throughput is capped by one machine.',
            'Replica reads can be stale; failover needs care to avoid losing or duplicating writes.',
            'Writers far from the primary pay a cross-region round trip.',
          ],
          useCases: ['Most OLTP apps on PostgreSQL or MySQL with read-heavy traffic.', 'Offloading reports and backups to a replica.'],
          avoidWhen: 'Writes exceed what one primary can absorb, or users in several regions need low-latency local writes.',
        },
        {
          name: 'Multi-leader (multi-master) replication',
          plain: 'Several nodes, often one per region, accept writes and send their changes to each other.',
          how: [
            'Each leader commits locally and replies at once, then replicates asynchronously to the other leaders.',
            'Two leaders can change the same row in the same window; each later receives the other’s change.',
            'A conflict rule decides the outcome: **last-writer-wins** by timestamp, a merge function, or keeping both versions for the app.',
            'Products differ: DynamoDB global tables resolve concurrent writes to an item by latest timestamp; Galera instead certifies transactions and aborts the loser (next group).',
          ],
          diagram: {
            title: 'Two leaders, one row, one silent loss',
            alt: 'A user in Europe sets the price to 10 on the EU leader while a user in the US sets it to 12 on the US leader. Both replicate. Last-writer-wins keeps the value with the later timestamp, 12, and the EU edit disappears without an error.',
            art: `
 EU leader                     US leader
 t=100 set price=10            t=130 set price=12
   |  OK to user                 |  OK to user
   +------- replicate --------->x|  (both changed
   |x<------ replicate ----------+   the same row)
 LWW: keep later ts (130)  ->  price = 12 everywhere
 EU user's edit is gone; nobody got an error
 with clock skew, "later" may not even be later
`,
          },
          pros: [
            'Local-latency writes in every region.',
            'A region can keep writing while it is cut off from the others.',
            'No single primary to fail over for writes.',
          ],
          cons: [
            'Conflicts are a normal case, not an edge case: LWW silently drops edits (the lab: about 17% of edit pairs at 80 ms delay).',
            'Invariants that span rows (unique usernames, stock never below zero, balances) cannot be checked by one leader alone.',
            'Clock skew decides LWW winners; auto-increment keys, triggers and schema changes need special care.',
            'Topology loops and replication breaks are hard to detect and repair.',
          ],
          useCases: [
            'Per-user data that is rarely edited from two places at once (preferences, carts) with LWW or merge.',
            'Offline-first or collaborative apps that use CRDTs or explicit merges.',
            'Global tables where each record is written mostly in one region (see home region).',
          ],
          avoidWhen: 'The data has cross-row invariants or money in it, or you cannot define a merge for every conflicting write.',
        },
        {
          name: 'Conflict avoidance with a home region per record',
          plain: 'Every record has one home leader, so writes for that record always go to the same place even in a multi-region setup.',
          how: [
            'Pick a home for each record, such as the user’s signup region, stored with the record or derived from its key.',
            'The routing layer sends every write for that record to its home leader; other regions forward or proxy.',
            'Reads can be served locally from replicas of every home.',
            'Moving a home (user relocates) is a controlled operation: freeze writes, wait for replication, switch the home.',
          ],
          diagram: {
            title: 'Different records, different leaders',
            alt: 'User A lives in the EU and user B in the US. Writes for A always go to the EU leader and writes for B to the US leader, even when A travels. Both regions hold read replicas of both, so there are no concurrent writes to the same record.',
            art: `
 user A (home=EU)            user B (home=US)
   | write, even from US       | write
   v                           v
 +-----------+   async   +-----------+
 | EU leader |---------->| US replica|  of A's rows
 | US replica|<----------| US leader |
 +-----------+   async   +-----------+
  of B's rows
 each row has exactly one writer -> no conflicts to resolve
`,
          },
          pros: [
            'Keeps most of the latency benefit of multi-region while avoiding write conflicts (lab: 0 by design).',
            'Each record still has one ordering of writes, so normal transactions work per home.',
          ],
          cons: [
            'Users writing from far away pay a cross-region round trip.',
            'A home region outage blocks writes for its records until they are re-homed.',
            'Data touching records from two homes needs a cross-region transaction or a saga.',
          ],
          useCases: ['Per-tenant or per-user SaaS data in several regions.', 'Data residency rules that keep a record’s master copy in one region.'],
          avoidWhen: 'A single record is genuinely edited from many regions at once (a shared global counter or document).',
        },
        {
          name: 'Leaderless (quorum) replication',
          plain: 'Any replica accepts reads and writes; the client waits for enough replicas to agree.',
          how: [
            'Each key is stored on N replicas; a coordinator sends the write to all N and waits for W acks.',
            'A read asks R replicas and returns the newest version; R + W > N makes the read and write sets overlap.',
            'Replicas that missed writes are fixed by read repair, hinted handoff and anti-entropy repair.',
          ],
          diagram: {
            title: 'N = 3, W = 2, R = 2',
            alt: 'A write reaches replicas A and B but not C. A read asks B and C; B has the new version, so the newest value wins and C is repaired.',
            art: `
 write v2:  A ok   B ok   C (missed)    W=2 met
 read:             B v2   C v1          R=2
                    \\     /
                  newest = v2 -> return v2
                  repair C with v2 in background
`,
          },
          pros: ['No failover step: losing one replica does not stop reads or writes.', 'Consistency is tunable per request.'],
          cons: ['Concurrent writes still need LWW or version vectors; R + W > N is not linearizability.', 'Repair is ongoing operational work.'],
          useCases: ['Cassandra and Dynamo-style stores for high-volume, always-writable data.'],
          avoidWhen: 'You need multi-row transactions or strict ordering; see the NoSQL curriculum for the details of quorums.',
        },
        {
          name: 'Consensus-based replication (Raft or Paxos groups)',
          plain: 'A group of replicas elects one leader and commits each write only when a majority has stored it.',
          how: [
            'Replicas elect a leader with terms (epochs); the leader appends entries to its log.',
            'An entry is committed once a majority of the group has it, so any future leader must have it too.',
            'A group of 5 keeps working with 2 members down; with 3 down it stops instead of returning wrong answers (Raft site).',
          ],
          diagram: {
            title: 'Majority commit in a 5-node group',
            alt: 'The leader sends an entry to four followers. Two followers ack, which with the leader makes three of five, a majority, so the entry is committed. Two slow or failed followers do not block the commit.',
            art: `
            LEADER (term 7)
   +------+----+----+------+
   v      v         v      v
  F1 ok  F2 ok     F3 --  F4 --  (slow / down)
  leader + F1 + F2 = 3 of 5 = majority -> COMMIT
  a new leader must win votes from a majority,
  so it always holds every committed entry
`,
          },
          pros: [
            'Automatic failover without losing committed writes and without split brain by construction.',
            'Leader election and replication are one well-studied algorithm.',
          ],
          cons: [
            'Every write waits for a majority round trip; across regions that is tens of milliseconds.',
            'Needs an odd number of members spread over at least three failure domains.',
          ],
          useCases: [
            'Coordination stores (etcd, ZooKeeper-style) and the metadata behind HA managers.',
            'Distributed SQL databases that run one consensus group per shard.',
          ],
          avoidWhen: 'You only have two sites, or write latency budgets cannot absorb a majority round trip.',
        },
        {
          name: 'Certification-based multi-master (Galera)',
          plain: 'Every node accepts transactions, and at commit time all nodes agree, in the same order, which conflicting transaction wins.',
          how: [
            'A transaction runs optimistically on one node without talking to the others.',
            'At `COMMIT`, its write-set (changed rows and their keys) is broadcast to all nodes in one global total order.',
            'Each node runs the same deterministic certification test; if the write-set conflicts with one ordered earlier, the transaction is rolled back.',
          ],
          diagram: {
            title: 'Two nodes commit the same row',
            alt: 'Node 1 and node 2 both update row 7 and try to commit. Group communication orders node 1’s write-set first. Every node certifies node 1’s write-set as OK and node 2’s as a conflict, so node 2’s transaction is rolled back and its client must retry.',
            art: `
 node1: UPDATE row 7, COMMIT --+
 node2: UPDATE row 7, COMMIT --+--> total order:
                                    #41 node1 ws(row7)
                                    #42 node2 ws(row7)
 every node certifies:  #41 OK -> apply
                        #42 conflicts with #41 -> ROLLBACK
 node2's client sees the rollback and must retry
`,
          },
          pros: ['No lost updates: conflicts become visible errors instead of silent overwrites.', 'Any node can take writes and nodes stay closely in step.'],
          cons: [
            'Hot rows written on several nodes cause certification abort storms; route writes for a hot table to one node.',
            'Commit latency includes a group round trip; usually kept within one region or close sites.',
          ],
          useCases: ['MariaDB or MySQL clusters that need fast node failover inside one region, often used with a single writer at a time.'],
          avoidWhen: 'Nodes are far apart, or the workload hammers a few hot rows from many nodes.',
        },
        {
          name: 'Cascading replication',
          plain: 'Some replicas copy from another replica instead of from the primary, forming a tree.',
          how: [
            'The primary streams to a small number of first-tier replicas.',
            'Each relay streams the same log onward to downstream replicas, for example in another region.',
            'PostgreSQL supports this natively: a standby can relay WAL to other standbys.',
          ],
          diagram: {
            title: 'A relay per region',
            alt: 'The primary in region one streams to a local replica and to one relay replica in region two. The relay streams to three replicas in region two, so only one stream crosses the region link.',
            art: `
 region 1                     region 2
 PRIMARY --+--> rep (local)
           |
           +=== 1 stream ===> RELAY --+--> rep a
                                      +--> rep b
                                      +--> rep c
 cross-region bandwidth: 1 copy of the log, not 4
`,
          },
          pros: ['Fewer connections and less outbound bandwidth on the primary.', 'Only one copy of the log crosses an expensive link.'],
          cons: [
            'Downstream replicas add the relay’s lag to their own.',
            'If the relay fails, its children must be re-pointed; in PostgreSQL cascading is asynchronous, so synchronous settings do not cover downstream standbys.',
          ],
          useCases: ['Many read replicas in a remote region.', 'Reducing load on a busy primary that feeds a dozen replicas.'],
          avoidWhen: 'You have two or three replicas in one region; the extra hop only adds lag.',
        },
      ],
    },
    {
      name: 'Acknowledgement modes: when is a write “done”?',
      intro:
        'The ack mode decides what the client’s “OK” means, so it sets your **RPO** (how much acknowledged data a primary crash can lose) and adds to every commit’s latency. Interviewers expect you to compare async, sync, semi-sync and quorum commit and say which one you would pick per workload.',
      strategies: [
        {
          name: 'Asynchronous replication',
          plain: 'The primary commits locally, replies OK, and ships the change to replicas afterwards.',
          how: [
            'Commit = local log flush only; the client gets OK immediately.',
            'Replicas receive and replay the log in the background, typically milliseconds behind, sometimes much more.',
            'On a primary crash, anything not yet received by the promoted replica is lost.',
          ],
          diagram: {
            title: 'OK before any copy exists',
            alt: 'The client writes to the primary, which flushes locally and replies OK. Shipping to the replica happens afterwards. If the primary crashes in between, the replica never sees the write, though the client was told it succeeded.',
            art: `
 client --W--> PRIMARY  fsync  --OK--> client   (~1 ms)
                  |
                  +-- later --> REPLICA
 crash here? ---^
 the write was acked but the replica never got it
 lab: ~15 acked writes lost per crash after a burst
`,
          },
          pros: ['Lowest commit latency; replicas being slow or down never block writes.', 'Works across regions without slowing the primary.'],
          cons: ['Non-zero RPO: acknowledged writes can be lost on failover.', 'Lag is unbounded under load, so replica reads can be very stale.'],
          useCases: [
            'Read replicas and cross-region disaster-recovery copies.',
            'Workloads where losing the last second of writes on a rare crash is acceptable.',
          ],
          avoidWhen: 'An acknowledged write must survive the loss of the primary (payments, orders).',
        },
        {
          name: 'Synchronous replication',
          plain: 'The primary does not say OK until the named replicas have the change too.',
          how: [
            'In PostgreSQL, list standbys in `synchronous_standby_names`; commits wait for their confirmation.',
            '`synchronous_commit` chooses how far the standby must get: `remote_write` (received), `on` (flushed to disk) or `remote_apply` (replayed, visible to reads).',
            'The minimum extra wait is one primary-standby round trip; read-only transactions do not wait.',
          ],
          diagram: {
            title: 'Commit waits for the standby',
            alt: 'The client writes to the primary. The primary flushes locally and sends the record to the synchronous standby, waits for its ack, then replies OK. If the standby is down, the commit waits.',
            art: `
 client --W--> PRIMARY --log--> SYNC STANDBY
                  |   <--ack--  (flushed)
                  v
 client <--OK--  after local fsync AND standby ack
 standby down? -> commits wait (writes stall)
`,
          },
          pros: [
            'Zero RPO for the listed standbys: a promoted sync standby has every acknowledged commit.',
            '`remote_apply` also gives read-your-writes on that standby.',
          ],
          cons: [
            'Every commit pays the round trip; across regions this can dominate latency.',
            'With one sync standby, losing it stops writes unless something reconfigures the setting.',
          ],
          useCases: ['A same-region standby for zero-loss failover of critical data.'],
          avoidWhen: 'You have exactly one standby and cannot tolerate writes stalling when it is down.',
        },
        {
          name: 'Semi-synchronous replication',
          plain: 'The primary waits until at least one replica has **received** the change, but gives up waiting after a timeout.',
          how: [
            'MySQL and MariaDB semi-sync: the primary waits for one replica to ack that the event is in its relay log (received, not applied).',
            'The wait point matters: `AFTER_SYNC` waits for the ack before the storage engine commit; `AFTER_COMMIT` commits first and then waits, so other sessions can see a commit that is not yet on a replica.',
            'After `rpl_semi_sync_master_timeout`, the primary falls back to asynchronous replication and `Rpl_semi_sync_master_no_times` increases.',
          ],
          diagram: {
            title: 'Wait for one ack, up to a timeout',
            alt: 'The primary sends a transaction to two replicas and waits for the first ack. Replica one acks in 2 ms so the client gets OK. If no replica acks before the timeout, the primary switches to asynchronous mode and keeps committing.',
            art: `
 PRIMARY --tx--> rep1 (ack 2 ms)   rep2 (slow)
    | waits for the FIRST ack only
    v
 OK to client at ~2 ms
 no ack within timeout (e.g. 500 ms)?
    -> fall back to ASYNC, keep committing
    -> RPO is no longer zero until acks resume
`,
          },
          pros: [
            'Near-zero loss on failover in normal operation while staying available when replicas are slow.',
            'Waiting for the first of several replicas hides one slow replica (lab: avg 1.5 ms vs 2.2 ms for all replicas).',
          ],
          cons: [
            'The fallback to async is silent unless you alert on it; RPO quietly becomes non-zero.',
            'Received is not applied: the acking replica may still be behind for reads.',
            'Failover must promote the replica that acked, or the most advanced one, to keep the benefit.',
          ],
          useCases: [
            'GitHub enabled semi-sync to local-datacenter replicas with a 500 ms timeout.',
            'MySQL primaries that want loss-free failover without risking write stalls.',
          ],
          avoidWhen: 'You need a hard zero-RPO rule even during replica outages; use synchronous or quorum commit with enough standbys.',
        },
        {
          name: 'Quorum commit (any k of n standbys)',
          plain: 'The primary waits for any k of n standbys, so one slow or dead standby does not block commits.',
          how: [
            "PostgreSQL: `synchronous_standby_names = 'ANY 1 (s1, s2)'` waits for any one of the two; `FIRST 1 (s1, s2)` waits for s1 and uses s2 only as a fallback.",
            'Place standbys in different zones so that the k acks come from different failure domains.',
            'On failover, promote a standby that is known to have all acknowledged commits (the most advanced one).',
          ],
          diagram: {
            title: 'ANY 1 of 2',
            alt: 'The primary sends each commit to standby one in zone B and standby two in zone C. Whichever acks first lets the commit complete. If zone C is down, standby one alone still satisfies ANY 1.',
            art: `
 PRIMARY (zone A)
   +--> s1 (zone B) ack 1.2 ms  <- first ack wins
   +--> s2 (zone C) ack 2.8 ms
 commit OK after ANY 1 ack
 zone C down -> s1 still acks -> writes continue
 both down   -> writes wait (no silent async)
`,
          },
          pros: ['Zero RPO with tolerance for one standby failure.', 'Latency follows the fastest standby rather than the slowest.'],
          cons: ['Needs at least three database nodes.', 'Failover tooling must know which standbys are safe to promote.'],
          useCases: ['Primary plus two standbys across three zones, managed by Patroni or a cloud service.'],
          avoidWhen: 'You only run one standby; it is then the same as synchronous replication.',
        },
      ],
    },
    {
      name: 'What gets shipped: physical, logical and statement logs',
      intro:
        'Replication can copy disk-level changes, row-level changes or the SQL statements themselves, or it can skip copying data and share storage. The choice decides whether replicas must be identical copies, whether you can replicate across versions and which features (DDL, sequences) need extra work.',
      strategies: [
        {
          name: 'Physical (WAL block) streaming replication',
          plain: 'Replicas receive the exact byte-level changes the primary made to its data pages.',
          how: [
            'The standby connects with a replication user and streams WAL records as they are written.',
            'It replays them into a byte-identical copy of the whole cluster (all databases, indexes and settings that live in data files).',
            'A replication slot tells the primary which WAL the standby still needs.',
          ],
          diagram: {
            title: 'Byte-for-byte copy',
            alt: 'The primary’s WAL records describe changes to specific pages. The standby replays them onto the same pages, so its data directory matches the primary’s.',
            art: `
 PRIMARY WAL: "page 812 of table orders: bytes ..."
          |   stream (slot "standby1")
          v
 STANDBY replays onto page 812  -> identical cluster
 same major version, same architecture, all databases
`,
          },
          pros: ['Simple and complete: everything is replicated, including indexes and DDL.', 'Low overhead and the standard basis for failover.'],
          cons: ['Same major version and platform only, so it cannot do a major-version upgrade.', 'All or nothing: you cannot pick tables.'],
          useCases: ['HA standbys and read replicas in PostgreSQL.'],
          avoidWhen: 'You need to replicate a subset of tables, change schema on the copy, or move between major versions.',
        },
        {
          name: 'Logical (row-based) replication',
          plain: 'The primary publishes row changes (insert, update, delete) per table, and subscribers apply them as normal writes.',
          how: [
            'PostgreSQL: `CREATE PUBLICATION` on the source and `CREATE SUBSCRIPTION` on the target; MySQL uses row-based binlog events.',
            'Subscribers can have different indexes, extra tables or a newer major version.',
            'Schema changes (DDL) and ongoing sequence values are not replicated by PostgreSQL logical replication; you apply them yourself.',
          ],
          diagram: {
            title: 'Row changes to a different server',
            alt: 'The source decodes its WAL into row changes for the published tables. The subscriber, which may run a newer version with different indexes, applies them as normal inserts, updates and deletes.',
            art: `
 SOURCE (v15)  publication "orders_pub"
   WAL -> decode -> INSERT orders(id=9, ...)
                    UPDATE orders SET status=...
          |
          v
 SUBSCRIBER (v17)  applies rows, own indexes
 DDL? not shipped -> apply schema changes by hand
`,
          },
          pros: ['Cross-version upgrades, table subsets and feeding other systems (change data capture).', 'Subscriber stays writable for other tables.'],
          cons: ['DDL and sequences need manual handling; a schema mismatch stops apply until fixed.', 'More overhead per change; large transactions can lag.'],
          useCases: ['Near-zero-downtime major upgrades and migrations.', 'Streaming changes into analytics or search systems.'],
          avoidWhen: 'You just need an exact HA copy; physical replication is simpler.',
        },
        {
          name: 'Statement-based replication',
          plain: 'The primary ships the SQL statements it ran, and replicas run the same statements again.',
          how: [
            'MySQL and MariaDB can log statements (`binlog_format=STATEMENT`), rows (`ROW`) or a mix (`MIXED`).',
            'Replicas execute each statement in the same order.',
            'Non-deterministic statements (using `UUID()`, `RAND()`, `SYSDATE()` or a `LIMIT` whose row set cannot be predicted) are flagged as unsafe because a replica can get a different result.',
          ],
          diagram: {
            title: 'Same statement, different result',
            alt: 'The primary runs a delete with a limit but no order. The replica runs the same statement but picks different rows, so the two diverge silently.',
            art: `
 PRIMARY:  DELETE FROM jobs WHERE done=1 LIMIT 10
           -> deletes rows 3,5,8,...
 binlog:   the same text
 REPLICA:  DELETE FROM jobs WHERE done=1 LIMIT 10
           -> may delete rows 4,5,9,...  (diverged)
`,
          },
          pros: ['Small log for statements that touch many rows.', 'Readable log for auditing.'],
          cons: ['Silent divergence on non-deterministic statements.', 'Replica must redo the full work of every statement.'],
          useCases: ['Legacy MySQL setups; `MIXED` falls back to row events for unsafe statements.'],
          avoidWhen: 'Almost always for new systems; prefer row-based logs.',
        },
        {
          name: 'Shared-storage replication (Aurora-style)',
          plain: 'Writer and readers share one distributed storage volume, so readers do not copy data, only cache updates.',
          how: [
            'Amazon Aurora replicates writes synchronously to six storage nodes across Availability Zones.',
            'Up to 15 Aurora Replicas read the same cluster volume as the writer, so adding one does not copy the data.',
            'Replica lag is usually much less than 100 ms (AWS docs); on writer failure a reader is promoted.',
          ],
          diagram: {
            title: 'One volume, many readers',
            alt: 'One writer and three readers sit above a shared cluster volume kept as six copies across Availability Zones. The writer sends its log to the storage layer; readers read the same volume.',
            art: `
  WRITER        reader 1   reader 2   reader 3
    | log          ^          ^          ^  reads
    v              |          |          |
 +------------- shared cluster volume -------------+
 |  6 storage copies spread over Availability Zones |
 +-------------------------------------------------+
 no data copy per reader; still one writer
`,
          },
          pros: ['Adding a reader does not copy the data set.', 'Low reader lag and fast promotion without data loss in the volume.'],
          cons: ['Tied to one managed service and its pricing.', 'Still one writer per cluster.'],
          useCases: ['Read-heavy MySQL or PostgreSQL workloads on AWS that want quick reader scaling.'],
          avoidWhen: 'You need multi-cloud portability or multiple writers for the same data.',
        },
      ],
    },
    {
      name: 'Reading from replicas without surprising users',
      intro:
        'Replica reads are where users notice replication. The classic bugs are “I saved it and it vanished” (read-your-writes) and “the list went back in time” (monotonic reads). Each fix trades some freshness, latency or primary load; name the consistency property you need before picking one.',
      strategies: [
        {
          name: 'Read-your-writes with a commit position token',
          plain: 'After a write, remember the log position it reached, and only read from a replica that has replayed at least that far.',
          how: [
            'After committing, read the primary’s position: `SELECT pg_current_wal_insert_lsn()` in PostgreSQL, or the GTID of the transaction in MySQL.',
            'Store it in the user’s session or a cookie, or pass it through the connection pooler.',
            "Before reading, check the replica’s replay position and wait or route elsewhere; recent PostgreSQL versions offer `WAIT FOR LSN '...'` on the standby.",
            'Cheaper fallback: send the user’s reads to the primary for a short window (for example 2 s) after a write.',
          ],
          diagram: {
            title: 'Token carried with the session',
            alt: 'The user saves a profile; the primary commits at LSN 0/9F0 and the app stores that token in the session. On the next read the app asks a replica whose replay is at 0/9E8, sees it is behind, waits until it reaches 0/9F0, then reads.',
            art: `
 save  -> PRIMARY commit, LSN 0/9F0
          session.token = 0/9F0
 read  -> REPLICA replay 0/9E8 < token
          WAIT FOR LSN '0/9F0'  (or try another / primary)
          replay 0/9F0 >= token -> SELECT -> fresh data
 lab: random replica ~10% stale -> token 0% stale
      (p99 extra wait 1.8 s when a replica lags)
`,
          },
          pros: ['Users see their own changes while most reads stay on replicas.', 'Only the user who wrote pays a wait, and only when the replica is behind.'],
          cons: [
            'Token plumbing through sessions, devices and services.',
            'A lagging replica turns into read latency unless you time out and fall back to the primary.',
            'Covers your own writes only, not other users’ writes.',
          ],
          useCases: ['Profile edits, settings pages, posting a comment and reloading the thread.'],
          avoidWhen: 'All reads must see everyone’s latest writes; read from the primary or a synchronous `remote_apply` standby.',
        },
        {
          name: 'Monotonic reads with sticky replica routing',
          plain: 'Send all of one user’s (or one request flow’s) reads to the same replica so data does not appear to go back in time.',
          how: [
            'Hash a stable id (user id, or a per-request id) to pick one replica from the list.',
            'A single replica only moves forward, so while it stays up successive reads do not see older data than before.',
            'Shopify did this in a forked ProxySQL: a `consistent_read_id` comment in the query is hashed (weighted) to a replica.',
          ],
          diagram: {
            title: 'Random vs sticky',
            alt: 'With random routing, a user reads from a fresh replica, then from a lagging one, and sees data disappear. With hashing, the same user always reads from replica two, whose data only moves forward.',
            art: `
 random:  read1 -> rep1 (t=5.0 s)  sees comment
          read2 -> rep3 (t=3.1 s)  comment gone!
 sticky:  hash(user 42) % 3 = 2
          read1 -> rep2 (t=4.2 s)
          read2 -> rep2 (t=4.4 s)  only forward
 lab: random 16.7% of users saw time go backwards,
      sticky 1.3% (only when their replica was down)
`,
          },
          pros: ['Cheap: no tokens, no waits.', 'Removes the most confusing anomaly for paginated or refreshed views.'],
          cons: [
            'Does not give read-your-writes; it only stops going backwards.',
            'When the chosen replica fails or the list changes, users are remapped and can see an older replica.',
            'Hot users can overload one replica.',
          ],
          useCases: [
            'Feeds, dashboards and admin lists that refresh often.',
            'Shopify’s MySQL replica reads, where a request’s related queries share one `consistent_read_id`.',
          ],
          avoidWhen: 'Users must see their own writes immediately; combine with a token or primary reads.',
        },
        {
          name: 'Lag-aware routing (bounded staleness)',
          plain: 'Only send reads to replicas whose lag is below a limit, and fall back to the primary when none qualify.',
          how: [
            'Measure lag continuously, ideally with a heartbeat row written by the primary every second and read on each replica.',
            'The proxy or driver removes replicas above a threshold (for example 1 s) from the read pool.',
            'If every replica is over the limit, send reads to the primary with a rate limit, or serve an explicit “data may be delayed” response.',
          ],
          diagram: {
            title: 'Pool filtered by lag',
            alt: 'A proxy checks the lag of three replicas: 0.2 s, 0.4 s and 9 s. It only routes reads to the first two. If all three exceeded the limit, reads would go to the primary.',
            art: `
 heartbeat lag:  rep1 0.2 s   rep2 0.4 s   rep3 9 s
 limit = 1 s
 proxy pool  =  [rep1, rep2]       rep3 drained
 all over limit? -> primary (rate-limited) or degrade
`,
          },
          pros: ['Caps how stale any replica read can be.', 'Protects users from one badly lagging replica.'],
          cons: [
            'A lag spike on all replicas can push all reads onto the primary and overload it.',
            'Lag numbers are themselves delayed; the cap is approximate.',
          ],
          useCases: ['Search results, catalog pages and reports that tolerate seconds of staleness but not minutes.'],
          avoidWhen: 'You need read-your-writes for a specific user; bounded staleness alone does not provide it.',
        },
      ],
    },
    {
      name: 'Failover and switchover',
      intro:
        'Promotion is the riskiest moment in replication: you must detect a real failure, pick a replica that has the acknowledged writes, stop the old primary from accepting writes and move clients, all within seconds. A planned switchover is the same steps done slowly and safely.',
      strategies: [
        {
          name: 'Automated failover with fencing and a witness',
          plain: 'A manager watches the primary, and when a majority agrees it is gone, promotes the best replica and cuts the old primary off.',
          how: [
            'Several observers check the primary; a decision needs a majority (for example orchestrator/raft, or Patroni holding a leader key in etcd, Consul or ZooKeeper).',
            'Choose the most advanced replica (highest received LSN or GTID set), or the synchronous one.',
            '**Fence** the old primary: revoke its leader lease so it demotes itself, block it in the proxy, or power it off (STONITH).',
            'Move clients: update service discovery or the proxy, or let drivers find the writable host (libpq `target_session_attrs=read-write`).',
          ],
          diagram: {
            title: 'Three voters, one promotion',
            alt: 'Three managers in three sites watch the primary in site A. Site A is cut off. The managers in B and C form a majority, promote the replica in B and fence the old primary, which cannot renew its lease and stops taking writes.',
            art: `
 site A          site B          site C (witness)
 PRIMARY  x====x REPLICA         manager
 manager         manager
   |               |  B + C = 2 of 3 votes
   | lease lost    v
   | -> demote   PROMOTE B, publish new endpoint
   v
 old primary refuses writes (fenced)
`,
          },
          pros: [
            'Recovery in seconds without a human (GitHub reported typical outages of 10-13 s).',
            'Majority voting stops one cut-off site from promoting on its own.',
          ],
          cons: [
            'False positives (a slow network or GC pause) cause needless failovers.',
            'With async replication, the promoted replica may not have the last acknowledged writes.',
            'Needs a third failure domain; two sites alone cannot vote safely.',
          ],
          useCases: ['Patroni-managed PostgreSQL, orchestrator-managed MySQL, managed services (RDS Multi-AZ, Aurora).'],
          avoidWhen: 'You cannot fence the old primary or run a third voter; prefer a manual, checked promotion.',
        },
        {
          name: 'Planned switchover (zero-loss handover)',
          plain: 'For maintenance, hand the primary role to a replica in a controlled order so that no write is lost.',
          how: [
            'Pick a target replica and check it is fully caught up.',
            'Stop writes on the old primary (read-only mode or drain the proxy), wait for the target to replay the final position.',
            'Promote the target, move clients, and turn the old primary into a replica of it (`pg_rewind` can resync a diverged old primary in PostgreSQL).',
          ],
          diagram: {
            title: 'Switchover in order',
            alt: 'Step one sets the old primary read-only. Step two waits until the replica has replayed the last position. Step three promotes the replica. Step four points clients to it. Step five turns the old primary into a replica.',
            art: `
 1 old PRIMARY -> read-only        (writes pause)
 2 wait: replica replay == primary final LSN
 3 promote replica -> NEW PRIMARY
 4 move clients (DNS / proxy / discovery)
 5 old primary -> replica of new one (pg_rewind)
 write pause: typically seconds
`,
          },
          pros: ['No data loss and a predictable, short write pause.', 'Rehearses the failover path regularly so it works when needed.'],
          cons: ['Still a brief write outage.', 'Long-running transactions on the old primary must be drained or killed first.'],
          useCases: ['OS patching, instance resizing, moving the primary to another zone.'],
          avoidWhen: 'The primary is already dead; use the failover procedure.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Acknowledged writes lost on async failover',
      plain:
        'The primary told clients “OK”, crashed before shipping those writes, and the promoted replica never had them. They are gone, or worse, come back later when someone inspects the old primary.',
      symptom:
        'Orders or messages that users have confirmation emails for are missing after a failover; IDs are reused because the new primary’s sequence is behind the old one.',
      detect:
        'Record the old primary’s last flushed LSN/GTID (from its disk if it comes back) and the promoted replica’s position; any gap is lost data. Alert on failovers where the promoted replica’s lag was above zero at the time of promotion.',
      prevent:
        'Use quorum or semi-sync commit for data that must survive (and alert on semi-sync fallback); make the failover manager promote the most advanced replica; for async, define and accept an RPO in seconds.',
      fix: 'Extract the missing transactions from the old primary’s log (do not let it rejoin first), reconcile them into the new primary by hand or script, and bump sequences past any reused ids.',
      diagram: {
        title: 'The gap between OK and replicated',
        alt: 'The old primary has acknowledged transactions up to 1050. The replica has received up to 1035. After promotion, transactions 1036 to 1050 exist only on the old primary’s disk.',
        art: `
 old PRIMARY log:  ... 1030 1035 1040 1045 1050  (all OK'd)
 replica   log:   ... 1030 1035 |
                                 +-- promoted here
 lost unless recovered:  1036 .. 1050
 new primary hands out id 1036 again -> collisions
`,
      },
    },
    {
      name: 'Stale read right after the user’s own write',
      plain:
        'The app writes to the primary and reads the result back from a replica that has not replayed the write yet, so the user’s change seems to vanish.',
      symptom: 'Support tickets saying “I saved but it reverted”, duplicate submissions as users click again, intermittent test failures that pass on retry.',
      detect:
        'Log the replica lag at read time for read-after-write paths; synthetic checks that write then read via the replica pool; compare the user’s last write timestamp with the data returned.',
      prevent: 'Read-your-writes tokens, primary reads for a short window after a write, or `remote_apply` on the standby that serves those reads.',
      fix: 'Route the affected endpoints to the primary first, then add token-based routing and move them back.',
    },
    {
      name: 'Failover flapping on false positives',
      plain:
        'A short network blip or a long pause makes the manager think the primary is dead; it promotes a replica, then the next blip triggers another failover.',
      symptom: 'Several promotions in minutes, clients bouncing between endpoints, rising error rates without a real hardware failure.',
      detect: 'Alert on more than one promotion per time window; record why each failover was triggered and how many observers agreed.',
      prevent:
        'Require several observers (from different networks) to agree, use timeouts longer than typical pauses, add a minimum interval between automatic failovers, and switch to manual mode after one automatic failover.',
      fix: 'Pause automation (Patroni has a pause mode), stabilise on one primary, investigate the trigger and tune detection.',
    },
    {
      name: 'Clients keep writing to the old primary',
      plain: 'The promotion succeeded, but some clients still hold connections, cached DNS answers or config pointing at the old primary.',
      symptom:
        'Writes still landing on the old node after failover (it may accept them if not fenced), or a long tail of connection errors until pools are recycled.',
      detect:
        'After failover, track connections and write queries on the old primary until they reach zero; alert if the old node logs any commit after the promotion time.',
      prevent:
        'Fence first (old primary read-only, lease lost or powered off), use short DNS TTLs or proxy-based discovery, and have drivers check writability (libpq `target_session_attrs=read-write`).',
      fix: 'Kill remaining connections on the old node, set it read-only or stop it, and reconcile any writes it accepted after the promotion.',
    },
    {
      name: 'Logical replication stopped by a schema change',
      plain:
        'Someone added a column on the publisher; the subscriber does not have it, so applying the next row fails and replication stops while changes pile up.',
      symptom: 'Subscriber data frozen at one point in time; apply errors in the subscriber log; WAL retained by the slot on the publisher keeps growing.',
      detect: 'Alert on subscription apply errors and on slot lag (`pg_replication_slots`, confirmed position vs current WAL).',
      prevent:
        'Apply additive schema changes to the subscriber first, then the publisher (PostgreSQL docs); run migrations through a tool that knows about subscribers.',
      fix: 'Apply the missing DDL on the subscriber; apply resumes automatically. For destructive changes, plan a re-sync of the table.',
    },
    {
      name: 'Replica falls off the WAL history and needs a rebuild',
      plain:
        'Without a slot or archive, the primary recycles old log segments while a replica is down or slow. When the replica returns, the log it needs no longer exists.',
      symptom: 'Replica reports that a requested WAL segment has already been removed and cannot continue; read capacity drops until it is rebuilt.',
      detect: 'Track each replica’s lag against `wal_keep_size` and alert before the gap exceeds the retained WAL.',
      prevent:
        'Use replication slots with `max_slot_wal_keep_size` set, or a WAL archive the replica can restore from; size retention for your longest expected outage.',
      fix: 'Rebuild the replica from a new base backup (or restore from archive if available).',
    },
    {
      name: 'Two-site cluster cannot fail over safely',
      plain:
        'With only two sites, a broken link looks the same as a dead peer from both sides. Either both promote (split brain) or neither may (writes stop).',
      symptom: 'During a link failure, either both sites accept writes or the application is read-only until a human intervenes.',
      detect: 'Review the topology: count failure domains with voters; game-day test a link cut between the two sites.',
      prevent:
        'Add a third voter (a small witness or manager in a third site or cloud region) so one side can win a majority; the lab shows only that rule leaves exactly one primary.',
      fix: 'During an incident, promote manually on one side after making sure the other is fenced.',
      diagram: {
        title: 'Two votes cannot break a tie',
        alt: 'Site A and site B lose their link. Each has one vote, so neither has a majority. Adding a witness in site C gives one side two of three votes.',
        art: `
 A (1 vote) x====x B (1 vote)
   1 of 2         1 of 2     -> no majority, writes stop
   (or both promote if the rule is "peer unreachable")
 add witness C:
 A + C = 2 of 3 -> A keeps primary, B stays replica
`,
      },
    },
    {
      name: 'Multi-leader delete undone by a late update',
      plain:
        'One region deletes a record while another updates it. Depending on timestamps and the product, the update can bring the record back, or the update fails to apply and replication stops.',
      symptom: 'Deleted accounts or items reappear in one or all regions; or a replication error such as “row not found” halts the stream.',
      detect: 'Reconcile deletes against later state; alert on replication apply errors; audit tombstone and update timestamps for the same key.',
      prevent: 'Soft deletes with a version or tombstone that always wins over updates, or route deletes and updates for a record to its home region.',
      fix: 'Re-apply the delete with a newer version, then decide a clear delete-wins or update-wins rule and implement it.',
    },
    {
      name: 'Promoted replica starts with a cold cache',
      plain:
        'The new primary was serving few or different reads, so its memory holds the wrong pages. Right after promotion every write and read goes to disk.',
      symptom: 'Failover completes in seconds but p99 latency stays high for minutes; disk read IOPS spike on the new primary.',
      detect: 'Compare buffer cache hit ratio and disk reads before and after promotion; include post-failover latency in failover drills.',
      prevent:
        'Keep the failover candidate on the same instance size and send it some representative read traffic; warm the cache after promotion (for example `pg_prewarm` in PostgreSQL).',
      fix: 'Shed or rate-limit non-critical traffic until the cache warms; add capacity if the warm-up is too slow.',
    },
  ],
  matrix: {
    caption: 'Approximate, typical behaviour; real numbers depend on the database, network distance and workload.',
    rows: [
      {
        strategy: 'Single-leader',
        latency: 'Local writes near the primary',
        consistency: 'Strong on primary; replicas lag',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Most OLTP apps',
      },
      {
        strategy: 'Multi-leader (multi-master)',
        latency: 'Local writes everywhere',
        consistency: 'Eventual; conflicts resolved after the fact',
        complexity: 'High',
        cost: 'High (conflict handling)',
        bestFor: 'Region-local writes with mergeable data',
      },
      {
        strategy: 'Home region per record',
        latency: 'Local for home users, remote otherwise',
        consistency: 'Strong per record at home',
        complexity: 'Medium',
        cost: 'Medium',
        bestFor: 'Multi-region per-user data',
      },
      {
        strategy: 'Leaderless quorum',
        latency: 'Wait for W or R replicas',
        consistency: 'Tunable, not linearizable',
        complexity: 'Medium',
        cost: 'More replica I/O',
        bestFor: 'Always-writable key-value data',
      },
      {
        strategy: 'Consensus groups (Raft/Paxos)',
        latency: 'Majority round trip per write',
        consistency: 'Linearizable',
        complexity: 'Medium to use',
        cost: '3 or 5 nodes per group',
        bestFor: 'No-loss automatic failover',
      },
      {
        strategy: 'Certification multi-master (Galera)',
        latency: 'Group round trip at commit',
        consistency: 'Conflicts abort, no silent loss',
        complexity: 'Medium',
        cost: 'Aborts on hot rows',
        bestFor: 'Fast failover in one region',
      },
      {
        strategy: 'Cascading',
        latency: 'Adds relay lag downstream',
        consistency: 'Async downstream',
        complexity: 'Low',
        cost: 'Saves primary bandwidth',
        bestFor: 'Many remote replicas',
      },
      { strategy: 'Asynchronous', latency: 'Lowest', consistency: 'Non-zero RPO', complexity: 'Low', cost: 'Low', bestFor: 'Read replicas, DR copies' },
      {
        strategy: 'Synchronous',
        latency: '+1 round trip; stalls if standby down',
        consistency: 'Zero RPO for listed standbys',
        complexity: 'Low',
        cost: 'Latency',
        bestFor: 'Critical data, same region',
      },
      {
        strategy: 'Semi-synchronous',
        latency: '+first ack, capped by timeout',
        consistency: 'Near-zero RPO until fallback',
        complexity: 'Low',
        cost: 'Small latency',
        bestFor: 'MySQL HA',
      },
      {
        strategy: 'Quorum commit (ANY k)',
        latency: '+fastest k acks',
        consistency: 'Zero RPO, tolerates a standby loss',
        complexity: 'Medium',
        cost: 'Extra standby',
        bestFor: 'Three-zone HA',
      },
      { strategy: 'Physical streaming', latency: 'Low lag', consistency: 'Identical copy', complexity: 'Low', cost: 'Low', bestFor: 'HA standbys' },
      {
        strategy: 'Logical (row-based)',
        latency: 'Higher lag on big transactions',
        consistency: 'Per table; DDL manual',
        complexity: 'Medium',
        cost: 'Decode overhead',
        bestFor: 'Upgrades, CDC, subsets',
      },
      {
        strategy: 'Statement-based',
        latency: 'Replica redoes the work',
        consistency: 'Can diverge',
        complexity: 'Low',
        cost: 'Small log',
        bestFor: 'Legacy only',
      },
      {
        strategy: 'Shared storage (Aurora-style)',
        latency: 'Low reader lag',
        consistency: 'Readers slightly behind writer',
        complexity: 'Low (managed)',
        cost: 'Vendor pricing',
        bestFor: 'Fast reader scaling on AWS',
      },
      {
        strategy: 'Read-your-writes token',
        latency: 'Waits when replica is behind',
        consistency: 'Own writes visible',
        complexity: 'Medium',
        cost: 'Token plumbing',
        bestFor: 'Edit-then-view flows',
      },
      {
        strategy: 'Sticky replica routing',
        latency: 'None extra',
        consistency: 'Monotonic per user',
        complexity: 'Low',
        cost: 'Uneven load',
        bestFor: 'Feeds, refreshes',
      },
      {
        strategy: 'Lag-aware routing',
        latency: 'None extra; primary fallback',
        consistency: 'Bounded staleness',
        complexity: 'Low',
        cost: 'Primary overload risk',
        bestFor: 'Catalog, search pages',
      },
      {
        strategy: 'Automated failover + fencing',
        latency: 'Seconds of write outage',
        consistency: 'Depends on ack mode',
        complexity: 'High',
        cost: 'Third failure domain',
        bestFor: 'Unattended HA',
      },
      {
        strategy: 'Planned switchover',
        latency: 'Short planned write pause',
        consistency: 'No loss',
        complexity: 'Low',
        cost: 'Ops time',
        bestFor: 'Maintenance',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Replication is where CAP becomes concrete: when the primary and a replica cannot talk, you either stop writes (or reads) somewhere, or accept that copies disagree.',
      '**Synchronous or quorum commit with majority failover**: roughly **PC/EC** under PACELC. A minority side cannot commit; even without partitions every commit pays a replica round trip.',
      '**Asynchronous single-leader**: roughly **PA/EL** for replica reads (stale but available) and a non-zero RPO on failover; writes still need the one primary.',
      '**Multi-leader**: roughly **PA/EL**. Every region keeps writing during a partition and conflicts are settled afterwards, which is exactly where edits get lost.',
      'These labels are approximations; most systems mix modes per table or per request, and the everyday cost is PACELC’s latency side, not partitions.',
    ],
  },
  tools: [
    {
      name: 'PostgreSQL streaming and logical replication',
      type: 'Open source',
      pickWhen: 'You run PostgreSQL and need standbys, read replicas or upgrade paths.',
      avoidWhen: 'You want multi-leader writes without extensions.',
    },
    {
      name: 'MySQL / MariaDB replication',
      type: 'Open source',
      pickWhen: 'MySQL-family primaries with async or semi-sync replicas and GTID-based failover.',
      avoidWhen: 'You need statement-level safety but still use `binlog_format=STATEMENT`.',
    },
    {
      name: 'Patroni',
      type: 'Open source',
      pickWhen: 'Automated PostgreSQL failover using etcd, Consul, ZooKeeper or Kubernetes as the source of truth.',
      avoidWhen: 'You cannot run a reliable three-member DCS.',
    },
    {
      name: 'orchestrator',
      type: 'Open source',
      pickWhen: 'MySQL topology discovery and automated failover, including with raft-based consensus between orchestrator nodes.',
      avoidWhen: 'You use a managed MySQL service that already handles failover.',
    },
    {
      name: 'Galera Cluster',
      type: 'Open source',
      pickWhen: 'MariaDB/MySQL clusters in one region that want any-node writes without silent conflicts.',
      avoidWhen: 'Nodes span distant regions or hot rows are written from many nodes.',
    },
    {
      name: 'ProxySQL',
      type: 'Open source',
      pickWhen: 'Routing MySQL reads and writes, lag-aware replica pools and query rules.',
      avoidWhen: 'Your driver or service mesh already does read/write splitting.',
    },
    {
      name: 'Amazon Aurora',
      type: 'Managed cloud',
      pickWhen: 'MySQL or PostgreSQL on AWS with many low-lag readers and managed failover.',
      avoidWhen: 'You need portability or more than one writer for the same data.',
    },
    {
      name: 'Amazon DynamoDB global tables',
      type: 'Managed cloud',
      pickWhen: 'Multi-Region active-active key-value data that accepts last-writer-wins per item (or the strong multi-Region mode).',
      avoidWhen: 'Concurrent edits from two Regions must both survive.',
    },
  ],
  companies: [
    {
      company: 'GitHub (MySQL high availability)',
      what: 'GitHub moved MySQL failover to orchestrator with raft consensus, Consul and its load balancer, announcing a promoted primary via Consul. Semi-sync replication to local-datacenter replicas uses a 500 ms timeout before falling back to async, and a typical failover costs 10-13 seconds of outage.',
      source: {
        title: 'MySQL High Availability at GitHub (GitHub Blog)',
        url: 'https://github.blog/engineering/infrastructure/mysql-high-availability-at-github/',
      },
    },
    {
      company: 'GitHub (October 2018 incident)',
      what: 'A 43-second loss of connectivity between sites let the failover system promote primaries in another region. Both sites then held writes the other did not have, and restoring consistency led to 24 hours and 11 minutes of degraded service.',
      source: { title: 'October 21 post-incident analysis (GitHub Blog)', url: 'https://github.blog/news-insights/company-news/oct21-post-incident-analysis/' },
    },
    {
      company: 'Shopify (read consistency on replicas)',
      what: 'Shopify judged “tight consistency” (every replica up to date before other operations proceed) too expensive, considered GTID-based causal reads, and adopted monotonic read consistency: a forked ProxySQL hashes a `consistent_read_id` to pick the same replica for related reads, with the caveat that replica outages can break it.',
      source: { title: 'Read Consistency with Database Replicas (Shopify Engineering)', url: 'https://shopify.engineering/read-consistency-database-replicas' },
    },
  ],
  lab: {
    title: 'Ack modes, stale reads, LWW conflicts and failover votes, simulated',
    goal: 'Run a seeded model of a primary and its replicas to see how many acknowledged writes each ack mode loses when the primary crashes, how often replica reads are stale or go back in time and what the fixes cost, how often last-writer-wins drops an edit in multi-leader setups, why two sites cannot vote safely, and how long a stalled replica takes to catch up. All numbers come from a simulation with made-up parameters, not from a real database.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'replica_lab.py',
      code: `# Replication behaviours, simulated (made-up numbers, a teaching model, not a benchmark).
import random

rnd = random.Random(7)

print("1) Ack modes: 200 bursts of 100 commits; the primary dies right after each burst")
print("   (local fsync 1 ms; replica RTT 0.5-3 ms in-region; async queueing adds 0-20 ms)")
def ack_modes():
    rows = []
    for mode in ("async", "semi-sync (1 of 2)", "sync (2 of 2)"):
        lat = []
        lost = 0
        trials = 200
        for t in range(trials):
            commits = []
            clock = 0.0
            recv = [0.0, 0.0]
            for i in range(100):
                clock += rnd.uniform(0.5, 1.5)
                rtt = [rnd.uniform(0.5, 3.0), rnd.uniform(0.5, 3.0)]
                delay = rtt if mode != "async" else [x + rnd.uniform(0, 20) for x in rtt]
                # each replica receives the log in order, so its position only moves forward
                recv = [max(recv[r], clock + delay[r]) for r in range(2)]
                if mode == "async":
                    l = 1.0
                elif mode.startswith("semi"):
                    l = max(1.0, min(recv) - clock)
                else:
                    l = max(1.0, max(recv) - clock)
                lat.append(l)
                commits.append((clock + l, list(recv)))
            crash = clock
            acked = [c for c in commits if c[0] <= crash]
            best = max(range(2), key=lambda r: sum(1 for c in commits if c[1][r] <= crash))
            lost += sum(1 for c in acked if c[1][best] > crash)
        lat.sort()
        rows.append((mode, sum(lat) / len(lat), lat[int(len(lat) * 0.99)], lost / trials))
    for mode, avg, p99, lost in rows:
        print("%-19s commit avg %4.2f ms  p99 %4.2f ms  acked-but-lost per crash %5.1f" % (mode, avg, p99, lost))
ack_modes()

print()
print("2) Read-your-writes: user saves, then reads 50 ms later (replica lag: 90% under 20 ms, 10% 100-2000 ms)")
def lag():
    return rnd.uniform(0, 20) if rnd.random() < 0.9 else rnd.uniform(100, 2000)
n = 20000
stale_random = 0
waited = []
for i in range(n):
    l = [lag(), lag(), lag()]
    r = rnd.randrange(3)
    if l[r] > 50:
        stale_random += 1
    waited.append(max(0.0, l[r] - 50))
waited.sort()
print("read any replica          : stale %5.1f%%" % (100.0 * stale_random / n))
print("read with LSN token (wait): stale   0.0%%, extra wait p50 %5.1f ms, p99 %6.1f ms" % (waited[n // 2], waited[int(n * 0.99)]))
print("pin to primary for 2 s    : stale   0.0%, but every post-write read hits the primary")

print()
print("3) Monotonic reads: 4,000 users refresh 5 times, 200 ms apart (2% of requests rerouted: replica down)")
def time_travel(sticky):
    bad = 0
    users = 4000
    for u in range(users):
        behind = [lag(), lag(), lag()]
        applied = [5000.0 - x for x in behind]
        seen = -1.0
        fav = u % 3
        for k in range(5):
            now = 200.0 * k + 5000
            if rnd.random() < 0.3:
                behind[rnd.randrange(3)] = lag()
            # a replica's replay position never goes backwards
            applied = [max(applied[r], now - behind[r]) for r in range(3)]
            r = fav if sticky else rnd.randrange(3)
            if rnd.random() < 0.02:
                r = (r + 1) % 3  # chosen replica is down: rerouted
            if applied[r] < seen - 100:
                bad += 1
                break
            seen = max(seen, applied[r])
    return 100.0 * bad / users
print("random replica per request : users who saw data go backwards %4.1f%%" % time_travel(False))
print("hash(user) -> same replica : users who saw data go backwards %4.1f%%" % time_travel(True))

print()
print("4) Multi-leader: 2,000 records, each edited once in EU and once in US within the same second")
def multi_leader(delay, skew):
    lost = 0
    trials = 2000
    for i in range(trials):
        t_eu = rnd.uniform(0, 1000)
        t_us = rnd.uniform(0, 1000)
        concurrent = abs(t_eu - t_us) < delay
        if concurrent:
            lost += 1
        elif skew and t_eu < t_us and (t_eu + skew) > t_us:
            lost += 1
    return 100.0 * lost / trials
for delay, skew in ((80, 0), (300, 0), (80, 250)):
    print("replication delay %3d ms, clock skew %3d ms: LWW silently drops an edit in %4.1f%% of pairs" % (delay, skew, multi_leader(delay, skew)))
print("home region per record (all writes for a record go to one leader): 0 conflicts by design")

print()
print("5) Failover rules when the link between two sites breaks (each side asks: may I be primary?)")
rules = (
    ("2 sites, promote if peer unreachable", True, True),
    ("2 sites, need majority of 2 votes   ", 1 > 1, 1 > 1),
    ("2 sites + witness, votes 2 vs 1     ", 2 > 1, 1 > 1),
)
for name, pa, pb in rules:
    if pa and pb:
        verdict = "both sides accept writes -> split brain"
    elif pa or pb:
        verdict = "exactly one side keeps a primary"
    else:
        verdict = "no side has a majority -> writes stop"
    print("%s: %s" % (name, verdict))

print()
print("6) Catch-up after a 10-minute replica stall (primary writes 4,000 tx/s)")
for apply_rate in (4400, 6000, 12000):
    backlog = 4000 * 600
    minutes = backlog / (apply_rate - 4000) / 60.0
    print("replica applies %5d tx/s -> back in sync after %5.1f min" % (apply_rate, minutes))
print("done")`,
    },
    run: 'python3 replica_lab.py',
    expect: [
      'async               commit avg 1.00 ms  p99 1.00 ms  acked-but-lost per crash  14.6',
      'sync (2 of 2)       commit avg 2.23 ms  p99 2.99 ms  acked-but-lost per crash   0.0',
      'read any replica          : stale   9.8%',
      'hash(user) -> same replica : users who saw data go backwards  1.3%',
      'replication delay 300 ms, clock skew   0 ms: LWW silently drops an edit in 51.4% of pairs',
      '2 sites, promote if peer unreachable: both sides accept writes -> split brain',
      'replica applies  4400 tx/s -> back in sync after 100.0 min',
      'done',
    ],
    sample: `1) Ack modes: 200 bursts of 100 commits; the primary dies right after each burst
   (local fsync 1 ms; replica RTT 0.5-3 ms in-region; async queueing adds 0-20 ms)
async               commit avg 1.00 ms  p99 1.00 ms  acked-but-lost per crash  14.6
semi-sync (1 of 2)  commit avg 1.53 ms  p99 2.76 ms  acked-but-lost per crash   0.0
sync (2 of 2)       commit avg 2.23 ms  p99 2.99 ms  acked-but-lost per crash   0.0
2) Read-your-writes: user saves, then reads 50 ms later (replica lag: 90% under 20 ms, 10% 100-2000 ms)
read any replica          : stale   9.8%
read with LSN token (wait): stale   0.0%, extra wait p50   0.0 ms, p99 1768.9 ms
pin to primary for 2 s    : stale   0.0%, but every post-write read hits the primary
3) Monotonic reads: 4,000 users refresh 5 times, 200 ms apart (2% of requests rerouted: replica down)
random replica per request : users who saw data go backwards 16.7%
hash(user) -> same replica : users who saw data go backwards  1.3%
4) Multi-leader: 2,000 records, each edited once in EU and once in US within the same second
replication delay  80 ms, clock skew   0 ms: LWW silently drops an edit in 16.9% of pairs
replication delay 300 ms, clock skew   0 ms: LWW silently drops an edit in 51.4% of pairs
replication delay  80 ms, clock skew 250 ms: LWW silently drops an edit in 27.6% of pairs
home region per record (all writes for a record go to one leader): 0 conflicts by design
5) Failover rules when the link between two sites breaks (each side asks: may I be primary?)
2 sites, promote if peer unreachable: both sides accept writes -> split brain
2 sites, need majority of 2 votes   : no side has a majority -> writes stop
2 sites + witness, votes 2 vs 1     : exactly one side keeps a primary
6) Catch-up after a 10-minute replica stall (primary writes 4,000 tx/s)
replica applies  4400 tx/s -> back in sync after 100.0 min
replica applies  6000 tx/s -> back in sync after  20.0 min
replica applies 12000 tx/s -> back in sync after   5.0 min
done`,
    observe: [
      'Async commits are fastest (1 ms) but lose about 15 acknowledged writes per crash in this burst model. Semi-sync waits only for the first replica (avg ~1.5 ms) and sync for both (~2.2 ms); both lose 0 here because the failover promotes the most advanced replica. Real semi-sync loses data again once its timeout makes it fall back to async.',
      'Reading any replica 50 ms after a write is stale ~10% of the time, purely from the 10% of replicas that lag badly. The LSN token removes stale reads, and the cost shows up as wait time: p50 0 ms but p99 ~1.8 s. That tail is why token waits need a timeout and a fallback to the primary.',
      'Random replica choice let 16.7% of users see data go backwards across five refreshes; hashing the user to one replica cut it to 1.3%, and the remaining cases are the 2% of requests rerouted because a replica was down, the same caveat Shopify describes.',
      'With two leaders and LWW, edits made within the replication delay of each other conflict and one is silently dropped: ~17% at 80 ms, ~51% at 300 ms. Adding 250 ms of clock skew raises the 80 ms case to ~28% because the skewed clock picks the wrong “latest” write. A home region per record removes the conflicts.',
      'Two sites with “promote if the peer is unreachable” give split brain; “need a majority of 2” stops writes; a witness gives exactly one primary.',
      'A replica that applies only 10% faster than the primary writes takes 100 minutes to recover a 10-minute stall. Catch-up time is backlog divided by spare apply rate, so headroom matters more than raw speed.',
    ],
    tryNext: [
      'In section 1 change both replica RTTs from `uniform(0.5, 3.0)` to `uniform(20, 70)` (a cross-region replica) and see how semi-sync and sync commit latency grow.',
      'In section 2 raise the read delay from 50 ms to 500 ms and see how stale reads and token waits change.',
      'In section 4 set the delay to 20 ms (same-region leaders) and the skew to 1000 ms; which matters more?',
      'In section 6 change the stall to 30 minutes (`4000 * 1800`) and predict each catch-up time before running it.',
    ],
    realTool: {
      title: 'PostgreSQL primary and streaming replica, then a manual promotion (Docker)',
      prereqs: ['Docker with Compose v2.', 'The official `postgres:17` image (the data directory path differs in later major versions).'],
      files: [
        {
          name: 'docker-compose.yml',
          lang: 'yaml',
          code: `services:
  primary:
    image: postgres:17
    environment:
      POSTGRES_PASSWORD: pass
    volumes:
      - ./init-primary.sh:/docker-entrypoint-initdb.d/init-primary.sh
    healthcheck:
      test: ["CMD", "pg_isready", "-h", "localhost", "-U", "postgres"]
      interval: 2s
      retries: 30
  replica:
    image: postgres:17
    user: postgres
    environment:
      PGPASSWORD: replpass
    depends_on:
      primary:
        condition: service_healthy
    command: >
      bash -c "if [ ! -s /var/lib/postgresql/data/PG_VERSION ]; then
      pg_basebackup -h primary -U repl -D /var/lib/postgresql/data -R -X stream; fi
      && exec postgres"`,
        },
        {
          name: 'init-primary.sh',
          lang: 'bash',
          code: `#!/bin/bash
set -e
psql -v ON_ERROR_STOP=1 -U postgres -c "CREATE ROLE repl WITH REPLICATION LOGIN PASSWORD 'replpass';"
echo "host replication repl all scram-sha-256" >> "$PGDATA/pg_hba.conf"`,
        },
      ],
      run: [
        'docker compose up -d   # the replica starts after the primary is healthy and clones it with pg_basebackup',
        'docker compose exec primary psql -U postgres -c "CREATE TABLE t (id int); INSERT INTO t SELECT generate_series(1, 1000);"',
        'docker compose exec primary psql -U postgres -c "SELECT application_name, state, sent_lsn, replay_lsn FROM pg_stat_replication;"',
        'docker compose exec replica psql -U postgres -c "SELECT pg_is_in_recovery(), count(*) FROM t;"',
        'docker compose exec replica psql -U postgres -c "INSERT INTO t VALUES (1);"',
        'docker compose stop primary && docker compose exec replica psql -U postgres -c "SELECT pg_promote();"',
        'docker compose exec replica psql -U postgres -c "INSERT INTO t VALUES (1001); SELECT pg_is_in_recovery();"',
      ],
      expected: [
        '`pg_stat_replication` on the primary shows one row in state `streaming`, with `replay_lsn` close to `sent_lsn`.',
        'The replica reports `pg_is_in_recovery = t` and a count of 1000: the rows arrived by replication.',
        'The insert on the replica fails with an error saying it cannot run in a read-only transaction.',
        'After `pg_promote()` returns `t`, the insert on the former replica succeeds and `pg_is_in_recovery` is `f`.',
      ],
    },
  },
  math: {
    question:
      'A PostgreSQL primary handles 6,000 writes/s and 90,000 reads/s. How many read replicas do you need, what replication bandwidth leaves the primary, and how long does a replica take to catch up after a 30-minute outage?',
    assumptions: [
      'One replica serves about 15,000 of these reads/s at full load (assumption; measure with a load test).',
      'Target 60% utilisation so a replica can fail without overloading the rest (assumption).',
      'About 3 KB of WAL per write including index updates (assumption; measure the real WAL rate).',
      'During catch-up a replica replays 1.5x as fast as the primary writes (assumption).',
    ],
    steps: [
      { say: 'Usable reads per replica at 60% target', expr: '15000 * 0.6', value: 9000, unit: 'reads/s' },
      { say: 'Replicas needed for 90,000 reads/s', expr: '90000 / s1', value: 10, unit: 'replicas' },
      { say: 'Add one spare for failure and maintenance', expr: 's2 + 1', value: 11, unit: 'replicas' },
      { say: 'WAL generated by the primary', expr: '6000 * 3 / 1000', value: 18, unit: 'MB/s' },
      { say: 'Outbound WAL if every replica streams from the primary', expr: 's4 * s3', value: 198, unit: 'MB/s' },
      { say: 'Same in network terms', expr: 's5 * 8 / 1000', value: 1.584, unit: 'Gbit/s' },
      { say: 'Outbound WAL with cascading: primary feeds 2 relays', expr: 's4 * 2', value: 36, unit: 'MB/s' },
      { say: 'Catch-up after 30 min down: backlog / spare replay speed', expr: '30 / (1.5 - 1)', value: 60, unit: 'minutes' },
    ],
    answer:
      'Plan about 11 replicas (10 for load plus a spare). If all of them stream directly from the primary, it sends ~200 MB/s (~1.6 Gbit/s) of WAL on top of client traffic; two cascading relays cut that to ~36 MB/s. A replica that was down for 30 minutes needs about an hour to catch up and must stay out of the read pool until its lag is small.',
    sanity:
      'Check: 90,000 / 9,000 = 10, plus one is 11; 18 MB/s × 11 = 198 MB/s; a replica 1.5x faster gains 0.5 minutes of backlog per minute, so 30 minutes takes 60.',
  },
  practice: [
    {
      q: 'An orders service must not lose an acknowledged order if the primary dies, and it runs a primary plus two standbys in three zones. Which setting fits best?',
      options: [
        'Asynchronous replication with fast failover',
        'Synchronous replication to one named standby',
        'Quorum commit: `ANY 1 (s1, s2)`',
        'Statement-based replication',
      ],
      answer: 2,
      why: 'Quorum commit keeps zero RPO while tolerating the loss of either standby, and latency follows the faster one. One named sync standby stalls writes when it fails; async can lose acknowledged orders.',
    },
    {
      q: 'Users edit their profile and sometimes see the old version on the next page load. Reads go to random replicas. What is the most targeted fix?',
      options: [
        'Read-your-writes: route that user’s reads by the LSN of their last write, or to the primary briefly',
        'Add more replicas',
        'Switch to statement-based replication',
        'Hash all users to one replica',
      ],
      answer: 0,
      why: 'The user needs their own write to be visible; tokens or a short primary window do exactly that. More replicas do not reduce lag, and sticky routing stops time going backwards but not this.',
    },
    {
      q: 'You run a primary in site A and a replica in site B with automatic failover that promotes when the peer is unreachable. What is the main risk?',
      options: ['Higher read latency', 'Logical replication errors', 'WAL recycling', 'Split brain when the link between sites breaks'],
      answer: 3,
      why: 'Both sides see the peer as unreachable and both accept writes. Add a third voter (witness) and fence the old primary.',
    },
    {
      q: 'You need to move from PostgreSQL 15 to 17 with minutes of downtime, not hours. Which replication type helps?',
      options: [
        'Physical streaming replication',
        'Logical replication to a new 17 cluster, then switch over',
        'Cascading replication',
        'Semi-synchronous replication',
      ],
      answer: 1,
      why: 'Physical replication requires the same major version. Logical replication can feed a newer version; apply DDL and sequences yourself before switching.',
    },
  ],
  rapidFire: [
    {
      q: 'Physical vs logical replication in one line each?',
      a: 'Physical ships disk-level WAL and gives an identical copy of the whole cluster (same major version). Logical ships row changes per table, works across versions and subsets, but needs DDL and sequences handled separately.',
    },
    {
      q: 'What does semi-sync promise, exactly?',
      a: 'That at least one replica has received (not necessarily applied) the transaction before the client is told OK, until the timeout fires. After that it is async again, so alert on fallbacks.',
    },
    {
      q: 'Why does automatic failover need a third site?',
      a: 'With two sites a broken link looks like a dead peer to both. A third voter lets one side form a majority, so exactly one side keeps a primary.',
    },
    {
      q: 'Is a read replica a backup?',
      a: 'No. A bad `DELETE` or a corrupting bug replicates within milliseconds. You still need point-in-time recovery from base backups plus archived WAL (or a delayed replica as an extra safety net).',
    },
    {
      q: 'What is fencing and why does failover need it?',
      a: 'Fencing stops the old primary from accepting writes (lost lease, read-only, proxy block or power-off). Without it a primary that was only slow can come back and keep writing next to the new one.',
    },
  ],
  scenarios: [
    {
      prompt: 'An e-commerce app on one PostgreSQL primary is CPU-bound on reads. Add read replicas without users seeing missing orders right after checkout.',
      level: 'SDE-2',
      clarify: [
        'Read/write split: which endpoints read, and which need their own fresh writes (order confirmation, order history)?',
        'Current load and growth: reads/s, writes/s, primary CPU at peak.',
        'How stale may catalog and search pages be: one second, ten seconds?',
      ],
      estimate: [
        '40,000 reads/s and 2,000 writes/s at peak (assumption); one replica handles ~10,000 reads/s at a safe utilisation.',
        'So ~4 replicas plus a spare; WAL at ~3 KB per write is ~6 MB/s per replica stream.',
        'Typical lag in-region is milliseconds, with occasional spikes of seconds during bulk jobs.',
      ],
      design: [
        'Three replicas in the same region via streaming replication, behind a read pool (PgBouncer or the driver) with lag-aware removal at 1 s.',
        'Catalog, search and recommendations read from replicas.',
        'After checkout, store the commit LSN in the session; order pages read from a replica only if it has replayed that LSN, else from the primary.',
        'Order history for the last few seconds after a write goes to the primary; everything else to replicas.',
      ],
      failures: [
        'All replicas lag during a nightly batch: lag-aware pool sends reads to the primary with a rate limit; move the batch to a replica or throttle it.',
        'A replica dies: the pool drops it and the spare absorbs load.',
        'Primary dies: async replicas may miss the last writes; decide whether orders need a synchronous standby too.',
      ],
      tradeoffs: [
        'Tokens keep correctness with replicas doing most reads, at the cost of session plumbing.',
        'Primary-after-write is simpler but sends more load back to the primary.',
        'Async replicas are cheap; zero-loss for orders needs sync or quorum commit and adds commit latency.',
      ],
      diagram: {
        title: 'Read pool with a freshness check',
        alt: 'Checkout writes to the primary and saves the commit LSN. Order pages check whether a replica has replayed that LSN; if so they read from it, otherwise from the primary. Catalog pages read from any replica under 1 s of lag.',
        art: `
 checkout --write--> PRIMARY  (LSN 0/A10 -> session)
                       | WAL stream
           +-----------+-----------+
           v           v           v
         rep1        rep2        rep3   (lag-aware pool)
 catalog --> any replica with lag < 1 s
 orders  --> replica with replay >= 0/A10, else PRIMARY
`,
      },
      signal:
        'Separates reads by freshness need, quantifies replica count from measured capacity, and handles lag spikes and failover instead of assuming replicas are always current.',
    },
    {
      prompt:
        'Design replication for a payments ledger: no acknowledged payment may be lost even if a whole region fails, failover within a minute, users in US East and US West.',
      level: 'SDE-3',
      clarify: [
        'Exact RPO and RTO: RPO 0 for region loss, RTO under 60 s? Is a few extra milliseconds per commit acceptable?',
        'Write volume and the latency budget for a payment commit.',
        'Do both coasts need local writes, or is a single writer region with remote reads acceptable?',
        'Regulatory needs: audit, data residency, restore from backups.',
      ],
      estimate: [
        '3,000 payment writes/s at peak (assumption), ~2 KB WAL each: ~6 MB/s of WAL per stream.',
        'Round trip US East to a nearby second region: roughly 10-20 ms; East to West: roughly 60-70 ms (typical public figures, measure yours).',
        'Commit latency with a remote quorum ack: local fsync plus the fastest remote ack, so tens of milliseconds.',
      ],
      design: [
        'Single writer per ledger shard (no multi-leader: balances are invariants). Primary in US East zone A, a sync standby in zone B and a standby in a second region.',
        'Quorum commit such as `ANY 1 (zone_b, region_2)` gives zero loss for a zone failure; for a full region failure require the remote ack (`FIRST 1 (region_2)` or ANY 2), accepting the cross-region latency.',
        'Patroni with a three-region etcd cluster decides failover; the old primary is fenced by losing its leader key, and clients use `target_session_attrs=read-write` or a proxy.',
        'West users write through the East primary; reads that tolerate staleness use West replicas; payment status after a write uses the commit LSN token.',
        'PITR backups with archived WAL in a third location, because replicas also replicate bad writes.',
      ],
      failures: [
        'Remote region unreachable: with an ANY quorum, commits continue on the zone-B ack, but region-level RPO is temporarily non-zero; alert and decide whether to stop writes instead.',
        'Primary region lost: promote the remote standby that acked; DNS/proxy switch within the RTO.',
        'Network flaps: require several observers and a minimum interval between failovers to avoid flapping.',
      ],
      tradeoffs: [
        'RPO 0 for region loss costs a cross-region round trip on every commit; a home-region design keeps commits local but cannot survive the region without loss.',
        'Multi-leader would make West writes local but turns double spending into a conflict-resolution problem; consensus-based distributed SQL is the alternative if writes must be local in both regions.',
      ],
      signal:
        'Starts from RPO/RTO, rejects multi-leader for invariant data with a reason, prices the latency of synchronous cross-region acks, and covers fencing, flapping and backups.',
    },
  ],
  sources: [
    {
      title: 'PostgreSQL: log-shipping standby servers (streaming, slots, cascading, sync, read-your-writes)',
      url: 'https://www.postgresql.org/docs/current/warm-standby.html',
    },
    {
      title: 'PostgreSQL: replication settings (synchronous_standby_names, slots)',
      url: 'https://www.postgresql.org/docs/current/runtime-config-replication.html',
    },
    { title: 'PostgreSQL: failover', url: 'https://www.postgresql.org/docs/current/warm-standby-failover.html' },
    { title: 'PostgreSQL: logical replication', url: 'https://www.postgresql.org/docs/current/logical-replication.html' },
    { title: 'PostgreSQL: logical replication restrictions', url: 'https://www.postgresql.org/docs/current/logical-replication-restrictions.html' },
    { title: 'PostgreSQL: pg_rewind', url: 'https://www.postgresql.org/docs/current/app-pgrewind.html' },
    { title: 'PostgreSQL: libpq connection strings (target_session_attrs)', url: 'https://www.postgresql.org/docs/current/libpq-connect.html' },
    {
      title: 'MariaDB: semisynchronous replication',
      url: 'https://mariadb.com/docs/server/ha-and-performance/standard-replication/semisynchronous-replication',
    },
    {
      title: 'MariaDB: unsafe statements for statement-based replication',
      url: 'https://mariadb.com/docs/server/ha-and-performance/standard-replication/unsafe-statements-for-statement-based-replication',
    },
    {
      title: 'MariaDB Galera Cluster: certification-based replication',
      url: 'https://mariadb.com/docs/galera-cluster/galera-architecture/certification-based-replication/',
    },
    { title: 'Patroni documentation', url: 'https://patroni.readthedocs.io/en/latest/' },
    { title: 'Amazon Aurora: replication with Aurora', url: 'https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Replication.html' },
    {
      title: 'Amazon DynamoDB: how global tables work (conflict resolution)',
      url: 'https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html',
    },
    {
      title: 'Apache Cassandra: Dynamo architecture (leaderless replication)',
      url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html',
    },
    { title: 'The Raft consensus algorithm', url: 'https://raft.github.io/' },
  ],
};

export default c;
