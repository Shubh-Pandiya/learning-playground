// Judge specs for Advanced Graphs. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';
import { ALPHA } from '../rng.ts';

/** Binary min-heap of tuples ordered by their first element (ties: second element). */
class Heap {
  private a: number[][] = [];
  get size() {
    return this.a.length;
  }
  private less(i: number, j: number) {
    const x = this.a[i];
    const y = this.a[j];
    return x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);
  }
  push(x: number[]) {
    const a = this.a;
    a.push(x);
    for (let i = a.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (!this.less(i, p)) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): number[] {
    const a = this.a;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(l, m)) m = l;
        if (r < a.length && this.less(r, m)) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return top;
  }
}

// ---------------------------------------------------------------------------- Reconstruct Itinerary

/** Hierholzer from JFK; `order` sorts each airport's destinations in the order they are tried. */
function itinerary(tickets: string[][], order: 'asc' | 'desc' | 'input' = 'asc', dedupe = false): string[] {
  const adj = new Map<string, string[]>();
  for (const [a, b] of tickets) {
    if (!adj.has(a)) adj.set(a, []);
    const l = adj.get(a)!;
    if (!dedupe || !l.includes(b)) l.push(b);
  }
  // stored so that pop() yields the next destination to try
  for (const l of adj.values()) {
    if (order === 'asc') l.sort((x, y) => (x < y ? 1 : x > y ? -1 : 0));
    else if (order === 'desc') l.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0));
    else l.reverse();
  }
  const st = ['JFK'];
  const out: string[] = [];
  while (st.length) {
    const l = adj.get(st[st.length - 1]);
    if (l && l.length) st.push(l.pop()!);
    else out.push(st.pop()!);
  }
  return out.reverse();
}

const CODES = ['JFK', 'ATL', 'SFO', 'LHR', 'MUC', 'KUL', 'NRT', 'AAA', 'ZZZ', 'JFA', 'JFL', 'BOS'];

/** Random walk from JFK over `k` airports: its tickets always admit an itinerary. */
function walkTickets(r: Rng, e: number, k: number): string[][] {
  const pool = ['JFK', ...r.shuffle(CODES.slice(1)).slice(0, k - 1)];
  const out: string[][] = [];
  let at = 'JFK';
  for (let i = 0; i < e; i++) {
    let to = r.pick(pool);
    while (to === at) to = r.pick(pool);
    out.push([at, to]);
    at = to;
  }
  return r.shuffle(out);
}

const reconstructItinerary: JudgeSpec = {
  id: 'reconstruct-itinerary',
  sig: { kind: 'fn', fn: 'findItinerary', params: [{ name: 'tickets', type: 'List<List<string>>' }], ret: 'List<string>' },
  fromInput: (x) => [x.tickets],
  ref: (t: string[][]) => itinerary(t),
  validate: (t: string[][]) => {
    if (t.length < 1 || t.length > 300) return '1 ≤ tickets.length ≤ 300';
    for (const p of t) {
      if (p.length !== 2 || !p.every((s) => /^[A-Z]{3}$/.test(s))) return 'airports are 3 uppercase letters';
      if (p[0] === p[1]) return 'from ≠ to';
    }
    const route = itinerary(t);
    const left = new Map<string, number>();
    for (const [a, b] of t) left.set(a + b, (left.get(a + b) ?? 0) + 1);
    for (let i = 0; i + 1 < route.length; i++) {
      const k = route[i] + route[i + 1];
      if (!left.get(k)) return 'at least one valid itinerary from JFK exists';
      left.set(k, left.get(k)! - 1);
    }
    return route.length === t.length + 1 ? null : 'at least one valid itinerary from JFK exists';
  },
  cases: [
    { args: [[['JFK', 'AAA']]], note: 'single ticket' },
    { args: [[['JFK', 'AAA'], ['JFK', 'BBB'], ['BBB', 'JFK']]], note: 'smallest next airport is a dead end' },
    { args: [[['JFK', 'ATL'], ['ATL', 'JFK'], ['JFK', 'ATL']]], note: 'duplicate tickets must both be used' },
    { args: [[['JFK', 'SFO'], ['JFK', 'ATL'], ['SFO', 'JFK'], ['ATL', 'AAA'], ['AAA', 'ATL'], ['ATL', 'BBB'], ['BBB', 'ATL']]], note: 'lexical order matters at a revisited airport' },
    { args: [[['ZZZ', 'JFK'], ['JFK', 'ZZZ'], ['JFK', 'AAA'], ['AAA', 'JFK']]], note: 'two loops through JFK: smaller one first' },
    { args: [[['JFK', 'KUL'], ['JFK', 'NRT'], ['NRT', 'JFK'], ['KUL', 'JFK'], ['JFK', 'AAA']]], note: 'dead end must be saved for last' },
    { args: [[['AAA', 'BBB'], ['JFK', 'AAA'], ['BBB', 'AAA'], ['AAA', 'CCC']]], note: 'airport visited twice with different next stops' },
  ],
  gen: (r, i) => [walkTickets(r, i < 40 ? r.int(1, 7) : r.int(5, 80), r.int(2, i < 40 ? 4 : 8))],
  stress: [
    { note: '300 tickets over 8 airports', make: (r) => [walkTickets(r, 300, 8)] },
    { note: '300 tickets over 3 airports (many duplicates)', make: (r) => [walkTickets(r, 300, 3)] },
  ],
  mutants: [
    {
      name: 'greedy: always fly to the smallest destination, no backtracking',
      kind: 'greedy',
      fn: (t: string[][]) => {
        const adj = new Map<string, string[]>();
        for (const [a, b] of t) (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
        for (const l of adj.values()) l.sort();
        const out = ['JFK'];
        for (let l = adj.get('JFK'); l && l.length; l = adj.get(out[out.length - 1])) out.push(l.shift()!);
        return out;
      },
    },
    { name: 'destinations tried in input order (not sorted)', kind: 'logic', fn: (t: string[][]) => itinerary(t, 'input') },
    { name: 'destinations sorted in reverse', kind: 'logic', fn: (t: string[][]) => itinerary(t, 'desc') },
    { name: 'duplicate tickets collapsed into one', kind: 'duplicate', fn: (t: string[][]) => itinerary(t, 'asc', true) },
  ],
};

// ---------------------------------------------------------------------------- Min Cost to Connect All Points

const md = (p: number[], q: number[]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);

function primCost(pts: number[][]): number {
  const n = pts.length;
  const dist = new Array(n).fill(Infinity);
  const done = new Uint8Array(n);
  dist[0] = 0;
  let res = 0;
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 0; v < n; v++) if (!done[v] && (u < 0 || dist[v] < dist[u])) u = v;
    done[u] = 1;
    res += dist[u];
    for (let v = 0; v < n; v++) if (!done[v]) dist[v] = Math.min(dist[v], md(pts[u], pts[v]));
  }
  return res;
}

