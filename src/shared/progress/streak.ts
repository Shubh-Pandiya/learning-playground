import type { ProgressSummary } from './summary.ts';

/** Local calendar date as YYYY-MM-DD. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Most active days kept (older ones drop off; the streak never needs that far back). */
export const MAX_ACTIVE_DAYS = 400;

/**
 * `days` with `today` recorded as an active day. Existing days are never removed or reordered,
 * so streak history saved by older versions (which counted app opens) keeps every day.
 */
export function addActiveDay(days: readonly string[], today = localDay()): string[] {
  if (days.includes(today)) return [...days];
  return [...days, today].slice(-MAX_ACTIVE_DAYS);
}

/** Consecutive active days ending today (or yesterday, so a streak isn't lost before you study). */
export function streak(days: readonly string[], now = new Date()): number {
  const set = new Set(days);
  const d = new Date(now);
  if (!set.has(localDay(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(localDay(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const dueAt = (s: ProgressSummary, now: number) => s.schedule!.at.filter((t) => t <= now).length;

/**
 * Whether a course's new progress report reflects learning done just now: more items completed,
 * a due review answered, or a new item added to spaced review. A first report (`prev` missing) or
 * an unchanged re-report (course opened, nothing done) is not activity.
 */
export function summaryShowsActivity(prev: ProgressSummary | undefined, next: ProgressSummary, now = Date.now()): boolean {
  if (!prev) return false;
  if (next.completed > prev.completed) return true;
  if (prev.schedule && next.schedule) {
    if (next.schedule.at.length > prev.schedule.at.length) return true;
    if (dueAt(next, now) < dueAt(prev, now)) return true;
  }
  return false;
}
