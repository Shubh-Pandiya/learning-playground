import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { kafkaReviewReport, type KafkaReviewState } from './reviewReport.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 12);
const iso = (ms: number) => new Date(ms).toISOString();
const card = (due: number) => ({ reps: 1, interval: 2, ease: 2.5, due: iso(due) });

const ALL = [
  { id: 'q:basics:0', source: '1. Basics' },
  { id: 'q:basics:1', source: '1. Basics' },
  { id: 'p:basics:2', source: '1. Basics' },
  { id: 'q:groups:0', source: '2. Groups' },
  { id: 'q:groups:1', source: '2. Groups' },
  { id: 'q:locked:0', source: '3. Locked' },
  { id: 'd:log:0', source: 'Internals · Log' },
  { id: 'd:log:1', source: 'Internals · Log' },
];
const state: KafkaReviewState = {
  lessons: { basics: { learnDone: true }, groups: { learnDone: true }, locked: { learnDone: false } },
  dives: { log: { done: true } },
  cards: {
    'q:basics:0': card(NOW - 2 * DAY),
    'q:basics:1': card(NOW + 5 * DAY),
    'q:groups:0': card(NOW + 2 * DAY),
    'q:groups:1': card(NOW + 10 * DAY),
    'q:locked:0': card(NOW - DAY),
    'd:log:0': card(NOW + DAY),
  },
};
const labels = (items?: { label: string }[]) => new Set((items ?? []).map((r) => r.label));

test('the Kafka schedule reproduces the reported reviews now and as cards fall due later', () => {
  const r0 = kafkaReviewReport(ALL, state, NOW);
  const summary = { completed: 0, total: 1, ...r0 };
  // basics: q0 overdue + p2 studied-but-ungraded; locked: graded card still counts; log: d1 ungraded.
  assert.equal(r0.dueForReview, 4);
  assert.equal(r0.schedule.at.length, 8);
  assert.ok(r0.schedule.items.every((i) => !/overdue|today/.test(i.detail ?? '')));

  const live0 = liveSummary(summary, NOW);
  assert.equal(live0.dueForReview, r0.dueForReview);
  assert.deepEqual(labels(live0.reviews), labels(r0.reviews));

  const later = NOW + 3 * DAY;
  const r1 = kafkaReviewReport(ALL, state, later);
  const live1 = liveSummary(summary, later);
  assert.equal(r1.dueForReview, 6);
  assert.equal(live1.dueForReview, r1.dueForReview);
  assert.deepEqual(labels(live1.reviews), labels(r1.reviews));
  assert.ok(labels(live1.reviews).has('Review Kafka: 2. Groups'));
});
