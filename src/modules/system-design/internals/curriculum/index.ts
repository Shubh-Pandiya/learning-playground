import { useEffect, useState } from 'react';
import type { ComponentKind } from '../../types';
import type { Curriculum } from './types';

/** One file per component kind (`./data/<kind>.ts`, default export), lazy-loaded like the deep guides. */
const MODS = import.meta.glob<{ default: Curriculum }>('./data/*.ts');
const PATH = (k: ComponentKind) => `./data/${k}.ts`;

export const hasCurriculum = (k: ComponentKind) => PATH(k) in MODS;
export const CURRICULUM_KINDS = Object.keys(MODS).map((p) => p.slice(7, -3) as ComponentKind);

/**
 * Anti-pattern / distractor kinds are taught inside the curriculum of the component that replaces them
 * (each parent's `covers` must list them; the validator checks both directions).
 */
export const FOLDED_INTO: Partial<Record<ComponentKind, ComponentKind>> = {
  'big-server': 'autoscaler',
  'sticky-lb': 'lb',
  'local-cache': 'cache',
  nfs: 'object-store',
  'mod-hash': 'hash-ring',
  'two-pc': 'saga',
  'redis-lock': 'coordinator',
  'cron-poller': 'cdc',
  'sql-like': 'search',
  'blob-column': 'object-store',
  'naive-retry': 'circuit-breaker',
  'multi-master': 'replica',
  'client-polling': 'ws-gateway',
};
/** The kind whose 8-part curriculum teaches `k` (itself, or the parent it is folded into), if written yet. */
export const curriculumHost = (k: ComponentKind): ComponentKind | undefined => {
  const h = FOLDED_INTO[k] ?? k;
  return hasCurriculum(h) ? h : undefined;
};

const cache = new Map<ComponentKind, Curriculum>();
export async function loadCurriculum(k: ComponentKind): Promise<Curriculum | undefined> {
  if (cache.has(k)) return cache.get(k);
  const load = MODS[PATH(k)];
  if (!load) return undefined;
  const c = (await load()).default;
  cache.set(k, c);
  return c;
}

/** `undefined` while loading, `null` when the kind has no curriculum. */
export function useCurriculum(k: ComponentKind): Curriculum | null | undefined {
  const [c, setC] = useState<Curriculum | null | undefined>(() => (hasCurriculum(k) ? cache.get(k) : null));
  useEffect(() => {
    let live = true;
    if (!hasCurriculum(k)) return setC(null);
    setC(cache.get(k));
    loadCurriculum(k).then((x) => live && setC(x ?? null));
    return () => {
      live = false;
    };
  }, [k]);
  return c;
}
