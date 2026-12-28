import { test } from 'node:test';
import assert from 'node:assert/strict';
import { liveSummary } from '../../shared/progress/reviewSchedule.ts';
import type { ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import { pathReviewTimes } from './path/reviewTimes.ts';
import type { PathState } from './path/schedule';
import { sdSchedule } from './reviewSchedule.ts';

const DAY = 86_400_000, NOW = Date.parse('2026-12-28T09:00:00Z');
const iso = (t: number) => new Date(t).toISOString();
const card = (due: number): ReviewCard => ({ reps: 1, interval: 1, ease: 2.5, due: iso(due) });

// Mirrors revisionQueue's rules: due review → listed; retained (no due) → listed 42 days after last touch;
// redo → listed on its day; passed design → 42 days after the attempt; weak unit → listed now.
const path: PathState = {
  units: {
    http: { steps: [], learnedAt: iso(NOW - 2 * DAY), rung: 0, due: iso(NOW - DAY), lapses: 0 },
    'c-cache': { steps: [], learnedAt: iso(NOW), rung: 0, due: iso(NOW + DAY), lapses: 0 },
    networking: { steps: [], learnedAt: iso(NOW - 80 * DAY), lastReview: iso(NOW - 40 * DAY), rung: 4, lapses: 1 },
    'db-basics': { steps: [], learnedAt: iso(NOW - 5 * DAY), rung: 1, due: iso(NOW + 9 * DAY), lapses: 0 },
    started: { steps: ['predict'], rung: 0, lapses: 0 },
  },
  designs: {
    chat: { attempts: [{ at: iso(NOW - 2 * DAY), mode: 'timed', score: 40, dims: {}, secs: 1 }], redo: iso(NOW + 5 * DAY) },
    'url-shortener': { attempts: [{ at: iso(NOW - 41 * DAY), mode: 'timed', score: 90, dims: {}, secs: 1 }] },
  },
  gaps: {}, mixed: { right: 0, total: 0 }, drafts: {},
};
// `db-basics` (learned, review not due yet) and `estimation` (never learned) are behind weak dimensions.
const weak = new Set(['db-basics', 'estimation']);

test('study-path review times follow the revision rules', () => {
  const times = pathReviewTimes(path, weak, 42);
  const due = (t: number) => times.filter((r) => r.due <= t).map((r) => `${r.id}:${r.kind}`).sort();
  assert.deepEqual(due(NOW), ['db-basics:weak', 'estimation:weak', 'http:review']);
  assert.deepEqual(due(NOW + 3 * DAY), ['c-cache:review', 'd-url-shortener:refresh', 'db-basics:weak', 'estimation:weak', 'http:review', 'networking:refresh']);
  assert.equal(times.length, 7);
});

test('the System Design schedule counts pattern cards, LLD cards and path items', () => {
  const patterns = [{ id: 'cache', title: 'Caching', quiz: [{ id: 'q1' }, { id: 'q2' }, { id: 'q3' }] }, { id: 'queue', title: 'Queues', quiz: [{ id: 'q4' }] }];
  const cards = { q1: card(NOW - DAY), q2: card(NOW - 2 * DAY), q3: card(NOW + 2 * DAY), q4: card(NOW + 4 * DAY), stray: card(NOW - DAY) };
  const lldCards = { a: card(NOW), b: card(NOW + 4 * DAY) };
  const pathItems = pathReviewTimes(path, weak, 42).map((r) => ({ label: `Path: ${r.id}`, path: `/p/${r.id}`, due: r.due }));
  const summary = { completed: 0, total: 1, schedule: sdSchedule({ patterns, cards, lldCards, path: pathItems, now: NOW }) };
  const now = liveSummary(summary, NOW);
  // 2 Caching cards + 1 LLD card + 3 path items; the card outside any pattern quiz is not counted.
  assert.equal(now.dueForReview, 6);
  assert.deepEqual(new Set(now.reviews!.map((r) => r.label)), new Set(['Review: Caching', 'Review: LLD design decisions', 'Path: http', 'Path: db-basics', 'Path: estimation']));
  const later = liveSummary(summary, NOW + 5 * DAY);
  // + 1 Caching card, the Queues card, 1 LLD card, and c-cache, url-shortener, networking, chat redo.
  assert.equal(later.dueForReview, 6 + 3 + 4);
  assert.ok(later.reviews!.some((r) => r.label === 'Review: Queues'));
  assert.equal(later.reviews!.filter((r) => r.label === 'Review: Caching').length, 1);
});
