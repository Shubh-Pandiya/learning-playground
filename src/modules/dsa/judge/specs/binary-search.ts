// Judge specs for Binary Search. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { designOps, type Rng } from '../rng.ts';

const inRange = (xs: number[], lo: number, hi: number) => xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
const strictlyAsc = (xs: number[]) => xs.every((v, i) => i === 0 || xs[i - 1] < v);
const nonDecreasing = (xs: number[]) => xs.every((v, i) => i === 0 || xs[i - 1] <= v);
const asc = (xs: number[]) => [...xs].sort((a, b) => a - b);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** A strictly ascending array rotated 0..n-1 times (no descent, or exactly one with last < first). */
function isRotatedSorted(a: number[]): boolean {
  let drops = 0;
  for (let i = 1; i < a.length; i++) if (a[i - 1] > a[i]) drops++;
  return drops === 0 || (drops === 1 && a[a.length - 1] < a[0]);
}

const rotate = (a: number[], k: number) => [...a.slice(k), ...a.slice(0, k)];

/** Distinct sorted values from a range that gives either dense or sparse arrays. */
function sortedDistinct(r: Rng, n: number, lo: number, hi: number): number[] {
  const span = r.pick([n + 2, 3 * n + 5, hi - lo]);
  const start = r.int(lo, Math.max(lo, hi - span));
  return asc(r.distinct(n, start, Math.min(hi, start + Math.max(span, n - 1))));
}

// ---------------------------------------------------------------- Binary Search

const binarySearch: JudgeSpec = {
  id: 'binary-search',
  sig: { kind: 'fn', fn: 'search', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.nums, x.target],
  ref: (nums: number[], target: number) => nums.indexOf(target),
  validate: (nums: number[], target: number) => {
    if (nums.length < 1 || nums.length > 1e4) return '1 ≤ n ≤ 10⁴';
    if (!inRange(nums, -9999, 9999) || !inRange([target], -9999, 9999)) return '-10⁴ < nums[i], target < 10⁴';
    return strictlyAsc(nums) ? null : 'nums is sorted ascending with unique values';
  },
  cases: [
    { args: [[1, 4, 6, 8, 10, 13, 17], 17], note: 'target is the last element' },
    { args: [[2, 5], 2], note: 'two elements, target first' },
    { args: [[2, 5], 5], note: 'two elements, target last' },
    { args: [[5], 3], note: 'single element, absent' },
    { args: [[1, 3, 5, 7], 0], note: 'target below every value' },
    { args: [[1, 3, 5, 7], 8], note: 'target above every value' },
    { args: [[-5, -3, -1], -4], note: 'absent in a gap between negatives' },
    { args: [[-9999, -5, 0, 9999], 9999], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 500);
    const nums = sortedDistinct(r, n, -9999, 9999);
    const target = r.bool(0.6) ? r.pick(nums) : clamp(r.int(nums[0] - 2, nums[n - 1] + 2), -9999, 9999);
    return [nums, target];
  },
  stress: [
    { note: 'n = 10⁴, target is the last element', make: (r) => { const a = asc(r.distinct(1e4, -9999, 9999)); return [a, a[a.length - 1]]; } },
    { note: 'n = 9999 even values, odd target absent', make: (r) => [asc(r.distinct(9999, -4999, 4999).map((v) => 2 * v)), 1] },
  ],
  mutants: [
    {
      name: 'loop runs while l < r (never checks the last remaining slot)',
      kind: 'boundary',
      fn: (a: number[], t: number) => {
        let l = 0;
        let r = a.length - 1;
        while (l < r) {
          const m = (l + r) >> 1;
          if (a[m] === t) return m;
          if (a[m] < t) l = m + 1;
          else r = m - 1;
        }
        return -1;
      },
    },
    {
      name: 'returns the insertion point l instead of -1 when absent',
      kind: 'edge',
      fn: (a: number[], t: number) => {
        let l = 0;
        let r = a.length - 1;
        while (l <= r) {
          const m = (l + r) >> 1;
          if (a[m] === t) return m;
          if (a[m] < t) l = m + 1;
          else r = m - 1;
        }
        return l;
      },
    },
    {
      name: 'right bound starts at n - 2',
      kind: 'off-by-one',
      fn: (a: number[], t: number) => {
        let l = 0;
        let r = a.length - 2;
        while (l <= r) {
          const m = (l + r) >> 1;
          if (a[m] === t) return m;
          if (a[m] < t) l = m + 1;
          else r = m - 1;
        }
        return -1;
      },
    },
    {
      name: 'early exit uses target >= last instead of target > last',
      kind: 'boundary',
      fn: (a: number[], t: number) => {
        if (t < a[0] || t >= a[a.length - 1]) return -1;
        let l = 0;
        let r = a.length - 1;
        while (l <= r) {
          const m = (l + r) >> 1;
          if (a[m] === t) return m;
          if (a[m] < t) l = m + 1;
          else r = m - 1;
        }
        return -1;
      },
    },
  ],
};

