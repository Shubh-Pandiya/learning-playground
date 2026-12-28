import type { PlanItem } from '../../shared/progress/summary';
import type { ReviewCard } from '../../shared/progress/spacedRepetition';
import type { ReviewSchedule } from '../../shared/progress/reviewSchedule';
import { groupedSchedule } from '../../shared/progress/reviewGroups.ts';

/** The parts of a topic the home report needs. */
export interface DmQuizTopic {
  id: string;
  title: string;
  quiz: { id: string }[];
}

const questions = (n: number) => `${n} question${n > 1 ? 's' : ''}`;
const label = (title: string) => `Recall: ${title}`;
const minutes = (n: number) => Math.max(2, n);

/**
 * What Data Modelling reports about reviews at `now`: due quiz cards (only questions already
 * graded once have a card), one plan line per topic in most-overdue order, and the schedule of
 * every card.
 */
export function dmReviewReport(topics: DmQuizTopic[], cards: Record<string, ReviewCard>, now: number): { dueForReview: number; reviews: PlanItem[]; schedule: ReviewSchedule } {
  const entries: { group: string; due: number; at: string }[] = [];
  for (const t of topics) for (const q of t.quiz) if (cards[q.id]) entries.push({ group: t.id, due: new Date(cards[q.id].due).getTime(), at: cards[q.id].due });
  const due = entries.filter((e) => e.due <= now).sort((a, b) => a.at.localeCompare(b.at));
  const title = new Map(topics.map((t) => [t.id, t.title]));
  const reviews: PlanItem[] = [];
  const seen = new Set<string>();
  for (const d of due) {
    if (seen.has(d.group)) continue;
    seen.add(d.group);
    const n = due.filter((x) => x.group === d.group).length;
    reviews.push({ label: label(title.get(d.group)!), path: '/data-modeling/review', kind: 'review', minutes: minutes(n), detail: `${questions(n)} due` });
    if (reviews.length >= 5) break;
  }
  const schedule = groupedSchedule(entries, now, (id, n) => ({ label: label(title.get(id)!), path: '/data-modeling/review', kind: 'review', minutes: minutes(n), detail: questions(n) }));
  return { dueForReview: due.length, reviews, schedule };
}
