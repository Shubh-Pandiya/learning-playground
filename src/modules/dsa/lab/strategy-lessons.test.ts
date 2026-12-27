import assert from 'node:assert/strict';
import test from 'node:test';
import { LabInputError } from './model.ts';
import { strategyLessons, strategyStructures } from './strategy-lessons.ts';

function run(id: string, input: string, operation = '') {
  const lesson = [...strategyLessons, ...strategyStructures].find((item) => item.id === id);
  assert.ok(lesson);
  return lesson.run(input, operation);
}

test('recursion keeps the pending calls until the base case returns', () => {
  const frames = run('recursion', '3');
  const stack = frames[3].diagrams[0];
  assert.equal(stack.kind, 'stack');
  assert.deepEqual(stack.items, ['3!', '2!', '1!', '0!']);
  assert.match(frames.at(-1)?.note ?? '', /Return 6 for 3!/);
});

test('backtracking restores the path before trying the skip branch', () => {
  const final = run('backtracking', '1, 2').at(-1)?.diagrams.find((diagram) => diagram.kind === 'chips');
  assert.deepEqual(final?.items, ['[1, 2]', '[1]', '[2]', '[]']);
  assert.throws(() => run('backtracking', '3, 3'), LabInputError);
});

test('DP handles a one-row board and a rectangular board', () => {
  assert.match(run('dp-2d', '1, 5').at(-1)?.note ?? '', /has 1 paths/);
  const final = run('dp-2d', '3, 4').at(-1)?.diagrams[0];
  assert.equal(final?.kind, 'grid');
  assert.deepEqual(final.cells, [['1', '1', '1', '1'], ['1', '2', '3', '4'], ['1', '3', '6', '10']]);
});

test('greedy scan cannot use a long jump on the far side of a gap', () => {
  assert.match(run('greedy', '1, 0, 9, 0').at(-1)?.note ?? '', /There is a gap/);
  assert.match(run('greedy', '2, 0, 1, 0').at(-1)?.note ?? '', /inside the reachable range/);
});

test('interval merging handles shared endpoints and preserves earlier snapshots', () => {
  const frames = run('intervals', '3,6; 1,3; 2,3; 8,8');
  const first = frames[0].diagrams[0];
  const final = frames.at(-1)?.diagrams[1];
  assert.equal(first.kind, 'intervals');
  assert.equal(first.items[0].start, 3);
  assert.equal(final?.kind, 'intervals');
  assert.deepEqual(final.items.map(({ start, end }) => [start, end]), [[1, 6], [8, 8]]);
  assert.throws(() => run('intervals', '5,4'), LabInputError);
});

test('bit operations and exponentiation keep high-bit and zero boundaries', () => {
  for (const [op, expected] of [['XOR', 127], ['AND', 128], ['OR', 255]] as const) {
    const final = run('bits', '128, 255', op).at(-1)?.diagrams[0];
    assert.equal(final?.kind, 'bits');
    assert.equal(final.rows[2].value, expected);
  }
  assert.match(run('power', '-3; 5').at(-1)?.note ?? '', /Return -243/);
  assert.match(run('power', '0; 0').at(-1)?.note ?? '', /Return 1/);
});

test('cache reads refresh recency and misses do not evict entries', () => {
  const final = run('lru', '2; put A=0, put B=2, get A, get X, put C=3').at(-1)?.diagrams[0];
  assert.equal(final?.kind, 'map');
  assert.deepEqual(final.entries, [['A', '0'], ['C', '3']]);
  assert.throws(() => run('lru', '2; get A=3'), LabInputError);
});

test('binary tree traversals use shape, not sorted values, and reject orphans', () => {
  const input = '4, 7, 2, 2, -, 9, 1';
  assert.match(run('binary-tree', input, 'Level order (BFS)').at(-1)?.note ?? '', /4, 7, 2, 2, 9, 1/);
  assert.match(run('binary-tree', input, 'In-order (DFS)').at(-1)?.note ?? '', /2, 7, 4, 9, 2, 1/);
  assert.throws(() => run('binary-tree', '4, -, 2, 9', 'Level order (BFS)'), /has no parent/);
});
