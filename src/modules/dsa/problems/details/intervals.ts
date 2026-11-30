import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'insert-interval': {
    description:
      'You are given an array `intervals` of non-overlapping intervals `[start, end]`, sorted in ascending order by `start`, and one more interval `newInterval = [start, end]`.\n\n' +
      'Insert `newInterval` into `intervals` so that the result is still sorted by start and still has no overlapping intervals, merging any intervals that overlap with it. Intervals that share an endpoint (e.g. `[1,5]` and `[5,7]`) count as overlapping. You may build and return a new array.',
    input: '`intervals`: array of `[start, end]` pairs, sorted by start and pairwise non-overlapping. `newInterval`: one `[start, end]` pair.',
    output: 'The resulting array of `[start, end]` intervals, sorted by start, with no overlaps.',
    constraints: [
      { text: '0 ≤ intervals.length ≤ 10⁴' },
      { text: 'intervals is sorted by start and its intervals do not overlap', key: true, note: 'Input is already ordered — a single left-to-right pass is enough; no need to sort, O(n).' },
      { text: '0 ≤ start ≤ end ≤ 10⁵ (for every interval and for newInterval)' },
      { text: 'newInterval.length == 2', key: true, note: 'Only one interval is added, so only one contiguous run of existing intervals can be affected.' },
    ],
    examples: [
      {
        input: 'intervals = [[1,3],[6,9]], newInterval = [2,5]',
        output: '[[1,5],[6,9]]',
        explanation: '[2,5] overlaps [1,3], giving [1,5]; [6,9] starts after 5, so it is untouched.',
        args: {
          intervals: [
            [1, 3],
            [6, 9],
          ],
          newInterval: [2, 5],
        },
      },
      {
        input: 'intervals = [[1,2],[3,5],[6,7],[8,10],[12,16]], newInterval = [4,8]',
        output: '[[1,2],[3,10],[12,16]]',
        explanation: '[4,8] overlaps [3,5], [6,7] and [8,10] (sharing the endpoint 8), so they all merge into [3,10]. [1,2] ends before 4 and [12,16] starts after 10.',
        args: {
          intervals: [
            [1, 2],
            [3, 5],
            [6, 7],
            [8, 10],
            [12, 16],
          ],
          newInterval: [4, 8],
        },
      },
      {
        input: 'intervals = [], newInterval = [5,7]',
        output: '[[5,7]]',
        explanation: 'With nothing to merge, the result is just the new interval.',
        args: { intervals: [], newInterval: [5, 7] },
      },
    ],
    edgeCases: [
      'Empty `intervals` — return `[newInterval]`.',
      'The new interval goes before all or after all existing intervals.',
      'The new interval swallows every existing interval.',
      'Touching endpoints (`[1,5]` + `[5,7]`) must merge.',
      'The new interval falls in a gap between two intervals without touching either.',
    ],
  },

  'merge-intervals': {
    description:
      'You are given an array `intervals` where `intervals[i] = [start, end]`, in no particular order. Merge every group of overlapping intervals and return the array of non-overlapping intervals that covers exactly the same points as the input.\n\n' +
      'Two intervals overlap if they share at least one point — so intervals that merely touch at an endpoint, like `[1,4]` and `[4,5]`, are merged.',
    input: '`intervals`: non-empty array of `[start, end]` pairs (start ≤ end), unsorted.',
    output: 'The merged, non-overlapping intervals (any order is accepted; shown here sorted by start).',
    constraints: [
      { text: '1 ≤ intervals.length ≤ 10⁴', key: true, note: 'Comparing every pair and re-merging is O(n²) or worse; O(n log n) is the target.' },
      { text: 'intervals[i].length == 2' },
      { text: '0 ≤ start ≤ end ≤ 10⁴' },
      { text: 'Intervals are given in arbitrary order', key: true, note: 'Overlapping intervals may be far apart in the input — the given order carries no information.' },
    ],
    examples: [
      {
        input: 'intervals = [[1,3],[2,6],[8,10],[15,18]]',
        output: '[[1,6],[8,10],[15,18]]',
        explanation: '[1,3] and [2,6] overlap on 2..3, so they become [1,6]. The other two overlap nothing.',
        args: {
          intervals: [
            [1, 3],
            [2, 6],
            [8, 10],
            [15, 18],
          ],
        },
      },
      {
        input: 'intervals = [[1,4],[4,5]]',
        output: '[[1,5]]',
        explanation: 'They share the point 4, which counts as overlapping.',
        args: {
          intervals: [
            [1, 4],
            [4, 5],
          ],
        },
      },
      {
        input: 'intervals = [[4,7],[1,4]]',
        output: '[[1,7]]',
        explanation: 'Out of order in the input, but [1,4] and [4,7] touch at 4, so they merge into [1,7].',
        args: {
          intervals: [
            [4, 7],
            [1, 4],
          ],
        },
      },
    ],
    edgeCases: [
      'A single interval — returned as is.',
      'Touching endpoints must merge.',
      'An interval nested completely inside another (`[1,10]` and `[2,3]`).',
      'Unsorted input where the overlap partner appears much later.',
      'Point intervals like `[5,5]`.',
    ],
  },

  'non-overlapping-intervals': {
    description:
      'You are given an array of intervals `intervals[i] = [start, end]`. Return the minimum number of intervals you need to remove so that the rest are pairwise non-overlapping.\n\n' +
      'Intervals that only touch at a single point are NOT overlapping — e.g. `[1,2]` and `[2,3]` can both stay.',
    input: '`intervals`: non-empty array of `[start, end]` pairs with start < end, in any order.',
    output: 'An integer: the smallest number of intervals to remove.',
    constraints: [
      { text: '1 ≤ intervals.length ≤ 10⁵', key: true, note: 'Trying subsets is exponential and even O(n²) ≈ 10¹⁰ is too slow — aim for O(n log n).' },
      { text: 'intervals[i].length == 2' },
      { text: '-5·10⁴ ≤ start < end ≤ 5·10⁴', note: 'Coordinates may be negative; every interval has positive length.' },
      { text: 'Touching at an endpoint is allowed', key: true, note: 'Use a strict comparison when deciding whether two intervals clash.' },
    ],
    examples: [
      {
        input: 'intervals = [[1,2],[2,3],[3,4],[1,3]]',
        output: '1',
        explanation: 'Removing [1,3] leaves [1,2],[2,3],[3,4], which only touch at endpoints.',
        args: {
          intervals: [
            [1, 2],
            [2, 3],
            [3, 4],
            [1, 3],
          ],
        },
      },
      {
        input: 'intervals = [[1,2],[1,2],[1,2]]',
        output: '2',
        explanation: 'All three are the same interval; only one copy can be kept.',
        args: {
          intervals: [
            [1, 2],
            [1, 2],
            [1, 2],
          ],
        },
      },
      {
        input: 'intervals = [[1,2],[2,3]]',
        output: '0',
        explanation: 'They only touch at 2, which is not an overlap, so nothing needs removing.',
        args: {
          intervals: [
            [1, 2],
            [2, 3],
          ],
        },
      },
    ],
    edgeCases: [
      'A single interval — answer 0.',
      'Identical duplicate intervals.',
      'One very long interval covering many short ones — removing the long one is best.',
      'Touching endpoints are not overlaps.',
      'Negative coordinates.',
    ],
  },

  'meeting-rooms': {
    description:
      'You are given an array of meeting time intervals `intervals[i] = [start, end]`. Decide whether one person could attend every meeting — that is, whether no two meetings overlap.\n\n' +
      'A meeting ending at time `t` and another starting at time `t` do not overlap (back-to-back meetings are fine).',
    input: '`intervals`: array of `[start, end]` pairs with start < end, in any order (may be empty).',
    output: '`true` if no two meetings overlap, otherwise `false`.',
    constraints: [
      { text: '0 ≤ intervals.length ≤ 10⁴', key: true, note: 'Checking every pair is ~5·10⁷ comparisons — O(n log n) is comfortable.' },
      { text: 'intervals[i].length == 2' },
      { text: '0 ≤ start < end ≤ 10⁶', note: 'Times are too large to mark every minute in an array cheaply.' },
      { text: 'Meetings are in arbitrary order', key: true, note: 'Two clashing meetings can be anywhere in the input.' },
    ],
    examples: [
      {
        input: 'intervals = [[0,30],[5,10],[15,20]]',
        output: 'false',
        explanation: '[0,30] overlaps both [5,10] and [15,20].',
        args: {
          intervals: [
            [0, 30],
            [5, 10],
            [15, 20],
          ],
        },
      },
      {
        input: 'intervals = [[7,10],[2,4]]',
        output: 'true',
        explanation: '[2,4] ends before [7,10] starts, so both can be attended.',
        args: {
          intervals: [
            [7, 10],
            [2, 4],
          ],
        },
      },
      {
        input: 'intervals = [[9,10],[0,4],[5,9],[4,6]]',
        output: 'false',
        explanation: '[4,6] and [5,9] overlap on 5..6. ([0,4]/[4,6] and [5,9]/[9,10] only touch, which is fine.)',
        args: {
          intervals: [
            [9, 10],
            [0, 4],
            [5, 9],
            [4, 6],
          ],
        },
      },
    ],
    edgeCases: [
      'No meetings — true.',
      'A single meeting — true.',
      'Back-to-back meetings (`[1,5]`,`[5,8]`) — true.',
      'The clashing pair is not adjacent in the input order.',
    ],
  },

  'meeting-rooms-ii': {
    description:
      'You are given an array of meeting time intervals `intervals[i] = [start, end]`. Return the minimum number of conference rooms needed so that every meeting can take place.\n\n' +
      'A room becomes free at a meeting\'s end time and can immediately host a meeting starting at that same time.',
    input: '`intervals`: non-empty array of `[start, end]` pairs with start < end, in any order.',
    output: 'An integer: the minimum number of rooms required.',
    constraints: [
      { text: '1 ≤ intervals.length ≤ 10⁴', key: true, note: 'O(n²) is borderline; aim for O(n log n).' },
      { text: '0 ≤ start < end ≤ 10⁶', key: true, note: 'Times are large, so marking every time unit is wasteful — only the n starts and n ends matter.' },
      { text: 'A meeting ending at t and one starting at t can share a room.', note: 'When a start and an end happen at the same time, the end frees its room first.' },
    ],
    examples: [
      {
        input: 'intervals = [[0,30],[5,10],[15,20]]',
        output: '2',
        explanation: '[0,30] needs a room the whole time; [5,10] and [15,20] don\'t overlap each other, so they can share a second room.',
        args: {
          intervals: [
            [0, 30],
            [5, 10],
            [15, 20],
          ],
        },
      },
      {
        input: 'intervals = [[7,10],[2,4]]',
        output: '1',
        explanation: 'The meetings never overlap, so one room suffices.',
        args: {
          intervals: [
            [7, 10],
            [2, 4],
          ],
        },
      },
      {
        input: 'intervals = [[1,5],[2,6],[3,7]]',
        output: '3',
        explanation: 'At time 3 all three meetings are running at once, so three rooms are needed.',
        args: {
          intervals: [
            [1, 5],
            [2, 6],
            [3, 7],
          ],
        },
      },
    ],
    edgeCases: [
      'A single meeting — 1 room.',
      'Back-to-back meetings (`[1,5]`,`[5,10]`) share one room.',
      'All meetings overlap at one moment — answer n.',
      'Many meetings starting at the same time.',
    ],
  },

  'minimum-interval-to-include-each-query': {
    description:
      'You are given a 2-D array `intervals` where `intervals[i] = [left, right]` describes the inclusive interval from `left` to `right`. The size of an interval is the number of integers it contains: `right - left + 1`.\n\n' +
      'You are also given an array `queries`. The answer to `queries[j]` is the size of the SMALLEST interval `i` with `left ≤ queries[j] ≤ right`. If no interval contains the query, the answer is `-1`.\n\n' +
      'Return an array with the answer for every query, in the original order of `queries`.',
    input: '`intervals`: array of `[left, right]` pairs (inclusive, left ≤ right). `queries`: array of integers, in any order (may repeat).',
    output: 'An array `answer` with `answer[j]` = size of the smallest interval containing `queries[j]`, or `-1`; same order as `queries`.',
    constraints: [
      { text: '1 ≤ intervals.length ≤ 10⁵', key: true, note: 'Checking every interval for every query is 10¹⁰ — too slow; aim for O((n + q) log(n + q)).' },
      { text: '1 ≤ queries.length ≤ 10⁵', key: true, note: 'Queries can be answered in any order internally, as long as the results go back to their original positions.' },
      { text: '1 ≤ left ≤ right ≤ 10⁷', note: 'Coordinates too large to precompute an answer for every point.' },
      { text: '1 ≤ queries[j] ≤ 10⁷' },
    ],
    examples: [
      {
        input: 'intervals = [[1,4],[2,4],[3,6],[4,4]], queries = [2,3,4,5]',
        output: '[3,3,1,4]',
        explanation: 'Query 2: [2,4] (size 3) is the smallest containing it. Query 3: [2,4] again → 3. Query 4: [4,4] has size 1. Query 5: only [3,6] contains it → 4.',
        args: {
          intervals: [
            [1, 4],
            [2, 4],
            [3, 6],
            [4, 4],
          ],
          queries: [2, 3, 4, 5],
        },
      },
      {
        input: 'intervals = [[2,3],[2,5],[1,8],[20,25]], queries = [2,19,5,22]',
        output: '[2,-1,4,6]',
        explanation: 'Query 2: [2,3] → 2. Query 19: no interval contains it → -1. Query 5: [2,5] → 4. Query 22: [20,25] → 6.',
        args: {
          intervals: [
            [2, 3],
            [2, 5],
            [1, 8],
            [20, 25],
          ],
          queries: [2, 19, 5, 22],
        },
      },
    ],
    edgeCases: [
      'A query covered by no interval — -1.',
      'A query exactly on an interval\'s left or right endpoint (endpoints are inclusive).',
      'Queries given unsorted — answers must come back in input order.',
      'Duplicate queries.',
      'Single-point intervals like `[4,4]` (size 1).',
    ],
  },
};
