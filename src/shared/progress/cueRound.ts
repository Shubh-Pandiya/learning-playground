/**
 * Pure helpers for self-explanation (LEARNING_STANDARD.md L8) and timed "which technique?" cue
 * rounds (L9). Used by courses whose units list interview `signals` and quiz explanations (`why`).
 */
import { seededRandom, shuffleInPlace, splitSentences } from './timedRound.ts';

/** Reference points for an explain-back: the first sentence of each quiz explanation, de-duplicated. */
export function explainPoints(quiz: readonly { why: string }[], max = 4): string[] {
  const out: string[] = [];
  for (const q of quiz) {
    const s = splitSentences(q.why, true)[0] ?? '';
    if (s && !out.includes(s)) out.push(s);
    if (out.length === max) break;
  }
  return out;
}

export const CUE_ROUND_SIZE = 10;
export const SECONDS_PER_CUE = 30;

export interface CueTopic { id: string; signals: readonly string[] }
export interface Cue { topicId: string; signal: string; optionIds: string[] }

const shuffled = <T,>(xs: readonly T[], rand: () => number) => shuffleInPlace([...xs], rand);

/**
 * One interview cue per topic, up to `size` topics, each with 4 options. Distractors never
 * list the same cue, so every question has exactly one right answer.
 */
export function makeCueRound(topics: readonly CueTopic[], seed: number, size = CUE_ROUND_SIZE): Cue[] {
  const rand = seededRandom(seed);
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
