// Judge specs for Linked List. See judge/specs/AUTHORING.md.

import type { JudgeSpec } from '../types.ts';
import { designOps, type Rng } from '../rng.ts';

const inRange = (xs: number[], lo: number, hi: number) => xs.every((v) => Number.isInteger(v) && v >= lo && v <= hi);

const reverseList: JudgeSpec = {
  id: 'reverse-linked-list',
  sig: { kind: 'fn', fn: 'reverseList', params: [{ name: 'head', type: 'ListNode' }], ret: 'ListNode' },
  fromInput: (x) => [x.values],
  ref: (a: number[]) => [...a].reverse(),
  validate: (a: number[]) => (a.length > 5000 ? '0 ≤ n ≤ 5000' : inRange(a, -5000, 5000) ? null : '-5000 ≤ val ≤ 5000'),
  cases: [
    { args: [[]], note: 'empty list' },
    { args: [[7]], note: 'single node' },
    { args: [[1, 2]], note: 'two nodes' },
    { args: [[4, 4, 4]], note: 'all equal values' },
    { args: [[-5000, 0, 5000]], note: 'extreme values' },
  ],
  gen: (r, i) => [r.ints(i < 40 ? r.size(0, 6) : r.int(0, 300), -5000, 5000)],
  stress: [{ note: 'n = 5000', make: (r) => [r.ints(5000, -5000, 5000)] }],
  mutants: [
    { name: 'returns curr instead of prev (always empty)', kind: 'logic', fn: () => [] },
    { name: 'loses the head node (loop starts at head.next)', kind: 'off-by-one', fn: (a: number[]) => [...a].slice(1).reverse() },
    { name: 'forgets to detach the old head (keeps the tail link)', kind: 'edge', fn: (a: number[]) => (a.length > 1 ? [...[...a].reverse(), a[1]] : [...a]) },
    { name: 'only swaps the first and last values', kind: 'logic', fn: (a: number[]) => (a.length > 1 ? [a[a.length - 1], ...a.slice(1, -1), a[0]] : [...a]) },
  ],
};

const hasCycle: JudgeSpec = {
  id: 'linked-list-cycle',
  sig: { kind: 'fn', fn: 'hasCycle', params: [{ name: 'head', type: 'CycleList' }], ret: 'bool' },
  fromInput: (x) => [[x.values, x.pos]],
  ref: ([vals, pos]: [number[], number]) => vals.length > 0 && pos >= 0,
  validate: ([vals, pos]: [number[], number]) => {
    if (vals.length > 1e4) return '0 ≤ n ≤ 10⁴';
    if (!inRange(vals, -1e5, 1e5)) return '-10⁵ ≤ val ≤ 10⁵';
    return pos === -1 || (Number.isInteger(pos) && pos >= 0 && pos < vals.length) ? null : 'pos is -1 or a valid index';
  },
  cases: [
    { args: [[[], -1]], note: 'empty list' },
    { args: [[[1], -1]], note: 'single node, no cycle' },
    { args: [[[1], 0]], note: 'single node pointing to itself' },
    { args: [[[1, 2], 0]], note: 'two-node cycle' },
    { args: [[[1, 2], -1]], note: 'two nodes, no cycle (fast.next is null)' },
    { args: [[[1, 2, 3], -1]], note: 'odd length, no cycle (fast becomes null)' },
    { args: [[[5, 5, 5, 5], -1]], note: 'repeated values but no cycle' },
    { args: [[[1, 2, 3, 4, 5], 4]], note: 'tail points to itself' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 6) : r.int(1, 200);
    const vals = r.ints(n, r.bool() ? -3 : -1e5, r.bool() ? 3 : 1e5);
    return [[vals, n && r.bool() ? r.int(0, n - 1) : -1]];
  },
  stress: [
    { note: 'n = 10⁴, cycle back to the head', make: (r) => [[r.ints(1e4, -1e5, 1e5), 0]] },
    { note: 'n = 10⁴, no cycle', make: (r) => [[r.ints(1e4, -1e5, 1e5), -1]] },
  ],
  mutants: [
    { name: 'detects a repeated value instead of a repeated node', kind: 'duplicate', fn: ([v, p]: [number[], number]) => (v.length > 0 && p >= 0) || new Set(v).size < v.length },
    { name: 'only checks whether the head links back to itself', kind: 'edge', fn: ([v, p]: [number[], number]) => v.length > 0 && p === 0 },
    { name: 'only detects a self-loop on the last node', kind: 'logic', fn: ([v, p]: [number[], number]) => v.length > 0 && p === v.length - 1 },
    { name: 'misses cycles in lists shorter than 3 nodes', kind: 'boundary', fn: ([v, p]: [number[], number]) => v.length >= 3 && p >= 0 },
  ],
};

