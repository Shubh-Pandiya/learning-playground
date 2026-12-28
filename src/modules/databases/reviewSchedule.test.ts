import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LESSONS, LOOP } from './curriculum.ts';
import { CAPSTONES, DIMS } from './capstones.ts';
import { completeStep, emptyProgress, emptyUnit, recordAttempt, revisionPlan, revisionSchedule, ROADMAP, scoreAttempt, type Attempt, type Progress } from './schedule.ts';
import { liveSummary, makeSchedule } from '../../shared/progress/reviewSchedule.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T09:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const learned = (at: number) => LOOP.reduce((u, s) => completeStep(u, s, at), emptyUnit());
const allBut = (c: typeof CAPSTONES[number], skip: string): Attempt['covered'] =>
  Object.fromEntries(DIMS.filter((d) => d.id !== skip).map((d) => [d.id, c.ref[d.id].map((_, i) => i)]));
const attempt = (c: typeof CAPSTONES[number], at: number, covered: Attempt['covered']): Attempt =>
  ({ id: 't', at: iso(at), seconds: 2100, mode: 'solo', covered, score: scoreAttempt(covered, c) });

function sample(): Progress {
  const p = emptyProgress();
  const [, due, tomorrow, retained] = LESSONS;
  p.units[due.id] = learned(NOW - 2 * DAY);
  p.units[tomorrow.id] = learned(NOW);
  p.units[retained.id] = { ...learned(NOW - 60 * DAY), rung: 4, due: undefined, lastReview: iso(NOW - 39 * DAY), lastActive: iso(NOW - 39 * DAY) };
  const [redo, passed] = CAPSTONES;
  // Both latest attempts miss every capacity point, so the capacity lesson is flagged as weak.
  p.designs[redo.id] = recordAttempt(undefined, attempt(redo, NOW - 2 * DAY, allBut(redo, 'capacity')));
  p.designs[passed.id] = recordAttempt(recordAttempt(undefined, attempt(passed, NOW - 48 * DAY, {})), attempt(passed, NOW - 40 * DAY, allBut(passed, 'capacity')));
  return p;
}

const title = (id: string) => ROADMAP.find((s) => s.id === id)!.title;

test('the schedule counts exactly what the revision plan counts, now and as items fall due', () => {
  const p = sample();
  const summary = { completed: 0, total: ROADMAP.length, schedule: makeSchedule(revisionSchedule(p)) };
  const counts: number[] = [];
  for (const t of [NOW, NOW + 12 * 3_600_000, NOW + DAY, NOW + 2 * DAY, NOW + 3 * DAY, NOW + 5 * DAY, NOW + 60 * DAY]) {
    const plan = revisionPlan(p, t), live = liveSummary(summary, t);
    assert.equal(live.dueForReview, plan.total, `count at +${(t - NOW) / DAY}d`);
    const listed = new Set(live.reviews!.map((r) => r.label));
    for (const r of plan.items) assert.ok(listed.has(`Revise: ${title(r.id)}`), `${r.id} listed at +${(t - NOW) / DAY}d`);
    if (plan.more === 0) assert.equal(listed.size, plan.items.length);
    counts.push(plan.total);
  }
  // Due now: the overdue lesson and the weak capacity lesson; later the next review, refreshes and the redo join.
  assert.deepEqual([counts[0], ...counts.slice(2)], [2, 3, 4, 5, 6, 6]);
});

test('scheduled details carry no timing; liveSummary adds it', () => {
  const items = revisionSchedule(sample());
  for (const r of items) assert.doesNotMatch(r.detail ?? '', /overdue|today|days? ago|untouched/);
  const live = liveSummary({ completed: 0, total: 1, schedule: makeSchedule(items) }, NOW + 3 * DAY);
  assert.ok(live.reviews!.some((r) => /overdue/.test(r.detail ?? '')));
});
