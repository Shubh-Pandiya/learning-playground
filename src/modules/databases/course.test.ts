import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { LESSONS, LOOP, PHASES } from './curriculum.ts';
import { CAPSTONES, DIMS } from './capstones.ts';
import { completeStep, emptyProgress, emptyUnit, interleave, isEarly, nextStep, recordAttempt, review, revisionPlan, scoreAttempt, type Attempt } from './schedule.ts';
import { QUESTIONS } from './questions.ts';
import { graftDeviceOnly, isSyncKey, stripForCloud } from '../../shared/cloud/policy.ts';

const DAY = 86400000, NOW = Date.parse('2026-10-01T12:00:00Z');
// Unknown ids under these routes silently fall back to a course home, so check them against the source data.
const src = (dir: string) => readdirSync(new URL(`../${dir}/`, import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8')).join('\n');
const ID_SOURCES: [RegExp, string, (id: string) => RegExp][] = [
  [/^\/system-design\/p\/([a-z-]+)$/, 'system-design/data/patterns', (id) => new RegExp(`^  id: '${id}',`, 'm')],
  [/^\/system-design\/inside\/([a-z-]+)$/, 'system-design/internals/data', (id) => new RegExp(`kind: '${id}',`)],
  [/^\/de-system-design\/inside\/([a-z-]+)$/, 'de-system-design/internals/data', (id) => new RegExp(`kind: '${id}',`)],
  [/^\/data-modeling\/t\/([a-z-]+)$/, 'data-modeling/data', (id) => new RegExp(`'${id}'`)],
];
const labTargetExists = (to: string) => {
  const path = to.split('?')[0];
  for (const [re, dir, idRe] of ID_SOURCES) { const m = path.match(re); if (m) return idRe(m[1]).test(src(dir)); }
  return ['/sql/lab', '/sql/indexes', '/sql/isolation', '/de-system-design/practice'].includes(path);
};
const learned = (now = NOW) => LOOP.reduce((u, s) => completeStep(u, s, now), emptyUnit());
const attempt = (at = NOW, covered: Attempt['covered'] = {}): Attempt => ({ id: 'test', at: new Date(at).toISOString(), seconds: 2100, mode: 'solo', covered, score: scoreAttempt(covered, CAPSTONES[0]) });

test('all seven phases have complete eight-part lessons and nine specific capstones', () => {
  assert.equal(LESSONS.length, 27);
  assert.equal(CAPSTONES.length, 9);
  const ids = [...LESSONS, ...CAPSTONES].map((x) => x.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const ph of PHASES) assert.ok(LESSONS.some((l) => l.phase === ph.id), ph.id);
  for (const l of LESSONS) {
    assert.equal(l.points.length, 5, l.id);
    assert.equal(l.scenarios.length, 2, l.id);
    assert.ok(l.terms.length >= 3 && l.terms.length <= 6, `${l.id}: 3-6 terms`);
    const body = JSON.stringify([l.use, l.points, l.strategies, l.failure, l.tradeoff, l.scenarios, l.figure, l.tools, l.lab]).toLowerCase();
    for (const t of l.terms) {
      assert.ok(body.includes(t.term.toLowerCase()), `${l.id}: term "${t.term}" is used in the lesson`);
      assert.ok(t.means.split(/\s+/).length <= 25, `${l.id}: "${t.term}" defined in at most 25 words`);
    }
    assert.equal(l.rapid.length, 5, `${l.id}: 5 rapid-fire`);
    const pointQs = new Set(l.points.map((x) => x.q));
    for (const r of l.rapid) assert.ok(!pointQs.has(r.q) && r.a.length > 20, `${l.id}: rapid-fire differs from study points`);
    for (const text of [l.analogy, l.use, l.failure, l.tradeoff, l.tools, l.lab.task, l.lab.expect, l.math.caveat]) assert.ok(text.length > 30, l.id);
    assert.ok(l.strategies.length >= 2, l.id);
    assert.ok(l.figure.steps.length >= 3 && l.figure.steps.length <= 5, l.id);
    for (const point of l.points) assert.ok(point.q && point.a.length > 25 && point.why.length > 15, l.id);
    for (const s of l.figure.steps) assert.ok(s.label && s.words.length > 20, l.id);
    assert.ok(l.lab.to.startsWith('/') && new URL(l.source.url).protocol === 'https:', l.id);
    assert.ok(!['/system-design/path', '/de-system-design', '/de-system-design/inside'].includes(l.lab.to), `${l.id}: lab links to a specific playground, not a course home`);
    assert.ok(labTargetExists(l.lab.to), `${l.id}: lab target ${l.lab.to} resolves to a real page`);
    assert.ok(Number.isFinite(l.math.value) && l.math.value > 0 && l.math.unit, l.id);
  }
  for (const c of CAPSTONES) {
    for (const d of DIMS) assert.equal(c.ref[d.id].length, 2, `${c.id}:${d.id}`);
    assert.ok(c.use.length > 20 && c.figure.steps.every((s) => s.words.length > 20), c.id);
  }
  QUESTIONS.forEach((q, i) => {
    assert.equal(q.options.length, 4); assert.ok(q.answer >= 0 && q.answer < 4);
    assert.ok(LESSONS.some((l) => l.id === q.lesson));
    if (i) assert.notEqual(q.track, QUESTIONS[i - 1].track);
  });
});
test('completion starts the ladder only after every activity, and repeated activities do not reset it', () => {
  let u = emptyUnit();
  for (const s of LOOP.slice(0, -1)) u = completeStep(u, s, NOW);
  assert.equal(u.learnedAt, undefined);
  u = completeStep(u, 'lab', NOW);
  assert.equal(Date.parse(u.due!), NOW + DAY);
  const repeated = completeStep(u, 'study', NOW + 2 * DAY);
  assert.equal(repeated.due, u.due); assert.equal(repeated.learnedAt, u.learnedAt);
  const p = emptyProgress(); p.units.workloads = u;
  assert.equal(nextStep(p)?.id, 'pages-indexes');
});
test('reviews follow 1/3/7/21 days, preserve late spacing and retry lapses tomorrow', () => {
  let u = learned();
  u = review(u, true, NOW + DAY); assert.equal(Date.parse(u.due!), NOW + 3 * DAY);
  u = review(u, true, NOW + 3 * DAY); assert.equal(Date.parse(u.due!), NOW + 7 * DAY);
  u = review(u, true, NOW + 7 * DAY); assert.equal(Date.parse(u.due!), NOW + 21 * DAY);
  u = review(u, true, NOW + 21 * DAY); assert.equal(u.due, undefined); assert.equal(u.rung, 4);
  assert.equal(Date.parse(review(learned(), true, NOW + 30 * DAY).due!), NOW + 32 * DAY);
  const lapse = review(learned(), false, NOW + 2 * DAY);
  assert.equal(lapse.lapses, 1); assert.equal(lapse.rung, 0); assert.equal(Date.parse(lapse.due!), NOW + 3 * DAY);
  assert.throws(() => review(emptyUnit(), true, NOW));
});
test('revision uses recency, lapses, activity and an exact capped remainder', () => {
  const p = emptyProgress();
  for (const l of LESSONS.slice(0, 12)) p.units[l.id] = learned();
  p.units.workloads.lapses = 2;
  const rev = revisionPlan(p, NOW + 30 * DAY);
  assert.equal(rev.away, 30); assert.equal(rev.cap, 8); assert.equal(rev.items.length, 8); assert.equal(rev.more, 4);
  assert.equal(rev.items[0].id, 'workloads');
  assert.ok(rev.items[0].reason.some((r) => r.includes('Forgotten')));
  const retained = { ...learned(), rung: 4, due: undefined, lastReview: new Date(NOW).toISOString() };
  const other = emptyProgress(); other.units.workloads = retained;
  assert.equal(revisionPlan(other, NOW + 41 * DAY).total, 0);
  assert.equal(revisionPlan(other, NOW + 42 * DAY).total, 1);
  other.units.workloads = completeStep(retained, 'study', NOW + 40 * DAY);
  assert.equal(revisionPlan(other, NOW + 42 * DAY).total, 0);
  assert.deepEqual(interleave(['S1', 'S2', 'D1', 'D2'], (x) => x[0]), ['S1', 'D1', 'S2', 'D2']);
});
test('weak dimensions recommend underlying lessons, redo closes only on a passing later attempt', () => {
  const p = emptyProgress(), a = attempt(NOW, Object.fromEntries(DIMS.filter((d) => d.id !== 'capacity').map((d) => [d.id, [0, 1]])));
  p.designs.ledger = recordAttempt(undefined, a);
  assert.ok(revisionPlan(p, NOW).items.some((x) => x.id === 'capacity'));
  assert.equal(Date.parse(p.designs.ledger.redo!), NOW + 7 * DAY);
  const full: Attempt['covered'] = Object.fromEntries(DIMS.map((d) => [d.id, [0, 1]]));
  const pass = attempt(NOW + 7 * DAY, full);
  assert.equal(pass.score, 100);
  assert.ok(recordAttempt(undefined, pass).redo, 'a first passing attempt still gets a redo');
  p.designs.ledger = recordAttempt(p.designs.ledger, pass);
  assert.equal(p.designs.ledger.redo, undefined);
  assert.equal(revisionPlan(p, NOW + 48 * DAY).total, 0);
  assert.ok(revisionPlan(p, NOW + 49 * DAY).items.some((x) => x.id === 'ledger'));
  assert.equal(scoreAttempt({ model: [0, 0, 1, 99, -1] }, CAPSTONES[0]), 13);
});
test('database sync excludes drafts/sketches and restores the local private fields', () => {
  const local = JSON.stringify({ state: { progress: { ...emptyProgress(), drafts: { explanation: 'private example' }, canvases: { room: [[{ x: 1, y: 2 }]] }, units: { workloads: learned() } } }, version: 0 });
  assert.ok(isSyncKey('lp:db:progress'));
  const cloud = stripForCloud(local);
  assert.ok(!cloud.includes('private example')); assert.ok(!cloud.includes('canvases'));
  assert.deepEqual(JSON.parse(graftDeviceOnly(cloud, local)), JSON.parse(local));
});
test('capacity examples keep explicit units and representative arithmetic matches', () => {
  assert.equal(LESSONS.find((l) => l.id === 'capacity')!.math.value, 3600000 / (1500 - 1000) / 3600);
  assert.equal(LESSONS.find((l) => l.id === 'columnar')!.math.value, 2000 * 0.05 * 0.1);
  assert.equal(LESSONS.find((l) => l.id === 'backup-pitr')!.math.value, 1000000 / 200 / 60);
  assert.equal(LESSONS.find((l) => l.id === 'lakehouse')!.math.value, 5000 * 400 * 86400 / 1e9);
});
test('reviewing before the due date is practice: the ladder cannot be finished on day 0', () => {
  let u = learned();
  for (let i = 0; i < 6; i++) u = review(u, true, NOW + i * 1000);
  assert.equal(u.rung, 0);
  assert.equal(Date.parse(u.due!), NOW + DAY);
  assert.equal(isEarly(u, NOW), true);
  assert.equal(isEarly(u, NOW + DAY), false);
  // Forgetting still counts at any time.
  assert.equal(review(u, false, NOW + 1000).lapses, u.lapses + 1);
  assert.equal(review(u, true, NOW + DAY).rung, 1);
});
