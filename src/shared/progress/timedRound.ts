/**
 * Shared mechanics for timed interview rounds (LEARNING_STANDARD.md L9): a seeded shuffle so a
 * round can be re-created, key-point splitting for feedback, coverage and capped history.
 * Course modules keep their own question selection and wording.
 */
export const SECONDS_PER_QUESTION = 120;

export interface RoundItem { id: string; covered: number; total: number }

/** Small deterministic PRNG (mulberry32) so a round can be re-created from its seed. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates shuffle in place using `rand`. */
export function shuffleInPlace<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
  return items;
}

const PLAIN = /(?<=[.!?])\s+(?=[A-Z0-9"'(`])/;
const MARKDOWN = /(?<=[.!?])\s+(?=[A-Z0-9"'(`*])/;

/** Splits text into sentences. `markdown` also starts a sentence at `*` (bold text). */
export function splitSentences(text: string, markdown = false): string[] {
  return text.split(markdown ? MARKDOWN : PLAIN).map((s) => s.trim()).filter(Boolean);
}

/** Percentage of key points covered across a round. */
export const coverage = (items: readonly RoundItem[]) => {
  const total = items.reduce((n, i) => n + i.total, 0);
  return total ? Math.round((100 * items.reduce((n, i) => n + i.covered, 0)) / total) : 0;
};

/** Keeps the newest results first and at most `max` of them. */
export const addResult = <T>(results: readonly T[] | undefined, r: T, max = 20): T[] => [r, ...(results ?? [])].slice(0, max);

/** `m:ss` for a number of seconds, ignoring the sign (callers say "left" or "over time"). */
export const clock = (s: number) => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
