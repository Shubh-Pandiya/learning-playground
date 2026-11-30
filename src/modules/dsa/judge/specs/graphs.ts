// Judge specs for Graphs. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';
import { anyOrder } from '../check.ts';

/** Random connected undirected simple graph on 1..n as an adjacency list. */
function connectedGraph(r: Rng, n: number, extra: number): number[][] {
  const adj: Set<number>[] = Array.from({ length: n }, () => new Set());
  const add = (a: number, b: number) => {
    if (a === b) return;
    adj[a].add(b + 1);
    adj[b].add(a + 1);
  };
  const order = r.shuffle(Array.from({ length: n }, (_, i) => i));
  for (let i = 1; i < n; i++) add(order[i], order[r.int(0, i - 1)]);
  for (let k = 0; k < extra && n > 1; k++) add(r.int(0, n - 1), r.int(0, n - 1));
  return adj.map((s) => r.shuffle([...s]));
}

const cloneGraph: JudgeSpec = {
  id: 'clone-graph',
  sig: { kind: 'fn', fn: 'cloneGraph', params: [{ name: 'node', type: 'Graph' }], ret: 'Graph' },
  fromInput: (x) => [x.adj],
  ref: (adj: number[][]) => adj.map((a) => [...a]),
  validate: (adj: number[][]) => {
    const n = adj.length;
    if (n > 100) return '0 ≤ n ≤ 100';
    for (let i = 0; i < n; i++) {
      if (new Set(adj[i]).size !== adj[i].length) return 'no repeated edges';
      for (const j of adj[i]) {
        if (!Number.isInteger(j) || j < 1 || j > n || j === i + 1) return 'neighbours are 1..n, no self-loops';
        if (!adj[j - 1].includes(i + 1)) return 'edges are undirected';
      }
    }
    const seen = new Set([0]);
    const st = n ? [0] : [];
    while (st.length) for (const j of adj[st.pop()!]) if (!seen.has(j - 1)) seen.add(j - 1), st.push(j - 1);
    return n === 0 || seen.size === n ? null : 'graph is connected';
  },
  cases: [
    { args: [[]], note: 'empty graph (null node)' },
    { args: [[[]]], note: 'single node without neighbours' },
    { args: [[[2], [1]]], note: 'two nodes' },
    { args: [[[2, 3], [1, 3], [1, 2]]], note: 'triangle (cycle)' },
    { args: [[[2, 3, 4, 5], [1], [1], [1], [1]]], note: 'star' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 6) : r.int(1, 100);
    return [connectedGraph(r, n, r.int(0, n * 2))];
  },
  stress: [{ note: 'n = 100, dense', make: (r) => [connectedGraph(r, 100, 2000)] }],
  mutants: [
    { name: 'copies nodes but not their neighbour lists', kind: 'logic', fn: (adj: number[][]) => adj.map(() => []) },
    { name: 'visits only nodes adjacent to the start', kind: 'logic', fn: (adj: number[][]) => {
      if (!adj.length) return [];
      const keep = new Set([1, ...adj[0]]);
      const ids = [...keep].sort((a, b) => a - b);
      const ren = new Map(ids.map((v, i) => [v, i + 1]));
      return ids.map((v) => adj[v - 1].filter((j) => keep.has(j)).map((j) => ren.get(j)!));
    } },
    { name: 'neighbour order not preserved', kind: 'logic', fn: (adj: number[][]) => adj.map((a) => [...a].sort((x, y) => y - x)) },
    { name: 'returns an empty graph for a single node', kind: 'edge', fn: (adj: number[][]) => (adj.length === 1 ? [] : adj.map((a) => [...a])) },
  ],
  note: 'The copy must not share any node with the original; neighbour order must be kept.',
};


// ---------------------------------------------------------------------------- grid helpers

type Dirs = readonly (readonly [number, number])[];
const D4: Dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const D8: Dirs = [...D4, [1, 1], [1, -1], [-1, 1], [-1, -1]];
/** Only down / right: a typical incomplete flood fill. */
const DR: Dirs = [[1, 0], [0, 1]];

/**
 * Iterative flood fill on an m × n grid (cells numbered r·n + c) from the unseen `starts`, stepping to
 * (nr, nc) from (r, c) when `ok`. Marks `seen`, returns the number of cells reached. No recursion, so
 * max-size grids are safe.
 */
function flood(m: number, n: number, seen: Uint8Array, starts: number[], ok: (nr: number, nc: number, r: number, c: number) => boolean, dirs: Dirs = D4): number {
  const st: number[] = [];
  for (const s of starts) if (!seen[s]) (seen[s] = 1), st.push(s);
  let cnt = 0;
  while (st.length) {
    const x = st.pop()!;
    cnt++;
    const r = (x / n) | 0;
    const c = x - r * n;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
      const y = nr * n + nc;
      if (seen[y] || !ok(nr, nc, r, c)) continue;
      seen[y] = 1;
      st.push(y);
    }
  }
  return cnt;
}

function shapeErr(g: unknown, lo: number, hi: number): string | null {
  if (!Array.isArray(g) || g.length < lo || g.length > hi) return `${lo} ≤ m ≤ ${hi}`;
  const n = Array.isArray(g[0]) ? g[0].length : -1;
  if (n < lo || n > hi) return `${lo} ≤ n ≤ ${hi}`;
  if (g.some((row) => !Array.isArray(row) || row.length !== n)) return 'every row has the same length';
  return null;
}

const cg = (...rows: string[]) => rows.map((s) => s.split(''));
const ig = (...rows: string[]) => rows.map((s) => s.split('').map(Number));
const randGrid = <T,>(m: number, n: number, f: (r: number, c: number) => T): T[][] =>
  Array.from({ length: m }, (_, r) => Array.from({ length: n }, (_, c) => f(r, c)));
const borderCells = (m: number, n: number): number[] => {
  const out: number[] = [];
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) if (r === 0 || c === 0 || r === m - 1 || c === n - 1) out.push(r * n + c);
  return out;
};

// ---------------------------------------------------------------------------- Number of Islands

function countIslands(g: string[][], dirs: Dirs = D4, rows = g.length, cols = g[0].length): number {
  const m = g.length;
  const n = g[0].length;
  const seen = new Uint8Array(m * n);
  let k = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (g[r][c] === '1' && !seen[r * n + c]) {
        flood(m, n, seen, [r * n + c], (a, b) => g[a][b] === '1', dirs);
        k++;
      }
  return k;
}

const numberOfIslands: JudgeSpec = {
  id: 'number-of-islands',
  sig: { kind: 'fn', fn: 'numIslands', params: [{ name: 'grid', type: 'char[][]' }], ret: 'int' },
  fromInput: (x) => [x.grid],
  ref: (g: string[][]) => countIslands(g),
  validate: (g: string[][]) => shapeErr(g, 1, 300) ?? (g.some((row) => row.some((v) => v !== '0' && v !== '1')) ? 'grid[i][j] is "0" or "1"' : null),
  cases: [
    { args: [cg('1')], note: 'single land cell' },
    { args: [cg('0')], note: 'single water cell (no islands)' },
    { args: [cg('101', '010', '101')], note: 'cells touching only diagonally are separate islands' },
    { args: [cg('101', '111')], note: 'U shape: two arms joined lower down are one island' },
    { args: [cg('01', '11')], note: 'island continues to the left of a lower cell' },
    { args: [cg('0000', '0001')], note: 'island only in the last row and column' },
    { args: [cg('11111', '00001', '11111', '10000', '11111')], note: 'one snake-shaped island' },
    { args: [cg('10101')], note: 'single row' },
    { args: [cg('1', '0', '1', '1')], note: 'single column' },
    { args: [cg('111', '101', '111')], note: 'ring around a lake is one island' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 5) : r.int(1, 30);
    const n = i < 40 ? r.size(1, 5) : r.int(1, 30);
    const p = r.pick([0.2, 0.45, 0.6, 0.8]);
    return [randGrid(m, n, () => (r.bool(p) ? '1' : '0'))];
  },
  stress: [
    { note: '300 × 300, random 50% land (many islands)', make: (r) => [randGrid(300, 300, () => (r.bool(0.5) ? '1' : '0'))] },
    { note: '300 × 300, 65% land (one giant island)', make: (r) => [randGrid(300, 300, () => (r.bool(0.65) ? '1' : '0'))] },
  ],
  mutants: [
    { name: 'diagonal neighbours count as connected', kind: 'logic', fn: (g: string[][]) => countIslands(g, D8) },
    { name: 'flood fill only goes down and right', kind: 'logic', fn: (g: string[][]) => countIslands(g, DR) },
    {
      name: 'row scan: new island whenever there is no land above or to the left',
      kind: 'greedy',
      fn: (g: string[][]) => {
        let k = 0;
        for (let r = 0; r < g.length; r++)
          for (let c = 0; c < g[0].length; c++) if (g[r][c] === '1' && !(r > 0 && g[r - 1][c] === '1') && !(c > 0 && g[r][c - 1] === '1')) k++;
        return k;
      },
    },
    { name: 'outer loops stop before the last row and column', kind: 'off-by-one', fn: (g: string[][]) => countIslands(g, D4, g.length - 1, g[0].length - 1) },
  ],
};

