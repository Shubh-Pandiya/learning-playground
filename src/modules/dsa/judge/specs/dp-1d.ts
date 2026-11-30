// Judge specs for 1-D Dynamic Programming. See judge/specs/AUTHORING.md.

import type { Checker, JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';

const INT_MAX = 2147483647;
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const ALNUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// ---------------------------------------------------------------------------- climbing-stairs

const climbRef = (n: number) => {
  let a = 1;
  let b = 1;
  for (let i = 2; i <= n; i++) [a, b] = [b, a + b];
  return b;
};

const climbingStairs: JudgeSpec = {
  id: 'climbing-stairs',
  exhaustive: true, // n = 1..45: every input is tested
  sig: { kind: 'fn', fn: 'climbStairs', params: [{ name: 'n', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.n],
  ref: climbRef,
  validate: (n: number) => (Number.isInteger(n) && n >= 1 && n <= 45 ? null : '1 ≤ n ≤ 45'),
  cases: [
    { args: [1], note: 'single step: base case n = 1' },
    { args: [4], note: 'first value where 1/2/3-step counting differs' },
    { args: [44], note: 'large n: answer near the 32-bit limit' },
  ],
  // only 45 inputs exist; cover every n below the stress size
  gen: (_r, i) => [(i % 43) + 1],
  stress: [{ note: 'n = 45 (largest answer; plain recursion makes ~3·10⁹ calls)', make: () => [45] }],
  mutants: [
    {
      name: 'base case dp[0] = 0 (shifted Fibonacci)',
      kind: 'edge',
      fn: (n: number) => {
        const dp = [0, 1];
        for (let i = 2; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2];
        return dp[n];
      },
    },
    {
      name: 'returns dp[n - 1]',
      kind: 'off-by-one',
      fn: (n: number) => {
        const dp = [1, 1];
        for (let i = 2; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2];
        return dp[n - 1];
      },
    },
    {
      name: 'also allows 3-step moves',
      kind: 'logic',
      fn: (n: number) => {
        const dp = [1, 1, 2];
        for (let i = 3; i <= n; i++) dp[i] = dp[i - 1] + dp[i - 2] + dp[i - 3];
        return dp[n];
      },
    },
    {
      name: 'plain recursion without memo (exponential)',
      kind: 'slow',
      fn: (n: number) => {
        const f = (k: number): number => (k <= 1 ? 1 : f(k - 1) + f(k - 2));
        return f(n);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- min-cost-climbing-stairs

const minCostRef = (cost: number[]) => {
  let a = 0;
  let b = 0;
  for (let i = 2; i <= cost.length; i++) [a, b] = [b, Math.min(b + cost[i - 1], a + cost[i - 2])];
  return b;
};

const minCostClimbingStairs: JudgeSpec = {
  id: 'min-cost-climbing-stairs',
  sig: { kind: 'fn', fn: 'minCostClimbingStairs', params: [{ name: 'cost', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.cost],
  ref: minCostRef,
  validate: (cost: number[]) => {
    if (!Array.isArray(cost) || cost.length < 2 || cost.length > 1000) return '2 ≤ cost.length ≤ 1000';
    if (cost.some((v) => !Number.isInteger(v) || v < 0 || v > 999)) return '0 ≤ cost[i] ≤ 999';
    return null;
  },
  cases: [
    { args: [[5, 3]], note: 'two stairs: start on the cheaper one and jump to the top' },
    { args: [[0, 0]], note: 'all-zero costs' },
    { args: [[1, 100, 100, 1]], note: 'start at 0, two jumps — must not stop on the last stair' },
    { args: [[100, 1, 1, 100]], note: 'starting at index 1 is required' },
    { args: [[1, 2, 3, 999, 1, 1]], note: 'greedy "cheaper next stair" walks into the expensive one' },
    { args: [[999, 999, 999, 999, 999]], note: 'max costs, all equal' },
    { args: [[0, 2, 2, 1]], note: 'greedy cheaper-neighbour choice loses' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(2, 8) : r.int(2, 60);
    const hi = r.pick([3, 20, 999]);
    return [r.ints(n, 0, hi)];
  },
  stress: [
    { note: 'n = 1000, random costs', make: (r) => [r.ints(1000, 0, 999)] },
    { note: 'n = 1000, all zero', make: () => [Array(1000).fill(0)] },
  ],
  mutants: [
    {
      name: 'returns the cost to stand on the last stair (dp[n-1])',
      kind: 'off-by-one',
      fn: (cost: number[]) => {
        const dp = [cost[0], cost[1]];
        for (let i = 2; i < cost.length; i++) dp[i] = cost[i] + Math.min(dp[i - 1], dp[i - 2]);
        return dp[cost.length - 1];
      },
    },
    {
      name: 'greedy: always step to the cheaper of the next two stairs',
      kind: 'greedy',
      fn: (cost: number[]) => {
        const n = cost.length;
        let i = cost[0] <= cost[1] ? 0 : 1;
        let total = cost[i];
        while (i < n - 2) {
          i = cost[i + 1] <= cost[i + 2] ? i + 1 : i + 2;
          total += cost[i];
        }
        return total;
      },
    },
    {
      name: 'only allows starting at index 0',
      kind: 'edge',
      fn: (cost: number[]) => {
        const n = cost.length;
        const dp = [cost[0], cost[0] + cost[1]];
        for (let i = 2; i < n; i++) dp[i] = cost[i] + Math.min(dp[i - 1], dp[i - 2]);
        return Math.min(dp[n - 1], dp[n - 2]);
      },
    },
    {
      name: 'plain recursion without memo (exponential)',
      kind: 'slow',
      fn: (cost: number[]) => {
        const f = (i: number): number => (i >= cost.length ? 0 : cost[i] + Math.min(f(i + 1), f(i + 2)));
        return Math.min(f(0), f(1));
      },
    },
  ],
};

// ---------------------------------------------------------------------------- house-robber

const robLine = (h: number[]) => {
  let a = 0;
  let b = 0;
  for (const v of h) [a, b] = [b, Math.max(b, a + v)];
  return b;
};

const houseRobber: JudgeSpec = {
  id: 'house-robber',
  sig: { kind: 'fn', fn: 'rob', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: robLine,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 100) return '1 ≤ nums.length ≤ 100';
    if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 400)) return '0 ≤ nums[i] ≤ 400';
    return null;
  },
  cases: [
    { args: [[7]], note: 'single house' },
    { args: [[3, 8]], note: 'two houses: take the larger' },
    { args: [[2, 1, 1, 2]], note: 'best plan skips two houses in a row (not even/odd)' },
    { args: [[3, 4, 3]], note: 'greedy "take the richest" loses' },
    { args: [[5, 1, 1, 5]], note: 'dp[1] must be max(nums[0], nums[1])' },
    { args: [[0, 0, 0]], note: 'all zero' },
    { args: [[400, 400, 400, 400, 400]], note: 'all equal at max value' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(1, 60);
    return [r.ints(n, 0, r.pick([3, 20, 400]))];
  },
  stress: [{ note: 'n = 100, random values', make: (r) => [r.ints(100, 0, 400)] }],
  mutants: [
    {
      name: 'max of even-index sum and odd-index sum',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let e = 0;
        let o = 0;
        nums.forEach((v, i) => (i % 2 ? (o += v) : (e += v)));
        return Math.max(e, o);
      },
    },
    {
      name: 'dp[1] = nums[1] instead of max(nums[0], nums[1])',
      kind: 'edge',
      fn: (nums: number[]) => {
        if (nums.length === 1) return nums[0];
        const dp = [nums[0], nums[1]];
        for (let i = 2; i < nums.length; i++) dp[i] = Math.max(dp[i - 1], dp[i - 2] + nums[i]);
        return dp[nums.length - 1];
      },
    },
    {
      name: 'greedy: repeatedly rob the richest house still allowed',
      kind: 'greedy',
      fn: (nums: number[]) => {
        const blocked = nums.map(() => false);
        let total = 0;
        for (;;) {
          let best = -1;
          nums.forEach((v, i) => {
            if (!blocked[i] && (best < 0 || v > nums[best])) best = i;
          });
          if (best < 0) return total;
          total += nums[best];
          blocked[best] = true;
          if (best > 0) blocked[best - 1] = true;
          if (best + 1 < nums.length) blocked[best + 1] = true;
        }
      },
    },
    {
      name: 'plain take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (nums: number[]) => {
        const f = (i: number): number => (i >= nums.length ? 0 : Math.max(f(i + 1), nums[i] + f(i + 2)));
        return f(0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- house-robber-ii

const robCircle = (nums: number[]) => (nums.length === 1 ? nums[0] : Math.max(robLine(nums.slice(0, -1)), robLine(nums.slice(1))));

const houseRobberII: JudgeSpec = {
  id: 'house-robber-ii',
  sig: { kind: 'fn', fn: 'rob', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: robCircle,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 100) return '1 ≤ nums.length ≤ 100';
    if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 1000)) return '0 ≤ nums[i] ≤ 1000';
    return null;
  },
  cases: [
    { args: [[9]], note: 'n = 1: the only house is both first and last' },
    { args: [[4, 9]], note: 'n = 2: the two houses are adjacent' },
    { args: [[5, 1, 5]], note: 'first and last are neighbours — cannot take both 5s' },
    { args: [[1, 2, 3, 1]], note: 'excluding both ends at once loses' },
    { args: [[6, 1, 1, 6, 1]], note: 'best set uses the first house' },
    { args: [[1, 6, 1, 1, 6]], note: 'best set uses the last house' },
    { args: [[0, 0, 0, 0]], note: 'all zero' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(1, 60);
    return [r.ints(n, 0, r.pick([3, 20, 1000]))];
  },
  stress: [{ note: 'n = 100, random values', make: (r) => [r.ints(100, 0, 1000)] }],
  mutants: [
    {
      name: 'ignores the circle (plain House Robber)',
      kind: 'logic',
      fn: robLine,
    },
    {
      name: 'n = 1 not special-cased (both slices empty → 0)',
      kind: 'edge',
      fn: (nums: number[]) => Math.max(robLine(nums.slice(0, -1)), robLine(nums.slice(1))),
    },
    {
      name: 'drops both the first and the last house',
      kind: 'logic',
      fn: (nums: number[]) => (nums.length === 1 ? nums[0] : robLine(nums.slice(1, -1))),
    },
    {
      name: 'circular take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (nums: number[]) => {
        if (nums.length === 1) return nums[0];
        const f = (i: number, end: number): number => (i > end ? 0 : Math.max(f(i + 1, end), nums[i] + f(i + 2, end)));
        return Math.max(f(0, nums.length - 2), f(1, nums.length - 1));
      },
    },
  ],
};

// ---------------------------------------------------------------------------- longest-palindromic-substring

const isPal = (s: string) => {
  for (let i = 0, j = s.length - 1; i < j; i++, j--) if (s[i] !== s[j]) return false;
  return true;
};

const lpsRef = (s: string) => {
  let bl = 0;
  let br = 0;
  for (let i = 0; i < s.length; i++) {
    for (const k of [0, 1]) {
      let l = i;
      let r = i + k;
      while (l >= 0 && r < s.length && s[l] === s[r]) {
        l--;
        r++;
      }
      if (r - l - 1 > br - bl) [bl, br] = [l + 1, r];
    }
  }
  return s.slice(bl, br);
};

const anyLongestPalindrome: Checker = (args, exp, act) => {
  const s = args[0] as string;
  if (typeof act !== 'string') return 'expected a string';
  const want = (exp as string).length;
  if (act.length !== want) return `length ${act.length}, but the longest palindromic substring has length ${want}`;
  if (!s.includes(act)) return 'not a substring of s';
  if (!isPal(act)) return 'not a palindrome';
  return null;
};

const longestPalindromicSubstring: JudgeSpec = {
  id: 'longest-palindromic-substring',
  sig: { kind: 'fn', fn: 'longestPalindrome', params: [{ name: 's', type: 'string' }], ret: 'string' },
  fromInput: (x) => [x.s],
  ref: lpsRef,
  validate: (s: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 1000) return '1 ≤ s.length ≤ 1000';
    if (!/^[A-Za-z0-9]+$/.test(s)) return 's consists of digits and English letters';
    return null;
  },
  check: anyLongestPalindrome,
  cases: [
    { args: ['x'], note: 'single character' },
    { args: ['ab'], note: 'no palindrome longer than 1 (either char is fine)' },
    { args: ['aa'], note: 'whole string, even length' },
    { args: ['abba'], note: 'even-length palindrome needs the between-chars centre' },
    { args: ['abacdfgdcaba'], note: 's and reverse(s) share "abacd", which is not a palindrome' },
    { args: ['xyzracecar'], note: 'answer at the very end' },
    { args: ['Aa'], note: 'case-sensitive: A ≠ a' },
    { args: ['1221x9'], note: 'digits form the palindrome' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 80);
    const alpha = r.pick(['ab', 'abc', 'a1', ALNUM]);
    let s = r.str(n, alpha);
    if (r.bool(0.3) && n >= 3) {
      const half = r.str(r.int(1, Math.min(10, n)), alpha);
      const pal = half + (r.bool() ? r.str(1, alpha) : '') + [...half].reverse().join('');
      const at = r.int(0, s.length);
      s = (s.slice(0, at) + pal + s.slice(at)).slice(0, 1000);
    }
    return [s];
  },
  stress: [
    { note: 'n = 1000, all the same letter', make: () => ['a'.repeat(1000)] },
    { note: 'n = 1000, random over {a, b}', make: (r) => [r.str(1000, 'ab')] },
  ],
  mutants: [
    {
      name: 'only odd-length centres',
      kind: 'logic',
      fn: (s: string) => {
        let best = '';
        for (let i = 0; i < s.length; i++) {
          let l = i;
          let r = i;
          while (l >= 0 && r < s.length && s[l] === s[r]) {
            l--;
            r++;
          }
          if (r - l - 1 > best.length) best = s.slice(l + 1, r);
        }
        return best;
      },
    },
    {
      name: 'longest common substring of s and reverse(s) (no position check)',
      kind: 'logic',
      fn: (s: string) => {
        const t = [...s].reverse().join('');
        const n = s.length;
        let prev = new Array(n + 1).fill(0);
        let best = 0;
        let end = 0;
        for (let i = 1; i <= n; i++) {
          const cur = new Array(n + 1).fill(0);
          for (let j = 1; j <= n; j++) {
            if (s[i - 1] === t[j - 1]) {
              cur[j] = prev[j - 1] + 1;
              if (cur[j] > best) [best, end] = [cur[j], i];
            }
          }
          prev = cur;
        }
        return s.slice(end - best, end);
      },
    },
    {
      name: 'slices s[l:r] instead of s[l:r+1]',
      kind: 'off-by-one',
      fn: (s: string) => {
        let res = '';
        for (let i = 0; i < s.length; i++) {
          for (const k of [0, 1]) {
            let l = i;
            let r = i + k;
            while (l >= 0 && r < s.length && s[l] === s[r]) {
              if (r - l + 1 > res.length + 1) res = s.slice(l, r);
              l--;
              r++;
            }
          }
        }
        return res || s[0];
      },
    },
    {
      name: 'checks every substring by reversing it (O(n³))',
      kind: 'slow',
      fn: (s: string) => {
        let best = '';
        for (let i = 0; i < s.length; i++)
          for (let j = i; j < s.length; j++) {
            const sub = s.slice(i, j + 1);
            if (sub === [...sub].reverse().join('') && sub.length > best.length) best = sub;
          }
        return best;
      },
    },
  ],
  note: 'Any longest palindromic substring is accepted when several have the maximum length.',
};

// ---------------------------------------------------------------------------- palindromic-substrings

const countPalRef = (s: string) => {
  let res = 0;
  for (let i = 0; i < s.length; i++)
    for (const k of [0, 1]) {
      let l = i;
      let r = i + k;
      while (l >= 0 && r < s.length && s[l] === s[r]) {
        res++;
        l--;
        r++;
      }
    }
  return res;
};

const palindromicSubstrings: JudgeSpec = {
  id: 'palindromic-substrings',
  sig: { kind: 'fn', fn: 'countSubstrings', params: [{ name: 's', type: 'string' }], ret: 'int' },
  fromInput: (x) => [x.s],
  ref: countPalRef,
  validate: (s: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 1000) return '1 ≤ s.length ≤ 1000';
    if (!/^[a-z]+$/.test(s)) return 's consists of lowercase English letters';
    return null;
  },
  cases: [
    { args: ['z'], note: 'single character counts once' },
    { args: ['aa'], note: 'even-length palindrome "aa"' },
    { args: ['abba'], note: 'nested even palindromes' },
    { args: ['aaaa'], note: 'same palindrome text at different positions counts separately' },
    { args: ['abab'], note: 'palindrome touching index 0' },
    { args: ['abcd'], note: 'only single letters' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 80);
    return [r.str(n, r.pick(['a', 'ab', 'abc', LOWER]))];
  },
  stress: [
    { note: 'n = 1000, all the same letter (answer 500500)', make: () => ['q'.repeat(1000)] },
    { note: 'n = 1000, random over {a, b}', make: (r) => [r.str(1000, 'ab')] },
  ],
  mutants: [
    {
      name: 'only odd-length centres',
      kind: 'logic',
      fn: (s: string) => {
        let res = 0;
        for (let i = 0; i < s.length; i++) {
          let l = i;
          let r = i;
          while (l >= 0 && r < s.length && s[l] === s[r]) {
            res++;
            l--;
            r++;
          }
        }
        return res;
      },
    },
    {
      name: 'counts distinct palindromic strings (set) instead of positions',
      kind: 'duplicate',
      fn: (s: string) => {
        const seen = new Set<string>();
        for (let i = 0; i < s.length; i++)
          for (const k of [0, 1]) {
            let l = i;
            let r = i + k;
            while (l >= 0 && r < s.length && s[l] === s[r]) {
              seen.add(s.slice(l, r + 1));
              l--;
              r++;
            }
          }
        return seen.size;
      },
    },
    {
      name: 'expansion stops at l > 0 (never reaches index 0)',
      kind: 'boundary',
      fn: (s: string) => {
        let res = 0;
        for (let i = 0; i < s.length; i++)
          for (const k of [0, 1]) {
            let l = i;
            let r = i + k;
            while (l > 0 && r < s.length && s[l] === s[r]) {
              res++;
              l--;
              r++;
            }
          }
        return res;
      },
    },
    {
      name: 're-checks every substring from scratch (O(n³))',
      kind: 'slow',
      fn: (s: string) => {
        let res = 0;
        for (let i = 0; i < s.length; i++)
          for (let j = i; j < s.length; j++) {
            const sub = s.slice(i, j + 1);
            if (sub === [...sub].reverse().join('')) res++;
          }
        return res;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- decode-ways

const decodeRef = (s: string) => {
  let a = 1; // dp[i-2]
  let b = s[0] === '0' ? 0 : 1; // dp[i-1]
  for (let i = 2; i <= s.length; i++) {
    const two = Number(s.slice(i - 2, i));
    const cur = (s[i - 1] !== '0' ? b : 0) + (two >= 10 && two <= 26 ? a : 0);
    [a, b] = [b, cur];
  }
  return b;
};

const decodeWays: JudgeSpec = {
  id: 'decode-ways',
  sig: { kind: 'fn', fn: 'numDecodings', params: [{ name: 's', type: 'string' }], ret: 'int' },
  fromInput: (x) => [x.s],
  ref: decodeRef,
  validate: (s: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 100) return '1 ≤ s.length ≤ 100';
    if (!/^[0-9]+$/.test(s)) return 's contains only digits';
    if (decodeRef(s) > INT_MAX) return 'the answer fits in a 32-bit integer';
    return null;
  },
  cases: [
    { args: ['0'], note: 'a lone zero cannot be decoded' },
    { args: ['10'], note: '"10" has exactly one decoding (zero only as a second digit)' },
    { args: ['100'], note: 'second zero has nothing to pair with' },
    { args: ['230'], note: '"30" is not a letter' },
    { args: ['27'], note: '27 is out of range: only one way' },
    { args: ['26'], note: '26 is the last valid pair (boundary)' },
    { args: ['1201234'], note: 'zero in the middle forces "20"' },
    { args: ['9'], note: 'single non-zero digit' },
    { args: ['171'], note: '17 is a letter (two-digit check must not be first digit ≤ 2 and second ≤ 6)' },
  ],
  gen: (r, i) => {
    for (;;) {
      const n = i < 40 ? r.size(1, 8) : r.int(1, 100);
      const s = r.str(n, r.pick(['0123456789', '12', '1220', '102', '1234567890']));
      if (decodeWays.validate(s) === null) return [s];
    }
  },
  stress: [
    { note: 'n = 100: 56 non-branching digits then 44 ones (~1.1·10⁹ decodings)', make: () => ['3'.repeat(56) + '1'.repeat(44)] },
    {
      note: 'n = 100, digits from {1, 2, 0}',
      make: (r) => {
        for (;;) {
          const s = r.str(100, '1120');
          if (decodeWays.validate(s) === null) return [s];
        }
      },
    },
  ],
  mutants: [
    {
      name: 'treats "0" as a valid single digit',
      kind: 'edge',
      fn: (s: string) => {
        let a = 1;
        let b = 1;
        for (let i = 2; i <= s.length; i++) {
          const two = Number(s.slice(i - 2, i));
          [a, b] = [b, b + (two >= 10 && two <= 26 ? a : 0)];
        }
        return b;
      },
    },
    {
      name: 'two-digit check is only "≤ 26" (accepts "05")',
      kind: 'boundary',
      fn: (s: string) => {
        let a = 1;
        let b = s[0] === '0' ? 0 : 1;
        for (let i = 2; i <= s.length; i++) {
          const two = Number(s.slice(i - 2, i));
          [a, b] = [b, (s[i - 1] !== '0' ? b : 0) + (two <= 26 ? a : 0)];
        }
        return b;
      },
    },
    {
      name: 'pair check uses second digit < 6 (misses 16, 26)',
      kind: 'boundary',
      fn: (s: string) => {
        let a = 1;
        let b = s[0] === '0' ? 0 : 1;
        for (let i = 2; i <= s.length; i++) {
          const ok = s[i - 2] === '1' || (s[i - 2] === '2' && s[i - 1] < '6');
          [a, b] = [b, (s[i - 1] !== '0' ? b : 0) + (ok ? a : 0)];
        }
        return b;
      },
    },
    {
      name: 'plain recursion without memo (exponential)',
      kind: 'slow',
      fn: (s: string) => {
        const f = (i: number): number => {
          if (i === s.length) return 1;
          if (s[i] === '0') return 0;
          let res = f(i + 1);
          if (i + 1 < s.length && Number(s.slice(i, i + 2)) <= 26) res += f(i + 2);
          return res;
        };
        return f(0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- coin-change

const coinRef = (coins: number[], amount: number) => {
  const dp = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let a = 1; a <= amount; a++) for (const c of coins) if (c <= a && dp[a - c] + 1 < dp[a]) dp[a] = dp[a - c] + 1;
  return dp[amount] === Infinity ? -1 : dp[amount];
};

const coinChange: JudgeSpec = {
  id: 'coin-change',
  sig: { kind: 'fn', fn: 'coinChange', params: [{ name: 'coins', type: 'int[]' }, { name: 'amount', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.coins, x.amount],
  ref: coinRef,
  validate: (coins: number[], amount: number) => {
    if (!Array.isArray(coins) || coins.length < 1 || coins.length > 12) return '1 ≤ coins.length ≤ 12';
    if (coins.some((c) => !Number.isInteger(c) || c < 1 || c > INT_MAX)) return '1 ≤ coins[i] ≤ 2³¹ − 1';
    if (new Set(coins).size !== coins.length) return 'coins are distinct';
    if (!Number.isInteger(amount) || amount < 0 || amount > 1e4) return '0 ≤ amount ≤ 10⁴';
    return null;
  },
  cases: [
    { args: [[1, 3, 4], 6], note: 'largest-coin-first gives 3 coins, best is 2 (3+3)' },
    { args: [[2], 3], note: 'impossible amount → -1' },
    { args: [[7], 0], note: 'amount 0 needs 0 coins' },
    { args: [[1], 9], note: 'answer equals the amount (sentinel must be amount + 1)' },
    { args: [[2147483647], 2], note: 'a coin far larger than the amount is unusable' },
    { args: [[5, 2147483647, 3], 7], note: 'huge coin mixed with small ones; greedy 5 then stuck' },
    { args: [[186, 419, 83, 408], 6249], note: 'larger amount, no coin of value 1' },
    { args: [[3, 7], 11], note: 'impossible with two coins (3a + 7b ≠ 11)' },
  ],
  gen: (r, i) => {
    const k = r.size(1, 12);
    const hi = r.pick([10, 30, 200]);
    const coins = r.distinct(Math.min(k, hi), 1, hi);
    if (r.bool(0.15)) coins[0] = r.pick([INT_MAX, 1e6, 99999]);
    const dedup = [...new Set(coins)];
    const amount = i < 40 ? r.int(0, 40) : r.int(0, 600);
    return [dedup, amount];
  },
  stress: [
    { note: 'amount = 10⁴ with coins 1..12', make: () => [[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 10000] },
    { note: 'amount = 9999 with only even coins (impossible)', make: () => [[2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24], 9999] },
  ],
  mutants: [
    {
      name: 'greedy: largest coin first',
      kind: 'greedy',
      fn: (coins: number[], amount: number) => {
        let left = amount;
        let cnt = 0;
        for (const c of [...coins].sort((a, b) => b - a)) {
          cnt += Math.floor(left / c);
          left %= c;
        }
        return left === 0 ? cnt : -1;
      },
    },
    {
      name: 'sentinel = amount (a real answer equal to amount reads as impossible)',
      kind: 'off-by-one',
      fn: (coins: number[], amount: number) => {
        const dp = new Array(amount + 1).fill(amount);
        dp[0] = 0;
        for (let a = 1; a <= amount; a++) for (const c of coins) if (a - c >= 0) dp[a] = Math.min(dp[a], 1 + dp[a - c]);
        return dp[amount] !== amount ? dp[amount] : -1;
      },
    },
    {
      name: '0 used as "unreachable" (amount 0 → -1)',
      kind: 'edge',
      fn: (coins: number[], amount: number) => {
        const dp = new Array(amount + 1).fill(0);
        for (let a = 1; a <= amount; a++)
          for (const c of coins) {
            if (c > a) continue;
            if (c === a || dp[a - c] > 0) dp[a] = dp[a] === 0 ? dp[a - c] + 1 : Math.min(dp[a], dp[a - c] + 1);
          }
        return dp[amount] || -1;
      },
    },
    {
      name: 'plain recursion over coins without memo (exponential)',
      kind: 'slow',
      fn: (coins: number[], amount: number) => {
        const f = (a: number): number => {
          if (a === 0) return 0;
          let best = Infinity;
          for (const c of coins) if (c <= a) best = Math.min(best, f(a - c) + 1);
          return best;
        };
        const res = f(amount);
        return res === Infinity ? -1 : res;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- maximum-product-subarray

const maxProdRef = (nums: number[]) => {
  let res = nums[0];
  let hi = 1;
  let lo = 1;
  for (const v of nums) {
    const a = v * hi;
    const b = v * lo;
    hi = Math.max(v, a, b);
    lo = Math.min(v, a, b);
    res = Math.max(res, hi);
  }
  return res;
};

/** Values in [-10, 10]; every zero-free run keeps |product| ≤ 2³¹ − 1. */
const prodArray = (r: Rng, n: number, pZero: number, pBig: number) => {
  const out: number[] = [];
  let p = 1;
  for (let k = 0; k < n; k++) {
    let v: number;
    const x = r.next();
    if (x < pZero) v = 0;
    else if (x < pZero + pBig) v = r.int(2, 10) * (r.bool() ? 1 : -1);
    else v = r.bool() ? 1 : -1;
    if (v !== 0 && p * Math.abs(v) > INT_MAX) v = r.pick([1, -1, 0]);
    p = v === 0 ? 1 : p * Math.abs(v);
    out.push(v);
  }
  return out;
};

const maximumProductSubarray: JudgeSpec = {
  id: 'maximum-product-subarray',
  sig: { kind: 'fn', fn: 'maxProduct', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: maxProdRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 2e4) return '1 ≤ nums.length ≤ 2·10⁴';
    if (nums.some((v) => !Number.isInteger(v) || v < -10 || v > 10)) return '-10 ≤ nums[i] ≤ 10';
    let p = 1;
    for (const v of nums) {
      p = v === 0 ? 1 : p * Math.abs(v);
      if (p > INT_MAX) return 'the product of any subarray fits in a 32-bit integer';
    }
    return null;
  },
  cases: [
    { args: [[-3]], note: 'single negative element' },
    { args: [[0]], note: 'single zero' },
    { args: [[-2, 3, -4]], note: 'two negatives multiply to the best product' },
    { args: [[-2, -3, -4]], note: 'all negative: drop one end' },
    { args: [[2, -5, -2, -4, 3]], note: 'odd number of negatives: best is a suffix' },
    { args: [[-1, 0, -1]], note: 'zero separates negatives; answer 0' },
    { args: [[0, 2]], note: 'zero then positive' },
    { args: [[-2, 0, 3, -1, 2, -1]], note: 'zero reset then negative pair' },
    { args: [[10, 10, 10, 10, 10, 10, 10, 10, 10, -1]], note: 'large product 10⁹ (32-bit range)' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 80);
    return [prodArray(r, n, r.pick([0, 0.1, 0.25]), r.pick([0.2, 0.5, 0.9]))];
  },
  stress: [
    { note: 'n = 2·10⁴, mixed signs and zeros', make: (r) => [prodArray(r, 2e4, 0.05, 0.3)] },
    { note: 'n = 2·10⁴, only ±1 (no zeros)', make: (r) => [prodArray(r, 2e4, 0, 0)] },
  ],
  mutants: [
    {
      name: 'tracks only the running maximum (Kadane style)',
      kind: 'logic',
      fn: (nums: number[]) => {
        let res = nums[0];
        let cur = 1;
        for (const v of nums) {
          cur = Math.max(v, cur * v);
          res = Math.max(res, cur);
        }
        return res;
      },
    },
    {
      name: 'result initialised to 0 (fails on a lone negative)',
      kind: 'edge',
      fn: (nums: number[]) => {
        let res = 0;
        let hi = 1;
        let lo = 1;
        for (const v of nums) {
          const a = v * hi;
          const b = v * lo;
          hi = Math.max(v, a, b);
          lo = Math.min(v, a, b);
          res = Math.max(res, hi);
        }
        return res;
      },
    },
    {
      name: 'updates curMax first, then computes curMin from the new curMax',
      kind: 'logic',
      fn: (nums: number[]) => {
        let res = nums[0];
        let hi = 1;
        let lo = 1;
        for (const v of nums) {
          hi = Math.max(v, v * hi, v * lo);
          lo = Math.min(v, v * hi, v * lo);
          res = Math.max(res, hi);
        }
        return res;
      },
    },
    {
      name: 'zero resets the run but 0 itself is never a candidate answer',
      kind: 'edge',
      fn: (nums: number[]) => {
        let res = nums[0];
        let hi = 1;
        let lo = 1;
        for (const v of nums) {
          if (v === 0) {
            hi = lo = 1;
            continue;
          }
          const a = v * hi;
          const b = v * lo;
          hi = Math.max(v, a, b);
          lo = Math.min(v, a, b);
          res = Math.max(res, hi);
        }
        return res;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- word-break

const wordBreakRef = (s: string, dict: string[]) => {
  const set = new Set(dict);
  const lens = [...new Set(dict.map((w) => w.length))];
  const dp = new Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i++) dp[i] = lens.some((L) => L <= i && dp[i - L] && set.has(s.slice(i - L, i)));
  return dp[s.length];
};

const wordBreak: JudgeSpec = {
  id: 'word-break',
  sig: {
    kind: 'fn',
    fn: 'wordBreak',
    params: [
      { name: 's', type: 'string' },
      { name: 'wordDict', type: 'List<string>' },
    ],
    ret: 'bool',
  },
  fromInput: (x) => [x.s, x.wordDict],
  ref: wordBreakRef,
  validate: (s: string, dict: string[]) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 300) return '1 ≤ s.length ≤ 300';
    if (!Array.isArray(dict) || dict.length < 1 || dict.length > 1000) return '1 ≤ wordDict.length ≤ 1000';
    if (dict.some((w) => typeof w !== 'string' || w.length < 1 || w.length > 20)) return '1 ≤ wordDict[i].length ≤ 20';
    if (!/^[a-z]+$/.test(s) || dict.some((w) => !/^[a-z]+$/.test(w))) return 'lowercase English letters only';
    if (new Set(dict).size !== dict.length) return 'words are unique';
    return null;
  },
  cases: [
    { args: ['abcd', ['abc', 'ab', 'cd']], note: 'longest-prefix-first greedy takes "abc" and gets stuck' },
    { args: ['aaaaaaa', ['aa', 'aaa']], note: 'shortest-prefix-first greedy leaves a lone "a"' },
    { args: ['ab', ['ab', 'a']], note: 'a later matching word must not overwrite an earlier success' },
    { args: ['cars', ['car', 'ca', 'rs']], note: 'deleting dictionary words from s removes the wrong "car"' },
    { args: ['a', ['b']], note: 'single char, no match' },
    { args: ['a', ['a']], note: 'single char, exact word' },
    { args: ['aaab', ['a', 'aa', 'aaa']], note: 'last char unreachable' },
    { args: ['catsandog', ['cats', 'dog', 'sand', 'and', 'cat', 'og']], note: 'needs the right split before "og"' },
  ],
  gen: (r, i) => {
    const alpha = r.pick(['ab', 'abc', 'a', LOWER.slice(0, 5)]);
    const k = r.int(1, i < 40 ? 5 : 12);
    const words = [...new Set(Array.from({ length: k }, () => r.str(r.int(1, alpha === 'a' ? 6 : 4), alpha)))];
    let s = '';
    const target = i < 40 ? r.int(1, 10) : r.int(5, 60);
    while (s.length < target) s += r.pick(words);
    if (r.bool(0.5)) {
      const p = r.int(0, s.length - 1);
      s = s.slice(0, p) + r.str(1, alpha) + s.slice(p + 1);
    }
    if (r.bool(0.2)) s += r.str(1, alpha);
    return [s.slice(0, 300), words];
  },
  stress: [
    {
      note: '"a"×299 + "b" with words a…a²⁰ (exponential backtracking)',
      make: (r) => {
        const dict = Array.from({ length: 20 }, (_, k) => 'a'.repeat(k + 1));
        const extra = new Set<string>();
        while (extra.size < 300) extra.add(r.str(r.int(2, 20), 'bcdefg'));
        return ['a'.repeat(299) + 'b', [...dict, ...extra]];
      },
    },
    {
      note: 's = 300 chars built from 1000 words over {a, b}',
      make: (r) => {
        const set = new Set<string>();
        while (set.size < 1000) set.add(r.str(r.int(1, 20), 'ab'));
        const dict = [...set];
        let s = '';
        while (s.length < 300) s += r.pick(dict);
        return [s.slice(0, 300), dict];
      },
    },
  ],
  mutants: [
    {
      name: 'greedy: always take the longest word that matches here',
      kind: 'greedy',
      fn: (s: string, dict: string[]) => {
        let i = 0;
        const ws = [...dict].sort((a, b) => b.length - a.length);
        while (i < s.length) {
          const w = ws.find((x) => s.startsWith(x, i));
          if (!w) return false;
          i += w.length;
        }
        return true;
      },
    },
    {
      name: 'no break: a later word overwrites dp[i] = true with false',
      kind: 'logic',
      fn: (s: string, dict: string[]) => {
        const dp = new Array(s.length + 1).fill(false);
        dp[s.length] = true;
        for (let i = s.length - 1; i >= 0; i--) for (const w of dict) if (s.startsWith(w, i)) dp[i] = dp[i + w.length];
        return dp[0];
      },
    },
    {
      name: 'repeatedly deletes dictionary words from s',
      kind: 'greedy',
      fn: (s: string, dict: string[]) => {
        let t = s;
        for (const w of dict) t = t.split(w).join('');
        return t.length === 0;
      },
    },
    {
      name: 'backtracking without memo (exponential)',
      kind: 'slow',
      fn: (s: string, dict: string[]) => {
        const f = (i: number): boolean => {
          if (i === s.length) return true;
          for (const w of dict) if (s.startsWith(w, i) && f(i + w.length)) return true;
          return false;
        };
        return f(0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- longest-increasing-subsequence

const lisRef = (nums: number[]) => {
  const tails: number[] = [];
  for (const v of nums) {
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (tails[m] < v) lo = m + 1;
      else hi = m;
    }
    tails[lo] = v;
  }
  return tails.length;
};

const longestIncreasingSubsequence: JudgeSpec = {
  id: 'longest-increasing-subsequence',
  sig: { kind: 'fn', fn: 'lengthOfLIS', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: lisRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 2500) return '1 ≤ nums.length ≤ 2500';
    if (nums.some((v) => !Number.isInteger(v) || v < -1e4 || v > 1e4)) return '-10⁴ ≤ nums[i] ≤ 10⁴';
    return null;
  },
  cases: [
    { args: [[5]], note: 'single element' },
    { args: [[2, 2, 2]], note: 'equal values are not strictly increasing' },
    { args: [[1, 2, 0]], note: 'the LIS does not end at the last element' },
    { args: [[10, 1, 2, 3]], note: 'greedy from the first element gets stuck at 10' },
    { args: [[1, 3, 2, 4, 3, 5]], note: 'LIS is not contiguous' },
    { args: [[5, 4, 3, 2, 1]], note: 'strictly decreasing' },
    { args: [[-10000, 10000, -10000, 10000]], note: 'extreme values' },
    { args: [[1, 2, 2, 3]], note: 'duplicate inside an increasing run' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 80);
    const range = r.pick([3, 20, 10000]);
    return [r.ints(n, -range, range)];
  },
  stress: [
    { note: 'n = 2500, random values', make: (r) => [r.ints(2500, -1e4, 1e4)] },
    { note: 'n = 2500, sorted increasing', make: () => [Array.from({ length: 2500 }, (_, k) => -1e4 + 8 * k)] },
  ],
  mutants: [
    {
      name: 'uses <= (non-strict)',
      kind: 'boundary',
      fn: (nums: number[]) => {
        const dp = nums.map(() => 1);
        for (let i = 0; i < nums.length; i++) for (let j = 0; j < i; j++) if (nums[j] <= nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
        return Math.max(...dp);
      },
    },
    {
      name: 'returns dp[n-1] instead of max(dp)',
      kind: 'logic',
      fn: (nums: number[]) => {
        const dp = nums.map(() => 1);
        for (let i = 0; i < nums.length; i++) for (let j = 0; j < i; j++) if (nums[j] < nums[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
        return dp[nums.length - 1];
      },
    },
    {
      name: 'greedy: extend whenever the next value is larger than the last taken',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let last = nums[0];
        let len = 1;
        for (const v of nums.slice(1))
          if (v > last) {
            last = v;
            len++;
          }
        return len;
      },
    },
    {
      name: 'longest increasing contiguous run',
      kind: 'logic',
      fn: (nums: number[]) => {
        let best = 1;
        let cur = 1;
        for (let i = 1; i < nums.length; i++) {
          cur = nums[i] > nums[i - 1] ? cur + 1 : 1;
          best = Math.max(best, cur);
        }
        return best;
      },
    },
    {
      name: 'take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (nums: number[]) => {
        const f = (i: number, prev: number): number => {
          if (i === nums.length) return 0;
          let res = f(i + 1, prev);
          if (nums[i] > prev) res = Math.max(res, 1 + f(i + 1, nums[i]));
          return res;
        };
        return f(0, -Infinity);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- partition-equal-subset-sum

const partitionRef = (nums: number[]) => {
  const total = nums.reduce((a, b) => a + b, 0);
  if (total % 2) return false;
  const t = total / 2;
  const dp = new Array(t + 1).fill(false);
  dp[0] = true;
  for (const v of nums) for (let s = t; s >= v; s--) if (dp[s - v]) dp[s] = true;
  return dp[t];
};

const partitionEqualSubsetSum: JudgeSpec = {
  id: 'partition-equal-subset-sum',
  sig: { kind: 'fn', fn: 'canPartition', params: [{ name: 'nums', type: 'int[]' }], ret: 'bool' },
  fromInput: (x) => [x.nums],
  ref: partitionRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 200) return '1 ≤ nums.length ≤ 200';
    if (nums.some((v) => !Number.isInteger(v) || v < 1 || v > 100)) return '1 ≤ nums[i] ≤ 100';
    return null;
  },
  cases: [
    { args: [[1]], note: 'single element can never be split' },
    { args: [[4, 4]], note: 'two equal halves' },
    { args: [[1, 2, 5]], note: 'even total but unreachable; reusing 1 or 2 would fake it' },
    { args: [[1, 2, 4]], note: 'odd total (floor of half is reachable)' },
    { args: [[3, 3, 2, 2, 2]], note: 'greedy "put into the lighter side" fails' },
    { args: [[2, 2, 3, 5]], note: 'even total, no split' },
    { args: [[100, 100, 100, 100, 100, 100]], note: 'max values' },
    { args: [[1, 1, 1, 1, 1, 1, 1, 7]], note: 'one big item balances many small ones' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 40);
    const hi = r.pick([3, 10, 100]);
    const nums = r.ints(n, 1, hi);
    if (r.bool(0.4)) {
      // plant a split: add a balancing value when it fits
      const half = nums.slice(0, Math.ceil(n / 2)).reduce((a, b) => a + b, 0);
      const rest = nums.slice(Math.ceil(n / 2)).reduce((a, b) => a + b, 0);
      const d = Math.abs(half - rest);
      if (d >= 1 && d <= 100 && nums.length < 200) nums.splice(r.int(0, nums.length), 0, d);
    }
    return [nums];
  },
  stress: [
    { note: 'n = 200: 199 twos and one 4 (target 201 is odd → false)', make: () => [[...Array(199).fill(2), 4]] },
    { note: 'n = 200, random values up to 100', make: (r) => [r.ints(200, 1, 100)] },
  ],
  mutants: [
    {
      name: '1-D dp iterated upwards (reuses an item)',
      kind: 'logic',
      fn: (nums: number[]) => {
        const total = nums.reduce((a, b) => a + b, 0);
        if (total % 2) return false;
        const t = total / 2;
        const dp = new Array(t + 1).fill(false);
        dp[0] = true;
        for (const v of nums) for (let s = v; s <= t; s++) if (dp[s - v]) dp[s] = true;
        return dp[t];
      },
    },
    {
      name: 'greedy: largest first into the lighter side',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let a = 0;
        let b = 0;
        for (const v of [...nums].sort((x, y) => y - x)) if (a <= b) a += v;
        else b += v;
        return a === b;
      },
    },
    {
      name: 'no odd-total check (target = floor(total / 2))',
      kind: 'edge',
      fn: (nums: number[]) => {
        const t = Math.floor(nums.reduce((a, b) => a + b, 0) / 2);
        const dp = new Array(t + 1).fill(false);
        dp[0] = true;
        for (const v of nums) for (let s = t; s >= v; s--) if (dp[s - v]) dp[s] = true;
        return dp[t];
      },
    },
    {
      name: 'take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (nums: number[]) => {
        const total = nums.reduce((a, b) => a + b, 0);
        if (total % 2) return false;
        const f = (i: number, left: number): boolean => {
          if (left === 0) return true;
          if (i === nums.length || left < 0) return false;
          return f(i + 1, left - nums[i]) || f(i + 1, left);
        };
        return f(0, total / 2);
      },
    },
  ],
};

export const specs: JudgeSpec[] = [
  climbingStairs,
  minCostClimbingStairs,
  houseRobber,
  houseRobberII,
  longestPalindromicSubstring,
  palindromicSubstrings,
  decodeWays,
  coinChange,
  maximumProductSubarray,
  wordBreak,
  longestIncreasingSubsequence,
  partitionEqualSubsetSum,
];
