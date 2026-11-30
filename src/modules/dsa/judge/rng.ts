// Seeded randomness + value helpers shared by judge specs (generators, references, mutants).

export class Rng {
  private s: number;
  constructor(seed: number) {
    this.s = seed >>> 0 || 1;
  }
  /** uniform float in [0, 1) — mulberry32 */
  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** integer in [lo, hi] inclusive */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }
  bool(p = 0.5): boolean {
    return this.next() < p;
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)];
  }
  shuffle<T>(xs: T[]): T[] {
    for (let i = xs.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [xs[i], xs[j]] = [xs[j], xs[i]];
    }
    return xs;
  }
  /** n ints in [lo, hi] */
  ints(n: number, lo: number, hi: number): number[] {
    return Array.from({ length: n }, () => this.int(lo, hi));
  }
  /** n DISTINCT ints in [lo, hi] (requires hi-lo+1 ≥ n) */
  distinct(n: number, lo: number, hi: number): number[] {
    const range = hi - lo + 1;
    if (n > range) throw new Error(`distinct: ${n} > range ${range}`);
    if (range <= 4 * n) return this.shuffle(Array.from({ length: range }, (_, i) => lo + i)).slice(0, n);
    const seen = new Set<number>();
    while (seen.size < n) seen.add(this.int(lo, hi));
    return this.shuffle([...seen]);
  }
  /** string of length n over `alphabet` */
  str(n: number, alphabet = 'abcdefghijklmnopqrstuvwxyz'): string {
    let s = '';
    for (let i = 0; i < n; i++) s += alphabet[Math.floor(this.next() * alphabet.length)];
    return s;
  }
  /** Small size biased towards tiny values: 0/1/2 show up often. */
  size(lo: number, hi: number): number {
    const x = this.next();
    if (x < 0.15) return lo;
    if (x < 0.3) return Math.min(hi, lo + 1);
    return this.int(lo, hi);
  }
  /** A value biased to extremes: lo, hi, 0 and neighbours appear often. */
  edgy(lo: number, hi: number): number {
    const x = this.next();
    const cand = [lo, hi, lo + 1, hi - 1, 0, 1, -1].filter((v) => v >= lo && v <= hi);
    if (x < 0.25 && cand.length) return this.pick(cand);
    return this.int(lo, hi);
  }
}

export const ALPHA = 'abcdefghijklmnopqrstuvwxyz';
export const DIGITS = '0123456789';

// ---------------------------------------------------------------------------- trees (LeetCode level order)

export interface TNode {
  val: number;
  left: TNode | null;
  right: TNode | null;
}

/** LeetCode level-order array → nodes. */
export function toTree(arr: readonly (number | null)[]): TNode | null {
  if (!arr.length || arr[0] === null) return null;
  const root: TNode = { val: arr[0] as number, left: null, right: null };
  const q: TNode[] = [root];
  let i = 1;
  for (let h = 0; h < q.length && i < arr.length; h++) {
    const n = q[h];
    if (i < arr.length && arr[i] !== null) q.push((n.left = { val: arr[i] as number, left: null, right: null }));
    i++;
    if (i < arr.length && arr[i] !== null) q.push((n.right = { val: arr[i] as number, left: null, right: null }));
    i++;
  }
  return root;
}

/** nodes → LeetCode level-order array (trailing nulls trimmed). */
export function fromTree(root: TNode | null): (number | null)[] {
  const out: (number | null)[] = [];
  const q: (TNode | null)[] = [root];
  for (let h = 0; h < q.length; h++) {
    const n = q[h];
    if (!n) {
      out.push(null);
      continue;
    }
    out.push(n.val);
    q.push(n.left, n.right);
  }
  while (out.length && out[out.length - 1] === null) out.pop();
  return out;
}

/**
 * Random binary tree with n nodes (shape from random-BST insertion → depth O(log n) on average),
 * values from `val(i)`. Returns level order.
 */
export function randomTree(r: Rng, n: number, val: (i: number) => number): (number | null)[] {
  if (n <= 0) return [];
  const keys = r.shuffle(Array.from({ length: n }, (_, i) => i));
  const nodes: TNode[] = [];
  let root: (TNode & { k: number }) | null = null;
  for (let i = 0; i < n; i++) {
    const node = { val: val(i), left: null, right: null, k: keys[i] } as TNode & { k: number };
    nodes.push(node);
    if (!root) {
      root = node;
      continue;
    }
    let cur = root;
    for (;;) {
      const side = node.k < cur.k ? 'left' : 'right';
      const nxt = cur[side] as (TNode & { k: number }) | null;
      if (!nxt) {
        cur[side] = node;
        break;
      }
      cur = nxt;
    }
  }
  return fromTree(root);
}

/** Skewed chain tree (depth n) — use only for small n. */
export function chainTree(vals: number[], side: 'left' | 'right' | 'zigzag' = 'left'): (number | null)[] {
  if (!vals.length) return [];
  const root: TNode = { val: vals[0], left: null, right: null };
  let cur = root;
  vals.slice(1).forEach((v, i) => {
    const n: TNode = { val: v, left: null, right: null };
    const s = side === 'zigzag' ? (i % 2 ? 'right' : 'left') : side;
    cur[s] = n;
    cur = n;
  });
  return fromTree(root);
}

/** Balanced-ish BST level order from distinct sorted values (random split points). */
export function randomBST(r: Rng, sortedVals: number[]): (number | null)[] {
  const build = (lo: number, hi: number): TNode | null => {
    if (lo > hi) return null;
    const m = lo + Math.floor((hi - lo) * (0.25 + r.next() * 0.5) + 0.5);
    const mid = Math.min(hi, Math.max(lo, m));
    return { val: sortedVals[mid], left: build(lo, mid - 1), right: build(mid + 1, hi) };
  };
  return fromTree(build(0, sortedVals.length - 1));
}

export function treeSize(arr: readonly (number | null)[]): number {
  return arr.filter((x) => x !== null).length;
}

export function treeDepth(root: TNode | null): number {
  let d = 0;
  let level = root ? [root] : [];
  while (level.length) {
    d++;
    level = level.flatMap((n) => [n.left, n.right].filter((x): x is TNode => !!x));
  }
  return d;
}

// ---------------------------------------------------------------------------- misc

export const clone = <T>(x: T): T => (x === undefined ? x : (JSON.parse(JSON.stringify(x)) as T));

/** Count of an op-sequence for design problems: build [ops, args] with ctor first. */
export function designOps(cls: string, ctorArgs: unknown[], calls: [string, ...unknown[]][]): [string[], unknown[][]] {
  return [[cls, ...calls.map((c) => c[0])], [ctorArgs, ...calls.map((c) => c.slice(1))]];
}
