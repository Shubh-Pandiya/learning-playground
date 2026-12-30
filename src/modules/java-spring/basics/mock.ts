/**
 * Timed mock interview (LEARNING_STANDARD.md L9) drawn from the interview bank. Questions are
 * mixed across lessons and tracks (L3); each model answer is split into key points so feedback
 * names exactly what was missed.
 */
import type { InterviewQuestion } from './interviews.ts';
import { addResult, coverage, SECONDS_PER_QUESTION, seededRandom, shuffleInPlace, splitSentences, type RoundItem } from '../../../shared/progress/timedRound.ts';

export { addResult, coverage, SECONDS_PER_QUESTION };
export const MOCK_QUESTIONS = 5;

export type MockItem = RoundItem;
export interface MockResult { at: string; band: InterviewQuestion['band']; seconds: number; items: MockItem[] }

/** Splits a model answer into sentence-sized key points. */
export function keyPoints(answer: string): string[] {
  return splitSentences(answer);
}

/**
 * Picks up to `count` questions from one band: shuffled, never two from the same lesson, and
 * alternating Java and Spring while both are available.
 */
export function pickMock(bank: readonly InterviewQuestion[], band: InterviewQuestion['band'], seed: number,
  trackOf: (lessonId: string) => 'Java' | 'Spring' | undefined, count = MOCK_QUESTIONS): { id: string; item: InterviewQuestion }[] {
  const rand = seededRandom(seed);
  const pool = shuffleInPlace(bank.map((item, i) => ({ id: `${item.band}:${i}`, item })).filter(({ item }) => item.band === band), rand);
  const out: typeof pool = [], lessons = new Set<string>();
  let want: 'Java' | 'Spring' = rand() < 0.5 ? 'Java' : 'Spring';
  while (out.length < count) {
    const fresh = pool.filter((p) => !out.includes(p) && !lessons.has(p.item.lesson));
    if (!fresh.length) break;
    const next = fresh.find((p) => (trackOf(p.item.lesson) ?? 'Java') === want) ?? fresh[0];
    out.push(next); lessons.add(next.item.lesson);
    want = want === 'Java' ? 'Spring' : 'Java';
  }
  return out;
}
