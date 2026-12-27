import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'consistency',
  phase: 'distributed',
  title: 'Consistency models',
  minutes: 45,
  hook: 'Once data has copies, "what will a read return?" has several possible answers. Consistency models name them so you can pick one on purpose.',
  analogy:
    'A team shares a whiteboard. In the strictest model there is one board and everyone sees each change instantly. In the loosest, each person has a photo of the board that gets refreshed sometime, and eventually everyone has the same picture.',
  plain: [
    'A **consistency model** is a promise about what reads may return when data is replicated. The strongest common model is **linearizability**: the system behaves as if there were one copy, and once a write finishes, every later read sees it. **Sequential consistency** is weaker: everyone sees operations in the same order, and each client sees its own operations in the order it made them, but that order may lag real time.',
    '**Causal consistency** only orders operations that are related. If you see a question, you see it before its answer, but two unrelated posts may appear in different orders to different people. **Eventual consistency** only promises that if writes stop, replicas will converge; meanwhile reads can be stale. In between sit per-user guarantees such as **read-your-writes** (you see your own changes) and **monotonic reads** (you never go back in time).',
    'The **CAP theorem** is often misquoted. It says: when a **network partition** cuts replicas apart, each side must either refuse some requests to stay consistent (CP) or keep answering and risk stale or conflicting data (AP). When there is no partition, you can have both. **PACELC** adds the everyday trade-off: if Partitioned, choose Availability or Consistency; Else, choose Latency or Consistency. Strong consistency usually costs extra round trips even on a good day.',
    'Ordering events across machines is hard because **wall clocks** drift and can jump, even with NTP. If you resolve conflicts by "latest timestamp wins", a node with a fast clock silently overwrites newer data. **Lamport clocks** are counters that give an order consistent with cause and effect. **Version vectors** keep one counter per replica and can tell when two writes were concurrent, so the system can keep both and merge.',
  ],
  terms: [
    { term: 'Linearizability', means: 'Reads and writes behave as if on one copy in real-time order; after a write completes, all later reads see it.' },
    { term: 'Sequential consistency', means: 'All clients see one shared order of operations that respects each client’s own order, but not necessarily real time.' },
    { term: 'Causal consistency', means: 'Operations that depend on each other are seen in the same order by everyone; unrelated ones may differ.' },
    { term: 'Eventual consistency', means: 'If no new writes arrive, all replicas eventually return the same value. Reads before that may be stale.' },
    { term: 'Network partition', means: 'A network fault that splits nodes into groups that cannot talk to each other.' },
    { term: 'PACELC', means: 'If Partition: Availability or Consistency. Else: Latency or Consistency.' },
    { term: 'Lamport clock', means: 'A counter each node increments and sends with messages, giving an order that respects cause and effect.' },
    { term: 'Version vector', means: 'A list of per-replica counters attached to a value, used to detect concurrent writes.' },
  ],
  figures: [
    {
      diagram: {
        type: 'layers',
        title: 'From strongest to weakest',
        layers: [
          { name: 'Linearizable', tone: 'ok', items: ['Acts like one copy', 'Real-time order', 'Locks, leader election, unique IDs'] },
          { name: 'Sequential', tone: 'info', items: ['One global order', 'Respects each client order', 'May lag real time'] },
          { name: 'Causal', tone: 'violet', items: ['Cause before effect', 'Concurrent ops may differ', 'Comments, chat replies'] },
          { name: 'Session guarantees', tone: 'warn', items: ['Read-your-writes', 'Monotonic reads', 'Per user, not global'] },
          { name: 'Eventual', tone: 'neutral', items: ['Converges when writes stop', 'Stale reads allowed', 'Likes, view counts, DNS'] },
        ],
        caption: 'Higher layers are easier to reason about and cost more latency and availability.',
      },
      words: [
        'At the top, linearizable systems act like a single copy, which is what locks and counters need.',
        'Sequential and causal models relax real-time order but keep a sensible order of events.',
        'Session guarantees only protect each user’s own view, which is often enough for UIs.',
        'At the bottom, eventual consistency is cheap and available but reads can be stale.',
      ],
    },
    {
      diagram: {
        type: 'sequence',
        title: 'A stale read breaks linearizability',
        actors: ['Alice', 'Leader', 'Follower', 'Bob'],
        messages: [
          { from: 'Alice', to: 'Leader', label: 'set score = 2' },
          { from: 'Leader', to: 'Alice', label: 'ok', dashed: true, tone: 'ok' },
          { from: 'Alice', to: 'Bob', label: 'tells Bob: it is 2 now' },
          { from: 'Bob', to: 'Follower', label: 'get score' },
          { from: 'Follower', to: 'Bob', label: 'score = 1 (lagging)', dashed: true, tone: 'bad' },
          { from: 'Leader', to: 'Follower', label: 'replicate score = 2', tone: 'warn' },
        ],
        caption: 'Bob reads after the write finished, yet sees the old value.',
      },
      words: [
        'Alice writes a new score and the leader confirms it.',
        'She tells Bob through another channel, so Bob reads strictly after the write completed.',
        'Bob reads from a lagging follower and gets the old score.',
        'That is allowed under eventual consistency but not under linearizability.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'During a network partition (CAP)',
        columns: [
          { name: 'Choose consistency (CP)', tone: 'info', points: ['Minority side rejects or waits', 'No stale or conflicting data', 'Some users see errors', 'Fits locks, balances, inventory'] },
          { name: 'Choose availability (AP)', tone: 'warn', points: ['Both sides keep answering', 'Reads may be stale', 'Conflicts merged later', 'Fits carts, likes, feeds'] },
        ],
        caption: 'CAP only bites during a partition; PACELC covers the latency cost the rest of the time.',
      },
      words: [
        'A partition splits replicas into two groups that cannot talk.',
        'A CP system lets only the majority side serve, so it stays correct but some requests fail.',
        'An AP system lets both sides serve, so it stays up but must reconcile differences later.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Linearizability: behaves like one copy; once a write completes, every later read sees it.',
      why: 'Locks, leader election and uniqueness checks are unsafe without it.',
      kw: ['linearizable', 'linearizability', 'strong consistency', 'single copy'],
    },
    {
      text: 'Sequential keeps one global order without real time; causal orders only related operations.',
      why: 'Naming the exact model avoids paying for stronger guarantees than the feature needs.',
      kw: ['sequential', 'causal', 'ordering', 'happens-before'],
    },
    {
      text: 'Eventual consistency only promises convergence; add session guarantees like read-your-writes for good UX.',
      why: 'Pure eventual consistency lets users see their own changes disappear.',
      kw: ['eventual', 'converge', 'read-your-writes', 'monotonic'],
    },
    {
      text: 'CAP applies only during a partition: choose to reject requests (CP) or serve possibly stale data (AP).',
      why: 'Saying "pick 2 of 3" is a common misstatement that interviewers notice.',
      kw: ['cap', 'partition', 'cp', 'ap', 'availability'],
    },
    {
      text: 'PACELC: else, without partitions, you trade latency against consistency.',
      why: 'Strong consistency costs round trips on every request, not just during failures.',
      kw: ['pacelc', 'latency', 'trade-off'],
    },
    {
      text: 'Wall clocks skew and jump, so last-write-wins by timestamp can lose data; use Lamport clocks or version vectors.',
      why: 'Timestamp-based conflict resolution silently drops writes from nodes with slow clocks.',
      kw: ['clock skew', 'lamport', 'version vector', 'last write wins', 'ntp'],
    },
  ],
  cards: [
    { q: 'Define linearizability in one sentence.', a: 'The system acts like a single copy: after a write completes, every later read returns it or something newer.' },
    { q: 'What does eventual consistency promise?', a: 'Only that replicas converge if writes stop. Reads in between may be stale.' },
    { q: 'What does causal consistency add over eventual?', a: 'Cause comes before effect for everyone, such as a question before its answer.' },
    { q: 'What does CAP actually say?', a: 'During a network partition, a system must give up either consistency or availability.' },
    { q: 'What does the "ELC" in PACELC mean?', a: 'Else (no partition), you trade Latency against Consistency.' },
    { q: 'Why are wall-clock timestamps risky for ordering writes?', a: 'Clocks drift and jump, so a node with a fast clock can overwrite newer data.' },
    { q: 'What can a version vector detect that a Lamport clock cannot?', a: 'That two writes were concurrent, neither caused by the other.' },
    { q: 'Name a feature that needs linearizability.', a: 'Leader election, distributed locks, or "username must be unique".' },
  ],
  mcq: [
    {
      q: 'A signup service must ensure no two users get the same username, across replicas. Which consistency does the uniqueness check need?',
      options: ['Eventual consistency', 'Linearizable (or a single serializable leader) for that check', 'Causal consistency', 'Monotonic reads'],
      answer: 1,
      why: 'Uniqueness needs every node to agree on the one current value, which is linearizability. Causal consistency is tempting because it is cheaper, but two concurrent signups are unrelated, so both could succeed.',
    },
    {
      q: 'A social app shows like counts. Slightly stale counts are fine, but the app must stay up in every region. Which choice fits?',
      options: ['AP with eventual consistency for counts', 'CP: reject reads during partitions', 'Linearizable counter in one region', 'Two-phase commit per like'],
      answer: 0,
      why: 'Like counts tolerate staleness, so staying available and converging later is the better trade. A single linearizable counter sounds correct but adds cross-region latency and fails when that region is cut off.',
    },
    {
      q: 'Two replicas both accept writes to a cart and use "latest timestamp wins". Items sometimes vanish. What is the best fix?',
      options: ['Sync clocks harder with NTP', 'Use shorter timestamps', 'Track versions with version vectors and merge concurrent carts', 'Disable one replica'],
      answer: 2,
      why: 'Version vectors detect concurrent writes so both carts can be merged instead of one being dropped. Better NTP is tempting but clocks still drift by milliseconds, so last-write-wins keeps losing data.',
    },
    {
      q: 'A team says their database is "CA, so it never trades consistency for availability". What is wrong with that claim?',
      options: ['Nothing; CA systems are common', 'CA means no caching', 'CAP only applies to SQL databases', 'Partitions happen anyway, so a distributed system must choose C or A when they do'],
      answer: 3,
      why: 'Networks do partition, so a distributed system cannot opt out; it must pick consistency or availability during one. "CA" only describes a single-node system, which is the tempting but misleading reading.',
    },
  ],
  scenarios: [
    {
      q: 'Your chat app replicates messages between two regions asynchronously, each region accepting writes. When cross-region lag spikes to about 2 s, users in the other region sometimes see a reply such as "yes, ship it" appear before the message it answers. What is going wrong, and what is the cheapest correct fix?',
      a: 'The system is only eventually consistent, so the reply and its parent travel separately and can arrive in either order; it lacks causal consistency. Attach a dependency to each message (the parent ID, or a version vector or Lamport timestamp) and have each region hold back a message until everything it depends on is visible. That costs some metadata per message and can delay a reply by up to the lag, about 2 s here, which is far cheaper than linearizable writes paying a cross-region round trip every time. Monitor how many messages are held back and for how long, and alert if any wait longer than the normal lag.',
    },
    {
      q: 'An API key service runs in 3 regions about 80 ms apart. Security wants a revoked key rejected everywhere "immediately", so the team proposes sending every auth check to the leader region for a linearizable read. At 20,000 checks/s, what does that cost, and what would you do instead?',
      a: 'Every check from a remote region pays at least one 80 ms round trip, and during a partition the cut-off regions cannot check keys at all, so they must fail closed or fail open; this is the CP and latency-over-consistency side of PACELC. Instead, read from a local replica and set a staleness target, for example revocations visible in every region within 2 s, which keeps checks at about 1 ms. The trade-off is a short window where a revoked key still works, so security must agree to it, and you still decide in advance what happens during a partition. Monitor per-region replication lag and alert if it exceeds the 2 s target.',
    },
  ],
  explain:
    'Explain to a new teammate what CAP really says, why "pick 2 of 3" is misleading, and how PACELC describes the trade-off on a normal day.',
  kinds: ['replica'],
  read: [
    {
      title: 'Designing Data-Intensive Applications (Kleppmann)',
      url: 'https://www.oreilly.com/library/view/designing-data-intensive-applications/9781491903063/',
      note: 'DDIA ch. 8–9: unreliable clocks, linearizability, ordering and causality.',
      free: false,
    },
    {
      title: 'Jepsen: Consistency models',
      url: 'https://jepsen.io/consistency',
      note: 'A clear map of consistency models and how they relate, with definitions.',
      free: true,
    },
    {
      title: 'Time, Clocks, and the Ordering of Events (Lamport, 1978)',
      url: 'https://lamport.azurewebsites.net/pubs/time-clocks.pdf',
      note: 'The classic paper on logical clocks and happens-before. Short and readable.',
      free: true,
    },
    {
      title: 'Consistency Tradeoffs in Modern Distributed Database Design (Abadi, PACELC)',
      url: 'https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf',
      note: 'Introduces PACELC and why latency vs consistency matters without partitions.',
      free: true,
    },
  ],
};

export default u;
