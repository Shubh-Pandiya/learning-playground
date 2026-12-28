import { test } from 'node:test';
import assert from 'node:assert/strict';
import { optionOrder } from './optionOrder.ts';

test('optionOrder returns a deterministic permutation', () => {
  for (const n of [0, 1, 2, 3, 4, 5, 7]) {
    for (let s = 0; s < 200; s++) {
      const seed = `q-${s}`;
      const order = optionOrder(seed, n);
      assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: n }, (_, i) => i), `not a permutation for ${seed}, n=${n}`);
      assert.deepEqual(optionOrder(seed, n), order, `not deterministic for ${seed}, n=${n}`);
    }
  }
});

test('the authored-first option is not left in first position (answer keys cannot be guessed)', () => {
  const seeds = 2000;
  for (const n of [2, 3, 4, 5]) {
    let first = 0;
    for (let s = 0; s < seeds; s++) if (optionOrder(`module:item-${s}`, n)[0] === 0) first++;
    const rate = first / seeds;
    const expected = 1 / n;
    assert.ok(Math.abs(rate - expected) < 0.1, `n=${n}: option 0 shown first ${(rate * 100).toFixed(1)}% of the time, expected ~${(expected * 100).toFixed(1)}%`);
  }
});

test('n=4: original index 0 lands in display position 0 between 15% and 35% of the time', () => {
  let first = 0;
  for (let s = 0; s < 2000; s++) if (optionOrder(`quiz:${s}`, 4)[0] === 0) first++;
  const rate = first / 2000;
  assert.ok(rate >= 0.15 && rate <= 0.35, `rate ${rate}`);
});
