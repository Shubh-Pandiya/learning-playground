import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  subsets: {
    description:
      'You are given an integer array `nums` whose elements are all different. Return every possible subset of `nums` — the full power set.\n\n' +
      'The empty subset and the whole array both count as subsets. The answer must not contain the same subset twice, and the subsets (and the elements inside each subset) may be returned in any order.',
    input: '`nums`: array of distinct integers.',
    output: 'A list of all subsets, each a list of integers. Any order is accepted, both for the list and within each subset.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10', key: true, note: 'The output alone has 2ⁿ ≤ 1024 entries — producing every one is expected; n is tiny on purpose.' },
      { text: '-10 ≤ nums[i] ≤ 10' },
      { text: 'All values in `nums` are unique.', key: true, note: 'No two subsets can collide, so nothing needs de-duplicating.' },
    ],
    examples: [
      {
        input: 'nums = [1,2,3]',
        output: '[[],[1],[2],[1,2],[3],[1,3],[2,3],[1,2,3]]',
        explanation: 'Each of the 3 elements is either in or out of a subset, giving 2³ = 8 subsets, from the empty one up to the full array.',
        args: { nums: [1, 2, 3] },
        unordered: true,
      },
      {
        input: 'nums = [0]',
        output: '[[],[0]]',
        explanation: 'A single element gives two subsets: without it and with it.',
        args: { nums: [0] },
        unordered: true,
      },
    ],
    edgeCases: [
      'A single element — the answer is `[[], [x]]`.',
      'The empty subset `[]` must be included.',
      'Negative values and zero (`[-1, 0, 1]`).',
      'Maximum size n = 10 → exactly 1024 subsets.',
    ],
  },

  'combination-sum': {
    description:
      'You are given an array of distinct positive integers `candidates` and a positive integer `target`. Return every unique combination of candidates whose values add up to exactly `target`.\n\n' +
      'The same candidate may be picked any number of times. Two combinations are considered the same if they use each candidate the same number of times — so `[2,2,3]` and `[3,2,2]` are one combination and must appear only once.\n\n' +
      'The combinations may be returned in any order. The test data guarantees there are fewer than 150 unique combinations.',
    input: '`candidates`: array of distinct positive integers. `target`: positive integer.',
    output: 'A list of combinations (each a list of integers summing to `target`), with no duplicate combinations. Any order. Return `[]` if none exist.',
    constraints: [
      { text: '1 ≤ candidates.length ≤ 30' },
      { text: '2 ≤ candidates[i] ≤ 40, all values distinct', key: true, note: 'Every value is positive: a running total only grows, so once it passes `target` that line can be abandoned.' },
      { text: '1 ≤ target ≤ 40', key: true, note: 'A combination holds at most target / 2 = 20 numbers — the search depth is small.' },
      { text: 'Fewer than 150 unique combinations for the given input.', key: true, note: 'You are expected to list every answer explicitly, not just count them.' },
    ],
    examples: [
      {
        input: 'candidates = [2,3,6,7], target = 7',
        output: '[[2,2,3],[7]]',
        explanation: '2 + 2 + 3 = 7, using 2 twice, and 7 on its own equals 7. No other multiset of candidates reaches exactly 7.',
        args: { candidates: [2, 3, 6, 7], target: 7 },
        unordered: true,
      },
      {
        input: 'candidates = [2,3,5], target = 8',
        output: '[[2,2,2,2],[2,3,3],[3,5]]',
        explanation: '2+2+2+2, 2+3+3 and 3+5 all make 8. `[3,3,2]` would be the same as `[2,3,3]`, so it is not listed again.',
        args: { candidates: [2, 3, 5], target: 8 },
        unordered: true,
      },
      {
        input: 'candidates = [2], target = 1',
        output: '[]',
        explanation: 'The only candidate is already larger than the target, so no combination exists.',
        args: { candidates: [2], target: 1 },
        unordered: true,
      },
    ],
    edgeCases: [
      'Every candidate is larger than `target` → `[]`.',
      'Target equals a single candidate → that candidate alone is one answer.',
      'Re-ordering the same picks (`[2,3,2]` vs `[2,2,3]`) must not create a duplicate.',
      'One candidate reused many times (`[2]`, target 8 → `[[2,2,2,2]]`).',
    ],
  },

  permutations: {
    description:
      'You are given an array `nums` of distinct integers. Return every possible ordering (permutation) of its elements.\n\n' +
      'Each permutation uses every element exactly once. The permutations may be returned in any order.',
    input: '`nums`: array of distinct integers.',
    output: 'A list of all n! permutations, each a list of integers. The list may be in any order (each inner list is an ordering and must be exact).',
    constraints: [
      { text: '1 ≤ nums.length ≤ 6', key: true, note: 'n! ≤ 720 results — generating every arrangement is the whole job; n is tiny on purpose.' },
      { text: '-10 ≤ nums[i] ≤ 10' },
      { text: 'All integers in `nums` are unique.', key: true, note: 'Every arrangement is distinct, so no duplicate filtering is needed.' },
    ],
    examples: [
      {
        input: 'nums = [1,2,3]',
        output: '[[1,2,3],[1,3,2],[2,1,3],[2,3,1],[3,1,2],[3,2,1]]',
        explanation: '3 choices for the first slot, 2 for the second, 1 for the last: 3! = 6 orderings.',
        args: { nums: [1, 2, 3] },
        unordered: true,
      },
      {
        input: 'nums = [0,1]',
        output: '[[0,1],[1,0]]',
        explanation: 'Two elements can be arranged in 2 ways.',
        args: { nums: [0, 1] },
        unordered: true,
      },
      {
        input: 'nums = [1]',
        output: '[[1]]',
        explanation: 'A single element has exactly one arrangement.',
        args: { nums: [1] },
        unordered: true,
      },
    ],
    edgeCases: [
      'A single element → `[[x]]`.',
      'Negative values and zero.',
      'n = 6 → exactly 720 permutations.',
      'Each element must appear exactly once per permutation — never reused.',
    ],
  },

  'subsets-ii': {
    description:
      'You are given an integer array `nums` that may contain repeated values. Return every possible subset of `nums` (the power set).\n\n' +
      'The answer must not contain duplicate subsets: two subsets holding the same values with the same multiplicities count as one, regardless of which equal elements they came from. The subsets may be returned in any order.',
    input: '`nums`: array of integers, possibly with duplicates.',
    output: 'A list of all distinct subsets (each a list of integers), in any order. The empty subset is included.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10', key: true, note: 'At most 2¹⁰ = 1024 subsets — listing every one is affordable.' },
      { text: '-10 ≤ nums[i] ≤ 10' },
      { text: '`nums` may contain duplicates, but the answer must not.', key: true, note: 'Picking "the first 2" vs "the second 2" must not produce two copies of `[2]`. Ordering the input first makes equal values adjacent.' },
    ],
    examples: [
      {
        input: 'nums = [1,2,2]',
        output: '[[],[1],[1,2],[1,2,2],[2],[2,2]]',
        explanation: 'The two 2s are interchangeable, so a subset can hold zero, one or two of them: 2 choices for 1 × 3 choices for the 2s = 6 distinct subsets (not 2³ = 8).',
        args: { nums: [1, 2, 2] },
        unordered: true,
      },
      {
        input: 'nums = [0]',
        output: '[[],[0]]',
        explanation: 'A single element gives the empty subset and the subset containing it.',
        args: { nums: [0] },
        unordered: true,
      },
      {
        input: 'nums = [4,4,1]',
        output: '[[],[1],[1,4],[1,4,4],[4],[4,4]]',
        explanation: 'Duplicates do not have to be adjacent in the input. Values 1 (in/out) × 4 (0, 1 or 2 copies) give 6 distinct subsets.',
        args: { nums: [4, 4, 1] },
        unordered: true,
      },
    ],
    edgeCases: [
      'All elements equal (`[2,2,2]`) → `[[],[2],[2,2],[2,2,2]]`.',
      'No duplicates at all → behaves like plain Subsets (2ⁿ results).',
      'Duplicates scattered in the input (`[4,1,4]`).',
      'Negative duplicates (`[-1,-1,0]`).',
    ],
  },

  'combination-sum-ii': {
    description:
      'You are given an array `candidates` (which may contain repeated values) and an integer `target`. Return every unique combination of candidates that sums to exactly `target`.\n\n' +
      'Each position in `candidates` may be used at most once in a combination. Combinations are compared by their values, so the result must not contain the same combination twice even if it could be built from different positions holding equal values.\n\n' +
      'The combinations may be returned in any order.',
    input: '`candidates`: array of positive integers, possibly with duplicates. `target`: positive integer.',
    output: 'A list of distinct combinations (each a list of integers summing to `target`), in any order. Return `[]` if none exist.',
    constraints: [
      { text: '1 ≤ candidates.length ≤ 100' },
      { text: '1 ≤ candidates[i] ≤ 50', key: true, note: 'All values are positive — once a running total exceeds `target` it can never come back down.' },
      { text: '1 ≤ target ≤ 30', key: true, note: 'Small target: any valid combination is short, so the search stays shallow even with 100 candidates.' },
      { text: 'Duplicates in `candidates` are allowed; duplicate combinations in the answer are not.', key: true, note: 'Two equal values at different positions must not yield the same combination twice — ordering the input groups equal values together.' },
    ],
    examples: [
      {
        input: 'candidates = [10,1,2,7,6,1,5], target = 8',
        output: '[[1,1,6],[1,2,5],[1,7],[2,6]]',
        explanation: '1+1+6, 1+2+5, 1+7 and 2+6 all equal 8. `[1,7]` can be built with either of the two 1s, but it is listed only once. 1+1+6 uses both 1s, which is allowed because they are different positions.',
        args: { candidates: [10, 1, 2, 7, 6, 1, 5], target: 8 },
        unordered: true,
      },
      {
        input: 'candidates = [2,5,2,1,2], target = 5',
        output: '[[1,2,2],[5]]',
        explanation: '1 + 2 + 2 = 5 (two of the three 2s) and 5 alone. Using different pairs of 2s does not create new combinations.',
        args: { candidates: [2, 5, 2, 1, 2], target: 5 },
        unordered: true,
      },
    ],
    edgeCases: [
      'No combination reaches the target → `[]`.',
      'Many equal values (`[1,1,1,1]`, target 2) → only `[[1,1]]`.',
      'A single candidate equal to the target.',
      'A value larger than the target must never be used.',
    ],
  },

  'word-search': {
    description:
      'You are given an `m × n` grid of letters `board` and a string `word`. Return `true` if `word` can be spelled by a path through the grid, otherwise `false`.\n\n' +
      'The path starts at any cell and moves step by step to a horizontally or vertically adjacent cell (no diagonals). Consecutive letters of `word` must be on consecutive cells of the path. A single cell may not be used more than once within the same path.',
    input: '`board`: 2-D array of single-character strings (`m` rows × `n` columns). `word`: the string to look for.',
    output: '`true` if `word` exists in the grid as described, otherwise `false`.',
    constraints: [
      { text: '1 ≤ m, n ≤ 6', key: true, note: 'At most 36 cells — the grid is tiny, so exploring many candidate paths is affordable.' },
      { text: '1 ≤ word.length ≤ 15', key: true, note: 'From each cell there are at most 3 new directions per letter: roughly m·n·3^L paths in the worst case — fine only because the grid and word are small.' },
      { text: '`board` and `word` contain only uppercase and lowercase English letters (case-sensitive).' },
      { text: 'A cell cannot be reused within one path.', key: true, note: 'You need to know which cells the current path already occupies — and free them when that path is abandoned.' },
    ],
    examples: [
      {
        input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "ABCCED"',
        output: 'true',
        explanation: 'A(0,0) → B(0,1) → C(0,2) → C(1,2) → E(2,2) → D(2,1) spells the word using each cell once.',
        args: { board: [['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], word: 'ABCCED' },
      },
      {
        input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "SEE"',
        output: 'true',
        explanation: 'S(1,3) → E(2,3) → E(2,2).',
        args: { board: [['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], word: 'SEE' },
      },
      {
        input: 'board = [["A","B","C","E"],["S","F","C","S"],["A","D","E","E"]], word = "ABCB"',
        output: 'false',
        explanation: 'A → B → C works, but the only B next to that C is the B already used, and a cell cannot be visited twice.',
        args: { board: [['A', 'B', 'C', 'E'], ['S', 'F', 'C', 'S'], ['A', 'D', 'E', 'E']], word: 'ABCB' },
      },
    ],
    edgeCases: [
      'A 1×1 board with a 1-letter word (match and non-match).',
      'Word longer than the number of cells → always `false`.',
      'The path must turn back on itself and would need a cell twice (`"ABCB"`).',
      'Several starting cells share the first letter; only one leads to the word.',
      'Case matters: `"a"` does not match `"A"`.',
    ],
    followUp: 'Could you prune the search so it stays fast on a larger board?',
  },

  'palindrome-partitioning': {
    description:
      'You are given a string `s`. Split `s` into one or more contiguous, non-empty pieces so that every piece is a palindrome (reads the same forwards and backwards). Return every possible way to do this.\n\n' +
      'Each partition is a list of the pieces in their original left-to-right order; concatenating them gives back `s`. The partitions themselves may be returned in any order.',
    input: '`s`: a string of lowercase English letters.',
    output: 'A list of partitions; each partition is a list of palindromic strings whose concatenation is `s`. Partitions in any order.',
    constraints: [
      { text: '1 ≤ s.length ≤ 16', key: true, note: 'There are 2ⁿ⁻¹ ≤ 32 768 ways to cut the string — small enough to try them all; the limit is tiny on purpose.' },
      { text: '`s` contains only lowercase English letters.' },
      { text: 'Every piece must be a palindrome; you must return every partition, not count them.', key: true, note: 'The output itself can be exponential ("aaaa…" has 2ⁿ⁻¹ partitions) — every one has to be produced.' },
    ],
    examples: [
      {
        input: 's = "aab"',
        output: '[["a","a","b"],["aa","b"]]',
        explanation: 'Single letters are always palindromes, giving `["a","a","b"]`. "aa" is also a palindrome, giving `["aa","b"]`. "ab" and "aab" are not palindromes.',
        args: { s: 'aab' },
        unordered: true,
      },
      {
        input: 's = "a"',
        output: '[["a"]]',
        explanation: 'The only partition is the whole one-letter string.',
        args: { s: 'a' },
        unordered: true,
      },
      {
        input: 's = "aba"',
        output: '[["a","b","a"],["aba"]]',
        explanation: 'Either cut into single letters, or keep the whole string, which is itself a palindrome. "ab" and "ba" are not palindromes.',
        args: { s: 'aba' },
        unordered: true,
      },
    ],
    edgeCases: [
      'A single character → `[[s]]`.',
      'All characters equal (`"aaaa"`) — every cut is valid, 2ⁿ⁻¹ partitions.',
      'All characters different (`"abc"`) — only the all-single-letters split.',
      'The whole string is a palindrome — it must also appear as a one-piece partition.',
    ],
  },

  'letter-combinations-of-a-phone-number': {
    description:
      'You are given a string `digits` made of characters `2`–`9`. On a classic phone keypad each digit maps to letters: 2 → "abc", 3 → "def", 4 → "ghi", 5 → "jkl", 6 → "mno", 7 → "pqrs", 8 → "tuv", 9 → "wxyz".\n\n' +
      'Return every string that can be typed by choosing one letter for each digit, in the order the digits appear. If `digits` is empty, return an empty list. The strings may be returned in any order.',
    input: '`digits`: a string of digits from `2` to `9` (may be empty).',
    output: 'A list of all possible letter strings (each of length `digits.length`), in any order. `[]` when `digits` is empty.',
    constraints: [
      { text: '0 ≤ digits.length ≤ 4', key: true, note: 'At most 4⁴ = 256 results — the output is exponential in the length, so the length is kept tiny.' },
      { text: '`digits[i]` is a digit in the range `2`–`9`.' },
      { text: 'Digits 7 and 9 map to 4 letters; all others map to 3.', key: true, note: 'Total results = product of the letter counts per digit; every one must be produced.' },
    ],
    examples: [
      {
        input: 'digits = "23"',
        output: '["ad","ae","af","bd","be","bf","cd","ce","cf"]',
        explanation: '"2" gives a/b/c and "3" gives d/e/f; pairing every first letter with every second letter gives 3 × 3 = 9 strings.',
        args: { digits: '23' },
        unordered: true,
      },
      {
        input: 'digits = ""',
        output: '[]',
        explanation: 'No digits means no combinations — return an empty list, not `[""]`.',
        args: { digits: '' },
        unordered: true,
      },
      {
        input: 'digits = "2"',
        output: '["a","b","c"]',
        explanation: 'A single digit simply yields its letters.',
        args: { digits: '2' },
        unordered: true,
      },
    ],
    edgeCases: [
      'Empty input → `[]` (not `[""]`).',
      'Digits with 4 letters (`"79"` → 16 strings).',
      'Repeated digits (`"22"` → "aa", "ab", …).',
      'Maximum length 4 → up to 256 strings.',
    ],
  },

  'n-queens': {
    description:
      'Place `n` chess queens on an `n × n` board so that no two queens attack each other — no two may share a row, a column, or a diagonal (in either direction).\n\n' +
      'Return every distinct board configuration that achieves this. Each configuration is given as a list of `n` strings, one per row, where `\'Q\'` marks a queen and `\'.\'` an empty square. The configurations may be returned in any order.',
    input: '`n`: the board size and the number of queens to place.',
    output: 'A list of all valid boards; each board is a list of `n` strings of length `n` using `Q` and `.`. Any order. Return `[]` if no placement exists.',
    constraints: [
      { text: '1 ≤ n ≤ 9', key: true, note: 'Placing n queens freely is C(n², n) ways — far too many to test blindly — but n is tiny on purpose.' },
      { text: 'Exactly one queen per row and per column in any valid board.', key: true, note: 'Each row needs exactly one queen — you only ever choose a column for the next row.' },
      { text: 'Queens attack along both diagonals.', key: true, note: 'A diagonal is identified by `row − col` (one direction) or `row + col` (the other) — conflicts can be checked in O(1).' },
    ],
    examples: [
      {
        input: 'n = 4',
        output: '[[".Q..","...Q","Q...","..Q."],["..Q.","Q...","...Q",".Q.."]]',
        explanation: 'There are exactly two ways to place 4 non-attacking queens on a 4×4 board; they are mirror images of each other.',
        args: { n: 4 },
        unordered: true,
      },
      {
        input: 'n = 1',
        output: '[["Q"]]',
        explanation: 'A single queen on a 1×1 board attacks nothing.',
        args: { n: 1 },
        unordered: true,
      },
      {
        input: 'n = 3',
        output: '[]',
        explanation: 'On a 3×3 board any two queens in different rows and columns end up on a shared diagonal, so no valid board exists (the same is true for n = 2).',
        args: { n: 3 },
        unordered: true,
      },
    ],
    edgeCases: [
      'n = 1 → one board `["Q"]`.',
      'n = 2 and n = 3 → no solutions, return `[]`.',
      'Both diagonal directions must be checked, not just one.',
      'n = 8 → 92 solutions; n = 9 → 352.',
    ],
  },
};
