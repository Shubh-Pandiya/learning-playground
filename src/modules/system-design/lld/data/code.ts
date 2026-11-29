import { useEffect, useState } from 'react';
import type { PatternLab, ProblemExtra } from '../types';

/** Code-first layer, loaded lazily (one chunk per pattern/problem). */
const LABS = import.meta.glob<{ default: PatternLab }>('./pattern-labs/*.ts');
const EXTRAS = import.meta.glob<{ default: ProblemExtra }>('./extras/*.ts');

const keyOf = (dir: string, id: string) => `./${dir}/${id}.ts`;
export const hasLab = (id: string) => keyOf('pattern-labs', id) in LABS;
export const hasExtra = (id: string) => keyOf('extras', id) in EXTRAS;

function useLoaded<T>(table: Record<string, () => Promise<{ default: T }>>, key: string): T | null | undefined {
  const [v, setV] = useState<{ key: string; val: T | null } | null>(null);
  useEffect(() => {
    const load = table[key];
    if (!load) return setV({ key, val: null });
    let live = true;
    load().then((m) => live && setV({ key, val: m.default }), () => live && setV({ key, val: null }));
    return () => {
      live = false;
    };
  }, [table, key]);
  return v && v.key === key ? v.val : table[key] ? undefined : null;
}

/** undefined while loading, null when the item has no code-first layer. */
export const useLab = (id: string) => useLoaded(LABS, keyOf('pattern-labs', id));
export const useExtra = (id: string) => useLoaded(EXTRAS, keyOf('extras', id));

export const loadAllLabs = () => Promise.all(Object.values(LABS).map((l) => l().then((m) => m.default)));
export const loadAllExtras = () => Promise.all(Object.values(EXTRAS).map((l) => l().then((m) => m.default)));
