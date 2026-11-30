import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'single-number': {
    description:
      'You are given a non-empty array of integers `nums`. Every value in the array appears exactly twice, except for one value that appears exactly once. Return that single value.\n\n' +
      'Your solution must run in linear time and use only constant extra space.',
    input: '`nums`: non-empty array of integers (may contain negatives); its length is odd.',
    output: 'The integer that occurs exactly once.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 3 · 10⁴', key: true, note: 'Comparing every pair is ~10⁹ steps — too slow; aim for a single O(n) pass.' },
      { text: '-3 · 10⁴ ≤ nums[i] ≤ 3 · 10⁴', note: 'Negatives are allowed — whatever you do must work on their binary form too.' },
      { text: 'Each element appears exactly twice except for one element, which appears exactly once.', key: true, note: 'Every value except the answer occurs an even number of times.' },
      { text: 'Required: O(n) time and O(1) extra space.', key: true, note: 'No sorting (O(n log n) or in-place modification) and no auxiliary collection of counts.' },
    ],
    examples: [
      {
        input: 'nums = [2,2,1]',
        output: '1',
        explanation: '2 appears twice; 1 appears once.',
        args: { nums: [2, 2, 1] },
      },
      {
        input: 'nums = [4,1,2,1,2]',
        output: '4',
        explanation: '1 and 2 each appear twice (not necessarily next to each other); 4 is the only value that appears once.',
        args: { nums: [4, 1, 2, 1, 2] },
      },
      {
        input: 'nums = [1]',
        output: '1',
        explanation: 'A single-element array: that element is the answer.',
        args: { nums: [1] },
      },
    ],
    edgeCases: [
      'Array of length 1.',
      'The single value is negative (`[-1,6,6]`).',
      'The single value is 0.',
      'The single value is first or last in the array.',
    ],
  },

  'number-of-1-bits': {
    description:
      'Given a positive integer `n`, return the number of `1` bits in its binary representation (also known as its Hamming weight or population count).\n\n' +
      'For example, 11 is `1011` in binary, which contains three 1-bits.',
    input: '`n`: a positive integer that fits in 32 bits.',
    output: 'An integer: how many bits of `n` are set to 1.',
    constraints: [
      { text: '1 ≤ n ≤ 2³¹ − 1', key: true, note: 'At most 32 bit positions — even checking every position is constant work; the question is how few steps you can get away with.' },
      { text: 'The answer is between 1 and 31.' },
      { text: 'Built-in population-count functions are off-limits in an interview setting.', key: true, note: 'You need to inspect or remove bits yourself.' },
    ],
    examples: [
      {
        input: 'n = 11',
        output: '3',
        explanation: '11 = 1011₂ — three bits are set.',
        args: { n: 11 },
      },
      {
        input: 'n = 128',
        output: '1',
        explanation: '128 = 10000000₂ — a power of two has exactly one set bit.',
        args: { n: 128 },
      },
      {
        input: 'n = 2147483645',
        output: '30',
        explanation: '2147483645 = 1111111111111111111111111111101₂ — 31 bits, all set except one.',
        args: { n: 2147483645 },
      },
    ],
    edgeCases: [
      'A power of two — exactly one set bit.',
      'All lower 31 bits set (2³¹ − 1) — answer 31.',
      'In languages with signed 32-bit integers, an input with the top bit set must not loop forever on a right shift that copies the sign bit.',
      'n = 1 — smallest input, answer 1.',
    ],
    followUp: 'If this function is called many times, how would you optimise it?',
  },

  'counting-bits': {
    description:
      'Given an integer `n`, return an array `ans` of length `n + 1` such that, for every `i` with `0 ≤ i ≤ n`, `ans[i]` is the number of `1` bits in the binary representation of `i`.',
    input: '`n`: a non-negative integer.',
    output: 'An array of `n + 1` integers; position `i` holds the number of set bits of `i`.',
    constraints: [
      { text: '0 ≤ n ≤ 10⁵', key: true, note: 'Counting bits for each number separately costs O(n log n) ≈ 1.7 · 10⁶ — fine, but the follow-up asks for a single O(n) pass.' },
      { text: 'Output has exactly n + 1 entries (including i = 0).' },
      { text: 'Follow-up: no built-in popcount functions and O(n) total time.', key: true, note: 'Each answer must be produced in O(1) — from answers you have already written.' },
    ],
    examples: [
      {
        input: 'n = 2',
        output: '[0,1,1]',
        explanation: '0 = 0₂ → 0, 1 = 1₂ → 1, 2 = 10₂ → 1.',
        args: { n: 2 },
      },
      {
        input: 'n = 5',
        output: '[0,1,1,2,1,2]',
        explanation: '0 → 0, 1 → 1, 2 = 10₂ → 1, 3 = 11₂ → 2, 4 = 100₂ → 1, 5 = 101₂ → 2.',
        args: { n: 5 },
      },
      {
        input: 'n = 0',
        output: '[0]',
        explanation: 'Only i = 0, which has no set bits.',
        args: { n: 0 },
      },
    ],
    edgeCases: [
      '`n = 0` — the answer is `[0]`.',
      'Powers of two — each has exactly one set bit.',
      'Numbers of the form 2ᵏ − 1 (3, 7, 15, …) — all k low bits set.',
      'Off-by-one: the array must include index `n`.',
    ],
    followUp: 'An O(n log n) solution is easy. Can you do it in linear time O(n), possibly in a single pass, without any built-in function such as `__builtin_popcount`?',
  },

  'reverse-bits': {
    description:
      'Treat the input `n` as a 32-bit unsigned integer and reverse the order of its 32 bits: bit 0 (least significant) swaps with bit 31, bit 1 with bit 30, and so on. Return the resulting 32-bit unsigned integer.\n\n' +
      'All 32 positions count, including leading zeros — e.g. `1` (`000…001`) becomes `100…000` = 2147483648. In languages without unsigned types (such as Java) the same bit pattern is simply interpreted as a signed integer; the bits are what matter.',
    input: '`n`: a 32-bit unsigned integer (0 … 2³² − 1).',
    output: 'The 32-bit unsigned integer whose binary digits are those of `n` in reverse order.',
    constraints: [
      { text: 'The input is a 32-bit unsigned integer.', key: true, note: 'Exactly 32 positions — always process all 32, leading zeros included.' },
      { text: '0 ≤ n ≤ 2³² − 1', note: 'The result can exceed 2³¹ − 1 — in signed 32-bit languages the top bit becomes the sign bit.' },
      { text: 'Follow-up: the function may be called many times.', key: true, note: 'Constant work per call (32 steps, or fewer with larger chunks) is the target.' },
    ],
    examples: [
      {
        input: 'n = 43261596',
        output: '964176192',
        explanation: '43261596 = 00000010100101000001111010011100₂; reversed: 00111001011110000010100101000000₂ = 964176192.',
        args: { n: 43261596 },
      },
      {
        input: 'n = 4294967293',
        output: '3221225471',
        explanation: '4294967293 = 11111111111111111111111111111101₂; reversed: 10111111111111111111111111111111₂ = 3221225471.',
        args: { n: 4294967293 },
      },
      {
        input: 'n = 1',
        output: '2147483648',
        explanation: 'The only set bit moves from position 0 to position 31: 2³¹ = 2147483648.',
        args: { n: 1 },
      },
    ],
    edgeCases: [
      '`n = 0` — stays 0.',
      '`n = 1` — becomes 2³¹ (does not fit in a signed 32-bit int).',
      'Palindromic bit patterns (e.g. all ones, 2³² − 1) — unchanged.',
      'Leading zeros must become trailing zeros — stopping when `n` becomes 0 gives the wrong answer.',
    ],
    followUp: 'If this function is called many times, how would you optimise it?',
  },

  'missing-number': {
    description:
      'You are given an array `nums` containing `n` distinct numbers, each taken from the range `[0, n]`. Since the range holds `n + 1` values and the array only `n`, exactly one value of the range is missing from the array. Return it.',
    input: '`nums`: array of `n` distinct integers, each in `0 … n` (unsorted).',
    output: 'The single integer in `0 … n` that does not appear in `nums`.',
    constraints: [
      { text: 'n == nums.length; 1 ≤ n ≤ 10⁴', key: true, note: 'A pairwise or repeated-scan search is O(n²) ≈ 10⁸ — aim for one O(n) pass.' },
      { text: '0 ≤ nums[i] ≤ n', key: true, note: 'You know exactly which n + 1 values should be present.' },
      { text: 'All the numbers of nums are unique.' },
      { text: 'Follow-up: O(1) extra space and O(n) runtime.', key: true, note: 'No sorting and no auxiliary "seen" array of size n + 1.' },
    ],
    examples: [
      {
        input: 'nums = [3,0,1]',
        output: '2',
        explanation: 'n = 3, so the range is 0…3. The values 0, 1, 3 are present; 2 is missing.',
        args: { nums: [3, 0, 1] },
      },
      {
        input: 'nums = [0,1]',
        output: '2',
        explanation: 'n = 2, the range is 0…2; 0 and 1 are present, so the missing value is n itself.',
        args: { nums: [0, 1] },
      },
      {
        input: 'nums = [9,6,4,2,3,5,7,0,1]',
        output: '8',
        explanation: 'n = 9, the range is 0…9; every value except 8 appears.',
        args: { nums: [9, 6, 4, 2, 3, 5, 7, 0, 1] },
      },
    ],
    edgeCases: [
      'The missing value is 0 (`[1,2,3]` → 0).',
      'The missing value is n (`[0,1]` → 2).',
      'n = 1 (`[0]` → 1, `[1]` → 0).',
      'Summing values in a fixed-width language — keep intermediate totals from overflowing for large n.',
    ],
    followUp: 'Could you implement a solution using only O(1) extra space complexity and O(n) runtime complexity?',
  },

  'sum-of-two-integers': {
    description:
      'Given two integers `a` and `b`, return their sum `a + b` — but without using the `+` or `-` operators anywhere in your solution.\n\n' +
      'The inputs and the result are ordinary signed integers; negative numbers must be handled correctly (think of them in 32-bit two’s complement).',
    input: '`a`: integer. `b`: integer. Either may be negative.',
    output: 'The integer `a + b`.',
    constraints: [
      { text: '-1000 ≤ a, b ≤ 1000', note: 'The true sum always fits in 32 bits — no real overflow to worry about.' },
      { text: 'The operators `+` and `-` are forbidden.', key: true, note: 'Arithmetic shortcuts like `a - (-b)` or `sum([a, b])` are out — the addition itself has to be reproduced.' },
      { text: 'Negative inputs are allowed.', key: true, note: 'Two’s-complement negatives have many high bits set; in languages with unbounded integers (Python) you must emulate the 32-bit width yourself or loop forever.' },
    ],
    examples: [
      {
        input: 'a = 1, b = 2',
        output: '3',
        explanation: '01₂ + 10₂ share no set bits, so the result is simply 11₂ = 3.',
        args: { a: 1, b: 2 },
      },
      {
        input: 'a = 2, b = 3',
        output: '5',
        explanation: '10₂ + 11₂: bit 1 is set in both, producing a carry into bit 2 → 101₂ = 5.',
        args: { a: 2, b: 3 },
      },
      {
        input: 'a = -2, b = 3',
        output: '1',
        explanation: 'In 32-bit two’s complement −2 is 111…110₂; adding 3 carries all the way out of the top bit, leaving 000…001₂ = 1.',
        args: { a: -2, b: 3 },
      },
    ],
    edgeCases: [
      'One operand is 0.',
      'Mixed signs whose sum is 0 (`a = 5, b = -5`).',
      'Both negative (`a = -1000, b = -1000`).',
      'Long carry chains (e.g. `a = 1, b = 0b0111…`).',
      'Python: integers are unbounded — mask to 32 bits and convert back to signed at the end.',
    ],
  },

  'reverse-integer': {
    description:
      'Given a signed 32-bit integer `x`, return `x` with its decimal digits reversed, keeping the sign. Leading zeros produced by the reversal are dropped (e.g. 120 → 21).\n\n' +
      'If the reversed value falls outside the signed 32-bit range `[-2³¹, 2³¹ − 1]`, return 0 instead.\n\n' +
      'Assume the environment cannot store 64-bit integers (signed or unsigned): you must detect the overflow without ever holding a value outside the 32-bit range.',
    input: '`x`: a signed 32-bit integer.',
    output: 'The digit-reversed integer with the same sign, or 0 if it does not fit in a signed 32-bit integer.',
    constraints: [
      { text: '-2³¹ ≤ x ≤ 2³¹ − 1', key: true, note: 'At most 10 digits — the work is tiny; the difficulty is entirely in the range check.' },
      { text: 'No 64-bit (or wider) integers may be used.', key: true, note: 'You cannot compute the reversed value first and compare afterwards — check before each step that could overflow.' },
      { text: 'Return 0 when the reversed number overflows.', key: true },
    ],
    examples: [
      {
        input: 'x = 123',
        output: '321',
        explanation: 'Digits 1, 2, 3 read backwards give 321, which fits.',
        args: { x: 123 },
      },
      {
        input: 'x = -120',
        output: '-21',
        explanation: 'Reversing the digits of 120 gives 021 = 21; the sign is kept, giving −21.',
        args: { x: -120 },
      },
      {
        input: 'x = 1534236469',
        output: '0',
        explanation: 'The reversal 9646324351 exceeds 2³¹ − 1 = 2147483647, so the answer is 0.',
        args: { x: 1534236469 },
      },
    ],
    edgeCases: [
      '`x = 0` — answer 0.',
      'Trailing zeros (`120` → `21`).',
      'Negative numbers — and remember the language’s `%` / `/` behaviour on negatives (Python floors, Java/C++ truncate).',
      'Reversal overflows (`1534236469`) — return 0.',
      '`x = -2³¹` — its absolute value does not fit in a signed 32-bit int; the reversal overflows, so 0.',
    ],
  },
};
