import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiDueReviews } from './reviewPlan.ts';
import { LESSONS } from './curriculum.ts';
import { ROLE_COURSES } from './roles/catalog.ts';

test('role-course reviews reach the home plan alongside general ones', () => {
  const now = 1_000_000;
  const general = LESSONS[0], backend = ROLE_COURSES.backend.lessons[0], backend2 = ROLE_COURSES.backend.lessons[1], data = ROLE_COURSES.data.lessons[0];
  const reviews = {
    [`${general.id}:0`]: { due: now - 10 },
    [`${backend.id}:0`]: { due: now - 50 },
    [`${backend2.id}:0`]: { due: now - 40 },
    [`${data.id}:0`]: { due: now + 1000 },
  };
  const r = aiDueReviews(reviews, now);
  assert.equal(r.count, 3);
  assert.deepEqual(r.items.map((i) => i.path), ['/ai/backend/review', '/ai/backend/review', '/ai/review']);
  assert.equal(r.items[0].label, `Review: Backend: ${backend.title}`);
});
