import assert from 'node:assert/strict';
import test from 'node:test';

import type { Viz } from '../engine/types.ts';
import { LabInputError } from './model.ts';
import type { LabStep } from './model.ts';
import { sequenceAlgorithms, sequencePractice, sequenceStructures } from './sequence-lessons.ts';

const lessons = [...sequenceStructures, ...sequenceAlgorithms];

function run(id: string, input: string, operation = '') {
  const lesson = lessons.find((candidate) => candidate.id === id);
  assert.ok(lesson, `Missing lesson ${id}`);
  return lesson.run(input, operation);
}

function diagram<K extends Viz['kind']>(frame: LabStep | undefined, kind: K, name?: string): Extract<Viz, { kind: K }> {
  const match = frame?.diagrams.find((value): value is Extract<Viz, { kind: K }> =>
    value.kind === kind && (name === undefined || value.name === name));
  assert.ok(match, `Missing ${name ?? kind} diagram`);
  return match;
}

test('all lesson examples can be run with every listed operation', () => {
  for (const lesson of lessons) {
    for (const op of lesson.operations ?? ['']) {
      const frames = lesson.run(lesson.example, op);
      assert.ok(frames.length > 1, `${lesson.id} ${op}`);
      assert.ok(frames.every(({ note, diagrams }) => note.length && diagrams.length));
    }
  }
});

test('every structure method and edge preset can run', () => {
  assert.deepEqual(Object.keys(sequencePractice).sort(), sequenceStructures.map(({ id }) => id).sort());
  for (const lesson of sequenceStructures) {
    const { cases, methods } = sequencePractice[lesson.id];
    assert.deepEqual(methods.map(({ operation }) => operation).sort(), [...lesson.operations!].sort());
    for (const { input, operation } of [...methods, ...cases]) {
      assert.ok(operation && lesson.operations?.includes(operation));
      const frames = lesson.run(input ?? lesson.example, operation);
      assert.ok(frames.length > 1, `${lesson.id}: ${operation}`);
      assert.ok(frames.every(({ note, diagrams }) => note.length && diagrams.length));
    }
  }
});

test('array shifts keep earlier frames unchanged, and string reversal preserves astral code points', () => {
  const inserted = run('arrays', '2,-1,5; 1,-9', 'Insert');
  assert.deepEqual(diagram(inserted[0], 'array').values, ['2', '-1', '5']);
  assert.deepEqual(diagram(inserted[2], 'array').values, ['2', '-1', '—', '5']);
  assert.deepEqual(diagram(inserted.at(-1), 'array').values, ['2', '-9', '-1', '5']);
  assert.deepEqual(diagram(run('arrays', '4; 0,0', 'Delete').at(-1), 'array').values, []);
  const reversed = run('strings', 'å😊B').at(-1);
  assert.deepEqual(diagram(reversed, 'array', 'Original').values, ['å', '😊', 'B']);
  assert.deepEqual(diagram(reversed, 'array', 'Reversed').values, ['B', '😊', 'å']);
});

test('array scans visit indices in order and string edits address code points, not code units', () => {
  const updated = run('arrays', '2,-1,5; 1,9', 'Update');
  assert.deepEqual(diagram(updated[0], 'array').values, ['2', '-1', '5']);
  assert.deepEqual(diagram(updated.at(-1), 'array').values, ['2', '9', '5']);
  assert.match(run('arrays', '2,-1,-1; -1', 'Search').at(-1)!.note, /index 1/);
  const traverse = run('arrays', '2,-1,5', 'Traverse');
  assert.deepEqual(traverse.slice(1, -1).map((frame) => diagram(frame, 'array').pointers.index), [0, 1, 2]);
  const replaced = run('strings', 'å😊B|1,🎈', 'Replace').at(-1);
  assert.deepEqual(diagram(replaced, 'array', 'Original').values, ['å', '😊', 'B']);
  assert.deepEqual(diagram(replaced, 'array', 'Rebuilt').values, ['å', '🎈', 'B']);
  assert.match(run('strings', 'å😊B|1', 'Read').at(-1)!.note, /😊.*index 1/);
  assert.match(run('strings', 'å😊B|3', 'Read').at(-1)!.note, /out of bounds/);
  assert.match(run('strings', 'A|B||', 'Search').at(-1)!.note, /"\|".*index 1/);
});

