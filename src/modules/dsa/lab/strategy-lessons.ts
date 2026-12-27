import type { DecisionViz, Tone, TreeViz } from '../engine/types';
import { array, grid, integers, LabInputError, mapping, partsAt, queue, step, type LabLesson, type LabPractice, type LabStep } from './model.ts';

function recursion(input: string): LabStep[] {
  const [n] = integers(input, 1, 1, 0, 8);
  const frames: LabStep[] = [];
  const calls: string[] = [];
  function factorial(k: number): number {
    calls.push(`${k}!`);
    frames.push(step(`Ask for ${k}!${k ? `; it needs ${k - 1}! first.` : ', the base case.'}`, queue('Call stack', calls, 'stack')));
    const result = k === 0 ? 1 : k * factorial(k - 1);
    calls.pop();
    frames.push(step(`Return ${result} for ${k}!.`, queue('Call stack', calls, 'stack'), mapping('Return value', [[`${k}!`, result]])));
    return result;
  }
  factorial(n);
  return frames;
}

function subsets(input: string): LabStep[] {
  const values = integers(input, 1, 4);
  if (new Set(values).size !== values.length) throw new LabInputError('Use distinct numbers so each subset is different.');
  const path: number[] = [];
  const output: string[] = [];
  const nodes: DecisionViz['nodes'] = [];
  const frames: LabStep[] = [];
  const show = (note: string, index: number, current: string) => frames.push(step(note,
    array('Input', values, { next: index }),
    { kind: 'decision', name: 'Choose or skip', nodes: [...nodes], current },
    queue('Chosen so far', path),
    { kind: 'chips', name: 'Subsets saved', items: [...output], tones: {} },
  ));
  function visit(i: number, id: string, parent: string | null, label: string) {
    nodes.push({ id, parent, label });
    if (i === values.length) {
      output.push(`[${path.join(', ')}]`);
      show(`No choices left. Save ${output.at(-1)}.`, i, id);
      return;
    }
    show(`At index ${i}, first try taking ${values[i]}. Then come back and try skipping it.`, i, id);
    path.push(values[i]);
    visit(i + 1, `${id}+`, id, `Take ${values[i]}`);
    path.pop();
    show(`Undo ${values[i]} so it doesn't carry into the skip branch.`, i, id);
    visit(i + 1, `${id}-`, id, `Skip ${values[i]}`);
  }
  visit(0, 'root', null, 'Start');
  show(`Done: ${output.length} subsets, one per leaf.`, values.length, 'root');
  return frames;
}

function stairs(input: string): LabStep[] {
  const [n] = integers(input, 1, 1, 1, 8);
  const dp: (number | string)[] = Array(n + 1).fill('-');
  dp[0] = 1;
  dp[1] = 1;
  const frames = [step('There is one way to stay at step 0 and one way to reach step 1.', array('Ways to reach each step', dp))];
  for (let i = 2; i <= n; i++) {
    const total = Number(dp[i - 1]) + Number(dp[i - 2]);
    frames.push(step(`The last move to step ${i} came from ${i - 1} or ${i - 2}. Add ${dp[i - 1]} and ${dp[i - 2]}.`,
      array('Ways to reach each step', dp, { from: i - 2, via: i - 1, to: i })));
    dp[i] = total;
    frames.push(step(`Store ${total} at step ${i} so later steps can reuse it.`, array('Ways to reach each step', dp, { to: i }, { [i]: 'good' })));
  }
  frames.push(step(`There are ${dp[n]} ways to reach step ${n}.`, array('Ways to reach each step', dp, { finish: n }, { [n]: 'good' })));
  return frames;
}

function paths(input: string): LabStep[] {
  const [rows, cols] = integers(input, 2, 2, 1, 5);
  const dp: (number | string)[][] = Array.from({ length: rows }, () => Array(cols).fill('-'));
  dp[0][0] = 1;
  const frames = [step('Start in the top-left corner. There is one way to start there.', grid('Paths to each cell', dp, [0, 0]))];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (r === 0 && c === 0) continue;
      const above = r > 0 ? Number(dp[r - 1][c]) : 0;
      const left = c > 0 ? Number(dp[r][c - 1]) : 0;
      dp[r][c] = above + left;
      frames.push(step(`At row ${r}, column ${c}, add ${above} from above and ${left} from the left: ${dp[r][c]} paths.`,
        grid('Paths to each cell', dp, [r, c])));
    }
  }
  frames.push(step(`The destination has ${dp[rows - 1][cols - 1]} paths.`, grid('Paths to each cell', dp, [rows - 1, cols - 1])));
  return frames;
}

