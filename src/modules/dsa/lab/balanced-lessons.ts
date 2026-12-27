import type { Tone, TreeNodeViz, TreeViz, Viz } from '../engine/types';
import type { LabLesson, LabPractice, LabStep } from './model';
import { array, integers, LabInputError, partsAt, step } from './model.ts';

type Direction = 'left' | 'right';
const opposite = (side: Direction): Direction => side === 'left' ? 'right' : 'left';
const childSide = (key: number, at: number): Direction => key < at ? 'left' : 'right';
type Branch<N> = { key: number; left: N | null; right: N | null };
type Link<N> = (node: N | null) => void;

function rotate<N extends Branch<N>>(node: N, direction: Direction): N {
  const side = opposite(direction);
  const pivot = node[side]!;
  node[side] = pivot[direction];
  pivot[direction] = node;
  return pivot;
}

function inputKeys(input: string, operation: string) {
  const [seed, target] = operation === 'In-order' && !input.includes(';') ? [input.trim(), '0'] : partsAt(input);
  return { keys: seed === 'none' ? [] : integers(seed), key: integers(target, 1, 1)[0] };
}

function treeRecorder<N extends Branch<N>>(name: string, root: () => N | null,
  decorate: (node: N, leftHeight: number, rightHeight: number) => { badge: string; tone?: Tone }) {
  const frames: LabStep[] = [];
  function record(note: string, current?: N, tone: Tone = 'active', ...extra: Viz[]) {
    const nodes: TreeNodeViz[] = [];
    const badges: Record<string, string> = {};
    const tones: Record<string, Tone> = {};
    function walk(node: N | null): number {
      if (!node) return 0;
      const id = String(node.key);
      nodes.push({ id, label: id, children: [node.left && String(node.left.key), node.right && String(node.right.key)] });
      const leftHeight = walk(node.left);
      const rightHeight = walk(node.right);
      const style = decorate(node, leftHeight, rightHeight);
      badges[id] = style.badge;
      if (node === current) tones[id] = tone;
      else if (style.tone) tones[id] = style.tone;
      return 1 + Math.max(leftHeight, rightHeight);
    }
    const start = root();
    walk(start);
    const diagram: TreeViz = {
      kind: 'tree', name, root: start && String(start.key), nodes, binary: true,
      pointers: { current: current ? String(current.key) : null }, badges, tones,
    };
    frames.push(step(note, diagram, ...extra));
  }
  return { frames, record };
}

function search<N extends Branch<N>>(node: N | null, key: number, record: (note: string, current?: N, tone?: Tone) => void) {
  let last: N | undefined;
  while (node && node.key !== key) {
    last = node;
    const side = childSide(key, node.key);
    record(`${key} is ${side === 'left' ? 'smaller' : 'larger'} than ${node.key}; follow the ${side} child.`, node);
    node = node[side];
  }
  if (node) record(`Found ${key}.`, node, 'good');
  else record(`${key} is absent: the subtree is empty.`, last, 'warn');
  return node;
}

function visitInOrder<N extends Branch<N>>(root: N | null, record: (note: string, current?: N, tone?: Tone, ...extra: Viz[]) => void) {
  const visited: number[] = [];
  function visit(node: N | null) {
    if (!node) return;
    visit(node.left);
    visited.push(node.key);
    record(`Visit ${node.key} after its left subtree and before its right subtree.`, node, 'good', array('Sorted keys so far', visited));
    visit(node.right);
  }
  visit(root);
  record(root ? 'In-order traversal returns the keys in sorted order.' : 'There are no keys to visit.', undefined, 'active', array('Visit order', visited));
}

interface AvlNode extends Branch<AvlNode> { height: number }
const height = (node: AvlNode | null) => node?.height ?? 0;
const balance = (node: AvlNode) => height(node.left) - height(node.right);
const refresh = (node: AvlNode) => { node.height = 1 + Math.max(height(node.left), height(node.right)); };

