// Judge specs for Stack. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrder } from '../check.ts';
import { designOps, type Rng } from '../rng.ts';

const intsIn = (xs: unknown, lo: number, hi: number) => Array.isArray(xs) && xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);
const I32_MIN = -(2 ** 31);
const I32_MAX = 2 ** 31 - 1;
const isI32 = (v: unknown) => Number.isInteger(v) && (v as number) >= I32_MIN && (v as number) <= I32_MAX;

// ---------------------------------------------------------------------------- valid-parentheses

const OPEN: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

const isValidRef = (s: string) => {
  const st: string[] = [];
  for (const c of s) {
    if (c in OPEN) {
      if (st.pop() !== OPEN[c]) return false;
    } else st.push(c);
  }
  return st.length === 0;
};

const balanced = (r: Rng, pairs: number) => {
  const out: string[] = [];
  const st: string[] = [];
  let left = pairs;
  while (left || st.length) {
    if (left && (!st.length || r.bool(0.5))) {
      const c = r.pick(['(', '[', '{']);
      out.push(c);
      st.push(c);
      left--;
    } else out.push({ '(': ')', '[': ']', '{': '}' }[st.pop()!]!);
  }
  return out.join('');
};

const validParentheses: JudgeSpec = {
  id: 'valid-parentheses',
  sig: { kind: 'fn', fn: 'isValid', params: [{ name: 's', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.s],
  ref: isValidRef,
  validate: (s: string) => {
    if (s.length < 1 || s.length > 1e4) return '1 ≤ s.length ≤ 10⁴';
    return /^[()[\]{}]+$/.test(s) ? null : 'only ()[]{}';
  },
  cases: [
    { args: ['('], note: 'single opener' },
    { args: [')'], note: 'single closer on an empty stack' },
    { args: ['([)]'], note: 'counts match but nesting is wrong' },
    { args: ['(()'], note: 'leftover opener at the end' },
    { args: ['()]'], note: 'extra closer after a valid prefix' },
    { args: ['{[()]}'], note: 'deep nesting' },
    { args: [')('], note: 'closer before its opener' },
    { args: ['(]'], note: 'mismatched types' },
  ],
  gen: (r, i) => {
    const pairs = i < 40 ? r.int(1, 4) : r.int(1, 60);
    let s = balanced(r, pairs);
    const mode = r.int(0, 3);
    if (mode === 1) {
      const a = s.split('');
      const j = r.int(0, a.length - 1);
      a[j] = r.pick(['(', ')', '[', ']', '{', '}']);
      s = a.join('');
    } else if (mode === 2) s = r.shuffle(s.split('')).join('');
    else if (mode === 3) s = r.bool() ? s.slice(1) : s + r.pick(['(', ')', ']', '}']);
    return [s || '()'];
  },
  stress: [
    { note: '10⁴ characters, 5000-deep nesting', make: () => ['('.repeat(2500) + '[{'.repeat(1250) + '}]'.repeat(1250) + ')'.repeat(2500)] },
    { note: '10⁴ characters, random valid string', make: (r) => [balanced(r, 5000)] },
  ],
  mutants: [
    {
      name: 'separate counter per bracket type (ignores nesting order)',
      kind: 'logic',
      fn: (s: string) => {
        const c: Record<string, number> = { '(': 0, '[': 0, '{': 0 };
        for (const ch of s) {
          if (ch in OPEN) {
            if (--c[OPEN[ch]] < 0) return false;
          } else c[ch]++;
        }
        return !c['('] && !c['['] && !c['{'];
      },
    },
    {
      name: 'forgets to check that the stack is empty at the end',
      kind: 'edge',
      fn: (s: string) => {
        const st: string[] = [];
        for (const c of s) {
          if (c in OPEN) {
            if (st.pop() !== OPEN[c]) return false;
          } else st.push(c);
        }
        return true;
      },
    },
    {
      name: 'ignores a closer when the stack is empty',
      kind: 'edge',
      fn: (s: string) => {
        const st: string[] = [];
        for (const c of s) {
          if (c in OPEN) {
            if (!st.length) continue;
            if (st.pop() !== OPEN[c]) return false;
          } else st.push(c);
        }
        return st.length === 0;
      },
    },
    {
      name: 'only checks that openers and closers are equal in number',
      kind: 'logic',
      fn: (s: string) => [...s].filter((c) => c in OPEN).length * 2 === s.length,
    },
  ],
};

// ---------------------------------------------------------------------------- min-stack

type Ops = [string[], unknown[][]];

function minStackRun([ops, args]: Ops, variant: 'ref' | 'single-min' | 'strict-min' | 'zero-init' | 'diff-trick' = 'ref') {
  const out: (number | null)[] = [null];
  const st: number[] = [];
  const mins: number[] = [];
  let min = variant === 'zero-init' ? 0 : Infinity;
  for (let k = 1; k < ops.length; k++) {
    const op = ops[k];
    if (variant === 'diff-trick') {
      if (op === 'push') {
        const v = (args[k] as number[])[0];
        if (!st.length) {
          st.push(0);
          min = v;
        } else {
          const d = (v - min) | 0;
          st.push(d);
          if (d < 0) min = v;
        }
        out.push(null);
      } else if (op === 'pop') {
        const d = st.pop()!;
        if (d < 0) min = (min - d) | 0;
        out.push(null);
      } else if (op === 'top') {
        const d = st[st.length - 1];
        out.push(d < 0 ? min : (min + d) | 0);
      } else out.push(min);
      continue;
    }
    if (op === 'push') {
      const v = (args[k] as number[])[0];
      st.push(v);
      if (variant === 'single-min') min = Math.min(min, v);
      else if (variant === 'strict-min') {
        if (!mins.length || v < mins[mins.length - 1]) mins.push(v);
      } else mins.push(Math.min(v, mins.length ? mins[mins.length - 1] : variant === 'zero-init' ? 0 : v));
      out.push(null);
    } else if (op === 'pop') {
      const v = st.pop()!;
      if (variant === 'single-min') {
        if (!st.length) min = Infinity;
      } else if (variant === 'strict-min') {
        if (v === mins[mins.length - 1]) mins.pop();
      } else mins.pop();
      out.push(null);
    } else if (op === 'top') out.push(st[st.length - 1]);
    else if (variant === 'single-min') out.push(min);
    else out.push(mins[mins.length - 1]);
  }
  return out;
}

function minStackOps(r: Rng, n: number, lo: number, hi: number): Ops {
  const calls: [string, ...unknown[]][] = [];
  let size = 0;
  for (let i = 0; i < n; i++) {
    const op = size === 0 || r.bool(0.4) ? 'push' : r.pick(['pop', 'top', 'getMin', 'getMin']);
    if (op === 'push') {
      calls.push(['push', r.bool(0.1) ? r.pick([I32_MIN, I32_MAX, 0]) : r.int(lo, hi)]);
      size++;
    } else {
      calls.push([op]);
      if (op === 'pop') size--;
    }
  }
  return designOps('MinStack', [], calls);
}

const minStack: JudgeSpec = {
  id: 'min-stack',
  sig: {
    kind: 'design',
    cls: 'MinStack',
    ctor: [],
    methods: [
      { name: 'push', params: [{ name: 'val', type: 'int' }], ret: 'void' },
      { name: 'pop', params: [], ret: 'void' },
      { name: 'top', params: [], ret: 'int' },
      { name: 'getMin', params: [], ret: 'int' },
    ],
  },
  fromInput: (x) => designOps('MinStack', [], x.ops),
  ref: (ops: string[], args: unknown[][]) => minStackRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'MinStack' || ops.length !== args.length || args[0].length !== 0) return 'starts with the constructor';
    if (ops.length - 1 > 3e4) return 'at most 3·10⁴ calls';
    let size = 0;
    for (let k = 1; k < ops.length; k++) {
      const a = args[k];
      if (ops[k] === 'push') {
        if (a.length !== 1 || !isI32(a[0])) return '-2³¹ ≤ val ≤ 2³¹ - 1';
        size++;
      } else if (ops[k] === 'pop' || ops[k] === 'top' || ops[k] === 'getMin') {
        if (a.length !== 0) return `${ops[k]} takes no arguments`;
        if (!size) return 'pop, top and getMin are only called on a non-empty stack';
        if (ops[k] === 'pop') size--;
      } else return `unknown operation ${ops[k]}`;
    }
    return null;
  },
  cases: [
    { args: designOps('MinStack', [], [['push', 5], ['getMin'], ['top']]), note: 'single element is both top and min' },
    { args: designOps('MinStack', [], [['push', 3], ['push', 1], ['pop'], ['getMin']]), note: 'min must be restored after popping it' },
    { args: designOps('MinStack', [], [['push', 2], ['push', 1], ['push', 1], ['pop'], ['getMin'], ['pop'], ['getMin']]), note: 'duplicate minimums' },
    { args: designOps('MinStack', [], [['push', 4], ['push', 7], ['getMin'], ['pop'], ['pop'], ['push', 9], ['getMin']]), note: 'stack emptied then refilled; all values positive' },
    { args: designOps('MinStack', [], [['push', I32_MAX], ['push', I32_MIN], ['getMin'], ['top'], ['pop'], ['getMin'], ['top']]), note: '32-bit extremes' },
  ],
  gen: (r, i) => (i < 50 ? minStackOps(r, r.int(1, 12), -5, 5) : minStackOps(r, r.int(10, 300), r.pick([-3, -1000, I32_MIN]), r.pick([3, 1000, I32_MAX]))),
  stress: [
    { note: '3·10⁴ random calls', make: (r) => minStackOps(r, 3e4, I32_MIN, I32_MAX) },
    {
      note: '1.5·10⁴ increasing pushes then 1.5·10⁴ getMin',
      make: () => designOps('MinStack', [], [...Array.from({ length: 15000 }, (_, j) => ['push', j] as [string, number]), ...Array.from({ length: 15000 }, () => ['getMin'] as [string])]),
    },
  ],
  mutants: [
    { name: 'a single min variable that is not restored on pop', kind: 'logic', fn: (ops: string[], args: unknown[][]) => minStackRun([ops, args], 'single-min') },
    { name: 'min stack pushes only strictly smaller values (duplicate-min bug)', kind: 'duplicate', fn: (ops: string[], args: unknown[][]) => minStackRun([ops, args], 'strict-min') },
    { name: 'minimum initialised to 0', kind: 'edge', fn: (ops: string[], args: unknown[][]) => minStackRun([ops, args], 'zero-init') },
    { name: 'stores val − min in a 32-bit int (overflows)', kind: 'overflow', fn: (ops: string[], args: unknown[][]) => minStackRun([ops, args], 'diff-trick') },
  ],
};

