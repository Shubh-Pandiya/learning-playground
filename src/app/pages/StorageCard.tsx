import { useEffect } from 'react';
import { Check, CircleAlert, X } from 'lucide-react';
import { checkPersistentStorage, requestPersistentStorage, useBackup, useStoragePersistence } from '@/shared/progress';
import { Button, Card, CardHeader, Tag } from '@/shared/ui';
import { deviceOnlyItems, isCloudConfigured, outcomeLabel, storageMode, storageRows, storageSummary, useCloud } from '@/shared/cloud';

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
  const mode = storageMode(useCloud((s) => s.user));
  const { title, description } = storageSummary(mode, isCloudConfigured);

  return (
    <Card id="storage" className="mt-4 scroll-mt-20">
      <CardHeader eyebrow="How progress is tracked" title={title} description={description} />
      {mode === 'synced' && (
        <div className="mt-4 rounded-md border border-line px-3 py-2 text-sm">
          <p className="eyebrow">Stays only in this browser (lost if site data is cleared)</p>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-muted">
            {deviceOnlyItems.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      <ul className="mt-4 divide-y divide-line rounded-md border border-line text-sm">
        {storageRows(mode).map((r) => (
          <li key={r.action} className="flex items-start gap-3 px-3 py-2">
            {r.outcome === 'kept' ? (
              <Check size={15} className="mt-0.5 shrink-0 text-ok" aria-label="Progress kept" />
            ) : r.outcome === 'partial' ? (
              <CircleAlert size={15} className="mt-0.5 shrink-0 text-warn" aria-label="Progress kept, device-only work not synced" />
            ) : (
              <X size={15} className="mt-0.5 shrink-0 text-bad" aria-label="Progress erased" />
            )}
            <div className="min-w-0">
              <div className="text-ink">
                {r.action}:{' '}
                <strong className={r.outcome === 'kept' ? 'text-ok' : r.outcome === 'partial' ? 'text-warn' : 'text-bad'}>
                  {r.label ?? outcomeLabel[r.outcome]}
                </strong>
              </div>
              <div className="text-xs text-muted">{r.note}</div>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        <strong className="text-ink">Back it up with Export</strong> (a small JSON file) and restore it with Import, on this or any
        other browser.{mode === 'synced' && ' It is the only way to keep notes, drafts and code, which never sync.'} Last backup:{' '}
        <span className="font-mono text-ink">{lastExportAt ? new Date(lastExportAt).toLocaleDateString() : 'never'}</span>.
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
