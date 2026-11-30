// Judge specs for Tries. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { anyOrder } from '../check.ts';
import { designOps, type Rng } from '../rng.ts';

type Ops = [string[], unknown[][]];
type Call = [string, ...unknown[]];

interface TNode {
  ch: Map<string, TNode>;
  end: boolean;
}
const tnode = (): TNode => ({ ch: new Map(), end: false });

const isLower = (s: unknown, lo: number, hi: number, alphabet = /^[a-z]+$/) =>
  typeof s === 'string' && s.length >= lo && s.length <= hi && alphabet.test(s);

/** Random word over a small alphabet, or a prefix/extension of an already used word. */
function wordish(r: Rng, used: string[], alphabet: string, maxLen: number): string {
  if (used.length && r.bool(0.6)) {
    const w = r.pick(used);
    const k = r.int(0, 2);
    if (k === 0) return w;
    if (k === 1) return w.slice(0, r.int(1, w.length));
    return (w + r.str(r.int(1, 2), alphabet)).slice(0, maxLen);
  }
  return r.str(r.int(1, maxLen), alphabet);
}

// ---------------------------------------------------------------- Implement Trie (design)

function trieRun([ops, args]: Ops, o: { searchIsPrefix?: boolean; prefixNeedsEnd?: boolean; endOnParent?: boolean; endOnlyIfNew?: boolean } = {}) {
  const root = tnode();
  const walk = (w: string) => {
    let cur: TNode | undefined = root;
    for (const c of w) {
      cur = cur.ch.get(c);
      if (!cur) return undefined;
    }
    return cur;
  };
  const out: (boolean | null)[] = [null];
  for (let k = 1; k < ops.length; k++) {
    const w = args[k][0] as string;
    if (ops[k] === 'insert') {
      let cur = root;
      let created = false;
      let parent = root;
      for (const c of w) {
        if (!cur.ch.has(c)) {
          cur.ch.set(c, tnode());
          created = true;
        }
        parent = cur;
        cur = cur.ch.get(c)!;
      }
      if (o.endOnParent) parent.end = true;
      else if (!o.endOnlyIfNew || created) cur.end = true;
      out.push(null);
    } else if (ops[k] === 'search') {
      const n = walk(w);
      out.push(!!n && (o.searchIsPrefix || n.end));
    } else {
      const n = walk(w);
      out.push(!!n && (!o.prefixNeedsEnd || n.end));
    }
  }
  return out;
}

function trieOps(r: Rng, n: number, alphabet: string, maxLen: number): Ops {
  const used: string[] = [];
  const calls: Call[] = [];
  for (let i = 0; i < n; i++) {
    const w = wordish(r, used, alphabet, maxLen);
    const op = i === 0 ? 'insert' : r.pick(['insert', 'search', 'search', 'startsWith']);
    if (op === 'insert') used.push(w);
    calls.push([op, w]);
  }
  return designOps('Trie', [], calls);
}

