import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'estimation',
  phase: 'fundamentals',
  title: 'Back-of-the-envelope estimation',
  minutes: 40,
  hook: 'A five-minute estimate tells you whether you need one server or a thousand, before you draw a single box.',
  analogy:
    'Planning a wedding, you do not count every grain of rice. You estimate guests, plates per guest and a buffer for the busiest hour. System estimates work the same way: rough inputs, simple multiplication, sensible rounding.',
  plain: [
    'Estimation turns a vague prompt into numbers that drive design choices. You start from users and behavior, not from servers. The usual chain is: **daily active users** (DAU) times actions per user gives requests per day. Divide by seconds in a day to get **average QPS** (queries per second). Multiply by a **peak factor**, often 2–5, because traffic is not flat.',
    'Then size the data. Writes per day times bytes per write gives **storage per day**; times 365 gives a year, and times the number of replicas (often 3) gives raw disk. Peak requests times bytes per response gives **bandwidth**. Finally, divide peak QPS by what one server can handle to get a rough **server count**, then add headroom.',
    'A few handy constants make this fast. A day has 86,400 seconds, which you can round to about 100,000 (1e5). So 1 million requests per day is about 12 QPS, and 1 billion per day is about 12,000 QPS. Round freely and say so out loud. The goal is the right order of magnitude, because that decides the design: one database or sharding, one region or a CDN.',
    'State every assumption, write the arithmetic step by step and sanity-check the result. If you get 5 TB per day for a small app, recheck the units. Common traps are mixing bits and bytes, forgetting replication and forgetting the peak factor.',
  ],
  terms: [
    { term: 'DAU', means: 'Daily active users: how many distinct users use the product on a typical day.' },
    { term: 'QPS', means: 'Queries (requests) per second, the standard unit for load on a service.' },
    { term: 'Peak factor', means: 'How much busier the peak is than the daily average, often about 2–5 times.' },
    { term: 'Read/write ratio', means: 'How many reads happen for each write. Many social apps are read-heavy, like 100 to 1.' },
    { term: 'Replication factor', means: 'How many copies of each piece of data you keep, often 3, which multiplies raw storage.' },
    { term: 'Headroom', means: 'Spare capacity kept free, often 30–50%, so spikes and failures do not overload the rest.' },
  ],
  figures: [
    {
      diagram: {
        type: 'flow',
        title: 'The estimation method',
        nodes: [
          { label: 'DAU and behavior', sub: 'users, actions per user', tone: 'accent' },
          { label: 'Requests per day', sub: 'DAU × actions', tone: 'neutral' },
          { label: 'Average QPS', sub: '÷ 86,400 (about 1e5)', tone: 'info' },
          { label: 'Peak QPS', sub: '× peak factor 2–5', tone: 'warn' },
          { label: 'Storage', sub: 'writes × size × days × copies', tone: 'violet' },
          { label: 'Bandwidth', sub: 'peak QPS × response size', tone: 'violet' },
          { label: 'Servers', sub: 'peak QPS ÷ per-server QPS', tone: 'ok' },
        ],
        caption: 'Users first, then load, then data, then machines.',
      },
      words: [
        'Begin with people: how many use the app each day and what they do.',
        'Turn that into requests per day, then divide by seconds in a day for average QPS.',
        'Multiply by a peak factor, because capacity must handle the busy hour, not the average.',
        'From writes and sizes, get storage; from peak reads and sizes, get bandwidth.',
        'Divide peak QPS by what one server handles to get a rough machine count, plus headroom.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Go from users to load: DAU times actions per user gives requests per day, divided by 86,400 gives average QPS.',
      why: 'Starting from servers or guesses skips the reasoning interviewers want to see.',
      kw: ['dau', 'qps', '86,400', 'requests per day'],
    },
    {
      text: 'Multiply average QPS by a peak factor of about 2–5 and size for the peak.',
      why: 'Systems sized for the average fall over during the evening spike.',
      kw: ['peak', 'peak factor', 'busy hour'],
    },
    {
      text: 'Storage = writes per day × bytes per write × retention × replication factor.',
      why: 'Forgetting replicas or retention under-sizes storage by three times or more.',
      kw: ['storage', 'retention', 'replication', 'per year'],
    },
    {
      text: 'Bandwidth = peak QPS × response size; large media usually means a CDN.',
      why: 'Egress cost and network limits often decide the design more than CPU does.',
      kw: ['bandwidth', 'egress', 'gbps', 'cdn'],
    },
    {
      text: 'Handy constants: a day is about 1e5 seconds; 1 M requests per day is about 12 QPS.',
      why: 'Fast mental math keeps the estimate to a few minutes, leaving time for design.',
      kw: ['1e5', '12 qps', 'round'],
    },
    {
      text: 'State assumptions, round openly and sanity-check units (bits vs bytes, KB vs MB).',
      why: 'Unit slips produce answers off by 1000 times that lead to the wrong architecture.',
      kw: ['assumptions', 'sanity check', 'units', 'bits'],
    },
  ],
  cards: [
    { q: 'How many seconds are in a day, and the handy rounding?', a: '86,400; round to about 1e5 for quick math.' },
    { q: '1 million requests per day is about how many QPS?', a: 'About 12 QPS.' },
    { q: '1 billion requests per day is about how many QPS?', a: 'About 12,000 QPS on average.' },
    { q: 'What peak factor is typical?', a: 'About 2–5 times the daily average, depending on how bursty usage is.' },
    { q: 'Formula for yearly raw storage?', a: 'Writes per day × bytes per write × 365 × replication factor.' },
    { q: 'How do you estimate the number of servers?', a: 'Peak QPS divided by the QPS one server handles, then add 30–50% headroom.' },
    { q: 'Common unit trap in bandwidth?', a: 'Mixing bits and bytes: 1 GB/s is about 8 Gbps.' },
    { q: 'Why give round numbers?', a: 'The order of magnitude drives the design; false precision wastes interview time.' },
  ],
  mcq: [
    {
      q: 'An app has 20 M DAU, each making about 50 requests a day. What is the average QPS, roughly?',
      options: ['About 120', 'About 1,200', 'About 12,000', 'About 1.2 million'],
      answer: 2,
      why: '20 M × 50 is 1 billion per day, and 1 billion ÷ about 1e5 seconds is about 10,000–12,000 QPS. 1,200 is the tempting slip of dividing by 86,400 twice or dropping a zero.',
    },
    {
      q: 'Your estimate shows about 4 GB/s of image egress at peak. What does that number suggest for the design?',
      options: ['Serve images through a CDN from object storage', 'Store images in the relational database', 'Add more app server CPUs', 'Use WebSockets for images'],
      answer: 0,
      why: 'At that scale, a CDN serves cached images near users and protects the origin. More app servers is tempting but the limit is network egress, not CPU.',
    },
    {
      q: 'Average load is 3,000 QPS and one server handles about 1,000 QPS. How many servers should you plan for?',
      options: ['3', 'About 12–15, after a peak factor of about 3 and headroom', '1', '300'],
      answer: 1,
      why: 'Peak is about 9,000 QPS, so about 9 servers at full load, plus 30–50% headroom gives about 12–15. Three servers is the tempting average-only answer that falls over at peak.',
    },
    {
      q: 'Users upload 1 M photos a day at about 1 MB each, kept forever with 3 replicas. Which yearly raw storage is right?',
      options: ['About 365 GB', 'About 3 TB', 'About 1 PB', 'About 10 PB'],
      answer: 2,
      why: '1 M × 1 MB is 1 TB per day, 365 TB per year, about 1.1 PB with 3 copies. 365 GB is the trap of mixing up MB and KB.',
    },
  ],
  scenarios: [
    {
      q: 'A teammate sized a log-shipping cluster for 50,000 events per second at 2 KB each, said that is 100 MB/s, and bought 1 Gbps network cards \'with 10x headroom\'. Every evening the shippers drop packets and fall behind. What went wrong in the estimate and what do you change?',
      a: '100 MB/s is 800 Mbps, because a byte is 8 bits, so a 1 Gbps card has about 1.25x headroom, not 10x. With a peak factor of 3, the evening load is about 300 MB/s, or 2.4 Gbps, well beyond one card. Spread shipping over more nodes or use 10 Gbps cards, and compress the logs, since text compresses well, at the cost of extra CPU on every shipper. Verify by tracking NIC utilization and drops at the evening peak, not the daily average.',
    },
    {
      q: 'You are designing a chat service with 50 M DAU, each sending about 40 messages a day at about 200 bytes each, kept for a year with 3 replicas and a peak factor of 3. Estimate write QPS and storage, and say what the numbers imply for the database.',
      a: 'Messages per day are 50 M × 40 = 2 billion, so average writes are 2e9 ÷ 86,400 ≈ 23,000 per second and peak is about 70,000. Storage is 2e9 × 200 B = 400 GB a day, about 146 TB a year, and about 440 TB raw with 3 replicas. That write rate and size are too much for one primary, so partition by conversation ID on a write-friendly store, accepting that queries across conversations become harder. Check that one hot group chat cannot overload a single partition by watching per-partition write rates.',
    },
  ],
  explain:
    'Explain to a new teammate how you would go from "10 million daily users" to a rough count of servers, storage and bandwidth, and which numbers you would round.',
  estimation: {
    question: 'Estimate load, storage, bandwidth and servers for a photo-sharing app with 10 M daily active users.',
    assumptions: [
      '10 M DAU; each user views about 50 photos a day.',
      'About 1 in 5 users uploads one photo a day, so 0.2 uploads per user.',
      'A stored photo is about 0.5 MB after compression; a served feed image is about 0.2 MB.',
      'Peak traffic is about 3 times the average.',
      'Photos are kept forever with 3 replicas.',
      'One API server handles about 2,000 metadata requests per second.',
    ],
    steps: [
      { say: 'Photo views per day', expr: '10_000_000 * 50', value: 5e8, unit: 'views/day' },
      { say: 'Average read QPS (÷ 86,400)', expr: 's1 / 86_400', value: 5787, unit: 'QPS' },
      { say: 'Peak read QPS (× 3)', expr: 's2 * 3', value: 17361, unit: 'QPS' },
      { say: 'Uploads per day', expr: '10_000_000 * 0.2', value: 2e6, unit: 'uploads/day' },
      { say: 'Average upload QPS', expr: 's4 / 86_400', value: 23.1, unit: 'QPS' },
      { say: 'New storage per day (0.5 MB each)', expr: 's4 * 0.5 / 1_000_000', value: 1, unit: 'TB/day' },
      { say: 'Raw storage per year with 3 replicas', expr: 's6 * 365 * 3', value: 1095, unit: 'TB/year' },
      { say: 'Peak egress for feed images (0.2 MB each)', expr: 's3 * 0.2', value: 3472, unit: 'MB/s' },
      { say: 'API servers at peak for metadata (before headroom)', expr: 's3 / 2000', value: 8.68, unit: 'servers' },
    ],
    answer:
      'About 6,000 read QPS on average and 17,000 at peak, but only about 23 uploads per second, so it is very read-heavy. Storage grows about 1 TB a day, roughly 1.1 PB a year with 3 copies, so use object storage. Peak egress is about 3.5 GB/s (about 28 Gbps), so serve images from a CDN. About 9 API servers handle peak metadata; plan about 12–15 with headroom.',
  },
  kinds: ['object-store', 'cdn', 'autoscaler'],
  read: [
    {
      title: 'Jeff Dean: Designs, Lessons and Advice from Building Large Distributed Systems',
      url: 'https://www.cs.cornell.edu/projects/ladis2009/talks/dean-keynote-ladis2009.pdf',
      note: 'LADIS 2009 slides; the back-of-the-envelope section shows the method on real examples.',
      free: true,
    },
    {
      title: 'System Design Primer (Donne Martin)',
      url: 'https://github.com/donnemartin/system-design-primer',
      note: 'Free repo with worked estimates and handy powers-of-two and latency tables.',
      free: true,
    },
    {
      title: 'Latency numbers every programmer should know (Jonas Bonér gist)',
      url: 'https://gist.github.com/jboner/2841832',
      note: 'Pair with estimates to turn request counts into time budgets.',
      free: true,
    },
  ],
};

export default u;