type RL = [number, number | null][];
const copyRandom: JudgeSpec = {
  id: 'copy-list-with-random-pointer',
  sig: { kind: 'fn', fn: 'copyRandomList', params: [{ name: 'head', type: 'RandomList' }], ret: 'RandomList' },
  fromInput: (x) => [x.nodes],
  ref: (nodes: RL) => nodes.map(([v, r]) => [v, r]),
  validate: (nodes: RL) => {
    if (nodes.length > 1000) return '0 ≤ n ≤ 1000';
    for (const [v, r] of nodes) {
      if (!Number.isInteger(v) || v < -1e4 || v > 1e4) return '-10⁴ ≤ val ≤ 10⁴';
      if (r !== null && !(Number.isInteger(r) && r >= 0 && r < nodes.length)) return 'random is null or a valid index';
    }
    return null;
  },
  cases: [
    { args: [[]], note: 'empty list' },
    { args: [[[1, null]]], note: 'single node, random = null' },
    { args: [[[1, 0]]], note: 'single node pointing to itself' },
    { args: [[[3, null], [3, 0], [3, null]]], note: 'equal values: links must follow nodes, not values' },
    { args: [[[1, 1], [2, 1]]], note: 'random pointers to the last node' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(0, 6) : r.int(1, 120);
    const small = r.bool();
    return [Array.from({ length: n }, () => [small ? r.int(1, 3) : r.int(-1e4, 1e4), r.bool(0.3) ? null : r.int(0, n - 1)])];
  },
  stress: [{ note: 'n = 1000', make: (r) => [Array.from({ length: 1000 }, () => [r.int(-1e4, 1e4), r.bool(0.1) ? null : r.int(0, 999)])] }],
  mutants: [
    { name: 'random points to the first node with the same value', kind: 'duplicate', fn: (n: RL) => n.map(([v, r]) => [v, r === null ? null : n.findIndex((x) => x[0] === n[r][0])]) },
    { name: 'drops random pointers', kind: 'logic', fn: (n: RL) => n.map(([v]) => [v, null]) },
    { name: 'random pointers shifted by one node', kind: 'off-by-one', fn: (n: RL) => n.map(([v, r]) => [v, r === null ? null : Math.min(r + 1, n.length - 1)]) },
    { name: 'loses the last node', kind: 'boundary', fn: (n: RL) => n.slice(0, -1).map(([v, r]) => [v, r === null || r >= n.length - 1 ? null : r]) },
  ],
};

// ---------------------------------------------------------------- LRU cache (design)

type Ops = [string[], unknown[][]];
function lruRun([ops, args]: Ops, opts: { getRefreshes?: boolean; updateRefreshes?: boolean; evictOnUpdate?: boolean; capPlus?: number; fifo?: boolean } = {}) {
  const o = { getRefreshes: true, updateRefreshes: true, evictOnUpdate: false, capPlus: 0, fifo: false, ...opts };
  const cap = (args[0][0] as number) + o.capPlus;
  const m = new Map<number, number>();
  const out: (number | null)[] = [null];
  for (let k = 1; k < ops.length; k++) {
    const [key, val] = args[k] as number[];
    if (ops[k] === 'get') {
      if (!m.has(key)) out.push(-1);
      else {
        const v = m.get(key)!;
        if (o.getRefreshes && !o.fifo) {
          m.delete(key);
          m.set(key, v);
        }
        out.push(v);
      }
    } else {
      if (m.has(key)) {
        if (o.evictOnUpdate && m.size >= cap) m.delete(m.keys().next().value!);
        if (o.updateRefreshes && !o.fifo) m.delete(key);
        m.set(key, val);
      } else {
        if (m.size >= cap) m.delete(m.keys().next().value!);
        m.set(key, val);
      }
      out.push(null);
    }
  }
  return out;
}

function lruOps(r: { int: (a: number, b: number) => number; bool: (p?: number) => boolean }, n: number, cap: number, keys: number): Ops {
  const calls: [string, ...unknown[]][] = [];
  for (let i = 0; i < n; i++) {
    const key = r.int(0, keys);
    calls.push(r.bool(0.5) ? ['get', key] : ['put', key, r.int(0, 1e5)]);
  }
  return designOps('LRUCache', [cap], calls);
}

const lru: JudgeSpec = {
  id: 'lru-cache',
  sig: {
    kind: 'design',
    cls: 'LRUCache',
    ctor: [{ name: 'capacity', type: 'int' }],
    methods: [
      { name: 'get', params: [{ name: 'key', type: 'int' }], ret: 'int' },
      { name: 'put', params: [{ name: 'key', type: 'int' }, { name: 'value', type: 'int' }], ret: 'void' },
    ],
  },
  fromInput: (x) => designOps('LRUCache', [x.capacity], x.ops),
  ref: (ops: string[], args: unknown[][]) => lruRun([ops, args]),
  validate: (ops: string[], args: unknown[][]) => {
    if (ops[0] !== 'LRUCache' || ops.length !== args.length) return 'starts with the constructor';
    const cap = args[0][0] as number;
    if (!Number.isInteger(cap) || cap < 1 || cap > 3000) return '1 ≤ capacity ≤ 3000';
    if (ops.length - 1 > 2e5) return 'at most 2·10⁵ calls';
    for (let k = 1; k < ops.length; k++) {
      const a = args[k] as number[];
      if (ops[k] === 'get' && a.length === 1 && a[0] >= 0 && a[0] <= 1e4) continue;
      if (ops[k] === 'put' && a.length === 2 && a[0] >= 0 && a[0] <= 1e4 && a[1] >= 0 && a[1] <= 1e5) continue;
      return '0 ≤ key ≤ 10⁴, 0 ≤ value ≤ 10⁵';
    }
    return null;
  },
  cases: [
    { args: designOps('LRUCache', [1], [['put', 1, 1], ['put', 2, 2], ['get', 1], ['get', 2]]), note: 'capacity 1: each new key evicts the old one' },
    { args: designOps('LRUCache', [2], [['put', 1, 1], ['put', 2, 2], ['get', 1], ['put', 3, 3], ['get', 2], ['get', 1], ['get', 3]]), note: 'get makes a key most recent' },
    { args: designOps('LRUCache', [2], [['put', 1, 1], ['put', 2, 2], ['put', 1, 10], ['put', 3, 3], ['get', 2], ['get', 1]]), note: 'updating a key makes it most recent' },
    { args: designOps('LRUCache', [2], [['put', 1, 1], ['put', 2, 2], ['put', 2, 20], ['get', 1], ['get', 2]]), note: 'updating an existing key at full capacity must not evict' },
    { args: designOps('LRUCache', [2], [['get', 5], ['put', 0, 0], ['get', 0]]), note: 'missing key returns -1; key 0 and value 0 are valid' },
  ],
  gen: (r, i) => (i < 50 ? lruOps(r, r.int(1, 12), r.int(1, 3), 4) : lruOps(r, r.int(10, 200), r.int(1, 10), r.int(5, 30))),
  stress: [
    { note: '2·10⁵ calls, capacity 3000', make: (r) => lruOps(r, 2e5, 3000, 1e4) },
  ],
  mutants: [
    { name: 'get does not refresh recency', kind: 'logic', fn: (ops: string[], args: unknown[][]) => lruRun([ops, args], { getRefreshes: false }) },
    { name: 'updating a key does not refresh recency', kind: 'logic', fn: (ops: string[], args: unknown[][]) => lruRun([ops, args], { updateRefreshes: false }) },
    { name: 'evicts even when only updating an existing key', kind: 'boundary', fn: (ops: string[], args: unknown[][]) => lruRun([ops, args], { evictOnUpdate: true }) },
    { name: 'evicts one too late (capacity + 1)', kind: 'off-by-one', fn: (ops: string[], args: unknown[][]) => lruRun([ops, args], { capPlus: 1 }) },
  ],
  solutions: {
    python: `class Node:
    def __init__(self, key, val):
        self.key, self.val = key, val
        self.prev = self.next = None

class LRUCache:
    def __init__(self, capacity: int):
        self.cap, self.cache = capacity, {}
        self.left, self.right = Node(0, 0), Node(0, 0)
        self.left.next, self.right.prev = self.right, self.left

    def remove(self, node):
        node.prev.next, node.next.prev = node.next, node.prev

    def insert(self, node):
        prev, nxt = self.right.prev, self.right
        prev.next = nxt.prev = node
        node.next, node.prev = nxt, prev

    def get(self, key: int) -> int:
        if key in self.cache:
            self.remove(self.cache[key])
            self.insert(self.cache[key])
            return self.cache[key].val
        return -1

    def put(self, key: int, value: int) -> None:
        if key in self.cache:
            self.remove(self.cache[key])
        self.cache[key] = Node(key, value)
        self.insert(self.cache[key])
        if len(self.cache) > self.cap:
            lru = self.left.next
            self.remove(lru)
            del self.cache[lru.key]
`,
  },
};

// ---------------------------------------------------------------- shared helpers

const nonDec = (xs: number[]) => xs.every((v, i) => i === 0 || xs[i - 1] <= v);
const sortedList = (r: Rng, n: number, lo: number, hi: number) => r.ints(n, lo, hi).sort((a, b) => a - b);

/** Two-way merge; `dropTies` merges equal heads into one node, `tail` picks which leftovers are kept. */
function merge2(a: number[], b: number[], o: { dropTies?: boolean; tail?: 'both' | 'none' | 'first' } = {}) {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (o.dropTies && a[i] === b[j]) {
      out.push(a[i++]);
      j++;
    } else out.push(a[i] <= b[j] ? a[i++] : b[j++]);
  }
  const tail = o.tail ?? 'both';
  if (tail !== 'none') out.push(...a.slice(i));
  if (tail === 'both') out.push(...b.slice(j));
  return out;
}

