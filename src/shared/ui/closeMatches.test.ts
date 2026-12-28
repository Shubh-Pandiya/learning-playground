import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closeMatches, type MatchCandidate } from './closeMatches.ts';

const cat: MatchCandidate[] = [
  { id: 'two-sum', title: 'Two Sum', to: '/dsa/problem/two-sum' },
  { id: 'three-sum', title: '3Sum', to: '/dsa/problem/three-sum' },
  { id: 'sliding-window', title: 'Sliding Window', to: '/dsa/patterns/sliding-window' },
  { id: 'consumer-groups', title: 'Consumer groups and rebalancing', to: '/kafka/l/consumer-groups/learn' },
  { id: 'two-pointers', title: 'Two Pointers', to: '/dsa/patterns/two-pointers' },
];

test('prefix match is case-insensitive and ranked first', () => {
  const r = closeMatches('TWO', cat);
  assert.deepEqual(r.map((c) => c.id), ['two-sum', 'two-pointers']);
});

test('substring of id or title matches', () => {
  assert.deepEqual(closeMatches('window', cat).map((c) => c.id), ['sliding-window']);
  assert.deepEqual(closeMatches('rebalanc', cat).map((c) => c.id), ['consumer-groups']);
});

test('word matches from a hyphenated bad id still find candidates', () => {
  const r = closeMatches('consumer-lag', cat);
  assert.equal(r[0]?.id, 'consumer-groups');
});

test('nonsense and empty queries return nothing', () => {
  assert.deepEqual(closeMatches('x', cat), []);
  assert.deepEqual(closeMatches('', cat), []);
  assert.deepEqual(closeMatches('zzzz', cat), []);
});

test('caps results and de-duplicates by link', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ id: `lesson-${i}`, title: `Lesson ${i}`, to: `/l/${i % 7}` }));
  const r = closeMatches('lesson', many);
  assert.equal(r.length, 5);
  assert.equal(new Set(r.map((c) => c.to)).size, 5);
  assert.equal(closeMatches('lesson', many, 2).length, 2);
});

test('handles percent-encoded ids', () => {
  assert.equal(closeMatches('two%20sum', cat)[0]?.id, 'two-sum');
});
