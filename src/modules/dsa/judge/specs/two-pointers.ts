// Judge specs for Two Pointers. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrderDeep } from '../check.ts';

const intsIn = (xs: unknown, lo: number, hi: number) => Array.isArray(xs) && xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);

// ---------------------------------------------------------------------------- valid-palindrome

const PRINTABLE = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const isPal = (s: string, keep: (c: string) => boolean, norm: (c: string) => string) => {
  const t = [...s].filter(keep).map(norm).join('');
  return t === [...t].reverse().join('');
};
const ALNUM = (c: string) => /[A-Za-z0-9]/.test(c);
const lower = (c: string) => c.toLowerCase();

const validPalindrome: JudgeSpec = {
  id: 'valid-palindrome',
  sig: { kind: 'fn', fn: 'isPalindrome', params: [{ name: 's', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.s],
  ref: (s: string) => isPal(s, ALNUM, lower),
  validate: (s: string) => {
    if (s.length < 1 || s.length > 2e5) return '1 ≤ s.length ≤ 2·10⁵';
    return [...s].every((c) => c >= ' ' && c <= '~') ? null : 'printable ASCII only';
  },
  cases: [
    { args: ['0P'], note: 'digits are kept: 0 ≠ p' },
    { args: ['Aa'], note: 'case is ignored' },
    { args: ['a.,a'], note: 'punctuation between letters is skipped' },
    { args: ['ab'], note: 'two different characters' },
    { args: ['.,!?'], note: 'only punctuation → empty → true' },
    { args: ['1a2'], note: 'digits differ at the ends' },
    { args: ['No lemon, no melon'], note: 'spaces and a comma inside a palindrome' },
    { args: ['a'], note: 'single character' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    const alpha = r.pick(['abAB', 'ab01 ,.', 'aA0 ', PRINTABLE]);
    const half = r.str(Math.ceil(n / 2), alpha);
    if (r.bool(0.4)) return [r.str(n, alpha)];
    let s = half + [...half].reverse().join('').slice(n % 2);
    s = [...s].map((c) => (r.bool(0.3) ? (c === lower(c) ? c.toUpperCase() : lower(c)) : c)).join('');
    if (r.bool(0.3)) {
      const k = r.int(0, s.length - 1);
      s = s.slice(0, k) + r.pick(alpha.split('')) + s.slice(k + 1);
    }
    if (r.bool(0.4)) s = [...s].map((c) => c + (r.bool(0.2) ? r.pick([' ', ',', '!', ':']) : '')).join('').slice(0, 2e5);
    return [s];
  },
  stress: [
    {
      note: 'length 2·10⁵ palindrome with punctuation',
      make: (r) => {
        const half = r.str(5e4, 'abcXYZ019 ,.');
        return [half + '!!' + [...half].reverse().join('') + r.str(2e5 - 1e5 - 2, ' ,.')];
      },
    },
  ],
  mutants: [
    { name: 'keeps only letters (drops digits)', kind: 'edge', fn: (s: string) => isPal(s, (c) => /[A-Za-z]/.test(c), lower) },
    { name: 'case-sensitive comparison', kind: 'logic', fn: (s: string) => isPal(s, ALNUM, (c) => c) },
    { name: 'skips spaces but not punctuation', kind: 'edge', fn: (s: string) => isPal(s, (c) => c !== ' ', lower) },
    {
      name: 'loop stops while l < r - 1 (middle pair never compared)',
      kind: 'off-by-one',
      fn: (s: string) => {
        const t = [...s].filter(ALNUM).map(lower);
        for (let l = 0, r = t.length - 1; l < r - 1; l++, r--) if (t[l] !== t[r]) return false;
        return true;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- two-sum-ii-input-array-is-sorted

const pairCount = (nums: number[], target: number) => {
  const cnt = new Map<number, number>();
  for (const v of nums) cnt.set(v, (cnt.get(v) ?? 0) + 1);
  let pairs = 0;
  for (const [v, c] of cnt) {
    const w = target - v;
    if (w === v) pairs += (c * (c - 1)) / 2;
    else if (v < w && cnt.has(w)) pairs += c * cnt.get(w)!;
  }
  return pairs;
};

const twoSumII: JudgeSpec = {
  id: 'two-sum-ii-input-array-is-sorted',
  sig: { kind: 'fn', fn: 'twoSum', params: [{ name: 'numbers', type: 'int[]' }, { name: 'target', type: 'int' }], ret: 'int[]' },
  fromInput: (x) => [x.numbers, x.target],
  ref: (a: number[], t: number) => {
    let l = 0;
    let r = a.length - 1;
    while (l < r) {
      const s = a[l] + a[r];
      if (s === t) return [l + 1, r + 1];
      if (s < t) l++;
      else r--;
    }
    return [];
  },
  validate: (a: number[], t: number) => {
    if (a.length < 2 || a.length > 3e4) return '2 ≤ n ≤ 3·10⁴';
    if (!intsIn(a, -1000, 1000) || !intsIn([t], -1000, 1000)) return '-1000 ≤ numbers[i], target ≤ 1000';
    if (a.some((v, i) => i > 0 && a[i - 1] > v)) return 'sorted in non-decreasing order';
    const p = pairCount(a, t);
    return p === 1 ? null : `exactly one solution (found ${p})`;
  },
  cases: [
    { args: [[1, 2], 3], note: 'smallest input' },
    { args: [[1, 2, 3], 4], note: 'target/2 is present once and must not pair with itself' },
    { args: [[-5, -3, 0, 7], -8], note: 'negative pair at the front' },
    { args: [[1, 4, 4, 9], 8], note: 'two equal adjacent values' },
    { args: [[-1000, 1, 2, 999], -1], note: 'pair uses the first and last index' },
    { args: [[0, 0, 3, 4], 0], note: 'zeros pair up' },
    { args: [[-3, -1, 5, 9], 4], note: 'answer does not use the first element' },
  ],
  gen: (r, i) => {
    for (;;) {
      const n = i < 40 ? r.int(2, 6) : r.int(2, 80);
      const range = r.pick([5, 50, 1000]);
      const a = r.ints(n, -range, range).sort((x, y) => x - y);
      const p = r.int(0, n - 1);
      let q = r.int(0, n - 2);
      if (q >= p) q++;
      const t = a[p] + a[q];
      if (twoSumII.validate(a, t) === null) return [a, t];
    }
  },
  stress: [
    {
      note: 'n = 3·10⁴, answer is the last two elements',
      make: (r) => [[...r.ints(3e4 - 2, -1000, -2).sort((x, y) => x - y), 499, 500], 999],
    },
    {
      note: 'n = 3·10⁴, answer is the first two elements',
      make: (r) => [[-1000, 0, ...r.ints(3e4 - 2, 1, 1000).sort((x, y) => x - y)], -1000],
    },
  ],
  mutants: [
    { name: 'returns 0-based indices', kind: 'off-by-one', fn: (a: number[], t: number) => (twoSumII.ref(a, t) as number[]).map((x) => x - 1) },
    {
      name: 'moves the wrong pointer',
      kind: 'logic',
      fn: (a: number[], t: number) => {
        let l = 0;
        let r = a.length - 1;
        while (l < r) {
          const s = a[l] + a[r];
          if (s === t) return [l + 1, r + 1];
          if (s > t) l++;
          else r--;
        }
        return [];
      },
    },
    {
      name: 'hash map stores the value before looking up its complement',
      kind: 'duplicate',
      fn: (a: number[], t: number) => {
        const m = new Map<number, number>();
        for (let i = 0; i < a.length; i++) {
          m.set(a[i], i);
          const j = m.get(t - a[i]);
          if (j !== undefined) return [Math.min(i, j) + 1, Math.max(i, j) + 1];
        }
        return [];
      },
    },
    {
      name: 'checks every pair (O(n²))',
      kind: 'slow',
      fn: (a: number[], t: number) => {
        for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] + a[j] === t) return [i + 1, j + 1];
        return [];
      },
    },
  ],
};

// ---------------------------------------------------------------------------- 3sum

const threeSumRef = (nums: number[]) => {
  const a = [...nums].sort((x, y) => x - y);
  const res: number[][] = [];
  for (let i = 0; i < a.length && a[i] <= 0; i++) {
    if (i > 0 && a[i] === a[i - 1]) continue;
    let l = i + 1;
    let r = a.length - 1;
    while (l < r) {
      const s = a[i] + a[l] + a[r];
      if (s < 0) l++;
      else if (s > 0) r--;
      else {
        res.push([a[i], a[l], a[r]]);
        l++;
        while (l < r && a[l] === a[l - 1]) l++;
      }
    }
  }
  return res;
};

const threeSum: JudgeSpec = {
  id: '3sum',
  sig: { kind: 'fn', fn: 'threeSum', params: [{ name: 'nums', type: 'int[]' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.nums],
  ref: threeSumRef,
  validate: (nums: number[]) => {
    if (nums.length < 3 || nums.length > 3000) return '3 ≤ n ≤ 3000';
    return intsIn(nums, -1e5, 1e5) ? null : '-10⁵ ≤ nums[i] ≤ 10⁵';
  },
  check: anyOrderDeep,
  cases: [
    { args: [[0, 0, 0]], note: 'three zeros' },
    { args: [[0, 0, 0, 0, 0]], note: 'many zeros give one triplet' },
    { args: [[-1, -1, 0, 1, 1]], note: 'duplicate first elements must not repeat a triplet' },
    { args: [[-2, 0, 0, 2, 2]], note: 'duplicates after a match must be skipped' },
    { args: [[-2, 1, 0]], note: 'an element may not be used twice' },
    { args: [[1, 2, 3]], note: 'all positive: no triplet' },
    { args: [[-4, 2, 2, -1, -1, 2]], note: 'two equal values in the triplet' },
    { args: [[-1e5, 5e4, 5e4, 1e5, 0]], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(3, 8) : r.int(3, 120);
    const range = r.pick([2, 5, 20, 1e5]);
    return [r.ints(n, -range, range)];
  },
  stress: [
    { note: 'n = 3000 over a small range (many triplets, many duplicates)', make: (r) => [r.ints(3000, -300, 300)] },
    { note: 'n = 3000 distinct values', make: (r) => [r.distinct(3000, -1e5, 1e5)] },
  ],
  mutants: [
    {
      name: 'no skip of duplicate first elements',
      kind: 'duplicate',
      fn: (nums: number[]) => {
        const a = [...nums].sort((x, y) => x - y);
        const res: number[][] = [];
        for (let i = 0; i < a.length; i++) {
          let l = i + 1;
          let r = a.length - 1;
          while (l < r) {
            const s = a[i] + a[l] + a[r];
            if (s < 0) l++;
            else if (s > 0) r--;
            else {
              res.push([a[i], a[l], a[r]]);
              l++;
              while (l < r && a[l] === a[l - 1]) l++;
            }
          }
        }
        return res;
      },
    },
    {
      name: 'no skip of duplicates after a match',
      kind: 'duplicate',
      fn: (nums: number[]) => {
        const a = [...nums].sort((x, y) => x - y);
        const res: number[][] = [];
        for (let i = 0; i < a.length; i++) {
          if (i > 0 && a[i] === a[i - 1]) continue;
          let l = i + 1;
          let r = a.length - 1;
          while (l < r) {
            const s = a[i] + a[l] + a[r];
            if (s < 0) l++;
            else if (s > 0) r--;
            else {
              res.push([a[i], a[l], a[r]]);
              l++;
              r--;
            }
          }
        }
        return res;
      },
    },
    {
      name: 'breaks when a ≥ 0 (misses [0,0,0])',
      kind: 'boundary',
      fn: (nums: number[]) => threeSumRef(nums).filter((t) => t[0] < 0),
    },
    {
      name: 'pair + set lookup lets an element be reused',
      kind: 'logic',
      fn: (nums: number[]) => {
        const set = new Set(nums);
        const seen = new Set<string>();
        const res: number[][] = [];
        for (let i = 0; i < nums.length; i++)
          for (let j = i + 1; j < nums.length; j++) {
            const c = -nums[i] - nums[j];
            if (!set.has(c)) continue;
            const t = [nums[i], nums[j], c].sort((x, y) => x - y);
            const k = t.join();
            if (!seen.has(k)) {
              seen.add(k);
              res.push(t);
            }
          }
        return res;
      },
    },
    {
      name: 'checks every triple (O(n³))',
      kind: 'slow',
      fn: (nums: number[]) => {
        const seen = new Set<string>();
        const res: number[][] = [];
        const n = nums.length;
        for (let i = 0; i < n; i++)
          for (let j = i + 1; j < n; j++)
            for (let k = j + 1; k < n; k++)
              if (nums[i] + nums[j] + nums[k] === 0) {
                const t = [nums[i], nums[j], nums[k]].sort((x, y) => x - y);
                if (!seen.has(t.join())) {
                  seen.add(t.join());
                  res.push(t);
                }
              }
        return res;
      },
    },
  ],
  note: 'Any order of the triplets and of the values inside each triplet is accepted.',
};

// ---------------------------------------------------------------------------- container-with-most-water

const containerRef = (h: number[]) => {
  let l = 0;
  let r = h.length - 1;
  let best = 0;
  while (l < r) {
    best = Math.max(best, (r - l) * Math.min(h[l], h[r]));
    if (h[l] < h[r]) l++;
    else r--;
  }
  return best;
};

const container: JudgeSpec = {
  id: 'container-with-most-water',
  sig: { kind: 'fn', fn: 'maxArea', params: [{ name: 'height', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.height],
  ref: containerRef,
  validate: (h: number[]) => {
    if (h.length < 2 || h.length > 1e5) return '2 ≤ n ≤ 10⁵';
    return intsIn(h, 0, 1e4) ? null : '0 ≤ height[i] ≤ 10⁴';
  },
  cases: [
    { args: [[1, 1]], note: 'two lines' },
    { args: [[0, 0, 0]], note: 'all zero heights' },
    { args: [[1, 100, 100, 1]], note: 'best pair is the two tall middle lines' },
    { args: [[10, 1, 1, 1, 1, 10]], note: 'outermost pair is best' },
    { args: [[2, 9, 1, 1, 1, 1, 1, 1, 9, 2]], note: 'moving the taller side would skip the best pair' },
    { args: [[1e4, 1e4]], note: 'maximum heights' },
    { args: [[5, 4, 3, 2, 1]], note: 'strictly decreasing' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(2, 8) : r.int(2, 300);
    const hi = r.pick([3, 20, 1e4]);
    return [r.ints(n, 0, hi)];
  },
  stress: [
    { note: 'n = 10⁵ random heights', make: (r) => [r.ints(1e5, 0, 1e4)] },
    { note: 'n = 10⁵ increasing heights', make: () => [Array.from({ length: 1e5 }, (_, j) => Math.floor(j / 10))] },
  ],
  mutants: [
    {
      name: 'moves the taller line instead of the shorter',
      kind: 'greedy',
      fn: (h: number[]) => {
        let l = 0;
        let r = h.length - 1;
        let best = 0;
        while (l < r) {
          best = Math.max(best, (r - l) * Math.min(h[l], h[r]));
          if (h[l] > h[r]) l++;
          else r--;
        }
        return best;
      },
    },
    {
      name: 'area uses the taller line',
      kind: 'logic',
      fn: (h: number[]) => {
        let l = 0;
        let r = h.length - 1;
        let best = 0;
        while (l < r) {
          best = Math.max(best, (r - l) * Math.max(h[l], h[r]));
          if (h[l] < h[r]) l++;
          else r--;
        }
        return best;
      },
    },
    {
      name: 'width counted as r - l + 1',
      kind: 'off-by-one',
      fn: (h: number[]) => {
        let l = 0;
        let r = h.length - 1;
        let best = 0;
        while (l < r) {
          best = Math.max(best, (r - l + 1) * Math.min(h[l], h[r]));
          if (h[l] < h[r]) l++;
          else r--;
        }
        return best;
      },
    },
    {
      name: 'tries every pair (O(n²))',
      kind: 'slow',
      fn: (h: number[]) => {
        let best = 0;
        for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) best = Math.max(best, (j - i) * Math.min(h[i], h[j]));
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- trapping-rain-water

const trapRef = (h: number[]) => {
  let l = 0;
  let r = h.length - 1;
  let lm = 0;
  let rm = 0;
  let res = 0;
  while (l <= r) {
    if (lm <= rm) {
      lm = Math.max(lm, h[l]);
      res += lm - h[l++];
    } else {
      rm = Math.max(rm, h[r]);
      res += rm - h[r--];
    }
  }
  return res;
};

const trap: JudgeSpec = {
  id: 'trapping-rain-water',
  sig: { kind: 'fn', fn: 'trap', params: [{ name: 'height', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.height],
  ref: trapRef,
  validate: (h: number[]) => {
    if (h.length < 1 || h.length > 2e4) return '1 ≤ n ≤ 2·10⁴';
    return intsIn(h, 0, 1e5) ? null : '0 ≤ height[i] ≤ 10⁵';
  },
  cases: [
    { args: [[5]], note: 'single bar' },
    { args: [[3, 0, 3]], note: 'one pit' },
    { args: [[5, 0, 0, 0, 1]], note: 'water level set by the shorter right side' },
    { args: [[1, 0, 2, 0, 1]], note: 'two pits around a tall middle bar' },
    { args: [[4, 1, 1, 1, 4]], note: 'wide flat pit (not just local dips)' },
    { args: [[3, 2, 1, 2, 3]], note: 'nested basin' },
    { args: [[1e5, 0, 1e5]], note: 'maximum heights' },
    { args: [[0, 2, 0]], note: 'zero-height edges trap nothing' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    const hi = r.pick([3, 10, 1e5]);
    return [r.ints(n, 0, hi)];
  },
  stress: [
    { note: 'n = 2·10⁴ random heights', make: (r) => [r.ints(2e4, 0, 1e5)] },
    {
      note: 'n = 2·10⁴, tall ends with a deep basin (near-max total)',
      make: (r) => [[1e5, ...r.ints(2e4 - 2, 0, 3), 1e5]],
    },
  ],
  mutants: [
    {
      name: 'uses only the left maximum',
      kind: 'logic',
      fn: (h: number[]) => {
        let lm = 0;
        let res = 0;
        for (const v of h) {
          lm = Math.max(lm, v);
          res += lm - v;
        }
        return res;
      },
    },
    {
      name: 'water level = max(leftMax, rightMax)',
      kind: 'logic',
      fn: (h: number[]) => {
        const n = h.length;
        const L = new Array(n).fill(0);
        const R = new Array(n).fill(0);
        for (let i = 0; i < n; i++) L[i] = Math.max(i ? L[i - 1] : 0, h[i]);
        for (let i = n - 1; i >= 0; i--) R[i] = Math.max(i < n - 1 ? R[i + 1] : 0, h[i]);
        return h.reduce((s, v, i) => s + Math.max(L[i], R[i]) - v, 0);
      },
    },
    {
      name: 'only counts local dips between direct neighbours',
      kind: 'greedy',
      fn: (h: number[]) => {
        let res = 0;
        for (let i = 1; i + 1 < h.length; i++) res += Math.max(0, Math.min(h[i - 1], h[i + 1]) - h[i]);
        return res;
      },
    },
    {
      name: 'prefix maxima exclude the bar itself (negative water counted)',
      kind: 'off-by-one',
      fn: (h: number[]) => {
        const n = h.length;
        const L = new Array(n).fill(0);
        const R = new Array(n).fill(0);
        for (let i = 1; i < n; i++) L[i] = Math.max(L[i - 1], h[i - 1]);
        for (let i = n - 2; i >= 0; i--) R[i] = Math.max(R[i + 1], h[i + 1]);
        return h.reduce((s, v, i) => s + Math.min(L[i], R[i]) - v, 0);
      },
    },
  ],
};

export const specs: JudgeSpec[] = [validPalindrome, twoSumII, threeSum, container, trap];
