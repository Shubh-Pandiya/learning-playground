/**
 * What cloud sync may upload. Pure functions, no Firebase: safe to import anywhere.
 *
 * Privacy rule: only learning *progress* leaves the device. Keys are allow-listed (a new
 * store is device-only until it is added here) and free-text / code fields are stripped
 * from every synced value before upload, then grafted back from the local copy on download.
 */

/** `lp:*` keys that hold progress (completion, scores, spaced-review cards, streaks). */
export const SYNC_KEYS: readonly string[] = [
  'lp:app:summaries',
  'lp:app:activity',
  'lp:app:study-courses',
  'lp:dsa:progress',
  'lp:sd:progress',
  'lp:sd:lld',
  'lp:kafka:progress',
  'lp:sql:progress',
  'lp:dm:progress',
  'lp:desd:progress',
  'lp:java:progress',
  'lp:java:basics',
  'lp:ai:course',
  'lp:db:progress',
  'lp:backend:progress',
  'lp:ddia:progress',
];

/**
 * Field names that never leave the device, at any depth: self-explanation notes, written
 * plans, ADR drafts, SQL lab text, saved canvases and code drafts.
 */
export const DEVICE_ONLY_FIELDS: ReadonlySet<string> = new Set([
  'note',
  'notes',
  'backendNote',
  'plan',
  'labSql',
  'adrDrafts',
  'canvases',
  'drafts',
  'draft',
  'code',
  'source',
]);

export const isSyncKey = (key: string): boolean => SYNC_KEYS.includes(key);

type Json = unknown;
const isObj = (v: Json): v is Record<string, Json> => typeof v === 'object' && v !== null && !Array.isArray(v);

function strip(v: Json): Json {
  if (Array.isArray(v)) return v.map(strip);
  if (!isObj(v)) return v;
  const out: Record<string, Json> = {};
  for (const [k, x] of Object.entries(v)) if (!DEVICE_ONLY_FIELDS.has(k)) out[k] = strip(x);
  return out;
}

function parse(raw: string | null | undefined): Json {
  if (raw == null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** The cloud-safe form of a stored value (device-only fields removed). */
export function stripForCloud(raw: string): string {
  const v = parse(raw);
  return v === undefined ? raw : JSON.stringify(strip(v));
}

/** Cloud value with this device's device-only fields put back. */
export function graftDeviceOnly(cloudRaw: string, localRaw: string | null): string {
  const cloud = parse(cloudRaw);
  const local = parse(localRaw);
  if (cloud === undefined || local === undefined) return cloudRaw;
  const graft = (c: Json, l: Json): Json => {
    if (!isObj(c) || !isObj(l)) return c;
    const out: Record<string, Json> = { ...c };
    for (const [k, lv] of Object.entries(l)) {
      if (DEVICE_ONLY_FIELDS.has(k)) out[k] = lv;
      else if (k in c) out[k] = graft(c[k], lv);
    }
    return out;
  };
  return JSON.stringify(graft(cloud, local));
}

const isCard = (v: Json): v is { reps: number; lastReviewed?: string; due?: string } =>
  isObj(v) && typeof v.reps === 'number' && typeof v.due === 'string';

/**
 * Lossless merge for the first sync of a device into an account: records are unioned,
 * counters take the max, flags stay set once true, day lists are unioned, and for review
 * cards the most recently reviewed one wins. Other scalars prefer `a` (local).
 */
export function unionMerge(a: Json, b: Json): Json {
  if (a === undefined || a === null) return b;
  if (b === undefined || b === null) return a;
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  if (Array.isArray(a) && Array.isArray(b)) {
    if ([...a, ...b].every((x) => typeof x !== 'object' || x === null)) {
      const u = [...new Set([...a, ...b])];
      return u.every((x) => typeof x === 'string') ? (u as string[]).sort() : u;
    }
    return a.length >= b.length ? a : b;
  }
  if (isCard(a) && isCard(b)) {
    const la = a.lastReviewed ?? '';
    const lb = b.lastReviewed ?? '';
    return la === lb ? (a.reps >= b.reps ? a : b) : la > lb ? a : b;
  }
  if (isObj(a) && isObj(b)) {
    const out: Record<string, Json> = { ...b };
    for (const [k, v] of Object.entries(a)) out[k] = k in b ? unionMerge(v, b[k]) : v;
    return out;
  }
  return a;
}

/** {@link unionMerge} over two raw stored strings. */
export function unionMergeRaw(localRaw: string, cloudRaw: string): string {
  const l = parse(localRaw);
  const c = parse(cloudRaw);
  if (l === undefined) return cloudRaw;
  if (c === undefined) return localRaw;
  return JSON.stringify(unionMerge(l, c));
}

/**
 * Incoming value with the device-only fields it lacks filled in from this device's copy.
 * Fields are only placed inside objects the incoming value already has, so no half-built
 * records (a note without its score) are created.
 */
export function fillDeviceOnly(incomingRaw: string, localRaw: string | null): string {
  const inc = parse(incomingRaw);
  const loc = parse(localRaw);
  if (inc === undefined || loc === undefined) return incomingRaw;
  const fill = (a: Json, b: Json): Json => {
    if (!isObj(a) || !isObj(b)) return a;
    const out: Record<string, Json> = { ...a };
    for (const [k, bv] of Object.entries(b)) {
      if (DEVICE_ONLY_FIELDS.has(k)) {
        if (!(k in a)) out[k] = bv;
      } else if (k in a) out[k] = fill(a[k], bv);
    }
    return out;
  };
  return JSON.stringify(fill(inc, loc));
}

/**
 * How many device-only fields in `localRaw` have no place in `targetRaw` (their record is
 * missing there, or the whole key is going). Those survive only in a backup file.
 */
export function unplacedDeviceOnly(targetRaw: string | null, localRaw: string | null): number {
  const loc = parse(localRaw);
  const tgt = targetRaw === null ? undefined : parse(targetRaw);
  const count = (l: Json, t: Json): number => {
    if (!isObj(l)) return 0;
    let n = 0;
    for (const [k, lv] of Object.entries(l)) {
      const there = isObj(t) && k in t;
      if (DEVICE_ONLY_FIELDS.has(k)) n += there ? 0 : 1;
      else n += count(lv, there ? (t as Record<string, Json>)[k] : undefined);
    }
    return n;
  };
  return count(loc, tgt);
}
