import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'coordinator',
  covers: ['redis-lock'],
  eli5: {
    analogy: 'The talking stick and the meeting minutes',
    story: [
      'A team shares one whiteboard. If two people write at once, the plan becomes nonsense. So they pass a **talking stick**: only the holder may write. The stick is on loan for five minutes, so a person who falls asleep cannot block everyone forever.',
      'The secretary keeps the **meeting minutes**. A decision counts only when most of the committee has signed it, so one absent member cannot stop the meeting and two halves of a split room cannot both decide.',
      'A **coordination service** (ZooKeeper, etcd, Consul) is that secretary and that stick for software. It picks one leader, hands out locks with expiry, stores small shared settings and tells everyone when they change.',
      'Without it, two copies of a job run at once and charge a customer twice. Or nobody runs it because each thinks another one does.',
    ],
    mapping: [
      { everyday: 'The committee that signs the minutes', technical: 'A **quorum** of 3 or 5 voters running consensus (Raft, ZAB or Paxos).' },
      { everyday: 'The talking stick on a five-minute loan', technical: 'A **lock with a lease (TTL)** that expires unless the holder renews it.' },
      {
        everyday: 'The stick numbered 1, 2, 3 as it is passed on',
        technical: 'A **fencing token**: a number that grows on every grant, checked by the resource.',
      },
      { everyday: 'The chairperson for the day', technical: 'The **elected leader** of a group of workers (scheduler, controller, primary).' },
      {
        everyday: 'A sign-up sheet that drops you when you leave the room',
        technical: '**Ephemeral nodes** or lease-bound keys that vanish when the session ends.',
      },
      { everyday: 'Being tapped on the shoulder when the minutes change', technical: 'A **watch** that notifies clients when a key changes.' },
    ],
    terms: [
      { term: 'Consensus', means: 'A protocol that lets a group of servers agree on one ordered log of changes even if a minority fails.' },
      { term: 'Quorum', means: 'A majority of voters, floor(n/2)+1. Any two majorities share a member, so two leaders cannot both commit.' },
      { term: 'Lease', means: 'A grant that expires after a set time unless renewed. It turns a crashed holder into a timeout instead of a stuck lock.' },
      { term: 'Session', means: 'A client connection kept alive by pings. When it expires, every ephemeral key it owned is deleted.' },
      {
        term: 'Fencing token',
        means: 'A number that grows with every lock grant (etcd revision, ZooKeeper zxid). The resource rejects writes with an older number.',
      },
      {
        term: 'Linearizable read',
        means: 'A read that returns the latest committed value, as if there were one copy. Follower reads can be stale unless they check with the leader.',
      },
      { term: 'Split brain', means: 'Two nodes both believe they are the leader and both act.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'Acquire a lock, do the work, write with a token',
      alt: 'A worker opens a session with a lease, asks the leader to create a lock key, the leader replicates it to a majority and commits it with a revision. The worker uses that revision as a fencing token on its writes. If the session expires the key is deleted and the next waiter is notified.',
      art: `
 [worker A]
   | 1 grant lease ttl=10s, keepalive every ~3s
   | 2 txn: create /lock/job if absent (lease-bound)
   v
 [leader voter] 3 append to log, send to followers
   | 4 majority (2 of 3) fsynced -> commit
   | 5 reply: you own it, revision 9041
   v
 [worker A] 6 write(data, token=9041)
   v
 [storage] 7 accept only if token >= last seen
 -----------------------------------------------
 A dies or pauses > ttl -> lease expires
 -> key deleted -> waiter B wakes, gets 9057
 -> A's late write with 9041 is rejected
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          'A small replicated key-value store with a version on every write: etcd keeps an MVCC B-tree with a global **revision**; ZooKeeper keeps a tree of **znodes** with a `zxid` and per-node versions. Locks and elections are recipes built from compare-and-set, ordered keys and watches.',
      },
      {
        layer: 'Disk',
        detail:
          'Every commit needs a write-ahead log fsync on a majority before it is acknowledged, so **disk fsync latency** sets write latency. Snapshots and compaction keep the log bounded; slow or shared disks show up as leader instability.',
      },
      {
        layer: 'Network',
        detail:
          'A write costs one round trip from leader to the nearest majority. In one region that is typically a few milliseconds; across regions it is the inter-region RTT. Clients also hold long-lived streams for keepalives and watches.',
      },
      {
        layer: 'Protocol',
        detail:
          'etcd uses gRPC with Lease, Txn and Watch APIs plus `concurrency` helpers (Mutex, Election). ZooKeeper uses its own TCP protocol with sessions, ephemeral and sequential znodes and one-shot or persistent watches. Consul uses sessions bound to KV keys with `?acquire=`.',
      },
      {
        layer: 'Control plane',
        detail:
          'The coordinator should sit beside the data path, not on it: it decides who leads or owns a shard, and the work itself goes elsewhere. Keep requests per second low, values small, and design workers to keep serving (or stop safely) when the coordinator is unreachable.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Consensus engines: how the coordinator agrees with itself',
      intro:
        'Every safe lock or election sits on a replicated log that a majority agrees on. You rarely build one, but you pick a product by its engine, and interviewers expect you to explain the one you name.',
      strategies: [
        {
          name: 'Raft consensus (etcd, Consul)',
          plain: 'One elected leader appends every change to a log, copies it to followers and commits it once a majority has it on disk.',
          how: [
            'Servers start as followers. If a follower hears no heartbeat within a randomised election timeout, it becomes a candidate, bumps the **term** and asks for votes.',
            'A candidate with votes from a majority becomes leader for that term. Voters only vote for candidates whose log is at least as up to date as their own.',
            'The leader appends each client write to its log and sends `AppendEntries` to followers. When a majority has fsynced the entry, it is committed and applied.',
            'Reads are linearizable when the leader confirms it is still leader (ReadIndex) before answering; follower reads without that check can be stale.',
          ],
          diagram: {
            title: 'Raft write: commit at majority',
            alt: 'A client sends a write to the leader. The leader appends it to its log and replicates it to two followers. After one follower acknowledges, two of three servers have it, so the entry is committed and the client gets a reply.',
            art: `
 client --put x=1--> [leader, term 7]
                        | append idx 42
             +----------+----------+
             v                     v
       [follower B]          [follower C]
        fsync idx 42          (slow, later)
             | ack
             v
 leader: 2 of 3 have idx 42 -> commit -> reply
`,
          },
          pros: [
            'Designed to be understandable; many well-tested implementations.',
            'Strong leader makes log order and reads simple to reason about.',
            'Membership changes are part of the protocol.',
          ],
          cons: [
            'All writes go through one leader, so write throughput is bounded by one node.',
            'Leader loss pauses writes for an election, typically about 1 to 2 election timeouts.',
            'Latency follows fsync and RTT to the nearest majority.',
          ],
          useCases: ['etcd, the store behind Kubernetes.', 'Consul servers.', 'Kafka KRaft controllers (metadata in a Raft quorum).'],
          avoidWhen: 'Avoid running your own Raft code for business logic when a proven store (etcd, Consul) gives you the same recipes as an API.',
        },
        {
          name: 'ZAB atomic broadcast (ZooKeeper)',
          plain:
            'ZooKeeper’s own protocol: a leader orders all writes with a zxid and broadcasts them; a new leader first syncs followers before accepting writes.',
          how: [
            'Each write gets a **zxid** made of an epoch (leader generation) and a counter, so all servers apply writes in one total order.',
            'The leader proposes, followers log and ack, and the leader commits after a quorum of acks.',
            'On leader loss, servers elect the one with the newest history; it brings followers up to date before the new epoch starts.',
            'Clients can read from any server. Reads are served locally and may lag; `sync()` before a read makes that server catch up first.',
          ],
          diagram: {
            title: 'ZAB: total order by zxid',
            alt: 'The ZooKeeper leader assigns zxids made of epoch and counter to writes, proposes them to followers, and commits after a quorum acks. Clients read from any server, and a sync call makes a lagging server catch up.',
            art: `
 write -> [leader epoch 5]
           zxid 5:101, 5:102, 5:103 (one order)
             | propose      | propose
             v              v
        [follower]     [follower]
             ack ---------> commit at quorum
 read  -> any server (may lag)
 sync(); read -> server catches up first
`,
          },
          pros: [
            'Mature recipes (locks, leader latch, barriers) through Apache Curator.',
            'Reads scale with servers because any server answers.',
            'Sessions and ephemeral znodes give crash cleanup for free.',
          ],
          cons: [
            'Reads are not linearizable by default.',
            'JVM service with its own operational knobs (tickTime, heap, snapshots).',
            'Several big users (Kafka) have moved away from it to embedded Raft.',
          ],
          useCases: ['Kafka metadata before KRaft.', 'Teams already running ZooKeeper for other systems.'],
          avoidWhen:
            'Avoid starting a new deployment on ZooKeeper only for one lock when your platform already runs etcd, Consul or a database that can do it.',
        },
        {
          name: 'Multi-Paxos (classic consensus)',
          plain: 'The original majority-agreement protocol. A stable leader runs the cheap phase of Paxos for each new log slot.',
          how: [
            'Phase 1 (prepare/promise): a proposer picks a ballot number higher than any seen and asks acceptors to promise not to accept older ballots.',
            'Phase 2 (accept/accepted): it proposes a value for a log slot; once a majority accepts, the value is chosen.',
            'Multi-Paxos keeps one leader so phase 1 runs once for many slots and each write costs one round trip.',
          ],
          diagram: {
            title: 'Paxos two phases, then a fast path',
            alt: 'A proposer sends prepare with ballot 8 to acceptors and gets promises from a majority. It then sends accept for slot 12 and the value is chosen when a majority accepts. With a stable leader only the accept phase repeats.',
            art: `
 proposer             acceptors A B C
 prepare(b=8)  ------> promise (A, B)
 accept(b=8, slot 12, v) -> accepted (A, B)
 majority -> v is chosen for slot 12
 ----------------------------------------
 stable leader: skip prepare, only accept
 one RTT per write, like Raft
`,
          },
          pros: ['Well studied with many variants (Fast, Flexible, EPaxos).', 'Underlies several large internal lock and storage services.'],
          cons: ['Hard to implement fully (leader changes, log gaps, membership).', 'Few ready-to-run open-source coordinators expose it directly.'],
          useCases: ['Interview discussion of consensus foundations.', 'Systems research and custom storage engines.'],
          avoidWhen: 'Avoid it as a build-your-own choice for product teams; use a Raft-based or ZAB-based service instead.',
        },
      ],
    },
    {
      name: 'Locks: who may touch the resource',
      intro:
        'A distributed lock is only as safe as its weakest step. Decide first whether the lock is for **efficiency** (a duplicate run wastes work) or **correctness** (a duplicate corrupts data). Correctness locks need consensus and fencing.',
      strategies: [
        {
          name: 'Single-node Redis lock (SET NX PX)',
          plain: 'Set a key only if it does not exist, with an expiry and a random value; delete it only if the value is still yours.',
          how: [
            'Acquire: `SET lock:job <random> NX PX 30000`. Success means you hold it for up to 30 s.',
            'Release with a small Lua script: delete the key only if its value equals your random value, so you never free someone else’s lock.',
            'Keep work well below the TTL, or extend the TTL from a watchdog while the work is alive.',
            'With a replica and failover, a lock written just before the primary dies can be lost because replication is asynchronous.',
          ],
          diagram: {
            title: 'SET NX PX and a safe release',
            alt: 'Worker A sets the lock key with its random value and a 30 second expiry. Worker B tries and fails. A releases with a script that deletes only if the value matches. If the primary fails before replicating, the replica has no key and B can get the lock too.',
            art: `
 A: SET lock:job r1 NX PX 30000  -> OK
 B: SET lock:job r2 NX PX 30000  -> nil (wait)
 A: EVAL "if get==r1 then del"   -> 1 (freed)
 --------------------------------------------
 failover hazard:
 A: SET ... -> primary OK, replica not yet
 primary dies, replica promoted (no key)
 B: SET ... -> OK   => A and B both hold it
`,
          },
          pros: ['Very fast (sub-millisecond) and simple.', 'Redis is often already deployed.', 'TTL frees the lock when the holder crashes.'],
          cons: [
            'Safety depends on one node: async failover can drop the lock.',
            'No built-in fencing token.',
            'TTL guesswork: too short double-runs, too long blocks recovery.',
          ],
          useCases: [
            'Efficiency locks: avoid two workers rebuilding the same cache entry or sending the same digest email.',
            'Rate-limiting one-at-a-time jobs where a rare duplicate is harmless.',
          ],
          avoidWhen:
            'Avoid it for correctness: payments, ledger updates or anything where two holders corrupt data, unless the resource itself also rejects stale writes.',
        },
        {
          name: 'Redlock across independent Redis nodes',
          plain: 'Try to take the same lock on N independent Redis nodes (usually 5) and hold it only if a majority said yes within a small time budget.',
          how: [
            'Read the clock, then `SET NX PX` the same key and random value on all N nodes with a short per-node timeout.',
            'You hold the lock if at least N/2+1 nodes said yes and the time spent is well under the TTL; validity is TTL minus elapsed time minus a drift margin.',
            'If you fail, release on all nodes and retry after a random delay.',
            'Safety assumes bounded pauses, bounded clock drift and that nodes do not restart empty while a lock is held (use persistence or delayed restarts).',
          ],
          diagram: {
            title: 'Redlock: majority of 5, plus a time budget',
            alt: 'A client tries to set the lock on five Redis nodes. Three answer OK and two time out. Three of five is a majority and the elapsed time is small, so the client holds the lock for the remaining validity. A process pause longer than the validity breaks this.',
            art: `
 t0  client -> SET NX PX 30s on R1..R5
       R1 ok  R2 ok  R3 ok  R4 x  R5 x
 t1  3 of 5 ok, t1 - t0 = 40 ms
     validity = 30 s - 40 ms - drift
 ------------------------------------
 GC pause 35 s -> lock expired on all
 another client wins 3 of 5
 paused client resumes and writes
`,
          },
          pros: [
            'Survives the loss of a minority of Redis nodes.',
            'No single Redis failover drops the lock.',
            'Libraries exist in many languages (Redsync for Go, Redisson for Java, Pottery for Python).',
          ],
          cons: [
            'Relies on timing assumptions; a long pause or clock jump can still let two clients hold it (Kleppmann’s critique).',
            'No monotonic fencing token.',
            'Five independent Redis deployments to run for one lock.',
          ],
          useCases: ['Efficiency locks that must survive one Redis node failing.', 'Teams that accept the timing model and add idempotency at the resource.'],
          avoidWhen: 'Avoid it when correctness depends on mutual exclusion; use a consensus store with fencing instead.',
        },
        {
          name: 'Lease lock in etcd (key bound to a lease)',
          plain: 'Create a lock key bound to a lease; the key exists while you keep the lease alive, and its create revision is a ready-made fencing token.',
          how: [
            'Grant a lease (for example TTL 10 s) and start keepalives about every TTL/3.',
            'In one transaction: create `/lock/job/<lease-id>` if it does not exist. Waiters create their own keys under the prefix.',
            'The key with the lowest create revision holds the lock; each waiter watches only the key just before it.',
            'The holder passes the key’s revision to the resource as a fencing token. On crash, the lease expires and the key is deleted.',
          ],
          diagram: {
            title: 'etcd lock: lowest revision wins',
            alt: 'Three workers create keys under the lock prefix bound to their leases. The key with the lowest create revision, A with 9041, holds the lock. B watches A and C watches B. When A’s lease expires, B is notified and becomes holder.',
            art: `
 /lock/job/A  rev 9041  lease 11 (holder)
 /lock/job/B  rev 9047  lease 12  watches A
 /lock/job/C  rev 9052  lease 13  watches B
 -----------------------------------------
 A crashes -> lease 11 expires -> key gone
 B notified -> B holds, token 9047
 C keeps waiting (no herd)
`,
          },
          pros: [
            'Linearizable: consensus decides the holder.',
            'Monotonic revision doubles as a fencing token.',
            'Built-in helpers (`concurrency.Mutex`, `etcdctl lock`).',
          ],
          cons: [
            'Each acquire and release is a consensus write (milliseconds, not microseconds).',
            'Still timing-based: a paused holder can outlive its lease, so fencing is still needed.',
            'You must operate etcd or reuse a platform one carefully.',
          ],
          useCases: ['Exactly one active scheduler or migration runner.', 'Shard ownership in a fleet of workers.'],
          avoidWhen: 'Avoid putting it on the hot path of every request; thousands of lock writes per second belong in a database or a sharded design.',
        },
        {
          name: 'ZooKeeper ephemeral sequential lock',
          plain:
            'Each contender creates an ephemeral, sequentially numbered znode; the lowest number holds the lock and the znode vanishes if its session dies.',
          how: [
            'Create `/locks/job/lock-` with flags EPHEMERAL and SEQUENTIAL; ZooKeeper appends a counter like `lock-0000000042`.',
            'List children. If yours is the lowest, you hold the lock. Otherwise set a watch on the next lower znode only.',
            'When that znode is deleted (release or session expiry), recheck. The znode’s zxid or the counter can serve as a fencing token.',
            'Apache Curator wraps this as `InterProcessMutex`, handling retries and connection loss.',
          ],
          diagram: {
            title: 'Sequential znodes form a queue',
            alt: 'Under the lock path there are three ephemeral sequential znodes numbered 41, 42 and 43. The owner of 41 holds the lock. 42 watches 41 and 43 watches 42. When session 41 expires, its znode is deleted and 42 takes over.',
            art: `
 /locks/job/
   lock-0000000041  session s1  (holder)
   lock-0000000042  session s2  watch 41
   lock-0000000043  session s3  watch 42
 ---------------------------------------
 s1 session expires -> znode 41 deleted
 s2 watch fires -> lowest -> holds lock
`,
          },
          pros: ['Fair FIFO ordering and no herd effect.', 'Crash cleanup through session expiry.', 'Battle-tested recipes in Curator.'],
          cons: [
            'Session timeout is a lease: a paused client can still act after expiry.',
            'Connection-loss handling is subtle (did my create succeed?), which is why recipes use protected names.',
            'Needs a ZooKeeper ensemble.',
          ],
          useCases: ['JVM stacks already running ZooKeeper.', 'Fair work queues where order matters.'],
          avoidWhen: 'Avoid hand-rolling it with the raw client; use Curator or another vetted recipe.',
        },
        {
          name: 'Database lock (advisory lock or lock row)',
          plain: 'Use the database you already trust: a Postgres advisory lock or a lock row with an owner, expiry and version column.',
          how: [
            'Advisory: `SELECT pg_try_advisory_lock(42)`; the lock lives as long as the session (or transaction for the `_xact_` variant).',
            'Lock row: `UPDATE locks SET owner=$me, expires=now()+30s, version=version+1 WHERE name=$job AND (expires < now() OR owner=$me)`; one row updated means you hold it.',
            'Use the `version` as a fencing token and do the protected write in the same database, ideally the same transaction.',
          ],
          diagram: {
            title: 'Lock row with expiry and version',
            alt: 'Two workers run a conditional update on the same lock row. Worker A matches because the old lock expired and becomes owner with version 18. Worker B updates zero rows and waits. A writes data in the same transaction guarded by version 18.',
            art: `
 locks: name=job owner=- expires=09:00 v=17
 A: UPDATE ... WHERE expired -> 1 row, v=18
 B: UPDATE ... WHERE expired -> 0 rows
 A: BEGIN
      check v=18 still mine
      write data
    COMMIT
`,
          },
          pros: [
            'No new system to run.',
            'Lock and data can share one transaction, which removes the gap between “I hold it” and “I wrote”.',
            'Familiar to every engineer.',
          ],
          cons: [
            'Ties lock availability to the primary database and its failover.',
            'Session-level advisory locks are tied to the connection; PgBouncer lists them as unsupported in transaction pooling mode.',
            'Polling for expired rows adds load.',
          ],
          useCases: ['Cron-style jobs in a monolith or a few services.', 'Migrations and one-off backfills.'],
          avoidWhen: 'Avoid it for high-rate locking across many services or when the database is already the bottleneck.',
        },
        {
          name: 'Fencing tokens at the resource',
          plain: 'Every lock grant carries a bigger number; the resource remembers the biggest it has seen and rejects writes that carry a smaller one.',
          how: [
            'The lock service returns a monotonic token on acquire: etcd revision, ZooKeeper zxid or znode version, or a database version column.',
            'The holder sends the token with every write.',
            'The resource stores the highest token per lock (or per object) and rejects lower tokens atomically, for example with a conditional update.',
            'If the resource cannot check tokens, make writes idempotent or put them behind a service that can.',
          ],
          diagram: {
            title: 'Stale holder is fenced off',
            alt: 'Client 1 gets token 33 and then pauses. Its lease expires and client 2 gets token 34 and writes. Client 1 wakes and writes with token 33. Storage has already seen 34, so it rejects the write.',
            art: `
 c1: acquire -> token 33 ... GC pause ...
          lease expires
 c2: acquire -> token 34
 c2: write(x, 34) -> storage max=34 OK
 c1: wakes, write(x, 33)
     storage: 33 < 34 -> REJECT
`,
          },
          pros: [
            'Turns timing-based leases into a safe protocol.',
            'Works with any lock service that issues monotonic numbers.',
            'Cheap: one integer comparison per write.',
          ],
          cons: [
            'Every resource on the write path must check it, including side paths.',
            'External effects (emails, card charges) cannot be un-done by rejection; they need idempotency keys.',
          ],
          useCases: ['Leader-written state in a database or object store.', 'Any correctness lock built on leases.'],
          avoidWhen: 'Not needed for pure efficiency locks where a rare duplicate only wastes work.',
        },
      ],
    },
    {
      name: 'Leader election: who is in charge',
      intro:
        'Leader election is a lock that one member of a group holds for a long time and advertises to the others. Production systems use a coordinator lease or embedded consensus; Bully and Ring are the textbook algorithms interviewers still ask about.',
      strategies: [
        {
          name: 'Leader election on a coordinator lease (etcd, Consul, Kubernetes Lease)',
          plain: 'Candidates race to write one leader record bound to a lease; the winner renews it, the rest watch it and take over when it expires.',
          how: [
            'etcd: `concurrency.Election.Campaign()` (or `etcdctl elect`) creates a lease-bound key; the lowest revision under the election prefix is leader.',
            'Consul: create a session, then `PUT /v1/kv/service/leader?acquire=<session>`; only one session can hold the key.',
            'Kubernetes: client-go `leaderelection` updates a `Lease` object (`holderIdentity`, `renewTime`, `leaseDurationSeconds`); core components default to a 15 s lease duration.',
            'The leader must stop leading the moment it cannot renew before its deadline, and should fence its writes.',
          ],
          diagram: {
            title: 'Lease-based leader with standbys',
            alt: 'Three replicas of a controller compete for one Lease object. Replica A holds it and renews every 2 seconds. B and C retry and watch. When A stops renewing for the lease duration, B takes the lease and becomes leader.',
            art: `
 [ctrl A] renew every 2s -->+
 [ctrl B] retry, watch ---->| Lease "sched"
 [ctrl C] retry, watch ---->| holder=A
                            | renewTime=t
 A dies: no renew for 15s   |
 B: update holder=B, term+1 +
 B starts work, A (if alive) must stop
`,
          },
          pros: ['Few lines of code with mature libraries.', 'Standby replicas take over without humans.', 'Uses a store the platform already runs.'],
          cons: [
            'Failover waits for the lease to run out (typically 10 to 20 s).',
            'client-go docs state it does not guarantee a single acting leader (no fencing).',
            'Every candidate adds steady renew or retry load.',
          ],
          useCases: ['Kubernetes controllers and operators.', 'Singleton schedulers, cron runners, compaction jobs.'],
          avoidWhen: 'Avoid it for sub-second failover needs; use a replicated state machine or an active-active design instead.',
        },
        {
          name: 'Embedded Raft group (no external coordinator)',
          plain:
            'The service runs Raft among its own replicas, so leader election and replicated state live inside the product instead of in ZooKeeper or etcd.',
          how: [
            'Link a Raft library (for example hashicorp/raft or etcd’s raft package) into the service and run 3 or 5 replicas as voters.',
            'Raft’s own election picks the leader; the leader applies commands to a state machine on every replica.',
            'Clients find the leader through redirects or a leader hint and send writes there.',
          ],
          diagram: {
            title: 'Coordinator moved inside the product',
            alt: 'Before, brokers kept metadata in a separate ZooKeeper ensemble. After, three controller nodes run Raft among themselves and store metadata in a replicated log, so a standby controller is already up to date when the leader fails.',
            art: `
 before:  [broker]x N --> [ZooKeeper x3]
 after:
   [controller 1 leader]
      |  raft log of metadata
   [controller 2] [controller 3] (warm)
   leader dies -> 2 or 3 elected in ~s
   no state reload from outside store
`,
          },
          pros: [
            'One system to run instead of two.',
            'Standbys hold the full state, so failover does not reload it.',
            'Election and data share one log, so no gap between “I am leader” and “my state is current”.',
          ],
          cons: [
            'Consensus bugs are now your bugs.',
            'Membership changes, snapshots and upgrades must be built and tested.',
            'Write throughput limited by the group leader.',
          ],
          useCases: ['Kafka KRaft controllers replacing ZooKeeper.', 'Databases and queues that need their own metadata quorum.'],
          avoidWhen: 'Avoid it in ordinary application services; a coordinator lease is far less work.',
        },
        {
          name: 'Bully algorithm',
          plain:
            'The live process with the highest ID wins. Anyone who notices the leader is gone challenges all higher IDs; if none answers, it declares itself leader.',
          how: [
            'A process that suspects the leader sends **Election** to every process with a higher ID.',
            'Any higher process that is alive replies **OK** and starts its own election.',
            'If no higher process replies within a timeout, the sender broadcasts **Victory** and becomes leader.',
            'It assumes reliable, bounded-delay messages and a correct failure detector.',
          ],
          diagram: {
            title: 'Bully: highest live ID wins',
            alt: 'Process 5, the leader, has died. Process 2 sends election messages to 3, 4 and 5. Processes 3 and 4 reply OK and run their own elections. Process 4 gets no reply from 5 and broadcasts victory.',
            art: `
 ids: 1 2 3 4 [5 dead]
 2 -> Election -> 3, 4, 5
 3, 4 -> OK -> 2   (3 and 4 start their own)
 3 -> Election -> 4, 5;  4 -> OK
 4 -> Election -> 5   (no reply)
 4 -> Victory -> 1, 2, 3
`,
          },
          pros: ['Simple to explain and code.', 'Deterministic winner (highest ID).'],
          cons: [
            'Worst case O(n^2) messages.',
            'No quorum: a network partition can elect a leader on each side.',
            'A flapping high-ID node keeps forcing new elections.',
          ],
          useCases: ['Interview and textbook discussions.', 'Small trusted clusters on a reliable network, with fencing downstream.'],
          avoidWhen: 'Avoid it on real networks with partitions; majority-based election is the safe default.',
        },
        {
          name: 'Ring election (Chang and Roberts)',
          plain: 'Processes sit in a logical ring and pass the largest ID they have seen around it; the process whose own ID comes back is the leader.',
          how: [
            'Each starter sends its ID to its clockwise neighbour.',
            'A process forwards an ID larger than its own, swallows a smaller one and replaces it with its own if it has not sent yet.',
            'When a process receives its own ID, it is the largest: it sends an **Elected** message around the ring once.',
          ],
          diagram: {
            title: 'Ring: the largest ID travels all the way',
            alt: 'Four processes with IDs 3, 7, 2 and 5 form a ring. Smaller IDs are dropped as they meet larger ones. ID 7 travels around the whole ring and returns to process 7, which then announces itself as leader.',
            art: `
      [3] ---> [7]
       ^         |
       |         v
      [5] <--- [2]
 3 dropped at 7; 2 dropped at 5
 5 dropped at 7; 7 goes all the way
 7 sees its own id -> Elected(7) once around
`,
          },
          pros: ['O(n log n) messages on average, n^2 worst case.', 'No broadcast needed, only neighbour links.'],
          cons: [
            'One broken link or slow node stalls the ring.',
            'No quorum, so it shares Bully’s split-brain risk.',
            'Ring maintenance on membership change.',
          ],
          useCases: ['Token-ring style networks and teaching.', 'Interview comparison with Bully and Raft.'],
          avoidWhen: 'Avoid it in production service fleets; use a coordinator lease or Raft.',
        },
      ],
    },
    {
      name: 'Other coordination recipes',
      intro:
        'The same primitives (sessions, leases, ordered keys, watches) build more than locks. These recipes come up in design rounds when work must be split or phases must line up.',
      strategies: [
        {
          name: 'Group membership with ephemeral keys',
          plain:
            'Every live worker keeps one lease-bound key under a prefix; the set of keys is the live member list, and a watch tells everyone when it changes.',
          how: [
            'Worker registers `/members/<id>` bound to its session or lease.',
            'A rebalancer watches the prefix and recomputes shard ownership when members join or leave.',
            'Owners claim shards with their own lease-bound keys (`/owners/shard-7 = worker-3`) so a dead worker’s shards free up automatically.',
          ],
          diagram: {
            title: 'Members and shard owners',
            alt: 'Three workers keep lease-bound member keys. A rebalancer watches the member prefix and writes owner keys for six shards. When worker 2 dies its member key expires, and the rebalancer moves shards 3 and 4 to the others.',
            art: `
 /members/w1 (lease)  /members/w2 (lease)
 /members/w3 (lease)
 rebalancer watches /members/
   /owners/s1,s2 = w1
   /owners/s3,s4 = w2   <- w2 lease expires
   /owners/s5,s6 = w3
 -> s3 -> w1, s4 -> w3 (next revision)
`,
          },
          pros: ['Crash cleanup through leases.', 'One source of truth for who owns what.'],
          cons: ['Rebalancing storms if leases flap.', 'Owners still need fencing when they write shard data.'],
          useCases: ['Partitioned consumers, shard-per-worker pipelines.', 'Cluster managers that assign partitions to nodes and move them on failure.'],
          avoidWhen: 'Avoid it when your queue or stream already assigns partitions (Kafka consumer groups) and you would only duplicate that.',
        },
        {
          name: 'Config and feature flags with watches',
          plain: 'Store small, rarely changing settings in the coordinator; every service watches the key and applies the new value when it changes.',
          how: [
            'Write config as a few KB under a versioned key (`/config/payments/v`).',
            'Services read once at start, then watch from the read revision so no update is missed.',
            'Validate before applying and keep last-known-good if the new value is bad.',
          ],
          diagram: {
            title: 'One write, many watchers',
            alt: 'An operator writes a new config value at revision 812. Hundreds of services watching that key get the change and apply it after validation. A service that reconnects resumes the watch from its last revision.',
            art: `
 operator: put /config/pay {limit: 500} rev 812
                 |
        +--------+--------+
        v        v        v
     [svc] x 300 watch from rev 811
     validate -> apply -> or keep old
 reconnect: watch from last seen rev
`,
          },
          pros: ['Consistent, ordered updates with history (revisions).', 'Fast propagation without restarts.'],
          cons: ['Fan-out grows with watchers; keep values small.', 'A bad value reaches everyone fast unless staged.'],
          useCases: ['Kill switches, rate limits, routing weights.', 'Leader-published shard maps.'],
          avoidWhen: 'Avoid it for large or frequently changing data; use a config service or object store and keep only a pointer in the coordinator.',
        },
        {
          name: 'Barriers, double barriers and semaphores',
          plain: 'Recipes that make a group wait until everyone is ready, or let at most N workers in at once.',
          how: [
            'Barrier: workers block until a barrier key is deleted by the coordinator of the phase.',
            'Double barrier: workers enter when N have joined and leave only when all have finished.',
            'Semaphore: up to N lease-bound slot keys; a worker holds one slot while it runs (Curator `InterProcessSemaphoreV2`).',
          ],
          diagram: {
            title: 'Semaphore of 3 slots',
            alt: 'Three workers hold lease-bound slot keys for a semaphore of size three. A fourth worker waits on the slot prefix. When one worker finishes and deletes its slot, the waiting worker gets it.',
            art: `
 /sem/reindex/  max=3
   slot w1 (lease)  slot w2 (lease)
   slot w3 (lease)
 w4: 3 slots taken -> watch prefix
 w2 finishes -> delete slot
 w4 creates slot -> runs
`,
          },
          pros: ['Bound concurrency against a fragile dependency.', 'Phase alignment for batch or test jobs.'],
          cons: ['Barriers block forever if one member never arrives; add timeouts.', 'Every enter and leave is a consensus write.'],
          useCases: ['At most 3 concurrent reindex jobs against a database.', 'Start a distributed load test only when all agents are ready.'],
          avoidWhen: 'Avoid it for high-rate admission control; use a rate limiter or a queue with a fixed worker pool.',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Session expiry ignored by the client',
      plain: 'The coordinator expired the worker’s session, but the code never noticed and kept acting as leader or lock holder.',
      symptom:
        'Two workers both log “I am leader”. Ephemeral member keys are gone but the worker still runs, so the rebalancer hands its shards to someone else.',
      detect:
        'Alert on session or lease expiry events (Curator `ConnectionState.LOST`, etcd `sess.Done()` firing, ZooKeeper `Expired` state) and on overlapping leadership log lines from two hosts.',
      prevent:
        'Treat SUSPENDED as “pause leader work” and LOST or expired as “stop now”. Wire the stop into the work loop (context cancel), then create a fresh session and campaign again.',
      fix: 'Kill or restart the stale worker, reconcile any duplicate output, and add a test that pauses the process (SIGSTOP) past the session timeout.',
      diagram: {
        title: 'Expired but still working',
        alt: 'Worker A holds leadership with session s1. A pauses and s1 expires, so the coordinator deletes A’s key and B becomes leader. A resumes without checking its session and keeps writing alongside B.',
        art: `
 t0  A leader (session s1)
 t1  A paused 12 s, s1 timeout 6 s
 t2  coordinator: s1 expired, key gone
 t3  B campaigns -> leader
 t4  A resumes, never checks state
     A and B both write  <- bug
 fix: on expiry, stop work, new session
`,
      },
    },
    {
      name: 'Leader exits when renewal is slow',
      plain: 'The control plane gets slow, renewals miss their deadline, and every leader-elected component gives up at the same moment.',
      symptom:
        'During an etcd or API server slowdown, controllers log that they lost the lease and restart together; reconciliation stops for minutes and restarts add more load.',
      detect:
        'Log lines such as `failed to renew lease` or `leaderelection lost`, container restart counts on controllers, API request latency p99 and `etcd_disk_wal_fsync_duration_seconds` rising at the same time.',
      prevent:
        'Size the renew deadline above control-plane p99 under load (client-go core defaults: 15 s lease, 10 s renew deadline, 2 s retry). Keep coordinator latency healthy with dedicated disks and limits on noisy clients.',
      fix: 'Restore control-plane latency first (shed load, move noisy writers), then let leaders re-campaign; stagger restarts of components that share the store.',
    },
    {
      name: 'Stale leadership read from a follower',
      plain: 'A client asks a follower who the leader is, gets yesterday’s answer and sends work to a node that no longer leads.',
      symptom: 'Bursts of “not leader” errors or, worse, writes accepted by an old leader right after failover.',
      detect: 'Compare the leader term or revision in responses with the latest one; count requests rejected with stale-term errors after each election.',
      prevent:
        'Use linearizable reads for leadership and locks (etcd’s default; ZooKeeper `sync()` before `getData`). Have the leader include its term on every request and reject lower terms downstream.',
      fix: 'Switch the read path to linearizable, add term checks at the receiver, and replay or reconcile requests accepted during the stale window.',
    },
    {
      name: 'Fencing check bypassed on a side path',
      plain: 'The main database checks the fencing token, but the same job also writes to a cache, a bucket or sends emails without any check.',
      symptom: 'After a leader change the database is correct, yet customers get duplicate emails or a cache or object holds the old leader’s output.',
      detect: 'Audit logs that record the token with each side effect; duplicates with lower tokens after an election.',
      prevent:
        'List every side effect the holder performs. Pass the token to each one: conditional writes on objects, idempotency keys on external APIs, or route side effects through an outbox written in the fenced transaction.',
      fix: 'Remove or correct the stale side effects, then move them behind the fenced write (outbox pattern).',
    },
    {
      name: 'Half-finished work after lock expiry',
      plain: 'The holder crashed halfway through a multi-step job. The lock was freed correctly, but the next holder starts from a broken state.',
      symptom: 'The next run fails on duplicate keys or silently produces half of a batch twice.',
      detect: 'Track a per-run status record (started, step N done, finished); alert on runs that started but never finished.',
      prevent:
        'Make each step idempotent and write a progress checkpoint with the fencing token; the next holder runs recovery from the last checkpoint before new work.',
      fix: 'Run the recovery step by hand from the checkpoint, then add the checkpoint and resume logic to the job.',
    },
    {
      name: 'Per-request locking overloads the coordinator',
      plain: 'A lock taken on every user request turns a low-rate control-plane store into a hot data-path dependency.',
      symptom:
        'Coordinator write latency climbs with traffic; unrelated users of the same cluster (for example Kubernetes) slow down; request latency gains several milliseconds per lock.',
      detect: 'Coordinator writes per second tracking user traffic, rising Raft proposal latency (`etcd_server_proposals_pending`), client lock wait time.',
      prevent:
        'Lock at coarse grain (own a shard for minutes) and use row-level locks or optimistic concurrency in the data store for per-request conflicts. Give heavy users their own cluster.',
      fix: 'Move per-request locks into the database (conditional update or `SELECT ... FOR UPDATE`), keeping the coordinator for ownership and election only.',
    },
    {
      name: 'Two clusters elect two leaders',
      plain: 'A job that must run once globally elects its leader in a per-region coordinator, so each region gets its own leader.',
      symptom: 'Global reports or billing runs happen once per region; counters double after a region is added.',
      detect: 'Count active leaders across regions for global singletons; alert when more than one reports running.',
      prevent:
        'Elect global singletons in one quorum spread across three regions, or split the job so each region owns a disjoint slice. During migrations between coordinators, use an explicit handoff key.',
      fix: 'Stop the extra leaders, reconcile duplicates, and move the election to a single global quorum or partition the work.',
      diagram: {
        title: 'One election per region',
        alt: 'Region A and region B each run their own etcd cluster. A global billing job campaigns in both, so each region elects a leader and billing runs twice. A single three-region quorum or a split by region fixes it.',
        art: `
 region A: [etcd A] -> leader billing-a
 region B: [etcd B] -> leader billing-b
 both run "global" billing -> 2x charges
 ---------------------------------------
 fix 1: one quorum across 3 regions
 fix 2: A bills EU, B bills US (disjoint)
`,
      },
    },
  ],
  matrix: {
    caption: 'Typical behaviour, single region unless noted. Latency is per acquire or per write.',
    rows: [
      {
        strategy: 'Raft consensus (etcd, Consul)',
        latency: 'Few ms per write',
        consistency: 'Linearizable',
        complexity: 'Medium to operate',
        cost: '3 or 5 small servers',
        bestFor: 'Coordination store',
      },
      {
        strategy: 'ZAB (ZooKeeper)',
        latency: 'Few ms writes, local reads',
        consistency: 'Linear writes, reads may lag',
        complexity: 'Medium (JVM)',
        cost: '3 or 5 servers',
        bestFor: 'Existing ZooKeeper shops',
      },
      {
        strategy: 'Multi-Paxos',
        latency: 'One RTT with stable leader',
        consistency: 'Linearizable',
        complexity: 'Very high to build',
        cost: 'Engineering time',
        bestFor: 'Storage engine authors',
      },
      {
        strategy: 'Single-node Redis lock',
        latency: 'Sub-ms',
        consistency: 'Lost on async failover',
        complexity: 'Low',
        cost: 'Existing Redis',
        bestFor: 'Efficiency locks',
      },
      {
        strategy: 'Redlock',
        latency: '1 to few ms (N calls)',
        consistency: 'Timing-dependent',
        complexity: 'Medium',
        cost: '5 Redis nodes',
        bestFor: 'Efficiency locks, HA',
      },
      {
        strategy: 'etcd lease lock',
        latency: 'Few ms',
        consistency: 'Linearizable plus token',
        complexity: 'Low with helpers',
        cost: 'etcd cluster',
        bestFor: 'Correctness locks',
      },
      {
        strategy: 'ZooKeeper sequential lock',
        latency: 'Few ms',
        consistency: 'Ordered plus token',
        complexity: 'Low with Curator',
        cost: 'ZK ensemble',
        bestFor: 'Fair queues',
      },
      {
        strategy: 'Database lock',
        latency: '1 to few ms',
        consistency: 'As strong as the DB primary',
        complexity: 'Low',
        cost: 'None extra',
        bestFor: 'Jobs next to their data',
      },
      {
        strategy: 'Fencing tokens',
        latency: '+1 compare per write',
        consistency: 'Rejects stale holders',
        complexity: 'Low to medium',
        cost: 'Schema change',
        bestFor: 'Any correctness lock',
      },
      {
        strategy: 'Lease leader election',
        latency: 'Failover ~lease length',
        consistency: 'Single leader only with fencing',
        complexity: 'Low',
        cost: 'Renew traffic',
        bestFor: 'Controllers, schedulers',
      },
      {
        strategy: 'Embedded Raft',
        latency: 'Failover ~1 to 2 s',
        consistency: 'Linearizable',
        complexity: 'High',
        cost: 'Own the consensus code',
        bestFor: 'Infrastructure products',
      },
      { strategy: 'Bully', latency: 'Timeouts plus O(n^2) msgs', consistency: 'Splits on partition', complexity: 'Low', cost: 'Messages', bestFor: 'Teaching' },
      {
        strategy: 'Ring (Chang and Roberts)',
        latency: 'One or two laps',
        consistency: 'Splits on partition',
        complexity: 'Low',
        cost: 'Ring upkeep',
        bestFor: 'Teaching',
      },
      {
        strategy: 'Group membership',
        latency: 'Detect ~lease length',
        consistency: 'Ordered events',
        complexity: 'Medium',
        cost: 'Watches',
        bestFor: 'Shard ownership',
      },
      {
        strategy: 'Config with watches',
        latency: 'Push in ms to s',
        consistency: 'Ordered by revision',
        complexity: 'Low',
        cost: 'Fan-out',
        bestFor: 'Small hot config',
      },
      {
        strategy: 'Barriers and semaphores',
        latency: 'Consensus write per enter',
        consistency: 'Linearizable',
        complexity: 'Low with recipes',
        cost: 'Writes',
        bestFor: 'Concurrency caps',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'Consensus coordinators (etcd, ZooKeeper, Consul servers) choose **C over A** during a partition: the minority side cannot grant locks, elect leaders or accept writes.',
      'PACELC: with no partition they still pay latency for consistency (**EC**): every write waits for fsync on a majority, and linearizable reads check with the leader.',
      'ZooKeeper trades some read consistency for latency by serving reads locally; `sync()` buys back freshness when it matters.',
      'A single Redis with async replication leans toward **A**: it keeps granting locks after failover even if it forgot one. Redlock adds a majority but still depends on timing, not on a consensus log.',
      'Bully and Ring elections have no quorum: in a partition both sides can elect a leader, which is availability bought with split brain.',
    ],
  },
  tools: [
    {
      name: 'etcd',
      type: 'Open source',
      pickWhen: 'You run Kubernetes or Go services and want leases, transactions, watches and lock or election helpers in one store.',
      avoidWhen: 'You would share the Kubernetes etcd with heavy app traffic; give apps their own cluster.',
    },
    {
      name: 'Apache ZooKeeper + Curator',
      type: 'Open source',
      pickWhen: 'You are on the JVM or already operate ZooKeeper and want ready recipes (locks, leader latch, semaphores, barriers).',
      avoidWhen: 'Starting fresh without other ZooKeeper users; the operational cost is high for one lock.',
    },
    {
      name: 'HashiCorp Consul (sessions + KV)',
      type: 'Open source',
      pickWhen: 'Consul already does your service discovery and you need simple leader election with `?acquire=`.',
      avoidWhen: 'You need high write rates; Consul KV is for small, low-churn data.',
    },
    {
      name: 'Kubernetes Lease API (client-go leaderelection)',
      type: 'Protocol',
      pickWhen: 'Controllers and operators running in Kubernetes that need one active replica.',
      avoidWhen: 'You need strict single-writer safety without adding fencing yourself.',
    },
    {
      name: 'Redis locks (SET NX PX, Redsync, Redisson)',
      type: 'Library',
      pickWhen: 'Efficiency locks where speed matters and a rare duplicate is tolerable.',
      avoidWhen: 'Correctness locks; prefer consensus plus fencing.',
    },
    {
      name: 'PostgreSQL advisory locks',
      type: 'Open source',
      pickWhen: 'The protected work lives in the same Postgres database.',
      avoidWhen: 'Connections go through a transaction-mode pooler, or many services need locks at high rates.',
    },
    {
      name: 'hashicorp/raft',
      type: 'Library',
      pickWhen: 'You are building infrastructure that needs its own replicated state machine.',
      avoidWhen: 'An application service only needs a leader; use a coordinator lease.',
    },
  ],
  companies: [
    {
      company: 'Google',
      what: 'Google’s Chubby paper describes a lock service intended for coarse-grained locking and reliable, low-volume storage, with advisory locks and a design emphasis on availability and reliability over raw performance. Several instances each served a few tens of thousands of clients concurrently.',
      source: {
        title: 'The Chubby lock service for loosely-coupled distributed systems (OSDI 2006)',
        url: 'https://research.google/pubs/the-chubby-lock-service-for-loosely-coupled-distributed-systems/',
      },
    },
    {
      company: 'Confluent (Apache Kafka)',
      what: 'Kafka stored its metadata in a separate ZooKeeper cluster. KIP-500 moves it into a Kafka-managed Raft quorum; standby controllers are the other nodes in that quorum, so a newly elected controller does not need a lengthy reload from an external store.',
      source: {
        title: 'Apache Kafka Needs No Keeper: Removing the Apache ZooKeeper Dependency',
        url: 'https://www.confluent.io/blog/removing-zookeeper-dependency-in-kafka/',
      },
    },
  ],
  lab: {
    title: 'Six coordination behaviours, measured',
    goal: 'See with numbers why leases need fencing, why 4 voters are worse than 3, how long leader failover takes for common configs, how Redlock breaks on an empty restart, why waiters watch their predecessor, and how Bully and Ring elections scale. A simplified simulation with assumed timings, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'About one second of CPU.'],
    file: {
      name: 'coordinator_lab.py',
      code: `import random

rnd = random.Random(7)


def pct(values, q):
    s = sorted(values)
    return s[min(len(s) - 1, int(q * len(s)))]


print("1) Lease lock + process pauses: stale writes per 1,000,000 lock holds")
holds = 1000000
pauses = []
for _ in range(holds):
    p = rnd.lognormvariate(-3.0, 1.0)  # most pauses are tens of ms
    if rnd.random() < 0.002:
        p += rnd.uniform(5, 60)  # rare stop-the-world, VM freeze or swap
    pauses.append(p)
for ttl in (5, 10, 30):
    expired = 0
    unsafe = 0
    for p in pauses:
        work = 1.0
        if p + work > ttl:
            expired += 1
            if p + work > ttl + 1.0:  # next holder already wrote at ttl+1
                unsafe += 1
    print("ttl %2d s: lease expired mid-work %5d, stale write lands after newer one %5d, with fencing accepted 0" % (ttl, expired, unsafe))

print("")
print("2) Quorum size vs downtime: each voter up 99% of the time, failures independent")
for n in (1, 2, 3, 4, 5, 7):
    need = n // 2 + 1
    up = 0.0
    for k in range(need, n + 1):
        comb = 1
        for i in range(k):
            comb = comb * (n - i) // (i + 1)
        up += comb * (0.99 ** k) * (0.01 ** (n - k))
    print("%d voters (quorum %d, tolerates %d): no-quorum %8.1f min/year" % (n, need, n - need, (1 - up) * 525600))

print("")
print("3) Leader crashes. Seconds until a new leader acts")


def failover(lease, renew, retry, trials=20000):
    out = []
    for _ in range(trials):
        age = rnd.uniform(0, renew)  # time since the last successful renewal
        wait = lease - age + rnd.uniform(0, retry)
        out.append(wait)
    return out


configs = [
    ("k8s Lease: duration 15 s, renew every 2 s, retry 2 s", 15, 2, 2),
    ("etcd election: session ttl 10 s, keepalive 3.3 s, watch", 10, 3.3, 0.1),
    ("ZooKeeper: session timeout 6 s, ping 2 s, watch       ", 6, 2, 0.1),
]
for name, lease, renew, retry in configs:
    w = failover(lease, renew, retry)
    print("%s avg %5.1f s  p99 %5.1f s" % (name, sum(w) / len(w), pct(w, 0.99)))
w = [rnd.uniform(1.0, 2.0) + 0.05 for _ in range(20000)]
print("Raft inside the store: election timeout 1-2 s         avg %5.1f s  p99 %5.1f s" % (sum(w) / len(w), pct(w, 0.99)))

print("")
print("4) Redlock, 5 Redis nodes, lock TTL 30 s: one node restarts while the lock is held")
trials = 100000
for mode in ("restart empty at once", "restart after TTL   "):
    double = 0
    for _ in range(trials):
        held = set(rnd.sample(range(5), 3))
        crashed = rnd.randrange(5)
        if crashed in held and mode.startswith("restart empty"):
            free_now = 5 - len(held) + 1
            if free_now >= 3:
                double += 1
    print("%s: second client also wins a majority in %5.1f%% of holds" % (mode, 100.0 * double / trials))

print("")
print("5) N waiters queued on one lock: watch notifications to drain the queue")
for n in (10, 100, 1000):
    herd = n * (n + 1) // 2
    print("N=%4d  all watch the lock key: %7d   each watches its predecessor: %4d" % (n, herd, n))

print("")
print("6) Classic election algorithms: messages after the leader dies")


def bully(n):
    alive = set(range(1, n))  # node n (highest) is dead
    msgs = 0
    started = set()
    queue = [1]
    while queue:
        i = queue.pop(0)
        if i in started:
            continue
        started.add(i)
        higher = [j for j in range(i + 1, n + 1)]
        msgs += len(higher)
        for j in higher:
            if j in alive:
                msgs += 1  # OK reply
                queue.append(j)
    leader = max(alive)
    msgs += len(alive) - 1  # victory
    return msgs


def ring(n):
    ids = list(range(1, n + 1))
    rnd.shuffle(ids)
    msgs = 0
    for start in range(n):
        token = ids[start]
        pos = (start + 1) % n
        msgs += 1
        while ids[pos] != token:
            if ids[pos] > token:
                break
            pos = (pos + 1) % n
            msgs += 1
    msgs += n  # elected message goes round once
    return msgs


for n in (5, 20, 100):
    print("n=%3d  bully (lowest notices): %5d msgs   ring (all start): %5d msgs" % (n, bully(n), ring(n)))
print("done")`,
    },
    run: 'python3 coordinator_lab.py',
    expect: [
      'ttl  5 s: lease expired mid-work  2059, stale write lands after newer one  2055, with fencing accepted 0',
      'ttl 30 s: lease expired mid-work  1184',
      '3 voters (quorum 2, tolerates 1): no-quorum    156.6 min/year',
      '4 voters (quorum 3, tolerates 1): no-quorum    311.2 min/year',
      'k8s Lease: duration 15 s, renew every 2 s, retry 2 s avg  15.0 s',
      'restart empty at once: second client also wins a majority in  60.0% of holds',
      'N=1000  all watch the lock key:  500500',
      'n=100  bully (lowest notices):  9899 msgs   ring (all start):   665 msgs',
      'done',
    ],
    sample: `1) Lease lock + process pauses: stale writes per 1,000,000 lock holds
ttl  5 s: lease expired mid-work  2059, stale write lands after newer one  2055, with fencing accepted 0
ttl 10 s: lease expired mid-work  1905, stale write lands after newer one  1862, with fencing accepted 0
ttl 30 s: lease expired mid-work  1184, stale write lands after newer one  1137, with fencing accepted 0
2) Quorum size vs downtime: each voter up 99% of the time, failures independent
1 voters (quorum 1, tolerates 0): no-quorum   5256.0 min/year
2 voters (quorum 2, tolerates 0): no-quorum  10459.4 min/year
3 voters (quorum 2, tolerates 1): no-quorum    156.6 min/year
4 voters (quorum 3, tolerates 1): no-quorum    311.2 min/year
5 voters (quorum 3, tolerates 2): no-quorum      5.2 min/year
7 voters (quorum 4, tolerates 3): no-quorum      0.2 min/year
3) Leader crashes. Seconds until a new leader acts
k8s Lease: duration 15 s, renew every 2 s, retry 2 s avg  15.0 s  p99  16.7 s
etcd election: session ttl 10 s, keepalive 3.3 s, watch avg   8.4 s  p99  10.0 s
ZooKeeper: session timeout 6 s, ping 2 s, watch        avg   5.1 s  p99   6.0 s
Raft inside the store: election timeout 1-2 s         avg   1.5 s  p99   2.0 s
4) Redlock, 5 Redis nodes, lock TTL 30 s: one node restarts while the lock is held
restart empty at once: second client also wins a majority in  60.0% of holds
restart after TTL   : second client also wins a majority in   0.0% of holds
5) N waiters queued on one lock: watch notifications to drain the queue
N=  10  all watch the lock key:      55   each watches its predecessor:   10
N= 100  all watch the lock key:    5050   each watches its predecessor:  100
N=1000  all watch the lock key:  500500   each watches its predecessor: 1000
6) Classic election algorithms: messages after the leader dies
n=  5  bully (lowest notices):    19 msgs   ring (all start):    20 msgs
n= 20  bully (lowest notices):   379 msgs   ring (all start):    92 msgs
n=100  bully (lowest notices):  9899 msgs   ring (all start):   665 msgs
done`,
    observe: [
      'A longer TTL reduces expiries (2059 to 1184 per million) but does **not** remove them: rare long pauses outlast any TTL. Almost every expiry turns into a stale write landing after a newer one. Fencing rejects all of them.',
      'Four voters tolerate the same single failure as three but have about **twice** the no-quorum time, because they need 3 up instead of 2. Two voters are worse than one. Use 3 or 5.',
      'Lease-based failover is about the lease length (15 s for client-go defaults); Raft’s internal election is about 1 to 2 s. Shorter leases speed failover but raise false expiries.',
      'If a Redis node that granted the lock restarts empty, a second client can win 3 of 5 in the 60% of cases where that node was one of the holder’s three. Waiting a full TTL before rejoining removes this case in the model.',
      'With 1,000 waiters, watching the lock key sends about 500,000 notifications to drain the queue; watching your predecessor sends 1,000.',
      'Bully grows roughly with n^2 (9,899 messages at n=100); Ring with all nodes starting grows much slower here (665).',
    ],
    tryNext: [
      'In section 1, change `rnd.random() < 0.002` to `0.0002` (fewer long pauses) and see that the stale-write count falls but stays above zero.',
      'In section 2, change `0.99` to `0.999` and `0.01` to `0.001` to model better voters.',
      'In section 3, add a config with lease 5 s and renew 1 s to the `configs` list and compare failover time.',
      'In section 6, change the loop to `for n in (5, 20, 100, 300):` and compare growth.',
    ],
    realTool: {
      title: 'Optional: etcd locks, elections and leases in Docker',
      prereqs: ['Docker.', 'Port 2379 free.', 'Two terminal windows for the lock demo.'],
      files: [
        {
          name: 'lease_demo.sh',
          lang: 'bash',
          code: `ID=$(docker exec etcd etcdctl lease grant 5 | awk '{print $2}')