function avlLesson(input: string, operation: string): LabStep[] {
  const { keys, key } = inputKeys(input, operation);
  let root: AvlNode | null = null;
  const setRoot: Link<AvlNode> = (node) => { root = node; };
  const { frames, record } = treeRecorder<AvlNode>('AVL tree (h: height, BF: left − right)', () => root, (_node, left, right) => ({
    badge: `h=${1 + Math.max(left, right)}, BF=${left - right}`,
    tone: Math.abs(left - right) > 1 ? 'warn' : undefined,
  }));
  function turn(node: AvlNode, direction: Direction, link: Link<AvlNode>, trace: boolean) {
    const pivot = rotate(node, direction);
    refresh(node);
    refresh(pivot);
    link(pivot);
    if (trace) record(`Rotate ${direction} at ${node.key}; ${pivot.key} now roots that subtree.`, pivot, 'good');
  }
  function rebalance(node: AvlNode, link: Link<AvlNode>, trace: boolean) {
    refresh(node);
    const factor = balance(node);
    if (trace) record(`Recompute ${node.key}: height ${node.height}, balance ${factor}${Math.abs(factor) <= 1 ? ' (within −1 to 1)' : ' (out of range)'}.`,
      node, Math.abs(factor) <= 1 ? 'active' : 'warn');
    if (factor > 1) {
      const left = node.left!;
      if (balance(left) < 0) {
        if (trace) record(`Left-right case: ${left.key} leans right, so first rotate that child left.`, left);
        turn(left, 'left', (next) => { node.left = next; }, trace);
      }
      turn(node, 'right', link, trace);
    } else if (factor < -1) {
      const right = node.right!;
      if (balance(right) > 0) {
        if (trace) record(`Right-left case: ${right.key} leans left, so first rotate that child right.`, right);
        turn(right, 'right', (next) => { node.right = next; }, trace);
      }
      turn(node, 'left', link, trace);
    }
  }
  function insert(node: AvlNode | null, value: number, link: Link<AvlNode>, trace: boolean): boolean {
    if (!node) {
      const leaf = { key: value, left: null, right: null, height: 1 };
      link(leaf);
      if (trace) record(`Insert ${value} at the empty link; the new leaf has height 1.`, leaf, 'good');
      return true;
    }
    if (value === node.key) {
      if (trace) record(`${value} is already present; ignore the duplicate.`, node, 'warn');
      return false;
    }
    const side = childSide(value, node.key);
    if (trace) record(`Compare ${value} with ${node.key}; descend ${side}.`, node);
    if (!insert(node[side], value, (next) => { node[side] = next; }, trace)) return false;
    rebalance(node, link, trace);
    return true;
  }
  function removeMin(node: AvlNode, link: Link<AvlNode>, target: AvlNode) {
    if (!node.left) {
      record(`${node.key} is the in-order successor; it has no left child.`, node);
      link(node.right);
      const oldKey = target.key;
      target.key = node.key;
      record(`Move successor ${node.key} into ${oldKey}’s position and unlink its old node${node.right ? `, promoting ${node.right.key}` : ''}.`, target, 'good');
    } else {
      record(`Go left from ${node.key} to find the successor.`, node);
      removeMin(node.left, (next) => { node.left = next; }, target);
      rebalance(node, link, true);
    }
  }
  function remove(node: AvlNode | null, value: number, link: Link<AvlNode>): boolean {
    if (!node) {
      record(`${value} is absent; nothing to delete.`, undefined, 'warn');
      return false;
    }
    if (value !== node.key) {
      const side = childSide(value, node.key);
      record(`Compare ${value} with ${node.key}; descend ${side}.`, node);
      if (!remove(node[side], value, (next) => { node[side] = next; })) return false;
    } else if (!node.left || !node.right) {
      const child = node.left ?? node.right;
      link(child);
      record(child ? `Delete ${value}; promote its only child, ${child.key}.` : `Delete leaf ${value}.`, child ?? undefined, 'good');
      return true;
    } else {
      record(`${value} has two children. Find the smallest key in its right subtree.`, node);
      removeMin(node.right, (next) => { node.right = next; }, node);
    }
    rebalance(node, link, true);
    return true;
  }
  for (const value of keys) insert(root, value, setRoot, false);
  record(`Start with the keys inserted in order into an AVL tree.${operation === 'In-order' ? ' Visit keys from smallest to largest.' : ` Target: ${key}.`}`);
  if (operation === 'Insert') {
    if (insert(root, key, setRoot, true)) record('Insertion complete: every node has balance factor −1, 0, or 1.');
  } else if (operation === 'Delete') {
    if (remove(root, key, setRoot)) record('Deletion complete: every remaining node has balance factor −1, 0, or 1.');
  } else if (operation === 'Search') search(root, key, record);
  else if (operation === 'In-order') visitInOrder(root, record);
  else throw new LabInputError('Choose Insert, Delete, Search, or In-order.');
  return frames;
}

