/**
 * Firebase side of cloud sync. Loaded separately when cloud sync is configured.
 *
 * Model: Firestore doc `users/{uid}` = { email, displayName, photoURL, lastActive, updatedAt,
 * keys: { "<lp:key>": { v: "<stripped JSON>", t: <ms> } | { d: true, t: <ms> } } }.
 * localStorage stays the source of truth. Per key, whichever side changed since the two were last
 * in step wins; if both did (or on a device's first sync into an account) they are merged.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  initializeAuth,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  connectFirestoreEmulator,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  initializeFirestore,
  limit,
  memoryLocalCache,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import { downloadProgressBackup, rehydratePersisted, resetProgress, type ProgressSummary, type ModuleId } from '@/shared/progress';
import { firebaseConfig, useEmulator } from './firebase-config';
import { cloudUserIsAdmin, useCloud, type CloudUser } from './index';
import { graftDeviceOnly, SYNC_KEYS, stripForCloud, unionMergeRaw } from './policy';
import { onLocalChange, readMeta, withoutTracking, writeMeta } from './tracker';

interface CloudEntry {
  v?: string;
  t: number;
  d?: boolean;
}
type CloudKeys = Record<string, CloudEntry>;

/*
 * Quota budget (Spark: 20K writes + 50K reads a day). Every flush is one document write, plus
 * one listener read when it echoes back, so uploads are batched:
 * - `idle` after the last change, but never later than `maxWait` after the first unsent one;
 * - immediately when the tab is hidden or closed, on sign-out and on "Sync now" (best effort:
 *   anything that doesn't make it stays marked unsent in `lpsync:meta` and goes on next open).
 */
const timing = { idle: 30_000, maxWait: 120_000, hiddenDetach: 60_000, page: 25 };
/** A one-field `lastActive` write when nothing else is being written: at most daily. */
const ACTIVE_REFRESH_MS = 24 * 60 * 60 * 1000;
/** Firestore caps a document at 1 MiB; leave headroom for field names and profile data. */
const MAX_DOC_CHARS = 900_000;

let app: FirebaseApp | null = null;
let auth: Auth;
let db: Firestore;
let starting: Promise<void> | null = null;
let ref: DocumentReference | null = null;
let currentUser: User | null = null;
let unsubDoc: (() => void) | null = null;
let firstSync = false;
let replaceOnFirstSync = false;
let lastCloud: CloudKeys = {};
/** What the last server snapshot said about the profile fields (null before the first one). */
let cloudProfile: Record<string, unknown> | null = null;
const pending = new Set<string>();
/** Versions sent but not yet acknowledged, so a repeat flush (e.g. offline) doesn't resend them. */
const inFlight = new Map<string, number>();
let timer: ReturnType<typeof setTimeout> | undefined;
let firstPendingAt = 0;
let hiddenTimer: ReturnType<typeof setTimeout> | undefined;
let inflight: Promise<void> | null = null;
const stats = { writes: 0, reads: 0 };

const set = useCloud.setState;
const fail = (e: unknown) => set({ phase: 'error', error: e instanceof Error ? e.message : String(e) });