// ---------------------------------------------------------------------------- evaluate-reverse-polish-notation

const isOp = (t: string) => t === '+' || t === '-' || t === '*' || t === '/';
const apply = (op: string, a: number, b: number, div: (a: number, b: number) => number = (x, y) => Math.trunc(x / y)) =>
  (op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : div(a, b)) + 0;

const rpnRef = (tokens: string[]) => {
  const st: number[] = [];
  for (const t of tokens) {
    if (isOp(t)) {
      const b = st.pop()!;
      const a = st.pop()!;
      st.push(apply(t, a, b));
    } else st.push(Number(t));
  }
  return st[0];
};

/** Random valid postfix with `m` operands; every intermediate value stays small. */
function rpnGen(r: Rng, m: number, reduceP: number, lim = 1e6): string[] {
  const out: string[] = [];
  const st: number[] = [];
  let pushed = 0;
  while (pushed < m || st.length > 1) {
    if (pushed < m && (st.length < 2 || !r.bool(reduceP))) {
      const v = r.bool(0.15) ? r.pick([0, 1, -1, 200, -200]) : r.int(-200, 200);
      out.push(String(v));
      st.push(v);
      pushed++;
      continue;
    }
    const b = st.pop()!;
    const a = st.pop()!;
    const ok = ['+', '-', '*', '/'].filter((op) => (op !== '/' || b !== 0) && Math.abs(apply(op, a, b)) <= lim);
    const op = r.pick(ok.length ? ok : ['-']);
    out.push(op);
    st.push(apply(op, a, b));
  }
  return out;
}

