import type { PlanItem } from '../../shared/progress/summary';
import type { ReviewCard } from '../../shared/progress/spacedRepetition';
import type { ReviewSchedule } from '../../shared/progress/reviewSchedule';
import { groupedSchedule } from '../../shared/progress/reviewGroups.ts';

/** The parts of a pattern the home report needs. */
export interface DesdQuizPattern {
  id: string;
  title: string;
  quiz: { id: string }[];
}

const cardsWord = (n: number) => `${n} recall card${n > 1 ? 's' : ''}`;
const label = (title: string) => `Review: ${title}`;
const minutes = (n: number) => Math.max(2, n * 1.5);

/**
 * What DE System Design reports about reviews at `now`: due quiz cards (only questions already
 * graded once have a card), one plan line per pattern (most cards first), and the schedule of
 * every card.
 */
export function desdReviewReport(patterns: DesdQuizPattern[], cards: Record<string, ReviewCard>, now: number): { dueForReview: number; reviews: PlanItem[]; schedule: ReviewSchedule } {
  const entries: { group: string; due: number }[] = [];
  for (const p of patterns) for (const q of p.quiz) if (cards[q.id]) entries.push({ group: p.id, due: new Date(cards[q.id].due).getTime() });
  const due = entries.filter((e) => e.due <= now);
  const title = new Map(patterns.map((p) => [p.id, p.title]));
  const per = new Map<string, number>();
  for (const d of due) per.set(d.group, (per.get(d.group) ?? 0) + 1);
  const reviews = [...per.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([id, n]) => ({ label: label(title.get(id)!), path: '/de-system-design/review', kind: 'review' as const, minutes: minutes(n), detail: `${cardsWord(n)} due` }));
  const schedule = groupedSchedule(entries, now, (id, n) => ({ label: label(title.get(id)!), path: '/de-system-design/review', kind: 'review', minutes: minutes(n), detail: cardsWord(n) }));
  return { dueForReview: due.length, reviews, schedule };
}