interface RbNode extends Branch<RbNode> { red: boolean }
const red = (node: RbNode | null) => node?.red ?? false;

function redBlackLesson(input: string, operation: string): LabStep[] {
  const { keys, key } = inputKeys(input, operation);
  let root: RbNode | null = null;
  const setRoot: Link<RbNode> = (node) => { root = node; };
  const { frames, record } = treeRecorder<RbNode>('Left-leaning red–black tree (empty leaves are black)', () => root, (node) => ({
    badge: node.red ? 'RED' : 'BLACK',
    tone: node.red ? 'bad' : 'muted',
  }));
  function turn(node: RbNode, direction: Direction, link: Link<RbNode>, trace: boolean) {
    const pivot = rotate(node, direction);
    pivot.red = node.red;
    node.red = true;
    link(pivot);
    if (trace) record(`Rotate ${direction} at ${node.key}; ${pivot.key} inherits the old subtree root’s color and ${node.key} turns red.`, pivot);
    return pivot;
  }
  function add(node: RbNode | null, value: number, link: Link<RbNode>, trace: boolean): boolean {
    if (!node) {
      const leaf = { key: value, red: true, left: null, right: null };
      link(leaf);
      if (trace) record(`Insert ${value} in red: adding a red node does not change the number of black nodes on its paths.`, leaf);
      return true;
    }
    if (value === node.key) {
      if (trace) record(`${value} is already present; ignore the duplicate.`, node, 'warn');
      return false;
    }
    const side = childSide(value, node.key);
    if (trace) record(`Compare ${value} with ${node.key}; descend ${side}.`, node);
    let top = node;
    if (!add(node[side], value, (next) => { node[side] = next; }, trace)) return false;
    if (red(top.right) && !red(top.left)) {
      if (trace) record('A lone red link leans right; rotate to make it lean left.', top);
      top = turn(top, 'left', link, trace);
    }
    if (red(top.left) && red(top.left!.left)) {
      if (trace) record('Two red links lean left in a row; rotate right to put the two red children under the same parent.', top);
      top = turn(top, 'right', link, trace);
    }
    if (red(top.left) && red(top.right)) {
      top.red = !top.red;
      top.left!.red = false;
      top.right!.red = false;
      if (trace) record(`Recolor: ${top.left!.key} and ${top.right!.key} turn black; ${top.key} turns ${top.red ? 'red' : 'black'} to move the split up.`, top);
    }
    return true;
  }
  function insert(value: number, trace = false) {
    if (!add(root, value, setRoot, trace)) return;
    const top = root!;
    if (top.red) {
      top.red = false;
      if (trace) record(`Recolor the root ${top.key} black; every path gains one black node.`, top);
    }
    if (trace) record('Insertion complete: the root is black, no reds are adjacent, and every path to an empty leaf has the same black count.');
  }
  function flip(node: RbNode, note: string) {
    const { left, right } = node;
    if (!left || !right) throw new Error('Red–black color movement requires two children.');
    node.red = !node.red;
    left.red = !left.red;
    right.red = !right.red;
    record(note, node);
  }
  function prepareChild(node: RbNode, side: Direction, link: Link<RbNode>) {
    flip(node, `Flip colors at ${node.key} so the ${side} path has a red link to work with before deletion.`);
    if (side === 'left' && red(node.right?.left ?? null)) {
      turn(node.right!, 'right', (next) => { node.right = next; }, true);
      node = turn(node, 'left', link, true);
      flip(node, 'Borrow from the right branch and restore equal black counts locally.');
    } else if (side === 'right' && red(node.left?.left ?? null)) {
      node = turn(node, 'right', link, true);
      flip(node, 'Borrow from the left branch and restore equal black counts locally.');
    }
    return node;
  }
  function repair(node: RbNode, link: Link<RbNode>) {
    if (red(node.right)) node = turn(node, 'left', link, true);
    if (red(node.left) && red(node.left!.left)) node = turn(node, 'right', link, true);
    if (red(node.left) && red(node.right)) flip(node, `Split the red pair below ${node.key} and move the color change up.`);
  }
  function removeMin(node: RbNode, link: Link<RbNode>, replace: (successor: number) => void) {
    if (!node.left) {
      link(null);
      replace(node.key);
      return;
    }
    if (!red(node.left) && !red(node.left.left)) node = prepareChild(node, 'left', link);
    removeMin(node.left!, (next) => { node.left = next; }, replace);
    repair(node, link);
  }
  function remove(node: RbNode, value: number, link: Link<RbNode>) {
    if (value < node.key) {
      if (!red(node.left) && !red(node.left?.left ?? null)) node = prepareChild(node, 'left', link);
      record(`Continue left to remove ${value}.`, node);
      remove(node.left!, value, (next) => { node.left = next; });
    } else {
      if (red(node.left)) node = turn(node, 'right', link, true);
      if (value === node.key && !node.right) {
        link(null);
        record(`Remove leaf ${value}.`);
        return;
      }
      if (!red(node.right) && !red(node.right?.left ?? null)) node = prepareChild(node, 'right', link);
      if (value === node.key) {
        record(`Replace ${value} with the smallest key on its right.`, node);
        removeMin(node.right!, (next) => { node.right = next; }, (nextKey) => {
          node.key = nextKey;
          record(`Move successor ${nextKey} into ${value}'s slot and unlink the old successor.`, node);
        });
      } else {
        record(`Continue right to remove ${value}.`, node);
        remove(node.right!, value, (next) => { node.right = next; });
      }
    }
    repair(node, link);
  }
  function deleteKey(value: number) {
    if (!search(root, value, record)) return;
    const top = root!;
    if (!red(top.left) && !red(top.right)) {
      top.red = true;
      record('Temporarily mark the root red. This changes every path equally while making room to move colors down.', top);
    }
    remove(top, value, setRoot);
    const remaining = root;
    if (remaining && remaining.red) {
      remaining.red = false;
      record('Restore the root to black.', remaining);
    }
    record('Deletion complete: remaining paths have equal black counts and no consecutive red nodes.');
  }
  for (const value of keys) insert(value);
  record(`Start with the keys inserted in order into a left-leaning red–black tree.${operation === 'In-order' ? ' Visit keys from smallest to largest.' : ` Target: ${key}.`}`);
  if (operation === 'Insert') insert(key, true);
  else if (operation === 'Search') search(root, key, record);
  else if (operation === 'Delete') deleteKey(key);
  else if (operation === 'In-order') visitInOrder(root, record);
  else throw new LabInputError('Choose Insert, Delete, Search, or In-order.');
  return frames;
}

