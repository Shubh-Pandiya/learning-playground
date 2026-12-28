import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCEPTS } from './index.ts';
import { VIZ_SHOWS_PREDICTIONS } from './vizPredict.ts';

test('every SQL concept with authored predictions renders a predict quiz', () => {
  const withPredictions = CONCEPTS.filter((c) => (c.worked.predictions?.length ?? 0) > 0);
  assert.ok(withPredictions.length > 0);
  const hidden = withPredictions.filter((c) => !VIZ_SHOWS_PREDICTIONS[c.viz]).map((c) => `${c.id} (viz ${c.viz})`);
  assert.deepEqual(hidden, []);
});

test('choice predictions have a valid answer index', () => {
  for (const c of CONCEPTS)
    for (const p of c.worked.predictions ?? [])
      if (p.kind === 'choice') assert.ok(p.options && p.answer !== undefined && p.answer >= 0 && p.answer < p.options.length, `${c.id}: ${p.question}`);
});
