import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, CircleSlash, Clock, Loader2, Play, RotateCcw, ShieldCheck, Square, XCircle } from 'lucide-react';
import { Button, Callout, Tag } from '@/shared/ui';
import { cn } from '@/shared/cn';
import type { Problem } from '../../engine/types';
import { LANG_META } from '../../lang/code';
import { useLang } from '../../lang/store';
import { useDsa } from '../../store';
import { SolveLinks } from '../../components/SolveLinks';
import type { JudgeSpec, JudgeTest, Sig, TestKind, TestResult } from '../types';
import type { JudgeLang } from '../source';
import { JUDGE_READY } from '../ready';
import { loadSpec } from '../specs';
import { pythonStarter } from '../drivers/python';
import { javaStarter } from '../drivers/java';
import { cppStarter } from '../drivers/cpp';
import { fmtMs } from '../check';
import { judge, type Outcome, type Progress, type Report } from '../browser/run';
import { onPythonStatus, pythonStatus, warmPython, type PyStatus } from '../browser/python';
import { JUDGE0_LABEL, JUDGE0_URL } from '../browser/judge0';
import { CodeEditor } from './CodeEditor';
import { codeKey, useCode } from './code-store';

const LANGS: JudgeLang[] = ['python', 'java', 'cpp'];

const starter = (sig: Sig, lang: JudgeLang) => (lang === 'python' ? pythonStarter(sig) : lang === 'java' ? javaStarter(sig) : cppStarter(sig));

const OUTCOME: Record<Outcome, { label: string; tone: 'ok' | 'bad' | 'warn' | 'neutral'; icon: React.ReactNode }> = {
  accepted: { label: 'Accepted', tone: 'ok', icon: <CheckCircle2 className="h-4 w-4" /> },
  wrong: { label: 'Wrong Answer', tone: 'bad', icon: <XCircle className="h-4 w-4" /> },
  error: { label: 'Runtime Error', tone: 'bad', icon: <AlertTriangle className="h-4 w-4" /> },
  tle: { label: 'Time Limit Exceeded', tone: 'warn', icon: <Clock className="h-4 w-4" /> },
  compile: { label: 'Compile Error', tone: 'bad', icon: <AlertTriangle className="h-4 w-4" /> },
  unavailable: { label: 'Runner unavailable', tone: 'warn', icon: <CircleSlash className="h-4 w-4" /> },
  stopped: { label: 'Stopped', tone: 'neutral', icon: <Square className="h-4 w-4" /> },
};

const KIND_LABEL: Record<TestKind, string> = { example: 'Examples', edge: 'Edge cases', random: 'Random', stress: 'Max-size' };

function argNames(sig: Sig): string[] {
  if (sig.kind === 'fn') return sig.params.map((p) => p.name);
  if (sig.kind === 'design') return ['operations', 'arguments'];
  return [sig.encode.param.name];
}

function show(v: unknown, max = 600): string {
  let s: string;
  try {
    s = v === undefined ? '—' : JSON.stringify(v) ?? String(v);
  } catch {
    s = String(v);
  }
  if (s.length <= max) return s;
  const size = Array.isArray(v) ? ` (${v.length} items)` : typeof v === 'string' ? ` (${v.length} chars)` : '';
  return `${s.slice(0, max)}…${size}`;
}

