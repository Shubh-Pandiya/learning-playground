import { useEffect, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { checkPersistentStorage, requestPersistentStorage, useBackup, useStoragePersistence } from '@/shared/progress';
import { Button, Card, CardHeader, Tag } from '@/shared/ui';
import { isCloudConfigured } from '@/shared/cloud';

const rows: { action: ReactNode; kept: boolean; note: string }[] = [
  { action: 'Clear "Cached images and files"', kept: true, note: 'The browser cache is separate from saved site data.' },
  { action: 'App updates, new deploys, git pull', kept: true, note: 'Updates replace code, never your saved data.' },
  { action: 'Close the tab, restart the browser or computer', kept: true, note: 'Saved instantly after every change.' },
  { action: 'Clear "Cookies and other site data" (or all browsing data)', kept: false, note: 'This deletes localStorage for the site.' },
  { action: 'Private / incognito window', kept: false, note: 'Everything is discarded when the window closes.' },
  { action: 'Uninstall the installed app (PWA)', kept: false, note: 'The browser may delete its data with it, especially Safari.' },
  { action: 'Another browser, device, or site address', kept: false, note: 'Each has its own separate copy. Export → Import to move it.' },
];

const statusText = {
  unknown: ['Checking…', 'neutral'],
  unsupported: ['Not supported by this browser', 'neutral'],
  persistent: ['Persistent: the browser won’t auto-clear it', 'ok'],
  'best-effort': ['Best effort: may be cleared if the disk runs low', 'warn'],
} as const;

export function StorageCard() {
  const status = useStoragePersistence((s) => s.status);
  const lastExportAt = useBackup((s) => s.lastExportAt);
  useEffect(() => {
    void checkPersistentStorage();
    if (window.location.hash === '#storage') document.getElementById('storage')?.scrollIntoView({ behavior: 'smooth' });
  }, []);
  const [label, tone] = statusText[status];

  return (
    <Card id="storage" className="mt-4 scroll-mt-20">
      <CardHeader
        eyebrow="How progress is tracked"
        title="Saved only in this browser, on this device"
        description={
          isCloudConfigured
            ? "Every answer, review date and streak is written to this browser's localStorage the moment it changes, under keys starting with lp:. Nothing leaves your machine unless you sign in to cloud sync below."
            : "Every answer, review date and streak is written to this browser's localStorage the moment it changes, under keys starting with lp:. There is no account and no server, so nothing leaves your machine."
        }
      />
      <ul className="mt-4 divide-y divide-line rounded-md border border-line text-sm">
        {rows.map((r, i) => (
          <li key={i} className="flex items-start gap-3 px-3 py-2">
            {r.kept ? (
              <Check size={15} className="mt-0.5 shrink-0 text-ok" aria-label="Progress kept" />
            ) : (
              <X size={15} className="mt-0.5 shrink-0 text-bad" aria-label="Progress erased" />
            )}
            <div className="min-w-0">
              <div className="text-ink">
                {r.action}: <strong className={r.kept ? 'text-ok' : 'text-bad'}>{r.kept ? 'kept' : 'erased'}</strong>
              </div>
              <div className="text-xs text-muted">{r.note}</div>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        <strong className="text-ink">Back it up with Export</strong> (a small JSON file) and restore it with Import, on this or any
        other browser. Last backup: <span className="font-mono text-ink">{lastExportAt ? new Date(lastExportAt).toLocaleDateString() : 'never'}</span>.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-faint">Browser storage:</span>
        <Tag tone={tone}>{label}</Tag>
        {status === 'best-effort' && (
          <Button size="xs" variant="ghost" onClick={() => void requestPersistentStorage()}>
            Ask the browser to keep it
          </Button>
        )}
      </div>
    </Card>
  );
}
