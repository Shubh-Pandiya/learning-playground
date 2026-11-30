// Judge specs for Arrays & Hashing. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrder, anyOrderDeep } from '../check.ts';
import type { Rng } from '../rng.ts';

const twoSum: JudgeSpec = {
  id: 'two-sum',
  sig: { kind: 'fn', fn: 'twoSum', params: [{ name: 'nums', type: 'int[]' }, { name: 'target', type: 'int' }], ret: 'int[]' },
  fromInput: (x) => [x.nums, x.target],
  ref: (nums: number[], target: number) => {
    const seen = new Map<number, number>();
    for (let i = 0; i < nums.length; i++) {
      const j = seen.get(target - nums[i]);
      if (j !== undefined) return [j, i];
      seen.set(nums[i], i);
    }
    return [];
  },
  validate: (nums: number[], target: number) => {
    if (nums.length < 2 || nums.length > 1e4) return '2 ≤ n ≤ 10⁴';
    if (nums.some((v) => !Number.isInteger(v) || v < -1e9 || v > 1e9)) return '-10⁹ ≤ nums[i] ≤ 10⁹';
    if (!Number.isInteger(target) || target < -1e9 || target > 1e9) return '-10⁹ ≤ target ≤ 10⁹';
    const cnt = new Map<number, number>();
    for (const v of nums) cnt.set(v, (cnt.get(v) ?? 0) + 1);
    let pairs = 0;
    for (const [v, c] of cnt) {
      const w = target - v;
      if (w === v) pairs += (c * (c - 1)) / 2;
      else if (v < w && cnt.has(w)) pairs += c * cnt.get(w)!;
    }
    return pairs === 1 ? null : `exactly one valid answer (found ${pairs})`;
  },
  check: anyOrder,
  cases: [
    { args: [[3, 3], 6], note: 'two equal values make the target' },
    { args: [[3, 2, 4], 6], note: 'a value equal to target/2 must not pair with itself' },
    { args: [[-3, 4, 3, 90], 0], note: 'negatives summing to zero' },
    { args: [[0, 4, 3, 0], 0], note: 'zeros pair up' },
    { args: [[1, 5, 8, 2], 10], note: 'answer uses the last index' },
    { args: [[-1e9, 1e9 - 1, 5, 1e9], 0], note: 'extreme values' },
    { args: [[5, 1, 1, 7], 12], note: 'duplicates that are not part of the answer' },
    { args: [[1, 2], 3], note: 'smallest input' },
  ],
  gen: (r, i) => {
    const n = i < 30 ? r.int(2, 6) : r.int(2, 60);
    const range = r.pick([10, 1000, 1e9]);
    for (;;) {
      const nums = r.ints(n, -range, range);
      const a = r.int(0, n - 1);
      let b = r.int(0, n - 2);
      if (b >= a) b++;
      const target = nums[a] + nums[b];
      if (Math.abs(target) > 1e9) continue;
      if (twoSum.validate(nums, target) === null) return [nums, target];
    }
  },
  stress: [
    {
      note: 'n = 10⁴, answer at the very end',
      make: (r) => {
        const nums = r.distinct(1e4, 1, 4e8).map((v) => v * 2);
        nums[nums.length - 1] = 1;
        nums[nums.length - 2] = 3;
        return [nums, 4];
      },
    },
  ],
  mutants: [
    {
      name: 'inner loop starts at i (reuses the same element)',
      kind: 'off-by-one',
      fn: (nums: number[], t: number) => {
        for (let i = 0; i < nums.length; i++) for (let j = i; j < nums.length; j++) if (nums[i] + nums[j] === t) return [i, j];
        return [];
      },
    },
    {
      name: 'stores the value before checking for its complement',
      kind: 'duplicate',
      fn: (nums: number[], t: number) => {
        const m = new Map<number, number>();
        for (let i = 0; i < nums.length; i++) {
          m.set(nums[i], i);
          const j = m.get(t - nums[i]);
          if (j !== undefined) return [j, i];
        }
        return [];
      },
    },
    {
      name: 'sorts, then returns positions in the sorted array',
      kind: 'logic',
      fn: (nums: number[], t: number) => {
        const s = [...nums].sort((a, b) => a - b);
        let l = 0;
        let h = s.length - 1;
        while (l < h) {
          const x = s[l] + s[h];
          if (x === t) return [l, h];
          if (x < t) l++;
          else h--;
        }
        return [];
      },
    },
    {
      name: 'inner loop stops one early (misses the last index)',
      kind: 'boundary',
      fn: (nums: number[], t: number) => {
        for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length - 1; j++) if (nums[i] + nums[j] === t) return [i, j];
        return [];
      },
    },
    {
      name: 'returns the values instead of the indices',
      kind: 'logic',
      fn: (nums: number[], t: number) => {
        const m = new Map<number, number>();
        for (let i = 0; i < nums.length; i++) {
          if (m.has(t - nums[i])) return [t - nums[i], nums[i]];
          m.set(nums[i], i);
        }
        return [];
      },
    },
  ],
  note: 'Any order of the two indices is accepted.',
};