// ---------------------------------------------------------------- Merge Two Sorted Lists

const mergeTwo: JudgeSpec = {
  id: 'merge-two-sorted-lists',
  sig: { kind: 'fn', fn: 'mergeTwoLists', params: [{ name: 'list1', type: 'ListNode' }, { name: 'list2', type: 'ListNode' }], ret: 'ListNode' },
  fromInput: (x) => [x.list1, x.list2],
  ref: (a: number[], b: number[]) => merge2(a, b),
  validate: (a: number[], b: number[]) => {
    if (a.length > 50 || b.length > 50) return '0 ≤ nodes per list ≤ 50';
    if (!inRange(a, -100, 100) || !inRange(b, -100, 100)) return '-100 ≤ Node.val ≤ 100';
    return nonDec(a) && nonDec(b) ? null : 'both lists sorted';
  },
  cases: [
    { args: [[5], []], note: 'second list empty' },
    { args: [[1, 2], [5, 6, 7]], note: 'all of list1 first; list2 leftovers' },
    { args: [[5, 6, 7], [1, 2]], note: 'all of list2 first; list1 leftovers' },
    { args: [[1, 1, 1], [1, 1]], note: 'all values equal across both lists' },
    { args: [[-100, 100], [-100, 100]], note: 'extreme values, equal heads and tails' },
    { args: [[2], [1]], note: 'single nodes, second smaller' },
    { args: [[1, 3, 5], [2, 4, 6, 8, 10]], note: 'interleaved, longer second list' },
  ],
  gen: (r, i) => {
    const hi = r.pick([3, 10, 100]);
    const n1 = i < 40 ? r.size(0, 6) : r.int(0, 50);
    const n2 = i < 40 ? r.size(0, 6) : r.int(0, 50);
    return [sortedList(r, n1, -hi, hi), sortedList(r, n2, -hi, hi)];
  },
  stress: [{ note: '50 + 50 nodes', make: (r) => [sortedList(r, 50, -100, 100), sortedList(r, 50, -100, 100)] }],
  mutants: [
    { name: 'forgets to attach the leftover tail', kind: 'edge', fn: (a: number[], b: number[]) => merge2(a, b, { tail: 'none' }) },
    { name: 'only attaches leftovers of list1', kind: 'edge', fn: (a: number[], b: number[]) => merge2(a, b, { tail: 'first' }) },
    { name: 'equal heads: keeps one node and advances both lists', kind: 'duplicate', fn: (a: number[], b: number[]) => merge2(a, b, { dropTies: true }) },
    { name: 'concatenates the lists without merging', kind: 'logic', fn: (a: number[], b: number[]) => [...a, ...b] },
  ],
};