function init() {
  if (app) return;
  app = initializeApp(firebaseConfig);
  auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  db = initializeFirestore(app, {
    // Offline-first: queued writes survive reloads and go out when back online.
    localCache: useEmulator ? memoryLocalCache() : persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });
  if (useEmulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    try {
      // Tests shrink the timings so a 20-minute session runs in seconds.
      Object.assign(timing, JSON.parse(localStorage.getItem('lpsync:test-timing') ?? '{}'));
    } catch {
      /* defaults */
    }
    (window as unknown as { __lpCloudTest: unknown }).__lpCloudTest = {
      // Emulator only: sign in as any Google account without a popup.
      signInAs: (email: string) =>
        signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true }))),
      // Raw access that bypasses the UI, to prove firestore.rules enforce access.
      listUsers: () => getDocs(collection(db, 'users')).then((s) => s.size),
      read: (uid: string) => getDoc(doc(db, 'users', uid)).then((s) => s.exists()),
      write: (uid: string, data: Record<string, unknown>) => setDoc(doc(db, 'users', uid), data, { merge: true }),
      uid: () => auth.currentUser?.uid ?? null,
      stats: () => ({ ...stats, listening: !!unsubDoc, pending: pending.size }),
      setTiming: (t: Partial<typeof timing>) => Object.assign(timing, t),
    };
  }
  onLocalChange((key, deleted) => {
    if (!ref) return;
    pending.add(key);
    // Resets reload the page straight away; pagehide sends the deletion.
    schedule(deleted ? 0 : timing.idle);
  });
  window.addEventListener('online', () => void flush());
  window.addEventListener('offline', () => ref && set({ phase: 'offline' }));
  window.addEventListener('pagehide', () => void flush());
  document.addEventListener('visibilitychange', onVisibility);
}

function onVisibility() {
  if (document.visibilityState === 'hidden') {
    void flush();
    // A background tab doesn't need live updates: stop the listener after a while.
    clearTimeout(hiddenTimer);
    hiddenTimer = setTimeout(() => {
      unsubDoc?.();
      unsubDoc = null;
    }, timing.hiddenDetach);
  } else {
    clearTimeout(hiddenTimer);
    if (ref && currentUser && !unsubDoc) listen(currentUser);
  }
}

export function start(): Promise<void> {
  if (starting) return starting;
  starting = (async () => {
    init();
    // Consume redirects from older deployments even on a first sign-in (no signedIn meta yet).
    await getRedirectResult(auth);
    await new Promise<void>((resolve, reject) => {
      onAuthStateChanged(auth, (u) => {
        if (u) attach(u);
        else detach();
        resolve();
      }, reject);
    });
  })().catch((error: unknown) => {
    starting = null;
    throw error;
  });
  return starting;
}

export async function signIn(): Promise<void> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  // GitHub Pages cannot proxy /__/auth: cross-origin redirects lose state in private storage.
  await signInWithPopup(auth, provider);
}

function toUser(u: User): CloudUser {
  return { uid: u.uid, email: u.email, name: u.displayName, photo: u.photoURL };
}

function attach(u: User) {
  if (ref?.id === u.uid) return;
  const meta = readMeta();
  if (meta.uid && meta.uid !== u.uid && SYNC_KEYS.some((k) => localStorage.getItem(k) !== null)) {
    const merge = window.confirm(
      `This device has progress from ${meta.email ?? 'another account'}.\n\n` +
        `OK: merge it into ${u.email ?? 'this account'}.\n` +
        `Cancel: replace it with ${u.email ?? 'this account'}'s cloud progress. ` +
        `A backup file of this device downloads first, and your notes and drafts stay for lessons the account also has.`,
    );
    if (!merge) {
      downloadProgressBackup();
      replaceOnFirstSync = true;
    }
  }
  firstSync = meta.uid !== u.uid;
  if (firstSync) writeMeta({ ...meta, keys: {}, signedIn: true, replace: replaceOnFirstSync ? true : undefined });
  else writeMeta({ ...meta, signedIn: true });

  const user = toUser(u);
  set({ user, isAdmin: cloudUserIsAdmin(user), phase: 'loading', error: null });
  currentUser = u;
  cloudProfile = null;
  ref = doc(db, 'users', u.uid);
  listen(u);
}

function profileOf(u: User) {
  return { email: u.email, displayName: u.displayName, photoURL: u.photoURL };
}

