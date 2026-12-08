import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cloud, LogIn, RefreshCw } from 'lucide-react';
import { deleteCloudData, signIn, signOut, syncNow, useCloud } from '@/shared/cloud';
import { Button, Card, CardHeader, Tag } from '@/shared/ui';
import { phaseLabel, timeAgo } from '../CloudMenu';

const syncedItems = [
  'Completed problems, lessons and patterns',
  'Scores, predictions and drill results',
  'Spaced-review schedule and streak days',
  'The per-module summary shown on the home page',
];
const deviceOnlyItems = [
  'Your written notes, explanations and plans',
  'Code drafts and SQL lab text',
  'Saved design canvases and ADR drafts',
  'Theme, language and other preferences',
];

/** Settings: optional Google sign-in to sync progress. Rendered only when Firebase is configured. */
export function CloudCard() {
  const { phase, user, isAdmin, lastSyncAt, error } = useCloud();
  const [confirm, setConfirm] = useState<null | 'wipe' | 'delete'>(null);
  useEffect(() => {
    if (window.location.hash === '#cloud') document.getElementById('cloud')?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  useEffect(() => {
    if (!confirm) return;
    const t = setTimeout(() => setConfirm(null), 4000);
    return () => clearTimeout(t);
  }, [confirm]);

  if (phase === 'off') return null;

  return (
    <Card id="cloud" className="mt-4 scroll-mt-20">
      <CardHeader
        eyebrow="Cloud sync · optional"
        title={user ? `Signed in as ${user.email ?? user.name}` : 'Keep your progress in the cloud'}
        description={
          user
            ? 'Progress is still saved in this browser first, then copied to your account, so it works offline and syncs when you reconnect. If two devices change the same module, the newest change wins.'
            : 'Sign in with Google to back up your progress and continue on another device. It’s optional: without signing in, everything keeps working and stays on this device.'
        }
      />

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {user ? (
          <>
            <Tag tone={phase === 'synced' ? 'ok' : phase === 'error' ? 'bad' : 'neutral'}>{phaseLabel[phase]}</Tag>
            <span className="font-mono text-[11px] text-faint">last synced {timeAgo(lastSyncAt)}</span>
          </>
        ) : (
          <Button variant="primary" icon={<LogIn size={14} />} disabled={phase === 'loading'} aria-busy={phase === 'loading'} onClick={() => void signIn()}>
            {phase === 'loading' ? 'Connecting to Google...' : 'Sign in with Google'}
          </Button>
        )}
      </div>
      {error && phase === 'error' && <p role="alert" className="mt-2 break-words text-xs text-bad">{error}</p>}

      <div className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <p className="eyebrow !text-ok">Synced to your account</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
            {syncedItems.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="eyebrow">Stays on this device</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-muted">
            {deviceOnlyItems.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-faint">
        Your copy is visible to you and to the site owner (for an aggregate progress view). Resetting progress while signed in
        also clears it from your cloud copy.
      </p>

      {user && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
          <Button size="sm" icon={<RefreshCw size={13} />} onClick={() => void syncNow()}>
            Sync now
          </Button>
          <Button size="sm" onClick={() => void signOut({ keepLocal: true })}>
            Sign out (keep progress here)
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => (confirm === 'wipe' ? void signOut({ keepLocal: false }) : setConfirm('wipe'))}
          >
            {confirm === 'wipe' ? 'Click again to confirm' : 'Sign out and remove from this device'}
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => (confirm === 'delete' ? void deleteCloudData() : setConfirm('delete'))}
          >
            {confirm === 'delete' ? 'Click again to delete' : 'Delete my cloud copy'}
          </Button>
          {isAdmin && (
            <Link to="/admin" className="ml-auto inline-flex items-center gap-1.5 self-center text-xs text-muted underline hover:text-ink">
              <Cloud size={13} /> Admin view
            </Link>
          )}
        </div>
      )}
    </Card>
  );
}
