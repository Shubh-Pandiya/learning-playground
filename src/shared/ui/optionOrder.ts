import { useMemo } from 'react';

/**
 * A stable, per-question display order for answer options, so the correct option is not
 * always first. The order depends only on `seed` (use the question id), so it is the same on
 * every visit and on every device. Render `order.map((i) => options[i])` and keep using the
 * original index `i` for grading, saved picks and the answer key.
 */
export function optionOrder(seed: string, n: number): number[] {
  // FNV-1a hash → mulberry32 PRNG → Fisher–Yates.
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 0x01000193);
  let a = h >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

export function useOptionOrder(seed: string, n: number): number[] {
  return useMemo(() => optionOrder(seed, n), [seed, n]);
}
