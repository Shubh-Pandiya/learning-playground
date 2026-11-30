// Parses driver stdout (all three languages share the protocol, see drivers/python.ts).

import type { RunLine } from './types.ts';

export interface Parsed {
  /** One entry per finished test, in order. */
  lines: RunLine[];
  /** Compile / load error that stopped the whole run. */
  fatal?: string;
  /** A stress test's reference finished (ms) and the user's code is now running on it. */
  pendingRefMs?: number;
}

/** Incremental parser: feed stdout chunks, read `.parsed`. */
export class ProtocolReader {
  parsed: Parsed = { lines: [] };
  private buf = '';
  feed(chunk: string): void {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      this.line(line);
    }
  }
  end(): Parsed {
    if (this.buf) this.line(this.buf);
    this.buf = '';
    return this.parsed;
  }
  private line(l: string) {
    if (!l.startsWith('@@J ')) return;
    let d: any;
    try {
      d = JSON.parse(l.slice(4));
    } catch {
      return;
    }
    if (d && typeof d === 'object' && 'ref' in d && Object.keys(d).length === 1) {
      this.parsed.pendingRefMs = d.ref;
      return;
    }
    if (d.fatal) {
      this.parsed.fatal = String(d.e ?? 'compile error');
      return;
    }
    this.parsed.pendingRefMs = undefined;
    const r: RunLine = {};
    if ('o' in d) r.o = d.o;
    if (typeof d.e === 'string') r.e = d.e;
    if (typeof d.t === 'number') r.t = d.t;
    if (typeof d.r === 'number') r.r = d.r;
    if (typeof d.so === 'string') r.so = d.so;
    if (typeof d.re === 'string') r.re = d.re;
    this.parsed.lines.push(r);
  }
}

export function parseOutput(stdout: string): Parsed {
  const p = new ProtocolReader();
  p.feed(stdout);
  return p.end();
}