// ---------------------------------------------------------------- Reorder List (in place)

function reorderVals(a: number[], o: { noReverse?: boolean; backFirst?: boolean; dropMiddle?: boolean } = {}) {
  const h = Math.ceil(a.length / 2);
  const first = a.slice(0, h);
  let second = a.slice(h);
  if (!o.noReverse) second = second.reverse();
  const [p, q] = o.backFirst ? [second, first] : [first, second];
  const out: number[] = [];
  for (let i = 0; i < Math.max(p.length, q.length); i++) {
    if (i < p.length) out.push(p[i]);
    if (i < q.length) out.push(q[i]);
  }
  if (o.dropMiddle && a.length % 2 === 1 && a.length > 1) out.pop();
  return out;
}

const reorder: JudgeSpec = {
  id: 'reorder-list',
  sig: { kind: 'fn', fn: 'reorderList', params: [{ name: 'head', type: 'ListNode' }], ret: 'void', inplace: 0 },
  fromInput: (x) => [x.values],
  ref: (a: number[]) => reorderVals(a),
  validate: (a: number[]) => (a.length < 1 || a.length > 5e4 ? '1 ≤ n ≤ 5·10⁴' : inRange(a, 1, 1000) ? null : '1 ≤ Node.val ≤ 1000'),
  cases: [
    { args: [[1, 2]], note: 'two nodes: unchanged' },
    { args: [[1, 2, 3]], note: 'three nodes: middle ends up last' },
    { args: [[1, 2, 3, 4, 5, 6]], note: 'even length' },
    { args: [[1, 2, 3, 4, 5, 6, 7]], note: 'odd length' },
    { args: [[5, 5, 5, 5, 5]], note: 'all values equal' },
    { args: [[1000, 1]], note: 'extreme values' },
  ],
  gen: (r, i) => [r.ints(i < 40 ? r.size(1, 9) : r.int(1, 300), 1, r.pick([3, 1000]))],
  stress: [{ note: 'n = 5·10⁴', make: (r) => [r.ints(5e4, 1, 1000)] }],
  mutants: [
    { name: 'interleaves without reversing the second half', kind: 'logic', fn: (a: number[]) => reorderVals(a, { noReverse: true }) },
    { name: 'starts the interleave with the tail', kind: 'logic', fn: (a: number[]) => reorderVals(a, { backFirst: true }) },
    { name: 'loses the middle node on odd lengths', kind: 'edge', fn: (a: number[]) => reorderVals(a, { dropMiddle: true }) },
    {
      name: 'walks to the tail again for every front node (O(n²))',
      kind: 'slow',
      fn: (a: number[]) => {
        const nxt = a.map((_, i) => (i + 1 < a.length ? i + 1 : -1));
        let cur = 0;
        while (cur !== -1 && nxt[cur] !== -1 && nxt[nxt[cur]] !== -1) {
          let p = cur;
          while (nxt[nxt[p]] !== -1) p = nxt[p];
          const last = nxt[p];
          nxt[p] = -1;
          nxt[last] = nxt[cur];
          nxt[cur] = last;
          cur = nxt[last];
        }
        const out: number[] = [];
        for (let i = 0; i !== -1; i = nxt[i]) out.push(a[i]);
        return out;
      },
    },
  ],
};

