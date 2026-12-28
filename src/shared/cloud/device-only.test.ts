import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fillDeviceOnly, unplacedDeviceOnly } from './policy.ts';
import { planImport } from '../progress/importPlan.ts';

const dsaLocal = JSON.stringify({
  state: { patterns: { 'two-pointers': { drillRight: 3, note: 'move the slower side' } }, transfer: { v1: { correct: true, at: 'x', plan: 'mine' } } },
  version: 2,
});
const dsaCloud = JSON.stringify({ state: { patterns: { 'two-pointers': { drillRight: 5 } }, transfer: {} }, version: 2 });

test('notes are placed only into records the incoming copy already has', () => {
  const out = JSON.parse(fillDeviceOnly(dsaCloud, dsaLocal));
  assert.equal(out.state.patterns['two-pointers'].note, 'move the slower side');
  assert.equal(out.state.patterns['two-pointers'].drillRight, 5);
  // No half-built transfer record (a plan without correct/at).
  assert.deepEqual(out.state.transfer, {});
  assert.equal(unplacedDeviceOnly(JSON.stringify(out), dsaLocal), 1);
});

test('incoming notes win over the device copy (restoring a backup restores its notes)', () => {
  const inc = JSON.stringify({ state: { patterns: { p: { note: 'from file' } } } });
  const loc = JSON.stringify({ state: { patterns: { p: { note: 'on device' } } } });
  assert.equal(JSON.parse(fillDeviceOnly(inc, loc)).state.patterns.p.note, 'from file');
});

const file = (data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ app: 'learning-playground', format: 1, data, ...extra });

test('import rejects bad files before writing anything', () => {
  assert.throws(() => planImport({ app: 'other' }, {}), /Not a learning-playground/);
  assert.throws(() => planImport(file({}, { format: 9 }), {}), /Unsupported backup format/);
  assert.throws(() => planImport(file({ 'lp:dsa:progress': '{bad' }), {}), /damaged.*lp:dsa:progress/);
  assert.throws(() => planImport(file({ 'other:key': '{}' }), {}), /no saved progress/);
});

test('import plan counts old vs new, removes missing keys and keeps matching notes', () => {
  const current = { 'lp:dsa:progress': dsaLocal, 'lp:sql:progress': JSON.stringify({ state: { labSql: 'select 1' } }) };
  const plan = planImport(file({ 'lp:dsa:progress': dsaCloud, 'lp:kafka:progress': '{"state":{}}' }, { exportedAt: '2026-12-01T00:00:00Z' }), current);
  assert.equal(plan.incoming, 2);
  assert.equal(plan.current, 2);
  assert.deepEqual(plan.dropped, ['lp:sql:progress']);
  assert.equal(plan.writes['lp:sql:progress'], null);
  assert.equal(JSON.parse(plan.writes['lp:dsa:progress']!).state.patterns['two-pointers'].note, 'move the slower side');
  // transfer plan (no matching record) + labSql (key not in file) live only in the backup.
  assert.equal(plan.unplacedNotes, 2);
  assert.equal(plan.exportedAt, '2026-12-01T00:00:00Z');
});
