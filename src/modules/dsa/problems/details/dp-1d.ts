import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'climbing-stairs': {
    description:
      'A staircase has `n` steps and you start at the bottom (step 0). With each move you may climb either 1 step or 2 steps.\n\n' +
      'Count how many distinct sequences of moves take you exactly to the top (step `n`). Two sequences are different if they differ in at least one move, so `1+2` and `2+1` count separately.',
    input: '`n`: integer, the number of steps to reach the top.',
    output: 'An integer: the number of distinct ways to reach step `n`.',
    constraints: [
      { text: '1 ≤ n ≤ 45', key: true, note: 'Listing every sequence grows like ~1.6ⁿ (over 10⁹ for n = 45) — you need roughly O(n) work.' },
      { text: 'Each move is exactly 1 or 2 steps.', key: true, note: 'The last move into step i came from step i − 1 or step i − 2.' },
      { text: 'The answer fits in a 32-bit signed integer.' },
    ],
    examples: [
      {
        input: 'n = 2',
        output: '2',
        explanation: 'Either 1 + 1 or a single 2-step move.',
        args: { n: 2 },
      },
      {
        input: 'n = 3',
        output: '3',
        explanation: 'The sequences are 1+1+1, 1+2 and 2+1.',
        args: { n: 3 },
      },
      {
        input: 'n = 5',
        output: '8',
        explanation: 'Ways to reach steps 1..5 are 1, 2, 3, 5, 8 — every count is the sum of the two before it, because the final move is a 1-step or a 2-step.',
        args: { n: 5 },
      },
    ],
    edgeCases: [
      '`n = 1` — exactly one way.',
      '`n = 2` — two ways (1+1 and 2).',
      '`n = 45` — the largest input; an exponential enumeration times out.',
    ],
  },

  'min-cost-climbing-stairs': {
    description:
      'You are given an array `cost` where `cost[i]` is the price you pay when you step on stair `i`. After paying for a stair you may climb either one or two stairs.\n\n' +
      'You may begin on stair 0 or stair 1 for free (you pay only for stairs you stand on). The "top" is the position just past the last stair, i.e. index `cost.length`. Return the minimum total cost needed to reach the top.',
    input: '`cost`: array of non-negative integers; `cost[i]` is the fee for standing on stair `i`.',
    output: 'An integer: the minimum total fee to reach index `cost.length`.',
    constraints: [
      { text: '2 ≤ cost.length ≤ 1000', key: true, note: 'Trying every path is exponential — a linear pass over the stairs is expected.' },
      { text: '0 ≤ cost[i] ≤ 999', note: 'Costs are non-negative, so stepping on an extra stair never helps by itself.' },
      { text: 'You may start at index 0 or index 1, and each move climbs 1 or 2 stairs.', key: true, note: 'The cheapest way to reach stair i depends only on stairs i − 1 and i − 2.' },
    ],
    examples: [
      {
        input: 'cost = [10,15,20]',
        output: '15',
        explanation: 'Start on stair 1, pay 15, then climb two stairs straight to the top. Total 15.',
        args: { cost: [10, 15, 20] },
      },
      {
        input: 'cost = [1,100,1,1,1,100,1,1,100,1]',
        output: '6',
        explanation: 'Start at stair 0 and stand on stairs 0, 2, 4, 6, 7, 9 (each costs 1), skipping every 100. Total 6.',
        args: { cost: [1, 100, 1, 1, 1, 100, 1, 1, 100, 1] },
      },
    ],
    edgeCases: [
      'Only two stairs — the answer is `min(cost[0], cost[1])`.',
      'All costs zero — the answer is 0.',
      'Expensive stairs alternate with cheap ones, forcing several 2-stair jumps.',
      'The top is past the last stair; you never pay for it.',
    ],
  },

  'house-robber': {
    description:
      'Houses stand in a row and `nums[i]` is the amount of money stored in house `i`. You want to collect as much money as possible, but an alarm goes off if money is taken from two houses that are next to each other.\n\n' +
      'Return the largest total you can collect without ever taking from two adjacent houses.',
    input: '`nums`: array of non-negative integers; `nums[i]` is the money in house `i`.',
    output: 'An integer: the maximum total amount that can be collected.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 100', key: true, note: 'There are up to ~2¹⁰⁰ valid house subsets — enumerating them is hopeless; aim for O(n).' },
      { text: '0 ≤ nums[i] ≤ 400', note: 'Values are non-negative, so skipping a house never adds money but may unlock its neighbours.' },
      { text: 'Two chosen houses may never be adjacent.', key: true, note: 'For each house the choice is "take it and skip i − 1" or "skip it" — only the last two positions matter.' },
    ],
    examples: [
      {
        input: 'nums = [1,2,3,1]',
        output: '4',
        explanation: 'Take houses 0 and 2: 1 + 3 = 4.',
        args: { nums: [1, 2, 3, 1] },
      },
      {
        input: 'nums = [2,7,9,3,1]',
        output: '12',
        explanation: 'Take houses 0, 2 and 4: 2 + 9 + 1 = 12. Taking 7 would block both 2 and 9.',
        args: { nums: [2, 7, 9, 3, 1] },
      },
      {
        input: 'nums = [5,1,1,5]',
        output: '10',
        explanation: 'Take the first and last houses (5 + 5). Simply alternating every other house gives only 6.',
        args: { nums: [5, 1, 1, 5] },
      },
    ],
    edgeCases: [
      'A single house — take it.',
      'Two houses — take the richer one.',
      'All houses hold 0.',
      'Best choice skips two houses in a row (`[5,1,1,5]`).',
    ],
  },

  'house-robber-ii': {
    description:
      'This time the houses stand in a circle: house `0` and the last house are neighbours. `nums[i]` is the money in house `i`, and taking money from any two adjacent houses (including the first and last) triggers the alarm.\n\n' +
      'Return the maximum total you can collect without taking from two adjacent houses.',
    input: '`nums`: array of non-negative integers arranged in a circle; `nums[i]` is the money in house `i`.',
    output: 'An integer: the maximum total amount that can be collected.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 100', key: true, note: 'Exponentially many subsets — aim for O(n).' },
      { text: '0 ≤ nums[i] ≤ 1000' },
      { text: 'The first and last houses are adjacent.', key: true, note: 'You can never take both house 0 and house n − 1 — think about which one is excluded.' },
    ],
    examples: [
      {
        input: 'nums = [2,3,2]',
        output: '3',
        explanation: 'Houses 0 and 2 are neighbours on the circle, so you cannot take 2 + 2; the best is house 1 alone (3).',
        args: { nums: [2, 3, 2] },
      },
      {
        input: 'nums = [1,2,3,1]',
        output: '4',
        explanation: 'Take houses 0 and 2: 1 + 3 = 4.',
        args: { nums: [1, 2, 3, 1] },
      },
      {
        input: 'nums = [1,2,3]',
        output: '3',
        explanation: 'Every pair of houses is adjacent in a 3-house circle, so you take a single house — the richest, 3.',
        args: { nums: [1, 2, 3] },
      },
    ],
    edgeCases: [
      'A single house — it is not its own neighbour, so take it.',
      'Two houses — they are adjacent; take the larger.',
      'The best linear answer uses both the first and last house and is therefore invalid here.',
      'All values equal with an odd count.',
    ],
  },

  'longest-palindromic-substring': {
    description:
      'Given a string `s`, return its longest substring that reads the same forwards and backwards (a palindrome). A substring is a contiguous block of characters.\n\n' +
      'If several palindromic substrings share the maximum length, any one of them is accepted.',
    input: '`s`: a string of digits and English letters.',
    output: 'A string: one longest palindromic substring of `s`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 1000', key: true, note: 'There are ~n²/2 ≈ 5·10⁵ substrings; checking each one in O(n) is O(n³) ≈ 10⁹ — aim for O(n²) total.' },
      { text: '`s` consists of digits and English letters only.' },
      { text: 'Palindromes can have odd length (`"aba"`) or even length (`"bb"`).', key: true, note: 'Both an odd and an even "middle" must be considered.' },
    ],
    examples: [
      {
        input: 's = "babad"',
        output: '"bab"',
        explanation: '"bab" (indices 0–2) reads the same both ways; "aba" is equally long and would also be accepted. No palindrome of length 4 or 5 exists.',
        args: { s: 'babad' },
      },
      {
        input: 's = "cbbd"',
        output: '"bb"',
        explanation: 'The only palindrome longer than one character is the even-length "bb".',
        args: { s: 'cbbd' },
      },
    ],
    edgeCases: [
      'A single character — it is itself the answer.',
      'All characters identical (`"aaaa"`) — the whole string.',
      'No repeated neighbours or mirrors (`"abc"`) — any single character.',
      'Even-length answer (`"abba"`).',
    ],
  },

  'palindromic-substrings': {
    description:
      'Given a string `s`, count how many of its substrings are palindromes (read the same forwards and backwards). A substring is a contiguous, non-empty block of characters.\n\n' +
      'Substrings are counted by position: equal text at different start/end positions counts as a different substring.',
    input: '`s`: a string of lowercase English letters.',
    output: 'An integer: the number of palindromic substrings.',
    constraints: [
      { text: '1 ≤ s.length ≤ 1000', key: true, note: '~5·10⁵ substrings; re-checking each from scratch is O(n³) — aim for O(n²).' },
      { text: '`s` consists of lowercase English letters.' },
      { text: 'Every single character is a palindrome; both odd- and even-length palindromes count.', key: true, note: 'The answer is at least n; a palindrome is a smaller palindrome with one matching character added on each side.' },
    ],
    examples: [
      {
        input: 's = "abc"',
        output: '3',
        explanation: 'Only the single letters "a", "b", "c" are palindromes.',
        args: { s: 'abc' },
      },
      {
        input: 's = "aaa"',
        output: '6',
        explanation: 'Three "a", two "aa" (positions 0–1 and 1–2) and one "aaa": 3 + 2 + 1 = 6.',
        args: { s: 'aaa' },
      },
    ],
    edgeCases: [
      'Single character — answer 1.',
      'All characters equal — n·(n+1)/2.',
      'All characters distinct — answer n.',
      'Even-length palindromes such as `"abba"` must be counted.',
    ],
  },

  'decode-ways': {
    description:
      'A message of capital letters was encoded with `A → "1"`, `B → "2"`, …, `Z → "26"`. Given the encoded digit string `s`, count how many different ways it can be split back into letters.\n\n' +
      'Every piece of the split must be a valid code from `"1"` to `"26"`. A piece with a leading zero (such as `"06"`) is invalid, and `"0"` on its own maps to nothing. If the string cannot be decoded at all, the answer is 0.',
    input: '`s`: a string of digits (may contain zeros, including a leading zero).',
    output: 'An integer: the number of ways to decode `s` (0 if impossible).',
    constraints: [
      { text: '1 ≤ s.length ≤ 100', key: true, note: 'The number of splits can grow like Fibonacci (~1.6¹⁰⁰) — you cannot list them; aim for O(n).' },
      { text: '`s` contains only digits and may contain leading zeros.', key: true, note: 'A `0` can only be the second digit of `10` or `20`.' },
      { text: 'The answer fits in a 32-bit integer.' },
    ],
    examples: [
      {
        input: 's = "12"',
        output: '2',
        explanation: '"AB" (1, 2) or "L" (12).',
        args: { s: '12' },
      },
      {
        input: 's = "226"',
        output: '3',
        explanation: '"BZ" (2, 26), "VF" (22, 6) and "BBF" (2, 2, 6).',
        args: { s: '226' },
      },
      {
        input: 's = "06"',
        output: '0',
        explanation: '"0" maps to nothing and "06" is not a valid code, so there is no decoding.',
        args: { s: '06' },
      },
    ],
    edgeCases: [
      'Leading zero (`"0"`, `"06"`) — answer 0.',
      'A zero that cannot pair (`"30"`, `"100"`) — answer 0.',
      '`"10"` and `"20"` — the zero is forced into a two-digit code (1 way).',
      'Two-digit values above 26 (`"27"`) — only one way.',
      'Long runs of `1`s — the count grows quickly.',
    ],
  },

  'coin-change': {
    description:
      'You are given coin denominations `coins` and a target `amount`. You have an unlimited supply of each denomination.\n\n' +
      'Return the fewest number of coins whose values add up exactly to `amount`. If no combination of the coins can make that amount, return `-1`. An amount of 0 needs 0 coins.',
    input: '`coins`: array of distinct positive integers (denominations). `amount`: non-negative integer target.',
    output: 'An integer: the minimum number of coins, or `-1` if the amount cannot be formed.',
    constraints: [
      { text: '1 ≤ coins.length ≤ 12' },
      { text: '1 ≤ coins[i] ≤ 2³¹ − 1', note: 'Some coins may be far larger than the amount and are simply unusable.' },
      { text: '0 ≤ amount ≤ 10⁴', key: true, note: 'The amount is small enough to consider every value 0..amount; O(amount · coins) ≈ 1.2·10⁵ steps.' },
      { text: 'Coin values are arbitrary (not a standard currency).', key: true, note: 'Always grabbing the largest coin can give a wrong or no answer (e.g. coins [1,3,4], amount 6).' },
    ],
    examples: [
      {
        input: 'coins = [1,2,5], amount = 11',
        output: '3',
        explanation: '11 = 5 + 5 + 1, three coins. No two coins reach 11.',
        args: { coins: [1, 2, 5], amount: 11 },
      },
      {
        input: 'coins = [2], amount = 3',
        output: '-1',
        explanation: 'Only even totals can be made with coins of value 2.',
        args: { coins: [2], amount: 3 },
      },
      {
        input: 'coins = [1], amount = 0',
        output: '0',
        explanation: 'Zero coins already sum to 0.',
        args: { coins: [1], amount: 0 },
      },
    ],
    edgeCases: [
      '`amount = 0` — return 0.',
      'Unreachable amount — return -1.',
      'Taking the largest coin first is suboptimal (`[1,3,4]`, amount 6 → 2 coins: 3+3).',
      'All coins larger than the amount.',
    ],
  },

  'maximum-product-subarray': {
    description:
      'Given an integer array `nums`, find the non-empty contiguous subarray whose elements multiply to the largest product, and return that product.\n\n' +
      'The array may contain negative numbers and zeros. The test data guarantees the answer fits in a 32-bit integer.',
    input: '`nums`: array of integers (may contain negatives and zeros).',
    output: 'An integer: the largest product of any non-empty contiguous subarray.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 2·10⁴', key: true, note: 'All subarrays is ~2·10⁸ — aim for a single O(n) pass.' },
      { text: '-10 ≤ nums[i] ≤ 10', key: true, note: 'Negatives flip sign: the smallest product so far can become the largest after one more negative. Zeros reset everything.' },
      { text: 'The product of any subarray fits in a 32-bit integer.' },
    ],
    examples: [
      {
        input: 'nums = [2,3,-2,4]',
        output: '6',
        explanation: '[2,3] gives 6. Including -2 makes the product negative, and [4] alone is only 4.',
        args: { nums: [2, 3, -2, 4] },
      },
      {
        input: 'nums = [-2,0,-1]',
        output: '0',
        explanation: '[-2,-1] is not contiguous (the 0 is between them), so the best is the subarray [0].',
        args: { nums: [-2, 0, -1] },
      },
      {
        input: 'nums = [-2,3,-4]',
        output: '24',
        explanation: 'The whole array: two negatives cancel out, (-2)·3·(-4) = 24.',
        args: { nums: [-2, 3, -4] },
      },
    ],
    edgeCases: [
      'A single negative number — that number is the answer.',
      'Zeros splitting the array into independent pieces.',
      'An odd count of negatives — one of them must be left out.',
      'All negatives (`[-2,-3,-4]` → 12).',
    ],
  },

  'word-break': {
    description:
      'You are given a string `s` and a list of words `wordDict`. Decide whether `s` can be cut into a sequence of one or more pieces where every piece is a word from `wordDict`.\n\n' +
      'The same word from `wordDict` may be used any number of times, and the pieces must cover `s` completely with no leftover characters.',
    input: '`s`: string of lowercase letters. `wordDict`: list of distinct lowercase words.',
    output: '`true` if `s` can be fully segmented into words from `wordDict`, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 300', key: true, note: 'There are up to 2²⁹⁹ ways to cut s — trying them one by one is hopeless; O(n²)-ish work is fine.' },
      { text: '1 ≤ wordDict.length ≤ 1000' },
      { text: '1 ≤ wordDict[i].length ≤ 20', key: true, note: 'Only the last ≤ 20 characters can form the final word ending at any position.' },
      { text: '`s` and all words are lowercase English letters; all words in `wordDict` are unique.' },
    ],
    examples: [
      {
        input: 's = "leetcode", wordDict = ["leet","code"]',
        output: 'true',
        explanation: '"leetcode" = "leet" + "code".',
        args: { s: 'leetcode', wordDict: ['leet', 'code'] },
      },
      {
        input: 's = "applepenapple", wordDict = ["apple","pen"]',
        output: 'true',
        explanation: '"apple" + "pen" + "apple" — "apple" is reused.',
        args: { s: 'applepenapple', wordDict: ['apple', 'pen'] },
      },
      {
        input: 's = "catsandog", wordDict = ["cats","dog","sand","and","cat"]',
        output: 'false',
        explanation: '"cats"+"and" or "cat"+"sand" both leave "og", which is not a word, and no other cut works.',
        args: { s: 'catsandog', wordDict: ['cats', 'dog', 'sand', 'and', 'cat'] },
      },
    ],
    edgeCases: [
      'A word must be reused several times.',
      'A prefix matches several words of different lengths (`"cat"` / `"cats"`) — the first match may lead to a dead end.',
      '`s` is itself a single word of `wordDict`.',
      'Long string of one letter with words `"a"`, `"aa"`, … and a final unmatched letter — many partial cuts, no full one.',
    ],
  },

  'longest-increasing-subsequence': {
    description:
      'Given an integer array `nums`, return the length of its longest strictly increasing subsequence.\n\n' +
      'A subsequence keeps the original order of elements but may skip any of them (it does not have to be contiguous). "Strictly increasing" means each chosen element is greater than the one before it — equal values do not count.',
    input: '`nums`: array of integers (may contain negatives and duplicates).',
    output: 'An integer: the length of the longest strictly increasing subsequence.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 2500', key: true, note: 'O(n²) ≈ 6·10⁶ is fine; trying all 2ⁿ subsequences is not. The follow-up asks for O(n log n).' },
      { text: '-10⁴ ≤ nums[i] ≤ 10⁴' },
      { text: 'Strictly increasing: equal values cannot both be used.', key: true, note: 'Duplicates never extend a sequence.' },
    ],
    examples: [
      {
        input: 'nums = [10,9,2,5,3,7,101,18]',
        output: '4',
        explanation: 'One longest choice is [2,3,7,101] (or [2,5,7,18]); no increasing subsequence of length 5 exists.',
        args: { nums: [10, 9, 2, 5, 3, 7, 101, 18] },
      },
      {
        input: 'nums = [0,1,0,3,2,3]',
        output: '4',
        explanation: '[0,1,2,3] using indices 0, 1, 4, 5.',
        args: { nums: [0, 1, 0, 3, 2, 3] },
      },
      {
        input: 'nums = [7,7,7,7,7,7,7]',
        output: '1',
        explanation: 'Equal values are not strictly increasing, so only one element can be chosen.',
        args: { nums: [7, 7, 7, 7, 7, 7, 7] },
      },
    ],
    edgeCases: [
      'A single element — answer 1.',
      'All equal values — answer 1.',
      'Strictly decreasing array — answer 1.',
      'Already sorted ascending — answer n.',
    ],
    followUp: 'Can you find an algorithm that runs in O(n log n) time?',
  },

  'partition-equal-subset-sum': {
    description:
      'Given an array `nums` of positive integers, decide whether its elements can be split into two groups whose sums are equal.\n\n' +
      'Every element must go into exactly one of the two groups; the groups do not need to be contiguous or the same size.',
    input: '`nums`: array of positive integers.',
    output: '`true` if such a split exists, otherwise `false`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 200', key: true, note: '2²⁰⁰ possible splits — enumerating them is impossible.' },
      { text: '1 ≤ nums[i] ≤ 100', key: true, note: 'The total is at most 20 000, so the set of reachable sums is small enough to track: O(n · sum/2) ≈ 2·10⁶.' },
      { text: 'All values are positive.', note: 'If the total is odd, the answer is immediately false.' },
    ],
    examples: [
      {
        input: 'nums = [1,5,11,5]',
        output: 'true',
        explanation: 'Total 22, so each group needs 11: [1,5,5] and [11].',
        args: { nums: [1, 5, 11, 5] },
      },
      {
        input: 'nums = [1,2,3,5]',
        output: 'false',
        explanation: 'The total 11 is odd, so two equal halves are impossible.',
        args: { nums: [1, 2, 3, 5] },
      },
      {
        input: 'nums = [1,2,5]',
        output: 'false',
        explanation: 'The total 8 is even, but no subset sums to 4 (possible subset sums: 1, 2, 3, 5, 6, 7, 8).',
        args: { nums: [1, 2, 5] },
      },
    ],
    edgeCases: [
      'A single element — cannot be split into two equal non-empty halves.',
      'Odd total — immediately false.',
      'Even total but no subset reaches half (`[1,2,5]`).',
      'One element larger than half the total.',
    ],
  },
};
