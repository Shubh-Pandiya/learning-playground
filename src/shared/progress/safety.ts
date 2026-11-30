import { create } from 'zustand';
import { createPersistedStore, exportProgress, listStorageKeys, resetProgress, type ProgressNamespace } from './persist';
import { useProgressSummaries, type ModuleId } from './summary';

const DAY = 86_400_000;
/** Remind to export when the last backup is older than this. */
export const BACKUP_REMIND_DAYS = 14;
/** Grace period before the very first reminder, so new users aren't nagged. */
const FIRST_REMINDER_DAYS = 3;

interface BackupState {
  lastExportAt?: string;
  /** Don't show the reminder before this time (ISO). */
  snoozeUntil?: string;
  markExported: () => void;
  snooze: (days?: number) => void;
}

/** Persisted at `lp:app:backup`. */
export const useBackup = createPersistedStore<BackupState>('app', 'backup', (set) => ({
  markExported: () => {
    const now = Date.now();
    set({ lastExportAt: new Date(now).toISOString(), snoozeUntil: new Date(now + BACKUP_REMIND_DAYS * DAY).toISOString() });
  },
  snooze: (days = BACKUP_REMIND_DAYS) => set({ snoozeUntil: new Date(Date.now() + days * DAY).toISOString() }),
}));

/** True when there is saved learning progress (ignores app-only keys like theme). */
export function hasLearningProgress(): boolean {
  return listStorageKeys().some((k) => !k.startsWith('lp:app:'));
}

/** Whether the export reminder should show now. Starts the grace period on first call with progress. */
export function shouldRemindBackup(state = useBackup.getState(), now = Date.now()): boolean {
  if (!hasLearningProgress()) return false;
  if (!state.snoozeUntil) {
    state.snooze(FIRST_REMINDER_DAYS);
    return false;
  }
  if (now < Date.parse(state.snoozeUntil)) return false;
  return !state.lastExportAt || now - Date.parse(state.lastExportAt) > BACKUP_REMIND_DAYS * DAY;
}

/** Download every `lp:*` key as a JSON backup file and remember when it happened. */
export function downloadProgressBackup(): number {
  const payload = exportProgress();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `learning-playground-progress-${payload.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  useBackup.getState().markExported();
  void requestPersistentStorage();
  return Object.keys(payload.data).length;
}

/**
 * Remove one module's saved progress (and its home-card summary). Reload afterwards
 * so the module's stores re-initialise. Returns the number of keys removed.
 */
export function resetModuleProgress(namespace: ProgressNamespace, moduleId?: ModuleId): number {
  const n = resetProgress(namespace);
  if (moduleId) {
    useProgressSummaries.setState((s) => {
      const summaries = { ...s.summaries };
      delete summaries[moduleId];
      return { summaries };
    });
  }
  return n;
}

export type PersistStatus = 'unknown' | 'unsupported' | 'persistent' | 'best-effort';

/** Live (not persisted) view of the browser's storage-persistence grant. */
export const useStoragePersistence = create<{ status: PersistStatus }>(() => ({ status: 'unknown' }));

/**
 * Ask the browser not to evict this site's storage under pressure.
 * Chrome/Edge decide silently (more likely once installed or used often), Firefox may prompt, Safari mostly grants
 * for installed web apps. Safe to call repeatedly.
 */
export async function requestPersistentStorage(): Promise<PersistStatus> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  let status: PersistStatus = 'unsupported';
  try {
    if (s?.persisted && s.persist) status = (await s.persisted()) || (await s.persist()) ? 'persistent' : 'best-effort';
  } catch {
    status = 'best-effort';
  }
  useStoragePersistence.setState({ status });
  return status;
}

/** Read the current grant without asking. */
export async function checkPersistentStorage(): Promise<PersistStatus> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  let status: PersistStatus = 'unsupported';
  try {
    if (s?.persisted) status = (await s.persisted()) ? 'persistent' : 'best-effort';
  } catch {
    status = 'best-effort';
  }
  useStoragePersistence.setState({ status });
  return status;
}

/** Bytes used by `lp:*` keys (optionally one namespace), as UTF-16 chars ≈ bytes for ASCII JSON. */
export function storageSize(namespace?: ProgressNamespace): number {
  return listStorageKeys(namespace).reduce((n, k) => n + k.length + (localStorage.getItem(k)?.length ?? 0), 0);
}
