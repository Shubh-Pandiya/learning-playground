// Run with jiti (engine imports are extensionless): npm run test:desd-chaos
import { PATTERNS } from '../data/patterns/index';
import type { ComponentKind, Graph } from '../types';
import { runChaos } from './chaos';
import { guidedFrame } from './graph';

// jiti 1 rewrites `node:` imports, so load the test runner through the builtin loader.
const { test } = process.getBuiltinModule('node:test') as typeof import('node:test');
const assert: typeof import('node:assert/strict') = process.getBuiltinModule('node:assert/strict');

const finished = (id: string) => {
  const p = PATTERNS.find((x) => x.id === id)!;
  return { g: guidedFrame(p, p.guided.length - 1, true).graph, wl: p.scenario.workload };
};

test('backfill: each finished design gets the verdict its history allows', () => {
  const expect: Record<string, string> = { 'exactly-once': 'wrong', 'late-data': 'wrong', skew: 'wrong', 'realtime-olap': 'absorbed' };
  for (const p of PATTERNS) {
    const { g, wl } = finished(p.id);
    assert.equal(runChaos(g, wl, 'backfill').outcome, expect[p.id] ?? 'delayed', p.id);
  }
});

const chain = (...kinds: ComponentKind[]): Graph => ({
  nodes: kinds.map((kind, i) => ({ id: `n${i}`, kind, count: 3, x: i * 100, y: 0 })),
  edges: kinds.slice(1).map((_, i) => ({ id: `e${i}`, from: `n${i}`, to: `n${i + 1}` })),
});

test('backfill: raw history is not enough if the output appends', () => {
  const wl = { eps: 1000 };
  assert.equal(runChaos(chain('events', 'object-store', 'spark', 'warehouse', 'bi'), wl, 'backfill').outcome, 'delayed');
  assert.equal(runChaos(chain('events', 'object-store', 'spark', 'append-sink', 'bi'), wl, 'backfill').outcome, 'wrong');
  assert.equal(runChaos(chain('events', 'kafka', 'flink', 'olap', 'bi'), wl, 'backfill').outcome, 'wrong');
});
