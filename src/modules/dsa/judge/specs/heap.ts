// Judge specs for Heap / Priority Queue. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrder } from '../check.ts';
import { designOps, type Rng } from '../rng.ts';

type Ops = [string[], unknown[][]];
type Call = [string, ...unknown[]];

const inRange = (xs: number[], lo: number, hi: number) => xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** Binary heap; `less(a, b)` true when a should be nearer the top. */
class Heap<T> {
  private a: T[] = [];
  private less: (x: T, y: T) => boolean;
  constructor(less: (x: T, y: T) => boolean) {
    this.less = less;
  }
  get size() {
    return this.a.length;
  }
  peek(): T | undefined {
    return this.a[0];
  }
  push(v: T) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length && last !== undefined) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}
const minHeap = () => new Heap<number>((x, y) => x < y);
const maxHeap = () => new Heap<number>((x, y) => x > y);

// ---------------------------------------------------------------- Kth Largest Element in a Stream (design)

function kthRun([ops, args]: Ops, o: { smallest?: boolean; extra?: number; skipInit?: boolean; dedupe?: boolean; resort?: boolean } = {}) {
  const [k0, nums] = args[0] as [number, number[]];
  const k = k0 + (o.extra ?? 0);
  const out: (number | null)[] = [null];
  if (o.resort) {
    const all = [...nums];
    for (let i = 1; i < ops.length; i++) {
      all.push(args[i][0] as number);
      all.sort((a, b) => b - a);
      out.push(all[k - 1]);
    }
    return out;
  }
  const h = o.smallest ? maxHeap() : minHeap();
  const seen = new Set<number>();
  const add = (v: number) => {
    if (o.dedupe) {
      if (seen.has(v)) return;
      seen.add(v);
    }
    h.push(v);
    if (h.size > k) h.pop();
  };
  if (!o.skipInit) nums.forEach(add);
  for (let i = 1; i < ops.length; i++) {
    add(args[i][0] as number);
    out.push(h.peek() ?? null);
  }
  return out;
}

function kthOps(r: Rng, len: number, adds: number, hi: number): Ops {
  const nums = r.ints(len, -hi, hi);
  const k = r.int(1, len + 1);
  return designOps('KthLargest', [k, nums], Array.from({ length: adds }, (): Call => ['add', r.int(-hi, hi)]));
}

const kthStream: JudgeSpec = {
  id: 'kth-largest-element-in-a-stream',
  sig: {
    kind: 'design',
    cls: 'KthLargest',
    ctor: [{ name: 'k', type: 'int' }, { name: 'nums', type: 'int[]' }],
    methods: [{ name: 'add', params: [{ name: 'val', type: 'int' }], ret: 'int' }],
  },
  fromInput: (x) => designOps('KthLargest', [x.k, x.nums], x.ops),
  ref: (ops: string[], args: unknown[][]) => kthRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'KthLargest' || ops.length !== args.length || args[0].length !== 2) return 'starts with the constructor';
    const [k, nums] = args[0] as [number, number[]];
    if (!Array.isArray(nums) || nums.length > 1e4) return '0 ≤ nums.length ≤ 10⁴';
    if (!isInt(k, 1, nums.length + 1)) return '1 ≤ k ≤ nums.length + 1';
    if (!inRange(nums, -1e4, 1e4)) return '-10⁴ ≤ nums[i] ≤ 10⁴';
    if (ops.length - 1 > 1e4) return 'at most 10⁴ calls to add';
    for (let i = 1; i < ops.length; i++) if (ops[i] !== 'add' || args[i].length !== 1 || !isInt(args[i][0], -1e4, 1e4)) return 'add(val) with -10⁴ ≤ val ≤ 10⁴';
    return null;
  },
  cases: [
    { args: designOps('KthLargest', [1, [5]], [['add', 1], ['add', 9]]), note: 'k = 1: running maximum' },
    { args: designOps('KthLargest', [3, [1, 2]], [['add', 0], ['add', -5], ['add', 3]]), note: 'starts one short of k' },
    { args: designOps('KthLargest', [2, [4, 4, 4]], [['add', 4], ['add', 5], ['add', 5]]), note: 'duplicates count separately' },
    { args: designOps('KthLargest', [2, [10, 9, 8, 7]], [['add', 1], ['add', 2]]), note: 'adds smaller than the kth largest change nothing' },
    { args: designOps('KthLargest', [2, [-1e4, 1e4]], [['add', -1e4], ['add', 1e4]]), note: 'extreme values' },
  ],
  gen: (r, i) => (i < 50 ? kthOps(r, r.int(0, 6), r.int(1, 8), r.pick([3, 10])) : kthOps(r, r.int(0, 200), r.int(1, 200), r.pick([5, 100, 1e4]))),
  stress: [
    { note: '10⁴ initial values, 10⁴ adds, k = 5000', make: (r) => designOps('KthLargest', [5000, r.ints(1e4, -1e4, 1e4)], Array.from({ length: 1e4 }, (): Call => ['add', r.int(-1e4, 1e4)])) },
  ],
  mutants: [
    { name: 'max-heap of size k: returns the kth smallest', kind: 'logic', fn: (ops: string[], args: unknown[][]) => kthRun([ops, args], { smallest: true }) },
    { name: 'keeps k + 1 elements in the heap', kind: 'off-by-one', fn: (ops: string[], args: unknown[][]) => kthRun([ops, args], { extra: 1 }) },
    { name: 'ignores the initial nums', kind: 'edge', fn: (ops: string[], args: unknown[][]) => kthRun([ops, args], { skipInit: true }) },
    { name: 'skips values already seen (duplicates must count)', kind: 'duplicate', fn: (ops: string[], args: unknown[][]) => kthRun([ops, args], { dedupe: true }) },
    { name: 're-sorts every value on each add', kind: 'slow', fn: (ops: string[], args: unknown[][]) => kthRun([ops, args], { resort: true }) },
  ],
};

