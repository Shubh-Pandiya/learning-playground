// IDE-style bracket and quote pairing for the textarea code editor. Pure functions so the rules are
// unit-testable; CodeEditor applies the returned edit through execCommand to keep native undo/redo.

/** Replace [from, to) with `text` (null = no text change) and then select `sel`. */
export interface Edit {
  from: number;
  to: number;
  text: string | null;
  sel: [number, number];
}

const OPEN: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const CLOSE: Record<string, string> = { ')': '(', ']': '[', '}': '{' };
const QUOTES = new Set(['"', "'"]);
// A pair is only inserted when the caret is followed by nothing, whitespace or punctuation that ends an
// expression; before a word the user is usually wrapping existing code by hand.
const PAIR_BEFORE = /^(?:$|[\s)\]},;:])/;

interface Ctx {
  str: string | null;
  comment: boolean;
}

/** Whether the end of `before` (text on the caret's line, up to the caret) is inside a string or comment. */
export function scanLine(before: string, lang: string): Ctx {
  let str: string | null = null;
  let block = false;
  for (let i = 0; i < before.length; i++) {
    const c = before[i];
    if (block) {
      if (c === '*' && before[i + 1] === '/') {
        block = false;
        i++;
      }
    } else if (str) {
      if (c === '\\') i++;
      else if (c === str) str = null;
    } else if (lang === 'python' ? c === '#' : c === '/' && before[i + 1] === '/') {
      return { str: null, comment: true };
    } else if (lang !== 'python' && c === '/' && before[i + 1] === '*') {
      block = true;
      i++;
    } else if (QUOTES.has(c)) {
      str = c;
    }
  }
  return { str, comment: block };
}

const oddBackslashes = (before: string) => (/\\+$/.exec(before)?.[0].length ?? 0) % 2 === 1;

/** Letters that may legally prefix a string literal (r"", f'', u8"", L'x'…). */
function isStringPrefix(before: string, lang: string): boolean {
  const re =
    lang === 'python'
      ? /(?:^|[^\w])(?:[rRbBfFuU]|[rR][bBfF]|[bBfF][rR])$/
      : lang === 'cpp'
        ? /(?:^|[^\w])(?:u8|[LuUR]|u8R|[LuU]R)$/
        : /$^/;
  return re.test(before);
}

/**
 * The edit for typing `key` with selection [s, e) in `value`, or null to let the browser type normally.
 * `lang` is the Prism language id (python / java / cpp).
 */
export function autoPair(value: string, s: number, e: number, key: string, lang: string): Edit | null {
  const isOpen = key in OPEN;
  const isQuote = QUOTES.has(key);
  if (!isOpen && !isQuote && !(key in CLOSE)) return null;

  if (s !== e) {
    if (!isOpen && !isQuote) return null;
    const close = isOpen ? OPEN[key] : key;
    return { from: s, to: e, text: key + value.slice(s, e) + close, sel: [s + 1, e + 1] };
  }

  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  const lineEnd = value.indexOf('\n', s);
  const before = value.slice(lineStart, s);
  const after = value.slice(s, lineEnd === -1 ? value.length : lineEnd);
  const next = value[s] ?? '';
  const ctx = scanLine(before, lang);
  if (oddBackslashes(before)) return null; // the user is escaping this character

  if (key in CLOSE) {
    if (next !== key) return null;
    // Type over the closer unless the line still has unclosed openers that need this one.
    const line = before + after;
    const opens = line.split(CLOSE[key]).length - 1;
    const closes = line.split(key).length - 1;
    return opens > closes ? null : { from: s, to: s, text: null, sel: [s + 1, s + 1] };
  }

  if (ctx.comment) return null;

  if (isOpen) {
    if (ctx.str || !PAIR_BEFORE.test(after)) return null;
    return { from: s, to: s, text: key + OPEN[key], sel: [s + 1, s + 1] };
  }

  // Quotes
  if (ctx.str === key) return next === key ? { from: s, to: s, text: null, sel: [s + 1, s + 1] } : null;
  if (ctx.str) return null; // e.g. an apostrophe inside "…"
  if (before.endsWith(key + key)) return null; // third quote of a Python """docstring"""
  if (/\w$/.test(before) && !isStringPrefix(before, lang)) return null; // don't, it's, x'
  if (!PAIR_BEFORE.test(after)) return null;
  return { from: s, to: s, text: key + key, sel: [s + 1, s + 1] };
}

/** Backspace inside an empty pair, `(|)` or `"|"`, deletes both halves. */
export function deletePair(value: string, s: number, e: number, lang: string): Edit | null {
  if (s !== e || s === 0) return null;
  const a = value[s - 1];
  const b = value[s];
  const pair = (a in OPEN && OPEN[a] === b) || (QUOTES.has(a) && a === b);
  if (!pair) return null;
  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  const before = value.slice(lineStart, s - 1);
  const ctx = scanLine(before, lang);
  if (ctx.comment || oddBackslashes(before)) return null;
  // For quotes, `a` must open a string; in "x"|"y" it closes one, so only one character goes.
  if (QUOTES.has(a) && ctx.str) return null;
  return { from: s - 1, to: s + 1, text: '', sel: [s - 1, s - 1] };
}
