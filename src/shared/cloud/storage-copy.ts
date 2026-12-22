/** User-facing wording for where progress lives, kept in step with the sync policy. Pure: no React or Firebase. */
import { DEVICE_ONLY_FIELDS } from './policy.ts';

/** local: signed out or no cloud build (this browser only). synced: signed in, progress also in the account. */
export type StorageMode = 'local' | 'synced';

export const storageMode = (user: unknown): StorageMode => (user ? 'synced' : 'local');

/** One label per stripped field in DEVICE_ONLY_FIELDS (a test keeps the two in step). */
export const DEVICE_ONLY_LABELS: Readonly<Record<string, string>> = {
  note: 'Written notes and self-explanations',
  notes: 'Written notes and self-explanations',
  backendNote: 'Written notes and self-explanations',
  plan: 'Written answers, plans and ADR drafts',
  adrDrafts: 'Written answers, plans and ADR drafts',
  draft: 'Code and answer drafts',
  drafts: 'Code and answer drafts',
  code: 'Code and answer drafts',
  source: 'Code and answer drafts',
  labSql: 'SQL lab text',
  canvases: 'Saved design canvases and sketches',
};

/** What never leaves the device, even when signed in. */
export const deviceOnlyItems: readonly string[] = [
  ...new Set([...DEVICE_ONLY_FIELDS].map((f) => DEVICE_ONLY_LABELS[f] ?? f)),
  'Theme and other preferences',
];

export const syncedItems: readonly string[] = [
  'Completed lessons, problems and patterns in every course',
  'Scores, predictions and drill results',
  'Spaced-review schedule and streak days',
  'Your study plan course selection and home page summaries',
];

export type RowOutcome = 'kept' | 'partial' | 'erased';

export interface StorageRow {
  action: string;
  outcome: RowOutcome;
  /** Overrides the outcome's default label. */
  label?: string;
  note: string;
}

const deviceOnlyShort = 'notes, written answers, drafts, code, SQL lab text and canvases';

/** Signed-in warning that device-only work is not synced and would be lost. */
export const deviceOnlyWarning = `Your ${deviceOnlyShort} stay only in this browser and are not synced: clearing site data or switching devices loses them, so export a backup to keep them.`;

export function storageRows(mode: StorageMode): StorageRow[] {
  const always: StorageRow[] = [
    { action: 'Clear "Cached images and files"', outcome: 'kept', note: 'The browser cache is separate from saved site data.' },
    { action: 'App updates, new deploys, git pull', outcome: 'kept', note: 'Updates replace code, never your saved data.' },
    { action: 'Close the tab, restart the browser or computer', outcome: 'kept', note: 'Saved instantly after every change.' },
  ];
  if (mode === 'local') {
    return [
      ...always,
      { action: 'Clear "Cookies and other site data" (or all browsing data)', outcome: 'erased', note: 'This deletes localStorage for the site.' },
      { action: 'Private / incognito window', outcome: 'erased', note: 'Everything is discarded when the window closes.' },
      { action: 'Uninstall the installed app (PWA)', outcome: 'erased', note: 'The browser may delete its data with it, especially Safari.' },
      { action: 'Another browser, device, or site address', outcome: 'erased', note: 'Each has its own separate copy. Export → Import to move it.' },
    ];
  }
  return [
    ...always,
    {
      action: 'Clear "Cookies and other site data" (or all browsing data)',
      outcome: 'partial',
      note: `Progress comes back when you sign in again. Your ${deviceOnlyShort} are erased, as are changes made in the last couple of minutes that hadn't uploaded yet.`,
    },
    {
      action: 'Private / incognito window',
      outcome: 'partial',
      note: `Sign in there to pick up your progress. Anything you write there (${deviceOnlyShort}) is discarded when the window closes.`,
    },
    {
      action: 'Uninstall the installed app (PWA)',
      outcome: 'partial',
      note: `Progress is in your account; your ${deviceOnlyShort} on this device may be deleted with the app.`,
    },
    {
      action: 'Another browser, device, or site address',
      outcome: 'partial',
      label: 'progress follows you, notes and drafts stay here',
      note: `Sign in with the same Google account to continue your progress. Your ${deviceOnlyShort} stay here; Export → Import to move them.`,
    },
  ];
}

export const outcomeLabel: Record<RowOutcome, string> = {
  kept: 'kept',
  partial: 'progress kept, notes and drafts erased',
  erased: 'erased',
};

export function storageSummary(mode: StorageMode, cloudConfigured: boolean): { title: string; description: string } {
  if (mode === 'synced') {
    return {
      title: 'Synced to your account',
      description:
        "Every completion, score, review date and streak, in every course, is saved to this browser's localStorage the moment it changes and then synced to your Google account, usually within two minutes (right away when you switch tabs). Clearing browser data or switching devices won't lose it: sign in again and it comes back. Notes, written answers, drafts, code, SQL lab text and canvases never leave this device.",
    };
  }
  return {
    title: 'Saved only in this browser, on this device',
    description: cloudConfigured
      ? "Every answer, review date and streak is written to this browser's localStorage the moment it changes, under keys starting with lp:. Nothing leaves your machine unless you sign in to cloud sync below."
      : "Every answer, review date and streak is written to this browser's localStorage the moment it changes, under keys starting with lp:. There is no account and no server, so nothing leaves your machine.",
  };
}

/** One-line notice for the home page, settings intro and backup reminder. */
export function storageNotice(mode: StorageMode): string {
  return mode === 'synced'
    ? `Your progress is synced to your account, so clearing browser data or switching devices keeps it. ${deviceOnlyWarning}`
    : 'Your progress is saved only in this browser on this device. Clearing the cache keeps it; clearing cookies and site data, using incognito, or uninstalling the app erases it.';
}
