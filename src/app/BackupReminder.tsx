import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HardDrive, X } from 'lucide-react';
import { downloadProgressBackup, shouldRemindBackup, useBackup } from '@/shared/progress';
import { Button } from '@/shared/ui';
import { storageMode, useCloud } from '@/shared/cloud';

/** Occasional, dismissible "back up your progress" nudge (every ~14 days without an export). */
export function BackupReminder() {
  const { pathname } = useLocation();
  const snoozeUntil = useBackup((s) => s.snoozeUntil);
  const lastExportAt = useBackup((s) => s.lastExportAt);
  const synced = storageMode(useCloud((s) => s.user)) === 'synced';
  const [show, setShow] = useState(false);

  useEffect(() => {
    // Wait a little so it never competes with first paint or an in-progress action.
    const t = setTimeout(() => setShow(shouldRemindBackup()), 4000);
    return () => clearTimeout(t);
  }, [pathname]);
  // Hide immediately after "Later", ✕ or an export.
  useEffect(() => setShow((s) => s && shouldRemindBackup()), [snoozeUntil, lastExportAt]);

  if (!show || pathname === '/settings') return null;
  return (
    <div
      role="status"
      className="fixed bottom-5 left-5 z-40 w-[320px] max-w-[calc(100vw-2.5rem)] rounded-lg border border-line bg-surface p-4 text-sm shadow-lift"
    >
      <button
        type="button"
        aria-label="Dismiss backup reminder"
        onClick={() => useBackup.getState().snooze()}
        className="absolute right-2 top-2 rounded p-1 text-faint hover:bg-ink/5 hover:text-ink"
      >
        <X size={14} />
      </button>
      <p className="flex items-center gap-2 font-mono text-[13px] font-semibold">
        <HardDrive size={14} className="text-accent" /> {synced ? 'Back up your notes and drafts' : 'Back up your progress'}
      </p>
      <p className="mt-1.5 pr-3 leading-relaxed text-muted">
        {synced
          ? 'Progress syncs to your account, but notes, written answers, drafts and code live only in this browser. Clearing site data or switching device would lose them.'
          : 'It lives only in this browser. Clearing site data or switching device would lose it.'}{' '}
        {lastExportAt ? 'Your last backup was a while ago.' : "You haven't exported a backup yet."}
      </p>
      <div className="mt-3 flex items-center gap-2">
        <Button size="sm" variant="primary" onClick={() => downloadProgressBackup()}>
          Export now
        </Button>
        <Button size="sm" variant="ghost" onClick={() => useBackup.getState().snooze()}>
          Later
        </Button>
        <Link to="/settings#storage" className="ml-auto text-xs text-muted underline hover:text-ink">
          Why?
        </Link>
      </div>
    </div>
  );
}
