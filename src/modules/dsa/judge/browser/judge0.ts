// Java / C++ execution through the public Judge0 CE instance (https://ce.judge0.com): free, no key,
// CORS-enabled. The source code and test input leave the browser, so the UI asks for consent first.
// Its rate limits aren't documented; every failure mode maps to a clear message and the user can
// always fall back to LeetCode / NeetCode.

export const JUDGE0_URL = 'https://ce.judge0.com';
export const JUDGE0_LANG = { java: 91, cpp: 105 } as const; // Java (JDK 17.0.6), C++ (GCC 14.1.0)
export const JUDGE0_LABEL = { java: 'Java 17 (OpenJDK)', cpp: 'C++17 (GCC 14.1)' } as const;

export interface Judge0Result {
  /** Judge0 status id: 3 accepted (ran to completion), 5 time limit, 6 compile error, 7–12 runtime error, 13 internal error. */
  status: number;
  description: string;
  stdout: string;
  stderr: string;
  compile: string;
  /** CPU seconds / KB as reported by Judge0. */
  time?: number;
  memoryKb?: number;
}

export class Judge0Error extends Error {
  constructor(
    message: string,
    readonly kind: 'offline' | 'rate-limit' | 'unavailable' | 'timeout' | 'too-large' | 'aborted',
  ) {
    super(message);
  }
}

const enc = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const dec = (s?: string | null) => {
  if (!s) return '';
  const bin = atob(s.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

async function call(path: string, init: RequestInit, signal: AbortSignal | undefined, timeoutMs: number): Promise<any> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    throw new Judge0Error('You are offline. Java and C++ run on a remote compiler (Judge0 CE), so they need a network connection. Python runs offline in your browser.', 'offline');
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal?.addEventListener('abort', onAbort);
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(JUDGE0_URL + path, { ...init, signal: ctl.signal });
  } catch {
    if (signal?.aborted) throw new Judge0Error('Stopped.', 'aborted');
    if (ctl.signal.aborted) throw new Judge0Error(`The remote compiler (Judge0 CE) didn't answer within ${Math.round(timeoutMs / 1000)} s. It may be busy, so try again in a minute or submit on LeetCode.`, 'timeout');
    throw new Judge0Error("Couldn't reach the remote compiler (Judge0 CE). Check your connection, or it may be down; you can still submit on LeetCode.", 'unavailable');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
  if (res.status === 429)
    throw new Judge0Error('The free remote compiler (Judge0 CE) is rate-limiting requests right now. Wait a minute and run again, or submit on LeetCode.', 'rate-limit');
  if (res.status === 413) throw new Judge0Error('The submission is too large for the remote compiler.', 'too-large');
  if (!res.ok) {
    let detail = '';
    try {
      detail = JSON.stringify(await res.json()).slice(0, 200);
    } catch {
      // ignore
    }
    throw new Judge0Error(`The remote compiler (Judge0 CE) returned HTTP ${res.status}${detail ? `: ${detail}` : ''}. Try again later or submit on LeetCode.`, 'unavailable');
  }
  return res.json();
}

const toResult = (j: any): Judge0Result => ({
  status: j.status?.id ?? 13,
  description: j.status?.description ?? 'Unknown',
  stdout: dec(j.stdout),
  stderr: dec(j.stderr),
  compile: dec(j.compile_output),
  time: j.time != null ? Number(j.time) : undefined,
  memoryKb: j.memory ?? undefined,
});

/** Compile and run one program with all tests on stdin. */
export async function runOnJudge0(lang: 'java' | 'cpp', source: string, stdin: string, signal?: AbortSignal): Promise<Judge0Result> {
  const body = JSON.stringify({
    language_id: JUDGE0_LANG[lang],
    source_code: enc(source),
    stdin: enc(stdin),
    ...(lang === 'cpp' ? { compiler_options: '-O2 -pthread' } : {}),
    cpu_time_limit: 15,
    wall_time_limit: 25,
    memory_limit: 512000,
    // The whole JSON-lines report comes back on stdout.
    redirect_stderr_to_stdout: false,
  });
  const j = await call('/submissions?base64_encoded=true&wait=true', { method: 'POST', headers: { 'content-type': 'application/json' }, body }, signal, 90_000);
  if (j.status?.id > 2) return toResult(j);
  // `wait=true` disabled or still queued: poll the token.
  if (!j.token) throw new Judge0Error('Unexpected reply from the remote compiler.', 'unavailable');
  const until = Date.now() + 90_000;
  for (let delay = 700; Date.now() < until; delay = Math.min(delay * 1.5, 3000)) {
    await new Promise((r) => setTimeout(r, delay));
    if (signal?.aborted) throw new Judge0Error('Stopped.', 'aborted');
    const s = await call(`/submissions/${j.token}?base64_encoded=true`, { method: 'GET' }, signal, 30_000);
    if (s.status?.id > 2) return toResult(s);
  }
  throw new Judge0Error('The remote compiler queued the run but never finished it. Try again later or submit on LeetCode.', 'timeout');
}
