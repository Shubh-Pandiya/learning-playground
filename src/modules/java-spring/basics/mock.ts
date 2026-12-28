/**
 * Timed mock interview (LEARNING_STANDARD.md L9) drawn from the interview bank. Questions are
 * mixed across lessons and tracks (L3); each model answer is split into key points so feedback
 * names exactly what was missed.
 */
import type { InterviewQuestion } from './interviews.ts';

export const MOCK_QUESTIONS = 5;
export const SECONDS_PER_QUESTION = 120;

export interface MockItem { id: string; covered: number; total: number }
export interface MockResult { at: string; band: InterviewQuestion['band']; seconds: number; items: MockItem[] }

/** Splits a model answer into sentence-sized key points. */
export function keyPoints(answer: string): string[] {
  return answer.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(`])/).map((s) => s.trim()).filter(Boolean);
}

/** Small deterministic PRNG so a round can be re-created from its seed. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Picks up to `count` questions from one band: shuffled, never two from the same lesson, and
 * alternating Java and Spring while both are available.
 */
export function pickMock(bank: readonly InterviewQuestion[], band: InterviewQuestion['band'], seed: number,
  trackOf: (lessonId: string) => 'Java' | 'Spring' | undefined, count = MOCK_QUESTIONS): { id: string; item: InterviewQuestion }[] {
  const rand = rng(seed);
  const pool = bank.map((item, i) => ({ id: `${item.band}:${i}`, item })).filter(({ item }) => item.band === band);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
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

export const coverage = (items: readonly MockItem[]) => {
  const total = items.reduce((n, i) => n + i.total, 0);
  return total ? Math.round((100 * items.reduce((n, i) => n + i.covered, 0)) / total) : 0;
};

/** Keeps the newest results first and at most `max` of them. */
export const addResult = (results: readonly MockResult[] | undefined, r: MockResult, max = 20) => [r, ...(results ?? [])].slice(0, max);
