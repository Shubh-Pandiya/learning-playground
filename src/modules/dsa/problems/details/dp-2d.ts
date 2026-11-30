import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'unique-paths': {
    description:
      'A robot stands on the top-left cell of a grid with `m` rows and `n` columns. It wants to reach the bottom-right cell. On every move it may step exactly one cell to the right or exactly one cell down — never left, never up, never diagonally.\n\n' +
      'Return how many different routes take the robot from the top-left corner to the bottom-right corner. Two routes are different if their sequences of moves differ.',
    input: '`m`: number of rows (integer). `n`: number of columns (integer). The grid has no obstacles.',
    output: 'An integer: the number of distinct right/down routes from cell (0, 0) to cell (m − 1, n − 1).',
    constraints: [
      { text: '1 ≤ m, n ≤ 100', key: true, note: 'At most 10⁴ cells — touching each cell a constant number of times is cheap; enumerating routes one by one is astronomically slow.' },
      { text: 'The answer is guaranteed to be ≤ 2 · 10⁹.', note: 'Fits in a 32-bit signed integer — no big-number arithmetic needed.' },
      { text: 'Moves are only right or down.', key: true, note: 'A route can never revisit a cell, and each cell can only be entered from its upper or left neighbour.' },
    ],
    examples: [
      {
        input: 'm = 3, n = 7',
        output: '28',
        explanation: 'Any route consists of exactly 2 "down" moves and 6 "right" moves in some order; there are 28 distinct orderings of those 8 moves.',
        args: { m: 3, n: 7 },
      },
      {
        input: 'm = 3, n = 2',
        output: '3',
        explanation: 'The three routes are Right→Down→Down, Down→Right→Down and Down→Down→Right.',
        args: { m: 3, n: 2 },
      },
      {
        input: 'm = 1, n = 1',
        output: '1',
        explanation: 'The robot already stands on the target; the empty route counts as one route.',
        args: { m: 1, n: 1 },
      },
    ],
    edgeCases: [
      '1 × 1 grid — the answer is 1 (start equals finish).',
      'A single row or a single column — exactly one straight route.',
      'm and n swapped give the same answer (the grid is just transposed).',
      'Largest grids where the count approaches 2 · 10⁹ — watch for overflow in intermediate values.',
    ],
  },

  'longest-common-subsequence': {
    description:
      'You are given two strings `text1` and `text2`. Return the length of the longest string that is a subsequence of both. If they share no characters at all, return 0.\n\n' +
      'A subsequence of a string is what remains after deleting zero or more characters without changing the order of the characters that are kept. For example, `"ace"` is a subsequence of `"abcde"`, but `"aec"` is not. A common subsequence is one that is a subsequence of both strings.',
    input: '`text1`: string of lowercase English letters. `text2`: string of lowercase English letters.',
    output: 'An integer: the length of the longest common subsequence (0 if there is none).',
    constraints: [
      { text: '1 ≤ text1.length, text2.length ≤ 1000', key: true, note: 'len1 × len2 ≤ 10⁶ — one constant-time step per pair of positions fits easily; trying all 2¹⁰⁰⁰ subsequences does not.' },
      { text: 'Both strings contain only lowercase English letters.' },
      { text: 'Characters in a subsequence need not be adjacent, but their order must be preserved.', key: true, note: 'The answer for whole strings depends only on how much of each string you have already used.' },
    ],
    examples: [
      {
        input: 'text1 = "abcde", text2 = "ace"',
        output: '3',
        explanation: '"ace" can be read left-to-right in both strings (a…c…e in "abcde"), and no 4-letter string can, so the answer is 3.',
        args: { text1: 'abcde', text2: 'ace' },
      },
      {
        input: 'text1 = "abc", text2 = "abc"',
        output: '3',
        explanation: 'Identical strings: the whole string "abc" is common.',
        args: { text1: 'abc', text2: 'abc' },
      },
      {
        input: 'text1 = "abc", text2 = "def"',
        output: '0',
        explanation: 'The two strings share no character, so the only common subsequence is the empty one.',
        args: { text1: 'abc', text2: 'def' },
      },
    ],
    edgeCases: [
      'No common characters — answer 0.',
      'One string is a subsequence of the other — answer is the shorter length.',
      'Repeated characters (`"aaaa"` vs `"aa"`) — each character can be matched only once.',
      'Common characters that appear in opposite orders (`"ab"` vs `"ba"`) — only one of them can be used.',
    ],
  },

  'best-time-to-buy-and-sell-stock-with-cooldown': {
    description:
      'You are given an array `prices` where `prices[i]` is the price of a stock on day `i`. You may complete as many transactions (one buy followed later by one sell) as you like, subject to these rules:\n\n' +
      '- You can hold at most one share at a time — you must sell before you buy again.\n' +
      '- After you sell, you must skip the very next day: no buying on the day right after a sale (a one-day cooldown).\n\n' +
      'Return the maximum total profit you can achieve. Doing nothing is allowed and yields 0.',
    input: '`prices`: array of non-negative integers, `prices[i]` is the price on day `i`.',
    output: 'An integer: the maximum achievable profit (never negative).',
    constraints: [
      { text: '1 ≤ prices.length ≤ 5000', key: true, note: 'n² = 2.5 · 10⁷ is borderline; an O(n) pass with a few numbers per day is comfortable. Trying every buy/sell plan is exponential.' },
      { text: '0 ≤ prices[i] ≤ 1000' },
      { text: 'At most one share held at any moment; one-day cooldown after every sale.', key: true, note: 'On any day you are in one of only a handful of situations (holding, just sold, free) — what you may do tomorrow depends only on that.' },
    ],
    examples: [
      {
        input: 'prices = [1,2,3,0,2]',
        output: '3',
        explanation: 'Buy on day 0 (1), sell on day 1 (2) → +1; cool down on day 2; buy on day 3 (0), sell on day 4 (2) → +2. Total 3. Selling on day 2 at price 3 instead (+2) would make day 3 a cooldown day, so the cheap price 0 could not be used and the total would be only 2.',
        args: { prices: [1, 2, 3, 0, 2] },
      },
      {
        input: 'prices = [1]',
        output: '0',
        explanation: 'With a single day you cannot both buy and sell, so the best is to do nothing.',
        args: { prices: [1] },
      },
      {
        input: 'prices = [5,4,3,2]',
        output: '0',
        explanation: 'Prices only fall, so every transaction loses money; doing nothing is best.',
        args: { prices: [5, 4, 3, 2] },
      },
    ],
    edgeCases: [
      'Single day — profit 0.',
      'Strictly decreasing prices — profit 0.',
      'Strictly increasing prices — one long hold can beat many short trades because of the cooldown.',
      'Two profitable trades separated by exactly one day — the cooldown forbids buying the day right after selling.',
    ],
  },

  'coin-change-ii': {
    description:
      'You are given an integer `amount` and an array `coins` of distinct coin denominations. You have an unlimited number of coins of each denomination.\n\n' +
      'Return the number of different combinations of coins that add up to exactly `amount`. Combinations are unordered: `1+2+2` and `2+1+2` count as the same combination. If no combination works, return 0. Making an amount of 0 is possible in exactly one way (use no coins).',
    input: '`amount`: non-negative integer target. `coins`: array of distinct positive integers (the denominations).',
    output: 'An integer: the number of distinct multisets of coins whose values sum to `amount`. The answer fits in a signed 32-bit integer.',
    constraints: [
      { text: '1 ≤ coins.length ≤ 300', key: true },
      { text: '1 ≤ coins[i] ≤ 5000; all denominations are distinct' },
      { text: '0 ≤ amount ≤ 5000', key: true, note: 'The target is small enough to index an array by every amount 0…amount; coins × amount ≈ 1.5 · 10⁶ steps is fine.' },
      { text: 'Order does not matter and each coin may be reused any number of times.', key: true, note: 'Counting ordered sequences would over-count — fix an order in which denominations are considered.' },
      { text: 'The answer fits in a signed 32-bit integer.' },
    ],
    examples: [
      {
        input: 'amount = 5, coins = [1,2,5]',
        output: '4',
        explanation: 'The four combinations are 5, 2+2+1, 2+1+1+1 and 1+1+1+1+1.',
        args: { amount: 5, coins: [1, 2, 5] },
      },
      {
        input: 'amount = 3, coins = [2]',
        output: '0',
        explanation: 'Using only 2s you can make 0, 2, 4, … but never 3.',
        args: { amount: 3, coins: [2] },
      },
      {
        input: 'amount = 0, coins = [7]',
        output: '1',
        explanation: 'An amount of 0 is made by choosing no coins — exactly one (empty) combination.',
        args: { amount: 0, coins: [7] },
      },
    ],
    edgeCases: [
      '`amount = 0` — answer 1 (the empty combination).',
      'No combination possible (e.g. only even coins, odd amount) — answer 0.',
      'A single coin equal to the amount — exactly one way.',
      'Coins larger than the amount — they simply cannot be used.',
      'Make sure `1+2` and `2+1` are counted once, not twice.',
    ],
  },

  'target-sum': {
    description:
      'You are given an integer array `nums` and an integer `target`. Build an expression by writing either `+` or `-` in front of every number in `nums` (in the given order) and then concatenating them all. For example, with `nums = [2,1]` you could build `+2-1`, which evaluates to 1.\n\n' +
      'Return the number of different sign assignments whose expression evaluates to exactly `target`. Every number must receive a sign; two assignments are different if at least one position gets a different sign (even when the numbers are equal, or the number is 0).',
    input: '`nums`: array of non-negative integers. `target`: integer (may be negative).',
    output: 'An integer: how many of the 2ⁿ sign assignments evaluate to `target`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 20', key: true, note: '2²⁰ ≈ 10⁶ assignments — trying all of them is just about feasible, but there is a much smaller state space.' },
      { text: '0 ≤ nums[i] ≤ 1000' },
      { text: '0 ≤ sum(nums) ≤ 1000', key: true, note: 'Any running total lies in [−1000, 1000] — only ~2001 distinct values are possible at each position.' },
      { text: '-1000 ≤ target ≤ 1000' },
    ],
    examples: [
      {
        input: 'nums = [1,1,1,1,1], target = 3',
        output: '5',
        explanation: 'Exactly one of the five 1s must be negative (4 − 1 = 3), and there are 5 positions to choose for it: -1+1+1+1+1, +1-1+1+1+1, +1+1-1+1+1, +1+1+1-1+1, +1+1+1+1-1.',
        args: { nums: [1, 1, 1, 1, 1], target: 3 },
      },
      {
        input: 'nums = [1], target = 1',
        output: '1',
        explanation: 'Only `+1` gives 1; `-1` gives −1.',
        args: { nums: [1], target: 1 },
      },
      {
        input: 'nums = [1,2,1], target = 0',
        output: '2',
        explanation: '+1-2+1 = 0 and -1+2-1 = 0; the other six sign patterns give non-zero totals.',
        args: { nums: [1, 2, 1], target: 0 },
      },
    ],
    edgeCases: [
      '|target| greater than sum(nums) — answer 0 immediately.',
      'Zeros in `nums` — `+0` and `-0` are different assignments, so each zero doubles the count.',
      'Negative target — symmetric to the positive one.',
      'Parity mismatch: (sum + target) odd means no assignment can work.',
    ],
  },

  'interleaving-string': {
    description:
      'Given strings `s1`, `s2` and `s3`, decide whether `s3` can be produced by interleaving `s1` and `s2`.\n\n' +
      'An interleaving splits `s1` into pieces and `s2` into pieces, then alternates those pieces (starting with either string) to build `s3`. Equivalently: `s3` uses every character of `s1` and every character of `s2` exactly once, and the characters coming from `s1` appear in `s3` in their original order, as do the characters coming from `s2`. Each character of `s3` comes from exactly one of the two strings.',
    input: '`s1`, `s2`, `s3`: strings of lowercase English letters (any of them may be empty).',
    output: '`true` if `s3` is an interleaving of `s1` and `s2`, otherwise `false`.',
    constraints: [
      { text: '0 ≤ s1.length, s2.length ≤ 100', key: true, note: 'At most 101 × 101 ≈ 10⁴ combinations of "how much of s1 and of s2 is used" — tiny. Exploring every split is exponential.' },
      { text: '0 ≤ s3.length ≤ 200', key: true, note: 'If len(s3) ≠ len(s1) + len(s2) the answer is immediately false.' },
      { text: 's1, s2 and s3 consist of lowercase English letters.' },
      { text: 'When the next char of s3 matches the next char of both s1 and s2, either choice might be the one that works.', key: true, note: 'Committing to one source without looking further can fail.' },
    ],
    examples: [
      {
        input: 's1 = "aabcc", s2 = "dbbca", s3 = "aadbbcbcac"',
        output: 'true',
        explanation: 'Split s1 = "aa" + "bc" + "c" and s2 = "dbbc" + "a"; merging gives "aa" + "dbbc" + "bc" + "a" + "c" = "aadbbcbcac".',
        args: { s1: 'aabcc', s2: 'dbbca', s3: 'aadbbcbcac' },
      },
      {
        input: 's1 = "aabcc", s2 = "dbbca", s3 = "aadbbbaccc"',
        output: 'false',
        explanation: 'Lengths match (5 + 5 = 10), but no way of taking characters from the two strings in order produces this s3.',
        args: { s1: 'aabcc', s2: 'dbbca', s3: 'aadbbbaccc' },
      },
      {
        input: 's1 = "", s2 = "", s3 = ""',
        output: 'true',
        explanation: 'Interleaving two empty strings gives the empty string.',
        args: { s1: '', s2: '', s3: '' },
      },
    ],
    edgeCases: [
      'Length mismatch (`len(s1) + len(s2) ≠ len(s3)`) — false.',
      'One of `s1` / `s2` empty — then `s3` must equal the other one.',
      'Both sources offer the same character at some point (e.g. s1 = "aab", s2 = "axy") — the wrong pick dead-ends later.',
      'All three strings empty — true.',
    ],
    followUp: 'Could you solve it using only O(s2.length) additional memory?',
  },

  'longest-increasing-path-in-a-matrix': {
    description:
      'You are given an `m × n` matrix of integers. From any cell you may move to one of its four neighbours — up, down, left or right — but not diagonally and not outside the matrix.\n\n' +
      'A path is increasing if every step moves to a cell holding a strictly larger value. Return the number of cells in the longest increasing path. The path may start at any cell.',
    input: '`matrix`: m × n array of non-negative integers (rows of equal length).',
    output: 'An integer: the number of cells on the longest strictly increasing path (at least 1).',
    constraints: [
      { text: 'm == matrix.length, n == matrix[i].length', },
      { text: '1 ≤ m, n ≤ 200', key: true, note: 'Up to 4 · 10⁴ cells — work proportional to cells × 4 neighbours is fine; re-exploring paths from every start is exponential.' },
      { text: '0 ≤ matrix[i][j] ≤ 2³¹ − 1', note: 'Values can be large — you cannot index arrays by value.' },
      { text: 'Each step must go to a strictly larger value.', key: true, note: 'A path can never return to a cell it has visited, and the best path starting at a cell does not depend on how you arrived there.' },
    ],
    examples: [
      {
        input: 'matrix = [[9,9,4],[6,6,8],[2,1,1]]',
        output: '4',
        explanation: 'The path 1 → 2 → 6 → 9 (bottom-middle, bottom-left, middle-left, top-left) has 4 cells; no longer strictly increasing path exists.',
        args: { matrix: [[9, 9, 4], [6, 6, 8], [2, 1, 1]] },
      },
      {
        input: 'matrix = [[3,4,5],[3,2,6],[2,2,1]]',
        output: '4',
        explanation: 'The path 3 → 4 → 5 → 6 along the top row and down the right column has 4 cells. Moving between equal values (3 → 3) is not allowed.',
        args: { matrix: [[3, 4, 5], [3, 2, 6], [2, 2, 1]] },
      },
      {
        input: 'matrix = [[1]]',
        output: '1',
        explanation: 'A single cell is a path of length 1.',
        args: { matrix: [[1]] },
      },
    ],
    edgeCases: [
      'Single cell — answer 1.',
      'All values equal — no move is allowed, answer 1.',
      'A single row or column — reduces to the longest strictly monotone run in a line (either direction).',
      'A snake-shaped increasing path that turns many times.',
      'Large values up to 2³¹ − 1 — no arithmetic on values is needed, only comparisons.',
    ],
  },

  'distinct-subsequences': {
    description:
      'Given two strings `s` and `t`, return the number of distinct subsequences of `s` that are equal to `t`.\n\n' +
      'A subsequence is obtained by deleting zero or more characters from `s` without reordering the rest. Two subsequences are counted as different when they use a different set of positions in `s`, even if they spell the same string. In other words: count the ways to pick positions `i₁ < i₂ < … < iₖ` in `s` such that `s[i₁] s[i₂] … s[iₖ] == t`.',
    input: '`s`: source string. `t`: string to form. Both consist of English letters.',
    output: 'An integer: the number of position-sets in `s` that spell `t`. The answer fits in a signed 32-bit integer.',
    constraints: [
      { text: '1 ≤ s.length, t.length ≤ 1000', key: true, note: 'len(s) × len(t) ≤ 10⁶ — a constant amount of work per pair of prefixes is fine; listing subsequences is exponential.' },
      { text: 's and t consist of English letters.' },
      { text: 'The test data guarantees the answer fits in a signed 32-bit integer.', note: 'Intermediate counts may still grow large — be careful in fixed-width languages.' },
    ],
    examples: [
      {
        input: 's = "rabbbit", t = "rabbit"',
        output: '3',
        explanation: 's has three b’s and t needs two of them; there are 3 ways to choose which b is dropped (positions 2, 3 or 4), and everything else is forced.',
        args: { s: 'rabbbit', t: 'rabbit' },
      },
      {
        input: 's = "babgbag", t = "bag"',
        output: '5',
        explanation: 'Choosing (b, a, g) positions: (0,1,3), (0,1,6), (2,5,6), (4,5,6), (0,5,6) — five different position sets spell "bag".',
        args: { s: 'babgbag', t: 'bag' },
      },
      {
        input: 's = "abc", t = "abcd"',
        output: '0',
        explanation: 't is longer than s, so it cannot be a subsequence of s.',
        args: { s: 'abc', t: 'abcd' },
      },
    ],
    edgeCases: [
      '`t` longer than `s` — answer 0.',
      '`s == t` — answer 1.',
      'Repeated characters (`s = "aaaa"`, `t = "aa"`) — answer is C(4,2) = 6.',
      'A character of `t` missing from `s` — answer 0.',
    ],
  },

  'edit-distance': {
    description:
      'Given two strings `word1` and `word2`, return the minimum number of operations needed to convert `word1` into `word2`.\n\n' +
      'Three operations are allowed, each applied to a single character and each costing 1:\n' +
      '- insert a character anywhere,\n' +
      '- delete a character,\n' +
      '- replace a character with a different one.',
    input: '`word1`: source string. `word2`: target string. Both consist of lowercase English letters and may be empty.',
    output: 'An integer: the minimum number of single-character insertions, deletions and replacements.',
    constraints: [
      { text: '0 ≤ word1.length, word2.length ≤ 500', key: true, note: '501 × 501 ≈ 2.5 · 10⁵ prefix pairs — constant work per pair is fast; trying edit sequences is exponential.' },
      { text: 'word1 and word2 consist of lowercase English letters.' },
      { text: 'Either string may be empty.', note: 'Turning a string of length k into "" (or back) takes exactly k operations.' },
    ],
    examples: [
      {
        input: 'word1 = "horse", word2 = "ros"',
        output: '3',
        explanation: 'horse → rorse (replace h with r) → rose (delete r) → ros (delete e). Two operations are not enough.',
        args: { word1: 'horse', word2: 'ros' },
      },
      {
        input: 'word1 = "kitten", word2 = "sitting"',
        output: '3',
        explanation: 'kitten → sitten (replace k with s) → sittin (replace e with i) → sitting (insert g).',
        args: { word1: 'kitten', word2: 'sitting' },
      },
      {
        input: 'word1 = "", word2 = "abc"',
        output: '3',
        explanation: 'Starting from an empty string, three insertions are needed.',
        args: { word1: '', word2: 'abc' },
      },
    ],
    edgeCases: [
      'One or both strings empty — the answer is the other string’s length.',
      'Identical strings — answer 0.',
      'Strings with no common characters and equal length — answer is the length (all replacements).',
      'One string is a substring/subsequence of the other — only insertions or only deletions are needed.',
    ],
  },

  'burst-balloons': {
    description:
      'There are `n` balloons in a row, indexed `0` to `n − 1`, and balloon `i` has the number `nums[i]` painted on it. You must burst all of them, one at a time, in an order of your choosing.\n\n' +
      'When you burst balloon `i`, you earn `left × nums[i] × right` coins, where `left` and `right` are the numbers on the balloons that are currently adjacent to `i` (balloons already burst are gone, so neighbours change as you go). If there is no balloon on a side, treat that side as a virtual balloon with the number 1.\n\n' +
      'Return the maximum total number of coins you can collect.',
    input: '`nums`: array of non-negative integers, the numbers on the balloons from left to right.',
    output: 'An integer: the maximum total coins over all bursting orders.',
    constraints: [
      { text: 'n == nums.length', },
      { text: '1 ≤ n ≤ 300', key: true, note: 'n! orders is hopeless; n³ ≈ 2.7 · 10⁷ is acceptable, so cubic work over ranges of balloons fits.' },
      { text: '0 ≤ nums[i] ≤ 100' },
      { text: 'Neighbours change after every burst; the ends behave as if bordered by a balloon with value 1.', key: true, note: 'The value of a burst depends on which balloons are still present — the coins for a balloon are only known once you know which balloons remain around it.' },
    ],
    examples: [
      {
        input: 'nums = [3,1,5,8]',
        output: '167',
        explanation: 'Burst 1, then 5, then 3, then 8: [3,1,5,8] → [3,5,8] → [3,8] → [8] → []. Coins = 3·1·5 + 3·5·8 + 1·3·8 + 1·8·1 = 15 + 120 + 24 + 8 = 167.',
        args: { nums: [3, 1, 5, 8] },
      },
      {
        input: 'nums = [1,5]',
        output: '10',
        explanation: 'Burst 1 first (1·1·5 = 5), then 5 (1·5·1 = 5): total 10. Bursting 5 first gives 1·5·1 + 1·1·1 = 6.',
        args: { nums: [1, 5] },
      },
      {
        input: 'nums = [7]',
        output: '7',
        explanation: 'The only balloon has virtual 1s on both sides: 1·7·1 = 7.',
        args: { nums: [7] },
      },
    ],
    edgeCases: [
      'Single balloon — answer is its value.',
      'Balloons with value 0 — bursting them early earns nothing but changes neighbours.',
      'All values equal.',
      'Bursting the largest value first is usually NOT optimal — keep big values as neighbours as long as possible.',
    ],
  },

  'regular-expression-matching': {
    description:
      'Given an input string `s` and a pattern `p`, implement pattern matching with support for two special symbols:\n\n' +
      '- `.` matches any single character.\n' +
      '- `*` matches zero or more copies of the element immediately before it (so `a*` matches "", "a", "aa", …, and `.*` matches any string).\n\n' +
      'The match must cover the ENTIRE input string, not just part of it. Return whether `p` matches `s`.',
    input: '`s`: string of lowercase English letters. `p`: pattern of lowercase English letters, `.` and `*`.',
    output: '`true` if the whole of `s` matches the whole of `p`, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 20', key: true },
      { text: '1 ≤ p.length ≤ 20', key: true, note: 'Tiny inputs, but each `*` can absorb any number of characters — blindly trying every split is exponential. There are only ~21 × 21 (position in s, position in p) pairs.' },
      { text: 's contains only lowercase English letters; p contains only lowercase letters, `.` and `*`.' },
      { text: 'Every `*` is guaranteed to be preceded by a valid character (never at the start, never `**`).', note: 'Treat a character together with a following `*` as one unit.' },
    ],
    examples: [
      {
        input: 's = "aa", p = "a"',
        output: 'false',
        explanation: '"a" matches only the first character; the whole string must be matched.',
        args: { s: 'aa', p: 'a' },
      },
      {
        input: 's = "aa", p = "a*"',
        output: 'true',
        explanation: '`a*` stands for zero or more a’s; repeating `a` twice gives "aa".',
        args: { s: 'aa', p: 'a*' },
      },
      {
        input: 's = "aab", p = "c*a*b"',
        output: 'true',
        explanation: '`c*` matches zero c’s, `a*` matches "aa", and `b` matches "b".',
        args: { s: 'aab', p: 'c*a*b' },
      },
    ],
    edgeCases: [
      '`x*` matching zero characters (e.g. `"c*a"` matches `"a"`).',
      '`.*` matches any string, including the remaining whole input.',
      'Pattern longer than the string but still matching (`"a"` vs `"ab*c*"`).',
      'Partial match is not enough (`"ab"` vs `"a"`).',
      'Many consecutive starred units (`"a*a*a*a*b"` vs `"aaaaaaaa"`) — exponential if every split is retried.',
    ],
  },
};
