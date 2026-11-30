import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'kth-largest-element-in-a-stream': {
    description:
      'Design a class that, given a stream of test scores arriving one at a time, can always report the `k`-th highest score seen so far. Implement `KthLargest`:\n\n' +
      '- `KthLargest(int k, int[] nums)` initialises the object with `k` and the scores already in `nums`.\n' +
      '- `int add(int val)` adds `val` to the stream and returns the element that is currently the `k`-th largest of everything seen so far.\n\n' +
      'The `k`-th largest is taken by sorted position, not among distinct values: in `[5,5,4]` the 2nd largest is 5.',
    input: '`k`: integer. `nums`: the initial scores. `ops`: the sequence of calls, each `["add", val]`.',
    output: 'The list of values returned by each `add` call, in order.',
    constraints: [
      { text: '0 ≤ nums.length ≤ 10⁴ and 1 ≤ k ≤ nums.length + 1', note: 'There are always at least k values once the first `add` happens.' },
      { text: '-10⁴ ≤ nums[i], val ≤ 10⁴' },
      { text: 'At most 10⁴ calls to `add`', key: true, note: 'Re-sorting up to 2·10⁴ values on every call is ~10⁴ · n log n — far more work than needed.' },
      { text: 'Only the `k`-th largest is ever asked for, and values are only added, never removed.', key: true, note: 'Values below the current k-th largest can never matter again.' },
    ],
    examples: [
      {
        input: 'k = 3, nums = [4,5,8,2], ops = [add(3), add(5), add(10), add(9), add(4)]',
        output: '[4,5,5,8,8]',
        explanation: 'After add(3) the top three are 8,5,4 → 4. add(5): 8,5,5 → 5. add(10): 10,8,5 → 5. add(9): 10,9,8 → 8. add(4) does not enter the top three → 8.',
        args: { k: 3, nums: [4, 5, 8, 2], ops: [['add', 3], ['add', 5], ['add', 10], ['add', 9], ['add', 4]] },
      },
      {
        input: 'k = 4, nums = [7,7,7,7,8,3], ops = [add(2), add(10), add(9), add(9)]',
        output: '[7,7,7,8]',
        explanation: 'Duplicates count separately. Top four after add(2): 8,7,7,7 → 7. After add(10): 10,8,7,7 → 7. After add(9): 10,9,8,7 → 7. After another add(9): 10,9,9,8 → 8.',
        args: { k: 4, nums: [7, 7, 7, 7, 8, 3], ops: [['add', 2], ['add', 10], ['add', 9], ['add', 9]] },
      },
      {
        input: 'k = 1, nums = [], ops = [add(-3), add(2), add(1)]',
        output: '[-3,2,2]',
        explanation: 'With k = 1 the answer is the maximum so far: -3, then 2, and 1 does not beat 2.',
        args: { k: 1, nums: [], ops: [['add', -3], ['add', 2], ['add', 1]] },
      },
    ],
    edgeCases: [
      '`nums` starts with only k − 1 values (or is empty when k = 1).',
      'Duplicate values — each copy counts as its own position.',
      'An added value smaller than the current answer changes nothing.',
      'Negative values.',
    ],
  },

  'last-stone-weight': {
    description:
      'You are given an array `stones` where `stones[i]` is the weight of the i-th stone. Play the following game: on each turn, pick the two HEAVIEST stones, with weights `x ≤ y`, and smash them together.\n\n' +
      'If `x == y`, both stones are destroyed. If `x != y`, the stone of weight `x` is destroyed and the other stone now weighs `y - x`.\n\n' +
      'The game ends when at most one stone is left. Return the weight of the remaining stone, or `0` if no stones remain.',
    input: '`stones`: array of positive integer weights.',
    output: 'The weight of the last remaining stone, or `0` if none remain.',
    constraints: [
      { text: '1 ≤ stones.length ≤ 30', note: 'Small enough that even re-sorting every turn passes, but think about the general cost.' },
      { text: '1 ≤ stones[i] ≤ 1000' },
      { text: 'Every turn needs the two largest weights of a collection that keeps changing.', key: true, note: 'Each turn removes up to two items and may insert one new one — re-sorting each time is O(n log n) per turn.' },
    ],
    examples: [
      {
        input: 'stones = [2,7,4,1,8,1]',
        output: '1',
        explanation: 'Smash 7 and 8 → 1, giving [2,4,1,1,1]. Smash 2 and 4 → 2: [2,1,1,1]. Smash 2 and 1 → 1: [1,1,1]. Smash 1 and 1 → both gone: [1]. One stone of weight 1 remains.',
        args: { stones: [2, 7, 4, 1, 8, 1] },
      },
      {
        input: 'stones = [1]',
        output: '1',
        explanation: 'Only one stone, so no smash happens.',
        args: { stones: [1] },
      },
      {
        input: 'stones = [3,3]',
        output: '0',
        explanation: 'The two equal stones destroy each other and nothing is left.',
        args: { stones: [3, 3] },
      },
    ],
    edgeCases: [
      'A single stone — return its weight.',
      'All stones cancel out — return 0.',
      'All stones equal (even vs odd count).',
      'One stone much heavier than the rest combined.',
    ],
  },

  'k-closest-points-to-origin': {
    description:
      'You are given an array `points` where `points[i] = [xᵢ, yᵢ]` is a point on the X-Y plane, and an integer `k`. Return the `k` points closest to the origin `(0, 0)`.\n\n' +
      'Distance is the usual Euclidean distance √(x² + y²). You may return the answer in any order; the answer is guaranteed to be unique apart from that order.',
    input: '`points`: array of `[x, y]` integer pairs. `k`: how many points to return.',
    output: 'The `k` closest points as `[x, y]` pairs, in any order.',
    constraints: [
      { text: '1 ≤ k ≤ points.length ≤ 10⁴', key: true, note: 'k can be much smaller than n — sorting all n points (O(n log n)) does more work than needed when k is small.' },
      { text: '-10⁴ ≤ xᵢ, yᵢ ≤ 10⁴', note: 'x² + y² ≤ 2·10⁸ fits in a 32-bit int; comparing squared distances avoids square roots.' },
      { text: 'The answer is unique (up to order).', key: true, note: 'Only membership in the closest k matters, not the order among them.' },
    ],
    examples: [
      {
        input: 'points = [[1,3],[-2,2]], k = 1',
        output: '[[-2,2]]',
        explanation: 'Squared distances: (1,3) → 10, (-2,2) → 8. The closest single point is (-2,2).',
        args: { points: [[1, 3], [-2, 2]], k: 1 },
        unordered: true,
      },
      {
        input: 'points = [[3,3],[5,-1],[-2,4]], k = 2',
        output: '[[3,3],[-2,4]]',
        explanation: 'Squared distances are 18, 26 and 20, so the two closest are (3,3) and (-2,4). `[[-2,4],[3,3]]` is also accepted.',
        args: { points: [[3, 3], [5, -1], [-2, 4]], k: 2 },
        unordered: true,
      },
    ],
    edgeCases: [
      '`k` equals the number of points — return all of them.',
      'Points with negative coordinates.',
      'Different points at the same distance (only across the k boundary is it guaranteed not to happen).',
      'The origin itself as a point.',
    ],
  },

  'kth-largest-element-in-an-array': {
    description:
      'Given an integer array `nums` and an integer `k`, return the `k`-th largest element of the array.\n\n' +
      'This is the k-th largest in sorted order, not the k-th distinct value: duplicates count as separate elements. Try to solve it without sorting the whole array.',
    input: '`nums`: array of integers (unsorted, may contain duplicates and negatives). `k`: integer, 1-based rank from the top.',
    output: 'The value that would be at position `k` if the array were sorted in descending order.',
    constraints: [
      { text: '1 ≤ k ≤ nums.length ≤ 10⁵', key: true, note: 'Sorting is O(n log n); the challenge asks you to beat a full sort.' },
      { text: '-10⁴ ≤ nums[i] ≤ 10⁴', key: true, note: 'The value range has only 2·10⁴ + 1 possible values.' },
      { text: 'Duplicates count separately.' },
    ],
    examples: [
      {
        input: 'nums = [3,2,1,5,6,4], k = 2',
        output: '5',
        explanation: 'Sorted descending: 6, 5, 4, 3, 2, 1. The 2nd value is 5.',
        args: { nums: [3, 2, 1, 5, 6, 4], k: 2 },
      },
      {
        input: 'nums = [3,2,3,1,2,4,5,5,6], k = 4',
        output: '4',
        explanation: 'Sorted descending: 6, 5, 5, 4, 3, 3, 2, 2, 1. Both 5s count, so the 4th value is 4.',
        args: { nums: [3, 2, 3, 1, 2, 4, 5, 5, 6], k: 4 },
      },
      {
        input: 'nums = [7,1,4], k = 3',
        output: '1',
        explanation: 'With k = n the answer is the minimum.',
        args: { nums: [7, 1, 4], k: 3 },
      },
    ],
    edgeCases: [
      'k = 1 (the maximum) and k = n (the minimum).',
      'Many duplicates of the answer value.',
      'All elements equal.',
      'Single-element array.',
    ],
    followUp: 'Can you solve it without sorting?',
  },

  'task-scheduler': {
    description:
      'You are given an array `tasks` of CPU tasks, each labelled with an uppercase letter, and a non-negative integer `n`. Each CPU interval (time unit) can either complete exactly one task or be idle. Tasks may be done in any order.\n\n' +
      'There is a cooling rule: two tasks with the SAME label must be separated by at least `n` intervals (so after running an `A` at time t, the next `A` can run at time t + n + 1 at the earliest).\n\n' +
      'Return the minimum number of intervals needed to complete all tasks, counting idle intervals.',
    input: '`tasks`: array of single uppercase letters. `n`: the required gap between two identical tasks.',
    output: 'The minimum total number of intervals (task runs + idle slots).',
    constraints: [
      { text: '1 ≤ tasks.length ≤ 10⁴', key: true, note: 'Trying every ordering is hopeless; aim for roughly linear time in the number of tasks.' },
      { text: '`tasks[i]` is an uppercase English letter', key: true, note: 'At most 26 different labels — work per distinct label is essentially constant.' },
      { text: '0 ≤ n ≤ 100' },
    ],
    examples: [
      {
        input: 'tasks = ["A","A","A","B","B","B"], n = 2',
        output: '8',
        explanation: 'A → B → idle → A → B → idle → A → B. Each A is 3 slots after the previous A, and likewise for B: 8 intervals.',
        args: { tasks: ['A', 'A', 'A', 'B', 'B', 'B'], n: 2 },
      },
      {
        input: 'tasks = ["A","C","A","B","D","B"], n = 1',
        output: '6',
        explanation: 'A → B → C → D → A → B needs no idle time: each repeat is at least 2 slots after the previous one.',
        args: { tasks: ['A', 'C', 'A', 'B', 'D', 'B'], n: 1 },
      },
      {
        input: 'tasks = ["A","A","A","B","B","B"], n = 3',
        output: '10',
        explanation: 'A → B → idle → idle → A → B → idle → idle → A → B: identical tasks must be 4 slots apart, forcing 4 idle intervals.',
        args: { tasks: ['A', 'A', 'A', 'B', 'B', 'B'], n: 3 },
      },
    ],
    edgeCases: [
      '`n = 0` — the answer is just the number of tasks.',
      'A single label repeated many times — lots of idle time.',
      'Many distinct labels — no idle time at all is needed.',
      'Several labels tied for the highest count.',
    ],
  },

  'design-twitter': {
    description:
      'Design a simplified social network where users post tweets, follow or unfollow other users, and view the most recent tweets in their news feed. Implement `Twitter`:\n\n' +
      '- `Twitter()` initialises an empty system.\n' +
      '- `void postTweet(int userId, int tweetId)` user `userId` posts a new tweet with the unique id `tweetId`. Each call is newer than every earlier call.\n' +
      '- `List<Integer> getNewsFeed(int userId)` returns the ids of the 10 most recent tweets visible to `userId`: tweets posted by the user themself or by anyone they currently follow. They must be ordered from most recent to least recent (fewer than 10 if fewer exist).\n' +
      '- `void follow(int followerId, int followeeId)` makes `followerId` start following `followeeId`.\n' +
      '- `void unfollow(int followerId, int followeeId)` makes `followerId` stop following `followeeId`.',
    input: '`ops`: the sequence of calls, each `["postTweet", userId, tweetId]`, `["getNewsFeed", userId]`, `["follow", followerId, followeeId]` or `["unfollow", followerId, followeeId]`.',
    output: 'One entry per `getNewsFeed` call, in call order, shown as `"u<userId>: [ids]"` — the tweet ids from newest to oldest.',
    constraints: [
      { text: '1 ≤ userId, followerId, followeeId ≤ 500' },
      { text: '0 ≤ tweetId ≤ 10⁴ and all tweet ids are unique' },
      { text: 'At most 3 · 10⁴ calls in total', key: true, note: 'Gathering and sorting every tweet of every followee on each feed request can be far too slow.' },
      { text: 'A feed needs only the 10 newest tweets, and each user\'s own tweets are already in posting order.', key: true, note: 'Only the newest unread tweet of each followed user can be the next one in the feed.' },
      { text: 'A user never follows or unfollows themself.' },
    ],
    examples: [
      {
        input: 'ops = [postTweet(1,5), getNewsFeed(1), follow(1,2), postTweet(2,6), getNewsFeed(1), unfollow(1,2), getNewsFeed(1)]',
        output: '["u1: [5]", "u1: [6, 5]", "u1: [5]"]',
        explanation: 'User 1 first sees only tweet 5. After following user 2, who posts tweet 6, the feed is [6,5] (newest first). After unfollowing user 2, tweet 6 disappears again.',
        args: { ops: [['postTweet', 1, 5], ['getNewsFeed', 1], ['follow', 1, 2], ['postTweet', 2, 6], ['getNewsFeed', 1], ['unfollow', 1, 2], ['getNewsFeed', 1]] },
      },
      {
        input: 'ops = [postTweet(2,1), postTweet(3,2), postTweet(2,3), postTweet(3,4), follow(1,2), follow(1,3), postTweet(1,9), getNewsFeed(1)]',
        output: '["u1: [9, 4, 3, 2, 1]"]',
        explanation: 'User 1 sees their own tweet 9 plus all tweets of users 2 and 3, interleaved by posting time from newest to oldest.',
        args: { ops: [['postTweet', 2, 1], ['postTweet', 3, 2], ['postTweet', 2, 3], ['postTweet', 3, 4], ['follow', 1, 2], ['follow', 1, 3], ['postTweet', 1, 9], ['getNewsFeed', 1]] },
      },
    ],
    edgeCases: [
      'A user who follows nobody sees only their own tweets.',
      'A user with no tweets and no followees gets an empty feed.',
      'Following the same user twice, or unfollowing someone not followed.',
      'More than 10 tweets available — only the newest 10 are returned.',
    ],
  },

  'find-median-from-data-stream': {
    description:
      'The median of an ordered list of numbers is its middle value; if the list has an even length, it is the average of the two middle values (for `[2,3]` it is 2.5).\n\n' +
      'Implement `MedianFinder`, which receives numbers one at a time:\n\n' +
      '- `MedianFinder()` creates an empty object.\n' +
      '- `void addNum(int num)` adds `num` from the stream.\n' +
      '- `double findMedian()` returns the median of all numbers added so far. Answers within 10⁻⁵ of the true value are accepted.',
    input: '`ops`: the sequence of calls, each `["addNum", num]` or `["findMedian"]`.',
    output: 'The list of values returned by the `findMedian` calls, in call order.',
    constraints: [
      { text: '-10⁵ ≤ num ≤ 10⁵' },
      { text: 'There is at least one number added before any `findMedian` call.' },
      { text: 'At most 5 · 10⁴ calls to `addNum` and `findMedian`', key: true, note: 'Sorting on every `findMedian` (or inserting into a sorted array, O(n) each) is ~10⁹ steps in the worst case.' },
      { text: 'Numbers arrive in arbitrary order and are never removed.', key: true, note: 'Only the middle one or two values are ever needed — the rest only need to be known as "lower half" or "upper half".' },
    ],
    examples: [
      {
        input: 'ops = [addNum(1), addNum(2), findMedian(), addNum(3), findMedian()]',
        output: '[1.5,2]',
        explanation: 'After 1 and 2 the median is (1 + 2) / 2 = 1.5. After adding 3 the list is [1,2,3] and the median is 2.',
        args: { ops: [['addNum', 1], ['addNum', 2], ['findMedian'], ['addNum', 3], ['findMedian']] },
      },
      {
        input: 'ops = [addNum(5), addNum(2), findMedian(), addNum(8), findMedian(), addNum(1), addNum(9), findMedian()]',
        output: '[3.5,5,5]',
        explanation: '[2,5] → 3.5. [2,5,8] → 5. [1,2,5,8,9] → 5.',
        args: { ops: [['addNum', 5], ['addNum', 2], ['findMedian'], ['addNum', 8], ['findMedian'], ['addNum', 1], ['addNum', 9], ['findMedian']] },
      },
    ],
    edgeCases: [
      'A single number — it is the median.',
      'Even count — average of the two middle values (may be a fraction).',
      'Strictly increasing or strictly decreasing streams.',
      'Duplicates and negative numbers.',
    ],
    followUp: 'If all integers in the stream are in the range [0, 100], how would you optimise it? What if 99% of them are in [0, 100]?',
  },
};
