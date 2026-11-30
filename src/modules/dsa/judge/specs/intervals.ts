// Judge specs for Intervals. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';
import { anyOrder } from '../check.ts';

type Iv = number[];

const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;
const pairsOk = (xs: unknown, lo: number, hi: number, strict: boolean) =>
  Array.isArray(xs) && xs.every((p) => Array.isArray(p) && p.length === 2 && isInt(p[0], lo, hi) && isInt(p[1], lo, hi) && (strict ? p[0] < p[1] : p[0] <= p[1]));

/** n random intervals [s, e] with s ≤ e (or s < e when strict) inside [lo, hi], lengths up to maxLen. */
const randIvs = (r: Rng, n: number, lo: number, hi: number, maxLen: number, strict: boolean): Iv[] =>
  Array.from({ length: n }, () => {
    const len = r.int(strict ? 1 : 0, Math.max(strict ? 1 : 0, Math.min(maxLen, hi - lo)));
    const s = r.int(lo, hi - len);
    return [s, s + len];
  });

const mergeRef = (ivs: Iv[]): Iv[] => {
  const s = ivs.map((p) => [...p]).sort((a, b) => a[0] - b[0]);
  const out: Iv[] = [];
  for (const [a, b] of s) {
    if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
    else out.push([a, b]);
  }
  return out;
};

// ---------------------------------------------------------------------------- insert-interval

/** Sorted, pairwise disjoint intervals (gap ≥ 1 between them). */
const sortedDisjoint = (r: Rng, n: number, maxLen: number, maxGap: number, start: number): Iv[] => {
  const out: Iv[] = [];
  let cur = start;
  for (let k = 0; k < n; k++) {
    const s = cur;
    const e = s + r.int(0, maxLen);
    if (e > 1e5) break;
    out.push([s, e]);
    cur = e + r.int(1, maxGap);
  }
  return out;
};

const insertRef = (ivs: Iv[], nw: Iv): Iv[] => {
  const out: Iv[] = [];
  let [a, b] = nw;
  let placed = false;
  for (const [s, e] of ivs) {
    if (e < a) out.push([s, e]);
    else if (b < s) {
      if (!placed) out.push([a, b]);
      placed = true;
      out.push([s, e]);
    } else {
      a = Math.min(a, s);
      b = Math.max(b, e);
    }
  }
  if (!placed) out.push([a, b]);
  return out;
};