// ---------------------------------------------------------------- Remove Nth Node From End of List

const removeAt = (a: number[], idx: number) => (idx >= 0 && idx < a.length ? a.filter((_, i) => i !== idx) : [...a]);

const removeNth: JudgeSpec = {
  id: 'remove-nth-node-from-end-of-list',
  sig: { kind: 'fn', fn: 'removeNthFromEnd', params: [{ name: 'head', type: 'ListNode' }, { name: 'n', type: 'int' }], ret: 'ListNode' },
  fromInput: (x) => [x.values, x.n],
  ref: (a: number[], n: number) => removeAt(a, a.length - n),
  validate: (a: number[], n: number) => {
    if (a.length < 1 || a.length > 30) return '1 ≤ sz ≤ 30';
    if (!inRange(a, 0, 100)) return '0 ≤ Node.val ≤ 100';
    return Number.isInteger(n) && n >= 1 && n <= a.length ? null : '1 ≤ n ≤ sz';
  },
  cases: [
    { args: [[1, 2], 2], note: 'remove the head of two nodes' },
    { args: [[1, 2, 3], 1], note: 'remove the tail' },
    { args: [[1, 2, 3, 4], 4], note: 'remove the head of a longer list' },
    { args: [[7, 7, 7], 2], note: 'equal values: remove by position, not value' },
    { args: [[0, 100, 0, 100, 0], 3], note: 'remove the exact middle' },
  ],
  gen: (r, i) => {
    const sz = i < 40 ? r.size(1, 6) : r.int(1, 30);
    return [r.ints(sz, 0, r.pick([2, 100])), r.int(1, sz)];
  },
  stress: [
    { note: 'sz = 30, remove the head', make: (r) => [r.ints(30, 0, 100), 30] },
    { note: 'sz = 30, remove the tail', make: (r) => [r.ints(30, 0, 100), 1] },
  ],
  mutants: [
    { name: 'removes the n-th node from the start', kind: 'logic', fn: (a: number[], n: number) => removeAt(a, n - 1) },
    { name: 'gap is one too large: removes the (n+1)-th from the end', kind: 'off-by-one', fn: (a: number[], n: number) => removeAt(a, a.length - n - 1) },
    { name: 'gap is one too small: removes the (n-1)-th from the end', kind: 'off-by-one', fn: (a: number[], n: number) => removeAt(a, a.length - n + 1) },
    { name: 'no dummy node: cannot remove the head', kind: 'edge', fn: (a: number[], n: number) => (n === a.length ? [...a] : removeAt(a, a.length - n)) },
  ],
};

