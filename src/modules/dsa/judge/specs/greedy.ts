// Judge specs for Greedy. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import type { Rng } from '../rng.ts';

const isInt = (v: unknown, lo: number, hi: number) => Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// ---------------------------------------------------------------------------- maximum-subarray

const maxSubArray: JudgeSpec = {
  id: 'maximum-subarray',
  sig: { kind: 'fn', fn: 'maxSubArray', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (nums: number[]) => {
    let best = nums[0];
    let cur = 0;
    for (const v of nums) {
      cur = Math.max(cur + v, v);
      best = Math.max(best, cur);
    }
    return best;
  },
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 1e5) return '1 ≤ n ≤ 10⁵';
    if (nums.some((v) => !isInt(v, -1e4, 1e4))) return '-10⁴ ≤ nums[i] ≤ 10⁴';
    return null;
  },
  cases: [
    { args: [[-3, -1, -2]], note: 'all negative: the answer is the largest single element, not 0' },
    { args: [[-5]], note: 'single negative element' },
    { args: [[0, 0, 0]], note: 'all zeros' },
    { args: [[-1, -2, 3]], note: 'best subarray is the last element alone' },
    { args: [[4, -1, -1, 5]], note: 'keep going through a dip that is worth crossing' },
    { args: [[2, -3, 2]], note: 'a dip that is not worth crossing' },
    { args: [[10000, -10000, 10000, -1, 10000]], note: 'extreme values' },
    { args: [[-2, 1, -3, 4, -1, 2, 1, -5, 40]], note: 'best run ends at the last index' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 8) : r.int(1, 300);
    const lo = r.pick([-10, -1e4, -100]);
    const hi = r.pick([10, 1e4, 3, -1]);
    return [r.ints(n, lo, Math.max(lo, hi))];
  },
  stress: [
    { note: 'n = 10⁵ random values', make: (r) => [r.ints(1e5, -1e4, 1e4)] },
    { note: 'n = 10⁵ all negative', make: (r) => [r.ints(1e5, -1e4, -1)] },
  ],
  mutants: [
    {
      name: 'best starts at 0 (wrong for all-negative arrays)',
      kind: 'edge',
      fn: (nums: number[]) => {
        let best = 0;
        let cur = 0;
        for (const v of nums) {
          cur = Math.max(0, cur + v);
          best = Math.max(best, cur);
        }
        return best;
      },
    },
    {
      name: 'tries every subarray (O(n²))',
      kind: 'slow',
      fn: (nums: number[]) => {
        let best = -Infinity;
        for (let i = 0; i < nums.length; i++) {
          let s = 0;
          for (let j = i; j < nums.length; j++) {
            s += nums[j];
            if (s > best) best = s;
          }
        }
        return best;
      },
    },
    {
      name: 'loop stops before the last element',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        let best = nums[0];
        let cur = 0;
        for (let i = 0; i < nums.length - 1; i++) {
          if (cur < 0) cur = 0;
          cur += nums[i];
          best = Math.max(best, cur);
        }
        return best;
      },
    },
    {
      name: 'sums all positive numbers (ignores contiguity)',
      kind: 'logic',
      fn: (nums: number[]) => {
        const pos = nums.filter((v) => v > 0);
        return pos.length ? pos.reduce((a, b) => a + b, 0) : Math.max(...nums);
      },
    },
  ],
};

// ---------------------------------------------------------------------------- jump-game

const canJumpRef = (nums: number[]) => {
  let reach = 0;
  for (let i = 0; i < nums.length; i++) {
    if (i > reach) return false;
    reach = Math.max(reach, i + nums[i]);
  }
  return true;
};

