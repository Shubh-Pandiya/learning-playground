import type { ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import type { ScheduledReview } from '../../shared/progress/reviewSchedule.ts';

/** Every concept with a recall card, due or not, for the home page's review schedule. */
export function conceptReviews(concepts: readonly { id: string; title: string }[], prog: Record<string, { card?: ReviewCard } | undefined>): ScheduledReview[] {
  return concepts.flatMap((c) => {
    const card = prog[c.id]?.card;
    return card ? [{ label: `Review: ${c.title}`, path: '/sql/review', kind: 'review' as const, minutes: 3, detail: 'recall from memory', due: new Date(card.due).getTime() }] : [];
  });
}