const insertInterval: JudgeSpec = {
  id: 'insert-interval',
  sig: { kind: 'fn', fn: 'insert', params: [{ name: 'intervals', type: 'int[][]' }, { name: 'newInterval', type: 'int[]' }], ret: 'int[][]' },
  fromInput: (x) => [x.intervals, x.newInterval],
  ref: insertRef,
  validate: (ivs: Iv[], nw: Iv) => {
    if (!Array.isArray(ivs) || ivs.length > 1e4) return '0 ≤ intervals.length ≤ 10⁴';
    if (!pairsOk(ivs, 0, 1e5, false) || !pairsOk([nw], 0, 1e5, false)) return '0 ≤ start ≤ end ≤ 10⁵';
    for (let k = 1; k < ivs.length; k++) if (ivs[k][0] <= ivs[k - 1][1]) return 'intervals sorted by start and non-overlapping';
    return null;
  },
  cases: [
    { args: [[], [5, 7]], note: 'empty list' },
    { args: [[[1, 3], [6, 9]], [10, 11]], note: 'goes after the last interval' },
    { args: [[[3, 5], [6, 9]], [0, 1]], note: 'goes before the first interval' },
    { args: [[[1, 2], [5, 6]], [3, 4]], note: 'fits in a gap without touching' },
    { args: [[[1, 2], [5, 6]], [2, 3]], note: 'touches the end of an interval: must merge' },
    { args: [[[1, 2], [5, 6]], [3, 5]], note: 'touches the start of an interval: must merge' },
    { args: [[[2, 3], [4, 5], [6, 7]], [1, 9]], note: 'swallows every interval' },
    { args: [[[1, 10]], [3, 4]], note: 'new interval inside an existing one' },
    { args: [[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8]], note: 'merges a run in the middle' },
    { args: [[[0, 0], [2, 2]], [0, 2]], note: 'zero-length intervals' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(0, 5) : r.int(0, 60);
    const ivs = sortedDisjoint(r, n, r.pick([0, 2, 5]), r.pick([1, 2, 4]), r.int(0, 5));
    const top = ivs.length ? ivs[ivs.length - 1][1] + 3 : 10;
    const a = r.int(0, top);
    return [ivs, [a, Math.min(1e5, a + r.int(0, r.pick([0, 2, 6, top])))]];
  },
  stress: [
    { note: '10⁴ intervals, new one merges the middle half', make: (r) => [sortedDisjoint(r, 1e4, 3, 5, 0), [10000, 30000]] },
    {
      note: '10⁴ intervals, new one goes last',
      make: (r) => {
        const ivs = sortedDisjoint(r, 1e4, 3, 5, 0);
        const e = ivs[ivs.length - 1][1];
        return [ivs, [e + 1, e + 1]];
      },
    },
  ],
  mutants: [
    {
      name: 'treats touching intervals as separate (<= instead of <)',
      kind: 'boundary',
      fn: (ivs: Iv[], nw: Iv) => {
        const out: Iv[] = [];
        let [a, b] = nw;
        for (let k = 0; k < ivs.length; k++) {
          const [s, e] = ivs[k];
          if (b <= s) return [...out, [a, b], ...ivs.slice(k)];
          if (a >= e) out.push([s, e]);
          else {
            a = Math.min(a, s);
            b = Math.max(b, e);
          }
        }
        return [...out, [a, b]];
      },
    },
    {
      name: 'forgets to append the new interval when it goes last',
      kind: 'edge',
      fn: (ivs: Iv[], nw: Iv) => {
        const out: Iv[] = [];
        let [a, b] = nw;
        for (let k = 0; k < ivs.length; k++) {
          const [s, e] = ivs[k];
          if (b < s) return [...out, [a, b], ...ivs.slice(k)];
          if (a > e) out.push([s, e]);
          else {
            a = Math.min(a, s);
            b = Math.max(b, e);
          }
        }
        return ivs.length ? out : [[a, b]];
      },
    },
    {
      name: 'inserts in order but never merges',
      kind: 'logic',
      fn: (ivs: Iv[], nw: Iv) => [...ivs.map((p) => [...p]), [...nw]].sort((p, q) => p[0] - q[0]),
    },
    {
      name: 'merges with at most one existing interval',
      kind: 'logic',
      fn: (ivs: Iv[], nw: Iv) => {
        const out: Iv[] = [];
        let [a, b] = nw;
        let merged = false;
        let placed = false;
        for (const [s, e] of ivs) {
          if (placed || e < a) out.push([s, e]);
          else if (b < s || merged) {
            out.push([a, b], [s, e]);
            placed = true;
          } else {
            a = Math.min(a, s);
            b = Math.max(b, e);
            merged = true;
          }
        }
        if (!placed) out.push([a, b]);
        return out;
      },
    },
    {
      name: 'keeps the new start instead of min(start)',
      kind: 'logic',
      fn: (ivs: Iv[], nw: Iv) => {
        const out: Iv[] = [];
        let [a, b] = nw;
        for (let k = 0; k < ivs.length; k++) {
          const [s, e] = ivs[k];
          if (b < s) return [...out, [a, b], ...ivs.slice(k)];
          if (a > e) out.push([s, e]);
          else b = Math.max(b, e);
        }
        return [...out, [a, b]];
      },
    },
  ],
};

// ---------------------------------------------------------------------------- merge-intervals

const mergeIntervals: JudgeSpec = {
  id: 'merge-intervals',
  sig: { kind: 'fn', fn: 'merge', params: [{ name: 'intervals', type: 'int[][]' }], ret: 'int[][]' },
  fromInput: (x) => [x.intervals],
  ref: mergeRef,
  validate: (ivs: Iv[]) => {
    if (!Array.isArray(ivs) || ivs.length < 1 || ivs.length > 1e4) return '1 ≤ intervals.length ≤ 10⁴';
    if (!pairsOk(ivs, 0, 1e4, false)) return '0 ≤ start ≤ end ≤ 10⁴';
    return null;
  },
  check: anyOrder,
  cases: [
    { args: [[[1, 4], [4, 5]]], note: 'touching intervals merge' },
    { args: [[[4, 7], [1, 4]]], note: 'unsorted touching intervals' },
    { args: [[[1, 10], [2, 3], [4, 5]]], note: 'nested intervals: the end must be max(...)' },
    { args: [[[5, 6], [1, 2], [3, 4]]], note: 'unsorted, nothing merges' },
    { args: [[[2, 3], [8, 9], [1, 10]]], note: 'a late wide interval swallows earlier ones' },
    { args: [[[1, 1]]], note: 'single zero-length interval' },
    { args: [[[0, 0], [0, 0], [1, 1]]], note: 'duplicates and zero-length intervals' },
    { args: [[[1, 3], [2, 6], [8, 10], [15, 18], [17, 17]]], note: 'point interval inside the last one' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 6) : r.int(1, 80);
    const hi = r.pick([10, 50, 1e4]);
    return [randIvs(r, n, 0, hi, r.pick([0, 3, Math.floor(hi / 4)]), false)];
  },
  stress: [
    { note: '10⁴ random intervals', make: (r) => [randIvs(r, 1e4, 0, 1e4, 5, false)] },
    { note: '10⁴ disjoint intervals, reverse order', make: () => [Array.from({ length: 5000 }, (_, k) => [2 * (4999 - k), 2 * (4999 - k)])] },
  ],
  mutants: [
    {
      name: 'does not sort first',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        const out: Iv[] = [];
        for (const [a, b] of ivs) {
          if (out.length && a <= out[out.length - 1][1] && a >= out[out.length - 1][0]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
          else out.push([a, b]);
        }
        return out;
      },
    },
    {
      name: 'touching intervals stay separate (< instead of <=)',
      kind: 'boundary',
      fn: (ivs: Iv[]) => {
        const s = ivs.map((p) => [...p]).sort((a, b) => a[0] - b[0]);
        const out: Iv[] = [];
        for (const [a, b] of s) {
          if (out.length && a < out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
          else out.push([a, b]);
        }
        return out;
      },
    },
    {
      name: 'sets the end to the new end instead of max(...)',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        const s = ivs.map((p) => [...p]).sort((a, b) => a[0] - b[0]);
        const out: Iv[] = [];
        for (const [a, b] of s) {
          if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = b;
          else out.push([a, b]);
        }
        return out;
      },
    },
    {
      name: 'sorts by end instead of start',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        const s = ivs.map((p) => [...p]).sort((a, b) => a[1] - b[1]);
        const out: Iv[] = [];
        for (const [a, b] of s) {
          if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
          else out.push([a, b]);
        }
        return out;
      },
    },
  ],
  note: 'Any order of the merged intervals is accepted.',
};

