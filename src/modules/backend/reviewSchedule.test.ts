import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import { DIMS } from './capstones.ts';
import { LOOP } from './curriculum.ts';
import { attemptFor, completeStep, emptyProgress, emptyUnit, recordAttempt, revisionPlan, revisionSchedule, ROADMAP, type Attempt } from './schedule.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T12:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const learned = (at: number) => LOOP.reduce((u, s) => completeStep(u, s, at), emptyUnit());
const full: Attempt['covered'] = Object.fromEntries(DIMS.map((d) => [d.id, [0, 1]]));
const attempt = (id: string, at: number, covered: Attempt['covered']) => attemptFor(id, { id: 'test', at: iso(at), seconds: 2100, mode: 'solo', covered });
const label = (id: string) => `Revise: ${ROADMAP.find((s) => s.id === id)!.title}`;

function sample() {
  const p = emptyProgress();
  p.units.contracts = learned(NOW - 12 * 3_600_000);
  p.units.http = learned(NOW - 2 * DAY);
  p.units.cost = { ...learned(NOW - 90 * DAY), rung: 4, due: undefined, lastActive: iso(NOW - 40 * DAY), lastReview: iso(NOW - 45 * DAY) };
  p.designs.checkout = recordAttempt(undefined, attempt('checkout', NOW - 3 * DAY, { ...full, requirements: [], capacity: [0], security: [] }));
  p.designs['tenant-api'] = recordAttempt(recordAttempt(undefined, attempt('tenant-api', NOW - 50 * DAY, {})), attempt('tenant-api', NOW - 41 * DAY, { ...full, requirements: [1], security: [0] }));
  return p;
}

test('the backend schedule covers due units, retention refreshes, design redos/refreshes and weak dimensions', () => {
  const p = sample(), rev = revisionPlan(p, NOW);
  const reported = { completed: 0, total: ROADMAP.length, dueForReview: rev.total, schedule: revisionSchedule(p) };
  assert.ok(reported.schedule.items.every((r) => !/overdue|untouched|since/.test(r.detail ?? '')));
  // contracts (folded into its weak requirements dimension), http, authorization (weak security, not learned)
  assert.deepEqual(liveSummary(reported, NOW).reviews!.map((r) => r.label).sort(), [label('authorization'), label('contracts'), label('http')].sort());
  assert.equal(liveSummary(reported, NOW).reviews!.find((r) => r.label === label('authorization'))!.path, '/backend/learn/authorization');
  for (const t of [NOW, NOW + 3 * DAY]) {
    const live = liveSummary(reported, t), course = revisionPlan(p, t);
    assert.ok(course.total <= course.cap);
    assert.equal(live.dueForReview, course.total);
    assert.deepEqual(live.reviews!.map((r) => r.label).sort(), course.items.map((r) => label(r.id)).sort());
  }
  // +1d tenant-api's passed attempt needs a refresh, +2d cost's retention runs out, +4d checkout's redo
  assert.deepEqual([NOW, NOW + DAY, NOW + 2 * DAY, NOW + 4 * DAY].map((t) => liveSummary(reported, t).dueForReview), [3, 4, 5, 6]);
  for (let t = NOW; t <= NOW + 90 * DAY; t += 3_600_000) assert.equal(liveSummary(reported, t).dueForReview, revisionPlan(p, t).total);
});
