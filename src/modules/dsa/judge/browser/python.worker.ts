/// <reference lib="webworker" />
// Module Web Worker that runs a judge program under Pyodide (CPython compiled to WebAssembly).
// Pyodide is downloaded from jsDelivr on first use and kept in Cache Storage, so Python judging
// keeps working offline afterwards. Every file Pyodide loads is served cache-first: the two scripts
// are imported from blob URLs of the cached copies (pyodide.asm.js sets globalThis._createPyodideModule,
// so Pyodide skips loading it again) and the lock file, stdlib zip and wasm go through a patched fetch.
//
// in:  { type: 'warm' } | { type: 'run', program: string }
// out: { type: 'status', text } | { type: 'ready', ms } | { type: 'out', text } | { type: 'done', error? } | { type: 'load-error', error }

const PYODIDE_VERSION = '0.29.5'; // keep in sync with python.ts
const BASE = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const CACHE = `lp-dsa-pyodide-${PYODIDE_VERSION}`;

declare const self: DedicatedWorkerGlobalScope;

const realFetch = self.fetch.bind(self);

async function cachedResponse(url: string): Promise<Response> {
  let cache: Cache | undefined;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) return hit;
  } catch {
    // Cache Storage unavailable (e.g. private mode): fall through to the network.
  }
  const res = await realFetch(url);
  if (res.ok && cache) {
    try {
      await cache.put(url, res.clone());
    } catch {
      // quota exceeded: still usable this session
    }
  }
  return res;
}

self.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return url.startsWith(BASE) ? cachedResponse(url) : realFetch(input, init);
}) as typeof fetch;

let pyodide: Promise<any> | null = null;
let sink: (s: string) => void = () => {};

function load(): Promise<any> {
  pyodide ??= (async () => {
    const t0 = performance.now();
    self.postMessage({ type: 'status', text: 'Loading Python (Pyodide)…' });
    const mods: any[] = [];
    for (const name of ['pyodide.asm.js', 'pyodide.mjs']) {
      const res = await cachedResponse(BASE + name);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${name}`);
      const url = URL.createObjectURL(new Blob([await res.text()], { type: 'text/javascript' }));
      mods.push(await import(/* @vite-ignore */ url));
      URL.revokeObjectURL(url);
    }
    const py = await mods[1].loadPyodide({ indexURL: BASE });
    py.setStdout({ batched: (s: string) => sink(s + '\n') });
    py.setStderr({ batched: (s: string) => sink(s + '\n') });
    self.postMessage({ type: 'ready', ms: performance.now() - t0 });
    return py;
  })();
  pyodide.catch(() => (pyodide = null));
  return pyodide;
}

self.onmessage = async (e: MessageEvent<{ type: 'warm' } | { type: 'run'; program: string }>) => {
  let py: any;
  try {
    py = await load();
  } catch (err) {
    self.postMessage({ type: 'load-error', error: err instanceof Error ? err.message : String(err) });
    return;
  }
  if (e.data.type !== 'run') return;
  // Python runs synchronously here, so timers never fire mid-run: post each protocol line
  // immediately (the main thread's watchdog relies on it) and batch anything else.
  let buf = '';
  const flush = () => {
    if (buf) self.postMessage({ type: 'out', text: buf });
    buf = '';
  };
  sink = (s) => {
    buf += s;
    if (s.startsWith('@@J') || buf.length > 64_000) flush();
  };
  try {
    // Run on a fresh namespace each time.
    const ns = py.toPy({ __name__: '__main__' });
    await py.runPythonAsync(e.data.program, { globals: ns });
    ns.destroy();
    flush();
    self.postMessage({ type: 'done' });
  } catch (err) {
    flush();
    self.postMessage({ type: 'done', error: err instanceof Error ? err.message : String(err) });
  }
};

export {};
