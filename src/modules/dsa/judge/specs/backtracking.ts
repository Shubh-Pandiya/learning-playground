// Judge specs for Backtracking. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrder, anyOrderDeep } from '../check.ts';

const isInts = (xs: unknown, lo: number, hi: number) => Array.isArray(xs) && xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);

// ---------------------------------------------------------------------------- subsets

const allSubsets = (nums: number[]) => {
  let res: number[][] = [[]];
  for (const x of nums) res = res.concat(res.map((s) => [...s, x]));
  return res;
};

const subsets: JudgeSpec = {
  id: 'subsets',
  sig: { kind: 'fn', fn: 'subsets', params: [{ name: 'nums', type: 'int[]' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => allSubsets(nums),
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 10) return '1 ≤ n ≤ 10';
    if (!isInts(nums, -10, 10)) return '-10 ≤ nums[i] ≤ 10';
    return new Set(nums).size === nums.length ? null : 'values are unique';
  },
  check: anyOrderDeep,
  cases: [
    { args: [[0]], note: 'single zero: [[], [0]]' },
    { args: [[-10, 10]], note: 'extreme values' },
    { args: [[5, -3]], note: 'unsorted with a negative' },
    { args: [[-1, 0, 1]], note: 'three elements' },
    { args: [[9, 8, 7, 6, 5]], note: 'reverse sorted' },
  ],
  gen: (r, i) => [r.distinct(i < 40 ? r.size(1, 4) : r.int(1, 10), -10, 10)],
  stress: [{ note: 'n = 10', make: (r) => [r.distinct(10, -10, 10)] }],
  mutants: [
    { name: 'forgets the empty subset', kind: 'edge', fn: (nums: number[]) => allSubsets(nums).slice(1) },
    {
      name: 'bitmask loop stops at 2ⁿ − 2 (misses the full set)',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        const res: number[][] = [];
        for (let m = 0; m < (1 << nums.length) - 1; m++) res.push(nums.filter((_, i) => m & (1 << i)));
        return res;
      },
    },
    {
      name: 'only contiguous slices',
      kind: 'logic',
      fn: (nums: number[]) => {
        const res: number[][] = [[]];
        for (let i = 0; i < nums.length; i++) for (let j = i + 1; j <= nums.length; j++) res.push(nums.slice(i, j));
        return res;
      },
    },
    {
      name: 'records the subset at every call of the include/exclude recursion (duplicates)',
      kind: 'duplicate',
      fn: (nums: number[]) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (i: number) => {
          res.push([...cur]);
          if (i === nums.length) return;
          cur.push(nums[i]);
          dfs(i + 1);
          cur.pop();
          dfs(i + 1);
        };
        dfs(0);
        return res;
      },
    },
  ],
  note: 'Any order of the subsets and of the values inside each subset is accepted.',
};

// ---------------------------------------------------------------------------- combination-sum

const combSum = (cands: number[], target: number, limit = Infinity) => {
  const c = [...cands].sort((a, b) => a - b);
  const res: number[][] = [];
  const cur: number[] = [];
  const dfs = (start: number, left: number) => {
    if (res.length > limit) return;
    if (left === 0) {
      res.push([...cur]);
      return;
    }
    for (let j = start; j < c.length && c[j] <= left; j++) {
      cur.push(c[j]);
      dfs(j, left - c[j]);
      cur.pop();
    }
  };
  dfs(0, target);
  return res;
};