// ---------------------------------------------------------------- Add Two Numbers

function addDigits(a: number[], b: number[], o: { dropCarry?: boolean; shortStop?: boolean } = {}) {
  const out: number[] = [];
  let carry = 0;
  const len = o.shortStop ? Math.min(a.length, b.length) : Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const s = (a[i] ?? 0) + (b[i] ?? 0) + carry;
    out.push(s % 10);
    carry = s >= 10 ? 1 : 0;
  }
  if (o.shortStop) {
    out.push(...(a.length > b.length ? a : b).slice(len));
    if (carry && a.length === b.length) out.push(1);
    return out;
  }
  if (carry && !o.dropCarry) out.push(1);
  return out;
}

const digitList = (r: Rng, n: number) => {
  const d = r.bool(0.15) ? Array(n).fill(9) : r.ints(n, 0, 9);
  if (n > 1 && d[n - 1] === 0) d[n - 1] = r.int(1, 9);
  return d;
};

const addTwo: JudgeSpec = {
  id: 'add-two-numbers',
  sig: { kind: 'fn', fn: 'addTwoNumbers', params: [{ name: 'l1', type: 'ListNode' }, { name: 'l2', type: 'ListNode' }], ret: 'ListNode' },
  fromInput: (x) => [x.l1, x.l2],
  ref: (a: number[], b: number[]) => addDigits(a, b),
  validate: (a: number[], b: number[]) => {
    for (const l of [a, b]) {
      if (l.length < 1 || l.length > 100) return '1 ≤ nodes ≤ 100';
      if (!inRange(l, 0, 9)) return '0 ≤ Node.val ≤ 9';
      if (l.length > 1 && l[l.length - 1] === 0) return 'no leading zeros';
    }
    return null;
  },
  cases: [
    { args: [[9, 9, 9], [1]], note: 'carry ripples through and adds a digit' },
    { args: [[1], [9, 9, 9]], note: 'carry ripples through the longer second list' },
    { args: [[5], [5]], note: 'single digits with a final carry' },
    { args: [[0], [7, 3]], note: 'zero plus a number' },
    { args: [[1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], [9]], note: '20-digit number (beyond 2⁵³)' },
    { args: [Array(100).fill(9), Array(100).fill(9)], note: '100-digit numbers of nines' },
  ],
  gen: (r, i) => [digitList(r, i < 40 ? r.size(1, 5) : r.int(1, 100)), digitList(r, i < 40 ? r.size(1, 5) : r.int(1, 100))],
  stress: [{ note: '100 + 100 digits', make: (r) => [digitList(r, 100), digitList(r, 100)] }],
  mutants: [
    { name: 'drops the final carry', kind: 'edge', fn: (a: number[], b: number[]) => addDigits(a, b, { dropCarry: true }) },
    { name: 'stops at the shorter list and copies the rest without the carry', kind: 'logic', fn: (a: number[], b: number[]) => addDigits(a, b, { shortStop: true }) },
    {
      name: 'converts both lists to numbers and back (overflows / loses precision)',
      kind: 'overflow',
      fn: (a: number[], b: number[]) => {
        const num = (l: number[]) => Number([...l].reverse().join(''));
        return String(num(a) + num(b)).split('').reverse().map(Number);
      },
    },
    { name: 'returns the digits most significant first', kind: 'logic', fn: (a: number[], b: number[]) => addDigits(a, b).reverse() },
  ],
};

// ---------------------------------------------------------------- Find the Duplicate Number

function dupArray(r: Rng, n: number, reps: number): number[] {
  const dup = r.int(1, n);
  const others = r.shuffle(Array.from({ length: n }, (_, i) => i + 1).filter((v) => v !== dup)).slice(0, n + 1 - reps);
  return r.shuffle([...others, ...Array(reps).fill(dup)]);
}