// ---------------------------------------------------------------- Search a 2D Matrix

function sortedMatrix(r: Rng, m: number, n: number): number[][] {
  const step = Math.max(1, Math.min(r.pick([1, 2, 3, 50]), Math.floor(2e4 / (m * n))));
  let v = r.int(-1e4, -1e4 + 20);
  return Array.from({ length: m }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      if (i || j) v += j === 0 ? r.int(1, step) : r.int(0, step);
      return v;
    }),
  );
}

function matrixTarget(r: Rng, mat: number[][]): number {
  const flat = mat.flat();
  if (r.bool(0.55)) return r.pick(flat);
  if (r.bool(0.3)) return r.pick(mat.map((row) => row[0]));
  return clamp(r.int(flat[0] - 2, flat[flat.length - 1] + 2), -1e4, 1e4);
}

const searchMatrix: JudgeSpec = {
  id: 'search-a-2d-matrix',
  sig: { kind: 'fn', fn: 'searchMatrix', params: [{ name: 'matrix', type: 'int[][]' }, { name: 'target', type: 'int' }], ret: 'bool' },
  fromInput: (x) => [x.matrix, x.target],
  ref: (mat: number[][], t: number) => mat.some((row) => row.includes(t)),
  validate: (mat: number[][], t: number) => {
    if (mat.length < 1 || mat.length > 100) return '1 ≤ m ≤ 100';
    const n = mat[0].length;
    if (n < 1 || n > 100 || mat.some((row) => row.length !== n)) return '1 ≤ n ≤ 100, all rows the same length';
    if (!inRange(mat.flat(), -1e4, 1e4) || !inRange([t], -1e4, 1e4)) return '-10⁴ ≤ matrix[i][j], target ≤ 10⁴';
    if (!mat.every(nonDecreasing)) return 'each row is sorted';
    for (let i = 1; i < mat.length; i++) if (mat[i][0] <= mat[i - 1][n - 1]) return "each row's first value is greater than the previous row's last";
    return null;
  },
  cases: [
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 1], note: 'target is the very first cell' },
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 10], note: 'target starts a row' },
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 20], note: 'target ends a row' },
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 60], note: 'target is the very last cell' },
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 0], note: 'target below every value' },
    { args: [[[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], 61], note: 'target above every value' },
    { args: [[[1], [3], [5]], 3], note: 'single column, present' },
    { args: [[[1], [3], [5]], 4], note: 'single column, absent' },
    { args: [[[-1e4]], -1e4], note: 'single cell at the minimum value' },
    { args: [[[2, 2, 2], [3, 3, 3]], 3], note: 'repeated values inside rows' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 4) : r.int(1, 30);
    const n = i < 40 ? r.size(1, 4) : r.int(1, 30);
    const mat = sortedMatrix(r, m, n);
    return [mat, matrixTarget(r, mat)];
  },
  stress: [
    { note: '100 × 100, target in the first column', make: (r) => { const mat = sortedMatrix(r, 100, 100); return [mat, mat[73][0]]; } },
    { note: '100 × 100, target absent', make: (r) => { const mat = sortedMatrix(r, 100, 100); return [mat, 1e4]; } },
  ],
  mutants: [
    {
      name: 'flattened index divides by the row count instead of the column count',
      kind: 'logic',
      fn: (mat: number[][], t: number) => {
        const m = mat.length;
        const n = mat[0].length;
        let l = 0;
        let r = m * n - 1;
        while (l <= r) {
          const mid = (l + r) >> 1;
          const v = mat[Math.floor(mid / m)]?.[mid % m];
          if (v === t) return true;
          if (v === undefined || v > t) r = mid - 1;
          else l = mid + 1;
        }
        return false;
      },
    },
    {
      name: 'picks the last row whose first value is < target (strict)',
      kind: 'boundary',
      fn: (mat: number[][], t: number) => {
        let lo = 0;
        let hi = mat.length - 1;
        let row = -1;
        while (lo <= hi) {
          const m = (lo + hi) >> 1;
          if (mat[m][0] < t) {
            row = m;
            lo = m + 1;
          } else hi = m - 1;
        }
        return row >= 0 && mat[row].includes(t);
      },
    },
    {
      name: 'picks the first row whose last value is > target (strict)',
      kind: 'boundary',
      fn: (mat: number[][], t: number) => {
        const n = mat[0].length;
        let lo = 0;
        let hi = mat.length - 1;
        let row = -1;
        while (lo <= hi) {
          const m = (lo + hi) >> 1;
          if (mat[m][n - 1] > t) {
            row = m;
            hi = m - 1;
          } else lo = m + 1;
        }
        return row >= 0 && mat[row].includes(t);
      },
    },
    {
      name: 'staircase walk stops at column 1 (c > 0)',
      kind: 'off-by-one',
      fn: (mat: number[][], t: number) => {
        let r = 0;
        let c = mat[0].length - 1;
        while (r < mat.length && c > 0) {
          if (mat[r][c] === t) return true;
          if (mat[r][c] > t) c--;
          else r++;
        }
        return false;
      },
    },
  ],
};

