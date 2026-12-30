/**
 * Timed interview round (LEARNING_STANDARD.md L9): questions mixed across lessons (L3), a written
 * answer before the strong answer, and key-point feedback that names what was missed.
 */
import { addResult, coverage, SECONDS_PER_QUESTION, seededRandom, shuffleInPlace, splitSentences, type RoundItem } from '../../shared/progress/timedRound.ts';

export { addResult, coverage, SECONDS_PER_QUESTION, type RoundItem };
export const ROUND_QUESTIONS = 5;

export interface RoundQuestion { id: string; lessonId: string; q: string; a: string }
export interface RoundResult { at: string; seconds: number; items: RoundItem[] }

/** Splits `text` on `sep` outside brackets. */
function splitTop(text: string, sep: string): string[] {
  const out: string[] = [];
  let depth = 0, cur = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if ((c === ')' || c === ']') && depth > 0) depth--;
    if (depth === 0 && text.startsWith(sep, i)) { out.push(cur); cur = ''; i += sep.length - 1; continue; }
    cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim()).filter(Boolean);
}

/**
 * Splits a strong answer into key points: sentences, then `;` clauses. A one-sentence answer
 * that lists 3+ comma-separated ideas is split on the commas so feedback stays specific.
 */
export function keyPoints(answer: string): string[] {
  const parts = splitSentences(answer, true).flatMap((s) => splitTop(s, '; '));
  if (parts.length === 1) {
    const commas = splitTop(parts[0], ', ');
    if (commas.length >= 3) return commas.map((c) => c.replace(/^and /, ''));
  }
  return parts;
}

/** Up to `count` shuffled questions, never two from the same lesson; reproducible from `seed`. */
export function pickRound(pool: readonly RoundQuestion[], seed: number, count = ROUND_QUESTIONS): RoundQuestion[] {
  const all = shuffleInPlace([...pool], seededRandom(seed));
  const out: RoundQuestion[] = [], lessons = new Set<string>();
  for (const q of all) {
    if (out.length === count) break;
    if (!lessons.has(q.lessonId)) { out.push(q); lessons.add(q.lessonId); }
  }
  return out;
}