// ---------------------------------------------------------------------------- non-overlapping-intervals

const eraseRef = (ivs: Iv[]) => {
  const s = [...ivs].sort((a, b) => a[1] - b[1]);
  let kept = 0;
  let end = -Infinity;
  for (const [a, b] of s) {
    if (a >= end) {
      kept++;
      end = b;
    }
  }
  return ivs.length - kept;
};

const nonOverlapping: JudgeSpec = {
  id: 'non-overlapping-intervals',
  sig: { kind: 'fn', fn: 'eraseOverlapIntervals', params: [{ name: 'intervals', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.intervals],
  ref: eraseRef,
  validate: (ivs: Iv[]) => {
    if (!Array.isArray(ivs) || ivs.length < 1 || ivs.length > 1e5) return '1 ≤ intervals.length ≤ 10⁵';
    if (!pairsOk(ivs, -5e4, 5e4, true)) return '-5·10⁴ ≤ start < end ≤ 5·10⁴';
    return null;
  },
  cases: [
    { args: [[[1, 2]]], note: 'single interval' },
    { args: [[[1, 2], [2, 3]]], note: 'touching is not overlapping' },
    { args: [[[1, 100], [2, 3], [3, 4], [4, 5]]], note: 'one long interval covers several short ones: remove the long one' },
    { args: [[[1, 2], [1, 2], [1, 2]]], note: 'all identical' },
    { args: [[[1, 10], [2, 3], [11, 12], [4, 5]]], note: 'keeping the earliest start is wrong; keep the earliest end' },
    { args: [[[-50000, 50000], [-3, -1], [-1, 2]]], note: 'negative coordinates, extreme range' },
    { args: [[[1, 3], [2, 4], [3, 5], [4, 6]]], note: 'chain of overlaps: remove every other one' },
    { args: [[[5, 6], [1, 2], [3, 4]]], note: 'unsorted, already disjoint' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 7) : r.int(1, 120);
    const hi = r.pick([10, 40, 5e4]);
    return [randIvs(r, n, -hi, hi, r.pick([3, 10, hi]), true)];
  },
  stress: [
    { note: '10⁵ random short intervals', make: (r) => [randIvs(r, 1e5, -5e4, 5e4, 20, true)] },
    { note: '10⁵ heavily nested intervals', make: (r) => [randIvs(r, 1e5, -5e4, 5e4, 5e4, true)] },
  ],
  mutants: [
    {
      name: 'sorted by start, on a clash keeps the later end',
      kind: 'greedy',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let res = 0;
        let end = s[0][1];
        for (let k = 1; k < s.length; k++) {
          if (s[k][0] >= end) end = s[k][1];
          else {
            res++;
            end = Math.max(end, s[k][1]);
          }
        }
        return res;
      },
    },
    {
      name: 'touching intervals count as overlapping (> instead of >=)',
      kind: 'boundary',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[1] - b[1]);
        let kept = 0;
        let end = -Infinity;
        for (const [a, b] of s) {
          if (a > end) {
            kept++;
            end = b;
          }
        }
        return ivs.length - kept;
      },
    },
    {
      name: 'counts adjacent clashes after sorting (no running end)',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        let res = 0;
        for (let k = 1; k < s.length; k++) if (s[k][0] < s[k - 1][1]) res++;
        return res;
      },
    },
    {
      name: 'O(n²) DP (longest chain of compatible intervals)',
      kind: 'slow',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        const dp = Array(s.length).fill(1);
        let best = 0;
        for (let k = 0; k < s.length; k++) {
          for (let j = 0; j < k; j++) if (s[j][1] <= s[k][0] && dp[j] + 1 > dp[k]) dp[k] = dp[j] + 1;
          best = Math.max(best, dp[k]);
        }
        return s.length - best;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- meeting-rooms

const meetingRooms: JudgeSpec = {
  id: 'meeting-rooms',
  sig: { kind: 'fn', fn: 'canAttendMeetings', params: [{ name: 'intervals', type: 'int[][]' }], ret: 'bool' },
  fromInput: (x) => [x.intervals],
  ref: (ivs: Iv[]) => {
    const s = [...ivs].sort((a, b) => a[0] - b[0]);
    for (let k = 1; k < s.length; k++) if (s[k][0] < s[k - 1][1]) return false;
    return true;
  },
  validate: (ivs: Iv[]) => {
    if (!Array.isArray(ivs) || ivs.length > 1e4) return '0 ≤ intervals.length ≤ 10⁴';
    if (!pairsOk(ivs, 0, 1e6, true)) return '0 ≤ start < end ≤ 10⁶';
    return null;
  },
  cases: [
    { args: [[]], note: 'no meetings' },
    { args: [[[1, 5]]], note: 'one meeting' },
    { args: [[[5, 8], [1, 5]]], note: 'touching meetings are fine (unsorted)' },
    { args: [[[1, 5], [1, 3]]], note: 'same start time' },
    { args: [[[6, 9], [1, 3], [2, 4]]], note: 'clash between two meetings far apart in the input' },
    { args: [[[1, 10], [2, 3]]], note: 'meeting nested inside another' },
    { args: [[[1, 5], [8, 9], [4, 6]]], note: 'clashing meetings are not neighbours in the input' },
    { args: [[[2, 3], [1, 10]]], note: 'nested, the outer one listed second' },
    { args: [[[0, 1000000], [999999, 1000000]]], note: 'extreme times' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(0, 5) : r.int(0, 60);
    if (r.bool(0.5)) {
      // disjoint meetings (true), sometimes with one meeting stretched to clash
      const pts = r.distinct(Math.min(2 * n, 40), 0, r.pick([40, 1e6])).sort((a, b) => a - b);
      const ivs: Iv[] = [];
      for (let k = 0; k + 1 < pts.length; k += 2) ivs.push([pts[k], r.bool(0.3) && k + 2 < pts.length ? pts[k + 2] : pts[k + 1]]);
      return [r.shuffle(ivs)];
    }
    return [randIvs(r, n, 0, r.pick([20, 1e6]), r.pick([1, 5, 1000]), true)];
  },
  stress: [
    {
      note: '10⁴ disjoint meetings in reverse order',
      make: () => [Array.from({ length: 1e4 }, (_, k) => [100 * (1e4 - 1 - k), 100 * (1e4 - 1 - k) + 100])],
    },
    {
      note: '10⁴ disjoint shuffled meetings plus one late clash',
      make: (r) => {
        const ivs = r.shuffle(Array.from({ length: 9999 }, (_, k) => [k * 100, k * 100 + 50]));
        ivs.push([999920, 999960]);
        return [ivs];
      },
    },
  ],
  mutants: [
    {
      name: 'checks neighbours without sorting',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        for (let k = 1; k < ivs.length; k++) if (ivs[k][0] < ivs[k - 1][1] && ivs[k - 1][0] < ivs[k][1]) return false;
        return true;
      },
    },
    {
      name: 'touching meetings count as a clash (<= instead of <)',
      kind: 'boundary',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        for (let k = 1; k < s.length; k++) if (s[k][0] <= s[k - 1][1]) return false;
        return true;
      },
    },
    {
      name: 'pairwise check only looks for b starting strictly inside a',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        for (let p = 0; p < ivs.length; p++) for (let q = p + 1; q < ivs.length; q++) if (ivs[q][0] > ivs[p][0] && ivs[q][0] < ivs[p][1]) return false;
        return true;
      },
    },
    {
      name: 'reads intervals[0] without handling an empty list',
      kind: 'edge',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        let end = s[0][1];
        for (let k = 1; k < s.length; k++) {
          if (s[k][0] < end) return false;
          end = s[k][1];
        }
        return true;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- meeting-rooms-ii

const roomsRef = (ivs: Iv[]) => {
  const ev: [number, number][] = [];
  for (const [a, b] of ivs) ev.push([a, 1], [b, -1]);
  ev.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  let cur = 0;
  let best = 0;
  for (const [, d] of ev) best = Math.max(best, (cur += d));
  return best;
};

const meetingRoomsII: JudgeSpec = {
  id: 'meeting-rooms-ii',
  sig: { kind: 'fn', fn: 'minMeetingRooms', params: [{ name: 'intervals', type: 'int[][]' }], ret: 'int' },
  fromInput: (x) => [x.intervals],
  ref: roomsRef,
  validate: (ivs: Iv[]) => {
    if (!Array.isArray(ivs) || ivs.length < 1 || ivs.length > 1e4) return '1 ≤ intervals.length ≤ 10⁴';
    if (!pairsOk(ivs, 0, 1e6, true)) return '0 ≤ start < end ≤ 10⁶';
    return null;
  },
  cases: [
    { args: [[[1, 5]]], note: 'one meeting' },
    { args: [[[5, 10], [1, 5]]], note: 'one ends as the next starts: one room' },
    { args: [[[1, 5], [1, 5], [1, 5]]], note: 'identical meetings' },
    { args: [[[1, 10], [2, 3], [4, 5], [6, 7]]], note: 'one long meeting overlaps several short ones: 2 rooms' },
    { args: [[[1, 4], [2, 5], [4, 6], [5, 7]]], note: 'rooms freed exactly when others start' },
    { args: [[[0, 30], [5, 10], [10, 20], [15, 25]]], note: 'peak of 3 in the middle' },
    { args: [[[1, 3], [2, 6], [5, 8], [7, 9], [8, 10]]], note: 'reusing the last room greedily is wrong' },
    { args: [[[0, 1000000], [0, 1], [999999, 1000000]]], note: 'extreme times' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 6) : r.int(1, 80);
    const hi = r.pick([10, 30, 1e6]);
    return [randIvs(r, n, 0, hi, r.pick([1, 4, Math.floor(hi / 3)]), true)];
  },
  stress: [
    { note: '10⁴ random meetings', make: (r) => [randIvs(r, 1e4, 0, 1e6, 1000, true)] },
    { note: '10⁴ meetings that all overlap', make: () => [Array.from({ length: 1e4 }, (_, k) => [k, 1e6 - k])] },
  ],
  mutants: [
    {
      name: 'a start at the same time as an end takes a new room',
      kind: 'boundary',
      fn: (ivs: Iv[]) => {
        const st = ivs.map((p) => p[0]).sort((a, b) => a - b);
        const en = ivs.map((p) => p[1]).sort((a, b) => a - b);
        let res = 0;
        let cnt = 0;
        let e = 0;
        for (let s = 0; s < st.length; ) {
          if (st[s] <= en[e]) {
            s++;
            cnt++;
          } else {
            e++;
            cnt--;
          }
          res = Math.max(res, cnt);
        }
        return res;
      },
    },
    {
      name: 'only counts runs of consecutive overlapping meetings',
      kind: 'logic',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        let best = 1;
        let run = 1;
        for (let k = 1; k < s.length; k++) {
          run = s[k][0] < s[k - 1][1] ? run + 1 : 1;
          best = Math.max(best, run);
        }
        return best;
      },
    },
    {
      name: 'only tries to reuse the most recently used room',
      kind: 'greedy',
      fn: (ivs: Iv[]) => {
        const s = [...ivs].sort((a, b) => a[0] - b[0]);
        const rooms: number[] = [];
        let last = -1;
        for (const [a, b] of s) {
          if (last >= 0 && rooms[last] <= a) rooms[last] = b;
          else {
            rooms.push(b);
            last = rooms.length - 1;
          }
        }
        return rooms.length;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- minimum-interval-to-include-each-query

class Heap<T> {
  private a: T[] = [];
  private less: (x: T, y: T) => boolean;
  constructor(less: (x: T, y: T) => boolean) {
    this.less = less;
  }
  get size() {
    return this.a.length;
  }
  top(): T {
    return this.a[0];
  }
  push(x: T) {
    const a = this.a;
    a.push(x);
    for (let i = a.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (!this.less(a[i], a[p])) break;
      [a[i], a[p]] = [a[p], a[i]];
      i = p;
    }
  }
  pop(): T {
    const a = this.a;
    const t = a[0];
    const x = a.pop()!;
    if (a.length) {
      a[0] = x;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && this.less(a[l], a[m])) m = l;
        if (r < a.length && this.less(a[r], a[m])) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]];
        i = m;
      }
    }
    return t;
  }
}

/** Sweep over sorted queries with a heap of (size, right); options model typical bugs. */
const minIntervalSweep = (ivs: Iv[], qs: number[], o: { sizeOff?: number; popEq?: boolean; strictAdd?: boolean; sortedOut?: boolean } = {}) => {
  const s = [...ivs].sort((a, b) => a[0] - b[0]);
  const order = qs.map((_, k) => k).sort((a, b) => qs[a] - qs[b]);
  const h = new Heap<[number, number]>((x, y) => x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]));
  const ans = Array(qs.length).fill(-1);
  let i = 0;
  for (const k of order) {
    const q = qs[k];
    while (i < s.length && (o.strictAdd ? s[i][0] < q : s[i][0] <= q)) {
      h.push([s[i][1] - s[i][0] + 1 + (o.sizeOff ?? 0), s[i][1]]);
      i++;
    }
    while (h.size && (o.popEq ? h.top()[1] <= q : h.top()[1] < q)) h.pop();
    ans[k] = h.size ? h.top()[0] : -1;
  }
  return o.sortedOut ? order.map((k) => ans[k]) : ans;
};

