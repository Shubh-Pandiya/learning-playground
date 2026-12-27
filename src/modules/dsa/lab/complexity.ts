import type { Growth, LabMethod } from './model';

export const sizes = [1, 2, 4, 8, 16, 32, 64, 128, 256] as const;

export const curves = {
  constant: { label: 'O(1)', color: 'info', dash: '', value: (_n: number) => 1 },
  log: { label: 'O(log n)', color: 'ok', dash: '6 2', value: (n: number) => 1 + Math.log2(n) },
  linear: { label: 'O(n)', color: 'accent', dash: '', value: (n: number) => n },
  nlogn: { label: 'O(n log n)', color: 'violet', dash: '8 3 2 3', value: (n: number) => n * (1 + Math.log2(n)) },
  quadratic: { label: 'O(n²)', color: 'bad', dash: '3 3', value: (n: number) => n * n },
} satisfies Record<Exclude<Growth, 'inverseAckermann'>, { label: string; color: string; dash: string; value: (n: number) => number }>;

type Series = { name: string; growth: Growth };

const timeComparisons: Record<string, Series[]> = {
  'dynamic-array': [{ name: 'Append with space / amortized append', growth: 'constant' }],
  stack: [{ name: 'Push with room / amortized push', growth: 'constant' }],
  'queue-deque': [{ name: 'Amortized insertion', growth: 'constant' }],
  'hash-map': [{ name: 'Expected lookup with a good hash', growth: 'constant' }],
  'hash-set': [{ name: 'Expected membership with a good hash', growth: 'constant' }],
  bst: [{ name: 'Search when balanced', growth: 'log' }],
  'union-find': [{ name: 'Worst single find or union', growth: 'log' }],
  lru: [{ name: 'Worst hash-chain lookups or resize', growth: 'linear' }],
};

const spaceComparisons: Record<string, Record<string, Exclude<Growth, 'inverseAckermann'>>> = {
  'dynamic-array': { Append: 'linear' },
  strings: { Reverse: 'linear', Replace: 'linear' },
  stack: { Push: 'linear' },
  'queue-deque': { Enqueue: 'linear', 'Push front': 'linear' },
  matrix: { Transpose: 'linear' },
  'hash-map': { Add: 'linear' },
  'hash-set': { Add: 'linear' },
  'binary-tree': { 'Level order': 'linear', 'In-order': 'linear', 'Search by value': 'linear' },
  bst: { 'In-order traversal': 'linear', 'Pre-order traversal': 'linear', 'Post-order traversal': 'linear', 'Level-order traversal': 'linear' },
  avl: { 'Insert and rebalance': 'log', 'Delete and rebalance': 'log', 'In-order traversal': 'linear' },
  'red-black-tree': { 'Insert and repair colors': 'log', 'Delete and repair colors': 'log', 'In-order traversal': 'linear' },
  heap: { 'Build and extract': 'linear' },
  trie: { 'Insert word': 'linear', 'Delete word': 'linear' },
  'segment-tree': { Build: 'linear', Update: 'log', 'Range sum': 'log', 'Update and sum': 'log' },
  'fenwick-tree': { Build: 'linear' },
  graph: { 'Remove edge': 'linear', 'Remove vertex': 'linear', 'List neighbors of u': 'linear' },
  lru: { 'Put / evict': 'linear' },
};

export function comparisonSeries(id: string, methods: LabMethod[], metric: 'time' | 'space'): Series[] {
  return metric === 'time'
    ? [...methods, ...(timeComparisons[id] ?? [])]
    : methods.map(({ name }) => ({ name, growth: spaceComparisons[id]?.[name] ?? 'constant' }));
}
