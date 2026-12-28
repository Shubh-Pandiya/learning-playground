import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import type { ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import { dueBasicItems, dueDepth, javaSchedule, type DepthSources } from './reviewQueue.ts';
import type { Topic } from './data';
import type { BasicLesson } from './basics/types';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T09:00:00Z');
const card = (due: number): ReviewCard => ({ reps: 1, interval: 1, ease: 2.5, due: new Date(due).toISOString() });
const topic = (id: string, domain: 'Java' | 'Spring') => ({ id, domain, title: id.toUpperCase() }) as unknown as Topic;
const q = { prompt: 'p', options: ['a', 'b'], answer: 0, why: 'w' };
const src: DepthSources = {
  topics: [topic('jmm', 'Java'), topic('tx', 'Spring'), topic('gc', 'Java')],
  counterfactuals: { jmm: {} },
  worked: { tx: {} },
  requests: [{ id: 'expired', topicId: 'tx', prediction: q }],
};
const lessons = [{ id: 'jvm', title: 'JVM', quiz: [q, q] }, { id: 'beans', title: 'Beans', quiz: [q] }] as unknown as BasicLesson[];
const cardId = (l: BasicLesson, i: number) => `basic:${l.id}:${i}`;
const state = {
  studied: { jmm: true, tx: true },
  cards: {
    'jmm:prediction': card(NOW - DAY), 'jmm:recall': card(NOW + 2 * DAY), 'jmm:counterfactual': card(NOW + 3 * DAY),
    'tx:worked': card(NOW + 6 * DAY), 'request:expired': card(NOW + DAY), 'gc:recall': card(NOW - DAY),
  },
};
const basicCards = { 'basic:jvm:0': card(NOW - 2 * DAY), 'basic:jvm:1': card(NOW + 4 * DAY), 'basic:beans:0': card(NOW + 4 * DAY) };

test('the schedule counts every review the course counts, now and after more fall due', () => {
  const summary = { completed: 0, total: 1, schedule: javaSchedule(src, lessons, cardId, state, basicCards, NOW) };
  const counts = [NOW, NOW + DAY, NOW + 5 * DAY, NOW + 7 * DAY].map((t) => {
    const depth = dueDepth(src, state, t), basics = dueBasicItems(lessons, cardId, basicCards, t);
    const live = liveSummary(summary, t);
    assert.equal(live.dueForReview, depth.length + basics.length);
    const labels = new Set([...basics.map((b) => `Basics: ${b.lesson.title}`), ...depth.map((d) => `${d.topic.domain}: ${d.topic.title}`)]);
    assert.deepEqual(new Set(live.reviews!.map((r) => r.label)), labels);
    return live.dueForReview;
  });
  // Now: jmm prediction + drill, tx prediction/recall/drill (never graded), one basics card. gc is not studied.
  assert.deepEqual(counts, [6, 7, 11, 12]);
});
