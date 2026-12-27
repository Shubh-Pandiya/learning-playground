import assert from 'node:assert/strict';
import test from 'node:test';
import type { Viz } from '../engine/types';
import type { LabStep } from './model';
import { graphAlgorithms, graphLessons, graphPractice, graphStructures } from './graph-lessons.ts';
import { LabInputError } from './model.ts';

function run(id: string, input: string, operation = '') {
  const lesson = graphLessons.find((candidate) => candidate.id === id);
  assert.ok(lesson, `Missing lesson ${id}`);
  return lesson.run(input, operation);
}

function diagram<K extends Viz['kind']>(frame: LabStep | undefined, kind: K): Extract<Viz, { kind: K }> {
  const match = frame?.diagrams.find((value): value is Extract<Viz, { kind: K }> => value.kind === kind);
  assert.ok(match, `Missing ${kind} diagram`);
  return match;
}

test('default lessons and operations produce serializable walkthroughs', () => {
  for (const lesson of [...graphStructures, ...graphAlgorithms]) {
    for (const operation of lesson.operations ?? ['']) {
      const frames = lesson.run(lesson.example, operation);
      assert.ok(frames.length > 1, `${lesson.id} ${operation}`);
      assert.ok(frames.every((frame) => frame.note && frame.diagrams.length > 0));
      assert.doesNotThrow(() => JSON.stringify(frames));
    }
  }
});

test('graph and tree practice cases run with their declared operation', () => {
  for (const lesson of graphStructures) {
    const { cases, methods } = graphPractice[lesson.id];
    for (const { input, operation } of methods) {
      if (operation === undefined) continue;
      assert.ok(lesson.operations?.includes(operation) || (!lesson.operations && operation === ''));
      assert.ok(lesson.run(input ?? lesson.example, operation).length > 1);
    }
    for (const { label, input, operation } of cases) {
      const frames = lesson.run(input, operation ?? lesson.operations?.[0] ?? '');
      assert.ok(frames.length > 1, `${lesson.id}: ${label}`);
    }
  }
});

test('BST deletion transplants the successor and preserves the successor’s right child', () => {
  const frames = run('bst', '8,3,12,1,6,10,14,11 ; 8', 'Delete');
  const before = diagram(frames[0], 'tree');
  const after = diagram(frames.at(-1), 'tree');
  assert.equal(before.root, '8');
  assert.equal(after.root, '10');
  assert.ok(!after.nodes.some(({ label }) => label === '8'));
  assert.deepEqual(after.nodes.find(({ id }) => id === '10')?.children, ['3', '12']);
  assert.deepEqual(after.nodes.find(({ id }) => id === '12')?.children, ['11', '14']);

  const insert = run('bst', 'none ; 0', 'Insert');
  assert.equal(diagram(insert[0], 'tree').root, null);
  assert.equal(diagram(insert.at(-1), 'tree').root, '0');
  assert.match(run('bst', '0,-2,5 ; -2', 'Search').at(-1)!.note, /Found -2/);
});

test('BST traversals visit each key once in their respective order, including an empty tree', () => {
  const orders = {
    'In-order': ['1', '3', '6', '8', '10', '12'],
    'Pre-order': ['8', '3', '1', '6', '12', '10'],
    'Post-order': ['1', '6', '3', '10', '12', '8'],
    'Level-order': ['8', '3', '12', '1', '6', '10'],
  };
  for (const [operation, expected] of Object.entries(orders)) {
    const frames = run('bst', '8,3,12,1,6,10,3', operation);
    assert.deepEqual(diagram(frames[0], 'array').values, []);
    assert.deepEqual(diagram(frames.at(-1), 'array').values, expected);
    assert.deepEqual(diagram(run('bst', 'none', operation).at(-1), 'array').values, []);
  }
});

test('BST update preserves ordering and refuses a duplicate replacement without deleting the old key', () => {
  const update = run('bst', '8,3,12,10 ; 8 -> 13', 'Update key');
  const after = diagram(update.at(-1), 'tree');
  assert.equal(after.root, '10');
  assert.ok(!after.nodes.some(({ id }) => id === '8'));
  assert.deepEqual(after.nodes.find(({ id }) => id === '12')?.children, [null, '13']);
  const duplicate = run('bst', '8,3,12,10 ; 8 -> 12', 'Update key');
  assert.deepEqual(diagram(duplicate.at(-1), 'tree').nodes, diagram(duplicate[0], 'tree').nodes);
  assert.match(duplicate.at(-1)!.note, /already present/);
});