const minInterval: JudgeSpec = {
  id: 'minimum-interval-to-include-each-query',
  sig: { kind: 'fn', fn: 'minInterval', params: [{ name: 'intervals', type: 'int[][]' }, { name: 'queries', type: 'int[]' }], ret: 'int[]' },
  fromInput: (x) => [x.intervals, x.queries],
  ref: (ivs: Iv[], qs: number[]) => {
    // smallest intervals first; each fills the still-unanswered queries it covers (DSU skip pointers)
    const uq = [...new Set(qs)].sort((a, b) => a - b);
    const ans = new Map<number, number>();
    const nxt = Array.from({ length: uq.length + 1 }, (_, k) => k);
    const find = (x: number): number => {
      while (nxt[x] !== x) {
        nxt[x] = nxt[nxt[x]];
        x = nxt[x];
      }
      return x;
    };
    const bySize = [...ivs].sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
    for (const [l, r] of bySize) {
      let lo = 0;
      let hi = uq.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (uq[m] < l) lo = m + 1;
        else hi = m;
      }
      for (let k = find(lo); k < uq.length && uq[k] <= r; k = find(k)) {
        ans.set(uq[k], r - l + 1);
        nxt[k] = k + 1;
      }
    }
    return qs.map((q) => ans.get(q) ?? -1);
  },
  validate: (ivs: Iv[], qs: number[]) => {
    if (!Array.isArray(ivs) || ivs.length < 1 || ivs.length > 1e5) return '1 ≤ intervals.length ≤ 10⁵';
    if (!Array.isArray(qs) || qs.length < 1 || qs.length > 1e5) return '1 ≤ queries.length ≤ 10⁵';
    if (!pairsOk(ivs, 1, 1e7, false)) return '1 ≤ left ≤ right ≤ 10⁷';
    if (qs.some((q) => !isInt(q, 1, 1e7))) return '1 ≤ queries[j] ≤ 10⁷';
    return null;
  },
  cases: [
    { args: [[[5, 6]], [1, 9]], note: 'nothing covers any query' },
    { args: [[[2, 4]], [2, 4, 3]], note: 'queries exactly at both endpoints (inclusive)' },
    { args: [[[1, 10], [3, 3]], [3, 3, 4]], note: 'repeated query, point interval' },
    { args: [[[1, 4], [2, 4], [3, 6], [4, 4]], [5, 4, 3, 2]], note: 'queries in descending order: answers must go back to their positions' },
    { args: [[[1, 100], [10, 12], [50, 51]], [11, 51, 52, 13]], note: 'a small interval expires, the big one remains' },
    { args: [[[1, 10000000]], [1, 10000000]], note: 'extreme coordinates' },
    { args: [[[4, 6], [2, 8], [4, 4]], [4, 5, 6]], note: 'an interval ending exactly at the query still counts' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 5) : r.int(1, 80);
    const q = i < 35 ? r.size(1, 5) : r.int(1, 80);
    const hi = r.pick([10, 30, 1e7]);
    return [randIvs(r, n, 1, hi, r.pick([0, 3, Math.floor(hi / 3)]), false), r.ints(q, 1, hi)];
  },
  stress: [
    { note: '10⁵ intervals × 10⁵ queries', make: (r) => [randIvs(r, 1e5, 1, 1e7, 1e5, false), r.ints(1e5, 1, 1e7)] },
    {
      note: '10⁵ nested intervals × 10⁵ queries in the middle',
      make: (r) => [Array.from({ length: 1e5 }, (_, k) => [k + 1, 1e7 - k]), r.ints(1e5, 2e5, 9e6)],
    },
  ],
  mutants: [
    { name: 'size = right - left (forgets the + 1)', kind: 'off-by-one', fn: (ivs: Iv[], qs: number[]) => minIntervalSweep(ivs, qs, { sizeOff: -1 }) },
    { name: 'drops intervals that end exactly at the query', kind: 'boundary', fn: (ivs: Iv[], qs: number[]) => minIntervalSweep(ivs, qs, { popEq: true }) },
    { name: 'adds intervals only when left < query', kind: 'boundary', fn: (ivs: Iv[], qs: number[]) => minIntervalSweep(ivs, qs, { strictAdd: true }) },
    { name: 'returns answers in sorted-query order', kind: 'logic', fn: (ivs: Iv[], qs: number[]) => minIntervalSweep(ivs, qs, { sortedOut: true }) },
    {
      name: 'checks every interval for every query (O(n·q))',
      kind: 'slow',
      fn: (ivs: Iv[], qs: number[]) =>
        qs.map((q) => {
          let best = -1;
          for (const [l, r] of ivs) if (l <= q && q <= r && (best < 0 || r - l + 1 < best)) best = r - l + 1;
          return best;
        }),
    },
  ],
};

export const specs: JudgeSpec[] = [insertInterval, mergeIntervals, nonOverlapping, meetingRooms, meetingRoomsII, minInterval];
