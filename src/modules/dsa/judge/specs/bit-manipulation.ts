// Judge specs for Bit Manipulation. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';

const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const U32 = 4294967295;

const popcount = (n: number) => {
  let c = 0;
  for (let i = 0; i < 32; i++) c += Math.floor(n / 2 ** i) % 2;
  return c;
};

/** uint32 biased to interesting bit patterns. */
const genU32 = (r: Rng, i: number) => {
  if (i < 15) return r.int(0, 64);
  if (i < 30) return r.pick([2 ** r.int(0, 31), 2 ** r.int(1, 32) - 1, U32 - r.int(0, 64), 2 ** 31 + r.int(0, 1000)]);
  return r.int(0, U32);
};

// ---------------------------------------------------------------------------- single-number

const singleNumber: JudgeSpec = {
  id: 'single-number',
  sig: { kind: 'fn', fn: 'singleNumber', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => nums.reduce((a, b) => a ^ b, 0),
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 30000) return '1 ≤ nums.length ≤ 3·10⁴';
    if (nums.some((v) => !isInt(v, -30000, 30000))) return '-3·10⁴ ≤ nums[i] ≤ 3·10⁴';
    const c = new Map<number, number>();
    for (const v of nums) c.set(v, (c.get(v) ?? 0) + 1);
    const counts = [...c.values()];
    if (counts.filter((k) => k === 1).length !== 1 || counts.some((k) => k !== 1 && k !== 2)) return 'every element twice except exactly one';
    return null;
  },
  cases: [
    { args: [[0]], note: 'single element 0' },
    { args: [[-30000]], note: 'single negative element' },
    { args: [[1, 1, 2]], note: 'single number is last (and the largest)' },
    { args: [[3, 3, 0]], note: 'single number is 0' },
    { args: [[-3, 5, -3]], note: 'negatives' },
    { args: [[30000, -30000, 29999, 30000, -30000]], note: 'extremes' },
    { args: [[7, 2, 2]], note: 'single number first' },
  ],
  gen: (r, i) => {
    const k = i < 40 ? r.size(0, 5) : r.int(0, 2000);
    const vals = r.distinct(k + 1, r.bool(0.3) ? -30000 : -50, r.bool(0.3) ? 30000 : 50 + k);
    const nums = [vals[0], ...vals.slice(1), ...vals.slice(1)];
    return [r.bool(0.2) ? [...vals.slice(1), ...vals.slice(1), vals[0]] : r.shuffle(nums)];
  },
  stress: [
    {
      note: '29 999 elements, single one last',
      make: (r) => {
        const vals = r.distinct(15000, -30000, 30000);
        const pairs = vals.slice(1);
        return [[...r.shuffle([...pairs, ...pairs]), vals[0]]];
      },
    },
  ],
  mutants: [
    {
      name: 'sorts and checks pairs, never considers the last element',
      kind: 'edge',
      fn: (nums: number[]) => {
        const a = [...nums].sort((x, y) => x - y);
        for (let i = 0; i + 1 < a.length; i += 2) if (a[i] !== a[i + 1]) return a[i];
        return 0;
      },
    },
    { name: 'OR instead of XOR', kind: 'logic', fn: (nums: number[]) => nums.reduce((a, b) => a | b, 0) },
    {
      name: 'starts the XOR at nums[0] and then XORs every element again',
      kind: 'off-by-one',
      fn: (nums: number[]) => nums.reduce((a, b) => a ^ b, nums[0]),
    },
    {
      name: 'counts each value with a nested loop (O(n²))',
      kind: 'slow',
      fn: (nums: number[]) => {
        for (let i = 0; i < nums.length; i++) {
          let c = 0;
          for (let j = 0; j < nums.length; j++) if (nums[j] === nums[i]) c++;
          if (c === 1) return nums[i];
        }
        return 0;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- number-of-1-bits

const hammingWeight: JudgeSpec = {
  id: 'number-of-1-bits',
  sig: { kind: 'fn', fn: 'hammingWeight', params: [{ name: 'n', type: 'uint32' }], ret: 'int' },
  fromInput: (x) => [x.n],
  ref: popcount,
  validate: (n: number) => (isInt(n, 0, U32) ? null : '0 ≤ n ≤ 2³² - 1'),
  cases: [
    { args: [0], note: 'zero has no set bits' },
    { args: [1], note: 'one' },
    { args: [U32], note: 'all 32 bits set' },
    { args: [2 ** 31], note: 'only the top bit set' },
    { args: [INT_MAX], note: '31 ones' },
    { args: [2 ** 31 + 1], note: 'top and bottom bits' },
  ],
  gen: (r, i) => [genU32(r, i)],
  stress: [{ note: '2³² - 2', make: () => [U32 - 1] }],
  mutants: [
    {
      name: 'signed shift: stops once the top bit makes n negative',
      kind: 'overflow',
      fn: (n: number) => {
        let c = 0;
        while (n > 0) {
          c += n & 1;
          n >>= 1;
        }
        return c;
      },
    },
    {
      name: 'checks only 31 bit positions',
      kind: 'off-by-one',
      fn: (n: number) => {
        let c = 0;
        for (let i = 0; i < 31; i++) c += (n >>> i) & 1;
        return c;
      },
    },
    { name: 'returns the bit length instead of the number of ones', kind: 'logic', fn: (n: number) => 32 - Math.clz32(n) },
    {
      name: 'do-while Kernighan loop counts one bit even for n = 0',
      kind: 'edge',
      fn: (n: number) => {
        let c = 0;
        do {
          n = (n & (n - 1)) >>> 0;
          c++;
        } while (n);
        return c;
      },
    },
  ],
  note: 'Inputs cover the whole unsigned 32-bit range, 0 included (as in the playground presets).',
};

// ---------------------------------------------------------------------------- counting-bits

const countingBits: JudgeSpec = {
  id: 'counting-bits',
  sig: { kind: 'fn', fn: 'countBits', params: [{ name: 'n', type: 'int' }], ret: 'int[]' },
  fromInput: (x) => [x.n],
  ref: (n: number) => {
    const dp = [0];
    for (let i = 1; i <= n; i++) dp.push(dp[i >> 1] + (i & 1));
    return dp;
  },
  validate: (n: number) => (isInt(n, 0, 100000) ? null : '0 ≤ n ≤ 10⁵'),
  cases: [
    { args: [0], note: 'n = 0: one entry' },
    { args: [1], note: 'n = 1' },
    { args: [16], note: 'ends on a power of two' },
    { args: [100000], note: 'largest n' },
  ],
  gen: (r, i) => [i < 50 ? i + 2 : r.int(1, 100000)],
  stress: [{ note: 'n = 99 999', make: () => [99999] }],
  mutants: [
    {
      name: 'dp[i >> 1] + 1 (forgets the parity of i)',
      kind: 'logic',
      fn: (n: number) => {
        const dp = [0];
        for (let i = 1; i <= n; i++) dp.push(dp[i >> 1] + 1);
        return dp;
      },
    },
    {
      name: 'returns n entries (stops before n)',
      kind: 'off-by-one',
      fn: (n: number) => {
        const dp = [0];
        for (let i = 1; i < n; i++) dp.push(dp[i >> 1] + (i & 1));
        return dp;
      },
    },
    {
      name: 'dp[i - 1] + (i & 1)',
      kind: 'logic',
      fn: (n: number) => {
        const dp = [0];
        for (let i = 1; i <= n; i++) dp.push(dp[i - 1] + (i & 1));
        return dp;
      },
    },
    { name: 'returns an empty array for n = 0', kind: 'edge', fn: (n: number) => (n === 0 ? [] : Array.from({ length: n + 1 }, (_, i) => popcount(i))) },
  ],
};

// ---------------------------------------------------------------------------- reverse-bits

const revBitsRef = (n: number) => {
  let res = 0;
  for (let i = 0; i < 32; i++) res = res * 2 + (Math.floor(n / 2 ** i) % 2);
  return res;
};

const reverseBits: JudgeSpec = {
  id: 'reverse-bits',
  sig: { kind: 'fn', fn: 'reverseBits', params: [{ name: 'n', type: 'uint32' }], ret: 'uint32' },
  fromInput: (x) => [x.n],
  ref: revBitsRef,
  validate: (n: number) => (isInt(n, 0, U32) ? null : '0 ≤ n ≤ 2³² - 1'),
  cases: [
    { args: [0], note: 'zero' },
    { args: [1], note: 'one becomes the top bit (2³¹)' },
    { args: [U32], note: 'all ones' },
    { args: [2 ** 31], note: 'top bit becomes 1' },
    { args: [3], note: 'result above 2³¹ - 1' },
    { args: [0x0000ffff], note: 'low half set' },
  ],
  gen: (r, i) => [genU32(r, i)],
  stress: [{ note: '0xAAAAAAAA', make: () => [0xaaaaaaaa] }],
  mutants: [
    {
      name: 'loops while n > 0 (drops the leading zeros)',
      kind: 'edge',
      fn: (n: number) => {
        let res = 0;
        while (n > 0) {
          res = res * 2 + (n % 2);
          n = Math.floor(n / 2);
        }
        return res;
      },
    },
    { name: 'returns the result as a signed 32-bit int', kind: 'overflow', fn: (n: number) => revBitsRef(n) | 0 },
    {
      name: 'processes only 31 bits',
      kind: 'off-by-one',
      fn: (n: number) => {
        let res = 0;
        for (let i = 0; i < 31; i++) res = res * 2 + (Math.floor(n / 2 ** i) % 2);
        return res;
      },
    },
    {
      name: 'shifts bit i to position 32 - i instead of 31 - i',
      kind: 'off-by-one',
      fn: (n: number) => {
        let res = 0;
        for (let i = 0; i < 32; i++) res |= ((n >>> i) & 1) << (32 - i);
        return res >>> 0;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- missing-number

const missingNumber: JudgeSpec = {
  id: 'missing-number',
  sig: { kind: 'fn', fn: 'missingNumber', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => {
    const seen = new Set(nums);
    for (let i = 0; ; i++) if (!seen.has(i)) return i;
  },
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 10000) return '1 ≤ n ≤ 10⁴';
    if (nums.some((v) => !isInt(v, 0, nums.length))) return '0 ≤ nums[i] ≤ n';
    if (new Set(nums).size !== nums.length) return 'all numbers are distinct';
    return null;
  },
  cases: [
    { args: [[0]], note: 'n = 1, missing 1' },
    { args: [[1]], note: 'n = 1, missing 0' },
    { args: [[0, 1, 2, 3]], note: 'sorted, missing n' },
    { args: [[3, 2, 1]], note: 'reverse sorted, missing 0' },
    { args: [[4, 0, 3, 1]], note: 'unsorted, missing in the middle' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 10000);
    const miss = r.pick([0, n, r.int(0, n)]);
    const nums = Array.from({ length: n + 1 }, (_, k) => k).filter((k) => k !== miss);
    return [r.bool(0.15) ? nums : r.shuffle(nums)];
  },
  stress: [{ note: 'n = 10⁴', make: (r) => [r.shuffle(Array.from({ length: 10001 }, (_, k) => k).filter((k) => k !== 5000))] }],
  mutants: [
    {
      name: 'XOR of indices and values, but forgets to include n',
      kind: 'off-by-one',
      fn: (nums: number[]) => nums.reduce((a, v, i) => a ^ v ^ i, 0),
    },
    {
      name: 'expected sum n(n - 1)/2',
      kind: 'off-by-one',
      fn: (nums: number[]) => (nums.length * (nums.length - 1)) / 2 - nums.reduce((a, b) => a + b, 0),
    },
    {
      name: 'binary search as if the array were sorted',
      kind: 'logic',
      fn: (nums: number[]) => {
        let lo = 0;
        let hi = nums.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (nums[mid] > mid) hi = mid;
          else lo = mid + 1;
        }
        return lo;
      },
    },
    {
      name: 'sorts, returns the first index i with nums[i] != i, otherwise -1',
      kind: 'edge',
      fn: (nums: number[]) => {
        const a = [...nums].sort((x, y) => x - y);
        for (let i = 0; i < a.length; i++) if (a[i] !== i) return i;
        return -1;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- sum-of-two-integers

const addLoop = (a: number, b: number, o: { noShift?: boolean; unsigned?: boolean; badSign?: boolean } = {}) => {
  a >>>= 0;
  b >>>= 0;
  for (let guard = 0; b && guard < 64; guard++) {
    const carry = o.noShift ? (a & b) >>> 0 : ((a & b) << 1) >>> 0;
    a = (a ^ b) >>> 0;
    b = carry;
  }
  if (o.unsigned) return a;
  if (o.badSign) return a > INT_MAX ? (a ^ U32) >>> 0 : a;
  return a | 0;
};

const sumTwo: JudgeSpec = {
  id: 'sum-of-two-integers',
  sig: { kind: 'fn', fn: 'getSum', params: [{ name: 'a', type: 'int' }, { name: 'b', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.a, x.b],
  ref: (a: number, b: number) => a + b,
  validate: (a: number, b: number) => (isInt(a, -1000, 1000) && isInt(b, -1000, 1000) ? null : '-1000 ≤ a, b ≤ 1000'),
  cases: [
    { args: [0, 0], note: 'zeros' },
    { args: [-1, 1], note: 'sum is zero (carry runs through all 32 bits)' },
    { args: [-1000, -1000], note: 'both minimal' },
    { args: [1000, 1000], note: 'both maximal' },
    { args: [-1, -1], note: 'two negatives' },
    { args: [1, -2], note: 'negative result' },
    { args: [0, -7], note: 'zero plus a negative' },
  ],
  gen: (r, i) => (i < 30 ? [r.int(-8, 8), r.int(-8, 8)] : [r.edgy(-1000, 1000), r.int(-1000, 1000)]),
  stress: [{ note: '-999 + -1000', make: () => [-999, -1000] }],
  mutants: [
    { name: 'returns the 32-bit pattern unsigned (no sign fix-up)', kind: 'overflow', fn: (a: number, b: number) => addLoop(a, b, { unsigned: true }) },
    { name: 'sign fix-up uses a ^ MASK without ~', kind: 'overflow', fn: (a: number, b: number) => addLoop(a, b, { badSign: true }) },
    { name: 'a ^ b only (ignores carries)', kind: 'logic', fn: (a: number, b: number) => a ^ b },
    { name: 'carry is not shifted left (computes a | b)', kind: 'logic', fn: (a: number, b: number) => addLoop(a, b, { noShift: true }) },
  ],
};

// ---------------------------------------------------------------------------- reverse-integer

const revDigits = (x: number) => Math.sign(x) * Number(String(Math.abs(x)).split('').reverse().join(''));

const reverseInteger: JudgeSpec = {
  id: 'reverse-integer',
  sig: { kind: 'fn', fn: 'reverse', params: [{ name: 'x', type: 'int' }], ret: 'int' },
  fromInput: (x) => [x.x],
  ref: (x: number) => {
    const r = revDigits(x);
    return r < INT_MIN || r > INT_MAX ? 0 : r + 0;
  },
  validate: (x: number) => (isInt(x, INT_MIN, INT_MAX) ? null : '-2³¹ ≤ x ≤ 2³¹ - 1'),
  cases: [
    { args: [0], note: 'zero' },
    { args: [INT_MIN], note: '-2³¹ overflows when reversed' },
    { args: [INT_MAX], note: '2³¹ - 1 overflows when reversed' },
    { args: [1463847412], note: 'reverses to 2147483641: fits, right at the boundary' },
    { args: [-1463847412], note: 'reverses to -2147483641: fits, right at the boundary' },
    { args: [1563847412], note: 'reverses to 2147483651: overflows by a little' },
    { args: [-1563847412], note: 'reverses to -2147483651: negative overflow' },
    { args: [1000000003], note: 'leading digit becomes 3 in the 10th place: overflows' },
    { args: [-120], note: 'negative with a trailing zero' },
    { args: [-8], note: 'single negative digit' },
  ],
  gen: (r, i) => {
    if (i < 30) return [r.int(-100000, 100000)];
    if (i < 60) {
      // reversals that land close to the 32-bit limits
      for (;;) {
        const y = r.int(2147483000, 2147483999);
        const x = r.pick([1, -1]) * Number(String(y).split('').reverse().join(''));
        if (isInt(x, INT_MIN, INT_MAX)) return [x];
      }
    }
    return [r.int(INT_MIN, INT_MAX)];
  },
  stress: [{ note: '1056389759 (overflows)', make: () => [1056389759] }],
  mutants: [
    { name: 'no overflow check', kind: 'overflow', fn: (x: number) => revDigits(x) },
    {
      name: 'checks overflow only against 2³¹ - 1',
      kind: 'overflow',
      fn: (x: number) => {
        const r = revDigits(x);
        return r > INT_MAX ? 0 : r;
      },
    },
    {
      name: 'rejects when res >= MAX / 10 before the last digit (>= instead of >)',
      kind: 'off-by-one',
      fn: (x: number) => {
        let res = 0;
        while (x !== 0) {
          const d = x % 10;
          x = Math.trunc(x / 10);
          if (res >= Math.trunc(INT_MAX / 10) || res <= Math.trunc(INT_MIN / 10)) return 0;
          res = res * 10 + d;
        }
        return res;
      },
    },
    {
      name: 'reverses the string of x (the minus sign ends up at the back and is dropped)',
      kind: 'edge',
      fn: (x: number) => {
        const r = parseInt(String(x).split('').reverse().join(''), 10);
        return r > INT_MAX ? 0 : r;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [singleNumber, hammingWeight, countingBits, reverseBits, missingNumber, sumTwo, reverseInteger];
