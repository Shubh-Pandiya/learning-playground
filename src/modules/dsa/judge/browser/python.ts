// Main-thread side of the Pyodide worker: one long-lived worker, a watchdog that kills it when the
// user's code stops producing results (infinite loop / far too slow), and a restart on next use.

import PythonWorker from './python.worker.ts?worker';

export const PYODIDE_VERSION = '0.29.5';

export type PyStatus = 'idle' | 'loading' | 'ready' | 'error';

let worker: Worker | null = null;
let ready: Promise<void> | null = null;
let status: PyStatus = 'idle';
const listeners = new Set<(s: PyStatus, text?: string) => void>();
const setStatus = (s: PyStatus, text?: string) => {
  status = s;
  for (const l of listeners) l(s, text);
};

export const pythonStatus = () => status;
export function onPythonStatus(f: (s: PyStatus, text?: string) => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function kill() {
  worker?.terminate();
  worker = null;
  ready = null;
  setStatus('idle');
}

/** Start (or reuse) the worker and wait until Pyodide is loaded. */
export function warmPython(): Promise<void> {
  if (ready) return ready;
  const w = new PythonWorker();
  worker = w;
  setStatus('loading', 'Loading Python (Pyodide, ~10 MB the first time, then cached for offline use)…');
  ready = new Promise<void>((resolve, reject) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'ready') {
        w.removeEventListener('message', onMsg);
        setStatus('ready');
        resolve();
      } else if (e.data.type === 'load-error') {
        w.removeEventListener('message', onMsg);
        kill();
        setStatus('error', e.data.error);
        reject(new Error(`Couldn't load Python (Pyodide): ${e.data.error}. The first load needs a network connection; after that it works offline.`));
      }
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ type: 'warm' });
  });
  return ready;
}

export interface PyRun {
  stdout: string;
  /** Uncaught error that ended the program. */
  error?: string;
  /** Why the watchdog stopped it. */
  killed?: string;
}

/**
 * Run a judge program. `budgetMs(linesSoFar)` is called after each output line and returns how long
 * the next line may take before the run is killed.
 */
export async function runPython(program: string, onOut: (text: string) => number, signal?: AbortSignal): Promise<PyRun> {
  await warmPython();
  const w = worker!;
  return new Promise<PyRun>((resolve) => {
    let stdout = '';
    let timer: ReturnType<typeof setTimeout>;
    const finish = (r: Omit<PyRun, 'stdout'>, terminate = false) => {
      clearTimeout(timer);
      w.removeEventListener('message', onMsg);
      signal?.removeEventListener('abort', onAbort);
      if (terminate) kill();
      resolve({ stdout, ...r });
    };
    const arm = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => finish({ killed: `no result for ${Math.round(ms / 1000)} s` }, true), ms);
    };
    const onAbort = () => finish({ killed: 'stopped' }, true);
    const onMsg = (e: MessageEvent) => {
      if (e.data.type === 'out') {
        stdout += e.data.text;
        arm(onOut(e.data.text));
      } else if (e.data.type === 'done') finish({ error: e.data.error });
    };
    w.addEventListener('message', onMsg);
    signal?.addEventListener('abort', onAbort);
    arm(onOut(''));
    w.postMessage({ type: 'run', program });
  });
}
