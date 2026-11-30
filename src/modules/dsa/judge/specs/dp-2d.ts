// Judge specs for 2-D Dynamic Programming. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';

const INT_MAX = 2147483647;
const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const lowerOnly = (...xs: string[]) => xs.every((x) => /^[a-z]*$/.test(x));

// ---------------------------------------------------------------------------- unique-paths

const pathsRef = (m: number, n: number) => {
  const row = new Array(n).fill(1);
  for (let r = 1; r < m; r++) for (let c = 1; c < n; c++) row[c] += row[c - 1];
  return row[n - 1];
};

const uniquePaths: JudgeSpec = {
  id: 'unique-paths',
  sig: {
    kind: 'fn',
    fn: 'uniquePaths',
    params: [
      { name: 'm', type: 'int' },
      { name: 'n', type: 'int' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.m, x.n],
  ref: pathsRef,
  validate: (m: number, n: number) => {
    if (![m, n].every((v) => Number.isInteger(v) && v >= 1 && v <= 100)) return '1 ≤ m, n ≤ 100';
    if (pathsRef(m, n) > 2e9) return 'the answer is ≤ 2·10⁹';
    return null;
  },
  cases: [
    { args: [1, 1], note: 'start is the finish' },
    { args: [1, 100], note: 'single row: exactly one route' },
    { args: [100, 1], note: 'single column: exactly one route' },
    { args: [2, 2], note: 'smallest grid with a choice' },
    { args: [3, 3], note: 'square grid' },
    { args: [100, 2], note: 'tall thin grid (factorials overflow)' },
    { args: [12, 12], note: 'answer beyond 64-bit factorials (22!)' },
  ],
  gen: (r, i) => {
    for (;;) {
      const m = i < 40 ? r.int(1, 8) : r.int(1, 100);
      const n = i < 40 ? r.int(1, 8) : r.int(1, r.pick([6, 12, 20, 100]));
      if (uniquePaths.validate(m, n) === null && !(m === 17 && n === 18) && !(m === 100 && n === 7)) return [m, n];
    }
  },
  stress: [
    { note: '17 × 18 (answer ≈ 1.17·10⁹)', make: () => [17, 18] },
    { note: '100 × 7 (answer ≈ 1.6·10⁹)', make: () => [100, 7] },
  ],
  mutants: [
    {
      name: 'first row / column left at 0 (only dp[0][0] = 1)',
      kind: 'edge',
      fn: (m: number, n: number) => {
        const dp = Array.from({ length: m }, () => new Array(n).fill(0));
        dp[0][0] = 1;
        for (let r = 1; r < m; r++) for (let c = 1; c < n; c++) dp[r][c] = dp[r - 1][c] + dp[r][c - 1];
        return dp[m - 1][n - 1];
      },
    },
    {
      name: 'formula C(m + n, m) (off by one step each way)',
      kind: 'off-by-one',
      fn: (m: number, n: number) => {
        let res = 1;
        for (let k = 1; k <= m; k++) res = (res * (n + k)) / k;
        return Math.round(res);
      },
    },
    {
      name: 'factorial formula in 64-bit integers (overflows)',
      kind: 'overflow',
      fn: (m: number, n: number) => {
        const fact = (k: number) => {
          let f = 1n;
          for (let x = 2n; x <= BigInt(k); x++) f = BigInt.asIntN(64, f * x);
          return f;
        };
        const den = BigInt.asIntN(64, fact(m - 1) * fact(n - 1));
        return den === 0n ? 0 : Number(fact(m + n - 2) / den);
      },
    },
    {
      name: 'plain recursion without memo (one call per route)',
      kind: 'slow',
      fn: (m: number, n: number) => {
        const f = (r: number, c: number): number => (r === 0 || c === 0 ? 1 : f(r - 1, c) + f(r, c - 1));
        return f(m - 1, n - 1);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- longest-common-subsequence

const lcsRef = (a: string, b: string) => {
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[b.length];
};

const longestCommonSubsequence: JudgeSpec = {
  id: 'longest-common-subsequence',
  sig: {
    kind: 'fn',
    fn: 'longestCommonSubsequence',
    params: [
      { name: 'text1', type: 'string' },
      { name: 'text2', type: 'string' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.text1, x.text2],
  ref: lcsRef,
  validate: (a: string, b: string) => {
    if (typeof a !== 'string' || typeof b !== 'string') return 'strings';
    if (a.length < 1 || a.length > 1000 || b.length < 1 || b.length > 1000) return '1 ≤ text1.length, text2.length ≤ 1000';
    if (!/^[a-z]+$/.test(a) || !/^[a-z]+$/.test(b)) return 'lowercase English letters only';
    return null;
  },
  cases: [
    { args: ['a', 'a'], note: 'single equal char' },
    { args: ['a', 'b'], note: 'single different char' },
    { args: ['aa', 'a'], note: 'a char of text2 cannot be matched twice' },
    { args: ['bab', 'ab'], note: 'greedy matching of the first char loses' },
    { args: ['abcxyz', 'xyzabc'], note: 'two blocks in swapped order' },
    { args: ['axbxc', 'abc'], note: 'subsequence, not substring' },
    { args: ['zzzz', 'zz'], note: 'repeated letters' },
  ],
  gen: (r, i) => {
    const alpha = r.pick(['ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']);
    const la = i < 40 ? r.size(1, 8) : r.int(1, 60);
    const lb = i < 40 ? r.size(1, 8) : r.int(1, 60);
    return [r.str(la, alpha), r.str(lb, alpha)];
  },
  stress: [
    { note: '1000 × 1000 random over {a, b, c, d}', make: (r) => [r.str(1000, 'abcd'), r.str(1000, 'abcd')] },
    { note: '1000 × 1000 with no common letter', make: () => ['a'.repeat(1000), 'b'.repeat(1000)] },
  ],
  mutants: [
    {
      name: 'longest common substring (resets to 0 on mismatch)',
      kind: 'logic',
      fn: (a: string, b: string) => {
        let best = 0;
        let prev = new Array(b.length + 1).fill(0);
        for (let i = 1; i <= a.length; i++) {
          const cur = new Array(b.length + 1).fill(0);
          for (let j = 1; j <= b.length; j++) if (a[i - 1] === b[j - 1]) best = Math.max(best, (cur[j] = prev[j - 1] + 1));
          prev = cur;
        }
        return best;
      },
    },
    {
      name: 'on a match adds 1 to max(up, left) instead of the diagonal',
      kind: 'logic',
      fn: (a: string, b: string) => {
        let prev = new Array(b.length + 1).fill(0);
        for (let i = 1; i <= a.length; i++) {
          const cur = new Array(b.length + 1).fill(0);
          for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? Math.max(prev[j], cur[j - 1]) + 1 : Math.max(prev[j], cur[j - 1]);
          prev = cur;
        }
        return prev[b.length];
      },
    },
    {
      name: 'greedy: match each char of text1 at the first later position in text2',
      kind: 'greedy',
      fn: (a: string, b: string) => {
        let pos = 0;
        let cnt = 0;
        for (const ch of a) {
          const k = b.indexOf(ch, pos);
          if (k >= 0) {
            cnt++;
            pos = k + 1;
          }
        }
        return cnt;
      },
    },
    {
      name: 'plain recursion without memo (exponential)',
      kind: 'slow',
      fn: (a: string, b: string) => {
        const f = (i: number, j: number): number => {
          if (i === a.length || j === b.length) return 0;
          if (a[i] === b[j]) return 1 + f(i + 1, j + 1);
          return Math.max(f(i + 1, j), f(i, j + 1));
        };
        return f(0, 0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- best-time-to-buy-and-sell-stock-with-cooldown

const cooldownRef = (prices: number[]) => {
  let hold = -prices[0];
  let sold = 0;
  let rest = 0;
  for (let i = 1; i < prices.length; i++) {
    const p = prices[i];
    [hold, rest, sold] = [Math.max(hold, rest - p), Math.max(rest, sold), hold + p];
  }
  return Math.max(sold, rest);
};

const stockCooldown: JudgeSpec = {
  id: 'best-time-to-buy-and-sell-stock-with-cooldown',
  sig: { kind: 'fn', fn: 'maxProfit', params: [{ name: 'prices', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.prices],
  ref: cooldownRef,
  validate: (prices: number[]) => {
    if (!Array.isArray(prices) || prices.length < 1 || prices.length > 5000) return '1 ≤ prices.length ≤ 5000';
    if (prices.some((v) => !Number.isInteger(v) || v < 0 || v > 1000)) return '0 ≤ prices[i] ≤ 1000';
    return null;
  },
  cases: [
    { args: [[7]], note: 'one day: no trade possible' },
    { args: [[1, 5]], note: 'two days: buy then sell' },
    { args: [[1, 4, 2, 7]], note: 'cooldown forbids sell-then-buy on consecutive days' },
    { args: [[1, 2, 4, 1, 7]], note: 'skipping a small gain is better because of the cooldown' },
    { args: [[3, 3, 3, 3]], note: 'flat prices: profit 0' },
    { args: [[0, 1000, 0, 0, 1000]], note: 'two full trades separated by a cooldown day' },
    { args: [[2, 1, 4, 0, 0, 5]], note: 'second trade starts two days after the first sale' },
    { args: [[1, 3, 1, 1, 3]], note: 'buying again two days after a sale is allowed (cooldown is one day)' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 60);
    return [r.ints(n, 0, r.pick([3, 10, 1000]))];
  },
  stress: [
    { note: 'n = 5000, random prices', make: (r) => [r.ints(5000, 0, 1000)] },
    { note: 'n = 5000, zig-zag prices', make: () => [Array.from({ length: 5000 }, (_, k) => (k % 3 === 0 ? 0 : k % 3 === 1 ? 500 : 1000))] },
  ],
  mutants: [
    {
      name: 'ignores the cooldown (sum of every rise)',
      kind: 'logic',
      fn: (prices: number[]) => {
        let s = 0;
        for (let i = 1; i < prices.length; i++) s += Math.max(0, prices[i] - prices[i - 1]);
        return s;
      },
    },
    {
      name: 'only one transaction allowed',
      kind: 'logic',
      fn: (prices: number[]) => {
        let lo = Infinity;
        let best = 0;
        for (const p of prices) {
          lo = Math.min(lo, p);
          best = Math.max(best, p - lo);
        }
        return best;
      },
    },
    {
      name: 'two-day cooldown (buy uses sell[i - 3])',
      kind: 'off-by-one',
      fn: (prices: number[]) => {
        const n = prices.length;
        const buy = new Array(n).fill(0);
        const sell = new Array(n).fill(0);
        const s = (k: number) => (k >= 0 ? sell[k] : 0);
        buy[0] = -prices[0];
        for (let i = 1; i < n; i++) {
          buy[i] = Math.max(buy[i - 1], s(i - 3) - prices[i]);
          sell[i] = Math.max(sell[i - 1], buy[i - 1] + prices[i]);
        }
        return sell[n - 1];
      },
    },
    {
      name: 'hold starts at 0 instead of -prices[0]',
      kind: 'edge',
      fn: (prices: number[]) => {
        let hold = 0;
        let sold = 0;
        let rest = 0;
        for (let i = 1; i < prices.length; i++) {
          const p = prices[i];
          [hold, rest, sold] = [Math.max(hold, rest - p), Math.max(rest, sold), hold + p];
        }
        return Math.max(sold, rest);
      },
    },
    {
      name: 'buy/sell/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (prices: number[]) => {
        const f = (i: number, holding: boolean): number => {
          if (i >= prices.length) return 0;
          const skip = f(i + 1, holding);
          return holding ? Math.max(skip, prices[i] + f(i + 2, false)) : Math.max(skip, f(i + 1, true) - prices[i]);
        };
        return f(0, false);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- coin-change-ii

const changeRef = (amount: number, coins: number[]) => {
  const dp = new Array(amount + 1).fill(0);
  dp[0] = 1;
  for (const c of coins) for (let a = c; a <= amount; a++) dp[a] += dp[a - c];
  return dp[amount];
};

const coinChangeII: JudgeSpec = {
  id: 'coin-change-ii',
  sig: {
    kind: 'fn',
    fn: 'change',
    params: [
      { name: 'amount', type: 'int' },
      { name: 'coins', type: 'int[]' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.amount, x.coins],
  ref: changeRef,
  validate: (amount: number, coins: number[]) => {
    if (!Number.isInteger(amount) || amount < 0 || amount > 5000) return '0 ≤ amount ≤ 5000';
    if (!Array.isArray(coins) || coins.length < 1 || coins.length > 300) return '1 ≤ coins.length ≤ 300';
    if (coins.some((c) => !Number.isInteger(c) || c < 1 || c > 5000)) return '1 ≤ coins[i] ≤ 5000';
    if (new Set(coins).size !== coins.length) return 'denominations are distinct';
    if (changeRef(amount, coins) > INT_MAX) return 'the answer fits in a signed 32-bit integer';
    return null;
  },
  cases: [
    { args: [0, [3]], note: 'amount 0: exactly one way (take nothing)' },
    { args: [3, [1, 2]], note: 'ordered sequences would count 1+2 and 2+1 twice' },
    { args: [4, [1]], note: 'single coin reused many times' },
    { args: [7, [2, 4]], note: 'odd amount, even coins: 0 ways' },
    { args: [10, [10]], note: 'coin equal to the amount' },
    { args: [5, [6, 7]], note: 'all coins larger than the amount' },
    { args: [8, [2, 3, 5]], note: 'each coin may be used more than once' },
  ],
  gen: (r, i) => {
    for (;;) {
      const hi = r.pick([5, 20, 200]);
      const k = Math.min(hi, i < 40 ? r.size(1, 4) : r.int(1, 10));
      const coins = r.distinct(k, 1, hi);
      const amount = i < 40 ? r.int(0, 20) : r.int(0, 500);
      if (coinChangeII.validate(amount, coins) === null) return [amount, coins];
    }
  },
  stress: [
    { note: 'amount 4999, 300 even coins (no way, huge search tree)', make: () => [4999, Array.from({ length: 300 }, (_, k) => 2 * (k + 1))] },
    {
      note: 'amount 5000, 300 random coins',
      make: (r) => {
        for (;;) {
          const coins = r.distinct(300, 300, 5000);
          if (coinChangeII.validate(5000, coins) === null) return [5000, coins];
        }
      },
    },
  ],
  mutants: [
    {
      name: 'amount loop outside, coin loop inside (counts orderings)',
      kind: 'logic',
      fn: (amount: number, coins: number[]) => {
        const dp = new Array(amount + 1).fill(0);
        dp[0] = 1;
        for (let a = 1; a <= amount; a++) for (const c of coins) if (c <= a) dp[a] += dp[a - c];
        return dp[amount];
      },
    },
    {
      name: 'amount iterated downwards (each coin used at most once)',
      kind: 'logic',
      fn: (amount: number, coins: number[]) => {
        const dp = new Array(amount + 1).fill(0);
        dp[0] = 1;
        for (const c of coins) for (let a = amount; a >= c; a--) dp[a] += dp[a - c];
        return dp[amount];
      },
    },
    {
      name: 'returns 0 for amount 0',
      kind: 'edge',
      fn: (amount: number, coins: number[]) => (amount === 0 ? 0 : changeRef(amount, coins)),
    },
    {
      name: 'take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (amount: number, coins: number[]) => {
        const f = (i: number, a: number): number => {
          if (a === 0) return 1;
          if (i === coins.length) return 0;
          return f(i + 1, a) + (coins[i] <= a ? f(i, a - coins[i]) : 0);
        };
        return f(0, amount);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- target-sum

const targetRef = (nums: number[], target: number) => {
  let dp = new Map<number, number>([[0, 1]]);
  for (const v of nums) {
    const nx = new Map<number, number>();
    for (const [s, w] of dp) {
      nx.set(s + v, (nx.get(s + v) ?? 0) + w);
      nx.set(s - v, (nx.get(s - v) ?? 0) + w);
    }
    dp = nx;
  }
  return dp.get(target) ?? 0;
};

const subsetCount = (nums: number[], P: number, skipZero: boolean) => {
  const dp = new Array(P + 1).fill(0);
  dp[0] = 1;
  for (const v of nums) {
    if (skipZero && v === 0) continue;
    for (let s = P; s >= v; s--) dp[s] += dp[s - v];
  }
  return dp[P];
};

const targetSum: JudgeSpec = {
  id: 'target-sum',
  sig: {
    kind: 'fn',
    fn: 'findTargetSumWays',
    params: [
      { name: 'nums', type: 'int[]' },
      { name: 'target', type: 'int' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.nums, x.target],
  ref: targetRef,
  validate: (nums: number[], target: number) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 20) return '1 ≤ nums.length ≤ 20';
    if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 1000)) return '0 ≤ nums[i] ≤ 1000';
    if (nums.reduce((a, b) => a + b, 0) > 1000) return 'sum(nums) ≤ 1000';
    if (!Number.isInteger(target) || target < -1000 || target > 1000) return '-1000 ≤ target ≤ 1000';
    return null;
  },
  cases: [
    { args: [[0], 0], note: 'a single zero: +0 and -0 are two assignments' },
    { args: [[0, 0, 1], 1], note: 'zeros double the count' },
    { args: [[2, 2], 1], note: 'parity makes the target unreachable' },
    { args: [[1, 2], -3], note: 'negative target' },
    { args: [[3], -4], note: 'target below -sum' },
    { args: [[1, 0], 1], note: 'target reached before the last number (which is 0)' },
    { args: [[5, 5], 0], note: 'two ways to cancel out' },
    { args: [[1000], 1000], note: 'max value equals target' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 20);
    const hi = r.pick([2, 5, 50]);
    const nums = r.ints(n, 0, hi);
    while (nums.reduce((a, b) => a + b, 0) > 1000) nums[r.int(0, n - 1)] = r.int(0, 5);
    const sum = nums.reduce((a, b) => a + b, 0);
    const target = r.bool(0.6) ? nums.reduce((a, v) => a + (r.bool() ? v : -v), 0) : r.int(-sum - 2, sum + 2);
    return [nums, Math.max(-1000, Math.min(1000, target))];
  },
  stress: [
    { note: 'twenty 50s, target 0 (184756 ways)', make: () => [Array(20).fill(50), 0] },
    { note: 'ten zeros and ten 1s, target 2', make: () => [[...Array(10).fill(0), ...Array(10).fill(1)], 2] },
  ],
  mutants: [
    {
      name: 'subset-sum transform that skips zeros',
      kind: 'edge',
      fn: (nums: number[], target: number) => {
        const S = nums.reduce((a, b) => a + b, 0);
        if (Math.abs(target) > S || (S + target) % 2) return 0;
        return subsetCount(nums, (S + target) / 2, true);
      },
    },
    {
      name: 'subset-sum transform without the parity check (floor)',
      kind: 'logic',
      fn: (nums: number[], target: number) => {
        const S = nums.reduce((a, b) => a + b, 0);
        if (Math.abs(target) > S) return 0;
        return subsetCount(nums, Math.floor((S + target) / 2), false);
      },
    },
    {
      name: 'offset array dp[target + sum] without a range check',
      kind: 'boundary',
      fn: (nums: number[], target: number) => {
        const S = nums.reduce((a, b) => a + b, 0);
        let dp = new Array(2 * S + 1).fill(0);
        dp[S] = 1;
        for (const v of nums) {
          const nx = new Array(2 * S + 1).fill(0);
          for (let s = 0; s <= 2 * S; s++) {
            if (!dp[s]) continue;
            if (s + v <= 2 * S) nx[s + v] += dp[s];
            if (s - v >= 0) nx[s - v] += dp[s];
          }
          dp = nx;
        }
        // Python-style negative indexing wraps around
        return dp.at(target + S) ?? 0;
      },
    },
    {
      name: 'DFS stops as soon as the running sum equals target',
      kind: 'logic',
      fn: (nums: number[], target: number) => {
        const f = (i: number, sum: number): number => {
          if (sum === target) return 1;
          if (i === nums.length) return 0;
          return f(i + 1, sum + nums[i]) + f(i + 1, sum - nums[i]);
        };
        return f(0, 0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- interleaving-string

const interleaveRef = (a: string, b: string, c: string) => {
  if (a.length + b.length !== c.length) return false;
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(false));
  dp[0][0] = true;
  for (let i = 0; i <= a.length; i++)
    for (let j = 0; j <= b.length; j++) {
      if (i > 0 && dp[i - 1][j] && a[i - 1] === c[i + j - 1]) dp[i][j] = true;
      if (j > 0 && dp[i][j - 1] && b[j - 1] === c[i + j - 1]) dp[i][j] = true;
    }
  return dp[a.length][b.length];
};

const randomInterleave = (r: Rng, a: string, b: string) => {
  let i = 0;
  let j = 0;
  let out = '';
  while (i < a.length || j < b.length) out += j >= b.length || (i < a.length && r.bool()) ? a[i++] : b[j++];
  return out;
};

const interleavingString: JudgeSpec = {
  id: 'interleaving-string',
  sig: {
    kind: 'fn',
    fn: 'isInterleave',
    params: [
      { name: 's1', type: 'string' },
      { name: 's2', type: 'string' },
      { name: 's3', type: 'string' },
    ],
    ret: 'bool',
  },
  fromInput: (x) => [x.s1, x.s2, x.s3],
  ref: interleaveRef,
  validate: (a: string, b: string, c: string) => {
    if (![a, b, c].every((x) => typeof x === 'string')) return 'strings';
    if (a.length > 100 || b.length > 100) return '0 ≤ s1.length, s2.length ≤ 100';
    if (c.length > 200) return '0 ≤ s3.length ≤ 200';
    if (!lowerOnly(a, b, c)) return 'lowercase English letters only';
    return null;
  },
  cases: [
    { args: ['', '', 'a'], note: 's3 longer than s1 + s2' },
    { args: ['a', 'b', 'abc'], note: 'prefix interleaves but s3 has an extra char (length check)' },
    { args: ['ab', 'cd', 'abdc'], note: 'same letters, but s2 order broken' },
    { args: ['aab', 'aac', 'aacaab'], note: 'taking from s1 first on a tie fails; must take from s2' },
    { args: ['ab', 'a', 'aab'], note: 'tie on the first char; s2 must give it' },
    { args: ['abc', '', 'abc'], note: 'one string empty' },
    { args: ['', 'x', ''], note: 's3 shorter than s1 + s2' },
    { args: ['a', 'a', 'aa'], note: 'identical sources' },
  ],
  gen: (r, i) => {
    const alpha = r.pick(['a', 'ab', 'abc']);
    const a = r.str(i < 40 ? r.size(0, 5) : r.int(0, 40), alpha);
    const b = r.str(i < 40 ? r.size(0, 5) : r.int(0, 40), alpha);
    let c = randomInterleave(r, a, b);
    const op = r.int(0, 5);
    if (op === 0 && c.length >= 2) {
      const k = r.int(0, c.length - 2);
      c = c.slice(0, k) + c[k + 1] + c[k] + c.slice(k + 2);
    } else if (op === 1 && c.length) {
      const k = r.int(0, c.length - 1);
      c = c.slice(0, k) + r.str(1, alpha + 'z') + c.slice(k + 1);
    } else if (op === 2) c = c.slice(0, -1);
    else if (op === 3) c += r.str(1, alpha);
    return [a, b, c];
  },
  stress: [
    { note: 's1 = s2 = "a"×100, s3 = "a"×199 + "b" (exponential backtracking)', make: () => ['a'.repeat(100), 'a'.repeat(100), 'a'.repeat(199) + 'b'] },
    {
      note: '100 + 100 random over {a, b}, valid interleaving',
      make: (r) => {
        const a = r.str(100, 'ab');
        const b = r.str(100, 'ab');
        return [a, b, randomInterleave(r, a, b)];
      },
    },
  ],
  mutants: [
    {
      name: 'greedy: on a tie always take from s1',
      kind: 'greedy',
      fn: (a: string, b: string, c: string) => {
        if (a.length + b.length !== c.length) return false;
        let i = 0;
        let j = 0;
        for (const ch of c) {
          if (i < a.length && a[i] === ch) i++;
          else if (j < b.length && b[j] === ch) j++;
          else return false;
        }
        return true;
      },
    },
    {
      name: 'missing the length check',
      kind: 'edge',
      fn: (a: string, b: string, c: string) => {
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(false));
        dp[0][0] = true;
        for (let i = 0; i <= a.length; i++)
          for (let j = 0; j <= b.length; j++) {
            if (i > 0 && dp[i - 1][j] && a[i - 1] === c[i + j - 1]) dp[i][j] = true;
            if (j > 0 && dp[i][j - 1] && b[j - 1] === c[i + j - 1]) dp[i][j] = true;
          }
        return dp[a.length][b.length];
      },
    },
    {
      name: 'compares letter counts only',
      kind: 'logic',
      fn: (a: string, b: string, c: string) => [...a + b].sort().join('') === [...c].sort().join(''),
    },
    {
      name: 'backtracking without memo (exponential)',
      kind: 'slow',
      fn: (a: string, b: string, c: string) => {
        if (a.length + b.length !== c.length) return false;
        const f = (i: number, j: number): boolean => {
          if (i + j === c.length) return true;
          return (i < a.length && a[i] === c[i + j] && f(i + 1, j)) || (j < b.length && b[j] === c[i + j] && f(i, j + 1));
        };
        return f(0, 0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- longest-increasing-path-in-a-matrix

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const lipRef = (mat: number[][]) => {
  const R = mat.length;
  const C = mat[0].length;
  const cells: number[] = Array.from({ length: R * C }, (_, k) => k);
  cells.sort((x, y) => mat[Math.floor(y / C)][y % C] - mat[Math.floor(x / C)][x % C]);
  const dp = new Array(R * C).fill(1);
  let best = 1;
  for (const k of cells) {
    const r = Math.floor(k / C);
    const c = k % C;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && mat[nr][nc] > mat[r][c]) dp[k] = Math.max(dp[k], dp[nr * C + nc] + 1);
    }
    best = Math.max(best, dp[k]);
  }
  return best;
};

const lipMemo = (mat: number[][], starts: [number, number][]) => {
  const R = mat.length;
  const C = mat[0].length;
  const memo = new Map<number, number>();
  const dfs = (r: number, c: number): number => {
    const k = r * C + c;
    if (memo.has(k)) return memo.get(k)!;
    let res = 1;
    for (const [dr, dc] of DIRS) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < R && nc >= 0 && nc < C && mat[nr][nc] > mat[r][c]) res = Math.max(res, 1 + dfs(nr, nc));
    }
    memo.set(k, res);
    return res;
  };
  return Math.max(...starts.map(([r, c]) => dfs(r, c)));
};

const longestIncreasingPath: JudgeSpec = {
  id: 'longest-increasing-path-in-a-matrix',
  sig: { kind: 'fn', fn: 'longestIncreasingPath', params: [{ name: 'matrix', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.matrix],
  ref: lipRef,
  validate: (mat: number[][]) => {
    if (!Array.isArray(mat) || mat.length < 1 || mat.length > 200) return '1 ≤ m ≤ 200';
    const n = mat[0]?.length ?? 0;
    if (n < 1 || n > 200) return '1 ≤ n ≤ 200';
    if (mat.some((row) => !Array.isArray(row) || row.length !== n)) return 'all rows have length n';
    if (mat.some((row) => row.some((v) => !Number.isInteger(v) || v < 0 || v > INT_MAX))) return '0 ≤ matrix[i][j] ≤ 2³¹ − 1';
    return null;
  },
  cases: [
    { args: [[[7]]], note: 'single cell' },
    { args: [[[5, 5, 5]]], note: 'equal values never extend a path' },
    { args: [[[3], [2], [1]]], note: 'single column, increasing upwards' },
    { args: [[[1, 2], [4, 3]]], note: 'path turns back left (cycle around the square)' },
    { args: [[[0, 9], [9, 1]]], note: 'longest path does not start at the global minimum' },
    { args: [[[2147483647, 0], [2147483646, 1]]], note: 'extreme values' },
    { args: [[[5, 4, 3], [6, 1, 2], [7, 8, 9]]], note: 'spiral path through every cell' },
  ],
  gen: (r, i) => {
    const R = i < 40 ? r.int(1, 4) : r.int(1, 15);
    const C = i < 40 ? r.int(1, 4) : r.int(1, 15);
    const hi = r.pick([3, 20, INT_MAX]);
    return [Array.from({ length: R }, () => r.ints(C, 0, hi))];
  },
  stress: [
    { note: '200 × 200, value = row + col (paths of 399 cells, exponentially many)', make: () => [Array.from({ length: 200 }, (_, i) => Array.from({ length: 200 }, (_, j) => i + j))] },
    { note: '200 × 200 random large values', make: (r) => [Array.from({ length: 200 }, () => r.ints(200, 0, INT_MAX))] },
  ],
  mutants: [
    {
      name: 'only moves right / down',
      kind: 'logic',
      fn: (mat: number[][]) => {
        const R = mat.length;
        const C = mat[0].length;
        const dp = mat.map((row) => row.map(() => 1));
        let best = 1;
        for (let r = R - 1; r >= 0; r--)
          for (let c = C - 1; c >= 0; c--) {
            if (r + 1 < R && mat[r + 1][c] > mat[r][c]) dp[r][c] = Math.max(dp[r][c], dp[r + 1][c] + 1);
            if (c + 1 < C && mat[r][c + 1] > mat[r][c]) dp[r][c] = Math.max(dp[r][c], dp[r][c + 1] + 1);
            best = Math.max(best, dp[r][c]);
          }
        return best;
      },
    },
    {
      name: 'only starts from the smallest cell',
      kind: 'logic',
      fn: (mat: number[][]) => {
        let s: [number, number] = [0, 0];
        mat.forEach((row, r) => row.forEach((v, c) => v < mat[s[0]][s[1]] && (s = [r, c])));
        return lipMemo(mat, [s]);
      },
    },
    {
      name: 'counts moves instead of cells',
      kind: 'off-by-one',
      fn: (mat: number[][]) => lipRef(mat) - 1,
    },
    {
      name: 'DFS from every cell without memo (exponential)',
      kind: 'slow',
      fn: (mat: number[][]) => {
        const R = mat.length;
        const C = mat[0].length;
        const dfs = (r: number, c: number): number => {
          let res = 1;
          for (const [dr, dc] of DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < R && nc >= 0 && nc < C && mat[nr][nc] > mat[r][c]) res = Math.max(res, 1 + dfs(nr, nc));
          }
          return res;
        };
        let best = 0;
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) best = Math.max(best, dfs(r, c));
        return best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- distinct-subsequences

const distinctRef = (s: string, t: string) => {
  const dp = new Array(t.length + 1).fill(0);
  dp[0] = 1;
  for (let i = 1; i <= s.length; i++) for (let j = Math.min(i, t.length); j >= 1; j--) if (s[i - 1] === t[j - 1]) dp[j] += dp[j - 1];
  return dp[t.length];
};

const distinctSubsequences: JudgeSpec = {
  id: 'distinct-subsequences',
  sig: {
    kind: 'fn',
    fn: 'numDistinct',
    params: [
      { name: 's', type: 'string' },
      { name: 't', type: 'string' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.s, x.t],
  ref: distinctRef,
  validate: (s: string, t: string) => {
    if (typeof s !== 'string' || typeof t !== 'string') return 'strings';
    if (s.length < 1 || s.length > 1000 || t.length < 1 || t.length > 1000) return '1 ≤ s.length, t.length ≤ 1000';
    if (!/^[A-Za-z]+$/.test(s) || !/^[A-Za-z]+$/.test(t)) return 'English letters only';
    // all partial sums are ≤ the final count, so doubles are exact whenever it fits
    if (distinctRef(s, t) > INT_MAX) return 'the answer fits in a signed 32-bit integer';
    return null;
  },
  cases: [
    { args: ['a', 'a'], note: 'single equal char' },
    { args: ['a', 'aa'], note: 't longer than s' },
    { args: ['aaa', 'a'], note: 'each position is a separate subsequence' },
    { args: ['aaaa', 'aa'], note: 'C(4, 2) = 6 choices of positions' },
    { args: ['ab', 'ba'], note: 'order matters' },
    { args: ['Aa', 'a'], note: 'case-sensitive' },
    { args: ['xyz', 'xyz'], note: 't equals s' },
    { args: ['ccbcb', 'cb'], note: 'skipping a matching char also counts' },
  ],
  gen: (r, i) => {
    for (;;) {
      const alpha = r.pick(['ab', 'abc', 'aB', LETTERS]);
      const ls = i < 40 ? r.size(1, 8) : r.int(1, 80);
      const s = r.str(ls, alpha);
      let t: string;
      if (r.bool(0.6)) {
        const lt = r.int(1, Math.min(ls, i < 40 ? 4 : 10));
        const pos = r.distinct(lt, 0, ls - 1).sort((a, b) => a - b);
        t = pos.map((p) => s[p]).join('');
      } else t = r.str(r.int(1, i < 40 ? 4 : 10), alpha);
      if (distinctSubsequences.validate(s, t) === null) return [s, t];
    }
  },
  stress: [
    { note: 's = "a"×1000, t = "aaaab" (answer 0, huge search tree)', make: () => ['a'.repeat(1000), 'aaaab'] },
    {
      note: 's random 1000 letters, t = s (1000 × 1000 table)',
      make: (r) => {
        const s = r.str(1000, LETTERS);
        return [s, s];
      },
    },
  ],
  mutants: [
    {
      name: 'only dp[0][0] = 1 (empty t not counted for longer prefixes of s)',
      kind: 'edge',
      fn: (s: string, t: string) => {
        const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
        dp[0][0] = 1;
        for (let i = 1; i <= s.length; i++)
          for (let j = 1; j <= t.length; j++) dp[i][j] = dp[i - 1][j] + (s[i - 1] === t[j - 1] ? dp[i - 1][j - 1] : 0);
        return dp[s.length][t.length];
      },
    },
    {
      name: 'on a match uses only the diagonal (forgets skipping s[i])',
      kind: 'logic',
      fn: (s: string, t: string) => {
        const dp = Array.from({ length: s.length + 1 }, () => new Array(t.length + 1).fill(0));
        for (let i = 0; i <= s.length; i++) dp[i][0] = 1;
        for (let i = 1; i <= s.length; i++)
          for (let j = 1; j <= t.length; j++) dp[i][j] = s[i - 1] === t[j - 1] ? dp[i - 1][j - 1] : dp[i - 1][j];
        return dp[s.length][t.length];
      },
    },
    {
      name: 'returns 1 if t is a subsequence of s, else 0',
      kind: 'logic',
      fn: (s: string, t: string) => {
        let j = 0;
        for (const ch of s) if (j < t.length && ch === t[j]) j++;
        return j === t.length ? 1 : 0;
      },
    },
    {
      name: 'take/skip recursion without memo (exponential)',
      kind: 'slow',
      fn: (s: string, t: string) => {
        const f = (i: number, j: number): number => {
          if (j === t.length) return 1;
          if (s.length - i < t.length - j) return 0;
          return f(i + 1, j) + (s[i] === t[j] ? f(i + 1, j + 1) : 0);
        };
        return f(0, 0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- edit-distance

const editRef = (a: string, b: string) => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] : 1 + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    prev = cur;
  }
  return prev[b.length];
};

const editDistance: JudgeSpec = {
  id: 'edit-distance',
  sig: {
    kind: 'fn',
    fn: 'minDistance',
    params: [
      { name: 'word1', type: 'string' },
      { name: 'word2', type: 'string' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.word1, x.word2],
  ref: editRef,
  validate: (a: string, b: string) => {
    if (typeof a !== 'string' || typeof b !== 'string') return 'strings';
    if (a.length > 500 || b.length > 500) return '0 ≤ word1.length, word2.length ≤ 500';
    if (!lowerOnly(a, b)) return 'lowercase English letters only';
    return null;
  },
  cases: [
    { args: ['', ''], note: 'both empty' },
    { args: ['abc', ''], note: 'target empty: delete everything' },
    { args: ['a', 'b'], note: 'one replacement (not delete + insert)' },
    { args: ['ab', 'ba'], note: 'swap costs 2' },
    { args: ['abcdef', 'bcdefa'], note: 'shift: position-wise compare overcounts' },
    { args: ['same', 'same'], note: 'equal strings' },
    { args: ['a', 'aaaa'], note: 'only insertions' },
  ],
  gen: (r, i) => {
    const alpha = r.pick(['ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']);
    const la = i < 40 ? r.size(0, 6) : r.int(0, 50);
    const lb = i < 40 ? r.size(0, 6) : r.int(0, 50);
    return [r.str(la, alpha), r.str(lb, alpha)];
  },
  stress: [
    { note: '500 × 500, no common letter (exponential recursion)', make: () => ['a'.repeat(500), 'b'.repeat(500)] },
    { note: '500 × 500 random over {a, b, c}', make: (r) => [r.str(500, 'abc'), r.str(500, 'abc')] },
  ],
  mutants: [
    {
      name: 'only insert / delete (no replace): n + m − 2·LCS',
      kind: 'logic',
      fn: (a: string, b: string) => {
        let prev = new Array(b.length + 1).fill(0);
        for (let i = 1; i <= a.length; i++) {
          const cur = new Array(b.length + 1).fill(0);
          for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
          prev = cur;
        }
        return a.length + b.length - 2 * prev[b.length];
      },
    },
    {
      name: 'base row / column left at 0',
      kind: 'edge',
      fn: (a: string, b: string) => {
        const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
        for (let i = 1; i <= a.length; i++)
          for (let j = 1; j <= b.length; j++)
            dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
        return dp[a.length][b.length];
      },
    },
    {
      name: 'position-wise mismatches plus the length difference',
      kind: 'greedy',
      fn: (a: string, b: string) => {
        let d = Math.abs(a.length - b.length);
        for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) d++;
        return d;
      },
    },
    {
      name: 'plain recursion without memo (exponential)',
      kind: 'slow',
      fn: (a: string, b: string) => {
        const f = (i: number, j: number): number => {
          if (i === a.length) return b.length - j;
          if (j === b.length) return a.length - i;
          if (a[i] === b[j]) return f(i + 1, j + 1);
          return 1 + Math.min(f(i + 1, j), f(i, j + 1), f(i + 1, j + 1));
        };
        return f(0, 0);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- burst-balloons

const burstRef = (nums: number[]) => {
  const a = [1, ...nums, 1];
  const n = a.length;
  const dp = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let len = 2; len < n; len++)
    for (let l = 0; l + len < n; l++) {
      const r = l + len;
      let best = 0;
      for (let k = l + 1; k < r; k++) best = Math.max(best, dp[l][k] + dp[k][r] + a[l] * a[k] * a[r]);
      dp[l][r] = best;
    }
  return dp[0][n - 1];
};

const burstBalloons: JudgeSpec = {
  id: 'burst-balloons',
  sig: { kind: 'fn', fn: 'maxCoins', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: burstRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 300) return '1 ≤ n ≤ 300';
    if (nums.some((v) => !Number.isInteger(v) || v < 0 || v > 100)) return '0 ≤ nums[i] ≤ 100';
    return null;
  },
  cases: [
    { args: [[7]], note: 'single balloon: borders count as 1' },
    { args: [[0]], note: 'single zero balloon' },
    { args: [[3, 0, 3]], note: 'a zero in the middle should go first' },
    { args: [[2, 4, 3]], note: 'three balloons: order matters' },
    { args: [[1, 1, 1, 1]], note: 'all ones' },
    { args: [[100, 100]], note: 'max values' },
    { args: [[9, 1, 9, 1, 9]], note: 'bursting the smallest first is not optimal' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 30);
    return [r.ints(n, 0, r.pick([3, 10, 100]))];
  },
  stress: [
    { note: 'n = 300, random values', make: (r) => [r.ints(300, 0, 100)] },
    { note: 'n = 300, all 100s', make: () => [Array(300).fill(100)] },
  ],
  mutants: [
    {
      name: 'greedy: always burst the smallest remaining balloon',
      kind: 'greedy',
      fn: (nums: number[]) => {
        const a = [...nums];
        let total = 0;
        while (a.length) {
          let k = 0;
          a.forEach((v, i) => v < a[k] && (k = i));
          total += (a[k - 1] ?? 1) * a[k] * (a[k + 1] ?? 1);
          a.splice(k, 1);
        }
        return total;
      },
    },
    {
      name: 'treats k as burst FIRST (uses original neighbours)',
      kind: 'logic',
      fn: (nums: number[]) => {
        const a = [1, ...nums, 1];
        const n = a.length;
        const dp = Array.from({ length: n }, () => new Array(n).fill(0));
        for (let len = 1; len <= nums.length; len++)
          for (let l = 1; l + len - 1 <= nums.length; l++) {
            const r = l + len - 1;
            let best = 0;
            for (let k = l; k <= r; k++) best = Math.max(best, a[k - 1] * a[k] * a[k + 1] + (k > l ? dp[l][k - 1] : 0) + (k < r ? dp[k + 1][r] : 0));
            dp[l][r] = best;
          }
        return dp[1][nums.length];
      },
    },
    {
      name: 'pads the ends with 0 instead of 1',
      kind: 'edge',
      fn: (nums: number[]) => {
        const a = [0, ...nums, 0];
        const n = a.length;
        const dp = Array.from({ length: n }, () => new Array(n).fill(0));
        for (let len = 2; len < n; len++)
          for (let l = 0; l + len < n; l++) {
            const r = l + len;
            for (let k = l + 1; k < r; k++) dp[l][r] = Math.max(dp[l][r], dp[l][k] + dp[k][r] + a[l] * a[k] * a[r]);
          }
        return dp[0][n - 1];
      },
    },
    {
      name: 'tries every bursting order (n!)',
      kind: 'slow',
      fn: (nums: number[]) => {
        const f = (a: number[]): number => {
          let best = 0;
          for (let k = 0; k < a.length; k++) {
            const gain = (a[k - 1] ?? 1) * a[k] * (a[k + 1] ?? 1);
            best = Math.max(best, gain + f([...a.slice(0, k), ...a.slice(k + 1)]));
          }
          return best;
        };
        return f(nums);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- regular-expression-matching

const regexRef = (s: string, p: string) => {
  const dp = Array.from({ length: s.length + 1 }, () => new Array(p.length + 1).fill(false));
  dp[s.length][p.length] = true;
  for (let i = s.length; i >= 0; i--)
    for (let j = p.length - 1; j >= 0; j--) {
      const first = i < s.length && (p[j] === s[i] || p[j] === '.');
      dp[i][j] = p[j + 1] === '*' ? dp[i][j + 2] || (first && dp[i + 1][j]) : first && dp[i + 1][j + 1];
    }
  return dp[0][0];
};

const regexGen = (r: Rng, short: boolean): [string, string] => {
  for (;;) {
    const alpha = r.pick(['ab', 'abc', 'a']);
    const s = r.str(short ? r.int(1, 6) : r.int(1, 14), alpha);
    let p = '';
    let i = 0;
    while (i < s.length) {
      if (r.bool(0.15)) p += r.pick([...alpha, '.']) + '*'; // may absorb nothing
      const x = r.next();
      if (x < 0.35) {
        p += s[i++];
      } else if (x < 0.5) {
        p += '.';
        i++;
      } else {
        const ch = r.bool(0.7) ? s[i] : '.';
        let k = 0;
        while (i < s.length && (ch === '.' || s[i] === ch) && k < r.int(0, 4)) {
          i++;
          k++;
        }
        p += ch + '*';
      }
    }
    if (r.bool(0.45) && p.length) {
      const k = r.int(0, p.length - 1);
      const op = r.int(0, 2);
      if (op === 0 && p[k] !== '*') p = p.slice(0, k) + r.pick([...alpha, 'd']) + p.slice(k + 1);
      else if (op === 1) p = p.slice(0, k) + p.slice(k + 1);
      else p = p.slice(0, k) + r.pick([...alpha, '.']) + p.slice(k);
    }
    if (regularExpressionMatching.validate(s, p) === null) return [s, p];
  }
};

const regularExpressionMatching: JudgeSpec = {
  id: 'regular-expression-matching',
  sig: {
    kind: 'fn',
    fn: 'isMatch',
    params: [
      { name: 's', type: 'string' },
      { name: 'p', type: 'string' },
    ],
    ret: 'bool',
  },
  fromInput: (x) => [x.s, x.p],
  ref: regexRef,
  validate: (s: string, p: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 20) return '1 ≤ s.length ≤ 20';
    if (typeof p !== 'string' || p.length < 1 || p.length > 20) return '1 ≤ p.length ≤ 20';
    if (!/^[a-z]+$/.test(s)) return 's: lowercase letters only';
    if (!/^[a-z.*]+$/.test(p)) return 'p: lowercase letters, "." and "*" only';
    if (p[0] === '*' || p.includes('**')) return 'every "*" follows a valid character';
    return null;
  },
  cases: [
    { args: ['ab', 'a*'], note: '"*" repeats only the previous char (not a glob)' },
    { args: ['a', 'ab*'], note: 'x* may match zero chars at the end' },
    { args: ['aaa', 'a*a'], note: 'a greedy star eats the char the pattern still needs' },
    { args: ['ab', '.*c'], note: '".*" then a char that never appears' },
    { args: ['aab', 'c*a*b'], note: 'leading x* matching nothing' },
    { args: ['abc', 'a.c'], note: '"." matches exactly one char' },
    { args: ['aa', 'a'], note: 'pattern consumed but s is not' },
    { args: ['mississippi', 'mis*is*p*.'], note: 'stars in the middle, overall mismatch' },
    { args: ['bbbba', '.*a*a'], note: '".*" followed by "a*a"' },
  ],
  gen: (r, i) => regexGen(r, i < 40),
  stress: [
    { note: 's = "a"×20, p = "a*"×9 + "ab" (many ways to split the a\'s among the stars)', make: () => ['a'.repeat(20), 'a*'.repeat(9) + 'ab'] },
    { note: 's = "ab"×10, p = ".*"×9 + "cb"', make: () => ['ab'.repeat(10), '.*'.repeat(9) + 'cb'] },
  ],
  mutants: [
    {
      name: '"*" treated as a glob wildcard (any sequence)',
      kind: 'logic',
      fn: (s: string, p: string) => {
        const dp = Array.from({ length: s.length + 1 }, () => new Array(p.length + 1).fill(false));
        dp[0][0] = true;
        for (let j = 1; j <= p.length; j++) dp[0][j] = p[j - 1] === '*' && dp[0][j - 1];
        for (let i = 1; i <= s.length; i++)
          for (let j = 1; j <= p.length; j++)
            dp[i][j] = p[j - 1] === '*' ? dp[i][j - 1] || dp[i - 1][j] : (p[j - 1] === '.' || p[j - 1] === s[i - 1]) && dp[i - 1][j - 1];
        return dp[s.length][p.length];
      },
    },
    {
      name: 'x* must match at least one x',
      kind: 'edge',
      fn: (s: string, p: string) => {
        const dp = Array.from({ length: s.length + 1 }, () => new Array(p.length + 1).fill(false));
        dp[s.length][p.length] = true;
        for (let i = s.length; i >= 0; i--)
          for (let j = p.length - 1; j >= 0; j--) {
            const first = i < s.length && (p[j] === s[i] || p[j] === '.');
            dp[i][j] = p[j + 1] === '*' ? first && (dp[i + 1][j] || dp[i + 1][j + 2]) : first && dp[i + 1][j + 1];
          }
        return dp[0][0];
      },
    },
    {
      name: 'greedy star: consume as many as possible, never backtrack',
      kind: 'greedy',
      fn: (s: string, p: string) => {
        let i = 0;
        let j = 0;
        while (j < p.length) {
          const c = p[j];
          if (p[j + 1] === '*') {
            while (i < s.length && (c === '.' || s[i] === c)) i++;
            j += 2;
          } else if (i < s.length && (c === '.' || s[i] === c)) {
            i++;
            j++;
          } else return false;
        }
        return i === s.length;
      },
    },
    {
      name: 'base case: pattern exhausted → true (ignores leftover s)',
      kind: 'edge',
      fn: (s: string, p: string) => {
        const f = (i: number, j: number): boolean => {
          if (j === p.length) return true;
          const first = i < s.length && (p[j] === s[i] || p[j] === '.');
          if (p[j + 1] === '*') return f(i, j + 2) || (first && f(i + 1, j));
          return first && f(i + 1, j + 1);
        };
        return f(0, 0);
      },
    },
  ],
};

export const specs: JudgeSpec[] = [
  uniquePaths,
  longestCommonSubsequence,
  stockCooldown,
  coinChangeII,
  targetSum,
  interleavingString,
  longestIncreasingPath,
  distinctSubsequences,
  editDistance,
  burstBalloons,
  regularExpressionMatching,
];