const combinationSum: JudgeSpec = {
  id: 'combination-sum',
  sig: {
    kind: 'fn',
    fn: 'combinationSum',
    params: [{ name: 'candidates', type: 'int[]' }, { name: 'target', type: 'int' }],
    ret: 'List<List<int>>',
  },
  fromInput: (x) => [x.candidates, x.target],
  ref: (c: number[], t: number) => combSum(c, t),
  validate: (c: number[], t: number) => {
    if (!Array.isArray(c) || c.length < 1 || c.length > 30) return '1 ≤ candidates.length ≤ 30';
    if (!isInts(c, 2, 40)) return '2 ≤ candidates[i] ≤ 40';
    if (new Set(c).size !== c.length) return 'candidates are distinct';
    if (!Number.isInteger(t) || t < 1 || t > 40) return '1 ≤ target ≤ 40';
    return combSum(c, t, 150).length < 150 ? null : 'fewer than 150 combinations';
  },
  check: anyOrderDeep,
  cases: [
    { args: [[2], 1], note: 'target smaller than every candidate' },
    { args: [[2], 2], note: 'one candidate equal to the target' },
    { args: [[3], 9], note: 'one candidate reused three times' },
    { args: [[7, 3, 2], 7], note: 'unsorted candidates (pruning must not cut answers)' },
    { args: [[5, 10], 40], note: 'max target with large reuse counts' },
    { args: [[2, 4], 7], note: 'odd target unreachable by even candidates' },
    { args: [[40, 2], 40], note: 'largest candidate equals the target' },
  ],
  gen: (r, i) => {
    for (;;) {
      const hi = r.pick([10, 40]);
      const n = Math.min(hi - 1, i < 40 ? r.size(1, 4) : r.int(1, 12));
      const c = r.distinct(n, 2, hi);
      const t = r.int(1, i < 40 ? 20 : 40);
      if (combinationSum.validate(c, t) === null) return [c, t];
    }
  },
  stress: [
    {
      note: '30 candidates, largest target with < 150 combinations',
      make: (r) => {
        const c = r.distinct(30, 2, 40);
        let t = 40;
        while (combinationSum.validate(c, t) !== null) t--;
        return [c, t];
      },
    },
    { note: 'candidates 11..40, target 40', make: () => [Array.from({ length: 30 }, (_, i) => 40 - i), 40] },
  ],
  mutants: [
    {
      name: 'each candidate used at most once (recurse with j + 1)',
      kind: 'logic',
      fn: (cands: number[], target: number) => {
        const c = [...cands].sort((a, b) => a - b);
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (let j = start; j < c.length && c[j] <= left; j++) {
            cur.push(c[j]);
            dfs(j + 1, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
    {
      name: 'restarts every level from index 0 (same combination in several orders)',
      kind: 'duplicate',
      fn: (c: number[], target: number) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (const x of c) {
            if (x > left) continue;
            cur.push(x);
            dfs(left - x);
            cur.pop();
          }
        };
        dfs(target);
        return res;
      },
    },
    {
      name: 'breaks on the first too-large candidate without sorting',
      kind: 'greedy',
      fn: (c: number[], target: number) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (let j = start; j < c.length; j++) {
            if (c[j] > left) break;
            cur.push(c[j]);
            dfs(j, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
    {
      name: 'prunes with ≥ instead of > (never reaches the target exactly)',
      kind: 'boundary',
      fn: (cands: number[], target: number) => {
        const c = [...cands].sort((a, b) => a - b);
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, total: number) => {
          if (total === target) return void res.push([...cur]);
          for (let j = start; j < c.length; j++) {
            if (total + c[j] >= target) break;
            cur.push(c[j]);
            dfs(j, total + c[j]);
            cur.pop();
          }
        };
        dfs(0, 0);
        return res;
      },
    },
  ],
  note: 'Any order of the combinations and of the values inside each combination is accepted.',
};

// ---------------------------------------------------------------------------- permutations

const perms = (nums: number[]): number[][] => {
  if (nums.length <= 1) return [[...nums]];
  return nums.flatMap((x, i) => perms([...nums.slice(0, i), ...nums.slice(i + 1)]).map((p) => [x, ...p]));
};

const permutations: JudgeSpec = {
  id: 'permutations',
  sig: { kind: 'fn', fn: 'permute', params: [{ name: 'nums', type: 'int[]' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => perms(nums),
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 6) return '1 ≤ n ≤ 6';
    if (!isInts(nums, -10, 10)) return '-10 ≤ nums[i] ≤ 10';
    return new Set(nums).size === nums.length ? null : 'values are unique';
  },
  check: anyOrder,
  cases: [
    { args: [[7]], note: 'single element' },
    { args: [[-10, 10]], note: 'two elements, extremes' },
    { args: [[3, 1, 2]], note: 'unsorted' },
    { args: [[0, -1, 1, 2]], note: 'four elements with zero and negative' },
  ],
  gen: (r, i) => [r.distinct(i < 40 ? r.size(1, 4) : r.int(1, 6), -10, 10)],
  stress: [{ note: 'n = 6', make: (r) => [r.distinct(6, -10, 10)] }],
  mutants: [
    {
      name: 'swap-based recursion that never swaps back',
      kind: 'logic',
      fn: (nums: number[]) => {
        const a = [...nums];
        const res: number[][] = [];
        const dfs = (s: number) => {
          if (s === a.length) return void res.push([...a]);
          for (let i = s; i < a.length; i++) {
            [a[s], a[i]] = [a[i], a[s]];
            dfs(s + 1);
          }
        };
        dfs(0);
        return res;
      },
    },
    {
      name: 'no used[] check (reuses elements)',
      kind: 'logic',
      fn: (nums: number[]) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = () => {
          if (cur.length === nums.length) return void res.push([...cur]);
          for (const x of nums) {
            cur.push(x);
            dfs();
            cur.pop();
          }
        };
        dfs();
        return res;
      },
    },
    { name: 'only the n rotations', kind: 'logic', fn: (nums: number[]) => nums.map((_, i) => [...nums.slice(i), ...nums.slice(0, i)]) },
    {
      name: 'only skips the element picked just before',
      kind: 'logic',
      fn: (nums: number[]) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (last: number) => {
          if (cur.length === nums.length) return void res.push([...cur]);
          for (let i = 0; i < nums.length; i++) {
            if (i === last) continue;
            cur.push(nums[i]);
            dfs(i);
            cur.pop();
          }
        };
        dfs(-1);
        return res;
      },
    },
  ],
  note: 'The permutations may be listed in any order; each permutation itself must be exact.',
};

// ---------------------------------------------------------------------------- subsets-ii

const subsetsDup = (nums: number[]) => {
  const a = [...nums].sort((x, y) => x - y);
  const res: number[][] = [];
  const cur: number[] = [];
  const dfs = (s: number) => {
    res.push([...cur]);
    for (let j = s; j < a.length; j++) {
      if (j > s && a[j] === a[j - 1]) continue;
      cur.push(a[j]);
      dfs(j + 1);
      cur.pop();
    }
  };
  dfs(0);
  return res;
};

const subsetsII: JudgeSpec = {
  id: 'subsets-ii',
  sig: { kind: 'fn', fn: 'subsetsWithDup', params: [{ name: 'nums', type: 'int[]' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => subsetsDup(nums),
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 10) return '1 ≤ n ≤ 10';
    return isInts(nums, -10, 10) ? null : '-10 ≤ nums[i] ≤ 10';
  },
  check: anyOrderDeep,
  cases: [
    { args: [[5]], note: 'single element' },
    { args: [[2, 2]], note: 'two equal values: [], [2], [2,2]' },
    { args: [[2, 1, 2]], note: 'duplicates not adjacent in the input' },
    { args: [[3, 3, 3]], note: 'all equal' },
    { args: [[-10, 10, -10, 10]], note: 'two pairs of extremes, interleaved' },
    { args: [[1, 2, 3]], note: 'no duplicates at all' },
    { args: [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], note: 'ten equal values: only 11 subsets' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 5) : r.int(1, 10);
    const w = r.pick([1, 2, 3, 10]);
    return [r.ints(n, -w, w)];
  },
  stress: [
    { note: 'n = 10, all distinct', make: (r) => [r.distinct(10, -10, 10)] },
    { note: 'n = 10, two values', make: (r) => [r.ints(10, 1, 2)] },
  ],
  mutants: [
    { name: 'no de-duplication (subsets of positions)', kind: 'duplicate', fn: (nums: number[]) => allSubsets(nums) },
    {
      name: 'skips equal neighbours without sorting first',
      kind: 'duplicate',
      fn: (a: number[]) => {
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (s: number) => {
          res.push([...cur]);
          for (let j = s; j < a.length; j++) {
            if (j > s && a[j] === a[j - 1]) continue;
            cur.push(a[j]);
            dfs(j + 1);
            cur.pop();
          }
        };
        dfs(0);
        return res;
      },
    },
    {
      name: 'de-duplicates with a set of tuples without sorting (keeps [1,2] and [2,1])',
      kind: 'duplicate',
      fn: (nums: number[]) => {
        const seen = new Set<string>();
        return allSubsets(nums).filter((s) => {
          const k = JSON.stringify(s);
          if (seen.has(k)) return false;
          seen.add(k);
          return true;
        });
      },
    },
    {
      name: 'never takes the same value twice (drops [2,2])',
      kind: 'logic',
      fn: (nums: number[]) => allSubsets([...new Set(nums)]),
    },
  ],
  note: 'Any order of the subsets and of the values inside each subset is accepted; the same multiset must not appear twice.',
};

// ---------------------------------------------------------------------------- combination-sum-ii

const combSum2 = (cands: number[], target: number) => {
  const c = [...cands].sort((a, b) => a - b);
  const res: number[][] = [];
  const cur: number[] = [];
  const dfs = (start: number, left: number) => {
    if (left === 0) return void res.push([...cur]);
    for (let j = start; j < c.length && c[j] <= left; j++) {
      if (j > start && c[j] === c[j - 1]) continue;
      cur.push(c[j]);
      dfs(j + 1, left - c[j]);
      cur.pop();
    }
  };
  dfs(0, target);
  return res;
};

const combinationSum2: JudgeSpec = {
  id: 'combination-sum-ii',
  sig: {
    kind: 'fn',
    fn: 'combinationSum2',
    params: [{ name: 'candidates', type: 'int[]' }, { name: 'target', type: 'int' }],
    ret: 'List<List<int>>',
  },
  fromInput: (x) => [x.candidates, x.target],
  ref: (c: number[], t: number) => combSum2(c, t),
  validate: (c: number[], t: number) => {
    if (!Array.isArray(c) || c.length < 1 || c.length > 100) return '1 ≤ candidates.length ≤ 100';
    if (!isInts(c, 1, 50)) return '1 ≤ candidates[i] ≤ 50';
    return Number.isInteger(t) && t >= 1 && t <= 30 ? null : '1 ≤ target ≤ 30';
  },
  check: anyOrderDeep,
  cases: [
    { args: [[1], 2], note: 'no answer' },
    { args: [[3], 3], note: 'single candidate equals the target' },
    { args: [[2, 2], 2], note: 'two equal candidates, one combination' },
    { args: [[1, 1, 2], 2], note: 'the duplicate itself forms an answer ([1,1]) besides [2]' },
    { args: [[2, 1, 2, 1, 2], 4], note: 'unsorted duplicates' },
    { args: [[30, 50, 1, 29], 30], note: 'largest values, target 30' },
    { args: [[5, 5, 5, 5, 5, 5, 5], 15], note: 'all equal' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 40);
    const hi = r.pick([3, 8, 20, 50]);
    return [r.ints(n, 1, hi), r.int(1, i < 40 ? 12 : 30)];
  },
  stress: [
    { note: '100 ones, target 30', make: () => [Array(100).fill(1), 30] },
    { note: '100 candidates in 1..10, target 30', make: (r) => [r.ints(100, 1, 10), 30] },
  ],
  mutants: [
    {
      name: 'no duplicate skipping',
      kind: 'duplicate',
      fn: (cands: number[], target: number) => {
        const c = [...cands].sort((a, b) => a - b);
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (let j = start; j < c.length && c[j] <= left; j++) {
            cur.push(c[j]);
            dfs(j + 1, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
    {
      name: 'skips duplicates with j > 0 instead of j > start (loses [1,1,…])',
      kind: 'boundary',
      fn: (cands: number[], target: number) => {
        const c = [...cands].sort((a, b) => a - b);
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (let j = start; j < c.length && c[j] <= left; j++) {
            if (j > 0 && c[j] === c[j - 1]) continue;
            cur.push(c[j]);
            dfs(j + 1, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
    {
      name: 'reuses the same element (recurse with j)',
      kind: 'logic',
      fn: (cands: number[], target: number) => {
        const c = [...cands].sort((a, b) => a - b);
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) return void res.push([...cur]);
          for (let j = start; j < c.length && c[j] <= left; j++) {
            if (j > start && c[j] === c[j - 1]) continue;
            cur.push(c[j]);
            dfs(j, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
    {
      name: 'does not sort; de-duplicates with a set of unsorted tuples',
      kind: 'duplicate',
      fn: (c: number[], target: number) => {
        const seen = new Set<string>();
        const res: number[][] = [];
        const cur: number[] = [];
        const dfs = (start: number, left: number) => {
          if (left === 0) {
            const k = JSON.stringify(cur);
            if (!seen.has(k)) {
              seen.add(k);
              res.push([...cur]);
            }
            return;
          }
          for (let j = start; j < c.length; j++) {
            if (c[j] > left) continue;
            cur.push(c[j]);
            dfs(j + 1, left - c[j]);
            cur.pop();
          }
        };
        dfs(0, target);
        return res;
      },
    },
  ],
  note: 'Any order of the combinations and of the values inside each combination is accepted; the same multiset must not appear twice.',
};

// ---------------------------------------------------------------------------- word-search

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Plain DFS with an explicit visited grid; `opts` switch on typical bugs for the mutants. */
const searchWord = (board: string[][], word: string, opts: { noVisited?: boolean; noUnmark?: boolean; dirs?: number[][]; skipLast?: boolean } = {}) => {
  const R = board.length;
  const C = board[0].length;
  const seen = board.map((row) => row.map(() => false));
  const dirs = opts.dirs ?? DIRS;
  const dfs = (r: number, c: number, i: number): boolean => {
    if (opts.skipLast ? i === word.length - 1 : i === word.length) return true;
    if (r < 0 || c < 0 || r >= R || c >= C || board[r][c] !== word[i] || (!opts.noVisited && seen[r][c])) return false;
    seen[r][c] = true;
    const ok = dirs.some(([dr, dc]) => dfs(r + dr, c + dc, i + 1));
    if (!opts.noUnmark) seen[r][c] = false;
    return ok;
  };
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (dfs(r, c, 0)) return true;
  return false;
};

const wordSearch: JudgeSpec = {
  id: 'word-search',
  sig: { kind: 'fn', fn: 'exist', params: [{ name: 'board', type: 'char[][]' }, { name: 'word', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.board, x.word],
  ref: (board: string[][], word: string) => {
    // letter-count pruning keeps the reference fast on adversarial grids
    const cnt = new Map<string, number>();
    for (const row of board) for (const ch of row) cnt.set(ch, (cnt.get(ch) ?? 0) + 1);
    for (const ch of word) {
      const k = (cnt.get(ch) ?? 0) - 1;
      if (k < 0) return false;
      cnt.set(ch, k);
    }
    const n = word.length;
    const first = board.flat().filter((x) => x === word[0]).length;
    const last = board.flat().filter((x) => x === word[n - 1]).length;
    return searchWord(board, first > last ? [...word].reverse().join('') : word);
  },
  validate: (board: string[][], word: string) => {
    if (!Array.isArray(board) || board.length < 1 || board.length > 6) return '1 ≤ m ≤ 6';
    const n = board[0]?.length;
    if (!n || n > 6 || board.some((row) => !Array.isArray(row) || row.length !== n)) return '1 ≤ n ≤ 6, rectangular';
    if (board.some((row) => row.some((ch) => typeof ch !== 'string' || !/^[A-Za-z]$/.test(ch)))) return 'board cells are English letters';
    if (typeof word !== 'string' || word.length < 1 || word.length > 15) return '1 ≤ word.length ≤ 15';
    return /^[A-Za-z]+$/.test(word) ? null : 'word is English letters';
  },
  cases: [
    { args: [[['a']], 'a'], note: '1×1 board, match' },
    { args: [[['a']], 'aa'], note: 'would need to reuse the only cell' },
    { args: [[['a', 'b']], 'ba'], note: 'path goes left' },
    { args: [[['a'], ['b']], 'ba'], note: 'path goes up' },
    { args: [[['A', 'b'], ['B', 'a']], 'Ab'], note: 'case-sensitive letters' },
    { args: [[['A', 'B'], ['C', 'D']], 'ABDCA'], note: 'cycle back to the start cell is not allowed' },
    { args: [[['C', 'A', 'A'], ['A', 'A', 'A'], ['B', 'C', 'D']], 'AAB'], note: 'first branch fails and must free its cells' },
    { args: [[['A', 'B', 'C'], ['D', 'E', 'F']], 'CBAD'], note: 'last letter must also be checked' },
    { args: [[['a', 'a', 'a'], ['a', 'a', 'a']], 'aaaaaaa'], note: 'word longer than the board' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 3) : r.int(1, 6);
    const n = i < 40 ? r.size(1, 3) : r.int(1, 6);
    const alpha = r.pick(['AB', 'abc', 'aA', 'ABCDE']);
    const board = Array.from({ length: m }, () => Array.from({ length: n }, () => r.str(1, alpha)));
    const L = r.int(1, Math.min(15, m * n + 1));
    if (r.bool()) {
      // a real path (no reuse), sometimes with its last letter changed
      const path: [number, number][] = [[r.int(0, m - 1), r.int(0, n - 1)]];
      const used = new Set([path[0].join()]);
      while (path.length < L) {
        const [y, x] = path[path.length - 1];
        const nx = DIRS.map(([dy, dx]) => [y + dy, x + dx] as [number, number]).filter(([a, b]) => a >= 0 && b >= 0 && a < m && b < n && !used.has(`${a},${b}`));
        if (!nx.length) break;
        const p = r.pick(nx);
        used.add(p.join());
        path.push(p);
      }
      let w = path.map(([a, b]) => board[a][b]).join('');
      if (r.bool(0.3)) w = w.slice(0, -1) + r.str(1, alpha);
      return [board, w];
    }
    return [board, r.str(L, alpha)];
  },
  stress: [
    {
      note: '6×6 of A with a single B in a corner, word A…AB (15 letters)',
      make: () => {
        const b = Array.from({ length: 6 }, () => Array(6).fill('A'));
        b[5][5] = 'B';
        return [b, 'A'.repeat(14) + 'B'];
      },
    },
    {
      note: '6×6 random A/B, 15-letter word',
      make: (r) => [Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => r.str(1, 'AB'))), r.str(15, 'AB')],
    },
  ],
  mutants: [
    { name: 'no visited marking (reuses cells)', kind: 'logic', fn: (b: string[][], w: string) => searchWord(b, w, { noVisited: true }) },
    { name: 'never un-marks a cell when backtracking', kind: 'logic', fn: (b: string[][], w: string) => searchWord(b, w, { noUnmark: true }) },
    { name: 'only moves right and down', kind: 'logic', fn: (b: string[][], w: string) => searchWord(b, w, { dirs: [[1, 0], [0, 1]] }) },
    { name: 'stops at i == len − 1 without checking the last letter', kind: 'off-by-one', fn: (b: string[][], w: string) => searchWord(b, w, { skipLast: true }) },
  ],
};

// ---------------------------------------------------------------------------- palindrome-partitioning

const isPal = (s: string) => {
  for (let i = 0, j = s.length - 1; i < j; i++, j--) if (s[i] !== s[j]) return false;
  return true;
};
const partitions = (s: string, pal: (x: string) => boolean = isPal) => {
  const res: string[][] = [];
  const cur: string[] = [];
  const dfs = (i: number) => {
    if (i === s.length) return void res.push([...cur]);
    for (let j = i + 1; j <= s.length; j++) {
      const piece = s.slice(i, j);
      if (!pal(piece)) continue;
      cur.push(piece);
      dfs(j);
      cur.pop();
    }
  };
  dfs(0);
  return res;
};

const palindromePartitioning: JudgeSpec = {
  id: 'palindrome-partitioning',
  sig: { kind: 'fn', fn: 'partition', params: [{ name: 's', type: 'string' }], ret: 'List<List<string>>' },
  fromInput: (x) => [x.s],
  ref: (s: string) => partitions(s),
  validate: (s: string) => (typeof s === 'string' && s.length >= 1 && s.length <= 16 && /^[a-z]+$/.test(s) ? null : '1 ≤ s.length ≤ 16, lowercase letters'),
  check: anyOrder,
  cases: [
    { args: ['z'], note: 'single letter' },
    { args: ['ab'], note: 'no palindrome longer than 1' },
    { args: ['abca'], note: 'equal ends but not a palindrome' },
    { args: ['aba'], note: 'odd palindrome of length 3' },
    { args: ['abba'], note: 'even palindrome of length 4' },
    { args: ['racecar'], note: 'nested palindromes' },
    { args: ['aaaa'], note: 'all equal letters' },
  ],
  gen: (r, i) => [r.str(i < 40 ? r.size(1, 5) : r.int(1, 12), r.pick(['a', 'ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']))],
  stress: [
    { note: '16 × "a" (32 768 partitions)', make: () => ['a'.repeat(16)] },
    { note: '16 letters over {a, b}', make: (r) => [r.str(16, 'ab')] },
  ],
  mutants: [
    { name: 'palindrome check compares only the end letters', kind: 'logic', fn: (s: string) => partitions(s, (x) => x[0] === x[x.length - 1]) },
    { name: 'only pieces of length 1 or 2', kind: 'logic', fn: (s: string) => partitions(s, (x) => x.length === 1 || (x.length === 2 && x[0] === x[1])) },
    {
      name: 'greedy: always cuts the longest palindromic prefix',
      kind: 'greedy',
      fn: (s: string) => {
        const part: string[] = [];
        for (let i = 0; i < s.length; ) {
          let j = s.length;
          while (!isPal(s.slice(i, j))) j--;
          part.push(s.slice(i, j));
          i = j;
        }
        return [part];
      },
    },
    {
      name: 'appends the shared list without copying (every partition ends up empty)',
      kind: 'logic',
      fn: (s: string) => {
        const res: string[][] = [];
        const cur: string[] = [];
        const dfs = (i: number) => {
          if (i === s.length) return void res.push(cur);
          for (let j = i + 1; j <= s.length; j++) {
            if (!isPal(s.slice(i, j))) continue;
            cur.push(s.slice(i, j));
            dfs(j);
            cur.pop();
          }
        };
        dfs(0);
        return res.map((x) => [...x]);
      },
    },
  ],
  note: 'The partitions may be listed in any order; the pieces inside each partition must be in string order.',
};

// ---------------------------------------------------------------------------- letter-combinations-of-a-phone-number

const PHONE: Record<string, string> = { 2: 'abc', 3: 'def', 4: 'ghi', 5: 'jkl', 6: 'mno', 7: 'pqrs', 8: 'tuv', 9: 'wxyz' };
const combos = (digits: string, map: Record<string, string>) =>
  digits ? [...digits].reduce<string[]>((acc, d) => acc.flatMap((p) => [...map[d]].map((ch) => p + ch)), ['']) : [];

const letterCombinations: JudgeSpec = {
  id: 'letter-combinations-of-a-phone-number',
  sig: { kind: 'fn', fn: 'letterCombinations', params: [{ name: 'digits', type: 'string' }], ret: 'List<string>' },
  fromInput: (x) => [x.digits],
  ref: (d: string) => combos(d, PHONE),
  validate: (d: string) => (typeof d === 'string' && d.length <= 4 && /^[2-9]*$/.test(d) ? null : '0 ≤ digits.length ≤ 4, digits 2–9'),
  check: anyOrder,
  cases: [
    { args: [''], note: 'empty input → []' },
    { args: ['7'], note: 'four-letter key 7' },
    { args: ['9'], note: 'four-letter key 9' },
    { args: ['8'], note: 'key 8 (after the four-letter 7)' },
    { args: ['22'], note: 'repeated digit' },
    { args: ['79'], note: 'two four-letter keys' },
    { args: ['2345'], note: 'max length' },
  ],
  gen: (r, i) => [r.str(i < 20 ? r.size(0, 2) : r.int(1, 4), '23456789')],
  stress: [{ note: '"7979" (256 combinations)', make: () => ['7979'] }],
  mutants: [
    { name: 'empty input returns [""]', kind: 'edge', fn: (d: string) => (d ? combos(d, PHONE) : ['']) },
    { name: 'every key has three letters (drops s and z)', kind: 'logic', fn: (d: string) => combos(d, { ...PHONE, 7: 'pqr', 9: 'wxy' }) },
    {
      name: "letters computed as 'a' + 3·(d − 2) + k",
      kind: 'logic',
      fn: (d: string) => {
        const m: Record<string, string> = {};
        for (let k = 2; k <= 9; k++) m[k] = [0, 1, 2].map((j) => String.fromCharCode(97 + 3 * (k - 2) + j)).join('');
        return combos(d, m);
      },
    },
    {
      name: 'base case at i == len − 1 (the last digit is never expanded)',
      kind: 'off-by-one',
      fn: (d: string) => {
        const res: string[] = [];
        const dfs = (i: number, cur: string) => {
          if (i === d.length - 1) return void res.push(cur);
          for (const ch of PHONE[d[i]]) dfs(i + 1, cur + ch);
        };
        if (d) dfs(0, '');
        return res;
      },
    },
  ],
  note: 'Any order of the combinations is accepted.',
};

// ---------------------------------------------------------------------------- n-queens

const queens = (n: number, ok: (rows: number[], r: number, c: number) => boolean) => {
  const res: string[][] = [];
  const rows: number[] = [];
  const dfs = (r: number) => {
    if (r === n) return void res.push(rows.map((c) => '.'.repeat(c) + 'Q' + '.'.repeat(n - c - 1)));
    for (let c = 0; c < n; c++) {
      if (!ok(rows, r, c)) continue;
      rows.push(c);
      dfs(r + 1);
      rows.pop();
    }
  };
  dfs(0);
  return res;
};
const safe = (rows: number[], r: number, c: number) => rows.every((cc, rr) => cc !== c && rr - cc !== r - c && rr + cc !== r + c);

// The whole input space is n = 1..9 and every value is already an example, hand case or stress
// test, so the "≥ 50 distinct random tests" readiness rule can never be met for this problem.
const nQueens: JudgeSpec = {
  id: 'n-queens',
  exhaustive: true, // n is 1..9 and every value is an example, hand case or stress test
  sig: { kind: 'fn', fn: 'solveNQueens', params: [{ name: 'n', type: 'int' }], ret: 'List<List<string>>' },
  fromInput: (x) => [x.n],
  ref: (n: number) => queens(n, safe),
  validate: (n: number) => (Number.isInteger(n) && n >= 1 && n <= 9 ? null : '1 ≤ n ≤ 9'),
  check: anyOrder,
  cases: [
    { args: [2], note: 'n = 2 has no solution' },
    { args: [5], note: 'n = 5' },
    { args: [6], note: 'n = 6 (only 4 boards)' },
    { args: [7], note: 'n = 7' },
    { args: [8], note: 'n = 8' },
  ],
  gen: (r) => [r.int(1, 8)],
  stress: [{ note: 'n = 9', make: () => [9] }],
  mutants: [
    { name: 'checks columns only (no diagonals)', kind: 'logic', fn: (n: number) => queens(n, (rows, _r, c) => !rows.includes(c)) },
    { name: 'checks only one diagonal direction', kind: 'logic', fn: (n: number) => queens(n, (rows, r, c) => rows.every((cc, rr) => cc !== c && rr - cc !== r - c)) },
    { name: 'diagonal check uses |r − c| (same value for both directions)', kind: 'logic', fn: (n: number) => queens(n, (rows, r, c) => rows.every((cc, rr) => cc !== c && Math.abs(rr - cc) !== Math.abs(r - c))) },
    { name: 'stops after the first solution', kind: 'logic', fn: (n: number) => queens(n, safe).slice(0, 1) },
  ],
  note: 'The boards may be listed in any order.',
};

export const specs: JudgeSpec[] = [
  subsets,
  combinationSum,
  permutations,
  subsetsII,
  combinationSum2,
  wordSearch,
  palindromePartitioning,
  letterCombinations,
  nQueens,
];