function jumps(input: string): LabStep[] {
  const values = integers(input, 1, 8, 0, 9);
  let farthest = 0;
  const last = values.length - 1;
  const diagram = (i: number) => array('Maximum jump from each spot', values, { here: i, reach: Math.min(farthest, last) }, {}, [0, Math.min(farthest, last)]);
  const frames = [step('Start at index 0. The shaded range is where we can already land.', diagram(0))];
  for (let i = 0; i <= farthest && farthest < last; i++) {
    const before = farthest;
    farthest = Math.max(farthest, i + values[i]);
    frames.push(step(`From index ${i}, jump up to ${values[i]} spots. ${farthest > before ? `The reachable range now ends at ${Math.min(farthest, last)}.` : 'The reachable range stays the same.'}`, diagram(i)));
  }
  frames.push(step(farthest >= last ? 'The last index is inside the reachable range.' : 'There is a gap: no reachable spot can jump any farther.', diagram(Math.min(farthest, last))));
  return frames;
}

function mergeIntervals(input: string): LabStep[] {
  const values = input.split(';').map((part) => {
    const [start, end] = integers(part, 2, 2, -20, 20);
    if (start > end) throw new LabInputError('Each interval start must be at or before its end.');
    return { start, end };
  });
  if (values.length > 6) throw new LabInputError('Enter up to six intervals separated by semicolons.');
  const output: typeof values = [];
  const frames: LabStep[] = [];
  const show = (note: string, index = -1) => frames.push(step(note,
    { kind: 'intervals', name: 'Input intervals', items: values.map((v, i) => ({ ...v, tone: i === index ? 'active' : undefined })), marker: values[index]?.start ?? null },
    { kind: 'intervals', name: 'Merged intervals', items: output.map((v) => ({ ...v, tone: 'good' })), marker: null },
  ));
  show('Start with the original intervals.');
  values.sort((a, b) => a.start - b.start);
  show('Sort by start time so overlapping intervals arrive next to each other.');
  values.forEach((next, i) => {
    const previous = output.at(-1);
    if (previous && next.start <= previous.end) {
      const before = previous.end;
      previous.end = Math.max(previous.end, next.end);
      show(`This interval overlaps the last one (it starts at ${next.start}, at or before ${before}). Keep the farther end, ${previous.end}.`, i);
    } else {
      output.push({ ...next });
      show('There is nothing to merge with this interval. Add it as a new block.', i);
    }
  });
  show(`Done: ${output.length} non-overlapping intervals remain.`);
  return frames;
}

function bits(input: string, operation: string): LabStep[] {
  const [a, b] = integers(input, 2, 2, 0, 255);
  let out = 0;
  const show = (note: string, active = -1) => step(note, {
    kind: 'bits', name: 'Eight bit positions', width: 8,
    rows: [['A', a], ['B', b], [operation, out]].map(([label, value]) => {
      const tones: Record<number, Tone> = active < 0 ? {} : { [active]: 'active' };
      return { label: String(label), value: Number(value), tones };
    }),
  });
  const rule = operation === 'XOR' ? 'the inputs differ' : operation === 'AND' ? 'both inputs are 1' : 'at least one input is 1';
  const frames = [show(`For ${operation}, set an output bit to 1 when ${rule}.`)];
  for (let i = 0; i < 8; i++) {
    const x = (a >> i) & 1, y = (b >> i) & 1;
    const bit = operation === 'XOR' ? x ^ y : operation === 'AND' ? x & y : x | y;
    out |= bit << i;
    frames.push(show(`At bit ${i}, ${x} ${operation} ${y} gives ${bit}.`, i));
  }
  frames.push(show(`Read the output in decimal: ${out}.`));
  return frames;
}

