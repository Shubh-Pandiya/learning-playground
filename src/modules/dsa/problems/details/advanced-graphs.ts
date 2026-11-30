import type { ProblemDetails } from '../../engine/types.ts';

export const details: Record<string, ProblemDetails> = {
  'reconstruct-itinerary': {
    description:
      'You are given a list of airline `tickets`, where `tickets[i] = [from, to]` is a one-way flight from airport `from` to airport `to`. A traveller owns all of these tickets and starts at `"JFK"`.\n\n' +
      'Reconstruct the trip: it must begin at `"JFK"` and use every ticket exactly once, each ticket taking the traveller from its `from` to its `to`. The same airport may be visited many times.\n\n' +
      'If several itineraries use all the tickets, return the one that is lexicographically smallest when the airport codes are read as a single string (e.g. `["JFK","LGA"]` comes before `["JFK","LGB"]`). At least one valid itinerary is guaranteed to exist.',
    input: '`tickets`: list of `[from, to]` pairs of 3-letter uppercase airport codes. Duplicate tickets may occur.',
    output: 'The itinerary as a list of airport codes, starting with `"JFK"` and of length `tickets.length + 1`. If several exist, the lexicographically smallest.',
    constraints: [
      { text: '1 ≤ tickets.length ≤ 300', key: true, note: 'Trying every ordering of the tickets is factorial — far too slow. Aim for roughly O(E log E).' },
      { text: '`from` and `to` are 3 uppercase English letters, and `from ≠ to`.' },
      { text: 'Every ticket must be used exactly once.', key: true, note: 'You must walk every edge exactly once, not just visit every airport — a short-sighted choice can strand unused tickets.' },
      { text: 'Among valid itineraries, return the lexicographically smallest.', key: true, note: 'At each airport, prefer destinations in alphabetical order — but the smallest next hop can be a dead end.' },
      { text: 'At least one valid itinerary exists.' },
    ],
    examples: [
      {
        input: 'tickets = [["MUC","LHR"],["JFK","MUC"],["SFO","SJC"],["LHR","SFO"]]',
        output: '["JFK","MUC","LHR","SFO","SJC"]',
        explanation: 'From JFK the only ticket goes to MUC, then MUC → LHR, LHR → SFO, SFO → SJC. All four tickets are used once.',
        args: { tickets: [['MUC', 'LHR'], ['JFK', 'MUC'], ['SFO', 'SJC'], ['LHR', 'SFO']] },
      },
      {
        input: 'tickets = [["JFK","SFO"],["JFK","ATL"],["SFO","ATL"],["ATL","JFK"],["ATL","SFO"]]',
        output: '["JFK","ATL","JFK","SFO","ATL","SFO"]',
        explanation: '`["JFK","SFO","ATL","JFK","ATL","SFO"]` also uses every ticket, but going to ATL first (A < S) gives the lexicographically smaller itinerary.',
        args: { tickets: [['JFK', 'SFO'], ['JFK', 'ATL'], ['SFO', 'ATL'], ['ATL', 'JFK'], ['ATL', 'SFO']] },
      },
      {
        input: 'tickets = [["JFK","KUL"],["JFK","NRT"],["NRT","JFK"]]',
        output: '["JFK","NRT","JFK","KUL"]',
        explanation: 'KUL is alphabetically first, but flying JFK → KUL first leaves the NRT tickets unused with no way back. The only itinerary that uses all tickets goes to NRT first.',
        args: { tickets: [['JFK', 'KUL'], ['JFK', 'NRT'], ['NRT', 'JFK']] },
      },
    ],
    edgeCases: [
      'A single ticket from JFK.',
      'The alphabetically smallest next airport is a dead end (`JFK→KUL` vs `JFK→NRT→JFK`).',
      'Duplicate identical tickets (`["JFK","ATL"]` twice) — each must be used.',
      'Revisiting the same airport several times, including JFK.',
    ],
  },

  'min-cost-to-connect-all-points': {
    description:
      'You are given an array `points` where `points[i] = [xi, yi]` is a point on a 2-D integer grid. Connecting two points costs their Manhattan distance: `|xi − xj| + |yi − yj|`.\n\n' +
      'Return the minimum total cost needed to connect all points, where "connected" means there is exactly one simple path between every pair of points (you may only connect points directly to each other; no extra junction points).',
    input: '`points`: list of `[x, y]` integer coordinates, all distinct.',
    output: 'An integer: the minimum total cost to connect every point. `0` when there is only one point.',
    constraints: [
      { text: '1 ≤ points.length ≤ 1000', key: true, note: 'Every pair is a possible connection: ~5·10⁵ candidate links. O(n²) is fine; O(n³) or trying subsets of links is not.' },
      { text: '-10⁶ ≤ xi, yi ≤ 10⁶', note: 'One distance is at most 4·10⁶, but a sum of 999 of them can exceed 2³¹ in fixed-width integer types.' },
      { text: 'All pairs `(xi, yi)` are distinct.' },
      { text: 'Exactly one path between every pair of points.', key: true, note: 'n points need exactly n − 1 connections and no cycles — adding a link between already-connected points is wasted cost.' },
    ],
    examples: [
      {
        input: 'points = [[0,0],[2,2],[3,10],[5,2],[7,0]]',
        output: '20',
        explanation: 'Connect (0,0)–(2,2) cost 4, (2,2)–(5,2) cost 3, (5,2)–(7,0) cost 4, (2,2)–(3,10) cost 9. Total 4 + 3 + 4 + 9 = 20, and no cheaper set of 4 links connects all 5 points.',
        args: { points: [[0, 0], [2, 2], [3, 10], [5, 2], [7, 0]] },
      },
      {
        input: 'points = [[3,12],[-2,5],[-4,1]]',
        output: '18',
        explanation: '(3,12)–(-2,5) costs 5 + 7 = 12 and (-2,5)–(-4,1) costs 2 + 4 = 6, total 18. Linking (3,12) directly to (-4,1) would cost 18 by itself.',
        args: { points: [[3, 12], [-2, 5], [-4, 1]] },
      },
      {
        input: 'points = [[0,0],[1,1],[1,0],[-1,1]]',
        output: '4',
        explanation: '(0,0)–(1,0) cost 1, (1,0)–(1,1) cost 1, and (-1,1) is 2 away from both (0,0) and (1,1): 1 + 1 + 2 = 4.',
        args: { points: [[0, 0], [1, 1], [1, 0], [-1, 1]] },
      },
    ],
    edgeCases: [
      'A single point → `0`.',
      'Two points → their Manhattan distance.',
      'All points on one line — the answer is the span between the extremes.',
      'Negative coordinates.',
      'Several links with equal cost — any choice gives the same total.',
    ],
  },

  'network-delay-time': {
    description:
      'A network has `n` nodes labelled `1` to `n`. You are given `times`, a list of directed edges `times[i] = [ui, vi, wi]`: a signal sent from `ui` reaches `vi` after `wi` time units.\n\n' +
      'A signal is sent from node `k` at time 0 and spreads along every edge. Return the minimum time it takes until all `n` nodes have received the signal. If some node can never receive it, return `-1`.',
    input: '`times`: list of directed weighted edges `[u, v, w]`. `n`: number of nodes (labelled 1..n). `k`: the source node.',
    output: 'An integer: the time when the last node receives the signal (the largest of the shortest arrival times), or `-1` if any node is unreachable.',
    constraints: [
      { text: '1 ≤ k ≤ n ≤ 100' },
      { text: '1 ≤ times.length ≤ 6000', key: true, note: 'Up to 6000 edges on 100 nodes — roughly O(E log V) is comfortable; enumerating all paths is exponential.' },
      { text: '0 ≤ wi ≤ 100', key: true, note: 'Weights vary, so the fewest hops is not necessarily the fastest — but they are never negative, so extending a path never makes it quicker.' },
      { text: 'Edges are directed; `ui ≠ vi`; all `(ui, vi)` pairs are unique.' },
    ],
    examples: [
      {
        input: 'times = [[2,1,1],[2,3,1],[3,4,1]], n = 4, k = 2',
        output: '2',
        explanation: 'From node 2: node 1 and node 3 receive the signal at time 1, node 4 at time 1 + 1 = 2. The last arrival is at time 2.',
        args: { times: [[2, 1, 1], [2, 3, 1], [3, 4, 1]], n: 4, k: 2 },
      },
      {
        input: 'times = [[1,2,1]], n = 2, k = 1',
        output: '1',
        explanation: 'Node 2 receives the signal at time 1.',
        args: { times: [[1, 2, 1]], n: 2, k: 1 },
      },
      {
        input: 'times = [[1,2,1]], n = 2, k = 2',
        output: '-1',
        explanation: 'The only edge points from 1 to 2, so a signal starting at node 2 can never reach node 1.',
        args: { times: [[1, 2, 1]], n: 2, k: 2 },
      },
    ],
    edgeCases: [
      'n = 1 → `0` (the source already has the signal).',
      'An unreachable node → `-1`.',
      'A direct edge that is slower than a multi-hop route (`1→3` costs 5 but `1→2→3` costs 2).',
      'Zero-weight edges.',
      'Cycles in the graph.',
    ],
  },

  'swim-in-rising-water': {
    description:
      'You are given an `n × n` grid where `grid[i][j]` is the elevation of cell `(i, j)`. It starts raining, and at time `t` the water depth everywhere is `t`.\n\n' +
      'You can move from a cell to a 4-directionally adjacent cell only if both cells have elevation at most `t`. Moving takes no time, and you may move any distance instantly as long as you stay within the grid.\n\n' +
      'Starting at the top-left cell `(0, 0)`, return the least time `t` at which you can reach the bottom-right cell `(n − 1, n − 1)`.',
    input: '`grid`: `n × n` matrix of distinct integer elevations.',
    output: 'An integer: the minimum time `t` such that a path from `(0, 0)` to `(n − 1, n − 1)` exists using only cells with elevation ≤ `t`.',
    constraints: [
      { text: 'n == grid.length == grid[i].length, 1 ≤ n ≤ 50', key: true, note: 'At most 2500 cells — about O(n² log n) work is comfortable; trying every path is not.' },
      { text: '0 ≤ grid[i][j] < n²', key: true, note: 'The answer is always one of the cell values, so it lies in a small known range [0, n² − 1].' },
      { text: 'Each value `grid[i][j]` is unique.' },
      { text: 'The cost of a path is its HIGHEST cell, not the sum of cells.', key: true, note: 'Minimize the maximum along the path — adding cells that are lower than the current maximum costs nothing.' },
    ],
    examples: [
      {
        input: 'grid = [[0,2],[1,3]]',
        output: '3',
        explanation: 'At time 0 you are at (0,0) but both neighbours (2 and 1) are higher. At time 3 every cell is under water and the target (elevation 3) can be entered. You can never finish earlier than the target\'s own elevation.',
        args: { grid: [[0, 2], [1, 3]] },
      },
      {
        input: 'grid = [[0,1,2,3,4],[24,23,22,21,5],[12,13,14,15,16],[11,17,18,19,20],[10,9,8,7,6]]',
        output: '16',
        explanation: 'Leaving the top row 0→1→2→3→4→5 requires entering 16 (every other neighbour is 21 or more). Then 16→15→14→13→12→11→10→9→8→7→6 reaches the target without exceeding 16.',
        args: { grid: [[0, 1, 2, 3, 4], [24, 23, 22, 21, 5], [12, 13, 14, 15, 16], [11, 17, 18, 19, 20], [10, 9, 8, 7, 6]] },
      },
      {
        input: 'grid = [[0,6,5],[1,8,4],[2,3,7]]',
        output: '7',
        explanation: 'Going down 0→1→2→3 then right to 7 never exceeds 7. The route across the top would need 6 then 8. The target itself is 7, so 7 is optimal.',
        args: { grid: [[0, 6, 5], [1, 8, 4], [2, 3, 7]] },
      },
    ],
    edgeCases: [
      'n = 1 → `grid[0][0]`.',
      'The start cell is not 0 — the answer is at least `grid[0][0]`.',
      'The target cell is the highest on any path — the answer is its elevation.',
      'The cheapest route takes a long detour rather than a short climb.',
    ],
  },

  'alien-dictionary': {
    description:
      'An alien language uses the lowercase English letters, but in an unknown order. You receive a list `words` from that language\'s dictionary, and the list is claimed to be sorted lexicographically according to the alien alphabet.\n\n' +
      'Derive an ordering of all the letters that appear in `words` that is consistent with that sorted list, and return it as a string. Words are compared the usual way: the first differing letter decides; if one word is a prefix of the other, the shorter word comes first.\n\n' +
      'If the list cannot be sorted under any letter order (it is contradictory), return `""`. If several orders are consistent, any of them is accepted.',
    input: '`words`: list of lowercase strings, supposedly sorted in alien order.',
    output: 'A string containing every distinct letter of `words` exactly once, in a consistent order; any valid order is accepted. `""` if no valid order exists.',
    constraints: [
      { text: '1 ≤ words.length ≤ 100' },
      { text: '1 ≤ words[i].length ≤ 100' },
      { text: '`words[i]` consists only of lowercase English letters (at most 26 distinct letters).', key: true, note: 'Only 26 possible letters, so at most 26 × 25 "x before y" facts — small structure, cheap to process.' },
      { text: 'Only the FIRST differing letter of two words tells you anything.', key: true, note: 'Comparing neighbouring words yields "x comes before y" facts; letters after the first difference carry no information.' },
      { text: 'The input may be contradictory (e.g. `["z","x","z"]` or `["abc","ab"]`).', key: true, note: 'Facts like a < b < a cannot all hold — you must detect that and return "".' },
    ],
    examples: [
      {
        input: 'words = ["wrt","wrf","er","ett","rftt"]',
        output: '"wertf"',
        explanation: '"wrt" < "wrf" gives t before f; "wrf" < "er" gives w before e; "er" < "ett" gives r before t; "ett" < "rftt" gives e before r. Chaining: w → e → r → t → f.',
        args: { words: ['wrt', 'wrf', 'er', 'ett', 'rftt'] },
      },
      {
        input: 'words = ["z","x"]',
        output: '"zx"',
        explanation: '"z" is listed before "x", so z comes before x.',
        args: { words: ['z', 'x'] },
      },
      {
        input: 'words = ["z","x","z"]',
        output: '""',
        explanation: 'The pairs say z before x and x before z — a contradiction, so no order exists.',
        args: { words: ['z', 'x', 'z'] },
      },
    ],
    edgeCases: [
      'A longer word placed before its own prefix (`["abc","ab"]`) → `""`.',
      'Letters that appear but are never compared — they can go anywhere, but must still be in the output.',
      'A single word → any order of its distinct letters.',
      'Duplicate adjacent words give no information.',
      'A contradiction formed by three or more letters (a < b, b < c, c < a).',
    ],
  },

  'cheapest-flights-within-k-stops': {
    description:
      'There are `n` cities numbered `0` to `n − 1`, connected by one-way flights. `flights[i] = [from, to, price]` is a flight from `from` to `to` costing `price`.\n\n' +
      'Given a start city `src`, a destination `dst`, and an integer `k`, return the cheapest total price to travel from `src` to `dst` using at most `k` stops (a stop is an intermediate city, so at most `k + 1` flights). If no such route exists, return `-1`.',
    input: '`n`: number of cities. `flights`: list of directed `[from, to, price]` flights. `src`, `dst`: start and destination cities. `k`: maximum number of intermediate stops.',
    output: 'An integer: the minimum total price from `src` to `dst` with at most `k` stops, or `-1` if impossible.',
    constraints: [
      { text: '1 ≤ n ≤ 100' },
      { text: '0 ≤ flights.length ≤ n·(n − 1) / 2', note: 'Up to ~5000 flights.' },
      { text: '1 ≤ price ≤ 10⁴; no two flights share the same (from, to); from ≠ to.', note: 'Prices are positive.' },
      { text: '0 ≤ k < n; src ≠ dst', key: true, note: 'The route length is capped: the cheapest route overall may use too many stops, so "cheapest so far" for a city is not enough — it also matters how many flights it took. O(k·E) ≈ 5·10⁵ is fine.' },
    ],
    examples: [
      {
        input: 'n = 4, flights = [[0,1,100],[1,2,100],[2,0,100],[1,3,600],[2,3,200]], src = 0, dst = 3, k = 1',
        output: '700',
        explanation: '0 → 1 → 3 costs 100 + 600 = 700 with one stop. 0 → 1 → 2 → 3 is cheaper (400) but uses two stops, which exceeds k = 1.',
        args: { n: 4, flights: [[0, 1, 100], [1, 2, 100], [2, 0, 100], [1, 3, 600], [2, 3, 200]], src: 0, dst: 3, k: 1 },
      },
      {
        input: 'n = 3, flights = [[0,1,100],[1,2,100],[0,2,500]], src = 0, dst = 2, k = 1',
        output: '200',
        explanation: '0 → 1 → 2 costs 200 with one stop, cheaper than the direct flight for 500.',
        args: { n: 3, flights: [[0, 1, 100], [1, 2, 100], [0, 2, 500]], src: 0, dst: 2, k: 1 },
      },
      {
        input: 'n = 3, flights = [[0,1,100],[1,2,100],[0,2,500]], src = 0, dst = 2, k = 0',
        output: '500',
        explanation: 'With zero stops allowed only the direct flight is usable, so the answer is 500.',
        args: { n: 3, flights: [[0, 1, 100], [1, 2, 100], [0, 2, 500]], src: 0, dst: 2, k: 0 },
      },
    ],
    edgeCases: [
      'No route at all from `src` to `dst` → `-1`.',
      'k = 0 → only a direct flight counts.',
      'The cheapest route uses more than k stops and must be rejected.',
      'Cycles in the flight graph (`0 → 1 → 2 → 0`).',
      'A route exists but only with more than k stops → `-1`.',
    ],
  },
};