const evalRPN: JudgeSpec = {
  id: 'evaluate-reverse-polish-notation',
  sig: { kind: 'fn', fn: 'evalRPN', params: [{ name: 'tokens', type: 'string[]' }], ret: 'int' },
  fromInput: (x) => [x.tokens],
  ref: rpnRef,
  validate: (tokens: string[]) => {
    if (tokens.length < 1 || tokens.length > 1e4) return '1 ≤ tokens.length ≤ 10⁴';
    const st: number[] = [];
    for (const t of tokens) {
      if (isOp(t)) {
        if (st.length < 2) return 'the expression is valid';
        const b = st.pop()!;
        const a = st.pop()!;
        if (t === '/' && b === 0) return 'no division by zero';
        const v = apply(t, a, b);
        if (!isI32(v)) return 'every intermediate value fits in 32 bits';
        st.push(v);
      } else {
        const v = Number(t);
        if (!/^-?\d+$/.test(t) || String(v) !== t || v < -200 || v > 200) return 'integers in [-200, 200]';
        st.push(v);
      }
    }
    return st.length === 1 ? null : 'the expression is valid';
  },
  cases: [
    { args: [['42']], note: 'a single number' },
    { args: [['-7', '2', '/']], note: 'negative division truncates toward zero' },
    { args: [['7', '-2', '/']], note: 'negative divisor truncates toward zero' },
    { args: [['3', '10', '-']], note: 'operand order: a − b with a pushed first' },
    { args: [['2', '9', '/']], note: 'operand order for division' },
    { args: [['-11', '-3', '*']], note: 'negative numbers are operands, not operators' },
    { args: [['1', '2', '+', '3', '4', '+', '*']], note: 'two sub-expressions combined' },
    { args: [['200', '200', '*', '200', '*', '200', '*']], note: 'large product within 32 bits' },
  ],
  gen: (r, i) => [rpnGen(r, i < 40 ? r.int(1, 5) : r.int(2, 200), r.pick([0.3, 0.5, 0.8]))],
  stress: [
    { note: '5000 operands, random interleaving', make: (r) => [rpnGen(r, 5000, 0.5)] },
    { note: '5000 operands pushed before any operator (deep stack)', make: (r) => [rpnGen(r, 5000, 0)] },
  ],
  mutants: [
    {
      name: 'pops operands in the wrong order (b − a, b / a)',
      kind: 'logic',
      fn: (tokens: string[]) => {
        const st: number[] = [];
        for (const t of tokens) {
          if (isOp(t)) {
            const b = st.pop()!;
            const a = st.pop()!;
            st.push(a === 0 && t === '/' ? 0 : apply(t, b, a));
          } else st.push(Number(t));
        }
        return st[0];
      },
    },
    {
      name: 'floor division instead of truncation',
      kind: 'edge',
      fn: (tokens: string[]) => {
        const st: number[] = [];
        for (const t of tokens) {
          if (isOp(t)) {
            const b = st.pop()!;
            const a = st.pop()!;
            st.push(apply(t, a, b, (x, y) => Math.floor(x / y)));
          } else st.push(Number(t));
        }
        return st[0];
      },
    },
    {
      name: 'treats any token starting with an operator symbol as an operator',
      kind: 'edge',
      fn: (tokens: string[]) => {
        const st: number[] = [];
        for (const t of tokens) {
          if ('+-*/'.includes(t[0])) {
            const b = st.pop() ?? 0;
            const a = st.pop() ?? 0;
            st.push(t[0] === '/' && b === 0 ? 0 : apply(t[0], a, b));
          } else st.push(Number(t));
        }
        return st[0];
      },
    },
    {
      name: 'uses a queue: operators take the two oldest values',
      kind: 'logic',
      fn: (tokens: string[]) => {
        const q: number[] = [];
        for (const t of tokens) {
          if (isOp(t)) {
            const a = q.shift() ?? 0;
            const b = q.shift() ?? 0;
            q.push(t === '/' && b === 0 ? 0 : apply(t, a, b));
          } else q.push(Number(t));
        }
        return q[0];
      },
    },
  ],
};