function power(input: string): LabStep[] {
  const [baseText, expText] = partsAt(input);
  let [base] = integers(baseText, 1, 1, -5, 5);
  let [exp] = integers(expText, 1, 1, 0, 16);
  let total = 1;
  const show = (note: string) => step(note, mapping('Working values', [['base', base], ['remaining exponent', exp], ['result', total]]));
  const frames = [show('Start with a result of 1. Each round handles one bit of the exponent.')];
  while (exp > 0) {
    if (exp % 2) {
      total *= base;
      frames.push(show(`The exponent is odd, so multiply the result by ${base}.`));
    } else {
      frames.push(show('The exponent is even, so this round does not multiply the result.'));
    }
    exp = Math.floor(exp / 2);
    if (exp > 0) {
      base *= base;
      frames.push(show('Square the base and halve the remaining exponent, rounding down.'));
    }
  }
  frames.push(show(`No exponent remains. Return ${total}.`));
  return frames;
}

function lru(input: string): LabStep[] {
  const [size, commandText] = partsAt(input);
  const [capacity] = integers(size, 1, 1, 1, 5);
  const commands = commandText.split(',').map((command) => command.trim());
  if (commands.length > 10) throw new LabInputError('Enter up to 10 cache commands.');
  const cache = new Map<string, number>();
  const show = (note: string, key?: string) => step(note,
    mapping(`Cache entries (capacity ${capacity})`, cache, key),
    queue('Least recently used → most recently used', [...cache.keys()]),
  );
  const frames = [show('The cache starts empty. The left end of the order is the first to go when space runs out.')];
  for (const command of commands) {
    const match = /^(get|put|delete)\s+([A-Za-z][A-Za-z0-9]{0,5})(?:\s*=\s*(-?\d{1,2}))?$/i.exec(command);
    if (!match) throw new LabInputError('Use commands like "put A=3", "get A", or "delete A", separated by commas.');
    const [, action, key, value] = match;
    if ((action.toLowerCase() === 'put') !== (value !== undefined)) {
      throw new LabInputError('Give "put" a value, as in "put A=3". For "get" or "delete", provide just the key.');
    }
    if (action.toLowerCase() === 'delete') {
      const removed = cache.delete(key);
      frames.push(show(removed ? `Remove ${key}. The other keys keep their order.` : `${key} is not cached. Nothing to remove.`));
      continue;
    }
    const previous = cache.get(key);
    if (value === undefined && previous === undefined) {
      frames.push(show(`${key} is not cached. Nothing moves.`));
      continue;
    }
    cache.delete(key);
    cache.set(key, value === undefined ? Number(previous) : Number(value));
    frames.push(show(value === undefined ? `Get ${key} = ${previous}. Move ${key} to the most recently used end.`
      : `Put ${key} = ${value} at the most recently used end.`, key));
    if (cache.size > capacity) {
      const oldest = cache.keys().next();
      if (!oldest.done) {
        cache.delete(oldest.value);
        frames.push(show(`The cache is full. Evict ${oldest.value}, the least recently used entry.`));
      }
    }
  }
  frames.push(show(`Done. ${cache.size} of ${capacity} spaces are in use.`));
  return frames;
}

const treeModes = ['Level order (BFS)', 'In-order (DFS)', 'Search by value', 'Update slot', 'Insert at slot', 'Delete leaf'] as const;

