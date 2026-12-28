/**
 * DSA review items for the home plan, kept free of store/alias imports so node tests can run them.
 */
import type { PlanItem } from '../../shared/progress/summary.ts';
import { isDue, type ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import { makeSchedule, type ReviewSchedule, type ScheduledReview } from '../../shared/progress/reviewSchedule.ts';
import { dueQueue, type ProblemProgress } from './progress-rules.ts';
import { RECALL_TITLES } from './lab/recallTitles.ts';

const DAY = 86_400_000;

/** What the plan needs to name a problem, in roadmap order. */
export interface ProblemRef {
  id: string;
  title: string;
  patternName: string;
}

const overdue = (due: number, now: number) => {
  const days = Math.floor((now - due) / DAY);
  return days > 0 ? `${days} day${days === 1 ? '' : 's'} overdue` : 'due today';
};

const problemItem = (p: ProblemRef) => ({
  label: `Review: ${p.patternName} · ${p.title}`,
  path: `/dsa/review?problem=${p.id}`,
  kind: 'review' as const,
  minutes: 3,
  detail: 'recall from memory',
});

const visualItem = (id: string) => ({
  label: `Review: Visual Lab · ${RECALL_TITLES[id]}`,
  path: `/dsa/visual-lab?topic=${id}&recall=1`,
  kind: 'review' as const,
  minutes: 2,
  detail: 'self-test from memory',
});

/** Due problem reviews in review-queue order (most overdue first). */
export function problemReviews(roadmap: readonly ProblemRef[], prog: Record<string, ProblemProgress | undefined>, now = Date.now()): PlanItem[] {
  const byId = new Map(roadmap.map((p) => [p.id, p]));
  return dueQueue(roadmap.map((p) => p.id), prog, new Date(now)).map((id) => {
    const item = problemItem(byId.get(id)!);
    return { ...item, detail: `${item.detail} · ${overdue(Date.parse(prog[id]!.card!.due), now)}` };
  });
}

/** Visual Lab self-tests that are due, most overdue first. */
export function visualReviews(cards: Partial<Record<string, ReviewCard>>, now = Date.now()): PlanItem[] {
  return Object.keys(RECALL_TITLES)
    .filter((id) => isDue(cards[id], new Date(now)))
    .sort((a, b) => Date.parse(cards[a]!.due) - Date.parse(cards[b]!.due))
    .map((id) => {
      const item = visualItem(id);
      return { ...item, detail: `${item.detail} · ${overdue(Date.parse(cards[id]!.due), now)}` };
    });
}

/** Every problem and Visual Lab review card, due or not, so the home page can count them itself. */
export function dsaSchedule(roadmap: readonly ProblemRef[], prog: Record<string, ProblemProgress | undefined>, cards: Partial<Record<string, ReviewCard>>): ReviewSchedule {
  const reviews: ScheduledReview[] = [
    ...roadmap.flatMap((p) => {
      const card = prog[p.id]?.card;
      return card ? [{ ...problemItem(p), due: Date.parse(card.due) }] : [];
    }),
    ...Object.keys(RECALL_TITLES).flatMap((id) => {
      const card = cards[id];
      return card ? [{ ...visualItem(id), due: Date.parse(card.due) }] : [];
    }),
  ];
  return makeSchedule(reviews);
}