const jumpGame: JudgeSpec = {
  id: 'jump-game',
  sig: { kind: 'fn', fn: 'canJump', params: [{ name: 'nums', type: 'int[]' }], ret: 'bool' },
  fromInput: (x) => [x.nums],
  ref: canJumpRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 1e4) return '1 ≤ n ≤ 10⁴';
    if (nums.some((v) => !isInt(v, 0, 1e5))) return '0 ≤ nums[i] ≤ 10⁵';
    return null;
  },
  cases: [
    { args: [[0]], note: 'single cell: already at the end' },
    { args: [[1, 0]], note: 'exactly enough to reach the end' },
    { args: [[0, 1]], note: 'stuck at the start' },
    { args: [[2, 0, 0]], note: 'last index is a 0 — landing on it is fine' },
    { args: [[2, 5, 0, 0]], note: 'jumping as far as possible lands on a 0; a shorter jump works' },
    { args: [[3, 0, 0, 0, 1]], note: 'blocked just before the end' },
    { args: [[1, 1, 0, 1]], note: 'zero in the middle blocks' },
    { args: [[4, 0, 0, 0, 0]], note: 'one jump to the exact end over zeros' },
    { args: [[100000, 0, 0]], note: 'huge jump far past the end' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(2, 200);
    const hi = r.pick([1, 2, 3, 5]);
    const nums = r.ints(n, 0, hi);
    if (r.bool(0.2)) nums[r.int(0, n - 1)] = r.int(0, 1e5);
    return [nums];
  },
  stress: [
    { note: 'n = 10⁴ all ones, reachable', make: () => [Array(1e4).fill(1)] },
    {
      note: 'n = 10⁴, blocked near the end',
      make: (r) => {
        const nums = r.ints(1e4, 1, 3);
        for (let k = 9990; k < 1e4; k++) nums[k] = 0;
        nums[9989] = 1;
        return [nums];
      },
    },
  ],
  mutants: [
    {
      name: 'always takes the longest jump from the current cell',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let i = 0;
        while (i < nums.length - 1) {
          if (nums[i] === 0) return false;
          i += nums[i];
        }
        return true;
      },
    },
    {
      name: 'strict > when moving the goal (needs to overshoot)',
      kind: 'boundary',
      fn: (nums: number[]) => {
        let goal = nums.length - 1;
        for (let i = nums.length - 2; i >= 0; i--) if (i + nums[i] > goal) goal = i;
        return goal === 0;
      },
    },
    {
      name: 'max reach over all cells, ignoring cells that cannot be reached',
      kind: 'logic',
      fn: (nums: number[]) => {
        let reach = 0;
        for (let i = 0; i < nums.length; i++) reach = Math.max(reach, i + nums[i]);
        return reach >= nums.length - 1;
      },
    },
    {
      name: 'any 0 before the end means false',
      kind: 'logic',
      fn: (nums: number[]) => !nums.slice(0, -1).includes(0),
    },
  ],
};

// ---------------------------------------------------------------------------- jump-game-ii

const jumpRef = (nums: number[]) => {
  let jumps = 0;
  let end = 0;
  let far = 0;
  for (let i = 0; i < nums.length - 1; i++) {
    far = Math.max(far, i + nums[i]);
    if (i === end) {
      jumps++;
      end = far;
    }
  }
  return jumps;
};

const genReachable = (r: Rng, n: number, hi: number, zeroP: number) => {
  const nums = Array.from({ length: n }, () => (r.bool(zeroP) ? 0 : r.int(1, hi)));
  let reach = 0;
  for (let i = 0; i < n - 1; i++) {
    if (reach === i && nums[i] === 0) nums[i] = r.int(1, hi);
    reach = Math.max(reach, i + nums[i]);
  }
  return nums;
};