function listen(u: User) {
  if (!ref) return;
  unsubDoc = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      const data = snap.data();
      lastCloud = ((data?.keys as CloudKeys | undefined) ?? {}) as CloudKeys;
      if (!snap.metadata.fromCache && !snap.metadata.hasPendingWrites) {
        stats.reads++;
        const first = cloudProfile === null;
        cloudProfile = data ? { email: data.email, displayName: data.displayName, photoURL: data.photoURL, lastActive: data.lastActive } : {};
        reconcile(lastCloud, firstSync);
        if (firstSync) {
          firstSync = false;
          replaceOnFirstSync = false;
          writeMeta({ ...readMeta(), replace: undefined, uid: u.uid, email: u.email ?? undefined, signedIn: true });
        }
        // On open: push anything left unsent last time (crash, killed tab, offline) right away.
        // Profile and the daily lastActive ride along with that write, or go alone if needed.
        if (first && (pending.size > 0 || profileChanged() || activeStale())) void flush(true);
      }
      const busy = snap.metadata.hasPendingWrites || pending.size > 0;
      if (!navigator.onLine) set({ phase: 'offline' });
      else if (busy) set({ phase: 'syncing' });
      else if (!snap.metadata.fromCache) set({ phase: 'synced', lastSyncAt: Date.now(), error: null });
    },
    fail,
  );
}

function profileChanged(): boolean {
  if (!currentUser || !cloudProfile) return false;
  const p = profileOf(currentUser);
  return (Object.keys(p) as (keyof typeof p)[]).some((k) => (cloudProfile![k] ?? null) !== (p[k] ?? null));
}

function activeStale(): boolean {
  const la = cloudProfile?.lastActive;
  return typeof la !== 'number' || Date.now() - la > ACTIVE_REFRESH_MS;
}

function detach() {
  unsubDoc?.();
  unsubDoc = null;
  ref = null;
  currentUser = null;
  pending.clear();
  inFlight.clear();
  writeMeta({ ...readMeta(), signedIn: false });
  set({ user: null, isAdmin: false, phase: 'signed-out' });
}

/**
 * Bring this device and the cloud copy together, key by key. Each key's meta remembers the
 * cloud version it was last in step with (`b`), so we can tell who changed since:
 * only the cloud → take it; only this device → upload; both → merge (nothing is dropped).
 */
function reconcile(cloud: CloudKeys, first: boolean) {
  const meta = readMeta();
  const changed: string[] = [];
  const now = Date.now();
  for (const k of SYNC_KEYS) {
    const local = localStorage.getItem(k);
    const lm = meta.keys[k];
    const c = cloud[k];
    const ct = c?.t ?? 0;
    const cloudValue = c && !c.d && typeof c.v === 'string' ? c.v : null;
    const write = (v: string | null) => {
      withoutTracking(() => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
      changed.push(k);
    };
    const takeCloud = () => {
      if (cloudValue !== null) {
        const next = graftDeviceOnly(cloudValue, local);
        if (next !== local) write(next);
        meta.keys[k] = { t: ct, b: ct };
      } else {
        if (local !== null) write(null);
        meta.keys[k] = { t: ct, b: ct, d: true };
      }
    };
    const mergeBoth = (l: string, cv: string) => {
      const merged = unionMergeRaw(l, graftDeviceOnly(cv, l));
      if (merged !== l) write(merged);
      if (stripForCloud(merged) === cv) meta.keys[k] = { t: ct, b: ct };
      else {
        meta.keys[k] = { t: Math.max(now, ct + 1), b: ct };
        pending.add(k);
      }
    };

    if (first && meta.replace) {
      // "Replace" on an account switch: the account's copy wins, notes on this device are grafted in.
      if (c) takeCloud();
      else {
        if (local !== null) write(null);
        delete meta.keys[k];
      }
      continue;
    }

    if (first || !lm) {
      // Nothing known about this key yet: keep everything from both sides.
      if (local !== null && cloudValue !== null) mergeBoth(local, cloudValue);
      else if (local !== null) {
        meta.keys[k] = { t: Math.max(now, ct + 1), b: c ? ct : undefined };
        pending.add(k);
      } else if (c) takeCloud();
      continue;
    }

    if (c && c.t === lm.t) {
      // The cloud holds exactly this device's version (our upload, acknowledged).
      meta.keys[k] = { ...lm, b: ct };
      continue;
    }
    // Our own earlier upload echoing back while a newer local edit waits: not a remote change.
    const base = c && inFlight.get(k) === ct ? ct : lm.b;
    if (base !== lm.b) meta.keys[k] = { ...lm, b: base };
    const localChanged = base === undefined || lm.t !== base;
    const cloudChanged = ct !== (base ?? -1);
    if (!cloudChanged) {
      if (localChanged) pending.add(k);
    } else if (!localChanged) {
      takeCloud();
    } else if (local !== null && cloudValue !== null) {
      if (stripForCloud(local) === cloudValue) meta.keys[k] = { t: ct, b: ct };
      else mergeBoth(local, cloudValue);
    } else if (ct > lm.t) {
      // A deletion on one side: the newer of reset vs. progress wins.
      takeCloud();
    } else {
      meta.keys[k] = { ...lm, b: ct };
      pending.add(k);
    }
  }
  writeMeta(meta);
  // Stores write their state back while rehydrating (synchronously for localStorage): not a local change.
  withoutTracking(() => changed.forEach((k) => void rehydratePersisted(k)));
  if (pending.size) schedule(first ? 0 : timing.idle);
}

/** Debounce uploads: wait for a quiet spell, but cap how long a change can sit unsent. */
function schedule(ms: number) {
  const now = Date.now();
  if (!firstPendingAt) firstPendingAt = now;
  const due = Math.min(now + ms, firstPendingAt + timing.maxWait);
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), Math.max(0, due - now));
}

