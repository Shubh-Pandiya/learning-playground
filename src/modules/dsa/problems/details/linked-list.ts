import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'reverse-linked-list': {
    description:
      'You are given the `head` of a singly linked list. Reverse the list so that every `next` link points the other way, and return the head of the reversed list (which is the node that used to be the tail).\n\n' +
      'The nodes themselves should be relinked; the list may be empty, in which case you return an empty list.',
    input: '`head`: the first node of a singly linked list, given as the array of its values in order (e.g. `[1,2,3]`; `[]` means an empty list).',
    output: 'The head of the reversed list, shown as the array of its values from the new head to the new tail.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 5000]', key: true, note: 'Linear time is expected; the list can be empty.' },
      { text: '-5000 ≤ Node.val ≤ 5000' },
      { text: 'Only `next` links exist — you cannot walk backwards from a node.', key: true, note: 'Once you overwrite a node\'s `next`, the rest of the list is unreachable unless you saved it first.' },
    ],
    examples: [
      {
        input: 'head = [1,2,3,4,5]',
        output: '[5,4,3,2,1]',
        explanation: 'Each link flips direction: 2 now points to 1, 3 to 2, …, and 5 becomes the new head. Node 1 now points to nothing.',
        args: { values: [1, 2, 3, 4, 5] },
      },
      {
        input: 'head = [1,2]',
        output: '[2,1]',
        explanation: 'Node 2 points to node 1 and node 1\'s `next` becomes null.',
        args: { values: [1, 2] },
      },
      {
        input: 'head = []',
        output: '[]',
        explanation: 'An empty list reversed is still empty.',
        args: { values: [] },
      },
    ],
    edgeCases: [
      'Empty list (`head` is null).',
      'Single node — it is already its own reverse.',
      'The old head must end with `next = null`, otherwise the result loops.',
      'Duplicate values — relink nodes, do not just compare values.',
    ],
    followUp: 'A linked list can be reversed either iteratively or recursively. Could you implement both?',
  },

  'merge-two-sorted-lists': {
    description:
      'You are given the heads of two singly linked lists, `list1` and `list2`, each sorted in non-decreasing order.\n\n' +
      'Combine them into one list that is also sorted in non-decreasing order. The merged list must be built by splicing together the existing nodes of the two lists (not by creating new nodes). Return the head of the merged list.',
    input: '`list1`, `list2`: heads of two sorted singly linked lists, each given as the array of its values in order (`[]` for an empty list).',
    output: 'The head of the merged sorted list, shown as the array of its values in order.',
    constraints: [
      { text: 'The number of nodes in each list is in the range [0, 50]' },
      { text: '-100 ≤ Node.val ≤ 100' },
      { text: 'Both `list1` and `list2` are sorted in non-decreasing order.', key: true, note: 'Input is already ordered — the smallest remaining value is always at the front of one of the two lists.' },
      { text: 'Either list (or both) may be empty.', key: true, note: 'The result may simply be the other list unchanged.' },
    ],
    examples: [
      {
        input: 'list1 = [1,2,4], list2 = [1,3,4]',
        output: '[1,1,2,3,4,4]',
        explanation: 'Repeatedly take the smaller front value: 1, 1, 2, 3, 4, 4. Equal values may come from either list.',
        args: { list1: [1, 2, 4], list2: [1, 3, 4] },
      },
      {
        input: 'list1 = [], list2 = []',
        output: '[]',
        explanation: 'Both lists are empty, so the merged list is empty.',
        args: { list1: [], list2: [] },
      },
      {
        input: 'list1 = [], list2 = [0]',
        output: '[0]',
        explanation: 'One list is empty, so the answer is just the other list.',
        args: { list1: [], list2: [0] },
      },
    ],
    edgeCases: [
      'One or both lists empty.',
      'All values of one list are smaller than all values of the other.',
      'Lists of very different lengths — the leftover tail must be attached.',
      'Equal values in both lists.',
    ],
  },

  'reorder-list': {
    description:
      'You are given the `head` of a singly linked list L₀ → L₁ → … → Lₙ₋₁ → Lₙ. Rearrange it in place into the order L₀ → Lₙ → L₁ → Lₙ₋₁ → L₂ → Lₙ₋₂ → …\n\n' +
      'In other words, alternate taking a node from the front and a node from the back until every node is used. You may not change the values stored in the nodes — only the nodes themselves (their `next` links) may be changed. The function returns nothing; the list is modified in place.',
    input: '`head`: the first node of a non-empty singly linked list, given as the array of its values in order.',
    output: 'Nothing is returned; the list is reordered in place. Shown here as the array of values of the reordered list.',
    constraints: [
      { text: 'The number of nodes is in the range [1, 5 · 10⁴]', key: true, note: 'Walking to the tail again for every front node is O(n²) ≈ 10⁹ — too slow.' },
      { text: '1 ≤ Node.val ≤ 1000' },
      { text: 'You may not modify the node values — only relink the nodes.', key: true, note: 'Copying values into an array and writing them back is not allowed; the links must change.' },
      { text: 'Only `next` links exist — you cannot step backwards from the tail.', key: true, note: 'Reaching "the next node from the back" is the hard part of a singly linked list.' },
    ],
    examples: [
      {
        input: 'head = [1,2,3,4]',
        output: '[1,4,2,3]',
        explanation: 'Front 1, back 4, then front 2, back 3.',
        args: { values: [1, 2, 3, 4] },
      },
      {
        input: 'head = [1,2,3,4,5]',
        output: '[1,5,2,4,3]',
        explanation: 'Front 1, back 5, front 2, back 4, and the middle node 3 ends the list.',
        args: { values: [1, 2, 3, 4, 5] },
      },
      {
        input: 'head = [1]',
        output: '[1]',
        explanation: 'A single node is already in the required order.',
        args: { values: [1] },
      },
    ],
    edgeCases: [
      'Single node or two nodes — nothing changes.',
      'Odd length: the middle node becomes the last node.',
      'Even length: the last node must end with `next = null` (no leftover cycle).',
    ],
  },

  'remove-nth-node-from-end-of-list': {
    description:
      'You are given the `head` of a singly linked list and an integer `n`. Remove the `n`-th node counting from the END of the list (n = 1 is the last node), and return the head of the resulting list.\n\n' +
      'If the node to remove is the head itself, the new head is the second node (or an empty list if there was only one node).',
    input: '`head`: a singly linked list given as the array of its values in order. `n`: integer, the 1-based position from the end of the node to delete.',
    output: 'The head of the list after the removal, shown as the array of its values.',
    constraints: [
      { text: 'The number of nodes is `sz`, with 1 ≤ sz ≤ 30' },
      { text: '0 ≤ Node.val ≤ 100' },
      { text: '1 ≤ n ≤ sz', key: true, note: '`n` is always valid — but `n = sz` means the head itself must go.' },
      { text: 'Follow-up: do it in a single pass over the list.', key: true, note: 'You may not first walk the whole list to count its length and then walk again.' },
    ],
    examples: [
      {
        input: 'head = [1,2,3,4,5], n = 2',
        output: '[1,2,3,5]',
        explanation: 'The 2nd node from the end is 4; node 3 now links directly to node 5.',
        args: { values: [1, 2, 3, 4, 5], n: 2 },
      },
      {
        input: 'head = [1], n = 1',
        output: '[]',
        explanation: 'The only node is removed, leaving an empty list.',
        args: { values: [1], n: 1 },
      },
      {
        input: 'head = [1,2], n = 1',
        output: '[1]',
        explanation: 'The last node (2) is removed.',
        args: { values: [1, 2], n: 1 },
      },
    ],
    edgeCases: [
      'Removing the head (`n` equals the length).',
      'Removing the tail (`n = 1`).',
      'A one-node list becomes empty.',
    ],
    followUp: 'Could you do this in one pass?',
  },

  'copy-list-with-random-pointer': {
    description:
      'A linked list of length `n` is given in which every node has two links: the usual `next`, and an extra `random` link that may point to any node in the list (including itself) or be null.\n\n' +
      'Build a deep copy of the list: exactly `n` brand-new nodes, where each new node has the same value as its original, and the `next` and `random` links of the copies point to the corresponding COPIES — never to nodes of the original list. If original node X has `X.random → Y`, then copy x must have `x.random → y`.\n\n' +
      'Return the head of the copied list.',
    input: '`head`: the list given as an array of `[val, random_index]` pairs, one per node in order; `random_index` is the index of the node the `random` link points to, or `null` if it points nowhere.',
    output: 'The head of the deep copy, shown in the same `[val, random_index]` format (it should describe exactly the same structure as the input).',
    constraints: [
      { text: '0 ≤ n ≤ 1000', key: true, note: 'Linear time is expected; searching the list for each `random` target would be O(n²).' },
      { text: '-10⁴ ≤ Node.val ≤ 10⁴', key: true, note: 'Values may repeat, so a value alone does not identify which node a link points to.' },
      { text: '`Node.random` is null or points to some node in the list.' },
      { text: 'No node of the copy may point into the original list.' },
    ],
    examples: [
      {
        input: 'head = [[7,null],[13,0],[11,4],[10,2],[1,0]]',
        output: '[[7,null],[13,0],[11,4],[10,2],[1,0]]',
        explanation: 'The copy has the same five values, and e.g. the copy of 11 has its `random` pointing to the copy of 1 (index 4).',
        args: { nodes: [[7, null], [13, 0], [11, 4], [10, 2], [1, 0]] },
      },
      {
        input: 'head = [[1,1],[2,1]]',
        output: '[[1,1],[2,1]]',
        explanation: 'Both `random` links point to the second node; in the copy they must both point to the second COPY, and node 2\'s link points to itself.',
        args: { nodes: [[1, 1], [2, 1]] },
      },
      {
        input: 'head = [[3,null],[3,0],[3,null]]',
        output: '[[3,null],[3,0],[3,null]]',
        explanation: 'All values are equal, so the copy must follow node identity, not values.',
        args: { nodes: [[3, null], [3, 0], [3, null]] },
      },
    ],
    edgeCases: [
      'Empty list — return null.',
      'A node whose `random` points to itself.',
      'Several nodes whose `random` points to the same node.',
      'Duplicate values in different nodes.',
    ],
  },

  'add-two-numbers': {
    description:
      'Two non-negative integers are each stored as a non-empty linked list of digits, in REVERSE order: the head holds the ones digit, the next node the tens digit, and so on. Each node holds a single digit.\n\n' +
      'Add the two numbers and return the sum as a linked list in the same reverse-digit format. Neither input has leading zeros, except the number 0 itself.',
    input: '`l1`, `l2`: the two numbers, each given as the array of its digits from least significant to most significant (e.g. 342 is `[2,4,3]`).',
    output: 'The sum as a linked list of digits in reverse order, shown as an array (e.g. 807 is `[7,0,8]`).',
    constraints: [
      { text: 'The number of nodes in each list is in the range [1, 100]', key: true, note: 'Up to 100 digits — far beyond 64-bit integers, so converting to a number and back overflows in most languages.' },
      { text: '0 ≤ Node.val ≤ 9' },
      { text: 'The lists represent numbers without leading zeros (except 0 itself).' },
      { text: 'Digits are stored least significant first.', key: true, note: 'The order matches the order in which column addition processes digits.' },
    ],
    examples: [
      {
        input: 'l1 = [2,4,3], l2 = [5,6,4]',
        output: '[7,0,8]',
        explanation: '342 + 465 = 807, written in reverse as 7 → 0 → 8.',
        args: { l1: [2, 4, 3], l2: [5, 6, 4] },
      },
      {
        input: 'l1 = [0], l2 = [0]',
        output: '[0]',
        explanation: '0 + 0 = 0.',
        args: { l1: [0], l2: [0] },
      },
      {
        input: 'l1 = [9,9,9,9,9,9,9], l2 = [9,9,9,9]',
        output: '[8,9,9,9,0,0,0,1]',
        explanation: '9999999 + 9999 = 10009998; the final carry creates an extra digit 1 at the end.',
        args: { l1: [9, 9, 9, 9, 9, 9, 9], l2: [9, 9, 9, 9] },
      },
    ],
    edgeCases: [
      'Lists of different lengths.',
      'A carry left over after the last digit (`[9,9,9] + [1]` → `[0,0,0,1]`).',
      'Both numbers are 0.',
    ],
  },

  'linked-list-cycle': {
    description:
      'You are given the `head` of a linked list. Determine whether the list contains a cycle: that is, whether some node can be reached again by repeatedly following `next` links.\n\n' +
      'Internally the test input uses `pos`, the index of the node that the tail\'s `next` connects to (or -1 if the tail points to null). `pos` is NOT passed to your function — it only describes how the list was built. Return `true` if there is a cycle, otherwise `false`.',
    input: '`head`: the list, given as the array of node values plus `pos` — the index the tail links back to, or -1 for no cycle.',
    output: '`true` if the list has a cycle, `false` otherwise.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 10⁴]' },
      { text: '-10⁵ ≤ Node.val ≤ 10⁵', key: true, note: 'Values can repeat, so seeing a value again does not prove you revisited a node.' },
      { text: '`pos` is -1 or a valid index in the list.' },
      { text: 'Follow-up: use O(1) extra memory.', key: true, note: 'You cannot record every node you have visited.' },
    ],
    examples: [
      {
        input: 'head = [3,2,0,-4], pos = 1',
        output: 'true',
        explanation: 'The tail (-4) links back to the node at index 1 (value 2), so walking the list never ends.',
        args: { values: [3, 2, 0, -4], pos: 1 },
      },
      {
        input: 'head = [1,2], pos = 0',
        output: 'true',
        explanation: 'The tail (2) links back to the head.',
        args: { values: [1, 2], pos: 0 },
      },
      {
        input: 'head = [1], pos = -1',
        output: 'false',
        explanation: 'The single node points to null, so there is no cycle.',
        args: { values: [1], pos: -1 },
      },
    ],
    edgeCases: [
      'Empty list.',
      'Single node pointing to itself (`pos = 0`).',
      'Single node pointing to null.',
      'Cycle that covers the whole list (tail → head).',
    ],
    followUp: 'Can you solve it using O(1) (constant) memory?',
  },

  'find-the-duplicate-number': {
    description:
      'You are given an array `nums` of `n + 1` integers, where every integer lies in the range `[1, n]`. By the pigeonhole principle at least one value repeats; it is guaranteed that exactly ONE value is repeated, though it may appear two or more times.\n\n' +
      'Return that repeated number. You must not modify the array, and you may only use constant extra space.',
    input: '`nums`: array of `n + 1` integers, each between 1 and n inclusive.',
    output: 'The single value that appears more than once.',
    constraints: [
      { text: '1 ≤ n ≤ 10⁵ and nums.length == n + 1', key: true, note: 'Comparing all pairs is ~5·10⁹ steps — too slow; aim for O(n log n) or better.' },
      { text: '1 ≤ nums[i] ≤ n', key: true, note: 'Every value is itself a valid index into the array.' },
      { text: 'Exactly one integer is repeated, possibly more than twice.' },
      { text: 'You must not modify `nums` and must use only O(1) extra space.', key: true, note: 'Sorting in place and counting with an extra array are both ruled out.' },
    ],
    examples: [
      {
        input: 'nums = [1,3,4,2,2]',
        output: '2',
        explanation: 'n = 4 and the values are 1..4; the value 2 appears twice.',
        args: { nums: [1, 3, 4, 2, 2] },
      },
      {
        input: 'nums = [3,1,3,4,2]',
        output: '3',
        explanation: 'The value 3 appears at indices 0 and 2.',
        args: { nums: [3, 1, 3, 4, 2] },
      },
      {
        input: 'nums = [3,3,3,3,3]',
        output: '3',
        explanation: 'The repeated value may occupy almost every slot; the answer is still 3.',
        args: { nums: [3, 3, 3, 3, 3] },
      },
    ],
    edgeCases: [
      'Smallest case `[1,1]`.',
      'The duplicate appears many times (`[2,2,2,2,2]`), so some values in 1..n are missing.',
      'The duplicate is at the first and last positions.',
    ],
    followUp: 'How can you prove that at least one duplicate must exist? Can you solve it in linear time while keeping O(1) extra space and leaving the array unchanged?',
  },

  'lru-cache': {
    description:
      'Design a cache with a fixed capacity that evicts the Least Recently Used entry when it overflows. Implement the class `LRUCache`:\n\n' +
      '- `LRUCache(int capacity)` creates the cache with a positive `capacity`.\n' +
      '- `int get(int key)` returns the value stored for `key`, or `-1` if the key is not present. A successful `get` counts as a use of that key.\n' +
      '- `void put(int key, int value)` sets the value of `key` (inserting it if new, updating it if it already exists). This also counts as a use. If inserting a new key makes the number of keys exceed `capacity`, remove the key that was used least recently.\n\n' +
      'Both `get` and `put` must run in O(1) average time.',
    input: '`capacity`: the cache size. `ops`: the sequence of calls, each `["get", key]` or `["put", key, value]`.',
    output: 'One result per call, in call order: the value returned by each `get` (`-1` for a miss), and `null` for each `put` (which returns nothing).',
    constraints: [
      { text: '1 ≤ capacity ≤ 3000' },
      { text: '0 ≤ key ≤ 10⁴ and 0 ≤ value ≤ 10⁵' },
      { text: 'At most 2 · 10⁵ calls to `get` and `put`', key: true, note: 'Scanning all stored keys on each call (O(capacity)) would be ~6·10⁸ steps.' },
      { text: '`get` and `put` must each run in O(1) average time.', key: true, note: 'You need constant-time lookup by key AND constant-time "move to most recent" / "remove least recent".' },
    ],
    examples: [
      {
        input: 'capacity = 2, ops = [put(1,1), put(2,2), get(1), put(3,3), get(2), put(4,4), get(1), get(3), get(4)]',
        output: '[null,null,1,null,-1,null,-1,3,4]',
        explanation: 'get(1) = 1 makes key 1 recent. put(3,3) overflows and evicts key 2 (least recent), so get(2) = -1. put(4,4) evicts key 1, so get(1) = -1; get(3) = 3 and get(4) = 4.',
        args: { capacity: 2, ops: [['put', 1, 1], ['put', 2, 2], ['get', 1], ['put', 3, 3], ['get', 2], ['put', 4, 4], ['get', 1], ['get', 3], ['get', 4]] },
      },
      {
        input: 'capacity = 2, ops = [put(1,1), put(2,2), put(1,10), put(3,3), get(2), get(1)]',
        output: '[null,null,null,null,-1,10]',
        explanation: 'Updating key 1 counts as a use, so when key 3 arrives the least recent key is 2, which is evicted. Key 1 holds the updated value 10.',
        args: { capacity: 2, ops: [['put', 1, 1], ['put', 2, 2], ['put', 1, 10], ['put', 3, 3], ['get', 2], ['get', 1]] },
      },
      {
        input: 'capacity = 1, ops = [put(1,1), put(2,2), get(1), get(2)]',
        output: '[null,null,-1,2]',
        explanation: 'With room for one key, inserting key 2 evicts key 1.',
        args: { capacity: 1, ops: [['put', 1, 1], ['put', 2, 2], ['get', 1], ['get', 2]] },
      },
    ],
    edgeCases: [
      'Capacity 1 — every new key evicts the previous one.',
      '`put` on an existing key updates the value, refreshes recency and must NOT evict anything.',
      '`get` on a missing key returns -1 and changes nothing.',
      'A `get` hit changes which key is evicted next.',
    ],
  },

  'merge-k-sorted-lists': {
    description:
      'You are given an array of `k` linked lists, `lists`, where each list is sorted in ascending order.\n\n' +
      'Merge all of them into one sorted linked list and return its head. Any of the lists may be empty, and the array itself may be empty.',
    input: '`lists`: array of `k` sorted linked lists, each given as the array of its values (e.g. `[[1,4,5],[1,3,4],[2,6]]`).',
    output: 'The head of the merged sorted list, shown as the array of its values.',
    constraints: [
      { text: 'k == lists.length and 0 ≤ k ≤ 10⁴', key: true, note: 'Up to 10⁴ lists: scanning every list head to find the next smallest value costs O(k) per node — O(N·k) ≈ 10⁸ overall.' },
      { text: '0 ≤ lists[i].length ≤ 500' },
      { text: '-10⁴ ≤ lists[i][j] ≤ 10⁴' },
      { text: 'Each `lists[i]` is sorted in ascending order.', key: true, note: 'Every list is already ordered — only the current front of each list can be the next output.' },
      { text: 'The total number of nodes N is at most 10⁴.', key: true, note: 'Aim for about O(N log k).' },
    ],
    examples: [
      {
        input: 'lists = [[1,4,5],[1,3,4],[2,6]]',
        output: '[1,1,2,3,4,4,5,6]',
        explanation: 'All eight values from the three lists, in ascending order.',
        args: { lists: [[1, 4, 5], [1, 3, 4], [2, 6]] },
      },
      {
        input: 'lists = [[],[1],[0,2]]',
        output: '[0,1,2]',
        explanation: 'The empty list contributes nothing; the remaining values are merged in order.',
        args: { lists: [[], [1], [0, 2]] },
      },
      {
        input: 'lists = [[]]',
        output: '[]',
        explanation: 'The only list is empty, so the result is empty.',
        args: { lists: [[]] },
      },
    ],
    edgeCases: [
      'No lists at all (`[]`) or only empty lists (`[[]]`).',
      'A single list — return it unchanged.',
      'Many duplicate values across lists.',
      'One very long list and many short ones.',
    ],
  },

  'reverse-nodes-in-k-group': {
    description:
      'You are given the `head` of a linked list and a positive integer `k`. Reverse the nodes of the list `k` at a time and return the head of the modified list.\n\n' +
      'Split the list into consecutive groups of `k` nodes from the front; reverse the order of the nodes inside each full group. If the number of remaining nodes at the end is less than `k`, leave those nodes in their original order.\n\n' +
      'You may not change the values in the nodes — only the nodes themselves may be relinked.',
    input: '`head`: a singly linked list given as the array of its values. `k`: the group size.',
    output: 'The head of the modified list, shown as the array of its values.',
    constraints: [
      { text: 'The number of nodes is `n`, with 1 ≤ k ≤ n ≤ 5000' },
      { text: '0 ≤ Node.val ≤ 1000' },
      { text: 'Node values may not be changed — relink the nodes.', key: true, note: 'Copying values into an array and writing them back is not allowed.' },
      { text: 'Follow-up: use only O(1) extra memory.', key: true, note: 'No auxiliary list or array of nodes; rewire links as you go.' },
    ],
    examples: [
      {
        input: 'head = [1,2,3,4,5], k = 2',
        output: '[2,1,4,3,5]',
        explanation: 'Groups [1,2] and [3,4] are reversed; the leftover [5] is shorter than k and stays as is.',
        args: { values: [1, 2, 3, 4, 5], k: 2 },
      },
      {
        input: 'head = [1,2,3,4,5], k = 3',
        output: '[3,2,1,4,5]',
        explanation: 'Group [1,2,3] is reversed; only 2 nodes remain, fewer than 3, so [4,5] stays in order.',
        args: { values: [1, 2, 3, 4, 5], k: 3 },
      },
      {
        input: 'head = [1,2,3], k = 1',
        output: '[1,2,3]',
        explanation: 'Reversing groups of one node changes nothing.',
        args: { values: [1, 2, 3], k: 1 },
      },
    ],
    edgeCases: [
      '`k = 1` — the list is unchanged.',
      '`k` equals the length — the whole list is reversed.',
      'Length is an exact multiple of `k` — no leftover group.',
      'A trailing partial group must keep its original order.',
    ],
    followUp: 'Can you solve the problem in O(1) extra memory space?',
  },
};
