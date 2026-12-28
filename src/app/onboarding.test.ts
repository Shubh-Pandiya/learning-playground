import assert from 'node:assert/strict';
import test from 'node:test';
import { goalCourses, shouldShowOnboarding, type OnboardingInput } from './onboarding.ts';

const fresh: OnboardingInput = { onboarded: false, courseIds: null, summaries: {}, activityDays: [], doneToday: [] };

test('onboarding shows only to a brand-new visitor', () => {
  assert.equal(shouldShowOnboarding(fresh), true);
  // A course opened but nothing done yet is still a new visitor.
  assert.equal(shouldShowOnboarding({ ...fresh, summaries: { dsa: { completed: 0, total: 150 } } }), true);
});

test('finished or skipped onboarding never shows again', () => {
  assert.equal(shouldShowOnboarding({ ...fresh, onboarded: true }), false);
});

test('returning learners are treated as onboarded', () => {
  assert.equal(shouldShowOnboarding({ ...fresh, courseIds: ['dsa'] }), false, 'saved selection');
  assert.equal(shouldShowOnboarding({ ...fresh, courseIds: [] }), false, 'cleared selection');
  assert.equal(shouldShowOnboarding({ ...fresh, summaries: { sql: { completed: 1, total: 40 } } }), false, 'course progress');
  assert.equal(shouldShowOnboarding({ ...fresh, summaries: { ai: { completed: 0, total: 9, schedule: { at: [1], items: [] } } } }), false, 'reviews scheduled');
  assert.equal(shouldShowOnboarding({ ...fresh, activityDays: ['2026-12-01'] }), false, 'streak history');
  assert.equal(shouldShowOnboarding({ ...fresh, doneToday: ['dsa:learn:/dsa:Start'] }), false, 'plan item ticked');
});

test('each goal pre-checks a focused set of courses', () => {
  assert.deepEqual(goalCourses('interview'), ['dsa', 'system-design', 'backend']);
  assert.ok(goalCourses('job').length > 0 && goalCourses('deep').includes('ddia'));
});
