/**
 * Pure helpers for self-explanation (LEARNING_STANDARD.md L8) and the timed "Which technique?"
 * round (L9) in Data Modelling.
 */
import type { QuizItem } from './types';

const firstSentence = (text: string) => (text.split(/(?<=[.!?])\s+(?=[A-Z`*"'(])/)[0] ?? text).trim();

/** Reference points for "why this model, what does it cost": the first sentence of each quiz explanation, de-duplicated. */
export function explainPoints(quiz: readonly Pick<QuizItem, 'why'>[], max = 4): string[] {
  const out: string[] = [];
  for (const q of quiz) {
    const s = firstSentence(q.why);
    if (s && !out.includes(s)) out.push(s);
    if (out.length === max) break;
  }
  return out;
}

export const ROUND_SIZE = 10;
export const SECONDS_PER_CUE = 30;

export interface CueTopic { id: string; signals: readonly string[] }
export interface Cue { topicId: string; signal: string; optionIds: string[] }

/** Small deterministic PRNG (mulberry32) so a round can be re-created from its seed. */
function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(xs: readonly T[], rand: () => number): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/**
 * One interview cue per topic, up to `size` topics, each with 4 options. Distractors never
 * list the same cue, so every question has exactly one right answer.
 */
export function makeCueRound(topics: readonly CueTopic[], seed: number, size = ROUND_SIZE): Cue[] {
  const rand = rng(seed);
  return shuffled(topics.filter((t) => t.signals.length), rand).slice(0, size).map((t) => {
    const signal = t.signals[Math.floor(rand() * t.signals.length)];
    const others = shuffled(topics.filter((o) => o.id !== t.id && !o.signals.includes(signal)), rand).slice(0, 3).map((o) => o.id);
    return { topicId: t.id, signal, optionIds: shuffled([t.id, ...others], rand) };
  });
}

export interface CueAnswer { topicId: string; pickedId: string | null; ms: number }

/** Misses grouped as "picked X when it was Y" (null pick = ran out of time), most frequent first. */
export function cueMisses(answers: readonly CueAnswer[]) {
  const map = new Map<string, { topicId: string; pickedId: string | null; count: number }>();
  for (const a of answers) {
    if (a.pickedId === a.topicId) continue;
    const key = `${a.topicId}|${a.pickedId ?? ''}`;
    const cur = map.get(key);
    if (cur) cur.count++; else map.set(key, { topicId: a.topicId, pickedId: a.pickedId, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}
