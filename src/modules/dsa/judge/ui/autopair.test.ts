import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoPair, deletePair, type Edit } from './autopair.ts';

// `|` marks the caret and `«…»` a selection; returns the result in the same notation (null = typed normally).
function parse(src: string): [string, number, number] {
  const sel = /«(.*?)»/s.exec(src);
  if (sel) return [src.replace(/[«»]/g, ''), sel.index, sel.index + sel[1].length];
  const i = src.indexOf('|');
  return [src.replace('|', ''), i, i];
}
function show(v: string, edit: Edit | null): string | null {
  if (!edit) return null;
  const out = edit.text === null ? v : v.slice(0, edit.from) + edit.text + v.slice(edit.to);
  const [a, b] = edit.sel;
  return a === b ? out.slice(0, a) + '|' + out.slice(a) : out.slice(0, a) + '«' + out.slice(a, b) + '»' + out.slice(b);
}
const type = (src: string, key: string, lang = 'python') => {
  const [v, s, e] = parse(src);
  return show(v, autoPair(v, s, e, key, lang));
};
const back = (src: string, lang = 'python') => {
  const [v, s, e] = parse(src);
  return show(v, deletePair(v, s, e, lang));
};

test('opening brackets insert a pair at end of line, before whitespace or a closer', () => {
  assert.equal(type('print|', '('), 'print(|)');
  assert.equal(type('x = |', '['), 'x = [|]');
  assert.equal(type('f(|)', '['), 'f([|])');
  assert.equal(type('if (x) |\n}', '{', 'java'), 'if (x) {|}\n}');
  assert.equal(type('a = |, b', '{', 'cpp'), 'a = {|}, b');
});

test('opening brackets type normally before a word, inside strings and in comments', () => {
  assert.equal(type('|foo', '('), null);
  assert.equal(type('s = "a|"', '('), null);
  assert.equal(type('# note |', '('), null);
  assert.equal(type('// note |', '(', 'java'), null);
  assert.equal(type('/* note |', '(', 'cpp'), null);
  assert.equal(type('/* x */ f|', '(', 'cpp'), '/* x */ f(|)');
});

test('a selection is wrapped and stays selected', () => {
  assert.equal(type('x = «a + b»', '('), 'x = («a + b»)');
  assert.equal(type('«name»', '"'), '"«name»"');
  assert.equal(type('«it»', "'", 'java'), "'«it»'");
  assert.equal(type('«a\nb»', '{', 'cpp'), '{«a\nb»}');
});

test('typing a closer before the same closer moves over it', () => {
  assert.equal(type('f(x|)', ')'), 'f(x)|');
  assert.equal(type('f(g(x|))', ')'), 'f(g(x)|)');
  assert.equal(type('    |}', '}', 'java'), '    }|');
  assert.equal(type('a[i|]', ']', 'cpp'), 'a[i]|');
});

test('a closer is inserted when the line still needs it, or when the next char differs', () => {
  assert.equal(type('print(f(x|)', ')'), null);
  assert.equal(type('f(x|]', ')'), null);
});

test('quotes pair, skip over their closer and respect escapes', () => {
  assert.equal(type('s = |', '"'), 's = "|"');
  assert.equal(type("s = |", "'"), "s = '|'");
  assert.equal(type('s = "abc|"', '"'), 's = "abc"|');
  assert.equal(type('s = "a\\|"', '"'), null); // escaped quote inside a string
  assert.equal(type('s = \\|', '"', 'java'), null);
  assert.equal(type("char c = '\\|'", "'", 'java'), null);
});

test('quotes do not pair inside words, other strings, comments or before words', () => {
  assert.equal(type('# don|', "'"), null);
  assert.equal(type('s = "don|"', "'"), null);
  assert.equal(type('don|', "'"), null);
  assert.equal(type('|abc', '"'), null);
  assert.equal(type('s = "abc|', '"'), null); // closes an open string
});

test('string prefixes and Python docstrings', () => {
  assert.equal(type('s = f|', '"'), 's = f"|"');
  assert.equal(type('p = rb|', "'"), "p = rb'|'");
  assert.equal(type('auto s = u8|', '"', 'cpp'), 'auto s = u8"|"');
  assert.equal(type('    ""|', '"'), null); // third quote of """
});

test('backspace inside an empty pair deletes both halves', () => {
  assert.equal(back('f(|)'), 'f|');
  assert.equal(back('x = [|]'), 'x = |');
  assert.equal(back('{|}', 'java'), '|');
  assert.equal(back('s = "|"'), 's = |');
  assert.equal(back("c = '|'", 'cpp'), 'c = |');
});

test('backspace removes one character outside empty pairs', () => {
  assert.equal(back('f(x|)'), null);
  assert.equal(back('print("a"|"b")'), null); // the quote closes "a"
  assert.equal(back('(|]'), null);
  assert.equal(back('f«()»'), null); // a selection is deleted normally
  assert.equal(back('# (|)'), null);
});
