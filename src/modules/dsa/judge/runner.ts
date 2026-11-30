// Judge readiness runner (Node CLI). For every spec in judge/specs/*.ts:
//  1. builds the suite (examples, hand cases, 100 seeded random, stress) and checks the inputs obey
//     the stated constraints and that the reference reproduces the statement's example outputs;
//  2. mutation testing: every typical WRONG solution must fail at least one test (wrong answer,
//     crash, or Time Limit on a stress test relative to the reference);
//  3. runs the shipped Python, Java and C++ solutions through the real drivers (CPython, javac/java,
//     clang++/g++) and requires every test to pass.
// A problem is "Judge ready" only if all three hold. Writes judge/ready.ts.
//
//   node src/modules/dsa/judge/runner.ts                 # everything (rewrites ready.ts)
//   node src/modules/dsa/judge/runner.ts two-sum lru-cache   # some ids (merges into ready.ts)
//   node src/modules/dsa/judge/runner.ts --cat trees      # one spec file
//   flags: --no-lang (skip Python/Java/C++), --lang python|java|cpp, -v (print every mutant),
//          --no-write (don't touch ready.ts; use while authoring specs in parallel)

import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir, cpus } from 'node:os';
import { spawn } from 'node:child_process';
import { buildSuite, encodeStdin } from './suite.ts';
import { deepEq, pickChecker, TLE, tleLimit, gradeOne, fmtMs } from './check.ts';
import { clone } from './rng.ts';
import { parseOutput } from './protocol.ts';
import { stripMarkers } from './source.ts';
import { pythonProgram } from './drivers/python.ts';
import { javaProgram, javaRefAsUser } from './drivers/java.ts';
import { cppProgram, cppRefAsUser } from './drivers/cpp.ts';
import type { JudgeSpec, JudgeTest } from './types.ts';
import type { LangPack, Problem, ProblemDetails } from '../engine/types.ts';

const here = dirname(fileURLToPath(import.meta.url));
const specDir = join(here, 'specs');

async function loadSpecs(file: string): Promise<JudgeSpec[]> {
  return ((await import(pathToFileURL(join(specDir, file)).href)) as { specs: JudgeSpec[] }).specs;
}

async function loadProblems(): Promise<{ problems: Map<string, Problem>; langs: Map<string, LangPack> }> {
  const pdir = join(here, '..', 'problems');
  const problems = new Map<string, Problem>();
  const langs = new Map<string, LangPack>();
  for (const f of readdirSync(join(pdir, 'details')).filter((f) => f.endsWith('.ts'))) {
    const cat = (await import(pathToFileURL(join(pdir, f)).href)) as { problems: Problem[] };
    const det = (await import(pathToFileURL(join(pdir, 'details', f)).href)) as { details: Record<string, ProblemDetails> };
    const lg = (await import(pathToFileURL(join(pdir, 'lang', f)).href)) as { langs: Record<string, LangPack> };
    for (const p of cat.problems) problems.set(p.id, { ...p, details: det.details[p.id] });
    for (const [k, v] of Object.entries(lg.langs)) langs.set(k, v);
  }
  return { problems, langs };
}

// ---------------------------------------------------------------------------- worker: JS mutants

interface WorkReq {
  file: string;
  id: string;
  /** -1 = the reference itself */
  mutant: number;
}
interface WorkRes {
  killed: boolean;
  test?: number;
  reason?: string;
  refMs?: number[];
}

if (!isMainThread) {
  const { file, id, mutant } = workerData as WorkReq;
  const { problems } = await loadProblems();
  const spec = (await loadSpecs(file)).find((s) => s.id === id)!;
  const suite = buildSuite(spec, problems.get(id));
  const fn = mutant < 0 ? spec.ref : spec.mutants[mutant].fn;
  const check = pickChecker(spec.check);
  const res: WorkRes = { killed: false, refMs: [] };
  for (const [ti, t] of suite.tests.entries()) {
    let refMs = 0;
    if (t.kind === 'stress') {
      const s = performance.now();
      spec.ref(...clone(t.args));
      refMs = performance.now() - s;
      res.refMs!.push(refMs);
    }
    parentPort!.postMessage({ progress: ti, refMs: t.kind === 'stress' ? refMs : undefined });
    let out: unknown;
    const s = performance.now();
    try {
      out = fn(...clone(t.args));
    } catch (e) {
      Object.assign(res, { killed: true, test: ti, reason: `throws ${e instanceof Error ? e.message : e}` });
      break;
    }
    const ms = performance.now() - s;
    const msg = check(t.args, t.expected, out === undefined ? null : clone(out));
    if (msg) {
      Object.assign(res, { killed: true, test: ti, reason: `${msg}: got ${JSON.stringify(out)?.slice(0, 80)}` });
      break;
    }
    if (t.kind === 'stress' && ms > tleLimit(refMs, TLE.js)) {
      Object.assign(res, { killed: true, test: ti, reason: `Time Limit: ${fmtMs(ms)} vs reference ${fmtMs(refMs)}` });
      break;
    }
  }
  parentPort!.postMessage({ done: res });
}

