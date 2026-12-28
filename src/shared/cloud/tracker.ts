import { isCloudConfigured } from './firebase-config';
import { isSyncKey, stripForCloud } from './policy';

/**
 * Per-key change times for cloud sync, kept outside `lp:*` so exports, imports and resets
 * never carry them. `d` marks a deletion (reset) that still has to reach the cloud.
 */
export const META_KEY = 'lpsync:meta';

export interface KeyMeta {
  /** Time of this device's latest version of the key (a local change, or the cloud copy it applied). */
  t: number;
  d?: true;
  /**
   * Cloud version (`t`) this device last confirmed. `t !== b` means a local change that the
   * cloud hasn't acknowledged yet: it's uploaded on the next flush or the next app start.
   */
  b?: number;
}

export interface SyncMeta {
  /** Account this device last synced with (kept after sign-out to detect account switches). */
  uid?: string;
  email?: string;
  /** Restore the session (and load Firebase) on startup. */
  signedIn?: boolean;
  /**
   * Set when the learner chose "replace this device's progress" on an account switch: the
   * first sync then takes the cloud copy per key instead of merging, keeping device-only notes.
   */
  replace?: true;
  keys: Record<string, KeyMeta>;
}

const rawSet = Storage.prototype.setItem;
const rawRemove = Storage.prototype.removeItem;

export function readMeta(): SyncMeta {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) ?? '') as SyncMeta;
    return m && typeof m === 'object' && m.keys ? m : { keys: {} };
  } catch {
    return { keys: {} };
  }
}

export function writeMeta(m: SyncMeta): void {
  try {
    rawSet.call(localStorage, META_KEY, JSON.stringify(m));
  } catch {
    /* storage full / unavailable: sync falls back to merging on next start */
  }
}

let quiet = 0;
/** Run storage writes that came *from* the cloud without stamping them as local changes. */
export function withoutTracking(fn: () => void): void {
  quiet++;
  try {
    fn();
  } finally {
    quiet--;
  }
}

type Listener = (key: string, deleted: boolean) => void;
const listeners = new Set<Listener>();
export function onLocalChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function stamp(key: string, deleted: boolean) {
  const m = readMeta();
  const t = Math.max(Date.now(), (m.keys[key]?.t ?? 0) + 1);
  const b = m.keys[key]?.b;
  m.keys[key] = deleted ? { t, d: true, b } : { t, b };
  writeMeta(m);
  listeners.forEach((l) => l(key, deleted));
}

let installed = false;

/**
 * Watch writes to synced `lp:*` keys so each gets a change time (newest wins per key).
 * Only real progress changes count: edits to device-only fields don't bump the time.
 */
export function installTracker(): void {
  if (installed || !isCloudConfigured || typeof Storage === 'undefined') return;
  installed = true;
  Storage.prototype.setItem = function (key: string, value: string) {
    if (quiet || this !== window.localStorage || !isSyncKey(key)) return rawSet.call(this, key, value);
    const prev = this.getItem(key);
    rawSet.call(this, key, value);
    if (prev === null || stripForCloud(prev) !== stripForCloud(value)) stamp(key, false);
  };
  Storage.prototype.removeItem = function (key: string) {
    if (quiet || this !== window.localStorage || !isSyncKey(key)) return rawRemove.call(this, key);
    const existed = this.getItem(key) !== null;
    rawRemove.call(this, key);
    if (existed) stamp(key, true);
  };
}
