import assert from 'node:assert/strict';
import test from 'node:test';
import { addActiveDay, localDay, streak, summaryShowsActivity } from './streak.ts';
import type { ProgressSummary } from './summary.ts';

const now = new Date(2026, 11, 28, 15, 0);
const daysAgo = (n: number) => localDay(new Date(2026, 11, 28 - n, 12));

test('a first visit has no streak until something is learned', () => {
  assert.equal(streak([], now), 0);
  assert.equal(streak(addActiveDay([], daysAgo(0)), now), 1);
});

test('consecutive active days count; a gap restarts the streak', () => {
  let days: string[] = [];
  for (const n of [3, 2, 1, 0]) days = addActiveDay(days, daysAgo(n));
  assert.equal(streak(days, now), 4);
  assert.equal(streak([daysAgo(5), daysAgo(1), daysAgo(0)], now), 2);
  assert.deepEqual(addActiveDay(days, daysAgo(0)), days, 'same day is recorded once');
});

test('history stored by older versions (app-open days) is kept after upgrade', () => {
  const stored = [daysAgo(9), daysAgo(3), daysAgo(2), daysAgo(1)];
  // Opening the app today without studying adds nothing and keeps yesterday's streak alive.
  assert.equal(streak(stored, now), 3);
  const after = addActiveDay(stored, daysAgo(0));
  assert.deepEqual(after.slice(0, stored.length), stored);
  assert.equal(streak(after, now), 4);
  // An old open-day already recorded for today still counts.
  assert.equal(streak([...stored, daysAgo(0)], now), 4);
});

test('only real progress in a course report counts as activity', () => {
  const t = now.getTime();
  const base: ProgressSummary = { completed: 2, total: 10, schedule: { at: [t - 1000, t + 86_400_000], items: [] } };
  assert.equal(summaryShowsActivity(undefined, base, t), false, 'first report');
  assert.equal(summaryShowsActivity(base, { ...base }, t), false, 'course opened, nothing done');
  assert.equal(summaryShowsActivity(base, { ...base, completed: 3 }, t), true, 'item completed');
  assert.equal(summaryShowsActivity(base, { ...base, schedule: { at: [t + 3 * 86_400_000, t + 86_400_000], items: [] } }, t), true, 'due review answered');
  assert.equal(summaryShowsActivity(base, { ...base, schedule: { at: [...base.schedule!.at, t + 1], items: [] } }, t), true, 'new review card');
  assert.equal(summaryShowsActivity(base, { ...base, completed: 0 }, t), false, 'reset');
});