docker exec etcd etcdctl put --lease=$ID /members/w1 up
docker exec etcd etcdctl get /members --prefix
sleep 7
docker exec etcd etcdctl get /members --prefix`,
        },
      ],
      run: [
        'docker run -d --name etcd -p 2379:2379 quay.io/coreos/etcd:v3.5.13 etcd --listen-client-urls http://0.0.0.0:2379 --advertise-client-urls http://127.0.0.1:2379',
        'Terminal 1: docker exec -it etcd etcdctl lock mutex1',
        'Terminal 2: docker exec -it etcd etcdctl lock mutex1   (blocks until terminal 1 presses Ctrl-C)',
        'bash lease_demo.sh',
        'docker exec -it etcd etcdctl elect my-election p1',
        'docker rm -f etcd',
      ],
      expected: [
        'Terminal 1 prints a key such as `mutex1/694d...`: the lock key bound to its session lease. Terminal 2 prints nothing until terminal 1 exits, then prints its own key.',
        'The first `get` in lease_demo.sh shows `/members/w1`; after 7 s the 5 s lease has expired and the second `get` prints nothing.',
        '`etcdctl elect` prints the election key and the proposal `p1` while it holds leadership.',
      ],
    },
  },
  math: {
    question:
      'An order service at 4,000 requests/s wants an etcd lock per order to stop double processing. Is that a good idea, and what does a shard-ownership design cost instead?',
    assumptions: [
      'A 3-node etcd on good SSDs sustains about 10,000 writes/s (approximation; benchmark your own cluster).',
      'One lock costs 2 writes (create the lock key, delete it); session leases are shared, so lease grants are ignored.',
      'Write latency is about 3 ms in one region and about 60 ms to a cross-region majority (typical).',
      'Alternative: 50 workers own 64 shards with 10 s leases and keepalives every 3.3 s; a rolling deploy moves every shard twice in 10 minutes.',
      'Worst process pause observed is about 8 s (assumption from GC logs).',
    ],
    steps: [
      { say: 'Lock writes per second for per-request locking', expr: '4000 * 2', value: 8000, unit: 'writes/s' },
      { say: 'Share of the etcd write budget', expr: 's1 / 10000 * 100', value: 80, unit: '%' },
      { say: 'Added latency per request in one region', expr: '2 * 3', value: 6, unit: 'ms' },
      { say: 'Added latency per request with a cross-region quorum', expr: '2 * 60', value: 120, unit: 'ms' },
      { say: 'Shard-ownership keepalives (cheap, not log writes)', expr: '50 / 3.3', value: 15.15, unit: 'keepalives/s' },
      { say: 'Ownership writes during a rolling deploy', expr: '64 * 2 / 600', value: 0.2133, unit: 'writes/s' },
      { say: 'Write reduction factor', expr: 's1 / s6', value: 37500, unit: 'x' },
      { say: 'Minimum lease TTL: worst pause + renew interval + 2 s margin', expr: '8 + 3.3 + 2', value: 13.3, unit: 's' },
    ],
    answer:
      'Per-request locks would use about **80%** of etcd’s write budget and add 6 ms (120 ms cross-region) to every request, so no. Route each order to the worker that owns its shard; ownership costs about 15 keepalives/s and well under 1 write/s. Use a lease TTL of about 15 s, and put the ownership revision on every database write as a fencing token.',
    sanity:
      'A coordinator is sized for control-plane rates: tens to hundreds of writes per second is comfortable; thousands per request path is a design smell. A 15 s TTL also means about 15 s of failover per shard, which is acceptable for a queue-backed order pipeline.',
  },
  practice: [
    {
      q: 'Your nightly billing job uses a Redis `SET NX PX` lock. After a Redis failover, two replicas ran the job. What is the core issue?',
      options: [
        'The TTL was too long',
        'Redis replication is asynchronous, so the new primary may not have the lock key',
        'The release script was wrong',
        'Redis keys are case-sensitive',
      ],
      answer: 1,
      why: 'A lock written to the old primary but not yet replicated is lost on promotion. For correctness, use consensus plus fencing or make the job idempotent.',
    },
    {
      q: 'Which cluster size is the best default for an etcd or ZooKeeper ensemble in one region with three zones?',
      options: ['2 voters', '4 voters', '6 voters', '3 voters, one per zone (5 if you must survive two failures)'],
      answer: 3,
      why: 'Even sizes add a node without adding fault tolerance and raise the chance of losing quorum. Spread voters across zones.',
    },
    {
      q: 'A leader holds an etcd lease lock, pauses for 20 s in GC, and the lease (TTL 10 s) expires. Another worker takes over. What prevents the old leader’s late write from corrupting data?',
      options: [
        'The storage rejects writes whose fencing token (lock revision) is lower than the highest it has seen',
        'A longer TTL',
        'etcd blocks the paused process',
        'Linearizable reads',
      ],
      answer: 0,
      why: 'Only the resource can reject the stale write, because the paused process does not know it lost the lock.',
    },
    {
      q: '1,000 workers wait on one ZooKeeper lock and each watches the lock znode. Every release causes a CPU spike on the ensemble. What is the standard fix?',
      options: [
        'Increase the session timeout',
        'Use a bigger ensemble',
        'Each waiter watches only the sequential znode just before its own',
        'Poll every second instead',
      ],
      answer: 2,
      why: 'Watching the predecessor wakes exactly one waiter per release instead of all of them.',
    },
    {
      q: 'Kubernetes controllers all restarted during an etcd slowdown, logging lost leases. What is the most useful first change?',
      options: [
        'Shorten the lease duration',
        'Fix control-plane latency (disks, noisy clients) and keep renew deadlines above its p99',
        'Run more controller replicas',
        'Switch to the Bully algorithm',
      ],
      answer: 1,
      why: 'Renewals failing past their deadline is a symptom. Shorter leases or more replicas would make the herd worse.',
    },
  ],
  rapidFire: [
    {
      q: 'Why is a lease not enough to make a lock safe?',
      a: 'The holder cannot tell when it has been paused past the lease. Only the resource can stop it, by checking a fencing token on every write.',
    },
    {
      q: 'Efficiency lock vs correctness lock?',
      a: 'Efficiency: a rare double run just wastes work, so Redis is fine. Correctness: a double run corrupts data, so use consensus plus fencing, or idempotent writes.',
    },
    {
      q: 'Why odd cluster sizes?',
      a: 'Quorum is floor(n/2)+1. Four voters still tolerate one failure, like three, but need three up, so they lose quorum more often.',
    },
    {
      q: 'What does a session give you in ZooKeeper?',
      a: 'A heartbeat-backed lifetime. Ephemeral znodes created in it disappear when it expires, which gives automatic cleanup for locks and membership.',
    },
    {
      q: 'Why not Bully or Ring in production?',
      a: 'They have no quorum, so a partition can elect two leaders. Production systems use a majority (Raft, ZAB) or a lease in a store built on one.',
    },
  ],
  scenarios: [
    {
      prompt: 'A nightly billing job runs on 3 replicas of a service for availability. Make it run once per night, and keep it safe if a replica dies mid-run.',
      level: 'SDE-2',
      clarify: [
        'What happens if billing runs twice: double charges or just wasted work?',
        'How long does a run take (p99), and how late may it start?',
        'Is there already etcd, ZooKeeper, Consul or Postgres available to the service?',
      ],
      estimate: [
        'One run per night, about 40 minutes at p99, 2 million invoices.',
        'Failover target: another replica resumes within a few minutes; no invoice charged twice.',
      ],
      design: [
        'Take a lock row in the billing Postgres: conditional update on `locks(name, owner, expires, version)` with a 2 minute expiry, renewed every 30 s.',
        'Write progress checkpoints (last invoice id, version) in the same database; a new holder resumes from the checkpoint.',
        'Charge with an idempotency key per invoice and include the lock version in each invoice update so a stale holder is rejected.',
        'Stop work immediately if a renewal fails.',
      ],
      failures: [
        'Holder pauses past expiry: its invoice updates carry an old version and fail; idempotency keys stop duplicate charges at the payment provider.',
        'Holder crashes mid-run: the lock expires, the next replica resumes from the checkpoint.',
      ],
      tradeoffs: [
        'Database lock avoids a new system and lets lock and data share a transaction, but ties the job to the primary database.',
        'A 2 minute expiry delays recovery a little but tolerates long GC pauses.',
      ],
      signal: 'Asks what a duplicate costs before choosing a lock, and combines lock, checkpoint, fencing and idempotency instead of trusting the lock alone.',
    },
    {
      prompt:
        'Design shard ownership for 500 stateful stream workers processing 20,000 partitions across 3 zones, with safe handoff and no double processing during deploys or zone loss.',
      level: 'SDE-3',
      clarify: [
        'Does output go to a store that can check a token (conditional writes), or to external systems?',
        'What handoff pause per partition is acceptable: seconds or minutes?',
        'How much state per partition must move or be rebuilt on handoff?',
      ],
      estimate: [
        '500 workers with 10 s leases: about 150 keepalives/s. Rebalancing writes only on membership change.',
        'Rolling deploy of 500 workers over 30 minutes moves about 40 partitions per restart; at a few ms per write, coordinator load stays low (approximation).',
      ],
      design: [
        'Dedicated 5-voter etcd across 3 zones (2+2+1); no app traffic on the Kubernetes etcd.',
        'Workers hold lease-bound member keys; one elected assigner writes `/owners/<partition> = worker, epoch` with a transaction, moving partitions in small batches.',
        'Handoff: assigner marks the partition draining, the old owner flushes and acks, then the new owner takes it with epoch+1. On lease loss, the assigner reassigns after the lease expires.',
        'Every output write carries (partition, epoch); the sink rejects lower epochs. Offsets are committed with the output in one transaction where possible.',
      ],
      failures: [
        'Zone loss: 2 of 5 voters gone, quorum remains; the assigner moves orphaned partitions after their leases expire, rate-limited to avoid overload.',
        'Assigner itself fails: standby wins the election in about one lease; owners keep processing on the current map meanwhile.',
      ],
      tradeoffs: [
        'Cooperative draining handoff is slower but avoids duplicate work; forced reassignment after lease expiry relies on epochs for safety.',
        'A central assigner is simpler to reason about than every worker self-balancing, at the cost of one more elected role.',
      ],
      diagram: {
        title: 'Assigner, owners and epoch fencing',
        alt: 'An elected assigner watches worker membership in etcd and writes partition owners with epochs. Workers process their partitions and write output tagged with partition and epoch. The sink rejects any write with an older epoch.',
        art: `
 [etcd 5 voters, 3 zones]
   /members/w*   (leases)
   /owners/p17 = w42, epoch 9
      ^ txn             | watch
 [assigner (elected)]   v
                 [worker w42] -> sink
                  write(p17, epoch 9)
 sink: reject epoch < max seen for p17
