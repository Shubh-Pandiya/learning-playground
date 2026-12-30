/**
 * Timed interview round (LEARNING_STANDARD.md L9): questions mixed across lessons (L3), a written
 * answer before the strong answer, and key-point feedback that names what was missed.
 */
export const ROUND_QUESTIONS = 5;
export const SECONDS_PER_QUESTION = 120;

export interface RoundQuestion { id: string; lessonId: string; q: string; a: string }
export interface RoundItem { id: string; covered: number; total: number }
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
  const parts = answer.split(/(?<=[.!?])\s+(?=[A-Z0-9"'(`*])/).flatMap((s) => splitTop(s, '; '));
  if (parts.length === 1) {
    const commas = splitTop(parts[0], ', ');
    if (commas.length >= 3) return commas.map((c) => c.replace(/^and /, ''));
  }
  return parts;
}

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Up to `count` shuffled questions, never two from the same lesson; reproducible from `seed`. */
export function pickRound(pool: readonly RoundQuestion[], seed: number, count = ROUND_QUESTIONS): RoundQuestion[] {
  const rand = rng(seed), all = [...pool];
  for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const out: RoundQuestion[] = [], lessons = new Set<string>();
  for (const q of all) {
    if (out.length === count) break;
    if (!lessons.has(q.lessonId)) { out.push(q); lessons.add(q.lessonId); }
  }
  return out;
}

export const coverage = (items: readonly RoundItem[]) => {
  const total = items.reduce((n, i) => n + i.total, 0);
  return total ? Math.round((100 * items.reduce((n, i) => n + i.covered, 0)) / total) : 0;
};

/** Newest first, at most `max`. */
export const addResult = (results: readonly RoundResult[] | undefined, r: RoundResult, max = 20) => [r, ...(results ?? [])].slice(0, max);