/** Run a mutant (or the reference, -1) in a worker; hard-kill on time limit. */
function runJs(req: WorkReq, tests: JudgeTest[]): Promise<WorkRes> {
  return new Promise((resolve) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: req });
    let current = -1;
    let deadline: NodeJS.Timeout;
    const arm = (ms: number) => {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        w.terminate();
        const t = tests[current];
        resolve({ killed: true, test: current, reason: `Time Limit (killed after ${fmtMs(ms)}) on ${t?.kind ?? '?'} test` });
      }, ms);
    };
    arm(60_000); // loading + suite build
    w.on('message', (m: { progress?: number; refMs?: number; done?: WorkRes }) => {
      if (m.done) {
        clearTimeout(deadline);
        w.terminate();
        resolve(m.done);
        return;
      }
      current = m.progress!;
      const t = tests[current];
      arm(t.kind === 'stress' ? Math.max(tleLimit(m.refMs ?? 0, TLE.js) * 3, 3000) : 3000);
    });
    w.on('error', (e) => {
      clearTimeout(deadline);
      resolve({ killed: true, test: current, reason: `worker crashed: ${e instanceof Error ? e.message : String(e)}` });
    });
  });
}

// ---------------------------------------------------------------------------- languages

function sh(cmd: string, args: string[], opts: { cwd?: string; input?: string; timeoutMs: number }): Promise<{ code: number | null; out: string; err: string; ms: number; killed: boolean }> {
  return new Promise((resolve) => {
    const s = performance.now();
    const p = spawn(cmd, args, { cwd: opts.cwd });
    let out = '';
    let err = '';
    let killed = false;
    const t = setTimeout(() => {
      killed = true;
      p.kill('SIGKILL');
    }, opts.timeoutMs);
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => (out += d));
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (code) => {
      clearTimeout(t);
      resolve({ code, out, err, ms: performance.now() - s, killed });
    });
    p.stdin.on('error', () => {});
    p.stdin.end(opts.input ?? '');
  });
}

const JAVA_HOME_BIN = ['/opt/homebrew/opt/openjdk@25/bin', '/opt/homebrew/opt/openjdk/bin'].find((d) => existsSync(join(d, 'javac')));
const javac = JAVA_HOME_BIN ? join(JAVA_HOME_BIN, 'javac') : 'javac';
const java = JAVA_HOME_BIN ? join(JAVA_HOME_BIN, 'java') : 'java';
const CXX = process.env.CXX ?? 'clang++';

type LangId = 'python' | 'java' | 'cpp';
interface LangRes {
  ok: boolean;
  detail: string;
  maxStressMs?: number;
  totalMs?: number;
}

