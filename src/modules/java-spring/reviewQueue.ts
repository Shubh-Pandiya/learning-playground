/* Pure review-queue logic (no React, no store) so the home page's review schedule can be checked headlessly. */
import type { ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import type { ReviewSchedule } from '../../shared/progress/reviewSchedule.ts';
import { groupedSchedule } from '../../shared/progress/reviewGroups.ts';
import type { Question, Topic } from './data';
import type { BasicLesson } from './basics/types';

export type ReviewItem = { id: string; topic: Topic } & (
  { kind: 'prediction' | 'recall' | 'drill' | 'counterfactual' | 'worked' | 'faded' | 'followup' }
  | { kind: 'request'; question: Question }
);
export interface BasicReviewItem { id: string; kind: 'basic'; lesson: BasicLesson; question: Question }

/** The course content the depth queue is built from (passed in so this file stays data-free). */
export interface DepthSources {
  topics: readonly Topic[];
  counterfactuals: Partial<Record<string, unknown>>;
  worked: Partial<Record<string, unknown>>;
  requests: readonly { id: string; topicId: string; prediction: Question }[];
}
type Cards = Record<string, ReviewCard>;
const dueAt = (card: ReviewCard) => new Date(card.due).getTime();

/**
 * Every depth review the learner has unlocked, in queue order, with its card. A studied topic's
 * own items are due before their first grade (no card yet); request scenarios only once graded.
 */
function depthQueue(src: DepthSources, state: { studied: Record<string, boolean>; cards: Cards }) {
  // Round-robin across topics and domains instead of blocking all cards from one lesson.
  const java = src.topics.filter((t) => t.domain === 'Java');
  const spring = src.topics.filter((t) => t.domain === 'Spring');
  const topics = java.flatMap((t, i) => spring[i] ? [t, spring[i]] : [t]);
  topics.push(...spring.slice(java.length));
  const main = (['prediction', 'recall', 'drill', 'counterfactual', 'worked', 'faded', 'followup'] as const).flatMap((kind) => topics.flatMap((topic) => {
    const id = `${topic.id}:${kind}`;
    if (kind === 'counterfactual' && (!src.counterfactuals[topic.id] || !state.cards[id])) return [];
    if ((kind === 'worked' || kind === 'faded' || kind === 'followup') && (!src.worked[topic.id] || !state.cards[id])) return [];
    return state.studied[topic.id] ? [{ item: { id, topic, kind } as ReviewItem, card: state.cards[id] as ReviewCard | undefined }] : [];
  }));
  const requests = src.requests.flatMap((scenario) => {
    const id = `request:${scenario.id}`;
    const topic = src.topics.find((item) => item.id === scenario.topicId);
    return topic && state.cards[id] ? [{ item: { id, topic, kind: 'request' as const, question: scenario.prediction } as ReviewItem, card: state.cards[id] as ReviewCard | undefined }] : [];
  });
  return { main, requests };
}

export function dueDepth(src: DepthSources, state: { studied: Record<string, boolean>; cards: Cards }, now: number): ReviewItem[] {
  const isDueNow = (c: { card?: ReviewCard }) => !c.card || dueAt(c.card) <= now;
  const { main, requests } = depthQueue(src, state);
  const due = main.filter(isDueNow).map((c) => c.item);
  const req = requests.filter(isDueNow).map((c) => c.item);
  // Mix scenario predictions into the ordinary queue rather than burying them after every recall.
  return due.flatMap((item, i) => req[i] ? [item, req[i]] : [item]).concat(req.slice(due.length));
}

function basicsQueue(lessons: readonly BasicLesson[], cardId: (lesson: BasicLesson, i: number) => string, cards: Cards) {
  return lessons.flatMap((lesson) => lesson.quiz.flatMap((question, i) => {
    const id = cardId(lesson, i);
    return cards[id] ? [{ item: { id, kind: 'basic' as const, lesson, question }, card: cards[id] }] : [];
  }));
}

export function dueBasicItems(lessons: readonly BasicLesson[], cardId: (lesson: BasicLesson, i: number) => string, cards: Cards, now: number): BasicReviewItem[] {
  return basicsQueue(lessons, cardId, cards).filter((c) => dueAt(c.card) <= now).map((c) => c.item);
}

/**
 * Every review the course counts, due or not, for the home page. One labelled line per basics
 * lesson / depth topic (as the course lists them) while `at` counts each card. Studied items
 * that were never graded have no date of their own; they are due from `since` (the report time).
 */
export function javaSchedule(
  src: DepthSources, lessons: readonly BasicLesson[], cardId: (lesson: BasicLesson, i: number) => string,
  state: { studied: Record<string, boolean>; cards: Cards }, basicCards: Cards, since: number,
): ReviewSchedule {
  const { main, requests } = depthQueue(src, state);
  const entries = [
    ...basicsQueue(lessons, cardId, basicCards).map((c) => ({ group: `basic:${c.item.lesson.id}`, due: dueAt(c.card) })),
    ...[...main, ...requests].map((c) => ({ group: `topic:${c.item.topic.id}`, due: c.card ? dueAt(c.card) : since })),
  ];
  const lessonById = new Map(lessons.map((l) => [l.id, l]));
  const topicById = new Map(src.topics.map((t) => [t.id, t]));
  return groupedSchedule(entries, since, (group) => {
    const [kind, id] = [group.slice(0, group.indexOf(':')), group.slice(group.indexOf(':') + 1)];
    if (kind === 'basic') return { label: `Basics: ${lessonById.get(id)!.title}`, path: '/java-spring/review', kind: 'review', minutes: 2 };
    const topic = topicById.get(id)!;
    return { label: `${topic.domain}: ${topic.title}`, path: '/java-spring/review', kind: 'review', minutes: 3 };
  });
}
