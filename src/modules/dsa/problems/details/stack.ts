import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'valid-parentheses': {
    description:
      'You are given a string `s` made only of the six bracket characters `(`, `)`, `[`, `]`, `{` and `}`. Decide whether the string is valid.\n\n' +
      'A string is valid when every opening bracket is closed by a bracket of the same type, brackets are closed in the correct order (an inner pair must be closed before the pair that surrounds it), and every closing bracket has a matching opening bracket before it.',
    input: '`s`: a string containing only the characters `()[]{}`.',
    output: '`true` if the brackets are properly matched and nested, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length ≤ 10⁴', key: true, note: 'Repeatedly deleting adjacent pairs is O(n²) in the worst case — aim for a single O(n) scan.' },
      { text: 's consists only of the characters `()[]{}`.' },
      { text: 'Pairs may be nested to any depth, e.g. `{[()]}`.', key: true, note: 'The most recently opened bracket is the one that must close first.' },
    ],
    examples: [
      {
        input: 's = "()[]{}"',
        output: 'true',
        explanation: 'Three pairs side by side, each opened and closed with the same type.',
        args: { s: '()[]{}' },
      },
      {
        input: 's = "([)]"',
        output: 'false',
        explanation: 'The counts match, but `)` arrives while the innermost open bracket is `[`, so the nesting is wrong.',
        args: { s: '([)]' },
      },
      {
        input: 's = "(()"',
        output: 'false',
        explanation: 'The scan ends with one `(` that was never closed.',
        args: { s: '(()' },
      },
    ],
    edgeCases: [
      'A single character such as `"("` or `"]"` is always invalid.',
      'A closing bracket first (`"]()"`) with nothing to match.',
      'Openers left over at the end (`"(()"`).',
      'Same counts but crossed order (`"([)]"`).',
      'Odd length can never be valid.',
    ],
  },

  'min-stack': {
    description:
      'Design a stack that, besides the usual operations, can report its smallest element in constant time.\n\n' +
      'Implement the `MinStack` class:\n' +
      '- `MinStack()` creates an empty stack.\n' +
      '- `push(val)` puts the integer `val` on top of the stack.\n' +
      '- `pop()` removes the element on top of the stack.\n' +
      '- `top()` returns the element on top of the stack.\n' +
      '- `getMin()` returns the minimum element currently in the stack.\n\n' +
      'Every one of these operations must run in O(1) time.',
    input:
      '`ops`: a list of operations applied in order to one `MinStack`, e.g. `["push", 3]`, `["pop"]`, `["top"]`, `["getMin"]`.',
    output:
      'The values returned by `top()` and `getMin()`, in the order they were called (`push` and `pop` return nothing).',
    constraints: [
      { text: '-2³¹ ≤ val ≤ 2³¹ - 1', note: 'Values span the full 32-bit range and may repeat.' },
      { text: '`pop`, `top` and `getMin` are only called on a non-empty stack.' },
      { text: 'At most 3·10⁴ calls in total.' },
      { text: 'Each operation must be O(1) time.', key: true, note: 'Scanning the stack on `getMin` is O(n) — the minimum must be available immediately, even after pops.' },
    ],
    examples: [
      {
        input: 'push(-2), push(0), push(-3), getMin(), pop(), top(), getMin()',
        output: '[-3, 0, -2]',
        explanation: 'After the three pushes the minimum is -3. Popping removes -3, so the top is 0 and the minimum goes back to -2.',
        args: { ops: [['push', -2], ['push', 0], ['push', -3], ['getMin'], ['pop'], ['top'], ['getMin']] },
      },
      {
        input: 'push(2), push(1), push(1), pop(), getMin(), pop(), getMin()',
        output: '[1, 2]',
        explanation: 'The minimum 1 was pushed twice; popping one copy still leaves a 1, so getMin is 1. Popping the second copy restores the minimum 2.',
        args: { ops: [['push', 2], ['push', 1], ['push', 1], ['pop'], ['getMin'], ['pop'], ['getMin']] },
      },
    ],
    edgeCases: [
      'Duplicate minimum values pushed and popped one at a time.',
      'Strictly increasing pushes — the minimum never changes.',
      'Strictly decreasing pushes followed by pops — the minimum changes on every pop.',
      'Values at the 32-bit extremes (`-2³¹`, `2³¹ - 1`).',
    ],
  },

  'evaluate-reverse-polish-notation': {
    description:
      'You are given an arithmetic expression written in Reverse Polish Notation (postfix), as an array of string tokens. In postfix every operator comes after its two operands, so `["2","1","+","3","*"]` means `(2 + 1) * 3`. Evaluate the expression and return its integer value.\n\n' +
      'The operators are `+`, `-`, `*` and `/`. Each operand is an integer or the result of an earlier sub-expression. Division between two integers truncates toward zero (so `-7 / 2` is `-3`). There is never a division by zero, the expression is always valid, and the answer and every intermediate value fit in a 32-bit signed integer.',
    input: '`tokens`: array of strings; each is an operator (`"+"`, `"-"`, `"*"`, `"/"`) or an integer such as `"13"` or `"-11"`.',
    output: 'The integer value of the expression.',
    constraints: [
      { text: '1 ≤ tokens.length ≤ 10⁴', key: true, note: 'Re-scanning the token list for every operator is O(n²) — a single left-to-right pass is enough.' },
      { text: 'tokens[i] is an operator or an integer in the range [-200, 200].', note: 'Negative numbers like "-11" are operands, not the minus operator.' },
      { text: 'Every operator applies to the two most recent values not yet consumed.', key: true, note: 'Values are consumed in last-produced, first-used order.' },
      { text: 'The expression is valid; division truncates toward zero and the result fits in 32 bits.' },
    ],
    examples: [
      {
        input: 'tokens = ["2","1","+","3","*"]',
        output: '9',
        explanation: '2 + 1 = 3, then 3 * 3 = 9.',
        args: { tokens: ['2', '1', '+', '3', '*'] },
      },
      {
        input: 'tokens = ["4","13","5","/","+"]',
        output: '6',
        explanation: '13 / 5 = 2 (truncated), then 4 + 2 = 6.',
        args: { tokens: ['4', '13', '5', '/', '+'] },
      },
      {
        input: 'tokens = ["10","6","9","3","+","-11","*","/","*","17","+","5","+"]',
        output: '22',
        explanation: '9 + 3 = 12; 12 * -11 = -132; 6 / -132 = 0 (truncated toward zero); 10 * 0 = 0; 0 + 17 = 17; 17 + 5 = 22.',
        args: { tokens: ['10', '6', '9', '3', '+', '-11', '*', '/', '*', '17', '+', '5', '+'] },
      },
    ],
    edgeCases: [
      'A single number token (`["42"]`) is the whole expression.',
      'Negative division must truncate toward zero: `["-7","2","/"]` is -3, not -4.',
      'Operand order matters for `-` and `/`: the earlier value is the left operand.',
      'Negative operand tokens like `"-11"` must not be read as an operator.',
    ],
  },

  'generate-parentheses': {
    description:
      'Given an integer `n`, return every string made of exactly `n` opening `(` and `n` closing `)` parentheses that is well-formed.\n\n' +
      'A string is well-formed when, reading left to right, the number of `)` never exceeds the number of `(` seen so far, and the totals are equal at the end. Each valid string must appear exactly once.',
    input: '`n`: the number of pairs of parentheses.',
    output: 'A list of all well-formed strings of length `2n`, in any order, without duplicates.',
    constraints: [
      { text: '1 ≤ n ≤ 8', key: true, note: 'All 2¹⁶ raw strings could be listed, but the answer itself grows exponentially (1430 strings for n = 8) — avoid building strings that can never become valid.' },
      { text: 'Each output string has length exactly 2n.' },
      { text: 'Every valid combination must be returned exactly once.', key: true, note: 'You must enumerate all answers, not count them.' },
    ],
    examples: [
      {
        input: 'n = 3',
        output: '["((()))","(()())","(())()","()(())","()()()"]',
        explanation: 'These are the five ways to arrange three pairs so that no prefix has more `)` than `(`.',
        args: { n: 3 },
        unordered: true,
      },
      {
        input: 'n = 1',
        output: '["()"]',
        explanation: 'With a single pair only `()` is well-formed; `)(` closes before it opens.',
        args: { n: 1 },
        unordered: true,
      },
    ],
    edgeCases: [
      '`n = 1` yields exactly one string.',
      'No string may start with `)` or end with `(`.',
      'The count of answers is the n-th Catalan number (1, 2, 5, 14, …) — a quick sanity check.',
    ],
  },

  'daily-temperatures': {
    description:
      'You are given an array `temperatures` of daily temperatures. For each day, find how many days you would have to wait after it until a strictly warmer temperature occurs.\n\n' +
      'Return an array `answer` where `answer[i]` is that number of days for day `i`. If no later day is warmer, `answer[i]` is `0`.',
    input: '`temperatures`: array of integers, one per day, in chronological order.',
    output: 'An array of the same length; `answer[i]` = days until a strictly warmer day, or `0` if none.',
    constraints: [
      { text: '1 ≤ temperatures.length ≤ 10⁵', key: true, note: 'Looking ahead from every day is O(n²) ≈ 10¹⁰ on a falling sequence — needs O(n) or O(n log n).' },
      { text: '30 ≤ temperatures[i] ≤ 100', note: 'Only 71 distinct values are possible.' },
      { text: '"Warmer" means strictly greater; an equal temperature does not count.', key: true, note: 'Each day is waiting for the first later value that beats it.' },
    ],
    examples: [
      {
        input: 'temperatures = [73,74,75,71,69,72,76,73]',
        output: '[1,1,4,2,1,1,0,0]',
        explanation: 'Day 2 (75) waits until day 6 (76): 4 days. Day 3 (71) is beaten by day 5 (72): 2 days. Days 6 and 7 never see anything warmer.',
        args: { temperatures: [73, 74, 75, 71, 69, 72, 76, 73] },
      },
      {
        input: 'temperatures = [30,40,50,60]',
        output: '[1,1,1,0]',
        explanation: 'Each day is beaten by the very next day, except the last.',
        args: { temperatures: [30, 40, 50, 60] },
      },
      {
        input: 'temperatures = [60,50,40,30]',
        output: '[0,0,0,0]',
        explanation: 'Temperatures only fall, so no day is ever followed by a warmer one.',
        args: { temperatures: [60, 50, 40, 30] },
      },
    ],
    edgeCases: [
      'A single day → `[0]`.',
      'Strictly decreasing temperatures → all zeros.',
      'Equal temperatures (`[70,70,71]`) — equal is not warmer.',
      'The last day is always 0.',
    ],
  },

  'car-fleet': {
    description:
      'There are `n` cars on a one-lane road heading to the same destination at mile `target`. Car `i` starts at mile `position[i]` and drives at a constant `speed[i]` miles per hour.\n\n' +
      'A car can never pass the car in front of it. When a faster car catches up with a slower one, it slows down and the two continue bumper to bumper at the slower speed; from then on they form one car fleet. A single car on its own is also a fleet. If a car catches up with a fleet exactly at the `target`, it still counts as part of that fleet.\n\n' +
      'Return how many car fleets arrive at the destination.',
    input:
      '`target`: integer destination mile. `position`: array of distinct starting miles (not sorted). `speed`: array of speeds, where `speed[i]` belongs to the car at `position[i]`.',
    output: 'The number of fleets that reach `target`.',
    constraints: [
      { text: 'n == position.length == speed.length, 1 ≤ n ≤ 10⁵', key: true, note: 'Simulating catch-ups pair by pair is O(n²) — aim for O(n log n).' },
      { text: '0 < target ≤ 10⁶, 0 ≤ position[i] < target, 0 < speed[i] ≤ 10⁶' },
      { text: 'All positions are unique, but they are given in no particular order.', key: true, note: 'A car can only be held up by cars ahead of it on the road — the road order matters, not the array order.' },
    ],
    examples: [
      {
        input: 'target = 12, position = [10,8,0,5,3], speed = [2,4,1,1,3]',
        output: '3',
        explanation: 'Cars at 10 and 8 both reach mile 12 after 1 hour, so they merge into one fleet. The car at 0 needs 12 hours and never catches anyone. Cars at 5 (7 h) and 3 (3 h) meet at mile 6 and arrive together. Three fleets.',
        args: { target: 12, position: [10, 8, 0, 5, 3], speed: [2, 4, 1, 1, 3] },
      },
      {
        input: 'target = 10, position = [3], speed = [3]',
        output: '1',
        explanation: 'A single car is one fleet.',
        args: { target: 10, position: [3], speed: [3] },
      },
      {
        input: 'target = 100, position = [0,2,4], speed = [4,2,1]',
        output: '1',
        explanation: 'The car at 4 needs 96 h, the car at 2 would need 49 h and the car at 0 would need 25 h — both catch up with the slow lead car before the target, so all three arrive as one fleet.',
        args: { target: 100, position: [0, 2, 4], speed: [4, 2, 1] },
      },
    ],
    edgeCases: [
      'One car → 1 fleet.',
      'A faster car behind a slower one that would only catch it after the target → separate fleets.',
      'Catching up exactly at the target counts as the same fleet.',
      'Equal arrival times computed with floating point — compare carefully.',
    ],
  },

  'largest-rectangle-in-histogram': {
    description:
      'You are given an array `heights` describing a histogram: bar `i` has width 1 and height `heights[i]`, and the bars stand next to each other with no gaps.\n\n' +
      'Return the area of the largest rectangle that fits entirely inside the histogram. The rectangle must be axis-aligned and span a contiguous range of bars; its height is limited by the shortest bar in that range.',
    input: '`heights`: array of non-negative integers, the bar heights from left to right.',
    output: 'The maximum rectangle area (an integer).',
    constraints: [
      { text: '1 ≤ heights.length ≤ 10⁵', key: true, note: 'Trying every range of bars is O(n²) ≈ 10¹⁰ — needs O(n) or O(n log n).' },
      { text: '0 ≤ heights[i] ≤ 10⁴', note: 'Zero-height bars split the histogram; the area fits comfortably in 32 bits (≤ 10⁹).' },
      { text: 'For each bar, the widest rectangle of its height reaches left and right until a shorter bar.', key: true, note: 'What matters for each bar is the nearest shorter bar on each side.' },
    ],
    examples: [
      {
        input: 'heights = [2,1,5,6,2,3]',
        output: '10',
        explanation: 'Bars 2 and 3 (heights 5 and 6) form a rectangle of height 5 and width 2: area 10. No other range does better.',
        args: { heights: [2, 1, 5, 6, 2, 3] },
      },
      {
        input: 'heights = [2,4]',
        output: '4',
        explanation: 'Either the tall bar alone (4 × 1) or both bars at height 2 (2 × 2) — both give 4.',
        args: { heights: [2, 4] },
      },
      {
        input: 'heights = [3,3,3,3]',
        output: '12',
        explanation: 'All bars are equal, so the full width works: 3 × 4 = 12.',
        args: { heights: [3, 3, 3, 3] },
      },
    ],
    edgeCases: [
      'A single bar → its own height.',
      'Strictly increasing or decreasing heights.',
      'All bars equal — the answer spans the whole array.',
      'Bars of height 0 in the middle.',
    ],
  },
};
