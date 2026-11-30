// Builds the judge test suite for a problem: statement examples, hand-written edge cases,
// seeded random cases and max-size stress cases, each with the reference answer.

import { Rng, clone } from './rng.ts';
import type { Args, JudgeSpec, JudgeTest } from './types.ts';
import type { Problem } from '../engine/types.ts';

export const RANDOM_TESTS = 100;

export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface SuiteIssue {
  kind: TestKindLabel;
  note: string;
  error: string;
}
type TestKindLabel = JudgeTest['kind'];

export interface Suite {
  tests: JudgeTest[];
  /** Inputs that violated the spec's constraint validator (examples/cases/gen/stress) or crashed the reference. */
  issues: SuiteIssue[];
}

export function buildSuite(spec: JudgeSpec, problem?: Pick<Problem, 'details' | 'input' | 'presets'>): Suite {
  const tests: JudgeTest[] = [];
  const issues: SuiteIssue[] = [];
  const seen = new Set<string>();
  const add = (kind: JudgeTest['kind'], note: string, args: Args, strict = true) => {
    const k = JSON.stringify(args);
    if (seen.has(k)) return;
    let err: string | null;
    try {
      err = spec.validate(...clone(args));
    } catch (e) {
      err = `validator threw: ${String(e)}`;
    }
    if (err) {
      if (strict) issues.push({ kind, note, error: err });
      return;
    }
    let expected: unknown;
    try {
      expected = spec.ref(...clone(args));
    } catch (e) {
      issues.push({ kind, note, error: `reference threw: ${e instanceof Error ? e.message : String(e)}` });
      return;
    }
    seen.add(k);
    tests.push({ kind, note, args, expected: expected === undefined ? null : clone(expected) });
  };

  for (const [i, ex] of (problem?.details?.examples ?? []).entries()) {
    if (ex.args === undefined) continue;
    add('example', `Example ${i + 1}`, spec.fromInput(clone(ex.args)));
  }
  if (problem?.input !== undefined) add('example', 'Playground default input', spec.fromInput(clone(problem.input)), false);
  for (const p of problem?.presets ?? []) add('edge', `Playground preset: ${p.label}`, spec.fromInput(clone(p.input)), false);
  for (const c of spec.cases) add('edge', c.note, c.args);
  const r = new Rng(seedOf(spec.id));
  for (let i = 0; i < RANDOM_TESTS; i++) {
    let args: Args;
    try {
      args = spec.gen(r, i);
    } catch (e) {
      issues.push({ kind: 'random', note: `random #${i + 1}`, error: `generator threw: ${String(e)}` });
      continue;
    }
    add('random', `Random #${i + 1}`, args);
  }
  const rs = new Rng(seedOf(spec.id) ^ 0x9e3779b9);
  for (const s of spec.stress) add('stress', s.note, s.make(rs));
  return { tests, issues };
}

/** Driver stdin: one JSON line per test: [timeAgainstReference ? 1 : 0, ...args]. */
export function encodeStdin(tests: JudgeTest[]): string {
  return tests.map((t) => JSON.stringify([t.kind === 'stress' ? 1 : 0, ...t.args])).join('\n') + '\n';
}
