import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'two-sum': {
    description:
      'You are given an array of integers `nums` and an integer `target`. Find two different positions `i` and `j` such that `nums[i] + nums[j] == target`, and return those two indices.\n\n' +
      'Every input is guaranteed to have exactly one valid pair. You may not use the same element twice (but two different positions may hold equal values). The indices can be returned in either order.',
    input: '`nums`: array of integers (unsorted, may contain negatives and duplicates). `target`: integer.',
    output: 'An array `[i, j]` of the two indices whose values sum to `target`, in any order.',
    constraints: [
      { text: '2 ≤ nums.length ≤ 10⁴', key: true, note: 'Checking every pair is ~5·10⁷ comparisons — the follow-up asks you to beat O(n²).' },
      { text: '-10⁹ ≤ nums[i] ≤ 10⁹ and -10⁹ ≤ target ≤ 10⁹', note: 'Values are huge and can be negative, so you cannot index an array by value.' },
      { text: 'The array is NOT sorted and you must return original indices.', key: true, note: 'Sorting would scramble the indices you have to return.' },
      { text: 'Exactly one valid answer exists.' },
    ],
    examples: [
      {
        input: 'nums = [2,7,11,15], target = 9',
        output: '[0,1]',
        explanation: 'nums[0] + nums[1] = 2 + 7 = 9.',
        args: { nums: [2, 7, 11, 15], target: 9 },
      },
      {
        input: 'nums = [3,2,4], target = 6',
        output: '[1,2]',
        explanation: '2 + 4 = 6. Index 0 (value 3) cannot be paired with itself.',
        args: { nums: [3, 2, 4], target: 6 },
      },
      {
        input: 'nums = [3,3], target = 6',
        output: '[0,1]',
        explanation: 'Equal values at two different positions are allowed.',
        args: { nums: [3, 3], target: 6 },
      },
    ],
    edgeCases: [
      'The answer uses the same value twice (`[3,3]`, target 6) — two positions, one value.',
      'A value equal to target/2 appearing only once must not pair with itself.',
      'Negative numbers and a target of 0 (`[-3,4,3,90]`, target 0).',
      'The pair is at the very end of the array.',
    ],
    followUp: 'Can you do better than O(n²) time?',
  },
  'top-k-frequent-elements': {
    description:
      'You are given an integer array `nums` and an integer `k`. Count how many times each distinct value occurs, and return the `k` values with the highest counts.\n\n' +
      'The input is chosen so that the answer is unique: there is never a tie at the boundary between the k-th and the (k+1)-th most frequent value. The values may be returned in any order.',
    input: '`nums`: array of integers (unsorted, with repeats). `k`: integer, how many values to return.',
    output: 'An array of the `k` most frequent distinct values, in any order.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁵', key: true, note: 'Comparing every value against every other is ~10¹⁰ steps — far too slow.' },
      { text: '-10⁴ ≤ nums[i] ≤ 10⁴' },
      { text: 'k is in the range [1, number of distinct values]', note: 'k can be as large as the number of distinct values.' },
      { text: 'The answer is guaranteed to be unique.' },
      { text: 'Follow-up: your algorithm must beat O(n log n), where n is the array size.', key: true, note: 'Fully sorting by count is not good enough — note that a count can never exceed n.' },
    ],
    examples: [
      {
        input: 'nums = [1,1,1,2,2,3], k = 2',
        output: '[1,2]',
        explanation: '1 occurs 3 times, 2 occurs 2 times, 3 occurs once. The two most frequent values are 1 and 2.',
        args: { nums: [1, 1, 1, 2, 2, 3], k: 2 },
        unordered: true,
      },
      {
        input: 'nums = [1], k = 1',
        output: '[1]',
        explanation: 'There is only one distinct value, so it is the answer.',
        args: { nums: [1], k: 1 },
        unordered: true,
      },
      {
        input: 'nums = [4,1,-1,2,-1,2,3], k = 2',
        output: '[-1,2]',
        explanation: '-1 and 2 each occur twice; every other value occurs once. Order in the output does not matter.',
        args: { nums: [4, 1, -1, 2, -1, 2, 3], k: 2 },
        unordered: true,
      },
    ],
    edgeCases: [
      'A single element with k = 1.',
      'k equals the number of distinct values — return all of them.',
      'Every value appears exactly once except one.',
      'Negative values mixed with positives.',
    ],
    followUp: 'Your algorithm\'s time complexity must be better than O(n log n).',
  },
  'contains-duplicate': {
    description:
      'Given an integer array `nums`, decide whether some value appears at least twice.\n\n' +
      'Return `true` if any value occurs two or more times anywhere in the array, and `false` if every element is distinct. The repeated copies do not have to be next to each other.',
    input: '`nums`: array of integers (unsorted, may contain negatives).',
    output: '`true` if at least one value appears more than once, otherwise `false`.',
    constraints: [
      { text: '1 ≤ nums.length ≤ 10⁵', key: true, note: 'Comparing all pairs is ~5·10⁹ comparisons — aim for O(n) or O(n log n).' },
      { text: '-10⁹ ≤ nums[i] ≤ 10⁹', key: true, note: 'Values are huge and can be negative, so you cannot use them directly as array positions.' },
      { text: 'The array is not sorted; duplicates may be far apart.' },
    ],
    examples: [
      {
        input: 'nums = [1,2,3,1]',
        output: 'true',
        explanation: 'The value 1 appears at index 0 and again at index 3.',
        args: { nums: [1, 2, 3, 1] },
      },
      {
        input: 'nums = [1,2,3,4]',
        output: 'false',
        explanation: 'All four values are different.',
        args: { nums: [1, 2, 3, 4] },
      },
      {
        input: 'nums = [1,1,1,3,3,4,3,2,4,2]',
        output: 'true',
        explanation: 'Several values repeat (1, 3, 4 and 2); one repeat is already enough.',
        args: { nums: [1, 1, 1, 3, 3, 4, 3, 2, 4, 2] },
      },
    ],
    edgeCases: [
      'A single element — cannot contain a duplicate.',
      'The two copies are the first and last elements.',
      'Negative duplicates (`[-5, 3, -5]`).',
      'All elements equal.',
    ],
  },
  'valid-anagram': {
    description:
      'Given two strings `s` and `t`, decide whether `t` is an anagram of `s`.\n\n' +
      'An anagram uses exactly the same characters as the original, each exactly the same number of times, only possibly in a different order. For example "listen" and "silent" are anagrams, but "aab" and "abb" are not (the counts of `a` and `b` differ).',
    input: '`s`, `t`: strings of lowercase English letters.',
    output: '`true` if `t` is a rearrangement of `s`, otherwise `false`.',
    constraints: [
      { text: '1 ≤ s.length, t.length ≤ 5·10⁴', key: true, note: 'Linear or n log n time is fine; trying every rearrangement is impossible.' },
      { text: 's and t consist of lowercase English letters only', key: true, note: 'Only 26 possible characters — a fixed-size tally is enough.' },
      { text: 'The two strings may have different lengths.', note: 'Different lengths can never be anagrams.' },
    ],
    examples: [
      {
        input: 's = "anagram", t = "nagaram"',
        output: 'true',
        explanation: 'Both contain a×3, n×1, g×1, r×1, m×1 — same letters, same counts.',
        args: { s: 'anagram', t: 'nagaram' },
      },
      {
        input: 's = "rat", t = "car"',
        output: 'false',
        explanation: '`t` has a `c` that `s` lacks, and is missing the `t`.',
        args: { s: 'rat', t: 'car' },
      },
      {
        input: 's = "aab", t = "abb"',
        output: 'false',
        explanation: 'Same set of letters and same length, but `s` has two `a`s and `t` has only one.',
        args: { s: 'aab', t: 'abb' },
      },
    ],
    edgeCases: [
      'Different lengths (`"rat"` vs `"rats"`).',
      'Same letters with different multiplicities.',
      'Identical strings — trivially an anagram.',
      'Single-character strings.',
    ],
    followUp: 'What if the inputs contain Unicode characters? How would you adapt your solution?',
  },
  'group-anagrams': {
    description:
      'Given an array of strings `strs`, put words that are anagrams of each other into the same group.\n\n' +
      'Two words are anagrams if one can be rearranged into the other using every letter exactly once (e.g. "eat", "tea" and "ate"). Every word belongs to exactly one group; a word with no anagram partner forms a group of its own. Return all groups, in any order, with the words inside each group in any order.',
    input: '`strs`: array of strings of lowercase English letters (a string may be empty).',
    output: 'A list of groups (each a list of strings). The order of the groups and of the words within a group does not matter.',
    constraints: [
      { text: '1 ≤ strs.length ≤ 10⁴', key: true, note: 'Comparing every pair of words is ~5·10⁷ comparisons, each costing up to 100 — too slow.' },
      { text: '0 ≤ strs[i].length ≤ 100', key: true, note: 'Words are short, so doing O(length) or O(length log length) work per word is cheap.' },
      { text: 'strs[i] consists of lowercase English letters', note: 'Only 26 possible letters.' },
    ],
    examples: [
      {
        input: 'strs = ["eat","tea","tan","ate","nat","bat"]',
        output: '[["bat"],["nat","tan"],["ate","eat","tea"]]',
        explanation: '"eat", "tea" and "ate" share the letters a, e, t; "tan" and "nat" share a, n, t; "bat" has no partner.',
        args: { strs: ['eat', 'tea', 'tan', 'ate', 'nat', 'bat'] },
        unordered: true,
      },
      {
        input: 'strs = [""]',
        output: '[[""]]',
        explanation: 'A single empty string forms one group by itself.',
        args: { strs: [''] },
        unordered: true,
      },
      {
        input: 'strs = ["a"]',
        output: '[["a"]]',
        explanation: 'One word, one group.',
        args: { strs: ['a'] },
        unordered: true,
      },
    ],
    edgeCases: [
      'Empty strings — all empty strings are anagrams of each other.',
      'No two words are anagrams — every group has size 1.',
      'Words with the same letters but different counts (`"aab"` vs `"abb"`) must be separate.',
      'Duplicate words in the input both go into the same group.',
    ],
  },
  'encode-and-decode-strings': {
    description:
      'Design two functions. `encode(strs)` turns a list of strings into a single string; `decode(s)` takes that single string and must rebuild exactly the original list.\n\n' +
      'The encoded string is what would be sent over a network, so `decode` only sees the string — no extra state may be shared between the two functions. The original strings may contain ANY character (including digits, `#`, commas, quotes or whatever separator you might want to use), and may be empty. Do not rely on a built-in serializer such as `eval` / JSON.',
    input: '`strs`: list of strings to encode. The playground encodes it and then decodes the result.',
    output: 'The list returned by `decode(encode(strs))`, which must equal `strs` exactly (same strings, same order).',
    constraints: [
      { text: '1 ≤ strs.length ≤ 200' },
      { text: '0 ≤ strs[i].length ≤ 200' },
      { text: 'strs[i] may contain any of the 256 ASCII characters', key: true, note: 'No character is safe as a plain separator — any delimiter can also appear inside the data.' },
      { text: 'encode and decode must be stateless (no shared member variables)', key: true, note: 'Everything decode needs must be inside the encoded string itself.' },
    ],
    examples: [
      {
        input: 'strs = ["lint","co#de","4you"]',
        output: '["lint","co#de","4you"]',
        explanation: 'Whatever the encoding looks like, decoding it must give back the same three strings — including the `#` inside "co#de".',
        args: { strs: ['lint', 'co#de', '4you'] },
      },
      {
        input: 'strs = ["","a",""]',
        output: '["","a",""]',
        explanation: 'Empty strings must survive the round trip; they must not disappear or merge.',
        args: { strs: ['', 'a', ''] },
      },
      {
        input: 'strs = ["12#","#3"]',
        output: '["12#","#3"]',
        explanation: 'The data itself contains digits and `#`, so the decoder must not confuse payload with any markers.',
        args: { strs: ['12#', '#3'] },
      },
    ],
    edgeCases: [
      'Empty strings inside the list.',
      'An empty list (decode must return `[]`).',
      'Strings containing your chosen delimiter or digits.',
      'A string whose length has several digits (≥ 10 characters).',
    ],
    followUp: 'Could you write a generalized algorithm that works on any possible set of characters?',
  },
  'product-of-array-except-self': {
    description:
      'Given an integer array `nums`, return an array `answer` where `answer[i]` is the product of every element of `nums` except `nums[i]`.\n\n' +
      'You must run in O(n) time and you may NOT use the division operator. The product of any leading or trailing part of the array is guaranteed to fit in a 32-bit integer.',
    input: '`nums`: array of integers (may contain zeros and negatives).',
    output: 'An array of the same length; position `i` holds the product of all other elements.',
    constraints: [
      { text: '2 ≤ nums.length ≤ 10⁵', key: true, note: 'Recomputing each product from scratch is O(n²) ≈ 10¹⁰ — too slow.' },
      { text: '-30 ≤ nums[i] ≤ 30' },
      { text: 'The product of any prefix or suffix of nums fits in a 32-bit integer.', key: true, note: 'Partial products from either end are safe to compute and store.' },
      { text: 'O(n) time and no division allowed.', key: true, note: 'You cannot take the total product and divide by nums[i] (which also breaks on zeros).' },
    ],
    examples: [
      {
        input: 'nums = [1,2,3,4]',
        output: '[24,12,8,6]',
        explanation: 'answer[0] = 2·3·4 = 24, answer[1] = 1·3·4 = 12, answer[2] = 1·2·4 = 8, answer[3] = 1·2·3 = 6.',
        args: { nums: [1, 2, 3, 4] },
      },
      {
        input: 'nums = [-1,1,0,-3,3]',
        output: '[0,0,9,0,0]',
        explanation: 'Every product that includes the 0 is 0. Only position 2 excludes it: (-1)·1·(-3)·3 = 9.',
        args: { nums: [-1, 1, 0, -3, 3] },
      },
      {
        input: 'nums = [0,2,0]',
        output: '[0,0,0]',
        explanation: 'With two zeros, every "all others" product still contains at least one zero.',
        args: { nums: [0, 2, 0] },
      },
    ],
    edgeCases: [
      'Exactly one zero — only that position is non-zero.',
      'Two or more zeros — the whole answer is zeros.',
      'Negative values flipping the sign.',
      'Length 2 — each answer is simply the other element.',
    ],
    followUp: 'Can you solve it with O(1) extra space? (The output array does not count as extra space.)',
  },
  'valid-sudoku': {
    description:
      'You are given a 9×9 Sudoku board that is only partially filled. Decide whether the digits placed so far are valid.\n\n' +
      'The board is valid when: each row contains no digit 1–9 more than once; each column contains no digit more than once; and each of the nine 3×3 sub-boxes (the board split into 3 rows × 3 columns of boxes) contains no digit more than once. Empty cells are written as `"."` and are ignored.\n\n' +
      'Only the filled cells need to be checked. A valid board does not have to be solvable.',
    input: '`board`: 9×9 grid of single-character strings, each `"1"`–`"9"` or `"."` for empty.',
    output: '`true` if no row, column or 3×3 box contains a repeated digit, otherwise `false`.',
    constraints: [
      { text: 'board.length == 9 and board[i].length == 9', key: true, note: 'The input size is fixed (81 cells) — what matters is checking all three rules cleanly in one go.' },
      { text: 'board[i][j] is a digit 1–9 or "."', note: 'Only 9 possible digits per group.' },
      { text: 'Solvability is NOT required — only the current filled cells are checked.', key: true, note: 'No need to try filling in cells.' },
    ],
    examples: [
      {
        input:
          'board =\n[["5","3",".",".","7",".",".",".","."]\n,["6",".",".","1","9","5",".",".","."]\n,[".","9","8",".",".",".",".","6","."]\n,["8",".",".",".","6",".",".",".","3"]\n,["4",".",".","8",".","3",".",".","1"]\n,["7",".",".",".","2",".",".",".","6"]\n,[".","6",".",".",".",".","2","8","."]\n,[".",".",".","4","1","9",".",".","5"]\n,[".",".",".",".","8",".",".","7","9"]]',
        output: 'true',
        explanation: 'No row, column or 3×3 box contains the same digit twice.',
        args: {
          board: [
            ['5', '3', '.', '.', '7', '.', '.', '.', '.'],
            ['6', '.', '.', '1', '9', '5', '.', '.', '.'],
            ['.', '9', '8', '.', '.', '.', '.', '6', '.'],
            ['8', '.', '.', '.', '6', '.', '.', '.', '3'],
            ['4', '.', '.', '8', '.', '3', '.', '.', '1'],
            ['7', '.', '.', '.', '2', '.', '.', '.', '6'],
            ['.', '6', '.', '.', '.', '.', '2', '8', '.'],
            ['.', '.', '.', '4', '1', '9', '.', '.', '5'],
            ['.', '.', '.', '.', '8', '.', '.', '7', '9'],
          ],
        },
      },
      {
        input:
          'board =\n[["8","3",".",".","7",".",".",".","."]\n,["6",".",".","1","9","5",".",".","."]\n,[".","9","8",".",".",".",".","6","."]\n,["8",".",".",".","6",".",".",".","3"]\n,["4",".",".","8",".","3",".",".","1"]\n,["7",".",".",".","2",".",".",".","6"]\n,[".","6",".",".",".",".","2","8","."]\n,[".",".",".","4","1","9",".",".","5"]\n,[".",".",".",".","8",".",".","7","9"]]',
        output: 'false',
        explanation: 'Same as example 1 but the top-left cell is now 8. The top-left 3×3 box then holds two 8s (and so does column 0), so the board is invalid.',
        args: {
          board: [
            ['8', '3', '.', '.', '7', '.', '.', '.', '.'],
            ['6', '.', '.', '1', '9', '5', '.', '.', '.'],
            ['.', '9', '8', '.', '.', '.', '.', '6', '.'],
            ['8', '.', '.', '.', '6', '.', '.', '.', '3'],
            ['4', '.', '.', '8', '.', '3', '.', '.', '1'],
            ['7', '.', '.', '.', '2', '.', '.', '.', '6'],
            ['.', '6', '.', '.', '.', '.', '2', '8', '.'],
            ['.', '.', '.', '4', '1', '9', '.', '.', '5'],
            ['.', '.', '.', '.', '8', '.', '.', '7', '9'],
          ],
        },
      },
      {
        input: 'board = a nearly empty board whose first row is ["1",".",".",".",".",".",".",".","1"]',
        output: 'false',
        explanation: 'Row 0 contains the digit 1 twice; the two 1s are in different boxes and columns, but one broken rule is enough.',
        args: {
          board: [
            ['1', '.', '.', '.', '.', '.', '.', '.', '1'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
            ['.', '.', '.', '.', '.', '.', '.', '.', '.'],
          ],
        },
      },
    ],
    edgeCases: [
      'Completely empty board — valid.',
      'A repeat only inside a 3×3 box (different rows and columns).',
      'A repeat in a column only.',
      'A valid-looking board that has no solution — still valid.',
    ],
  },
  'longest-consecutive-sequence': {
    description:
      'Given an unsorted array of integers `nums`, return the length of the longest sequence of consecutive integers (each one exactly 1 more than the previous, like 4, 5, 6, 7) whose values all appear in `nums`.\n\n' +
      'The values do not need to be adjacent or in order in the array; duplicates count only once. Your algorithm must run in O(n) time.',
    input: '`nums`: array of integers (unsorted, may contain duplicates and negatives; may be empty).',
    output: 'An integer: the length of the longest consecutive run of values (0 for an empty array).',
    constraints: [
      { text: '0 ≤ nums.length ≤ 10⁵' },
      { text: '-10⁹ ≤ nums[i] ≤ 10⁹', key: true, note: 'The value range is far too large to allocate one slot per possible value.' },
      { text: 'You must write an algorithm that runs in O(n) time.', key: true, note: 'Sorting (O(n log n)) is explicitly not allowed.' },
    ],
    examples: [
      {
        input: 'nums = [100,4,200,1,3,2]',
        output: '4',
        explanation: 'The values 1, 2, 3, 4 are all present, giving a run of length 4. 100 and 200 are isolated.',
        args: { nums: [100, 4, 200, 1, 3, 2] },
      },
      {
        input: 'nums = [0,3,7,2,5,8,4,6,0,1]',
        output: '9',
        explanation: 'Every value from 0 through 8 is present (0 appears twice but counts once), so the run is 0…8, length 9.',
        args: { nums: [0, 3, 7, 2, 5, 8, 4, 6, 0, 1] },
      },
      {
        input: 'nums = [1,0,1,2]',
        output: '3',
        explanation: 'The distinct values 0, 1, 2 form a run of length 3; the duplicate 1 does not extend it.',
        args: { nums: [1, 0, 1, 2] },
      },
    ],
    edgeCases: [
      'Empty array — answer 0.',
      'Duplicates inside the run must not be counted twice.',
      'Negative numbers forming a run across zero (`[-2,-1,0,1]`).',
      'All values isolated — answer 1.',
    ],
  },
};
