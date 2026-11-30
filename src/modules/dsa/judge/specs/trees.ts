// Judge specs for Trees. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { toTree, fromTree, randomBST, randomTree, chainTree, treeSize, type TNode } from '../rng.ts';
import type { Rng } from '../rng.ts';

const bstVals = (arr: (number | null)[]) => arr.filter((x): x is number => x !== null);
const isBST = (root: TNode | null, lo = -Infinity, hi = Infinity): boolean =>
  !root || (root.val > lo && root.val < hi && isBST(root.left, lo, root.val) && isBST(root.right, root.val, hi));

const lcaBST: JudgeSpec = {
  id: 'lowest-common-ancestor-of-a-binary-search-tree',
  sig: {
    kind: 'fn',
    fn: 'lowestCommonAncestor',
    params: [{ name: 'root', type: 'TreeNode' }, { name: 'p', type: 'TreeRef' }, { name: 'q', type: 'TreeRef' }],
    ret: 'TreeVal',
  },
  fromInput: (x) => [x.root, x.p, x.q],
  ref: (root: (number | null)[], p: number, q: number) => {
    let cur = toTree(root);
    while (cur) {
      if (p > cur.val && q > cur.val) cur = cur.right;
      else if (p < cur.val && q < cur.val) cur = cur.left;
      else return cur.val;
    }
    return null;
  },
  validate: (root: (number | null)[], p: number, q: number) => {
    const vals = bstVals(root);
    if (vals.length < 2 || vals.length > 1e5) return '2 ≤ n ≤ 10⁵';
    if (vals.some((v) => !Number.isInteger(v) || v < -1e9 || v > 1e9)) return '-10⁹ ≤ val ≤ 10⁹';
    if (new Set(vals).size !== vals.length) return 'values are unique';
    if (!isBST(toTree(root))) return 'must be a valid BST';
    if (p === q || !vals.includes(p) || !vals.includes(q)) return 'p ≠ q and both exist in the tree';
    return null;
  },
  cases: [
    { args: [[2, 1], 2, 1], note: 'one node is the ancestor of the other (root)' },
    { args: [[2, null, 3], 3, 2], note: 'p below q' },
    { args: [[6, 2, 8, 0, 4, 7, 9, null, null, 3, 5], 0, 5], note: 'split deep in the left subtree' },
    { args: [[6, 2, 8, 0, 4, 7, 9, null, null, 3, 5], 7, 9], note: 'split in the right subtree' },
    { args: [[0, -1000000000, 1000000000], -1000000000, 1000000000], note: 'extreme values' },
    { args: [chainTree([5, 4, 3, 2, 1], 'left'), 1, 2], note: 'skewed tree, answer at the bottom' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(2, 7) : r.int(2, 300);
    const w = i % 3 ? 1e9 : Math.max(50, n); const vals = r.distinct(n, -w, w).sort((a, b) => a - b);
    const root = randomBST(r, vals);
    const [p, q] = r.shuffle([...vals]).slice(0, 2);
    return [root, p, q];
  },
  stress: [
    {
      note: 'n = 10⁵ balanced BST',
      make: (r) => {
        const vals = r.distinct(1e5, -1e9, 1e9).sort((a, b) => a - b);
        return [randomBST(r, vals), vals[1], vals[3]];
      },
    },
  ],
  mutants: [
    { name: 'returns the root whenever p and q differ', kind: 'logic', fn: (root: (number | null)[]) => root[0] },
    {
      name: 'uses ≥ / ≤ (walks past p or q when one is the ancestor)',
      kind: 'boundary',
      fn: (root: (number | null)[], p: number, q: number) => {
        let cur = toTree(root);
        let last: number | null = null;
        while (cur) {
          last = cur.val;
          if (p >= cur.val && q >= cur.val) cur = cur.right;
          else if (p <= cur.val && q <= cur.val) cur = cur.left;
          else return cur.val;
        }
        return last;
      },
    },
    {
      name: 'returns the deeper of p and q',
      kind: 'logic',
      fn: (root: (number | null)[], p: number, q: number) => {
        const depth = (x: number) => {
          let d = 0;
          let c = toTree(root);
          while (c && c.val !== x) {
            c = x < c.val ? c.left : c.right;
            d++;
          }
          return d;
        };
        return depth(p) >= depth(q) ? p : q;
      },
    },
    {
      name: 'compares only p with the current node',
      kind: 'logic',
      fn: (root: (number | null)[], p: number, q: number) => {
        let cur = toTree(root);
        while (cur) {
          if (p === cur.val || q === cur.val) return cur.val;
          cur = p > cur.val ? cur.right : cur.left;
        }
        return null;
      },
    },
  ],
};

const serialize: JudgeSpec = {
  id: 'serialize-and-deserialize-binary-tree',
  sig: {
    kind: 'roundtrip',
    cls: 'Codec',
    encode: { name: 'serialize', param: { name: 'root', type: 'TreeNode' } },
    decode: { name: 'deserialize', param: { name: 'data', type: 'string' } },
  },
  fromInput: (x) => [x.root],
  ref: (root: (number | null)[]) => fromTree(toTree(root)),
  validate: (root: (number | null)[]) => {
    const vals = bstVals(root);
    if (vals.length > 1e4) return '0 ≤ n ≤ 10⁴';
    if (vals.some((v) => !Number.isInteger(v) || v < -1000 || v > 1000)) return '-1000 ≤ val ≤ 1000';
    return JSON.stringify(fromTree(toTree(root))) === JSON.stringify(root) ? null : 'canonical level order';
  },
  cases: [
    { args: [[]], note: 'empty tree' },
    { args: [[7]], note: 'single node' },
    { args: [[1, null, 2, null, 3]], note: 'right-only chain' },
    { args: [[1, 2, null, 3]], note: 'left-only chain' },
    { args: [[-1000, 1000, -1]], note: 'negative and multi-digit values' },
    { args: [[1, 1, 1, null, 1]], note: 'equal values in different positions' },
    { args: [[0, 0, 0]], note: 'zeros' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 7) : r.int(0, 300);
    const small = r.bool();
    return [i % 10 === 9 ? chainTree(r.ints(Math.min(n, 30), -9, 9), r.pick(['left', 'right', 'zigzag'] as const)) : randomTree(r, n, () => (small ? r.int(-2, 2) : r.int(-1000, 1000)))];
  },
  stress: [
    { note: 'n = 10⁴ random shape', make: (r) => [randomTree(r, 1e4, () => r.int(-1000, 1000))] },
    { note: 'n = 1500 chain (deep recursion)', make: (r) => [chainTree(r.ints(1500, -1000, 1000), 'right')] },
  ],
  mutants: [
    { name: 'drops null markers (pre-order values only, rebuilt as a BST/left chain)', kind: 'logic', fn: (root: (number | null)[]) => chainTree(bstVals(root), 'left') },
    { name: 'single-digit parsing (breaks on negatives / multi-digit values)', kind: 'edge', fn: (root: (number | null)[]) => root.map((v) => (v === null ? null : Math.abs(v) % 10)) },
    { name: 'empty tree serialized as a node with value 0', kind: 'edge', fn: (root: (number | null)[]) => (root.length ? fromTree(toTree(root)) : [0]) },
    { name: 'mirrors the tree (left and right swapped on decode)', kind: 'logic', fn: (root: (number | null)[]) => {
      const m = (n: TNode | null): TNode | null => (n ? { val: n.val, left: m(n.right), right: m(n.left) } : null);
      return fromTree(m(toTree(root)));
    } },
  ],
};
void treeSize;

// ---------------------------------------------------------------------------- NeetCode trees: shared helpers

type Lvl = (number | null)[];

const N = (val: number, left: TNode | null = null, right: TNode | null = null): TNode => ({ val, left, right });

/** Node count, value range and canonical level order (no trailing nulls). */
const treeErr = (root: Lvl, minN: number, maxN: number, lo: number, hi: number): string | null => {
  if (!Array.isArray(root)) return 'tree must be a level-order array';
  const v = bstVals(root);
  if (v.length < minN || v.length > maxN) return `${minN} ≤ n ≤ ${maxN}`;
  if (v.some((x) => !Number.isInteger(x) || x < lo || x > hi)) return `${lo} ≤ val ≤ ${hi}`;
  return JSON.stringify(fromTree(toTree(root))) === JSON.stringify(root) ? null : 'canonical level order';
};

/** Random tree grown by attaching to random free slots; `deep` attaches near the newest nodes (long branches). */
const growTree = (r: Rng, n: number, val: (i: number) => number, deep = false): Lvl => {
  if (n <= 0) return [];
  const root = N(val(0));
  const open: TNode[] = [root];
  for (let i = 1; i < n; i++) {
    const k = deep ? Math.max(0, open.length - 1 - r.int(0, 2)) : r.int(0, open.length - 1);
    const p = open[k];
    const node = N(val(i));
    const sides = (['left', 'right'] as const).filter((s) => !p[s]);
    p[r.pick(sides)] = node;
    if (sides.length === 1) open.splice(k, 1);
    open.push(node);
  }
  return fromTree(root);
};

/** Mixed shapes for small/medium n: random-BST shape, uniform growth, long branches, chains. */
const anyShape = (r: Rng, n: number, val: (i: number) => number): Lvl => {
  const k = r.int(0, 9);
  if (k < 4) return randomTree(r, n, val);
  if (k < 6) return growTree(r, n, val);
  if (k < 8) return growTree(r, n, val, true);
  return chainTree(Array.from({ length: n }, (_, i) => val(i)), r.pick(['left', 'right', 'zigzag'] as const));
};

const allNodes = (t: TNode | null): TNode[] => {
  const out: TNode[] = [];
  const st = t ? [t] : [];
  while (st.length) {
    const n = st.pop()!;
    out.push(n);
    if (n.right) st.push(n.right);
    if (n.left) st.push(n.left);
  }
  return out;
};
const levels = (root: TNode | null): TNode[][] => {
  const out: TNode[][] = [];
  let cur = root ? [root] : [];
  while (cur.length) {
    out.push(cur);
    cur = cur.flatMap((n) => [n.left, n.right].filter((x): x is TNode => !!x));
  }
  return out;
};
const height = (n: TNode | null): number => (n ? 1 + Math.max(height(n.left), height(n.right)) : 0);
const mirror = (n: TNode | null): TNode | null => (n ? N(n.val, mirror(n.right), mirror(n.left)) : null);
const preVals = (t: TNode | null) => allNodes(t).map((n) => n.val);
const inVals = (t: TNode | null): number[] => {
  const out: number[] = [];
  const st: TNode[] = [];
  let cur = t;
  while (cur || st.length) {
    while (cur) {
      st.push(cur);
      cur = cur.left;
    }
    cur = st.pop()!;
    out.push(cur.val);
    cur = cur.right;
  }
  return out;
};
const same = (a: TNode | null, b: TNode | null): boolean =>
  !a || !b ? a === b : a.val === b.val && same(a.left, b.left) && same(a.right, b.right);

/** One small structural/value edit: change a value, drop a leaf, add a leaf, or swap a node's children. */
const tweak = (r: Rng, arr: Lvl, val: () => number, maxN: number): Lvl => {
  const t = toTree(arr);
  if (!t) return [val()];
  const ns = allNodes(t);
  const k = r.int(0, 3);
  if (k === 0) r.pick(ns).val = val();
  else if (k === 1) {
    const leaves = ns.filter((n) => !n.left && !n.right);
    const leaf = r.pick(leaves);
    if (leaf === t) return [];
    for (const n of ns) {
      if (n.left === leaf) n.left = null;
      if (n.right === leaf) n.right = null;
    }
  } else if (k === 2 && ns.length < maxN) {
    const p = r.pick(ns.filter((n) => !n.left || !n.right));
    if (!p.left && (!p.right || r.bool())) p.left = N(val());
    else p.right = N(val());
  } else {
    const p = r.pick(ns);
    [p.left, p.right] = [p.right, p.left];
  }
  return fromTree(t);
};

// ---------------------------------------------------------------------------- invert-binary-tree

const invertTree: JudgeSpec = {
  id: 'invert-binary-tree',
  sig: { kind: 'fn', fn: 'invertTree', params: [{ name: 'root', type: 'TreeNode' }], ret: 'TreeNode' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => fromTree(mirror(toTree(root))),
  validate: (root: Lvl) => treeErr(root, 0, 100, -100, 100),
  cases: [
    { args: [[]], note: 'empty tree' },
    { args: [[1]], note: 'single node' },
    { args: [[1, 2]], note: 'only a left child (must move to the right)' },
    { args: [[1, null, 2]], note: 'only a right child' },
    { args: [[1, 2, 3, 4, null, null, 5]], note: 'children missing on different sides deeper down' },
    { args: [chainTree([1, 2, 3, 4, 5, 6], 'zigzag')], note: 'zig-zag chain' },
    { args: [[-100, 100, 0, null, -1]], note: 'extreme and negative values' },
    { args: [[3, 3, 3, 3, null, null, 3]], note: 'equal values, asymmetric shape' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 8) : r.int(0, 100);
    const w = r.pick([2, 100]);
    return [anyShape(r, n, () => r.int(-w, w))];
  },
  stress: [
    { note: 'n = 100 random shape', make: (r) => [randomTree(r, 100, () => r.int(-100, 100))] },
    { note: 'n = 100 zig-zag chain', make: (r) => [chainTree(r.ints(100, -100, 100), 'zigzag')] },
  ],
  mutants: [
    {
      name: 'swaps the children of the root only',
      kind: 'logic',
      fn: (root: Lvl) => {
        const t = toTree(root);
        if (t) [t.left, t.right] = [t.right, t.left];
        return fromTree(t);
      },
    },
    {
      name: 'only swaps when both children exist',
      kind: 'edge',
      fn: (root: Lvl) => {
        const f = (n: TNode | null): void => {
          if (!n) return;
          if (n.left && n.right) [n.left, n.right] = [n.right, n.left];
          f(n.left);
          f(n.right);
        };
        const t = toTree(root);
        f(t);
        return fromTree(t);
      },
    },
    {
      name: 'overwrites left before saving it (left = invert(right); right = invert(left))',
      kind: 'logic',
      fn: (root: Lvl) => {
        const f = (n: TNode | null): TNode | null => {
          if (!n) return null;
          n.left = f(n.right);
          n.right = f(n.left);
          return n;
        };
        return fromTree(f(toTree(root)));
      },
    },
    {
      name: 'reverses the values on each level but keeps the shape',
      kind: 'logic',
      fn: (root: Lvl) => {
        const t = toTree(root);
        for (const lv of levels(t)) {
          const vs = lv.map((n) => n.val).reverse();
          lv.forEach((n, i) => (n.val = vs[i]));
        }
        return fromTree(t);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- maximum-depth-of-binary-tree

const maxDepth: JudgeSpec = {
  id: 'maximum-depth-of-binary-tree',
  sig: { kind: 'fn', fn: 'maxDepth', params: [{ name: 'root', type: 'TreeNode' }], ret: 'int' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => levels(toTree(root)).length,
  validate: (root: Lvl) => treeErr(root, 0, 1e4, -100, 100),
  cases: [
    { args: [[]], note: 'empty tree has depth 0' },
    { args: [[0]], note: 'single node' },
    { args: [[1, 2]], note: 'only a left child' },
    { args: [[1, 2, 3, null, null, 4, null, null, 5]], note: 'deepest leaf is in the right subtree via left children' },
    { args: [[1, 2, 3, 4]], note: 'left side deeper' },
    { args: [chainTree([-100, 100, -1, 0, 1], 'left')], note: 'left chain' },
    { args: [[1, 2, 3, 4, 5, 6, 7]], note: 'perfect tree' },
  ],
  gen: (r, i) => [anyShape(r, i < 40 ? r.size(0, 8) : r.int(0, 300), () => r.int(-100, 100))],
  stress: [
    { note: 'n = 10⁴ random shape', make: (r) => [randomTree(r, 1e4, () => r.int(-100, 100))] },
    { note: 'n = 1500 chain (deep recursion)', make: (r) => [chainTree(r.ints(1500, -100, 100), 'right')] },
  ],
  mutants: [
    { name: 'counts edges instead of nodes', kind: 'off-by-one', fn: (root: Lvl) => Math.max(0, levels(toTree(root)).length - 1) },
    {
      name: 'takes min instead of max of the children',
      kind: 'logic',
      fn: (root: Lvl) => {
        const f = (n: TNode | null): number => (n ? 1 + Math.min(f(n.left), f(n.right)) : 0);
        return f(toTree(root));
      },
    },
    {
      name: 'follows left children only',
      kind: 'logic',
      fn: (root: Lvl) => {
        let d = 0;
        for (let c = toTree(root); c; c = c.left) d++;
        return d;
      },
    },
    { name: 'assumes a complete tree: ⌊log₂ n⌋ + 1', kind: 'logic', fn: (root: Lvl) => { const n = bstVals(root).length; return n ? Math.floor(Math.log2(n)) + 1 : 0; } },
  ],
};

// ---------------------------------------------------------------------------- diameter-of-binary-tree

const diameter: JudgeSpec = {
  id: 'diameter-of-binary-tree',
  sig: { kind: 'fn', fn: 'diameterOfBinaryTree', params: [{ name: 'root', type: 'TreeNode' }], ret: 'int' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => {
    let best = 0;
    const h = (n: TNode | null): number => {
      if (!n) return 0;
      const l = h(n.left);
      const r = h(n.right);
      best = Math.max(best, l + r);
      return 1 + Math.max(l, r);
    };
    h(toTree(root));
    return best;
  },
  validate: (root: Lvl) => treeErr(root, 1, 1e4, -100, 100),
  cases: [
    { args: [[1]], note: 'single node: 0 edges' },
    { args: [[1, null, 2]], note: 'two nodes' },
    { args: [chainTree([1, 2, 3, 4, 5], 'zigzag')], note: 'chain: no node has two children' },
    {
      args: [fromTree(N(1, N(2, toTree(chainTree([3, 4, 5, 6], 'left')), toTree(chainTree([7, 8, 9, 10], 'right'))), N(11)))],
      note: 'longest path bends inside the left subtree, not at the root',
    },
    { args: [[1, 2, 3, 4, 5, null, null, 6, null, null, 7]], note: 'path through the root is the longest' },
  ],
  gen: (r, i) => [anyShape(r, i < 40 ? r.size(1, 8) : r.int(1, 300), () => r.int(-100, 100))],
  stress: [
    { note: 'n = 10⁴ random shape', make: (r) => [randomTree(r, 1e4, () => r.int(-100, 100))] },
    { note: 'n = 1500 zig-zag chain', make: (r) => [chainTree(r.ints(1500, -100, 100), 'zigzag')] },
  ],
  mutants: [
    { name: 'only the path through the root', kind: 'logic', fn: (root: Lvl) => { const t = toTree(root)!; return height(t.left) + height(t.right); } },
    {
      name: 'counts nodes instead of edges',
      kind: 'off-by-one',
      fn: (root: Lvl) => {
        let best = 0;
        const h = (n: TNode | null): number => {
          if (!n) return 0;
          const l = h(n.left);
          const r = h(n.right);
          best = Math.max(best, l + r + 1);
          return 1 + Math.max(l, r);
        };
        h(toTree(root));
        return best;
      },
    },
    {
      name: 'only updates the answer at nodes with two children',
      kind: 'edge',
      fn: (root: Lvl) => {
        let best = 0;
        const h = (n: TNode | null): number => {
          if (!n) return 0;
          const l = h(n.left);
          const r = h(n.right);
          if (n.left && n.right) best = Math.max(best, l + r);
          return 1 + Math.max(l, r);
        };
        h(toTree(root));
        return best;
      },
    },
    {
      name: 'returns the bent path (left + right) to the parent instead of the height',
      kind: 'logic',
      fn: (root: Lvl) => {
        let best = 0;
        const h = (n: TNode | null): number => {
          if (!n) return 0;
          const l = h(n.left);
          const r = h(n.right);
          best = Math.max(best, l + r);
          return 1 + l + r;
        };
        h(toTree(root));
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- balanced-binary-tree

/** Random AVL-shaped tree of exact height h (children heights h-1/h-1 or h-1/h-2). */
const avl = (r: Rng, h: number, val: () => number, sparse = 0.5): TNode | null => {
  if (h <= 0) return null;
  const [a, b] = r.next() < sparse ? (r.bool() ? [h - 1, h - 2] : [h - 2, h - 1]) : [h - 1, h - 1];
  return N(val(), avl(r, a, val, sparse), avl(r, b, val, sparse));
};
const fib = (h: number): TNode | null => (h <= 0 ? null : N(h, fib(h - 1), fib(h - 2)));
const balancedH = (n: TNode | null): number => {
  if (!n) return 0;
  const l = balancedH(n.left);
  if (l < 0) return -1;
  const r = balancedH(n.right);
  if (r < 0) return -1;
  return Math.abs(l - r) > 1 ? -1 : 1 + Math.max(l, r);
};

const isBalanced: JudgeSpec = {
  id: 'balanced-binary-tree',
  sig: { kind: 'fn', fn: 'isBalanced', params: [{ name: 'root', type: 'TreeNode' }], ret: 'bool' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => balancedH(toTree(root)) >= 0,
  validate: (root: Lvl) => treeErr(root, 0, 5000, -1e4, 1e4),
  cases: [
    { args: [[]], note: 'empty tree is balanced' },
    { args: [[1]], note: 'single node' },
    { args: [[1, 2]], note: 'one child: heights 1 vs 0' },
    { args: [[1, 2, 2, 3, null, null, 3, 4, null, null, 4]], note: 'root balanced, but both children are not' },
    { args: [[1, 2, null, null, 3, null, 4]], note: 'unbalanced left subtree, root difference looks like 1 with a -1 sentinel' },
    { args: [fromTree(fib(5))], note: 'balanced (Fibonacci) tree whose leaves differ in depth by 2' },
    { args: [[1, 2, 3, 4, 5]], note: 'balanced by height though subtree sizes differ' },
    { args: [[1, 2, 3, 4, 5, null, null, 6]], note: 'height difference of 2 at the root' },
  ],
  gen: (r, i) => {
    const v = () => r.int(-1e4, 1e4);
    if (i % 2) return [anyShape(r, i < 40 ? r.size(0, 8) : r.int(0, 200), v)];
    let t = fromTree(avl(r, i < 40 ? r.int(1, 4) : r.int(4, 8), v, r.pick([0.3, 0.6, 0.9])));
    if (r.bool(0.4)) t = tweak(r, t, v, 5000);
    return [t];
  },
  stress: [
    {
      note: 'large balanced (AVL-shaped) tree, ≤ 5000 nodes',
      make: (r) => {
        for (;;) {
          const t = fromTree(avl(r, 13, () => r.int(-1e4, 1e4), 0.85));
          if (bstVals(t).length <= 5000) return [t];
        }
      },
    },
    { note: 'n = 1500 chain', make: (r) => [chainTree(r.ints(1500, -1e4, 1e4), 'left')] },
  ],
  mutants: [
    { name: 'checks the height difference at the root only', kind: 'logic', fn: (root: Lvl) => { const t = toTree(root); return !t || Math.abs(height(t.left) - height(t.right)) <= 1; } },
    {
      name: 'compares the deepest and the shallowest leaf',
      kind: 'logic',
      fn: (root: Lvl) => {
        const ls = levels(toTree(root));
        if (!ls.length) return true;
        const first = ls.findIndex((lv) => lv.some((n) => !n.left && !n.right));
        return ls.length - 1 - first <= 1;
      },
    },
    {
      name: 'does not propagate the -1 (unbalanced) result from the left subtree',
      kind: 'logic',
      fn: (root: Lvl) => {
        const h = (n: TNode | null): number => {
          if (!n) return 0;
          const l = h(n.left);
          const r = h(n.right);
          if (r < 0 || Math.abs(l - r) > 1) return -1;
          return 1 + Math.max(l, r);
        };
        return h(toTree(root)) >= 0;
      },
    },
    {
      name: 'compares subtree sizes instead of heights',
      kind: 'logic',
      fn: (root: Lvl) => {
        let ok = true;
        const sz = (n: TNode | null): number => {
          if (!n) return 0;
          const l = sz(n.left);
          const r = sz(n.right);
          if (Math.abs(l - r) > 1) ok = false;
          return 1 + l + r;
        };
        sz(toTree(root));
        return ok;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- same-tree

const sameTree: JudgeSpec = {
  id: 'same-tree',
  sig: { kind: 'fn', fn: 'isSameTree', params: [{ name: 'p', type: 'TreeNode' }, { name: 'q', type: 'TreeNode' }], ret: 'bool' },
  fromInput: (x) => [x.p, x.q],
  ref: (p: Lvl, q: Lvl) => same(toTree(p), toTree(q)),
  validate: (p: Lvl, q: Lvl) => treeErr(p, 0, 100, -1e4, 1e4) ?? treeErr(q, 0, 100, -1e4, 1e4),
  cases: [
    { args: [[], []], note: 'both empty' },
    { args: [[1], []], note: 'second tree empty' },
    { args: [[], [0]], note: 'first tree empty' },
    { args: [[1, 2], [2, null, 1]], note: 'same in-order values, different shape' },
    { args: [[1, 2, 3], [1, 2, 3, 4]], note: 'one extra leaf' },
    { args: [[5, 5, 5, 5], [5, 5, 5, null, 5]], note: 'equal values, leaf on the other side' },
    { args: [[-10000, 10000], [-10000, 10000]], note: 'extreme values, identical' },
    { args: [[1, 2, 3], [1, 3, 2]], note: 'children swapped' },
  ],
  gen: (r, i) => {
    const w = r.pick([1, 3, 1e4]);
    const v = () => r.int(-w, w);
    const p = anyShape(r, i < 40 ? r.size(0, 6) : r.int(0, 100), v);
    const k = r.int(0, 9);
    return [p, k < 4 ? [...p] : k < 9 ? tweak(r, p, v, 100) : anyShape(r, r.size(0, 6), v)];
  },
  stress: [
    { note: 'two identical n = 100 random trees', make: (r) => { const t = randomTree(r, 100, () => r.int(-1e4, 1e4)); return [t, [...t]]; } },
    { note: 'two identical n = 100 chains', make: (r) => { const t = chainTree(r.ints(100, -1e4, 1e4), 'zigzag'); return [t, [...t]]; } },
  ],
  mutants: [
    { name: 'compares in-order value lists', kind: 'logic', fn: (p: Lvl, q: Lvl) => JSON.stringify(inVals(toTree(p))) === JSON.stringify(inVals(toTree(q))) },
    { name: 'compares level-order values without null markers', kind: 'logic', fn: (p: Lvl, q: Lvl) => JSON.stringify(bstVals(p)) === JSON.stringify(bstVals(q)) },
    { name: 'compares pre-order values without null markers', kind: 'logic', fn: (p: Lvl, q: Lvl) => JSON.stringify(preVals(toTree(p))) === JSON.stringify(preVals(toTree(q))) },
    {
      name: 'returns true when only one side is missing',
      kind: 'edge',
      fn: (p: Lvl, q: Lvl) => {
        const f = (a: TNode | null, b: TNode | null): boolean => (!a || !b ? true : a.val === b.val && f(a.left, b.left) && f(a.right, b.right));
        return f(toTree(p), toTree(q));
      },
    },
  ],
};

// ---------------------------------------------------------------------------- subtree-of-another-tree

const subtree: JudgeSpec = {
  id: 'subtree-of-another-tree',
  sig: { kind: 'fn', fn: 'isSubtree', params: [{ name: 'root', type: 'TreeNode' }, { name: 'subRoot', type: 'TreeNode' }], ret: 'bool' },
  fromInput: (x) => [x.root, x.subRoot],
  ref: (root: Lvl, sub: Lvl) => {
    const s = toTree(sub);
    return allNodes(toTree(root)).some((n) => same(n, s));
  },
  validate: (root: Lvl, sub: Lvl) => treeErr(root, 1, 2000, -1e4, 1e4) ?? treeErr(sub, 1, 1000, -1e4, 1e4),
  cases: [
    { args: [[1], [1]], note: 'single equal nodes' },
    { args: [[12], [2]], note: 'value 2 is a suffix of 12 (string serialization without a leading delimiter)' },
    { args: [[-2], [2]], note: 'negative value contains the digit' },
    { args: [[1, 2, 3], [1, 2]], note: 'sub matches at the root but root has extra descendants' },
    { args: [[1, 2, 3], [2, 3]], note: 'pre-order values match without null markers, shapes differ' },
    { args: [[3, 4, 4, 1, null, 1, 2], [4, 1, 2]], note: 'first node with a matching value is not the match' },
    { args: [chainTree([2, 2, 2, 2, 3], 'left'), chainTree([2, 2, 3], 'left')], note: 'duplicate values along a chain, match at the bottom' },
    { args: [[1, 1], [1]], note: 'match is a leaf with the root value' },
  ],
  gen: (r, i) => {
    const w = r.pick([0, 1, 2, 1e4]);
    const v = () => r.int(-w, w);
    const root = anyShape(r, i < 40 ? r.int(1, 8) : r.int(1, 400), v);
    const ns = allNodes(toTree(root));
    const k = r.int(0, 9);
    let sub = k < 4 ? fromTree(r.pick(ns)) : k < 8 ? tweak(r, fromTree(r.pick(ns)), v, 1000) : anyShape(r, r.int(1, 5), v);
    if (!sub.length) sub = [v()];
    return [root, sub];
  },
  stress: [
    { note: '2000 equal values vs a 1000-node tree of the same value', make: (r) => [randomTree(r, 2000, () => 1), randomTree(r, 1000, () => 1)] },
    {
      note: '2000 nodes with values 0/1, sub is its largest subtree ≤ 1000 nodes',
      make: (r) => {
        const root = randomTree(r, 2000, () => r.int(0, 1));
        const sz = (n: TNode | null): number => (n ? 1 + sz(n.left) + sz(n.right) : 0);
        let best: TNode | null = null;
        let bs = 0;
        for (const n of allNodes(toTree(root))) {
          const s = sz(n);
          if (s <= 1000 && s > bs) [best, bs] = [n, s];
        }
        return [root, fromTree(best)];
      },
    },
  ],
  mutants: [
    {
      name: 'ignores extra descendants below the matched shape',
      kind: 'logic',
      fn: (root: Lvl, sub: Lvl) => {
        const f = (a: TNode | null, b: TNode | null): boolean => (!b ? true : !a ? false : a.val === b.val && f(a.left, b.left) && f(a.right, b.right));
        const s = toTree(sub);
        return allNodes(toTree(root)).some((n) => f(n, s));
      },
    },
    { name: 'substring of pre-order values without null markers', kind: 'logic', fn: (root: Lvl, sub: Lvl) => preVals(toTree(root)).join(',').includes(preVals(toTree(sub)).join(',')) },
    {
      name: 'serializes with null markers but no leading delimiter (12 contains 2)',
      kind: 'edge',
      fn: (root: Lvl, sub: Lvl) => {
        const ser = (n: TNode | null): string => (n ? `${n.val},${ser(n.left)},${ser(n.right)}` : '#');
        return ser(toTree(root)).includes(ser(toTree(sub)));
      },
    },
    {
      name: 'only compares at the first node whose value matches',
      kind: 'logic',
      fn: (root: Lvl, sub: Lvl) => {
        const s = toTree(sub)!;
        const hit = allNodes(toTree(root)).find((n) => n.val === s.val);
        return !!hit && same(hit, s);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- binary-tree-level-order-traversal

const levelOrder: JudgeSpec = {
  id: 'binary-tree-level-order-traversal',
  sig: { kind: 'fn', fn: 'levelOrder', params: [{ name: 'root', type: 'TreeNode' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => levels(toTree(root)).map((lv) => lv.map((n) => n.val)),
  validate: (root: Lvl) => treeErr(root, 0, 2000, -1000, 1000),
  cases: [
    { args: [[]], note: 'empty tree → []' },
    { args: [[1]], note: 'single node' },
    { args: [[1, 2]], note: 'only a left child' },
    { args: [[1, null, 2]], note: 'only a right child' },
    { args: [[1, 2, 3, 4, null, null, 5]], note: 'a level spans both subtrees with gaps' },
    { args: [chainTree([1, 2, 3, 4, 5], 'zigzag')], note: 'zig-zag chain' },
    { args: [[0, -1000, 1000, 7, 7, 7, 7]], note: 'extreme and repeated values' },
  ],
  gen: (r, i) => {
    const w = r.pick([3, 1000]);
    return [anyShape(r, i < 40 ? r.size(0, 8) : r.int(0, 300), () => r.int(-w, w))];
  },
  stress: [
    { note: 'n = 2000 random shape', make: (r) => [randomTree(r, 2000, () => r.int(-1000, 1000))] },
    { note: 'n = 1500 chain', make: (r) => [chainTree(r.ints(1500, -1000, 1000), 'zigzag')] },
  ],
  mutants: [
    { name: 'right child before left child', kind: 'logic', fn: (root: Lvl) => levels(toTree(root)).map((lv) => lv.map((n) => n.val).reverse()) },
    { name: 'zig-zag order (reverses every other level)', kind: 'logic', fn: (root: Lvl) => levels(toTree(root)).map((lv, d) => (d % 2 ? lv.map((n) => n.val).reverse() : lv.map((n) => n.val))) },
    {
      name: 'groups the level-order array by heap indices (2^k per level)',
      kind: 'logic',
      fn: (root: Lvl) => {
        const out: number[][] = [];
        for (let s = 0, w = 1; s < root.length; s += w, w *= 2) {
          const g = bstVals(root.slice(s, s + w));
          if (g.length) out.push(g);
        }
        return out;
      },
    },
    {
      name: 're-reads the queue size inside the loop (levels merge)',
      kind: 'off-by-one',
      fn: (root: Lvl) => {
        const t = toTree(root);
        const q: TNode[] = t ? [t] : [];
        let head = 0;
        const out: number[][] = [];
        while (head < q.length) {
          const lv: number[] = [];
          for (let i = 0; i < q.length - head; i++) {
            const n = q[head++];
            lv.push(n.val);
            if (n.left) q.push(n.left);
            if (n.right) q.push(n.right);
          }
          out.push(lv);
        }
        return out;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- binary-tree-right-side-view

const rightSide: JudgeSpec = {
  id: 'binary-tree-right-side-view',
  sig: { kind: 'fn', fn: 'rightSideView', params: [{ name: 'root', type: 'TreeNode' }], ret: 'List<int>' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => levels(toTree(root)).map((lv) => lv[lv.length - 1].val),
  validate: (root: Lvl) => treeErr(root, 0, 100, -100, 100),
  cases: [
    { args: [[]], note: 'empty tree → []' },
    { args: [[1]], note: 'single node' },
    { args: [[1, 2]], note: 'only a left child is visible' },
    { args: [[1, 2, 3, null, 4]], note: 'deeper level visible from the left subtree' },
    { args: [[1, 2, 3, null, null, 4, null, null, 5]], note: 'right subtree turns left' },
    { args: [chainTree([5, -100, 100, 0], 'zigzag')], note: 'zig-zag chain' },
    { args: [[1, 2, 3, 4, 5, 6, 7, 8]], note: 'only the last level comes from the far left' },
  ],
  gen: (r, i) => [anyShape(r, i < 40 ? r.size(0, 8) : r.int(0, 100), () => r.int(-100, 100))],
  stress: [
    { note: 'n = 100 random shape', make: (r) => [randomTree(r, 100, () => r.int(-100, 100))] },
    { note: 'n = 100 long left branch', make: (r) => [growTree(r, 100, () => r.int(-100, 100), true)] },
  ],
  mutants: [
    {
      name: 'follows right children only',
      kind: 'logic',
      fn: (root: Lvl) => {
        const out: number[] = [];
        for (let c = toTree(root); c; c = c.right) out.push(c.val);
        return out;
      },
    },
    { name: 'first node of each level (left view)', kind: 'logic', fn: (root: Lvl) => levels(toTree(root)).map((lv) => lv[0].val) },
    {
      name: 'walks one path: right child if any, else left',
      kind: 'greedy',
      fn: (root: Lvl) => {
        const out: number[] = [];
        for (let c = toTree(root); c; c = c.right ?? c.left) out.push(c.val);
        return out;
      },
    },
    {
      name: 'last non-null of each heap-index group of the level-order array',
      kind: 'logic',
      fn: (root: Lvl) => {
        const out: number[] = [];
        for (let s = 0, w = 1; s < root.length; s += w, w *= 2) {
          const g = bstVals(root.slice(s, s + w));
          if (g.length) out.push(g[g.length - 1]);
        }
        return out;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- count-good-nodes-in-binary-tree

const goodNodes: JudgeSpec = {
  id: 'count-good-nodes-in-binary-tree',
  sig: { kind: 'fn', fn: 'goodNodes', params: [{ name: 'root', type: 'TreeNode' }], ret: 'int' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => {
    const t = toTree(root);
    let cnt = 0;
    const st: [TNode, number][] = t ? [[t, -Infinity]] : [];
    while (st.length) {
      const [n, mx] = st.pop()!;
      if (n.val >= mx) cnt++;
      const m = Math.max(mx, n.val);
      if (n.left) st.push([n.left, m]);
      if (n.right) st.push([n.right, m]);
    }
    return cnt;
  },
  validate: (root: Lvl) => treeErr(root, 1, 1e5, -1e4, 1e4),
  cases: [
    { args: [[-5]], note: 'single negative root is good' },
    { args: [[2, 2, 2]], note: 'equal values count as good' },
    { args: [[3, 1, null, 2]], note: 'larger than its parent but not than the root' },
    { args: [[5, 9, 1, null, null, 6]], note: 'a big value in the left subtree must not affect the right one' },
    { args: [[-1, -2, -3, -1, -1, -10000, 10000]], note: 'all negative except one' },
    { args: [chainTree([1, 2, 2, 3, 1, 4], 'right')], note: 'non-decreasing chain with one dip' },
  ],
  gen: (r, i) => {
    const w = r.pick([2, 10, 1e4]);
    return [anyShape(r, i < 40 ? r.size(1, 8) : r.int(1, 500), () => r.int(-w, w))];
  },
  stress: [
    { note: 'n = 10⁵ random shape', make: (r) => [randomTree(r, 1e5, () => r.int(-1e4, 1e4))] },
    { note: 'n = 1500 non-decreasing chain', make: (r) => [chainTree(r.ints(1500, -1e4, 1e4).sort((a, b) => a - b), 'zigzag')] },
  ],
  mutants: [
    {
      name: 'strict > (equal values not good)',
      kind: 'boundary',
      fn: (root: Lvl) => {
        const f = (n: TNode | null, mx: number): number => (n ? (n.val > mx ? 1 : 0) + f(n.left, Math.max(mx, n.val)) + f(n.right, Math.max(mx, n.val)) : 0);
        const t = toTree(root)!;
        return 1 + f(t.left, t.val) + f(t.right, t.val);
      },
    },
    {
      name: 'compares with the parent only',
      kind: 'logic',
      fn: (root: Lvl) => {
        const f = (n: TNode | null, p: number): number => (n ? (n.val >= p ? 1 : 0) + f(n.left, n.val) + f(n.right, n.val) : 0);
        const t = toTree(root)!;
        return f(t, t.val);
      },
    },
    {
      name: 'starts with max = 0 (negative values never good)',
      kind: 'edge',
      fn: (root: Lvl) => {
        const f = (n: TNode | null, mx: number): number => (n ? (n.val >= mx ? 1 : 0) + f(n.left, Math.max(mx, n.val)) + f(n.right, Math.max(mx, n.val)) : 0);
        return f(toTree(root), 0);
      },
    },
    {
      name: 'one shared running max (not restored between branches)',
      kind: 'logic',
      fn: (root: Lvl) => {
        let mx = -Infinity;
        let cnt = 0;
        for (const n of allNodes(toTree(root))) {
          if (n.val >= mx) cnt++;
          mx = Math.max(mx, n.val);
        }
        return cnt;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- validate-binary-search-tree

const I32 = { lo: -2147483648, hi: 2147483647 };
const validBST = (root: Lvl, lo: number, hi: number, strict = true) => {
  const t = toTree(root);
  const st: [TNode, number, number][] = t ? [[t, lo, hi]] : [];
  while (st.length) {
    const [n, a, b] = st.pop()!;
    if (strict ? !(n.val > a && n.val < b) : !(n.val >= a && n.val <= b)) return false;
    if (n.left) st.push([n.left, a, n.val]);
    if (n.right) st.push([n.right, n.val, b]);
  }
  return true;
};

const validateBST: JudgeSpec = {
  id: 'validate-binary-search-tree',
  sig: { kind: 'fn', fn: 'isValidBST', params: [{ name: 'root', type: 'TreeNode' }], ret: 'bool' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => validBST(root, -Infinity, Infinity),
  validate: (root: Lvl) => treeErr(root, 1, 1e4, I32.lo, I32.hi),
  cases: [
    { args: [[I32.hi]], note: 'single node with value 2³¹−1' },
    { args: [[I32.lo]], note: 'single node with value −2³¹' },
    { args: [[I32.lo, null, I32.hi]], note: 'both 32-bit extremes, valid' },
    { args: [[I32.hi, I32.lo, null, null, I32.hi]], note: 'duplicate of 2³¹−1 deep in the left subtree' },
    { args: [[1, 1]], note: 'equal value as left child' },
    { args: [[1, null, 1]], note: 'equal value as right child' },
    { args: [[10, 5, 15, null, null, 6, 20]], note: 'right subtree holds a value smaller than the root' },
    { args: [[3, 1, 5, 0, 2, 4, 6, null, null, null, 3]], note: 'grandchild equals the root' },
    { args: [[0, -1]], note: 'zero and negative' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(1, 300);
    const mode = r.int(0, 2);
    const [lo, hi] = mode === 0 ? [0, 2 * n] : mode === 1 ? [-5, n + 5] : [I32.lo, I32.hi];
    const sorted = r.distinct(n, lo, hi).sort((a, b) => a - b);
    if (mode === 2 && r.bool()) sorted[0] = lo;
    if (mode === 2 && n > 1 && r.bool()) sorted[n - 1] = hi;
    const k = r.int(0, 9);
    const base = k < 8 ? randomBST(r, sorted) : k < 9 ? chainTree(sorted, 'right') : chainTree([...sorted].reverse(), 'left');
    if (r.bool(0.45)) return [base];
    const t = toTree(base)!;
    const ns = allNodes(t);
    const a = r.pick(ns);
    const b = r.pick(ns);
    const op = r.int(0, 3);
    if (op === 0) [a.val, b.val] = [b.val, a.val];
    else if (op === 1) a.val = b.val;
    else if (op === 2) a.val = r.int(lo, hi);
    else a.val = Math.min(hi, Math.max(lo, b.val + r.pick([-1, 1])));
    return [fromTree(t)];
  },
  stress: [
    {
      note: 'n = 10⁴ valid BST over the full 32-bit range',
      make: (r) => {
        const s = r.distinct(1e4, I32.lo, I32.hi).sort((a, b) => a - b);
        s[0] = I32.lo;
        s[s.length - 1] = I32.hi;
        return [randomBST(r, s)];
      },
    },
    { note: 'n = 1500 ascending right chain ending at 2³¹−1', make: (r) => { const s = r.distinct(1500, 0, I32.hi).sort((a, b) => a - b); s[1499] = I32.hi; return [chainTree(s, 'right')]; } },
  ],
  mutants: [
    {
      name: 'only compares each node with its direct children',
      kind: 'logic',
      fn: (root: Lvl) => allNodes(toTree(root)).every((n) => (!n.left || n.left.val < n.val) && (!n.right || n.right.val > n.val)),
    },
    { name: 'allows equal values (≤ instead of <)', kind: 'boundary', fn: (root: Lvl) => validBST(root, -Infinity, Infinity, false) },
    { name: 'uses INT_MIN / INT_MAX as exclusive bounds', kind: 'overflow', fn: (root: Lvl) => validBST(root, I32.lo, I32.hi) },
    {
      name: 'in-order check with prev initialised to INT_MIN',
      kind: 'overflow',
      fn: (root: Lvl) => {
        let prev = I32.lo;
        for (const v of inVals(toTree(root))) {
          if (v <= prev) return false;
          prev = v;
        }
        return true;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- kth-smallest-element-in-a-bst

const kthSmallest: JudgeSpec = {
  id: 'kth-smallest-element-in-a-bst',
  sig: { kind: 'fn', fn: 'kthSmallest', params: [{ name: 'root', type: 'TreeNode' }, { name: 'k', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.root, x.k],
  ref: (root: Lvl, k: number) => inVals(toTree(root))[k - 1],
  validate: (root: Lvl, k: number) => {
    const e = treeErr(root, 1, 1e4, 0, 1e4);
    if (e) return e;
    if (!validBST(root, -Infinity, Infinity)) return 'must be a valid BST';
    return Number.isInteger(k) && k >= 1 && k <= bstVals(root).length ? null : '1 ≤ k ≤ n';
  },
  cases: [
    { args: [[1], 1], note: 'single node' },
    { args: [[2, 1], 1], note: 'k = 1 is the left child' },
    { args: [[2, 1], 2], note: 'k = n is the root' },
    { args: [[1, null, 2], 2], note: 'k = n is a right leaf' },
    { args: [[0, null, 10000], 1], note: 'value 0 at the root' },
    { args: [[4, 2, 6, 1, 3, 5, 7], 4], note: 'middle element is the root' },
    { args: [chainTree([5, 4, 3, 2, 1], 'left'), 2], note: 'left chain' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(1, 500);
    const vals = r.distinct(n, 0, r.bool() ? Math.min(1e4, 2 * n + 3) : 1e4).sort((a, b) => a - b);
    const c = r.int(0, 9);
    const root = c < 8 ? randomBST(r, vals) : c < 9 ? chainTree(vals, 'right') : chainTree([...vals].reverse(), 'left');
    return [root, r.pick([1, n, r.int(1, n)])];
  },
  stress: [
    { note: 'n = 10⁴, k = n', make: (r) => [randomBST(r, Array.from({ length: 1e4 }, (_, i) => i + 1)), 1e4] },
    { note: 'n = 1500 left chain, k = n', make: (r) => [chainTree(r.distinct(1500, 0, 1e4).sort((a, b) => b - a), 'left'), 1500] },
  ],
  mutants: [
    { name: '0/1-index slip: returns the (k+1)-th smallest', kind: 'off-by-one', fn: (root: Lvl, k: number) => inVals(toTree(root))[k] ?? -1 },
    { name: 'k-th node in pre-order', kind: 'logic', fn: (root: Lvl, k: number) => preVals(toTree(root))[k - 1] },
    { name: 'k-th largest (reverse in-order)', kind: 'logic', fn: (root: Lvl, k: number) => inVals(toTree(root)).reverse()[k - 1] },
    { name: 'k-th value of the level-order array', kind: 'logic', fn: (root: Lvl, k: number) => bstVals(root)[k - 1] },
  ],
};

// ---------------------------------------------------------------------------- construct-binary-tree-from-preorder-and-inorder-traversal

const buildTree: JudgeSpec = {
  id: 'construct-binary-tree-from-preorder-and-inorder-traversal',
  sig: {
    kind: 'fn',
    fn: 'buildTree',
    params: [{ name: 'preorder', type: 'int[]' }, { name: 'inorder', type: 'int[]' }],
    ret: 'TreeNode',
  },
  fromInput: (x) => [x.preorder, x.inorder],
  ref: (pre: number[], ino: number[]) => {
    const pos = new Map(ino.map((v, i) => [v, i]));
    let p = 0;
    const go = (lo: number, hi: number): TNode | null => {
      if (lo > hi) return null;
      const v = pre[p++];
      const m = pos.get(v)!;
      const left = go(lo, m - 1);
      const right = go(m + 1, hi);
      return N(v, left, right);
    };
    return fromTree(go(0, ino.length - 1));
  },
  validate: (pre: number[], ino: number[]) => {
    if (pre.length < 1 || pre.length > 3000 || ino.length !== pre.length) return '1 ≤ n ≤ 3000, equal lengths';
    if ([...pre, ...ino].some((v) => !Number.isInteger(v) || v < -3000 || v > 3000)) return '-3000 ≤ val ≤ 3000';
    if (new Set(pre).size !== pre.length) return 'values are unique';
    const pos = new Map(ino.map((v, i) => [v, i]));
    if (pos.size !== ino.length || pre.some((v) => !pos.has(v))) return 'same set of values';
    let p = 0;
    let ok = true;
    const go = (lo: number, hi: number): TNode | null => {
      if (lo > hi || !ok) return null;
      const v = pre[p++];
      const m = pos.get(v)!;
      if (m < lo || m > hi) {
        ok = false;
        return null;
      }
      return N(v, go(lo, m - 1), go(m + 1, hi));
    };
    go(0, ino.length - 1);
    return ok && p === pre.length ? null : 'preorder and inorder of the same tree';
  },
  cases: [
    { args: [[1], [1]], note: 'single node' },
    { args: [[1, 2], [1, 2]], note: 'only a right child' },
    { args: [[1, 2], [2, 1]], note: 'only a left child' },
    { args: [[2, 1, 3], [1, 2, 3]], note: 'BST-looking full tree' },
    { args: [[1, 2, 3], [2, 1, 3]], note: 'not a BST (values not ordered)' },
    { args: [[-3000, 3000, 0, 5], [3000, -3000, 5, 0]], note: 'extreme values, right child has a left child' },
    { args: [[4, 1, 2, 3, 5], [1, 2, 3, 4, 5]], note: 'left subtree is a right-leaning chain' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(1, 300);
    const vals = r.distinct(n, r.bool() ? -n - 3 : -3000, r.bool() ? n + 3 : 3000);
    const t = toTree(anyShape(r, n, (j) => vals[j]));
    return [preVals(t), inVals(t)];
  },
  stress: [
    { note: 'n = 3000 random shape', make: (r) => { const v = r.distinct(3000, -3000, 3000); const t = toTree(randomTree(r, 3000, (j) => v[j])); return [preVals(t), inVals(t)]; } },
    { note: 'n = 1500 zig-zag chain', make: (r) => { const t = toTree(chainTree(r.distinct(1500, -3000, 3000), 'zigzag')); return [preVals(t), inVals(t)]; } },
  ],
  mutants: [
    {
      name: 'preorder slices off by one (pre[1:mid] / pre[mid:])',
      kind: 'off-by-one',
      fn: (pre: number[], ino: number[]) => {
        const go = (p: number[], q: number[]): TNode | null => {
          if (!p.length || !q.length) return null;
          const mid = q.indexOf(p[0]);
          return N(p[0], go(p.slice(1, mid), q.slice(0, mid)), go(p.slice(mid), q.slice(mid + 1)));
        };
        return fromTree(go(pre, ino));
      },
    },
    {
      name: 'treats it as a BST: inserts the preorder values',
      kind: 'logic',
      fn: (pre: number[]) => {
        const root = N(pre[0]);
        for (const v of pre.slice(1)) {
          let c = root;
          for (;;) {
            const s = v < c.val ? 'left' : 'right';
            if (!c[s]) {
              c[s] = N(v);
              break;
            }
            c = c[s]!;
          }
        }
        return fromTree(root);
      },
    },
    {
      name: 'global preorder index but builds the right subtree first',
      kind: 'logic',
      fn: (pre: number[], ino: number[]) => {
        const pos = new Map(ino.map((v, i) => [v, i]));
        let p = 0;
        const go = (lo: number, hi: number): TNode | null => {
          if (lo > hi || p >= pre.length) return null;
          const v = pre[p++];
          const m = pos.get(v)!;
          const right = go(m + 1, hi);
          const left = go(lo, m - 1);
          return N(v, left, right);
        };
        return fromTree(go(0, ino.length - 1));
      },
    },
    {
      name: 'attaches the left part of inorder as the right child',
      kind: 'logic',
      fn: (pre: number[], ino: number[]) => {
        const go = (p: number[], q: number[]): TNode | null => {
          if (!p.length) return null;
          const mid = q.indexOf(p[0]);
          return N(p[0], go(p.slice(mid + 1), q.slice(mid + 1)), go(p.slice(1, mid + 1), q.slice(0, mid)));
        };
        return fromTree(go(pre, ino));
      },
    },
  ],
};

// ---------------------------------------------------------------------------- binary-tree-maximum-path-sum

const maxPathSum: JudgeSpec = {
  id: 'binary-tree-maximum-path-sum',
  sig: { kind: 'fn', fn: 'maxPathSum', params: [{ name: 'root', type: 'TreeNode' }], ret: 'int' },
  fromInput: (x) => [x.root],
  ref: (root: Lvl) => {
    let best = -Infinity;
    const g = (n: TNode | null): number => {
      if (!n) return 0;
      const l = Math.max(0, g(n.left));
      const r = Math.max(0, g(n.right));
      best = Math.max(best, n.val + l + r);
      return n.val + Math.max(l, r);
    };
    g(toTree(root));
    return best;
  },
  validate: (root: Lvl) => treeErr(root, 1, 3e4, -1000, 1000),
  cases: [
    { args: [[-3]], note: 'single negative node' },
    { args: [[-1, -2, -3]], note: 'all negative: best single node is the root' },
    { args: [[-5, -1, -9]], note: 'all negative: best single node is a child' },
    { args: [[2, -1]], note: 'negative child must be dropped' },
    { args: [[-10, 20, -5, 15, 25]], note: 'best path bends below the root and excludes it' },
    { args: [[10, -20, 5, 30]], note: 'single deep node beats any path through the root' },
    { args: [[1, 2, 3, 4, 5, 6, 7]], note: 'all positive: leaf-to-leaf through the root' },
    { args: [[0, 0, 0]], note: 'zeros' },
  ],
  gen: (r, i) => {
    const mode = r.int(0, 2);
    const v = () => (mode === 0 ? r.int(-1000, -1) : mode === 1 ? r.int(-1000, 1000) : r.int(-3, 3));
    return [anyShape(r, i < 40 ? r.size(1, 8) : r.int(1, 500), v)];
  },
  stress: [
    { note: 'n = 3·10⁴ random shape', make: (r) => [randomTree(r, 3e4, () => r.int(-1000, 1000))] },
    { note: 'n = 1500 chain', make: (r) => [chainTree(r.ints(1500, -1000, 1000), 'zigzag')] },
  ],
  mutants: [
    {
      name: 'does not drop negative child gains',
      kind: 'logic',
      fn: (root: Lvl) => {
        let best = -Infinity;
        const g = (n: TNode | null): number => {
          if (!n) return 0;
          const l = g(n.left);
          const r = g(n.right);
          best = Math.max(best, n.val + l + r);
          return n.val + Math.max(l, r);
        };
        g(toTree(root));
        return best;
      },
    },
    {
      name: 'answer initialised to 0 (fails when all values are negative)',
      kind: 'edge',
      fn: (root: Lvl) => {
        let best = 0;
        const g = (n: TNode | null): number => {
          if (!n) return 0;
          const l = Math.max(0, g(n.left));
          const r = Math.max(0, g(n.right));
          best = Math.max(best, n.val + l + r);
          return n.val + Math.max(l, r);
        };
        g(toTree(root));
        return best;
      },
    },
    {
      name: 'only considers paths through the root',
      kind: 'logic',
      fn: (root: Lvl) => {
        const g = (n: TNode | null): number => (n ? n.val + Math.max(0, g(n.left), g(n.right)) : 0);
        const t = toTree(root)!;
        return t.val + Math.max(0, g(t.left)) + Math.max(0, g(t.right));
      },
    },
    {
      name: 'returns the forked path (both sides) to the parent',
      kind: 'logic',
      fn: (root: Lvl) => {
        let best = -Infinity;
        const g = (n: TNode | null): number => {
          if (!n) return 0;
          const l = Math.max(0, g(n.left));
          const r = Math.max(0, g(n.right));
          best = Math.max(best, n.val + l + r);
          return n.val + l + r;
        };
        g(toTree(root));
        return best;
      },
    },
  ],
};

const moreSpecs: JudgeSpec[] = [
  invertTree,
  maxDepth,
  diameter,
  isBalanced,
  sameTree,
  subtree,
  levelOrder,
  rightSide,
  goodNodes,
  validateBST,
  kthSmallest,
  buildTree,
  maxPathSum,
];

export const specs: JudgeSpec[] = [lcaBST, serialize, ...moreSpecs];