test('trie distinguishes prefix and exact lookup, and insert marks an existing path', () => {
  const prefix = diagram(run('trie', 'cat,car ; ca', 'Prefix').at(-1), 'tree');
  const exact = diagram(run('trie', 'cat,car ; ca', 'Search').at(-1), 'tree');
  assert.equal(prefix.tones[prefix.pointers.current!], 'good');
  assert.equal(exact.tones[exact.pointers.current!], 'warn');
  const frames = run('trie', 'cat,car ; ca', 'Insert');
  const after = diagram(frames.at(-1), 'tree');
  assert.equal(after.nodes.length, diagram(frames[0], 'tree').nodes.length);
  assert.equal(after.badges[after.pointers.current!], 'word');
  assert.equal(diagram(frames[0], 'tree').badges[after.pointers.current!], undefined);
});

test('trie deletion preserves shared paths and can prune all the way back to the root', () => {
  const shared = run('trie', 'ca,cat,car ; ca', 'Delete');
  const sharedEnd = diagram(shared.at(-1), 'tree');
  assert.deepEqual(sharedEnd.nodes, diagram(shared[0], 'tree').nodes);
  assert.equal(Object.keys(sharedEnd.badges).length, 2);
  const branch = diagram(run('trie', 'cat,car ; cat', 'Delete').at(-1), 'tree');
  assert.deepEqual(branch.nodes.map(({ label }) => label), ['∅', 'c', 'a', 'r']);
  const last = diagram(run('trie', 'cat ; cat', 'Delete').at(-1), 'tree');
  assert.deepEqual(last.nodes.map(({ label }) => label), ['∅']);
  assert.deepEqual(last.badges, {});
  assert.match(run('trie', 'cat ; cap', 'Prefix').at(-1)!.note, /No “p” edge/);
});

test('adjacency lists show isolation and store an undirected edge in both lists', () => {
  const input = 'A,B,C ; A-B';
  const directed = run('graph', input, 'Directed');
  const undirected = run('graph', input, 'Undirected');
  assert.deepEqual(diagram(directed.at(-1), 'map').entries, [['A', 'B'], ['B', '∅'], ['C', '∅']]);
  assert.deepEqual(diagram(undirected.at(-1), 'map').entries, [['A', 'B'], ['B', 'A'], ['C', '∅']]);
  assert.equal(diagram(undirected[0], 'graph').edges.length, 0);
});

test('graph mutations update adjacency snapshots for reverse edges, cycles and isolated vertices', () => {
  const frames = run('graph', 'A,B,C,D ; A-B,B-C ; add edge C-A, add edge A-C, neighbors A, remove edge A-C, neighbors D', 'Undirected');
  const neighbors = frames.find(({ note }) => /neighbors: B, C/.test(note));
  assert.equal(diagram(neighbors, 'graph').edges.length, 3);
  assert.deepEqual(diagram(neighbors, 'map').entries, [['A', 'B, C'], ['B', 'A, C'], ['C', 'B, A'], ['D', '∅']]);
  assert.ok(frames.some(({ note }) => /already exists/.test(note)));
  assert.deepEqual(diagram(frames.at(-1), 'map').entries, [['A', 'B'], ['B', 'A, C'], ['C', 'B'], ['D', '∅']]);
  assert.match(frames.at(-1)!.note, /D has no neighbors/);
});

test('directed vertex removal clears incoming and outgoing edges without clearing unrelated edges', () => {
  const frames = run('graph', 'A,B,C ; A-B,B-A,B-C,A-C ; remove vertex B, add vertex B, add edge C-B, neighbors C', 'Directed');
  const removal = frames.find(({ note }) => /^Remove B/.test(note));
  assert.deepEqual(diagram(removal, 'map').entries, [['A', 'C'], ['C', '∅']]);
  assert.deepEqual(diagram(frames.at(-1), 'map').entries, [['A', 'C'], ['C', 'B'], ['B', '∅']]);
  assert.deepEqual(diagram(frames.at(-1), 'graph').edges.map(({ from, to }) => [from, to]), [['A', 'C'], ['C', 'B']]);
});

test('union–find compresses a depth-two path and leaves separate sets separate', () => {
  const frames = run('union-find', '5 ; union 0 1, union 2 3, union 0 2, find 3, connected 3 4');
  const compression = frames.findIndex((frame) => /Compress the path/.test(frame.note));
  assert.ok(compression > 0);
  assert.deepEqual(diagram(frames[compression - 1], 'array').values, ['0', '0', '0', '2', '4']);
  assert.deepEqual(diagram(frames[compression], 'array').values, ['0', '0', '0', '0', '4']);
  assert.match(frames.at(-1)!.note, /distinct roots 0 and 4/);
});

