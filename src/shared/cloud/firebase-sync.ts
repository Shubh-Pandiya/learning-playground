/**
 * Firebase side of cloud sync. Lazy-loaded: never part of the main bundle.
 *
 * Model: Firestore doc `users/{uid}` = { email, displayName, photoURL, lastActive, updatedAt,
 * keys: { "<lp:key>": { v: "<stripped JSON>", t: <ms> } | { d: true, t: <ms> } } }.
 * localStorage stays the source of truth; each key is reconciled newest-wins by `t`.
 * The first sync of a device into an account merges instead, so nothing is lost.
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
  signInWithRedirect,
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
  getDoc,
  getDocs,
  initializeFirestore,
  memoryLocalCache,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  type DocumentReference,
  type Firestore,
} from 'firebase/firestore';
import { rehydratePersisted, resetProgress, type ProgressSummary, type ModuleId } from '@/shared/progress';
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

const UPLOAD_DEBOUNCE_MS = 1500;

let app: FirebaseApp | null = null;
let auth: Auth;
let db: Firestore;
let started = false;
let ref: DocumentReference | null = null;
let unsubDoc: (() => void) | null = null;
let firstSync = false;
let lastCloud: CloudKeys = {};
const pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
let inflight: Promise<void> | null = null;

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
    (window as unknown as { __lpCloudTest: unknown }).__lpCloudTest = {
      // Emulator only: sign in as any Google account without a popup.
      signInAs: (email: string) =>
        signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true }))),
      // Raw access that bypasses the UI, to prove firestore.rules enforce access.
      listUsers: () => getDocs(collection(db, 'users')).then((s) => s.size),
      read: (uid: string) => getDoc(doc(db, 'users', uid)).then((s) => s.exists()),
      write: (uid: string, data: Record<string, unknown>) => setDoc(doc(db, 'users', uid), data, { merge: true }),
      uid: () => auth.currentUser?.uid ?? null,
    };
  }
  onLocalChange((key, deleted) => {
    if (!ref) return;
    pending.add(key);
    schedule(deleted ? 0 : UPLOAD_DEBOUNCE_MS);
  });
  window.addEventListener('online', () => void flush());
  window.addEventListener('offline', () => ref && set({ phase: 'offline' }));
  // Resets reload the page right away: push what we can. Anything lost is re-sent on next start.
  window.addEventListener('pagehide', () => void flush());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flush());
}

export function start(): void {
  if (started) return;
  started = true;
  init();
  onAuthStateChanged(auth, (u) => (u ? attach(u) : detach()));
  getRedirectResult(auth).catch(fail);
}

export async function signIn(): Promise<void> {
  start();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      if (!auth.currentUser) set({ phase: 'signed-out' });
      return;
    }
    fail(e);
  }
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
        `Cancel: replace it with ${u.email ?? 'this account'}'s cloud progress.`,
    );
    if (!merge) withoutTracking(() => SYNC_KEYS.forEach((k) => localStorage.removeItem(k)));
  }
  firstSync = meta.uid !== u.uid;
  if (firstSync) writeMeta({ ...meta, keys: {}, signedIn: true });
  else writeMeta({ ...meta, signedIn: true });

  const user = toUser(u);
  set({ user, isAdmin: cloudUserIsAdmin(user), phase: 'loading', error: null });
  ref = doc(db, 'users', u.uid);
  void setDoc(
    ref,
    { email: u.email, displayName: u.displayName, photoURL: u.photoURL, lastActive: Date.now(), updatedAt: serverTimestamp() },
    { merge: true },
  ).catch(fail);

  unsubDoc = onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      lastCloud = ((snap.data()?.keys as CloudKeys | undefined) ?? {}) as CloudKeys;
      if (!snap.metadata.hasPendingWrites) {
        reconcile(lastCloud, firstSync);
        if (firstSync) {
          firstSync = false;
          writeMeta({ ...readMeta(), uid: u.uid, email: u.email ?? undefined, signedIn: true });
        }
      }
      const busy = snap.metadata.hasPendingWrites || pending.size > 0;
      if (!navigator.onLine) set({ phase: 'offline' });
      else if (busy) set({ phase: 'syncing' });
      else if (!snap.metadata.fromCache) set({ phase: 'synced', lastSyncAt: Date.now(), error: null });
    },
    fail,
  );
}

function detach() {
  unsubDoc?.();
  unsubDoc = null;
  ref = null;
  pending.clear();
  writeMeta({ ...readMeta(), signedIn: false });
  set({ user: null, isAdmin: false, phase: 'signed-out' });
}

/** Bring this device and the cloud copy together, key by key. */
function reconcile(cloud: CloudKeys, first: boolean) {
  const meta = readMeta();
  const changed: string[] = [];
  const now = Date.now();
  for (const k of SYNC_KEYS) {
    const local = localStorage.getItem(k);
    const lm = meta.keys[k];
    const c = cloud[k];
    const cloudValue = c && !c.d && typeof c.v === 'string' ? c.v : null;
    const write = (v: string | null) => {
      withoutTracking(() => (v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v)));
      changed.push(k);
    };

    if (first || !lm) {
      // Nothing known about this key yet: keep everything from both sides.
      if (local !== null && cloudValue !== null) {
        const merged = unionMergeRaw(local, graftDeviceOnly(cloudValue, local));
        if (merged !== local) write(merged);
        meta.keys[k] = { t: Math.max(now, (c?.t ?? 0) + 1) };
        if (stripForCloud(merged) !== cloudValue) pending.add(k);
      } else if (local !== null) {
        meta.keys[k] = { t: Math.max(now, (c?.t ?? 0) + 1) };
        pending.add(k);
      } else if (cloudValue !== null) {
        write(cloudValue);
        meta.keys[k] = { t: c!.t };
      }
      continue;
    }

    const lt = lm.t;
    const ct = c?.t ?? 0;
    if (ct > lt) {
      if (cloudValue !== null) {
        const next = graftDeviceOnly(cloudValue, local);
        if (next !== local) write(next);
        meta.keys[k] = { t: ct };
      } else {
        if (local !== null) write(null);
        meta.keys[k] = { t: ct, d: true };
      }
    } else if (lt > ct) {
      pending.add(k);
    }
  }
  writeMeta(meta);
  // Stores write their state back while rehydrating (synchronously for localStorage): not a local change.
  withoutTracking(() => changed.forEach((k) => void rehydratePersisted(k)));
  if (pending.size) schedule(0);
}

function schedule(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), ms);
}

async function flush(): Promise<void> {
  clearTimeout(timer);
  if (!ref || pending.size === 0) return inflight ?? undefined;
  const meta = readMeta();
  const keys: Record<string, unknown> = {};
  for (const k of pending) {
    const local = localStorage.getItem(k);
    const t = meta.keys[k]?.t ?? Date.now();
    keys[k] =
      local === null || meta.keys[k]?.d
        ? { d: true, t, v: deleteField() }
        : { v: stripForCloud(local), t, d: deleteField() };
  }
  pending.clear();
  if (navigator.onLine) set({ phase: 'syncing' });
  // Resolves once the server has it; while offline the write waits in Firestore's queue.
  const p = setDoc(ref, { keys, lastActive: Date.now(), updatedAt: serverTimestamp() }, { merge: true })
    .then(() => set({ phase: 'synced', lastSyncAt: Date.now(), error: null }))
    .catch(fail);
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
  start();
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

export async function listUsers(): Promise<AdminUserRow[]> {
  start();
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => {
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
}
