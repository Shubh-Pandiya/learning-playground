import type { Curriculum } from '../types';

const c: Curriculum = {
  kind: 'stream',
  eli5: {
    analogy: 'A ship’s logbook that many people can read at their own pace',
    story: [
      'On a ship, every event is written in the logbook in order: "08:00 left port, 09:15 changed course". Nobody tears pages out after reading them. The captain reads the latest line, the accountant reads yesterday’s pages, and an inspector can start from page one.',
      'Each reader keeps a bookmark. If the accountant goes on holiday, their bookmark stays where it was and they catch up later, as long as the old pages have not been thrown away. One book is too slow to write in, so the ship keeps several books. The same subject (engine, cargo, crew) always goes in the same book, so each subject stays in order.',
      'An event stream (Kafka, Kinesis, Pulsar, Redpanda, Event Hubs) is that logbook for software. Producers **append** events to a **partitioned log**; consumers read with their own **offset** (bookmark); old data is removed by **retention** or kept as latest-per-key by **compaction**. Unlike a queue, reading does not delete anything, so many groups can read and re-read the same events. This app also has a dedicated Kafka module that goes deeper into Kafka itself.',
    ],
    mapping: [
      { everyday: 'The logbook', technical: 'A **topic** (Kafka, Pulsar) or **stream** (Kinesis): an append-only, ordered log of records.' },
      {
        everyday: 'Several books split by subject',
        technical: '**Partitions** (Kinesis: **shards**). Records with the same key go to the same partition, so they keep their order.',
      },
      { everyday: 'A reader’s bookmark', technical: 'The **offset** (Kinesis: sequence number) that a consumer group has committed.' },
      {
        everyday: 'A team of readers sharing the books',
        technical: 'A **consumer group**: each partition is read by one member at a time; different groups read independently.',
      },
      { everyday: 'Throwing away pages older than a week', technical: '**Retention**: delete segments older than `retention.ms` or beyond `retention.bytes`.' },
      {
        everyday: 'Keeping only the latest line per subject',
        technical: '**Log compaction**: keep at least the last value for each key; a null value (tombstone) deletes the key.',
      },
    ],
    terms: [
      { term: 'Record', means: 'One event: key, value, timestamp and headers.' },
      { term: 'Partition', means: 'One ordered, append-only sequence inside a topic. Order is only defined within a partition.' },
      { term: 'Offset', means: 'The position of a record in its partition. Consumers commit the offset they have finished.' },
      { term: 'Consumer lag', means: 'How far a consumer group is behind the end of the log, in records or time.' },
      { term: 'ISR', means: 'In-sync replicas: the copies of a partition that are caught up with the leader.' },
      { term: 'Event time', means: 'When the event happened (in the record), as opposed to when it was processed.' },
      { term: 'Watermark', means: 'A stream processor’s estimate that no more events older than time T will arrive, so windows up to T can close.' },
    ],
  },
  internals: {
    lifecycle: {
      title: 'One record, from producer to two consumer groups',
      alt: 'A producer hashes the key to pick partition 2 and sends the record to the partition leader. The leader appends it at offset 1042 and waits for in-sync followers before acknowledging. Two consumer groups read the same record independently and each commits its own offset. Later, retention or compaction removes old segments.',
      art: `
 producer: hash(key) % 6 = p2
   1 send --> leader p2 (broker 1)
   2 append at offset 1042 in segment
   3 followers (broker 2, 3) fetch and copy
   4 acks=all: ack after ISR has it
 group billing:   5 poll p2 -> process
                  6 commit offset 1043
 group analytics: 5 poll p2 (later, own pace)
                  6 commit offset 1043
 7 old segments: delete by retention or compact
`,
    },
    layers: [
      {
        layer: 'Data structure',
        detail:
          '**Log and segments:** each partition is a sequence of segment files plus an offset index and a time index. Appends go to the active segment; old segments are closed and become eligible for deletion or compaction. In Kafka, segments roll at `segment.bytes` (1 GiB by default) or `segment.ms`.',
      },
      {
        layer: 'Disk',
        detail:
          '**Sequential I/O and the page cache:** writes are appends and most reads are sequential, so streams get high throughput from ordinary disks and from the OS page cache. **Tiered storage** (Kafka, Pulsar, Redpanda) moves older segments to object storage and keeps only recent data on local disk (`local.retention.ms` in Kafka).',
      },
      {
        layer: 'Network',
        detail:
          '**Replication and fetch:** followers fetch from the leader like consumers do. With `acks=all` the leader acknowledges after the full in-sync replica set has the record; `min.insync.replicas` sets how many must be in sync for that write to be accepted. Kinesis shards have fixed limits instead: 1 MB/s or 1,000 records/s in, 2 MB/s out shared by readers, or 2 MB/s per reader with enhanced fan-out.',
      },
      {
        layer: 'Protocol',
        detail:
          '**Producer and consumer protocol:** producers batch records per partition (`linger.ms`, `batch.size`) and the idempotent producer adds sequence numbers so retries do not create duplicates. Consumers `poll` batches, then commit offsets to an internal topic. Transactions write output records and consumer offsets atomically, and `read_committed` readers skip aborted data.',
      },
      {
        layer: 'Control plane',
        detail:
          '**Metadata and group coordination:** a controller (KRaft in current Kafka, the metadata store in Pulsar, Raft per partition in Redpanda) tracks which broker leads each partition. A group coordinator assigns partitions to consumer group members and runs **rebalances** when members join, leave or miss heartbeats (`session.timeout.ms`, 45 s by default) or fail to poll within `max.poll.interval.ms` (5 minutes by default).',
      },
      {
        layer: 'CPU',
        detail:
          '**Batching, compression and processing state:** brokers mostly move bytes, so CPU goes to compression, TLS and, with compaction, the cleaner threads. Stream processors (Flink, Kafka Streams) spend CPU and memory on **state**: window contents, joins and aggregates, kept in local stores and checkpointed so they survive restarts.',
      },
    ],
  },
  strategyGroups: [
    {
      name: 'Partitioning: how records are spread',
      intro:
        'Partitions are the unit of order, parallelism and placement. The partition key decides which records stay in order together, how evenly load spreads, and what breaks when the partition count changes.',
      strategies: [
        {
          name: 'Key-based partitioning (hash of the key)',
          plain:
            'Choose a key such as the account id; the producer hashes it to pick a partition, so every record for that account lands in the same partition, in order.',
          how: [
            'Pick the key from the entity whose events must stay ordered: account, order, device.',
            'The default partitioner maps `hash(key) % partitions`; Kinesis maps an MD5 of the partition key to a shard hash range.',
            'Check key cardinality and skew before launch; one big tenant can dominate a partition.',
            'Never change the key scheme of a live topic without a migration plan.',
          ],
          diagram: {
            title: 'Same key, same partition, same order',
            alt: 'Records for account A and B are produced interleaved. Hashing sends all A records to partition 0 and all B records to partition 2, so each account’s records stay in order while the partitions are processed in parallel.',
            art: `
 produce: A1 B1 A2 B2 A3
 hash(A) % 3 = 0     hash(B) % 3 = 2
 p0: A1 A2 A3        (in order)
 p1:                 (other keys)
 p2: B1 B2           (in order)
 consumer 1 reads p0, consumer 2 reads p2: parallel
`,
          },
          pros: ['Per-key order with no coordination between consumers.', 'Keeps related state local to one consumer (useful for joins and aggregates).'],
          cons: [
            'Skewed keys create hot partitions (lab: one key with 20% of traffic gives 3.18x skew).',
            'The mapping depends on the partition count, so adding partitions moves keys.',
          ],
          useCases: ['Change events per entity (CDC).', 'Per-user or per-device aggregation.'],
          avoidWhen: 'Records are independent and order does not matter; let the producer spread them for even load.',
        },
        {
          name: 'Unkeyed records with sticky or round-robin partitioning',
          plain:
            'For records without a key, the producer spreads them over partitions for even load. Modern Kafka clients stick to one partition per batch, then switch, which makes bigger batches.',
          how: [
            'Send records with a null key (or set `partitioner.ignore.keys=true` to ignore keys).',
            'The Kafka client fills a batch for one partition, then moves on (sticky partitioning); Redpanda and older clients describe round-robin spreading.',
            'Tune `linger.ms` and `batch.size` for throughput vs latency.',
          ],
          diagram: {
            title: 'Even spread, no per-key order',
            alt: 'Unkeyed log lines are batched: the first batch goes to partition 0, the next to partition 1, the next to partition 2. Load is even but related lines can land in different partitions.',
            art: `
 log lines (no key): l1 l2 l3 l4 l5 l6
 batch 1 -> p0: l1 l2
 batch 2 -> p1: l3 l4
 batch 3 -> p2: l5 l6
 even load, bigger batches; no order across lines
`,
          },
          pros: ['Even load and fewer, larger requests.', 'No hot partitions from skewed keys.'],
          cons: ['No ordering between related records.', 'Downstream joins or per-entity state need a repartition step.'],
          useCases: ['Logs, metrics and clickstream for analytics.', 'Bulk ingestion where only totals matter.'],
          avoidWhen: 'Consumers update per-entity state; out-of-order updates will corrupt it.',
        },
        {
          name: 'Partition count planning (and adding partitions safely)',
          plain: 'Choose enough partitions up front for peak throughput and consumer parallelism, because adding partitions later changes where keys go.',
          how: [
            'Partitions needed is about `max(target in / per-partition write rate, target out / per-consumer rate)`, with headroom.',
            'Consumers in one group cannot exceed partitions usefully; extra consumers sit idle.',
            'If you must grow a keyed topic, create a new topic with more partitions and migrate (dual write or replay), or accept a short ordering break at a quiet time.',
            'Avoid huge counts: each partition costs file handles, replication traffic and metadata.',
          ],
          diagram: {
            title: 'Adding partitions moves keys',
            alt: 'With 12 partitions, key user-7 hashes to partition 5. After growing to 16, it hashes to partition 13. New records for user-7 go to partition 13 while older ones still sit in partition 5, so a consumer may process them out of order.',
            art: `
 before: 12 partitions   hash(user-7) % 12 = p5
 after:  16 partitions   hash(user-7) % 16 = p13
 p5 : ... u7#40 u7#41        (old, unread)
 p13: u7#42 u7#43 ...        (new)
 consumer of p13 may apply #42 before #41
 lab: 75% of keys move when going 12 -> 16
`,
          },
          pros: ['Right-sized partitions give headroom without a migration.', 'Planning exposes the per-partition ceiling before an incident does.'],
          cons: [
            'Over-partitioning raises broker overhead and end-to-end latency.',
            'Under-partitioning caps consumer parallelism; Cloudflare notes you cannot simply scale consumers past it during an incident.',
          ],
          useCases: ['Any new keyed topic.', 'Capacity reviews before a traffic launch.'],
          avoidWhen: 'Never skip it for keyed topics; for unkeyed topics adding partitions later is cheap.',
        },
        {
          name: 'Resharding and on-demand capacity (Kinesis shards)',
          plain: 'Kinesis grows by splitting a shard into two hash ranges and shrinks by merging; on-demand mode does this for you based on traffic.',
          how: [
            'Size provisioned streams by shard limits: 1 MB/s or 1,000 records/s in, 2 MB/s out per shard.',
            'Split hot shards (or use `UpdateShardCount`); merge cold ones to save cost.',
            'After a split, read the parent shard to its end before its children, to keep per-key order (the KCL does this).',
            'Use on-demand mode for unpredictable traffic; check its scaling limits for sudden spikes.',
          ],
          diagram: {
            title: 'Split a hot shard',
            alt: 'Shard 1 covers hash range 0 to 100 and is hot. It is split into shard 2 covering 0 to 49 and shard 3 covering 50 to 100. Consumers finish shard 1 before reading shards 2 and 3.',
            art: `
 shard-1 [hash 0 .. 100]  HOT (1 MB/s limit)
          | split
     .----+-----.
     v          v
 shard-2      shard-3
 [0 .. 49]    [50 .. 100]
 read shard-1 to its end, then its children
`,
          },
          pros: ['Capacity can change without a new stream.', 'On-demand mode removes most manual sizing.'],
          cons: [
            'A single hot key still hits one shard; splitting cannot divide one key.',
            'Parent and child shards complicate consumers that do not use the KCL.',
          ],
          useCases: ['AWS-native ingestion with uneven daily traffic.', 'Teams that do not want to operate brokers.'],
          avoidWhen: 'One key carries most of the traffic; fix the key first.',
        },
      ],
    },
    {
      name: 'Consumer groups and offsets: who reads what, and from where',
      intro:
        'A consumer group turns a stream into parallel work: partitions are divided among members, and each member commits offsets to remember progress. How and when offsets are committed decides what a crash costs: lost records, duplicates, or neither.',
      strategies: [
        {
          name: 'Consumer groups (one partition, one member)',
          plain:
            'All consumers with the same group id share the topic: each partition is assigned to one member at a time. Another group id gets its own full copy and its own offsets.',
          how: [
            'Set `group.id`; the coordinator assigns partitions to members.',
            'Scale members up to the partition count; beyond that they are idle (the lab shows 2 idle of 8).',
            'Use a separate group per independent application (billing, analytics), never share one.',
            'Monitor lag per partition and per group.',
          ],
          diagram: {
            title: 'Two groups read the same topic independently',
            alt: 'A topic with four partitions. Group billing has two members, each owning two partitions. Group analytics has four members, one partition each. Each group commits its own offsets.',
            art: `
 topic orders: p0  p1  p2  p3
 group billing:   C1(p0,p1)   C2(p2,p3)
 group analytics: A1(p0) A2(p1) A3(p2) A4(p3)
 offsets: billing@p0=900   analytics@p0=1200
 a 5th analytics member would sit idle
`,
          },
          pros: ['Simple horizontal scaling with per-partition order kept.', 'Any number of independent readers on one copy of the data.'],
          cons: ['Parallelism is capped by the partition count.', 'One slow record blocks its whole partition for that group.'],
          useCases: ['Several services consuming the same event stream.', 'Scaling a processing job across instances.'],
          avoidWhen: 'You need per-message parallelism beyond partitions; use a queue, Pulsar Key_Shared, or a per-key parallel consumer library.',
        },
        {
          name: 'Cooperative rebalancing and static membership',
          plain:
            'When a member joins or leaves, only the partitions that must move are paused, and a member that restarts quickly with the same id keeps its partitions.',
          how: [
            'Use the `CooperativeStickyAssignor` (in the default list, after `RangeAssignor`) or the newer `group.protocol=consumer` rebalance protocol.',
            'Set `group.instance.id` per pod for static membership so rolling restarts do not trigger reassignments.',
            'Size `session.timeout.ms` to cover a restart, and keep processing per poll well under `max.poll.interval.ms`.',
          ],
          diagram: {
            title: 'Eager vs cooperative on one restart',
            alt: 'With eager rebalancing, every member revokes all partitions and processing stops for all six partitions. With cooperative rebalancing and static membership, only the restarting member’s partition is paused.',
            art: `
 eager:       C1 C2 C3 revoke ALL -> reassign
              p0..p5 paused  (lab: 60,000 delayed)
 cooperative: only C3's p5 moves, others keep going
 + static id: C3 back within session timeout
              keeps p5, no reassignment at all
              (lab: 10,000 delayed)
`,
          },
          pros: ['Deploys and autoscaling stop causing group-wide pauses.', 'Keeps local state (caches, state stores) warm.'],
          cons: ['A dead static member is only detected after the session timeout.', 'Mixing protocols during upgrades needs a careful rollout.'],
          useCases: ['Kubernetes consumers with frequent rolling deploys.', 'Stateful stream processors with large local stores.'],
          avoidWhen: 'Groups are tiny and rarely restart; the defaults are fine.',
        },
        {
          name: 'Commit offsets after processing (at-least-once)',
          plain: 'Only commit an offset once the records before it are fully processed. A crash then means re-reading a few records, never skipping them.',
          how: [
            'Disable auto commit (`enable.auto.commit=false`) or make sure processing finishes inside the poll loop before the next auto commit.',
            'Process the batch, write results, then `commitSync` (or async with a final sync on shutdown).',
            'Make the processing idempotent (upsert by key, dedupe by event id) to absorb the re-reads.',
            'On revoke during a rebalance, commit what is finished.',
          ],
          diagram: {
            title: 'Where the crash lands decides the damage',
            alt: 'Records are processed in batches of 1,000. Committing before processing and crashing at record 7,345 skips 655 records. Committing after processing replays 345 records instead.',
            art: `
 batch 7000..7999, crash after record 7345
 commit BEFORE work: offset=8000 -> 655 lost
 commit AFTER work:  offset=7000 -> 345 re-read
 re-read + idempotent upsert -> 0 duplicate effects
`,
          },
          pros: ['No silent data loss on consumer crashes.', 'Simple and works with any sink that supports idempotent writes.'],
          cons: ['Duplicates after every crash or rebalance.', 'Synchronous commits add latency per batch.'],
          useCases: ['Default for almost every business consumer.', 'Writing to databases with upserts.'],
          avoidWhen: 'Losing a few records is fine and lowest latency matters (some metrics); at-most-once is simpler there.',
        },
        {
          name: 'Store offsets with the results (external offset store)',
          plain:
            'Save the consumer’s position in the same database transaction as the output, and on startup seek to the stored offset. Output and position can never disagree.',
          how: [
            'In one DB transaction: write results and `(topic, partition, offset)`.',
            'On assignment, read stored offsets and `seek` each partition there.',
            'Do not rely on Kafka’s committed offsets for this group (or commit them only for monitoring).',
          ],
          diagram: {
            title: 'One transaction for data and position',
            alt: 'The consumer reads records, then in a single database transaction writes the aggregated result and the offset. On restart it reads the stored offset and seeks the partition to it.',
            art: `
 poll p3 -> records 500..599
 BEGIN
   UPSERT totals ...
   UPSERT offsets(orders, p3) = 600
 COMMIT
 restart: SELECT offset -> seek(p3, 600)
`,
          },
          pros: ['Effectively-once results in that database, with no Kafka transactions.', 'Replay is a simple offset update.'],
          cons: ['Only works when the sink is transactional.', 'Your code owns seek-on-assign and lag monitoring.'],
          useCases: ['Aggregations into a relational database.', 'Sinks that cannot dedupe by key.'],
          avoidWhen: 'The output goes to another topic; Kafka transactions handle that case.',
        },
        {
          name: 'Reset and replay offsets (by time or position)',
          plain:
            'Because reading does not delete, a group can move its offsets back to reprocess history after a bug fix, or a new group can start from the beginning.',
          how: [
            'Stop the group, then reset offsets: to earliest, to a timestamp, or by shifting.',
            'For a new group, `auto.offset.reset=earliest` reads all retained data; `latest` starts at the end.',
            'Write replay output to a new table or topic and swap, or make writes idempotent.',
            'Throttle replay so the backfill does not starve live traffic.',
          ],
          diagram: {
            title: 'Rewind the bookmark',
            alt: 'A buggy deploy at 10:00 processed records incorrectly. After fixing at 12:00, the group is stopped, its offsets reset to the 10:00 timestamp, and it reprocesses two hours of records.',
            art: `
 09:00     10:00 bad deploy     12:00 fix
 |---------|==================|
 stop group
 reset offsets --to-datetime 10:00
 restart: reprocess 10:00 -> now, idempotent writes
`,
          },
          pros: ['Recovery from consumer bugs without asking producers to resend.', 'New consumers can bootstrap from history.'],
          cons: ['Limited by retention; compacted topics only keep latest values.', 'Replays produce duplicates downstream unless writes are idempotent.'],
          useCases: ['Fixing a bad transformation.', 'Building a new read model or search index.'],
          avoidWhen: 'Side effects cannot be repeated (emails, payments) and are not deduped.',
        },
      ],
    },
    {
      name: 'Retention and storage: how long the log lives',
      intro:
        'A stream keeps data after it is read. How long, and in what form, decides how far consumers can fall behind, whether a new service can rebuild state from the log, and how much disk you pay for.',
      strategies: [
        {
          name: 'Time and size retention (delete policy)',
          plain:
            'Delete whole old segments once they are older than a time limit or the partition is bigger than a size limit. Consumers that fall further behind than that lose data.',
          how: [
            'Set `cleanup.policy=delete` with `retention.ms` (Kafka broker default 168 hours) and optionally `retention.bytes` per partition.',
            'Kinesis: 24 hours by default, extendable up to 365 days.',
            'Choose retention longer than your worst consumer outage plus replay time, not just average lag.',
            'Alert on consumer lag in time compared with retention.',
          ],
          diagram: {
            title: 'Segments age out from the tail',
            alt: 'A partition holds segments from the last seven days. The oldest segment, eight days old, is deleted. A consumer whose offset was in that segment now points at deleted data and jumps according to its reset policy.',
            art: `
 day: -8    -7    -6    ...    -1     now
     [seg][seg ][seg ] ... [seg ][active]
      ^ deleted (older than retention.ms)
 slow consumer offset was here -> reset policy:
   earliest: jump to day -7 (gap lost)
   latest:   jump to now (more lost)
`,
          },
          pros: ['Predictable disk use and cost.', 'Simple: no per-key processing.'],
          cons: [
            'Lagging consumers lose data silently past the limit (lab: 30 h behind with 24 h retention drops 43.2M records).',
            'Cannot rebuild full state from a delete-policy topic after retention.',
          ],
          useCases: ['Clickstream, logs and metrics.', 'Event buses where consumers keep their own state.'],
          avoidWhen: 'The topic is the source of truth for current state; use compaction or a database.',
        },
        {
          name: 'Log compaction (latest value per key)',
          plain:
            'Instead of deleting by age, keep at least the last record for each key. A record with a null value (tombstone) deletes the key after a grace period.',
          how: [
            'Set `cleanup.policy=compact` (or `compact,delete` to also age out).',
            'Every record must have a key; produce the full new state, not a delta.',
            'Tombstones stay for `delete.retention.ms` (1 day by default) so consumers can see deletes; slower readers may miss them.',
            'Tune `min.compaction.lag.ms` and `min.cleanable.dirty.ratio` for how soon old values are removed.',
          ],
          diagram: {
            title: 'Before and after compaction',
            alt: 'The log has several updates for keys a, b and c, and a tombstone for b. After compaction only the latest value for a and c remain, plus the tombstone for b, which is removed later.',
            art: `
 before: a=1 b=1 a=2 c=1 b=2 a=3 b=null
 after:  c=1 a=3 b=null
 after delete.retention.ms: c=1 a=3
 lab: 200,050 records -> 1,000 -> 950 live
`,
          },
          pros: ['A topic can hold current state for any number of keys and rebuild caches or tables.', 'Bounded size for a bounded key space.'],
          cons: ['Old values (history) are gone; not an audit log.', 'Late readers can miss tombstones and keep deleted keys.'],
          useCases: ['Changelog topics for Kafka Streams state stores.', 'Reference data and configuration distribution.'],
          avoidWhen: 'You need every change (audit, event sourcing); use delete retention or archive.',
        },
        {
          name: 'Tiered storage (hot local disk, cold object storage)',
          plain: 'Keep only recent segments on broker disks and move older ones to object storage like S3, so retention can be long without huge disks.',
          how: [
            'Enable remote storage per topic; set local retention (Kafka `local.retention.ms`) short and total retention long.',
            'Consumers read old data transparently from the remote tier; latency is higher for those reads.',
            'Pulsar offloads ledgers to object storage; Redpanda and Kafka offload segments.',
          ],
          diagram: {
            title: 'Recent data local, history remote',
            alt: 'A broker keeps the last day of segments on local SSD. Older segments up to 90 days are in object storage. Live consumers read from local disk, a replay job reads from object storage.',
            art: `
 broker local SSD:   [last 1 day of segments]
                          ^ live consumers
 object storage:     [day -90 ............ day -1]
                          ^ replay / backfill jobs
 retention.ms = 90 d, local.retention.ms = 1 d
`,
          },
          pros: ['Long retention at object-storage prices.', 'Faster broker replacement and rebalancing (less local data to move).'],
          cons: ['Cold reads are slower and can be costly in request charges.', 'One more system in the failure path.'],
          useCases: ['Replaying weeks or months of history for new services.', 'Compliance retention on a stream.'],
          avoidWhen: 'Retention is short and disks are cheap; it adds complexity for little gain.',
        },
        {
          name: 'Durable writes: acks=all with min.insync.replicas',
          plain:
            'Only acknowledge a write once enough replicas have it, and refuse writes when too few replicas are healthy, so an acked record survives a broker loss.',
          how: [
            'Replication factor 3, `min.insync.replicas=2` (the topic default is 1), producer `acks=all`.',
            'Keep unclean leader election disabled so an out-of-date replica never becomes leader.',
            'Spread replicas across racks or zones.',
            'Alert on under-replicated and under-min-ISR partitions.',
          ],
          diagram: {
            title: 'Ack after two of three replicas',
            alt: 'The producer sends to the leader with acks=all. The leader and one follower have the record, meeting min.insync.replicas of 2, so the producer gets an ack. If only the leader were in sync, the write would be rejected.',
            art: `
 producer --acks=all--> leader (b1) has rec
                          |  follower b2 has rec
                          |  follower b3 lagging
 ISR = {b1, b2} >= min.insync.replicas=2 -> ack
 if ISR = {b1} only -> NotEnoughReplicas, retry
`,
          },
          pros: ['Acked records survive the loss of one broker.', 'Clear availability rule instead of silent loss.'],
          cons: ['Higher produce latency (waits for followers).', 'Writes fail when two of three replicas are unhealthy.'],
          useCases: ['Payments, orders, CDC: anything that must not lose acked data.', 'Shared platform defaults.'],
          avoidWhen: 'Data is cheap to lose and latency is critical (some telemetry); `acks=1` is a deliberate trade.',
        },
      ],
    },
    {
      name: 'Exactly-once processing: where duplicates come from and how to stop them',
      intro:
        'Producer retries and consumer restarts both create duplicates. Kafka offers tools that remove them inside Kafka; anything outside Kafka still needs idempotent or transactional writes on that side.',
      strategies: [
        {
          name: 'Idempotent producer',
          plain: 'The producer numbers its records per partition; the broker drops a retry it already has, so network retries do not create duplicates.',
          how: [
            'Idempotence is enabled by default in current Kafka clients unless conflicting settings are set; it requires `acks=all`.',
            'Keep retries on; the broker deduplicates by producer id and sequence number.',
            'It covers one producer session; a restarted producer without a transactional id is a new producer.',
          ],
          diagram: {
            title: 'Retry after a lost ack',
            alt: 'The producer sends record seq 5; the broker writes it but the ack is lost. The producer retries seq 5; the broker sees it already has seq 5 for that producer id and acks without writing it again.',
            art: `
 producer(pid=9) --seq 5--> broker: write, ack
                <-- ack lost --x
 producer retries --seq 5--> broker: dup of 5,
                             ack, no second write
 log: ... seq4 seq5 seq6   (no duplicate)
`,
          },
          pros: ['Removes the most common duplicate source for free.', 'Keeps per-partition order with retries.'],
          cons: ['Does nothing for consumer-side reprocessing.', 'Scoped to one producer session.'],
          useCases: ['Every producer, by default.', 'High-throughput ingestion with retries on.'],
          avoidWhen: 'Rarely; only very old brokers or special configs conflict with it.',
        },
        {
          name: 'Transactions for read-process-write (exactly-once in Kafka)',
          plain:
            'Consume from one topic, produce results to another, and commit the input offsets in one atomic transaction. Readers with `read_committed` never see half-done or aborted work.',
          how: [
            'Set a stable `transactional.id` per input partition owner; call `initTransactions`, `beginTransaction`.',
            'Produce outputs, then `sendOffsetsToTransaction` with the consumer group metadata, then `commitTransaction`.',
            'Downstream consumers set `isolation.level=read_committed` (default is `read_uncommitted`).',
            'Or let Kafka Streams do it with `processing.guarantee=exactly_once_v2`.',
          ],
          diagram: {
            title: 'Output and offsets commit together',
            alt: 'The app reads input records, writes output records and the input offsets inside one transaction. If it crashes before commit, the transaction is aborted and read_committed consumers do not see the outputs; the input is re-read.',
            art: `
 poll input p0 (offsets 100..199)
 beginTransaction
   send output records ...
   sendOffsetsToTransaction(p0 -> 200)
 commitTransaction   -> outputs + offsets visible
 crash before commit -> abort: outputs hidden,
                        input re-read from 100
`,
          },
          pros: ['No duplicate output records within Kafka (lab: 0 vs 5,000).', 'No custom dedup state.'],
          cons: ['Only covers Kafka-to-Kafka; external side effects still repeat.', 'Extra latency (outputs visible only after commit) and more broker work.'],
          useCases: ['Stream processing pipelines: filter, enrich, aggregate into new topics.', 'Financial counters computed from events.'],
          avoidWhen: 'The output is an external database or API; use idempotent sinks there.',
        },
        {
          name: 'Exactly-once to external sinks (idempotent or two-phase commit sinks)',
          plain:
            'For databases, search indexes and files, make the write itself safe to repeat, or use a sink that commits together with the processor’s checkpoint.',
          how: [
            'Upsert by a deterministic key (event id or entity id plus version) so a replay overwrites instead of adding.',
            'Or store offsets in the sink transaction (see the external offset store strategy).',
            'Stream processors such as Flink offer two-phase-commit sinks that pre-commit on checkpoint and commit when the checkpoint completes.',
            'For APIs, pass an idempotency key derived from the event.',
          ],
          diagram: {
            title: 'Replay becomes an overwrite',
            alt: 'A record with event id 77 is written to the database with an upsert. After a crash it is replayed; the upsert finds the same key and overwrites the same row, so the result does not change.',
            art: `
 rec(id=77, total=10) -> UPSERT row 77 = 10
 crash, replay from last offset
 rec(id=77, total=10) -> UPSERT row 77 = 10
 table unchanged; INSERT would have doubled it
`,
          },
          pros: ['Works end to end, including outside Kafka.', 'Simple to reason about: the final state is right.'],
          cons: ['Needs a natural key and an upsert-capable sink.', 'Two-phase-commit sinks add latency equal to the checkpoint interval.'],
          useCases: ['Loading events into databases, warehouses and search.', 'Calling payment or email providers that accept idempotency keys.'],
          avoidWhen: 'The sink only supports appends without keys; then dedupe downstream or accept duplicates.',
        },
      ],
    },
    {
      name: 'Windowing: computing over time',
      intro:
        'Stream processors (Flink, Kafka Streams, Spark Structured Streaming) turn endless streams into results by grouping events into windows. The window type decides what a "count per minute" means, and the watermark decides how long to wait for late events.',
      strategies: [
        {
          name: 'Tumbling window',
          plain: 'Fixed-size, non-overlapping windows: 12:00 to 12:01, 12:01 to 12:02. Every event belongs to exactly one window.',
          how: [
            'Group by key and `TumblingEventTimeWindows.of(Duration.ofMinutes(1))` (Flink) or `TimeWindows.ofSizeWithNoGrace` (Kafka Streams).',
            'Use event time from the record, not processing time, for correct results on replay.',
            'Emit when the watermark passes the window end.',
          ],
          diagram: {
            title: 'Back-to-back windows',
            alt: 'A timeline split into one-minute windows that touch but do not overlap. Each event falls into exactly one window.',
            art: `
 time: 0    60   120  180  240 s
       |----|----|----|----|
       [ w1 ][ w2 ][ w3 ][ w4 ]
 events: x x  xx    x  xxx
 each event counted once
`,
          },
          pros: ['Simple, cheap, easy to explain (one count per period).', 'Each event updates one window.'],
          cons: ['Results jump at window edges; a burst split across two windows looks smaller.', 'Coarse for trend detection.'],
          useCases: ['Per-minute metrics and billing totals.', 'Rate limits per fixed period.'],
          avoidWhen: 'You need a smooth moving average or activity-based grouping.',
        },
        {
          name: 'Hopping (sliding) window',
          plain:
            'Fixed-size windows that start every slide interval and overlap, such as 60-second windows every 15 seconds. Each event counts in several windows.',
          how: [
            'Flink `SlidingEventTimeWindows.of(size, slide)`; Kafka Streams `TimeWindows...advanceBy(slide)`.',
            'Each event is in size / slide windows (lab: 60 / 15 = 4).',
            'Keep the ratio small; state and output grow with it.',
          ],
          diagram: {
            title: 'Overlapping windows',
            alt: 'Windows of 60 seconds start every 15 seconds and overlap. A single event at 50 seconds falls into four windows.',
            art: `
 time:    0    15   30   45   60   75
 w(0):    [-------------------)
 w(15):        [-------------------)
 w(30):             [-------------------)
 w(45):                  [-------------------)
 event at 50 s -> in w(0) w(15) w(30) w(45)
`,
          },
          pros: ['Smoother results ("last 60 s, updated every 15 s").', 'Good for alerting on recent rates.'],
          cons: ['size / slide times more state updates and output (lab: 4,800 for 1,200 events).', 'Harder to reconcile with totals.'],
          useCases: ['Moving averages and anomaly detection.', 'Dashboards showing "requests in the last minute".'],
          avoidWhen: 'Results must add up exactly to period totals; use tumbling windows.',
        },
        {
          name: 'Session window',
          plain: 'A window per key that stays open while events keep coming and closes after a gap of inactivity. Its length depends on the user’s behaviour.',
          how: [
            'Flink `EventTimeSessionWindows.withGap(...)`; Kafka Streams `SessionWindows.ofInactivityGapWithNoGrace(...)`.',
            'Choose the gap from product meaning (30 minutes is a common web-session convention).',
            'Late events can merge two sessions into one; downstream must handle updated results.',
          ],
          diagram: {
            title: 'Sessions split by gaps',
            alt: 'Events for one user come in two bursts separated by a long gap. The first burst becomes session 1, the second burst session 2, because the gap is larger than the configured inactivity gap.',
            art: `
 user 42: x x x  x            x xx x
          |<- session 1 ->|   |<- s2 ->|
                   gap > 10 s closes s1
 a late event inside the gap can merge s1 + s2
`,
          },
          pros: ['Matches real activity (visits, rides, calls).', 'No arbitrary clock boundaries.'],
          cons: ['Unbounded length for always-active keys.', 'Merging on late data makes results change after first emission.'],
          useCases: ['Web and app session analytics.', 'Grouping device activity bursts.'],
          avoidWhen: 'You need fixed reporting periods.',
        },
        {
          name: 'Watermarks and allowed lateness (handling late events)',
          plain:
            'A watermark says "events older than T are probably all here", which closes windows. Allowed lateness keeps windows updatable a little longer, and very late events go to a side output instead of disappearing.',
          how: [
            'Generate watermarks with a bounded out-of-orderness, such as 5 s behind the highest event time seen.',
            'Add allowed lateness to update results for stragglers (Flink `allowedLateness`, Kafka Streams grace period).',
            'Route events later than that to a side output and count them.',
            'Pick the trade-off with data: the lab drops 36 events at 5 s, 21 at 15 s, 0 at 45 s.',
          ],
          diagram: {
            title: 'When does a window close?',
            alt: 'A window covers 0 to 60 seconds. The watermark passes 60 and the window emits a first result. Events arriving within the allowed lateness update the result. Events after that go to a side output.',
            art: `
 window [0, 60)
 watermark >= 60        -> emit first result
 late event, within +15 -> update result
 later than 60 + 15     -> side output / dropped
 more lateness: fewer drops, more state, later
`,
          },
          pros: ['Correct results despite mobile clients, retries and partition skew.', 'Explicit, measurable lateness budget.'],
          cons: ['Longer lateness holds more state and delays final results.', 'An idle partition can hold the watermark back unless idleness is configured.'],
          useCases: ['Mobile and IoT events that arrive late.', 'Billing or fraud aggregates where late data matters.'],
          avoidWhen: 'Processing-time results are acceptable (rough live dashboards).',
        },
      ],
    },
  ],
  failures: [
    {
      name: 'Adding partitions remaps keys and breaks per-key order',
      plain:
        'Someone increases the partition count of a keyed topic to get more throughput. Most keys now hash to a different partition, so new records for a key can be processed before older ones still waiting in the old partition.',
      symptom: 'Right after the change, entities show older states overwriting newer ones; balance or status flips back; only on keyed topics.',
      detect: 'Version checks in consumers that count "older than current" updates; change audit on partition counts; compare per-key sequence numbers.',
      prevent:
        'Plan partitions with headroom from day one; for keyed topics migrate to a new topic instead of altering in place; gate partition changes in review.',
      fix: 'Pause producers briefly, let consumers drain old partitions, then resume; repair affected entities by replaying from the source with version checks.',
    },
    {
      name: 'Hot partition from a skewed key',
      plain:
        'One key (a huge tenant, a default value like "unknown", a null-ish id) carries a large share of traffic. Its partition hits the per-partition write or consumer limit while the others are idle.',
      symptom:
        'Lag grows on one partition only; one broker or shard is throttled (Kinesis `ProvisionedThroughputExceededException`); adding consumers does not help.',
      detect: 'Per-partition produce rate and lag dashboards; top-key sampling on producers; alert on max/avg partition rate (the lab shows 3.18x).',
      prevent: 'Choose high-cardinality keys; validate that keys are not empty or defaulted; for big tenants, key by tenant plus sub-entity.',
      fix: 'Salt the hot key across N sub-keys and merge downstream, or route the hot tenant to its own topic; for Kinesis split the hot shard (only helps if more than one key is on it).',
      diagram: {
        title: 'One partition does a third of the work',
        alt: 'Twelve partitions; one of them receives the hot tenant and has about three times the average load, with lag growing only there.',
        art: `
 p0  ###
 p1  ###
 p2  ###########   <- tenant-big (20% of traffic)
 p3  ###
 ... ###
 p11 ###
 lag: only p2 grows; extra consumers stay idle
`,
      },
    },
    {
      name: 'Auto-commit before processing silently skips records',
      plain:
        'The consumer hands records to a background thread pool and returns to `poll`. Auto commit marks them done on the next poll even if they were never processed; a crash then skips them.',
      symptom: 'After a crash or deploy, a small number of records are missing downstream with no errors logged.',
      detect: 'End-to-end reconciliation (counts per hour between source and sink); canary records with known ids.',
      prevent: 'Commit manually after processing, or keep processing inside the poll loop; track completed offsets per partition if you process in parallel.',
      fix: 'Reset the group’s offsets to before the incident and replay with idempotent writes.',
      diagram: {
        title: 'Commit ran ahead of the work',
        alt: 'Poll returns offsets 7000 to 7999 which are queued to a thread pool. The next poll auto-commits 8000. The process crashes at record 7345, and on restart the group resumes at 8000, skipping 655 records.',
        art: `
 poll -> 7000..7999 -> thread pool (async)
 poll -> auto commit 8000
 crash while pool is at 7345
 restart at 8000 -> 7345..7999 never processed
 lab: 655 lost, 0 errors
`,
      },
    },
    {
      name: 'Slow processing exceeds max.poll.interval.ms and loops',
      plain:
        'A batch takes longer than `max.poll.interval.ms` (5 minutes by default). The member is removed from the group, its partitions move to another member, which gets the same slow batch and is removed too.',
      symptom: 'The same offsets are processed again and again; logs show "member left the group" and commit failures; lag never decreases.',
      detect: 'Track processing time per poll and commit failures; alert on repeated processing of the same offsets.',
      prevent: 'Lower `max.poll.records`, move slow calls out of the loop (pause partitions and resume), or raise `max.poll.interval.ms` with care.',
      fix: 'Reduce batch size and deploy; dead-letter the record that causes the slowness if it is one input.',
    },
    {
      name: 'Tombstones compacted away before a slow reader sees them',
      plain:
        'On a compacted topic, delete markers are removed after `delete.retention.ms` (1 day by default). A consumer that rebuilds from the start, or is lagging longer than that, never sees the delete, so it keeps a key that should be gone.',
      symptom: 'Deleted users, products or configs reappear in a downstream cache or index after a rebuild.',
      detect: 'Periodic diff between the source of truth and the materialised view; count keys per view vs source.',
      prevent: 'Set `delete.retention.ms` longer than the slowest rebuild or lag; alert when a consumer of a compacted topic lags beyond it.',
      fix: 'Rebuild the view from a source snapshot, or emit fresh tombstones for keys known to be deleted.',
    },
    {
      name: 'Transactional output read with read_uncommitted',
      plain:
        'The producer uses transactions, but downstream consumers keep the default `isolation.level=read_uncommitted`, so they also read records from aborted transactions.',
      symptom: 'Duplicates or phantom records downstream exactly when the transactional app crashed or restarted.',
      detect: 'Audit consumer configs of topics written transactionally; compare downstream counts with committed output.',
      prevent: 'Set `read_committed` on every consumer of transactional topics (Kafka Streams and connectors that expect it); document it on the topic.',
      fix: 'Switch consumers to `read_committed` and replay the affected window into idempotent sinks.',
    },
    {
      name: 'Late events silently dropped by windowed aggregates',
      plain:
        'Events arrive after the watermark and allowed lateness have closed their window. By default they are discarded, so totals are a little low and nobody notices.',
      symptom: 'Stream totals are consistently lower than batch totals for the same period; the gap grows when mobile clients reconnect or a partition lags.',
      detect: 'Send late events to a side output and count them; daily reconciliation against a batch job.',
      prevent:
        'Measure real lateness and set bounded out-of-orderness and allowed lateness from it (the lab drops 36, 21 or 0 events for 5, 15 or 45 s); configure idle-source handling.',
      fix: 'Correct the windows with a later batch job, or reprocess the period from the log with a larger lateness.',
    },
  ],
  matrix: {
    caption: 'Processing guarantees and retention choices on a stream (relative; depends on configuration and workload).',
    rows: [
      {
        strategy: 'At-most-once (commit first)',
        latency: 'Lowest',
        consistency: 'May lose records on crash',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Lossy metrics, sampling',
      },
      {
        strategy: 'At-least-once (commit after)',
        latency: 'Low',
        consistency: 'No loss, duplicates on crash',
        complexity: 'Low',
        cost: 'Low',
        bestFor: 'Default with idempotent sinks',
      },
      {
        strategy: 'Kafka transactions',
        latency: 'Higher (commit interval)',
        consistency: 'Exactly-once Kafka to Kafka',
        complexity: 'Medium',
        cost: 'More broker work',
        bestFor: 'Stream processing between topics',
      },
      {
        strategy: 'Offsets in sink transaction',
        latency: 'Low to medium',
        consistency: 'Exactly-once in that sink',
        complexity: 'Medium',
        cost: 'Sink writes',
        bestFor: 'Aggregates into a relational DB',
      },
      {
        strategy: 'Delete retention',
        latency: 'n/a (storage)',
        consistency: 'Full history until expiry',
        complexity: 'Low',
        cost: 'Grows with time',
        bestFor: 'Events, logs, clickstream',
      },
      {
        strategy: 'Compaction',
        latency: 'n/a (storage)',
        consistency: 'Latest value per key',
        complexity: 'Medium',
        cost: 'Grows with keys',
        bestFor: 'State and changelog topics',
      },
      {
        strategy: 'Tiered storage',
        latency: 'Higher for old reads',
        consistency: 'Full history, long',
        complexity: 'Medium',
        cost: 'Object-store prices',
        bestFor: 'Long replay windows',
      },
    ],
  },
  cap: {
    applies: true,
    points: [
      'A stream is a replicated log, so CAP applies per partition. With `acks=all`, `min.insync.replicas=2` and unclean leader election disabled, Kafka behaves **CP** for writes: if too few replicas are in sync, produces fail rather than risk losing acked data. Its design docs describe this as preferring unavailability over the risk of message loss.',
      'Turning on unclean leader election, or using `acks=1`, moves toward **availability**: the partition stays writable, but acked records can be lost on failover.',
      'PACELC "else" branch: waiting for followers is the latency cost of consistency. `acks=all` adds follower round trips; `acks=1` is faster with a loss window.',
      'Across regions, mirroring (MirrorMaker 2, cluster linking, Kinesis cross-region copies) is asynchronous, so a regional failover can lose or duplicate the tail; consumers need idempotency and offset translation.',
      'Consumers see a consistent prefix of each partition, but no order across partitions; per-key order is only as good as your partition key.',
    ],
  },
  tools: [
    {
      name: 'Apache Kafka',
      type: 'Open source',
      pickWhen:
        'You want the most widely used streaming log with consumer groups, compaction, transactions, Kafka Streams and Connect. The app’s Kafka module covers it in depth.',
      avoidWhen: 'You cannot run a cluster and a managed option is available.',
    },
    {
      name: 'Amazon MSK / Confluent Cloud',
      type: 'Managed cloud',
      pickWhen: 'You want Kafka APIs and tooling without operating brokers.',
      avoidWhen: 'Your volume is small and spiky; per-partition and cluster minimums can cost more than simpler services.',
    },
    {
      name: 'Amazon Kinesis Data Streams',
      type: 'Managed cloud',
      pickWhen: 'You are AWS-native and want serverless streaming with shards, on-demand mode, enhanced fan-out and Lambda integration.',
      avoidWhen: 'You need compaction, transactions or the Kafka ecosystem.',
    },
    {
      name: 'Azure Event Hubs',
      type: 'Managed cloud',
      pickWhen: 'You are on Azure and want a partitioned log with a Kafka-compatible endpoint and capture to storage.',
      avoidWhen: 'You rely on Kafka features the compatibility layer does not support; check before migrating.',
    },
    {
      name: 'Apache Pulsar',
      type: 'Open source',
      pickWhen: 'You want stateless brokers with BookKeeper storage, tiered storage, geo-replication and both queue and stream subscriptions.',
      avoidWhen: 'The team cannot operate brokers, bookies and a metadata store.',
    },
    {
      name: 'Redpanda',
      type: 'Commercial',
      pickWhen: 'You want the Kafka API with a single C++ binary, a thread-per-core design and Raft per partition, self-hosted or as a cloud service.',
      avoidWhen: 'You depend on Kafka-only components or need an Apache-licensed core.',
    },
    {
      name: 'Apache Flink',
      type: 'Open source',
      pickWhen: 'You need event-time windows, watermarks, large state and exactly-once checkpoints over Kafka, Kinesis or Pulsar.',
      avoidWhen: 'Simple per-record transforms; a consumer or Kafka Streams app is lighter.',
    },
    {
      name: 'Kafka Streams',
      type: 'Library',
      pickWhen: 'You want stream processing inside your Java service with windows, joins, state stores backed by compacted changelogs and `exactly_once_v2`.',
      avoidWhen: 'Inputs are not Kafka, or you need a separate cluster-managed job runtime.',
    },
  ],
  companies: [
    {
      company: 'LinkedIn',
      what: 'Kafka was created at LinkedIn. In 2019 LinkedIn reported **over 100 Kafka clusters with more than 4,000 brokers**, serving **more than 100,000 topics and 7 million partitions**, and **over 7 trillion messages per day**, for activity tracking, message exchange and metrics. The post describes its own Kafka release branches and patches for running at that scale.',
      source: {
        title: 'How LinkedIn customizes Apache Kafka for 7 trillion messages per day',
        url: 'https://engineering.linkedin.com/blog/2019/apache-kafka-trillion-messages',
      },
    },
    {
      company: 'Cloudflare',
      what: 'Runs **14 Kafka clusters with about 330 nodes** for inter-service messages and has processed over a trillion of them. It built a Go client library (Messagebus-Client) with opinionated defaults, a connector framework, and chose **Protobuf** schemas for compatibility. It notes that one consumer per partition means you cannot simply scale out during an incident, so teams should do throughput math before choosing partition counts.',
      source: {
        title: 'Using Apache Kafka to process 1 trillion inter-service messages',
        url: 'https://blog.cloudflare.com/using-apache-kafka-to-process-1-trillion-messages/',
      },
    },
  ],
  lab: {
    title: 'Partitions, offsets, retention and windows, measured',
    goal: 'See with numbers how a hot key skews partitions and how many keys move when partitions are added, how consumer count and rebalancing affect lag, what commit order costs on a crash, how compaction and retention change what is kept, what transactions remove, and how window type and allowed lateness change results. Simplified simulation with made-up numbers, not a benchmark.',
    prereqs: ['Python 3.8 or newer (standard library only).', 'Under one second of CPU.'],
    file: {
      name: 'stream_lab.py',
      code: `import random
import zlib

# Simplified simulations with made-up numbers. Not a benchmark.


def part_of(key, n):
    return zlib.crc32(key.encode()) % n


def section1():
    print("1) Partitioning 120,000 records over 12 partitions")
    rng = random.Random(1)
    n = 12
    for label, hot_share in (("uniform keys (user id)", 0.0), ("one hot key = 20%", 0.2)):
        counts = [0] * n
        for i in range(120000):
            if rng.random() < hot_share:
                key = "tenant-big"
            else:
                key = "user-" + str(rng.randrange(50000))
            counts[part_of(key, n)] += 1
        avg = sum(counts) / n
        print(f"  {label:<24}: max partition {max(counts):>6,}  avg {avg:>8,.0f}  skew {max(counts) / avg:4.2f}x")
    keys = ["user-" + str(i) for i in range(50000)]
    moved = sum(1 for k in keys if part_of(k, 12) != part_of(k, 16))
    print(f"  add partitions 12 -> 16 : {moved:,} of 50,000 keys ({100 * moved / 50000:.0f}%) now map to a new partition")


def section2():
    print("2) Consumer group lag: 6 partitions, 6,000 rec/s in, each consumer does 1,500 rec/s")
    parts = 6
    rate_in = 6000
    for consumers in (2, 4, 6, 8):
        active = min(consumers, parts)
        lag = 0
        for _ in range(60):
            lag += rate_in
            lag -= min(lag, active * 1500)
        idle = consumers - active
        print(f"  {consumers} consumers: active {active}  idle {idle}  lag after 60 s {lag:>9,}")
    pause_eager = 10
    pause_coop = 10
    stop_eager = 6
    stop_coop = 1
    print(f"  one consumer restarts, eager rebalance       : {stop_eager} of 6 partitions paused {pause_eager}s -> {stop_eager * 1000 * pause_eager:,} records delayed")
    print(f"  one consumer restarts, cooperative/static    : {stop_coop} of 6 partitions paused {pause_coop}s -> {stop_coop * 1000 * pause_coop:,} records delayed")


def section3():
    print("3) Offset commits: 10,000 records, crash after processing record 7,345")
    crash = 7345
    batch = 1000
    committed_before = (crash // batch + 1) * batch
    lost = committed_before - crash
    print(f"  commit before processing (at-most-once) : resume at {committed_before:,}  lost {lost:,}  duplicates 0")
    committed_after = (crash // batch) * batch
    dups = crash - committed_after
    print(f"  commit after processing (at-least-once) : resume at {committed_after:,}  lost 0  duplicates {dups:,}")
    print(f"  commit after + idempotent upsert        : resume at {committed_after:,}  lost 0  duplicate effects 0")


def section4():
    print("4) Retention vs compaction: 1,000 accounts, 200,000 balance updates")
    rng = random.Random(4)
    log = []
    for i in range(200000):
        log.append(("acct-" + str(rng.randrange(1000)), i))
    deleted = set("acct-" + str(i) for i in range(50))
    for k in sorted(deleted):
        log.append((k, None))
    latest = {}
    for k, v in log:
        latest[k] = v
    live = sum(1 for v in latest.values() if v is not None)
    print(f"  full log                       : {len(log):>7,} records")
    print(f"  compacted (last value per key) : {len(latest):>7,} records ({live} live + {len(latest) - live} tombstones)")
    print(f"  after tombstones expire        : {live:>7,} records")
    retention_h = 24
    lag_h = 30
    rate = 2000
    skipped = (lag_h - retention_h) * 3600 * rate
    print(f"  consumer {lag_h} h behind, retention {retention_h} h : {skipped:,} records deleted before it read them")


def section5():
    print("5) Read-process-write with a crash between output write and offset commit")
    rng = random.Random(5)
    n = 50000
    crashes = 0
    dup_plain = 0
    for i in range(0, n, 500):
        if rng.random() < 0.05:
            crashes += 1
            dup_plain += 500
    print(f"  {crashes} crashes during {n // 500} batches of 500")
    print(f"  plain producer + commit       : output records {n + dup_plain:>7,}  duplicates {dup_plain:>6,}")
    print(f"  transactions + read_committed : output records {n:>7,}  duplicates {0:>6,}  aborted batches hidden {crashes}")
    print(f"  but an external email per record would still be sent {dup_plain:,} extra times")


def section6():
    print("6) Windows over 1,200 click events, event time 0-600 s, arrival up to 40 s late")
    rng = random.Random(6)
    events = []
    starts = sorted(rng.uniform(0, 580) for _ in range(30))
    for start in starts:
        for _ in range(40):
            e = start + rng.random() * 20
            delay = rng.random() * 5 if rng.random() < 0.9 else 5 + rng.random() * 35
            events.append((e, e + delay))
    tumbling = len(set(int(e // 60) for e, _ in events))
    hopping = sum(1 for e, _ in events for start in range(-45, 600, 15) if start <= e < start + 60)
    times = sorted(e for e, _ in events)
    sessions = 1
    for a, b in zip(times, times[1:]):
        if b - a > 10:
            sessions += 1
    print(f"  tumbling 60 s      : {tumbling} windows, each event counted once")
    print(f"  hopping 60 s / 15 s: each event counted 4 times ({hopping:,} window updates)")
    print(f"  session gap 10 s   : {sessions} sessions")
    for lateness in (5, 15, 45):
        dropped = 0
        for e, arrival in events:
            window_end = (int(e // 60) + 1) * 60
            if arrival > window_end + lateness:
                dropped += 1
        print(f"  watermark + allowed lateness {lateness:>2} s : late events dropped {dropped:>3}")


section1()
section2()
section3()
section4()
section5()
section6()
print("done")`,
    },
    run: 'python3 stream_lab.py',
    expect: [
      'one hot key = 20%       : max partition 31,780  avg   10,000  skew 3.18x',
      '37,463 of 50,000 keys (75%) now map to a new partition',
      '8 consumers: active 6  idle 2  lag after 60 s         0',
      'commit before processing (at-most-once) : resume at 8,000  lost 655  duplicates 0',
      'compacted (last value per key) :   1,000 records (950 live + 50 tombstones)',
      'consumer 30 h behind, retention 24 h : 43,200,000 records deleted before it read them',
      'plain producer + commit       : output records  55,000  duplicates  5,000',
      'watermark + allowed lateness  5 s : late events dropped  36',
      'done',
    ],
    sample: `1) Partitioning 120,000 records over 12 partitions
  uniform keys (user id)  : max partition 10,268  avg   10,000  skew 1.03x
  one hot key = 20%       : max partition 31,780  avg   10,000  skew 3.18x
  add partitions 12 -> 16 : 37,463 of 50,000 keys (75%) now map to a new partition
2) Consumer group lag: 6 partitions, 6,000 rec/s in, each consumer does 1,500 rec/s
  2 consumers: active 2  idle 0  lag after 60 s   180,000
  4 consumers: active 4  idle 0  lag after 60 s         0
  6 consumers: active 6  idle 0  lag after 60 s         0
  8 consumers: active 6  idle 2  lag after 60 s         0
  one consumer restarts, eager rebalance       : 6 of 6 partitions paused 10s -> 60,000 records delayed
  one consumer restarts, cooperative/static    : 1 of 6 partitions paused 10s -> 10,000 records delayed
3) Offset commits: 10,000 records, crash after processing record 7,345
  commit before processing (at-most-once) : resume at 8,000  lost 655  duplicates 0
  commit after processing (at-least-once) : resume at 7,000  lost 0  duplicates 345
  commit after + idempotent upsert        : resume at 7,000  lost 0  duplicate effects 0
4) Retention vs compaction: 1,000 accounts, 200,000 balance updates
  full log                       : 200,050 records
  compacted (last value per key) :   1,000 records (950 live + 50 tombstones)
  after tombstones expire        :     950 records
  consumer 30 h behind, retention 24 h : 43,200,000 records deleted before it read them
5) Read-process-write with a crash between output write and offset commit
  10 crashes during 100 batches of 500
  plain producer + commit       : output records  55,000  duplicates  5,000
  transactions + read_committed : output records  50,000  duplicates      0  aborted batches hidden 10
  but an external email per record would still be sent 5,000 extra times
6) Windows over 1,200 click events, event time 0-600 s, arrival up to 40 s late
  tumbling 60 s      : 9 windows, each event counted once
  hopping 60 s / 15 s: each event counted 4 times (4,800 window updates)
  session gap 10 s   : 7 sessions
  watermark + allowed lateness  5 s : late events dropped  36
  watermark + allowed lateness 15 s : late events dropped  21
  watermark + allowed lateness 45 s : late events dropped   0
done`,
    observe: [
      'Uniform keys spread within 3% of the average; one key with 20% of traffic makes one partition carry 3.18x the average, and no number of consumers fixes that.',
      'Going from 12 to 16 partitions moves 75% of keys to a different partition: this is why keyed topics should be sized up front or migrated, not altered.',
      'With 6 partitions, consumers 7 and 8 are idle; two consumers fall 180,000 records behind in a minute. Commit order decides the crash outcome: committing first loses 655 records silently, committing after re-reads 345, which an idempotent upsert absorbs.',
      'Compaction shrinks 200,050 records to 1,000 (then 950 when tombstones expire). Delete retention instead removes 43.2 million records that a 30-hour-late consumer never read.',
      'Transactions remove all 5,000 duplicate output records inside Kafka, but an email sent per record would still repeat 5,000 times: external effects need their own idempotency.',
      'Hopping windows cost 4x the updates of tumbling windows. Allowed lateness trades state and delay for completeness: 36 drops at 5 s, 21 at 15 s, none at 45 s.',
    ],
    tryNext: [
      'In section 1, change the hot share `0.2` to `0.05` and see how far the skew falls.',
      'In section 1, change `part_of(k, 16)` to `part_of(k, 24)` and compare how many keys move.',
      'In section 2, change `rate_in = 6000` to `9000` and find the smallest group that keeps up.',
      'In section 6, change the session gap check `b - a > 10` to `b - a > 30` and see sessions merge.',
    ],
  },
  math: {
    question:
      'Size a clickstream topic: 200,000 events/s of 1 KB each, kept 7 days, replication factor 3, three consumer groups. How much storage, how many partitions, how many Kinesis shards, and how long to catch up after a 2-hour consumer outage?',
    assumptions: [
      'Steady 200,000 events/s at 1 KB average (approximation; plan peaks separately).',
      'One consumer instance processes 2,000 events/s per partition (measured assumption); 2x partition headroom for growth.',
      'Kinesis shard limits: 1 MB/s in, 2 MB/s out shared by all standard consumers.',
      'During catch-up the consumer group has 50% spare capacity over the live rate (assumption).',
      'Compression is ignored to keep the numbers conservative.',
    ],
    steps: [
      { say: 'Ingest bandwidth', expr: '200000 * 1000 / 1e6', value: 200, unit: 'MB/s' },
      { say: 'Storage for 7 days, one copy', expr: 's1 * 86400 * 7 / 1e6', value: 120.96, unit: 'TB' },
      { say: 'Storage with replication factor 3', expr: 's2 * 3', value: 362.88, unit: 'TB' },
      { say: 'Partitions needed for consumer parallelism', expr: '200000 / 2000', value: 100, unit: 'partitions' },
      { say: 'Partitions with 2x headroom', expr: 's4 * 2', value: 200, unit: 'partitions' },
      { say: 'Kinesis shards for writes (1 MB/s each)', expr: 's1 / 1', value: 200, unit: 'shards' },
      { say: 'Kinesis shards if 3 standard consumers share 2 MB/s', expr: '3 * s1 / 2', value: 300, unit: 'shards' },
      { say: 'Backlog after a 2-hour consumer outage', expr: '200000 * 7200', value: 1440000000, unit: 'events' },
      { say: 'Catch-up time with 50% spare capacity', expr: 's8 / (200000 * 0.5) / 3600', value: 4, unit: 'hours' },
    ],
    answer:
      'Ingest is **200 MB/s**, which needs **~121 TB** for 7 days and **~363 TB** with replicas (tiered storage or compression changes this a lot). Plan **200 partitions** (100 for parallelism, doubled for headroom). On Kinesis, writes alone need **200 shards**, and three standard consumers would need **300** unless they use enhanced fan-out. A 2-hour consumer outage leaves **1.44 billion** events that take **~4 hours** to drain with 50% spare capacity, well inside 7-day retention.',
    sanity:
      'One day at 200 MB/s is 200 x 86,400 = 17.3 TB, so 7 days is about 121 TB, matching step 2. Catch-up: a backlog of 2 hours drained at an extra 0.5x the live rate takes 2 / 0.5 = 4 hours, matching step 9.',
  },
  practice: [
    {
      q: 'A topic has 12 partitions and a consumer group of 20 instances. Lag keeps growing. What does adding 10 more instances do?',
      options: ['Halves the lag', 'Nothing useful: at most 12 instances get partitions', 'Doubles throughput', 'Triggers compaction'],
      answer: 1,
      why: 'Each partition is read by one member of a group, so 8 of the 20 are already idle. Increase partitions (with a key migration plan) or make each consumer faster.',
    },
    {
      q: 'Which topic configuration lets a new service rebuild the current state of every customer from the topic, forever?',
      options: ['cleanup.policy=delete with retention.ms = 7 days', 'acks=all', 'cleanup.policy=compact with the customer id as key', 'min.insync.replicas=2'],
      answer: 2,
      why: 'Compaction keeps at least the last value per key regardless of age. Delete retention throws away old segments, so early customers disappear after 7 days.',
    },
    {
      q: 'A Kafka Streams app reads orders, writes totals to another topic and must not double count after crashes. What is the simplest correct setting?',
      options: [
        'enable.auto.commit=true',
        'acks=1',
        'auto.offset.reset=latest',
        'processing.guarantee=exactly_once_v2, with downstream consumers using read_committed',
      ],
      answer: 3,
      why: 'Exactly-once in Kafka Streams wraps output and offsets in transactions; readers must use read_committed so aborted output stays hidden.',
    },
    {
      q: 'A 1-minute tumbling window counts payments. Mobile clients sometimes send events 20 s late. With a 5 s watermark bound and no allowed lateness, what happens?',
      options: [
        'Late events are dropped and totals are slightly low',
        'The window waits forever',
        'Late events are counted in the next window',
        'Flink rejects the job',
      ],
      answer: 0,
      why: 'Once the watermark passes the window end, later events are dropped by default. Add allowed lateness and a side output for very late events.',
    },
    {
      q: 'Producer acks=all, replication factor 3, min.insync.replicas=2. Two brokers holding a partition go down. What happens to writes to that partition?',
      options: [
        'They succeed on the remaining broker',
        'They fail with not enough replicas until a replica returns',
        'They are written to another partition',
        'They are buffered by the controller',
      ],
      answer: 1,
      why: 'Only one replica is in sync, below min.insync.replicas=2, so the broker refuses acks=all writes. This trades availability for not losing acked data.',
    },
  ],
  rapidFire: [
    {
      q: 'Stream vs queue in one line?',
      a: 'A queue deletes a message once one consumer handles it; a stream keeps an ordered log that many consumer groups read and replay with their own offsets.',
    },
    {
      q: 'Where is ordering defined in Kafka or Kinesis?',
      a: 'Only within a partition or shard. Records with the same key go to the same partition, so per-key order holds while the partition count stays the same.',
    },
    {
      q: 'What is consumer lag and why measure it in time?',
      a: 'The gap between the newest offset and the committed offset. Time lag tells you how close you are to retention and to SLA breaches; record counts alone do not.',
    },
    {
      q: 'Does Kafka exactly-once cover my database writes?',
      a: 'No. Transactions cover Kafka-to-Kafka. For external sinks use idempotent upserts, offsets stored in the sink transaction, or a two-phase-commit sink.',
    },
    {
      q: 'Tumbling, hopping or session window?',
      a: 'Tumbling for fixed-period totals, hopping for moving averages, session for activity bursts separated by gaps.',
    },
  ],
  scenarios: [
    {
      prompt: 'Build a real-time "orders per minute per restaurant" dashboard from an order events stream.',
      level: 'SDE-2',
      clarify: [
        'Peak orders per second, and how many restaurants?',
        'How fresh must the dashboard be, and how late can events arrive (mobile, retries)?',
        'Must the numbers match the billing system exactly, or is approximate fine for the dashboard?',
      ],
      estimate: [
        'At 5,000 orders/s and 1 KB, the topic ingests 5 MB/s; 100,000 restaurants with 1-minute windows means up to 100,000 open windows per minute.',
        'A consumer doing 2,000 events/s needs 3 partitions at peak; use 12 for headroom and parallel processing.',
      ],
      design: [
        'Orders topic keyed by restaurant id (per-restaurant order and locality for aggregation).',
        'A Flink or Kafka Streams job: event-time tumbling 1-minute window per restaurant, watermark 5 s, allowed lateness 30 s, late side output counted.',
        'Output to a compacted `orders-per-minute` topic keyed by restaurant and window, and upserted into a serving store for the dashboard.',
        'Alert on consumer lag in seconds and on late-event count.',
      ],
      failures: [
        'Hot restaurant on a promotion: one partition skews; acceptable at this volume, monitor max/avg partition rate.',
        'Job restart: state restored from checkpoint and changelog; upserts make replayed output harmless.',
      ],
      tradeoffs: [
        'Longer allowed lateness means more correct numbers but more state and later final results.',
        'Keying by restaurant gives locality but risks skew; keying by order id would need a repartition before aggregating.',
      ],
      diagram: {
        title: 'Orders to dashboard',
        alt: 'Order events keyed by restaurant flow into a stream job that computes 1-minute tumbling windows with a watermark and allowed lateness. Results go to a compacted topic and are upserted into a serving store read by the dashboard. Late events go to a side output.',
        art: `
 orders topic (key=restaurant, 12 partitions)
      |
 stream job: event-time tumbling 1 min
             watermark 5 s, lateness 30 s
      |                         '-> late side output
 orders-per-minute (compacted, key=rest+window)
      |
 serving store (upsert) --> dashboard
`,
      },
      signal: 'Uses event time and explicit lateness, picks the key for locality while watching skew, and makes the output idempotent.',
    },
    {
      prompt:
        'Your company’s central event stream carries 200,000 events/s for 40 consuming teams. Incidents include consumers falling past retention, a partition increase that reordered payment events, and duplicate charges after a transactional app restarted. Design the platform standards.',
      level: 'SDE-3',
      clarify: [
        'Which topics are keyed and ordering-sensitive (payments, inventory) vs analytics?',
        'Worst historical consumer outage and replay time?',
        'Which consumers write to external systems with side effects?',
      ],
      estimate: [
        'From the math above: 200 MB/s ingest, ~121 TB per 7 days per copy (~363 TB with RF 3); a 2-hour outage takes ~4 hours to drain with 50% spare.',
        'If the worst outage plus replay is 2 days, 7-day hot retention plus tiered storage for 30 days gives a safe margin.',
      ],
      design: [
        'Topic classes: **keyed ordered** (fixed partitions with 2x headroom; partition changes forbidden, migration via new topic), **unkeyed** (free to grow), **state** (compacted, `delete.retention.ms` above slowest rebuild).',
        'Durability defaults: RF 3, `min.insync.replicas=2`, `acks=all`, idempotent producers, unclean election off, replicas across zones.',
        'Consumer standards: manual commit after processing, cooperative or new-protocol rebalancing with static ids, lag-in-time alerts at 50% of retention, `read_committed` for transactional topics.',
        'External side effects carry an idempotency key from the event; replay tooling with rate caps and audit.',
      ],
      failures: [
        'Consumer past retention: tiered storage extends the window; lag alerts page well before expiry.',
        'Payment duplicates: transactions do not cover the payment API; idempotency keys on the provider fix it.',
      ],
      tradeoffs: [
        'Strict topic classes slow some teams but prevent reorder and loss incidents.',
        'Tiered storage lowers disk cost but makes old reads slower.',
      ],
      signal:
        'Maps each incident to a configuration contract, separates in-Kafka and external exactly-once, and sizes retention from outage data rather than defaults.',
    },
  ],
  sources: [
    { title: 'Apache Kafka design documentation', url: 'https://kafka.apache.org/44/design/design/' },
    { title: 'Apache Kafka topic configurations', url: 'https://kafka.apache.org/44/configuration/topic-configs/' },
    { title: 'Apache Kafka producer configurations', url: 'https://kafka.apache.org/44/configuration/producer-configs/' },
    { title: 'Apache Kafka consumer configurations', url: 'https://kafka.apache.org/44/configuration/consumer-configs/' },
    { title: 'Apache Kafka broker configurations', url: 'https://kafka.apache.org/44/configuration/broker-configs/' },
    { title: 'Apache Kafka tiered storage', url: 'https://kafka.apache.org/44/operations/tiered-storage/' },
    { title: 'Amazon Kinesis Data Streams quotas and limits', url: 'https://docs.aws.amazon.com/streams/latest/dev/service-sizes-and-limits.html' },
    { title: 'Amazon Kinesis Data Streams key concepts', url: 'https://docs.aws.amazon.com/streams/latest/dev/key-concepts.html' },
    { title: 'Amazon Kinesis enhanced fan-out consumers', url: 'https://docs.aws.amazon.com/streams/latest/dev/enhanced-consumers.html' },
    { title: 'Apache Flink windows', url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/' },
    {
      title: 'Apache Flink timely stream processing (event time and watermarks)',
      url: 'https://nightlies.apache.org/flink/flink-docs-stable/docs/concepts/time/',
    },
    { title: 'Redpanda architecture', url: 'https://docs.redpanda.com/current/get-started/architecture/' },
    { title: 'Apache Pulsar architecture overview', url: 'https://pulsar.apache.org/docs/next/concepts-architecture-overview/' },
    { title: 'Apache Pulsar tiered storage overview', url: 'https://pulsar.apache.org/docs/next/tiered-storage-overview/' },
  ],
};

export default c;
