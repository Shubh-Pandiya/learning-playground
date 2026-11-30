import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'invert-binary-tree': {
    description:
      'You are given the `root` of a binary tree. Invert the tree — that is, produce its mirror image — and return the root of the result.\n\n' +
      'Mirroring means that at EVERY node the left and right children trade places, not just at the root. A node that had only a left child ends up with only a right child, and vice versa. The node values themselves do not change.',
    input: '`root`: the binary tree, given as a level-order array where `null` marks a missing child (e.g. `[4,2,7,1,3,6,9]`). It may be empty.',
    output: 'The root of the mirrored tree, shown as a level-order array (trailing `null`s omitted).',
    constraints: [
      { text: 'The number of nodes is in the range [0, 100]', key: true, note: 'Every node has to be touched once — O(n) is the natural target; the tree is small enough that its height is no concern.' },
      { text: '-100 ≤ Node.val ≤ 100' },
      { text: 'The tree can have any shape (it is not guaranteed to be balanced or complete).', key: true, note: 'A chain-shaped tree has height n — extra space proportional to the height may be O(n).' },
    ],
    examples: [
      {
        input: 'root = [4,2,7,1,3,6,9]',
        output: '[4,7,2,9,6,3,1]',
        explanation: 'At the root 2 and 7 swap. Then under 7 the children 6 and 9 swap to 9, 6, and under 2 the children 1 and 3 swap to 3, 1. Reading level by level: 4 | 7, 2 | 9, 6, 3, 1.',
        args: { root: [4, 2, 7, 1, 3, 6, 9] },
      },
      {
        input: 'root = [2,1,3]',
        output: '[2,3,1]',
        explanation: 'Only the root has children; 1 and 3 trade sides.',
        args: { root: [2, 1, 3] },
      },
      {
        input: 'root = [1,2,null,3]',
        output: '[1,null,2,null,3]',
        explanation: 'A left-leaning chain 1 → 2 → 3 becomes a right-leaning chain: every missing child moves to the other side too.',
        args: { root: [1, 2, null, 3] },
      },
    ],
    edgeCases: [
      'Empty tree (`[]`) — return an empty tree.',
      'A single node — nothing to swap.',
      'A node with only one child — the child must move to the opposite side, leaving the original side empty.',
      'A long one-sided chain (deepest possible tree).',
    ],
  },

  'maximum-depth-of-binary-tree': {
    description:
      'You are given the `root` of a binary tree. Return its maximum depth.\n\n' +
      'The maximum depth is the number of NODES on the longest path that starts at the root and goes downward to a leaf (a node with no children). An empty tree has depth 0 and a single node has depth 1.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[3,9,20,null,null,15,7]`). It may be empty.',
    output: 'A single integer — the number of nodes on the longest root-to-leaf path (0 for an empty tree).',
    constraints: [
      { text: 'The number of nodes is in the range [0, 10⁴]', key: true, note: 'Each node should be visited a constant number of times — O(n). A chain of 10⁴ nodes is 10⁴ levels deep.' },
      { text: '-100 ≤ Node.val ≤ 100', note: 'Values are irrelevant — only the shape matters.' },
      { text: 'The tree is not guaranteed to be balanced.', key: true, note: 'Height can be anywhere from about log n to n; memory used per level adds up on skewed trees.' },
    ],
    examples: [
      {
        input: 'root = [3,9,20,null,null,15,7]',
        output: '3',
        explanation: 'The longest root-to-leaf paths are 3 → 20 → 15 and 3 → 20 → 7, each with 3 nodes. The path 3 → 9 has only 2.',
        args: { root: [3, 9, 20, null, null, 15, 7] },
      },
      {
        input: 'root = [1,null,2]',
        output: '2',
        explanation: 'The only path is 1 → 2, which has 2 nodes.',
        args: { root: [1, null, 2] },
      },
      {
        input: 'root = [1]',
        output: '1',
        explanation: 'A single node is itself a leaf; the path contains just that node.',
        args: { root: [1] },
      },
    ],
    edgeCases: [
      'Empty tree — depth 0.',
      'Single node — depth 1.',
      'Completely skewed tree (every node has one child) — depth equals the node count.',
      'The deepest leaf is on the left side while the right side is wider but shallower.',
    ],
  },

  'diameter-of-binary-tree': {
    description:
      'You are given the `root` of a binary tree. Return the length of its diameter.\n\n' +
      'The diameter is the length of the longest path between ANY two nodes in the tree. Path length is counted in EDGES, not nodes. The path may or may not pass through the root, and it never visits a node twice.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[1,2,3,4,5]`). The tree has at least one node.',
    output: 'A single integer — the number of edges on the longest path between two nodes (0 for a single node).',
    constraints: [
      { text: 'The number of nodes is in the range [1, 10⁴]', key: true, note: 'Trying every pair of endpoints is ~10⁸ pairs, each needing a walk — aim for O(n) total.' },
      { text: '-100 ≤ Node.val ≤ 100', note: 'Values do not matter, only the shape.' },
      { text: 'The longest path does not have to pass through the root.', key: true, note: 'Every node is a possible "highest point" of the path — the answer cannot be read off the root alone.' },
    ],
    examples: [
      {
        input: 'root = [1,2,3,4,5]',
        output: '3',
        explanation: 'The path 4 → 2 → 1 → 3 (or 5 → 2 → 1 → 3) uses 3 edges. No longer path exists.',
        args: { root: [1, 2, 3, 4, 5] },
      },
      {
        input: 'root = [1,2]',
        output: '1',
        explanation: 'The only path is 2 → 1, a single edge.',
        args: { root: [1, 2] },
      },
      {
        input: 'root = [1,2,null,3,4,5,null,null,6]',
        output: '4',
        explanation: 'The longest path is 5 → 3 → 2 → 4 → 6, which has 4 edges and never touches the root 1. Any path through the root is at most 3 edges.',
        args: { root: [1, 2, null, 3, 4, 5, null, null, 6] },
      },
    ],
    edgeCases: [
      'A single node — diameter 0.',
      'Two nodes — diameter 1.',
      'The longest path lies entirely inside one subtree and skips the root.',
      'A skewed chain — the diameter is n − 1.',
    ],
  },

  'balanced-binary-tree': {
    description:
      'You are given the `root` of a binary tree. Decide whether it is height-balanced.\n\n' +
      'A binary tree is height-balanced if, for EVERY node, the heights of its left and right subtrees differ by at most 1. It is not enough for the root alone to satisfy this — the condition must hold at each node. An empty tree is balanced.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[3,9,20,null,null,15,7]`). It may be empty.',
    output: '`true` if the tree is height-balanced, otherwise `false`.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 5000]', key: true, note: 'Recomputing a subtree height from scratch at every node is O(n²) on a chain (~2.5·10⁷) — aim for O(n).' },
      { text: '-10⁴ ≤ Node.val ≤ 10⁴', note: 'Values are irrelevant to the question.' },
      { text: 'The balance condition must hold at every node, not just the root.', key: true, note: 'Each node needs the heights of both of its subtrees.' },
    ],
    examples: [
      {
        input: 'root = [3,9,20,null,null,15,7]',
        output: 'true',
        explanation: 'At the root the left height is 1 and the right height is 2 (difference 1). Nodes 9, 15 and 7 are leaves and node 20 has two leaves — every node is fine.',
        args: { root: [3, 9, 20, null, null, 15, 7] },
      },
      {
        input: 'root = [1,2,2,3,3,null,null,4,4]',
        output: 'false',
        explanation: 'Under the root, the left subtree has height 3 while the right subtree (a single node 2) has height 1 — they differ by 2.',
        args: { root: [1, 2, 2, 3, 3, null, null, 4, 4] },
      },
      {
        input: 'root = [1,null,2,null,3]',
        output: 'false',
        explanation: 'At the root the left side is empty (height 0) and the right side is a chain of 2 nodes (height 2).',
        args: { root: [1, null, 2, null, 3] },
      },
    ],
    edgeCases: [
      'Empty tree — balanced (`true`).',
      'A single node — balanced.',
      'Root looks balanced (both sides equally tall) but a node deeper down is not.',
      'A chain of 3 nodes — unbalanced at the top.',
    ],
  },

  'same-tree': {
    description:
      'You are given the roots `p` and `q` of two binary trees. Decide whether the two trees are the same.\n\n' +
      'Two binary trees are the same when they have exactly the same structure AND every pair of nodes in matching positions holds the same value. A node with a left child is different from a node with the same value as a right child.',
    input: '`p`, `q`: two binary trees, each given as a level-order array with `null` for missing children (e.g. `[1,2,3]`). Either may be empty.',
    output: '`true` if the trees are identical in shape and values, otherwise `false`.',
    constraints: [
      { text: 'The number of nodes in both trees is in the range [0, 100]', key: true, note: 'Comparing node by node in matching positions is O(n) — and you can stop at the first difference.' },
      { text: '-10⁴ ≤ Node.val ≤ 10⁴' },
      { text: 'Structure matters as much as values: a missing child in one tree must also be missing in the other.', key: true, note: 'Comparing only the list of values (in some order) is not enough.' },
    ],
    examples: [
      {
        input: 'p = [1,2,3], q = [1,2,3]',
        output: 'true',
        explanation: 'Both roots are 1, both left children are 2, both right children are 3, and nothing else exists.',
        args: { p: [1, 2, 3], q: [1, 2, 3] },
      },
      {
        input: 'p = [1,2], q = [1,null,2]',
        output: 'false',
        explanation: 'Same values, but in `p` the 2 is a left child and in `q` it is a right child.',
        args: { p: [1, 2], q: [1, null, 2] },
      },
      {
        input: 'p = [1,2,1], q = [1,1,2]',
        output: 'false',
        explanation: 'The shapes match, but the left children differ (2 vs 1).',
        args: { p: [1, 2, 1], q: [1, 1, 2] },
      },
    ],
    edgeCases: [
      'Both trees empty — `true`.',
      'One tree empty and the other not — `false`.',
      'Same multiset of values in a different arrangement — `false`.',
      'Trees that differ only in a deep leaf.',
    ],
  },

  'subtree-of-another-tree': {
    description:
      'You are given the roots of two binary trees, `root` and `subRoot`. Return whether `root` contains a subtree that is identical to `subRoot` (same structure and same values).\n\n' +
      'A subtree of a tree consists of some node together with ALL of its descendants. So the match must end exactly where `subRoot` ends — if the candidate node in `root` has extra children below, it is not a match. The whole tree `root` also counts as a subtree of itself.',
    input: '`root`: the larger binary tree, `subRoot`: the tree to look for. Both are level-order arrays with `null` for missing children and each has at least one node.',
    output: '`true` if some node of `root` is the top of a subtree identical to `subRoot`, otherwise `false`.',
    constraints: [
      { text: 'The number of nodes in `root` is in the range [1, 2000]', key: true, note: 'With m = |root| and k = |subRoot|, comparing at every node costs at most O(m·k) ≈ 2·10⁶ — affordable.' },
      { text: 'The number of nodes in `subRoot` is in the range [1, 1000]', key: true },
      { text: '-10⁴ ≤ Node.val ≤ 10⁴', note: 'Values can repeat, so a value match at one node does not settle anything.' },
      { text: 'The match must include all descendants of the matching node.' },
    ],
    examples: [
      {
        input: 'root = [3,4,5,1,2], subRoot = [4,1,2]',
        output: 'true',
        explanation: 'The node 4 in `root` has children 1 and 2 and nothing more — exactly `subRoot`.',
        args: { root: [3, 4, 5, 1, 2], subRoot: [4, 1, 2] },
      },
      {
        input: 'root = [3,4,5,1,2,null,null,null,null,0], subRoot = [4,1,2]',
        output: 'false',
        explanation: 'Node 4 again has children 1 and 2, but 2 now has a child 0 that `subRoot` does not have, so the subtree rooted at 4 differs.',
        args: { root: [3, 4, 5, 1, 2, null, null, null, null, 0], subRoot: [4, 1, 2] },
      },
      {
        input: 'root = [1,2,3], subRoot = [3]',
        output: 'true',
        explanation: 'The leaf 3 by itself is a subtree identical to the single-node `subRoot`.',
        args: { root: [1, 2, 3], subRoot: [3] },
      },
    ],
    edgeCases: [
      '`subRoot` equals the whole of `root`.',
      '`subRoot` matches a leaf.',
      'Values match at the top but the candidate has extra descendants — `false`.',
      'Several nodes share `subRoot`\'s root value; only a later one is a full match.',
    ],
  },

  'lowest-common-ancestor-of-a-binary-search-tree': {
    description:
      'You are given the `root` of a binary search tree and two nodes `p` and `q` that are both in the tree. Return their lowest common ancestor (LCA).\n\n' +
      'The LCA is the lowest (deepest) node that has both `p` and `q` as descendants, where a node is allowed to be a descendant of itself. So if `p` is an ancestor of `q`, the answer is `p`.\n\n' +
      'In a binary search tree, every value in a node\'s left subtree is smaller than the node\'s value and every value in its right subtree is larger.',
    input: '`root`: the binary search tree as a level-order array with `null` for missing children. `p`, `q`: the VALUES of the two nodes (values are unique, so a value identifies a node).',
    output: 'The value of the lowest common ancestor node.',
    constraints: [
      { text: 'The number of nodes is in the range [2, 10⁵]', key: true, note: 'The answer should cost about the height of the tree, not a scan of all 10⁵ nodes.' },
      { text: '-10⁹ ≤ Node.val ≤ 10⁹' },
      { text: 'All values are unique and the tree satisfies the ordering property of a binary search tree.', key: true, note: 'Comparing p and q with a node tells you which side(s) they live on without looking there.' },
      { text: '`p != q`, and both `p` and `q` exist in the tree.' },
    ],
    examples: [
      {
        input: 'root = [6,2,8,0,4,7,9,null,null,3,5], p = 2, q = 8',
        output: '6',
        explanation: '2 is in the left subtree of 6 and 8 is in the right subtree, so 6 is the deepest node containing both.',
        args: { root: [6, 2, 8, 0, 4, 7, 9, null, null, 3, 5], p: 2, q: 8 },
      },
      {
        input: 'root = [6,2,8,0,4,7,9,null,null,3,5], p = 2, q = 4',
        output: '2',
        explanation: '4 is a descendant of 2, and a node counts as its own descendant, so the LCA is 2 itself.',
        args: { root: [6, 2, 8, 0, 4, 7, 9, null, null, 3, 5], p: 2, q: 4 },
      },
      {
        input: 'root = [6,2,8,0,4,7,9,null,null,3,5], p = 3, q = 5',
        output: '4',
        explanation: '3 and 5 are the left and right children of 4. Both are also below 2 and 6, but 4 is the deepest common ancestor.',
        args: { root: [6, 2, 8, 0, 4, 7, 9, null, null, 3, 5], p: 3, q: 5 },
      },
    ],
    edgeCases: [
      '`p` is an ancestor of `q` (or vice versa) — answer is the ancestor itself.',
      '`p` and `q` lie on opposite sides of the root — answer is the root.',
      'A two-node tree (`[2,1]`, p = 2, q = 1).',
      'A skewed tree where the height is close to n.',
    ],
  },

  'binary-tree-level-order-traversal': {
    description:
      'You are given the `root` of a binary tree. Return the level order traversal of its node values.\n\n' +
      'Group the values by level: the first group is the root, the next group holds all nodes one step below it, and so on. Within each level, list values from left to right.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[3,9,20,null,null,15,7]`). It may be empty.',
    output: 'A list of lists: entry `i` holds the values on level `i` (root is level 0), each listed left to right. Return `[]` for an empty tree.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 2000]', key: true, note: 'Each node should be handled once — O(n).' },
      { text: '-1000 ≤ Node.val ≤ 1000' },
      { text: 'Output must be grouped by level, top to bottom, and ordered left to right within a level.', key: true, note: 'You must know where one level ends and the next begins.' },
    ],
    examples: [
      {
        input: 'root = [3,9,20,null,null,15,7]',
        output: '[[3],[9,20],[15,7]]',
        explanation: 'Level 0 is 3; level 1 is 9 then 20; level 2 holds the children of 20, which are 15 then 7.',
        args: { root: [3, 9, 20, null, null, 15, 7] },
      },
      {
        input: 'root = [1]',
        output: '[[1]]',
        explanation: 'Only one level containing just the root.',
        args: { root: [1] },
      },
      {
        input: 'root = [1,2,null,null,3,4]',
        output: '[[1],[2],[3],[4]]',
        explanation: '1 → left child 2 → right child 3 → left child 4: every level holds a single node.',
        args: { root: [1, 2, null, null, 3, 4] },
      },
    ],
    edgeCases: [
      'Empty tree — return `[]`.',
      'Single node — `[[root]]`.',
      'A skewed chain — every level has one value.',
      'Levels with gaps (missing children in the middle) — still list only the present nodes, left to right.',
    ],
  },

  'binary-tree-right-side-view': {
    description:
      'You are given the `root` of a binary tree. Imagine standing on its right side and looking at it. Return the values of the nodes you can see, ordered from top to bottom.\n\n' +
      'On each level you see exactly one node: the rightmost node present on that level. That node is not necessarily a right child — if a deeper level only exists on the left side, the left node at that depth is what you see.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[1,2,3,null,5,null,4]`). It may be empty.',
    output: 'A list with one value per level, top to bottom — the rightmost node of that level. `[]` for an empty tree.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 100]', key: true, note: 'Any O(n) pass over the nodes is enough.' },
      { text: '-100 ≤ Node.val ≤ 100' },
      { text: 'The visible node on a level may come from the left subtree when the right subtree is shorter.', key: true, note: 'Only following right children is wrong — you need every level\'s last node.' },
    ],
    examples: [
      {
        input: 'root = [1,2,3,null,5,null,4]',
        output: '[1,3,4]',
        explanation: 'Level 0: 1. Level 1: 2 and 3 — 3 is rightmost. Level 2: 5 and 4 — 4 is rightmost.',
        args: { root: [1, 2, 3, null, 5, null, 4] },
      },
      {
        input: 'root = [1,2,3,4,null,null,null,5]',
        output: '[1,3,4,5]',
        explanation: 'Levels 2 and 3 only exist under the left child 2, so the nodes 4 and 5 are visible from the right.',
        args: { root: [1, 2, 3, 4, null, null, null, 5] },
      },
      {
        input: 'root = [1,null,3]',
        output: '[1,3]',
        explanation: 'Two levels, each with a single node.',
        args: { root: [1, null, 3] },
      },
    ],
    edgeCases: [
      'Empty tree — `[]`.',
      'Single node.',
      'The left subtree is deeper than the right — its deep nodes become visible.',
      'A purely left-leaning chain — every node is visible.',
    ],
  },

  'count-good-nodes-in-binary-tree': {
    description:
      'You are given the `root` of a binary tree. A node `X` is called good if, on the path from the root down to `X`, there is no node with a value GREATER than `X`\'s value.\n\n' +
      'Return the number of good nodes. The root is always good. Equal values do not disqualify a node — only strictly larger values above it do.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[3,1,4,3,null,1,5]`). It has at least one node.',
    output: 'A single integer — the number of good nodes.',
    constraints: [
      { text: 'The number of nodes is in the range [1, 10⁵]', key: true, note: 'Re-scanning the whole root-to-node path for each node is O(n·h), up to ~10¹⁰ on a chain — aim for O(n).' },
      { text: '-10⁴ ≤ Node.val ≤ 10⁴', note: 'Values can be negative.' },
      { text: 'A node is good if its value is ≥ every value on its path from the root.', key: true, note: 'Only one fact about the path above matters for each node.' },
    ],
    examples: [
      {
        input: 'root = [3,1,4,3,null,1,5]',
        output: '4',
        explanation: 'Good nodes: the root 3; the 3 under 1 (path 3 → 1 → 3, nothing larger than 3); the 4 (path 3 → 4); the 5 (path 3 → 4 → 5). The 1s are not good because 3 is above them.',
        args: { root: [3, 1, 4, 3, null, 1, 5] },
      },
      {
        input: 'root = [3,3,null,4,2]',
        output: '3',
        explanation: 'The root 3, its child 3 (equal is fine) and the 4 are good. The 2 is not, because 3 lies above it.',
        args: { root: [3, 3, null, 4, 2] },
      },
      {
        input: 'root = [1]',
        output: '1',
        explanation: 'The root is always good.',
        args: { root: [1] },
      },
    ],
    edgeCases: [
      'A single node — answer 1.',
      'All values equal — every node is good.',
      'Strictly decreasing path — only the root is good.',
      'Negative values.',
    ],
  },

  'validate-binary-search-tree': {
    description:
      'You are given the `root` of a binary tree. Determine whether it is a valid binary search tree.\n\n' +
      'A valid binary search tree satisfies, at every node: all values in the node\'s LEFT subtree are strictly less than the node\'s value, all values in its RIGHT subtree are strictly greater, and both subtrees are themselves valid binary search trees.\n\n' +
      'Note that it is not enough for each node to compare correctly with its direct children — a node deep in the right subtree must still be greater than every ancestor it sits to the right of. Duplicate values make the tree invalid.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[2,1,3]`). It has at least one node.',
    output: '`true` if the tree is a valid binary search tree, otherwise `false`.',
    constraints: [
      { text: 'The number of nodes is in the range [1, 10⁴]', key: true, note: 'Collecting a whole subtree to compare against each node is O(n²) on a chain — aim for O(n).' },
      { text: '-2³¹ ≤ Node.val ≤ 2³¹ − 1', key: true, note: 'Values can hit the 32-bit extremes, so using those extremes as "no limit" sentinels is unsafe.' },
      { text: 'The ordering must be STRICT — equal values are not allowed on either side.', key: true },
    ],
    examples: [
      {
        input: 'root = [2,1,3]',
        output: 'true',
        explanation: '1 < 2 on the left and 3 > 2 on the right; the children are leaves.',
        args: { root: [2, 1, 3] },
      },
      {
        input: 'root = [5,1,4,null,null,3,6]',
        output: 'false',
        explanation: 'The root is 5 but its right child is 4, which is smaller than 5.',
        args: { root: [5, 1, 4, null, null, 3, 6] },
      },
      {
        input: 'root = [5,4,6,null,null,3,7]',
        output: 'false',
        explanation: 'Every parent/child pair looks fine locally (3 < 6), but 3 sits in the right subtree of 5 and is smaller than 5.',
        args: { root: [5, 4, 6, null, null, 3, 7] },
      },
    ],
    edgeCases: [
      'A single node — always valid.',
      'Duplicate values (`[2,2,2]`) — invalid.',
      'A grandchild that violates an ancestor but not its parent.',
      'Values equal to -2³¹ or 2³¹ − 1.',
    ],
  },

  'kth-smallest-element-in-a-bst': {
    description:
      'You are given the `root` of a binary search tree and an integer `k`. Return the `k`-th smallest value among all node values in the tree, counting from 1.\n\n' +
      'In a binary search tree, every value in a node\'s left subtree is smaller than the node and every value in its right subtree is larger. So `k = 1` asks for the minimum and `k = n` for the maximum.',
    input: '`root`: the binary search tree as a level-order array with `null` for missing children. `k`: integer, 1-indexed rank.',
    output: 'The value of the `k`-th smallest node.',
    constraints: [
      { text: 'The number of nodes is n, with 1 ≤ k ≤ n ≤ 10⁴', key: true, note: 'k is always valid. Collecting and sorting all values is O(n log n); the tree\'s order lets you stop after about k nodes.' },
      { text: '0 ≤ Node.val ≤ 10⁴' },
      { text: 'The input is a valid binary search tree.', key: true, note: 'The values are already arranged in sorted order — you only need to read them in that order.' },
    ],
    examples: [
      {
        input: 'root = [3,1,4,null,2], k = 1',
        output: '1',
        explanation: 'The values in increasing order are 1, 2, 3, 4; the 1st is 1.',
        args: { root: [3, 1, 4, null, 2], k: 1 },
      },
      {
        input: 'root = [5,3,6,2,4,null,null,1], k = 3',
        output: '3',
        explanation: 'In increasing order: 1, 2, 3, 4, 5, 6 — the 3rd value is 3.',
        args: { root: [5, 3, 6, 2, 4, null, null, 1], k: 3 },
      },
      {
        input: 'root = [3,1,4,null,2], k = 4',
        output: '4',
        explanation: 'k equals the number of nodes, so the answer is the largest value, 4.',
        args: { root: [3, 1, 4, null, 2], k: 4 },
      },
    ],
    edgeCases: [
      '`k = 1` — the minimum (leftmost node).',
      '`k = n` — the maximum.',
      'A single-node tree.',
      'A skewed tree (all left children or all right children).',
    ],
    followUp: 'If the tree is modified often (inserts and deletes) and you need the k-th smallest frequently, how would you optimize it?',
  },

  'construct-binary-tree-from-preorder-and-inorder-traversal': {
    description:
      'You are given two integer arrays `preorder` and `inorder` that describe the SAME binary tree: `preorder` lists its nodes root-first (node, then left subtree, then right subtree) and `inorder` lists them left-first (left subtree, then node, then right subtree).\n\n' +
      'All values are unique. Rebuild the binary tree and return its root.',
    input: '`preorder`: array of distinct integers — the pre-order listing. `inorder`: array with the same values — the in-order listing of the same tree.',
    output: 'The root of the reconstructed tree, shown as a level-order array with `null` for missing children (trailing `null`s omitted).',
    constraints: [
      { text: '1 ≤ preorder.length ≤ 3000 and inorder.length == preorder.length', key: true, note: 'Searching `inorder` linearly for every node is O(n²) ≈ 9·10⁶ — fine, but O(n) is possible.' },
      { text: '-3000 ≤ preorder[i], inorder[i] ≤ 3000' },
      { text: 'All values are unique.', key: true, note: 'A value identifies exactly one node, so its position in `inorder` is well defined.' },
      { text: 'Every value of `inorder` appears in `preorder`; both arrays are guaranteed to be valid listings of the same tree.' },
    ],
    examples: [
      {
        input: 'preorder = [3,9,20,15,7], inorder = [9,3,15,20,7]',
        output: '[3,9,20,null,null,15,7]',
        explanation: 'The first pre-order value 3 is the root. In `inorder`, 9 is left of 3 (left subtree) and 15, 20, 7 are right of it. Repeating on the right part: 20 comes next in pre-order, with 15 to its left and 7 to its right.',
        args: { preorder: [3, 9, 20, 15, 7], inorder: [9, 3, 15, 20, 7] },
      },
      {
        input: 'preorder = [-1], inorder = [-1]',
        output: '[-1]',
        explanation: 'A single node.',
        args: { preorder: [-1], inorder: [-1] },
      },
      {
        input: 'preorder = [1,2,3], inorder = [3,2,1]',
        output: '[1,2,null,3]',
        explanation: 'Root 1 has everything on its left in `inorder`; then 2 likewise has 3 on its left — a left-leaning chain.',
        args: { preorder: [1, 2, 3], inorder: [3, 2, 1] },
      },
    ],
    edgeCases: [
      'A single node.',
      'A left-only chain (`inorder` is `preorder` reversed).',
      'A right-only chain (`inorder` equals `preorder`).',
      'Negative values.',
    ],
  },

  'binary-tree-maximum-path-sum': {
    description:
      'A path in a binary tree is a sequence of nodes where each adjacent pair is connected by an edge, and no node appears more than once. A path does not have to pass through the root, and it can go up from one node and back down into another branch (it can turn at most at one node).\n\n' +
      'The path sum is the sum of the node values on the path. Given the `root` of a binary tree, return the maximum path sum of any NON-EMPTY path. Values may be negative.',
    input: '`root`: the binary tree as a level-order array with `null` for missing children (e.g. `[-10,9,20,null,null,15,7]`). It has at least one node.',
    output: 'A single integer — the largest sum of any non-empty path.',
    constraints: [
      { text: 'The number of nodes is in the range [1, 3·10⁴]', key: true, note: 'Trying every pair of endpoints is ~4.5·10⁸ pairs — far too slow; aim for O(n).' },
      { text: '-1000 ≤ Node.val ≤ 1000', key: true, note: 'Negative values mean extending a path can make it worse; if every value is negative the answer is the single largest value.' },
      { text: 'The path must contain at least one node and need not include the root or a leaf.' },
    ],
    examples: [
      {
        input: 'root = [1,2,3]',
        output: '6',
        explanation: 'The path 2 → 1 → 3 has sum 2 + 1 + 3 = 6.',
        args: { root: [1, 2, 3] },
      },
      {
        input: 'root = [-10,9,20,null,null,15,7]',
        output: '42',
        explanation: 'The best path is 15 → 20 → 7 with sum 42. Including the root −10 would only reduce it.',
        args: { root: [-10, 9, 20, null, null, 15, 7] },
      },
      {
        input: 'root = [-3,-2,-5]',
        output: '-2',
        explanation: 'Every value is negative, so the best non-empty path is the single node −2.',
        args: { root: [-3, -2, -5] },
      },
    ],
    edgeCases: [
      'A single node (possibly negative).',
      'All values negative — answer is the maximum single value, not 0.',
      'The best path avoids the root entirely.',
      'A negative child that should be left out of the path.',
    ],
  },

  'serialize-and-deserialize-binary-tree': {
    description:
      'Serialization turns a data structure into a sequence of characters so it can be stored or sent over a network and later rebuilt. Design an algorithm to serialize and deserialize a binary tree.\n\n' +
      'Implement two functions:\n' +
      '- `serialize(root)` — encode the tree as a single string.\n' +
      '- `deserialize(data)` — take a string produced by `serialize` and rebuild the tree.\n\n' +
      'There is no required format; the only requirement is that `deserialize(serialize(root))` reproduces exactly the original tree — same shape and same values. Your codec must not keep state between calls (no global variables).',
    input: '`root`: the binary tree to encode, given as a level-order array with `null` for missing children (e.g. `[1,2,3,null,null,4,5]`). It may be empty.',
    output: 'Here the playground runs a round trip and shows the encoded string `data` and the `rebuilt` tree (as a level-order array). `rebuilt` must equal the original tree.',
    constraints: [
      { text: 'The number of nodes is in the range [0, 10⁴]', key: true, note: 'Both encoding and decoding should be O(n) — every node written and read once.' },
      { text: '-1000 ≤ Node.val ≤ 1000', note: 'Values can be negative and multi-digit, so the string needs clear separators.' },
      { text: 'The decoded tree must have exactly the original shape — trees with the same values in different positions must encode differently.', key: true, note: 'A list of values alone is ambiguous; missing children must be recorded somehow.' },
    ],
    examples: [
      {
        input: 'root = [1,2,3,null,null,4,5]',
        output: '{ data: "1,2,N,N,3,4,N,N,5,N,N", rebuilt: [1,2,3,null,null,4,5] }',
        explanation: 'Every node is written followed by its left and right parts, with `N` standing for each missing child. Reading the tokens back in the same order rebuilds 1 with children 2 and 3, and 3 with children 4 and 5.',
        args: { root: [1, 2, 3, null, null, 4, 5] },
      },
      {
        input: 'root = [1,null,2,null,3]',
        output: '{ data: "1,N,2,N,3,N,N", rebuilt: [1,null,2,null,3] }',
        explanation: 'The `N` markers record the empty left children, so the decoder knows 2 and 3 are right children.',
        args: { root: [1, null, 2, null, 3] },
      },
      {
        input: 'root = [7]',
        output: '{ data: "7,N,N", rebuilt: [7] }',
        explanation: 'A single node followed by markers for its two empty children.',
        args: { root: [7] },
      },
    ],
    edgeCases: [
      'Empty tree — must round-trip to empty.',
      'A single node.',
      'Negative and multi-digit values (`-1000`).',
      '`[1,2]` vs `[1,null,2]` — same values, different shape, must encode differently.',
      'A long skewed chain.',
    ],
  },
};