const findDup: JudgeSpec = {
  id: 'find-the-duplicate-number',
  sig: { kind: 'fn', fn: 'findDuplicate', params: [{ name: 'nums', type: 'int[]' }], ret: 'int' },
  fromInput: (x) => [x.nums],
  ref: (a: number[]) => {
    const seen = new Uint8Array(a.length + 1);
    for (const v of a) {
      if (seen[v]) return v;
      seen[v] = 1;
    }
    return -1;
  },
  validate: (a: number[]) => {
    const n = a.length - 1;
    if (n < 1 || n > 1e5) return '1 ≤ n ≤ 10⁵, nums.length = n + 1';
    if (!inRange(a, 1, n)) return '1 ≤ nums[i] ≤ n';
    const cnt = new Map<number, number>();
    for (const v of a) cnt.set(v, (cnt.get(v) ?? 0) + 1);
    return [...cnt.values()].filter((c) => c > 1).length === 1 ? null : 'exactly one value is repeated';
  },
  cases: [
    { args: [[1, 1]], note: 'n = 1' },
    { args: [[1, 2, 3, 4, 4]], note: 'duplicate is the largest value, at the end' },
    { args: [[3, 1, 3, 3]], note: 'value repeated three times, another value missing' },
    { args: [[4, 1, 2, 3, 4]], note: 'duplicate at the first and last index' },
    { args: [[2, 5, 9, 6, 9, 3, 8, 9, 7, 1]], note: 'repeated value with several missing values' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 8) : r.int(1, 500);
    return [dupArray(r, n, r.bool(0.6) ? 2 : r.int(2, n + 1))];
  },
  stress: [
    {
      note: 'n = 10⁵, the two copies are the last two elements',
      make: (r) => {
        const a = r.shuffle(Array.from({ length: 1e5 }, (_, i) => i + 1));
        a.push(a[a.length - 1]);
        return [a];
      },
    },
    { note: 'n = 10⁵, one value fills half the array', make: (r) => [dupArray(r, 1e5, 5e4)] },
  ],
  mutants: [
    { name: 'sum of nums minus n(n+1)/2 (assumes the value appears exactly twice)', kind: 'logic', fn: (a: number[]) => a.reduce((s, v) => s + v, 0) - ((a.length - 1) * a.length) / 2 },
    {
      name: "Floyd's phase 1 only: returns the meeting point",
      kind: 'logic',
      fn: (a: number[]) => {
        let slow = 0;
        let fast = 0;
        do {
          slow = a[slow];
          fast = a[a[fast]];
        } while (slow !== fast);
        return slow;
      },
    },
    {
      name: 'sorts a copy, but the adjacent-pair loop stops one early',
      kind: 'off-by-one',
      fn: (a: number[]) => {
        const s = [...a].sort((x, y) => x - y);
        for (let i = 1; i < s.length - 1; i++) if (s[i] === s[i - 1]) return s[i];
        return -1;
      },
    },
    {
      name: 'compares every pair (O(n²))',
      kind: 'slow',
      fn: (a: number[]) => {
        for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i] === a[j]) return a[i];
        return -1;
      },
    },
  ],
};

// ---------------------------------------------------------------- Merge K Sorted Lists

const mergeK: JudgeSpec = {
  id: 'merge-k-sorted-lists',
  sig: { kind: 'fn', fn: 'mergeKLists', params: [{ name: 'lists', type: 'ListNode[]' }], ret: 'ListNode' },
  fromInput: (x) => [x.lists],
  ref: (lists: number[][]) => lists.flat().sort((a, b) => a - b),
  validate: (lists: number[][]) => {
    if (lists.length > 1e4) return '0 ≤ k ≤ 10⁴';
    let total = 0;
    for (const l of lists) {
      if (l.length > 500) return '0 ≤ lists[i].length ≤ 500';
      if (!inRange(l, -1e4, 1e4)) return '-10⁴ ≤ lists[i][j] ≤ 10⁴';
      if (!nonDec(l)) return 'each list sorted';
      total += l.length;
    }
    return total <= 1e4 ? null : 'at most 10⁴ nodes in total';
  },
  cases: [
    { args: [[]], note: 'k = 0' },
    { args: [[[], [], []]], note: 'only empty lists' },
    { args: [[[], [1, 2]]], note: 'first list empty, second not' },
    { args: [[[1, 2, 3], []]], note: 'last list empty' },
    { args: [[[5], [1], [3]]], note: 'odd number of single-node lists' },
    { args: [[[], [2, 2], [2]]], note: 'equal values across lists' },
    { args: [[[-1e4, 1e4], [0]]], note: 'extreme values' },
  ],
  gen: (r, i) => {
    const k = i < 40 ? r.size(0, 6) : r.int(0, 50);
    const hi = r.pick([3, 50, 1e4]);
    return [Array.from({ length: k }, () => sortedList(r, i < 40 ? r.size(0, 5) : r.int(0, 30), -hi, hi))];
  },
  stress: [
    { note: 'k = 10⁴ single-node lists', make: (r) => [Array.from({ length: 1e4 }, () => [r.int(-1e4, 1e4)])] },
    { note: 'k = 20 lists of 500 nodes', make: (r) => [Array.from({ length: 20 }, () => sortedList(r, 500, -1e4, 1e4))] },
  ],
  mutants: [
    { name: 'concatenates the lists without merging', kind: 'logic', fn: (lists: number[][]) => lists.flat() },
    {
      name: 'pairwise rounds skip the last list when k is odd',
      kind: 'off-by-one',
      fn: (lists: number[][]) => {
        let cur = lists;
        while (cur.length > 1) {
          const next: number[][] = [];
          for (let i = 0; i + 1 < cur.length; i += 2) next.push(merge2(cur[i], cur[i + 1]));
          cur = next;
        }
        return cur[0] ?? [];
      },
    },
    {
      name: 'returns empty when the first list is empty',
      kind: 'edge',
      fn: (lists: number[][]) => (!lists.length || !lists[0].length ? [] : lists.flat().sort((a, b) => a - b)),
    },
    { name: 'merging equal heads keeps only one of them', kind: 'duplicate', fn: (lists: number[][]) => lists.reduce((acc, l) => merge2(acc, l, { dropTies: true }), [] as number[]) },
  ],
};

