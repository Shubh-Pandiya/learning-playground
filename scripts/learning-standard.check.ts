/* Checks that every course follows LEARNING_STANDARD.md: each course's LEARNING_DESIGN.md links the standard
   and keeps a complete checklist (one row per rule, status met/partial/gap, evidence, next step when not met).
   Run: npm run test:learning-standard */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p: string) => readFileSync(new URL(p, root), 'utf8');

const standard = read('LEARNING_STANDARD.md');
const RULES = [...standard.matchAll(/^\| (L\d+) \| \*\*/gm)].map((m) => m[1]);
assert.deepEqual(RULES, Array.from({ length: 12 }, (_, i) => `L${i + 1}`), 'LEARNING_STANDARD.md lists rules L1..L12 in order');
for (const subject of ['DSA', 'System design', 'Backend', 'Kafka', 'SQL', 'Data modelling', 'Data engineering', 'Database design', 'AI', 'Books'])
  assert.ok(standard.includes(`- **${subject}`), `LEARNING_STANDARD.md has a subject section for ${subject}`);
for (const [, key] of standard.matchAll(/\]\[([a-z]+)\]/g)) assert.ok(standard.includes(`\n[${key}]: https://`), `source [${key}] is defined`);

/* Courses come from the module registry; some modules host a second course with its own checklist. */
const registry = read('src/app/modules.tsx');
const modules = [...registry.matchAll(/id: '([a-z-]+)',\s*path: '\/[a-z-]+'[\s\S]*?title: '([^']+)'[\s\S]*?import\('@\/modules\/([a-z-]+)'\)/g)].map(([, id, title, dir]) => ({ id, title, dir }));
assert.ok(modules.length >= 11, `found ${modules.length} courses in src/app/modules.tsx`);
const EXTRA: Record<string, string[]> = { dsa: ['DSA Visual Lab'] };

const STATUSES = ['met', 'partial', 'gap'] as const;
const rows: { course: string; score: number; gaps: string[] }[] = [];
const problems: string[] = [];

for (const m of modules) {
  const path = `src/modules/${m.dir}/LEARNING_DESIGN.md`;
  if (!existsSync(new URL(path, root))) { problems.push(`${m.title}: missing ${path}`); continue; }
  const doc = read(path);
  if (!doc.includes('](../../../LEARNING_STANDARD.md)')) problems.push(`${path}: does not link ../../../LEARNING_STANDARD.md`);
  for (const course of [m.title, ...(EXTRA[m.id] ?? [])]) {
    const head = `## Learning standard checklist: ${course}`;
    const start = doc.indexOf(head);
    if (start < 0) { problems.push(`${path}: missing "${head}"`); continue; }
    const section = doc.slice(start + head.length).split(/\n## /)[0];
    let score = 0;
    const gaps: string[] = [];
    for (const rule of RULES) {
      const found = [...section.matchAll(new RegExp(`^\\| ${rule} \\|([^|]*)\\|([^|]*)\\|([^|]*)\\|$`, 'gm'))];
      if (found.length !== 1) { problems.push(`${course}: ${rule} must appear exactly once (found ${found.length})`); continue; }
      const [status, evidence, next] = found[0].slice(1).map((c) => c.trim());
      if (!(STATUSES as readonly string[]).includes(status)) problems.push(`${course} ${rule}: status "${status}" is not met/partial/gap`);
      if (evidence.length < 10) problems.push(`${course} ${rule}: evidence is missing`);
      if (status !== 'met' && next.length < 10) problems.push(`${course} ${rule}: ${status} needs a concrete next step`);
      score += status === 'met' ? 1 : status === 'partial' ? 0.5 : 0;
      if (status !== 'met') gaps.push(`${rule}${status === 'gap' ? '!' : ''}`);
    }
    rows.push({ course, score, gaps });
  }
}

for (const r of rows) console.log(`${r.course.padEnd(34)} ${String(r.score).padStart(4)}/12  ${r.gaps.join(' ') || 'all met'}`);
assert.deepEqual(problems, [], `Learning standard problems:\n- ${problems.join('\n- ')}`);
console.log(`learning standard: ${rows.length} courses checked, ${RULES.length} rules each (! = gap)`);
