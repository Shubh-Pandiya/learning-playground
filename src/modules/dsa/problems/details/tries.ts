import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'implement-trie-prefix-tree': {
    description:
      'A trie (prefix tree) stores a set of strings so that whole words and prefixes can be looked up efficiently — the kind of structure behind autocomplete and spell checking.\n\n' +
      'Implement the `Trie` class:\n' +
      '- `Trie()` creates an empty structure.\n' +
      '- `insert(word)` adds the string `word`.\n' +
      '- `search(word)` returns `true` if `word` was inserted earlier as a complete word, otherwise `false`.\n' +
      '- `startsWith(prefix)` returns `true` if some previously inserted word begins with `prefix`, otherwise `false`.\n\n' +
      'Each operation should take time proportional to the length of its argument, independent of how many words are stored.',
    input:
      '`ops`: a list of operations applied in order to one `Trie`: `["insert", word]`, `["search", word]` or `["startsWith", prefix]`.',
    output: 'One entry per operation, in call order: `null` for `insert` (it returns nothing), and `true` / `false` for each `search` and `startsWith`.',
    constraints: [
      { text: '1 ≤ word.length, prefix.length ≤ 2000' },
      { text: 'word and prefix consist only of lowercase English letters.', key: true, note: 'Only 26 possible characters at each position.' },
      { text: 'At most 3·10⁴ calls to insert, search and startsWith in total.', key: true, note: 'Comparing a prefix against every stored word is O(words × length) per call — too slow; each call should cost O(length).' },
    ],
    examples: [
      {
        input: 'insert("apple"), search("apple"), search("app"), startsWith("app"), insert("app"), search("app")',
        output: '[null,true,false,true,null,true]',
        explanation: '"apple" is stored, so search("apple") is true. "app" is only a prefix of it, so search("app") is false while startsWith("app") is true. After inserting "app" as its own word, search("app") becomes true.',
        args: { ops: [['insert', 'apple'], ['search', 'apple'], ['search', 'app'], ['startsWith', 'app'], ['insert', 'app'], ['search', 'app']] },
      },
      {
        input: 'insert("car"), insert("cat"), insert("do"), startsWith("ca"), search("ca"), startsWith("dog")',
        output: '[null,null,null,true,false,false]',
        explanation: '"car" and "cat" both start with "ca", but "ca" was never inserted as a word. No stored word starts with "dog" — "do" is shorter than the prefix.',
        args: { ops: [['insert', 'car'], ['insert', 'cat'], ['insert', 'do'], ['startsWith', 'ca'], ['search', 'ca'], ['startsWith', 'dog']] },
      },
    ],
    edgeCases: [
      'A word that is a prefix of another (`"app"` vs `"apple"`) — `search` must distinguish them.',
      'A prefix longer than any stored word.',
      'Inserting the same word twice.',
      '`startsWith` with a full stored word returns true.',
    ],
  },

  'design-add-and-search-words-data-structure': {
    description:
      'Design a data structure that stores words and can tell whether a query matches any stored word, where the query may contain wildcards.\n\n' +
      'Implement a class with these operations:\n' +
      '- a constructor that creates an empty structure.\n' +
      '- `addWord(word)` stores `word`.\n' +
      '- `search(word)` returns `true` if some stored word matches `word`, otherwise `false`. The query may contain the character `.`, which matches any single letter. A match must have exactly the same length as the query.',
    input:
      '`ops`: a list of operations applied in order: `["addWord", word]` or `["search", pattern]`.',
    output: 'One entry per operation, in call order: `null` for `addWord` (it returns nothing), and `true` / `false` for each `search`.',
    constraints: [
      { text: '1 ≤ word.length ≤ 25' },
      { text: 'Words passed to addWord are lowercase English letters; search queries are lowercase letters or `.`.', key: true, note: 'Only 26 letters per position; a `.` can stand for any of them.' },
      { text: 'There are at most 2 dots in each search query.', key: true, note: 'The wildcards are few, so the number of alternatives to explore per query stays small.' },
      { text: 'At most 10⁴ calls to addWord and search in total.', key: true, note: 'Matching each query against every stored word is O(words × length) per call — up to ~10⁸ work overall.' },
    ],
    examples: [
      {
        input: 'addWord("bad"), addWord("dad"), addWord("mad"), search("pad"), search("bad"), search(".ad"), search("b..")',
        output: '[null,null,null,false,true,true,true]',
        explanation: '"pad" was never added. "bad" was. ".ad" matches "bad", "dad" and "mad". "b.." matches "bad".',
        args: { ops: [['addWord', 'bad'], ['addWord', 'dad'], ['addWord', 'mad'], ['search', 'pad'], ['search', 'bad'], ['search', '.ad'], ['search', 'b..']] },
      },
      {
        input: 'addWord("cat"), addWord("cow"), search("c.w"), search(".a."), search("c..t")',
        output: '[null,null,true,true,false]',
        explanation: '"c.w" matches "cow" (the dot is "o"). ".a." matches "cat". "c..t" has length 4, and no stored word has length 4.',
        args: { ops: [['addWord', 'cat'], ['addWord', 'cow'], ['search', 'c.w'], ['search', '.a.'], ['search', 'c..t']] },
      },
    ],
    edgeCases: [
      'A query made only of dots (`".."`) — true if any word has that length.',
      'A query that is a prefix of a stored word (`"ba"` vs `"bad"`) must be false.',
      'A dot whose first candidate letter leads nowhere but a later one matches.',
      'Searching before any word was added.',
    ],
  },

  'word-search-ii': {
    description:
      'You are given an `m x n` grid of lowercase letters `board` and a list of strings `words`. Return every word from the list that can be spelled on the board.\n\n' +
      'A word is spelled by a path of cells where each next cell is horizontally or vertically adjacent to the previous one. The same cell may not be used more than once within a single word.',
    input: '`board`: 2-D array of single lowercase letters. `words`: array of distinct lowercase words.',
    output: 'All words from `words` that can be formed on the board, each listed once, in any order.',
    constraints: [
      { text: 'm == board.length, n == board[i].length, 1 ≤ m, n ≤ 12', note: 'At most 144 cells, each with up to 4 neighbours.' },
      { text: '1 ≤ words.length ≤ 3·10⁴', key: true, note: 'Searching the board separately for each of 3·10⁴ words repeats almost the same work thousands of times — too slow.' },
      { text: '1 ≤ words[i].length ≤ 10', key: true, note: 'Short words: paths from any cell never need to go deeper than 10 steps.' },
      { text: 'board and words contain only lowercase English letters; all strings in words are unique.', key: true, note: 'Many words share starting letters — work done for a shared beginning could be reused.' },
    ],
    examples: [
      {
        input: 'board = [["o","a","a","n"],["e","t","a","e"],["i","h","k","r"],["i","f","l","v"]], words = ["oath","pea","eat","rain"]',
        output: '["eat","oath"]',
        explanation: '"oath" runs o(0,0) → a(0,1) → t(1,1) → h(2,1). "eat" runs e(1,3) → a(1,2) → t(1,1). There is no "p" on the board, and "rain" has no adjacent path.',
        args: {
          board: [['o', 'a', 'a', 'n'], ['e', 't', 'a', 'e'], ['i', 'h', 'k', 'r'], ['i', 'f', 'l', 'v']],
          words: ['oath', 'pea', 'eat', 'rain'],
        },
        unordered: true,
      },
      {
        input: 'board = [["a","b"],["c","d"]], words = ["abcb"]',
        output: '[]',
        explanation: 'Spelling "abcb" would need to step from "c" back to "b", but "c" (1,0) and "b" (0,1) are not adjacent — and reusing "b" is forbidden anyway.',
        args: { board: [['a', 'b'], ['c', 'd']], words: ['abcb'] },
        unordered: true,
      },
      {
        input: 'board = [["c","a","t"],["x","r","s"]], words = ["cat","cats","car","cart"]',
        output: '["cat","cats","car"]',
        explanation: '"cat" runs along the top row, and the "s" below "t" extends it to "cats". "car" turns down from "a"(0,1) to "r"(1,1). "cart" fails: "t"(0,2) is only diagonal to "r"(1,1), so it cannot follow it.',
        args: { board: [['c', 'a', 't'], ['x', 'r', 's']], words: ['cat', 'cats', 'car', 'cart'] },
        unordered: true,
      },
    ],
    edgeCases: [
      'A word that needs the same cell twice (`"aba"` on `[["a","b"]]`) must not be found.',
      'A word reachable along two different paths must be reported only once.',
      'Words that are prefixes of each other (`"cat"`, `"cats"`) — both can be answers.',
      'A 1 × 1 board.',
      'Words longer than the number of cells can never be formed.',
    ],
  },
};
