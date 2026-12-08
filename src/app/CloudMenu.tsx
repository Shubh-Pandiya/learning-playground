import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Cloud, CloudOff, LogIn, RefreshCw } from 'lucide-react';
import { signIn, signOut, syncNow, useCloud, type CloudPhase } from '@/shared/cloud';
import { Button } from '@/shared/ui';
import { cn } from '@/shared/cn';

export const phaseLabel: Record<CloudPhase, string> = {
  off: 'Cloud sync not set up',
  'signed-out': 'Not signed in: saved on this device only',
  loading: 'Connecting…',
  syncing: 'Syncing…',
  synced: 'Synced',
  offline: 'Offline: will sync when you’re back online',
  error: 'Sync problem',
};

export const phaseDot: Record<CloudPhase, string> = {
  off: 'bg-faint',
  'signed-out': 'bg-faint',
  loading: 'bg-warn animate-pulse',
  syncing: 'bg-warn animate-pulse',
  synced: 'bg-ok',
  offline: 'bg-faint',
  error: 'bg-bad',
};

export function timeAgo(ms: number | null): string {
  if (!ms) return 'not yet';
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86_400)} days ago`;
}

/** Header: sign in to sync progress, or the signed-in account with its sync status. Hidden without config. */
export function CloudMenu() {
  const { phase, user, isAdmin, lastSyncAt, error } = useCloud();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (phase === 'off') return null;

  if (!user) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => void signIn()}
          disabled={phase === 'loading'}
          aria-label={phase === 'loading' ? 'Connecting to Google sign-in' : 'Sign in with Google'}
          aria-busy={phase === 'loading'}
          title="Sign in with Google to sync progress across devices (optional)"
          className="inline-flex h-8 items-center gap-1.5 rounded px-2 font-mono text-xs text-muted transition-colors hover:bg-ink/5 hover:text-ink disabled:opacity-50"
        >
          {phase === 'loading' ? <RefreshCw size={15} className="animate-spin" /> : <LogIn size={15} />}
          <span className="hidden sm:inline">Sign in</span>
        </button>
        {error && phase === 'error' && (
          <p role="alert" className="fixed inset-x-3 top-16 z-50 rounded-lg border border-line bg-surface p-3 text-xs text-bad shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[300px]">
            {error}
          </p>
        )}
      </div>
    );
  }

  const initial = (user.name ?? user.email ?? '?').trim().charAt(0).toUpperCase();

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Account and sync: ${phaseLabel[phase]}`}
        title={`${user.email ?? 'Signed in'} · ${phaseLabel[phase]}`}
        className={cn(
          'relative inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs transition-colors',
          open ? 'bg-ink text-paper' : 'bg-ink/10 text-ink hover:bg-ink/15',
        )}
      >
        {user.photo ? (
          <img src={user.photo} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full" />
        ) : (
          initial
        )}
        <span className={cn('absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-paper', phaseDot[phase])} />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Account and sync"
          className="fixed inset-x-3 top-16 z-50 rounded-lg border border-line bg-surface p-4 text-sm shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[300px]"
        >
          <p className="eyebrow">Cloud sync</p>
          <p className="mt-2 truncate font-medium">{user.name ?? user.email}</p>
          {user.name && <p className="truncate font-mono text-[11px] text-faint">{user.email}</p>}
          <p className="mt-3 flex items-center gap-2 text-muted">
            {phase === 'offline' || phase === 'error' ? <CloudOff size={14} /> : <Cloud size={14} />}
            {phaseLabel[phase]}
          </p>
          {error && phase === 'error' && <p className="mt-1 break-words text-xs text-bad">{error}</p>}
          <p className="mt-1 font-mono text-[11px] text-faint">Last synced: {timeAgo(lastSyncAt)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" icon={<RefreshCw size={13} />} onClick={() => void syncNow()}>
              Sync now
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void signOut({ keepLocal: true })}>
              Sign out
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <Link to="/settings#cloud" className="text-muted underline hover:text-ink">
              What gets synced →
            </Link>
            {isAdmin && (
              <Link to="/admin" className="text-muted underline hover:text-ink">
                Admin: all learners →
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