function binaryTree(input: string, operation: string): LabStep[] {
  const [slots, args, ...extra] = input.split(';').map((part) => part.trim());
  if (extra.length) throw new LabInputError('Separate slots and any operation arguments with a single semicolon.');
  const labels = slots.split(',').map((part) => part.trim());
  if (labels.length > 15) throw new LabInputError('Use up to 15 level-order slots.');
  const nodes = labels.flatMap((label, i) => {
    if (label === '-') return [];
    const [value] = integers(label, 1, 1);
    if (i > 0 && labels[Math.floor((i - 1) / 2)] === '-') throw new LabInputError(`Slot ${i + 1} has no parent. Use "-" for missing children.`);
    const children = [2 * i + 1, 2 * i + 2].map((child) => labels[child] && labels[child] !== '-' ? String(child) : null);
    return [{ id: String(i), label: String(value), children }];
  });
  const isTraversal = operation === treeModes[0] || operation === treeModes[1];
  if (!isTraversal) {
    const snapshot = (note: string, id?: string) => step(note, {
    kind: 'tree', name: 'Binary tree', binary: true, root: nodes.some((node) => node.id === '0') ? '0' : null,
    nodes: nodes.map((node) => ({ ...node, children: [...node.children] })),
    badges: Object.fromEntries(nodes.map((node) => [node.id, `#${node.id}`])),
    pointers: id === undefined ? {} : { here: id }, tones: id === undefined ? {} : { [id]: 'active' },
    });
    const frames = [snapshot('Each numbered slot identifies a position in the tree, not the value at that position.')];
    if (operation === treeModes[2]) {
    const [value] = integers(args ?? '', 1, 1);
    for (const node of nodes) {
      frames.push(snapshot(`Check slot ${node.id}: ${node.label}.`, node.id));
      if (node.label === String(value)) return [...frames, snapshot(`Found ${value} at slot ${node.id}.`, node.id)];
    }
    return [...frames, snapshot(`No node contains ${value}.`)];
    }
    const needsValue = operation !== treeModes[5];
    const [slot, value] = integers(args ?? '', needsValue ? 2 : 1, needsValue ? 2 : 1);
    if (slot < 0 || slot > 14) throw new LabInputError('Choose a slot from 0 to 14.');
    const id = String(slot);
    const node = nodes.find((n) => n.id === id);
    const parent = slot > 0 ? nodes.find((n) => n.id === String(Math.floor((slot - 1) / 2))) : undefined;
    const side = slot % 2 === 1 ? 0 : 1;
    if (operation === treeModes[4]) {
    if (node) return [...frames, snapshot(`Slot ${slot} is occupied. Update it or pick an empty child slot.`, id)];
    if (slot > 0 && !parent) return [...frames, snapshot(`Slot ${slot} has no parent. Attach a parent before adding this child.`)];
    frames.push(snapshot(parent ? `Follow the parent at slot ${parent.id} to its empty ${side === 0 ? 'left' : 'right'} link.` : 'The root link is empty.', parent?.id));
    if (parent) parent.children[side] = id;
    nodes.push({ id, label: String(value), children: [null, null] });
    frames.push(snapshot(`Attach ${value} at slot ${slot}.`, id));
    } else if (!node) {
    frames.push(snapshot(`Slot ${slot} is empty. Nothing changes.`));
    } else if (operation === treeModes[3]) {
    frames.push(snapshot(`Read the old value ${node.label} at slot ${slot}.`, id));
    node.label = String(value);
    frames.push(snapshot(`Store ${value} without changing the tree's links.`, id));
    } else if (node.children.some((child) => child !== null)) {
    frames.push(snapshot('This node still has children. Delete leaf does not silently remove a subtree.', id));
    } else {
    frames.push(snapshot(`Slot ${slot} is a leaf. Its parent's link can be cleared.`, id));
    if (parent) parent.children[side] = null;
    nodes.splice(nodes.indexOf(node), 1);
    frames.push(snapshot(`Remove the leaf at slot ${slot}.`, parent?.id));
    }
    return frames;
  }
  if (!nodes.length) return [
    step('The root reference is empty.', queue('No pending nodes', [])),
    step('There are no nodes to visit.', array('Visit order', [])),
  ];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const order: string[] = [];
  const seen: Record<string, Tone> = {};
  const bfs = operation === 'Level order (BFS)';
  const show = (note: string, id?: string, waiting: string[] = []) => {
    const tree: TreeViz = {
      kind: 'tree', name: 'Binary tree', binary: true, nodes, root: '0', badges: {},
      pointers: id ? { here: id } : {}, tones: id ? { ...seen, [id]: 'active' } : { ...seen },
    };
    return step(note, tree, queue(bfs ? 'Waiting queue' : 'Pending calls', waiting.map((x) => byId.get(x)!.label), bfs ? 'queue' : 'stack'),
      array('Visit order', order));
  };
  const frames = [show(bfs ? 'Queue the root. Process nodes in the order they join the line.'
    : 'Start at the root. For each node, visit its left subtree, then the node itself, then its right subtree.', '0', ['0'])];
  function visit(id: string) {
    order.push(byId.get(id)!.label);
    seen[id] = 'good';
  }
  if (bfs) {
    const pending = ['0'];
    for (let i = 0; i < pending.length; i++) {
      const id = pending[i];
      const node = byId.get(id)!;
      pending.push(...node.children.filter((child) => child !== null));
      visit(id);
      frames.push(show(`Visit ${node.label}, then queue any children from left to right.`, id, pending.slice(i + 1)));
    }
  } else {
    const calls: string[] = [];
    function walk(id: string) {
      const node = byId.get(id)!;
      const [left, right] = node.children;
      calls.push(id);
      if (left !== null) {
        frames.push(show(`Before visiting ${node.label}, go left to ${byId.get(left)!.label}.`, id, calls));
        walk(left);
      }
      visit(id);
      frames.push(show(`Visit ${node.label} now that its left subtree is done. ${right === null ? 'There is no right child.' : `Next go right to ${byId.get(right)!.label}.`}`, id, calls));
      if (right !== null) walk(right);
      calls.pop();
    }
    walk('0');
  }
  frames.push(show(`Finished in this order: ${order.join(', ')}.`));
  return frames;
}

