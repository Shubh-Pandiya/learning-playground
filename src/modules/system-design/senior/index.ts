import { useEffect, useState } from 'react';
import type { PatternSenior } from './types';

/** One file per pattern, lazy-loaded so the senior layer stays out of the main bundle. */
const MODS = import.meta.glob<{ default: PatternSenior }>('./data/*.ts');
const PATH = (id: string) => `./data/${id}.ts`;

export const hasSenior = (id: string) => PATH(id) in MODS;
export const SENIOR_IDS = Object.keys(MODS).map((p) => p.slice(7, -3));

const cache = new Map<string, PatternSenior>();
export async function loadSenior(id: string): Promise<PatternSenior | undefined> {
  if (cache.has(id)) return cache.get(id);
  const load = MODS[PATH(id)];
  if (!load) return undefined;
  const d = (await load()).default;
  cache.set(id, d);
  return d;
}

/** `undefined` while loading, `null` when the pattern has no senior layer. */
export function useSenior(id: string): PatternSenior | null | undefined {
  const [d, setD] = useState<PatternSenior | null | undefined>(() => (hasSenior(id) ? cache.get(id) : null));
  useEffect(() => {
    let live = true;
    if (!hasSenior(id)) return setD(null);
    setD(cache.get(id));
    loadSenior(id).then((x) => live && setD(x ?? null));
    return () => {
      live = false;
    };
  }, [id]);
  return d;
}