async function flush(force = false): Promise<void> {
  clearTimeout(timer);
  firstPendingAt = 0;
  if (!ref || (!force && pending.size === 0)) return inflight ?? undefined;
  const meta = readMeta();
  const keys: Record<string, unknown> = {};
  const sent: Record<string, number> = {};
  let size = Object.entries(lastCloud).reduce((n, [, e]) => n + (e.v?.length ?? 0), 0);
  for (const k of pending) {
    const local = localStorage.getItem(k);
    const m = meta.keys[k];
    const t = m?.t ?? Date.now();
    const c = lastCloud[k];
    if (inFlight.get(k) === t) continue;
    if (local === null || m?.d) {
      if (!c || c.d) {
        meta.keys[k] = { t: c?.t ?? 0, b: c?.t ?? 0, d: true };
        continue;
      }
      keys[k] = { d: true, t, v: deleteField() };
      size -= c.v?.length ?? 0;
    } else {
      const v = stripForCloud(local);
      if (c && !c.d && c.v === v) {
        // Same as the cloud already has: nothing to write.
        meta.keys[k] = { t: c.t, b: c.t };
        continue;
      }
      size += v.length - (c?.v?.length ?? 0);
      keys[k] = { v, t, d: deleteField() };
    }
    sent[k] = t;
  }
  pending.clear();
  writeMeta(meta);
  if (size > MAX_DOC_CHARS) {
    // Leave the keys marked unsent rather than have Firestore reject the whole document.
    fail(new Error('Progress is too large to sync (Firestore 1 MB document limit). It is still saved on this device.'));
    return;
  }
  const extra: Record<string, unknown> = {};
  if (currentUser && (cloudProfile === null || profileChanged())) Object.assign(extra, profileOf(currentUser));
  if (Object.keys(keys).length === 0 && Object.keys(extra).length === 0 && !(force && activeStale())) {
    if (navigator.onLine && !inflight) set({ phase: 'synced', lastSyncAt: Date.now(), error: null });
    return inflight ?? undefined;
  }
  Object.entries(sent).forEach(([k, t]) => inFlight.set(k, t));
  if (navigator.onLine) set({ phase: 'syncing' });
  stats.writes++;
  const now = Date.now();
  const body: Record<string, unknown> = { ...extra, lastActive: now, updatedAt: serverTimestamp() };
  if (Object.keys(keys).length) body.keys = keys;
  if (cloudProfile) Object.assign(cloudProfile, extra, { lastActive: now });
  // Resolves once the server has it; while offline the write waits in Firestore's queue.
  const p = setDoc(ref, body, { merge: true })
    .then(() => {
      const m = readMeta();
      for (const [k, t] of Object.entries(sent)) {
        // The cloud now has version t (even if this device has moved on since).
        if (m.keys[k] && inFlight.get(k) === t) m.keys[k] = { ...m.keys[k], b: t };
        if (inFlight.get(k) === t) inFlight.delete(k);
      }
      writeMeta(m);
      if (pending.size === 0) set({ phase: 'synced', lastSyncAt: Date.now(), error: null });
    })
    .catch((e) => {
      Object.keys(sent).forEach((k) => inFlight.delete(k));
      fail(e);
    });
  inflight = p;
  return p;
}

