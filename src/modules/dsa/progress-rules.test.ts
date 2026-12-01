import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBuild, applyCompleted, isSolved, type ProblemProgress } from './progress-rules.ts';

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