export const strategyLessons: LabLesson[] = [
  { id: 'recursion', title: 'Recursion', analogy: 'Ask a smaller version of the same question until the answer is easy.',
    detail: 'Factorial leaves a call waiting on the stack until the smaller factorial returns. The base case stops the calls.',
    cost: 'O(n) time · O(n) call stack', pattern: 'backtracking', example: '4', inputLabel: 'Number from 0 to 8', run: recursion },
  { id: 'backtracking', title: 'Backtracking', analogy: 'Try a door in a maze, then retrace your steps before trying the next one.',
    detail: 'Each branch chooses or skips one number. Undo the choice before exploring the sibling branch.',
    cost: 'O(n × 2ⁿ) time to copy the subsets · O(n) working space, excluding output', pattern: 'backtracking', problemId: 'subsets',
    example: '2, 4, 7', inputLabel: 'Up to 4 distinct integers, separated by commas', run: subsets },
  { id: 'dp-1d', title: 'Dynamic programming: 1D', analogy: 'Write each answer on a sticky note so you never have to solve it twice.',
    detail: 'For climbing stairs one or two steps at a time, each count is the sum of the previous two counts.',
    cost: 'O(n) time · O(n) table space, or O(1) with two rolling values', pattern: 'dp-1d', problemId: 'climbing-stairs', example: '5',
    inputLabel: 'Number of stairs from 1 to 8', run: stairs },
  { id: 'dp-2d', title: 'Dynamic programming: 2D', analogy: 'Fill in a map one square at a time, borrowing answers from your neighbors.',
    detail: 'Every path into a cell comes from above or from the left. Add the two counts.',
    cost: 'O(rows × cols) time and table space', pattern: 'dp-2d', problemId: 'unique-paths', example: '3, 4',
    inputLabel: 'Rows, columns (each 1 to 5)', run: paths },
  { id: 'greedy', title: 'Greedy: Jump Game', analogy: 'Mark the farthest spot you can already reach instead of listing every route.',
    detail: 'Only scan spots inside the reachable range. Every newly reachable spot can extend that range; an unreachable gap ends the search.',
    cost: 'O(n) time · O(1) working space', pattern: 'greedy', problemId: 'jump-game', example: '2, 3, 1, 1, 4',
    inputLabel: 'Up to 8 jump lengths from 0 to 9, separated by commas', run: jumps },
  { id: 'intervals', title: 'Merge intervals', analogy: 'Combine calendar blocks whenever they overlap or touch.',
    detail: 'After sorting by start, only the last merged block can overlap the next one. These are closed intervals, so touching endpoints also merge.',
    cost: 'O(n log n) time · O(n) output space', pattern: 'intervals', problemId: 'merge-intervals', example: '6, 8; 1, 4; 3, 5; 8, 10',
    inputLabel: 'Up to 6 start,end pairs separated by semicolons', run: mergeIntervals },
  { id: 'bits', title: 'Bit manipulation', analogy: 'Think of each number as a row of light switches.',
    detail: 'AND keeps switches that are on in both rows, OR keeps switches on in either, and XOR keeps switches that differ.',
    cost: 'O(1) for a fixed-width machine operation · the trace visits each bit', pattern: 'bits',
    example: '13, 10', inputLabel: 'Two integers from 0 to 255', operations: ['XOR', 'AND', 'OR'], run: bits },
  { id: 'power', title: 'Fast exponentiation', analogy: 'Double what a bundle represents instead of counting every item one at a time.',
    detail: 'Squaring the base lets us halve the exponent. When the exponent is odd, keep one copy of the current base before halving.',
    cost: 'O(log(n + 1)) time for exponent n · O(1) working space', pattern: 'math', problemId: 'powx-n',
    example: '2; 11', inputLabel: 'Base (−5 to 5); exponent (0 to 16)', run: power },
];