// ---------------------------------------------------------------------------- generate-parentheses

const genParensRef = (n: number) => {
  const res: string[] = [];
  const go = (s: string, o: number, c: number) => {
    if (s.length === 2 * n) return void res.push(s);
    if (o < n) go(s + '(', o + 1, c);
    if (c < o) go(s + ')', o, c + 1);
  };
  go('', 0, 0);
  return res;
};

const genParensBy = (n: number, canClose: (o: number, c: number) => boolean) => {
  const res: string[] = [];
  const go = (s: string, o: number, c: number) => {
    if (s.length === 2 * n) return void res.push(s);
    if (o < n) go(s + '(', o + 1, c);
    if (c < n && canClose(o, c)) go(s + ')', o, c + 1);
  };
  go('', 0, 0);
  return res;
};

const wrapAppend = (n: number, dedupe: boolean) => {
  let cur = [''];
  for (let k = 1; k <= n; k++) {
    const next = cur.flatMap((s) => ['(' + s + ')', '()' + s, s + '()']);
    cur = dedupe ? [...new Set(next)] : next;
  }
  return cur;
};

const generateParens: JudgeSpec = {
  id: 'generate-parentheses',
  exhaustive: true, // n is 1..8: every value is a hand case or the stress test
  sig: { kind: 'fn', fn: 'generateParenthesis', params: [{ name: 'n', type: 'int' }], ret: 'string[]' },
  fromInput: (x) => [x.n],
  ref: genParensRef,
  check: anyOrder,
  validate: (n: number) => (Number.isInteger(n) && n >= 1 && n <= 8 ? null : '1 ≤ n ≤ 8'),
  cases: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ args: [n], note: `n = ${n}` })),
  gen: (r) => [r.int(1, 7)],
  stress: [{ note: 'n = 8 (1430 strings)', make: () => [8] }],
  mutants: [
    { name: 'closes whenever closers < n (ignores the open count)', kind: 'logic', fn: (n: number) => genParensBy(n, () => true) },
    { name: 'allows a closer when closers ≤ openers', kind: 'off-by-one', fn: (n: number) => genParensBy(n, (o, c) => c <= o) },
    { name: 'builds by wrapping / appending "()" (misses "(())(())")', kind: 'logic', fn: (n: number) => wrapAppend(n, true) },
    { name: 'wrap / append "()" without removing duplicates', kind: 'duplicate', fn: (n: number) => wrapAppend(n, false) },
  ],
};

