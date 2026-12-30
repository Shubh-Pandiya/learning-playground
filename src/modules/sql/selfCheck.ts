/**
 * Pure helpers for SQL self-explanation (LEARNING_STANDARD.md L8) and timed drill feedback (L9).
 */
import type { Concept } from './types';

const firstSentence = (text: string) => (text.split(/(?<=[.!?])\s+(?=[A-Z`*])/)[0] ?? text).trim();

/**
 * Reference points for "Explain it to a junior engineer", in the order the prompt asks for:
 * the problem it solves, how Postgres does it, and the trap to avoid.
 */
export function explainReference(c: Pick<Concept, 'tagline' | 'intuition' | 'internals' | 'mistakes'>): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = [];
  const problem = c.intuition[0] ? firstSentence(c.intuition[0]) : c.tagline;
  out.push({ label: 'The problem it solves', text: problem });
  if (c.internals[0]) out.push({ label: 'How the database does it', text: firstSentence(c.internals[0]) });
  const trap = c.mistakes[0];
  if (trap) out.push({ label: 'The trap to avoid', text: `${trap.title}: ${firstSentence(trap.fix)}` });
  return out;
}

export const DRILL_SECONDS = 45;

export interface DrillAnswer { conceptId: string; pickedId: string | null; ms: number }

/** Misses grouped as "picked X, was Y" so feedback names the exact confusion; timeouts have no pick. */
export function drillMisses(answers: readonly DrillAnswer[]): { conceptId: string; pickedId: string | null; count: number }[] {
  const map = new Map<string, { conceptId: string; pickedId: string | null; count: number }>();
  for (const a of answers) {
    if (a.pickedId === a.conceptId) continue;
    const key = `${a.conceptId}|${a.pickedId ?? ''}`;
    const cur = map.get(key);
    if (cur) cur.count++; else map.set(key, { conceptId: a.conceptId, pickedId: a.pickedId, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count);
}

/** Average seconds per answered question, rounded to one decimal. */
export const averageSeconds = (answers: readonly DrillAnswer[]) =>
  answers.length ? Math.round(answers.reduce((n, a) => n + a.ms, 0) / answers.length / 100) / 10 : 0;
