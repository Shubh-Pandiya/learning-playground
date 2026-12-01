import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkTicketProposal, chunkDocuments, searchChunks, selectFeature, simulateRequest } from './labMath.ts';

test('model proposals must pass syntax, schema, permission and approval independently', () => {
  const create = '{"subject":"Refund","priority":"normal","action":"create"}';
  assert.equal(checkTicketProposal('{', true, true).stage, 'syntax');
  assert.equal(checkTicketProposal('{"subject":"Refund","priority":"critical","action":"create"}', true, true).stage, 'schema');
  assert.equal(checkTicketProposal('{"subject":"Refund","priority":["normal"],"action":["create"]}', true, true).stage, 'schema');
  assert.equal(checkTicketProposal('{"subject":"Refund","priority":"normal","action":"create","extra":1}', true, true).stage, 'schema');
  assert.equal(checkTicketProposal(create, false, true).stage, 'permission');
  assert.equal(checkTicketProposal(create, true, false).stage, 'approval');
  assert.equal(checkTicketProposal(create, true, true).stage, 'ready');
  assert.equal(checkTicketProposal('{"subject":"Draft","priority":"low","action":"draft"}', false, false).stage, 'ready');
});

test('retry simulation honors the deadline, retry limit and uncertain write outcomes', () => {
  assert.equal(simulateRequest('throttled', 500, 1, true, false).outcome, 'success');
  assert.equal(simulateRequest('throttled', 300, 1, true, false).outcome, 'deadline');
  const unsafe = simulateRequest('timeout', 1000, 3, false, true);
  assert.equal(unsafe.outcome, 'uncertain');
  assert.equal(unsafe.steps.filter((step) => step.startsWith('Attempt')).length, 1);
  assert.equal(simulateRequest('timeout', 1000, 0, true, false).outcome, 'unavailable');
  assert.throws(() => simulateRequest('success', 0, 1, true, false), RangeError);
});

test('chunking terminates with overlap and keyword search filters tenants before ranking', () => {
  const chunks = chunkDocuments([
    { id: 'public', tenant: 'north', text: 'refund policy starts today' },
    { id: 'secret', tenant: 'south', text: 'refund policy secret' },
  ], 3, 1);
  assert.deepEqual(chunks.filter((chunk) => chunk.documentId === 'public').map((chunk) => chunk.text), ['refund policy starts', 'starts today']);
  assert.deepEqual(searchChunks(chunks, 'refund policy', 'north').map((hit) => hit.documentId), ['public']);
  assert.deepEqual(searchChunks(chunks, '', 'north'), []);
  assert.throws(() => chunkDocuments([], 2, 2), RangeError);
});

test('point-in-time features exclude late arrivals and future events without inventing a value', () => {
  const features = [
    { entity: 'A', eventAt: '2026-03-01', availableAt: '2026-03-02', value: 1 },
    { entity: 'A', eventAt: '2026-03-09', availableAt: '2026-03-11', value: 9 },
    { entity: 'A', eventAt: '2026-03-12', availableAt: '2026-03-12', value: 12 },
  ];
  assert.equal(selectFeature(features, 'A', '2026-03-10', 'latest')?.value, 12);
  assert.equal(selectFeature(features, 'A', '2026-03-10', 'as-of')?.value, 1);
  assert.equal(selectFeature(features, 'A', '2026-02-01', 'as-of'), undefined);
  assert.equal(selectFeature(features, 'B', '2026-03-10', 'as-of'), undefined);
});
