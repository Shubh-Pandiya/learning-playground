import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONTIER } from './frontier.ts';
import { LESSONS } from './curriculum.ts';
import { aiDueReviews } from './reviewPlan.ts';

test('frontier lessons join the course with predict-first, worked maths, sources and 3+ questions', () => {
  for (const l of FRONTIER) {
    assert.ok(LESSONS.includes(l), `${l.id}: in course`);
    assert.ok(l.predict && l.predict.prompt.length > 40 && l.predict.answer.length > 60, `${l.id}: predict first`);
    assert.ok(l.quiz.length >= 3, `${l.id}: 3+ questions`);
    assert.ok(l.quiz.every((q) => q.why.length > 40), `${l.id}: why feedback`);
    assert.ok(l.sources?.length && l.sources.every(([, url]) => new URL(url).protocol === 'https:'), `${l.id}: sources`);
  }
  assert.ok(FRONTIER.filter((l) => l.worked).length >= 4);
});

test('frontier questions reach the home review plan', () => {
  const now = 1_000_000;
  const reviews = Object.fromEntries(FRONTIER.flatMap((l) => l.quiz.map((_, i) => [`${l.id}:${i}`, { due: now - 1 }])));
  const r = aiDueReviews(reviews, now);
  assert.equal(r.count, FRONTIER.reduce((n, l) => n + l.quiz.length, 0));
  assert.deepEqual(r.items.map((i) => i.label).sort(), FRONTIER.map((l) => `Review: ${l.title}`).sort());
});
