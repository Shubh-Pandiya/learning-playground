// Static guard: interactive elements must not be nested (<a>/<Link> containing a <button>/<Button>, or vice versa).
// Style links as buttons with `buttonClass()` from './Button' instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const LINKS = ['a', 'Link', 'NavLink'];
const BUTTONS = ['button', 'Button', 'RevealButton', 'ResetProgressButton'];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith('.tsx') ? [p] : [];
  });
}

/** Index just past the `>` closing the tag that starts at `i`, skipping `{…}` expressions and strings. */
function tagEnd(s: string, i: number): { end: number; selfClosing: boolean } {
  let depth = 0;
  let quote = '';
  for (let j = i + 1; j < s.length; j++) {
    const ch = s[j];
    if (quote) {
      if (ch === quote && s[j - 1] !== '\\') quote = '';
    } else if (ch === '"' || ch === "'" || ch === '`') quote = ch;
    else if (ch === '{') depth++;
    else if (ch === '}') depth--;
    else if (ch === '>' && depth === 0) return { end: j + 1, selfClosing: s[j - 1] === '/' };
  }
  return { end: s.length, selfClosing: true };
}

/** Body between the opening tag at `i` and its matching close tag (same name), or '' if self-closing. */
function body(s: string, i: number, name: string): string {
  const { end, selfClosing } = tagEnd(s, i);
  if (selfClosing) return '';
  const re = new RegExp(`<${name}(?=[\\s>/])|</${name}>`, 'g');
  re.lastIndex = end;
  let depth = 1;
  for (let m = re.exec(s); m; m = re.exec(s)) {
    if (m[0].startsWith('</')) {
      if (--depth === 0) return s.slice(end, m.index);
    } else if (!tagEnd(s, m.index).selfClosing) depth++;
  }
  return s.slice(end);
}

export function findNested(code: string): { line: number; outer: string; inner: string }[] {
  // Blank out comments (keeping line numbers) so prose like "never nest a <Button> in a <Link>" isn't flagged.
  const source = code.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/^\s*\/\/.*$/gm, '');
  const hits: { line: number; outer: string; inner: string }[] = [];
  const check = (outers: string[], inners: string[]) => {
    const re = new RegExp(`<(${outers.join('|')})(?=[\\s>])`, 'g');
    const innerRe = new RegExp(`<(${inners.join('|')})(?=[\\s>/])`);
    for (let m = re.exec(source); m; m = re.exec(source)) {
      const inner = innerRe.exec(body(source, m.index, m[1]));
      if (inner) hits.push({ line: source.slice(0, m.index).split('\n').length, outer: m[1], inner: inner[1] });
    }
  };
  check(LINKS, BUTTONS);
  check(BUTTONS, LINKS);
  return hits;
}

test('scanner detects nesting in both directions and ignores siblings', () => {
  assert.equal(findNested(`<Link to="/x" className={a > b ? 'p' : 'q'}>\n  <Button>Go</Button>\n</Link>`).length, 1);
  assert.equal(findNested(`<Button onClick={() => go()}><a href="#">x</a></Button>`).length, 1);
  assert.equal(findNested(`<Link to="/x" className={buttonClass('primary')}>Go</Link>\n<Button>ok</Button>`).length, 0);
  assert.equal(findNested(`<Link to="/x" />\n<Button>ok</Button>`).length, 0);
  assert.equal(findNested(`/** Never <Link><Button/></Link>. */\n{/* <a><button>x</button></a> */}`).length, 0);
});

test('no <a>/<Link> wraps a button and no button wraps a link', () => {
  const found = files(SRC).flatMap((f) =>
    findNested(readFileSync(f, 'utf8')).map((h) => `${relative(SRC, f)}:${h.line} <${h.outer}> contains <${h.inner}>`),
  );
  assert.deepEqual(found, []);
});
