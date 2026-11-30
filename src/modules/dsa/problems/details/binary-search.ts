import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'binary-search': {
    description:
      'You are given an array of integers `nums` sorted in ascending order with no repeated values, and an integer `target`. Return the index at which `target` appears in `nums`, or `-1` if it does not appear.\n\n' +
      'Your algorithm must run in O(log n) time.',
    input: '`nums`: array of distinct integers sorted in ascending order. `target`: integer to look for.',
    output: 'The index of `target` in `nums`, or `-1` if it is absent.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁴', note: 'A plain scan would pass on size alone — the time requirement is what rules it out.' },
      { text: '-10⁴ < nums[i], target < 10⁴' },
      { text: 'All values in nums are unique.', note: 'At most one index can match.' },
      { text: 'nums is sorted in ascending order.', key: true, note: 'Sorted input — one comparison tells you which side of a position the target must be on.' },
      { text: 'Required time: O(log n).', key: true, note: 'Looking at every element is O(n) — too slow by the problem\'s own rule.' },
    ],
    examples: [
      {
        input: 'nums = [-1,0,3,5,9,12], target = 9',
        output: '4',
        explanation: '9 is stored at index 4.',
        args: { nums: [-1, 0, 3, 5, 9, 12], target: 9 },
      },
      {
        input: 'nums = [-1,0,3,5,9,12], target = 2',
        output: '-1',
        explanation: '2 would sit between 0 and 3, but it is not in the array.',
        args: { nums: [-1, 0, 3, 5, 9, 12], target: 2 },
      },
      {
        input: 'nums = [5], target = 5',
        output: '0',
        explanation: 'A single element that matches.',
        args: { nums: [5], target: 5 },
      },
    ],
    edgeCases: [
      'Single-element array, matching and not matching.',
      'Target is the first or the last element.',
      'Target smaller than every element or larger than every element.',
      'Target falls between two adjacent values.',
    ],
  },

  'search-a-2d-matrix': {
    description:
      'You are given an `m x n` integer matrix with two properties: each row is sorted in non-decreasing order, and the first value of each row is greater than the last value of the row above it. Given an integer `target`, report whether it appears anywhere in the matrix.\n\n' +
      'Your solution must run in O(log(m · n)) time.',
    input: '`matrix`: a 2-D array of integers (list of rows) with the two ordering properties above. `target`: integer to look for.',
    output: '`true` if `target` is in the matrix, otherwise `false`.',
    constraints: [
      { text: 'm == matrix.length, n == matrix[i].length, 1 ≤ m, n ≤ 100' },
      { text: '-10⁴ ≤ matrix[i][j], target ≤ 10⁴' },
      { text: 'Rows are sorted, and each row starts above where the previous row ended.', key: true, note: 'Read row by row, the whole matrix is one sorted sequence of m·n values.' },
      { text: 'Required time: O(log(m · n)).', key: true, note: 'Visiting every cell is O(m·n), and even walking one row or column is O(m + n) — both too slow.' },
    ],
    examples: [
      {
        input: 'matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 3',
        output: 'true',
        explanation: '3 is in the first row.',
        args: { matrix: [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], target: 3 },
      },
      {
        input: 'matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 13',
        output: 'false',
        explanation: '13 would belong in the second row between 11 and 16, but it is not there.',
        args: { matrix: [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], target: 13 },
      },
      {
        input: 'matrix = [[1,3,5,7],[10,11,16,20],[23,30,34,60]], target = 21',
        output: 'false',
        explanation: '21 is larger than the end of row 1 (20) and smaller than the start of row 2 (23), so it falls between rows.',
        args: { matrix: [[1, 3, 5, 7], [10, 11, 16, 20], [23, 30, 34, 60]], target: 21 },
      },
    ],
    edgeCases: [
      'A single row or a single column.',
      'A 1 × 1 matrix.',
      'Target smaller than `matrix[0][0]` or larger than the last cell.',
      'Target that falls in the gap between two rows.',
    ],
  },

  'koko-eating-bananas': {
    description:
      'Koko has `n` piles of bananas; pile `i` holds `piles[i]` bananas. The guards will come back in `h` hours.\n\n' +
      'Koko picks a fixed eating speed of `k` bananas per hour. Each hour she chooses one pile and eats `k` bananas from it; if that pile has fewer than `k` bananas left, she finishes it and does not touch any other pile for the rest of that hour.\n\n' +
      'Return the smallest integer `k` that lets her finish every pile within `h` hours.',
    input: '`piles`: array of positive integers (bananas per pile). `h`: integer number of hours available.',
    output: 'The minimum integer eating speed `k` such that all piles are eaten in at most `h` hours.',
    constraints: [
      { text: '1 ≤ piles.length ≤ 10⁴' },
      { text: 'piles.length ≤ h ≤ 10⁹', note: 'There is always at least one hour per pile, so an answer always exists.' },
      { text: '1 ≤ piles[i] ≤ 10⁹', key: true, note: 'The answer lies in [1, max(piles)] — up to 10⁹ candidate speeds; trying them one by one (each costing O(n)) is far too slow.' },
      { text: 'Hours for a given k = Σ ceil(piles[i] / k).', key: true, note: 'Checking one speed is a cheap O(n) pass, and a faster speed never needs more hours.' },
    ],
    examples: [
      {
        input: 'piles = [3,6,7,11], h = 8',
        output: '4',
        explanation: 'At k = 4 the piles take 1 + 2 + 2 + 3 = 8 hours, which fits. At k = 3 they would take 1 + 2 + 3 + 4 = 10 hours, which is too many.',
        args: { piles: [3, 6, 7, 11], h: 8 },
      },
      {
        input: 'piles = [30,11,23,4,20], h = 5',
        output: '30',
        explanation: 'With exactly one hour per pile, she must finish the biggest pile (30) in one hour.',
        args: { piles: [30, 11, 23, 4, 20], h: 5 },
      },
      {
        input: 'piles = [30,11,23,4,20], h = 6',
        output: '23',
        explanation: 'At k = 23 the hours are 2 + 1 + 1 + 1 + 1 = 6. At k = 22 the pile of 23 also needs 2 hours, giving 7 — too slow.',
        args: { piles: [30, 11, 23, 4, 20], h: 6 },
      },
    ],
    edgeCases: [
      '`h == piles.length` → the answer is `max(piles)`.',
      'Very large `h` → the answer can be 1.',
      'A single pile.',
      'Huge pile sizes (10⁹) — use integer ceiling division, avoid floating point.',
    ],
  },

  'find-minimum-in-rotated-sorted-array': {
    description:
      'An array of `n` distinct integers was sorted in ascending order and then rotated between 1 and `n` times. Rotating once moves the last element to the front, so `[0,1,2,4,5,6,7]` rotated 4 times becomes `[4,5,6,7,0,1,2]` (and rotating `n` times gives back the sorted array).\n\n' +
      'Given the rotated array `nums`, return its minimum element. Your algorithm must run in O(log n) time.',
    input: '`nums`: array of distinct integers that is a rotation of an ascending sorted array.',
    output: 'The smallest value in `nums`.',
    constraints: [
      { text: 'n == nums.length, 1 ≤ n ≤ 5000' },
      { text: '-5000 ≤ nums[i] ≤ 5000' },
      { text: 'All integers are unique.', key: true, note: 'No equal values, so comparing two elements always tells you which is bigger.' },
      { text: 'nums is a sorted array rotated 1 to n times.', key: true, note: 'The array is two ascending runs; the minimum is where the second run starts.' },
      { text: 'Required time: O(log n).', key: true, note: 'A linear scan is O(n) — too slow by the problem\'s rule.' },
    ],
    examples: [
      {
        input: 'nums = [3,4,5,1,2]',
        output: '1',
        explanation: 'The original array [1,2,3,4,5] was rotated 3 times; the minimum 1 sits where the values drop.',
        args: { nums: [3, 4, 5, 1, 2] },
      },
      {
        input: 'nums = [4,5,6,7,0,1,2]',
        output: '0',
        explanation: 'The drop from 7 to 0 marks the start of the original array.',
        args: { nums: [4, 5, 6, 7, 0, 1, 2] },
      },
      {
        input: 'nums = [11,13,15,17]',
        output: '11',
        explanation: 'Rotated n times, the array is back in sorted order, so the first element is the minimum.',
        args: { nums: [11, 13, 15, 17] },
      },
    ],
    edgeCases: [
      'Not rotated at all (rotated n times) — minimum is at index 0.',
      'Minimum at the very end (`[2,3,4,5,1]`).',
      'Single element.',
      'Two elements (`[2,1]`).',
    ],
  },

  'search-in-rotated-sorted-array': {
    description:
      'An array of distinct integers was sorted in ascending order and then possibly rotated at an unknown pivot index `k`, so that it became `[nums[k], …, nums[n-1], nums[0], …, nums[k-1]]`. For example `[0,1,2,4,5,6,7]` rotated at index 3 becomes `[4,5,6,7,0,1,2]`.\n\n' +
      'Given the rotated array `nums` and an integer `target`, return the index of `target` in `nums`, or `-1` if it is not present. Your algorithm must run in O(log n) time.',
    input: '`nums`: array of distinct integers, a possibly-rotated ascending array. `target`: integer to look for.',
    output: 'The index of `target` in `nums`, or `-1`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 5000' },
      { text: '-10⁴ ≤ nums[i], target ≤ 10⁴' },
      { text: 'All values of nums are unique.', key: true, note: 'At most one match, and comparisons are never ambiguous.' },
      { text: 'nums is an ascending array, possibly rotated.', key: true, note: 'Split anywhere and at least one of the two parts is fully in ascending order.' },
      { text: 'Required time: O(log n).', key: true, note: 'Scanning every element is O(n) — too slow by the problem\'s rule.' },
    ],
    examples: [
      {
        input: 'nums = [4,5,6,7,0,1,2], target = 0',
        output: '4',
        explanation: '0 is at index 4, right after the drop from 7.',
        args: { nums: [4, 5, 6, 7, 0, 1, 2], target: 0 },
      },
      {
        input: 'nums = [4,5,6,7,0,1,2], target = 3',
        output: '-1',
        explanation: '3 is larger than everything in the second run and smaller than everything in the first, so it is absent.',
        args: { nums: [4, 5, 6, 7, 0, 1, 2], target: 3 },
      },
      {
        input: 'nums = [1], target = 0',
        output: '-1',
        explanation: 'The only element is 1.',
        args: { nums: [1], target: 0 },
      },
    ],
    edgeCases: [
      'Array not rotated at all.',
      'Target in the first (left) run vs. the second (right) run.',
      'Single-element array.',
      'Target equal to the first or last element.',
    ],
  },

  'time-based-key-value-store': {
    description:
      'Design a time-based key-value store that keeps several values for the same key, each stamped with the time it was written, and can answer "what was the value of this key at time t?".\n\n' +
      'Implement the `TimeMap` class:\n' +
      '- `TimeMap()` creates an empty store.\n' +
      '- `set(key, value, timestamp)` records `value` for `key` at time `timestamp`.\n' +
      '- `get(key, timestamp)` returns the value written by the `set` call for `key` with the largest `timestamp_prev` such that `timestamp_prev ≤ timestamp`. If there is no such call (the key was never set, or only at later times), it returns the empty string `""`.',
    input:
      '`ops`: a list of operations applied in order to one `TimeMap`: `["set", key, value, timestamp]` or `["get", key, timestamp]`.',
    output: 'The results of the `get` calls, in order (`set` returns nothing).',
    constraints: [
      { text: '1 ≤ key.length, value.length ≤ 100; keys and values are lowercase letters and digits.' },
      { text: '1 ≤ timestamp ≤ 10⁷' },
      { text: 'All timestamps passed to `set` are strictly increasing.', key: true, note: 'Each key\'s history is recorded already in time order — no sorting needed.' },
      { text: 'At most 2·10⁵ calls to `set` and `get` in total.', key: true, note: 'Scanning a key\'s whole history on every get can be O(n) per call, ~10¹⁰ overall — each get must be faster than linear.' },
    ],
    examples: [
      {
        input: 'set("foo","bar",1), get("foo",1), get("foo",3), set("foo","bar2",4), get("foo",4), get("foo",5)',
        output: '["bar","bar","bar2","bar2"]',
        explanation: 'At time 1 and 3 the latest write is "bar" (time 1). After "bar2" is written at time 4, both get(4) and get(5) see it.',
        args: { ops: [['set', 'foo', 'bar', 1], ['get', 'foo', 1], ['get', 'foo', 3], ['set', 'foo', 'bar2', 4], ['get', 'foo', 4], ['get', 'foo', 5]] },
      },
      {
        input: 'set("foo","v1",1), set("foo","v2",4), get("foo",0), get("bar",3)',
        output: '["",""]',
        explanation: 'Time 0 is before the first write to "foo", and "bar" was never set, so both gets return the empty string.',
        args: { ops: [['set', 'foo', 'v1', 1], ['set', 'foo', 'v2', 4], ['get', 'foo', 0], ['get', 'bar', 3]] },
      },
    ],
    edgeCases: [
      '`get` with a timestamp before the key\'s first `set` → `""`.',
      '`get` for a key that was never set → `""`.',
      '`get` with a timestamp exactly equal to a stored one.',
      '`get` with a timestamp after the last write → the newest value.',
      'Several keys interleaved — each key has its own history.',
    ],
  },

  'median-of-two-sorted-arrays': {
    description:
      'You are given two arrays `nums1` (length `m`) and `nums2` (length `n`), each sorted in ascending order. Return the median of all `m + n` values taken together.\n\n' +
      'The median is the middle value of the combined sorted list; when the total count is even it is the average of the two middle values. The overall run time must be O(log(m + n)).',
    input: '`nums1`, `nums2`: arrays of integers, each sorted in ascending order (either one may be empty, but not both).',
    output: 'The median as a floating-point number (e.g. `2.0` or `2.5`).',
    constraints: [
      { text: 'nums1.length == m, nums2.length == n, 0 ≤ m, n ≤ 1000, 1 ≤ m + n ≤ 2000' },
      { text: '-10⁶ ≤ nums1[i], nums2[i] ≤ 10⁶' },
      { text: 'Both arrays are sorted in ascending order.', key: true, note: 'Exploit the existing order rather than re-sorting.' },
      { text: 'Required time: O(log(m + n)).', key: true, note: 'Merging the arrays (or stepping through them to the middle) is O(m + n) — too slow by the problem\'s rule.' },
    ],
    examples: [
      {
        input: 'nums1 = [1,3], nums2 = [2]',
        output: '2.0',
        explanation: 'The combined values are [1,2,3]; the middle one is 2.',
        args: { nums1: [1, 3], nums2: [2] },
      },
      {
        input: 'nums1 = [1,2], nums2 = [3,4]',
        output: '2.5',
        explanation: 'The combined values are [1,2,3,4]; the two middle values are 2 and 3, so the median is (2 + 3) / 2 = 2.5.',
        args: { nums1: [1, 2], nums2: [3, 4] },
      },
      {
        input: 'nums1 = [], nums2 = [2,5,9]',
        output: '5.0',
        explanation: 'With one array empty, the median is just the middle of the other one.',
        args: { nums1: [], nums2: [2, 5, 9] },
      },
    ],
    edgeCases: [
      'One array empty.',
      'Every value of one array is smaller than every value of the other.',
      'Odd vs. even total length.',
      'Arrays of very different lengths (1 vs 1000).',
      'Duplicate values shared between the arrays.',
    ],
  },
};
