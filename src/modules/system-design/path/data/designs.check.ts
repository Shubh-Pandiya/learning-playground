import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import type { DesignProblem } from '../types';

const dir = new URL('./designs/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
assert.equal(files.length, 15, 'all 15 design problems present');

for (const f of files) {
  const { default: d } = (await import(new URL(f, dir).href)) as { default: DesignProblem };
  const { rapid, scenarios } = d.followUps ?? { rapid: [], scenarios: [] };
  assert.equal(rapid.length, 5, `${d.id}: 5 rapid-fire follow-ups`);
  assert.equal(scenarios.length, 2, `${d.id}: 2 scenario follow-ups`);
  const qs = [...rapid, ...scenarios];
  for (const x of qs) assert.ok(x.q.trim().length > 10 && x.a.trim().length > 20, `${d.id}: non-trivial question and answer`);
  assert.equal(new Set(qs.map((x) => x.q)).size, qs.length, `${d.id}: unique follow-up questions`);
}
console.log(`designs: ${files.length} problems, follow-ups ok`);
