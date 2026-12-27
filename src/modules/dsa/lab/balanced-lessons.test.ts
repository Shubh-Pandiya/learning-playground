import assert from 'node:assert/strict';
import test from 'node:test';
import type { TreeViz } from '../engine/types';
import type { LabStep } from './model';
import { balancedPractice, balancedStructures } from './balanced-lessons.ts';
import { LabInputError } from './model.ts';

function run(id: string, input: string, operation: string) {
  const lesson = balancedStructures.find((candidate) => candidate.id === id);
  assert.ok(lesson, `Missing ${id} lesson`);
  return lesson.run(input, operation);
}

function tree(frame: LabStep | undefined): TreeViz {
  const diagram = frame?.diagrams[0];
  assert.ok(diagram?.kind === 'tree');
  return diagram;
}

function checkTree(diagram: TreeViz, onVisit: (id: string, left: string | null, right: string | null, l: number, r: number) => number) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const visited = new Set<string>();
  const keys: number[] = [];
  function traverse(id: string | null, min: number, max: number): number {
    if (id === null) return 0;
    const node = nodes.get(id);
    assert.ok(node && !visited.has(id), `Invalid link to ${id}`);
    visited.add(id);
    const key = Number(id);
    assert.ok(min < key && key < max, `Invalid ordering at ${id}`);
    const [left, right] = node.children;
    const l = traverse(left, min, key);
    keys.push(key);
    const r = traverse(right, key, max);
    return onVisit(id, left, right, l, r);
  }
  traverse(diagram.root, -Infinity, Infinity);
  assert.equal(visited.size, diagram.nodes.length);
  if (diagram.pointers.current !== null) assert.ok(visited.has(diagram.pointers.current));
  return keys;
}

function checkAvl(diagram: TreeViz, balanced = true) {
  return checkTree(diagram, (id, _left, _right, l, r) => {
    const height = 1 + Math.max(l, r);
    assert.equal(diagram.badges[id], `h=${height}, BF=${l - r}`);
    if (balanced) assert.ok(Math.abs(l - r) <= 1, `Unbalanced at key ${id}`);
    return height;
  });
}

function checkRedBlack(diagram: TreeViz) {
  if (diagram.root !== null) assert.equal(diagram.badges[diagram.root], 'BLACK');
  return checkTree(diagram, (id, left, right, l, r) => {
    assert.equal(l, r, `Unequal black counts at ${id}`);
    if (right !== null) assert.equal(diagram.badges[right], 'BLACK', `Right-leaning red link at ${id}`);
    const isRed = diagram.badges[id] === 'RED';
    if (isRed && left !== null) assert.equal(diagram.badges[left], 'BLACK', `Red parent and child at ${id}`);
    return l + (isRed ? 0 : 1);
  });
}

test('balanced defaults and practice cases produce valid, serializable trees', () => {
  for (const lesson of balancedStructures) {
    const { cases, methods } = balancedPractice[lesson.id];
    for (const { input, operation } of methods) {
      assert.ok(operation && lesson.operations?.includes(operation));
      assert.ok(lesson.run(input ?? lesson.example, operation).length > 1);
    }
    for (const { input, operation } of [
      ...cases,
      ...(lesson.operations ?? []).map((operation) => ({ input: lesson.example, operation })),
    ]) {
      const frames = lesson.run(input, operation ?? '');
      assert.ok(frames.length > 1);
      assert.doesNotThrow(() => JSON.stringify(frames));
      (lesson.id === 'avl' ? checkAvl : checkRedBlack)(tree(frames.at(-1)));
    }
  }
});

test('AVL displays actual single and double rotations and accurate height badges in intermediate frames', () => {
  for (const [input, roots] of [
    ['30,20 ; 10', ['20']],
    ['10,20 ; 30', ['20']],
    ['30,10 ; 20', ['30', '20']],
    ['10,30 ; 20', ['10', '20']],
  ] as const) {
    const frames = run('avl', input, 'Insert');
    for (const frame of frames) checkAvl(tree(frame), false);
    const swings = frames.filter(({ note }) => /^Rotate /.test(note));
    assert.deepEqual(swings.map((frame) => tree(frame).root), roots);
    assert.deepEqual(checkAvl(tree(frames.at(-1))), [10, 20, 30]);
    assert.ok(frames.some(({ note }) => /out of range/.test(note)));
  }
});