// ---------------------------------------------------------------- Koko Eating Bananas

const hoursAt = (piles: number[], k: number) => {
  let h = 0;
  for (const p of piles) h += Math.ceil(p / k);
  return h;
};

function kokoSearch(piles: number[], h: number, o: { hours?: (p: number[], k: number) => number; hiMinus?: number; strict?: boolean } = {}) {
  const hours = o.hours ?? hoursAt;
  let l = 1;
  let r = Math.max(...piles) - (o.hiMinus ?? 0);
  let res = r;
  while (l <= r) {
    const k = Math.floor((l + r) / 2);
    const hk = hours(piles, k);
    if (o.strict ? hk < h : hk <= h) {
      res = k;
      r = k - 1;
    } else l = k + 1;
  }
  return res;
}

const koko: JudgeSpec = {
  id: 'koko-eating-bananas',
  sig: { kind: 'fn', fn: 'minEatingSpeed', params: [{ name: 'piles', type: 'int[]' }, { name: 'h', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.piles, x.h],
  ref: (piles: number[], h: number) => kokoSearch(piles, h),
  validate: (piles: number[], h: number) => {
    if (piles.length < 1 || piles.length > 1e4) return '1 ≤ piles.length ≤ 10⁴';
    if (!inRange(piles, 1, 1e9)) return '1 ≤ piles[i] ≤ 10⁹';
    return Number.isInteger(h) && h >= piles.length && h <= 1e9 ? null : 'piles.length ≤ h ≤ 10⁹';
  },
  cases: [
    { args: [[1e9], 1], note: 'one huge pile, one hour: speed = 10⁹' },
    { args: [[1e9], 2], note: 'one huge pile, two hours' },
    { args: [[5, 5, 5, 5], 4], note: 'h equals the number of piles: answer is the largest pile' },
    { args: [[1, 1, 1, 1], 1e9], note: 'lots of spare time: speed 1' },
    { args: [[10], 3], note: 'ceil matters: 10 bananas in 3 hours needs speed 4' },
    { args: [[312884470], 312884469], note: 'one hour short of speed 1' },
    { args: [[2, 2], 3], note: 'answer exactly fills h' },
    { args: [[1e9, 1e9, 1e9, 1e9, 1e9], 1e9], note: 'very large hour totals at small speeds' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 300);
    const hi = r.pick([10, 1000, 1e9]);
    const piles = r.ints(n, 1, hi);
    const h = r.pick([n, n + r.int(0, 3), n + r.int(0, 3 * n + 10), Math.min(1e9, r.int(n, Math.max(n, piles.reduce((a, b) => a + b, 0))))]);
    return [piles, h];
  },
  stress: [
    { note: 'n = 10⁴, piles near 10⁹, h = n', make: (r) => [r.ints(1e4, 9e8, 1e9), 1e4] },
    { note: 'n = 10⁴, h = 10⁹', make: (r) => [r.ints(1e4, 1, 1e9), 1e9] },
  ],
  mutants: [
    { name: 'floor division instead of ceil for the hours of a pile', kind: 'logic', fn: (p: number[], h: number) => kokoSearch(p, h, { hours: (ps, k) => ps.reduce((s, x) => s + Math.floor(x / k), 0) }) },
    { name: 'upper bound is max(piles) - 1', kind: 'off-by-one', fn: (p: number[], h: number) => Math.max(1, kokoSearch(p, h, { hiMinus: 1 })) },
    { name: 'accepts a speed only if hours < h (strict)', kind: 'boundary', fn: (p: number[], h: number) => kokoSearch(p, h, { strict: true }) },
    {
      name: 'tries every speed from 1 upwards',
      kind: 'slow',
      fn: (p: number[], h: number) => {
        for (let k = 1; ; k++) if (hoursAt(p, k) <= h) return k;
      },
    },
  ],
};

// ---------------------------------------------------------------- Find Minimum in Rotated Sorted Array

const findMin: JudgeSpec = {
  id: 'find-minimum-in-rotated-sorted-array',
  sig: { kind: 'fn', fn: 'findMin', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (a: number[]) => a.reduce((m, v) => Math.min(m, v), Infinity),
  validate: (a: number[]) => {
    if (a.length < 1 || a.length > 5000) return '1 ≤ n ≤ 5000';
    if (!inRange(a, -5000, 5000)) return '-5000 ≤ nums[i] ≤ 5000';
    if (new Set(a).size !== a.length) return 'all values unique';
    return isRotatedSorted(a) ? null : 'a rotated ascending array';
  },
  cases: [
    { args: [[1]], note: 'single element' },
    { args: [[2, 1]], note: 'two elements, rotated' },
    { args: [[1, 2]], note: 'two elements, not rotated' },
    { args: [[2, 3, 4, 5, 1]], note: 'minimum is the last element' },
    { args: [[5, 1, 2, 3, 4]], note: 'minimum is the second element' },
    { args: [[3, 1, 2]], note: 'three elements, minimum in the middle' },
    { args: [[-5000, 0, 5000]], note: 'sorted with extreme values' },
    { args: [[5000, -5000]], note: 'rotated with extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 500);
    const a = sortedDistinct(r, n, -5000, 5000);
    return [rotate(a, r.bool(0.15) ? 0 : r.int(0, n - 1))];
  },
  stress: [
    { note: 'n = 5000, random rotation', make: (r) => [rotate(asc(r.distinct(5000, -5000, 5000)), r.int(1, 4999))] },
    { note: 'n = 5000, minimum at the end', make: (r) => [rotate(asc(r.distinct(5000, -5000, 5000)), 4999)] },
  ],
  mutants: [
    {
      name: 'compares the middle with nums[l] and moves right on >=',
      kind: 'logic',
      fn: (a: number[]) => {
        let l = 0;
        let r = a.length - 1;
        while (l < r) {
          const m = (l + r) >> 1;
          if (a[m] >= a[l]) l = m + 1;
          else r = m;
        }
        return a[l];
      },
    },
    {
      name: 'shrinks with r = m - 1 (can skip the minimum)',
      kind: 'off-by-one',
      fn: (a: number[]) => {
        let l = 0;
        let r = a.length - 1;
        while (l < r) {
          const m = (l + r) >> 1;
          if (a[m] > a[r]) l = m + 1;
          else r = m - 1;
        }
        return a[Math.max(0, l)];
      },
    },
    {
      name: 'scans for the drop but stops one short of the end',
      kind: 'boundary',
      fn: (a: number[]) => {
        for (let i = 1; i < a.length - 1; i++) if (a[i] < a[i - 1]) return a[i];
        return a[0];
      },
    },
    {
      name: 'uses nums[m] > nums[l] instead of >= (breaks when m == l)',
      kind: 'boundary',
      fn: (a: number[]) => {
        let l = 0;
        let r = a.length - 1;
        let res = a[0];
        while (l <= r) {
          if (a[l] < a[r]) {
            res = Math.min(res, a[l]);
            break;
          }
          const m = (l + r) >> 1;
          res = Math.min(res, a[m]);
          if (a[m] > a[l]) l = m + 1;
          else r = m - 1;
        }
        return res;
      },
    },
  ],
};

// ---------------------------------------------------------------- Search in Rotated Sorted Array

function rotSearch(a: number[], t: number, v: { leftStrict?: boolean; leftLoInclusive?: boolean; rightHiInclusive?: boolean } = {}) {
  let l = 0;
  let r = a.length - 1;
  while (l <= r) {
    const m = (l + r) >> 1;
    if (a[m] === t) return m;
    if (v.leftStrict ? a[l] < a[m] : a[l] <= a[m]) {
      if (t > a[m] || (v.leftLoInclusive ? t <= a[l] : t < a[l])) l = m + 1;
      else r = m - 1;
    } else if (t < a[m] || (v.rightHiInclusive ? t >= a[r] : t > a[r])) r = m - 1;
    else l = m + 1;
  }
  return -1;
}

const searchRotated: JudgeSpec = {
  id: 'search-in-rotated-sorted-array',
  sig: { kind: 'fn', fn: 'search', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.nums, x.target],
  ref: (a: number[], t: number) => a.indexOf(t),
  validate: (a: number[], t: number) => {
    if (a.length < 1 || a.length > 5000) return '1 ≤ n ≤ 5000';
    if (!inRange(a, -1e4, 1e4) || !inRange([t], -1e4, 1e4)) return '-10⁴ ≤ nums[i], target ≤ 10⁴';
    if (new Set(a).size !== a.length) return 'all values unique';
    return isRotatedSorted(a) ? null : 'a possibly rotated ascending array';
  },
  cases: [
    { args: [[3, 1], 1], note: 'two elements, target at the end' },
    { args: [[3, 1], 3], note: 'two elements, target at the start' },
    { args: [[1, 3], 3], note: 'not rotated, target last' },
    { args: [[5, 1, 3], 5], note: 'target is nums[l] of the sorted left part' },
    { args: [[5, 1, 3], 3], note: 'target is nums[r] of the sorted right part' },
    { args: [[4, 5, 6, 7, 0, 1, 2], 4], note: 'target is the first element' },
    { args: [[4, 5, 6, 7, 0, 1, 2], 2], note: 'target is the last element' },
    { args: [[6, 7, 1, 2, 3, 4, 5], 7], note: 'target just before the rotation point' },
    { args: [[6, 7, 1, 2, 3, 4, 5], 0], note: 'absent, below every value' },
    { args: [[-1e4, 1e4], 1e4], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 500);
    const a = rotate(sortedDistinct(r, n, -1e4, 1e4), r.bool(0.15) ? 0 : r.int(0, n - 1));
    const s = asc(a);
    return [a, r.bool(0.65) ? r.pick(a) : clamp(r.int(s[0] - 2, s[n - 1] + 2), -1e4, 1e4)];
  },
  stress: [
    { note: 'n = 5000, target is the last element', make: (r) => { const a = rotate(asc(r.distinct(5000, -1e4, 1e4)), r.int(1, 4999)); return [a, a[4999]]; } },
    { note: 'n = 5000, target absent', make: (r) => [rotate(asc(r.distinct(5000, 0, 1e4)), r.int(1, 4999)), -1] },
  ],
  mutants: [
    { name: 'nums[l] < nums[m] instead of <= (fails when m == l)', kind: 'boundary', fn: (a: number[], t: number) => rotSearch(a, t, { leftStrict: true }) },
    { name: 'left part treats target == nums[l] as outside', kind: 'boundary', fn: (a: number[], t: number) => rotSearch(a, t, { leftLoInclusive: true }) },
    { name: 'right part treats target == nums[r] as outside', kind: 'boundary', fn: (a: number[], t: number) => rotSearch(a, t, { rightHiInclusive: true }) },
    {
      name: 'plain binary search that ignores the rotation',
      kind: 'logic',
      fn: (a: number[], t: number) => {
        let l = 0;
        let r = a.length - 1;
        while (l <= r) {
          const m = (l + r) >> 1;
          if (a[m] === t) return m;
          if (a[m] < t) l = m + 1;
          else r = m - 1;
        }
        return -1;
      },
    },
  ],
};

// ---------------------------------------------------------------- Time Based Key-Value Store (design)

type Ops = [string[], unknown[][]];

function timeMapRun(ops: string[], args: unknown[][], mode: 'ref' | 'strict' | 'latest' | 'exact' | 'linear' = 'ref') {
  const store = new Map<string, { ts: number[]; vals: string[] }>();
  const out: (string | null)[] = [null];
  for (let k = 1; k < ops.length; k++) {
    const a = args[k];
    if (ops[k] === 'set') {
      const [key, val, ts] = a as [string, string, number];
      let s = store.get(key);
      if (!s) store.set(key, (s = { ts: [], vals: [] }));
      s.ts.push(ts);
      s.vals.push(val);
      out.push(null);
      continue;
    }
    const [key, t] = a as [string, number];
    const s = store.get(key);
    if (!s) {
      out.push('');
      continue;
    }
    if (mode === 'latest') {
      out.push(s.vals[s.vals.length - 1]);
      continue;
    }
    if (mode === 'exact') {
      const i = s.ts.indexOf(t);
      out.push(i < 0 ? '' : s.vals[i]);
      continue;
    }
    if (mode === 'linear') {
      let res = '';
      for (let i = 0; i < s.ts.length; i++) if (s.ts[i] <= t) res = s.vals[i];
      out.push(res);
      continue;
    }
    let l = 0;
    let r = s.ts.length - 1;
    let res = '';
    while (l <= r) {
      const m = (l + r) >> 1;
      if (mode === 'strict' ? s.ts[m] < t : s.ts[m] <= t) {
        res = s.vals[m];
        l = m + 1;
      } else r = m - 1;
    }
    out.push(res);
  }
  return out;
}

const KV_ALPHA = 'abcdefghijklmnopqrstuvwxyz0123456789';

function timeOps(r: Rng, n: number, keys: string[], gap: number): Ops {
  const calls: [string, ...unknown[]][] = [];
  let ts = 0;
  for (let i = 0; i < n; i++) {
    const key = r.pick(keys);
    if (r.bool(0.5)) {
      ts += r.int(1, gap);
      calls.push(['set', key, r.str(r.int(1, 3), r.bool() ? 'ab' : KV_ALPHA), ts]);
    } else calls.push(['get', key, r.int(1, ts + gap + 1)]);
  }
  return designOps('TimeMap', [], calls);
}

const kvOk = (s: unknown) => typeof s === 'string' && s.length >= 1 && s.length <= 100 && /^[a-z0-9]+$/.test(s);

const timeMap: JudgeSpec = {
  id: 'time-based-key-value-store',
  sig: {
    kind: 'design',
    cls: 'TimeMap',
    ctor: [],
    methods: [
      { name: 'set', params: [{ name: 'key', type: 'string' }, { name: 'value', type: 'string' }, { name: 'timestamp', type: 'int' }], ret: 'void' },
      { name: 'get', params: [{ name: 'key', type: 'string' }, { name: 'timestamp', type: 'int' }], ret: 'string' },
    ],
  },
  fromInput: (x) => designOps('TimeMap', [], x.ops),
  ref: (ops: string[], args: unknown[][]) => timeMapRun(ops, args),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'TimeMap' || ops.length !== args.length || args[0].length !== 0) return 'starts with the constructor';
    if (ops.length - 1 > 2e5) return 'at most 2·10⁵ calls';
    let last = 0;
    for (let k = 1; k < ops.length; k++) {
      const a = args[k];
      if (ops[k] === 'set') {
        const ts = a[2] as number;
        if (a.length !== 3 || !kvOk(a[0]) || !kvOk(a[1])) return 'keys and values: 1–100 lowercase letters or digits';
        if (!Number.isInteger(ts) || ts < 1 || ts > 1e7) return '1 ≤ timestamp ≤ 10⁷';
        if (ts <= last) return 'set timestamps are strictly increasing';
        last = ts;
      } else if (ops[k] === 'get') {
        const ts = a[1] as number;
        if (a.length !== 2 || !kvOk(a[0])) return 'keys: 1–100 lowercase letters or digits';
        if (!Number.isInteger(ts) || ts < 0 || ts > 1e7) return '0 ≤ get timestamp ≤ 10⁷';
      } else return `unknown op ${ops[k]}`;
    }
    return null;
  },
  cases: [
    { args: designOps('TimeMap', [], [['get', 'a', 5], ['set', 'a', 'x', 3], ['get', 'a', 2], ['get', 'a', 3]]), note: 'get before any set, before the first timestamp, and exactly at it' },
    { args: designOps('TimeMap', [], [['set', 'k', 'v1', 2], ['set', 'k', 'v2', 5], ['get', 'k', 4], ['get', 'k', 5], ['get', 'k', 9]]), note: 'between two sets returns the older value' },
    { args: designOps('TimeMap', [], [['set', 'a', 'x', 1], ['set', 'b', 'y', 5], ['get', 'b', 3], ['get', 'a', 7]]), note: 'histories are per key: another key set earlier does not count' },
    { args: designOps('TimeMap', [], [['set', 'k', 'v', 1], ['set', 'k', 'v', 2], ['set', 'k', 'w', 3], ['get', 'k', 2], ['get', 'k', 1]]), note: 'same value set again; earliest timestamp exactly' },
    { args: designOps('TimeMap', [], [['set', 'a1', 'z9', 10000000], ['get', 'a1', 9999999], ['get', 'a1', 10000000], ['get', 'zz', 10000000]]), note: 'maximum timestamp; missing key' },
  ],
  gen: (r, i) => (i < 50 ? timeOps(r, r.int(1, 12), ['a', 'b'], 3) : timeOps(r, r.int(10, 200), ['a', 'b', 'foo', 'k1', 'x9'], r.int(1, 20))),
  stress: [
    {
      note: '10⁵ sets on one key, then 10⁵ gets',
      make: (r) => {
        const calls: [string, ...unknown[]][] = [];
        for (let i = 1; i <= 1e5; i++) calls.push(['set', 'key', r.str(r.int(1, 5), KV_ALPHA), i * 50]);
        for (let i = 0; i < 1e5; i++) calls.push(['get', 'key', r.int(1, 5e6)]);
        return designOps('TimeMap', [], calls);
      },
    },
    { note: '2·10⁵ mixed calls over 100 keys', make: (r) => timeOps(r, 2e5, Array.from({ length: 100 }, (_, i) => `k${i}`), 50) },
  ],
  mutants: [
    { name: 'binary search accepts only timestamps < t (strict)', kind: 'boundary', fn: (ops: string[], args: unknown[][]) => timeMapRun(ops, args, 'strict') },
    { name: 'ignores the timestamp and returns the latest value', kind: 'logic', fn: (ops: string[], args: unknown[][]) => timeMapRun(ops, args, 'latest') },
    { name: 'only finds an exact timestamp match', kind: 'logic', fn: (ops: string[], args: unknown[][]) => timeMapRun(ops, args, 'exact') },
    { name: 'scans the whole history of the key on every get', kind: 'slow', fn: (ops: string[], args: unknown[][]) => timeMapRun(ops, args, 'linear') },
  ],
  note: 'get timestamps may be 0 (as in the statement example); set timestamps follow LeetCode (≥ 1, strictly increasing).',
};

// ---------------------------------------------------------------- Median of Two Sorted Arrays

function mergeSorted(a: number[], b: number[]) {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) out.push(a[i] <= b[j] ? a[i++] : b[j++]);
  while (i < a.length) out.push(a[i++]);
  while (j < b.length) out.push(b[j++]);
  return out;
}

const medianOf = (m: number[], even: (lo: number, hi: number) => number = (lo, hi) => (lo + hi) / 2) => {
  const h = m.length >> 1;
  return m.length % 2 ? m[h] : even(m[h - 1], m[h]);
};

function sortedInts(r: Rng, n: number, range: number) {
  return asc(r.ints(n, -range, range));
}

const median: JudgeSpec = {
  id: 'median-of-two-sorted-arrays',
  sig: { kind: 'fn', fn: 'findMedianSortedArrays', params: [{ name: 'nums1', type: 'int[]' }, { name: 'nums2', type: 'int[]' }], ret: 'double' },
  fromInput: (x) => [x.nums1, x.nums2],
  ref: (a: number[], b: number[]) => medianOf(mergeSorted(a, b)),
  validate: (a: number[], b: number[]) => {
    if (a.length > 1000 || b.length > 1000 || a.length + b.length < 1) return '0 ≤ m, n ≤ 1000, 1 ≤ m + n';
    if (!inRange(a, -1e6, 1e6) || !inRange(b, -1e6, 1e6)) return '-10⁶ ≤ nums[i] ≤ 10⁶';
    return nonDecreasing(a) && nonDecreasing(b) ? null : 'both arrays sorted';
  },
  cases: [
    { args: [[], [1]], note: 'first array empty, one value' },
    { args: [[2], []], note: 'second array empty' },
    { args: [[3, 4], [1, 2]], note: 'all of nums1 after nums2' },
    { args: [[1, 1, 1], [1, 1]], note: 'all equal values' },
    { args: [[-1e6], [1e6]], note: 'extremes cancel out' },
    { args: [[-3], [-2]], note: 'even total, negative half value' },
    { args: [[1], [2, 3, 4, 5, 6]], note: 'very unequal lengths, even total' },
    { args: [[-5, -3], [-4]], note: 'odd total, median in the shorter array' },
    { args: [[1, 2, 3, 4], [5]], note: 'odd total, leftovers of nums1 hold the median' },
  ],
  gen: (r, i) => {
    const range = r.pick([3, 100, 1e6]);
    for (;;) {
      const m = i < 40 ? r.size(0, 5) : r.int(0, 300);
      const n = i < 40 ? r.size(0, 5) : r.int(0, 300);
      if (m + n >= 1) return [sortedInts(r, m, range), sortedInts(r, n, range)];
    }
  },
  stress: [
    { note: 'm = n = 1000', make: (r) => [sortedInts(r, 1000, 1e6), sortedInts(r, 1000, 1e6)] },
    { note: 'm = 1000, n = 999, interleaved', make: (r) => { const all = asc(r.distinct(1999, -1e6, 1e6)); return [all.filter((_, i) => i % 2 === 0), all.filter((_, i) => i % 2 === 1)]; } },
  ],
  mutants: [
    { name: 'integer division for the even case', kind: 'logic', fn: (a: number[], b: number[]) => medianOf(mergeSorted(a, b), (lo, hi) => Math.floor((lo + hi) / 2)) },
    { name: 'even total returns only the upper middle value', kind: 'edge', fn: (a: number[], b: number[]) => medianOf(mergeSorted(a, b), (_lo, hi) => hi) },
    {
      name: 'merge forgets the leftovers of the longer array',
      kind: 'logic',
      fn: (a: number[], b: number[]) => {
        const out: number[] = [];
        let i = 0;
        let j = 0;
        while (i < a.length && j < b.length) out.push(a[i] <= b[j] ? a[i++] : b[j++]);
        return medianOf(out.length ? out : a.length ? a : b);
      },
    },
    { name: 'concatenates without merging', kind: 'logic', fn: (a: number[], b: number[]) => medianOf([...a, ...b]) },
  ],
};

export const specs: JudgeSpec[] = [binarySearch, searchMatrix, koko, findMin, searchRotated, timeMap, median];
