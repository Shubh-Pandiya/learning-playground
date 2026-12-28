import type { PlanItem, ProgressSummary } from './summary';

/**
 * Review timing carried inside a course's progress summary, so the home page can tell what is
 * due *now* without loading the course's code. Courses fill it in when they report; the home
 * page re-reads the clock with {@link liveSummary}.
 */
export interface ReviewSchedule {
  /** Due time (ms) of every scheduled review in the course, due or not. */
  at: number[];
  /** The soonest few, with labels, so the Today plan can list them when they fall due. */
  items: ScheduledReview[];
}

export interface ScheduledReview extends PlanItem {
  /** Keep `detail` free of timing ("recall from memory"); "3 days overdue" is added when shown. */
  /** Due time in ms since epoch. */
  due: number;
}

/** Labelled items kept per course; keeps the synced summary small. */
export const SCHEDULE_ITEMS = 12;
const DAY = 86_400_000;

/** Build a schedule from every review the course knows about (any order). */
export function makeSchedule(reviews: ScheduledReview[]): ReviewSchedule {
  const valid = reviews.filter((r) => Number.isFinite(r.due));
  const sorted = [...valid].sort((a, b) => a.due - b.due);
  return {
    at: valid.map((r) => r.due),
    items: sorted.slice(0, SCHEDULE_ITEMS).map((r) => ({ ...r, kind: r.kind ?? 'review' })),
  };
}

function overdue(due: number, now: number): string {
  const days = Math.floor((now - due) / DAY);
  return days > 0 ? `${days} day${days === 1 ? '' : 's'} overdue` : 'due today';
}

/**
 * The summary as of `now`: when it carries a schedule, the due count and review list are worked
 * out from it (reviews that fell due since the course last reported are included).
 */
export function liveSummary(s: ProgressSummary, now = Date.now()): ProgressSummary {
  const sch = s.schedule;
  if (!sch) return s;
  const dueForReview = sch.at.filter((t) => t <= now).length;
  const reviews = sch.items
    .filter((r) => r.due <= now)
    .map(({ due, ...r }) => ({ ...r, detail: r.detail ? `${r.detail} · ${overdue(due, now)}` : overdue(due, now) }));
  return { ...s, dueForReview, reviews };
}

export function liveSummaries<K extends string>(all: Partial<Record<K, ProgressSummary>>, now = Date.now()): Partial<Record<K, ProgressSummary>> {
  const out: Partial<Record<K, ProgressSummary>> = {};
  for (const k of Object.keys(all) as K[]) if (all[k]) out[k] = liveSummary(all[k]!, now);
  return out;
}