export const strategyStructures: LabLesson[] = [
  { id: 'binary-tree', title: 'Binary tree traversals', analogy: 'Visit a family tree one generation at a time, or follow one branch all the way down.',
    detail: 'Each node has at most two children. Unlike in a binary search tree, values do not have to be sorted, and traversals do not compare them.',
    cost: 'O(n) traversal time. Level order stores O(n) pending nodes in the worst case. In-order uses O(height) stack space. Both output n visits.',
    pattern: 'tree-bfs', problemId: 'binary-tree-level-order-traversal', example: '4, 7, 2, 5, -, 9, 1',
    inputLabel: 'Level-order slots (- for missing); then optional arguments: search value, slot,new value, or leaf slot',
    operations: treeModes, run: binaryTree },
  { id: 'lru', title: 'LRU cache', analogy: 'Keep the tools you use most recently at the front of the drawer.',
    detail: 'An LRU cache drops the least recently used entry when it runs out of room. An ordered map models the classic combination of a hash map and a doubly linked list.',
    cost: 'O(1) average time per get or put · O(capacity) space', pattern: 'design', problemId: 'lru-cache',
    example: '2; put A=3, put B=8, get A, put C=5, get B', inputLabel: 'Capacity; comma-separated get / put / delete commands', run: lru },
];

export const strategyPractice: LabPractice = {
  'binary-tree': {
    methods: [
      { name: 'Level order', time: 'O(n)', space: 'O(width) queue', growth: 'linear', operation: treeModes[0] },
      { name: 'In-order', time: 'O(n)', space: 'O(height) call stack', growth: 'linear', operation: treeModes[1] },
      { name: 'Search by value', time: 'O(1) best; O(n) worst', space: 'O(width) for a linked BFS', growth: 'linear', operation: treeModes[2], input: '4,7,2,5,-,9,1; 9' },
      { name: 'Update known node', time: 'O(1) with a node handle; locating a slot adds O(height) pointer steps', space: 'O(1)', growth: 'constant', operation: treeModes[3], input: '4,7,2,5,-,9,1; 1,12' },
      { name: 'Attach child', time: 'O(1) with parent known; O(height) to follow a slot path', space: 'O(1) plus the new node', growth: 'constant', operation: treeModes[4], input: '4,7,2,5,-,9,1; 4,8' },
      { name: 'Delete leaf', time: 'O(1) with parent known; O(height) to follow a slot path', space: 'O(1)', growth: 'constant', operation: treeModes[5], input: '4,7,2,5,-,9,1; 6' },
    ],
    cases: [
      { label: 'Empty tree', input: '-', operation: treeModes[0], note: 'Start BFS with no root.' },
      { label: 'Remove the only node', input: '4; 0', operation: treeModes[5], note: 'Watch the root reference become empty.' },
      { label: 'Occupied slot', input: '4,7,2; 1,13', operation: treeModes[4], note: 'Insertion must not overwrite a child.' },
    ],
  },
  lru: {
    methods: [
      { name: 'Get / refresh', time: 'O(1) expected; O(n) with a worst-case hash chain', space: 'O(1)', growth: 'constant', operation: '', input: '2; put A=3, put B=8, get A' },
      { name: 'Put / evict', time: 'O(1) expected amortized; O(n) on resize or in a worst-case hash chain', space: 'O(1) normally; O(n) temporary on rehash', growth: 'constant', operation: '', input: '2; put A=3, put B=8, put C=5' },
      { name: 'Delete', time: 'O(1) expected; O(n) with a worst-case hash chain', space: 'O(1) without shrinking', growth: 'constant', operation: '', input: '2; put A=3, put B=8, delete A' },
    ],
    cases: [
      { label: 'Read from empty', input: '2; get A', note: 'A cache miss is not a zero value.' },
      { label: 'Full at capacity one', input: '1; put A=0, put B=8, get A', note: 'A second key replaces the only cached entry.' },
      { label: 'Update an existing key', input: '2; put A=0, put B=8, put A=9, put C=3', note: 'Updating A refreshes its recency and does not add a duplicate.' },
    ],
  },
};
