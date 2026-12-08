import type { LabKind } from './types.ts';

export interface Controls { size: number; delay: number; safe: boolean }
export interface Frame { title: string; detail: string; nodes: { label: string; value: string; tone?: 'ok' | 'warn' }[] }
interface Control { label: string; min: number; max: number; initial: number; unit: string }
export const LABS: Record<LabKind, { title: string; first: Control; second: Control; toggle: string }> = {
  latency: { title: 'The tail at fan-out', first: { label: 'Parallel calls', min: 1, max: 100, initial: 20, unit: 'calls' }, second: { label: 'Slow-call probability', min: 1, max: 20, initial: 1, unit: '%' }, toggle: 'Compare independent calls with perfectly correlated calls' },
  storage: { title: 'Follow an LSM write', first: { label: 'New writes', min: 1, max: 20, initial: 8, unit: 'MB' }, second: { label: 'Existing sorted data', min: 10, max: 100, initial: 40, unit: 'MB' }, toggle: 'Run full compaction after the flush' },
  schema: { title: 'Evolve a wire contract', first: { label: 'Writer version', min: 1, max: 2, initial: 2, unit: '' }, second: { label: 'Reader version', min: 1, max: 2, initial: 1, unit: '' }, toggle: 'Add an optional field instead of changing the existing field type' },
  replication: { title: 'Read after a delayed write', first: { label: 'Follower apply delay', min: 1, max: 10, initial: 5, unit: 's' }, second: { label: 'Time of read after write', min: 0, max: 10, initial: 2, unit: 's' }, toggle: 'Require the reader to wait for its write position' },
  quorum: { title: 'Quorum overlap is not a full consistency model', first: { label: 'Write acknowledgments W', min: 1, max: 3, initial: 2, unit: '' }, second: { label: 'Read responses R', min: 1, max: 3, initial: 2, unit: '' }, toggle: 'Use only home replicas, rather than a sloppy write quorum' },
  partition: { title: 'A hot key does not spread itself', first: { label: 'Traffic to one key', min: 10, max: 90, initial: 70, unit: '%' }, second: { label: 'Partitions', min: 2, max: 8, initial: 4, unit: '' }, toggle: 'Salt this commutative counter across partitions' },
  transaction: { title: 'On-call write skew', first: { label: 'Initially on call', min: 2, max: 4, initial: 2, unit: 'doctors' }, second: { label: 'Concurrent leave requests', min: 2, max: 4, initial: 2, unit: '' }, toggle: 'Serialize the predicate check and the write' },
  fencing: { title: 'A paused owner wakes up', first: { label: 'Process pause', min: 1, max: 20, initial: 12, unit: 's' }, second: { label: 'Lease duration', min: 2, max: 10, initial: 5, unit: 's' }, toggle: 'Storage rejects older fencing tokens' },
  ordering: { title: 'Logical order versus causal order', first: { label: 'A logical clock', min: 1, max: 9, initial: 2, unit: '' }, second: { label: 'B logical clock', min: 1, max: 9, initial: 7, unit: '' }, toggle: 'Send a message from A to B before B emits its event' },
  commit: { title: 'Atomic commit versus replicated agreement', first: { label: 'Participants / replicas', min: 3, max: 7, initial: 3, unit: '' }, second: { label: 'Unavailable nodes (including coordinator)', min: 0, max: 3, initial: 1, unit: '' }, toggle: 'Compare majority consensus with prepared 2PC' },
  batch: { title: 'Shuffle skew and task time', first: { label: 'Input', min: 10, max: 100, initial: 40, unit: 'thousand records' }, second: { label: 'Reducers', min: 2, max: 8, initial: 4, unit: '' }, toggle: 'Two-stage salted aggregation of the hot key' },
  stream: { title: 'Out-of-order events and replay', first: { label: 'Tumbling window width', min: 10, max: 30, initial: 10, unit: 's' }, second: { label: 'Watermark lag behind max event time', min: 0, max: 20, initial: 5, unit: 's' }, toggle: 'Deduplicate replayed event IDs at the sink' },
};
const node = (label: string, value: string, good?: boolean): Frame['nodes'][number] => ({ label, value, ...(good === undefined ? {} : { tone: good ? 'ok' : 'warn' }) });
export const tailProbability = (calls: number, slowPercent: number) => 100 * (1 - (1 - slowPercent / 100) ** calls);
export function quorumOutcome(w: number, r: number, home: boolean) {
  const writes = home ? ['A', 'B', 'C'].slice(0, w) : ['D', 'E', 'F'].slice(0, w);
  const reads = ['C', 'B', 'A'].slice(0, r);
  return { writes, reads, overlaps: reads.some((x) => writes.includes(x)), inequality: w + r > 3 };
}
export function transactionOutcome(onCall: number, requests: number, serial: boolean) {
  const leaving = Math.min(onCall, requests);
  const committed = serial ? Math.min(leaving, onCall - 1) : leaving;
  return { committed, remaining: onCall - committed, rejected: leaving - committed };
}
export function streamOutcome(width: number, lag: number, deduplicate: boolean) {
  const events = [{ id: 'a', time: 2 }, { id: 'b', time: 12 }, { id: 'c', time: 4 }, { id: 'd', time: 28 }, { id: 'e', time: 8 }, { id: 'd', time: 28 }];
  let max = 0, accepted = 0, late = 0, duplicates = 0;
  const seen = new Set<string>();
  const windows: Record<number, number> = {};
  const rows = events.map((event) => {
    const watermark = max - lag;
    const start = Math.floor(event.time / width) * width;
    let result: string;
    if (deduplicate && seen.has(event.id)) { duplicates++; result = 'duplicate suppressed'; }
    else if (start + width <= watermark) { late++; result = 'late: side output'; }
    else { accepted++; windows[start] = (windows[start] ?? 0) + 1; seen.add(event.id); result = 'counted'; }
    max = Math.max(max, event.time);
    return { ...event, watermark, result };
  });
  return { accepted, late, duplicates, windows, rows };
}
export function experiment(kind: LabKind, c: Controls): Frame[] {
  const { size: a, delay: b, safe } = c;
  switch (kind) {
    case 'latency': {
      const probability = safe ? b : tailProbability(a, b);
      return [
        { title: 'One service request', detail: 'The caller waits for every downstream result. Each call is either fast (10 ms) or slow (200 ms).', nodes: [node('Fan-out', `${a} calls`), node('Per-call tail', `${b}%`)] },
        { title: 'The slowest child sets response time', detail: safe ? 'Perfectly correlated calls are slow together. The probability of any slow call is the per-call probability, not the independent-call formula.' : 'For independent calls, P(at least one slow) = 1 - P(all fast). Fan-out makes a small per-call tail visible to many requests.', nodes: [node('Slow request probability', `${probability.toFixed(2)}%`, probability < 10)] },
        { title: 'Budget the full request path', detail: 'Measure the end-to-end percentile. Independence is a modeling assumption; shared hosts, queues and dependencies can correlate delays. This is a probability model, not a benchmark.', nodes: [node('Fast path', '10 ms'), node('Tail path', '200 ms')] },
      ];
    }
    case 'storage':
      return [
        { title: 'Append before acknowledge', detail: 'The WAL records the write; the memtable indexes recent values. Real durability also depends on fsync and replication settings.', nodes: [node('WAL', `${a} MB appended`), node('Memtable', `${a} MB`)] },
        { title: 'Flush a sorted run', detail: 'The immutable SSTable joins older runs. Lookups may consult several files, aided by sparse indexes and Bloom filters.', nodes: [node('New SSTable', `${a} MB`), node('Existing data', `${b} MB`)] },
        { title: safe ? 'Compact overlapping runs' : 'Keep separate runs', detail: safe ? 'This simplified full merge reads and rewrites all old and new data once. Real leveled/tiered policies overlap different ranges and can merge many times.' : 'Skipping compaction avoids immediate merge I/O but leaves extra read paths and old versions. A new value does not remove its older on-disk copy.', nodes: [node('Merge read + write', `${safe ? 2 * (a + b) : 0} MB`), node('Logical new data', `${a} MB`)] },
      ];
    case 'schema': {
      const compatible = a === b || safe;
      return [
        { title: 'An old field has a stable meaning', detail: 'Version 1 uses field 1 as an integer customer ID. Field identifiers must not be recycled for unrelated meanings.', nodes: [node('v1', '1: customer_id = 42')] },
        { title: safe ? 'Add an optional field' : 'Change the existing field type', detail: safe ? 'Version 2 adds an optional field with a default. In this example readers ignore unknown fields; newer readers default the absent value.' : 'Version 2 changes field 1 to a structured name. Wire parsing and the application meaning no longer agree. Actual compatibility rules differ across formats.', nodes: [node('Writer', `v${a}`), node('Reader', `v${b}`)] },
        { title: compatible ? 'This pair can exchange data' : 'Mixed deployment breaks the contract', detail: compatible ? 'Matching versions work; the optional additive change also supports both mixed pairs under the stated rules. Test both directions during rolling deployment.' : 'Run old-reader/new-writer and new-reader/old-writer tests before deployment. A small payload does not make an incompatible schema safe.', nodes: [node('Compatibility', compatible ? 'compatible in this model' : 'incompatible', compatible)] },
      ];
    }
    case 'replication': {
      const stale = b < a && !safe;
      return [
        { title: 'Leader accepts version 2', detail: 'The leader durably appends a write at log position 42. A follower is still at position 41 with version 1.', nodes: [node('Leader', 'v2 / LSN 42'), node('Follower', 'v1 / LSN 41')] },
        { title: `Read arrives at ${b} seconds`, detail: safe ? 'The client carries minimum position 42. This model waits until the follower catches up; routing to the leader is a different implementation choice.' : 'An unrestricted follower read can observe the old value before replication applies the write.', nodes: [node('Follower apply', `${a} s`), node('Extra wait', `${safe ? Math.max(0, a - b) : 0} s`)] },
        { title: 'Observe the guarantee', detail: 'A minimum log position provides this client read-your-writes. It does not by itself establish global linearizability or consistent snapshots across partitions.', nodes: [node('Returned value', stale ? 'v1 (stale)' : 'v2', !stale)] },
      ];
    }
    case 'quorum': {
      const q = quorumOutcome(a, b, safe);
      return [
        { title: 'Three home replicas: A, B, C', detail: 'The model completes one write then one read, with no concurrent write or partial failure. D/E/F are substitutes outside the home set.', nodes: [node('W + R > N?', `${a} + ${b} > 3: ${q.inequality}`)] },
        { title: 'Choose acknowledgment and response sets', detail: safe ? 'Read responses are chosen from the opposite end of the home list, exposing whether overlap is forced.' : 'The sloppy write goes to substitutes while the read contacts home replicas before handoff. Numerical quorum size alone is insufficient.', nodes: [node('Write set', q.writes.join(', ')), node('Read set', q.reads.join(', '))] },
        { title: q.overlaps ? 'Read includes a new version' : 'Read can miss the completed write', detail: 'Even home-set overlap is not a proof of linearizability: concurrent writes, failed writes, version ordering and read repair need separate reasoning.', nodes: [node('Actual overlap', q.overlaps ? 'yes' : 'none', q.overlaps)] },
      ];
    }
    case 'partition': {
      const hot = safe ? 100 / b : a + (100 - a) / b;
      return [
        { title: 'Hash whole keys', detail: 'One very popular key always hashes to one partition. Assume the remaining keys distribute uniformly.', nodes: [node('Hot key', `${a}% of requests`), node('Partitions', String(b))] },
        { title: safe ? 'Split a mergeable counter' : 'Keep the key indivisible', detail: safe ? 'Salt writes uniformly, then sum partial counters on reads. This is valid for this commutative counter, not an arbitrary entity with atomic invariants.' : 'Adding partitions spreads the cold keys, but cannot split traffic for the single hot key.', nodes: [node('Busiest partition', `${hot.toFixed(1)}% of traffic`, safe)] },
        { title: 'Pay for the mitigation', detail: safe ? 'Read fan-out and reconciliation replace the single-key atomic operation. Selectively salt only the keys whose semantics allow it.' : 'Measure per-partition load, not only cluster averages. A hot range, hot tenant and hot single key need different mitigations.', nodes: [node('Counter read fan-out', `${safe ? b : 1} partitions`)] },
      ];
    }
    case 'transaction': {
      const t = transactionOutcome(a, b, safe);
      return [
        { title: 'Invariant: at least one doctor on call', detail: `Each of ${Math.min(a, b)} concurrent requests checks the same snapshot with ${a} on-call doctors. All conclude leaving is allowed.`, nodes: [node('Shared predicate', `on_call >= 1`)] },
        { title: safe ? 'Serialize check and update' : 'Update different rows', detail: safe ? 'Each request rechecks after the previous commit. The last request is refused when it would leave zero doctors. Serializable SSI could instead abort and retry a conflicting transaction.' : 'Snapshot isolation can permit these disjoint row updates. No same-row lost update is required for write skew.', nodes: [node('Committed leaves', String(t.committed)), node('Refused / retried', String(t.rejected))] },
        { title: 'Check the invariant after commits', detail: 'A real implementation must cover the whole predicate, not lock only the row being changed. Snapshot isolation is not serializability.', nodes: [node('Still on call', String(t.remaining), t.remaining >= 1)] },
      ];
    }
    case 'fencing': {
      const expired = a >= b, rejected = expired && safe;
      return [
        { title: 'Owner A receives token 6', detail: 'The lease grants temporary ownership. A pauses before sending its storage write.', nodes: [node('A token', '6'), node('Pause / lease', `${a} s / ${b} s`)] },
        { title: expired ? 'Lease expires; B receives token 7' : 'A resumes before lease expiry', detail: expired ? 'B writes with token 7; storage remembers the highest accepted token. A cannot learn that it lost ownership while paused.' : 'No new owner is elected in this simplified trace. Clock uncertainty and network delay still matter in real leases.', nodes: [node('Highest token at storage', expired ? '7' : '6')] },
        { title: 'A sends its delayed write', detail: rejected ? 'The storage service, not only the lock client, rejects token 6 after accepting 7. A stale write cannot overwrite B.' : expired ? 'Without storage-enforced fencing, the old owner can overwrite the newer owner despite a correct lease service.' : 'The current token remains valid in this trace; this does not prove leases alone protect every delayed write.', nodes: [node('Delayed write', rejected ? 'rejected' : 'accepted', !expired || rejected)] },
      ];
    }
    case 'ordering': {
      const nextB = safe ? Math.max(a, b) + 1 : b;
      return [
        { title: 'Two independent logical clocks', detail: 'Clock values are counters, not physical timestamps. A smaller counter alone cannot prove one event caused another.', nodes: [node('A', String(a)), node('B', String(b))] },
        { title: safe ? 'A sends; B receives, increments, emits' : 'No message links the two events', detail: safe ? 'B adopts max(local, received) + 1. The message creates a happens-before relation from A to B.' : 'These events are concurrent in this model, even if their logical timestamps differ. A total-order tie-breaker does not create causality.', nodes: [node('A event', String(a)), node('B event', String(nextB))] },
        { title: 'One-way implication only', detail: 'If A happens before B, Lamport(A) < Lamport(B). The converse is false. Version vectors track causal history when concurrency detection is needed.', nodes: [node('Causal relation', safe ? 'A before B' : 'concurrent')] },
      ];
    }
    case 'commit': {
      const available = Math.max(0, a - b), majority = Math.floor(a / 2) + 1;
      return [
        { title: safe ? 'Replicate an agreed log entry' : 'Every participant has durably prepared', detail: safe ? 'The comparison assumes stable membership, eventual synchrony, a valid elected leader and no Byzantine failures. Consensus is not a multi-database commit protocol by itself.' : 'Prepared 2PC participants promise to follow the coordinator decision. They cannot independently decide commit just because they time out.', nodes: [node('Configured nodes', String(a))] },
        { title: b ? 'Nodes become unreachable' : 'All nodes respond', detail: safe ? 'A replacement leader and quorum can make progress under the stated assumptions; minority replicas cannot safely decide alone.' : b ? 'Assume the coordinator failed after prepare and its decision is unavailable. Surviving prepared participants remain in doubt until recovery.' : 'The coordinator records the commit decision and sends it to the participants.', nodes: [node('Reachable', String(available)), node('Majority threshold', String(majority))] },
        { title: 'Observe liveness, not permission to guess', detail: safe ? 'Agreement and durable logs constrain leader changes. A replicated coordinator can make 2PC more available, but participant failures and commit protocol obligations remain.' : 'Blocking protects atomicity here. Transaction outcomes require recovery information, not a majority vote among prepared participants.', nodes: [node('Progress', safe ? available >= majority ? 'quorum available' : 'blocked without quorum' : b ? 'in doubt' : 'commit', safe ? available >= majority : b === 0)] },
      ];
    }
    case 'batch': {
      const records = a * 1000, busiest = safe ? records / b : records * (0.6 + 0.4 / b);
      return [
        { title: 'Map emits keyed records', detail: 'One key represents 60% of the input. All records of that key normally route to one reducer.', nodes: [node('Input', records.toLocaleString()), node('Reducers', String(b))] },
        { title: safe ? 'Partial aggregates, then combine' : 'Shuffle by the original key', detail: safe ? 'This sum/count workload can aggregate salted partial results, then merge them. General joins and non-associative operations need different handling.' : 'A uniform hash distributes keys, not individual records within a key. The slowest reducer dominates completion.', nodes: [node('Largest first-stage task', `${Math.ceil(busiest)} records`)] },
        { title: 'Estimate the critical path', detail: safe ? 'The first stage is balanced under ideal uniform salting. An extra final aggregation stage, shuffle and serialization costs are not included in this task-size estimate.' : 'More reducers cannot remove the single hot-key lower bound. Inspect task-size distribution before increasing the worker count.', nodes: [node('At 1,000 records/s per reducer', `${(busiest / 1000).toFixed(2)} s`)] },
      ];
    }
    case 'stream': {
      const s = streamOutcome(a, b, safe);
      return [
        { title: 'Process arrival order, reason in event time', detail: `Arrival times are represented by event timestamps 2, 12, 4, 28, 8, then a replay of ID d at 28. Windows are ${a} seconds wide.`, nodes: [node('Watermark policy', `max observed time - ${b} s`)] },
        ...s.rows.map((r) => ({ title: `Event ${r.id} at event time ${r.time}`, detail: `Previous watermark: ${r.watermark} s. ${r.result}. A window is closed when its end is at or before this watermark.`, nodes: [node('Event ID', r.id), node('Outcome', r.result, r.result === 'counted' || r.result === 'duplicate suppressed')] })),
        { title: 'Count accepted records, not promises', detail: 'Late records go to a side output, not silent loss. Deduplication here retains IDs forever; production retention and transactional sink coordination are additional requirements.', nodes: [node('Counted', String(s.accepted)), node('Late side output', String(s.late)), node('Duplicates suppressed', String(s.duplicates))] },
      ];
    }
  }
}