// ---------------------------------------------------------------------------- contains-duplicate

const intsIn = (xs: unknown, lo: number, hi: number) => Array.isArray(xs) && xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
const LOWER = /^[a-z]*$/;

const containsDuplicate: JudgeSpec = {
  id: 'contains-duplicate',
  sig: { kind: 'fn', fn: 'containsDuplicate', params: [{ name: 'nums', type: 'int[]' }], ret: 'bool' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => new Set(nums).size !== nums.length,
  validate: (nums: number[]) => {
    if (nums.length < 1 || nums.length > 1e5) return '1 ≤ n ≤ 10⁵';
    return intsIn(nums, -1e9, 1e9) ? null : '-10⁹ ≤ nums[i] ≤ 10⁹';
  },
  cases: [
    { args: [[7]], note: 'single element has no duplicate' },
    { args: [[7, 1, 2, 3, 4, 7]], note: 'duplicate at the first and last index (far apart)' },
    { args: [[1, 2, 3, 4, 5, 5]], note: 'duplicate in the last two positions' },
    { args: [[-3, 3]], note: 'a value and its negation are different' },
    { args: [[-1e9, 1e9, 0]], note: 'extreme values, all distinct' },
    { args: [[1e9, -1e9, 1e9]], note: 'duplicate of the maximum value' },
    { args: [[0, 0]], note: 'two zeros' },
    { args: [[3, 1, 4, 2, 5, 9, 8, 6, 7, 3]], note: 'non-adjacent duplicate in an unsorted array' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(2, 300);
    const range = r.pick([3, 50, 1e4, 1e9]);
    if (r.bool() && range >= n) return [r.distinct(n, -range, range)];
    return [r.ints(n, -range, range)];
  },
  stress: [
    { note: 'n = 10⁵ distinct values (no duplicate)', make: (r) => [r.distinct(1e5, -1e9, 1e9)] },
    {
      note: 'n = 10⁵, only duplicate at the two ends',
      make: (r) => {
        const v = r.distinct(1e5 - 1, -1e9, 1e9);
        return [[...v, v[0]]];
      },
    },
  ],
  mutants: [
    {
      name: 'only compares neighbours without sorting first',
      kind: 'logic',
      fn: (nums: number[]) => nums.some((v, i) => i > 0 && nums[i - 1] === v),
    },
    {
      name: 'inner loop stops one early (misses the last index)',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length - 1; j++) if (nums[i] === nums[j]) return true;
        return false;
      },
    },
    {
      name: 'keys the set by |value| (treats -x and x as equal)',
      kind: 'logic',
      fn: (nums: number[]) => new Set(nums.map(Math.abs)).size !== nums.length,
    },
    {
      name: 'compares every pair (O(n²))',
      kind: 'slow',
      fn: (nums: number[]) => {
        for (let i = 0; i < nums.length; i++) for (let j = i + 1; j < nums.length; j++) if (nums[i] === nums[j]) return true;
        return false;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- valid-anagram

const countLetters = (s: string) => {
  const c = new Array(26).fill(0);
  for (let i = 0; i < s.length; i++) c[s.charCodeAt(i) - 97]++;
  return c;
};

const validAnagram: JudgeSpec = {
  id: 'valid-anagram',
  sig: { kind: 'fn', fn: 'isAnagram', params: [{ name: 's', type: 'string' }, { name: 't', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.s, x.t],
  ref: (s: string, t: string) => s.length === t.length && countLetters(s).join() === countLetters(t).join(),
  validate: (s: string, t: string) => {
    if (s.length < 1 || s.length > 5e4 || t.length < 1 || t.length > 5e4) return '1 ≤ s.length, t.length ≤ 5·10⁴';
    return LOWER.test(s) && LOWER.test(t) ? null : 'lowercase English letters only';
  },
  cases: [
    { args: ['a', 'a'], note: 'single equal letters' },
    { args: ['a', 'ab'], note: 'every letter of s is in t, but t is longer' },
    { args: ['ab', 'a'], note: 's is longer than t' },
    { args: ['aab', 'abb'], note: 'same letter set, different counts' },
    { args: ['ad', 'bc'], note: 'same sum of character codes, different letters' },
    { args: ['aa', 'bb'], note: 'XOR of the characters is equal (0) but strings differ' },
    { args: ['listen', 'silent'], note: 'true anagram, every letter once' },
    { args: ['zzzyyx', 'xyzzyz'], note: 'repeated letters at the end of the alphabet' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 400);
    const alpha = r.pick(['ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']);
    const s = r.str(n, alpha);
    const mode = r.int(0, 3);
    if (mode === 0) return [s, r.str(r.bool() ? n : r.int(1, n + 2), alpha)];
    const t = r.shuffle(s.split(''));
    if (mode === 2) t[r.int(0, n - 1)] = r.pick(alpha.split(''));
    if (mode === 3 && r.bool()) t.push(r.pick(alpha.split('')));
    else if (mode === 3 && n > 1) t.pop();
    return [s, t.join('')];
  },
  stress: [
    {
      note: 's, t of length 5·10⁴, anagrams',
      make: (r) => {
        const s = r.str(5e4);
        return [s, r.shuffle(s.split('')).join('')];
      },
    },
  ],
  mutants: [
    {
      name: 'compares the sets of letters (ignores counts)',
      kind: 'duplicate',
      fn: (s: string, t: string) => {
        const a = [...new Set(s)].sort().join('');
        return a === [...new Set(t)].sort().join('');
      },
    },
    {
      name: 'no length check: only verifies t has every letter of s',
      kind: 'edge',
      fn: (s: string, t: string) => {
        const c = countLetters(t);
        for (const ch of s) if (--c[ch.charCodeAt(0) - 97] < 0) return false;
        return true;
      },
    },
    {
      name: 'compares the sum of character codes',
      kind: 'logic',
      fn: (s: string, t: string) => {
        let x = 0;
        for (const ch of s) x += ch.charCodeAt(0);
        for (const ch of t) x -= ch.charCodeAt(0);
        return s.length === t.length && x === 0;
      },
    },
    {
      name: 'XORs all characters together',
      kind: 'logic',
      fn: (s: string, t: string) => {
        let x = 0;
        for (const ch of s + t) x ^= ch.charCodeAt(0);
        return s.length === t.length && x === 0;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- group-anagrams

const groupBy = (strs: string[], key: (s: string) => string) => {
  const m = new Map<string, string[]>();
  for (const s of strs) {
    const k = key(s);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(s);
  }
  return [...m.values()];
};

const groupAnagrams: JudgeSpec = {
  id: 'group-anagrams',
  sig: { kind: 'fn', fn: 'groupAnagrams', params: [{ name: 'strs', type: 'string[]' }], ret: 'List<List<string>>' },
  fromInput: (x) => [x.strs],
  ref: (strs: string[]) => groupBy(strs, (s) => countLetters(s).join(',')),
  validate: (strs: string[]) => {
    if (strs.length < 1 || strs.length > 1e4) return '1 ≤ strs.length ≤ 10⁴';
    if (strs.some((s) => typeof s !== 'string' || s.length > 100)) return '0 ≤ strs[i].length ≤ 100';
    return strs.every((s) => LOWER.test(s)) ? null : 'lowercase English letters only';
  },
  check: anyOrderDeep,
  cases: [
    { args: [['', '']], note: 'two empty strings form one group' },
    { args: [['a', 'a', 'a']], note: 'duplicate words stay in the group (all three)' },
    { args: [['aab', 'abb', 'bab', 'aba']], note: 'same letters, different counts must be separate groups' },
    { args: [['ad', 'bc', 'da']], note: 'equal character-code sums are not anagrams' },
    { args: [['abbbbbbbbbbb', 'aaaaaaaaaaab', 'babbbbbbbbbb']], note: 'counts 1,11 vs 11,1 collide if the count key has no separator' },
    { args: [['', 'b', '', 'a']], note: 'empty strings mixed with letters' },
    { args: [['xyz', 'zyx', 'yxz', 'abc']], note: 'one big group and a singleton' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 120);
    const alpha = r.pick(['ab', 'abc', 'abcde', 'abcdefghijklmnopqrstuvwxyz']);
    const maxLen = r.pick([0, 3, 6, 15]);
    const base = Array.from({ length: r.int(1, 4) }, () => r.str(r.int(0, maxLen), alpha));
    return [Array.from({ length: n }, () => (r.bool(0.6) ? r.shuffle(r.pick(base).split('')).join('') : r.str(r.int(0, maxLen), alpha)))];
  },
  stress: [
    {
      note: '10⁴ words of length 100',
      make: (r) => {
        const base = Array.from({ length: 300 }, () => r.str(100, 'abcdef'));
        return [Array.from({ length: 1e4 }, () => r.shuffle(r.pick(base).split('')).join(''))];
      },
    },
  ],
  mutants: [
    { name: 'key = sorted set of letters (ignores counts)', kind: 'duplicate', fn: (strs: string[]) => groupBy(strs, (s) => [...new Set(s)].sort().join('')) },
    {
      name: 'key = sum of character codes',
      kind: 'logic',
      fn: (strs: string[]) => groupBy(strs, (s) => String([...s].reduce((a, c) => a + c.charCodeAt(0), 0))),
    },
    { name: 'count key joined without a separator', kind: 'logic', fn: (strs: string[]) => groupBy(strs, (s) => countLetters(s).join('')) },
    {
      name: 'stores each group as a set (drops duplicate words)',
      kind: 'duplicate',
      fn: (strs: string[]) => groupBy([...new Set(strs)], (s) => countLetters(s).join(',')),
    },
    { name: 'skips empty strings', kind: 'edge', fn: (strs: string[]) => groupBy(strs.filter((s) => s.length > 0), (s) => countLetters(s).join(',')) },
  ],
};

// ---------------------------------------------------------------------------- top-k-frequent-elements

const counts = (nums: number[]) => {
  const m = new Map<number, number>();
  for (const v of nums) m.set(v, (m.get(v) ?? 0) + 1);
  return m;
};

const topK: JudgeSpec = {
  id: 'top-k-frequent-elements',
  sig: { kind: 'fn', fn: 'topKFrequent', params: [{ name: 'nums', type: 'int[]' }, { name: 'k', type: 'int' }], ret: 'int[]' },
  fromInput: (x) => [x.nums, x.k],
  ref: (nums: number[], k: number) =>
    [...counts(nums)]
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map((e) => e[0]),
  validate: (nums: number[], k: number) => {
    if (nums.length < 1 || nums.length > 1e5) return '1 ≤ n ≤ 10⁵';
    if (!intsIn(nums, -1e4, 1e4)) return '-10⁴ ≤ nums[i] ≤ 10⁴';
    const c = [...counts(nums).values()].sort((a, b) => b - a);
    if (!Number.isInteger(k) || k < 1 || k > c.length) return '1 ≤ k ≤ number of distinct values';
    return k === c.length || c[k - 1] > c[k] ? null : 'the answer is unique';
  },
  check: anyOrder,
  cases: [
    { args: [[5, 5, 5], 1], note: 'one value with count n (the top bucket)' },
    { args: [[1, 1, 2, 2, 3], 2], note: 'two values tie in count and both are in the answer' },
    { args: [[4, 6, 8], 3], note: 'k = number of distinct values, all counts 1' },
    { args: [[-1, -1, 2, 3, -1, 3], 2], note: 'negative values' },
    { args: [[1e4, -1e4, 1e4], 1], note: 'extreme values' },
    { args: [[7, 8, 8, 9, 9, 9, 7, 9], 1], note: 'clear winner while the runners-up tie (k = 1)' },
    { args: [[3, 1, 3, 2, 1, 3], 3], note: 'k includes the count-1 bucket' },
  ],
  gen: (r, i) => {
    for (;;) {
      const m = i < 40 ? r.size(1, 5) : r.int(1, 40);
      const vals = r.distinct(m, ...(r.pick([[-50, 50], [-1e4, 1e4]] as const)) as [number, number]);
      const maxC = r.pick([3, 6, 20]);
      const nums: number[] = [];
      for (const v of vals) for (let c = r.int(1, maxC); c > 0; c--) nums.push(v);
      r.shuffle(nums);
      const ks = Array.from({ length: m }, (_, j) => j + 1).filter((k) => topK.validate(nums, k) === null);
      if (ks.length) return [nums, r.pick(ks)];
    }
  },
  stress: [
    {
      note: 'n ≈ 10⁵, 446 distinct counts, k = 223',
      make: (r) => {
        const vals = r.distinct(446, -1e4, 1e4);
        const nums: number[] = [];
        vals.forEach((v, j) => {
          for (let c = 0; c <= j; c++) nums.push(v);
        });
        return [r.shuffle(nums), 223];
      },
    },
    {
      note: 'n = 10⁵ over all 20001 values, k = all distinct',
      make: (r) => {
        const nums = Array.from({ length: 1e5 }, (_, j) => (j % 20001) - 1e4);
        return [r.shuffle(nums), 20001];
      },
    },
  ],
  mutants: [
    {
      name: 'bucket array of size n (a count of n is lost)',
      kind: 'off-by-one',
      fn: (nums: number[], k: number) => {
        const freq: number[][] = Array.from({ length: nums.length }, () => []);
        for (const [v, c] of counts(nums)) if (c < nums.length) freq[c].push(v);
        const res: number[] = [];
        for (let c = freq.length - 1; c > 0; c--) for (const v of freq[c]) if (res.length < k) res.push(v);
        return res;
      },
    },
    {
      name: 'bucket stores one value per count (overwrites ties)',
      kind: 'duplicate',
      fn: (nums: number[], k: number) => {
        const freq: number[][] = Array.from({ length: nums.length + 1 }, () => []);
        for (const [v, c] of counts(nums)) freq[c] = [v];
        const res: number[] = [];
        for (let c = freq.length - 1; c > 0; c--) for (const v of freq[c]) if (res.length < k) res.push(v);
        return res;
      },
    },
    {
      name: 'bucket loop stops before count 1',
      kind: 'boundary',
      fn: (nums: number[], k: number) => {
        const freq: number[][] = Array.from({ length: nums.length + 1 }, () => []);
        for (const [v, c] of counts(nums)) freq[c].push(v);
        const res: number[] = [];
        for (let c = freq.length - 1; c > 1; c--) for (const v of freq[c]) if (res.length < k) res.push(v);
        return res;
      },
    },
    {
      name: 'sorts by count ascending (returns the least frequent)',
      kind: 'logic',
      fn: (nums: number[], k: number) =>
        [...counts(nums)]
          .sort((a, b) => a[1] - b[1])
          .slice(0, k)
          .map((e) => e[0]),
    },
  ],
  note: 'Any order of the k values is accepted.',
};

// ---------------------------------------------------------------------------- encode-and-decode-strings

const ASCII256 = Array.from({ length: 256 }, (_, c) => String.fromCharCode(c)).join('');

/** Length-prefixed codec with a header of `w` characters (0 = variable width, '#'-terminated). */
const lenCodec = (strs: string[], w: number) => {
  const enc = strs.map((s) => (w ? String(s.length).padStart(w, '0').slice(-w) : `${s.length}#`) + s).join('');
  const out: string[] = [];
  let i = 0;
  while (i < enc.length) {
    let j = i + w;
    if (!w) {
      j = enc.indexOf('#', i);
      if (j < 0) break;
    }
    const len = Number(enc.slice(i, j));
    if (!Number.isFinite(len)) break;
    const st = w ? j : j + 1;
    out.push(enc.slice(st, st + len));
    i = st + len;
  }
  return out;
};

const encodeDecode: JudgeSpec = {
  id: 'encode-and-decode-strings',
  sig: {
    kind: 'roundtrip',
    cls: 'Codec',
    encode: { name: 'encode', param: { name: 'strs', type: 'List<string>' } },
    decode: { name: 'decode', param: { name: 's', type: 'string' } },
  },
  fromInput: (x) => [x.strs],
  ref: (strs: string[]) => [...strs],
  validate: (strs: string[]) => {
    if (strs.length < 1 || strs.length > 200) return '1 ≤ strs.length ≤ 200';
    if (strs.some((s) => typeof s !== 'string' || s.length > 200)) return '0 ≤ strs[i].length ≤ 200';
    return strs.every((s) => [...s].every((c) => c.charCodeAt(0) < 256)) ? null : 'ASCII characters (codes 0–255) only';
  },
  cases: [
    { args: [['']], note: 'a single empty string' },
    { args: [['', '', '']], note: 'only empty strings' },
    { args: [['a,b', ',', '']], note: 'commas inside the data' },
    { args: [['3#abc', '#', '##', '12#']], note: 'strings that look like length headers' },
    { args: [['abcdefghijk', '0123456789']], note: 'lengths ≥ 10 (multi-digit header)' },
    { args: [['x'.repeat(150), 'y'.repeat(200), 'z'.repeat(99)]], note: 'lengths ≥ 100 (three-digit header)' },
    { args: [['\n', ' ', '\t\r', '\u0000', '\u00ff']], note: 'whitespace, NUL and code 255' },
    { args: [['42', '7', '']], note: 'strings made only of digits' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 200);
    const alpha = r.pick(['ab', '#0123456789', '#,|; ab', ASCII256, 'abc#']);
    const maxLen = i < 40 ? 4 : r.pick([12, 40, 200]);
    return [Array.from({ length: n }, () => r.str(r.bool(0.2) ? 0 : r.int(0, maxLen), alpha))];
  },
  stress: [
    { note: '200 strings of length 200 over all 256 ASCII codes', make: (r) => [Array.from({ length: 200 }, () => r.str(200, ASCII256))] },
    { note: '200 strings of length 200 made of digits and #', make: (r) => [Array.from({ length: 200 }, () => r.str(200, '#0123456789'))] },
  ],
  mutants: [
    { name: 'joins with "," and splits on ","', kind: 'logic', fn: (strs: string[]) => strs.join(',').split(',') },
    { name: 'one-character length header (breaks at length ≥ 10)', kind: 'boundary', fn: (strs: string[]) => lenCodec(strs, 1) },
    { name: 'fixed two-digit length header (breaks at length ≥ 100)', kind: 'boundary', fn: (strs: string[]) => lenCodec(strs, 2) },
    {
      name: 'decode returns [] for an empty encoding (loses [""])',
      kind: 'edge',
      fn: (strs: string[]) => {
        const enc = strs.join('\u0100');
        return enc === '' ? [] : enc.split('\u0100');
      },
    },
  ],
  note: 'Tested as decode(encode(strs)); the encoded string must round-trip any of the 256 ASCII codes.',
};

// ---------------------------------------------------------------------------- product-of-array-except-self

const I32 = 2 ** 31;
const fitsPrefix = (nums: number[]) => {
  for (const seq of [nums, [...nums].reverse()]) {
    let p = 1;
    for (const v of seq) {
      p *= v;
      if (p < -I32 || p > I32 - 1) return false;
    }
  }
  return true;
};

const productExceptSelf: JudgeSpec = {
  id: 'product-of-array-except-self',
  sig: { kind: 'fn', fn: 'productExceptSelf', params: [{ name: 'nums', type: 'int[]' }], ret: 'int[]' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => {
    const n = nums.length;
    const res = new Array(n).fill(1);
    let p = 1;
    for (let i = 0; i < n; i++) {
      res[i] = p;
      p *= nums[i];
    }
    p = 1;
    for (let i = n - 1; i >= 0; i--) {
      res[i] = res[i] * p || 0;
      p *= nums[i];
    }
    return res;
  },
  validate: (nums: number[]) => {
    if (nums.length < 2 || nums.length > 1e5) return '2 ≤ n ≤ 10⁵';
    if (!intsIn(nums, -30, 30)) return '-30 ≤ nums[i] ≤ 30';
    return fitsPrefix(nums) ? null : 'every prefix/suffix product fits in 32 bits';
  },
  cases: [
    { args: [[2, 3]], note: 'smallest input' },
    { args: [[0, 5]], note: 'zero at the first index' },
    { args: [[4, 0, 0, 3]], note: 'two zeros: every answer is 0' },
    { args: [[-1, -1, -1, -1]], note: 'all negatives (sign flips)' },
    { args: [[3, 0, -2, 5]], note: 'a single zero: only its position is non-zero' },
    { args: [[30, 30, 30, 30, 30, 30, -2]], note: 'large products near the 32-bit limit' },
    { args: [[1, 2, 3, 4, 5, 7]], note: 'last element changes the first answer' },
  ],
  gen: (r, i) => {
    for (;;) {
      const n = i < 40 ? r.size(2, 7) : r.int(2, 200);
      const nums = n <= 8 ? r.ints(n, ...(r.pick([[-30, 30], [-3, 3], [0, 2]] as const)) as [number, number]) : Array.from({ length: n }, () => (r.bool(0.9) ? r.pick([1, -1]) : r.int(-4, 4)));
      if (fitsPrefix(nums)) return [nums];
    }
  },
  stress: [
    {
      note: 'n = 10⁵ of ±1 with a few larger factors',
      make: (r) => {
        const nums = Array.from({ length: 1e5 }, () => r.pick([1, -1]));
        for (let k = 0; k < 15; k++) nums[r.int(0, 1e5 - 1)] = r.pick([2, -2, 3]);
        return fitsPrefix(nums) ? [nums] : [nums.map((v) => Math.sign(v))];
      },
    },
  ],
  mutants: [
    {
      name: 'total product divided by nums[i] (breaks on zeros)',
      kind: 'edge',
      fn: (nums: number[]) => {
        const t = nums.reduce((a, b) => a * b, 1);
        return nums.map((v) => Math.trunc(t / v));
      },
    },
    {
      name: 'division with a zero special case that ignores a second zero',
      kind: 'edge',
      fn: (nums: number[]) => {
        let p = 1;
        let zeros = 0;
        for (const v of nums) if (v === 0) zeros++;
        else p *= v;
        return nums.map((v) => (v === 0 ? p : zeros ? 0 : p / v));
      },
    },
    {
      name: 'prefix includes the element itself',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        const n = nums.length;
        const res = new Array(n).fill(1);
        let p = 1;
        for (let i = 0; i < n; i++) {
          p *= nums[i];
          res[i] = p;
        }
        p = 1;
        for (let i = n - 1; i >= 0; i--) {
          res[i] = res[i] * p || 0;
          p *= nums[i];
        }
        return res;
      },
    },
    {
      name: 'suffix loop stops at index 1',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        const n = nums.length;
        const res = new Array(n).fill(1);
        let p = 1;
        for (let i = 0; i < n; i++) {
          res[i] = p;
          p *= nums[i];
        }
        p = 1;
        for (let i = n - 1; i > 0; i--) {
          res[i] = res[i] * p || 0;
          p *= nums[i];
        }
        return res;
      },
    },
    {
      name: 'recomputes each product from scratch (O(n²))',
      kind: 'slow',
      fn: (nums: number[]) =>
        nums.map((_, i) => {
          let p = 1;
          for (let j = 0; j < nums.length; j++) if (j !== i) p *= nums[j];
          return p || 0;
        }),
    },
  ],
};

// ---------------------------------------------------------------------------- valid-sudoku

type Board = string[][];

const sudokuOk = (b: Board, boxOf = (r: number, c: number) => Math.floor(r / 3) * 3 + Math.floor(c / 3), opts: { rows?: boolean; cols?: boolean; boxes?: boolean; lastRow?: number; skipDot?: boolean } = {}) => {
  const { rows = true, cols = true, boxes = true, lastRow = 9, skipDot = true } = opts;
  const seen = new Set<string>();
  for (let r = 0; r < lastRow; r++)
    for (let c = 0; c < 9; c++) {
      const v = b[r][c];
      if (v === '.' && skipDot) continue;
      const keys = [rows && `r${r}${v}`, cols && `c${c}${v}`, boxes && `b${boxOf(r, c)}${v}`].filter(Boolean) as string[];
      if (keys.some((k) => seen.has(k))) return false;
      for (const k of keys) seen.add(k);
    }
  return true;
};

const solvedGrid = (r: Rng): Board => {
  const digits = r.shuffle(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  const order = () => r.shuffle([0, 1, 2]).flatMap((band) => r.shuffle([0, 1, 2]).map((k) => band * 3 + k));
  const rows = order();
  const cols = order();
  return rows.map((ri) => cols.map((ci) => digits[(ri * 3 + Math.floor(ri / 3) + ci) % 9]));
};

const emptyBoard = (): Board => Array.from({ length: 9 }, () => new Array(9).fill('.'));

/** A random board: sparse/dense valid, or with exactly one kind of conflict (row / column / box only). */
const sudokuBoard = (r: Rng, mode: number, fill: number): Board => {
  const g = solvedGrid(r);
  const b = g.map((row) => row.map((v) => (r.bool(fill) ? v : '.')));
  if (mode === 0) return b;
  if (mode === 4) return b.map((row) => row.map((v) => (v === '.' ? v : String(r.int(1, 9)))));
  // pick two cells that share exactly one unit, copy a digit across and clear other clashes
  const r1 = r.int(0, 8);
  const c1 = r.int(0, 8);
  let r2 = r1;
  let c2 = c1;
  const otherIn = (x: number) => {
    const opts = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((y) => Math.floor(y / 3) !== Math.floor(x / 3));
    return r.pick(opts);
  };
  const otherSame = (x: number) => r.pick([0, 1, 2].map((k) => Math.floor(x / 3) * 3 + k).filter((y) => y !== x));
  if (mode === 1) c2 = otherIn(c1);
  else if (mode === 2) r2 = otherIn(r1);
  else {
    r2 = otherSame(r1);
    c2 = otherSame(c1);
  }
  const v = g[r1][c1];
  b[r1][c1] = v;
  const box = (rr: number, cc: number) => Math.floor(rr / 3) * 3 + Math.floor(cc / 3);
  for (let rr = 0; rr < 9; rr++)
    for (let cc = 0; cc < 9; cc++) {
      if ((rr === r1 && cc === c1) || b[rr][cc] !== v) continue;
      if (rr === r2 || cc === c2 || box(rr, cc) === box(r2, c2) || rr === r1 || cc === c1 || box(rr, cc) === box(r1, c1)) b[rr][cc] = '.';
    }
  b[r2][c2] = v;
  return b;
};

const board = (cells: [number, number, string][]): Board => {
  const b = emptyBoard();
  for (const [r, c, v] of cells) b[r][c] = v;
  return b;
};

const validSudoku: JudgeSpec = {
  id: 'valid-sudoku',
  sig: { kind: 'fn', fn: 'isValidSudoku', params: [{ name: 'board', type: 'char[][]' }], ret: 'bool' },
  fromInput: (x) => [x.board],
  ref: (b: Board) => sudokuOk(b),
  validate: (b: Board) => {
    if (b.length !== 9 || b.some((row) => !Array.isArray(row) || row.length !== 9)) return 'board is 9×9';
    return b.every((row) => row.every((v) => /^[1-9.]$/.test(v))) ? null : 'cells are "1"–"9" or "."';
  },
  cases: [
    { args: [emptyBoard()], note: 'empty board is valid' },
    { args: [board([[8, 0, '4'], [8, 8, '4']])], note: 'row conflict only in the last row' },
    { args: [board([[0, 8, '7'], [8, 8, '7']])], note: 'column conflict only in the last column' },
    { args: [board([[6, 6, '2'], [8, 8, '2']])], note: 'box conflict only (bottom-right box, different row and column)' },
    { args: [board([[0, 3, '5'], [3, 0, '5'], [1, 6, '5'], [6, 1, '9'], [2, 3, '9']])], note: 'same digit in boxes (0,1) and (1,0) is fine' },
    { args: [board([[4, 4, '1'], [4, 5, '.'], [3, 3, '1']])], note: 'box conflict in the centre box' },
    { args: [board([[0, 0, '1'], [0, 1, '2'], [0, 2, '3'], [1, 0, '4'], [1, 1, '5'], [1, 2, '6'], [2, 0, '7'], [2, 1, '8'], [2, 2, '9']])], note: 'one full valid box, rest empty' },
  ],
  gen: (r, i) => [sudokuBoard(r, i % 5, i < 50 ? r.pick([0.2, 0.5, 0.9]) : r.pick([0.3, 1]))],
  stress: [{ note: 'fully solved valid board', make: (r) => [solvedGrid(r)] }],
  mutants: [
    { name: 'skips the 3×3 box check', kind: 'logic', fn: (b: Board) => sudokuOk(b, undefined, { boxes: false }) },
    { name: 'skips the column check', kind: 'logic', fn: (b: Board) => sudokuOk(b, undefined, { cols: false }) },
    { name: 'box index r/3 + c/3 (boxes collide)', kind: 'logic', fn: (b: Board) => sudokuOk(b, (r, c) => Math.floor(r / 3) + Math.floor(c / 3)) },
    { name: 'row loop stops at 8 (last row never checked)', kind: 'off-by-one', fn: (b: Board) => sudokuOk(b, undefined, { lastRow: 8 }) },
    { name: 'does not skip "." cells', kind: 'edge', fn: (b: Board) => sudokuOk(b, undefined, { skipDot: false }) },
  ],
};

// ---------------------------------------------------------------------------- longest-consecutive-sequence

const longestRunSorted = (s: number[], dupResets: boolean, finalCheck: boolean) => {
  if (!s.length) return 0;
  let best = 0;
  let cur = 1;
  for (let i = 1; i < s.length; i++) {
    if (s[i] === s[i - 1] && !dupResets) continue;
    if (s[i] === s[i - 1] + 1) cur++;
    else {
      best = Math.max(best, cur);
      cur = 1;
    }
  }
  return finalCheck ? Math.max(best, cur) : best;
};

const longestConsecutive: JudgeSpec = {
  id: 'longest-consecutive-sequence',
  sig: { kind: 'fn', fn: 'longestConsecutive', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => {
    const set = new Set(nums);
    let best = 0;
    for (const v of set) {
      if (set.has(v - 1)) continue;
      let len = 1;
      while (set.has(v + len)) len++;
      best = Math.max(best, len);
    }
    return best;
  },
  validate: (nums: number[]) => {
    if (nums.length > 1e5) return '0 ≤ n ≤ 10⁵';
    return intsIn(nums, -1e9, 1e9) ? null : '-10⁹ ≤ nums[i] ≤ 10⁹';
  },
  cases: [
    { args: [[]], note: 'empty array → 0' },
    { args: [[42]], note: 'single element → 1' },
    { args: [[1, 2, 2, 3]], note: 'a duplicate inside the run must not break it' },
    { args: [[10, 1, 2, 3]], note: 'longest run is at the end after sorting' },
    { args: [[9, 10, 8]], note: '8, 9, 10 (string sort would put 10 before 8)' },
    { args: [[-1, 1, 0, -2]], note: 'run crosses zero with negatives' },
    { args: [[1e9, -1e9, 1e9 - 1]], note: 'extreme values' },
    { args: [[5, 5, 5]], note: 'all duplicates → 1' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 8) : r.int(0, 400);
    const range = r.pick([5, 30, 200, 1e9]);
    return [r.ints(n, -range, range)];
  },
  stress: [
    { note: 'n = 10⁵, one shuffled run of consecutive values', make: (r) => [r.shuffle(Array.from({ length: 1e5 }, (_, j) => j - 5e4))] },
    { note: 'n = 10⁵, two interleaved runs (step 2)', make: (r) => [r.shuffle(Array.from({ length: 1e5 }, (_, j) => 2 * j))] },
  ],
  mutants: [
    { name: 'sorted scan: a duplicate resets the run', kind: 'duplicate', fn: (nums: number[]) => longestRunSorted([...nums].sort((a, b) => a - b), true, true) },
    { name: 'sorted scan: never compares the final run', kind: 'edge', fn: (nums: number[]) => longestRunSorted([...nums].sort((a, b) => a - b), false, false) },
    { name: 'default (string) sort before scanning', kind: 'logic', fn: (nums: number[]) => longestRunSorted([...nums].sort(), false, true) },
    {
      name: 'walks forward from every value, not just run starts (O(n²))',
      kind: 'slow',
      fn: (nums: number[]) => {
        const set = new Set(nums);
        let best = 0;
        for (const v of set) {
          let len = 1;
          while (set.has(v + len)) len++;
          best = Math.max(best, len);
        }
        return best;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [twoSum, containsDuplicate, validAnagram, groupAnagrams, topK, encodeDecode, productExceptSelf, validSudoku, longestConsecutive];
