import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { LESSONS, LOOP } from './curriculum.ts';
import { completeStep, emptyProgress, emptyUnit, recordReview, REFRESH_DAYS } from './schedule.ts';
import { courseSummary } from './summary.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T12:00:00Z');
const learned = (at: number) => LOOP.reduce((u, step) => completeStep(u, step, at), emptyUnit());

test('a DDIA summary keeps its due count and revision list current from its schedule alone', () => {
  const p = emptyProgress();
  p.units[LESSONS[0].id] = { ...learned(NOW - 3 * DAY), lapses: 1, gaps: ['quorum math'] };
  p.units[LESSONS[1].id] = learned(NOW - 12 * 3_600_000);
  p.units[LESSONS[2].id] = { ...learned(NOW - 90 * DAY), rung: 4, due: undefined, lastActive: NOW - (REFRESH_DAYS - 2) * DAY };
  p.units[LESSONS[3].id] = { ...recordReview({ ...learned(NOW - 90 * DAY), rung: 4 }, false, [], NOW - 10 * DAY), lastActive: NOW - 41 * DAY, due: NOW + 9 * DAY };
  p.units[LESSONS[4].id] = { ...LOOP.slice(1).reduce((u, s) => completeStep(u, s, NOW), emptyUnit()) };
  const reported = courseSummary(p, NOW);
  assert.ok(reported.schedule!.items.every((r) => !/overdue|untouched|today/.test(r.detail ?? '')));
  for (const t of [NOW, NOW + DAY, NOW + 3 * DAY, NOW + 10 * DAY]) {
    const live = liveSummary(reported, t), course = courseSummary(p, t);
    assert.equal(live.dueForReview, course.dueForReview);
    assert.deepEqual(live.reviews!.map((r) => r.label).sort(), course.reviews!.map((r) => r.label).sort());
  }
  assert.deepEqual([NOW, NOW + DAY, NOW + 3 * DAY].map((t) => liveSummary(reported, t).dueForReview), [1, 3, 4]);
  for (let t = NOW; t <= NOW + 60 * DAY; t += 3_600_000) assert.equal(liveSummary(reported, t).dueForReview, courseSummary(p, t).dueForReview);
});