const trie: JudgeSpec = {
  id: 'implement-trie-prefix-tree',
  sig: {
    kind: 'design',
    cls: 'Trie',
    ctor: [],
    methods: [
      { name: 'insert', params: [{ name: 'word', type: 'string' }], ret: 'void' },
      { name: 'search', params: [{ name: 'word', type: 'string' }], ret: 'bool' },
      { name: 'startsWith', params: [{ name: 'prefix', type: 'string' }], ret: 'bool' },
    ],
  },
  fromInput: (x) => designOps('Trie', [], x.ops),
  ref: (ops: string[], args: unknown[][]) => trieRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'Trie' || ops.length !== args.length || (args[0] as unknown[]).length) return 'starts with the constructor';
    if (ops.length - 1 > 3e4) return 'at most 3·10⁴ calls';
    for (let k = 1; k < ops.length; k++) {
      if (!['insert', 'search', 'startsWith'].includes(ops[k]) || args[k].length !== 1) return 'insert / search / startsWith with one string';
      if (!isLower(args[k][0], 1, 2000)) return '1 ≤ length ≤ 2000, lowercase letters only';
    }
    return null;
  },
  cases: [
    { args: designOps('Trie', [], [['search', 'a'], ['startsWith', 'a']]), note: 'empty trie' },
    { args: designOps('Trie', [], [['insert', 'a'], ['search', 'a'], ['startsWith', 'a'], ['search', 'aa']]), note: 'single-letter word' },
    { args: designOps('Trie', [], [['insert', 'apple'], ['search', 'appl'], ['startsWith', 'apple'], ['startsWith', 'apples']]), note: 'whole word is its own prefix; longer prefix is not' },
    { args: designOps('Trie', [], [['insert', 'apple'], ['insert', 'app'], ['search', 'app'], ['search', 'ap']]), note: 'inserting a word that is already a path' },
    { args: designOps('Trie', [], [['insert', 'ab'], ['insert', 'ab'], ['search', 'ab'], ['search', 'a'], ['startsWith', 'b']]), note: 'duplicate insert' },
  ],
  gen: (r, i) => (i < 50 ? trieOps(r, r.int(2, 12), r.pick(['ab', 'abc']), 4) : trieOps(r, r.int(10, 200), r.pick(['ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']), r.int(3, 10))),
  stress: [
    { note: '3·10⁴ calls with words of up to 100 letters', make: (r) => trieOps(r, 3e4, 'abcd', 100) },
    {
      note: 'words of 2000 letters',
      make: (r) => {
        const base = r.str(2000, 'ab');
        return designOps('Trie', [], [
          ['insert', base],
          ['insert', base.slice(0, 1999) + (base[1999] === 'a' ? 'b' : 'a')],
          ['search', base],
          ['search', base.slice(0, 1999)],
          ['startsWith', base.slice(0, 1999)],
          ['insert', base.slice(0, 1000)],
          ['search', base.slice(0, 1000)],
        ]);
      },
    },
  ],
  mutants: [
    { name: 'search ignores the end-of-word flag', kind: 'logic', fn: (ops: string[], args: unknown[][]) => trieRun([ops, args], { searchIsPrefix: true }) },
    { name: 'startsWith also requires the end-of-word flag', kind: 'logic', fn: (ops: string[], args: unknown[][]) => trieRun([ops, args], { prefixNeedsEnd: true }) },
    { name: 'marks the end on the parent of the last node', kind: 'off-by-one', fn: (ops: string[], args: unknown[][]) => trieRun([ops, args], { endOnParent: true }) },
    { name: 'insert only marks the end when it created a new node', kind: 'edge', fn: (ops: string[], args: unknown[][]) => trieRun([ops, args], { endOnlyIfNew: true }) },
  ],
};

// ---------------------------------------------------------------- Design Add and Search Words (design)

function wdRun([ops, args]: Ops, o: { dotFirstOnly?: boolean; noEnd?: boolean; dotLiteral?: boolean; dotFallsThrough?: boolean } = {}) {
  const root = tnode();
  const dfs = (w: string, j: number, node: TNode): boolean => {
    let cur = node;
    for (let i = j; i < w.length; i++) {
      const c = w[i];
      if (c === '.' && !o.dotLiteral) {
        const kids = [...cur.ch.values()];
        for (const child of o.dotFirstOnly ? kids.slice(0, 1) : kids) if (dfs(w, i + 1, child)) return true;
        if (!o.dotFallsThrough) return false;
      } else {
        const nx = cur.ch.get(c);
        if (!nx) return false;
        cur = nx;
      }
    }
    return o.noEnd || cur.end;
  };
  const out: (boolean | null)[] = [null];
  for (let k = 1; k < ops.length; k++) {
    const w = args[k][0] as string;
    if (ops[k] === 'addWord') {
      let cur = root;
      for (const c of w) {
        if (!cur.ch.has(c)) cur.ch.set(c, tnode());
        cur = cur.ch.get(c)!;
      }
      cur.end = true;
      out.push(null);
    } else out.push(dfs(w, 0, root));
  }
  return out;
}

function dotted(r: Rng, w: string, front = false): string {
  const s = w.split('');
  const dots = r.int(0, Math.min(2, s.length));
  for (let d = 0; d < dots; d++) s[front ? d : r.int(0, s.length - 1)] = '.';
  return s.join('');
}