export const balancedStructures: LabLesson[] = [
  {
    id: 'avl', title: 'AVL tree', pattern: 'bst',
    analogy: 'Keep the two branches of each fork within one level of each other, rearranging a few nearby links when a branch grows or shrinks.',
    detail: 'An AVL tree is a BST with |left height − right height| ≤ 1 at every node. After insertion or deletion, update heights on the way back and rotate where needed. Deletion can cause fixes at more than one ancestor.',
    cost: 'Search, insert, and delete are O(log n) worst-case time. Search is iterative with O(1) auxiliary space; updates use an O(log n) recursive stack and store one height per node.',
    example: '30,10 ; 20', inputLabel: 'Starting integers (or none); target integer (omit for In-order)',
    operations: ['Insert', 'Delete', 'Search', 'In-order'], run: avlLesson,
  },
  {
    id: 'red-black-tree', title: 'Red–black tree', pattern: 'bst',
    analogy: 'A color on each branch signals which nearby keys can act like one group instead of forcing both subtrees to have nearly the same height.',
    detail: 'This left-leaning variant uses red links to group neighboring keys. Red nodes cannot be adjacent and every path from a node to an empty leaf has the same black count. Deletion can move a red link down before removing a key, then repair colors and links on the way back.',
    cost: 'Search, insertion and deletion are O(log n) worst-case time. This implementation uses O(1) auxiliary space for search and an O(log n) stack for edits.',
    example: '20,10 ; 30', inputLabel: 'Starting integers (or none); target integer (omit for In-order)',
    operations: ['Insert', 'Search', 'Delete', 'In-order'], run: redBlackLesson,
  },
];

