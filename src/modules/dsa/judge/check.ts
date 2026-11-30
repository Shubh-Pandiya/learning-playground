// Answer checkers + grading of driver output lines against the expected answers.

import type { Checker, JudgeTest, RunLine, TestResult } from './types.ts';

const EPS = 1e-5;

export function numEq(a: number, b: number): boolean {
  if (Number.isInteger(a) && Number.isInteger(b)) return a === b;
  return Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b));
}

/** Deep equality on JSON values; non-integer numbers compare within 1e-5 (relative). */
export function deepEq(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return numEq(a, b);
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEq(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort();
    const kb = Object.keys(b).sort();
    return deepEq(ka, kb) && ka.every((k) => deepEq((a as any)[k], (b as any)[k]));
  }
  return false;
}

const key = (x: unknown) => JSON.stringify(x);
const sortByKey = (xs: unknown[]) => [...xs].sort((p, q) => (key(p) < key(q) ? -1 : key(p) > key(q) ? 1 : 0));

export const exact: Checker = (_a, exp, act) => (deepEq(exp, act) ? null : 'wrong answer');

/** Top-level order does not matter. */
export const anyOrder: Checker = (_a, exp, act) => {
  if (!Array.isArray(act)) return 'expected a list';
  if (!Array.isArray(exp)) return 'wrong answer';
  return deepEq(sortByKey(exp), sortByKey(act)) ? null : 'wrong answer (any order of the result is accepted)';
};

/** Neither the outer order nor the order inside each inner list matters. */
export const anyOrderDeep: Checker = (_a, exp, act) => {
  if (!Array.isArray(act) || act.some((x) => !Array.isArray(x))) return 'expected a list of lists';
  const norm = (xs: unknown[]) => sortByKey(xs.map((x) => sortByKey(x as unknown[])));
  return deepEq(norm(exp as unknown[]), norm(act)) ? null : 'wrong answer (any order of the result is accepted)';
};

/** Inner lists keep their order; the outer order does not matter. */
export const anyOuterOrder: Checker = anyOrder;

export function pickChecker(c?: Checker): Checker {
  return c ?? exact;
}

// ---------------------------------------------------------------------------- grading

export interface GradeOptions {
  /** A user time above max(factor × reference, floorMs) on a stress test is "Time Limit". */
  tleFactor: number;
  tleFloorMs: number;
}

export const TLE: Record<'js' | 'python' | 'java' | 'cpp', GradeOptions> = {
  js: { tleFactor: 20, tleFloorMs: 300 },
  python: { tleFactor: 20, tleFloorMs: 2000 },
  java: { tleFactor: 20, tleFloorMs: 1000 },
  cpp: { tleFactor: 20, tleFloorMs: 500 },
};

export function tleLimit(refMs: number, o: GradeOptions): number {
  return Math.max(o.tleFactor * refMs, o.tleFloorMs);
}

/**
 * Grade one test. `line` undefined = the program never produced output for this test
 * (crash / killed): `missing` says why.
 */
export function gradeOne(test: JudgeTest, line: RunLine | undefined, check: Checker, o: GradeOptions, missing = 'no output'): TestResult {
  if (!line) return { test, verdict: missing.startsWith('Time') ? 'tle' : 'error', message: missing };
  const base = { test, ms: line.t, refMs: line.r };
  if (line.e !== undefined) return { ...base, verdict: 'error', message: line.e };
  let msg: string | null;
  try {
    msg = check(test.args, test.expected, line.o);
  } catch (e) {
    msg = `checker error: ${e instanceof Error ? e.message : String(e)}`;
  }
  if (msg) return { ...base, verdict: 'wrong', actual: line.o, message: msg };
  if (test.kind === 'stress' && line.r !== undefined && line.t !== undefined && line.t > tleLimit(line.r, o))
    return {
      ...base,
      verdict: 'tle',
      actual: line.o,
      message: `took ${fmtMs(line.t)} vs reference ${fmtMs(line.r)} on the same machine (limit ${fmtMs(tleLimit(line.r, o))})`,
    };
  return { ...base, verdict: 'pass', actual: line.o };
}

export function fmtMs(ms: number): string {
  return ms < 10 ? `${ms.toFixed(2)} ms` : ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

/** Index of the failing test with the smallest input (by JSON length). */
export function smallestFailing(results: TestResult[]): number {
  let best = -1;
  let size = Infinity;
  results.forEach((r, i) => {
    if (r.verdict === 'pass') return;
    const n = JSON.stringify(r.test.args).length;
    if (n < size) {
      size = n;
      best = i;
    }
  });
  return best;
}
