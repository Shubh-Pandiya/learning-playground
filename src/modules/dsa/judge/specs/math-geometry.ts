// Judge specs for Math & Geometry. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';
import { designOps } from '../rng.ts';

type M = number[][];

const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const INT_MIN = -2147483648;
const INT_MAX = 2147483647;
const grid = (_r: Rng, m: number, n: number, val: () => number): M => Array.from({ length: m }, () => Array.from({ length: n }, val));
const copy = (m: M): M => m.map((row) => [...row]);
const rectOk = (m: unknown, lo: number, hi: number, maxR: number, maxC: number, vlo: number, vhi: number) =>
  Array.isArray(m) &&
  m.length >= lo &&
  m.length <= maxR &&
  Array.isArray(m[0]) &&
  m[0].length >= hi &&
  m[0].length <= maxC &&
  m.every((row) => Array.isArray(row) && row.length === m[0].length && row.every((v: unknown) => isInt(v, vlo, vhi)));

// ---------------------------------------------------------------------------- rotate-image

const rotateRef = (m: M): M => {
  const n = m.length;
  return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => m[n - 1 - j][i]));
};

const rotateImage: JudgeSpec = {
  id: 'rotate-image',
  sig: { kind: 'fn', fn: 'rotate', params: [{ name: 'matrix', type: 'int[][]' }], ret: 'void', inplace: 0 },
  fromInput: (x) => [x.matrix],
  ref: rotateRef,
  validate: (m: M) => {
    if (!Array.isArray(m) || m.length < 1 || m.length > 20) return '1 ≤ n ≤ 20';
    if (m.some((row) => !Array.isArray(row) || row.length !== m.length)) return 'matrix is n × n';
    if (m.some((row) => row.some((v) => !isInt(v, -1000, 1000)))) return '-1000 ≤ matrix[i][j] ≤ 1000';
    return null;
  },
  cases: [
    { args: [[[7]]], note: '1 × 1' },
    { args: [[[1, 2], [3, 4]]], note: '2 × 2' },
    { args: [[[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15], [16, 17, 18, 19, 20], [21, 22, 23, 24, 25]]], note: 'odd size with a fixed centre and two rings' },
    { args: [[[1, 1], [1, 2]]], note: 'repeated values' },
    { args: [[[-1000, 1000, 0], [5, -5, 7], [0, 0, 1000]]], note: 'negative and extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 30 ? r.int(1, 4) : r.int(1, 20);
    const hi = r.pick([3, 1000]);
    return [grid(r, n, n, () => r.int(-hi, hi))];
  },
  stress: [{ note: '20 × 20', make: (r) => [grid(r, 20, 20, () => r.int(-1000, 1000))] }],
  mutants: [
    { name: 'transpose only', kind: 'logic', fn: (m: M) => m.map((row, i) => row.map((_, j) => m[j][i])) },
    {
      name: 'rotates counter-clockwise (reverses the rows instead of each row)',
      kind: 'logic',
      fn: (m: M) => {
        const n = m.length;
        return Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => m[j][n - 1 - i]));
      },
    },
    {
      name: 'transpose swaps every pair twice, then reverses each row',
      kind: 'logic',
      fn: (m0: M) => {
        const m = copy(m0);
        const n = m.length;
        for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) [m[i][j], m[j][i]] = [m[j][i], m[i][j]];
        return m.map((row) => row.reverse());
      },
    },
    {
      name: 'layer loop rotates one cell too many per side',
      kind: 'off-by-one',
      fn: (m0: M) => {
        const m = copy(m0);
        let l = 0;
        let r = m.length - 1;
        while (l < r) {
          for (let i = 0; i <= r - l; i++) {
            const top = l;
            const bottom = r;
            const tl = m[top][l + i];
            m[top][l + i] = m[bottom - i][l];
            m[bottom - i][l] = m[bottom][r - i];
            m[bottom][r - i] = m[top + i][r];
            m[top + i][r] = tl;
          }
          l++;
          r--;
        }
        return m;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- spiral-matrix

const spiralRef = (m: M) => {
  const out: number[] = [];
  let top = 0;
  let bottom = m.length - 1;
  let left = 0;
  let right = m[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let j = left; j <= right; j++) out.push(m[top][j]);
    for (let i = top + 1; i <= bottom; i++) out.push(m[i][right]);
    if (top < bottom) for (let j = right - 1; j >= left; j--) out.push(m[bottom][j]);
    if (left < right) for (let i = bottom - 1; i > top; i--) out.push(m[i][left]);
    top++;
    bottom--;
    left++;
    right--;
  }
  return out;
};

const spiralMatrix: JudgeSpec = {
  id: 'spiral-matrix',
  sig: { kind: 'fn', fn: 'spiralOrder', params: [{ name: 'matrix', type: 'int[][]' }], ret: 'List<int>' },
  fromInput: (x) => [x.matrix],
  ref: spiralRef,
  validate: (m: M) => (rectOk(m, 1, 1, 10, 10, -100, 100) ? null : '1 ≤ m, n ≤ 10, -100 ≤ matrix[i][j] ≤ 100, rectangular'),
  cases: [
    { args: [[[5]]], note: '1 × 1' },
    { args: [[[1, 2, 3, 4]]], note: 'single row' },
    { args: [[[1], [2], [3], [4]]], note: 'single column' },
    { args: [[[1, 2], [3, 4], [5, 6], [7, 8]]], note: 'tall: inner part is a single column' },
    { args: [[[1, 2, 3, 4], [5, 6, 7, 8]]], note: 'two rows' },
    { args: [[[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15]]], note: 'wide: inner part is a single row' },
    { args: [[[0, 0], [0, 0]]], note: 'repeated values' },
  ],
  gen: (r, i) => {
    const m = i < 35 ? r.int(1, 4) : r.int(1, 10);
    const n = i < 35 ? r.int(1, 4) : r.int(1, 10);
    let k = 0;
    return [grid(r, m, n, () => (r.bool(0.5) ? ++k % 101 : r.int(-100, 100)))];
  },
  stress: [{ note: '10 × 10', make: (r) => [grid(r, 10, 10, () => r.int(-100, 100))] }],
  mutants: [
    {
      name: 'no re-check after the first two sides (repeats cells in a single row/column)',
      kind: 'edge',
      fn: (m: M) => {
        const out: number[] = [];
        let left = 0;
        let right = m[0].length;
        let top = 0;
        let bottom = m.length;
        while (left < right && top < bottom) {
          for (let i = left; i < right; i++) out.push(m[top][i]);
          top++;
          for (let i = top; i < bottom; i++) out.push(m[i][right - 1]);
          right--;
          for (let i = right - 1; i >= left; i--) out.push(m[bottom - 1][i]);
          bottom--;
          for (let i = bottom - 1; i >= top; i--) out.push(m[i][left]);
          left++;
        }
        return out;
      },
    },
    {
      name: 'assumes a square matrix (uses the row count for both sides)',
      kind: 'logic',
      fn: (m: M) => {
        const n = m.length;
        const out: number[] = [];
        for (let l = 0; l < Math.ceil(n / 2); l++) {
          const r = n - 1 - l;
          for (let j = l; j <= r; j++) if (m[l]?.[j] !== undefined) out.push(m[l][j]);
          for (let i = l + 1; i <= r; i++) if (m[i]?.[r] !== undefined) out.push(m[i][r]);
          if (l < r) for (let j = r - 1; j >= l; j--) if (m[r]?.[j] !== undefined) out.push(m[r][j]);
          for (let i = r - 1; i > l; i--) if (m[i]?.[l] !== undefined) out.push(m[i][l]);
        }
        return out;
      },
    },
    {
      name: 'goes down the first column first (counter-clockwise)',
      kind: 'logic',
      fn: (m: M) => spiralRef(m[0].map((_, j) => m.map((row) => row[j]))),
    },
    {
      name: 'snake order row by row',
      kind: 'logic',
      fn: (m: M) => m.flatMap((row, i) => (i % 2 ? [...row].reverse() : row)),
    },
  ],
};

// ---------------------------------------------------------------------------- set-matrix-zeroes

const zeroesRef = (m: M): M => {
  const rows = new Set<number>();
  const cols = new Set<number>();
  m.forEach((row, i) => row.forEach((v, j) => v === 0 && (rows.add(i), cols.add(j))));
  return m.map((row, i) => row.map((v, j) => (rows.has(i) || cols.has(j) ? 0 : v)));
};

const setZeroes: JudgeSpec = {
  id: 'set-matrix-zeroes',
  sig: { kind: 'fn', fn: 'setZeroes', params: [{ name: 'matrix', type: 'int[][]' }], ret: 'void', inplace: 0 },
  fromInput: (x) => [x.matrix],
  ref: zeroesRef,
  validate: (m: M) => (rectOk(m, 1, 1, 200, 200, INT_MIN, INT_MAX) ? null : '1 ≤ m, n ≤ 200, 32-bit values, rectangular'),
  cases: [
    { args: [[[0]]], note: '1 × 1 zero' },
    { args: [[[5]]], note: '1 × 1 non-zero' },
    { args: [[[1, 0, 3]]], note: 'single row' },
    { args: [[[1], [0], [3]]], note: 'single column' },
    { args: [[[1, 2, 0], [4, 5, 6], [7, 8, 9]]], note: 'zero in the first row only must not wipe the first column' },
    { args: [[[1, 2, 3], [0, 5, 6], [7, 8, 9]]], note: 'zero in the first column only must not wipe the first row' },
    { args: [[[0, 2, 3], [4, 5, 6], [7, 8, 9]]], note: 'zero at [0][0]' },
    { args: [[[1, 0, 1], [1, 1, 1], [1, 1, 0]]], note: 'zeros must not cascade while scanning' },
    { args: [[[INT_MIN, 2, 3], [4, 0, 6], [7, 8, INT_MAX]]], note: '32-bit extremes: no value is safe to use as a marker' },
    { args: [[[-1, 1], [1, -1]]], note: 'no zeros at all' },
  ],
  gen: (r, i) => {
    const m = i < 35 ? r.int(1, 4) : r.int(1, 30);
    const n = i < 35 ? r.int(1, 4) : r.int(1, 30);
    const pz = r.pick([0.05, 0.15, 0.3]);
    return [grid(r, m, n, () => (r.bool(pz) ? 0 : r.bool(0.1) ? r.pick([INT_MIN, INT_MAX, -1]) : r.int(-5, 5) || 1))];
  },
  stress: [
    {
      note: '200 × 200 with a few zeros',
      make: (r) => {
        const g = grid(r, 200, 200, () => r.int(1, INT_MAX));
        for (let k = 0; k < 10; k++) g[r.int(0, 199)][r.int(0, 199)] = 0;
        return [g];
      },
    },
  ],
  mutants: [
    {
      name: 'zeros rows/columns while scanning (zeros cascade)',
      kind: 'logic',
      fn: (m0: M) => {
        const m = copy(m0);
        for (let i = 0; i < m.length; i++)
          for (let j = 0; j < m[0].length; j++)
            if (m[i][j] === 0) {
              for (let k = 0; k < m[0].length; k++) m[i][k] = 0;
              for (let k = 0; k < m.length; k++) m[k][j] = 0;
            }
        return m;
      },
    },
    {
      name: 'marks cells with Integer.MIN_VALUE, then turns markers into 0',
      kind: 'edge',
      fn: (m0: M) => {
        const m = copy(m0);
        const R = m.length;
        const C = m[0].length;
        for (let i = 0; i < R; i++)
          for (let j = 0; j < C; j++)
            if (m[i][j] === 0) {
              for (let k = 0; k < C; k++) if (m[i][k] !== 0) m[i][k] = INT_MIN;
              for (let k = 0; k < R; k++) if (m[k][j] !== 0) m[k][j] = INT_MIN;
            }
        return m.map((row) => row.map((v) => (v === INT_MIN ? 0 : v)));
      },
    },
    {
      name: 'uses matrix[0][0] as the marker for both the first row and the first column',
      kind: 'edge',
      fn: (m0: M) => {
        const m = copy(m0);
        const R = m.length;
        const C = m[0].length;
        for (let i = 0; i < R; i++)
          for (let j = 0; j < C; j++)
            if (m[i][j] === 0) {
              m[i][0] = 0;
              m[0][j] = 0;
            }
        for (let i = 1; i < R; i++) for (let j = 1; j < C; j++) if (m[i][0] === 0 || m[0][j] === 0) m[i][j] = 0;
        if (m[0][0] === 0) {
          for (let i = 0; i < R; i++) m[i][0] = 0;
          for (let j = 0; j < C; j++) m[0][j] = 0;
        }
        return m;
      },
    },
    {
      name: 'only zeros the rows',
      kind: 'logic',
      fn: (m: M) => m.map((row) => (row.includes(0) ? row.map(() => 0) : [...row])),
    },
  ],
};

// ---------------------------------------------------------------------------- happy-number

const sq = (n: number) => {
  let s = 0;
  while (n) {
    s += (n % 10) ** 2;
    n = Math.floor(n / 10);
  }
  return s;
};

const happyNumber: JudgeSpec = {
  id: 'happy-number',
  sig: { kind: 'fn', fn: 'isHappy', params: [{ name: 'n', type: 'int' }], ret: 'bool' },
  fromInput: (x) => [x.n],
  ref: (n: number) => {
    const seen = new Set<number>();
    while (n !== 1 && !seen.has(n)) {
      seen.add(n);
      n = sq(n);
    }
    return n === 1;
  },
  validate: (n: number) => (isInt(n, 1, INT_MAX) ? null : '1 ≤ n ≤ 2³¹ - 1'),
  cases: [
    { args: [7], note: '7 is happy (first single digit reached is 7, not 1)' },
    { args: [4], note: '4 is on the unhappy cycle' },
    { args: [2], note: '2 leads into the cycle without being on it' },
    { args: [10], note: 'trailing zero, happy in one step' },
    { args: [78999], note: 'happy, but needs 7 steps' },
    { args: [INT_MAX], note: 'largest input' },
    { args: [1111111], note: 'sums to 7, then happy' },
    { args: [3], note: 'small unhappy' },
  ],
  gen: (r, i) => [i < 40 ? r.int(1, 120) : i < 70 ? r.int(1, 1e6) : r.int(1, INT_MAX)],
  stress: [{ note: 'n near 2³¹ - 1', make: () => [1999999999] }],
  mutants: [
    {
      name: 'iterates until a single digit, then checks == 1',
      kind: 'edge',
      fn: (n: number) => {
        while (n > 9) n = sq(n);
        return n === 1;
      },
    },
    {
      name: 'sums the digits instead of their squares',
      kind: 'logic',
      fn: (n: number) => {
        const seen = new Set<number>();
        while (n !== 1 && !seen.has(n)) {
          seen.add(n);
          let s = 0;
          for (let x = n; x; x = Math.floor(x / 10)) s += x % 10;
          n = s;
        }
        return n === 1;
      },
    },
    {
      name: 'Floyd with slow and fast both starting at n (loop never runs)',
      kind: 'logic',
      fn: (n: number) => {
        let slow = n;
        let fast = n;
        while (slow !== fast) {
          slow = sq(slow);
          fast = sq(sq(fast));
        }
        return fast === 1;
      },
    },
    {
      name: 'stops only when the sequence returns to the starting number',
      kind: 'logic',
      fn: (n: number) => {
        const start = n;
        while (n !== 1) {
          n = sq(n);
          if (n === start) return false;
        }
        return true;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- plus-one

const plusOneRef = (d: number[]) => {
  const out = [...d];
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i] < 9) {
      out[i]++;
      return out;
    }
    out[i] = 0;
  }
  return [1, ...out];
};

const plusOne: JudgeSpec = {
  id: 'plus-one',
  sig: { kind: 'fn', fn: 'plusOne', params: [{ name: 'digits', type: 'int[]' }], ret: 'int[]' },
  fromInput: (x) => [x.digits],
  ref: plusOneRef,
  validate: (d: number[]) => {
    if (!Array.isArray(d) || d.length < 1 || d.length > 100) return '1 ≤ digits.length ≤ 100';
    if (d.some((v) => !isInt(v, 0, 9))) return '0 ≤ digits[i] ≤ 9';
    if (d.length > 1 && d[0] === 0) return 'no leading zeros';
    return null;
  },
  cases: [
    { args: [[0]], note: 'zero' },
    { args: [[9]], note: 'single nine grows the length' },
    { args: [[9, 9, 9, 9]], note: 'all nines' },
    { args: [[8, 9, 9]], note: 'carry stops at the first digit' },
    { args: [[1, 0, 9]], note: 'carry stops at a zero' },
    { args: [[9, 0, 0]], note: 'no carry, leading 9 stays' },
    { args: [[1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0]], note: '20 digits: too large for a double/64-bit integer' },
    { args: [Array(100).fill(9)], note: '100 nines' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 6) : r.int(1, 100);
    const d = r.ints(n, 0, 9);
    const k = r.int(0, n);
    for (let j = n - k; j < n; j++) d[j] = 9; // a tail of nines
    if (n > 1 && d[0] === 0) d[0] = r.int(1, 9);
    return [d];
  },
  stress: [{ note: '100 digits', make: (r) => [[r.int(1, 8), ...Array(99).fill(9)]] }],
  mutants: [
    {
      name: 'converts to a number and back',
      kind: 'overflow',
      fn: (d: number[]) => String(Number(d.join('')) + 1).split('').map(Number),
    },
    {
      name: 'all nines: forgets to prepend the 1',
      kind: 'edge',
      fn: (d: number[]) => {
        const out = [...d];
        for (let i = out.length - 1; i >= 0; i--) {
          if (out[i] < 9) {
            out[i]++;
            return out;
          }
          out[i] = 0;
        }
        return out;
      },
    },
    {
      name: 'adds 1 to the last digit without carrying',
      kind: 'logic',
      fn: (d: number[]) => [...d.slice(0, -1), d[d.length - 1] + 1],
    },
    {
      name: 'loop stops before the first digit',
      kind: 'off-by-one',
      fn: (d: number[]) => {
        const out = [...d];
        for (let i = out.length - 1; i > 0; i--) {
          if (out[i] < 9) {
            out[i]++;
            return out;
          }
          out[i] = 0;
        }
        return [1, ...out];
      },
    },
  ],
};

// ---------------------------------------------------------------------------- powx-n

const powx: JudgeSpec = {
  id: 'powx-n',
  sig: { kind: 'fn', fn: 'myPow', params: [{ name: 'x', type: 'double' }, { name: 'n', type: 'int' }], ret: 'double' },
  fromInput: (x) => [x.x, x.n],
  ref: (x: number, n: number) => Math.pow(x, n),
  validate: (x: number, n: number) => {
    if (typeof x !== 'number' || !(x > -100 && x < 100)) return '-100 < x < 100';
    if (!isInt(n, INT_MIN, INT_MAX)) return '-2³¹ ≤ n ≤ 2³¹ - 1';
    if (x === 0 && n <= 0) return 'x ≠ 0 or n > 0';
    const p = Math.pow(x, n);
    if (!(Math.abs(p) <= 1e4)) return '-10⁴ ≤ xⁿ ≤ 10⁴';
    return null;
  },
  cases: [
    { args: [2, INT_MIN], note: 'n = -2³¹: negating it overflows a 32-bit int' },
    { args: [1.0000000001, INT_MIN], note: 'n = -2³¹ with a base slightly above 1' },
    { args: [0.9999999999, INT_MAX], note: 'n = 2³¹ - 1 with a base slightly below 1' },
    { args: [1, INT_MIN], note: 'x = 1, huge negative n' },
    { args: [-1, INT_MAX], note: 'x = -1, odd huge n' },
    { args: [-1, INT_MIN], note: 'x = -1, even huge negative n' },
    { args: [0, 5], note: 'x = 0' },
    { args: [-2, 3], note: 'negative base, odd power' },
    { args: [-2, -3], note: 'negative base, odd negative power' },
    { args: [0.5, -13], note: 'fraction, odd negative power' },
    { args: [99.9, 2], note: 'large base' },
    { args: [7, 0], note: 'n = 0' },
  ],
  gen: (r, i) => {
    for (;;) {
      let x: number;
      let n: number;
      if (i < 40) {
        x = r.pick([r.int(-10, 10), r.int(-300, 300) / 100, r.int(-99999, 99999) / 1000]);
        n = r.int(-12, 12);
      } else {
        const d = r.pick([1e-9, 1e-7, 1e-5]) * r.int(1, 9) * r.pick([1, -1]);
        x = r.pick([1, -1]) * (1 + d);
        n = r.int(INT_MIN, INT_MAX);
      }
      if (powx.validate(x, n) === null) return [x, n];
    }
  },
  stress: [
    { note: 'n = 2³¹ - 1', make: () => [1.000000001, INT_MAX] },
    { note: 'n = -2³¹', make: () => [-0.999999999, INT_MIN] },
  ],
  mutants: [
    {
      name: 'multiplies x by itself |n| times',
      kind: 'slow',
      fn: (x: number, n: number) => {
        let res = 1;
        const m = Math.abs(n);
        for (let k = 0; k < m; k++) res *= x;
        return n < 0 ? 1 / res : res;
      },
    },
    {
      name: 'negates n in 32 bits (-2³¹ stays negative, loop never runs)',
      kind: 'overflow',
      fn: (x: number, n: number) => {
        if (n < 0) {
          x = 1 / x;
          n = -n | 0;
        }
        let res = 1;
        let b = x;
        while (n > 0) {
          if (n & 1) res *= b;
          b *= b;
          n = Math.floor(n / 2);
        }
        return res;
      },
    },
    {
      name: 'recursion on n/2 multiplies by x for negative odd n (should divide)',
      kind: 'logic',
      fn: (x: number, n: number) => {
        const f = (k: number): number => {
          if (k === 0) return 1;
          const h = f(Math.trunc(k / 2));
          return k % 2 ? h * h * x : h * h;
        };
        return f(n);
      },
    },
    {
      name: 'exp(n · log|x|) loses the sign of a negative base',
      kind: 'logic',
      fn: (x: number, n: number) => (x === 0 ? 0 : Math.exp(n * Math.log(Math.abs(x)))),
    },
  ],
  note: 'Answers within 10⁻⁵ (relative for large values) are accepted.',
};

// ---------------------------------------------------------------------------- multiply-strings

const multiplyStrings: JudgeSpec = {
  id: 'multiply-strings',
  sig: { kind: 'fn', fn: 'multiply', params: [{ name: 'num1', type: 'string' }, { name: 'num2', type: 'string' }], ret: 'string' },
  fromInput: (x) => [x.num1, x.num2],
  ref: (a: string, b: string) => (BigInt(a) * BigInt(b)).toString(),
  validate: (a: string, b: string) => {
    for (const s of [a, b]) {
      if (typeof s !== 'string' || s.length < 1 || s.length > 200) return '1 ≤ length ≤ 200';
      if (!/^\d+$/.test(s)) return 'digits only';
      if (s.length > 1 && s[0] === '0') return 'no leading zeros';
    }
    return null;
  },
  cases: [
    { args: ['0', '0'], note: 'both zero' },
    { args: ['0', '987654321'], note: 'zero times a number' },
    { args: ['123', '0'], note: 'number times zero' },
    { args: ['1', '1'], note: 'smallest non-zero' },
    { args: ['9', '9'], note: 'product has two digits' },
    { args: ['99', '99'], note: 'product uses all m + n digits' },
    { args: ['10', '10'], note: 'product ends in zeros' },
    { args: ['999999999999999999', '999999999999999999'], note: 'beyond 64-bit' },
    { args: ['1' + '0'.repeat(199), '1' + '0'.repeat(199)], note: '200-digit powers of ten' },
  ],
  gen: (r, i) => {
    const num = (n: number) => (n === 1 && r.bool(0.1) ? '0' : String(r.int(1, 9)) + r.str(n - 1, r.pick(['0123456789', '9', '09', '1'])));
    const m = i < 40 ? r.size(1, 4) : r.int(1, 200);
    const n = i < 40 ? r.size(1, 4) : r.int(1, 200);
    return [num(m), num(n)];
  },
  stress: [{ note: '200 × 200 digits', make: (r) => [String(r.int(1, 9)) + r.str(199, '0123456789'), '9'.repeat(200)] }],
  mutants: [
    { name: 'converts to numbers (loses precision)', kind: 'overflow', fn: (a: string, b: string) => BigInt(Math.round(Number(a) * Number(b))).toString() },
    {
      name: 'keeps leading zeros',
      kind: 'edge',
      fn: (a: string, b: string) => {
        const res = Array(a.length + b.length).fill(0);
        for (let i = a.length - 1; i >= 0; i--)
          for (let j = b.length - 1; j >= 0; j--) {
            const p = +a[i] * +b[j] + res[i + j + 1];
            res[i + j + 1] = p % 10;
            res[i + j] += Math.floor(p / 10);
          }
        return res.join('');
      },
    },
    {
      name: 'strips every leading zero (zero product becomes "")',
      kind: 'edge',
      fn: (a: string, b: string) => {
        const res = Array(a.length + b.length).fill(0);
        for (let i = a.length - 1; i >= 0; i--)
          for (let j = b.length - 1; j >= 0; j--) {
            const p = +a[i] * +b[j] + res[i + j + 1];
            res[i + j + 1] = p % 10;
            res[i + j] += Math.floor(p / 10);
          }
        return res.join('').replace(/^0+/, '');
      },
    },
    {
      name: 'result buffer has m + n - 1 digits (drops the top carry)',
      kind: 'off-by-one',
      fn: (a: string, b: string) => {
        if (a === '0' || b === '0') return '0';
        const res = Array(a.length + b.length - 1).fill(0);
        for (let i = a.length - 1; i >= 0; i--)
          for (let j = b.length - 1; j >= 0; j--) {
            const p = +a[i] * +b[j] + res[i + j];
            res[i + j] = p % 10;
            if (i + j > 0) res[i + j - 1] += Math.floor(p / 10);
          }
        return res.join('').replace(/^0+/, '') || '0';
      },
    },
  ],
};

// ---------------------------------------------------------------------------- detect-squares

type Ops = [string[], unknown[][]];

function squaresRun([ops, args]: Ops, o: { dedupe?: boolean; rect?: boolean; zero?: boolean; oneDir?: boolean } = {}) {
  const cnt = new Map<number, number>();
  const key = (x: number, y: number) => x * 1001 + y;
  const out: (number | null)[] = [null];
  for (let k = 1; k < ops.length; k++) {
    const [px, py] = (args[k] as number[][])[0];
    if (ops[k] === 'add') {
      const kk = key(px, py);
      cnt.set(kk, o.dedupe ? 1 : (cnt.get(kk) ?? 0) + 1);
      out.push(null);
      continue;
    }
    let res = 0;
    for (const [kk, c] of cnt) {
      const x = Math.floor(kk / 1001);
      const y = kk % 1001;
      if (!o.zero && (x === px || y === py)) continue;
      if (!o.rect && Math.abs(x - px) !== Math.abs(y - py)) continue;
      if (o.oneDir && (x < px || y < py)) continue;
      res += c * (cnt.get(key(x, py)) ?? 0) * (cnt.get(key(px, y)) ?? 0);
    }
    out.push(res);
  }
  return out;
}

function squareOps(r: Rng, n: number, range: number, base: number): Ops {
  const calls: [string, ...unknown[]][] = [];
  const pts: number[][] = [];
  for (let k = 0; k < n; k++) {
    if (r.bool(0.6) || !pts.length) {
      let p = [base + r.int(0, range), base + r.int(0, range)];
      if (pts.length && r.bool(0.3)) p = [...r.pick(pts)];
      pts.push(p);
      calls.push(['add', p]);
    } else {
      // query near existing points to make squares likely
      const a = r.pick(pts);
      const b = r.pick(pts);
      calls.push(['count', r.bool(0.5) ? [a[0], b[1]] : [base + r.int(0, range), base + r.int(0, range)]]);
    }
  }
  return designOps('DetectSquares', [], calls);
}

const detectSquares: JudgeSpec = {
  id: 'detect-squares',
  sig: {
    kind: 'design',
    cls: 'DetectSquares',
    ctor: [],
    methods: [
      { name: 'add', params: [{ name: 'point', type: 'int[]' }], ret: 'void' },
      { name: 'count', params: [{ name: 'point', type: 'int[]' }], ret: 'int' },
    ],
  },
  fromInput: (x) => designOps('DetectSquares', [], (x.ops as [string, number[]][]).map(([op, p]) => [op, p])),
  ref: (ops: string[], args: unknown[][]) => squaresRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'DetectSquares' || ops.length !== args.length || (args[0] as unknown[]).length !== 0) return 'starts with the constructor';
    if (ops.length - 1 > 3000) return 'at most 3000 calls';
    for (let k = 1; k < ops.length; k++) {
      const a = args[k] as number[][];
      if ((ops[k] !== 'add' && ops[k] !== 'count') || a.length !== 1 || !Array.isArray(a[0]) || a[0].length !== 2) return 'add/count with one point';
      if (!isInt(a[0][0], 0, 1000) || !isInt(a[0][1], 0, 1000)) return '0 ≤ x, y ≤ 1000';
    }
    return null;
  },
  cases: [
    { args: designOps('DetectSquares', [], [['count', [1, 1]]]), note: 'count on an empty structure' },
    { args: designOps('DetectSquares', [], [['add', [0, 0]], ['add', [0, 1]], ['add', [1, 0]], ['count', [1, 1]], ['add', [0, 1]], ['count', [1, 1]]]), note: 'duplicate points multiply the count' },
    { args: designOps('DetectSquares', [], [['add', [0, 0]], ['add', [0, 2]], ['add', [1, 0]], ['count', [1, 2]]]), note: 'rectangle is not a square' },
    { args: designOps('DetectSquares', [], [['add', [5, 5]], ['add', [5, 5]], ['add', [5, 5]], ['count', [5, 5]]]), note: 'zero-area square must not count' },
    {
      args: designOps('DetectSquares', [], [['add', [2, 2]], ['add', [0, 2]], ['add', [2, 0]], ['add', [4, 2]], ['add', [2, 4]], ['add', [0, 0]], ['add', [4, 4]], ['add', [0, 4]], ['add', [4, 0]], ['count', [2, 2]]]),
      note: 'query point in the middle: squares in all four directions',
    },
    { args: designOps('DetectSquares', [], [['add', [1000, 1000]], ['add', [0, 1000]], ['add', [1000, 0]], ['count', [0, 0]]]), note: 'extreme coordinates, square below-left of the others' },
  ],
  gen: (r, i) => (i < 40 ? squareOps(r, r.int(1, 12), r.int(1, 3), r.pick([0, 997])) : squareOps(r, r.int(20, 300), r.pick([3, 6, 20]), r.int(0, 900))),
  stress: [
    {
      note: '3000 calls: 1500 adds on a small grid, then 1500 counts',
      make: (r) => {
        const calls: [string, ...unknown[]][] = [];
        for (let k = 0; k < 1500; k++) calls.push(['add', [r.int(0, 40), r.int(0, 40)]]);
        for (let k = 0; k < 1500; k++) calls.push(['count', [r.int(0, 40), r.int(0, 40)]]);
        return designOps('DetectSquares', [], calls);
      },
    },
  ],
  mutants: [
    { name: 'ignores duplicate points', kind: 'duplicate', fn: (ops: string[], args: unknown[][]) => squaresRun([ops, args], { dedupe: true }) },
    { name: 'counts rectangles (no |dx| == |dy| check)', kind: 'logic', fn: (ops: string[], args: unknown[][]) => squaresRun([ops, args], { rect: true }) },
    { name: 'counts zero-area squares', kind: 'edge', fn: (ops: string[], args: unknown[][]) => squaresRun([ops, args], { zero: true }) },
    { name: 'only looks for squares up and to the right', kind: 'logic', fn: (ops: string[], args: unknown[][]) => squaresRun([ops, args], { oneDir: true }) },
  ],
};

export const specs: JudgeSpec[] = [rotateImage, spiralMatrix, setZeroes, happyNumber, plusOne, powx, multiplyStrings, detectSquares];
