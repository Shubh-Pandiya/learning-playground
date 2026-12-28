/* Pure (no React, no store) so it can be checked headlessly. */
import type { ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import type { ReviewSchedule, ScheduledReview } from '../../shared/progress/reviewSchedule.ts';
import type { PlanItem } from '../../shared/progress/summary.ts';
import { groupedSchedule } from '../../shared/progress/reviewGroups.ts';

const dueAt = (card: ReviewCard) => new Date(card.due).getTime();

/**
 * Everything the System Design card counts in `dueForReview`, due or not: pattern quiz cards (one
 * "Review: <pattern>" line each, as the course lists them), every LLD card (one "LLD design
 * decisions" line) and the study path's revision items (`pathSchedule`).
 */
export function sdSchedule(input: {
  patterns: readonly { id: string; title: string; quiz: readonly { id: string }[] }[];
  cards: Record<string, ReviewCard>;
  lldCards: Record<string, ReviewCard>;
  path: readonly ScheduledReview[];
  now: number;
}): ReviewSchedule {
  const entries: { group: string; due: number }[] = [];
  const items = new Map<string, PlanItem>();
  input.path.forEach(({ due, ...item }, i) => {
    entries.push({ group: `path:${i}`, due });
    items.set(`path:${i}`, item);
  });
  for (const p of input.patterns) for (const q of p.quiz) if (input.cards[q.id]) entries.push({ group: `pattern:${p.id}`, due: dueAt(input.cards[q.id]) });
  for (const card of Object.values(input.lldCards)) entries.push({ group: 'lld', due: dueAt(card) });
  const titles = new Map(input.patterns.map((p) => [p.id, p.title]));
  return groupedSchedule(entries, input.now, (group, n) => {
    if (group === 'lld') return { label: 'Review: LLD design decisions', path: '/system-design/lld/review', kind: 'review', minutes: Math.max(2, Math.round(n * 1.2)), detail: 'recall LLD design decisions' };
    if (group.startsWith('pattern:')) return { label: `Review: ${titles.get(group.slice(8))}`, path: '/system-design/review', kind: 'review', minutes: Math.max(2, n * 1.5), detail: 'recall from memory' };
    return items.get(group)!;
  });
}
