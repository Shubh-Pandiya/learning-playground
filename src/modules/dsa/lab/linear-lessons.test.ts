import assert from 'node:assert/strict';
import test from 'node:test';

import type { Viz } from '../engine/types.ts';
import { linearPractice, linearStructures } from './linear-lessons.ts';
import { LabInputError } from './model.ts';
import type { LabStep } from './model.ts';

function run(id: string, operation: string, input: string) {
  const lesson = linearStructures.find((candidate) => candidate.id === id);
  assert.ok(lesson, `Missing lesson ${id}`);
  return lesson.run(input, operation);
}

function diagram<K extends Viz['kind']>(frame: LabStep | undefined, kind: K, name?: string): Extract<Viz, { kind: K }> {
  const match = frame?.diagrams.find((viz): viz is Extract<Viz, { kind: K }> => viz.kind === kind && (!name || viz.name === name));
  assert.ok(match, `Missing ${name ?? kind} diagram`);
  return match;
}

test('all new lessons, operation methods, and edge presets run', () => {
  assert.deepEqual(Object.keys(linearPractice).sort(), linearStructures.map(({ id }) => id).sort());
  for (const lesson of linearStructures) {
    const { cases, methods } = linearPractice[lesson.id];
    assert.deepEqual(methods.map(({ operation }) => operation).sort(), [...lesson.operations!].sort());
    for (const preset of [{ input: lesson.example, operation: '' }, ...methods, ...cases]) {
      assert.ok(!preset.operation || lesson.operations?.includes(preset.operation));
      const frames = lesson.run(preset.input ?? lesson.example, preset.operation ?? '');
      assert.ok(frames.length > 1, `${lesson.id}: ${preset.operation}`);
      assert.ok(frames.every(({ note, diagrams }) => note.length && diagrams.length));
    }
  }
});

test('dynamic array copies one slot at a time on growth and does not shrink when removing', () => {
  const grows = run('dynamic-array', 'Append', '2; 4,-2; 7');
  const before = diagram(grows[0], 'array', 'Backing buffer');
  assert.deepEqual(before.values, ['4', '-2']);
  assert.deepEqual(diagram(grows[1], 'array', 'New backing buffer').values, ['—', '—', '—', '—']);
  assert.deepEqual(diagram(grows[2], 'array', 'New backing buffer').values, ['4', '—', '—', '—']);
  assert.deepEqual(diagram(grows.at(-1), 'array', 'Backing buffer').values, ['4', '-2', '7', '—']);
  assert.deepEqual(diagram(grows.at(-1), 'grid', 'Header').cells, [['Length', '3'], ['Capacity', '4']]);

  const removal = run('dynamic-array', 'Remove', '4; 4,-2,7; 0');
  assert.deepEqual(diagram(removal[1], 'array').values, ['—', '-2', '7', '—']);
  assert.deepEqual(diagram(removal.at(-1), 'array').values, ['-2', '7', '—', '—']);
  assert.deepEqual(diagram(removal.at(-1), 'grid').cells, [['Length', '2'], ['Capacity', '4']]);
  const updated = run('dynamic-array', 'Update', '4; 4,-2; 1,9');
  assert.deepEqual(diagram(updated.at(-1), 'array').values, ['4', '9', '—', '—']);
  assert.equal(run('dynamic-array', 'Append', '2; 4; 5').length, 2);
  assert.match(run('dynamic-array', 'Read', '4; 4; 3').at(-1)!.note, /out of bounds/);
});

test('doubly linked deletion repairs both directions and reverse traversal follows prev', () => {
  const frames = run('doubly-linked-list', 'Delete', '2,5,5,7; 5');
  const before = diagram(frames[0], 'list');
  const after = diagram(frames.at(-1), 'list');
  assert.equal(before.nodes[0].next, '1');
  assert.equal(before.nodes[2].random, '1');
  assert.deepEqual(after.nodes.map(({ id, next, random }) => [id, next, random]),
    [['0', '2', null], ['2', '3', '0'], ['3', null, '2']]);
  const walk = run('doubly-linked-list', 'Traverse backward', '2,5,7');
  assert.deepEqual(walk.slice(1, -1).map((frame) => diagram(frame, 'list').pointers.current), ['2', '1', '0']);
  const append = diagram(run('doubly-linked-list', 'Append', '2; 5').at(-1), 'list');
  assert.equal(append.nodes[1].random, '0');
  assert.equal(append.pointers.tail, 'new');
});