const jumpGameII: JudgeSpec = {
  id: 'jump-game-ii',
  sig: { kind: 'fn', fn: 'jump', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: jumpRef,
  validate: (nums: number[]) => {
    if (!Array.isArray(nums) || nums.length < 1 || nums.length > 1e4) return '1 ≤ n ≤ 10⁴';
    if (nums.some((v) => !isInt(v, 0, 1000))) return '0 ≤ nums[i] ≤ 1000';
    if (!canJumpRef(nums)) return 'the last index is reachable';
    return null;
  },
  cases: [
    { args: [[0]], note: 'single cell needs 0 jumps' },
    { args: [[1, 2]], note: 'one jump' },
    { args: [[3, 1, 1, 1]], note: 'first jump lands exactly on the end' },
    { args: [[2, 3, 1, 1, 4]], note: 'jumping the farthest from 0 is worse than a short jump' },
    { args: [[4, 1, 1, 3, 1, 1, 1]], note: 'farthest single jump lands on a weak cell' },
    { args: [[1, 1, 1, 1]], note: 'one step at a time' },
    { args: [[5, 9, 3, 2, 1, 0, 2, 3, 3, 1, 0, 0]], note: 'must pick the cell with the best reach, not the largest value' },
    { args: [[1000, 1, 2]], note: 'big first jump covers everything' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 8) : r.int(2, 200);
    return [genReachable(r, n, r.pick([2, 3, 5, 10]), r.pick([0, 0.1, 0.2]))];
  },
  stress: [
    { note: 'n = 10⁴ all ones', make: () => [Array(1e4).fill(1)] },
    { note: 'n = 10⁴ random jumps up to 1000', make: (r) => [genReachable(r, 1e4, 1000, 0.1)] },
  ],
  mutants: [
    {
      name: 'always takes the farthest single jump from the current cell',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let i = 0;
        let jumps = 0;
        while (i < nums.length - 1) {
          if (nums[i] === 0) return -1;
          i += nums[i];
          jumps++;
        }
        return jumps;
      },
    },
    {
      name: 'loop includes the last index (extra jump when a window ends there)',
      kind: 'off-by-one',
      fn: (nums: number[]) => {
        let jumps = 0;
        let end = 0;
        let far = 0;
        for (let i = 0; i < nums.length; i++) {
          far = Math.max(far, i + nums[i]);
          if (i === end) {
            jumps++;
            end = far;
          }
        }
        return jumps;
      },
    },
    {
      name: 'jumps to the reachable cell with the largest value (not the largest reach)',
      kind: 'greedy',
      fn: (nums: number[]) => {
        let i = 0;
        let jumps = 0;
        const n = nums.length;
        while (i < n - 1) {
          jumps++;
          if (i + nums[i] >= n - 1) break;
          let best = i + 1;
          for (let j = i + 1; j <= i + nums[i]; j++) if (nums[j] > nums[best]) best = j;
          if (best === i) return -1;
          i = best;
        }
        return jumps;
      },
    },
    {
      name: 'counts a jump every time the reach improves',
      kind: 'logic',
      fn: (nums: number[]) => {
        let jumps = 0;
        let far = 0;
        for (let i = 0; i < nums.length - 1 && far < nums.length - 1; i++) {
          if (i + nums[i] > far) {
            far = i + nums[i];
            jumps++;
          }
        }
        return jumps;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- gas-station

/** Number of valid starting stations (O(n) using prefix sums). */
const validStarts = (gas: number[], cost: number[]) => {
  const n = gas.length;
  const P = [0];
  for (let i = 0; i < n; i++) P.push(P[i] + gas[i] - cost[i]);
  const T = P[n];
  if (T < 0) return [];
  const sufMin = Array(n + 1).fill(Infinity);
  for (let k = n; k >= 1; k--) sufMin[k - 1] = Math.min(sufMin[k] ?? Infinity, P[k]);
  // sufMin[s] = min(P[s+1..n])
  const out: number[] = [];
  let preMin = Infinity; // min(P[1..s])
  for (let s = 0; s < n; s++) {
    if (s >= 1) preMin = Math.min(preMin, P[s]);
    if (P[s] <= sufMin[s] && P[s] <= T + preMin) out.push(s);
  }
  return out;
};

const gasRef = (gas: number[], cost: number[]) => {
  let total = 0;
  let tank = 0;
  let start = 0;
  for (let i = 0; i < gas.length; i++) {
    total += gas[i] - cost[i];
    tank += gas[i] - cost[i];
    if (tank < 0) {
      tank = 0;
      start = i + 1;
    }
  }
  return total < 0 ? -1 : start;
};

const gasStation: JudgeSpec = {
  id: 'gas-station',
  sig: { kind: 'fn', fn: 'canCompleteCircuit', params: [{ name: 'gas', type: 'int[]' }, { name: 'cost', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.gas, x.cost],
  ref: (gas: number[], cost: number[]) => {
    const v = validStarts(gas, cost);
    return v.length ? v[0] : -1;
  },
  validate: (gas: number[], cost: number[]) => {
    if (!Array.isArray(gas) || !Array.isArray(cost) || gas.length !== cost.length) return 'gas.length == cost.length';
    if (gas.length < 1 || gas.length > 1e5) return '1 ≤ n ≤ 10⁵';
    if (gas.some((v) => !isInt(v, 0, 1e4)) || cost.some((v) => !isInt(v, 0, 1e4))) return '0 ≤ gas[i], cost[i] ≤ 10⁴';
    const v = validStarts(gas, cost);
    if (v.length > 1) return 'if a solution exists, it is unique';
    if (v.length && gasRef(gas, cost) !== v[0]) return 'internal: reference mismatch';
    return null;
  },
  cases: [
    { args: [[5], [4]], note: 'single station, enough gas' },
    { args: [[3], [4]], note: 'single station, not enough gas' },
    { args: [[2, 0], [1, 1]], note: 'tank hits exactly 0 at the last station — still valid from 0' },
    { args: [[0, 2], [1, 1]], note: 'answer is the last station (wraps around)' },
    { args: [[1, 2, 3, 4, 5], [3, 4, 5, 1, 2]], note: 'fails one by one until a late start' },
    { args: [[4, 0, 0], [1, 2, 2]], note: 'total is short by one' },
    { args: [[0, 0, 7, 0], [2, 2, 1, 2]], note: 'start in the middle, total exactly enough' },
    { args: [[3, 1, 1], [1, 2, 2]], note: 'start at 0 when the tank only dips later' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 6) : r.int(2, 150);
    const hi = r.pick([3, 10, 1e4]);
    for (;;) {
      const gas = r.ints(n, 0, hi);
      const cost = r.ints(n, 0, hi);
      if (r.bool(0.5)) {
        // nudge towards a feasible trip
        let d = cost.reduce((a, b) => a + b, 0) - gas.reduce((a, b) => a + b, 0);
        for (let k = 0; d > 0 && k < 4 * n; k++) {
          const j = r.int(0, n - 1);
          const add = Math.min(d, hi - gas[j]);
          gas[j] += add;
          d -= add;
        }
      }
      if (gasStation.validate(gas, cost) === null) return [gas, cost];
    }
  },
  stress: [
    {
      note: 'n = 10⁵: every early start survives a long way before failing; the answer is the last station',
      make: (r) => {
        const n = 1e5;
        const K = 1e4 - 1;
        const m = n - 1 - K;
        const gas: number[] = [];
        const cost: number[] = [];
        for (let i = 0; i < n; i++) {
          if (i < m) {
            const c = r.int(0, 1e4);
            gas.push(c);
            cost.push(c);
          } else if (i < n - 1) {
            const c = r.int(0, 1e4 - 1);
            gas.push(c);
            cost.push(c + 1);
          } else {
            gas.push(K);
            cost.push(0);
          }
        }
        return [gas, cost];
      },
    },
    {
      note: 'n = 10⁵, total short by one (no answer)',
      make: (r) => {
        const gas = r.ints(1e5, 0, 9999);
        const cost = [...gas];
        cost[r.int(0, 1e5 - 1)]++;
        return [gas, cost];
      },
    },
  ],
  mutants: [
    {
      name: 'never checks the total, so never returns -1',
      kind: 'edge',
      fn: (gas: number[], cost: number[]) => {
        let tank = 0;
        let start = 0;
        for (let i = 0; i < gas.length; i++) {
          tank += gas[i] - cost[i];
          if (tank < 0) {
            tank = 0;
            start = i + 1;
          }
        }
        return start >= gas.length ? 0 : start;
      },
    },
    {
      name: 'restarts at the failing station i instead of i + 1',
      kind: 'off-by-one',
      fn: (gas: number[], cost: number[]) => {
        let total = 0;
        let tank = 0;
        let start = 0;
        for (let i = 0; i < gas.length; i++) {
          total += gas[i] - cost[i];
          tank += gas[i] - cost[i];
          if (tank < 0) {
            tank = 0;
            start = i;
          }
        }
        return total < 0 ? -1 : start;
      },
    },
    {
      name: 'restarts when the tank is empty (<= 0 instead of < 0)',
      kind: 'boundary',
      fn: (gas: number[], cost: number[]) => {
        let total = 0;
        let tank = 0;
        let start = 0;
        for (let i = 0; i < gas.length; i++) {
          total += gas[i] - cost[i];
          tank += gas[i] - cost[i];
          if (tank <= 0) {
            tank = 0;
            start = i + 1;
          }
        }
        return total < 0 ? -1 : start;
      },
    },
    {
      name: 'simulates the trip from every start (O(n²))',
      kind: 'slow',
      fn: (gas: number[], cost: number[]) => {
        const n = gas.length;
        for (let s = 0; s < n; s++) {
          let tank = 0;
          let ok = true;
          for (let k = 0; k < n; k++) {
            const j = (s + k) % n;
            tank += gas[j] - cost[j];
            if (tank < 0) {
              ok = false;
              break;
            }
          }
          if (ok) return s;
        }
        return -1;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- hand-of-straights

const straightsRef = (hand: number[], g: number) => {
  if (hand.length % g) return false;
  const cnt = new Map<number, number>();
  for (const v of hand) cnt.set(v, (cnt.get(v) ?? 0) + 1);
  const keys = [...cnt.keys()].sort((a, b) => a - b);
  for (const k of keys) {
    const c = cnt.get(k)!;
    if (c === 0) continue;
    for (let v = k; v < k + g; v++) {
      const have = cnt.get(v) ?? 0;
      if (have < c) return false;
      cnt.set(v, have - c);
    }
  }
  return true;
};

const genHand = (r: Rng, groups: number, g: number, base: number, spread: number) => {
  const hand: number[] = [];
  for (let k = 0; k < groups; k++) {
    const s = base + r.int(0, spread);
    for (let v = s; v < s + g; v++) hand.push(v);
  }
  return r.shuffle(hand);
};

const handOfStraights: JudgeSpec = {
  id: 'hand-of-straights',
  sig: { kind: 'fn', fn: 'isNStraightHand', params: [{ name: 'hand', type: 'int[]' }, { name: 'groupSize', type: 'int' }], ret: 'bool' },
  fromInput: (x) => [x.hand, x.groupSize],
  ref: straightsRef,
  validate: (hand: number[], g: number) => {
    if (!Array.isArray(hand) || hand.length < 1 || hand.length > 1e4) return '1 ≤ hand.length ≤ 10⁴';
    if (hand.some((v) => !isInt(v, 0, 1e9))) return '0 ≤ hand[i] ≤ 10⁹';
    if (!isInt(g, 1, hand.length)) return '1 ≤ groupSize ≤ hand.length';
    return null;
  },
  cases: [
    { args: [[2, 1, 3], 3], note: 'unsorted input: must start each group at the smallest card' },
    { args: [[1, 1, 2, 2, 3, 3], 3], note: 'duplicates form two parallel groups' },
    { args: [[1, 1, 2, 3, 3, 4], 3], note: 'duplicates that leave a gap' },
    { args: [[1, 2, 3, 4, 5, 6], 2], note: 'groups of two' },
    { args: [[5, 3, 9], 1], note: 'groupSize 1 is always true' },
    { args: [[1, 2, 3, 4, 5], 4], note: 'size not divisible by groupSize' },
    { args: [[1, 2, 4, 5, 6, 7], 3], note: 'missing value in the first group' },
    { args: [[3, 4, 5, 1, 2, 3], 3], note: 'a duplicate shared by two groups' },
    { args: [[999999998, 999999999, 1000000000, 0, 1, 2], 3], note: 'values near 10⁹ and 0' },
    { args: [[1, 2, 3, 2, 3, 4, 3, 4, 5], 3], note: 'overlapping staircases' },
  ],
  gen: (r, i) => {
    const g = i < 40 ? r.int(1, 4) : r.int(1, 6);
    const groups = i < 40 ? r.int(1, 3) : r.int(1, 25);
    const base = r.pick([0, 5, 1e9 - 30]);
    const hand = genHand(r, groups, g, base, r.pick([2, 5, 20]));
    const mode = r.int(0, 3);
    if (mode === 1) hand[r.int(0, hand.length - 1)] += r.pick([-1, 1]);
    if (mode === 2 && hand.length > 1) hand.splice(r.int(0, hand.length - 1), 1);
    for (let k = 0; k < hand.length; k++) hand[k] = Math.min(1e9, Math.max(0, hand[k]));
    return [hand, Math.min(g, hand.length)];
  },
  stress: [
    { note: 'n = 10⁴, groupSize 100, many duplicates', make: (r) => [genHand(r, 100, 100, 1000, 50), 100] },
    { note: 'n = 10⁴, groupSize 2, spread values', make: (r) => [genHand(r, 5000, 2, 0, 1e9 - 2), 2] },
  ],
  mutants: [
    {
      name: 'starts groups from cards in input order, not from the smallest card',
      kind: 'greedy',
      fn: (hand: number[], g: number) => {
        if (hand.length % g) return false;
        const cnt = new Map<number, number>();
        for (const v of hand) cnt.set(v, (cnt.get(v) ?? 0) + 1);
        for (const h of hand) {
          if (!cnt.get(h)) continue;
          for (let v = h; v < h + g; v++) {
            if (!cnt.get(v)) return false;
            cnt.set(v, cnt.get(v)! - 1);
          }
        }
        return true;
      },
    },
    {
      name: 'ignores duplicates (works on distinct values)',
      kind: 'duplicate',
      fn: (hand: number[], g: number) => {
        if (hand.length % g) return false;
        const vals = [...new Set(hand)].sort((a, b) => a - b);
        let run = 1;
        for (let k = 1; k < vals.length; k++) {
          if (vals[k] === vals[k - 1] + 1) run++;
          else {
            if (run % g) return false;
            run = 1;
          }
        }
        return run % g === 0;
      },
    },
    {
      name: 'checks sorted chunks of size groupSize are consecutive',
      kind: 'logic',
      fn: (hand: number[], g: number) => {
        if (hand.length % g) return false;
        const s = [...hand].sort((a, b) => a - b);
        for (let k = 0; k < s.length; k += g) for (let j = 1; j < g; j++) if (s[k + j] !== s[k + j - 1] + 1) return false;
        return true;
      },
    },
    {
      name: 'each group only checks groupSize - 1 cards',
      kind: 'off-by-one',
      fn: (hand: number[], g: number) => {
        if (hand.length % g) return false;
        const cnt = new Map<number, number>();
        for (const v of hand) cnt.set(v, (cnt.get(v) ?? 0) + 1);
        const keys = [...cnt.keys()].sort((a, b) => a - b);
        for (const k of keys) {
          const c = cnt.get(k)!;
          if (c <= 0) continue;
          for (let v = k; v < k + g - 1; v++) {
            const have = cnt.get(v) ?? 0;
            if (have < c) return false;
            cnt.set(v, have - c);
          }
        }
        return true;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- merge-triplets-to-form-target-triplet

const mergeTripletsRef = (ts: number[][], t: number[]) => {
  const good = [false, false, false];
  for (const x of ts) {
    if (x[0] > t[0] || x[1] > t[1] || x[2] > t[2]) continue;
    for (let k = 0; k < 3; k++) if (x[k] === t[k]) good[k] = true;
  }
  return good.every(Boolean);
};

const mergeTriplets: JudgeSpec = {
  id: 'merge-triplets-to-form-target-triplet',
  sig: { kind: 'fn', fn: 'mergeTriplets', params: [{ name: 'triplets', type: 'int[][]' }, { name: 'target', type: 'int[]' }], ret: 'bool' },
  fromInput: (x) => [x.triplets, x.target],
  ref: mergeTripletsRef,
  validate: (ts: number[][], t: number[]) => {
    if (!Array.isArray(ts) || ts.length < 1 || ts.length > 1e5) return '1 ≤ triplets.length ≤ 10⁵';
    if (!Array.isArray(t) || t.length !== 3 || ts.some((x) => !Array.isArray(x) || x.length !== 3)) return 'triplets have length 3';
    if ([...ts.flat(), ...t].some((v) => !isInt(v, 1, 1000))) return '1 ≤ values ≤ 1000';
    return null;
  },
  cases: [
    { args: [[[2, 7, 5]], [2, 7, 5]], note: 'a single triplet equal to the target' },
    { args: [[[2, 7, 6], [1, 1, 5]], [2, 7, 5]], note: 'a triplet that matches two components but overshoots the third is unusable' },
    { args: [[[2, 1, 1], [1, 7, 1], [1, 1, 5]], [2, 7, 5]], note: 'needs three triplets, one per component' },
    { args: [[[2, 7, 5], [3, 1, 1]], [2, 7, 5]], note: 'an overshooting triplet must just be skipped' },
    { args: [[[1, 1, 1]], [2, 2, 2]], note: 'all components too small' },
    { args: [[[2, 3, 4], [2, 3, 5]], [2, 3, 4]], note: 'last component only exceeds the target' },
    { args: [[[1000, 1000, 1000], [1, 1, 1]], [1, 1, 1]], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 5) : r.int(1, 60);
    const hi = r.pick([3, 5, 1000]);
    const t = r.ints(3, 1, hi);
    const ts = Array.from({ length: n }, () => (r.bool(0.4) ? t.map((v) => Math.max(1, Math.min(hi, v + r.int(-2, r.pick([0, 1]))))) : r.ints(3, 1, hi)));
    return [ts, t];
  },
  stress: [
    {
      note: '10⁵ triplets, the matching ones near the end',
      make: (r) => {
        const ts = Array.from({ length: 1e5 }, () => [r.int(1, 500), r.int(1, 500), r.int(1, 500)]);
        ts[99997] = [999, 1, 1];
        ts[99998] = [1, 999, 1];
        ts[99999] = [1, 1, 999];
        return [ts, [999, 999, 999]];
      },
    },
  ],
  mutants: [
    {
      name: 'does not skip triplets that overshoot the target',
      kind: 'logic',
      fn: (ts: number[][], t: number[]) => {
        const good = new Set<number>();
        for (const x of ts) for (let k = 0; k < 3; k++) if (x[k] === t[k]) good.add(k);
        return good.size === 3;
      },
    },
    {
      name: 'only accepts a single triplet equal to the target',
      kind: 'logic',
      fn: (ts: number[][], t: number[]) => ts.some((x) => x[0] === t[0] && x[1] === t[1] && x[2] === t[2]),
    },
    {
      name: 'skips with >= instead of > (drops matching triplets)',
      kind: 'boundary',
      fn: (ts: number[][], t: number[]) => {
        const good = new Set<number>();
        for (const x of ts) {
          if (x[0] >= t[0] || x[1] >= t[1] || x[2] >= t[2]) continue;
          for (let k = 0; k < 3; k++) if (x[k] === t[k]) good.add(k);
        }
        return good.size === 3;
      },
    },
    {
      name: 'overshoot check forgets the third component',
      kind: 'logic',
      fn: (ts: number[][], t: number[]) => {
        const good = new Set<number>();
        for (const x of ts) {
          if (x[0] > t[0] || x[1] > t[1]) continue;
          for (let k = 0; k < 3; k++) if (x[k] === t[k]) good.add(k);
        }
        return good.size === 3;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- partition-labels

const partitionLabels: JudgeSpec = {
  id: 'partition-labels',
  sig: { kind: 'fn', fn: 'partitionLabels', params: [{ name: 's', type: 'string' }], ret: 'List<int>' },
  fromInput: (x) => [x.s],
  ref: (s: string) => {
    const last: Record<string, number> = {};
    for (let i = 0; i < s.length; i++) last[s[i]] = i;
    const out: number[] = [];
    let start = 0;
    let end = 0;
    for (let i = 0; i < s.length; i++) {
      end = Math.max(end, last[s[i]]);
      if (i === end) {
        out.push(end - start + 1);
        start = i + 1;
      }
    }
    return out;
  },
  validate: (s: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 500) return '1 ≤ s.length ≤ 500';
    if (!/^[a-z]+$/.test(s)) return 'lowercase letters only';
    return null;
  },
  cases: [
    { args: ['a'], note: 'single letter' },
    { args: ['aaaa'], note: 'one repeated letter' },
    { args: ['abac'], note: 'a later letter extends the first part' },
    { args: ['abcba'], note: 'nested letters inside one part' },
    { args: ['abacbd'], note: 'reach is extended by a letter seen in the middle' },
    { args: ['abcab'], note: 'reach jumps forward then the part ends' },
    { args: ['zyxwz'], note: 'last letter repeats the first' },
    { args: ['abcdefghijklmnopqrstuvwxyz'], note: 'all distinct' },
  ],
  gen: (r, i) => {
    const n = i < 35 ? r.size(1, 10) : r.int(1, 120);
    const alpha = 'abcdefghijklmnopqrstuvwxyz'.slice(0, r.pick([2, 3, 5, 26]));
    if (r.bool(0.4)) {
      // concatenate blocks over disjoint alphabets to get several parts
      const letters = r.shuffle('abcdefghijklmnopqrstuvwxyz'.split(''));
      let s = '';
      let p = 0;
      while (s.length < n && p < 26) {
        const k = r.int(1, 3);
        const blk = letters.slice(p, p + k).join('');
        p += k;
        if (!blk) break;
        s += r.str(r.int(1, 6), blk);
      }
      return [s.slice(0, 500) || 'a'];
    }
    return [r.str(n, alpha)];
  },
  stress: [
    { note: 'n = 500 random letters', make: (r) => [r.str(500)] },
    { note: 'n = 500 many small parts', make: (r) => [Array.from({ length: 50 }, (_, k) => r.str(10, String.fromCharCode(97 + (k % 26)))).join('')] },
  ],
  mutants: [
    {
      name: 'cuts when the current letter does not appear again (no running max)',
      kind: 'logic',
      fn: (s: string) => {
        const last: Record<string, number> = {};
        for (let i = 0; i < s.length; i++) last[s[i]] = i;
        const out: number[] = [];
        let start = 0;
        for (let i = 0; i < s.length; i++) {
          if (last[s[i]] === i) {
            out.push(i - start + 1);
            start = i + 1;
          }
        }
        return out;
      },
    },
    {
      name: 'end = last[c] instead of max(end, last[c])',
      kind: 'logic',
      fn: (s: string) => {
        const last: Record<string, number> = {};
        for (let i = 0; i < s.length; i++) last[s[i]] = i;
        const out: number[] = [];
        let start = 0;
        let end = 0;
        for (let i = 0; i < s.length; i++) {
          end = last[s[i]];
          if (i === end) {
            out.push(end - start + 1);
            start = i + 1;
          }
        }
        return out;
      },
    },
    {
      name: 'part length end - start (off by one)',
      kind: 'off-by-one',
      fn: (s: string) => {
        const last: Record<string, number> = {};
        for (let i = 0; i < s.length; i++) last[s[i]] = i;
        const out: number[] = [];
        let start = 0;
        let end = 0;
        for (let i = 0; i < s.length; i++) {
          end = Math.max(end, last[s[i]]);
          if (i === end) {
            out.push(end - start);
            start = i;
          }
        }
        return out;
      },
    },
  ],
};

// ---------------------------------------------------------------------------- valid-parenthesis-string

const validParenString: JudgeSpec = {
  id: 'valid-parenthesis-string',
  sig: { kind: 'fn', fn: 'checkValidString', params: [{ name: 's', type: 'string' }], ret: 'bool' },
  fromInput: (x) => [x.s],
  ref: (s: string) => {
    // set of reachable open counts
    let can = new Set<number>([0]);
    for (const c of s) {
      const nxt = new Set<number>();
      for (const k of can) {
        if (c === '(' || c === '*') nxt.add(k + 1);
        if ((c === ')' || c === '*') && k > 0) nxt.add(k - 1);
        if (c === '*') nxt.add(k);
      }
      can = nxt;
    }
    return can.has(0);
  },
  validate: (s: string) => {
    if (typeof s !== 'string' || s.length < 1 || s.length > 100) return '1 ≤ s.length ≤ 100';
    if (!/^[()*]+$/.test(s)) return "s[i] is '(', ')' or '*'";
    return null;
  },
  cases: [
    { args: [')('], note: 'right counts, wrong order' },
    { args: ['*('], note: 'star before an open cannot close it' },
    { args: ['(*'], note: 'star closes the open' },
    { args: ['*)'], note: 'star opens for the close' },
    { args: ['(('], note: 'leftover opens' },
    { args: ['*'], note: 'single star is empty' },
    { args: ['(*)('], note: 'trailing open with nothing after it' },
    { args: ['((*)'], note: 'one star must close an open' },
    { args: ['(*))'], note: 'star acts as an open' },
    { args: ['**))('], note: 'stars cover closes but the last open is unmatched' },
    { args: ['(((((*(()((((*((**(((()()*)()()()*((((**)()*)()))))))))'], note: 'long mixed string' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 100);
    const pOpen = r.pick([0.33, 0.45, 0.5]);
    const pStar = r.pick([0.1, 0.3, 0.5]);
    let s = '';
    for (let k = 0; k < n; k++) {
      const x = r.next();
      s += x < pStar ? '*' : x < pStar + (1 - pStar) * pOpen ? '(' : ')';
    }
    return [s];
  },
  stress: [{ note: 'n = 100', make: (r) => ['('.repeat(30) + r.str(40, '()**') + ')'.repeat(30)] }],
  mutants: [
    {
      name: 'treats every star as empty',
      kind: 'logic',
      fn: (s: string) => {
        let bal = 0;
        for (const c of s) {
          if (c === '(') bal++;
          else if (c === ')' && --bal < 0) return false;
        }
        return bal === 0;
      },
    },
    {
      name: 'only compares counts (ignores order)',
      kind: 'logic',
      fn: (s: string) => {
        const o = [...s].filter((c) => c === '(').length;
        const c = [...s].filter((x) => x === ')').length;
        const st = s.length - o - c;
        return Math.abs(o - c) <= st;
      },
    },
    {
      name: 'does not clamp the minimum open count at 0',
      kind: 'boundary',
      fn: (s: string) => {
        let lo = 0;
        let hi = 0;
        for (const c of s) {
          if (c === '(') {
            lo++;
            hi++;
          } else if (c === ')') {
            lo--;
            hi--;
          } else {
            lo--;
            hi++;
          }
          if (hi < 0) return false;
        }
        return lo === 0;
      },
    },
    {
      name: 'matches leftover opens with any star, ignoring positions',
      kind: 'logic',
      fn: (s: string) => {
        let opens = 0;
        let stars = 0;
        for (const c of s) {
          if (c === '(') opens++;
          else if (c === '*') stars++;
          else if (opens > 0) opens--;
          else if (stars > 0) stars--;
          else return false;
        }
        return opens <= stars;
      },
    },
  ],
};

export const specs: JudgeSpec[] = [maxSubArray, jumpGame, jumpGameII, gasStation, handOfStraights, mergeTriplets, partitionLabels, validParenString];