test('colliding keys share a bucket without replacing each other', () => {
  const input = '-3:7,1:10,5:50; 1:99';
  const updated = run('hash-map', input, 'Add');
  assert.ok(updated.some(({ note }) => /Collision: -3 shares this bucket but is not 1/.test(note)));
  assert.deepEqual(diagram(updated.at(-1), 'grid').cells[1], ['-3:7', '1:99', '5:50']);
  assert.match(run('hash-map', input, 'Search').at(-1)!.note, /value is 10/);
  const deleted = run('hash-map', input, 'Delete');
  assert.deepEqual(diagram(deleted.at(-1), 'map').entries, [['-3', '7'], ['5', '50']]);
  const duplicate = run('hash-set', '-3,1,5; 1', 'Add');
  assert.deepEqual(diagram(duplicate.at(-1), 'set').items, ['-3', '1', '5']);
  assert.match(run('hash-set', '-3,1,5; 9', 'Search').at(-1)!.note, /9 is not present/);
});

test('map updates to absent keys and removal/peek on empty end structures do not mutate', () => {
  assert.deepEqual(diagram(run('hash-map', '1:10; 5:11', 'Update').at(-1), 'map').entries, [['1', '10']]);
  assert.deepEqual(diagram(run('hash-set', '; 5', 'Delete').at(-1), 'set').items, []);
  assert.equal(diagram(run('queue-deque', '4,9,7', 'Peek back').at(-1), 'stack').tones[2], 'active');
  for (const [id, operation] of [['stack', 'Pop'], ['stack', 'Peek'], ['queue-deque', 'Dequeue'], ['queue-deque', 'Peek back']]) {
    const frames = run(id, '', operation);
    assert.match(frames.at(-1)!.note, /empty/);
    assert.deepEqual(diagram(frames.at(-1), 'stack').items, []);
  }
});

test('linked-list deletion bypasses only the first match and can remove the head', () => {
  const trace = run('linked-list', '3,7,7,9; 7', 'Delete');
  assert.equal(diagram(trace[0], 'list').nodes[0].next, '1');
  const after = diagram(trace.at(-1), 'list');
  assert.equal(after.pointers.head, '0');
  assert.equal(after.nodes[0].next, '2');
  assert.deepEqual(after.nodes.map(({ label }) => label), ['3', '7', '9']);
  assert.equal(diagram(run('linked-list', '3; 3', 'Delete').at(-1), 'list').pointers.head, null);
});

test('stack, queue and deque remove the appropriate end, while a heap extracts the minimum', () => {
  const input = '5,-2,7; 0';
  assert.deepEqual(diagram(run('stack', input, 'Pop').at(-1), 'stack').items, ['5', '-2']);
  assert.deepEqual(diagram(run('queue-deque', input, 'Dequeue').at(-1), 'stack').items, ['-2', '7']);
  assert.deepEqual(diagram(run('queue-deque', input, 'Push front').at(-1), 'stack').items, ['0', '5', '-2', '7']);
  const frames = run('heap', '6,4,3,-1,4,-2,2');
  assert.match(frames.at(-1)!.note, /Extracted -2/);
  const final = diagram(frames.at(-1), 'heap').values.map(Number);
  assert.equal(final[0], -1);
  assert.deepEqual([...final].sort((a, b) => a - b), [-1, 2, 3, 4, 4, 6]);
  assert.ok(final.every((value, i) => i === 0 || value >= final[Math.floor((i - 1) / 2)]));
});

test('bottom-up heapify preserves the input multiset and heap insert and peek leave the proper root', () => {
  const input = '6,4,3,-1,4,-2,2';
  const heapified = run('heap', input, 'Heapify');
  assert.deepEqual(diagram(heapified[0], 'heap').values, input.split(','));
  assert.match(heapified[1].note, /Sift down index 2/);
  const heap = diagram(heapified.at(-1), 'heap').values.map(Number);
  assert.ok(heap.every((value, i) => !i || value >= heap[Math.floor((i - 1) / 2)]));
  assert.deepEqual([...heap].sort((a, b) => a - b), [-2, -1, 2, 3, 4, 4, 6]);
  assert.equal(diagram(run('heap', `${input}; -3`, 'Insert').at(-1), 'heap').values[0], '-3');
  assert.deepEqual(diagram(run('heap', input, 'Peek').at(-1), 'heap').values.map(Number), heap);
  assert.deepEqual(diagram(run('heap', '-2', 'Extract min').at(-1), 'heap').values, []);
});

