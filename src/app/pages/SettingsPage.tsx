import { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { downloadProgressBackup, importProgress, listStorageKeys, type ModuleId, type ProgressNamespace } from '@/shared/progress';
import { Button, Callout, Card, CardHeader, ResetProgressButton, Tag, type Tone } from '@/shared/ui';
import { allModules } from '../modules';
import { StorageCard } from './StorageCard';
import { CloudCard } from './CloudCard';
import { UpdatesCard } from './UpdatesCard';
import { storageMode, useCloud } from '@/shared/cloud';

type Status = { tone: 'ok' | 'bad'; text: string } | null;

const resetTargets: { ns?: ProgressNamespace; id?: ModuleId; label: string }[] = [
  ...allModules.map((m) => ({ ns: m.namespace, id: m.id, label: `Reset ${m.short}` })),
  { label: 'Reset everything' },
];

const nsTone: Partial<Record<string, Tone>> = { dsa: 'info', sd: 'violet', kafka: 'warn', sql: 'ok', dm: 'accent' };

function bytes(n: number) {
  return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
}

function reloadSoon() {
  setTimeout(() => window.location.reload(), 600);
}

export default function SettingsPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(null);
  const synced = storageMode(useCloud((s) => s.user)) === 'synced';
  const keys = listStorageKeys();

  const onExport = () => {
    setStatus({ tone: 'ok', text: `Exported ${downloadProgressBackup()} keys.` });
  };

  const onImportFile = async (file: File) => {
    try {
      const n = importProgress(JSON.parse(await file.text()));
      setStatus({ tone: 'ok', text: `Imported ${n} keys. Reloading…` });
      reloadSoon();
    } catch (e) {
      setStatus({ tone: 'bad', text: e instanceof Error ? e.message : 'Import failed.' });
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <p className="eyebrow">Settings</p>
      <h1 className="mt-2 text-2xl font-semibold">Your progress</h1>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
        {synced ? (
          <>
            Progress is saved in this browser first, then synced to your account, so clearing site data or switching device
            keeps it once you sign in again. Notes, written answers, drafts, code, SQL lab text and canvases stay only here:
            export a backup to keep those.
          </>
        ) : (
          <>
            Progress is saved automatically in this browser's localStorage for{' '}
            <code className="font-mono text-ink">{window.location.origin}</code>, on this device only. Clearing just the
            cache keeps it; clearing site data or cookies erases it. Export a backup to keep it safe or move it.
          </>
        )}
      </p>

      {status && (
        <Callout tone={status.tone} className="mt-6">
          {status.text}
        </Callout>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader eyebrow="Backup" title="Export progress" description="Download every saved key as a JSON file." />
          <Button className="mt-4" variant="primary" icon={<Download size={14} />} onClick={onExport}>
            Download JSON
          </Button>
        </Card>
        <Card>
          <CardHeader
            eyebrow="Restore"
            title="Import progress"
            description="Replace current progress with a previously exported file."
          />
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onImportFile(f);
              e.target.value = '';
            }}
          />
          <Button className="mt-4" icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>
            Choose file…
          </Button>
        </Card>
      </div>

      <StorageCard />
      <CloudCard />

      <UpdatesCard />

      <Card className="mt-4" tone="bad">
        <CardHeader
          eyebrow="Danger zone"
          title="Reset progress"
          description="Click once, then click again to confirm. Each module's Progress menu (top bar) has the same reset. Export first if you might want it back."
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {resetTargets.map((t) => (
            <ResetProgressButton
              key={t.label}
              namespace={t.ns}
              moduleId={t.id}
              label={t.label}
              onReset={(n) => setStatus({ tone: 'ok', text: `Removed ${n} keys. Reloading…` })}
            />
          ))}
        </div>
      </Card>

      <section className="mt-10">
        <h2 className="eyebrow">Stored keys ({keys.length})</h2>
        <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface">
          {keys.length === 0 && <li className="px-4 py-3 text-sm text-muted">Nothing saved yet.</li>}
          {keys.map((k) => (
            <li key={k} className="flex items-center gap-3 px-4 py-2.5 font-mono text-xs">
              <Tag tone={nsTone[k.split(':')[1]] ?? 'neutral'}>
                {k.split(':')[1]}
              </Tag>
              <span className="flex-1 truncate">{k}</span>
              <span className="tabular-nums text-faint">{bytes((localStorage.getItem(k) ?? '').length)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