// ---------------------------------------------------------------------------- daily-temperatures

const dailyRef = (t: number[], warmer = (a: number, b: number) => a > b) => {
  const res = new Array(t.length).fill(0);
  const st: number[] = [];
  for (let i = 0; i < t.length; i++) {
    while (st.length && warmer(t[i], t[st[st.length - 1]])) {
      const j = st.pop()!;
      res[j] = i - j;
    }
    st.push(i);
  }
  return res;
};

const dailyTemperatures: JudgeSpec = {
  id: 'daily-temperatures',
  sig: { kind: 'fn', fn: 'dailyTemperatures', params: [{ name: 'temperatures', type: 'int[]' }], ret: 'int[]' },
  fromInput: (x) => [x.temperatures],
  ref: (t: number[]) => dailyRef(t),
  validate: (t: number[]) => {
    if (t.length < 1 || t.length > 1e5) return '1 ≤ temperatures.length ≤ 10⁵';
    return intsIn(t, 30, 100) ? null : '30 ≤ temperatures[i] ≤ 100';
  },
  cases: [
    { args: [[50]], note: 'single day' },
    { args: [[70, 70, 71]], note: 'an equal temperature is not warmer' },
    { args: [[60, 50, 55, 70]], note: 'warmer day is several days ahead' },
    { args: [[100, 30, 100]], note: 'hottest days never get a warmer one' },
    { args: [[30, 31]], note: 'next day warmer' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    const lo = r.pick([30, 60, 98]);
    return [r.ints(n, lo, Math.min(100, lo + r.pick([2, 10, 70])))];
  },
  stress: [
    { note: 'n = 10⁵ equal days, then one warmer day', make: () => [[...new Array(1e5 - 1).fill(50), 51]] },
    { note: 'n = 10⁵ random temperatures', make: (r) => [r.ints(1e5, 30, 100)] },
  ],
  mutants: [
    { name: 'an equal temperature counts as warmer', kind: 'boundary', fn: (t: number[]) => dailyRef(t, (a, b) => a >= b) },
    { name: 'only looks at the next day', kind: 'greedy', fn: (t: number[]) => t.map((v, i) => (i + 1 < t.length && t[i + 1] > v ? 1 : 0)) },
    {
      name: 'stores the warmer day’s index instead of the distance',
      kind: 'logic',
      fn: (t: number[]) => {
        const res = new Array(t.length).fill(0);
        const st: number[] = [];
        for (let i = 0; i < t.length; i++) {
          while (st.length && t[i] > t[st[st.length - 1]]) res[st.pop()!] = i;
          st.push(i);
        }
        return res;
      },
    },
    {
      name: 'scans forward from every day (O(n²))',
      kind: 'slow',
      fn: (t: number[]) =>
        t.map((v, i) => {
          for (let j = i + 1; j < t.length; j++) if (t[j] > v) return j - i;
          return 0;
        }),
    },
  ],
};

// ---------------------------------------------------------------------------- car-fleet

type CarMode = 'ref' | 'strict' | 'unsorted' | 'ascending' | 'prev' | 'floor';

function fleets(target: number, pos: number[], speed: number[], mode: CarMode = 'ref') {
  let idx = pos.map((_, i) => i);
  if (mode !== 'unsorted') idx.sort((a, b) => (mode === 'ascending' ? pos[a] - pos[b] : pos[b] - pos[a]));
  let count = 0;
  let ln = -1;
  let ld = 1;
  for (const i of idx) {
    let n = target - pos[i];
    let d = speed[i];
    if (mode === 'floor') {
      n = Math.floor(n / d);
      d = 1;
    }
    const cmp = n * ld - ln * d;
    const newFleet = mode === 'strict' ? cmp >= 0 : cmp > 0;
    if (newFleet || count === 0) {
      count++;
      ln = n;
      ld = d;
    } else if (mode === 'prev') {
      ln = n;
      ld = d;
    }
  }
  return count;
}

const carFleet: JudgeSpec = {
  id: 'car-fleet',
  sig: {
    kind: 'fn',
    fn: 'carFleet',
    params: [
      { name: 'target', type: 'int' },
      { name: 'position', type: 'int[]' },
      { name: 'speed', type: 'int[]' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.target, x.position, x.speed],
  ref: (target: number, pos: number[], speed: number[]) => fleets(target, pos, speed),
  validate: (target: number, pos: number[], speed: number[]) => {
    if (!Number.isInteger(target) || target < 1 || target > 1e6) return '0 < target ≤ 10⁶';
    if (pos.length < 1 || pos.length > 1e5 || pos.length !== speed.length) return 'n == position.length == speed.length, 1 ≤ n ≤ 10⁵';
    if (!intsIn(pos, 0, target - 1)) return '0 ≤ position[i] < target';
    if (!intsIn(speed, 1, 1e6)) return '0 < speed[i] ≤ 10⁶';
    return new Set(pos).size === pos.length ? null : 'positions are unique';
  },
  cases: [
    { args: [10, [3], [3]], note: 'one car' },
    { args: [10, [0, 5], [2, 1]], note: 'catches up exactly at the target (same arrival time)' },
    { args: [10, [8, 5], [1, 4]], note: 'unsorted input: behind car catches up' },
    { args: [10, [8, 6, 4], [1, 4, 4]], note: 'a car slower than the car ahead of it but faster than the fleet leader' },
    { args: [100, [0, 50], [1, 100]], note: 'arrival times differ by less than 1 (4 vs 100 → 0.5 vs 100)' },
    { args: [10, [8, 5], [1, 2]], note: 'fractional times that truncate to the same integer (2 vs 2.5)' },
    { args: [1e6, [0, 999999], [1e6, 1]], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const target = i < 40 ? r.int(1, 12) : r.pick([r.int(5, 100), r.int(1, 1e6)]);
    const n = Math.min(target, i < 40 ? r.size(1, 6) : r.int(1, 200));
    const maxS = r.pick([3, 10, 1e6]);
    return [target, r.distinct(n, 0, target - 1), r.ints(n, 1, maxS)];
  },
  stress: [
    { note: 'n = 10⁵ random cars', make: (r) => [1e6, r.distinct(1e5, 0, 1e6 - 1), r.ints(1e5, 1, 1e6)] },
    { note: 'n = 10⁵, every car at speed 1 (no merges)', make: (r) => [1e6, r.distinct(1e5, 0, 1e6 - 1), new Array(1e5).fill(1)] },
  ],
  mutants: [
    { name: 'equal arrival times form separate fleets (< instead of ≤)', kind: 'boundary', fn: (t: number, p: number[], s: number[]) => fleets(t, p, s, 'strict') },
    { name: 'does not sort by position', kind: 'logic', fn: (t: number, p: number[], s: number[]) => fleets(t, p, s, 'unsorted') },
    { name: 'sorts positions ascending', kind: 'logic', fn: (t: number, p: number[], s: number[]) => fleets(t, p, s, 'ascending') },
    { name: 'compares with the car directly ahead instead of the fleet leader', kind: 'logic', fn: (t: number, p: number[], s: number[]) => fleets(t, p, s, 'prev') },
    { name: 'integer division for arrival times', kind: 'edge', fn: (t: number, p: number[], s: number[]) => fleets(t, p, s, 'floor') },
  ],
};

// ---------------------------------------------------------------------------- largest-rectangle-in-histogram

const histRef = (h: number[], opts: { flush?: boolean; extend?: boolean } = {}) => {
  const { flush = true, extend = true } = opts;
  let best = 0;
  const st: [number, number][] = [];
  for (let i = 0; i < h.length; i++) {
    let start = i;
    while (st.length && st[st.length - 1][1] > h[i]) {
      const [j, hh] = st.pop()!;
      best = Math.max(best, hh * (i - j));
      start = j;
    }
    st.push([extend ? start : i, h[i]]);
  }
  if (flush) for (const [j, hh] of st) best = Math.max(best, hh * (h.length - j));
  return best;
};

const largestRectangle: JudgeSpec = {
  id: 'largest-rectangle-in-histogram',
  sig: { kind: 'fn', fn: 'largestRectangleArea', params: [{ name: 'heights', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.heights],
  ref: (h: number[]) => histRef(h),
  validate: (h: number[]) => {
    if (h.length < 1 || h.length > 1e5) return '1 ≤ heights.length ≤ 10⁵';
    return intsIn(h, 0, 1e4) ? null : '0 ≤ heights[i] ≤ 10⁴';
  },
  cases: [
    { args: [[0]], note: 'single zero bar' },
    { args: [[7]], note: 'single bar' },
    { args: [[1, 2, 3, 4, 5]], note: 'increasing: nothing is popped until the end' },
    { args: [[5, 4, 3, 2, 1]], note: 'decreasing: widest rectangle reaches left' },
    { args: [[2, 0, 2]], note: 'zero splits the histogram' },
    { args: [[3, 1, 3, 2, 2]], note: 'short bar spans the full width' },
    { args: [[4, 2, 0, 3, 2, 5]], note: 'popped bar extends the start of a shorter bar' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 300);
    return [r.ints(n, 0, r.pick([3, 10, 1e4]))];
  },
  stress: [
    { note: 'n = 10⁵ equal bars of height 10⁴', make: () => [new Array(1e5).fill(1e4)] },
    { note: 'n = 10⁵ random bars', make: (r) => [r.ints(1e5, 0, 1e4)] },
  ],
  mutants: [
    { name: 'ignores bars left on the stack at the end', kind: 'edge', fn: (h: number[]) => histRef(h, { flush: false }) },
    { name: 'pushes a bar at its own index (start not extended left)', kind: 'logic', fn: (h: number[]) => histRef(h, { extend: false }) },
    {
      name: 'only extends each bar to the right',
      kind: 'logic',
      fn: (h: number[]) => {
        let best = 0;
        for (let i = 0; i < h.length; i++) {
          let j = i;
          while (j < h.length && h[j] >= h[i]) j++;
          best = Math.max(best, h[i] * (j - i));
        }
        return best;
      },
    },
    {
      name: 'expands both ways from every bar (O(n²))',
      kind: 'slow',
      fn: (h: number[]) => {
        let best = 0;
        for (let i = 0; i < h.length; i++) {
          let l = i;
          let r = i;
          while (l > 0 && h[l - 1] >= h[i]) l--;
          while (r + 1 < h.length && h[r + 1] >= h[i]) r++;
          best = Math.max(best, h[i] * (r - l + 1));
        }
        return best;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [validParentheses, minStack, evalRPN, generateParens, dailyTemperatures, carFleet, largestRectangle];