export async function syncNow(): Promise<void> {
  if (!ref) return;
  // Re-check every key against the last cloud snapshot, then push.
  reconcile(lastCloud, false);
  await flush();
}

const withTimeout = (p: Promise<unknown> | null | undefined, ms: number) =>
  Promise.race([p ?? Promise.resolve(), new Promise((r) => setTimeout(r, ms))]);

export async function signOut({ keepLocal }: { keepLocal: boolean }): Promise<void> {
  await start();
  await withTimeout(flush(), 4000);
  await fbSignOut(auth);
  detach();
  if (!keepLocal) {
    // Local wipe only: these removals must not become cloud deletions.
    withoutTracking(() => resetProgress());
    writeMeta({ ...readMeta(), keys: {} });
    window.location.reload();
  }
}

export async function deleteCloudData(): Promise<void> {
  if (!ref) return;
  const r = ref;
  unsubDoc?.();
  unsubDoc = null;
  ref = null;
  pending.clear();
  await deleteDoc(r);
  // Forget the link so signing in again uploads this device's progress fresh.
  writeMeta({ keys: {}, signedIn: false });
  await fbSignOut(auth);
  detach();
}

export interface AdminUserRow {
  uid: string;
  email: string | null;
  displayName: string | null;
  /** ms since epoch of the last write from any device. */
  lastActive: number | null;
  /** Number of distinct days with activity (from the streak calendar). */
  activeDays: number;
  summaries: Partial<Record<ModuleId, ProgressSummary>>;
}

function parseState<T>(e: CloudEntry | undefined): T | null {
  if (!e?.v || e.d) return null;
  try {
    return (JSON.parse(e.v) as { state?: T }).state ?? null;
  } catch {
    return null;
  }
}

export interface AdminPage {
  rows: AdminUserRow[];
  /** Pass back to get the next page; null when there are no more. */
  next: unknown;
}

/** One page of learners, most recently active first (each document is one read). */
export async function listUsers(after?: unknown): Promise<AdminPage> {
  await start();
  const base = query(collection(db, 'users'), orderBy('lastActive', 'desc'), limit(timing.page));
  const snap = await getDocs(after ? query(base, startAfter(after as QueryDocumentSnapshot)) : base);
  stats.reads += Math.max(1, snap.size);
  const rows = snap.docs.map((d) => {
    const x = d.data();
    const keys = (x.keys ?? {}) as CloudKeys;
    const sums = parseState<{ summaries?: AdminUserRow['summaries'] }>(keys['lp:app:summaries']);
    const act = parseState<{ days?: string[] }>(keys['lp:app:activity']);
    return {
      uid: d.id,
      email: (x.email as string | null) ?? null,
      displayName: (x.displayName as string | null) ?? null,
      lastActive: typeof x.lastActive === 'number' ? x.lastActive : null,
      activeDays: act?.days?.length ?? 0,
      summaries: sums?.summaries ?? {},
    };
  });
  return { rows, next: snap.size === timing.page ? snap.docs[snap.size - 1] : null };
}

/** Total learners, via a count aggregation (one read per 1,000 documents). */
export async function countUsers(): Promise<number> {
  await start();
  const snap = await getCountFromServer(collection(db, 'users'));
  stats.reads++;
  return snap.data().count;
}