function wdOps(r: Rng, n: number, alphabet: string, maxLen: number, frontDots = false): Ops {
  const used: string[] = [];
  const calls: Call[] = [];
  for (let i = 0; i < n; i++) {
    const w = wordish(r, used, alphabet, maxLen);
    if (i === 0 || r.bool(0.45)) {
      used.push(w);
      calls.push(['addWord', w]);
    } else calls.push(['search', dotted(r, w, frontDots)]);
  }
  return designOps('WordDictionary', [], calls);
}

const wordDict: JudgeSpec = {
  id: 'design-add-and-search-words-data-structure',
  sig: {
    kind: 'design',
    cls: 'WordDictionary',
    ctor: [],
    methods: [
      { name: 'addWord', params: [{ name: 'word', type: 'string' }], ret: 'void' },
      { name: 'search', params: [{ name: 'word', type: 'string' }], ret: 'bool' },
    ],
  },
  fromInput: (x) => designOps('WordDictionary', [], x.ops),
  ref: (ops: string[], args: unknown[][]) => wdRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'WordDictionary' || ops.length !== args.length || (args[0] as unknown[]).length) return 'starts with the constructor';
    if (ops.length - 1 > 1e4) return 'at most 10⁴ calls';
    for (let k = 1; k < ops.length; k++) {
      const w = args[k][0];
      if (args[k].length !== 1) return 'one string argument';
      if (ops[k] === 'addWord' && isLower(w, 1, 25)) continue;
      if (ops[k] === 'search' && isLower(w, 1, 25, /^[a-z.]+$/) && (w as string).split('.').length - 1 <= 2) continue;
      return '1 ≤ length ≤ 25; addWord uses letters, search letters or at most 2 dots';
    }
    return null;
  },
  cases: [
    { args: designOps('WordDictionary', [], [['search', 'a'], ['search', '.']]), note: 'empty dictionary' },
    { args: designOps('WordDictionary', [], [['addWord', 'a'], ['search', '.a'], ['search', '.'], ['search', 'a.']]), note: 'a dot must consume exactly one letter' },
    { args: designOps('WordDictionary', [], [['addWord', 'abc'], ['search', 'ab'], ['search', '..'], ['search', '.b.']]), note: 'pattern matching only a prefix is false' },
    { args: designOps('WordDictionary', [], [['addWord', 'ax'], ['addWord', 'by'], ['search', '.y'], ['search', '.x']]), note: 'dot must try every child, not only the first' },
    { args: designOps('WordDictionary', [], [['addWord', 'ab'], ['search', 'a.'], ['search', '.b'], ['search', '.c']]), note: 'dot in each position' },
  ],
  gen: (r, i) => (i < 50 ? wdOps(r, r.int(2, 12), r.pick(['ab', 'abc']), 4) : wdOps(r, r.int(10, 200), r.pick(['ab', 'abc', 'abcdefghijklmnopqrstuvwxyz']), r.int(3, 10))),
  stress: [
    { note: '10⁴ calls, words of up to 25 letters, dots up front', make: (r) => wdOps(r, 1e4, 'abcdefghijklmnopqrstuvwxyz', 25, true) },
    { note: '10⁴ calls over a 3-letter alphabet', make: (r) => wdOps(r, 1e4, 'abc', 25) },
  ],
  mutants: [
    { name: 'a dot only follows the first child', kind: 'logic', fn: (ops: string[], args: unknown[][]) => wdRun([ops, args], { dotFirstOnly: true }) },
    { name: 'search ignores the end-of-word flag', kind: 'logic', fn: (ops: string[], args: unknown[][]) => wdRun([ops, args], { noEnd: true }) },
    { name: 'treats "." as an ordinary character', kind: 'logic', fn: (ops: string[], args: unknown[][]) => wdRun([ops, args], { dotLiteral: true }) },
    { name: 'no "return false" after trying the children of a dot (falls through)', kind: 'edge', fn: (ops: string[], args: unknown[][]) => wdRun([ops, args], { dotFallsThrough: true }) },
  ],
  solutions: {
    python: `class TrieNode:
    def __init__(self):
        self.children = {}
        self.endOfWord = False

class WordDictionary:
    def __init__(self):
        self.root = TrieNode()
    def addWord(self, word):
        cur = self.root
        for c in word:
            if c not in cur.children:
                cur.children[c] = TrieNode()
            cur = cur.children[c]
        cur.endOfWord = True
    def search(self, word):
        def dfs(j, root):
            cur = root
            for i in range(j, len(word)):
                c = word[i]
                if c == ".":
                    for child in cur.children.values():
                        if dfs(i + 1, child):
                            return True
                    return False
                else:
                    if c not in cur.children:
                        return False
                    cur = cur.children[c]
            return cur.endOfWord
        return dfs(0, self.root)
`,
  },
};

