/**
 * Retrieval before reveal (LEARNING_STANDARD.md L1, L7). An answer, model answer or expected
 * output stays locked until the learner has attempted it: a free-text draft of at least
 * REVEAL_MIN_WORDS words, or a scored multiple-choice pick.
 */
export const REVEAL_MIN_WORDS = 15;

export const countWords = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);

/** Words needed to unlock; an activity may ask for more than the shared minimum, never fewer. */
export const wordsNeeded = (min?: number) => Math.max(REVEAL_MIN_WORDS, min ?? 0);

export function canReveal({ words, picked, min }: { words?: number; picked?: boolean; min?: number }): boolean {
  if (picked) return true;
  return (words ?? 0) >= wordsNeeded(min);
}
