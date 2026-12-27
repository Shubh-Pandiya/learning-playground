import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'replication',
  phase: 'distributed',
  title: 'Replication',
  minutes: 45,
  hook: 'Copies of data keep you running when a machine dies and let you serve more reads, but copies can disagree.',
  analogy:
    'A head chef writes the recipe book and assistants copy each change into their own books. If an assistant copies late, a cook reading that book follows an old recipe. If the head chef leaves, someone must take over without two people both acting as head chef.',
  plain: [
    '**Replication** means keeping copies of the same data on several machines, called **replicas**. It gives three things: survive a machine failure, serve more reads, and put data closer to users. The hard part is keeping copies in step while data changes.',
    'The most common setup is **single-leader**. All writes go to one **leader**, which sends a log of changes to **followers**. Followers serve reads. If the leader waits for a follower to confirm before saying "done", replication is **synchronous**: safe but slower, and stuck if that follower is down. If it does not wait, replication is **asynchronous**: fast, but a crash can lose recent writes, and followers lag behind.',
    '**Replication lag** causes visible bugs. A user posts a comment, refreshes, reads from a lagging follower and the comment is gone. **Read-your-writes** consistency fixes that, for example by reading your own recent data from the leader. **Monotonic reads** stop time going backwards, for example by pinning a user to one follower. When the leader dies, **failover** promotes a follower. If the old leader comes back still thinking it leads, you get **split brain**: two leaders accepting conflicting writes. Fencing the old leader prevents that.',
    'Two other designs exist. **Multi-leader** lets several leaders accept writes, often one per region; it is fast for local writes but concurrent edits to the same data **conflict** and must be merged. **Leaderless** (Dynamo-style) sends each write to N replicas and waits for W acks, and each read asks R replicas. If **W + R > N**, every read overlaps at least one replica that has the latest write.',
  ],
  terms: [
    { term: 'Replica', means: 'A machine that holds a copy of the data.' },
    { term: 'Leader and follower', means: 'The leader accepts writes and streams changes; followers apply those changes and serve reads.' },
    { term: 'Synchronous replication', means: 'The leader waits for a follower to confirm a write before telling the client it succeeded.' },
    { term: 'Replication lag', means: 'How far a follower is behind the leader, from milliseconds to minutes under load.' },
    { term: 'Read-your-writes', means: 'A user always sees their own earlier writes, even if others may briefly see old data.' },
    { term: 'Failover', means: 'Promoting a follower to leader when the leader fails, then pointing clients at it.' },
    { term: 'Split brain', means: 'Two nodes both believe they are leader and accept writes, so data diverges.' },
    { term: 'Quorum', means: 'The minimum number of replicas that must respond. With W + R > N, reads and writes overlap.' },
  ],
  figures: [
    {
      diagram: {
        type: 'sequence',
        title: 'Single leader: one sync follower, one async',
        actors: ['Client', 'Leader', 'Follower A', 'Follower B'],
        messages: [
          { from: 'Client', to: 'Leader', label: 'write x = 5' },
          { from: 'Leader', to: 'Follower A', label: 'replicate x = 5 (sync)', tone: 'info' },
          { from: 'Follower A', to: 'Leader', label: 'ack', dashed: true, tone: 'ok' },
          { from: 'Leader', to: 'Client', label: 'ok', dashed: true, tone: 'ok' },
          { from: 'Leader', to: 'Follower B', label: 'replicate x = 5 (async, later)', tone: 'warn' },
          { from: 'Client', to: 'Follower B', label: 'read x → old value', tone: 'bad' },
        ],
        caption: 'Semi-synchronous: one follower always has the write; the async one may lag.',
      },
      words: [
        'The client writes to the leader.',
        'The leader waits for Follower A, so the write survives if the leader dies right after.',
        'It does not wait for Follower B, so the client gets a fast reply.',
        'A read that lands on Follower B before it catches up sees the old value. That is replication lag.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'Three ways to replicate',
        columns: [
          { name: 'Single-leader', tone: 'info', points: ['All writes to one node', 'Simple, no write conflicts', 'Leader is a write bottleneck', 'Failover needed on leader loss'] },
          { name: 'Multi-leader', tone: 'warn', points: ['A leader per region or device', 'Fast local writes, offline use', 'Concurrent edits conflict', 'Needs merge rules or CRDTs'] },
          { name: 'Leaderless', tone: 'violet', points: ['Write to N, wait for W acks', 'Read from R replicas', 'W + R > N for overlap', 'Repair stale copies on read'] },
        ],
        caption: 'PostgreSQL and MySQL default to single-leader; Cassandra and Dynamo-style stores are leaderless.',
      },
      words: [
        'Single-leader is the default: one place to write, so no conflicting writes.',
        'Multi-leader lets each region write locally, but two regions can change the same row at once.',
        'Leaderless spreads writes to several replicas and uses overlapping quorums to find the newest value.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Replication keeps copies for fault tolerance, read scaling and locality; the cost is keeping them in step.',
      why: 'Stating the goal first explains which replication style and settings fit.',
      kw: ['replica', 'copies', 'fault tolerance', 'read scaling'],
    },
    {
      text: 'Single-leader: writes go to the leader, which streams a change log to followers that serve reads.',
      why: 'It is the default in most SQL databases, so interviewers expect you to describe it first.',
      kw: ['leader', 'follower', 'single-leader', 'primary'],
    },
    {
      text: 'Sync replication is durable but slow and can block; async is fast but can lose recent writes on failover.',
      why: 'Choosing async for payments without saying so hides a data-loss risk.',
      kw: ['synchronous', 'asynchronous', 'sync', 'async', 'data loss'],
    },
    {
      text: 'Replication lag breaks read-your-writes and monotonic reads; fix by reading your own data from the leader or pinning users.',
      why: 'Users seeing their own post vanish is a classic, very visible bug.',
      kw: ['replication lag', 'read-your-writes', 'monotonic reads', 'stale read'],
    },
    {
      text: 'Failover promotes a follower; fence the old leader to avoid split brain.',
      why: 'Two active leaders silently corrupt data in ways that are hard to repair.',
      kw: ['failover', 'split brain', 'fencing', 'promote'],
    },
    {
      text: 'Multi-leader gives local writes per region but creates write conflicts that need a merge rule.',
      why: 'Last-write-wins silently drops one of two concurrent updates.',
      kw: ['multi-leader', 'conflict', 'last write wins', 'merge'],
    },
    {
      text: 'Leaderless quorums: write to W, read from R of N replicas; W + R > N means reads overlap the latest write.',
      why: 'Without overlap, a read can miss every replica that has the newest value.',
      kw: ['quorum', 'w + r > n', 'leaderless', 'dynamo'],
    },
  ],
  cards: [
    { q: 'Three reasons to replicate data?', a: 'Survive machine failure, serve more reads, and keep data close to users.' },
    { q: 'Sync vs async replication in one line?', a: 'Sync waits for followers (safer, slower); async does not (faster, may lose recent writes).' },
    { q: 'What is replication lag?', a: 'How far a follower is behind the leader, so reads from it may be stale.' },
    { q: 'How do you give a user read-your-writes?', a: 'Read their own recent data from the leader, or wait until the follower has their write.' },
    { q: 'What are monotonic reads?', a: 'A user never sees older data after seeing newer data, for example by sticking to one replica.' },
    { q: 'What is split brain?', a: 'Two nodes both act as leader and accept writes, so their data diverges.' },
    { q: 'Main risk of multi-leader replication?', a: 'Concurrent writes to the same data on different leaders conflict and must be merged.' },
    { q: 'With N = 3, what W and R give overlapping quorums?', a: 'For example W = 2 and R = 2, since 2 + 2 > 3.' },
  ],
  mcq: [
    {
      q: 'A user edits their profile, refreshes and sees the old version. Reads go to async followers. What is the most targeted fix?',
      options: ['Make all replication synchronous', 'Route that user’s reads of their own profile to the leader for a short time after a write', 'Add more followers', 'Disable caching'],
      answer: 1,
      why: 'Reading your own recent writes from the leader gives read-your-writes cheaply. Making everything synchronous also works but slows every write and blocks if a follower is down. More followers do not reduce lag.',
    },
    {
      q: 'A payment ledger must not lose a committed write if the leader crashes. Which replication setting fits?',
      options: ['Fully async replication', 'Multi-leader across regions with last-write-wins', 'At least one synchronous follower (or a quorum commit)', 'No replication, just daily backups'],
      answer: 2,
      why: 'A synchronous follower or quorum means a committed write exists on two nodes before the client hears "ok". Async is tempting for speed but the leader can ack and then die before followers copy the write.',
    },
    {
      q: 'Users in Europe and Asia both need fast local writes to a shared document. Which approach fits, and what must you add?',
      options: ['Multi-leader with a conflict-merge strategy', 'Single leader in the US', 'Leaderless with W = 1 and R = 1', 'Read replicas only'],
      answer: 0,
      why: 'Multi-leader lets each region accept writes locally, but concurrent edits need a merge rule or CRDTs. A single US leader is simpler but every write pays a cross-ocean round trip.',
    },
    {
      q: 'A leaderless store has N = 3 replicas. You need reads to see the latest acknowledged write. Which setting works?',
      options: ['W = 1, R = 1', 'W = 1, R = 2', 'W = 2, R = 1', 'W = 2, R = 2'],
      answer: 3,
      why: 'W + R must exceed N, and 2 + 2 = 4 > 3, so every read set overlaps every write set. W = 1, R = 2 is tempting because it is fast, but 1 + 2 = 3 is not greater than 3, so a read can miss the write.',
    },
  ],
  scenarios: [
    {
      q: 'Your order database uses async streaming replication. The primary crashes, a follower is promoted within 20 s, and afterwards about 3 s of orders that customers were told succeeded are gone. Some new orders also reuse order IDs that were already emailed to customers. What happened, and what do you change?',
      a: 'The promoted follower was about 3 s behind, so every write acked in that window existed only on the dead primary and was lost; its ID sequence was also behind, so it handed out IDs again. Make at least one follower synchronous (for example "any 1 of 2 standbys" so one slow standby does not block writes), always promote the most caught-up follower, and stop depending on a sequence that can rewind, for example by using UUIDs. The cost is roughly one extra in-region round trip (about 1 ms) on every commit, and writes stall if no sync standby is reachable. Monitor replication lag in bytes and seconds per follower, alert well before it reaches your data-loss budget, and rehearse failover to confirm no acked write goes missing.',
    },
    {
      q: 'A leaderless store with N = 3 (one replica per availability zone) holds seat holds for a ticketing site. Today it runs W = 1, R = 1 and users sometimes see a seat as free right after someone held it. You must pick W = 3, R = 1 or W = 2, R = 2. Which do you choose, and what does each cost?',
      a: 'Both fix the overlap, since 3 + 1 = 4 > 3 and 2 + 2 = 4 > 3, so every read set shares a replica with the latest acked write. W = 3, R = 1 keeps reads fast but any one replica or zone being down blocks all writes, so holds fail during a routine outage. W = 2, R = 2 keeps both reads and writes working with one replica down, at the price of each read waiting for the slower of two replies, so read p99 rises. For seat holds, choose W = 2, R = 2, and watch read p99, read-repair counts and how often requests fail to reach a quorum.',
    },
  ],
  explain:
    'Explain to a new teammate why a user can post a comment, refresh, and not see it, and two ways to fix that without making every write slow.',
  kinds: ['replica', 'db'],
  read: [
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 5 Replication: leaders, lag anomalies, multi-leader and leaderless quorums.',
      free: false,
    },
    {
      title: 'MIT 6.5840 Distributed Systems schedule',
      url: 'https://pdos.csail.mit.edu/6.824/schedule.html',
      note: 'Lectures on primary-backup replication and fault tolerance, with papers and labs.',
      free: true,
    },
    {
      title: 'Dynamo: Amazon’s Highly Available Key-value Store (2007)',
      url: 'https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf',
      note: 'The paper behind leaderless quorums, sloppy quorums and read repair.',
      free: true,
    },
    {
      title: 'PostgreSQL docs: High availability and replication',
      url: 'https://www.postgresql.org/docs/current/high-availability.html',
      note: 'How a real database does streaming, synchronous and async replication and failover.',
      free: true,
    },
  ],
};

export default u;
