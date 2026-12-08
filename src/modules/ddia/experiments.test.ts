import { test } from 'node:test';
import assert from 'node:assert/strict';
import { experiment, LABS, quorumOutcome, streamOutcome, tailProbability, transactionOutcome } from './experiments.ts';
import type { LabKind } from './types.ts';

test('fan-out amplifies independent tail probability but not perfectly correlated calls', () => {
  assert.ok(Math.abs(tailProbability(100, 1) - 63.39676587) < 0.00001);
  const independent = experiment('latency', { size: 100, delay: 1, safe: false });
  const correlated = experiment('latency', { size: 100, delay: 1, safe: true });
  assert.equal(independent[1].nodes[0].value, '63.40%');
  assert.equal(correlated[1].nodes[0].value, '1.00%');
});
test('home quorum overlap is forced only above N, and sloppy sets can be disjoint', () => {
  for (let w = 1; w <= 3; w++) for (let r = 1; r <= 3; r++) {
    const q = quorumOutcome(w, r, true);
    assert.equal(q.overlaps, w + r > 3);
  }
  const sloppy = quorumOutcome(2, 2, false);
  assert.equal(sloppy.inequality, true);
  assert.equal(sloppy.overlaps, false);
});
test('snapshot write skew violates the predicate; serialized checks preserve it', () => {
  assert.deepEqual(transactionOutcome(2, 2, false), { committed: 2, remaining: 0, rejected: 0 });
  assert.deepEqual(transactionOutcome(2, 2, true), { committed: 1, remaining: 1, rejected: 1 });
  assert.equal(transactionOutcome(4, 2, false).remaining, 2);
});
test('storage enforcement rejects a stale fencing token only after ownership changes', () => {
  assert.equal(experiment('fencing', { size: 12, delay: 5, safe: true })[2].nodes[0].value, 'rejected');
  assert.equal(experiment('fencing', { size: 12, delay: 5, safe: false })[2].nodes[0].value, 'accepted');
  assert.equal(experiment('fencing', { size: 2, delay: 5, safe: true })[2].nodes[0].value, 'accepted');
  assert.equal(experiment('fencing', { size: 5, delay: 5, safe: true })[2].nodes[0].value, 'rejected');
});
test('different logical counters do not imply a causal relation without a message', () => {
  const unrelated = experiment('ordering', { size: 9, delay: 2, safe: false });
  const message = experiment('ordering', { size: 9, delay: 2, safe: true });
  assert.equal(unrelated[2].nodes[0].value, 'concurrent');
  assert.equal(message[1].nodes[1].value, '10');
  assert.equal(message[2].nodes[0].value, 'A before B');
});
test('prepared 2PC blocks on coordinator loss while consensus needs a majority', () => {
  const result = (nodes: number, failed: number, consensus: boolean) => experiment('commit', { size: nodes, delay: failed, safe: consensus })[2].nodes[0].value;
  assert.equal(result(3, 1, false), 'in doubt');
  assert.equal(result(3, 1, true), 'quorum available');
  assert.equal(result(3, 2, true), 'blocked without quorum');
});
test('watermarks route late records explicitly and deduplication prevents replay inflation', () => {
  const plain = streamOutcome(10, 5, false), dedup = streamOutcome(10, 5, true);
  assert.equal(dedup.late, 1);
  assert.equal(dedup.duplicates, 1);
  assert.equal(plain.accepted - dedup.accepted, 1);
  assert.equal(streamOutcome(10, 20, true).late, 0);
  assert.equal(streamOutcome(10, 0, true).late, 2);
});
test('every configured experiment runs at endpoints with coherent visible frames', () => {
  for (const kind of Object.keys(LABS) as LabKind[]) {
    const cfg = LABS[kind];
    for (const safe of [true, false]) for (const end of ['min', 'max'] as const) {
      const frames = experiment(kind, { size: cfg.first[end], delay: cfg.second[end], safe });
      assert.ok(frames.length >= 3, kind);
      assert.ok(frames.every((f) => f.title && f.detail && f.nodes.length), kind);
      assert.ok(frames.every((f) => f.nodes.every((n) => !/NaN|Infinity/.test(n.value))), kind);
    }
  }
});
