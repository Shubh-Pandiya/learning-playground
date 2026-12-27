import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'consensus',
  phase: 'distributed',
  title: 'Consensus and coordination',
  minutes: 45,
  hook: 'Leader election, locks and configuration all need machines to agree on one answer, even while some of them crash or lose messages.',
  analogy:
    'A committee must pick a chair by vote, but some members are stuck in traffic and some phone calls drop. A rule like "you need a majority, and newer meetings override older ones" lets them agree without everyone present.',
  plain: [
    '**Consensus** means getting several nodes to agree on one value, such as "who is the leader" or "what is the next log entry", and never change their minds. It is hard because messages can be delayed or lost, nodes can crash, and a slow node looks exactly like a dead one. You cannot tell the difference, so you must design for both.',
    '**Raft** is a consensus algorithm designed to be understandable. Time is split into numbered **terms**. Each term has at most one **leader**. If a follower hears nothing from a leader for a random **election timeout**, it becomes a **candidate**, increases the term and asks for votes. A node that gets votes from a **majority** becomes leader. Because two majorities always overlap, two leaders cannot win the same term.',
    'The leader then handles all writes. It appends each command to its **log** and sends it to followers. Once a **majority** has stored the entry, it is **committed**: it will survive any later leader change, and the leader can apply it and reply. A cluster of 5 nodes keeps working with 2 down; a cluster of 3 survives 1 down. Each write costs a round trip to a majority, so consensus is used for small, critical data, not bulk traffic.',
    'Most teams do not implement Raft themselves. They use a coordination service such as **etcd** (Raft-based) or **ZooKeeper** (a similar protocol called Zab) for leader election, locks, configuration and service membership. Locks there are usually **leases**: they expire unless renewed. A paused process may still think it holds an expired lease, so storage should check a **fencing token**, an increasing number issued with each lease, and reject writes with an older one.',
  ],
  terms: [
    { term: 'Consensus', means: 'Getting a group of nodes to agree on a single value, and keep that decision even if some nodes fail.' },
    { term: 'Term', means: 'A numbered period in Raft with at most one leader. A higher term always wins over a lower one.' },
    { term: 'Election timeout', means: 'A randomized wait after which a follower that has not heard from a leader starts an election.' },
    { term: 'Majority quorum', means: 'More than half of the nodes, such as 3 of 5. Any two majorities share at least one node.' },
    { term: 'Committed entry', means: 'A log entry stored on a majority. It survives leader changes and can be applied safely.' },
    { term: 'Lease', means: 'A lock or role that is granted for a fixed time and expires unless renewed.' },
    { term: 'Fencing token', means: 'An increasing number issued with each lock or lease; storage rejects writes with an older token.' },
  ],
  figures: [
    {
      diagram: {
        type: 'sequence',
        title: 'Raft: election, then log replication',
        actors: ['Client', 'Node A', 'Node B', 'Node C'],
        messages: [
          { from: 'Node A', to: 'Node B', label: 'RequestVote (term 5)', tone: 'info' },
          { from: 'Node A', to: 'Node C', label: 'RequestVote (term 5)', tone: 'info' },
          { from: 'Node B', to: 'Node A', label: 'vote granted', dashed: true, tone: 'ok' },
          { from: 'Client', to: 'Node A', label: 'set x = 7' },
          { from: 'Node A', to: 'Node B', label: 'AppendEntries [x = 7]' },
          { from: 'Node A', to: 'Node C', label: 'AppendEntries [x = 7]' },
          { from: 'Node B', to: 'Node A', label: 'stored', dashed: true, tone: 'ok' },
          { from: 'Node A', to: 'Client', label: 'ok (committed on 2 of 3)', dashed: true, tone: 'ok' },
        ],
        caption: 'A majority of 3 is 2, counting the leader itself. Node C can be slow or down.',
      },
      words: [
        'Node A timed out, raised the term to 5 and asked the others for votes.',
        'With its own vote plus Node B, it has a majority, so it is leader for term 5.',
        'A client write goes into the leader log and out to followers.',
        'As soon as one follower stores it, 2 of 3 nodes have it, so it is committed and the client gets "ok".',
      ],
    },
    {
      diagram: {
        type: 'sequence',
        title: 'Fencing tokens stop a stale lock holder',
        actors: ['Lock service', 'Worker 1', 'Worker 2', 'Storage'],
        messages: [
          { from: 'Lock service', to: 'Worker 1', label: 'lease granted, token 33' },
          { from: 'Worker 1', to: 'Worker 1', label: 'long GC pause, lease expires', tone: 'warn' },
          { from: 'Lock service', to: 'Worker 2', label: 'lease granted, token 34' },
          { from: 'Worker 2', to: 'Storage', label: 'write (token 34)', tone: 'ok' },
          { from: 'Worker 1', to: 'Storage', label: 'write (token 33)', tone: 'bad' },
          { from: 'Storage', to: 'Worker 1', label: 'rejected: 33 < 34', dashed: true, tone: 'bad' },
        ],
      },
      words: [
        'Worker 1 gets the lease with token 33, then freezes in a long pause.',
        'Its lease expires and Worker 2 gets the lease with token 34 and writes.',
        'Worker 1 wakes up still believing it holds the lock and tries to write.',
        'Storage has already seen 34, so it rejects 33. The lease alone could not stop this.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Consensus is hard because messages are delayed or lost and a slow node cannot be told apart from a dead one.',
      why: 'Designs that assume timeouts mean "dead" end up with two leaders.',
      kw: ['consensus', 'agreement', 'slow node', 'timeout'],
    },
    {
      text: 'Raft uses terms; a candidate needs votes from a majority, so at most one leader exists per term.',
      why: 'Majority overlap is the core reason consensus is safe.',
      kw: ['raft', 'term', 'election', 'majority', 'vote'],
    },
    {
      text: 'An entry is committed once a majority stores it; committed entries survive any leader change.',
      why: 'Replying before a majority stores the write can lose acknowledged data.',
      kw: ['commit', 'log replication', 'appendentries', 'majority'],
    },
    {
      text: 'A cluster of 2f + 1 nodes tolerates f failures: 3 nodes survive 1, 5 survive 2.',
      why: 'Even-sized clusters add cost without adding fault tolerance.',
      kw: ['2f+1', 'odd number', 'fault tolerance', '3 nodes', '5 nodes'],
    },
    {
      text: 'Use etcd or ZooKeeper for leader election, locks, config and membership instead of building consensus yourself.',
      why: 'Home-made consensus is a common source of subtle, data-losing bugs.',
      kw: ['etcd', 'zookeeper', 'coordination', 'leader election'],
    },
    {
      text: 'Leases expire, but a paused holder may not notice; storage must check fencing tokens and reject older ones.',
      why: 'Without fencing, a stale lock holder can overwrite newer data after a GC pause.',
      kw: ['lease', 'fencing token', 'gc pause', 'stale lock'],
    },
  ],
  cards: [
    { q: 'Why can a node not tell a dead peer from a slow one?', a: 'Both look the same: no reply before the timeout.' },
    { q: 'What is a Raft term?', a: 'A numbered period with at most one leader; higher terms override lower ones.' },
    { q: 'Why is the election timeout randomized?', a: 'So nodes rarely start elections at the same moment and split the vote.' },
    { q: 'When is a Raft log entry committed?', a: 'When it is stored on a majority of nodes.' },
    { q: 'How many failures does a 5-node Raft cluster tolerate?', a: 'Two; the remaining 3 still form a majority.' },
    { q: 'Why is a 4-node cluster no better than 3 for fault tolerance?', a: 'A majority of 4 is 3, so it still tolerates only 1 failure.' },
    { q: 'What is a fencing token?', a: 'An increasing number issued with each lease; storage rejects any write with an older number.' },
    { q: 'Name two common uses of etcd or ZooKeeper.', a: 'Leader election and storing small shared config or membership data.' },
  ],
  mcq: [
    {
      q: 'Three replicas of a job scheduler must ensure only one runs jobs at a time, even across failures. What fits best?',
      options: ['Each replica checks a cron timestamp', 'Leader election through etcd or ZooKeeper, with fencing on side effects', 'A load balancer health check', 'Run all three and hope duplicates are rare'],
      answer: 1,
      why: 'A coordination service gives a single leader using consensus, and fencing blocks a stale leader. A health check is tempting but it only says a node is up, not that it alone is in charge.',
    },
    {
      q: 'You need a consensus cluster that survives two simultaneous node failures. How many nodes?',
      options: ['3', '4', '6', '5'],
      answer: 3,
      why: 'Tolerating f failures needs 2f + 1 nodes, so 5. Four is the tempting answer, but a majority of 4 is 3, so losing 2 leaves no majority.',
    },
    {
      q: 'A worker holds a 10-second lock lease, pauses for 15 seconds in GC, then writes. Another worker already took over. What stops the bad write?',
      options: ['A fencing token checked by the storage layer', 'A longer lease', 'Retrying the write', 'Using UDP for lock messages'],
      answer: 0,
      why: 'The storage rejects writes carrying an older token than it has seen. A longer lease is tempting but any pause can still outlast it.',
    },
    {
      q: 'A team wants to store 50 TB of user events in a Raft-replicated store for "strong consistency". What is the main concern?',
      options: ['Raft cannot store strings', 'Raft needs an even number of nodes', 'Every write needs a majority round trip through one leader, so throughput is limited', 'Raft does not survive any failures'],
      answer: 2,
      why: 'One Raft group funnels writes through a single leader, which limits throughput, so bulk data is sharded into many groups or kept elsewhere. "Raft does not survive failures" is false; it survives a minority failing.',
    },
  ],
  scenarios: [
    {
      q: 'Your 3-node etcd cluster runs with 2 nodes in zone A and 1 in zone B. Zone A loses power for 20 minutes and the control plane rejects all writes, although the zone B node is healthy. Why, and how do you lay out the cluster instead? Would adding a fourth node in zone B help?',
      a: 'A 3-node cluster needs 2 votes for a majority, and the zone B node alone has 1, so it cannot elect a leader or commit anything. Put one node in each of 3 zones, or use 5 nodes spread 2-2-1 across 3 zones, so losing any single zone still leaves a majority (2 of 3, or at least 3 of 5). A fourth node in zone B does not help: a 2-2 split leaves 2 of 4 after losing either zone, which is not a majority. The cost is a cross-zone round trip, usually 1 to 2 ms, on every commit; monitor quorum health, leader changes and commit latency, and test by shutting down one zone.',
    },
    {
      q: 'A Raft cluster spans regions with about 150 ms round trip time. It uses a 50 ms heartbeat and a 150 to 300 ms election timeout. You see dozens of leader changes per hour, the term number climbing quickly, and write latency spikes. What is happening, and how do you tune it?',
      a: 'Heartbeats routinely take longer to arrive than the election timeout, so healthy followers believe the leader is dead and start elections, each one raising the term and pausing writes until a new leader is chosen. Set the heartbeat near the round trip time and the election timeout to about 10 times it, for example 1.5 to 3 s, still randomized so nodes do not start elections together. The trade-off is that a real leader crash now takes a few seconds to detect, so writes are unavailable for longer during a true failure. Monitor leader changes per hour and term growth, which should drop to near zero when nothing has failed.',
    },
  ],
  explain:
    'Explain to a new teammate why a distributed lock with a timeout is not enough on its own, and how a fencing token makes it safe.',
  kinds: ['coordinator'],
  read: [
    {
      title: 'In Search of an Understandable Consensus Algorithm (Raft paper)',
      url: 'https://raft.github.io/raft.pdf',
      note: 'Ongaro and Ousterhout. Read sections 5.1–5.4: terms, election, log replication, safety.',
      free: true,
    },
    {
      title: 'The Raft Consensus Algorithm (site and visualization)',
      url: 'https://raft.github.io/',
      note: 'Interactive animation of elections and replication. Watch it before the paper.',
      free: true,
    },
    {
      title: 'How to do distributed locking (Kleppmann)',
      url: 'https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html',
      note: 'Why leases alone are unsafe and how fencing tokens fix it.',
      free: true,
    },
    {
      title: 'MIT 6.5840 Distributed Systems schedule',
      url: 'https://pdos.csail.mit.edu/6.824/schedule.html',
      note: 'Raft and ZooKeeper lectures and the Raft lab, where you implement it yourself.',
      free: true,
    },
  ],
};

export default u;
