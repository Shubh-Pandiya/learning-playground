import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'rotate-image': {
    description:
      'You are given a square `n × n` matrix of integers representing an image. Rotate the image by 90 degrees clockwise.\n\n' +
      'The rotation must be done in place: modify the input `matrix` directly. You may NOT allocate a second `n × n` matrix and copy the result back. After rotation, the element that was in the first row ends up in the last column, the first column becomes the first row (read bottom to top), and so on.',
    input: '`matrix`: a square 2-D array of integers (`n` rows, each of length `n`).',
    output: 'Nothing is returned in the original problem — `matrix` itself must hold the rotated image. (The playground shows the matrix after the rotation.)',
    constraints: [
      { text: 'n == matrix.length == matrix[i].length', note: 'Always square — the shape does not change after rotating.' },
      { text: '1 ≤ n ≤ 20', note: 'Tiny input: touching every cell a constant number of times, O(n²), is the natural target.' },
      { text: '-1000 ≤ matrix[i][j] ≤ 1000', note: 'Values carry no special meaning; you cannot encode extra information in them safely.' },
      { text: 'Rotate in place — no second n × n matrix.', key: true, note: 'O(1) extra memory: every cell must be moved inside the same grid without losing a value that has not been read yet.' },
    ],
    examples: [
      {
        input: 'matrix = [[1,2,3],[4,5,6],[7,8,9]]',
        output: '[[7,4,1],[8,5,2],[9,6,3]]',
        explanation: 'The first column read bottom-to-top (7,4,1) becomes the first row; the middle column (8,5,2) becomes the middle row; the last column (9,6,3) becomes the last row. The centre 5 stays put.',
        args: { matrix: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
      },
      {
        input: 'matrix = [[5,1,9,11],[2,4,8,10],[13,3,6,7],[15,14,12,16]]',
        output: '[[15,13,2,5],[14,3,4,1],[12,6,8,9],[16,7,10,11]]',
        explanation: 'Corner 5 moves from top-left to top-right, 11 from top-right to bottom-right, 16 to bottom-left and 15 to top-left. The inner 2 × 2 block [[4,8],[3,6]] rotates to [[3,4],[6,8]].',
        args: { matrix: [[5, 1, 9, 11], [2, 4, 8, 10], [13, 3, 6, 7], [15, 14, 12, 16]] },
      },
      {
        input: 'matrix = [[7]]',
        output: '[[7]]',
        explanation: 'A 1 × 1 image looks the same after any rotation.',
        args: { matrix: [[7]] },
      },
    ],
    edgeCases: [
      '1 × 1 matrix — nothing moves.',
      '2 × 2 matrix — a single group of four corners.',
      'Odd n — the centre cell must stay where it is.',
      'Even n (4 × 4) — two nested rings, no centre cell.',
      'Negative values and repeated values in the grid.',
    ],
  },

  'spiral-matrix': {
    description:
      'Given an `m × n` matrix of integers, return all of its elements in spiral order.\n\n' +
      'Spiral order starts at the top-left cell and moves right along the top row, then down the right column, then left along the bottom row, then up the left column, and then continues the same way on the remaining inner part of the matrix until every element has been visited exactly once. The matrix does not have to be square.',
    input: '`matrix`: a 2-D array of integers with `m` rows and `n` columns (every row has the same length).',
    output: 'A flat array of all `m · n` values in the order they are visited by the clockwise spiral.',
    constraints: [
      { text: 'm == matrix.length, n == matrix[i].length' },
      { text: '1 ≤ m, n ≤ 10', key: true, note: 'Tiny and possibly non-square (a single row or column is allowed) — the difficulty is visiting each cell exactly once, not speed.' },
      { text: '-100 ≤ matrix[i][j] ≤ 100', note: 'Values can repeat or be negative, so you cannot mark visited cells by a special value safely.' },
    ],
    examples: [
      {
        input: 'matrix = [[1,2,3],[4,5,6],[7,8,9]]',
        output: '[1,2,3,6,9,8,7,4,5]',
        explanation: 'Top row 1,2,3 → right column 6,9 → bottom row (right to left) 8,7 → left column (upwards) 4 → the remaining centre 5.',
        args: { matrix: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] },
      },
      {
        input: 'matrix = [[1,2,3,4],[5,6,7,8],[9,10,11,12]]',
        output: '[1,2,3,4,8,12,11,10,9,5,6,7]',
        explanation: 'Outer ring: 1,2,3,4 → 8,12 → 11,10,9 → 5. What remains is the single inner row 6,7, visited left to right.',
        args: { matrix: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]] },
      },
      {
        input: 'matrix = [[1],[2],[3]]',
        output: '[1,2,3]',
        explanation: 'A single column: go right (just 1), then down 2,3. There is no bottom row or left column left to walk back along — no value is repeated.',
        args: { matrix: [[1], [2], [3]] },
      },
    ],
    edgeCases: [
      'Single cell `[[5]]`.',
      'Single row — must not walk back along the same row.',
      'Single column — must not walk back up the same column.',
      'Wide (m < n) or tall (m > n) matrices where the last remaining piece is a lone row or column.',
    ],
  },

  'set-matrix-zeroes': {
    description:
      'You are given an `m × n` integer matrix. Whenever a cell contains `0`, its entire row and its entire column must be set to `0`.\n\n' +
      'Only zeros that were present in the ORIGINAL matrix trigger this; zeros you write while processing must not spread further. The change must be made in place on `matrix`.',
    input: '`matrix`: a 2-D array of integers with `m` rows and `n` columns.',
    output: 'Nothing is returned in the original problem — `matrix` must be modified in place. (The playground shows the final matrix.)',
    constraints: [
      { text: 'm == matrix.length, n == matrix[0].length' },
      { text: '1 ≤ m, n ≤ 200', note: 'Up to 4·10⁴ cells — one or two passes over the grid, O(m·n), is expected.' },
      { text: '-2³¹ ≤ matrix[i][j] ≤ 2³¹ - 1', key: true, note: 'Every 32-bit value can appear, so there is no spare "sentinel" value you can write to mark cells.' },
      { text: 'Must be done in place.' },
    ],
    examples: [
      {
        input: 'matrix = [[1,1,1],[1,0,1],[1,1,1]]',
        output: '[[1,0,1],[0,0,0],[1,0,1]]',
        explanation: 'The only original zero is at (1,1), so row 1 and column 1 are cleared; the four corners keep their 1s.',
        args: { matrix: [[1, 1, 1], [1, 0, 1], [1, 1, 1]] },
      },
      {
        input: 'matrix = [[0,1,2,0],[3,4,5,2],[1,3,1,5]]',
        output: '[[0,0,0,0],[0,4,5,0],[0,3,1,0]]',
        explanation: 'Zeros at (0,0) and (0,3) clear row 0 and columns 0 and 3. The middle values 4,5,3,1 are in neither, so they survive.',
        args: { matrix: [[0, 1, 2, 0], [3, 4, 5, 2], [1, 3, 1, 5]] },
      },
    ],
    edgeCases: [
      'No zeros at all — the matrix must be unchanged.',
      'A zero in the first row or first column.',
      'Every cell is zero.',
      'Single row or single column matrix.',
      'Newly written zeros must not trigger further clearing (otherwise one zero wipes everything).',
    ],
    followUp: 'A straightforward solution uses O(m·n) extra space; a simple improvement uses O(m + n). Can you do it with only O(1) extra space?',
  },

  'happy-number': {
    description:
      'Decide whether a positive integer `n` is "happy".\n\n' +
      'Starting from `n`, repeatedly replace the number with the sum of the squares of its decimal digits. If this process eventually reaches `1` (where it stays, since 1² = 1), the number is happy. Otherwise the process loops forever through a sequence of numbers that never includes `1`, and the number is not happy.',
    input: '`n`: a positive integer.',
    output: '`true` if `n` is happy, otherwise `false`.',
    constraints: [
      { text: 'n is a positive integer (n ≥ 1).', note: 'Every step produces a positive integer too, since at least one digit is non-zero.' },
      { text: '1 ≤ n ≤ 2³¹ - 1', key: true, note: 'Even the largest input has at most 10 digits, so after one step the value is at most 10 · 9² = 810 — the sequence quickly lives in a small range of values.' },
      { text: 'The process either reaches 1 or repeats forever — it never grows without bound.', key: true, note: 'You need a guaranteed way to stop when the sequence starts repeating; simply iterating "until 1" may never terminate.' },
    ],
    examples: [
      {
        input: 'n = 19',
        output: 'true',
        explanation: '1² + 9² = 82 → 8² + 2² = 68 → 6² + 8² = 100 → 1² + 0² + 0² = 1. It reaches 1, so 19 is happy.',
        args: { n: 19 },
      },
      {
        input: 'n = 2',
        output: 'false',
        explanation: '2 → 4 → 16 → 37 → 58 → 89 → 145 → 42 → 20 → 4 → … The value 4 shows up again, so the sequence repeats forever without reaching 1.',
        args: { n: 2 },
      },
      {
        input: 'n = 1',
        output: 'true',
        explanation: 'The number is already 1.',
        args: { n: 1 },
      },
    ],
    edgeCases: [
      '`n = 1` — happy immediately.',
      'Powers of ten (10, 100, …) — one step reaches 1.',
      'An unhappy number whose sequence enters the 4 → 16 → 37 → … cycle.',
      'Large `n` near 2³¹ - 1 — digit squares must be computed without overflow issues.',
    ],
  },

  'plus-one': {
    description:
      'A large non-negative integer is stored as an array `digits`, where each element is one decimal digit, ordered from most significant (index 0) to least significant (last index). The number has no leading zeros.\n\n' +
      'Add one to the integer and return the resulting array of digits in the same format. The result may need one more digit than the input (for example 999 + 1 = 1000).',
    input: '`digits`: array of integers 0–9, most significant digit first.',
    output: 'The digits of the number plus one, most significant digit first, with no leading zeros.',
    constraints: [
      { text: '1 ≤ digits.length ≤ 100', key: true, note: 'Up to 100 digits — far beyond any 64-bit integer, so converting to a built-in number and back would overflow.' },
      { text: '0 ≤ digits[i] ≤ 9' },
      { text: 'digits has no leading zeros.', note: 'The only way the length changes is when every digit is 9.' },
    ],
    examples: [
      {
        input: 'digits = [1,2,3]',
        output: '[1,2,4]',
        explanation: '123 + 1 = 124; only the last digit changes.',
        args: { digits: [1, 2, 3] },
      },
      {
        input: 'digits = [1,2,9,9]',
        output: '[1,3,0,0]',
        explanation: '1299 + 1 = 1300: both trailing 9s become 0 and the carry turns the 2 into a 3.',
        args: { digits: [1, 2, 9, 9] },
      },
      {
        input: 'digits = [9]',
        output: '[1,0]',
        explanation: '9 + 1 = 10, which needs one more digit than the input.',
        args: { digits: [9] },
      },
    ],
    edgeCases: [
      'All nines (`[9,9,9]`) — the result grows to `[1,0,0,0]`.',
      'Single digit `[0]` → `[1]`.',
      'Last digit not 9 — no carry at all.',
      'Very long input (100 digits) — must not rely on built-in integer conversion.',
    ],
  },

  'powx-n': {
    description:
      'Implement `pow(x, n)`: compute `x` raised to the integer power `n`, i.e. xⁿ.\n\n' +
      '`n` can be positive, zero or negative. x⁰ = 1, and for negative `n`, xⁿ = 1 / x⁻ⁿ. You may not call a built-in power function.',
    input: '`x`: a floating-point base. `n`: a 32-bit signed integer exponent.',
    output: 'The value xⁿ as a floating-point number (answers within 10⁻⁵ of the exact value are accepted).',
    constraints: [
      { text: '-100.0 < x < 100.0' },
      { text: '-2³¹ ≤ n ≤ 2³¹ - 1', key: true, note: 'n can be about 2·10⁹ — multiplying x by itself n times is far too slow; aim for O(log n) multiplications.' },
      { text: 'n = -2³¹ is possible', key: true, note: 'Negating -2³¹ overflows a 32-bit int — handle the sign carefully.' },
      { text: 'Either x ≠ 0 or n > 0.', note: '0 raised to a negative power never appears.' },
      { text: '-10⁴ ≤ xⁿ ≤ 10⁴', note: 'The result itself stays small, even if intermediate values do not.' },
    ],
    examples: [
      {
        input: 'x = 2.00000, n = 10',
        output: '1024',
        explanation: '2¹⁰ = 1024.',
        args: { x: 2, n: 10 },
      },
      {
        input: 'x = 2.00000, n = -2',
        output: '0.25',
        explanation: '2⁻² = 1 / 2² = 1 / 4 = 0.25.',
        args: { x: 2, n: -2 },
      },
      {
        input: 'x = 5.00000, n = 0',
        output: '1',
        explanation: 'Any non-zero number raised to the power 0 is 1.',
        args: { x: 5, n: 0 },
      },
    ],
    edgeCases: [
      '`n = 0` → 1.',
      'Negative `n` → reciprocal of the positive power.',
      '`n = -2³¹` — its absolute value does not fit in a 32-bit int.',
      '`x = 1` or `x = -1` with a huge `n` (sign depends on parity).',
      'Negative base with odd/even exponent (`(-2)³ = -8`, `(-2)⁴ = 16`).',
    ],
  },

  'multiply-strings': {
    description:
      'Two non-negative integers `num1` and `num2` are given as decimal strings. Return their product, also as a decimal string.\n\n' +
      'You must not use any big-integer library and must not convert the whole inputs to built-in integers directly — the numbers can be up to 200 digits long. The result must have no leading zeros (the product of anything with `"0"` is `"0"`).',
    input: '`num1`, `num2`: strings of decimal digits, without leading zeros except for the number `"0"` itself.',
    output: 'The product `num1 × num2` as a string of digits with no leading zeros.',
    constraints: [
      { text: '1 ≤ num1.length, num2.length ≤ 200', key: true, note: 'Up to 200 digits each — the product can have 400 digits, far beyond 64-bit integers. O(m·n) digit work (4·10⁴ steps) is fine.' },
      { text: 'num1 and num2 consist of digits only.' },
      { text: 'Neither input has leading zeros, except the number 0 itself.', note: 'A zero factor must produce exactly "0", not "000".' },
      { text: 'No built-in BigInteger and no direct conversion of the inputs to integers.', key: true, note: 'You have to produce the digits of the product yourself.' },
    ],
    examples: [
      {
        input: 'num1 = "2", num2 = "3"',
        output: '"6"',
        explanation: '2 × 3 = 6.',
        args: { num1: '2', num2: '3' },
      },
      {
        input: 'num1 = "123", num2 = "456"',
        output: '"56088"',
        explanation: '123 × 456 = 123 × 400 + 123 × 50 + 123 × 6 = 49200 + 6150 + 738 = 56088.',
        args: { num1: '123', num2: '456' },
      },
      {
        input: 'num1 = "123", num2 = "0"',
        output: '"0"',
        explanation: 'Anything times zero is zero; the answer is the single digit "0", not a string of zeros.',
        args: { num1: '123', num2: '0' },
      },
    ],
    edgeCases: [
      'One factor is `"0"` — result `"0"` with no leading zeros.',
      'One factor is `"1"` — result equals the other factor.',
      'Carries that ripple through many positions (`"99" × "99" = "9801"`).',
      'Product length is m + n vs. m + n - 1 digits.',
    ],
  },

  'detect-squares': {
    description:
      'Design a `DetectSquares` data structure over points on the X-Y plane:\n\n' +
      '`DetectSquares()` creates an empty structure.\n\n' +
      '`add(point)` stores the point `[x, y]`. Duplicate points are allowed and each copy is treated as a separate point.\n\n' +
      '`count(point)` returns how many ways you can choose three stored points so that, together with the query point, they form an axis-aligned square with positive area (sides parallel to the axes, side length > 0). The query point itself is not stored. Different copies of the same coordinates count as different choices.',
    input: 'A sequence of operations: `["add", [x, y]]` or `["count", [x, y]]`, applied in order to one `DetectSquares` object.',
    output: 'One entry per operation: `null` for `add`, and the number of squares for `count`.',
    constraints: [
      { text: 'point.length == 2, 0 ≤ x, y ≤ 1000', note: 'Coordinates are small non-negative integers.' },
      { text: 'At most 3000 calls in total to add and count.', key: true, note: 'With up to 3000 stored points, trying every triple (~10¹⁰) is hopeless; even all pairs per query is ~10⁷ — aim for about O(n) work per count.' },
      { text: 'Duplicate points are allowed and counted separately.', key: true, note: 'You must track how many copies of each coordinate exist, not just whether it exists.' },
    ],
    examples: [
      {
        input: 'ops = [add [3,10], add [11,2], add [3,2], count [11,10], count [14,8], add [11,2], count [11,10]]',
        output: '[null,null,null,1,0,null,2]',
        explanation:
          'count([11,10]) uses (3,10), (3,2), (11,2) → a square of side 8, so 1. count([14,8]) finds no square → 0. After adding a second copy of (11,2), count([11,10]) can pick either copy → 2.',
        args: {
          ops: [
            ['add', [3, 10]],
            ['add', [11, 2]],
            ['add', [3, 2]],
            ['count', [11, 10]],
            ['count', [14, 8]],
            ['add', [11, 2]],
            ['count', [11, 10]],
          ],
        },
      },
      {
        input: 'ops = [add [0,0], add [0,2], add [2,0], add [4,0], add [4,2], count [2,2]]',
        output: '[null,null,null,null,null,2]',
        explanation: 'The query (2,2) forms one square with (0,2), (0,0), (2,0) on its left and another with (4,2), (4,0), (2,0) on its right → 2.',
        args: {
          ops: [
            ['add', [0, 0]],
            ['add', [0, 2]],
            ['add', [2, 0]],
            ['add', [4, 0]],
            ['add', [4, 2]],
            ['count', [2, 2]],
          ],
        },
      },
    ],
    edgeCases: [
      'Query point equal to a stored point — zero-area "squares" must not be counted.',
      'Duplicate corners — each copy multiplies the count.',
      'Points forming a rectangle that is not a square — not counted.',
      'Squares on either side of / above / below the query point all count.',
      '`count` before any `add` → 0.',
    ],
  },
};
