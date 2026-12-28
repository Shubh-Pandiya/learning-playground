import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAPSTONES, DIMS, MOCK_MINUTES } from './capstones.ts';
import { LESSONS, LOOP, PHASES } from './curriculum.ts';
import { QUESTIONS, mixedSet } from './questions.ts';
import { LOCAL_LABS } from './localLabs.ts';
import { attemptFor, completeStep, done, emptyProgress, emptyUnit, interleave, isEarly, nextStep, recordAttempt, review, revisionPlan, ROADMAP, scoreAttempt, stepPath, type Attempt } from './schedule.ts';
import { graftDeviceOnly, isSyncKey, stripForCloud } from '../../shared/cloud/policy.ts';

const DAY = 86400000, NOW = Date.parse('2026-10-01T12:00:00Z');
const learned = (at = NOW) => LOOP.reduce((u, s) => completeStep(u, s, at), emptyUnit());
const full: Attempt['covered'] = Object.fromEntries(DIMS.map((d) => [d.id, [0, 1]]));
const attempt = (at = NOW, covered: Attempt['covered'] = {}, id = 'checkout') => attemptFor(id, { id: 'test', at: new Date(at).toISOString(), seconds: 2100, mode: 'solo', covered });

test('all competency areas have authored mechanisms, diagrams, exercises and specific interview reasoning', () => {
  assert.equal(LESSONS.length, 36); assert.equal(PHASES.length, 12); assert.equal(CAPSTONES.length, 6);
  assert.equal(new Set([...LESSONS, ...CAPSTONES].map((x) => x.id)).size, 42);
  for (const phase of PHASES) assert.equal(LESSONS.filter((l) => l.phase === phase.id).length, 3, phase.id);
  const allowed = ['/system-design/path', '/databases', '/kafka', '/sql/lab', '/sql/isolation', '/sql/indexes', '/java-spring', '/ai'];
  for (const l of LESSONS) {
    assert.equal(l.points.length, 5, l.id); assert.equal(l.scenarios.length, 2, l.id);
    assert.equal(l.rapid.length, 5, `${l.id}: 5 rapid-fire`);
    const pointQs = new Set(l.points.map((x) => x.q));
    for (const r of l.rapid) assert.ok(!pointQs.has(r.q) && r.a.length > 20, `${l.id}: rapid-fire differs from study points`);
    for (const text of [l.analogy, l.use, l.failure, l.tradeoff, l.tools, l.lab.task, l.lab.expect, l.math.caveat]) assert.ok(text.length > 35, `${l.id}: ${text}`);
    for (const p of l.points) assert.ok(p.q && p.a.length > 35 && p.why.length > 25, l.id);
    for (const s of l.scenarios) assert.ok(s.q.length > 25 && s.a.length > 60, l.id);
    assert.ok(l.figure.steps.length >= 3 && l.figure.steps.length <= 5, l.id);
    for (const s of l.figure.steps) assert.ok(s.label && s.words.length > 35, l.id);
    assert.ok(l.strategies.length >= 2 && l.strategies.every((s) => s.length > 35), l.id);
    assert.ok(allowed.includes(l.lab.to), l.id);
    assert.equal(new URL(l.source.url).protocol, 'https:');
    assert.ok(Number.isFinite(l.math.value) && l.math.value > 0 && l.math.unit, l.id);
  }
  assert.equal(new Set(LESSONS.map((l) => l.lab.task)).size, 36);
  assert.equal(new Set(LESSONS.flatMap((l) => l.scenarios.map((s) => s.q))).size, 72);
});
test('capstones have distinct briefs, staged guidance, actionable rubric points and valid repair targets', () => {
  assert.deepEqual(CAPSTONES.map((c) => c.mode), ['worked', 'worked', 'faded', 'faded', 'solo', 'solo']);
  assert.equal(MOCK_MINUTES, 35);
  const answers: string[] = [];
  for (const c of CAPSTONES) {
    assert.ok(c.prompt.length > 200 && c.hints.length === 3);
    for (const d of DIMS) {
      assert.ok(LESSONS.some((l) => l.id === d.lesson), d.id);
      assert.equal(c.ref[d.id].length, 2);
      for (const p of c.ref[d.id]) { assert.ok(p.a.length > 45 && p.why.length > 35, `${c.id}:${d.id}`); answers.push(p.a); }
    }
  }
  assert.equal(new Set(answers).size, answers.length);
});
test('mixed decisions are topic-specific, have plausible unique choices and retrieve earlier areas when possible', () => {
  assert.equal(QUESTIONS.length, 36);
  for (const q of QUESTIONS) {
    assert.equal(q.options.length, 4); assert.equal(new Set(q.options).size, 4);
    assert.ok(q.answer >= 0 && q.answer < 4 && q.why.length > 40);
    const index = LESSONS.findIndex((l) => l.id === q.lesson); assert.ok(index >= 0);
    const pair = mixedSet(q.lesson); assert.equal(new Set(pair.map((x) => x.id)).size, 2);
    if (index >= 3) {
      const prior = LESSONS.findIndex((l) => l.id === pair[1].lesson);
      assert.ok(prior < index); assert.notEqual(LESSONS[prior].phase, LESSONS[index].phase);
    }
  }
  assert.throws(() => mixedSet('missing'));
});
test('local exercises name prerequisites, bounded experiments, observations and targeted cleanup', () => {
  for (const l of LOCAL_LABS) {
    for (const text of [l.setup, l.commands, l.experiment, l.expected, l.cleanup, l.limitation]) assert.ok(text.length > 30, l.id);
    assert.ok(l.lessons.every((id) => LESSONS.some((lesson) => lesson.id === id)));
    assert.ok(!l.commands.includes('0.0.0.0') && !l.commands.includes('rm -rf'));
  }
});
test('all activities precede acquisition; repeating one never resets the ladder', () => {
  let u = emptyUnit();
  for (const s of LOOP.slice(0, -1)) u = completeStep(u, s, NOW);
  assert.equal(u.learnedAt, undefined);
  u = completeStep(u, 'lab', NOW);
  assert.equal(Date.parse(u.due!), NOW + DAY);
  const repeated = completeStep(u, 'study', NOW + DAY);
  assert.equal(repeated.due, u.due); assert.equal(repeated.learnedAt, u.learnedAt);
  const p = emptyProgress(); assert.equal(nextStep(p)?.id, 'connections');
  p.units.connections = u; assert.equal(nextStep(p)?.id, 'http');
  for (const l of LESSONS) p.units[l.id] = learned();
  assert.equal(nextStep(p)?.id, 'checkout');
  assert.ok(!done(ROADMAP[36], p)); p.designs.checkout = recordAttempt(undefined, attempt());
  assert.ok(done(ROADMAP[36], p)); assert.equal(nextStep(p)?.id, 'tenant-api');
  assert.equal(stepPath(ROADMAP[36]), '/backend/design/checkout');
});
test('the exact ladder, late spacing and lapse recovery remain explicit', () => {
  let u = learned();
  for (const [at, next] of [[1, 3], [3, 7], [7, 21]]) {
    u = review(u, true, NOW + at * DAY); assert.equal(Date.parse(u.due!), NOW + next * DAY);
  }
  u = review(u, true, NOW + 21 * DAY); assert.equal(u.rung, 4); assert.equal(u.due, undefined);
  assert.equal(Date.parse(review(learned(), true, NOW + 30 * DAY).due!), NOW + 32 * DAY);
  const lapse = review(learned(), false, NOW + 2 * DAY);
  assert.equal(lapse.lapses, 1); assert.equal(lapse.rung, 0); assert.equal(Date.parse(lapse.due!), NOW + 3 * DAY);
  const retainedLapse = review(u, false, NOW + 70 * DAY);
  assert.equal(Date.parse(retainedLapse.due!), NOW + 71 * DAY);
  assert.equal(review(retainedLapse, true, NOW + 71 * DAY).due, undefined);
  assert.throws(() => review(emptyUnit(), true, NOW));
});
test('revision honors exact due instants, per-topic recency, lapses, return caps and exact remainders', () => {
  const p = emptyProgress(); p.units.connections = learned();
  assert.equal(revisionPlan(p, NOW + DAY - 1).total, 0);
  assert.equal(revisionPlan(p, NOW + DAY).total, 1);
  for (const l of LESSONS.slice(0, 12)) p.units[l.id] = learned();
  p.units.connections.lapses = 2;
  for (const [away, cap] of [[1, 5], [7, 6], [21, 8]]) {
    const r = revisionPlan(p, NOW + away * DAY);
    assert.equal(r.cap, cap); assert.equal(r.items.length, cap); assert.equal(r.more, 12 - cap); assert.equal(r.total, 12);
    assert.equal(r.items[0].id, 'connections');
    assert.equal(new Set(r.items.map((x) => `${x.kind}:${x.id}`)).size, cap);
  }
  const r = emptyProgress(); r.units.connections = { ...learned(), rung: 4, due: undefined, lastReview: new Date(NOW).toISOString() };
  assert.equal(revisionPlan(r, NOW + 42 * DAY - 1).total, 0);
  assert.equal(revisionPlan(r, NOW + 42 * DAY).total, 1);
  r.units.connections = completeStep(r.units.connections, 'study', NOW + 40 * DAY);
  assert.equal(revisionPlan(r, NOW + 42 * DAY).total, 0);
  assert.deepEqual(interleave(['A1', 'A2', 'B1', 'B2'], (x) => x[0]), ['A1', 'B1', 'A2', 'B2']);
});
test('weak rubric mapping repairs underlying lessons; only a later passing attempt clears redo', () => {
  const p = emptyProgress(), covered = { ...full, security: [] };
  const a = attempt(NOW, covered); p.designs.checkout = recordAttempt(undefined, a);
  assert.ok(revisionPlan(p, NOW).items.some((r) => r.id === 'authorization' && !r.review));
  p.units.authorization = learned();
  assert.equal(revisionPlan(p, NOW).items.filter((r) => r.id === 'authorization').length, 1);
  assert.equal(Date.parse(p.designs.checkout.redo!), NOW + 7 * DAY);
  assert.ok(recordAttempt(undefined, attempt(NOW, full)).redo);
  p.designs.checkout = recordAttempt(p.designs.checkout, attempt(NOW + 7 * DAY, full));
  assert.equal(p.designs.checkout.redo, undefined);
  assert.ok(!revisionPlan(p, NOW + 49 * DAY - 1).items.some((r) => r.id === 'checkout'));
  assert.ok(revisionPlan(p, NOW + 49 * DAY).items.some((r) => r.id === 'checkout'));
  assert.equal(scoreAttempt({ correctness: [0, 0, 1, 99, -1, 1.5] }, CAPSTONES[0]), 13);
  assert.equal(attempt(NOW, full).score, 100);
  assert.throws(() => attempt(NOW, {}, 'missing'));
  assert.throws(() => attemptFor('checkout', { id: 'bad', at: 'invalid', seconds: -1, covered: {}, mode: 'solo' }));
});
test('backend cloud progress excludes free text/sketches and restores device-only fields without touching another namespace', () => {
  const local = JSON.stringify({ state: { progress: { ...emptyProgress(), drafts: { explanation: 'private draft' }, canvases: { test: [[{ x: 1, y: 2 }]] }, units: { connections: learned() } } }, version: 0 });
  assert.ok(isSyncKey('lp:backend:progress')); assert.ok(isSyncKey('lp:db:progress'));
  assert.ok(!isSyncKey('lp:backend:unreviewed'));
  const cloud = stripForCloud(local);
  assert.ok(!cloud.includes('private draft') && !cloud.includes('canvases'));
  assert.deepEqual(JSON.parse(graftDeviceOnly(cloud, local)), JSON.parse(local));
});
test('representative capacity examples use the stated arithmetic and units', () => {
  const value = (id: string) => LESSONS.find((l) => l.id === id)!.math.value;
  assert.equal(value('connections'), 2000 * 0.05);
  assert.equal(value('memory'), 5000 * 40 / 1024);
  assert.equal(value('profiling'), 1 / (0.4 + 0.6 / 2));
  assert.equal(value('cost'), 240 / 120000);
  assert.equal(value('incidents'), 600000 / 200 / 60);
  assert.equal(value('streams'), 2400000 / (14000 - 10000));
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
