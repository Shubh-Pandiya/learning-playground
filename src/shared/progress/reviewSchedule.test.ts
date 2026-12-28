import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary, makeSchedule, SCHEDULE_ITEMS } from './reviewSchedule.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 12);

test('reviews that fall due after the course last reported are counted and listed', () => {
  const schedule = makeSchedule([
    { label: 'Review: B', path: '/b', due: NOW + DAY, detail: 'recall from memory' },
    { label: 'Review: A', path: '/a', due: NOW - 3 * DAY },
    { label: 'Review: C', path: '/c', due: NOW + 9 * DAY },
  ]);
  const stale = { completed: 1, total: 3, dueForReview: 1, reviews: [], schedule };
  const today = liveSummary(stale, NOW);
  assert.equal(today.dueForReview, 1);
  assert.deepEqual(today.reviews!.map((r) => [r.label, r.detail]), [['Review: A', '3 days overdue']]);
  const tomorrow = liveSummary(stale, NOW + DAY + 1);
  assert.equal(tomorrow.dueForReview, 2);
  assert.equal(tomorrow.reviews![1].detail, 'recall from memory · due today');
});

test('summaries without a schedule are left alone, and the labelled list stays small', () => {
  const legacy = { completed: 0, total: 1, dueForReview: 4 };
  assert.equal(liveSummary(legacy, NOW), legacy);
  const many = makeSchedule(Array.from({ length: 200 }, (_, i) => ({ label: `R${i}`, path: '/x', due: NOW - i })));
  assert.equal(many.at.length, 200);
  assert.equal(many.items.length, SCHEDULE_ITEMS);
  assert.equal(many.items[0].label, 'R199');
  assert.equal(liveSummary({ completed: 0, total: 1, schedule: many }, NOW).dueForReview, 200);
});
