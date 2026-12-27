import type { ConceptUnit } from '../../types';

const u: ConceptUnit = {
  id: 'latency-numbers',
  phase: 'fundamentals',
  title: 'Latency numbers',
  minutes: 25,
  hook: 'Memory, SSD, network and cross-region calls differ by factors of a thousand. Knowing the orders of magnitude tells you where time goes.',
  analogy:
    'If reading from the CPU cache took one second, reading RAM would take a couple of minutes, an SSD read about half a day, and a round trip across an ocean a few years. You plan very differently for each.',
  plain: [
    'Computers have a ladder of storage. Each step down is bigger and cheaper but slower. The CPU cache answers in about a nanosecond. Main memory (RAM) takes about 100 nanoseconds. An SSD random read takes tens of microseconds, roughly 16–100 µs on modern hardware. A spinning disk seek takes a few milliseconds. All these numbers are approximate and depend on hardware, so learn the **order of magnitude**, not the digits.',
    'Networks add their own costs. A round trip inside one data center is about 0.5 ms. Between regions on the same continent it is tens of milliseconds. Across continents it is roughly 70–150 ms, mostly because light in fiber is not instant. No software tuning removes that. So the number of **sequential** network calls matters far more than how fast each server is.',
    'These numbers shape design. A cache helps because RAM over the local network (about 0.5–1 ms) beats a database query that touches disk. A CDN helps because it moves content closer, cutting a 150 ms round trip to maybe 10–20 ms. Calling another region inside a user request is expensive, so designs keep the hot path inside one region and replicate data across regions in the background.',
  ],
  terms: [
    { term: 'Latency', means: 'How long one operation takes, from start to answer.' },
    { term: 'Throughput', means: 'How many operations finish per second. High throughput does not mean low latency.' },
    { term: 'Order of magnitude', means: 'A factor of about ten. 1 µs and 1 ms are three orders of magnitude apart.' },
    { term: 'Round trip (RTT)', means: 'Time for a message to reach another machine and for the reply to come back.' },
    { term: 'Latency budget', means: 'The total time a request may take, split among its steps, like 200 ms for a page.' },
    { term: 'Tail latency', means: 'The slowest requests, measured as p99 or p999. Many sequential calls make the tail worse.' },
  ],
  figures: [
    {
      diagram: {
        type: 'flow',
        title: 'The latency ladder (approximate)',
        nodes: [
          { label: 'L1 cache', sub: '~1 ns', tone: 'ok' },
          { label: 'RAM', sub: '~100 ns', tone: 'ok' },
          { label: 'SSD random read', sub: '~16–100 µs', tone: 'info' },
          { label: 'Same-DC round trip', sub: '~0.5 ms', tone: 'info' },
          { label: 'Disk seek', sub: '~2–10 ms', tone: 'warn' },
          { label: 'Cross-continent RTT', sub: '~70–150 ms', tone: 'bad' },
        ],
        caption: 'Each step is roughly 10–1000 times slower than the one before. Hardware-dependent.',
      },
      words: [
        'Start at the CPU cache, about a nanosecond. RAM is about 100 times slower.',
        'An SSD read is hundreds of times slower again, tens of microseconds.',
        'A network hop inside the data center costs about half a millisecond, more than an SSD read.',
        'A spinning disk seek costs milliseconds, and crossing an ocean costs around a hundred.',
      ],
    },
    {
      diagram: {
        type: 'compare',
        title: 'Where to put a call in a 200 ms budget',
        columns: [
          { name: 'In-region calls', tone: 'ok', points: ['About 0.5 ms network each', 'Dozens fit in the budget', 'Fine for cache and DB lookups'] },
          { name: 'Cross-region calls', tone: 'bad', points: ['About 70–150 ms each', 'Only 1–2 fit if sequential', 'Move to async replication or parallel calls'] },
        ],
      },
      words: [
        'Inside one region you can afford many small calls, if they are not wasteful.',
        'Each cross-region call eats a large share of the budget, so two in a row nearly use it all.',
        'So keep the user path in one region and copy data between regions in the background.',
      ],
    },
  ],
  keyPoints: [
    {
      text: 'Rough ladder: L1 ~1 ns, RAM ~100 ns, SSD read ~16–100 µs, same-DC RTT ~0.5 ms, disk seek ~2–10 ms, cross-continent ~70–150 ms.',
      why: 'Without these anchors you cannot tell whether a design spends its time computing, reading disk or waiting on the network.',
      kw: ['nanosecond', 'microsecond', 'millisecond', 'ram', 'ssd'],
    },
    {
      text: 'These are approximate, hardware-dependent orders of magnitude, not exact figures.',
      why: 'Quoting fake precision hides the real point: the gaps between levels are huge.',
      kw: ['approximate', 'order of magnitude', 'roughly'],
    },
    {
      text: 'Cross-region round trips are bounded by the speed of light in fiber; only fewer trips or shorter distance help.',
      why: 'Engineers waste time tuning servers when the cost is physical distance.',
      kw: ['speed of light', 'cross-region', 'distance', 'rtt'],
    },
    {
      text: 'Count sequential network calls on the request path; they add up, while parallel calls cost about the slowest one.',
      why: 'A chain of small calls quietly blows the latency budget and makes tail latency worse.',
      kw: ['sequential', 'parallel', 'fan-out', 'budget'],
    },
    {
      text: 'Caches and CDNs work because RAM and nearby servers are orders of magnitude faster than disk and distant origins.',
      why: 'This is the reasoning interviewers expect when you add a cache or CDN.',
      kw: ['cache', 'cdn', 'closer', 'memory'],
    },
  ],
  cards: [
    { q: 'About how long is an L1 cache reference?', a: 'About 1 ns (often under a nanosecond).' },
    { q: 'About how long is a main memory (RAM) reference?', a: 'About 100 ns.' },
    { q: 'About how long is an SSD random read?', a: 'Roughly 16–100 µs, depending on the device.' },
    { q: 'About how long is a round trip inside one data center?', a: 'About 0.5 ms.' },
    { q: 'About how long is a spinning-disk seek?', a: 'Roughly 2–10 ms.' },
    { q: 'About how long is a cross-continent round trip?', a: 'Roughly 70–150 ms, depending on the route.' },
    { q: 'RAM vs SSD: about how many times faster is RAM for a random read?', a: 'Roughly a few hundred to a thousand times faster.' },
    { q: 'Why do parallel calls help latency?', a: 'Total time is about the slowest call instead of the sum of all calls.' },
  ],
  mcq: [
    {
      q: 'A page in Europe must load in 200 ms but makes three sequential calls to a service in the US. What is the best fix?',
      options: ['Give the US service faster CPUs', 'Serve the data from the European region, replicated in the background', 'Switch from JSON to protobuf', 'Add retries to each call'],
      answer: 1,
      why: 'Three ocean round trips cost roughly 300 ms or more, so distance is the problem. Faster CPUs or protobuf are tempting but shave only a few milliseconds off a cost set by physics.',
    },
    {
      q: 'A hot product lookup hits the database (about 5 ms) 20,000 times a second. Which change helps latency and load most?',
      options: ['Move the database to spinning disks', 'Read the product from another region', 'Put an in-memory cache in front of it', 'Add a second index'],
      answer: 2,
      why: 'An in-memory cache over the local network answers in about 0.5–1 ms and absorbs repeat reads. Another index is tempting but a primary-key lookup is already indexed; the cost is the disk and query path.',
    },
    {
      q: 'A request calls four independent in-region services, each taking about 20 ms. How should it call them?',
      options: ['In parallel, so the total is about 20 ms plus overhead', 'One after another, about 80 ms total', 'Through a cross-region proxy', 'Only call one and guess the rest'],
      answer: 0,
      why: 'Independent calls can run at once, so latency is about the slowest one. Calling them in sequence is the simple default but it adds up to four times the cost.',
    },
  ],
  scenarios: [
    {
      q: 'After a refactor, the p50 of a product page went from 30 ms to about 130 ms. Traces show the handler now makes 120 sequential cache GETs, each about 0.8 ms, one per item on the page. What is happening and what do you change?',
      a: 'Each GET is a separate in-region round trip, and 120 × 0.8 ms ≈ 96 ms, which explains almost all of the extra 100 ms; the cache itself is fast, the number of sequential trips is the problem. Fetch all keys in one batched call (for example Redis `MGET` or a pipeline), which costs about one round trip, roughly 1–2 ms. The trade-off is one larger response, and a single slow batch now delays every item at once. Track calls per request and p99 latency to confirm the fix and catch the pattern coming back.',
    },
    {
      q: 'To survive a region loss, the business asks that every order commit in Virginia also wait for a synchronous copy in Frankfurt, about 90 ms RTT away. Checkout currently does 3 sequential commits inside a 300 ms budget. What happens to latency, and what design would you propose?',
      a: 'Each commit now waits at least one cross-ocean round trip, so 3 × 90 = 270 ms is added and the budget is nearly gone before any real work. Merge the writes into one transaction so only one 90 ms wait is paid, or replicate synchronously to a nearby data center in the same region (a few ms) and copy to Frankfurt asynchronously. The trade-off with asynchronous cross-region copies is that a whole-region loss can drop the last few seconds of orders. Monitor commit p99 and cross-region replication lag, since lag is exactly the data you would lose.',
    },
  ],
  explain:
    'Explain to a new teammate why making two sequential calls to another continent can break a 200 ms latency budget, while dozens of in-region cache reads do not.',
  numbers: [
    { label: 'L1 cache reference', value: '~1 ns', note: 'Approximate; varies by CPU.' },
    { label: 'Main memory reference', value: '~100 ns', note: 'Approximate.' },
    { label: 'SSD random read', value: '~16–100 µs', note: 'Depends on the device and queue depth.' },
    { label: 'Round trip within one data center', value: '~0.5 ms', note: 'Approximate.' },
    { label: 'Spinning disk seek', value: '~2–10 ms', note: 'Approximate; HDD only.' },
    { label: 'Cross-continent round trip', value: '~70–150 ms', note: 'Depends on route and distance.' },
    { label: 'Cache read over the local network', value: '~0.5–1 ms', note: 'Dominated by the network round trip.' },
  ],
  estimation: {
    question: 'How many sequential cross-region calls fit in a 200 ms page budget, compared with in-region calls?',
    assumptions: [
      'Total budget is 200 ms.',
      'Local work (app logic, a few cache and DB reads) takes about 30 ms.',
      'A cross-region round trip is about 80 ms, plus about 5 ms of server time per call.',
      'An in-region call costs about 0.5 ms of network plus 5 ms of server time.',
      'Connections are already open (no new TCP or TLS handshakes).',
    ],
    steps: [
      { say: 'Time left for remote calls after local work', expr: '200 - 30', value: 170, unit: 'ms' },
      { say: 'Cost of one cross-region call', expr: '80 + 5', value: 85, unit: 'ms' },
      { say: 'Sequential cross-region calls that fit', expr: 's1 / s2', value: 2, unit: 'calls' },
      { say: 'Sequential in-region calls that fit', expr: 's1 / (0.5 + 5)', value: 30.9, unit: 'calls' },
      { say: 'Cross-region calls that fit if each opens a new connection (about 3 RTTs each)', expr: 's1 / (3 * 80 + 5)', value: 0.694, unit: 'calls' },
    ],
    answer:
      'Only about 2 sequential cross-region calls fit, versus about 30 in-region calls. With a fresh connection per call, not even one fits. Keep the hot path in one region, reuse connections and run independent calls in parallel.',
  },
  kinds: ['cache', 'cdn'],
  read: [
    {
      title: 'Latency numbers every programmer should know (Jonas Bonér gist)',
      url: 'https://gist.github.com/jboner/2841832',
      note: 'The classic table based on Jeff Dean and Peter Norvig figures. Some values are dated.',
      free: true,
    },
    {
      title: 'Interactive latency numbers by year (Colin Scott)',
      url: 'https://colin-scott.github.io/personal_website/research/interactive_latency.html',
      note: 'Shows how the same numbers shift as hardware improves. Use it to see the trend.',
      free: true,
    },
    {
      title: 'Jeff Dean: Designs, Lessons and Advice from Building Large Distributed Systems',
      url: 'https://www.cs.cornell.edu/projects/ladis2009/talks/dean-keynote-ladis2009.pdf',
      note: 'LADIS 2009 keynote slides with the original numbers and back-of-the-envelope examples.',
      free: true,
    },
  ],
};

export default u;