function distinctPoints(r: Rng, n: number, R: number): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  while (out.length < n) {
    const p = [r.int(-R, R), r.int(-R, R)];
    if (!seen.has(p.join())) seen.add(p.join()), out.push(p);
  }
  return out;
}

const minCostConnectPoints: JudgeSpec = {
  id: 'min-cost-to-connect-all-points',
  sig: { kind: 'fn', fn: 'minCostConnectPoints', params: [{ name: 'points', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.points],
  ref: primCost,
  validate: (pts: number[][]) => {
    if (pts.length < 1 || pts.length > 1000) return '1 ≤ points.length ≤ 1000';
    if (pts.some((p) => p.length !== 2 || p.some((v) => !Number.isInteger(v) || v < -1e6 || v > 1e6))) return '-10⁶ ≤ xi, yi ≤ 10⁶';
    return new Set(pts.map((p) => p.join())).size === pts.length ? null : 'all points are distinct';
  },
  cases: [
    { args: [[[5, -7]]], note: 'single point: cost 0' },
    { args: [[[-1e6, -1e6], [1e6, 1e6]]], note: 'two opposite corners (distance 4·10⁶)' },
    { args: [[[0, 0], [5, 0], [1, 0], [3, 0]]], note: 'collinear points given out of order' },
    { args: [[[0, 0], [0, 4], [4, 0], [4, 4], [2, 2]]], note: 'square with a centre: ties everywhere' },
    { args: [[[0, 0], [10, 0], [11, 0], [21, 0], [5, 9]]], note: 'nearest-neighbour walk is not a spanning tree' },
    { args: [[[0, 0], [1, 0], [0, 1], [1, 1], [100, 100], [101, 100]]], note: 'two clusters far apart' },
    { args: [[[-3, -3], [-3, 3], [3, -3], [3, 3]]], note: 'negative coordinates' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(2, 80);
    const R = r.pick([3, 10, 1000, 1e6]);
    return [distinctPoints(r, Math.min(n, (2 * R + 1) ** 2), R)];
  },
  stress: [
    { note: '1000 random points in [-10⁶, 10⁶]²', make: (r) => [distinctPoints(r, 1000, 1e6)] },
    { note: '1000 points on a small lattice (many equal distances)', make: (r) => [distinctPoints(r, 1000, 20)] },
  ],
  mutants: [
    {
      name: 'nearest-neighbour walk (always jump to the closest unvisited point)',
      kind: 'greedy',
      fn: (pts: number[][]) => {
        const n = pts.length;
        const done = new Uint8Array(n);
        let at = 0;
        let res = 0;
        done[0] = 1;
        for (let k = 1; k < n; k++) {
          let best = -1;
          for (let v = 0; v < n; v++) if (!done[v] && (best < 0 || md(pts[at], pts[v]) < md(pts[at], pts[best]))) best = v;
          res += md(pts[at], pts[best]);
          done[(at = best)] = 1;
        }
        return res;
      },
    },
    {
      name: 'every point links to its nearest neighbour (sum of those links)',
      kind: 'greedy',
      fn: (pts: number[][]) => {
        if (pts.length < 2) return 0;
        const seen = new Set<string>();
        let res = 0;
        pts.forEach((p, i) => {
          let best = -1;
          pts.forEach((q, j) => {
            if (j !== i && (best < 0 || md(p, q) < md(p, pts[best]))) best = j;
          });
          const k = i < best ? `${i},${best}` : `${best},${i}`;
          if (!seen.has(k)) seen.add(k), (res += md(p, pts[best]));
        });
        return res;
      },
    },
    {
      name: 'takes the n − 1 shortest links without a cycle check',
      kind: 'logic',
      fn: (pts: number[][]) => {
        const d: number[] = [];
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) d.push(md(pts[i], pts[j]));
        d.sort((a, b) => a - b);
        return d.slice(0, pts.length - 1).reduce((a, b) => a + b, 0);
      },
    },
    {
      name: 'heap Prim adds the cost before skipping already-connected points',
      kind: 'logic',
      fn: (pts: number[][]) => {
        const n = pts.length;
        const done = new Uint8Array(n);
        const h = new Heap();
        h.push([0, 0]);
        let res = 0;
        let cnt = 0;
        while (cnt < n) {
          const [c, i] = h.pop();
          res += c;
          if (done[i]) continue;
          done[i] = 1;
          cnt++;
          for (let j = 0; j < n; j++) if (!done[j]) h.push([md(pts[i], pts[j]), j]);
        }
        return res;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- Network Delay Time

function dijkstraDelay(times: number[][], n: number, k: number): number[] {
  const adj: number[][][] = Array.from({ length: n + 1 }, () => []);
  for (const [u, v, w] of times) adj[u].push([v, w]);
  const dist = new Array(n + 1).fill(Infinity);
  const done = new Uint8Array(n + 1);
  dist[k] = 0;
  for (let it = 0; it < n; it++) {
    let u = -1;
    for (let v = 1; v <= n; v++) if (!done[v] && dist[v] < Infinity && (u < 0 || dist[v] < dist[u])) u = v;
    if (u < 0) break;
    done[u] = 1;
    for (const [v, w] of adj[u]) dist[v] = Math.min(dist[v], dist[u] + w);
  }
  return dist;
}
const lastArrival = (dist: number[]) => {
  let t = 0;
  for (let v = 1; v < dist.length; v++) {
    if (dist[v] === Infinity) return -1;
    t = Math.max(t, dist[v]);
  }
  return t;
};

function randomTimes(r: Rng, n: number, e: number, W: number): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  e = Math.min(e, n * (n - 1));
  while (out.length < e) {
    const u = r.int(1, n);
    const v = r.int(1, n);
    if (u !== v && !seen.has(u * 128 + v)) seen.add(u * 128 + v), out.push([u, v, r.int(0, W)]);
  }
  return out;
}

const networkDelayTime: JudgeSpec = {
  id: 'network-delay-time',
  sig: {
    kind: 'fn',
    fn: 'networkDelayTime',
    params: [{ name: 'times', type: 'int[][]' }, { name: 'n', type: 'int' }, { name: 'k', type: 'int' }],
    ret: 'int',
  },
  fromInput: (x) => [x.times, x.n, x.k],
  ref: (times: number[][], n: number, k: number) => lastArrival(dijkstraDelay(times, n, k)),
  validate: (times: number[][], n: number, k: number) => {
    if (!Number.isInteger(n) || n < 1 || n > 100 || !Number.isInteger(k) || k < 1 || k > n) return '1 ≤ k ≤ n ≤ 100';
    if (times.length < 1 || times.length > 6000) return '1 ≤ times.length ≤ 6000';
    const seen = new Set<number>();
    for (const t of times) {
      if (t.length !== 3 || t.some((v) => !Number.isInteger(v))) return 'times[i] = [u, v, w]';
      const [u, v, w] = t;
      if (u < 1 || u > n || v < 1 || v > n) return '1 ≤ u, v ≤ n';
      if (u === v) return 'u ≠ v';
      if (w < 0 || w > 100) return '0 ≤ w ≤ 100';
      if (seen.has(u * 128 + v)) return 'all (u, v) pairs are unique';
      seen.add(u * 128 + v);
    }
    return null;
  },
  cases: [
    { args: [[[1, 2, 5], [1, 3, 1], [3, 2, 1]], 3, 1], note: 'two hops beat the direct edge' },
    { args: [[[2, 1, 3]], 2, 1], note: 'edge points the wrong way: unreachable' },
    { args: [[[1, 2, 0], [2, 3, 0]], 3, 1], note: 'zero-weight edges' },
    { args: [[[1, 2, 1]], 3, 1], note: 'node 3 has no edges at all' },
    { args: [[[3, 4, 1], [2, 3, 1], [1, 2, 1]], 4, 1], note: 'edges listed back to front' },
    { args: [[[1, 2, 1], [2, 3, 1], [3, 4, 1], [1, 4, 10], [1, 5, 2], [5, 4, 2]], 5, 1], note: 'shortest route to the last node is not the fewest hops' },
    { args: [[[1, 2, 100], [1, 3, 1], [3, 4, 1], [4, 2, 1]], 4, 1], note: 'heavy direct edge seen first' },
    { args: [[[2, 1, 7]], 2, 2], note: 'source is the larger label' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(2, 6) : r.int(2, 40);
    const e = r.int(1, Math.min(n * (n - 1), i < 40 ? 12 : n * 4));
    return [randomTimes(r, n, e, r.pick([0, 3, 10, 100])), n, r.int(1, n)];
  },
  stress: [
    { note: 'n = 100, 6000 edges', make: (r) => [randomTimes(r, 100, 6000, 100), 100, r.int(1, 100)] },
    {
      note: 'n = 100: cheap long chain plus expensive shortcuts',
      make: (r) => {
        const out: number[][] = [];
        const seen = new Set<number>();
        for (let v = 1; v < 100; v++) out.push([v, v + 1, r.int(0, 1)]), seen.add(v * 128 + v + 1);
        while (out.length < 6000) {
          const u = r.int(1, 100);
          const v = r.int(1, 100);
          if (u !== v && !seen.has(u * 128 + v)) seen.add(u * 128 + v), out.push([u, v, r.int(60, 100)]);
        }
        return [r.shuffle(out), 100, 1];
      },
    },
  ],
  mutants: [
    {
      name: 'BFS by hop count (first discovery fixes the time)',
      kind: 'logic',
      fn: (times: number[][], n: number, k: number) => {
        const adj: number[][][] = Array.from({ length: n + 1 }, () => []);
        for (const [u, v, w] of times) adj[u].push([v, w]);
        const dist = new Array(n + 1).fill(Infinity);
        dist[k] = 0;
        const q = [k];
        for (let h = 0; h < q.length; h++) for (const [v, w] of adj[q[h]]) if (dist[v] === Infinity) (dist[v] = dist[q[h]] + w), q.push(v);
        return lastArrival(dist);
      },
    },
    {
      name: 'treats edges as undirected',
      kind: 'logic',
      fn: (times: number[][], n: number, k: number) => lastArrival(dijkstraDelay([...times, ...times.map(([u, v, w]) => [v, u, w])], n, k)),
    },
    {
      name: 'ignores unreachable nodes (never returns -1)',
      kind: 'edge',
      fn: (times: number[][], n: number, k: number) => dijkstraDelay(times, n, k).reduce((t, d, i) => (i && d < Infinity ? Math.max(t, d) : t), 0),
    },
    {
      name: 'relaxes every edge once, in input order',
      kind: 'logic',
      fn: (times: number[][], n: number, k: number) => {
        const dist = new Array(n + 1).fill(Infinity);
        dist[k] = 0;
        for (const [u, v, w] of times) dist[v] = Math.min(dist[v], dist[u] + w);
        return lastArrival(dist);
      },
    },
    {
      name: 'Dijkstra that finalizes a node when it is first pushed',
      kind: 'logic',
      fn: (times: number[][], n: number, k: number) => {
        const adj: number[][][] = Array.from({ length: n + 1 }, () => []);
        for (const [u, v, w] of times) adj[u].push([v, w]);
        const dist = new Array(n + 1).fill(Infinity);
        dist[k] = 0;
        const h = new Heap();
        h.push([0, k]);
        while (h.size) {
          const [d, u] = h.pop();
          for (const [v, w] of adj[u]) if (dist[v] === Infinity) (dist[v] = d + w), h.push([d + w, v]);
        }
        return lastArrival(dist);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- Swim in Rising Water

const SW_D: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Union cells in order of elevation until the corners connect. */
function swimRef(g: number[][]): number {
  const n = g.length;
  const pos = new Array(n * n);
  g.forEach((row, r) => row.forEach((v, c) => (pos[v] = r * n + c)));
  const par = Array.from({ length: n * n }, (_, i) => i);
  const find = (x: number): number => {
    while (par[x] !== x) x = par[x] = par[par[x]];
    return x;
  };
  for (let t = 0; t < n * n; t++) {
    const x = pos[t];
    const r = (x / n) | 0;
    const c = x % n;
    for (const [dr, dc] of SW_D) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < n && nc >= 0 && nc < n && g[nr][nc] < t) par[find(nr * n + nc)] = find(x);
    }
    if (find(0) === find(n * n - 1) && g[0][0] <= t && g[n - 1][n - 1] <= t) return t;
  }
  return n * n - 1;
}

/** Dijkstra on the grid with cost(path) = combine(cost, next cell); returns cost and parents. */
function gridDijkstra(g: number[][], start: number, combine: (acc: number, v: number) => number): { cost: number[]; par: Int32Array } {
  const n = g.length;
  const cost = new Array(n * n).fill(Infinity);
  const par = new Int32Array(n * n).fill(-1);
  cost[0] = start;
  const h = new Heap();
  h.push([start, 0]);
  while (h.size) {
    const [d, x] = h.pop();
    if (d > cost[x]) continue;
    const r = (x / n) | 0;
    const c = x % n;
    for (const [dr, dc] of SW_D) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const y = nr * n + nc;
      const nd = combine(d, g[nr][nc]);
      if (nd < cost[y]) (cost[y] = nd), (par[y] = x), h.push([nd, y]);
    }
  }
  return { cost, par };
}

const permGrid = (r: Rng, n: number) => {
  const v = r.shuffle(Array.from({ length: n * n }, (_, i) => i));
  return Array.from({ length: n }, (_, i) => v.slice(i * n, i * n + n));
};

/** Serpentine corridor: low values along a snake, walls of high values between its rows. */
function snakeGrid(r: Rng, n: number): number[][] {
  const path: number[] = [];
  for (let row = 0; row < n; row += 2) {
    const cols = Array.from({ length: n }, (_, c) => c);
    if ((row / 2) % 2) cols.reverse();
    for (const c of cols) path.push(row * n + c);
    if (row + 1 < n) path.push((row + 1) * n + ((row / 2) % 2 ? 0 : n - 1));
  }
  if (!path.includes(n * n - 1)) path.push(n * n - 1);
  const inPath = new Set(path);
  const rest = r.shuffle(Array.from({ length: n * n }, (_, i) => i).filter((x) => !inPath.has(x)));
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  const vals = r.shuffle(Array.from({ length: path.length }, (_, i) => i));
  path.forEach((x, i) => (g[(x / n) | 0][x % n] = vals[i]));
  rest.forEach((x, i) => (g[(x / n) | 0][x % n] = path.length + i));
  return g;
}

const swimInRisingWater: JudgeSpec = {
  id: 'swim-in-rising-water',
  sig: { kind: 'fn', fn: 'swimInWater', params: [{ name: 'grid', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.grid],
  ref: swimRef,
  validate: (g: number[][]) => {
    const n = g.length;
    if (n < 1 || n > 50) return '1 ≤ n ≤ 50';
    if (g.some((row) => row.length !== n)) return 'grid is n × n';
    const vals = g.flat();
    if (vals.some((v) => !Number.isInteger(v) || v < 0 || v >= n * n)) return '0 ≤ grid[i][j] < n²';
    return new Set(vals).size === vals.length ? null : 'each value is unique';
  },
  cases: [
    { args: [[[0]]], note: 'single cell' },
    { args: [[[3, 0], [1, 2]]], note: 'the start cell is the highest on every path' },
    { args: [[[0, 1], [2, 3]]], note: 'the end cell is the highest' },
    { args: [[[0, 8, 7], [1, 6, 2], [5, 3, 4]]], note: 'lowest neighbour first leads into a dead end' },
    { args: [[[0, 1, 2], [7, 8, 3], [6, 5, 4]]], note: 'only path goes around the high centre' },
    { args: [[[0, 5, 6], [1, 8, 7], [2, 3, 4]]], note: 'a low-sum path is not the lowest-maximum path' },
    { args: [[[0, 3, 8], [6, 1, 2], [7, 4, 5]]], note: 'cheapest route needs a step up and back left' },
    { args: [[[0, 1, 2, 3], [12, 13, 14, 4], [8, 7, 6, 5], [9, 15, 11, 10]]], note: 'winding route that moves up and left' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 4) : r.int(2, 20);
    return [r.bool(0.25) ? snakeGrid(r, n) : permGrid(r, n)];
  },
  stress: [
    { note: '50 × 50 random elevations', make: (r) => [permGrid(r, 50)] },
    { note: '50 × 50 serpentine corridor', make: (r) => [snakeGrid(r, 50)] },
  ],
  mutants: [
    { name: 'answer is just max(start, end)', kind: 'logic', fn: (g: number[][]) => Math.max(g[0][0], g[g.length - 1][g.length - 1]) },
    {
      name: 'only moves right or down',
      kind: 'logic',
      fn: (g: number[][]) => {
        const n = g.length;
        const dp = g.map((row) => row.map(() => Infinity));
        for (let r = 0; r < n; r++)
          for (let c = 0; c < n; c++) {
            const prev = r === 0 && c === 0 ? -1 : Math.min(r ? dp[r - 1][c] : Infinity, c ? dp[r][c - 1] : Infinity);
            dp[r][c] = Math.max(prev, g[r][c]);
          }
        return dp[n - 1][n - 1];
      },
    },
    {
      name: 'starts the clock at 0 instead of grid[0][0]',
      kind: 'edge',
      fn: (g: number[][]) => gridDijkstra(g, 0, Math.max).cost[g.length * g.length - 1],
    },
    {
      name: 'takes the path with the smallest SUM, then its highest cell',
      kind: 'logic',
      fn: (g: number[][]) => {
        const n = g.length;
        const { par } = gridDijkstra(g, g[0][0], (a, v) => a + v);
        let t = g[0][0];
        for (let x = n * n - 1; x > 0; x = par[x]) t = Math.max(t, g[(x / n) | 0][x % n]);
        return t;
      },
    },
    {
      name: 'DFS that always tries the lowest neighbour first; returns its first path',
      kind: 'greedy',
      fn: (g: number[][]) => {
        const n = g.length;
        const seen = new Uint8Array(n * n);
        const par = new Int32Array(n * n).fill(-1);
        const st: [number, number][] = [[0, -1]];
        while (st.length) {
          const [x, p] = st.pop()!;
          if (seen[x]) continue;
          seen[x] = 1;
          par[x] = p;
          if (x === n * n - 1) break;
          const r = (x / n) | 0;
          const c = x % n;
          const nb: number[] = [];
          for (const [dr, dc] of SW_D) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < n && nc >= 0 && nc < n && !seen[nr * n + nc]) nb.push(nr * n + nc);
          }
          nb.sort((a, b) => g[(b / n) | 0][b % n] - g[(a / n) | 0][a % n]);
          for (const y of nb) st.push([y, x]);
        }
        let t = g[0][0];
        for (let x = n * n - 1; x > 0; x = par[x]) t = Math.max(t, g[(x / n) | 0][x % n]);
        return t;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- Alien Dictionary

interface AlienFacts {
  letters: string[];
  edges: [string, string][];
  prefixClash: boolean;
}

/** Letters (first appearance order), "x before y" facts from adjacent words, and prefix violations. */
function alienFacts(words: string[], allPositions = false): AlienFacts {
  const letters = [...new Set(words.join(''))];
  const edges: [string, string][] = [];
  let prefixClash = false;
  for (let i = 0; i + 1 < words.length; i++) {
    const a = words[i];
    const b = words[i + 1];
    const m = Math.min(a.length, b.length);
    let j = 0;
    while (j < m && a[j] === b[j]) j++;
    if (j === m) {
      if (a.length > b.length) prefixClash = true;
      continue;
    }
    edges.push([a[j], b[j]]);
    if (allPositions) for (let k = j + 1; k < m; k++) if (a[k] !== b[k]) edges.push([a[k], b[k]]);
  }
  return { letters, edges, prefixClash };
}

/** Kahn over letters; null when the facts are cyclic. */
function alienTopo(letters: string[], edges: [string, string][], partial = false): string | null {
  const adj = new Map(letters.map((c) => [c, new Set<string>()]));
  const indeg = new Map(letters.map((c) => [c, 0]));
  for (const [x, y] of edges)
    if (!adj.get(x)!.has(y)) {
      adj.get(x)!.add(y);
      indeg.set(y, indeg.get(y)! + 1);
    }
  const q = letters.filter((c) => indeg.get(c) === 0);
  for (let h = 0; h < q.length; h++)
    for (const y of adj.get(q[h])!) {
      indeg.set(y, indeg.get(y)! - 1);
      if (indeg.get(y) === 0) q.push(y);
    }
  return q.length === letters.length || partial ? q.join('') : null;
}

const alienRef = (words: string[]) => {
  const f = alienFacts(words);
  return f.prefixClash ? '' : alienTopo(f.letters, f.edges) ?? '';
};

/** Words sorted by a random alien order over `k` letters; optionally corrupted. */
function alienWords(r: Rng, k: number, count: number, maxLen: number, corrupt: boolean): string[] {
  const order = r.shuffle(ALPHA.split('')).slice(0, k);
  const rank = new Map(order.map((c, i) => [c, i]));
  const al = order.join('');
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    if (words.length && r.bool(0.35)) {
      const base = r.pick(words);
      const cut = r.int(0, base.length);
      words.push((base.slice(0, cut) + r.str(r.int(cut ? 0 : 1, 3), al)).slice(0, Math.max(1, maxLen)) || r.str(1, al));
    } else words.push(r.str(r.int(1, maxLen), al));
  }
  words.sort((a, b) => {
    for (let j = 0; j < Math.min(a.length, b.length); j++) if (a[j] !== b[j]) return rank.get(a[j])! - rank.get(b[j])!;
    return a.length - b.length;
  });
  if (corrupt && words.length >= 2) {
    if (r.bool()) {
      const i = r.int(0, words.length - 2);
      [words[i], words[i + 1]] = [words[i + 1], words[i]];
    } else {
      const i = r.int(0, words.length - 1);
      const w = words[i];
      if (w.length < maxLen && words.length < 100) words.splice(i, 0, w + r.str(1, al));
    }
  }
  return words;
}

const alienDictionary: JudgeSpec = {
  id: 'alien-dictionary',
  sig: { kind: 'fn', fn: 'alienOrder', params: [{ name: 'words', type: 'string[]' }], ret: 'string' },
  fromInput: (x) => [x.words],
  ref: alienRef,
  validate: (words: string[]) => {
    if (words.length < 1 || words.length > 100) return '1 ≤ words.length ≤ 100';
    if (words.some((w) => w.length < 1 || w.length > 100)) return '1 ≤ words[i].length ≤ 100';
    return words.every((w) => /^[a-z]+$/.test(w)) ? null : 'lowercase English letters';
  },
  check: (args, exp, act) => {
    const [words] = args as [string[]];
    if (typeof act !== 'string') return 'expected a string';
    if (exp === '') return act === '' ? null : 'the words contradict each other, expected ""';
    if (act === '') return 'a valid order exists';
    const f = alienFacts(words);
    if (act.length !== f.letters.length || new Set(act).size !== act.length || [...act].some((c) => !f.letters.includes(c)))
      return 'must contain every letter of the words exactly once';
    for (const [x, y] of f.edges) if (act.indexOf(x) > act.indexOf(y)) return `'${x}' must come before '${y}'`;
    return null;
  },
  cases: [
    { args: [['z']], note: 'single word: its letters in any order' },
    { args: [['abc', 'ab']], note: 'longer word before its own prefix: invalid' },
    { args: [['ab', 'abc']], note: 'prefix first is fine and gives no ordering' },
    { args: [['ab', 'ba']], note: 'only the first differing letter counts' },
    { args: [['ca', 'cb', 'ba']], note: 'letters that appear in no fact must still be listed' },
    { args: [['a', 'b', 'c', 'a']], note: 'three-letter cycle' },
    { args: [['x', 'x', 'y']], note: 'duplicate words' },
    { args: [['ac', 'ab', 'zc', 'zb']], note: 'consistent facts repeated' },
    { args: [['bx', 'ax', 'by']], note: 'non-adjacent words contradict through a fact chain' },
  ],
  gen: (r, i) => {
    const k = i < 40 ? r.int(1, 5) : r.int(2, 26);
    return [alienWords(r, k, i < 40 ? r.int(1, 6) : r.int(2, 100), i < 40 ? 4 : r.pick([3, 8, 20]), r.bool(0.3))];
  },
  stress: [
    { note: '100 words of up to 100 letters, consistent', make: (r) => [alienWords(r, 26, 100, 100, false)] },
    {
      note: '100 long words with a contradiction at the very end',
      make: (r) => {
        const w = alienWords(r, 26, 99, 100, false);
        return [[...w, w[0]]];
      },
    },
  ],
  mutants: [
    {
      name: 'ignores a longer word placed before its prefix',
      kind: 'edge',
      fn: (words: string[]) => {
        const f = alienFacts(words);
        return alienTopo(f.letters, f.edges) ?? '';
      },
    },
    {
      name: 'adds a fact for every differing position, not just the first',
      kind: 'logic',
      fn: (words: string[]) => {
        const f = alienFacts(words, true);
        return f.prefixClash ? '' : alienTopo(f.letters, f.edges) ?? '';
      },
    },
    {
      name: 'lists only letters that appear in some fact',
      kind: 'edge',
      fn: (words: string[]) => {
        const f = alienFacts(words);
        if (f.prefixClash) return '';
        const used = new Set(f.edges.flat());
        return alienTopo(f.letters.filter((c) => used.has(c)), f.edges) ?? '';
      },
    },
    {
      name: 'facts built backwards (second word\'s letter first)',
      kind: 'logic',
      fn: (words: string[]) => {
        const f = alienFacts(words);
        return f.prefixClash ? '' : alienTopo(f.letters, f.edges.map(([x, y]) => [y, x] as [string, string])) ?? '';
      },
    },
    {
      name: 'no cycle check: returns the letters it managed to order',
      kind: 'edge',
      fn: (words: string[]) => {
        const f = alienFacts(words);
        return f.prefixClash ? '' : alienTopo(f.letters, f.edges, true)!;
      },
    },
  ],
  note: 'Any order consistent with the words is accepted; "" exactly when the words contradict each other.',
};

// ---------------------------------------------------------------------------- Cheapest Flights Within K Stops

function bellmanK(n: number, flights: number[][], src: number, dst: number, rounds: number, inPlace = false): number {
  let prices = new Array(n).fill(Infinity);
  prices[src] = 0;
  for (let i = 0; i < rounds; i++) {
    const tmp = inPlace ? prices : prices.slice();
    for (const [s, d, p] of flights) if (prices[s] < Infinity && prices[s] + p < tmp[d]) tmp[d] = prices[s] + p;
    prices = tmp;
  }
  return prices[dst] === Infinity ? -1 : prices[dst];
}

function randomFlights(r: Rng, n: number, e: number, P: number): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  e = Math.min(e, (n * (n - 1)) / 2);
  while (out.length < e) {
    const u = r.int(0, n - 1);
    const v = r.int(0, n - 1);
    if (u !== v && !seen.has(u * 128 + v)) seen.add(u * 128 + v), out.push([u, v, r.int(1, P)]);
  }
  return out;
}

const cheapestFlights: JudgeSpec = {
  id: 'cheapest-flights-within-k-stops',
  sig: {
    kind: 'fn',
    fn: 'findCheapestPrice',
    params: [
      { name: 'n', type: 'int' },
      { name: 'flights', type: 'int[][]' },
      { name: 'src', type: 'int' },
      { name: 'dst', type: 'int' },
      { name: 'k', type: 'int' },
    ],
    ret: 'int',
  },
  fromInput: (x) => [x.n, x.flights, x.src, x.dst, x.k],
  ref: (n: number, f: number[][], s: number, d: number, k: number) => bellmanK(n, f, s, d, k + 1),
  validate: (n: number, f: number[][], s: number, d: number, k: number) => {
    if (!Number.isInteger(n) || n < 1 || n > 100) return '1 ≤ n ≤ 100';
    if (f.length > (n * (n - 1)) / 2) return '0 ≤ flights.length ≤ n·(n − 1)/2';
    const seen = new Set<number>();
    for (const t of f) {
      if (t.length !== 3 || t.some((v) => !Number.isInteger(v))) return 'flights[i] = [from, to, price]';
      if (t[0] < 0 || t[0] >= n || t[1] < 0 || t[1] >= n) return '0 ≤ from, to < n';
      if (t[0] === t[1]) return 'from ≠ to';
      if (t[2] < 1 || t[2] > 1e4) return '1 ≤ price ≤ 10⁴';
      if (seen.has(t[0] * 128 + t[1])) return 'no two flights share (from, to)';
      seen.add(t[0] * 128 + t[1]);
    }
    if (![s, d, k].every(Number.isInteger) || s < 0 || s >= n || d < 0 || d >= n) return '0 ≤ src, dst < n';
    if (s === d) return 'src ≠ dst';
    return k >= 0 && k < n ? null : '0 ≤ k < n';
  },
  cases: [
    { args: [2, [], 0, 1, 0], note: 'no flights at all' },
    { args: [2, [[0, 1, 7]], 0, 1, 0], note: 'one direct flight, k = 0' },
    { args: [2, [[1, 0, 7]], 0, 1, 1], note: 'flight goes the wrong way' },
    { args: [3, [[0, 1, 1], [1, 2, 1]], 0, 2, 0], note: 'only route needs a stop but k = 0' },
    { args: [4, [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 3, 10]], 0, 3, 1], note: 'cheapest route uses too many stops' },
    { args: [4, [[0, 1, 1], [1, 2, 1], [2, 3, 1], [0, 3, 10]], 0, 3, 2], note: 'cheapest route uses exactly k stops' },
    { args: [5, [[0, 1, 5], [1, 2, 5], [0, 3, 2], [3, 1, 2], [2, 4, 1]], 0, 4, 2], note: 'cheaper way to a city uses more stops and blocks the end' },
    { args: [4, [[0, 1, 1], [0, 2, 5], [1, 2, 1], [2, 3, 1]], 0, 3, 1], note: 'city reached cheaply with too many stops, dearly with few' },
    { args: [3, [[0, 1, 2], [1, 0, 2], [1, 2, 3]], 0, 2, 2], note: 'cycle back to the source' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.int(2, 6) : r.int(2, 30);
    const f = randomFlights(r, n, r.int(0, i < 40 ? (n * (n - 1)) / 2 : n * 3), r.pick([3, 20, 1e4]));
    const s = r.int(0, n - 1);
    let d = r.int(0, n - 2);
    if (d >= s) d++;
    return [n, r.shuffle(f), s, d, r.int(0, Math.min(n - 1, r.pick([1, 2, n - 1])))];
  },
  stress: [
    { note: 'n = 100, 4950 flights, k = 99', make: (r) => [100, randomFlights(r, 100, 4950, 1e4), 0, 99, 99] },
    {
      note: 'n = 100: cheap 99-hop chain vs pricier short routes, k = 50',
      make: (r) => {
        const f: number[][] = [];
        const seen = new Set<number>();
        for (let v = 0; v < 99; v++) f.push([v, v + 1, 1]), seen.add(v * 128 + v + 1);
        while (f.length < 4950) {
          const u = r.int(0, 99);
          const v = r.int(0, 99);
          if (u !== v && !seen.has(u * 128 + v)) seen.add(u * 128 + v), f.push([u, v, r.int(100, 1e4)]);
        }
        return [100, r.shuffle(f), 0, 99, 50];
      },
    },
  ],
  mutants: [
    {
      name: 'plain Dijkstra, ignoring the stop limit',
      kind: 'logic',
      fn: (n: number, f: number[][], s: number, d: number) => bellmanK(n, f, s, d, n),
    },
    {
      name: 'Bellman-Ford relaxing in place (no copy per round)',
      kind: 'logic',
      fn: (n: number, f: number[][], s: number, d: number, k: number) => bellmanK(n, f, s, d, k + 1, true),
    },
    {
      name: 'k rounds instead of k + 1',
      kind: 'off-by-one',
      fn: (n: number, f: number[][], s: number, d: number, k: number) => bellmanK(n, f, s, d, k),
    },
    {
      name: 'Dijkstra with a stop count but each city settled only once',
      kind: 'logic',
      fn: (n: number, f: number[][], s: number, d: number, k: number) => {
        const adj: number[][][] = Array.from({ length: n }, () => []);
        for (const [u, v, p] of f) adj[u].push([v, p]);
        const done = new Uint8Array(n);
        const h = new Heap();
        h.push([0, s, 0]);
        while (h.size) {
          const [c, u, stops] = h.pop();
          if (u === d) return c;
          if (done[u]) continue;
          done[u] = 1;
          if (stops > k) continue;
          for (const [v, p] of adj[u]) if (!done[v]) h.push([c + p, v, stops + 1]);
        }
        return -1;
      },
    },
    {
      name: 'BFS: cheapest among the routes with the fewest stops',
      kind: 'greedy',
      fn: (_n: number, f: number[][], s: number, d: number, k: number) => {
        let cur = new Map([[s, 0]]);
        for (let step = 0; step <= k && cur.size; step++) {
          const nxt = new Map<number, number>();
          for (const [u, c] of cur) for (const [a, b, p] of f) if (a === u && c + p < (nxt.get(b) ?? Infinity)) nxt.set(b, c + p);
          if (nxt.has(d)) return nxt.get(d)!;
          cur = nxt;
        }
        return -1;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [
  reconstructItinerary,
  minCostConnectPoints,
  networkDelayTime,
  swimInRisingWater,
  alienDictionary,
  cheapestFlights,
];
