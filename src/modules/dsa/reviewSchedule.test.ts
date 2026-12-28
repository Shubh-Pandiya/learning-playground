import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { isDue, newCard, type ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import type { ProblemProgress } from './progress-rules.ts';
import { dsaSchedule, problemReviews, visualReviews, type ProblemRef } from './reviewSchedule.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T12:00:00Z');
const card = (due: number): ReviewCard => ({ ...newCard(), due: new Date(due).toISOString() });
const roadmap: ProblemRef[] = ['two-sum', 'three-sum', 'valid-parens', 'lru'].map((id, i) => ({ id, title: `Problem ${i}`, patternName: i % 2 ? 'Two Pointers' : 'Hashing' }));
const prog: Record<string, ProblemProgress> = {
  'two-sum': { card: card(NOW - 3 * DAY) },
  'three-sum': { card: card(NOW + 2 * DAY) },
  'valid-parens': { visualized: true },
  lru: { card: { ...card(NOW), due: 'not a date' } },
  'not-in-roadmap': { card: card(NOW - DAY) },
};
const cards: Record<string, ReviewCard> = { arrays: card(NOW - DAY), stack: card(NOW + 4 * DAY), 'not-a-lesson': card(NOW - DAY) };

/** What the DSA reporter counts and lists at `now` (its reviews before the 5-item cap). */
function reported(now: number) {
  const visual = visualReviews(cards, now);
  return {
    due: roadmap.filter((p) => isDue(prog[p.id]?.card, new Date(now))).length + visual.length,
    reviews: [...problemReviews(roadmap, prog, now), ...visual],
  };
}
const pairs = (items: { label: string; detail?: string }[]) => items.map((r) => `${r.label} | ${r.detail}`).sort();

test('the DSA schedule counts and lists problem and Visual Lab reviews exactly as the course does', () => {
  const summary = { completed: 0, total: 4, dueForReview: reported(NOW).due, schedule: dsaSchedule(roadmap, prog, cards) };
  for (const t of [NOW, NOW + 3 * DAY, NOW + 5 * DAY]) {
    const live = liveSummary(summary, t), course = reported(t);
    assert.equal(live.dueForReview, course.due, `count at +${(t - NOW) / DAY}d`);
    assert.deepEqual(pairs(live.reviews!), pairs(course.reviews));
  }
  assert.equal(reported(NOW).due, 2);
  assert.equal(reported(NOW + 3 * DAY).due, 3);
  assert.equal(liveSummary(summary, NOW).reviews![0].detail, 'recall from memory · 3 days overdue');
  assert.ok(summary.schedule.items.every((r) => !/overdue|today/.test(r.detail ?? '')));
});
