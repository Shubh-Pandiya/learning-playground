import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HardDrive } from 'lucide-react';
import { downloadProgressBackup, listStorageKeys, storageSize, useBackup } from '@/shared/progress';
import { Button, ResetProgressButton } from '@/shared/ui';
import { useCloud } from '@/shared/cloud';
import { cn } from '@/shared/cn';
import { allModules } from './modules';

function kb(n: number) {
  return n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
}

function ago(iso?: string) {
  if (!iso) return 'never';
  const d = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}

/** Header menu shown inside a module: where its progress lives, export, and reset. */
export function ProgressMenu() {
  const { pathname } = useLocation();
  const mod = allModules.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`));
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const lastExportAt = useBackup((s) => s.lastExportAt);
  const cloud = useCloud((s) => s.phase);
  const user = useCloud((s) => s.user);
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

  if (!mod) return null;
  const keys = open ? listStorageKeys(mod.namespace).length : 0;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => {
          setMsg(null);
          setOpen((o) => !o);
        }}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${mod.short} progress · export or reset`}
        className={cn(
          'inline-flex h-8 items-center gap-1.5 rounded px-2 font-mono text-xs transition-colors',
          open ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5 hover:text-ink',
        )}
      >
        <HardDrive size={15} />
        <span className="hidden sm:inline">Progress</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={`${mod.short} progress`}
          className="fixed inset-x-3 top-16 z-50 rounded-lg border border-line bg-surface p-4 text-sm shadow-lift sm:absolute sm:inset-x-auto sm:right-0 sm:top-10 sm:w-[300px]"
        >
          <p className="eyebrow">{mod.short} progress</p>
          <p className="mt-2 leading-relaxed text-muted">
            {user ? (
              <>
                Saved in this browser and <strong className="text-ink">synced to your account</strong> ({keys} keys,{' '}
                {kb(storageSize(mod.namespace))}). Notes, drafts and code stay on this device only.
              </>
            ) : (
              <>
                Saved automatically in <strong className="text-ink">this browser on this device</strong> ({keys} keys,{' '}
                {kb(storageSize(mod.namespace))}). {cloud === 'off' ? 'No account, no server.' : 'Sign in to sync it.'}
              </>
            )}
          </p>
          <p className="mt-2 font-mono text-[11px] text-faint">Last backup: {ago(lastExportAt)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setMsg(`Downloaded a backup of ${downloadProgressBackup()} keys (all modules).`)}>
              Export backup
            </Button>
            <ResetProgressButton namespace={mod.namespace} moduleId={mod.id} label={`Reset ${mod.short}`} />
          </div>
          {msg && <p className="mt-2 text-xs text-ok">{msg}</p>}
          <Link to="/settings#storage" className="mt-3 inline-block text-xs text-muted underline hover:text-ink">
            How progress is stored →
          </Link>
        </div>
      )}
    </div>
  );
}
