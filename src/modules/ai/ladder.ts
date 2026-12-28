/** Site-standard review gaps in days (LEARNING_STANDARD.md L2). */
export const LADDER = [1, 3, 7, 21] as const;

/**
 * Days until the next review after a correct answer, given the stored interval (0 after a miss).
 * Older saves used a doubling ladder (1, 2, 4, 8, 16, 30); any stored value climbs to the first
 * rung above it, capped at 21, so saved progress keeps working without a migration.
 */
export function nextInterval(previous?: number): number {
  const days = Number.isFinite(previous) ? previous! : 0;
  return LADDER.find((rung) => rung > days) ?? LADDER[LADDER.length - 1];
}