// ---------------------------------------------------------------- Reverse Nodes in k-Group

function reverseGroups(a: number[], k: number, o: { partialToo?: boolean; firstOnly?: boolean; strictFull?: boolean; dropTail?: boolean } = {}) {
  const out: number[] = [];
  let i = 0;
  let g = 0;
  for (; i < a.length; i += k, g++) {
    const chunk = a.slice(i, i + k);
    const full = o.strictFull ? a.length - i > k : chunk.length === k;
    if (!full && o.dropTail) break;
    out.push(...((full || o.partialToo) && !(o.firstOnly && g > 0) ? chunk.reverse() : chunk));
  }
  return out;
}

const reverseK: JudgeSpec = {
  id: 'reverse-nodes-in-k-group',
  sig: { kind: 'fn', fn: 'reverseKGroup', params: [{ name: 'head', type: 'ListNode' }, { name: 'k', type: 'int' }], ret: 'ListNode' },
  fromInput: (x) => [x.values, x.k],
  ref: (a: number[], k: number) => reverseGroups(a, k),
  validate: (a: number[], k: number) => {
    if (a.length < 1 || a.length > 5000) return '1 ≤ n ≤ 5000';
    if (!inRange(a, 0, 1000)) return '0 ≤ Node.val ≤ 1000';
    return Number.isInteger(k) && k >= 1 && k <= a.length ? null : '1 ≤ k ≤ n';
  },
  cases: [
    { args: [[1], 1], note: 'single node' },
    { args: [[1, 2], 2], note: 'k = n = 2' },
    { args: [[1, 2, 3, 4], 2], note: 'n divisible by k: last group must be reversed too' },
    { args: [[1, 2, 3, 4, 5, 6], 3], note: 'two full groups of three' },
    { args: [[1, 2, 3, 4, 5], 5], note: 'k = n' },
    { args: [[1, 2, 3, 4, 5], 4], note: 'one full group, one leftover node' },
    { args: [[0, 0, 1000, 1000, 7], 2], note: 'repeated values, leftover node kept' },
  ],
  gen: (r, i) => {
    const n = i < 40 ? r.size(1, 10) : r.int(1, 300);
    return [r.ints(n, 0, r.pick([3, 1000])), r.bool(0.6) ? r.int(1, Math.min(n, 4)) : r.int(1, n)];
  },
  stress: [
    { note: 'n = 5000, k = 2', make: (r) => [r.ints(5000, 0, 1000), 2] },
    { note: 'n = 5000, k = 4999', make: (r) => [r.ints(5000, 0, 1000), 4999] },
  ],
  mutants: [
    { name: 'also reverses the final partial group', kind: 'edge', fn: (a: number[], k: number) => reverseGroups(a, k, { partialToo: true }) },
    { name: 'only reverses the first group', kind: 'logic', fn: (a: number[], k: number) => reverseGroups(a, k, { firstOnly: true }) },
    { name: 'needs more than k nodes left to reverse (> instead of >=)', kind: 'boundary', fn: (a: number[], k: number) => reverseGroups(a, k, { strictFull: true }) },
    { name: 'drops the leftover nodes after the last full group', kind: 'edge', fn: (a: number[], k: number) => reverseGroups(a, k, { dropTail: true }) },
  ],
};

export const specs: JudgeSpec[] = [reverseList, hasCycle, copyRandom, lru, mergeTwo, reorder, removeNth, addTwo, findDup, mergeK, reverseK];
