import type { PlanItem } from '../../shared/progress/summary';
import type { ReviewCard } from '../../shared/progress/spacedRepetition';
import type { ReviewSchedule } from '../../shared/progress/reviewSchedule';
import { groupedSchedule } from '../../shared/progress/reviewGroups.ts';

/** The parts of a recall card the home report needs (see `ALL_CARDS` in store.ts). */
export interface KafkaCardKey {
  /** `q:<lesson>:<i>`, `p:<lesson>:<i>` or `d:<dive>:<frame>` */
  id: string;
  source: string;
}

export interface KafkaReviewState {
  cards: Record<string, ReviewCard>;
  lessons: Record<string, { learnDone?: boolean } | undefined>;
  dives: Record<string, { done?: boolean } | undefined>;
}

/**
 * When a card is (or was) due, in ms; null while its lesson/dive is unstudied. A studied card
 * that was never graded counts as due straight away; it has no stored date, so it is due as of
 * the report (`now`).
 */
export function kafkaCardDue(c: KafkaCardKey, s: KafkaReviewState, now: number): number | null {
  const card = s.cards[c.id];
  if (card) return new Date(card.due).getTime();
  const [kind, src] = c.id.split(':');
  const unlocked = kind === 'd' ? !!s.dives[src]?.done : !!s.lessons[src]?.learnDone;
  return unlocked ? now : null;
}

const cardsWord = (n: number) => `${n} recall card${n > 1 ? 's' : ''}`;
const label = (source: string) => `Review Kafka: ${source}`;
const minutes = (n: number) => Math.max(2, Math.round(n * 1.2));

/** What the Kafka course reports about reviews at `now`: the due count, its plan lines and the schedule. */
export function kafkaReviewReport(all: KafkaCardKey[], s: KafkaReviewState, now: number): { dueForReview: number; reviews: PlanItem[]; schedule: ReviewSchedule } {
  const entries = all.flatMap((c) => {
    const due = kafkaCardDue(c, s, now);
    return due === null ? [] : [{ group: c.source, due }];
  });
  const due = entries.filter((e) => e.due <= now);
  const per = new Map<string, number>();
  for (const e of due) per.set(e.group, (per.get(e.group) ?? 0) + 1);
  const reviews = [...per.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([src, n]) => ({ label: label(src), path: '/kafka/review', kind: 'review' as const, minutes: minutes(n), detail: `${cardsWord(n)} due` }));
  const schedule = groupedSchedule(entries, now, (src, n) => ({ label: label(src), path: '/kafka/review', kind: 'review', minutes: minutes(n), detail: cardsWord(n) }));
  return { dueForReview: due.length, reviews, schedule };
}