export const balancedPractice: LabPractice = {
  avl: {
    methods: [
      { name: 'Search by key', time: 'O(log n)', space: 'O(1)', growth: 'log', operation: 'Search', input: '30,10,20 ; 10' },
      { name: 'Insert and rebalance', time: 'O(log n)', space: 'O(log n) stack', growth: 'log', operation: 'Insert' },
      { name: 'Delete and rebalance', time: 'O(log n)', space: 'O(log n) stack', growth: 'log', operation: 'Delete', input: '4,2,5,1,3 ; 5' },
      { name: 'In-order traversal', time: 'Θ(n)', space: 'O(log n) stack, Θ(n) output', growth: 'linear', operation: 'In-order' },
    ],
    cases: [
      { label: 'Left-right double rotation', input: '30,10 ; 20', operation: 'Insert', note: 'Rotate left at 10, then right at 30; the middle key becomes root.' },
      { label: 'Right-left double rotation', input: '10,30 ; 20', operation: 'Insert', note: 'Rotate right at 30, then left at 10.' },
      { label: 'Rebalance after removing a leaf', input: '4,2,5,1,3 ; 5', operation: 'Delete', note: 'The heavier child has balance zero; a single right rotation is enough.' },
      { label: 'Delete a branching root', input: '5,3,8,2,4,7,9 ; 5', operation: 'Delete', note: 'Replace 5 with its successor, then check heights back to the root.' },
      { label: 'Search an empty tree', input: 'none ; 0', operation: 'Search', note: 'The miss ends immediately with no comparisons.' },
    ],
  },
  'red-black-tree': {
    methods: [
      { name: 'Search by key', time: 'O(log n)', space: 'O(1)', growth: 'log', operation: 'Search', input: '20,10,30 ; 30' },
      { name: 'Insert and repair colors', time: 'O(log n)', space: 'O(log n) stack', growth: 'log', operation: 'Insert' },
      { name: 'Delete and repair colors', time: 'O(log n)', space: 'O(log n) stack', growth: 'log', operation: 'Delete', input: '4,2,6,1,3,5,7 ; 4' },
      { name: 'In-order traversal', time: 'Θ(n)', space: 'O(log n) stack, Θ(n) output', growth: 'linear', operation: 'In-order' },
    ],
    cases: [
      { label: 'Split a red pair', input: '20,10 ; 30', operation: 'Insert', note: 'Both red children turn black; the red root is then restored to black.' },
      { label: 'Rotate a right-leaning red link', input: '10 ; 20', operation: 'Insert', note: 'The larger key becomes root, with a red link to its left child.' },
      { label: 'Ignore an existing key', input: '20,10,30 ; 20', operation: 'Insert', note: 'Duplicates do not change the tree or its colors.' },
      { label: 'Miss below a leaf', input: '20,10,30 ; 25', operation: 'Search', note: 'Color repair does not change ordinary BST search.' },
      { label: 'Delete a black root with two children', input: '4,2,6,1,3,5,7 ; 4', operation: 'Delete', note: 'Follow the color moves before replacing the root with its successor.' },
    ],
  },
};