async function runLang(lang: LangId, spec: JudgeSpec, problem: Problem, pack: LangPack | undefined, tests: JudgeTest[]): Promise<LangRes> {
  const dir = mkdtempSync(join(tmpdir(), `judge-${lang}-`));
  try {
    const stdin = encodeStdin(tests);
    let run: Awaited<ReturnType<typeof sh>>;
    let userFrom = 1;
    if (lang === 'python') {
      const code = spec.solutions?.python ?? stripMarkers(problem.code);
      writeFileSync(join(dir, 'main.py'), pythonProgram(spec.sig, code, code));
      run = await sh('python3', ['main.py'], { cwd: dir, input: stdin, timeoutMs: 180_000 });
    } else if (lang === 'java') {
      const src = spec.solutions?.java ?? (pack?.java ? stripMarkers(pack.java) : '');
      if (!src) return { ok: false, detail: 'no Java solution' };
      const prog = javaProgram(spec.sig, javaRefAsUser(spec.sig, src), src);
      userFrom = prog.userFrom;
      writeFileSync(join(dir, 'Main.java'), prog.source);
      const c = await sh(javac, ['-nowarn', '-encoding', 'UTF-8', 'Main.java'], { cwd: dir, timeoutMs: 120_000 });
      if (c.code !== 0) return { ok: false, detail: `javac failed:\n${c.err.split('\n').slice(0, 12).join('\n')}` };
      run = await sh(java, ['-Xss64m', '-Xmx1g', '-cp', '.', 'Main'], { cwd: dir, input: stdin, timeoutMs: 180_000 });
    } else {
      const src = spec.solutions?.cpp ?? (pack?.cpp ? stripMarkers(pack.cpp) : '');
      if (!src) return { ok: false, detail: 'no C++ solution' };
      const prog = cppProgram(spec.sig, cppRefAsUser(spec.sig, src), src);
      userFrom = prog.userFrom;
      writeFileSync(join(dir, 'main.cpp'), prog.source);
      const c = await sh(CXX, ['-std=c++17', '-O2', '-w', '-o', 'main', 'main.cpp'], { cwd: dir, timeoutMs: 180_000 });
      if (c.code !== 0) return { ok: false, detail: `compile failed:\n${c.err.split('\n').filter((l) => /error/.test(l)).slice(0, 8).join('\n')}` };
      run = await sh('./main', [], { cwd: dir, input: stdin, timeoutMs: 180_000 });
    }
    void userFrom;
    const parsed = parseOutput(run.out);
    if (parsed.fatal) return { ok: false, detail: `fatal: ${parsed.fatal}` };
    const check = pickChecker(spec.check);
    let maxStress = 0;
    for (const [i, t] of tests.entries()) {
      const line = parsed.lines[i];
      const g = gradeOne(t, line, check, TLE[lang], run.killed ? 'Time Limit (process killed)' : `no output (exit ${run.code}) ${run.err.slice(-300)}`);
      if (t.kind === 'stress' && line?.t) maxStress = Math.max(maxStress, line.t);
      if (g.verdict !== 'pass') {
        return {
          ok: false,
          detail: `${g.verdict} on ${t.kind} "${t.note}": ${g.message ?? ''}${g.actual !== undefined ? ` got ${JSON.stringify(g.actual)?.slice(0, 120)}` : ''} expected ${JSON.stringify(t.expected)?.slice(0, 120)} input ${JSON.stringify(t.args).slice(0, 160)}`,
        };
      }
    }
    return { ok: true, detail: `${tests.length} passed`, maxStressMs: maxStress, totalMs: run.ms };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------------------- main

export interface ReadyEntry {
  tests: number;
  mutants: number;
}

async function pool<T>(items: T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await f(items[i++]);
  }));
}

