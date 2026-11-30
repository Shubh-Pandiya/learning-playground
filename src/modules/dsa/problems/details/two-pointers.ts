import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'valid-palindrome': {
    description:
      'A phrase is a palindrome if, after converting every uppercase letter to lowercase and throwing away every character that is not a letter or a digit, it reads exactly the same forwards and backwards.\n\n' +
      'Given a string `s`, return `true` if it is a palindrome under this rule and `false` otherwise. Letters and digits both count; spaces, punctuation and symbols are ignored. A string that becomes empty after the clean-up counts as a palindrome.',
    input: '`s`: string of printable ASCII characters (letters, digits, spaces, punctuation).',
    output: '`true` if the cleaned-up string reads the same in both directions, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 2·10⁵', key: true, note: 'Must be linear time; comparing many substrings would be too slow.' },
      { text: 's consists only of printable ASCII characters' },
      { text: 'Digits are kept and compared; case of letters is ignored.', note: '"0P" is NOT a palindrome — 0 and p differ.' },
    ],
    examples: [
      {
        input: 's = "Never odd, or even!"',
        output: 'true',
        explanation: 'After lowercasing and dropping spaces and punctuation it becomes "neveroddoreven", which reads the same backwards.',
        args: { s: 'Never odd, or even!' },
      },
      {
        input: 's = "race a car"',
        output: 'false',
        explanation: 'Cleaned it is "raceacar"; reversed it is "racaecar" — they differ.',
        args: { s: 'race a car' },
      },
      {
        input: 's = " "',
        output: 'true',
        explanation: 'Removing non-alphanumeric characters leaves the empty string, which is a palindrome.',
        args: { s: ' ' },
      },
    ],
    edgeCases: [
      'Only punctuation/spaces — empty after cleaning, so `true`.',
      'Digits next to letters (`"0P"`) — digits are not ignored.',
      'Mixed case (`"Aa"`) — must compare case-insensitively.',
      'A single character.',
    ],
  },
  'two-sum-ii-input-array-is-sorted': {
    description:
      'You are given a 1-indexed array of integers `numbers` that is already sorted in non-decreasing order, and an integer `target`. Find two numbers at different positions that add up to `target`.\n\n' +
      'Return their positions as `[index1, index2]` using 1-based indexing, with `index1 < index2`. Exactly one solution exists, and you may not use the same element twice. Your solution must use only constant extra space.',
    input: '`numbers`: integers sorted in non-decreasing order (may contain negatives and duplicates). `target`: integer.',
    output: '`[index1, index2]` — the 1-based positions of the two numbers, with `index1 < index2`.',
    constraints: [
      { text: '2 ≤ numbers.length ≤ 3·10⁴', key: true, note: 'All pairs is ~4.5·10⁸ checks — too slow; aim for a single linear pass.' },
      { text: '-1000 ≤ numbers[i] ≤ 1000 and -1000 ≤ target ≤ 1000' },
      { text: 'numbers is sorted in non-decreasing order', key: true, note: 'The order tells you which direction to move when a sum is too big or too small.' },
      { text: 'Only O(1) extra space may be used', key: true, note: 'No auxiliary structure that grows with n.' },
      { text: 'Exactly one solution exists.' },
    ],
    examples: [
      {
        input: 'numbers = [2,7,11,15], target = 9',
        output: '[1,2]',
        explanation: '2 + 7 = 9. They are at positions 1 and 2 (1-indexed).',
        args: { numbers: [2, 7, 11, 15], target: 9 },
      },
      {
        input: 'numbers = [2,3,4], target = 6',
        output: '[1,3]',
        explanation: '2 + 4 = 6, at positions 1 and 3. 3 + 3 would need the same element twice.',
        args: { numbers: [2, 3, 4], target: 6 },
      },
      {
        input: 'numbers = [-1,0], target = -1',
        output: '[1,2]',
        explanation: '-1 + 0 = -1.',
        args: { numbers: [-1, 0], target: -1 },
      },
    ],
    edgeCases: [
      'The pair is the first and last element.',
      'Negative numbers and a negative target.',
      'Duplicate values forming the answer (`[1,3,3,5]`, target 6).',
      'Remember the 1-based indexing in the output.',
    ],
  },
  '3sum': {
    description:
      'Given an integer array `nums`, return every triplet `[nums[i], nums[j], nums[k]]` such that `i`, `j` and `k` are three different positions and `nums[i] + nums[j] + nums[k] == 0`.\n\n' +
      'The answer must not contain duplicate triplets: two triplets with the same three values (in any order) count as the same and must be listed only once. Triplets may be returned in any order, and the values inside a triplet in any order.',
    input: '`nums`: array of integers (unsorted, may contain negatives, zeros and many duplicates).',
    output: 'A list of distinct triplets of values that sum to 0, in any order. Return `[]` if there are none.',
    constraints: [
      { text: '3 ≤ nums.length ≤ 3000', key: true, note: 'Checking all triples is ~4.5·10⁹ — too slow; O(n²) (≈ 9·10⁶) is fine.' },
      { text: '-10⁵ ≤ nums[i] ≤ 10⁵' },
      { text: 'Return values, not indices, and no duplicate triplets.', key: true, note: 'Original positions are irrelevant, so reordering the input is allowed; duplicates must be skipped carefully.' },
    ],
    examples: [
      {
        input: 'nums = [-1,0,1,2,-1,-4]',
        output: '[[-1,-1,2],[-1,0,1]]',
        explanation: '(-1) + (-1) + 2 = 0 and (-1) + 0 + 1 = 0. The triplet [-1,0,1] can be formed with either -1, but is listed once.',
        args: { nums: [-1, 0, 1, 2, -1, -4] },
        unordered: true,
      },
      {
        input: 'nums = [0,1,1]',
        output: '[]',
        explanation: 'The only triplet is 0 + 1 + 1 = 2, which is not 0.',
        args: { nums: [0, 1, 1] },
        unordered: true,
      },
      {
        input: 'nums = [0,0,0]',
        output: '[[0,0,0]]',
        explanation: 'The only triplet sums to 0.',
        args: { nums: [0, 0, 0] },
        unordered: true,
      },
    ],
    edgeCases: [
      'All zeros (`[0,0,0,0]`) — exactly one triplet.',
      'No valid triplet — return `[]`.',
      'Many repeated values that would produce the same triplet several times.',
      'All positive or all negative values — no answer possible.',
    ],
  },
  'container-with-most-water': {
    description:
      'You are given an array `height` of length `n`. Imagine `n` vertical lines: line `i` stands at x = `i` and goes from 0 up to `height[i]`.\n\n' +
      'Choose two of the lines; together with the x-axis they form a container. The water it holds is (distance between the two lines) × (height of the shorter line). Return the maximum amount of water any pair of lines can hold. The container cannot be tilted.',
    input: '`height`: array of non-negative integers, the height of each line.',
    output: 'An integer: the largest possible area `(j - i) × min(height[i], height[j])`.',
    constraints: [
      { text: 'n == height.length, 2 ≤ n ≤ 10⁵', key: true, note: 'Trying every pair is ~5·10⁹ — too slow; aim for O(n).' },
      { text: '0 ≤ height[i] ≤ 10⁴' },
      { text: 'Area is limited by the SHORTER of the two lines.', key: true, note: 'Pairing with a taller partner can never help the shorter line beyond its own height.' },
    ],
    examples: [
      {
        input: 'height = [1,8,6,2,5,4,8,3,7]',
        output: '49',
        explanation: 'Lines at index 1 (height 8) and index 8 (height 7): width 7 × min(8,7) = 49. No other pair holds more.',
        args: { height: [1, 8, 6, 2, 5, 4, 8, 3, 7] },
      },
      {
        input: 'height = [1,1]',
        output: '1',
        explanation: 'Only one pair: width 1 × height 1 = 1.',
        args: { height: [1, 1] },
      },
      {
        input: 'height = [1,2,3,4,5]',
        output: '6',
        explanation: 'Index 1 and 4: width 3 × min(2,5) = 6, and index 2 and 4: width 2 × 3 = 6. Nothing beats 6.',
        args: { height: [1, 2, 3, 4, 5] },
      },
    ],
    edgeCases: [
      'Exactly two lines.',
      'Lines of height 0 — area 0 for any pair using them.',
      'Strictly increasing or decreasing heights.',
      'The tallest lines are adjacent, while a wider, shorter pair wins.',
    ],
  },
  'trapping-rain-water': {
    description:
      'You are given `n` non-negative integers describing an elevation map: bar `i` has width 1 and height `height[i]`.\n\n' +
      'After it rains, water settles on top of the bars wherever it is enclosed by taller bars on both sides; water above position `i` rises to the lower of the tallest bar on its left and the tallest bar on its right. Compute the total number of units of water trapped across the whole map. Water spills off both ends of the map.',
    input: '`height`: array of non-negative integers, the height of each bar.',
    output: 'An integer: the total units of trapped water.',
    constraints: [
      { text: 'n == height.length, 1 ≤ n ≤ 2·10⁴', key: true, note: 'Scanning left and right from every bar is O(n²) ≈ 4·10⁸ — aim for O(n).' },
      { text: '0 ≤ height[i] ≤ 10⁵' },
      { text: 'Water above bar i = min(tallest on the left, tallest on the right) − height[i] (if positive).', key: true, note: 'Each position depends only on the highest bar to each side of it.' },
    ],
    examples: [
      {
        input: 'height = [0,1,0,2,1,0,1,3,2,1,2,1]',
        output: '6',
        explanation: 'Water sits at index 2 (1 unit), indices 4–6 (1 + 2 + 1 units) and index 9 (1 unit): 1 + 4 + 1 = 6.',
        args: { height: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] },
      },
      {
        input: 'height = [4,2,0,3,2,5]',
        output: '9',
        explanation: 'Every inner position fills up to level 4 (bounded by the 4 on the left and 5 on the right): 2 + 4 + 1 + 2 = 9.',
        args: { height: [4, 2, 0, 3, 2, 5] },
      },
      {
        input: 'height = [1,2,3,4]',
        output: '0',
        explanation: 'Heights only rise, so no position has a taller bar on its left — all water runs off.',
        args: { height: [1, 2, 3, 4] },
      },
    ],
    edgeCases: [
      'Fewer than 3 bars — nothing can be trapped.',
      'Strictly increasing or decreasing heights — 0.',
      'A flat map of equal heights — 0.',
      'One deep pit between two tall walls of different heights.',
    ],
  },
};