// ---------------------------------------------------------------- Last Stone Weight

function smash(stones: number[], o: { smallest?: boolean } = {}) {
  const s = [...stones];
  while (s.length > 1) {
    s.sort((a, b) => (o.smallest ? a - b : b - a));
    const [x, y] = s.splice(0, 2);
    if (x !== y) s.push(Math.abs(x - y));
  }
  return s.length ? s[0] : 0;
}

const lastStone: JudgeSpec = {
  id: 'last-stone-weight',
  sig: { kind: 'fn', fn: 'lastStoneWeight', params: [{ name: 'stones', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.stones],
  ref: (s: number[]) => smash(s),
  validate: (s: number[]) => (s.length < 1 || s.length > 30 ? '1 ≤ stones.length ≤ 30' : inRange(s, 1, 1000) ? null : '1 ≤ stones[i] ≤ 1000'),
  cases: [
    { args: [[1000]], note: 'single heavy stone' },
    { args: [[5, 5, 5, 5]], note: 'everything cancels' },
    { args: [[10, 4, 3]], note: 'the remainder must be re-sorted before the next smash' },
    { args: [[1, 1, 1]], note: 'odd count of equal stones' },
    { args: [[9, 3, 2, 10]], note: 'smashing the two smallest gives a different answer' },
    { args: [[7, 6, 4, 4]], note: 'remainder smaller than the remaining stones' },
  ],
  gen: (r, i) => [r.ints(i < 50 ? r.size(1, 6) : r.int(1, 30), 1, r.pick([5, 20, 1000]))],
  stress: [{ note: '30 stones up to 1000', make: (r) => [r.ints(30, 1, 1000)] }],
  mutants: [
    { name: 'sorts once and folds |cur − next| down the list', kind: 'greedy', fn: (s: number[]) => [...s].sort((a, b) => b - a).reduce((cur, v, i) => (i === 0 ? v : Math.abs(cur - v)), 0) },
    { name: 'smashes the two lightest stones', kind: 'logic', fn: (s: number[]) => smash(s, { smallest: true }) },
    {
      name: 'returns stones[0] even when no stone is left',
      kind: 'edge',
      fn: (stones: number[]) => {
        const s = [...stones];
        while (s.length > 1) {
          s.sort((a, b) => b - a);
          const [x, y] = s.splice(0, 2);
          if (x !== y) s.push(x - y);
        }
        return s[0] ?? null;
      },
    },
    {
      name: 'sorts once, then appends each remainder to the back of a queue',
      kind: 'logic',
      fn: (stones: number[]) => {
        const s = [...stones].sort((a, b) => b - a);
        while (s.length > 1) {
          const [x, y] = s.splice(0, 2);
          if (x !== y) s.push(Math.abs(x - y));
        }
        return s.length ? s[0] : 0;
      },
    },
  ],
};

// ---------------------------------------------------------------- K Closest Points to Origin

const d2 = ([x, y]: number[]) => x * x + y * y;
const byKey = (pts: number[][], key: (p: number[]) => number) => pts.map((p) => [key(p), p] as const).sort((a, b) => a[0] - b[0]).map(([, p]) => p);

/** k values for which the k-th and (k+1)-th smallest distances differ. */
function uniqueKs(pts: number[][]): number[] {
  const d = pts.map(d2).sort((a, b) => a - b);
  const ks: number[] = [];
  for (let k = 1; k <= d.length; k++) if (k === d.length || d[k - 1] < d[k]) ks.push(k);
  return ks;
}

function closestInput(r: Rng, n: number, hi: number, mid = false): [number[][], number] {
  const pts = Array.from({ length: n }, () => [r.int(-hi, hi), r.int(-hi, hi)]);
  const ks = uniqueKs(pts);
  if (mid) return [pts, ks.reduce((best, k) => (Math.abs(k - n / 2) < Math.abs(best - n / 2) ? k : best), ks[0])];
  return [pts, r.bool(0.15) ? ks[ks.length - 1] : r.pick(ks)];
}

const kClosest: JudgeSpec = {
  id: 'k-closest-points-to-origin',
  sig: { kind: 'fn', fn: 'kClosest', params: [{ name: 'points', type: 'int[][]' }, { name: 'k', type: 'int' }], ret: 'int[][]' },
  fromInput: (x) => [x.points, x.k],
  ref: (pts: number[][], k: number) => byKey(pts, d2).slice(0, k),
  check: anyOrder,
  validate: (pts: number[][], k: number) => {
    if (pts.length < 1 || pts.length > 1e4 || !isInt(k, 1, pts.length)) return '1 ≤ k ≤ points.length ≤ 10⁴';
    if (pts.some((p) => p.length !== 2 || !inRange(p, -1e4, 1e4))) return '-10⁴ ≤ xᵢ, yᵢ ≤ 10⁴';
    return uniqueKs(pts).includes(k) ? null : 'the answer is unique';
  },
  cases: [
    { args: [[[0, 0]], 1], note: 'single point at the origin' },
    { args: [[[3, 0], [0, 2], [-1, -1]], 3], note: 'k = n: all points' },
    { args: [[[1, 5], [4, 0], [-3, 1]], 1], note: 'Manhattan and Euclidean orders differ' },
    { args: [[[-1e4, 1e4], [1e4, -1e4], [0, 1]], 1], note: 'extreme coordinates' },
    { args: [[[2, 2], [2, 2], [5, 5]], 2], note: 'duplicate points both returned' },
    { args: [[[0, 3], [2, 2], [-3, 0]], 1], note: 'x² + y typo ranks these differently' },
  ],
  gen: (r, i) => (i < 50 ? closestInput(r, r.size(1, 6), r.pick([3, 10])) : closestInput(r, r.int(5, 300), r.pick([10, 100, 1e4]))),
  stress: [
    { note: 'n = 10⁴, k ≈ n/2', make: (r) => closestInput(r, 1e4, 1e4, true) },
    { note: 'n = 10⁴, k = n', make: (r) => [Array.from({ length: 1e4 }, () => [r.int(-1e4, 1e4), r.int(-1e4, 1e4)]), 1e4] },
  ],
  mutants: [
    { name: 'ranks by Manhattan distance |x| + |y|', kind: 'logic', fn: (pts: number[][], k: number) => byKey(pts, ([x, y]) => Math.abs(x) + Math.abs(y)).slice(0, k) },
    { name: 'min-heap popped from the wrong end: returns the k farthest', kind: 'logic', fn: (pts: number[][], k: number) => byKey(pts, d2).slice(-k) },
    { name: 'heap trimmed to k − 1 points', kind: 'off-by-one', fn: (pts: number[][], k: number) => byKey(pts, d2).slice(0, k - 1) },
    { name: 'distance typo x*x + y', kind: 'logic', fn: (pts: number[][], k: number) => byKey(pts, ([x, y]) => x * x + y).slice(0, k) },
  ],
};

// ---------------------------------------------------------------- Kth Largest Element in an Array

const sortedDesc = (a: number[]) => Int32Array.from(a).sort().reverse();

const kthArray: JudgeSpec = {
  id: 'kth-largest-element-in-an-array',
  sig: { kind: 'fn', fn: 'findKthLargest', params: [{ name: 'nums', type: 'int[]' }, { name: 'k', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.nums, x.k],
  ref: (a: number[], k: number) => sortedDesc(a)[k - 1],
  validate: (a: number[], k: number) => (a.length < 1 || a.length > 1e5 || !isInt(k, 1, a.length) ? '1 ≤ k ≤ nums.length ≤ 10⁵' : inRange(a, -1e4, 1e4) ? null : '-10⁴ ≤ nums[i] ≤ 10⁴'),
  cases: [
    { args: [[-7], 1], note: 'single negative element' },
    { args: [[2, 1], 2], note: 'k = n: the minimum' },
    { args: [[5, 5, 5, 1], 3], note: 'duplicates count separately' },
    { args: [[1, 2, 3, 4, 5], 1], note: 'k = 1: the maximum' },
    { args: [[-1e4, 1e4, 0], 2], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 50 ? r.size(1, 8) : r.int(1, 500);
    return [r.ints(n, -r.pick([3, 50, 1e4]), r.pick([3, 50, 1e4])), r.int(1, n)];
  },
  stress: [
    { note: 'n = 10⁵ ascending, k = n', make: () => [Array.from({ length: 1e5 }, (_, i) => -1e4 + Math.floor(i / 5)), 1e5] },
    { note: 'n = 10⁵ all equal, k = 1', make: () => [Array(1e5).fill(7), 1] },
    { note: 'n = 10⁵ random, k = n/2', make: (r) => [r.ints(1e5, -1e4, 1e4), 5e4] },
  ],
  mutants: [
    { name: 'returns the kth smallest', kind: 'logic', fn: (a: number[], k: number) => Int32Array.from(a).sort()[k - 1] },
    { name: 'removes duplicates first', kind: 'duplicate', fn: (a: number[], k: number) => { const d = sortedDesc([...new Set(a)]); return d[Math.min(k, d.length) - 1]; } },
    { name: 'off by one: index k instead of k − 1', kind: 'off-by-one', fn: (a: number[], k: number) => sortedDesc(a)[k] ?? null },
    {
      name: 'quickselect with the last element as pivot (O(n²) on sorted / equal input)',
      kind: 'slow',
      fn: (nums: number[], k: number) => {
        const a = [...nums];
        const target = a.length - k;
        let lo = 0;
        let hi = a.length - 1;
        while (lo < hi) {
          const pivot = a[hi];
          let p = lo;
          for (let i = lo; i < hi; i++) {
            if (a[i] <= pivot) {
              [a[i], a[p]] = [a[p], a[i]];
              p++;
            }
          }
          [a[p], a[hi]] = [a[hi], a[p]];
          if (p === target) return a[p];
          if (p < target) lo = p + 1;
          else hi = p - 1;
        }
        return a[target];
      },
    },
  ],
};

// ---------------------------------------------------------------- Task Scheduler

function taskCounts(tasks: string[]) {
  const c = new Map<string, number>();
  for (const t of tasks) c.set(t, (c.get(t) ?? 0) + 1);
  return [...c.values()];
}

function schedFormula(tasks: string[], n: number, o: { noMax?: boolean; oneMax?: boolean; gapN?: boolean } = {}) {
  const c = taskCounts(tasks);
  const maxc = Math.max(...c);
  const cntMax = o.oneMax ? 1 : c.filter((v) => v === maxc).length;
  const frame = (maxc - 1) * (o.gapN ? n : n + 1) + cntMax;
  return o.noMax ? frame : Math.max(tasks.length, frame);
}

const tasksInput = (r: Rng, len: number, letters: number, maxN: number): [string[], number] => [
  r.str(len, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0, letters)).split(''),
  r.int(0, maxN),
];

const taskSched: JudgeSpec = {
  id: 'task-scheduler',
  sig: { kind: 'fn', fn: 'leastInterval', params: [{ name: 'tasks', type: 'char[]' }, { name: 'n', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.tasks, x.n],
  ref: (t: string[], n: number) => schedFormula(t, n),
  validate: (t: string[], n: number) => {
    if (t.length < 1 || t.length > 1e4) return '1 ≤ tasks.length ≤ 10⁴';
    if (t.some((c) => typeof c !== 'string' || !/^[A-Z]$/.test(c))) return 'tasks[i] is an uppercase letter';
    return isInt(n, 0, 100) ? null : '0 ≤ n ≤ 100';
  },
  cases: [
    { args: [['A'], 100], note: 'single task, huge cooldown' },
    { args: [['A', 'A', 'A'], 0], note: 'no cooldown' },
    { args: [['A', 'B', 'C', 'C', 'C'], 2], note: 'most frequent task must go first' },
    { args: [['A', 'A', 'B', 'B', 'C', 'C', 'D', 'D'], 1], note: 'no idle needed (length wins)' },
    { args: [['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'C'], 2], note: 'three tasks tie for the maximum count' },
    { args: [['A', 'A', 'B'], 3], note: 'idle slots between repeats' },
  ],
  gen: (r, i) => (i < 50 ? tasksInput(r, r.size(1, 8), r.int(1, 4), 4) : tasksInput(r, r.int(1, 300), r.int(1, 26), r.pick([3, 10, 100]))),
  stress: [
    { note: "10⁴ × 'A', n = 100", make: () => [Array(1e4).fill('A'), 100] },
    { note: '10⁴ random tasks, n = 100', make: (r) => tasksInput(r, 1e4, 26, 0).map((v, i) => (i === 1 ? 100 : v)) as [string[], number] },
  ],
  mutants: [
    { name: 'forgets max(tasks.length, …) when no idle is needed', kind: 'edge', fn: (t: string[], n: number) => schedFormula(t, n, { noMax: true }) },
    { name: 'ignores ties for the highest count', kind: 'logic', fn: (t: string[], n: number) => schedFormula(t, n, { oneMax: true }) },
    { name: 'frame width n instead of n + 1', kind: 'off-by-one', fn: (t: string[], n: number) => schedFormula(t, n, { gapN: true }) },
    {
      name: 'greedy that always runs the alphabetically first ready task',
      kind: 'greedy',
      fn: (tasks: string[], n: number) => {
        const left = new Map<string, number>();
        for (const t of tasks) left.set(t, (left.get(t) ?? 0) + 1);
        const ready = new Map<string, number>();
        const keys = [...left.keys()].sort();
        let remaining = tasks.length;
        let time = 0;
        while (remaining) {
          time++;
          const pick = keys.find((k) => left.get(k)! > 0 && (ready.get(k) ?? 0) <= time);
          if (pick) {
            left.set(pick, left.get(pick)! - 1);
            ready.set(pick, time + n + 1);
            remaining--;
          }
        }
        return time;
      },
    },
  ],
};

// ---------------------------------------------------------------- Design Twitter (design)

function twitterRun([ops, args]: Ops, o: { byId?: boolean; noSelf?: boolean; ignoreUnfollow?: boolean; noLimit?: boolean } = {}) {
  const tweets = new Map<number, [number, number][]>();
  const follows = new Map<number, Set<number>>();
  let clock = 0;
  const out: (number[] | null)[] = [null];
  for (let i = 1; i < ops.length; i++) {
    const [a, b] = args[i] as number[];
    if (ops[i] === 'postTweet') {
      if (!tweets.has(a)) tweets.set(a, []);
      tweets.get(a)!.push([clock++, b]);
      out.push(null);
    } else if (ops[i] === 'follow') {
      if (!follows.has(a)) follows.set(a, new Set());
      follows.get(a)!.add(b);
      out.push(null);
    } else if (ops[i] === 'unfollow') {
      if (!o.ignoreUnfollow) follows.get(a)?.delete(b);
      out.push(null);
    } else {
      const users = new Set(follows.get(a) ?? []);
      if (o.noSelf) users.delete(a);
      else users.add(a);
      if (o.byId || o.noLimit) {
        const pool: [number, number][] = [];
        for (const u of users) pool.push(...(tweets.get(u) ?? []));
        pool.sort((x, y) => (o.byId ? y[1] - x[1] : y[0] - x[0]));
        out.push(pool.slice(0, o.noLimit ? pool.length : 10).map(([, id]) => id));
        continue;
      }
      // merge the per-user lists (each already in posting order), newest first
      const heads = [...users].map((u) => [tweets.get(u) ?? [], (tweets.get(u)?.length ?? 0) - 1] as [[number, number][], number]);
      const feed: number[] = [];
      while (feed.length < 10) {
        let best = -1;
        for (let h = 0; h < heads.length; h++) if (heads[h][1] >= 0 && (best < 0 || heads[h][0][heads[h][1]][0] > heads[best][0][heads[best][1]][0])) best = h;
        if (best < 0) break;
        feed.push(heads[best][0][heads[best][1]--][1]);
      }
      out.push(feed);
    }
  }
  return out;
}

function twitterOps(r: Rng, n: number, users: number, idPool: number[]): Ops {
  const ids = r.shuffle(idPool);
  let next = 0;
  const calls: Call[] = [];
  for (let i = 0; i < n; i++) {
    const u = r.int(1, users);
    let v = r.int(1, users - 1);
    if (v >= u) v++;
    const op = r.pick(['postTweet', 'postTweet', 'postTweet', 'getNewsFeed', 'getNewsFeed', 'follow', 'follow', 'unfollow']);
    if (op === 'postTweet' && next < ids.length) calls.push(['postTweet', u, ids[next++]]);
    else if (op === 'getNewsFeed' || users < 2) calls.push(['getNewsFeed', u]);
    else calls.push([op === 'postTweet' ? 'follow' : op, u, v]);
  }
  return designOps('Twitter', [], calls);
}

const tweetIds = (m: number) => Array.from({ length: m }, (_, i) => i);

const twitter: JudgeSpec = {
  id: 'design-twitter',
  sig: {
    kind: 'design',
    cls: 'Twitter',
    ctor: [],
    methods: [
      { name: 'postTweet', params: [{ name: 'userId', type: 'int' }, { name: 'tweetId', type: 'int' }], ret: 'void' },
      { name: 'getNewsFeed', params: [{ name: 'userId', type: 'int' }], ret: 'List<int>' },
      { name: 'follow', params: [{ name: 'followerId', type: 'int' }, { name: 'followeeId', type: 'int' }], ret: 'void' },
      { name: 'unfollow', params: [{ name: 'followerId', type: 'int' }, { name: 'followeeId', type: 'int' }], ret: 'void' },
    ],
  },
  fromInput: (x) => designOps('Twitter', [], x.ops),
  // the statement shows each feed as "u<userId>: [ids]"
  exampleOutput: (exp, args) => {
    const [ops, a] = args as [string[], number[][]];
    return ops.flatMap((op, i) => (op === 'getNewsFeed' ? [`u${a[i][0]}: [${((exp as number[][])[i] ?? []).join(', ')}]`] : []));
  },
  ref: (ops: string[], args: unknown[][]) => twitterRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'Twitter' || ops.length !== args.length || (args[0] as unknown[]).length) return 'starts with the constructor';
    if (ops.length - 1 > 3e4) return 'at most 3·10⁴ calls';
    const ids = new Set<number>();
    for (let i = 1; i < ops.length; i++) {
      const a = args[i] as number[];
      if (ops[i] === 'getNewsFeed') {
        if (a.length !== 1 || !isInt(a[0], 1, 500)) return '1 ≤ userId ≤ 500';
      } else if (ops[i] === 'postTweet') {
        if (a.length !== 2 || !isInt(a[0], 1, 500) || !isInt(a[1], 0, 1e4)) return '1 ≤ userId ≤ 500, 0 ≤ tweetId ≤ 10⁴';
        if (ids.has(a[1])) return 'tweet ids are unique';
        ids.add(a[1]);
      } else if (ops[i] === 'follow' || ops[i] === 'unfollow') {
        if (a.length !== 2 || !isInt(a[0], 1, 500) || !isInt(a[1], 1, 500)) return '1 ≤ followerId, followeeId ≤ 500';
        if (a[0] === a[1]) return 'a user never follows or unfollows themself';
      } else return 'unknown method';
    }
    return null;
  },
  cases: [
    { args: designOps('Twitter', [], [['getNewsFeed', 1]]), note: 'empty feed' },
    { args: designOps('Twitter', [], [['postTweet', 1, 5], ['postTweet', 1, 3], ['getNewsFeed', 1]]), note: 'newest first, not by tweet id' },
    { args: designOps('Twitter', [], [['follow', 1, 2], ['postTweet', 2, 7], ['getNewsFeed', 1], ['getNewsFeed', 2]]), note: 'follow is one-directional' },
    { args: designOps('Twitter', [], [['unfollow', 1, 2], ['postTweet', 2, 1], ['getNewsFeed', 1]]), note: 'unfollow someone not followed' },
    { args: designOps('Twitter', [], [...Array.from({ length: 12 }, (_, i): Call => ['postTweet', 1, 100 - i]), ['getNewsFeed', 1]]), note: 'only the 10 most recent tweets' },
    { args: designOps('Twitter', [], [['follow', 1, 2], ['follow', 1, 2], ['postTweet', 2, 4], ['unfollow', 1, 2], ['getNewsFeed', 1]]), note: 'double follow then one unfollow' },
  ],
  gen: (r, i) => (i < 50 ? twitterOps(r, r.int(2, 15), r.int(2, 3), tweetIds(50)) : twitterOps(r, r.int(20, 200), r.int(2, 6), tweetIds(1e4))),
  stress: [
    { note: '3·10⁴ calls among 500 users', make: (r) => twitterOps(r, 3e4, 500, tweetIds(10001)) },
    {
      note: 'one user follows 499 others, 10⁴ tweets, many feeds',
      make: (r) => {
        const calls: Call[] = Array.from({ length: 499 }, (_, i): Call => ['follow', 1, i + 2]);
        r.shuffle(tweetIds(10001)).forEach((id) => calls.push(['postTweet', r.int(1, 500), id]));
        while (calls.length < 15500) calls.push(['getNewsFeed', 1]);
        return designOps('Twitter', [], calls);
      },
    },
  ],
  mutants: [
    { name: 'orders the feed by tweet id instead of posting time', kind: 'logic', fn: (ops: string[], args: unknown[][]) => twitterRun([ops, args], { byId: true }) },
    { name: "leaves out the user's own tweets", kind: 'edge', fn: (ops: string[], args: unknown[][]) => twitterRun([ops, args], { noSelf: true }) },
    { name: 'unfollow does nothing', kind: 'logic', fn: (ops: string[], args: unknown[][]) => twitterRun([ops, args], { ignoreUnfollow: true }) },
    { name: 'returns every tweet, not just the 10 newest', kind: 'boundary', fn: (ops: string[], args: unknown[][]) => twitterRun([ops, args], { noLimit: true }) },
  ],
};

// ---------------------------------------------------------------- Find Median from Data Stream (design)

function medianRun([ops, args]: Ops, o: { intDiv?: boolean; lowerMid?: boolean; noSwap?: boolean; sortEach?: boolean } = {}) {
  const small = maxHeap();
  const large = minHeap();
  const all: number[] = [];
  const out: (number | null)[] = [null];
  for (let i = 1; i < ops.length; i++) {
    if (ops[i] === 'addNum') {
      const v = args[i][0] as number;
      if (o.sortEach) all.push(v);
      else {
        small.push(v);
        if (!o.noSwap && large.size && small.peek()! > large.peek()!) large.push(small.pop()!);
        if (small.size > large.size + 1) large.push(small.pop()!);
        if (large.size > small.size + 1) small.push(large.pop()!);
      }
      out.push(null);
    } else if (o.sortEach) {
      const s = [...all].sort((a, b) => a - b);
      const m = s.length >> 1;
      out.push(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2);
    } else if (small.size > large.size) out.push(small.peek()!);
    else if (large.size > small.size) out.push(large.peek()!);
    else if (o.lowerMid) out.push(small.peek()!);
    else {
      const sum = small.peek()! + large.peek()!;
      out.push(o.intDiv ? Math.trunc(sum / 2) : sum / 2);
    }
  }
  return out;
}

function medianOps(r: Rng, n: number, hi: number, pFind = 0.35): Ops {
  const calls: Call[] = [['addNum', r.int(-hi, hi)]];
  while (calls.length < n) calls.push(r.bool(pFind) ? ['findMedian'] : ['addNum', r.int(-hi, hi)]);
  return designOps('MedianFinder', [], calls);
}

const median: JudgeSpec = {
  id: 'find-median-from-data-stream',
  sig: {
    kind: 'design',
    cls: 'MedianFinder',
    ctor: [],
    methods: [
      { name: 'addNum', params: [{ name: 'num', type: 'int' }], ret: 'void' },
      { name: 'findMedian', params: [], ret: 'double' },
    ],
  },
  fromInput: (x) => designOps('MedianFinder', [], x.ops),
  ref: (ops: string[], args: unknown[][]) => medianRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'MedianFinder' || ops.length !== args.length || (args[0] as unknown[]).length) return 'starts with the constructor';
    if (ops.length - 1 > 5e4) return 'at most 5·10⁴ calls';
    let added = 0;
    for (let i = 1; i < ops.length; i++) {
      if (ops[i] === 'addNum' && args[i].length === 1 && isInt(args[i][0], -1e5, 1e5)) added++;
      else if (ops[i] === 'findMedian' && args[i].length === 0) {
        if (!added) return 'at least one number before findMedian';
      } else return 'addNum(num) with -10⁵ ≤ num ≤ 10⁵, or findMedian()';
    }
    return null;
  },
  cases: [
    { args: designOps('MedianFinder', [], [['addNum', -1e5], ['findMedian']]), note: 'single number' },
    { args: designOps('MedianFinder', [], [['addNum', -3], ['addNum', -4], ['findMedian']]), note: 'negative half: -3.5, not -3 or -4' },
    { args: designOps('MedianFinder', [], [['addNum', 1e5], ['addNum', 1e5 - 1], ['findMedian'], ['addNum', -1e5], ['findMedian']]), note: 'extreme values' },
    { args: designOps('MedianFinder', [], [['addNum', 2], ['addNum', 2], ['addNum', 2], ['findMedian'], ['addNum', 3], ['findMedian']]), note: 'duplicates' },
    { args: designOps('MedianFinder', [], [['addNum', 1], ['addNum', 10], ['addNum', 5], ['findMedian'], ['addNum', 7], ['findMedian']]), note: 'new value belongs to the upper half' },
  ],
  gen: (r, i) => (i < 50 ? medianOps(r, r.int(2, 12), r.pick([5, 20])) : medianOps(r, r.int(10, 300), r.pick([50, 1e5]))),
  stress: [
    {
      note: '2.5·10⁴ adds, then 2.5·10⁴ findMedian',
      make: (r) => designOps('MedianFinder', [], [...Array.from({ length: 2.5e4 }, (): Call => ['addNum', r.int(-1e5, 1e5)]), ...Array.from({ length: 2.5e4 }, (): Call => ['findMedian'])]),
    },
    { note: '5·10⁴ interleaved calls', make: (r) => medianOps(r, 5e4, 1e5, 0.5) },
  ],
  mutants: [
    { name: 'integer division for an even count', kind: 'logic', fn: (ops: string[], args: unknown[][]) => medianRun([ops, args], { intDiv: true }) },
    { name: 'even count returns the lower middle only', kind: 'logic', fn: (ops: string[], args: unknown[][]) => medianRun([ops, args], { lowerMid: true }) },
    { name: 'never moves a too-large value from the max-heap to the min-heap', kind: 'edge', fn: (ops: string[], args: unknown[][]) => medianRun([ops, args], { noSwap: true }) },
    { name: 'sorts all numbers on every findMedian', kind: 'slow', fn: (ops: string[], args: unknown[][]) => medianRun([ops, args], { sortEach: true }) },
  ],
};

export const specs: JudgeSpec[] = [kthStream, lastStone, kClosest, kthArray, taskSched, twitter, median];
