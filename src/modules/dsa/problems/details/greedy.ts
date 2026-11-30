import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'maximum-subarray': {
    description:
      'Given an integer array `nums`, find the non-empty contiguous subarray with the largest sum and return that sum.\n\n' +
      'The subarray must contain at least one element, so if every number is negative the answer is the largest (least negative) single element.',
    input: '`nums`: non-empty array of integers (may contain negatives).',
    output: 'An integer: the largest sum of any non-empty contiguous subarray.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁵', key: true, note: 'All subarrays is ~5·10⁹ — far too slow; aim for O(n).' },
      { text: '-10⁴ ≤ nums[i] ≤ 10⁴', key: true, note: 'Negatives mean a longer subarray is not always better.' },
      { text: 'The subarray must be non-empty.', note: 'An all-negative array does not have answer 0.' },
    ],
    examples: [
      {
        input: 'nums = [-2,1,-3,4,-1,2,1,-5,4]',
        output: '6',
        explanation: 'The subarray [4,-1,2,1] sums to 6; extending it in either direction only lowers the sum.',
        args: { nums: [-2, 1, -3, 4, -1, 2, 1, -5, 4] },
      },
      {
        input: 'nums = [1]',
        output: '1',
        explanation: 'The only subarray is [1].',
        args: { nums: [1] },
      },
      {
        input: 'nums = [5,4,-1,7,8]',
        output: '23',
        explanation: 'The whole array: the -1 dip is worth crossing because 5 + 4 = 9 already outweighs it.',
        args: { nums: [5, 4, -1, 7, 8] },
      },
    ],
    edgeCases: [
      'All negative (`[-3,-1,-2]` → -1) — not 0.',
      'A single element.',
      'The best subarray is the whole array.',
      'A large negative value splitting two good regions.',
    ],
    followUp: 'If you have found the O(n) solution, try writing a second solution with a different, more subtle approach.',
  },

  'jump-game': {
    description:
      'You start at index 0 of an integer array `nums`. The value `nums[i]` is the maximum length of a single jump you may take from index `i` — you may jump any distance from 1 up to `nums[i]` forward.\n\n' +
      'Return `true` if you can reach the last index, otherwise `false`.',
    input: '`nums`: non-empty array of non-negative integers; `nums[i]` is the maximum jump length from index `i`.',
    output: '`true` if the last index is reachable from index 0, otherwise `false`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁴', key: true, note: 'Trying every jump from every index can be O(n²) ≈ 10⁸ — aim for one O(n) pass.' },
      { text: '0 ≤ nums[i] ≤ 10⁵', key: true, note: 'A 0 is a cell you cannot leave — the question is whether you can always get past it.' },
      { text: 'Only forward jumps are allowed.' },
    ],
    examples: [
      {
        input: 'nums = [2,3,1,1,4]',
        output: 'true',
        explanation: 'Jump 1 step to index 1, then 3 steps to the last index.',
        args: { nums: [2, 3, 1, 1, 4] },
      },
      {
        input: 'nums = [3,2,1,0,4]',
        output: 'false',
        explanation: 'Every route lands on index 3, whose value is 0, and nothing jumps past it to index 4.',
        args: { nums: [3, 2, 1, 0, 4] },
      },
      {
        input: 'nums = [0]',
        output: 'true',
        explanation: 'You already stand on the last index.',
        args: { nums: [0] },
      },
    ],
    edgeCases: [
      'Single element — always true, even if it is 0.',
      'A zero at index 0 with more elements — false.',
      'Zeros that can be jumped over (`[3,0,0,1]`).',
      'A zero right before the last index.',
    ],
  },

  'jump-game-ii': {
    description:
      'You start at index 0 of an integer array `nums`. From index `i` you may jump forward to any index `i + j` with `1 ≤ j ≤ nums[i]` (as long as it stays inside the array).\n\n' +
      'Return the minimum number of jumps needed to reach the last index. The tests guarantee the last index is reachable.',
    input: '`nums`: non-empty array of non-negative integers; `nums[i]` is the maximum jump length from index `i`.',
    output: 'An integer: the fewest jumps to reach index `n − 1` (0 if the array has one element).',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁴', key: true, note: 'O(n²) relaxation of every jump is ~10⁸ — aim for O(n).' },
      { text: '0 ≤ nums[i] ≤ 1000' },
      { text: 'It is guaranteed that you can reach `nums[n − 1]`.', key: true, note: 'No need to detect "impossible"; just count jumps.' },
    ],
    examples: [
      {
        input: 'nums = [2,3,1,1,4]',
        output: '2',
        explanation: 'Jump 1 step to index 1, then 3 steps to the last index. One jump cannot reach index 4.',
        args: { nums: [2, 3, 1, 1, 4] },
      },
      {
        input: 'nums = [2,3,0,1,4]',
        output: '2',
        explanation: 'Index 0 → index 1 → index 4. The 0 at index 2 is simply never used.',
        args: { nums: [2, 3, 0, 1, 4] },
      },
      {
        input: 'nums = [0]',
        output: '0',
        explanation: 'You are already at the last index.',
        args: { nums: [0] },
      },
    ],
    edgeCases: [
      'Single element — 0 jumps.',
      'First value already reaches the end (`[5,1,1,1,1,1]`) — 1 jump.',
      'All ones — n − 1 jumps.',
      'Jumping as far as possible right now is not always optimal.',
    ],
  },

  'gas-station': {
    description:
      'There are `n` gas stations on a circular route. Station `i` provides `gas[i]` units of fuel, and driving from station `i` to station `(i + 1) % n` burns `cost[i]` units.\n\n' +
      'Your car has an unlimited tank and starts empty at a station of your choice. Return the index of the starting station from which you can drive all the way around the circuit once (clockwise), or `-1` if no start works. If a solution exists, it is guaranteed to be unique.',
    input: '`gas`: array of non-negative integers, fuel available at each station. `cost`: array of non-negative integers, fuel needed to reach the next station.',
    output: 'The index of the unique valid starting station, or `-1` if the trip is impossible.',
    constraints: [
      { text: 'n == gas.length == cost.length' },
      { text: '1 ≤ n ≤ 10⁵', key: true, note: 'Simulating the loop from every start is O(n²) ≈ 10¹⁰ — aim for O(n).' },
      { text: '0 ≤ gas[i], cost[i] ≤ 10⁴' },
      { text: 'If a solution exists, it is unique.', key: true, note: 'Compare total gas with total cost: if the total is short, no start works.' },
    ],
    examples: [
      {
        input: 'gas = [1,2,3,4,5], cost = [3,4,5,1,2]',
        output: '3',
        explanation: 'Start at 3 with 4 fuel: → 4 has 4−1+5 = 8, → 0 has 8−2+1 = 7, → 1 has 7−3+2 = 6, → 2 has 6−4+3 = 5, → back to 3 with 5−5 = 0. Never negative.',
        args: { gas: [1, 2, 3, 4, 5], cost: [3, 4, 5, 1, 2] },
      },
      {
        input: 'gas = [2,3,4], cost = [3,4,3]',
        output: '-1',
        explanation: 'Total gas 9 < total cost 10, so no starting station can complete the loop.',
        args: { gas: [2, 3, 4], cost: [3, 4, 3] },
      },
    ],
    edgeCases: [
      'A single station — succeeds iff `gas[0] ≥ cost[0]`.',
      'Total gas exactly equals total cost — a valid start exists.',
      'The answer is the last station.',
      'Station 0 is the answer.',
    ],
  },

  'hand-of-straights': {
    description:
      'Alice has a hand of cards, where `hand[i]` is the value on the i-th card. She wants to rearrange them into groups so that every group has exactly `groupSize` cards and each group\'s values are consecutive (for example `3,4,5`).\n\n' +
      'Every card must be used in exactly one group. Return `true` if this is possible, otherwise `false`.',
    input: '`hand`: array of integers (card values, unsorted, with duplicates). `groupSize`: integer, size of each group.',
    output: '`true` if the cards can be split into groups of `groupSize` consecutive values, otherwise `false`.',
    constraints: [
      { text: '1 ≤ hand.length ≤ 10⁴', key: true, note: 'An O(n log n) solution is comfortable; trying all groupings is not.' },
      { text: '0 ≤ hand[i] ≤ 10⁹', key: true, note: 'Values are too large to index an array by value directly.' },
      { text: '1 ≤ groupSize ≤ hand.length', note: 'If hand.length is not a multiple of groupSize, the answer is immediately false.' },
      { text: 'Cards may repeat.' },
    ],
    examples: [
      {
        input: 'hand = [1,2,3,6,2,3,4,7,8], groupSize = 3',
        output: 'true',
        explanation: 'Groups [1,2,3], [2,3,4] and [6,7,8].',
        args: { hand: [1, 2, 3, 6, 2, 3, 4, 7, 8], groupSize: 3 },
      },
      {
        input: 'hand = [1,2,3,4,5], groupSize = 4',
        output: 'false',
        explanation: '5 cards cannot be split into groups of 4.',
        args: { hand: [1, 2, 3, 4, 5], groupSize: 4 },
      },
      {
        input: 'hand = [1,2,4,5,6,7], groupSize = 3',
        output: 'false',
        explanation: 'The card 1 must start a group 1,2,3, but there is no 3.',
        args: { hand: [1, 2, 4, 5, 6, 7], groupSize: 3 },
      },
    ],
    edgeCases: [
      '`groupSize = 1` — always true.',
      '`hand.length` not divisible by `groupSize` — false.',
      'Duplicates that must go into different groups (`[1,1,2,2,3,3]`, size 3).',
      'A gap in values in the middle of a group.',
    ],
  },

  'merge-triplets-to-form-target-triplet': {
    description:
      'You are given a list of `triplets`, each `[a, b, c]`, and a `target` triplet `[x, y, z]`. In one operation you choose two triplets `i` and `j` and replace triplet `j` with their component-wise maximum: `[max(aᵢ,aⱼ), max(bᵢ,bⱼ), max(cᵢ,cⱼ)]`.\n\n' +
      'You may apply any number of operations (including none). Return `true` if it is possible to make `target` appear as one of the triplets, otherwise `false`.',
    input: '`triplets`: list of integer triplets `[a, b, c]`. `target`: integer triplet `[x, y, z]`.',
    output: '`true` if `target` can be obtained as an element of `triplets`, otherwise `false`.',
    constraints: [
      { text: '1 ≤ triplets.length ≤ 10⁵', key: true, note: 'Trying combinations of triplets is exponential — aim for O(n).' },
      { text: 'triplets[i].length == target.length == 3' },
      { text: '1 ≤ aᵢ, bᵢ, cᵢ, x, y, z ≤ 1000' },
      { text: 'The operation only takes maximums.', key: true, note: 'A component can only grow — a triplet that exceeds the target anywhere can never be part of the answer.' },
    ],
    examples: [
      {
        input: 'triplets = [[2,5,3],[1,8,4],[1,7,5]], target = [2,7,5]',
        output: 'true',
        explanation: 'Merge [2,5,3] with [1,7,5]: max gives [2,7,5]. [1,8,4] is never used because 8 > 7.',
        args: { triplets: [[2, 5, 3], [1, 8, 4], [1, 7, 5]], target: [2, 7, 5] },
      },
      {
        input: 'triplets = [[3,4,5],[4,5,6]], target = [3,2,5]',
        output: 'false',
        explanation: 'Every triplet has a middle value above 2, and values never shrink, so the middle 2 is unreachable.',
        args: { triplets: [[3, 4, 5], [4, 5, 6]], target: [3, 2, 5] },
      },
      {
        input: 'triplets = [[2,5,3],[2,3,4],[1,2,5],[5,2,3]], target = [5,5,5]',
        output: 'true',
        explanation: 'Merge [2,5,3] and [1,2,5] to get [2,5,5], then merge with [5,2,3] to get [5,5,5].',
        args: { triplets: [[2, 5, 3], [2, 3, 4], [1, 2, 5], [5, 2, 3]], target: [5, 5, 5] },
      },
    ],
    edgeCases: [
      'One triplet already equals the target.',
      'A triplet matches one target component but exceeds another — it is unusable.',
      'Each target component is matched by a different triplet.',
      'No triplet ever reaches one of the target components.',
    ],
  },

  'partition-labels': {
    description:
      'Given a string `s`, split it into as many contiguous parts as possible so that each letter appears in at most one part.\n\n' +
      'Concatenating the parts in order must give back `s`. Return the sizes of the parts, in order from left to right.',
    input: '`s`: string of lowercase English letters.',
    output: 'An array of integers: the lengths of the parts, left to right.',
    constraints: [
      { text: '1 ≤ s.length ≤ 500', key: true, note: 'Small input, but a single O(n) scan is achievable.' },
      { text: '`s` consists of lowercase English letters.', key: true, note: 'Only 26 distinct letters — per-letter information fits in a fixed-size array.' },
      { text: 'The number of parts must be maximised.' },
    ],
    examples: [
      {
        input: 's = "ababcbacadefegdehijhklij"',
        output: '[9,7,8]',
        explanation: 'Parts "ababcbaca", "defegde", "hijhklij": every letter lives in one part. A split like "ababcbacadefegde" + "hijhklij" is also valid but has fewer parts.',
        args: { s: 'ababcbacadefegdehijhklij' },
      },
      {
        input: 's = "eccbbbbdec"',
        output: '[10]',
        explanation: '"e" appears at both ends, so the whole string must be a single part.',
        args: { s: 'eccbbbbdec' },
      },
      {
        input: 's = "abcd"',
        output: '[1,1,1,1]',
        explanation: 'All letters are distinct, so every letter can be its own part.',
        args: { s: 'abcd' },
      },
    ],
    edgeCases: [
      'A single character — `[1]`.',
      'All letters distinct — all parts have size 1.',
      'First and last letters equal — one part.',
      'All letters identical.',
    ],
  },

  'valid-parenthesis-string': {
    description:
      'You are given a string `s` made of the characters `(`, `)` and `*`. Decide whether it can be a valid parenthesis string.\n\n' +
      'Each `*` may be treated as `(`, as `)`, or as an empty string — independently for every star. The string is valid if, under some choice for the stars, every `(` has a matching `)` that comes after it and every `)` has a matching `(` before it.',
    input: '`s`: string containing only `(`, `)` and `*`.',
    output: '`true` if some interpretation of the stars makes `s` balanced, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 100', key: true, note: 'Each star has 3 meanings — 3¹⁰⁰ combinations is impossible to enumerate.' },
      { text: '`s[i]` is `(`, `)` or `*`.' },
      { text: 'Stars are flexible: each one independently becomes `(`, `)` or nothing.', key: true, note: 'You cannot fix a meaning per star up front — a choice early on affects what is valid later.' },
    ],
    examples: [
      {
        input: 's = "()"',
        output: 'true',
        explanation: 'Already balanced.',
        args: { s: '()' },
      },
      {
        input: 's = "(*)"',
        output: 'true',
        explanation: 'Treat `*` as empty: "()".',
        args: { s: '(*)' },
      },
      {
        input: 's = "(*))"',
        output: 'true',
        explanation: 'Treat `*` as `(`: "(())".',
        args: { s: '(*))' },
      },
    ],
    edgeCases: [
      'Starts with `)` (`")("`) — false; no star can help.',
      'Only stars — always true.',
      'Unmatched `(` at the end with stars before it (`"*("`) — false; a star cannot close a later `(`.',
      '`"(*"` — true, the star acts as `)`.',
    ],
  },
};
