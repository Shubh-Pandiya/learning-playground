/**
 * Pure progress rules for a problem, kept free of store/alias imports so node tests can run them.
 */
import { isDue, newCard, review, type ReviewCard } from '../../shared/progress/spacedRepetition.ts';
import type { Lang } from './engine/types.ts';

export type BuildMode = 'worked' | 'faded' | 'scratch';

/** The learning steps of a problem page (its tabs). */
export type LearnStep = 'understand' | 'visualize' | 'build' | 'reflect';

export interface ProblemProgress {
  /** watched a trace to the last frame */
  visualized?: boolean;
  /** correctly guessed the pattern before seeing it */
  recognized?: boolean;
  /** builder attempts / best mode completed */
  attempts?: number;
  built?: Partial<Record<BuildMode, boolean>>;
  /** legacy: languages whose solution passed the removed in-site judge; kept so old completions still count */
  judged?: Partial<Record<Lang, boolean>>;
  /** steps the learner has looked at (visualize is tracked by `visualized`) */
  viewed?: Partial<Record<LearnStep, boolean>>;
  /** self-marked completion; undefined falls back to the older build/judge evidence */
  completed?: boolean;
  completedAt?: string;
  hintsUsed?: number;
  predictRight?: number;
  predictTotal?: number;
  /** self-explanation notes */
  note?: string;
  backendNote?: string;
  card?: ReviewCard;
  lastVisited?: string;
}

/** Evidence that counted as "solved" before completion became a manual mark. */
export const legacyDone = (p: ProblemProgress) => !!(p.built?.faded || p.built?.scratch || Object.values(p.judged ?? {}).some(Boolean));

/**
 * Completed = self-marked. A record that has never had `completed` written (saved, synced or
 * imported before the manual mark existed) falls back to its legacy evidence.
 */
export const isSolved = (p?: ProblemProgress) => !!p && (p.completed ?? legacyDone(p));

/**
 * A builder attempt. It never marks completion. On a record with no `completed` yet, the
 * legacy status is frozen from the progress *before* this build, so an old completion
 * survives and a fresh build stays incomplete until the learner marks it.
 */
export function applyBuild(x: ProblemProgress, mode: BuildMode, success: boolean, now = new Date()): ProblemProgress {
  const completed = x.completed ?? legacyDone(x);
  const built = success ? { ...(x.built ?? {}), [mode]: true } : x.built;
  // the first successful build enters the spaced-repetition queue
  const card = x.card ?? (success && mode !== 'worked' ? review(newCard(now), mode === 'scratch' ? 2 : 1, now) : undefined);
  return { ...x, attempts: (x.attempts ?? 0) + 1, built, card, completed };
}

/** The learner's own mark. Completing enters the review queue; an existing schedule is kept. */
export function applyCompleted(x: ProblemProgress, done: boolean, now = new Date()): ProblemProgress {
  return done
    ? { ...x, completed: true, completedAt: now.toISOString(), card: x.card ?? review(newCard(now), 1, now) }
    : { ...x, completed: false, completedAt: undefined };
}

/**
 * The review queue: due problems, most overdue first, ties in roadmap order. The dashboard plan
 * and the Review page both use it, so the same problem sits at the same position in each.
 */
export function dueQueue(roadmap: readonly string[], prog: Record<string, ProblemProgress | undefined>, now = new Date()): string[] {
  return roadmap
    .map((id, i) => ({ id, i, card: prog[id]?.card }))
    .filter((x) => isDue(x.card, now))
    .sort((a, b) => new Date(a.card!.due).getTime() - new Date(b.card!.due).getTime() || a.i - b.i)
    .map((x) => x.id);
}

/** Opening review for a specific problem (e.g. from the session plan) starts with that problem. */
export function focusQueue(queue: readonly string[], focus?: string | null): string[] {
  return focus && queue.includes(focus) ? [focus, ...queue.filter((id) => id !== focus)] : [...queue];
}