export default function CodeTab({ problem }: { problem: Problem }) {
  const dsaLang = useLang();
  const chosen = useCode((s) => s.lang);
  const lang: JudgeLang = chosen ?? dsaLang;
  const setLang = useCode((s) => s.setLang);
  const key = codeKey(problem.id, lang);
  const saved = useCode((s) => s.code[key]);
  const setCode = useCode((s) => s.setCode);
  const clearCode = useCode((s) => s.clearCode);
  const consent = useCode((s) => s.consent);
  const setConsent = useCode((s) => s.setConsent);
  const setLast = useCode((s) => s.setLast);
  const patch = useDsa((s) => s.patch);
  const judged = useDsa((s) => s.problems[problem.id]?.judged);

  const ready = JUDGE_READY[problem.id];
  const [spec, setSpec] = useState<JudgeSpec | null | undefined>(undefined);
  const [askConsent, setAskConsent] = useState(false);
  const [running, setRunning] = useState<Progress | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [py, setPy] = useState<PyStatus>(pythonStatus());
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    let live = true;
    loadSpec(problem.category, problem.id).then(
      (s) => live && setSpec(s ?? null),
      () => live && setSpec(null),
    );
    return () => {
      live = false;
      abort.current?.abort();
    };
  }, [problem.category, problem.id]);
  useEffect(() => onPythonStatus((s) => setPy(s)), []);
  useEffect(() => {
    setReport(null);
    setPick(null);
  }, [lang]);

  const code = saved ?? (spec ? starter(spec.sig, lang) : '');
  const canJudge = !!ready && !!spec;

  const run = async (agreed = consent) => {
    if (!spec || running) return;
    if (lang !== 'python' && !agreed) {
      setAskConsent(true);
      return;
    }
    setAskConsent(false);
    setReport(null);
    setPick(null);
    const ctrl = new AbortController();
    abort.current = ctrl;
    setRunning({ phase: 'suite', text: 'Preparing…' });
    try {
      const r = await judge({ problem, spec, lang, code, signal: ctrl.signal, onProgress: setRunning });
      if (ctrl.signal.aborted && r.outcome !== 'stopped') return;
      setReport(r);
      setLast(key, { outcome: r.outcome, passed: r.passed, total: r.total, at: new Date().toISOString() });
      if (r.outcome === 'accepted') patch(problem.id, { judged: { ...judged, [lang]: true } });
    } catch (e) {
      setReport({ lang, outcome: 'unavailable', results: [], total: 0, passed: 0, focus: -1, runtime: '', wallMs: 0, message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (abort.current === ctrl) abort.current = null;
      setRunning(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-line p-0.5" role="radiogroup" aria-label="Editor language">
          {LANGS.map((l) => (
            <button
              key={l}
              role="radio"
              aria-checked={l === lang}
              onClick={() => setLang(l)}
              disabled={!!running}
              className={cn('rounded-md px-2.5 py-1 text-xs transition', l === lang ? 'bg-ink text-paper' : 'text-muted hover:text-ink')}
            >
              {LANG_META[l].label}
              {judged?.[l] && <CheckCircle2 className="ml-1 inline h-3 w-3 text-ok" />}
            </button>
          ))}
        </div>
        <SolveLinks problem={problem} />
      </div>

      {spec === undefined ? (
        <div className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <>
          {!canJudge && (
            <Callout tone="info" title="Solve this one on LeetCode or NeetCode">
              Our own tests for this problem haven't yet passed the bar we set (catching every typical wrong solution), so there's no in-site
              verdict here. Use the editor as a scratchpad (it's saved in this browser), then submit with the links above.
            </Callout>
          )}

          <CodeEditor
            value={code || `${LANG_META[lang].comment} Write your ${LANG_META[lang].label} solution here.\n`}
            onChange={(v) => setCode(key, v)}
            language={LANG_META[lang].prism}
            onRun={canJudge ? () => void run() : undefined}
            className="max-h-[520px] min-h-[220px]"
            markLines={report?.outcome === 'compile' ? compileLines(report.message) : undefined}
          />

          <div className="flex flex-wrap items-center gap-2">
            {canJudge &&
              (running ? (
                <Button variant="secondary" icon={<Square className="h-4 w-4" />} onClick={() => abort.current?.abort()}>
                  Stop
                </Button>
              ) : (
                <Button variant="primary" icon={<Play className="h-4 w-4" />} onClick={() => void run()} data-testid="judge-run">
                  Run tests
                </Button>
              ))}
            <Button
              variant="ghost"
              icon={<RotateCcw className="h-4 w-4" />}
              disabled={!!running || saved === undefined}
              onClick={() => {
                if (confirm('Reset the editor to the starter code? Your draft for this language will be lost.')) clearCode(key);
              }}
            >
              Reset to starter
            </Button>
            {canJudge && !running && <span className="text-[11px] text-faint">⌘/Ctrl + Enter to run</span>}
            {running && (
              <span className="inline-flex items-center gap-2 text-xs text-muted" data-testid="judge-progress">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {running.text}
                {running.total ? ` ${running.done ?? 0}/${running.total}` : ''}
              </span>
            )}
            {canJudge && lang === 'python' && !running && py !== 'ready' && (
              <span className="text-[11px] text-faint">
                {py === 'loading' ? 'Downloading Python (first run only)…' : 'Python runs in your browser; the first run downloads it once, then it works offline.'}
                {py === 'idle' && (
                  <button className="ml-1 underline hover:text-ink" onClick={() => void warmPython().catch(() => {})}>
                    Load now
                  </button>
                )}
              </span>
            )}
          </div>

          {askConsent && (
            <Callout tone="warn" title={`Send your code to Judge0 CE to run ${LANG_META[lang].label}?`}>
              <p>
                Java and C++ can't run inside the browser here, so your code and our test inputs are sent to{' '}
                <a className="underline" href={JUDGE0_URL} target="_blank" rel="noreferrer">
                  Judge0 CE
                </a>
                , a free public compile service run by a third party ({JUDGE0_LABEL[lang as 'java' | 'cpp']}). It needs an internet
                connection, may be slow or rate-limited, and anything you send leaves this browser — don't paste anything private. Python
                always runs locally.
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  variant="primary"
                  icon={<ShieldCheck className="h-4 w-4" />}
                  onClick={() => {
                    setConsent(true);
                    void run(true);
                  }}
                  data-testid="judge-consent"
                >
                  I understand, run it
                </Button>
                <Button variant="ghost" onClick={() => setAskConsent(false)}>
                  Cancel
                </Button>
              </div>
            </Callout>
          )}

          {report && spec && <Results report={report} spec={spec} problem={problem} pick={pick} setPick={setPick} />}

          {canJudge && (
            <p className="text-[11px] leading-relaxed text-faint">
              How we judge: {ready.tests} tests per run — the statement's examples, hand-written edge cases aimed at common bugs, seeded
              random inputs checked against a reference solution, and max-size inputs with a time limit relative to the reference on the same
              machine. This suite rejected all {ready.mutants} typical wrong solutions we wrote for this problem. It's close to LeetCode's
              judge but not identical: their hidden tests are private, so make your final submission on LeetCode or NeetCode.
              {lang !== 'python' && consent && (
                <>
                  {' '}
                  Java/C++ runs on Judge0 CE (you agreed to send code there).{' '}
                  <button className="underline hover:text-ink" onClick={() => setConsent(false)}>
                    Withdraw
                  </button>
                </>
              )}
            </p>
          )}
        </>
      )}
    </div>
  );
}

function compileLines(msg?: string): number[] {
  if (!msg) return [];
  return [...msg.matchAll(/line (\d+)/g)].map((m) => Number(m[1]));
}

function Results({
  report,
  spec,
  problem,
  pick,
  setPick,
}: {
  report: Report;
  spec: JudgeSpec;
  problem: Problem;
  pick: number | null;
  setPick: (i: number | null) => void;
}) {
  const o = OUTCOME[report.outcome];
  const names = useMemo(() => argNames(spec.sig), [spec]);
  const shown = pick ?? (report.focus >= 0 ? report.focus : null);
  const byKind = useMemo(() => {
    const m = new Map<TestKind, { pass: number; total: number }>();
    for (const r of report.results) {
      const k = m.get(r.test.kind) ?? { pass: 0, total: 0 };
      k.total++;
      if (r.verdict === 'pass') k.pass++;
      m.set(r.test.kind, k);
    }
    return m;
  }, [report]);
  const notRun = report.total - report.results.length;

  return (
    <section className="space-y-3 rounded-xl border border-line bg-surface p-4" data-testid="judge-result" data-outcome={report.outcome}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Tag tone={o.tone} variant="soft" icon={o.icon} size="md">
            {o.label}
          </Tag>
          {report.total > 0 && report.outcome !== 'compile' && report.outcome !== 'unavailable' && (
            <span className="text-sm text-ink">
              {report.passed}/{report.total} tests passed
            </span>
          )}
          <span className="text-[11px] text-faint">
            {report.runtime} · {fmtMs(report.wallMs)}
          </span>
        </div>
        <SolveLinks problem={problem} verb={report.outcome === 'accepted' ? 'Submit on' : 'Open on'} />
      </div>

      {report.message && report.outcome !== 'stopped' && (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-md bg-sunken p-3 font-mono text-xs text-ink">{report.message}</pre>
      )}
      {report.outcome === 'unavailable' && (
        <p className="text-xs text-muted">The runner couldn't be reached, so there's no verdict. Try again later, switch to Python, or submit on LeetCode / NeetCode.</p>
      )}
      {report.outcome === 'accepted' && (
        <p className="text-xs text-muted">
          Passed everything we have. Our tests are close to LeetCode's but not identical, so submit there for the official verdict.
        </p>
      )}

      {report.results.length > 0 && (
        <>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
            {[...byKind].map(([k, v]) => (
              <span key={k}>
                {KIND_LABEL[k]}: <span className={v.pass === v.total ? 'text-ok' : 'text-bad'}>{v.pass}/{v.total}</span>
              </span>
            ))}
            {notRun > 0 && <span>{notRun} not run (the program stopped)</span>}
          </div>
          <div className="flex flex-wrap gap-1" aria-label="Tests">
            {report.results.map((r, i) => (
              <button
                key={i}
                onClick={() => setPick(i)}
                title={`#${i + 1} ${KIND_LABEL[r.test.kind]} — ${r.verdict}`}
                className={cn(
                  'h-3.5 w-3.5 rounded-sm transition',
                  r.verdict === 'pass' ? 'bg-ok/60' : r.verdict === 'tle' ? 'bg-warn' : 'bg-bad',
                  shown === i && 'ring-2 ring-ink ring-offset-1 ring-offset-surface',
                )}
              />
            ))}
          </div>
        </>
      )}

      {shown !== null && report.results[shown] && (
        <TestDetail
          r={report.results[shown]}
          index={shown}
          names={names}
          smallest={shown === report.focus && report.results[shown].verdict !== 'pass'}
        />
      )}
    </section>
  );
}

function TestDetail({ r, index, names, smallest }: { r: TestResult; index: number; names: string[]; smallest: boolean }) {
  const t: JudgeTest = r.test;
  return (
    <div className="space-y-2 rounded-lg border border-line bg-paper p-3 text-xs" data-testid="judge-test">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-ink">
          Test #{index + 1} · {KIND_LABEL[t.kind]}
        </span>
        {smallest && <Tag tone="bad">smallest failing input</Tag>}
        {r.ms !== undefined && <span className="text-faint">{fmtMs(r.ms)}</span>}
        {t.note && <span className="text-muted">— {t.note}</span>}
      </div>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1 font-mono">
        {t.args.map((a, i) => (
          <Row key={i} k={names[i] ?? `arg${i + 1}`} v={show(a)} />
        ))}
        <Row k="expected" v={show(t.expected)} />
        {r.verdict !== 'tle' && r.verdict !== 'error' && <Row k="actual" v={show(r.actual)} tone={r.verdict === 'pass' ? 'ok' : 'bad'} />}
      </dl>
      {r.message && <p className={cn('whitespace-pre-wrap', r.verdict === 'pass' ? 'text-muted' : 'text-bad')}>{r.message}</p>}
    </div>
  );
}

function Row({ k, v, tone }: { k: string; v: string; tone?: 'ok' | 'bad' }) {
  return (
    <>
      <dt className="text-muted">{k}</dt>
      <dd className={cn('break-all text-ink', tone === 'ok' && 'text-ok', tone === 'bad' && 'text-bad')}>{v}</dd>
    </>
  );
}