if (isMainThread) {
  const argv = process.argv.slice(2);
  const verbose = argv.includes('-v');
  const noLang = argv.includes('--no-lang');
  const langOnly = argv.includes('--lang') ? (argv[argv.indexOf('--lang') + 1] as LangId) : undefined;
  const cat = argv.includes('--cat') ? argv[argv.indexOf('--cat') + 1] : undefined;
  const ids = argv.filter((a, i) => !a.startsWith('-') && !['--cat', '--lang'].includes(argv[i - 1]));
  const langs: LangId[] = noLang ? [] : langOnly ? [langOnly] : ['python', 'java', 'cpp'];

  const { problems, langs: packs } = await loadProblems();
  const files = readdirSync(specDir).filter((f) => f.endsWith('.ts') && f !== 'index.ts' && (!cat || f === `${cat}.ts`));
  const jobs: { file: string; spec: JudgeSpec }[] = [];
  const seenIds = new Set<string>();
  for (const f of files) {
    for (const s of await loadSpecs(f)) {
      if (seenIds.has(s.id)) console.error(`duplicate spec id ${s.id}`);
      seenIds.add(s.id);
      if (!ids.length || ids.includes(s.id)) jobs.push({ file: f, spec: s });
    }
  }
  const full = !ids.length && !cat && langs.length === 3;
  const readyPath = join(here, 'ready.ts');
  const prev: Record<string, ReadyEntry> = !full && existsSync(readyPath) ? JSON.parse(readFileSync(readyPath, 'utf8').match(/= (\{[\s\S]*\});/)?.[1] ?? '{}') : {};
  const ready: Record<string, ReadyEntry> = { ...prev };
  const failures: string[] = [];
  const t0 = performance.now();

  await pool(jobs, Math.max(2, Math.min(6, cpus().length - 2)), async ({ file, spec }) => {
    const problem = problems.get(spec.id);
    const lines: string[] = [];
    const bad: string[] = [];
    if (!problem) bad.push('no such problem id');
    const suite = buildSuite(spec, problem);
    for (const is of suite.issues) bad.push(`suite: ${is.kind} "${is.note}": ${is.error}`);
    const check = pickChecker(spec.check);
    // the reference must reproduce every example output in the statement
    for (const [i, ex] of (problem?.details?.examples ?? []).entries()) {
      if (ex.args === undefined) continue;
      let shown: unknown;
      try {
        shown = JSON.parse(ex.output.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null'));
      } catch {
        continue;
      }
      const t = suite.tests.find((x) => x.note === `Example ${i + 1}`);
      // design statements usually omit the constructor's null
      let exp = t && spec.exampleOutput ? spec.exampleOutput(t.expected, t.args) : t?.expected;
      // design statements may omit the constructor's null, or list only the non-void results
      if (t && spec.sig.kind === 'design' && Array.isArray(shown) && Array.isArray(exp) && shown.length !== exp.length) {
        if (shown.length === exp.length - 1) exp = exp.slice(1);
        else exp = exp.filter((v) => v !== null);
      }
      if (t && (spec.sig.kind === 'design' ? !deepEq(shown, exp) : check(t.args, shown, t.expected) && check(t.args, t.expected, shown))) bad.push(`example ${i + 1}: statement says ${ex.output}, reference gives ${JSON.stringify(t.expected)}`);
    }
    if (spec.mutants.length < 3) bad.push(`only ${spec.mutants.length} mutants (need 3–5)`);
    const counts = { example: 0, edge: 0, random: 0, stress: 0 };
    for (const t of suite.tests) counts[t.kind]++;
    if (counts.stress < 1) bad.push('no stress test');
    if (counts.random < 50 && !spec.exhaustive) bad.push(`only ${counts.random} distinct random tests`);

    const refRun = await runJs({ file, id: spec.id, mutant: -1 }, suite.tests);
    if (refRun.killed) bad.push(`JS reference fails its own suite: ${refRun.reason}`);
    let killed = 0;
    for (const [mi, m] of spec.mutants.entries()) {
      const r = await runJs({ file, id: spec.id, mutant: mi }, suite.tests);
      if (r.killed) {
        killed++;
        if (verbose) lines.push(`    ✓ killed  ${m.name} — ${suite.tests[r.test!]?.kind} "${suite.tests[r.test!]?.note}": ${r.reason}`);
      } else bad.push(`mutant survived: ${m.name}`);
    }
    for (const lang of langs) {
      if (!problem) break;
      const r = await runLang(lang, spec, problem, packs.get(spec.id), suite.tests);
      if (!r.ok) bad.push(`${lang}: ${r.detail}`);
      else if (verbose) lines.push(`    ✓ ${lang.padEnd(6)} ${r.detail}, slowest stress ${fmtMs(r.maxStressMs ?? 0)}, process ${fmtMs(r.totalMs ?? 0)}`);
    }
    const head = `${bad.length ? '✗' : '✓'} ${spec.id.padEnd(48)} ${suite.tests.length} tests (${counts.example} ex, ${counts.edge} edge, ${counts.random} random, ${counts.stress} stress), mutants ${killed}/${spec.mutants.length}`;
    console.log([head, ...lines, ...bad.map((b) => `    ✗ ${b}`)].join('\n'));
    if (bad.length) {
      delete ready[spec.id];
      failures.push(spec.id);
    } else ready[spec.id] = { tests: suite.tests.length, mutants: spec.mutants.length };
  });

  const total = problems.size;
  const n = Object.keys(ready).length;
  console.log(`\n${jobs.length - failures.length}/${jobs.length} specs passed in ${fmtMs(performance.now() - t0)}. Judge ready: ${n}/${total} problems (${((100 * n) / total).toFixed(1)}%).`);
  if (failures.length) console.log(`Failing: ${failures.join(', ')}`);
  if (langs.length === 3 && !argv.includes('--no-write')) {
    const sorted = Object.fromEntries(Object.entries(ready).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(
      readyPath,
      `// GENERATED by \`node src/modules/dsa/judge/runner.ts\` — do not edit.\n// Problems whose test suite rejects every typical wrong solution and accepts the Python, Java and C++ references.\n\nexport interface ReadyEntry {\n  tests: number;\n  mutants: number;\n}\n\nexport const JUDGE_READY: Record<string, ReadyEntry> = ${JSON.stringify(sorted, null, 2)};\n`,
    );
  }
  process.exit(failures.length ? 1 : 0);
}
