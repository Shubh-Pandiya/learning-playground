import { fillDeviceOnly, unplacedDeviceOnly } from '../cloud/policy.ts';

/** Pure planning for a progress import, so it can be checked and confirmed before anything is written. */
export interface ImportPlan {
  /** Final value per key after the import (null = remove the key). */
  writes: Record<string, string | null>;
  incoming: number;
  current: number;
  /** Current keys the file doesn't have: they are removed. */
  dropped: string[];
  /** Notes, drafts and code on this device that have no place in the file (only kept in the auto backup). */
  unplacedNotes: number;
  exportedAt?: string;
}

const PREFIX = 'lp:';

export function planImport(payload: unknown, current: Record<string, string>): ImportPlan {
  const p = payload as { app?: unknown; format?: unknown; data?: unknown; exportedAt?: unknown } | null;
  if (!p || typeof p !== 'object' || p.app !== 'learning-playground') throw new Error('Not a learning-playground progress file.');
  if (p.format !== 1) throw new Error(`Unsupported backup format (${String(p.format)}). This site reads format 1.`);
  if (typeof p.data !== 'object' || p.data === null || Array.isArray(p.data)) throw new Error('The file has no progress data.');
  const entries = Object.entries(p.data as Record<string, unknown>).filter(
    (e): e is [string, string] => e[0].startsWith(PREFIX) && typeof e[1] === 'string',
  );
  const bad = entries.filter(([, v]) => {
    try {
      JSON.parse(v);
      return false;
    } catch {
      return true;
    }
  });
  if (bad.length) throw new Error(`The file is damaged: ${bad.map(([k]) => k).join(', ')} is not valid JSON. Nothing was changed.`);
  if (entries.length === 0) throw new Error('The file has no saved progress. Nothing was changed.');

  const incoming = new Map(entries);
  const writes: ImportPlan['writes'] = {};
  let unplacedNotes = 0;
  for (const [k, v] of incoming) {
    const next = fillDeviceOnly(v, current[k] ?? null);
    unplacedNotes += unplacedDeviceOnly(next, current[k] ?? null);
    writes[k] = next;
  }
  const dropped = Object.keys(current).filter((k) => !incoming.has(k)).sort();
  for (const k of dropped) {
    writes[k] = null;
    unplacedNotes += unplacedDeviceOnly(null, current[k]);
  }
  return {
    writes,
    incoming: entries.length,
    current: Object.keys(current).length,
    dropped,
    unplacedNotes,
    exportedAt: typeof p.exportedAt === 'string' ? p.exportedAt : undefined,
  };
}
