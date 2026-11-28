import type { PatternSenior } from '../types';

const d: PatternSenior = {
  id: 'distributed-ids',
  framing: {
    clarify: [
      'Must ids be **sortable by time**, and how strictly? "Roughly, for pagination" (k-sorted) is cheap; "strict global order" needs a single sequencer.',
      'What size must they fit: **64-bit BIGINT** (existing columns, JavaScript-safe only up to 2^53) or 128-bit is fine?',
      'What is the peak rate per generator and overall, and how many generators will exist at once (pods, regions, autoscaling ceiling)?',
      'Are ids visible to users? Sequential ids leak volume ("order 10,452 today, 10,980 tomorrow") and invite enumeration of URLs.',
      'Must ids be **dense** (no gaps, e.g. invoice numbers required by law) or are gaps fine?',
    ],
    drivers: [
      '**Coordination per id** is the scaling ceiling: anything every id touches (a sequence, a Redis INCR, a lock) caps throughput and availability.',
      '**Ordering requirement** chooses between random (UUIDv4), k-sorted (Snowflake, UUIDv7, ULID) and strict (a single sequencer).',
      '**Size** decides between 64-bit schemes that must partition bits carefully and 128-bit schemes with room for randomness.',
      '**Clock trust**: time-based schemes move the failure mode from "the counter is down" to "a clock went backwards".',
    ],
  },
  variants: {
    caption: 'There is no best id scheme, only the one whose ordering, size and failure mode fit the data.',
    columns: ['Scheme', 'Size', 'Ordering', 'Coordination', 'Watch out for'],
    rows: [
      ['**DB auto-increment / sequence**', '64-bit', 'Strict (per DB)', 'Every id', 'Single writer ceiling, SPOF, breaks when you shard, leaks volume'],
      ['**UUIDv4**', '128-bit', 'None', 'None', 'Random B-tree inserts, 36-character text form, no time ordering'],
      ['**UUIDv7 / ULID**', '128-bit', 'k-sorted (ms)', 'None', 'Twice the size of BIGINT; ordering only within clock skew'],
      ['**Snowflake**', '64-bit', 'k-sorted (ms); strict per worker', 'Once (worker-id lease)', 'Clock rollback duplicates, worker-id collisions, 1,024-worker limit'],
      ['**Segment / range allocation**', '64-bit', 'Roughly increasing, not by time', 'Once per range', 'Gaps on crash, DB still a (light) dependency, leaks volume'],
    ],
  },
  decisions: [
    {
      title: 'Pay for coordination once, not per id',
      hook: 'Uniqueness needs disjoint id spaces, not agreement on every id.',
      body: [
        'Every scheme that scales does the same thing: split the id space once so that each generator owns a slice, then mint inside that slice with no network call. Snowflake splits by worker-id bits; segment allocation splits by numeric range; UUIDs split probabilistically with 74–122 random bits.',
        'The coordination step is then off the request path. If etcd is down, running generators keep minting; only new generators cannot start. Compare that with a central sequence, where an outage stops every write in the company.',
      ],
      diagram: {
        type: 'sequence',
        actors: ['Pod', 'etcd', 'Generator'],
        messages: [
          { from: 'Pod', to: 'etcd', label: 'lease free worker id' },
          { from: 'etcd', to: 'Pod', label: 'worker 417, TTL 10 s', dashed: true },
          { from: 'Pod', to: 'Generator', label: 'init(worker=417)' },
          { from: 'Generator', to: 'Generator', label: 'mint ids locally', tone: 'ok' },
          { from: 'Pod', to: 'etcd', label: 'renew lease every 3 s' },
          { from: 'Pod', to: 'Generator', label: 'renew failed → stop minting', tone: 'warn' },
        ],
        caption: 'Coordinate once at startup; a generator that loses its lease must stop before the id can be reused.',
      },
      insight: 'When the lease is lost, stop minting before the TTL expires on the server side. Otherwise a paused process (long GC, VM freeze) can wake up and mint with an id that someone else now owns.',
    },
    {
      title: 'Designing the 64 bits',
      hook: 'The classic 41/10/12 split is a starting point, not a law.',
      body: [
        'Budget the bits from requirements: timestamp bits set the lifetime (41 bits of ms is about 69 years from your custom epoch), worker bits set the maximum number of concurrent generators, and sequence bits set the peak rate per generator per tick.',
        'Keep the sign bit 0 so ids stay positive in signed BIGINT and Java longs. Pick a **custom epoch** near launch, not 1970, or you waste decades. If ids reach JavaScript clients, send them as strings: 64-bit ids exceed `Number.MAX_SAFE_INTEGER` (2^53).',
      ],
      table: {
        caption: 'Real bit layouts (after the sign bit).',
        columns: ['System', 'Time', 'Node', 'Sequence'],
        rows: [
          ['Twitter Snowflake', '41 bits, ms', '10 bits (5 DC + 5 worker)', '12 bits'],
          ['Instagram', '41 bits, ms', '13 bits logical shard', '10 bits'],
          ['Sonyflake', '39 bits, 10 ms', '16 bits machine', '8 bits'],
        ],
      },
      insight: 'If the id embeds a shard id (Instagram), you can route a lookup by id alone without a directory. That is a strong reason to spend bits on the shard rather than the machine.',
    },
    {
      title: 'Clock rollback is the Snowflake failure mode',
      hook: 'NTP steps, leap seconds and VM migration can move time backwards; the generator then replays ids it already issued.',
      body: [
        'The generator keeps `lastTs`. If `now < lastTs`, it must not mint. For small gaps (a few ms) it can wait; for large ones it should fail fast, raise an alert and leave rotation. Some implementations keep a logical clock: stay on `lastTs` and keep incrementing the sequence (borrowing future ids) until real time catches up.',
        'Prevention matters more: run chrony with slewing rather than stepping, alert on clock offset above a few ms, and persist the last timestamp at shutdown so a restarted process on a bad clock refuses to start.',
      ],
      code: {
        lang: 'java',
        code: `synchronized long next() {\n  long now = clock.millis();\n  if (now < lastTs) {\n    if (lastTs - now <= 5) now = waitUntil(lastTs);\n    else throw new ClockMovedBackwards(lastTs - now);\n  }\n  if (now == lastTs) {\n    seq = (seq + 1) & 0xFFF;\n    if (seq == 0) now = waitUntil(lastTs + 1);\n  } else seq = 0;\n  lastTs = now;\n  return ((now - EPOCH) << 22) | (worker << 12) | seq;\n}`,
        caption: 'The two guards: clock rollback and sequence overflow.',
      },
      insight: 'Snowflake swaps a coordination dependency for a clock dependency. A senior answer names that trade and how bad clocks are detected and contained.',
    },
    {
      title: 'UUIDv7 when 128 bits are acceptable',
      hook: 'Zero coordination, time-ordered, standardised in RFC 9562.',
      body: [
        'UUIDv7 puts a 48-bit Unix ms timestamp first, then version bits and 74 random bits. Inserts are near-sequential, so B-tree indexes stay compact, and there are no worker ids to manage. Postgres 18 ships `uuidv7()`, and most languages have libraries.',
        'Costs: 16 bytes per key and per foreign key, larger indexes, and a 36-character text form in URLs. Two ids in the same ms from different hosts are ordered randomly, which is fine for pagination and wrong for anything that needs a total order.',
      ],
      diagram: {
        type: 'compare',
        columns: [
          { name: 'Snowflake', points: ['64-bit, fits BIGINT', 'Needs worker ids', 'Clock rollback guard', '~4M ids/s per worker'], tone: 'accent' },
          { name: 'UUIDv7', points: ['128-bit', 'No coordination', 'Random tail absorbs skew', 'Standard, many libraries'], tone: 'ok' },
        ],
        caption: 'Default to UUIDv7 unless 64 bits or compact URLs are required.',
      },
      insight: 'Many teams build Snowflake infrastructure only because "UUIDs are slow". That was true of v4; v7 removes most of the index penalty.',
    },
    {
      title: 'Range allocation when you need dense integers',
      hook: 'Keep the database, but hit it once per thousand ids.',
      body: [
        'Each generator claims a range with one statement (`UPDATE alloc SET max_id = max_id + 1000 WHERE biz = ? RETURNING max_id`) and serves ids from memory. Meituan\'s Leaf-segment double-buffers: when 10% of the current range is used, it fetches the next in the background, so a DB blip of a few seconds is invisible.',
        'Ids are not time-ordered across generators, and a crash throws away the rest of a range. Flickr\'s ticket servers ran two MySQL hosts with `auto_increment_increment = 2` and offsets 1 and 2, so each could fail independently.',
      ],
      insight: 'Range size is a dial between DB load and wasted ids on restart. Size it to cover a few minutes of peak traffic.',
    },
  ],
  evolution: [
    { scale: 'One database', design: 'Use the database sequence or auto-increment. It is strictly ordered, dense and free.', trigger: 'Sharding the table, or more than one database needs to mint ids for the same entity.' },
    { scale: 'A few shards, modest rate', design: 'UUIDv7 everywhere, or a sequence per shard with the shard id in the high bits.', trigger: 'Ids must fit 64 bits, or index size and URL length start to matter.' },
    { scale: 'Hundreds of services, 100k+ ids/s', design: 'Snowflake library in every service, worker ids leased from etcd/ZooKeeper, clock guards and offset alerts.', trigger: 'More than ~1,000 concurrent generators, or multiple regions that must never collide.' },
    { scale: 'Multi-region, thousands of pods', design: 'Rebalance bits (region + worker + sequence), lease worker ids per region, or switch hot paths to UUIDv7.', trigger: 'Clock-skew incidents or worker-id exhaustion become routine operational work.' },
  ],
  failures: [
    { name: 'Clock rollback duplicates', symptom: 'Duplicate-key errors or, worse, silently overwritten rows for ids from one worker after an NTP step or VM migration.', detect: 'Generator metric for "clock moved backwards"; clock-offset alerts from chrony; duplicate-key error rate by worker id.', mitigate: 'Refuse to mint when now < lastTs beyond a small wait; slew instead of step; remove the host from rotation.' },
    { name: 'Worker-id collision', symptom: 'Two pods with the same worker id mint identical ids in the same ms, producing intermittent duplicates.', detect: 'Startup log of worker id per pod; a uniqueness check across the fleet; duplicate keys correlated with deploys.', mitigate: 'Lease ids from a consensus store with TTL; stop minting on lease loss; never hash names into slots.' },
    { name: 'Central sequence saturation', symptom: 'Write latency rises everywhere at once; the sequence DB is at 100% CPU or lock wait.', detect: 'Latency of the id call; DB lock waits on the ticket table.', mitigate: 'Move to range allocation (batch of 1,000) or local generation.' },
    { name: 'Sequence exhaustion within a tick', symptom: 'Generator throughput flattens at 4,096 ids/ms and callers queue behind it.', detect: 'Counter of "waited for next ms" events.', mitigate: 'More generators, or move bits from worker id to sequence.' },
    { name: 'Precision loss in JavaScript clients', symptom: 'Ids from the API round to a different number in the browser; lookups 404.', detect: 'Ids above 2^53 that end in 0s in client logs.', mitigate: 'Serialise 64-bit ids as strings in JSON.' },
  ],
  numbers: [
    { label: 'Snowflake timestamp lifetime (41 bits, ms)', value: '~69 years', note: 'from your custom epoch' },
    { label: 'Ids per worker per ms (12-bit sequence)', value: '4,096', note: '~4M ids/s per worker' },
    { label: 'Workers with 10 bits', value: '1,024' },
    { label: 'Local id generation cost', value: '~100 ns', note: 'versus ~1 ms for a DB round-trip' },
    { label: 'UUIDv4 random bits', value: '122', note: '~2^61 ids for a 50% collision chance' },
    { label: 'UUIDv7 random bits after the 48-bit ms timestamp', value: '74' },
    { label: 'JavaScript safe integer limit', value: '2^53', note: 'send 64-bit ids as strings' },
  ],
  capacity: {
    question: 'A payments platform mints ids for 300k events/s at peak across 2 regions, with up to 1,500 generator pods per region. Will the classic 41/10/12 Snowflake layout work?',
    steps: [
      'Workers: 2 regions × 1,500 pods = 3,000 generators, but 10 bits only allow 1,024. The layout fails on worker ids, not on rate.',
      'Rate per pod: 300k / 3,000 = 100 ids/s on average; even a hot pod at 50× that is 5,000 ids/s, about 5 per ms.',
      'Sequence need: 5 per ms fits in 3 bits; 8 bits (256/ms) is generous headroom.',
      'Rebalance: 41 time + 1 region + 13 worker (8,192 per region) + 8 sequence = 63 bits.',
    ],
    answer: 'No. Keep 41 timestamp bits, then use 1 region bit, 13 worker bits and 8 sequence bits, with worker ids leased per region. The rate was never the constraint; the number of generators was.',
  },
  pitfalls: [
    { trap: '"Use UUIDs" with no word on ordering or index locality.', better: 'Say which UUID: v7 for time-ordered inserts, v4 only where ordering and index size do not matter.' },
    { trap: 'Assigning Snowflake worker ids by hashing hostnames.', better: 'Lease ids from a consensus store with TTL, and stop minting when the lease cannot be renewed.' },
    { trap: 'Claiming Snowflake ids are globally ordered.', better: 'They are k-sorted: strictly ordered per worker and only within clock skew across workers.' },
    { trap: 'A Redis INCR counter "because Redis is fast".', better: 'It is still a per-id dependency, and asynchronous replication can reissue ids after failover.' },
  ],
  interview: [
    {
      q: 'Design an id generator for 1M ids/s across many services.',
      a: 'I would ask whether ids must fit 64 bits and how strictly they must sort. Assuming 64-bit and roughly time-ordered: a Snowflake library in each service (41-bit ms time, 10-bit worker, 12-bit sequence), worker ids leased from etcd with a TTL, and generators that refuse to mint if the clock moves backwards. No network call per id, so throughput scales with the number of generators.',
      followUps: ['What happens if etcd is down?', 'How do you handle 5,000 pods?', 'Why not a central service?'],
      seniorSignal: 'Separates one-time coordination (worker id) from per-id work, and names clock rollback before being asked.',
    },
    {
      q: 'The clock on one host jumps back 2 seconds. What happens and what should happen?',
      a: 'A naive generator replays 2 seconds of timestamps with the same sequence numbers and emits duplicates. The generator should compare with its last timestamp, wait only for tiny gaps, and otherwise refuse and alert so the host leaves rotation. Operationally, chrony should slew rather than step, with alerts on offset.',
      followUps: ['Would more sequence bits help?', 'Can a logical clock avoid the outage?'],
      seniorSignal: 'Explains that duplicates come from replayed (time, worker, seq) triples, so more bits do not help.',
    },
    {
      q: 'UUIDv4, UUIDv7 or Snowflake for a new Postgres-backed service?',
      a: 'UUIDv7 by default: no coordination, near-sequential inserts and a standard format. Snowflake if ids must fit BIGINT or appear in short URLs. UUIDv4 only for tokens where unpredictability matters more than ordering.',
      followUps: ['What does v4 do to a B-tree?', 'Would you expose these ids publicly?'],
      seniorSignal: 'Explains B-tree locality and picks by requirements rather than habit.',
    },
    {
      q: 'Invoices must be numbered without gaps by law. How do you generate them?',
      a: 'Gapless numbering requires a sequence allocated inside the same transaction as the invoice, per legal entity (e.g. `UPDATE counters SET n = n + 1 … RETURNING n` with a row lock), so a rollback releases the number. That serialises invoices per entity, which is acceptable because invoice volume is low. Use a separate distributed id as the primary key.',
      followUps: ['What throughput can one counter row handle?', 'Why not a DB sequence?'],
      seniorSignal: 'Knows database sequences are not gapless (rolled-back transactions burn values) and separates the legal number from the technical key.',
    },
    {
      q: 'How do Snowflake ids help with sharding?',
      a: 'If the id embeds a shard id (Instagram\'s 13 bits), any service can route a lookup from the id alone. If it embeds only a worker id, the id says nothing about placement and you route by another key. Time-ordered ids also make "recent items" range scans cheap within a partition.',
      followUps: ['What happens when you need more shards than the bits allow?', 'How would you migrate?'],
      seniorSignal: 'Uses logical shards (thousands) mapped to physical hosts, so the bits never need to change.',
    },
  ],
  takeaways: [
    'Choose an id by **size, ordering, coordination and leakage**.',
    'Coordinate **once** (worker id or range), then mint locally with no network call.',
    'Snowflake ids are **k-sorted**, not globally ordered, and they depend on the clock.',
    'Guard against **clock rollback** and lease worker ids with a TTL.',
    '**UUIDv7** is the zero-coordination default when 128 bits are acceptable.',
    'Use range allocation for dense integers, and a transactional counter only where gaps are illegal.',
  ],
};

export default d;
