import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { desdReviewReport } from './reviewReport.ts';

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 11, 28, 12);
const card = (due: number) => ({ reps: 1, interval: 2, ease: 2.5, due: new Date(due).toISOString() });

const PATTERNS = [
  { id: 'cdc', title: 'Change data capture', quiz: [{ id: 'c1' }, { id: 'c2' }] },
  { id: 'lake', title: 'Lakehouse', quiz: [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }] },
  { id: 'stream', title: 'Streaming joins', quiz: [{ id: 's1' }] },
];
const cards = {
  c1: card(NOW - DAY),
  l1: card(NOW - 3 * DAY),
  l2: card(NOW - 2 * DAY),
  l3: card(NOW + 2 * DAY),
  s1: card(NOW + 20 * DAY),
  bad: { reps: 0, interval: 0, ease: 2.5, due: 'not a date' },
};
const labels = (items?: { label: string }[]) => new Set((items ?? []).map((r) => r.label));

test('the DE System Design schedule reproduces the reported reviews now and as cards fall due later', () => {
  const r0 = desdReviewReport(PATTERNS, { ...cards, c2: cards.bad }, NOW);
  const summary = { completed: 0, total: 3, ...r0 };
  assert.equal(r0.dueForReview, 3);
  assert.equal(r0.schedule.at.length, 5); // the unparseable card is neither counted nor scheduled
  assert.deepEqual(r0.reviews.map((r) => r.label), ['Review: Lakehouse', 'Review: Change data capture']);
  assert.ok(r0.schedule.items.every((i) => !/overdue|today/.test(i.detail ?? '')));

  const live0 = liveSummary(summary, NOW);
  assert.equal(live0.dueForReview, r0.dueForReview);
  assert.deepEqual(labels(live0.reviews), labels(r0.reviews));

  const later = NOW + 3 * DAY;
  const r1 = desdReviewReport(PATTERNS, { ...cards, c2: cards.bad }, later);
  const live1 = liveSummary(summary, later);
  assert.equal(r1.dueForReview, 4);
  assert.equal(live1.dueForReview, r1.dueForReview);
  assert.deepEqual(labels(live1.reviews), labels(r1.reviews));
});