`,
      },
      signal:
        'Separates election, membership and assignment, quantifies coordinator load, designs a draining handoff, and makes the sink the final safety check with epochs.',
    },
  ],
  sources: [
    { title: 'How to do distributed locking (Martin Kleppmann)', url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html' },
    { title: 'Is Redlock safe? (antirez)', url: 'https://antirez.com/news/101' },
    { title: 'Distributed locks with Redis (Redlock)', url: 'https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/' },
    { title: 'The Raft consensus algorithm', url: 'https://raft.github.io/' },
    { title: 'ZooKeeper Programmer’s Guide (3.9)', url: 'https://zookeeper.apache.org/doc/r3.9.2/zookeeperProgrammers.html' },
    { title: 'Apache Curator recipes', url: 'https://curator.apache.org/docs/recipes/' },
    { title: 'etcd API guarantees (linearizable vs serializable)', url: 'https://etcd.io/docs/v3.5/learning/api_guarantees/' },
    { title: 'etcd concurrency API reference (Lock, Election)', url: 'https://etcd.io/docs/v3.5/dev-guide/api_concurrency_reference_v3/' },
    { title: 'Kubernetes: Leases', url: 'https://kubernetes.io/docs/concepts/architecture/leases/' },
    { title: 'client-go leaderelection package', url: 'https://pkg.go.dev/k8s.io/client-go/tools/leaderelection' },
    {
      title: 'Consul: application leader election',
      url: 'https://developer.hashicorp.com/consul/docs/dynamic-app-config/sessions/application-leader-election',
    },
    { title: 'PostgreSQL: explicit locking (advisory locks)', url: 'https://www.postgresql.org/docs/current/explicit-locking.html' },
    { title: 'PgBouncer features (pooling modes)', url: 'https://www.pgbouncer.org/features.html' },
    { title: 'Bully algorithm', url: 'https://en.wikipedia.org/wiki/Bully_algorithm' },
    { title: 'Chang and Roberts algorithm', url: 'https://en.wikipedia.org/wiki/Chang_and_Roberts_algorithm' },
  ],
};

export default c;
