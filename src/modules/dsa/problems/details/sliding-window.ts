import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'best-time-to-buy-and-sell-stock': {
    description:
      'You are given an array `prices` where `prices[i]` is the price of a stock on day `i`.\n\n' +
      'You may complete at most one trade: buy one share on some day and sell it on a strictly LATER day. Return the maximum profit you can make. If no trade makes money (prices never rise after any day), return `0` — you are allowed to not trade at all.',
    input: '`prices`: array of non-negative integers, the price on each day in chronological order.',
    output: 'An integer: the best possible `prices[sell] - prices[buy]` with `buy < sell`, or `0` if no positive profit exists.',
    constraints: [
      { text: '1 ≤ prices.length ≤ 10⁵', key: true, note: 'Trying every (buy, sell) pair is ~5·10⁹ — too slow; aim for one pass.' },
      { text: '0 ≤ prices[i] ≤ 10⁴' },
      { text: 'The sell day must come after the buy day.', key: true, note: 'Order matters — you cannot just take max − min of the whole array.' },
    ],
    examples: [
      {
        input: 'prices = [7,1,5,3,6,4]',
        output: '5',
        explanation: 'Buy on day 1 (price 1) and sell on day 4 (price 6): profit 6 − 1 = 5. Buying at 1 and selling at 7 is not allowed because 7 comes first.',
        args: { prices: [7, 1, 5, 3, 6, 4] },
      },
      {
        input: 'prices = [7,6,4,3,1]',
        output: '0',
        explanation: 'Prices only fall, so every trade loses money; the best choice is not to trade.',
        args: { prices: [7, 6, 4, 3, 1] },
      },
      {
        input: 'prices = [3,8,1,4,2,9]',
        output: '8',
        explanation: 'A new lowest price (1) appears after the first peak; buying at 1 and selling at 9 gives 8, beating 8 − 3 = 5.',
        args: { prices: [3, 8, 1, 4, 2, 9] },
      },
    ],
    edgeCases: [
      'A single day — no trade possible, answer 0.',
      'Strictly decreasing prices — answer 0.',
      'The lowest price is the last day.',
      'A new minimum after an earlier peak.',
    ],
  },
  'longest-substring-without-repeating-characters': {
    description:
      'Given a string `s`, find the length of the longest substring that contains no repeated characters.\n\n' +
      'A substring is a contiguous block of characters (not a subsequence — you cannot skip characters). Every character in the chosen block must be distinct.',
    input: '`s`: string of English letters, digits, symbols and spaces (may be empty).',
    output: 'An integer: the length of the longest substring with all-distinct characters (0 for an empty string).',
    constraints: [
      { text: '0 ≤ s.length ≤ 5·10⁴', key: true, note: 'Checking every substring is O(n²) or worse (~10⁹+) — aim for O(n).' },
      { text: 's consists of English letters, digits, symbols and spaces', note: 'The alphabet is small (ASCII), so per-character bookkeeping is bounded.' },
      { text: 'The answer must be contiguous.', key: true, note: 'A subsequence would be easier; here the characters must be adjacent.' },
    ],
    examples: [
      {
        input: 's = "abcabcbb"',
        output: '3',
        explanation: '"abc" has length 3 with no repeats; any longer block contains some letter twice.',
        args: { s: 'abcabcbb' },
      },
      {
        input: 's = "bbbbb"',
        output: '1',
        explanation: 'Every block longer than 1 repeats "b".',
        args: { s: 'bbbbb' },
      },
      {
        input: 's = "pwwkew"',
        output: '3',
        explanation: '"wke" has length 3. "pwke" is not contiguous in s (it is a subsequence), so it does not count.',
        args: { s: 'pwwkew' },
      },
    ],
    edgeCases: [
      'Empty string — 0.',
      'All characters equal — 1.',
      'All characters distinct — the whole string.',
      'A repeat whose earlier copy is far back (`"abba"`).',
      'Spaces and symbols count as characters.',
    ],
  },
  'longest-repeating-character-replacement': {
    description:
      'You are given a string `s` of uppercase English letters and an integer `k`. You may pick any character of the string and change it to any other uppercase letter; you can do this at most `k` times in total.\n\n' +
      'Return the length of the longest substring (contiguous block) that can be made to consist of a single repeated letter after performing at most `k` changes.',
    input: '`s`: string of uppercase English letters. `k`: the maximum number of characters you may change.',
    output: 'An integer: the maximum length of a block that can be made all one letter using ≤ `k` changes.',
    constraints: [
      { text: '1 ≤ s.length ≤ 10⁵', key: true, note: 'Examining every substring is O(n²) ≈ 10¹⁰ — aim for O(n).' },
      { text: 's consists of only uppercase English letters', key: true, note: 'Only 26 letters — tallying letters inside a block is O(26).' },
      { text: '0 ≤ k ≤ s.length' },
    ],
    examples: [
      {
        input: 's = "ABAB", k = 2',
        output: '4',
        explanation: 'Change both A\'s to B (or both B\'s to A) and the whole string becomes one letter.',
        args: { s: 'ABAB', k: 2 },
      },
      {
        input: 's = "AABABBA", k = 1',
        output: '4',
        explanation: 'Change the A at index 3 to B: "AABBBBA" contains "BBBB" of length 4. No single change gives 5.',
        args: { s: 'AABABBA', k: 1 },
      },
      {
        input: 's = "AABBBC", k = 0',
        output: '3',
        explanation: 'No changes allowed, so the answer is the longest existing run: "BBB".',
        args: { s: 'AABBBC', k: 0 },
      },
    ],
    edgeCases: [
      'k = 0 — the longest existing run of one letter.',
      'k ≥ s.length — the whole string.',
      'All characters already equal.',
      'Every character different.',
    ],
  },
  'permutation-in-string': {
    description:
      'Given two strings `s1` and `s2`, return `true` if `s2` contains some permutation of `s1` as a substring, and `false` otherwise.\n\n' +
      'In other words: is there a contiguous block of `s2`, of the same length as `s1`, that uses exactly the same letters as `s1` with exactly the same counts (in any order)?',
    input: '`s1`: the string whose rearrangement you look for. `s2`: the string to search in. Both lowercase English letters.',
    output: '`true` if some block of `s2` is an anagram of `s1`, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s1.length, s2.length ≤ 10⁴', key: true, note: 'Generating all permutations of s1 is factorial — impossible; recounting every block from scratch is O(n·m).' },
      { text: 's1 and s2 consist of lowercase English letters', key: true, note: 'Only 26 letters — two letter tallies can be compared in O(26).' },
      { text: 'The matching block has exactly the length of s1.', note: 'The block size is fixed.' },
    ],
    examples: [
      {
        input: 's1 = "ab", s2 = "eidbaooo"',
        output: 'true',
        explanation: 's2 contains "ba" (indices 3–4), which is a rearrangement of "ab".',
        args: { s1: 'ab', s2: 'eidbaooo' },
      },
      {
        input: 's1 = "ab", s2 = "eidboaoo"',
        output: 'false',
        explanation: 'The b and the a are separated by an o, so no length-2 block contains exactly one a and one b.',
        args: { s1: 'ab', s2: 'eidboaoo' },
      },
      {
        input: 's1 = "abcd", s2 = "abc"',
        output: 'false',
        explanation: 's1 is longer than s2, so no block of s2 can match it.',
        args: { s1: 'abcd', s2: 'abc' },
      },
    ],
    edgeCases: [
      's1 longer than s2 — always `false`.',
      'Repeated letters in s1 (`"aab"`) — counts must match, not just the set.',
      'The match is at the very start or very end of s2.',
      's1 equals s2.',
    ],
  },
  'minimum-window-substring': {
    description:
      'Given two strings `s` (length m) and `t` (length n), return the shortest substring of `s` that contains every character of `t`, including duplicates — if `t` has two `a`s, the substring must contain at least two `a`s.\n\n' +
      'The substring must be contiguous; its characters can appear in any order and it may contain extra characters. If no such substring exists, return the empty string `""`. The test cases guarantee that the answer is unique.',
    input: '`s`: the string to search in. `t`: the characters that must be covered. Both made of uppercase and lowercase English letters.',
    output: 'The shortest substring of `s` covering all characters of `t` (with multiplicity), or `""` if there is none.',
    constraints: [
      { text: 'm == s.length, n == t.length, 1 ≤ m, n ≤ 10⁵', key: true, note: 'Checking every substring is O(m²) or worse ≈ 10¹⁰ — too slow.' },
      { text: 's and t consist of uppercase and lowercase English letters', note: 'Case-sensitive; a bounded alphabet (52 letters).' },
      { text: 'The answer is unique.' },
      { text: 'Follow-up: solve it in O(m + n) time.', key: true, note: 'Each character of s should be handled only a constant number of times.' },
    ],
    examples: [
      {
        input: 's = "ADOBECODEBANC", t = "ABC"',
        output: '"BANC"',
        explanation: '"BANC" contains A, B and C and has length 4; every other covering substring (e.g. "ADOBEC") is longer.',
        args: { s: 'ADOBECODEBANC', t: 'ABC' },
      },
      {
        input: 's = "a", t = "a"',
        output: '"a"',
        explanation: 'The whole string is the answer.',
        args: { s: 'a', t: 'a' },
      },
      {
        input: 's = "a", t = "aa"',
        output: '""',
        explanation: 't needs two a\'s but s has only one, so no substring works.',
        args: { s: 'a', t: 'aa' },
      },
    ],
    edgeCases: [
      't longer than s — `""`.',
      'Duplicate characters in t must be matched with multiplicity.',
      'The answer is the whole of s.',
      'Case matters: `"a"` does not cover `"A"`.',
    ],
    followUp: 'Could you find an algorithm that runs in O(m + n) time?',
  },
  'sliding-window-maximum': {
    description:
      'You are given an integer array `nums` and an integer `k`. A window of size `k` starts at the left end of the array and moves right one position at a time until it reaches the right end; at each position you can see exactly the `k` numbers inside it.\n\n' +
      'Return an array containing the maximum of each window position, from left to right. There are `n - k + 1` window positions in total.',
    input: '`nums`: array of integers (may contain negatives and duplicates). `k`: the window size.',
    output: 'An array of length `nums.length - k + 1`; entry `i` is `max(nums[i..i+k-1])`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁵', key: true, note: 'Rescanning each window costs O(n·k) — up to ~10¹⁰; aim for O(n).' },
      { text: '-10⁴ ≤ nums[i] ≤ 10⁴' },
      { text: '1 ≤ k ≤ nums.length', key: true, note: 'k can be large, so per-window work must not depend on k.' },
    ],
    examples: [
      {
        input: 'nums = [1,3,-1,-3,5,3,6,7], k = 3',
        output: '[3,3,5,5,6,7]',
        explanation: 'Windows: [1,3,-1]→3, [3,-1,-3]→3, [-1,-3,5]→5, [-3,5,3]→5, [5,3,6]→6, [3,6,7]→7.',
        args: { nums: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 },
      },
      {
        input: 'nums = [1], k = 1',
        output: '[1]',
        explanation: 'One window containing just 1.',
        args: { nums: [1], k: 1 },
      },
      {
        input: 'nums = [9,8,7,6,5], k = 2',
        output: '[9,8,7,6]',
        explanation: 'Values decrease, so the maximum of each window is its leftmost element: [9,8]→9, [8,7]→8, [7,6]→7, [6,5]→6.',
        args: { nums: [9, 8, 7, 6, 5], k: 2 },
      },
    ],
    edgeCases: [
      'k = 1 — the output equals the input.',
      'k = n — a single value, the global maximum.',
      'Strictly decreasing input — the maximum leaves the window every step.',
      'Duplicate maximums inside one window.',
      'All negative values.',
    ],
  },
};
