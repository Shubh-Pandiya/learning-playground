import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { dmReviewReport } from './reviewReport.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 12);
const card = (due: number) => ({ reps: 1, interval: 2, ease: 2.5, due: new Date(due).toISOString() });

const TOPICS = [
  { id: 'keys', title: 'Keys', quiz: [{ id: 'k1' }, { id: 'k2' }, { id: 'k3' }] },
  { id: 'norm', title: 'Normalisation', quiz: [{ id: 'n1' }, { id: 'n2' }] },
  { id: 'star', title: 'Star schema', quiz: [{ id: 's1' }] },
  { id: 'lab', title: 'Lab', quiz: [] },
];
const cards = {
  k1: card(NOW - 4 * DAY),
  k2: card(NOW - DAY),
  k3: card(NOW + 6 * DAY),
  n1: card(NOW + 2 * DAY),
  s1: card(NOW + 9 * DAY),
  orphan: card(NOW - DAY), // not in any topic's quiz: not counted by the course, not scheduled
};
const labels = (items?: { label: string }[]) => new Set((items ?? []).map((r) => r.label));

test('the Data Modelling schedule reproduces the reported reviews now and as cards fall due later', () => {
  const r0 = dmReviewReport(TOPICS, cards, NOW);
  const summary = { completed: 0, total: 4, ...r0 };
  assert.equal(r0.dueForReview, 2);
  assert.equal(r0.schedule.at.length, 5);
  assert.deepEqual(r0.reviews.map((r) => [r.label, r.detail]), [['Recall: Keys', '2 questions due']]);
  assert.ok(r0.schedule.items.every((i) => !/overdue|today/.test(i.detail ?? '')));

  const live0 = liveSummary(summary, NOW);
  assert.equal(live0.dueForReview, r0.dueForReview);
  assert.deepEqual(labels(live0.reviews), labels(r0.reviews));
  assert.equal(live0.reviews![0].detail, '2 questions · 4 days overdue');

  const later = NOW + 3 * DAY;
  const r1 = dmReviewReport(TOPICS, cards, later);
  const live1 = liveSummary(summary, later);
  assert.equal(r1.dueForReview, 3);
  assert.equal(live1.dueForReview, r1.dueForReview);
  assert.deepEqual(labels(live1.reviews), labels(r1.reviews));
});
