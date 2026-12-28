import type { PlanItem } from './summary';
import { makeSchedule, type ReviewSchedule } from './reviewSchedule.ts';

/** One scheduled recall card and the home-plan group (lesson, topic…) it is listed under. */
export interface GroupedReview {
  group: string;
  /** Due time in ms since epoch. */
  due: number;
}

/**
 * A schedule for courses that list reviews one line per group ("Review: Topic") while counting
 * every card: `at` holds each card's due time, and each group gets one labelled item that falls
 * due with its earliest card. `n` passed to `item` is how many of the group's cards are due at
 * `now` (at least the earliest one), so the label reads well when it comes up.
 */
export function groupedSchedule(entries: GroupedReview[], now: number, item: (group: string, n: number) => PlanItem): ReviewSchedule {
  const valid = entries.filter((e) => Number.isFinite(e.due));
  const first = new Map<string, number>();
  for (const e of valid) first.set(e.group, Math.min(first.get(e.group) ?? Infinity, e.due));
  const items = [...first].map(([group, due]) => {
    const cut = Math.max(now, due);
    const n = valid.filter((e) => e.group === group && e.due <= cut).length;
    return { ...item(group, n), due };
  });
  return { at: valid.map((e) => e.due), items: makeSchedule(items).items };
}