test('circular search stops after wrapping, and removal preserves the remaining ring', () => {
  const miss = run('circular-linked-list', 'Search', '1,2,3; 4');
  assert.deepEqual(miss.slice(1).map((frame) => diagram(frame, 'list').pointers.current), ['0', '1', '2', '0']);
  assert.match(miss.at(-1)!.note, /after a full cycle/);
  for (const value of [1, 2, 3]) {
    const result = diagram(run('circular-linked-list', 'Delete', `1,2,3; ${value}`).at(-1), 'list');
    assert.equal(result.nodes.at(-1)!.next, result.pointers.head);
    assert.deepEqual(result.nodes.map(({ label }) => Number(label)), [1, 2, 3].filter((entry) => entry !== value));
  }
  const one = diagram(run('circular-linked-list', 'Append', '; 7').at(-1), 'list');
  assert.equal(one.pointers.head, one.pointers.tail);
  assert.equal(one.nodes[0].next, one.nodes[0].id);
  const none = diagram(run('circular-linked-list', 'Delete', '7; 7').at(-1), 'list');
  assert.deepEqual(none.nodes, []);
  assert.equal(none.pointers.head, null);
  assert.equal(none.pointers.tail, null);
});

test('circular queue uses physical modulo indexes and distinguishes identical full and empty pointers', () => {
  const enqueued = run('circular-queue', 'Enqueue', '4,2; 10,20; 30');
  assert.deepEqual(diagram(enqueued[0], 'array', 'Physical slots').values, ['—', '—', '10', '20']);
  assert.deepEqual(diagram(enqueued.at(-1), 'array', 'Physical slots').values, ['30', '—', '10', '20']);
  assert.deepEqual(diagram(enqueued.at(-1), 'array', 'Logical FIFO order').values, ['10', '20', '30']);
  const dequeued = run('circular-queue', 'Dequeue', '4,3; 10,20').at(-1);
  assert.deepEqual(diagram(dequeued, 'array', 'Physical slots').pointers, { front: 0, write: 1 });
  assert.deepEqual(diagram(dequeued, 'array', 'Logical FIFO order').values, ['20']);
  const full = run('circular-queue', 'Enqueue', '3,1; 10,20,30; 40');
  const empty = run('circular-queue', 'Dequeue', '3,1;');
  assert.deepEqual(diagram(full.at(-1), 'array').pointers, diagram(empty.at(-1), 'array').pointers);
  assert.deepEqual(diagram(full.at(-1), 'array', 'Logical FIFO order').values, ['10', '20', '30']);
  assert.match(full.at(-1)!.note, /full/);
  assert.match(empty.at(-1)!.note, /empty/);
  assert.match(run('circular-queue', 'Is full', '1,0; 2').at(-1)!.note, /true/);
  assert.throws(() => run('circular-queue', 'Peek', '4,4; 7'), LabInputError);
});

test('linked queue adds at the tail and dequeues without changing surviving links', () => {
  const appended = diagram(run('queue', 'Enqueue', '4,7; 9').at(-1), 'list');
  assert.deepEqual(appended.nodes.map(({ next }) => next), ['1', 'new', null]);
  const removed = diagram(run('queue', 'Dequeue', '4,7,9').at(-1), 'list');
  assert.deepEqual(removed.nodes.map(({ id, next }) => [id, next]), [['1', '2'], ['2', null]]);
  assert.deepEqual(diagram(run('queue', 'Dequeue', '4').at(-1), 'list').pointers, { head: null, tail: null });
});