test('a repeated union and a self-union keep the representative and set size', () => {
  const frames = run('union-find', '3 ; union 0 1, union 1 0, union 0 0, connected 1 2');
  assert.equal(frames.filter(({ note }) => /no merge needed/.test(note)).length, 2);
  assert.deepEqual(diagram(frames.at(-1), 'graph').badges, { 0: 'size: 2', 2: 'size: 1' });
});

test('BFS visits in layers while DFS descends immediately, with no repeats on a cycle', () => {
  const input = 'A,B,C,D,E ; A-B,A-C,B-D,C-D ; A';
  const bfs = run('bfs', input);
  const dfs = run('dfs', input);
  assert.deepEqual(diagram(bfs.at(-1), 'array').values, ['A', 'B', 'C', 'D']);
  assert.deepEqual(diagram(dfs.at(-1), 'array').values, ['A', 'B', 'D', 'C']);
  assert.deepEqual(diagram(dfs[0], 'stack').items, ['A']);
  assert.match(dfs.at(-1)!.note, /Unreachable: E/);
});

test('topological sort respects dependencies and reports when a cycle blocks part of the order', () => {
  const ordered = run('topological-sort', 'D,C,B,A ; A-C,B-C,C-D');
  assert.deepEqual(diagram(ordered.at(-1), 'array').values, ['B', 'A', 'C', 'D']);
  const blocked = run('topological-sort', 'A,B,C,D ; A-B,B-A,B-C');
  assert.deepEqual(diagram(blocked.at(-1), 'array').values, ['D']);
  assert.match(blocked.at(-1)!.note, /no complete topological order/i);
  assert.deepEqual(diagram(blocked.at(-1), 'graph').tones, { A: 'bad', B: 'bad', C: 'bad', D: 'good' });
});

test('Dijkstra updates an initially expensive path and keeps unreachable vertices at infinity', () => {
  const frames = run('dijkstra', 'A,B,C,D,E ; A-B:8,A-C:2,C-B:0,B-D:3 ; A');
  assert.deepEqual(diagram(frames[0], 'graph').badges, { A: '0', B: '∞', C: '∞', D: '∞', E: '∞' });
  assert.deepEqual(diagram(frames.at(-1), 'graph').badges, { A: '0', B: '2', C: '2', D: '5', E: '∞' });
  assert.throws(() => run('dijkstra', 'A,B ; A-B:-1 ; A'), (error) =>
    error instanceof LabInputError && /nonnegative/.test(error.message));
});

test('Bellman–Ford finds negative paths and distinguishes unreachable and reachable negative cycles', () => {
  const finite = run('bellman-ford', 'A,B,C,Y,Z ; B-C:-3,A-B:1,Y-Z:-2,Z-Y:1 ; A');
  assert.deepEqual(diagram(finite.at(-1), 'graph').badges, { A: '0', B: '1', C: '-2', Y: '∞', Z: '∞' });
  const unbounded = run('bellman-ford', 'A,B,C,D,E ; C-D:2,A-B:1,B-C:2,C-B:-3,A-E:9 ; A');
  assert.deepEqual(diagram(unbounded.at(-1), 'graph').badges, { A: '0', B: '−∞', C: '−∞', D: '−∞', E: '9' });
  assert.match(unbounded.at(-1)!.note, /reachable negative cycle/);
});

test('Kruskal skips a cycle, handles negative weights, and reports a disconnected forest', () => {
  const edges = 'A-B:-1,B-C:1,A-C:2,C-D:4';
  const connected = run('mst', `A,B,C,D ; ${edges}`);
  assert.deepEqual(diagram(connected.at(-1), 'array').values, ['A — B', 'B — C', 'C — D']);
  assert.match(connected.at(-1)!.note, /total weight 4/);
  assert.ok(connected.some(({ note }) => /would close a cycle/.test(note)));
  const disconnected = run('mst', `A,B,C,D,E ; ${edges}`);
  assert.match(disconnected.at(-1)!.note, /2 components.*forest weight: 4/);
});

test('input mistakes raise LabInputError with actionable feedback', () => {
  for (const [id, input, operation, expected] of [
    ['bst', '4 ; 500', 'Search', /integers from/],
    ['trie', 'cat ; C', 'Search', /lowercase letters/],
    ['graph', 'A,B ; A-B,B-A', 'Undirected', /only once/],
    ['bfs', 'A,B ; A-B ; C', '', /start vertex must appear/],
    ['dfs', 'A,B ; A-C ; A', '', /endpoints.*listed/],
    ['union-find', '3 ; find 3', '', /indices from 0 to 2/],
  ] as const) {
    assert.throws(() => run(id, input, operation), (error) => error instanceof LabInputError && expected.test(error.message));
  }
});