// ---------------------------------------------------------------------------- Max Area of Island

function islandAreas(g: number[][], dirs: Dirs = D4, rows = g.length, cols = g[0].length): number[] {
  const m = g.length;
  const n = g[0].length;
  const seen = new Uint8Array(m * n);
  const out: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (g[r][c] === 1 && !seen[r * n + c]) out.push(flood(m, n, seen, [r * n + c], (a, b) => g[a][b] === 1, dirs));
  return out;
}
const maxOf = (xs: number[]) => xs.reduce((a, b) => Math.max(a, b), 0);

const maxAreaOfIsland: JudgeSpec = {
  id: 'max-area-of-island',
  sig: { kind: 'fn', fn: 'maxAreaOfIsland', params: [{ name: 'grid', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.grid],
  ref: (g: number[][]) => maxOf(islandAreas(g)),
  validate: (g: number[][]) => shapeErr(g, 1, 50) ?? (g.some((row) => row.some((v) => v !== 0 && v !== 1)) ? 'grid[i][j] is 0 or 1' : null),
  cases: [
    { args: [[[0]]], note: 'no land at all' },
    { args: [[[1]]], note: 'single land cell' },
    { args: [ig('111', '111', '111')], note: 'whole grid is one island' },
    { args: [ig('1101')], note: 'larger island comes first, smaller one last' },
    { args: [ig('101', '010', '101')], note: 'diagonal cells are not connected' },
    { args: [ig('01', '11')], note: 'island extends left from a lower cell' },
    { args: [ig('101', '101', '111')], note: 'U shape joined at the bottom' },
    { args: [ig('100', '000', '011')], note: 'largest island in the last row and column' },
    { args: [ig('11', '00', '11')], note: 'two islands of equal area' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const n = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const p = r.pick([0.2, 0.45, 0.6, 0.8]);
    return [randGrid(m, n, () => (r.bool(p) ? 1 : 0))];
  },
  stress: [
    // Shipped solutions recurse once per cell of an island: keep every island ≤ 1250 cells.
    { note: '50 × 50, two big islands split by a water column (≤ 1250 cells each)', make: () => [randGrid(50, 50, (_, c) => (c === 25 ? 0 : 1))] },
    { note: '50 × 50, random 50% land', make: (r) => [randGrid(50, 50, () => (r.bool(0.5) ? 1 : 0))] },
  ],
  mutants: [
    { name: 'diagonal neighbours count as connected', kind: 'logic', fn: (g: number[][]) => maxOf(islandAreas(g, D8)) },
    { name: 'returns the area of the last island found, not the largest', kind: 'logic', fn: (g: number[][]) => islandAreas(g).at(-1) ?? 0 },
    { name: 'flood fill only goes down and right', kind: 'logic', fn: (g: number[][]) => maxOf(islandAreas(g, DR)) },
    { name: 'outer loops stop before the last row and column', kind: 'off-by-one', fn: (g: number[][]) => maxOf(islandAreas(g, D4, g.length - 1, g[0].length - 1)) },
  ],
  note: 'Max-size tests keep each island ≤ 1250 cells so recursive solutions stay within the browser stack.',
};

// ---------------------------------------------------------------------------- Pacific Atlantic Water Flow

function pacificAtlanticBy(h: number[][], strict: boolean, mixed: boolean, union: boolean): number[][] {
  const m = h.length;
  const n = h[0].length;
  const top: number[] = [];
  const bottom: number[] = [];
  const left: number[] = [];
  const right: number[] = [];
  for (let c = 0; c < n; c++) top.push(c), bottom.push((m - 1) * n + c);
  for (let r = 0; r < m; r++) left.push(r * n), right.push(r * n + n - 1);
  const up = (nr: number, nc: number, r: number, c: number) => (strict ? h[nr][nc] > h[r][c] : h[nr][nc] >= h[r][c]);
  const pac = new Uint8Array(m * n);
  const atl = new Uint8Array(m * n);
  flood(m, n, pac, mixed ? [...top, ...right] : [...top, ...left], up);
  flood(m, n, atl, mixed ? [...bottom, ...left] : [...bottom, ...right], up);
  const out: number[][] = [];
  for (let r = 0; r < m; r++) for (let c = 0; c < n; c++) if (union ? pac[r * n + c] || atl[r * n + c] : pac[r * n + c] && atl[r * n + c]) out.push([r, c]);
  return out;
}

/** Heights decreasing towards the centre: the border ring drains everything, nothing drains out. */
const bowl = (m: number, n: number) => randGrid(m, n, (r, c) => 1000 * (100 - Math.min(r, c, m - 1 - r, n - 1 - c)));

const pacificAtlantic: JudgeSpec = {
  id: 'pacific-atlantic-water-flow',
  sig: { kind: 'fn', fn: 'pacificAtlantic', params: [{ name: 'heights', type: 'int[][]' }], ret: 'List<List<int>>' },
  fromInput: (x) => [x.heights],
  ref: (h: number[][]) => pacificAtlanticBy(h, false, false, false),
  validate: (h: number[][]) =>
    shapeErr(h, 1, 200) ?? (h.some((row) => row.some((v) => !Number.isInteger(v) || v < 0 || v > 1e5)) ? '0 ≤ heights[r][c] ≤ 10⁵' : null),
  check: anyOrder,
  cases: [
    { args: [[[5]]], note: 'single cell touches both oceans' },
    { args: [[[1, 2, 3]]], note: 'single row: every cell borders both oceans' },
    { args: [[[3], [1], [2]]], note: 'single column' },
    { args: [[[2, 2, 2], [2, 2, 2], [2, 2, 2]]], note: 'flat: water flows over equal heights' },
    { args: [[[3, 3, 3], [3, 1, 3], [3, 3, 3]]], note: 'a pit in the middle drains nowhere' },
    { args: [[[1, 2, 3], [8, 9, 4], [7, 6, 5]]], note: 'spiral: the oceans sit on opposite corners' },
    { args: [[[1, 1, 1, 1], [1, 5, 5, 1], [1, 5, 5, 1], [1, 1, 1, 1]]], note: 'plateau reaching both oceans over equal cells' },
    { args: [[[1, 2], [2, 1]]], note: 'corners only reach their own ocean' },
    { args: [[[5, 4, 3], [4, 3, 2], [3, 2, 1]]], note: 'slope towards the Atlantic corner' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const n = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const hi = r.pick([2, 4, 10, 1e5]);
    return [randGrid(m, n, () => r.int(0, hi))];
  },
  stress: [
    // Recursive DFS depth = longest non-decreasing path from an edge: short for random heights.
    { note: '200 × 200, random heights in [0, 10⁵]', make: (r) => [randGrid(200, 200, () => r.int(0, 1e5))] },
    { note: '200 × 200 bowl: only the border reaches the oceans', make: () => [bowl(200, 200)] },
  ],
  mutants: [
    { name: 'water flows only to strictly lower cells', kind: 'boundary', fn: (h: number[][]) => pacificAtlanticBy(h, true, false, false) },
    { name: 'oceans mixed up (Pacific = top + right edge)', kind: 'logic', fn: (h: number[][]) => pacificAtlanticBy(h, false, true, false) },
    { name: 'cells reaching either ocean (union, not intersection)', kind: 'logic', fn: (h: number[][]) => pacificAtlanticBy(h, false, false, true) },
    {
      name: 'follows only the steepest downhill neighbour from each cell',
      kind: 'greedy',
      fn: (h: number[][]) => {
        const m = h.length;
        const n = h[0].length;
        const out: number[][] = [];
        for (let r0 = 0; r0 < m; r0++)
          for (let c0 = 0; c0 < n; c0++) {
            let r = r0;
            let c = c0;
            let pac = false;
            let atl = false;
            const seen = new Set<number>();
            for (;;) {
              seen.add(r * n + c);
              if (r === 0 || c === 0) pac = true;
              if (r === m - 1 || c === n - 1) atl = true;
              let best = -1;
              for (const [dr, dc] of D4) {
                const nr = r + dr;
                const nc = c + dc;
                if (nr < 0 || nr >= m || nc < 0 || nc >= n || seen.has(nr * n + nc) || h[nr][nc] > h[r][c]) continue;
                if (best < 0 || h[nr][nc] < h[(best / n) | 0][best % n]) best = nr * n + nc;
              }
              if (best < 0) break;
              r = (best / n) | 0;
              c = best % n;
            }
            if (pac && atl) out.push([r0, c0]);
          }
        return out;
      },
    },
    {
      name: 'searches downhill separately from every cell — O((m·n)²)',
      kind: 'slow',
      fn: (h: number[][]) => {
        const m = h.length;
        const n = h[0].length;
        const stamp = new Int32Array(m * n).fill(-1);
        const out: number[][] = [];
        for (let s = 0; s < m * n; s++) {
          let pac = false;
          let atl = false;
          const st = [s];
          stamp[s] = s;
          while (st.length && !(pac && atl)) {
            const x = st.pop()!;
            const r = (x / n) | 0;
            const c = x % n;
            if (r === 0 || c === 0) pac = true;
            if (r === m - 1 || c === n - 1) atl = true;
            for (const [dr, dc] of D4) {
              const nr = r + dr;
              const nc = c + dc;
              const y = nr * n + nc;
              if (nr < 0 || nr >= m || nc < 0 || nc >= n || stamp[y] === s || h[nr][nc] > h[r][c]) continue;
              stamp[y] = s;
              st.push(y);
            }
          }
          if (pac && atl) out.push([(s / n) | 0, s % n]);
        }
        return out;
      },
    },
  ],
  note: 'Any order of the cells is accepted. Max-size tests keep uphill searches shallow so recursive solutions fit the browser stack.',
};

// ---------------------------------------------------------------------------- Surrounded Regions

function surround(b: string[][], seeds: number[], dirs: Dirs = D4): string[][] {
  const m = b.length;
  const n = b[0].length;
  const seen = new Uint8Array(m * n);
  flood(m, n, seen, seeds.filter((x) => b[(x / n) | 0][x % n] === 'O'), (r, c) => b[r][c] === 'O', dirs);
  return b.map((row, r) => row.map((v, c) => (v === 'O' && !seen[r * n + c] ? 'X' : v)));
}

/** Largest group of 'O' connected to the border (= recursion depth of a border DFS). */
function borderGroup(b: string[][]): number {
  const m = b.length;
  const n = b[0].length;
  const seen = new Uint8Array(m * n);
  let best = 0;
  for (const s of borderCells(m, n)) if (b[(s / n) | 0][s % n] === 'O' && !seen[s]) best = Math.max(best, flood(m, n, seen, [s], (r, c) => b[r][c] === 'O'));
  return best;
}

const surroundedRegions: JudgeSpec = {
  id: 'surrounded-regions',
  sig: { kind: 'fn', fn: 'solve', params: [{ name: 'board', type: 'char[][]' }], ret: 'void', inplace: 0 },
  fromInput: (x) => [x.board],
  ref: (b: string[][]) => surround(b, borderCells(b.length, b[0].length)),
  validate: (b: string[][]) => shapeErr(b, 1, 200) ?? (b.some((row) => row.some((v) => v !== 'X' && v !== 'O')) ? 'board[i][j] is "X" or "O"' : null),
  cases: [
    { args: [[['O']]], note: 'single O on the border stays' },
    { args: [cg('XXX', 'XOX', 'XXX')], note: 'single enclosed O is captured' },
    { args: [cg('OXX', 'XOX', 'XXX')], note: 'touching a border O only diagonally does not save a region' },
    { args: [cg('XXX', 'XXX', 'XXO')], note: 'O in the bottom-right corner stays' },
    { args: [cg('XXXX', 'XOOX', 'XXOX', 'XXOX')], note: 'region escapes through the bottom edge' },
    { args: [cg('XXXX', 'XOOO', 'XOXX', 'XXXX')], note: 'region escapes through the right edge' },
    { args: [cg('XXXXX', 'XOXOX', 'XXOXX', 'XOXOX', 'XXXXX')], note: 'several separate enclosed cells' },
    { args: [cg('OOOO', 'OXXO', 'OXOO', 'OOOO')], note: 'inner O joined to the border ring stays' },
    { args: [cg('XOXX', 'XOXX', 'XXOX', 'XXXX')], note: 'one region escapes, its diagonal neighbour does not' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const n = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const p = r.pick([0.3, 0.5, 0.7]);
    return [randGrid(m, n, () => (r.bool(p) ? 'O' : 'X'))];
  },
  stress: [
    {
      note: '200 × 200 border ring of O, X ring, then a 196 × 196 block of O to capture',
      make: () => [randGrid(200, 200, (r, c) => (Math.min(r, c, 199 - r, 199 - c) === 1 ? 'X' : 'O'))],
    },
    {
      // Recursive border DFS depth ≤ size of a border-connected group: keep those < 1500 cells.
      note: '200 × 200, random 40% O',
      make: (r) => {
        for (;;) {
          const b = randGrid(200, 200, () => (r.bool(0.4) ? 'O' : 'X'));
          if (borderGroup(b) < 1500) return [b];
        }
      },
    },
  ],
  mutants: [
    {
      name: 'flips every O that is not on the border (ignores connectivity)',
      kind: 'logic',
      fn: (b: string[][]) => b.map((row, r) => row.map((v, c) => (v === 'O' && r > 0 && c > 0 && r < b.length - 1 && c < row.length - 1 ? 'X' : v))),
    },
    {
      name: 'seeds only from the top and left edges',
      kind: 'logic',
      fn: (b: string[][]) => {
        const n = b[0].length;
        return surround(b, borderCells(b.length, n).filter((x) => x < n || x % n === 0));
      },
    },
    { name: 'diagonal neighbours count as connected', kind: 'logic', fn: (b: string[][]) => surround(b, borderCells(b.length, b[0].length), D8) },
    {
      name: 'border loops stop one short (bottom-right corner never seeded)',
      kind: 'off-by-one',
      fn: (b: string[][]) => {
        const m = b.length;
        const n = b[0].length;
        return surround(b, borderCells(m, n).filter((x) => x !== m * n - 1));
      },
    },
    {
      name: 're-explores the region of every O cell from scratch',
      kind: 'slow',
      fn: (b: string[][]) => {
        const m = b.length;
        const n = b[0].length;
        const stamp = new Int32Array(m * n).fill(-1);
        return b.map((row, r0) =>
          row.map((v, c0) => {
            if (v !== 'O') return v;
            const s = r0 * n + c0;
            const st = [s];
            stamp[s] = s;
            while (st.length) {
              const x = st.pop()!;
              const r = (x / n) | 0;
              const c = x % n;
              if (r === 0 || c === 0 || r === m - 1 || c === n - 1) return 'O';
              for (const [dr, dc] of D4) {
                const y = (r + dr) * n + c + dc;
                if (stamp[y] !== s && b[r + dr][c + dc] === 'O') (stamp[y] = s), st.push(y);
              }
            }
            return 'X';
          }),
        );
      },
    },
  ],
  note: 'The board is modified in place; the judge compares the final board. Max-size tests keep border-connected regions < 1500 cells so recursive solutions fit the browser stack.',
};

// ---------------------------------------------------------------------------- Rotting Oranges

/** Multi-source BFS minute at which every cell is reached (-1 = never). */
function rotTimes(g: number[][], sources: number[], dirs: Dirs = D4): Int32Array {
  const m = g.length;
  const n = g[0].length;
  const d = new Int32Array(m * n).fill(-1);
  let q = sources.slice();
  for (const s of q) d[s] = 0;
  for (let t = 1; q.length; t++) {
    const nq: number[] = [];
    for (const x of q) {
      const r = (x / n) | 0;
      const c = x % n;
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= m || nc < 0 || nc >= n || g[nr][nc] !== 1 || d[nr * n + nc] >= 0) continue;
        d[nr * n + nc] = t;
        nq.push(nr * n + nc);
      }
    }
    q = nq;
  }
  return d;
}
const rotten = (g: number[][]) => g.flatMap((row, r) => row.flatMap((v, c) => (v === 2 ? [r * row.length + c] : [])));
const fresh = (g: number[][]) => g.flatMap((row, r) => row.flatMap((v, c) => (v === 1 ? [r * row.length + c] : [])));

function rotAnswer(g: number[][], dirs: Dirs = D4): number {
  const d = rotTimes(g, rotten(g), dirs);
  let t = 0;
  for (const f of fresh(g)) {
    if (d[f] < 0) return -1;
    t = Math.max(t, d[f]);
  }
  return t;
}

const rottingOranges: JudgeSpec = {
  id: 'rotting-oranges',
  sig: { kind: 'fn', fn: 'orangesRotting', params: [{ name: 'grid', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.grid],
  ref: (g: number[][]) => rotAnswer(g),
  validate: (g: number[][]) => shapeErr(g, 1, 10) ?? (g.some((row) => row.some((v) => v !== 0 && v !== 1 && v !== 2)) ? 'grid[i][j] is 0, 1 or 2' : null),
  cases: [
    { args: [[[0]]], note: 'no oranges at all' },
    { args: [[[1]]], note: 'a fresh orange and nothing to rot it' },
    { args: [[[2]]], note: 'only a rotten orange: 0 minutes' },
    { args: [[[2, 2], [0, 2]]], note: 'rotten oranges but nothing fresh' },
    { args: [[[1, 2]]], note: 'one minute' },
    { args: [[[2, 1, 1, 1, 2]]], note: 'two sources meet in the middle' },
    { args: [[[2, 1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0, 2]]], note: 'the nearest source decides each cell' },
    { args: [[[2, 0, 1]]], note: 'fresh orange walled off by an empty cell' },
    { args: [[[2, 0], [0, 1]]], note: 'only diagonally adjacent: never rots' },
    { args: [[[1, 1, 1], [1, 1, 1], [1, 1, 2]]], note: 'single source in a corner' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 4) : r.int(1, 10);
    const n = i < 40 ? r.size(1, 4) : r.int(1, 10);
    const w = r.pick([
      [1, 6, 1],
      [2, 5, 2],
      [3, 3, 1],
      [0, 8, 1],
    ]);
    const tot = w[0] + w[1] + w[2];
    return [randGrid(m, n, () => { const x = r.int(1, tot); return x <= w[0] ? 0 : x <= w[0] + w[1] ? 1 : 2; })];
  },
  stress: [
    { note: '10 × 10 snake corridor from one rotten orange', make: () => [randGrid(10, 10, (r, c) => (r === 0 && c === 0 ? 2 : r % 2 === 1 && c !== (r % 4 === 1 ? 9 : 0) ? 0 : 1))] },
    { note: '10 × 10 all fresh except two corners', make: () => [randGrid(10, 10, (r, c) => ((r === 0 && c === 0) || (r === 9 && c === 9) ? 2 : 1))] },
  ],
  mutants: [
    {
      name: 'counts one extra minute (keeps looping after the last orange rots)',
      kind: 'off-by-one',
      fn: (g: number[][]) => {
        const d = rotTimes(g, rotten(g));
        let t = 0;
        for (const f of fresh(g)) {
          if (d[f] < 0) return -1;
          t = Math.max(t, d[f]);
        }
        return rotten(g).length ? t + 1 : 0;
      },
    },
    {
      name: 'returns 0 when there is no rotten orange, even with fresh ones',
      kind: 'edge',
      fn: (g: number[][]) => (rotten(g).length ? rotAnswer(g) : 0),
    },
    {
      name: 'never returns -1 (ignores unreachable fresh oranges)',
      kind: 'edge',
      fn: (g: number[][]) => {
        const d = rotTimes(g, rotten(g));
        return fresh(g).reduce((t, f) => Math.max(t, d[f]), 0);
      },
    },
    {
      name: 'spreads from each rotten orange separately and takes the slowest',
      kind: 'logic',
      fn: (g: number[][]) => {
        if (rotAnswer(g) < 0) return -1;
        let t = 0;
        for (const s of rotten(g)) {
          const d = rotTimes(g, [s]);
          for (const f of fresh(g)) t = Math.max(t, d[f]);
        }
        return t;
      },
    },
    { name: 'rot spreads diagonally too', kind: 'logic', fn: (g: number[][]) => rotAnswer(g, D8) },
  ],
};

// ---------------------------------------------------------------------------- Walls and Gates

const INF = 2147483647;

function fillGates(g: number[][], gates: number[], passWalls = false, dirs: Dirs = D4, base = 0): number[][] {
  const m = g.length;
  const n = g[0].length;
  const d = new Int32Array(m * n).fill(-1);
  let q = gates.slice();
  for (const s of q) d[s] = 0;
  for (let t = 1; q.length; t++) {
    const nq: number[] = [];
    for (const x of q) {
      const r = (x / n) | 0;
      const c = x % n;
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nr >= m || nc < 0 || nc >= n || d[nr * n + nc] >= 0) continue;
        if (g[nr][nc] === -1 && !passWalls) continue;
        d[nr * n + nc] = t;
        nq.push(nr * n + nc);
      }
    }
    q = nq;
  }
  return g.map((row, r) => row.map((v, c) => (v === INF && d[r * n + c] >= 0 ? d[r * n + c] + base : v)));
}
const gatesOf = (g: number[][]) => g.flatMap((row, r) => row.flatMap((v, c) => (v === 0 ? [r * row.length + c] : [])));
const I = INF;

const wallsAndGates: JudgeSpec = {
  id: 'walls-and-gates',
  sig: { kind: 'fn', fn: 'wallsAndGates', params: [{ name: 'rooms', type: 'int[][]' }], ret: 'void', inplace: 0 },
  fromInput: (x) => [x.rooms],
  ref: (g: number[][]) => fillGates(g, gatesOf(g)),
  validate: (g: number[][]) => shapeErr(g, 1, 250) ?? (g.some((row) => row.some((v) => v !== -1 && v !== 0 && v !== INF)) ? 'rooms[i][j] is -1, 0 or 2³¹ − 1' : null),
  cases: [
    { args: [[[I]]], note: 'single room, no gate: stays 2³¹ − 1' },
    { args: [[[0]]], note: 'single gate' },
    { args: [[[I, I], [I, I]]], note: 'no gates at all' },
    { args: [[[0, -1, I]]], note: 'room behind a wall is unreachable' },
    { args: [[[0, I, I, I, 0]]], note: 'two gates: the nearer one wins' },
    { args: [[[I, I, I, I, I, I], [I, -1, -1, -1, -1, I], [0, I, I, I, I, 0]]], note: 'closest gate is the second one' },
    { args: [[[0, I], [-1, I], [I, I]]], note: 'detour around a wall' },
    { args: [[[I, 0], [0, I]]], note: 'diagonal gates do not shortcut' },
    { args: [[[-1, -1], [-1, 0]]], note: 'only walls and a gate' },
  ],
  gen: (r, i) => {
    const m = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const n = i < 40 ? r.size(1, 5) : r.int(1, 25);
    const wall = r.pick([0, 0.15, 0.3]);
    const gate = r.pick([0.05, 0.1, 0.25]);
    return [randGrid(m, n, () => { const x = r.next(); return x < wall ? -1 : x < wall + gate ? 0 : INF; })];
  },
  stress: [
    { note: '250 × 250, 3% gates, 20% walls', make: (r) => [randGrid(250, 250, () => { const x = r.next(); return x < 0.2 ? -1 : x < 0.23 ? 0 : INF; })] },
    { note: '250 × 250, single gate in a corner, no walls', make: () => [randGrid(250, 250, (r, c) => (r === 0 && c === 0 ? 0 : INF))] },
  ],
  mutants: [
    { name: 'searches only from the first gate', kind: 'logic', fn: (g: number[][]) => fillGates(g, gatesOf(g).slice(0, 1)) },
    { name: 'walks through walls (but leaves them as -1)', kind: 'logic', fn: (g: number[][]) => fillGates(g, gatesOf(g), true) },
    { name: 'diagonal steps allowed', kind: 'logic', fn: (g: number[][]) => fillGates(g, gatesOf(g), false, D8) },
    { name: 'distance counted from 1 at the gate', kind: 'off-by-one', fn: (g: number[][]) => fillGates(g, gatesOf(g), false, D4, 1) },
    {
      name: 'separate BFS from every gate — O(gates · m · n)',
      kind: 'slow',
      fn: (g: number[][]) => {
        let out = g.map((row) => row.slice());
        for (const s of gatesOf(g)) {
          const one = fillGates(g, [s]);
          out = out.map((row, r) => row.map((v, c) => Math.min(v, one[r][c])));
        }
        return out;
      },
    },
  ],
  note: 'The grid is filled in place; the judge compares the final grid.',
};

// ---------------------------------------------------------------------------- prerequisite graphs

const pairKey = (a: number, b: number) => a * 4096 + b;

/** Kahn's algorithm on "[a, b] = b before a": a topological order, or null when there is a cycle. */
function topo(n: number, pre: number[][]): number[] | null {
  const adj: number[][] = Array.from({ length: n }, () => []);
  const indeg = new Array(n).fill(0);
  for (const [a, b] of pre) adj[b].push(a), indeg[a]++;
  const q: number[] = [];
  for (let i = 0; i < n; i++) if (!indeg[i]) q.push(i);
  for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (--indeg[v] === 0) q.push(v);
  return q.length === n ? q : null;
}

/** Random prerequisite pairs: `e` DAG pairs (consistent with a hidden order) plus optional cycles. */
function randomPrereqs(r: Rng, n: number, e: number, cycles: number): number[][] {
  const perm = r.shuffle(Array.from({ length: n }, (_, i) => i));
  const seen = new Set<number>();
  const out: number[][] = [];
  const add = (a: number, b: number) => {
    if (a === b || seen.has(pairKey(a, b))) return;
    seen.add(pairKey(a, b));
    out.push([a, b]);
  };
  for (let t = 0; t < e * 4 && out.length < e && n > 1; t++) {
    let i = r.int(0, n - 1);
    let j = r.int(0, n - 1);
    if (i > j) [i, j] = [j, i];
    add(perm[j], perm[i]);
  }
  for (let k = 0; k < cycles && n > 1; k++) {
    const len = r.int(2, Math.min(n, 6));
    const cyc = r.shuffle(perm.slice()).slice(0, len);
    for (let t = 0; t < len; t++) add(cyc[(t + 1) % len], cyc[t]);
  }
  return r.shuffle(out);
}

/** Layered DAG: `layers` × `width` courses, each needs a few courses of the previous layers (shallow DFS). */
function layeredPrereqs(r: Rng, layers: number, width: number, perNode: number, cycle: boolean): [number, number[][]] {
  const n = layers * width;
  const id = r.shuffle(Array.from({ length: n }, (_, i) => i));
  const at = (l: number, k: number) => id[l * width + k];
  const seen = new Set<number>();
  const out: number[][] = [];
  const add = (a: number, b: number) => {
    if (a !== b && !seen.has(pairKey(a, b))) seen.add(pairKey(a, b)), out.push([a, b]);
  };
  for (let l = 1; l < layers; l++)
    for (let k = 0; k < width; k++) {
      add(at(l, k), at(l - 1, 0));
      for (let t = 0; t < perNode; t++) add(at(l, k), at(r.int(Math.max(0, l - 3), l - 1), r.int(0, width - 1)));
    }
  if (cycle) add(at(0, 0), at(layers - 1, 0));
  return [n, r.shuffle(out)];
}

function prereqErr(n: number, pre: number[][], maxE: number, selfOk: boolean): string | null {
  if (!Number.isInteger(n) || n < 1 || n > 2000) return '1 ≤ numCourses ≤ 2000';
  if (pre.length > maxE) return `prerequisites.length ≤ ${maxE}`;
  const seen = new Set<number>();
  for (const p of pre) {
    if (p.length !== 2 || p.some((v) => !Number.isInteger(v) || v < 0 || v >= n)) return '0 ≤ a, b < numCourses';
    if (!selfOk && p[0] === p[1]) return 'a ≠ b';
    if (seen.has(pairKey(p[0], p[1]))) return 'all pairs are unique';
    seen.add(pairKey(p[0], p[1]));
  }
  return null;
}

/** DFS cycle check that only remembers "visited", not "on the current path". */
function visitedOnlyHasCycle(n: number, pre: number[][]): boolean {
  const req: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of pre) req[a].push(b);
  const seen = new Uint8Array(n);
  const dfs = (c: number): boolean => {
    if (seen[c]) return true;
    seen[c] = 1;
    for (const p of req[c]) if (dfs(p)) return true;
    return false;
  };
  for (let c = 0; c < n; c++) if (!seen[c] && dfs(c)) return true;
  return false;
}

// ---------------------------------------------------------------------------- Course Schedule

const courseSchedule: JudgeSpec = {
  id: 'course-schedule',
  sig: { kind: 'fn', fn: 'canFinish', params: [{ name: 'numCourses', type: 'int' }, { name: 'prerequisites', type: 'int[][]' }], ret: 'bool' },
  fromInput: (x) => [x.numCourses, x.prerequisites],
  ref: (n: number, pre: number[][]) => topo(n, pre) !== null,
  validate: (n: number, pre: number[][]) => prereqErr(n, pre, 5000, true),
  cases: [
    { args: [1, []], note: 'single course, nothing required' },
    { args: [4, [[1, 0], [2, 0], [3, 1], [3, 2]]], note: 'diamond: a shared prerequisite is not a cycle' },
    { args: [3, [[1, 0], [2, 1], [0, 2]]], note: 'three-course cycle' },
    { args: [5, [[1, 0], [3, 2], [4, 3], [2, 4]]], note: 'cycle in a component that does not contain course 0' },
    { args: [2, [[1, 1]]], note: 'a course that requires itself' },
    { args: [4, [[1, 0], [2, 1], [3, 2]]], note: 'long chain' },
    { args: [3, [[0, 1], [0, 2], [1, 2]]], note: 'course 0 has prerequisites (it is not a starting course)' },
    { args: [6, [[1, 0], [2, 1], [0, 2], [4, 3], [5, 4]]], note: 'one part finishes, another cannot' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(2, 60);
    const e = r.int(0, Math.min(n * 2, (n * (n - 1)) / 2));
    return [n, randomPrereqs(r, n, e, r.bool(0.5) ? r.int(1, 2) : 0)];
  },
  stress: [
    { note: '2000 courses, 5000 pairs, acyclic', make: (r) => [2000, randomPrereqs(r, 2000, 5000, 0)] },
    {
      note: '2000 courses in one big cycle plus 3000 more pairs',
      make: (r) => {
        const perm = r.shuffle(Array.from({ length: 2000 }, (_, i) => i));
        const pre = perm.map((c, i) => [perm[(i + 1) % 2000], c]);
        const seen = new Set(pre.map(([a, b]) => pairKey(a, b)));
        while (pre.length < 5000) {
          const a = r.int(0, 1999);
          const b = r.int(0, 1999);
          if (a !== b && !seen.has(pairKey(a, b))) seen.add(pairKey(a, b)), pre.push([a, b]);
        }
        return [2000, r.shuffle(pre)];
      },
    },
  ],
  mutants: [
    { name: 'DFS remembers only "visited", so a shared prerequisite looks like a cycle', kind: 'logic', fn: (n: number, pre: number[][]) => !visitedOnlyHasCycle(n, pre) },
    {
      name: 'only detects two courses requiring each other',
      kind: 'logic',
      fn: (_n: number, pre: number[][]) => {
        const s = new Set(pre.map(([a, b]) => pairKey(a, b)));
        return !pre.some(([a, b]) => a === b || s.has(pairKey(b, a)));
      },
    },
    {
      name: 'DFS cycle check starts only from course 0',
      kind: 'logic',
      fn: (n: number, pre: number[][]) => {
        const req: number[][] = Array.from({ length: n }, () => []);
        for (const [a, b] of pre) req[a].push(b);
        const state = new Uint8Array(n);
        const dfs = (c: number): boolean => {
          if (state[c] === 1) return false;
          if (state[c] === 2) return true;
          state[c] = 1;
          for (const p of req[c]) if (!dfs(p)) return false;
          state[c] = 2;
          return true;
        };
        return dfs(0);
      },
    },
    {
      name: 'true as soon as some course has no prerequisites',
      kind: 'logic',
      fn: (n: number, pre: number[][]) => {
        const has = new Uint8Array(n);
        for (const [a] of pre) has[a] = 1;
        return has.some((v) => !v);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- Course Schedule II

const courseScheduleII: JudgeSpec = {
  id: 'course-schedule-ii',
  sig: { kind: 'fn', fn: 'findOrder', params: [{ name: 'numCourses', type: 'int' }, { name: 'prerequisites', type: 'int[][]' }], ret: 'int[]' },
  fromInput: (x) => [x.numCourses, x.prerequisites],
  ref: (n: number, pre: number[][]) => topo(n, pre) ?? [],
  validate: (n: number, pre: number[][]) => prereqErr(n, pre, n * (n - 1), false),
  check: (args, exp, act) => {
    const [n, pre] = args as [number, number[][]];
    if (!Array.isArray(act)) return 'expected a list';
    if ((exp as number[]).length === 0) return act.length === 0 ? null : 'no valid order exists, expected []';
    if (act.length !== n) return `a valid order exists and must list all ${n} courses`;
    const pos = new Array(n).fill(-1);
    for (let i = 0; i < n; i++) {
      const c = act[i];
      if (!Number.isInteger(c) || c < 0 || c >= n || pos[c] >= 0) return 'every course must appear exactly once';
      pos[c] = i;
    }
    for (const [a, b] of pre) if (pos[b] > pos[a]) return `course ${b} must come before course ${a}`;
    return null;
  },
  cases: [
    { args: [1, []], note: 'single course' },
    { args: [3, []], note: 'no prerequisites: any order' },
    { args: [4, [[1, 0], [2, 0], [3, 1], [3, 2]]], note: 'diamond: a shared prerequisite is not a cycle' },
    { args: [4, [[2, 1], [1, 0]]], note: 'chain plus a course with no links' },
    { args: [3, [[1, 0], [2, 1], [0, 2]]], note: 'three-course cycle' },
    { args: [5, [[1, 0], [3, 2], [4, 3], [2, 4]]], note: 'cycle away from course 0' },
    { args: [4, [[0, 1], [1, 2], [2, 3]]], note: 'reverse chain: course 3 must come first' },
    { args: [4, [[3, 0], [3, 1], [3, 2], [2, 1], [2, 0], [1, 0]]], note: 'course with many prerequisites depends on one with fewer' },
    { args: [4, [[1, 0], [0, 1], [3, 2]]], note: 'two-course cycle next to a valid part' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(2, 60);
    const e = r.int(0, Math.min(n * 3, n * (n - 1)));
    return [n, randomPrereqs(r, n, e, r.bool(0.35) ? r.int(1, 2) : 0)];
  },
  stress: [
    // Layered so a recursive DFS goes at most ~100 deep.
    { note: '2000 courses in 100 layers, ~38 000 pairs, acyclic', make: (r) => layeredPrereqs(r, 100, 20, 19, false) },
    { note: 'same shape with one pair closing a 100-course cycle', make: (r) => layeredPrereqs(r, 100, 20, 19, true) },
  ],
  mutants: [
    {
      name: 'DFS post-order along "unlocks" edges, not reversed',
      kind: 'logic',
      fn: (n: number, pre: number[][]) => {
        if (!topo(n, pre)) return [];
        const adj: number[][] = Array.from({ length: n }, () => []);
        for (const [a, b] of pre) adj[b].push(a);
        const seen = new Uint8Array(n);
        const out: number[] = [];
        const dfs = (c: number) => {
          seen[c] = 1;
          for (const v of adj[c]) if (!seen[v]) dfs(v);
          out.push(c);
        };
        for (let c = 0; c < n; c++) if (!seen[c]) dfs(c);
        return out;
      },
    },
    { name: 'DFS remembers only "visited", so a shared prerequisite looks like a cycle', kind: 'logic', fn: (n: number, pre: number[][]) => (visitedOnlyHasCycle(n, pre) ? [] : topo(n, pre)!) },
    {
      name: 'returns the partial order when there is a cycle',
      kind: 'edge',
      fn: (n: number, pre: number[][]) => {
        const adj: number[][] = Array.from({ length: n }, () => []);
        const indeg = new Array(n).fill(0);
        for (const [a, b] of pre) adj[b].push(a), indeg[a]++;
        const q: number[] = [];
        for (let i = 0; i < n; i++) if (!indeg[i]) q.push(i);
        for (let h = 0; h < q.length; h++) for (const v of adj[q[h]]) if (--indeg[v] === 0) q.push(v);
        return q;
      },
    },
    {
      name: 'only orders courses that appear in some pair',
      kind: 'edge',
      fn: (n: number, pre: number[][]) => {
        const t = topo(n, pre);
        if (!t) return [];
        const used = new Set(pre.flat());
        return t.filter((c) => used.has(c));
      },
    },
    {
      name: 'sorts courses by their number of prerequisites',
      kind: 'greedy',
      fn: (n: number, pre: number[][]) => {
        if (!topo(n, pre)) return [];
        const cnt = new Array(n).fill(0);
        for (const [a] of pre) cnt[a]++;
        return Array.from({ length: n }, (_, i) => i).sort((x, y) => cnt[x] - cnt[y] || x - y);
      },
    },
  ],
  note: 'Any valid order is accepted; [] exactly when no order exists. Max-size tests keep prerequisite chains ≤ 100 long so recursive solutions fit the browser stack.',
};

// ---------------------------------------------------------------------------- undirected edge lists

function uf(n: number) {
  const par = Array.from({ length: n }, (_, i) => i);
  const find = (x: number) => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  return {
    find,
    union: (a: number, b: number) => {
      const ra = find(a);
      const rb = find(b);
      if (ra === rb) return false;
      par[ra] = rb;
      return true;
    },
  };
}

/** Random tree on labels base..base+n-1 as an edge list (random shape: attach to a random earlier node). */
function randomTreeEdges(r: Rng, n: number, base: number, deep = false): number[][] {
  const perm = r.shuffle(Array.from({ length: n }, (_, i) => i + base));
  const out: number[][] = [];
  for (let i = 1; i < n; i++) out.push([perm[i], perm[deep ? r.int(Math.max(0, i - 3), i - 1) : r.int(0, i - 1)]]);
  return out;
}
const sortPair = (e: number[]) => (e[0] < e[1] ? [e[0], e[1]] : [e[1], e[0]]);
const undirectedKey = (a: number, b: number) => (a < b ? a * 4096 + b : b * 4096 + a);

/** Edges of the unique cycle of a connected graph with n nodes and n edges (prune leaves). */
function cycleEdges(edges: number[][]): Set<number> {
  const n = edges.length;
  const deg = new Array(n + 1).fill(0);
  const adj: number[][] = Array.from({ length: n + 1 }, () => []);
  for (const [a, b] of edges) deg[a]++, deg[b]++, adj[a].push(b), adj[b].push(a);
  const gone = new Uint8Array(n + 1);
  const q: number[] = [];
  for (let v = 1; v <= n; v++) if (deg[v] === 1) q.push(v);
  for (let h = 0; h < q.length; h++) {
    const v = q[h];
    gone[v] = 1;
    for (const w of adj[v]) if (!gone[w] && --deg[w] === 1) q.push(w);
  }
  const out = new Set<number>();
  edges.forEach(([a, b], i) => !gone[a] && !gone[b] && out.add(i));
  return out;
}

// ---------------------------------------------------------------------------- Redundant Connection

function redundantGen(r: Rng, n: number, deep = false): number[][] {
  const edges = randomTreeEdges(r, n, 1, deep).map(sortPair);
  const have = new Set(edges.map(([a, b]) => undirectedKey(a, b)));
  for (;;) {
    const a = r.int(1, n);
    const b = r.int(1, n);
    if (a !== b && !have.has(undirectedKey(a, b))) {
      edges.push(sortPair([a, b]));
      return r.shuffle(edges);
    }
  }
}

const redundantConnection: JudgeSpec = {
  id: 'redundant-connection',
  sig: { kind: 'fn', fn: 'findRedundantConnection', params: [{ name: 'edges', type: 'int[][]' }], ret: 'int[]' },
  fromInput: (x) => [x.edges],
  ref: (edges: number[][]) => {
    const u = uf(edges.length + 1);
    for (const [a, b] of edges) if (!u.union(a, b)) return [a, b];
    return [];
  },
  validate: (edges: number[][]) => {
    const n = edges.length;
    if (n < 3 || n > 1000) return '3 ≤ n ≤ 1000';
    const seen = new Set<number>();
    const u = uf(n + 1);
    let comps = n;
    for (const e of edges) {
      if (e.length !== 2 || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || e[0] < 1 || e[0] >= e[1] || e[1] > n) return '1 ≤ a < b ≤ n';
      if (seen.has(undirectedKey(e[0], e[1]))) return 'no repeated edges';
      seen.add(undirectedKey(e[0], e[1]));
      if (u.union(e[0], e[1])) comps--;
    }
    return comps === 1 ? null : 'the graph is connected';
  },
  cases: [
    { args: [[[1, 2], [1, 3], [2, 3]]], note: 'triangle: the last edge closes it' },
    { args: [[[2, 3], [1, 2], [1, 3]]], note: 'triangle given in another order' },
    { args: [[[1, 2], [2, 3], [3, 4], [1, 4], [1, 5]]], note: 'tree edges after the cycle' },
    { args: [[[1, 4], [3, 4], [1, 3], [1, 2], [4, 5]]], note: 'cycle closed early, before other edges' },
    { args: [[[1, 2], [2, 3], [3, 4], [4, 5], [1, 5]]], note: 'cycle through every node' },
    { args: [[[3, 4], [1, 2], [2, 4], [4, 5], [1, 5]]], note: 'cycle edge with the largest labels is not the answer' },
    { args: [[[1, 5], [3, 4], [2, 3], [2, 4], [4, 5]]], note: 'leaf edge comes last; answer is the cycle edge before it' },
  ],
  gen: (r, i) => [redundantGen(r, i < 40 ? r.int(3, 7) : r.int(3, 60), r.bool(0.3))],
  stress: [
    { note: 'n = 1000, random tree plus one edge', make: (r) => [redundantGen(r, 1000)] },
    { note: 'n = 1000, long path-like tree plus one edge (long cycle)', make: (r) => [redundantGen(r, 1000, true)] },
  ],
  mutants: [
    {
      name: 'returns the first cycle edge in the input, not the last',
      kind: 'logic',
      fn: (edges: number[][]) => {
        const cyc = cycleEdges(edges);
        return edges[Math.min(...cyc)];
      },
    },
    {
      name: 'union without find: compares direct parents only',
      kind: 'logic',
      fn: (edges: number[][]) => {
        const par = Array.from({ length: edges.length + 1 }, (_, i) => i);
        for (const [a, b] of edges) {
          if (par[a] === par[b]) return [a, b];
          const old = par[b];
          for (let v = 0; v < par.length; v++) if (par[v] === old && v === b) par[v] = par[a];
        }
        return [];
      },
    },
    {
      name: 'returns the cycle edge with the largest labels',
      kind: 'logic',
      fn: (edges: number[][]) => {
        let best: number[] = [];
        for (const i of cycleEdges(edges)) if (!best.length || edges[i][0] > best[0] || (edges[i][0] === best[0] && edges[i][1] > best[1])) best = edges[i];
        return best;
      },
    },
    {
      name: 'last edge whose endpoints both have degree ≥ 2',
      kind: 'greedy',
      fn: (edges: number[][]) => {
        const deg = new Array(edges.length + 1).fill(0);
        for (const [a, b] of edges) deg[a]++, deg[b]++;
        for (let i = edges.length - 1; i >= 0; i--) if (deg[edges[i][0]] >= 2 && deg[edges[i][1]] >= 2) return edges[i];
        return [];
      },
    },
  ],
};

// ---------------------------------------------------------------------------- Number of Connected Components

function componentsErr(n: number, edges: number[][], ordered: boolean): string | null {
  if (!Number.isInteger(n) || n < 1 || n > 2000) return '1 ≤ n ≤ 2000';
  if (edges.length > 5000) return 'edges.length ≤ 5000';
  const seen = new Set<number>();
  for (const e of edges) {
    if (e.length !== 2 || e.some((v) => !Number.isInteger(v) || v < 0 || v >= n)) return '0 ≤ a, b < n';
    if (e[0] === e[1]) return 'a ≠ b';
    if (ordered && e[0] > e[1]) return 'a ≤ b';
    if (seen.has(undirectedKey(e[0], e[1]))) return 'no repeated edges';
    seen.add(undirectedKey(e[0], e[1]));
  }
  return null;
}

/** Random forest/graph on 0..n-1: `trees` random trees plus `extra` random extra edges. */
function randomGraphEdges(r: Rng, n: number, parts: number, extra: number, deep = false): number[][] {
  const perm = r.shuffle(Array.from({ length: n }, (_, i) => i));
  const cuts = new Set(r.distinct(Math.min(parts, n) - 1, 1, Math.max(1, n - 1)).slice(0, Math.max(0, Math.min(parts, n) - 1)));
  const edges: number[][] = [];
  const have = new Set<number>();
  const add = (a: number, b: number) => {
    if (a === b || have.has(undirectedKey(a, b))) return;
    have.add(undirectedKey(a, b));
    edges.push([a, b]);
  };
  let start = 0;
  for (let i = 1; i <= n; i++) {
    if (i === n || cuts.has(i)) {
      for (let j = start + 1; j < i; j++) add(perm[j], perm[deep ? r.int(Math.max(start, j - 2), j - 1) : r.int(start, j - 1)]);
      start = i;
    }
  }
  for (let k = 0; k < extra * 3 && edges.length < 5000 && extra > 0; k++) {
    if (k >= extra && edges.length) break;
    const a = r.int(0, n - 1);
    const b = r.int(0, n - 1);
    add(a, b);
  }
  return r.shuffle(edges);
}

const connectedComponents: JudgeSpec = {
  id: 'number-of-connected-components-in-an-undirected-graph',
  sig: { kind: 'fn', fn: 'countComponents', params: [{ name: 'n', type: 'int' }, { name: 'edges', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.n, x.edges],
  ref: (n: number, edges: number[][]) => {
    const u = uf(n);
    let k = n;
    for (const [a, b] of edges) if (u.union(a, b)) k--;
    return k;
  },
  validate: (n: number, edges: number[][]) => componentsErr(n, edges, true),
  cases: [
    { args: [1, []], note: 'single node' },
    { args: [4, []], note: 'no edges: every node is its own component' },
    { args: [3, [[0, 1], [1, 2], [0, 2]]], note: 'triangle: a cycle edge merges nothing' },
    { args: [5, [[0, 2], [1, 2], [3, 4]]], note: 'node reached only through a later label' },
    { args: [6, [[0, 1], [2, 3], [4, 5], [1, 2], [3, 4]]], note: 'pairs joined into one chain at the end' },
    { args: [6, [[1, 2], [2, 3]]], note: 'isolated nodes 0, 4 and 5' },
    { args: [5, [[3, 4], [2, 3], [1, 2], [0, 1]]], note: 'chain given back to front' },
    { args: [4, [[0, 3], [1, 3], [2, 3]]], note: 'star centred on the last node' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(2, 80);
    const edges = randomGraphEdges(r, n, r.int(1, Math.max(1, Math.ceil(n / 2))), r.int(0, n), r.bool(0.3)).map(sortPair);
    return [n, edges];
  },
  stress: [
    { note: 'n = 2000, 5000 random edges', make: (r) => [2000, randomGraphEdges(r, 2000, 50, 4000).map(sortPair)] },
    { note: 'n = 2000, long chains in shuffled order', make: (r) => [2000, randomGraphEdges(r, 2000, 3, 0, true).map(sortPair)] },
  ],
  mutants: [
    { name: 'n − edges.length (ignores edges inside a component)', kind: 'logic', fn: (n: number, edges: number[][]) => n - edges.length },
    {
      name: 'union without find (parent of b := parent of a)',
      kind: 'logic',
      fn: (n: number, edges: number[][]) => {
        const par = Array.from({ length: n }, (_, i) => i);
        let k = n;
        for (const [a, b] of edges)
          if (par[a] !== par[b]) {
            par[b] = par[a];
            k--;
          }
        return k;
      },
    },
    {
      name: 'counts only nodes that appear in some edge',
      kind: 'edge',
      fn: (n: number, edges: number[][]) => {
        const u = uf(n);
        const used = new Set(edges.flat());
        let k = used.size;
        for (const [a, b] of edges) if (u.union(a, b)) k--;
        return k;
      },
    },
    {
      name: 'follows edges in one direction only (a → b)',
      kind: 'logic',
      fn: (n: number, edges: number[][]) => {
        const adj: number[][] = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) adj[a].push(b);
        const seen = new Uint8Array(n);
        let k = 0;
        for (let s = 0; s < n; s++) {
          if (seen[s]) continue;
          k++;
          const st = [s];
          seen[s] = 1;
          while (st.length) for (const v of adj[st.pop()!]) if (!seen[v]) (seen[v] = 1), st.push(v);
        }
        return k;
      },
    },
  ],
  note: 'Our tests also allow an empty edge list (as in the examples).',
};

// ---------------------------------------------------------------------------- Graph Valid Tree

const validTreeRef = (n: number, edges: number[][]) => {
  if (edges.length !== n - 1) return false;
  const u = uf(n);
  return edges.every(([a, b]) => u.union(a, b));
};
const flip = (r: Rng, edges: number[][]) => edges.map((e) => (r.bool() ? [e[1], e[0]] : [e[0], e[1]]));

const graphValidTree: JudgeSpec = {
  id: 'graph-valid-tree',
  sig: { kind: 'fn', fn: 'validTree', params: [{ name: 'n', type: 'int' }, { name: 'edges', type: 'int[][]' }], ret: 'bool' },
  fromInput: (x) => [x.n, x.edges],
  ref: validTreeRef,
  validate: (n: number, edges: number[][]) => componentsErr(n, edges, false),
  cases: [
    { args: [1, []], note: 'single node is a tree' },
    { args: [2, []], note: 'two nodes, no edge: disconnected' },
    { args: [4, [[0, 1], [1, 2], [2, 0]]], note: 'n − 1 edges but a cycle plus an isolated node' },
    { args: [4, [[0, 1], [2, 3]]], note: 'acyclic but disconnected' },
    { args: [3, [[0, 1], [1, 2], [2, 0]]], note: 'connected but with a cycle' },
    { args: [4, [[1, 0], [2, 0], [3, 0]]], note: 'star with edges pointing to the centre' },
    { args: [5, [[4, 3], [3, 2], [2, 1], [1, 0]]], note: 'path given from the far end' },
    { args: [5, [[0, 1], [0, 2], [0, 3], [1, 4]]], note: 'ordinary tree' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 7) : r.int(2, 80);
    const mode = r.int(0, 3);
    let edges: number[][];
    if (mode <= 1) edges = randomTreeEdges(r, n, 0);
    else if (mode === 2) {
      edges = randomTreeEdges(r, n, 0);
      if (edges.length) edges.splice(r.int(0, edges.length - 1), 1);
      if (n >= 3 && r.bool(0.6)) edges = randomGraphEdges(r, n, r.int(2, Math.min(n, 3)), 1);
    } else edges = randomGraphEdges(r, n, 1, r.int(1, 3));
    return [n, flip(r, edges)];
  },
  stress: [
    { note: 'n = 2000, random tree, random edge directions', make: (r) => [2000, flip(r, randomTreeEdges(r, 2000, 0))] },
    {
      note: 'n = 2000, 1999 edges with one cycle and one isolated node',
      make: (r) => {
        const edges = randomTreeEdges(r, 1999, 0, true);
        const have = new Set(edges.map(([a, b]) => undirectedKey(a, b)));
        for (;;) {
          const a = r.int(0, 1998);
          const b = r.int(0, 1998);
          if (a !== b && !have.has(undirectedKey(a, b))) return [2000, flip(r, r.shuffle([...edges, [a, b]]))];
        }
      },
    },
  ],
  mutants: [
    { name: 'only checks edges.length == n − 1', kind: 'logic', fn: (n: number, edges: number[][]) => edges.length === n - 1 },
    {
      name: 'only checks for cycles (a forest passes)',
      kind: 'logic',
      fn: (n: number, edges: number[][]) => {
        const u = uf(n);
        return edges.every(([a, b]) => u.union(a, b));
      },
    },
    {
      name: 'only checks that everything is reachable from node 0',
      kind: 'logic',
      fn: (n: number, edges: number[][]) => {
        const u = uf(n);
        for (const [a, b] of edges) u.union(a, b);
        return Array.from({ length: n }, (_, i) => u.find(i)).every((x) => x === u.find(0));
      },
    },
    {
      name: 'follows edges in one direction only (a → b)',
      kind: 'logic',
      fn: (n: number, edges: number[][]) => {
        if (edges.length !== n - 1) return false;
        const adj: number[][] = Array.from({ length: n }, () => []);
        for (const [a, b] of edges) adj[a].push(b);
        const seen = new Uint8Array(n);
        const st = [0];
        seen[0] = 1;
        let cnt = 1;
        while (st.length) for (const v of adj[st.pop()!]) if (!seen[v]) (seen[v] = 1), cnt++, st.push(v);
        return cnt === n;
      },
    },
    { name: 'an empty edge list is never a tree', kind: 'edge', fn: (n: number, edges: number[][]) => edges.length > 0 && validTreeRef(n, edges) },
  ],
};

// ---------------------------------------------------------------------------- Word Ladder

function ladder(begin: string, end: string, list: string[], o: { noEndCheck?: boolean; dfs?: boolean; alpha?: string } = {}): number {
  const dict = new Set(list);
  if (!dict.has(end)) {
    if (!o.noEndCheck) return 0;
    dict.add(end);
  }
  const alpha = o.alpha ?? 'abcdefghijklmnopqrstuvwxyz';
  const seen = new Set([begin]);
  const nexts = (w: string) => {
    const out: string[] = [];
    for (let j = 0; j < w.length; j++)
      for (const ch of alpha) {
        const x = w.slice(0, j) + ch + w.slice(j + 1);
        if (x !== w && dict.has(x) && !seen.has(x)) seen.add(x), out.push(x);
      }
    return out;
  };
  if (o.dfs) {
    const st: [string, number][] = [[begin, 1]];
    while (st.length) {
      const [w, d] = st.pop()!;
      if (w === end) return d;
      for (const x of nexts(w)) st.push([x, d + 1]);
    }
    return 0;
  }
  let q = [begin];
  for (let d = 1; q.length; d++) {
    const nq: string[] = [];
    for (const w of q) {
      if (w === end) return d;
      nq.push(...nexts(w));
    }
    q = nq;
  }
  return 0;
}

/** Word list with a planted ladder from `begin` to `end` plus random filler. */
function plantedLadder(r: Rng, L: number, alpha: string, size: number): [string, string, string[]] {
  const begin = r.str(L, alpha);
  const words = new Set<string>();
  let w = begin;
  for (let step = 0; step < 3 * L; step++) {
    const j = r.int(0, L - 1);
    const x = w.slice(0, j) + r.pick(alpha.split('')) + w.slice(j + 1);
    if (x !== w && x !== begin) words.add((w = x));
  }
  const end = w === begin ? begin.slice(0, -1) + (begin.at(-1) === alpha[0] ? alpha[1] : alpha[0]) : w;
  words.add(end);
  while (words.size < size) words.add(r.str(L, alpha));
  words.delete(begin);
  return [begin, end, r.shuffle([...words])];
}

const wordLadder: JudgeSpec = {
  id: 'word-ladder',
  sig: {
    kind: 'fn',
    fn: 'ladderLength',
    params: [{ name: 'beginWord', type: 'string' }, { name: 'endWord', type: 'string' }, { name: 'wordList', type: 'List<string>' }],
    ret: 'int',
  },
  fromInput: (x) => [x.beginWord, x.endWord, x.wordList],
  ref: (b: string, e: string, list: string[]) => ladder(b, e, list),
  validate: (b: string, e: string, list: string[]) => {
    const L = b.length;
    if (L < 1 || L > 10) return '1 ≤ beginWord.length ≤ 10';
    if (e.length !== L) return 'endWord.length == beginWord.length';
    if (list.length < 1 || list.length > 5000) return '1 ≤ wordList.length ≤ 5000';
    if (list.some((w) => w.length !== L)) return 'all words have the same length';
    if (![b, e, ...list].every((w) => /^[a-z]+$/.test(w))) return 'lowercase English letters';
    if (b === e) return 'beginWord ≠ endWord';
    if (new Set(list).size !== list.length) return 'words in wordList are unique';
    return null;
  },
  cases: [
    { args: ['hit', 'hot', ['hut', 'hat']], note: 'endWord one step away but not in the list' },
    { args: ['cat', 'cot', ['cot']], note: 'beginWord already one step from endWord' },
    { args: ['a', 'c', ['a', 'b', 'c']], note: 'single-letter words' },
    { args: ['abc', 'xyz', ['abd', 'abe', 'xyz']], note: 'endWord in the list but unreachable' },
    { args: ['hot', 'dog', ['hot', 'dot', 'dog']], note: 'beginWord also appears in the list' },
    { args: ['aaa', 'aaz', ['aaz', 'aab']], note: 'the needed change is to the letter z' },
    { args: ['zzz', 'zza', ['zzy', 'zza']], note: 'changing a z to another letter' },
    { args: ['ab', 'cd', ['ad', 'cb', 'cd', 'ab']], note: 'two shortest paths of equal length' },
    { args: ['aaaa', 'bbbb', ['baaa', 'bbaa', 'bbba', 'bbbb', 'abaa', 'aaab', 'aabb', 'abbb', 'acaa']], note: 'a long detour exists besides the shortest path' },
  ],
  gen: (r, i) => {
    const L = i < 40 ? r.int(1, 3) : r.int(2, 5);
    const alpha = r.pick(['abc', 'abcd', 'xyz', 'abyz', 'abcde']);
    const cap = Math.min(alpha.length ** L, i < 40 ? 8 : 60);
    for (;;) {
      const size = r.int(1, cap);
      if (r.bool(0.4)) {
        const [b, e, list] = plantedLadder(r, L, alpha, size);
        if (b !== e && list.length >= 1 && list.length <= 5000) return [b, e, list];
        continue;
      }
      const set = new Set<string>();
      while (set.size < size) set.add(r.str(L, alpha));
      const list = r.shuffle([...set]);
      const b = r.str(L, alpha);
      const e = r.bool(0.8) ? r.pick(list) : r.str(L, alpha);
      if (b !== e) return [b, e, list];
    }
  },
  stress: [
    {
      note: '5000 words of length 10 with a planted ladder',
      make: (r) => plantedLadder(r, 10, 'abcz', 5000),
    },
    {
      note: '3000 of the 3125 five-letter words over 5 letters (dense graph)',
      make: (r) => {
        const all: string[] = [];
        const A = 'abcyz';
        for (let x = 0; x < 3125; x++) {
          let s = '';
          for (let k = 0, v = x; k < 5; k++, v = Math.floor(v / 5)) s += A[v % 5];
          all.push(s);
        }
        const list = r.shuffle(all).slice(0, 3000);
        const b = list.pop()!;
        return [b, r.pick(list), list];
      },
    },
  ],
  mutants: [
    { name: 'does not check that endWord is in the list', kind: 'edge', fn: (b: string, e: string, list: string[]) => ladder(b, e, list, { noEndCheck: true }) },
    { name: 'counts transformations instead of words', kind: 'off-by-one', fn: (b: string, e: string, list: string[]) => Math.max(0, ladder(b, e, list) - 1) },
    { name: 'depth-first search returns the first path found', kind: 'greedy', fn: (b: string, e: string, list: string[]) => ladder(b, e, list, { dfs: true }) },
    { name: "tries letters 'a'..'y' only", kind: 'off-by-one', fn: (b: string, e: string, list: string[]) => ladder(b, e, list, { alpha: 'abcdefghijklmnopqrstuvwxy' }) },
    { name: 'returns 0 when beginWord is not in the list', kind: 'edge', fn: (b: string, e: string, list: string[]) => (list.includes(b) ? ladder(b, e, list) : 0) },
  ],
};

export const specs: JudgeSpec[] = [
  cloneGraph,
  numberOfIslands,
  maxAreaOfIsland,
  pacificAtlantic,
  surroundedRegions,
  rottingOranges,
  wallsAndGates,
  courseSchedule,
  courseScheduleII,
  redundantConnection,
  connectedComponents,
  graphValidTree,
  wordLadder,
];
