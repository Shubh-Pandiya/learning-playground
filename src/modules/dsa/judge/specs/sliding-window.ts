// Judge specs for Sliding Window. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';

const intsIn = (xs: unknown, lo: number, hi: number) => Array.isArray(xs) && xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
const PRINTABLE = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LETTERS = 'abcdefghijklmnopqrstuvwxyz' + UPPER;

// ---------------------------------------------------------------------------- best-time-to-buy-and-sell-stock

const bestTime: JudgeSpec = {
  id: 'best-time-to-buy-and-sell-stock',
  sig: { kind: 'fn', fn: 'maxProfit', params: [{ name: 'prices', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.prices],
  ref: (p: number[]) => {
    let lo = Infinity;
    let best = 0;
    for (const v of p) {
      best = Math.max(best, v - lo);
      lo = Math.min(lo, v);
    }
    return best;
  },
  validate: (p: number[]) => {
    if (p.length < 1 || p.length > 1e5) return '1 ≤ n ≤ 10⁵';
    return intsIn(p, 0, 1e4) ? null : '0 ≤ prices[i] ≤ 10⁴';
  },
  cases: [
    { args: [[5]], note: 'single day: no sale possible' },
    { args: [[9, 1]], note: 'max comes before min: profit 0' },
    { args: [[2, 9, 1, 3]], note: 'global min after global max; best uses the earlier min' },
    { args: [[3, 3, 3]], note: 'flat prices' },
    { args: [[1, 2, 3, 4, 5]], note: 'rising: buy first day, sell last day' },
    { args: [[0, 1e4]], note: 'extreme prices' },
    { args: [[4, 7, 1, 5]], note: 'a new low later with a smaller gain' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    const hi = r.pick([5, 50, 1e4]);
    return [r.ints(n, 0, hi)];
  },
  stress: [
    { note: 'n = 10⁵ random prices', make: (r) => [r.ints(1e5, 0, 1e4)] },
    { note: 'n = 10⁵ falling prices', make: () => [Array.from({ length: 1e5 }, (_, j) => 1e4 - Math.floor(j / 10))] },
  ],
  mutants: [
    { name: 'max − min of the whole array (ignores order)', kind: 'logic', fn: (p: number[]) => Math.max(...p.slice(0, 1e5)) - Math.min(...p.slice(0, 1e5)) },
    {
      name: 'largest single-day rise',
      kind: 'greedy',
      fn: (p: number[]) => p.reduce((b, v, i) => (i ? Math.max(b, v - p[i - 1]) : b), 0),
    },
    {
      name: 'best starts at -∞ (negative when prices only fall)',
      kind: 'edge',
      fn: (p: number[]) => {
        let lo = p[0];
        let best = p.length > 1 ? -Infinity : 0;
        for (let i = 1; i < p.length; i++) {
          best = Math.max(best, p[i] - lo);
          lo = Math.min(lo, p[i]);
        }
        return best;
      },
    },
    { name: 'sums every rise (multiple transactions)', kind: 'logic', fn: (p: number[]) => p.reduce((s, v, i) => s + (i && v > p[i - 1] ? v - p[i - 1] : 0), 0) },
    {
      name: 'tries every (buy, sell) pair (O(n²))',
      kind: 'slow',
      fn: (p: number[]) => {
        let best = 0;
        for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) best = Math.max(best, p[j] - p[i]);
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- longest-substring-without-repeating-characters

const longestNoRepeat = (s: string, key: (c: string) => string = (c) => c) => {
  const last = new Map<string, number>();
  let l = 0;
  let best = 0;
  for (let r = 0; r < s.length; r++) {
    const k = key(s[r]);
    const j = last.get(k);
    if (j !== undefined && j >= l) l = j + 1;
    last.set(k, r);
    best = Math.max(best, r - l + 1);
  }
  return best;
};

const longestSubstring: JudgeSpec = {
  id: 'longest-substring-without-repeating-characters',
  sig: { kind: 'fn', fn: 'lengthOfLongestSubstring', params: [{ name: 's', type: 'string' }], ret: 'int' },
  fromInput: (x) => [x.s],
  ref: (s: string) => longestNoRepeat(s),
  validate: (s: string) => {
    if (s.length > 5e4) return '0 ≤ s.length ≤ 5·10⁴';
    return [...s].every((c) => c >= ' ' && c <= '~') ? null : 'English letters, digits, symbols and spaces';
  },
  cases: [
    { args: [''], note: 'empty string → 0' },
    { args: [' '], note: 'a single space counts as a character' },
    { args: ['dvdf'], note: 'restarting at the repeated character loses "vdf"' },
    { args: ['abba'], note: 'the left edge must never move backwards' },
    { args: ['aA'], note: 'case-sensitive: a and A differ' },
    { args: ['tmmzuxt'], note: 'a repeat of a character already left of the window' },
    { args: ['abcdef'], note: 'all distinct: whole string' },
    { args: ['a b c a'], note: 'spaces repeat too' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 8) : r.int(0, 300);
    return [r.str(n, r.pick(['ab', 'abc', 'abcdef', 'aAbB ', PRINTABLE]))];
  },
  stress: [
    { note: 'length 5·10⁴ over all printable characters', make: (r) => [r.str(5e4, PRINTABLE)] },
    { note: 'length 5·10⁴ repeating the 95-character alphabet', make: () => [PRINTABLE.repeat(527).slice(0, 5e4)] },
  ],
  mutants: [
    {
      name: 'on a repeat, restarts the window at the current character',
      kind: 'logic',
      fn: (s: string) => {
        let seen = new Set<string>();
        let best = 0;
        for (const c of s) {
          if (seen.has(c)) seen = new Set();
          seen.add(c);
          best = Math.max(best, seen.size);
        }
        return best;
      },
    },
    {
      name: 'jumps the left edge without max() (can move backwards)',
      kind: 'boundary',
      fn: (s: string) => {
        const last = new Map<string, number>();
        let l = 0;
        let best = 0;
        for (let r = 0; r < s.length; r++) {
          if (last.has(s[r])) l = last.get(s[r])! + 1;
          last.set(s[r], r);
          best = Math.max(best, r - l + 1);
        }
        return best;
      },
    },
    { name: 'counts distinct characters of the whole string', kind: 'logic', fn: (s: string) => new Set(s).size },
    { name: 'treats upper and lower case as the same character', kind: 'edge', fn: (s: string) => longestNoRepeat(s, (c) => c.toLowerCase()) },
  ],
};

// ---------------------------------------------------------------------------- longest-repeating-character-replacement

const replRef = (s: string, k: number) => {
  const cnt = new Array(26).fill(0);
  let l = 0;
  let maxf = 0;
  let best = 0;
  for (let r = 0; r < s.length; r++) {
    maxf = Math.max(maxf, ++cnt[s.charCodeAt(r) - 65]);
    while (r - l + 1 - maxf > k) cnt[s.charCodeAt(l++) - 65]--;
    best = Math.max(best, r - l + 1);
  }
  return best;
};

const charReplacement: JudgeSpec = {
  id: 'longest-repeating-character-replacement',
  sig: { kind: 'fn', fn: 'characterReplacement', params: [{ name: 's', type: 'string' }, { name: 'k', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.s, x.k],
  ref: replRef,
  validate: (s: string, k: number) => {
    if (s.length < 1 || s.length > 1e5) return '1 ≤ s.length ≤ 10⁵';
    if (!/^[A-Z]+$/.test(s)) return 'uppercase English letters only';
    return Number.isInteger(k) && k >= 0 && k <= s.length ? null : '0 ≤ k ≤ s.length';
  },
  cases: [
    { args: ['A', 0], note: 'single letter, k = 0' },
    { args: ['ABCD', 4], note: 'k = n: whole string' },
    { args: ['AABBBC', 0], note: 'k = 0: longest existing run' },
    { args: ['BAAAB', 2], note: 'window starting with a minority letter' },
    { args: ['ABBB', 1], note: 'best window ends at the end' },
    { args: ['AAABBBBA', 1], note: 'most frequent letter overall is not the best target' },
    { args: ['ABAB', 0], note: 'alternating letters, no changes' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    const s = r.str(n, r.pick(['AB', 'ABC', 'AAB', UPPER]));
    return [s, r.bool(0.2) ? r.pick([0, n]) : r.int(0, Math.min(n, r.pick([2, 5, n])))];
  },
  stress: [
    { note: 'n = 10⁵ over two letters, k = 1000', make: (r) => [r.str(1e5, 'AB'), 1000] },
    { note: 'n = 10⁵ over 26 letters, k = 5·10⁴', make: (r) => [r.str(1e5, UPPER), 5e4] },
  ],
  mutants: [
    {
      name: 'counts the window against its first letter instead of the most frequent',
      kind: 'logic',
      fn: (s: string, k: number) => {
        let best = 0;
        let l = 0;
        for (let r = 0; r < s.length; r++) {
          const need = () => {
            let c = 0;
            for (let j = l; j <= r; j++) if (s[j] !== s[l]) c++;
            return c;
          };
          while (need() > k) l++;
          best = Math.max(best, r - l + 1);
        }
        return best;
      },
    },
    {
      name: 'shrinks while changes ≥ k (off by one)',
      kind: 'off-by-one',
      fn: (s: string, k: number) => {
        const cnt = new Array(26).fill(0);
        let l = 0;
        let maxf = 0;
        let best = 0;
        for (let r = 0; r < s.length; r++) {
          maxf = Math.max(maxf, ++cnt[s.charCodeAt(r) - 65]);
          while (l <= r && r - l + 1 - maxf >= k) cnt[s.charCodeAt(l++) - 65]--;
          best = Math.max(best, r - l + 1);
        }
        return best;
      },
    },
    {
      name: 'only targets the most frequent letter of the whole string',
      kind: 'greedy',
      fn: (s: string, k: number) => {
        const cnt = new Array(26).fill(0);
        for (const c of s) cnt[c.charCodeAt(0) - 65]++;
        const t = String.fromCharCode(65 + cnt.indexOf(Math.max(...cnt)));
        let l = 0;
        let bad = 0;
        let best = 0;
        for (let r = 0; r < s.length; r++) {
          if (s[r] !== t) bad++;
          while (bad > k) if (s[l++] !== t) bad--;
          best = Math.max(best, r - l + 1);
        }
        return best;
      },
    },
    {
      name: 'min(n, highest letter count + k) (ignores contiguity)',
      kind: 'logic',
      fn: (s: string, k: number) => {
        const cnt = new Array(26).fill(0);
        for (const c of s) cnt[c.charCodeAt(0) - 65]++;
        return Math.min(s.length, Math.max(...cnt) + k);
      },
    },
    {
      name: 'grows a window from every start (O(n²))',
      kind: 'slow',
      fn: (s: string, k: number) => {
        let best = 0;
        for (let l = 0; l < s.length; l++) {
          const cnt = new Array(26).fill(0);
          let maxf = 0;
          for (let r = l; r < s.length; r++) {
            maxf = Math.max(maxf, ++cnt[s.charCodeAt(r) - 65]);
            if (r - l + 1 - maxf > k) break;
            best = Math.max(best, r - l + 1);
          }
        }
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- permutation-in-string

const sameCounts = (a: string, b: string) => [...a].sort().join('') === [...b].sort().join('');

const permRef = (s1: string, s2: string) => {
  const n = s1.length;
  if (n > s2.length) return false;
  const c = new Array(26).fill(0);
  for (let i = 0; i < n; i++) {
    c[s1.charCodeAt(i) - 97]--;
    c[s2.charCodeAt(i) - 97]++;
  }
  let diff = c.filter((x) => x !== 0).length;
  if (!diff) return true;
  for (let r = n; r < s2.length; r++) {
    for (const [i, d] of [
      [s2.charCodeAt(r) - 97, 1],
      [s2.charCodeAt(r - n) - 97, -1],
    ]) {
      if (c[i] === 0) diff++;
      c[i] += d;
      if (c[i] === 0) diff--;
    }
    if (!diff) return true;
  }
  return false;
};

const permutationInString: JudgeSpec = {
  id: 'permutation-in-string',
  sig: { kind: 'fn', fn: 'checkInclusion', params: [{ name: 's1', type: 'string' }, { name: 's2', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.s1, x.s2],
  ref: permRef,
  validate: (s1: string, s2: string) => {
    if (s1.length < 1 || s1.length > 1e4 || s2.length < 1 || s2.length > 1e4) return '1 ≤ s1.length, s2.length ≤ 10⁴';
    return /^[a-z]+$/.test(s1) && /^[a-z]+$/.test(s2) ? null : 'lowercase English letters only';
  },
  cases: [
    { args: ['a', 'a'], note: 'single equal letters' },
    { args: ['ab', 'xxba'], note: 'match is the very last window' },
    { args: ['ab', 'baxx'], note: 'match is the very first window' },
    { args: ['abc', 'cxbxa'], note: 'all letters present but not contiguous' },
    { args: ['aab', 'abab'], note: 'repeated letter in s1' },
    { args: ['abc', 'bca'], note: 's2 is exactly a permutation of s1' },
    { args: ['abcd', 'abc'], note: 's1 longer than s2' },
    { args: ['adc', 'dcda'], note: 'permutation that is neither s1 nor its reverse' },
  ],
  gen: (r, i) => {
    const n1 = i < 40 ? r.size(1, 4) : r.int(1, 30);
    const alpha = r.pick(['ab', 'abc', 'abcde', 'abcdefghijklmnopqrstuvwxyz']);
    const s1 = r.str(n1, alpha);
    const n2 = i < 40 ? r.size(1, 9) : r.int(1, 300);
    let s2 = r.str(n2, alpha);
    if (r.bool(0.5) && n2 >= n1) {
      const at = r.int(0, n2 - n1);
      s2 = s2.slice(0, at) + r.shuffle(s1.split('')).join('') + s2.slice(at + n1);
    }
    return [s1, s2];
  },
  stress: [
    {
      note: 's1 of length 5000, s2 of length 10⁴, match at the end',
      make: (r) => {
        const s1 = r.str(5000, 'abc');
        return [s1, r.str(5000, 'abd') + r.shuffle(s1.split('')).join('')];
      },
    },
  ],
  mutants: [
    {
      name: 'only checks that s2 contains every letter of s1 with enough copies',
      kind: 'logic',
      fn: (s1: string, s2: string) => {
        const c = new Array(26).fill(0);
        for (const ch of s2) c[ch.charCodeAt(0) - 97]++;
        for (const ch of s1) if (--c[ch.charCodeAt(0) - 97] < 0) return false;
        return true;
      },
    },
    {
      name: 'window loop stops one early (last window skipped)',
      kind: 'off-by-one',
      fn: (s1: string, s2: string) => {
        for (let i = 0; i + s1.length < s2.length; i++) if (sameCounts(s1, s2.slice(i, i + s1.length))) return true;
        return false;
      },
    },
    {
      name: 'never checks the first window',
      kind: 'off-by-one',
      fn: (s1: string, s2: string) => {
        for (let i = 1; i + s1.length <= s2.length; i++) if (sameCounts(s1, s2.slice(i, i + s1.length))) return true;
        return false;
      },
    },
    {
      name: 'looks for s1 or its reverse only',
      kind: 'logic',
      fn: (s1: string, s2: string) => s2.includes(s1) || s2.includes([...s1].reverse().join('')),
    },
  ],
};

// ---------------------------------------------------------------------------- minimum-window-substring

/** All minimum covering windows [l, r) (empty when t can't be covered). */
const minWindows = (s: string, t: string, key: (c: string) => string = (c) => c, multiset = true): [number, number][] => {
  const need = new Map<string, number>();
  for (const c of t) need.set(key(c), multiset ? (need.get(key(c)) ?? 0) + 1 : 1);
  const have = new Map<string, number>();
  let missing = need.size;
  let best = Infinity;
  let out: [number, number][] = [];
  let l = 0;
  for (let r = 0; r < s.length; r++) {
    const c = key(s[r]);
    have.set(c, (have.get(c) ?? 0) + 1);
    if (need.has(c) && have.get(c) === need.get(c)) missing--;
    while (missing === 0) {
      const len = r - l + 1;
      if (len < best) {
        best = len;
        out = [];
      }
      if (len === best) out.push([l, r + 1]);
      const d = key(s[l]);
      have.set(d, have.get(d)! - 1);
      if (need.has(d) && have.get(d)! < need.get(d)!) missing++;
      l++;
    }
  }
  return out;
};

const minWindowRef = (s: string, t: string) => {
  const w = minWindows(s, t);
  return w.length ? s.slice(w[0][0], w[0][1]) : '';
};

const minWindow: JudgeSpec = {
  id: 'minimum-window-substring',
  sig: { kind: 'fn', fn: 'minWindow', params: [{ name: 's', type: 'string' }, { name: 't', type: 'string' }], ret: 'string' },
  fromInput: (x) => [x.s, x.t],
  ref: minWindowRef,
  validate: (s: string, t: string) => {
    if (s.length < 1 || s.length > 1e5 || t.length < 1 || t.length > 1e5) return '1 ≤ m, n ≤ 10⁵';
    if (!/^[A-Za-z]+$/.test(s) || !/^[A-Za-z]+$/.test(t)) return 'English letters only';
    const w = new Set(minWindows(s, t).map(([l, r]) => s.slice(l, r)));
    return w.size <= 1 ? null : 'the answer is unique';
  },
  cases: [
    { args: ['a', 'b'], note: 'no window at all' },
    { args: ['ab', 'abc'], note: 't longer than s' },
    { args: ['aab', 'aab'], note: 'the whole string, with a repeated letter' },
    { args: ['abXbaa', 'aa'], note: 'multiplicity: needs two a’s' },
    { args: ['aBcAb', 'Ab'], note: 'case-sensitive letters' },
    { args: ['bbaacb', 'abc'], note: 'answer ends at the last character' },
    { args: ['cabwefgewcwaefgcf', 'cae'], note: 'first covering window is not the shortest' },
    { args: ['ZZaZZ', 'a'], note: 'single-character answer in the middle' },
  ],
  gen: (r, i) => {
    for (;;) {
      const m = i < 40 ? r.int(1, 10) : r.int(1, 300);
      const alpha = r.pick(['ab', 'abc', 'aAbB', 'abcdefgh', LETTERS]);
      const s = r.str(m, alpha);
      let t = r.str(i < 40 ? r.size(1, 4) : r.int(1, 8), alpha);
      if (r.bool(0.5) && m > 1) {
        const a = r.int(0, m - 1);
        t = r.shuffle(s.slice(a, a + r.int(1, Math.min(8, m - a))).split('')).join('');
      }
      if (minWindow.validate(s, t) === null) return [s, t];
    }
  },
  stress: [
    {
      note: 'm = 10⁵, t of 4 letters met once near the end',
      make: (r) => {
        for (;;) {
          const s = r.str(1e5 - 6, 'abcdefghij') + 'XYqZW' + r.str(1, 'abc');
          if (minWindow.validate(s, 'XYZW') === null) return [s, 'XYZW'];
        }
      },
    },
    {
      note: 'm = n = 10⁵: the whole string is the only window',
      make: (r) => {
        const s = r.str(1e5, LETTERS);
        return [s, r.shuffle(s.split('')).join('')];
      },
    },
  ],
  mutants: [
    {
      name: 'ignores how many times a letter appears in t',
      kind: 'duplicate',
      fn: (s: string, t: string) => {
        const w = minWindows(s, t, undefined, false);
        return w.length ? s.slice(w[0][0], w[0][1]) : '';
      },
    },
    {
      name: 'case-insensitive matching',
      kind: 'edge',
      fn: (s: string, t: string) => {
        const w = minWindows(s, t, (c) => c.toLowerCase());
        return w.length ? s.slice(w[0][0], w[0][1]) : '';
      },
    },
    {
      name: 'returns the first covering window without shrinking it',
      kind: 'greedy',
      fn: (s: string, t: string) => {
        const need = new Map<string, number>();
        for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);
        let missing = t.length;
        for (let r = 0; r < s.length; r++) {
          const k = need.get(s[r]);
          if (k !== undefined) {
            if (k > 0) missing--;
            need.set(s[r], k - 1);
          }
          if (!missing) return s.slice(0, r + 1);
        }
        return '';
      },
    },
    {
      name: 'substring end off by one (drops the last character)',
      kind: 'off-by-one',
      fn: (s: string, t: string) => {
        const w = minWindows(s, t);
        return w.length ? s.slice(w[0][0], w[0][1] - 1) : '';
      },
    },
    {
      name: 'grows a window from every start (O(m²))',
      kind: 'slow',
      fn: (s: string, t: string) => {
        const need = new Map<string, number>();
        for (const c of t) need.set(c, (need.get(c) ?? 0) + 1);
        let best = '';
        for (let l = 0; l < s.length; l++) {
          const have = new Map(need);
          let missing = t.length;
          for (let r = l; r < s.length; r++) {
            const k = have.get(s[r]);
            if (k !== undefined) {
              if (k > 0) missing--;
              have.set(s[r], k - 1);
            }
            if (!missing) {
              if (!best || r - l + 1 < best.length) best = s.slice(l, r + 1);
              break;
            }
          }
        }
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- sliding-window-maximum

const swmRef = (nums: number[], k: number) => {
  const q: number[] = [];
  let h = 0;
  const out: number[] = [];
  for (let r = 0; r < nums.length; r++) {
    while (q.length > h && nums[q[q.length - 1]] < nums[r]) q.pop();
    q.push(r);
    if (q[h] <= r - k) h++;
    if (r >= k - 1) out.push(nums[q[h]]);
  }
  return out;
};

const slidingMax: JudgeSpec = {
  id: 'sliding-window-maximum',
  sig: { kind: 'fn', fn: 'maxSlidingWindow', params: [{ name: 'nums', type: 'int[]' }, { name: 'k', type: 'int' }], ret: 'int[]' },
  fromInput: (x) => [x.nums, x.k],
  ref: swmRef,
  validate: (nums: number[], k: number) => {
    if (nums.length < 1 || nums.length > 1e5) return '1 ≤ n ≤ 10⁵';
    if (!intsIn(nums, -1e4, 1e4)) return '-10⁴ ≤ nums[i] ≤ 10⁴';
    return Number.isInteger(k) && k >= 1 && k <= nums.length ? null : '1 ≤ k ≤ n';
  },
  cases: [
    { args: [[5], 1], note: 'single element' },
    { args: [[3, 1, 2], 3], note: 'k = n: one window' },
    { args: [[9, 8, 7, 6, 5], 2], note: 'decreasing: the front must expire' },
    { args: [[5, 5, 1, 1], 2], note: 'equal maxima: removing one copy must keep the other' },
    { args: [[1, 3, 1, 2, 0, 5], 3], note: 'max leaves exactly at the window edge' },
    { args: [[-1e4, -1e4, -9999], 2], note: 'negative extremes' },
    { args: [[4, 2, 12, 3], 1], note: 'k = 1: the array itself' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(1, 8) : r.int(1, 300);
    const range = r.pick([2, 10, 1e4]);
    return [r.ints(n, -range, range), r.bool(0.2) ? r.pick([1, n]) : r.int(1, Math.min(n, r.pick([3, 10, n])))];
  },
  stress: [
    { note: 'n = 10⁵, k = 5·10⁴, random', make: (r) => [r.ints(1e5, -1e4, 1e4), 5e4] },
    { note: 'n = 10⁵ decreasing, k = 3·10⁴', make: () => [Array.from({ length: 1e5 }, (_, j) => 1e4 - Math.floor(j / 5)), 3e4] },
  ],
  mutants: [
    {
      name: 'never expires the front of the deque',
      kind: 'logic',
      fn: (nums: number[], k: number) => {
        const q: number[] = [];
        const out: number[] = [];
        for (let r = 0; r < nums.length; r++) {
          while (q.length && nums[q[q.length - 1]] < nums[r]) q.pop();
          q.push(r);
          if (r >= k - 1) out.push(nums[q[0]]);
        }
        return out;
      },
    },
    {
      name: 'expires the front one step late',
      kind: 'off-by-one',
      fn: (nums: number[], k: number) => {
        const q: number[] = [];
        const out: number[] = [];
        for (let r = 0; r < nums.length; r++) {
          while (q.length && nums[q[q.length - 1]] < nums[r]) q.pop();
          q.push(r);
          if (q[0] < r - k) q.shift();
          if (r >= k - 1) out.push(nums[q[0]]);
        }
        return out;
      },
    },
    {
      name: 'value deque pops equal values, then expires by value',
      kind: 'duplicate',
      fn: (nums: number[], k: number) => {
        const q: number[] = [];
        const out: number[] = [];
        for (let r = 0; r < nums.length; r++) {
          while (q.length && q[q.length - 1] <= nums[r]) q.pop();
          q.push(nums[r]);
          if (r >= k && q[0] === nums[r - k]) q.shift();
          if (r >= k - 1) out.push(q[0]);
        }
        return out;
      },
    },
    {
      name: 'rescans every window (O(n·k))',
      kind: 'slow',
      fn: (nums: number[], k: number) => {
        const out: number[] = [];
        for (let i = 0; i + k <= nums.length; i++) {
          let m = -Infinity;
          for (let j = i; j < i + k; j++) m = Math.max(m, nums[j]);
          out.push(m);
        }
        return out;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [bestTime, longestSubstring, charReplacement, permutationInString, minWindow, slidingMax];
