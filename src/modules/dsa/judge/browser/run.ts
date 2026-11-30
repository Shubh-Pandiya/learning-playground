// Browser orchestration of one submission: build our test suite, run it in the chosen language
// (Python in a Pyodide worker, Java / C++ on Judge0 CE) and grade every test.

import type { Problem } from '../../engine/types.ts';
import type { JudgeSpec, TestResult, JudgeTest } from '../types.ts';
import { buildSuite, encodeStdin } from '../suite.ts';
import { gradeOne, pickChecker, smallestFailing, TLE, tleLimit } from '../check.ts';
import { ProtocolReader } from '../protocol.ts';
import { refSource, type JudgeLang } from '../source.ts';
import { pythonProgram } from '../drivers/python.ts';
import { javaProgram } from '../drivers/java.ts';
import { cppProgram } from '../drivers/cpp.ts';
import { runPython } from './python.ts';
import { runOnJudge0, Judge0Error, JUDGE0_LABEL } from './judge0.ts';

export type Outcome = 'accepted' | 'wrong' | 'error' | 'tle' | 'compile' | 'unavailable' | 'stopped';

export interface Report {
  lang: JudgeLang;
  outcome: Outcome;
  /** Graded tests in suite order (the run stops being graded after the first test without output). */
  results: TestResult[];
  total: number;
  passed: number;
  /** Index into `results` of the failing test with the smallest input. */
  focus: number;
  /** Compile / load error, or service problem, with user-facing text. */
  message?: string;
  runtime: string;
  wallMs: number;
}

export interface Progress {
  phase: 'suite' | 'loading' | 'running' | 'grading';
  text: string;
  done?: number;
  total?: number;
}

/** Map `Main.java:123` / `main.cpp:123:4` lines to the user's own numbering. */
function mapLines(text: string, file: RegExp, from: number, to: number): string {
  return text.replace(file, (_m, line: string) => {
    const n = Number(line);
    return n >= from && n <= to ? `line ${n - from + 1}` : 'judge harness (check the class/method signature against the starter)';
  });
}

export async function judge(opts: {
  problem: Problem;
  spec: JudgeSpec;
  lang: JudgeLang;
  code: string;
  signal?: AbortSignal;
  onProgress?: (p: Progress) => void;
}): Promise<Report> {
  const { problem, spec, lang, code, signal } = opts;
  const t0 = performance.now();
  const progress = opts.onProgress ?? (() => {});
  progress({ phase: 'suite', text: 'Building tests…' });
  await new Promise((r) => setTimeout(r, 0));
  const suite = buildSuite(spec, problem);
  const tests = suite.tests;
  const stdin = encodeStdin(tests);
  const check = pickChecker(spec.check);
  const ref = refSource(lang, spec, problem);
  const runtime = lang === 'python' ? 'Python 3 (Pyodide, in your browser)' : `${JUDGE0_LABEL[lang]} on Judge0 CE`;
  const base = { lang, total: tests.length, runtime };
  const done = (r: Omit<Report, 'lang' | 'total' | 'runtime' | 'wallMs' | 'passed' | 'focus'>): Report => {
    const passed = r.results.filter((x) => x.verdict === 'pass').length;
    return { ...base, ...r, passed, focus: smallestFailing(r.results), wallMs: performance.now() - t0 };
  };

  let stdout = '';
  let crash: string | undefined; // why output stopped early
  let crashKind: 'tle' | 'error' = 'error';
  if (lang === 'python') {
    progress({ phase: 'loading', text: 'Starting Python…' });
    const reader = new ProtocolReader();
    const IDLE = 10_000;
    let r;
    try {
      r = await runPython(
        pythonProgram(spec.sig, code, ref, stdin),
        (text) => {
          reader.feed(text);
          const p = reader.parsed;
          progress({ phase: 'running', text: 'Running tests…', done: p.lines.length, total: tests.length });
          // A stress test whose reference already finished gets its own (generous) allowance.
          return p.pendingRefMs !== undefined ? Math.min(60_000, Math.max(IDLE, tleLimit(p.pendingRefMs, TLE.python) + 2000)) : IDLE;
        },
        signal,
      );
    } catch (e) {
      return done({ outcome: 'unavailable', results: [], message: e instanceof Error ? e.message : String(e) });
    }
    if (r.killed === 'stopped') return done({ outcome: 'stopped', results: [], message: 'Stopped.' });
    stdout = r.stdout;
    const parsed = reader.end();
    if (parsed.fatal) return done({ outcome: 'compile', results: [], message: parsed.fatal });
    if (r.killed) {
      crash = `Time Limit: ${r.killed} (infinite loop, or far slower than the expected complexity)`;
      crashKind = 'tle';
    } else if (r.error) crash = `Runtime error: ${r.error.split('\n').filter(Boolean).slice(-3).join('\n')}`;
  } else {
    progress({ phase: 'loading', text: `Compiling and running on Judge0 CE (${JUDGE0_LABEL[lang]})…` });
    const prog = lang === 'java' ? javaProgram(spec.sig, code, ref) : cppProgram(spec.sig, code, ref);
    let res;
    try {
      res = await runOnJudge0(lang, prog.source, stdin, signal);
    } catch (e) {
      if (e instanceof Judge0Error && e.kind === 'aborted') return done({ outcome: 'stopped', results: [], message: 'Stopped.' });
      return done({ outcome: 'unavailable', results: [], message: e instanceof Error ? e.message : String(e) });
    }
    if (res.status === 6) {
      const file = lang === 'java' ? /Main\.java:(\d+)/g : /main\.cpp:(\d+)(?::\d+)?/g;
      return done({ outcome: 'compile', results: [], message: mapLines(res.compile, file, prog.userFrom, prog.userTo).slice(0, 4000) });
    }
    if (res.status === 13 || res.status === 14)
      return done({ outcome: 'unavailable', results: [], message: `The remote compiler reported "${res.description}". Try again later or submit on LeetCode.` });
    stdout = res.stdout;
    if (res.status === 5) {
      crash = 'Time Limit: the whole run exceeded the 15 s CPU budget (infinite loop, or far slower than the expected complexity)';
      crashKind = 'tle';
    } else if (res.status !== 3) {
      const hint = /SIGSEGV|11/.test(res.description) ? ' (often a stack overflow from very deep recursion, or out-of-bounds access)' : '';
      crash = `Runtime error: ${res.description}${hint}${res.stderr ? `\n${res.stderr.split('\n').slice(-6).join('\n')}` : ''}`;
    }
  }

  progress({ phase: 'grading', text: 'Grading…' });
  const reader = new ProtocolReader();
  reader.feed(stdout);
  const parsed = reader.end();
  if (parsed.fatal) return done({ outcome: 'compile', results: [], message: parsed.fatal });
  const results: TestResult[] = [];
  for (const [i, t] of tests.entries()) {
    const line = parsed.lines[i];
    if (!line) {
      results.push(missing(t, crash ?? 'The program ended without printing a result for this test.', crash ? crashKind : 'error'));
      break;
    }
    results.push(gradeOne(t, line, check, TLE[lang]));
  }
  const firstBad = results.find((r) => r.verdict !== 'pass');
  const outcome: Outcome = !firstBad && results.length === tests.length ? 'accepted' : firstBad?.verdict === 'tle' ? 'tle' : firstBad?.verdict === 'error' ? 'error' : 'wrong';
  return done({ outcome, results });
}

function missing(test: JudgeTest, message: string, verdict: 'tle' | 'error'): TestResult {
  return { test, verdict, message };
}
