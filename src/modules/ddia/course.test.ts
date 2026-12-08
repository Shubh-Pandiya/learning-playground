import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CHAPTERS, COVERAGE, LESSONS, LOOP, lessonPath } from './curriculum.ts';
import { SOURCE_SCOPE } from './scope.ts';
import { checkMath, completeStep, emptyProgress, emptyUnit, nextLesson, recordReview, revisionPlan } from './schedule.ts';
import { graftDeviceOnly, isSyncKey, stripForCloud } from '../../shared/cloud/policy.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-01T12:00:00Z');
const learned = () => LOOP.reduce((u, step) => completeStep(u, step, NOW), emptyUnit());

test('all twelve chapters provide the planned focused eight-part lesson shape', () => {
  assert.equal(LESSONS.length, 48);
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, 48);
  assert.deepEqual(CHAPTERS.map((c) => LESSONS.filter((l) => l.chapter === c.id).length), [3, 4, 4, 3, 5, 3, 4, 4, 5, 4, 4, 5]);
  for (const l of LESSONS) {
    assert.ok(l.intuition && l.tools && l.concepts.length >= 3, l.id);
    assert.ok(l.diagram.length >= 3 && l.strategies.length >= 2, l.id);
    assert.ok(l.concepts.every((c) => c.term && c.explanation.length > 35 && c.example.length > 20), l.id);
    assert.equal(l.questions.length, 5, l.id);
    assert.equal(l.scenarios.length, 2, l.id);
    assert.ok(l.questions.every((q) => q.q && q.a.length > 30), l.id);
    assert.ok(l.scenarios.every((q) => q.q && q.a.length > 40 && q.followUp), l.id);
    assert.ok(l.failure.story && l.failure.signal && l.failure.fix && l.tradeoff.gain && l.tradeoff.cost && l.tradeoff.avoid, l.id);
    assert.ok(l.lab.task && l.lab.observe && l.math.prompt && l.math.expression && Number.isFinite(l.math.answer) && l.math.unit && l.math.caveat, l.id);
    assert.ok(l.references.length && l.references.every((r) => new URL(r.url).protocol === 'https:'), l.id);
  }
});
test('independent source-topic checklist has explanatory evidence, not just tags or reference links', () => {
  const missing: string[] = [];
  for (const chapter of CHAPTERS) {
    const text = LESSONS.filter((l) => l.chapter === chapter.id).map((l) => [
      l.intuition, ...l.concepts.flatMap((c) => [c.term, c.explanation, c.example]),
      ...l.strategies, ...l.diagram.map((d) => d.detail),
      ...Object.values(l.failure), ...Object.values(l.tradeoff),
      ...l.questions.map((q) => q.a), ...l.scenarios.flatMap((s) => [s.a, s.followUp]),
      l.example?.code ?? '', l.example?.explanation ?? '',
    ].join('\n')).join('\n');
    for (const scope of SOURCE_SCOPE[chapter.id]) if (!scope.evidence.test(text)) missing.push(`chapter ${chapter.id}: ${scope.topic}`);
  }
  assert.deepEqual(missing, []);
  assert.equal(COVERAGE.length, LESSONS.reduce((n, l) => n + l.concepts.length, 0));
  assert.ok(COVERAGE.every((c) => c.path.startsWith(lessonPath(c.lesson)) && c.path.includes('section=concept-')));
});
test('completion is idempotent and only all activities start the retention ladder', () => {
  let unit = emptyUnit();
  for (const step of LOOP.slice(0, -1)) unit = completeStep(unit, step, NOW);
  assert.equal(unit.learnedAt, undefined);
  unit = completeStep(unit, 'lab', NOW);
  assert.equal(unit.due, NOW + DAY);
  assert.equal(completeStep(unit, 'study', NOW + DAY).due, NOW + DAY);
  const p = emptyProgress(); p.units[LESSONS[0].id] = unit;
  assert.equal(nextLesson(p)?.id, LESSONS[1].id);
  assert.deepEqual(JSON.parse(JSON.stringify(p)), p);
});
test('review spacing handles passes, late passes, lapses and unfinished lessons', () => {
  let unit = learned();
  unit = recordReview(unit, true, [], NOW + DAY); assert.equal(unit.due, NOW + 3 * DAY);
  unit = recordReview(unit, true, [], NOW + 3 * DAY); assert.equal(unit.due, NOW + 7 * DAY);
  unit = recordReview(unit, false, ['mechanism'], NOW + 7 * DAY);
  assert.equal(unit.due, NOW + 8 * DAY); assert.equal(unit.lapses, 1); assert.equal(unit.rung, 2);
  unit = recordReview(unit, true, [], NOW + 8 * DAY); assert.equal(unit.due, NOW + 22 * DAY);
  unit = recordReview(unit, true, [], NOW + 22 * DAY); assert.equal(unit.due, undefined);
  assert.equal(recordReview(learned(), true, [], NOW + 30 * DAY).due, NOW + 32 * DAY);
  assert.throws(() => recordReview(emptyUnit(), true, [], NOW));
});
test('absence changes caps, priorities consider lapses and stable chapter interleaving', () => {
  const p = emptyProgress();
  for (const l of LESSONS.slice(0, 12)) p.units[l.id] = learned();
  p.units[LESSONS[0].id].lapses = 2;
  assert.equal(revisionPlan(p, NOW + DAY - 1).total, 0);
  assert.equal(revisionPlan(p, NOW + DAY).cap, 5);
  assert.equal(revisionPlan(p, NOW + 7 * DAY).cap, 6);
  const rev = revisionPlan(p, NOW + 30 * DAY);
  assert.equal(rev.cap, 8); assert.equal(rev.more, 4); assert.equal(rev.items.length, 8);
  assert.equal(rev.items[0].lesson.id, LESSONS[0].id);
  assert.notEqual(rev.items[0].lesson.chapter, rev.items[1].lesson.chapter);
  const retained = emptyProgress(); retained.units[LESSONS[0].id] = { ...learned(), due: undefined, rung: 4 };
  assert.equal(revisionPlan(retained, NOW + 41 * DAY).total, 0);
  assert.equal(revisionPlan(retained, NOW + 42 * DAY).total, 1);
});
test('numeric feedback rejects blank/non-finite answers and respects stated tolerance', () => {
  assert.equal(checkMath('', 0), false); assert.equal(checkMath('Infinity', 1), false);
  assert.equal(checkMath('101', 100), true); assert.equal(checkMath('101.01', 100), false);
  assert.equal(checkMath('0', 0), true);
});
test('DDIA progress can sync without uploading learner drafts, preserving local drafts on download', () => {
  const local = JSON.stringify({ state: { progress: { ...emptyProgress(), drafts: { private: 'my original explanation' }, units: { [LESSONS[0].id]: learned() } } }, version: 0 });
  assert.equal(isSyncKey('lp:ddia:progress'), true);
  const cloud = stripForCloud(local);
  assert.equal(cloud.includes('my original explanation'), false);
  assert.deepEqual(JSON.parse(graftDeviceOnly(cloud, local)), JSON.parse(local));
});
