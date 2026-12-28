import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sd from './connections.ts';
import * as de from '../../de-system-design/ui/connections.ts';

// System Design and DE System Design mirror this helper; run the same cases against both copies.
const n = (id: string, label: string) => ({ id, kind: 'app', label, count: 1, x: 0, y: 0 }) as never;
const graph = {
  nodes: [n('c', 'Client'), n('a1', 'App'), n('a2', 'App'), n('db', 'DB')],
  edges: [
    { id: 'c->a1', from: 'c', to: 'a1' },
    { id: 'db->c', from: 'db', to: 'c' },
  ],
};
const nameOf = (x: { label?: string }) => x.label ?? '?';

for (const [mod, h] of [['system-design', sd], ['de-system-design', de]] as const) {
  test(`${mod}: connect targets exclude self and existing outgoing edges, and disambiguate duplicate names`, () => {
    assert.deepEqual(h.connectTargets(graph, 'c', nameOf), [
      { id: 'a2', name: 'App (2)' },
      { id: 'db', name: 'DB' },
    ]);
    // db -> c exists, but the reverse direction c -> db is still offered
    assert.ok(!h.connectTargets(graph, 'db', nameOf).some((t) => t.id === 'c'));
  });

  test(`${mod}: connections list outgoing before incoming`, () => {
    assert.deepEqual(h.connectionsOf(graph, 'c', nameOf), [
      { edgeId: 'c->a1', dir: 'out', otherId: 'a1', name: 'App (1)' },
      { edgeId: 'db->c', dir: 'in', otherId: 'db', name: 'DB' },
    ]);
    assert.equal(h.connectionCount(graph, 'c'), 2);
  });

  test(`${mod}: aria label names the component, its kind and connection count`, () => {
    assert.equal(h.nodeAriaLabel('Orders DB', 'Database', 1), 'Orders DB, Database, 1 connection');
    assert.equal(h.nodeAriaLabel('Cache', 'cache', 0), 'Cache, 0 connections');
  });
}