// ---------------------------------------------------------------- Word Search II

interface WNode {
  ch: Map<string, WNode>;
  word: string | null;
}

function wsRun(board: string[][], words: string[], o: { reuse?: boolean; dupes?: boolean; stopAtWord?: boolean; twoDirs?: boolean } = {}) {
  const root: WNode = { ch: new Map(), word: null };
  for (const w of words) {
    let cur = root;
    for (const c of w) {
      if (!cur.ch.has(c)) cur.ch.set(c, { ch: new Map(), word: null });
      cur = cur.ch.get(c)!;
    }
    cur.word = w;
  }
  const m = board.length;
  const n = board[0].length;
  const seen = board.map((row) => row.map(() => false));
  const out: string[] = [];
  const dirs = o.twoDirs ? [[1, 0], [0, 1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const dfs = (r: number, c: number, node: WNode) => {
    if (r < 0 || c < 0 || r >= m || c >= n || (!o.reuse && seen[r][c])) return;
    const nx = node.ch.get(board[r][c]);
    if (!nx) return;
    if (nx.word !== null) {
      out.push(nx.word);
      if (!o.dupes) nx.word = null;
      if (o.stopAtWord) return;
    }
    seen[r][c] = true;
    for (const [dr, dc] of dirs) dfs(r + dr, c + dc, nx);
    seen[r][c] = false;
    if (!o.dupes && !o.reuse && nx.word === null && nx.ch.size === 0) node.ch.delete(board[r][c]);
  };
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) dfs(r, c, root);
  return out;
}

const randBoard = (r: Rng, m: number, n: number, alphabet: string) => Array.from({ length: m }, () => r.str(n, alphabet).split(''));

/** A word traced along a random self-avoiding path on the board (so it is findable). */
function pathWord(r: Rng, board: string[][], len: number): string {
  const m = board.length;
  const n = board[0].length;
  let rr = r.int(0, m - 1);
  let cc = r.int(0, n - 1);
  const seen = new Set([rr * n + cc]);
  let w = board[rr][cc];
  while (w.length < len) {
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [rr + a, cc + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < m && b < n && !seen.has(a * n + b));
    if (!opts.length) break;
    [rr, cc] = r.pick(opts);
    seen.add(rr * n + cc);
    w += board[rr][cc];
  }
  return w;
}

function wsInput(r: Rng, m: number, n: number, alphabet: string, count: number, maxLen: number): [string[][], string[]] {
  const board = randBoard(r, m, n, alphabet);
  const words = new Set<string>();
  for (let tries = 0; words.size < count && tries < count * 5; tries++) {
    const len = r.int(1, maxLen);
    words.add(r.bool(0.5) ? pathWord(r, board, len) : r.str(len, alphabet));
  }
  return [board, [...words]];
}

const wordSearch2: JudgeSpec = {
  id: 'word-search-ii',
  sig: { kind: 'fn', fn: 'findWords', params: [{ name: 'board', type: 'char[][]' }, { name: 'words', type: 'string[]' }], ret: 'List<string>' },
  fromInput: (x) => [x.board, x.words],
  ref: (board: string[][], words: string[]) => wsRun(board, words),
  check: anyOrder,
  validate: (board: string[][], words: string[]) => {
    const m = board.length;
    if (m < 1 || m > 12) return '1 ≤ m ≤ 12';
    const n = board[0].length;
    if (n < 1 || n > 12 || board.some((row) => row.length !== n)) return '1 ≤ n ≤ 12, rectangular board';
    if (board.some((row) => row.some((c) => !isLower(c, 1, 1)))) return 'board cells are lowercase letters';
    if (words.length < 1 || words.length > 3e4) return '1 ≤ words.length ≤ 3·10⁴';
    if (words.some((w) => !isLower(w, 1, 10))) return '1 ≤ words[i].length ≤ 10, lowercase letters';
    return new Set(words).size === words.length ? null : 'words are unique';
  },
  cases: [
    { args: [[['a']], ['a', 'b', 'aa']], note: '1×1 board' },
    { args: [[['a', 'a']], ['aaa', 'aa', 'a']], note: 'a cell cannot be used twice' },
    { args: [[['a', 'b'], ['c', 'd']], ['aba', 'abdc', 'acdb', 'ab', 'dcab']], note: 'reuse not allowed; paths in every direction' },
    { args: [[['a', 'b'], ['a', 'b']], ['ab', 'ba', 'bb']], note: 'word reachable along several paths is listed once' },
    { args: [[['o', 'a', 't', 'h']], ['oath', 'oat', 'oa', 'htao']], note: 'nested words and a right-to-left path' },
    { args: [[['a'], ['b'], ['c']], ['cba', 'abc', 'ac']], note: 'single column, upward path' },
  ],
  gen: (r, i) => (i < 50 ? wsInput(r, r.int(1, 4), r.int(1, 4), r.pick(['ab', 'abc']), r.int(1, 8), 5) : wsInput(r, r.int(1, 12), r.int(1, 12), r.pick(['abc', 'abcde', 'abcdefghijklmnopqrstuvwxyz']), r.int(5, 200), 10)),
  stress: [
    { note: '12×12 board, 3·10⁴ words', make: (r) => wsInput(r, 12, 12, 'abcdefghijklmnopqrstuvwxyz', 3e4, 10) },
    {
      note: "12×12 board of 'a', words 'a' … 'aaaaaaaa' plus misses",
      make: () => [Array.from({ length: 12 }, () => Array(12).fill('a')), [...Array.from({ length: 8 }, (_, k) => 'a'.repeat(k + 1)), 'b', 'ab', 'aaaab']],
    },
  ],
  mutants: [
    { name: 'does not mark cells as visited (reuses letters)', kind: 'logic', fn: (b: string[][], w: string[]) => wsRun(b, w, { reuse: true }) },
    { name: 'collects results in a list, so a word found twice is listed twice', kind: 'duplicate', fn: (b: string[][], w: string[]) => wsRun(b, w, { dupes: true }) },
    { name: 'stops exploring once a word is found (misses longer words)', kind: 'edge', fn: (b: string[][], w: string[]) => wsRun(b, w, { stopAtWord: true }) },
    { name: 'only explores down and right', kind: 'logic', fn: (b: string[][], w: string[]) => wsRun(b, w, { twoDirs: true }) },
  ],
  solutions: {
    python: `class TrieNode:
    def __init__(self):
        self.children = {}
        self.isWord = False
    def addWord(self, word):
        cur = self
        for c in word:
            if c not in cur.children:
                cur.children[c] = TrieNode()
            cur = cur.children[c]
        cur.isWord = True

def findWords(board, words):
    root = TrieNode()
    for w in words:
        root.addWord(w)
    ROWS, COLS = len(board), len(board[0])
    res, visit = set(), set()
    def dfs(r, c, node, word):
        if (r < 0 or c < 0 or r == ROWS or c == COLS or (r, c) in visit):
            return
        if board[r][c] not in node.children:
            return
        visit.add((r, c))
        node = node.children[board[r][c]]
        word += board[r][c]
        if node.isWord:
            res.add(word)
        dfs(r + 1, c, node, word)
        dfs(r - 1, c, node, word)
        dfs(r, c + 1, node, word)
        dfs(r, c - 1, node, word)
        visit.remove((r, c))
    for r in range(ROWS):
        for c in range(COLS):
            dfs(r, c, root, "")
    return list(res)
`,
  },
};

export const specs: JudgeSpec[] = [trie, wordDict, wordSearch2];
