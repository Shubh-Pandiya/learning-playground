import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { aiDueReviews, aiSchedule } from './reviewPlan.ts';
import { nextInterval } from './ladder.ts';
import { LESSONS } from './curriculum.ts';
import { ROLE_COURSES } from './roles/catalog.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T12:00:00Z');

test('the AI schedule counts every due question but lists each lesson once, as the course does', () => {
  const multi = LESSONS.find((l) => l.quiz.length > 1)!, backend = ROLE_COURSES.backend.lessons[0], data = ROLE_COURSES.data.lessons[1];
  const reviews = {
    [`${LESSONS[0].id}:0`]: { due: NOW - 2 * DAY },
    [`${multi.id}:0`]: { due: NOW - DAY },
    [`${multi.id}:1`]: { due: NOW + 2 * DAY },
    [`${backend.id}:0`]: { due: NOW + 3 * DAY },
    [`${data.id}:0`]: { due: NOW + 40 * DAY },
    'retired-lesson:0': { due: NOW - DAY },
  };
  const summary = { completed: 0, total: LESSONS.length, dueForReview: aiDueReviews(reviews, NOW).count, schedule: aiSchedule(reviews) };
  for (const t of [NOW, NOW + 3 * DAY, NOW + 50 * DAY]) {
    const live = liveSummary(summary, t), course = aiDueReviews(reviews, t);
    assert.equal(live.dueForReview, course.count);
    assert.deepEqual(live.reviews!.map((r) => `${r.label} ${r.path}`).sort(), course.items.map((r) => `${r.label} ${r.path}`).sort());
  }
  assert.deepEqual([NOW, NOW + 3 * DAY, NOW + 50 * DAY].map((t) => liveSummary(summary, t).dueForReview), [2, 4, 5]);
  assert.equal(liveSummary(summary, NOW + 3 * DAY).reviews!.length, 3);
});

test('correct answers climb the 1/3/7/21 ladder, and old doubling intervals keep working', () => {
  assert.deepEqual([undefined, 0, 1, 3, 7, 21].map(nextInterval), [1, 1, 3, 7, 21, 21]);
  // Saved by the old 1/2/4/8/16/30 ladder: each steps to the next new rung, never back to 1.
  assert.deepEqual([2, 4, 8, 16, 30].map(nextInterval), [3, 7, 21, 21, 21]);
  assert.equal(nextInterval(Number.NaN), 1);
});
