import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cosine, distribution, fitStep, initialNet, predict, sample, servingCost, softmax, tokenize, train, XOR } from './math.ts';

test('stable softmax and truncation preserve normalization and original token positions', () => {
  const probabilities = softmax([1000, 1001, 1002]);
  assert.ok(Math.abs(probabilities.reduce((a, b) => a + b) - 1) < 1e-12);
  assert.deepEqual(distribution([0, 3, 1], 1, 1, 0.9), [0, 1, 0]);
  assert.equal(distribution([0, 3, 1], 1, 3, 0.5).filter(Boolean).length, 1);
  assert.equal(sample([0.2, 0.8], 0.4), 1);
  assert.throws(() => softmax([0], 0));
});
test('gradient descent reduces squared error', () => {
  const points = [{ x: -1, y: -0.8 }, { x: 0, y: 0.1 }, { x: 1, y: 1 }];
  let slope = 0, bias = 0;
  const first = fitStep(points, slope, bias, 0.1).loss;
  for (let i = 0; i < 100; i++) ({ slope, bias } = fitStep(points, slope, bias, 0.1));
  assert.ok(fitStep(points, slope, bias, 0.1).loss < first / 100);
});
test('actual backpropagation learns nonlinear XOR without mutating the old network', () => {
  const start = initialNet(), copy = JSON.stringify(start), result = train(start, 0.3, 3000);
  assert.ok(result.loss < 0.03);
  for (const p of XOR) assert.equal(Number(predict(result.net, p.x, p.y).p > 0.5), p.label);
  assert.equal(JSON.stringify(start), copy);
});
test('BPE applies learned merges and keeps known token ids stable', () => {
  assert.ok(tokenize('learning', 15).tokens.length < tokenize('learning', 0).tokens.length);
  assert.deepEqual(tokenize('low low', 12).tokens.filter((t) => t.id >= 0).slice(0, 1), tokenize('low', 12).tokens.slice(0, 1));
  assert.ok(tokenize('☃', 10).tokens.some((t) => t.id === -1));
});
test('similarity and serving estimates use explicit units', () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([0, 0], [1, 0]), 0);
  const cost = servingCost(1000, 100, 1000, 1, 2, 1000, 50, 0.5);
  assert.equal(cost.daily, 0.75);
  assert.equal(cost.total, 3);
  assert.equal(servingCost(1000, 100, 1000, 1, 2, 1000, 50, 0.5, 0).daily, 0.7);
  assert.equal(servingCost(1000, 100, 1000, 1, 2, 1000, 50, 0.5, 1).daily, servingCost(1000, 100, 1000, 1, 2, 1000, 50, 0).daily);
});
