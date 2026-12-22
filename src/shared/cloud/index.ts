import { create } from 'zustand';
import { isAdminEmail, isCloudConfigured } from './firebase-config';
import { installTracker } from './tracker';
import { createSignInFlow } from './sign-in-flow';

export { isCloudConfigured, isAdminEmail } from './firebase-config';
export { SYNC_KEYS, DEVICE_ONLY_FIELDS, isSyncKey } from './policy';
export * from './storage-copy';

/**
 * off: no Firebase config (local-only build). signed-out: guest. loading: SDK/session starting.
 * syncing: changes waiting to upload. synced: cloud matches this device. offline: will sync later.
 */
export type CloudPhase = 'off' | 'signed-out' | 'loading' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudUser {
  uid: string;
  email: string | null;
  name: string | null;
  photo: string | null;
}

export interface CloudState {
  phase: CloudPhase;
  user: CloudUser | null;
  isAdmin: boolean;
  lastSyncAt: number | null;
  error: string | null;
}

/** Live cloud-sync status (not persisted). */
export const useCloud = create<CloudState>(() => ({
  phase: isCloudConfigured ? 'signed-out' : 'off',
  user: null,
  isAdmin: false,
  lastSyncAt: null,
  error: null,
}));

export const cloudUserIsAdmin = (u: CloudUser | null) => !!u && isAdminEmail(u.email);

// Configured builds prepare auth on startup so the first tap can open Google without a download.
const sdk = () => import('./firebase-sync');
const signInFlow = createSignInFlow(sdk, (state) => {
  if (state.phase === 'signed-out' && useCloud.getState().user) return;
  useCloud.setState(state);
});

/** Call once at startup, before stores write. Restores a signed-in session if there was one. */
export function startCloud(): void {
  if (!isCloudConfigured) return;
  installTracker();
  void signInFlow.prepare();
  if (import.meta.env.VITE_LP_FIREBASE_EMULATOR === '1') {
    // Emulator test hook: load the SDK without opening a sign-in popup.
    (window as unknown as { __lpCloudStart: unknown }).__lpCloudStart = () => sdk().then((s) => s.start());
  }
}

export async function signIn(): Promise<void> {
  await signInFlow.signIn();
}

/** `keepLocal: false` also removes progress from this device (the cloud copy stays). */
export async function signOut(opts: { keepLocal: boolean } = { keepLocal: true }): Promise<void> {
  const s = await sdk();
  await s.signOut(opts);
}

export async function syncNow(): Promise<void> {
  const s = await sdk();
  await s.syncNow();
}

/** Delete this account's cloud copy and sign out. Progress on this device is kept. */
export async function deleteCloudData(): Promise<void> {
  const s = await sdk();
  await s.deleteCloudData();
}

export type { AdminUserRow, AdminPage } from './firebase-sync';
/** One page of learners' progress, newest activity first (admins only; enforced by Firestore rules). */
export async function listUsers(after?: unknown) {
  const s = await sdk();
  return s.listUsers(after);
}

/** Number of learners with a cloud copy (admins only). */
export async function countUsers() {
  const s = await sdk();
  return s.countUsers();
}
