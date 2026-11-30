// In-site judge: per-problem test specs, driven by our own tests (never LeetCode's).
//
// A spec describes the LeetCode-style signature, a plain JS reference (operating on JSON values),
// a constraint validator, hand-written bug-targeting cases, a seeded random generator, max-size
// stress inputs, an answer checker and 3–5 typical WRONG solutions ("mutants").
// `node src/modules/dsa/judge/runner.ts` proves the suite rejects every mutant and that the
// Python / Java / C++ reference solutions pass; only then is a problem "Judge ready".

import type { Rng } from './rng.ts';

/**
 * Value types (JSON form in parentheses):
 * - scalars: int, long, double, bool, string, char (1-char string), uint32 (0..2³²-1)
 * - arrays:  int[] / List<int>, int[][] / List<List<int>>, char[][], string[] / List<string>,
 *            List<List<string>>, char[], double[]
 *   (`T[]` and `List<T>` share a JSON form; they only differ in the Java signature.)
 * - ListNode (array of values), TreeNode (LeetCode level order with nulls), ListNode[] (array of arrays)
 * - CycleList (param only): [values, pos] — tail links to index pos (-1 = no cycle)
 * - RandomList: [[val, randomIndex|null], …]; output must be a deep copy
 * - Graph: adjacency list of nodes 1..n ([] = null node); output must be a deep copy
 * - TreeRef (param only): a value; resolves to the node with that value in the first TreeNode param
 * - TreeVal (return only): returned node → its value (or null)
 * - void (return only)
 */
export type JType =
  | 'int'
  | 'long'
  | 'double'
  | 'bool'
  | 'string'
  | 'char'
  | 'uint32'
  | 'int[]'
  | 'List<int>'
  | 'double[]'
  | 'char[]'
  | 'int[][]'
  | 'List<List<int>>'
  | 'char[][]'
  | 'string[]'
  | 'List<string>'
  | 'List<List<string>>'
  | 'ListNode'
  | 'TreeNode'
  | 'ListNode[]'
  | 'CycleList'
  | 'RandomList'
  | 'Graph'
  | 'TreeRef'
  | 'TreeVal'
  | 'void';

export interface Param {
  name: string;
  type: JType;
}

/** `class Solution { ret fn(params) }` (cls defaults to Solution). */
export interface FnSig {
  kind: 'fn';
  cls?: string;
  fn: string;
  params: Param[];
  ret: JType;
  /** With ret 'void': index of the param that is modified in place and is the output. */
  inplace?: number;
}

export interface Method {
  name: string;
  params: Param[];
  ret: JType;
}

/** Design problems. Test args = [ops, opArgs] in LeetCode form: ops[0] is the class name. */
export interface DesignSig {
  kind: 'design';
  cls: string;
  ctor: Param[];
  methods: Method[];
}

/** Codec problems: output = decode(encode(x)); encode must return a string. */
export interface RoundTripSig {
  kind: 'roundtrip';
  cls: string;
  encode: { name: string; param: Param };
  decode: { name: string; param: Param };
}

export type Sig = FnSig | DesignSig | RoundTripSig;

export type Args = unknown[];

/** Return null when `actual` is acceptable, otherwise a short reason. */
export type Checker = (args: Args, expected: unknown, actual: unknown) => string | null;

export interface HandCase {
  args: Args;
  /** Which bug this case targets, e.g. "pair uses equal values at two positions". */
  note: string;
}

export interface StressCase {
  note: string;
  make: (r: Rng) => Args;
}

export interface Mutant {
  /** Short label, e.g. "off-by-one: loop stops at n-2". */
  name: string;
  /** Category of the bug. */
  kind: 'off-by-one' | 'duplicate' | 'boundary' | 'greedy' | 'slow' | 'logic' | 'overflow' | 'edge';
  /** Same calling convention as `ref` (JSON values in, JSON value out). */
  fn: (...args: any[]) => unknown;
}

export interface JudgeSpec {
  id: string;
  sig: Sig;
  /** Convert the problem's named input object (Problem.input / details example args) into judge args. */
  fromInput: (input: any) => Args;
  /** Plain, fast, correct JS reference on JSON values (no tracing). Must not mutate its args. */
  ref: (...args: any[]) => unknown;
  /** Return null if args satisfy the problem's stated constraints, else the violated constraint. */
  validate: (...args: any[]) => string | null;
  /** Defaults to deep equality (numbers within 1e-5). */
  check?: Checker;
  /** Hand-written small cases targeting common bugs, all within constraints. */
  cases: HandCase[];
  /** Small random case #i (seeded). Called RANDOM_TESTS times; mix sizes/shapes by i. */
  gen: (r: Rng, i: number) => Args;
  /** Max-constraint-size inputs (timed against the reference). Keep recursion depth ≤ ~2000. */
  stress: StressCase[];
  /** 3–5 typical wrong solutions; the suite must reject every one. */
  mutants: Mutant[];
  /** Where our contract intentionally differs from LeetCode (shown in the results panel). */
  note?: string;
  /**
   * Runnable reference solutions when the shipped display code (Problem.code / LangPack) can't run as-is
   * under the LeetCode signature (e.g. a helper class it assumes). Full user-style programs.
   */
  solutions?: Partial<Record<'python' | 'java' | 'cpp', string>>;
  /** Every valid input is already covered by examples/hand cases (tiny input domain), so the random-test minimum is waived. */
  exhaustive?: boolean;
  /** Format a judge output the way the statement's examples display it (only for the example cross-check). */
  exampleOutput?: (expected: unknown, args: Args) => unknown;
}

export type TestKind = 'example' | 'edge' | 'random' | 'stress';

export interface JudgeTest {
  kind: TestKind;
  note: string;
  args: Args;
  expected: unknown;
}

/** One driver output line. */
export interface RunLine {
  /** serialized output */
  o?: unknown;
  /** error message */
  e?: string;
  /** user time, ms */
  t?: number;
  /** reference time on the same runtime, ms (stress tests only) */
  r?: number;
  /** what the user's code printed */
  so?: string;
  /** the reference crashed (should never happen) */
  re?: string;
}

export type Verdict = 'pass' | 'wrong' | 'error' | 'tle';

export interface TestResult {
  test: JudgeTest;
  verdict: Verdict;
  actual?: unknown;
  message?: string;
  ms?: number;
  refMs?: number;
}
