import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary, makeSchedule } from '../../shared/progress/reviewSchedule.ts';
import { isDue, type ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import { conceptReviews } from './schedule.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T09:00:00Z');
const card = (due: number): ReviewCard => ({ reps: 1, interval: 1, ease: 2.5, due: new Date(due).toISOString() });
const concepts = ['joins', 'window', 'cte', 'index'].map((id) => ({ id, title: id.toUpperCase() }));
const prog: Record<string, { card?: ReviewCard }> = { joins: { card: card(NOW - 3 * DAY) }, window: { card: card(NOW + 2 * DAY) }, cte: {}, index: { card: card(NOW) } };

test('the schedule matches isConceptDue now and after more cards fall due', () => {
  const summary = { completed: 0, total: 4, schedule: makeSchedule(conceptReviews(concepts, prog)) };
  const counts = [NOW, NOW + 3 * DAY].map((t) => {
    const due = concepts.filter((c) => isDue(prog[c.id].card, new Date(t)));
    const live = liveSummary(summary, t);
    assert.equal(live.dueForReview, due.length);
    assert.deepEqual(new Set(live.reviews!.map((r) => r.label)), new Set(due.map((c) => `Review: ${c.title}`)));
    return live.dueForReview;
  });
  assert.deepEqual(counts, [2, 3]);
  assert.equal(liveSummary(summary, NOW).reviews![0].detail, 'recall from memory · 3 days overdue');
});