test('range structures apply negative updates and agree with an inclusive reference sum', () => {
  const original = [2, -1, 4, 3, 5];
  const updated = [...original];
  updated[0] = -8;
  for (const [left, right] of [[0, 0], [0, 4], [1, 3], [3, 4]]) {
    const expected = String(updated.slice(left, right + 1).reduce((a, b) => a + b, 0));
    const input = `${original}; 0,-8; ${left},${right}`;
    const segment = run('segment-tree', input).at(-1);
    assert.equal(diagram(segment, 'tree').nodes.find(({ id }) => id === '0-4')?.label, '3');
    assert.deepEqual(diagram(segment, 'array', 'Sum so far').values, [expected]);
    assert.deepEqual(diagram(run('fenwick-tree', input).at(-1), 'array', 'Sum').values, [expected]);
    assert.deepEqual(diagram(run('prefix-sum', `${updated}; ${left},${right}`).at(-1), 'array', 'Range sum').values, [expected]);
  }
});

test('transpose builds a distinct output with reversed dimensions', () => {
  const frames = run('matrix', '3,7,-1; 2,4,9');
  assert.deepEqual(diagram(frames[0], 'grid', 'Transpose').cells, [['—', '—'], ['—', '—'], ['—', '—']]);
  assert.deepEqual(diagram(frames.at(-1), 'grid', 'Transpose').cells, [['3', '2'], ['7', '4'], ['-1', '9']]);
});

test('matrix updates one cell and visits a rectangular matrix in row-major order', () => {
  const update = run('matrix', '3,7; 2,4|1,0,-3', 'Update');
  assert.deepEqual(diagram(update[0], 'grid').cells, [['3', '7'], ['2', '4']]);
  assert.deepEqual(diagram(update.at(-1), 'grid').cells, [['3', '7'], ['-3', '4']]);
  const traverse = run('matrix', '3,7; 2,4', 'Traverse');
  assert.deepEqual(traverse.slice(1, -1).map((frame) => Object.keys(diagram(frame, 'grid').tones)[0]), ['0,0', '0,1', '1,0', '1,1']);
  assert.throws(() => run('matrix', '3,7|1,0', 'Read'), LabInputError);
});

test('all sorting modes preserve duplicates and negatives', () => {
  for (const op of ['Insertion sort', 'Merge sort', 'Quicksort']) {
    const frames = run('sorting', '3,-2,3,0,-7,1', op);
    assert.deepEqual(diagram(frames.at(-1), 'array', 'Sorted').values, ['-7', '-2', '0', '1', '3', '3']);
    assert.deepEqual(diagram(run('sorting', '4,4,4,4', op).at(-1), 'array').values, ['4', '4', '4', '4']);
  }
});

test('binary search narrows, and two pointers never pair a position with itself', () => {
  const frames = run('binary-search', '1,2,2,4,9; 9');
  assert.deepEqual(diagram(frames.at(-1), 'array').pointers, { lo: 4, mid: 4, hi: 4 });
  assert.equal(frames.find(({ prediction }) => prediction)?.prediction?.answer, 0);
  assert.match(run('binary-search', '1,2,2,4,9; -1').at(-1)!.note, /not present/);
  assert.match(run('two-pointers', '-3,2,2,3; 4').at(-1)!.note, /indexes 1 and 2/);
  assert.match(run('two-pointers', '2; 4').at(-1)!.note, /No pair/);
});

test('window sum handles negative ties, monotonic stack uses strict greater, and fast/slow finds the second middle', () => {
  const window = run('sliding-window', '-7,-4,-5,-4,-7; 2').at(-1);
  assert.deepEqual(diagram(window, 'array', 'Values').window, [1, 2]);
  assert.deepEqual(diagram(window, 'array', 'Best sum').values, ['-9']);
  const greater = run('monotonic-stack', '2,2,3,1').at(-1);
  assert.deepEqual(diagram(greater, 'array', 'Next greater value').values, ['3', '3', '—', '—']);
  const middle = run('fast-slow', '8,3,2,4').at(-1);
  assert.deepEqual(diagram(middle, 'list').pointers, { slow: '2', fast: null });
});

test('invalid or oversized inputs produce actionable LabInputErrors', () => {
  assert.throws(() => run('arrays', '1,2; 2,0', 'Delete'), LabInputError);
  assert.throws(() => run('hash-map', '4,5:3; 2', 'Add'), LabInputError);
  assert.throws(() => run('matrix', '1; 2,3'), LabInputError);
  assert.throws(() => run('binary-search', '1,3,2; 2'), LabInputError);
  assert.throws(() => run('sliding-window', '3,4; 0'), LabInputError);
  assert.throws(() => run('fenwick-tree', '3,4; 2,2; 0,1'), LabInputError);
  assert.throws(() => run('prefix-sum', '3,4; 1,0'), LabInputError);
  assert.throws(() => run('sorting', '1,2,3,4,5,6,7,8,9'), LabInputError);
  assert.throws(() => run('sorting', '1,2', 'Bogosort'), LabInputError);
});
