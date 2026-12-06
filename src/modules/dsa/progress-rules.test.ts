import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild, applyCompleted, dueQueue, focusQueue, isSolved, type ProblemProgress } from './progress-rules.ts';

test('a successful new build never marks a fresh problem complete', () => {
  for (const mode of ['faded', 'scratch'] as const) {
    const built = applyBuild({ lastVisited: '2026-12-01T00:00:00Z' }, mode, true);
    assert.equal(built.built?.[mode], true);
    assert.equal(isSolved(built), false, `${mode} build must not self-mark`);
    // further successful builds keep it incomplete
    assert.equal(isSolved(applyBuild(applyBuild(built, 'scratch', true), 'faded', true)), false);
    // the learner's own mark completes it
    const marked = applyCompleted(built, true);
    assert.equal(isSolved(marked), true);
    assert.ok(marked.completedAt);
  }
});

test('pre-existing (saved, synced or imported) legacy completions still count, also after new builds', () => {
  const legacy: ProblemProgress[] = [{ built: { faded: true }, attempts: 3 }, { built: { scratch: true } }, { judged: { python: true } }];
  for (const p of legacy) {
    assert.equal(isSolved(p), true);
    const rebuilt = applyBuild(p, 'scratch', true);
    assert.equal(rebuilt.completed, true);
    assert.equal(isSolved(rebuilt), true);
  }
});

test('unmarking sticks through later builds', () => {
  const unmarked = applyCompleted({ built: { scratch: true } }, false);
  assert.equal(isSolved(unmarked), false);
  assert.equal(isSolved(applyBuild(unmarked, 'scratch', true)), false);
  assert.equal(applyBuild(unmarked, 'faded', true).completedAt, undefined);
});

test('session-plan review link opens the same problem it names (Two Sum, not Valid Anagram)', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const card = (due: string) => ({ reps: 1, interval: 1, ease: 2.5, due });
  const roadmap = ['contains-duplicate', 'valid-anagram', 'two-sum', 'group-anagrams'];
  // stored in a different insertion order than the roadmap, with equal due times
  const prog: Record<string, ProblemProgress> = {
    'two-sum': { card: card('2026-12-05T08:00:00Z') },
    'group-anagrams': { card: card('2026-12-07T08:00:00Z') },
    'valid-anagram': { card: card('2026-12-05T08:00:00Z') },
    'contains-duplicate': { card: card('2026-12-04T08:00:00Z') },
  };
  const q = dueQueue(roadmap, prog, now);
  assert.deepEqual(q, ['contains-duplicate', 'valid-anagram', 'two-sum'], 'most overdue first, ties in roadmap order, not-yet-due excluded');
  // same result regardless of how the record object happens to be ordered
  assert.deepEqual(dueQueue(roadmap, Object.fromEntries(Object.entries(prog).reverse()), now), q);
  // the plan item for Two Sum deep-links ?problem=two-sum; the Review page must start there
  assert.equal(focusQueue(q, 'two-sum')[0], 'two-sum');
  assert.deepEqual(focusQueue(q, 'two-sum'), ['two-sum', 'contains-duplicate', 'valid-anagram']);
  // unknown or no-longer-due focus leaves the queue as is
  assert.deepEqual(focusQueue(q, 'group-anagrams'), q);
  assert.deepEqual(focusQueue(q, null), q);
});
