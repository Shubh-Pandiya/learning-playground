import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cueMisses, explainPoints, makeCueRound } from './cueRound.ts';

test('explain points take the first sentence of each why, without repeats', () => {
  const pts = explainPoints([
    { why: 'Grain first. Then pick facts.' },
    { why: 'Grain first. Different tail.' },
    { why: 'SCD2 keeps history (a new row per change). It costs storage.' },
  ]);
  assert.deepEqual(pts, ['Grain first.', 'SCD2 keeps history (a new row per change).']);
  assert.equal(explainPoints(Array.from({ length: 9 }, (_, i) => ({ why: `Point ${i}.` }))).length, 4);
});

test('cue round: one per topic, 4 options, single right answer, reproducible', () => {
  const topics = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, signals: [`cue ${i}`, i < 2 ? 'shared cue' : `alt ${i}`] }));
  const a = makeCueRound(topics, 5), b = makeCueRound(topics, 5);
  assert.deepEqual(a, b);
  assert.equal(a.length, 10);
  assert.equal(new Set(a.map((c) => c.topicId)).size, 10);
  for (const c of a) {
    assert.equal(c.optionIds.length, 4);
    assert.ok(c.optionIds.includes(c.topicId));
    const owners = c.optionIds.filter((id) => topics.find((t) => t.id === id)!.signals.includes(c.signal));
    assert.deepEqual(owners, [c.topicId], 'only the right topic lists this cue');
  }
  assert.notDeepEqual(makeCueRound(topics, 1), makeCueRound(topics, 2));
  assert.equal(makeCueRound([{ id: 'x', signals: [] }, ...topics.slice(0, 3)], 3).length, 3);
});

test('misses name the confusion and count timeouts', () => {
  assert.deepEqual(cueMisses([
    { topicId: 'a', pickedId: 'a', ms: 1 },
    { topicId: 'a', pickedId: 'b', ms: 1 },
    { topicId: 'a', pickedId: 'b', ms: 1 },
    { topicId: 'c', pickedId: null, ms: 30000 },
  ]), [{ topicId: 'a', pickedId: 'b', count: 2 }, { topicId: 'c', pickedId: null, count: 1 }]);
});

test('every course that uses cue rounds gives each unit a cue no other unit shares', async () => {
  const { PATTERNS } = await import('../../modules/de-system-design/data/patterns/index.ts');
  for (const p of PATTERNS) assert.ok(p.signals.length, `${p.id} has no signals`);
  for (const c of makeCueRound(PATTERNS, 7, PATTERNS.length)) {
    assert.equal(c.optionIds.length, 4);
    assert.equal(c.optionIds.filter((id) => PATTERNS.find((p) => p.id === id)!.signals.includes(c.signal)).length, 1, c.signal);
  }
  assert.ok(explainPoints(PATTERNS[0].quiz).length >= 2);
});