test('AVL deletion handles a two-child root, a zero-balance rotation, and a sole root', () => {
  const branching = run('avl', '5,3,8,2,4,7,9 ; 5', 'Delete');
  for (const frame of branching) checkAvl(tree(frame), false);
  assert.equal(tree(branching.at(-1)).root, '7');
  assert.deepEqual(checkAvl(tree(branching.at(-1))), [2, 3, 4, 7, 8, 9]);
  const rebalance = run('avl', '4,2,5,1,3 ; 5', 'Delete');
  assert.ok(rebalance.some(({ note }) => /^Rotate right at 4/.test(note)));
  assert.deepEqual(checkAvl(tree(rebalance.at(-1))), [1, 2, 3, 4]);
  assert.equal(tree(run('avl', '5 ; 5', 'Delete').at(-1)).root, null);
});

test('red–black insertion exposes a temporary red root during recoloring, then repairs it', () => {
  const frames = run('red-black-tree', '20,10 ; 30', 'Insert');
  const split = frames.find(({ note }) => /^Recolor: /.test(note));
  assert.deepEqual(tree(split).badges, { 10: 'BLACK', 20: 'RED', 30: 'BLACK' });
  assert.deepEqual(checkRedBlack(tree(frames.at(-1))), [10, 20, 30]);
  const swing = run('red-black-tree', '10 ; 20', 'Insert');
  assert.ok(swing.some(({ note }) => /^Rotate left at 10/.test(note)));
  assert.equal(tree(swing.at(-1)).root, '20');
  assert.equal(tree(swing.at(-1)).badges[10], 'RED');
});

test('red–black deletion removes a successor, a lone root, and leaves missing keys alone', () => {
  const frames = run('red-black-tree', '4,2,6,1,3,5,7 ; 4', 'Delete');
  assert.ok(frames.some(({ note }) => /Flip colors/.test(note)));
  assert.ok(frames.some(({ note }) => /Move successor 5/.test(note)));
  assert.deepEqual(checkRedBlack(tree(frames.at(-1))), [1, 2, 3, 5, 6, 7]);
  assert.equal(tree(run('red-black-tree', '5 ; 5', 'Delete').at(-1)).root, null);
  const missing = run('red-black-tree', '20,10,30 ; 25', 'Delete');
  assert.match(missing.at(-1)!.note, /absent/);
  assert.deepEqual(tree(missing.at(-1)).nodes, tree(missing[0]).nodes);
});

test('balanced in-order traversals return the same sorted order despite different shape rules', () => {
  for (const id of ['avl', 'red-black-tree']) {
    const final = run(id, '7,1,8,3', 'In-order').at(-1)?.diagrams[1];
    assert.equal(final?.kind, 'array');
    assert.deepEqual(final.values, ['1', '3', '7', '8']);
  }
});

test('both balanced trees ignore duplicates and return real search hits and misses', () => {
  for (const id of ['avl', 'red-black-tree']) {
    const duplicate = run(id, '3,2,1,3 ; 3', 'Insert');
    assert.deepEqual(tree(duplicate.at(-1)).nodes, tree(duplicate[0]).nodes);
    assert.match(duplicate.at(-1)!.note, /duplicate/);
    assert.match(run(id, '3,2,1 ; 1', 'Search').at(-1)!.note, /Found 1/);
    assert.match(run(id, 'none ; 4', 'Search').at(-1)!.note, /absent/);
    assert.throws(() => run(id, '1,2 ; not-a-key', 'Search'), LabInputError);
  }
});

test('same-size trees from different insertion orders stay ordered and balanced across edits', () => {
  for (const seed of [
    [7, 6, 5, 4, 3, 2, 1],
    [1, 2, 3, 4, 5, 6, 7],
    [4, 1, 6, 5, 3, 2, 7],
    [3, 2, 7, 4, 6, 5, 1],
  ]) {
    for (const deleted of seed) {
      const input = `${seed.join(',')} ; ${deleted}`;
      assert.deepEqual(checkAvl(tree(run('avl', input, 'Delete').at(-1))), [1, 2, 3, 4, 5, 6, 7].filter((key) => key !== deleted));
      const insertion = `${seed.filter((key) => key !== deleted).join(',')} ; ${deleted}`;
      assert.deepEqual(checkRedBlack(tree(run('red-black-tree', insertion, 'Insert').at(-1))), [1, 2, 3, 4, 5, 6, 7]);
      assert.deepEqual(checkRedBlack(tree(run('red-black-tree', input, 'Delete').at(-1))), [1, 2, 3, 4, 5, 6, 7].filter((key) => key !== deleted));
    }
  }
});
