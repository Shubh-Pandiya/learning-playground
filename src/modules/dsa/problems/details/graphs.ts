import type { ProblemDetails } from '../../engine/types.ts';

const INF = 2147483647;

export const details: Record<string, ProblemDetails> = {
  'number-of-islands': {
    description:
      'You are given an `m x n` grid of characters where `"1"` is land and `"0"` is water. An island is a maximal group of land cells connected horizontally or vertically (diagonal neighbours do NOT count as connected).\n\n' +
      'Everything outside the grid is water. Return how many separate islands the grid contains.',
    input: '`grid`: 2-D array of the characters `"0"` (water) and `"1"` (land), given row by row.',
    output: 'An integer: the number of islands (0 if there is no land at all).',
    constraints: [
      { text: 'm == grid.length, n == grid[i].length', note: 'Every row has the same length.' },
      { text: '1 ≤ m, n ≤ 300', key: true, note: 'Up to 9·10⁴ cells — touch each cell a constant number of times, O(m·n).' },
      { text: 'grid[i][j] is "0" or "1"' },
      { text: 'Only up/down/left/right neighbours are connected.', key: true, note: 'Each cell has at most 4 neighbours, so the grid is a sparse graph with O(m·n) edges.' },
    ],
    examples: [
      {
        input: 'grid = [["1","1","1","1","0"],["1","1","0","1","0"],["1","1","0","0","0"],["0","0","0","0","0"]]',
        output: '1',
        explanation: 'All the land cells reach each other through up/down/left/right steps, so they form a single island.',
        args: {
          grid: [
            ['1', '1', '1', '1', '0'],
            ['1', '1', '0', '1', '0'],
            ['1', '1', '0', '0', '0'],
            ['0', '0', '0', '0', '0'],
          ],
        },
      },
      {
        input: 'grid = [["1","1","0","0","0"],["1","1","0","0","0"],["0","0","1","0","0"],["0","0","0","1","1"]]',
        output: '3',
        explanation: 'The 2×2 block in the top-left is one island, the lone cell at (2,2) is a second, and the pair at (3,3),(3,4) is a third. (2,2) and (3,3) only touch diagonally, so they are separate.',
        args: {
          grid: [
            ['1', '1', '0', '0', '0'],
            ['1', '1', '0', '0', '0'],
            ['0', '0', '1', '0', '0'],
            ['0', '0', '0', '1', '1'],
          ],
        },
      },
      {
        input: 'grid = [["1","0","1"],["0","1","0"],["1","0","1"]]',
        output: '5',
        explanation: 'A checkerboard: every land cell touches other land only diagonally, so each of the 5 land cells is its own island.',
        args: {
          grid: [
            ['1', '0', '1'],
            ['0', '1', '0'],
            ['1', '0', '1'],
          ],
        },
      },
    ],
    edgeCases: [
      'All water — answer 0.',
      'The whole grid is land — answer 1.',
      'Diagonal-only contact (checkerboard) — every land cell is a separate island.',
      'A single row or a single column grid.',
      'An island shaped like a ring with water in the middle — still one island.',
    ],
  },

  'clone-graph': {
    description:
      'You are given a reference to one node of a connected, undirected graph. Each node has an integer `val` and a list `neighbors` of the nodes it is connected to. Return a deep copy of the whole graph: a brand-new set of nodes with the same values and the same connections, sharing no node objects with the original.\n\n' +
      'For testing, node values are `1..n` and equal to their 1-based position; the graph is written as an adjacency list `adj` where `adj[i]` lists the neighbour values of the node with value `i + 1`. The given node is always the node with value 1. The graph may contain cycles.',
    input: '`adj`: array of arrays; `adj[i]` holds the values of the neighbours of node `i + 1`. Edges are undirected, so if `a` lists `b` then `b` lists `a`.',
    output: 'The cloned graph, shown as an adjacency list in the same format (it must equal the input while consisting of entirely new nodes).',
    constraints: [
      { text: 'The number of nodes is in the range [0, 100]' },
      { text: '1 ≤ Node.val ≤ 100 and every value is unique', key: true, note: 'Values identify nodes uniquely, so they can be used to recognise a node you have already copied.' },
      { text: 'No repeated edges and no self-loops' },
      { text: 'The graph is connected and may contain cycles', key: true, note: 'Following neighbour links can lead back to a node already copied — naïvely copying every link would never terminate.' },
    ],
    examples: [
      {
        input: 'adj = [[2,4],[1,3],[2,4],[1,3]]',
        output: '[[2,4],[1,3],[2,4],[1,3]]',
        explanation: 'A 4-cycle 1–2–3–4–1. The copy has four new nodes wired identically: new node 1 links to new nodes 2 and 4, and so on.',
        args: { adj: [[2, 4], [1, 3], [2, 4], [1, 3]] },
      },
      {
        input: 'adj = [[]]',
        output: '[[]]',
        explanation: 'A single node with value 1 and no neighbours; the copy is one new node with no neighbours.',
        args: { adj: [[]] },
      },
      {
        input: 'adj = [[2],[1]]',
        output: '[[2],[1]]',
        explanation: 'Two nodes pointing at each other. Copying node 1 leads to node 2, whose neighbour is node 1 again — the copy of node 2 must point at the SAME new node 1, not a second copy.',
        args: { adj: [[2], [1]] },
      },
    ],
    edgeCases: [
      'Empty graph (null node) — return null.',
      'A single node with no neighbours.',
      'Two nodes that reference each other (smallest cycle).',
      'A dense graph where every node is connected to every other node.',
    ],
  },

  'max-area-of-island': {
    description:
      'You are given an `m x n` binary grid. A `1` is land and a `0` is water. An island is a group of land cells connected horizontally or vertically (not diagonally); everything outside the grid is water.\n\n' +
      'The area of an island is the number of cells it contains. Return the largest area among all islands, or `0` if the grid has no land.',
    input: '`grid`: 2-D array of integers `0` (water) and `1` (land), given row by row.',
    output: 'An integer: the area of the largest island, or 0 if there is none.',
    constraints: [
      { text: 'm == grid.length, n == grid[i].length' },
      { text: '1 ≤ m, n ≤ 50', key: true, note: 'At most 2500 cells — anything linear in the number of cells is instant; just don\'t re-explore cells.' },
      { text: 'grid[i][j] is 0 or 1' },
      { text: 'Only up/down/left/right neighbours are connected.', key: true, note: 'Each cell has ≤ 4 neighbours, so the total work can be O(m·n).' },
    ],
    examples: [
      {
        input: 'grid = [[0,0,1,0,0],[1,1,1,0,0],[0,0,0,1,1],[0,1,0,1,0]]',
        output: '4',
        explanation: 'Cells (0,2),(1,0),(1,1),(1,2) form an island of 4. (2,3),(2,4),(3,3) form one of 3, and (3,1) is alone (1). The largest is 4.',
        args: {
          grid: [
            [0, 0, 1, 0, 0],
            [1, 1, 1, 0, 0],
            [0, 0, 0, 1, 1],
            [0, 1, 0, 1, 0],
          ],
        },
      },
      {
        input: 'grid = [[0,0],[0,0]]',
        output: '0',
        explanation: 'There is no land, so the answer is 0.',
        args: {
          grid: [
            [0, 0],
            [0, 0],
          ],
        },
      },
      {
        input: 'grid = [[1,1,0],[0,1,0],[1,0,1]]',
        output: '3',
        explanation: '(0,0),(0,1),(1,1) are joined vertically/horizontally: area 3. (2,0) and (2,2) touch the rest only diagonally, so they are separate islands of area 1.',
        args: {
          grid: [
            [1, 1, 0],
            [0, 1, 0],
            [1, 0, 1],
          ],
        },
      },
    ],
    edgeCases: [
      'No land at all — answer 0.',
      'The whole grid is land — answer m·n.',
      'Islands that touch only diagonally must not be merged.',
      'A ring-shaped island around a water hole — count only land cells.',
    ],
  },

  'pacific-atlantic-water-flow': {
    description:
      'An `m x n` island is described by a matrix `heights`, where `heights[r][c]` is the height of the cell at row `r`, column `c`. The Pacific Ocean touches the island\'s top and left edges; the Atlantic Ocean touches its bottom and right edges.\n\n' +
      'Rain water can flow from a cell to an adjacent cell (up, down, left or right) if the neighbour\'s height is less than or equal to the current cell\'s height. Water flows from any cell on an ocean-touching edge into that ocean.\n\n' +
      'Return every cell `[r, c]` from which rain water can reach BOTH the Pacific and the Atlantic ocean.',
    input: '`heights`: 2-D array of non-negative integers, given row by row.',
    output: 'A list of `[r, c]` coordinates; the order does not matter.',
    constraints: [
      { text: 'm == heights.length, n == heights[r].length' },
      { text: '1 ≤ m, n ≤ 200', key: true, note: 'Up to 4·10⁴ cells. Simulating the flow separately from every cell is O((m·n)²) ≈ 1.6·10⁹ — too slow; aim for O(m·n).' },
      { text: '0 ≤ heights[r][c] ≤ 10⁵' },
      { text: 'Water moves to a neighbour of equal or lower height; each ocean borders two whole edges.', key: true, note: 'Reachability is defined relative to the edges — which cells can reach a given edge is the real question.' },
    ],
    examples: [
      {
        input: 'heights = [[1,2,2,3,5],[3,2,3,4,4],[2,4,5,3,1],[6,7,1,4,5],[5,1,1,2,4]]',
        output: '[[0,4],[1,3],[1,4],[2,2],[3,0],[3,1],[4,0]]',
        explanation: 'E.g. from (2,2) with height 5: going up 5→3→2 reaches the top edge (Pacific), and going right 5→3→1 reaches the right edge (Atlantic). (0,4) sits on the corner touching both oceans. Cells like (0,0) only reach the Pacific.',
        args: {
          heights: [
            [1, 2, 2, 3, 5],
            [3, 2, 3, 4, 4],
            [2, 4, 5, 3, 1],
            [6, 7, 1, 4, 5],
            [5, 1, 1, 2, 4],
          ],
        },
        unordered: true,
      },
      {
        input: 'heights = [[1]]',
        output: '[[0,0]]',
        explanation: 'The single cell touches all four edges, so it drains into both oceans.',
        args: { heights: [[1]] },
        unordered: true,
      },
      {
        input: 'heights = [[1,1],[1,1]]',
        output: '[[0,0],[0,1],[1,0],[1,1]]',
        explanation: 'All heights are equal, so water can move freely in every direction; every cell reaches both oceans.',
        args: {
          heights: [
            [1, 1],
            [1, 1],
          ],
        },
        unordered: true,
      },
    ],
    edgeCases: [
      'A 1×1 grid — the cell touches both oceans.',
      'A single row or single column — every cell borders both oceans.',
      'All cells the same height — every cell qualifies.',
      'Equal-height neighbours: flow is allowed when heights are equal, not only strictly lower.',
      'A central peak surrounded by lower cells.',
    ],
  },

  'surrounded-regions': {
    description:
      'You are given an `m x n` board of `"X"` and `"O"` characters. A region is a group of `"O"` cells connected horizontally or vertically. A region is surrounded if none of its cells lies on the border of the board — i.e. it is completely enclosed by `"X"` cells.\n\n' +
      'Capture every surrounded region by flipping all of its `"O"` cells to `"X"`, modifying the board in place. Any `"O"` that is on the border, or connected to a border `"O"`, must stay `"O"`.',
    input: '`board`: 2-D array of the characters `"X"` and `"O"`, given row by row.',
    output: 'Nothing is returned on LeetCode — the board is modified in place. Here the resulting board is shown.',
    constraints: [
      { text: 'm == board.length, n == board[i].length' },
      { text: '1 ≤ m, n ≤ 200', key: true, note: 'Up to 4·10⁴ cells — aim for O(m·n) total; re-checking each region from scratch can blow up.' },
      { text: 'board[i][j] is "X" or "O"' },
      { text: 'Only "O" regions with no cell on the border are captured.', key: true, note: 'Whether a region survives depends only on whether it reaches the border.' },
    ],
    examples: [
      {
        input: 'board = [["X","X","X","X"],["X","O","O","X"],["X","X","O","X"],["X","O","X","X"]]',
        output: '[["X","X","X","X"],["X","X","X","X"],["X","X","X","X"],["X","O","X","X"]]',
        explanation: 'The region (1,1),(1,2),(2,2) never touches the border, so it is flipped. The "O" at (3,1) is on the bottom border, so it stays.',
        args: {
          board: [
            ['X', 'X', 'X', 'X'],
            ['X', 'O', 'O', 'X'],
            ['X', 'X', 'O', 'X'],
            ['X', 'O', 'X', 'X'],
          ],
        },
      },
      {
        input: 'board = [["X"]]',
        output: '[["X"]]',
        explanation: 'There is no "O", so nothing changes.',
        args: { board: [['X']] },
      },
      {
        input: 'board = [["O","O","O"],["O","O","O"],["O","O","O"]]',
        output: '[["O","O","O"],["O","O","O"],["O","O","O"]]',
        explanation: 'The centre "O" is connected to border cells, so the whole board is one region touching the border — nothing is captured.',
        args: {
          board: [
            ['O', 'O', 'O'],
            ['O', 'O', 'O'],
            ['O', 'O', 'O'],
          ],
        },
      },
    ],
    edgeCases: [
      'Board with no "O" at all.',
      'Board that is all "O" — nothing is captured.',
      'A board of 1 or 2 rows/columns — every cell is on the border, so nothing changes.',
      'An interior region linked to the border by a long winding path must survive.',
    ],
  },

  'rotting-oranges': {
    description:
      'You are given an `m x n` grid where each cell is `0` (empty), `1` (fresh orange) or `2` (rotten orange). Every minute, each fresh orange that is directly up, down, left or right of a rotten orange becomes rotten.\n\n' +
      'Return the minimum number of minutes that must pass until no fresh orange remains. If some fresh orange can never rot, return `-1`.',
    input: '`grid`: 2-D array of integers 0, 1 or 2, given row by row.',
    output: 'An integer: the number of minutes until no fresh orange is left; `0` if there are no fresh oranges to begin with; `-1` if it is impossible.',
    constraints: [
      { text: 'm == grid.length, n == grid[i].length' },
      { text: '1 ≤ m, n ≤ 10', note: 'Tiny grid, but the intended solution is still O(m·n).' },
      { text: 'grid[i][j] is 0, 1 or 2' },
      { text: 'All rotten oranges spread at the same time, one step per minute.', key: true, note: 'Several sources expand simultaneously — the answer is the time the LAST fresh orange is reached by the nearest source.' },
    ],
    examples: [
      {
        input: 'grid = [[2,1,1],[1,1,0],[0,1,1]]',
        output: '4',
        explanation: 'Minute 1: (0,1),(1,0) rot. Minute 2: (0,2),(1,1). Minute 3: (2,1). Minute 4: (2,2). Nothing fresh remains after 4 minutes.',
        args: {
          grid: [
            [2, 1, 1],
            [1, 1, 0],
            [0, 1, 1],
          ],
        },
      },
      {
        input: 'grid = [[2,1,1],[0,1,1],[1,0,1]]',
        output: '-1',
        explanation: 'The orange at (2,0) has only empty neighbours, so rot can never reach it.',
        args: {
          grid: [
            [2, 1, 1],
            [0, 1, 1],
            [1, 0, 1],
          ],
        },
      },
      {
        input: 'grid = [[0,2]]',
        output: '0',
        explanation: 'There are no fresh oranges at minute 0, so no time needs to pass.',
        args: { grid: [[0, 2]] },
      },
    ],
    edgeCases: [
      'No fresh oranges at all — answer 0 (even if there are no rotten ones either).',
      'Fresh oranges but no rotten ones — answer -1.',
      'A fresh orange walled off by empty cells — answer -1.',
      'Several rotten oranges spreading from different corners at the same time.',
    ],
  },

  'walls-and-gates': {
    description:
      'You are given an `m x n` grid `rooms` where each cell is one of: `-1` — a wall or obstacle; `0` — a gate; `2147483647` (`INF`, i.e. 2³¹ − 1) — an empty room.\n\n' +
      'Fill every empty room with the number of steps to its NEAREST gate, moving only up, down, left or right and never through walls. If a room cannot reach any gate, leave it as `INF`. Modify the grid in place.',
    input: '`rooms`: 2-D array of integers, each `-1`, `0` or `2147483647`.',
    output: 'Nothing is returned on LeetCode — the grid is filled in place. Here the resulting grid is shown.',
    constraints: [
      { text: 'm == rooms.length, n == rooms[i].length' },
      { text: '1 ≤ m, n ≤ 250', key: true, note: 'Up to 62 500 cells. Searching outward from each room (or each gate) separately is O((m·n)²) — aim for one O(m·n) pass.' },
      { text: 'rooms[i][j] is -1, 0 or 2³¹ − 1', key: true, note: 'There can be many gates; each room wants the distance to whichever gate is closest.' },
    ],
    examples: [
      {
        input: 'rooms = [[INF,-1,0,INF],[INF,INF,INF,-1],[INF,-1,INF,-1],[0,-1,INF,INF]]',
        output: '[[3,-1,0,1],[2,2,1,-1],[1,-1,2,-1],[0,-1,3,4]]',
        explanation: 'E.g. (0,0) is 3 steps from the gate at (3,0) (down, down, down), and (3,3) is 4 steps from the gate at (0,2) via (1,2),(2,2),(3,2). Walls stay -1 and gates stay 0.',
        args: {
          rooms: [
            [INF, -1, 0, INF],
            [INF, INF, INF, -1],
            [INF, -1, INF, -1],
            [0, -1, INF, INF],
          ],
        },
      },
      {
        input: 'rooms = [[-1]]',
        output: '[[-1]]',
        explanation: 'A single wall — nothing to fill.',
        args: { rooms: [[-1]] },
      },
      {
        input: 'rooms = [[0,-1,INF],[INF,-1,INF],[INF,-1,INF]]',
        output: '[[0,-1,2147483647],[1,-1,2147483647],[2,-1,2147483647]]',
        explanation: 'The wall column cuts the right side off from the only gate, so those rooms stay INF (2147483647).',
        args: {
          rooms: [
            [0, -1, INF],
            [INF, -1, INF],
            [INF, -1, INF],
          ],
        },
      },
    ],
    edgeCases: [
      'No gates at all — every room stays INF.',
      'Rooms cut off from all gates by walls stay INF.',
      'Multiple gates — each room takes the distance to the closest one.',
      'A grid with no empty rooms (only walls and gates).',
    ],
  },

  'course-schedule': {
    description:
      'There are `numCourses` courses labelled `0` to `numCourses - 1`. You are given `prerequisites`, where `prerequisites[i] = [a, b]` means you must finish course `b` before you can take course `a`.\n\n' +
      'Return `true` if it is possible to finish all the courses, otherwise `false`.',
    input: '`numCourses`: integer, the number of courses. `prerequisites`: array of pairs `[a, b]` meaning "`b` must be taken before `a`".',
    output: '`true` if every course can be completed, `false` otherwise.',
    constraints: [
      { text: '1 ≤ numCourses ≤ 2000', key: true, note: 'Up to 2000 courses and 5000 pairs — aim for O(V + E); trying orderings is hopeless.' },
      { text: '0 ≤ prerequisites.length ≤ 5000' },
      { text: 'prerequisites[i].length == 2, 0 ≤ a, b < numCourses' },
      { text: 'All pairs are unique', key: true, note: 'Requirements can chain (a needs b, b needs c, …) — the problem is impossible exactly when some chain loops back on itself.' },
    ],
    examples: [
      {
        input: 'numCourses = 2, prerequisites = [[1,0]]',
        output: 'true',
        explanation: 'Take course 0, then course 1.',
        args: { numCourses: 2, prerequisites: [[1, 0]] },
      },
      {
        input: 'numCourses = 2, prerequisites = [[1,0],[0,1]]',
        output: 'false',
        explanation: 'Course 1 needs 0 and course 0 needs 1 — neither can ever be started.',
        args: {
          numCourses: 2,
          prerequisites: [
            [1, 0],
            [0, 1],
          ],
        },
      },
      {
        input: 'numCourses = 3, prerequisites = []',
        output: 'true',
        explanation: 'With no requirements, the courses can be taken in any order.',
        args: { numCourses: 3, prerequisites: [] },
      },
    ],
    edgeCases: [
      'No prerequisites — always true.',
      'A two-course mutual requirement (smallest loop) — false.',
      'A loop deep inside an otherwise valid chain — false.',
      'Several disconnected groups of courses, one of which contains a loop.',
      'A course that is required by many others (fan-out).',
    ],
  },

  'course-schedule-ii': {
    description:
      'There are `numCourses` courses labelled `0` to `numCourses - 1`, and `prerequisites[i] = [a, b]` means course `b` must be taken before course `a`.\n\n' +
      'Return an ordering of all the courses that respects every prerequisite. If several orderings are valid, any one is accepted. If it is impossible to take all courses, return an empty array.',
    input: '`numCourses`: integer, the number of courses. `prerequisites`: array of pairs `[a, b]` meaning "`b` before `a`".',
    output: 'An array containing every course exactly once in a valid order (any valid order is accepted), or `[]` if no valid order exists.',
    constraints: [
      { text: '1 ≤ numCourses ≤ 2000', key: true, note: 'Aim for O(V + E); generating permutations is out of the question.' },
      { text: '0 ≤ prerequisites.length ≤ numCourses·(numCourses − 1)' },
      { text: '0 ≤ a, b < numCourses and a ≠ b' },
      { text: 'All pairs [a, b] are distinct', key: true, note: 'An order exists exactly when the requirements never loop back on themselves.' },
    ],
    examples: [
      {
        input: 'numCourses = 2, prerequisites = [[1,0]]',
        output: '[0,1]',
        explanation: 'Course 0 has no requirements, so take it first; then course 1.',
        args: { numCourses: 2, prerequisites: [[1, 0]] },
      },
      {
        input: 'numCourses = 4, prerequisites = [[1,0],[2,0],[3,1],[3,2]]',
        output: '[0,1,2,3]',
        explanation: 'Course 0 first; then 1 and 2 (both only need 0) in either order; course 3 needs both 1 and 2, so it goes last. [0,2,1,3] is equally valid.',
        args: {
          numCourses: 4,
          prerequisites: [
            [1, 0],
            [2, 0],
            [3, 1],
            [3, 2],
          ],
        },
      },
      {
        input: 'numCourses = 3, prerequisites = [[0,1],[1,2],[2,0]]',
        output: '[]',
        explanation: '0 needs 1, 1 needs 2, 2 needs 0 — a loop, so no course can be started and no ordering exists.',
        args: {
          numCourses: 3,
          prerequisites: [
            [0, 1],
            [1, 2],
            [2, 0],
          ],
        },
      },
    ],
    edgeCases: [
      'numCourses = 1 with no prerequisites — answer [0].',
      'Courses with no prerequisites and no dependants must still appear in the output.',
      'A loop anywhere in the graph — answer [].',
      'Many valid orders — any one is accepted.',
    ],
  },

  'redundant-connection': {
    description:
      'A tree with `n` nodes labelled `1` to `n` had exactly one extra edge added, joining two different nodes that were not already directly connected. The resulting graph is given as the list `edges`, where `edges[i] = [a, b]` is an undirected edge between `a` and `b`.\n\n' +
      'Return an edge that can be removed so that the remaining graph is a tree of `n` nodes. If there are several possible answers, return the one that appears LAST in `edges`.',
    input: '`edges`: array of `n` pairs `[a, b]` (1-based node labels); the number of nodes equals the number of edges.',
    output: 'The edge `[a, b]` to remove, exactly as written in the input; among valid choices, the one occurring last.',
    constraints: [
      { text: 'n == edges.length, 3 ≤ n ≤ 1000', key: true, note: 'Removing each edge and re-checking the whole graph is O(n²) — fine for 1000, but an almost-linear pass is possible.' },
      { text: '1 ≤ a < b ≤ edges.length, a ≠ b' },
      { text: 'No repeated edges; the graph is connected', key: true, note: 'n nodes and n edges in one connected piece means exactly one loop exists — the answer is one of its edges.' },
    ],
    examples: [
      {
        input: 'edges = [[1,2],[1,3],[2,3]]',
        output: '[2,3]',
        explanation: 'The three edges form a triangle; removing any one leaves a tree. [2,3] is the last of them in the input.',
        args: {
          edges: [
            [1, 2],
            [1, 3],
            [2, 3],
          ],
        },
      },
      {
        input: 'edges = [[1,2],[2,3],[3,4],[1,4],[1,5]]',
        output: '[1,4]',
        explanation: 'The loop is 1–2–3–4–1. Of its edges, [1,4] appears last in the input. Edge [1,5] is not on the loop, so removing it would disconnect node 5.',
        args: {
          edges: [
            [1, 2],
            [2, 3],
            [3, 4],
            [1, 4],
            [1, 5],
          ],
        },
      },
    ],
    edgeCases: [
      'The loop is the whole graph (n-cycle) — return the last edge.',
      'The loop is formed early but more edges follow — only edges ON the loop are candidates.',
      'The closing edge connects nodes far apart in the input order.',
    ],
  },

  'number-of-connected-components-in-an-undirected-graph': {
    description:
      'You have a graph of `n` nodes labelled `0` to `n - 1` and an array `edges`, where `edges[i] = [a, b]` is an undirected edge between `a` and `b`.\n\n' +
      'Return the number of connected components — groups of nodes where every node can reach every other node in the group, and no node can reach a node outside it. Isolated nodes count as their own component.',
    input: '`n`: integer, number of nodes. `edges`: array of pairs `[a, b]` (0-based node labels).',
    output: 'An integer: the number of connected components.',
    constraints: [
      { text: '1 ≤ n ≤ 2000', key: true, note: 'Aim for about O(n + E); repeatedly re-scanning all edges per node is O(n·E) ≈ 10⁷ and wasteful.' },
      { text: '1 ≤ edges.length ≤ 5000' },
      { text: 'edges[i].length == 2, 0 ≤ a ≤ b < n, a ≠ b' },
      { text: 'There are no repeated edges', key: true, note: 'Edges are undirected, so a single connection joins two whole groups together.' },
    ],
    examples: [
      {
        input: 'n = 5, edges = [[0,1],[1,2],[3,4]]',
        output: '2',
        explanation: '0, 1, 2 are linked into one group; 3 and 4 form another.',
        args: {
          n: 5,
          edges: [
            [0, 1],
            [1, 2],
            [3, 4],
          ],
        },
      },
      {
        input: 'n = 5, edges = [[0,1],[1,2],[2,3],[3,4]]',
        output: '1',
        explanation: 'A single chain 0–1–2–3–4 connects everything.',
        args: {
          n: 5,
          edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [3, 4],
          ],
        },
      },
      {
        input: 'n = 3, edges = []',
        output: '3',
        explanation: 'With no edges every node is its own component.',
        args: { n: 3, edges: [] },
      },
    ],
    edgeCases: [
      'No edges — the answer is n.',
      'Isolated nodes that never appear in any edge.',
      'An edge that connects two nodes already in the same group (a loop) must not reduce the count.',
      'Everything in one component — answer 1.',
    ],
  },

  'graph-valid-tree': {
    description:
      'You have `n` nodes labelled `0` to `n - 1` and a list of undirected `edges`, where `edges[i] = [a, b]`.\n\n' +
      'Return `true` if these edges make up a valid tree, and `false` otherwise. A valid tree is connected (every node can reach every other node) and contains no cycles.',
    input: '`n`: integer, number of nodes. `edges`: array of pairs `[a, b]` (0-based node labels).',
    output: '`true` if the graph is a single tree, otherwise `false`.',
    constraints: [
      { text: '1 ≤ n ≤ 2000', key: true, note: 'Aim for about O(n + E).' },
      { text: '0 ≤ edges.length ≤ 5000', key: true, note: 'A tree on n nodes has exactly n − 1 edges — any other count is an immediate false.' },
      { text: '0 ≤ a, b < n, a ≠ b' },
      { text: 'There are no self-loops or repeated edges' },
    ],
    examples: [
      {
        input: 'n = 5, edges = [[0,1],[0,2],[0,3],[1,4]]',
        output: 'true',
        explanation: '4 edges for 5 nodes, everything is reachable from 0, and there is no loop.',
        args: {
          n: 5,
          edges: [
            [0, 1],
            [0, 2],
            [0, 3],
            [1, 4],
          ],
        },
      },
      {
        input: 'n = 5, edges = [[0,1],[1,2],[2,3],[1,3],[1,4]]',
        output: 'false',
        explanation: '1–2–3–1 forms a loop (also, 5 edges is one too many for 5 nodes).',
        args: {
          n: 5,
          edges: [
            [0, 1],
            [1, 2],
            [2, 3],
            [1, 3],
            [1, 4],
          ],
        },
      },
      {
        input: 'n = 4, edges = [[0,1],[2,3]]',
        output: 'false',
        explanation: 'No loop, but {0,1} and {2,3} are not connected to each other, so it is two trees, not one.',
        args: {
          n: 4,
          edges: [
            [0, 1],
            [2, 3],
          ],
        },
      },
    ],
    edgeCases: [
      'n = 1 with no edges — a single node is a valid tree.',
      'n − 1 edges but still a loop plus an isolated node.',
      'Disconnected forest with no loops — false.',
      'More than n − 1 edges — false immediately.',
    ],
  },

  'word-ladder': {
    description:
      'A transformation sequence from `beginWord` to `endWord` using a word list `wordList` is a sequence of words `beginWord -> s1 -> s2 -> ... -> sk` such that each adjacent pair differs by exactly one letter, every `si` is in `wordList`, and `sk == endWord`. `beginWord` itself does not need to be in `wordList`.\n\n' +
      'Return the number of words in the SHORTEST such sequence (counting `beginWord` and `endWord`), or `0` if no sequence exists.',
    input: '`beginWord`, `endWord`: lowercase strings of equal length. `wordList`: array of distinct lowercase strings of that same length.',
    output: 'An integer: the length (number of words) of the shortest transformation sequence, or 0 if `endWord` cannot be reached.',
    constraints: [
      { text: '1 ≤ beginWord.length ≤ 10', key: true, note: 'Short words: a word has only 26·L possible one-letter changes, far fewer than comparing it against all 5000 words.' },
      { text: 'endWord.length == beginWord.length' },
      { text: '1 ≤ wordList.length ≤ 5000', key: true, note: 'Comparing every pair of words is ~2.5·10⁷·L — avoid building all pairs naïvely; you only need the FEWEST steps.' },
      { text: 'All words consist of lowercase English letters; beginWord ≠ endWord; all words in wordList are unique' },
    ],
    examples: [
      {
        input: 'beginWord = "hit", endWord = "cog", wordList = ["hot","dot","dog","lot","log","cog"]',
        output: '5',
        explanation: 'hit → hot → dot → dog → cog uses 5 words, and no shorter chain exists.',
        args: { beginWord: 'hit', endWord: 'cog', wordList: ['hot', 'dot', 'dog', 'lot', 'log', 'cog'] },
      },
      {
        input: 'beginWord = "hit", endWord = "cog", wordList = ["hot","dot","dog","lot","log"]',
        output: '0',
        explanation: '"cog" is not in the word list, so it can never be reached.',
        args: { beginWord: 'hit', endWord: 'cog', wordList: ['hot', 'dot', 'dog', 'lot', 'log'] },
      },
      {
        input: 'beginWord = "cat", endWord = "cot", wordList = ["cot","cut"]',
        output: '2',
        explanation: 'cat → cot changes one letter directly, so the sequence has 2 words.',
        args: { beginWord: 'cat', endWord: 'cot', wordList: ['cot', 'cut'] },
      },
    ],
    edgeCases: [
      '`endWord` missing from `wordList` — answer 0.',
      'Words in the list exist but none bridges the gap — answer 0.',
      '`beginWord` already one letter away from `endWord` — answer 2.',
      '`beginWord` also appears in `wordList`.',
      'Several equally short paths — only the length matters.',
    ],
  },
};
