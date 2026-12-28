/**
 * Learners' own BEGIN / COMMIT / ROLLBACK inside a "rolled back" run would end the engine's
 * wrapping transaction and make their changes stick. This maps them onto a savepoint inside
 * that transaction instead: ROLLBACK still undoes the learner's block, COMMIT keeps it for the
 * rest of the batch, and the engine's final ROLLBACK still throws everything away.
 *
 * Isolation modes on BEGIN are dropped: the in-browser database has a single session, so they
 * would not change any result.
 */
export const USER_TX_SAVEPOINT = 'lp_user_tx';

interface Stmt {
  start: number;
  end: number;
}

/** Split into top-level statements, skipping strings, quoted names, comments and $$ bodies. */
function statements(sql: string): Stmt[] {
  const out: Stmt[] = [];
  let start = 0;
  let i = 0;
  while (i < sql.length) {
    const c = sql[i];
    const n = sql[i + 1];
    if (c === "'" || c === '"') {
      i++;
      while (i < sql.length && !(sql[i] === c && sql[i + 1] !== c)) i += sql[i] === c ? 2 : 1;
      i++;
    } else if (c === '-' && n === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
    } else if (c === '/' && n === '*') {
      let depth = 1;
      i += 2;
      while (i < sql.length && depth > 0) {
        if (sql[i] === '/' && sql[i + 1] === '*') (depth++, (i += 2));
        else if (sql[i] === '*' && sql[i + 1] === '/') (depth--, (i += 2));
        else i++;
      }
    } else if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(sql.slice(i));
      if (m) {
        const close = sql.indexOf(m[0], i + m[0].length);
        i = close < 0 ? sql.length : close + m[0].length;
      } else i++;
    } else if (c === ';') {
      out.push({ start, end: i });
      start = ++i;
    } else i++;
  }
  if (start < sql.length) out.push({ start, end: sql.length });
  return out;
}

/** Leading words of a statement, with comments removed, upper-cased. */
function words(text: string): string[] {
  return text
    .replace(/--[^\n]*/g, ' ')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .trim()
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => w.toUpperCase());
}

type Kind = 'begin' | 'commit' | 'rollback' | null;

function kindOf(text: string): Kind {
  const [a, b, c] = words(text);
  const tail = b === 'WORK' || b === 'TRANSACTION' ? c : b;
  if (a === 'BEGIN' || (a === 'START' && b === 'TRANSACTION')) return 'begin';
  if ((a === 'COMMIT' || a === 'END') && b !== 'PREPARED') return 'commit';
  // ROLLBACK TO [SAVEPOINT] x and ROLLBACK PREPARED are not whole-transaction rollbacks.
  if ((a === 'ROLLBACK' || a === 'ABORT') && tail !== 'TO' && b !== 'PREPARED') return 'rollback';
  return null;
}

export interface TxRewrite {
  sql: string;
  /** True when the learner's SQL had transaction control that was mapped. */
  changed: boolean;
}

export function rewriteTxControl(sql: string): TxRewrite {
  let depth = 0;
  let changed = false;
  let out = '';
  let last = 0;
  let atomic = false;
  for (const s of statements(sql)) {
    const text = sql.slice(s.start, s.end);
    // CREATE FUNCTION … BEGIN ATOMIC … END; has semicolons inside: its END is not a COMMIT.
    if (atomic) {
      if (words(text)[0] === 'END') atomic = false;
      continue;
    }
    if (/\bBEGIN\s+ATOMIC\b/i.test(text) && !/^\s*BEGIN\b/i.test(text)) {
      atomic = !/\bEND\s*$/i.test(text.trim());
      continue;
    }
    const kind = kindOf(text);
    if (!kind) continue;
    let repl = '';
    if (kind === 'begin') {
      depth++;
      repl = `SAVEPOINT ${USER_TX_SAVEPOINT}`;
    } else if (depth > 0) {
      depth--;
      repl =
        kind === 'commit'
          ? `RELEASE SAVEPOINT ${USER_TX_SAVEPOINT}`
          : `ROLLBACK TO SAVEPOINT ${USER_TX_SAVEPOINT}; RELEASE SAVEPOINT ${USER_TX_SAVEPOINT}`;
    }
    // A COMMIT/ROLLBACK with no open block does nothing (Postgres only warns), so it is dropped.
    const lead = /^\s*/.exec(text)![0].length;
    out += sql.slice(last, s.start + lead) + repl;
    last = s.end;
    changed = true;
  }
  return { sql: changed ? out + sql.slice(last) : sql, changed };
}
