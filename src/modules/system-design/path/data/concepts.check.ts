import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import type { ConceptUnit } from '../types';

const dir = new URL('./concepts/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
assert.equal(files.length, 10, 'all 10 concept units present');

for (const f of files) {
  const { default: u } = (await import(new URL(f, dir).href)) as { default: ConceptUnit };
  const scenarios = u.scenarios ?? [];
  assert.equal(scenarios.length, 2, `${u.id}: 2 production scenarios`);
  for (const s of scenarios) assert.ok(s.q.trim().length > 40 && s.a.trim().length > 80, `${u.id}: concrete scenario and answer`);
  assert.notEqual(scenarios[0].q, scenarios[1].q, `${u.id}: distinct scenarios`);
  const cardQs = new Set(u.cards.map((c) => c.q));
  for (const s of scenarios) assert.ok(!cardQs.has(s.q), `${u.id}: scenario is not a repeated flashcard`);
}
console.log(`concepts: ${files.length} units, scenarios ok`);
