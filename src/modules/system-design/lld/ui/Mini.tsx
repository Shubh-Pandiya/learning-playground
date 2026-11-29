import { useMemo, useState } from 'react';
import { CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import type { MiniDiagram, SortExercise } from '../types';
import { UmlCanvas, type UmlTone } from './Uml';

/** Static class diagram for concept pages. */
export function MiniUml({ d, height = 240, title, tone }: { d: MiniDiagram; height?: number; title?: string; tone?: 'ok' | 'bad' }) {
  const toneMap = useMemo(() => Object.fromEntries(d.classes.filter((c) => c.tone).map((c) => [c.id, c.tone as UmlTone])), [d]);
  const links = useMemo(() => d.rels.map((r) => ({ ...r })), [d]);
  return (
    <figure className={cn('overflow-hidden rounded-xl border bg-surface', tone === 'bad' ? 'border-bad/40' : tone === 'ok' ? 'border-ok/40' : 'border-line')}>
      {title && (
        <div className={cn('flex items-center gap-1.5 border-b px-3 py-1.5 font-mono text-[11px] font-semibold', tone === 'bad' ? 'border-bad/30 bg-bad/[0.06] text-bad' : tone === 'ok' ? 'border-ok/30 bg-ok/[0.06] text-ok' : 'border-line text-muted')}>
          {tone === 'bad' ? <XCircle size={13} /> : tone === 'ok' ? <CheckCircle2 size={13} /> : null}
          {title}
        </div>
      )}
      <div style={{ height }}>
        <UmlCanvas boxes={d.classes} links={links} nodeTone={toneMap} compact />
      </div>
      {d.caption && (
        <figcaption className="border-t border-line px-3 py-1.5 text-[11.5px] leading-snug text-muted">
          <Rich text={d.caption} />
        </figcaption>
      )}
    </figure>
  );
}

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

/** Drag (or click-then-click) each card into the right bucket; every placement explains itself. */
export function SortBoard({ ex, onDone }: { ex: SortExercise; onDone?: (mistakes: number) => void }) {
  const order = useMemo(() => [...ex.items].sort((a, b) => hash(ex.id + a.id) - hash(ex.id + b.id)), [ex]);
  const [placed, setPlaced] = useState<Record<string, string>>({});
  const [pick, setPick] = useState<string | null>(null);
  const [fb, setFb] = useState<{ id: string; ok: boolean; bucket: string } | null>(null);
  const [miss, setMiss] = useState(0);
  const [over, setOver] = useState<string | null>(null);
  const pool = order.filter((i) => !placed[i.id]);
  const done = pool.length === 0;

  const drop = (itemId: string, bucket: string) => {
    const it = ex.items.find((i) => i.id === itemId);
    if (!it || placed[itemId]) return;
    const ok = it.bucket === bucket;
    setFb({ id: itemId, ok, bucket });
    setPick(null);
    if (ok) {
      const next = { ...placed, [itemId]: bucket };
      setPlaced(next);
      if (Object.keys(next).length === ex.items.length) onDone?.(miss);
    } else setMiss((m) => m + 1);
  };
  const fbItem = fb && ex.items.find((i) => i.id === fb.id);
  const bucketLabel = (id: string) => ex.buckets.find((b) => b.id === id)?.label ?? id;

  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <div className="mb-2 flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium leading-snug">
          <Rich text={ex.prompt} />
        </p>
        <span className="shrink-0 font-mono text-[11px] text-faint">
          {Object.keys(placed).length}/{ex.items.length} · {miss} miss{miss === 1 ? '' : 'es'}
        </span>
      </div>
      {!done && (
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {pool.map((it) => (
            <button
              key={it.id}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData('text/x-sort-item', it.id);
                e.dataTransfer.effectAllowed = 'move';
              }}
              onClick={() => setPick(pick === it.id ? null : it.id)}
              className={cn(
                'max-w-[340px] cursor-grab rounded-lg border px-2.5 py-1.5 text-left text-[12px] leading-snug shadow-sm transition active:cursor-grabbing',
                pick === it.id ? 'border-accent bg-accent/10' : fb && !fb.ok && fb.id === it.id ? 'border-bad/60 bg-bad/[0.06]' : 'border-line bg-paper hover:border-accent/60',
              )}
            >
              <Rich text={it.text} />
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ex.buckets.length === 6 ? 3 : ex.buckets.length}, minmax(0, 1fr))` }}>
        {ex.buckets.map((b) => (
          <div
            key={b.id}
            onDragOver={(e) => {
              if (e.dataTransfer.types.includes('text/x-sort-item')) {
                e.preventDefault();
                setOver(b.id);
              }
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              drop(e.dataTransfer.getData('text/x-sort-item'), b.id);
            }}
            onClick={() => pick && drop(pick, b.id)}
            className={cn('min-h-[86px] rounded-lg border border-dashed p-2 transition', over === b.id || pick ? 'border-accent bg-accent/[0.05]' : 'border-line bg-sunken/40', pick && 'cursor-pointer')}
          >
            <div className="font-mono text-[11.5px] font-semibold">{b.label}</div>
            {b.sub && <div className="text-[10.5px] leading-tight text-faint">{b.sub}</div>}
            <div className="mt-1.5 space-y-1">
              {order
                .filter((i) => placed[i.id] === b.id)
                .map((i) => (
                  <div key={i.id} className="rounded border border-ok/40 bg-ok/[0.07] px-1.5 py-1 text-[11px] leading-snug">
                    <Rich text={i.text} />
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
      {fbItem && (
        <p className={cn('mt-2.5 rounded-lg border px-2.5 py-1.5 text-[12px] leading-relaxed', fb!.ok ? 'border-ok/40 bg-ok/[0.06]' : 'border-bad/40 bg-bad/[0.06]')}>
          <span className={cn('font-semibold', fb!.ok ? 'text-ok' : 'text-bad')}>{fb!.ok ? `Yes, ${bucketLabel(fb!.bucket)}. ` : `Not ${bucketLabel(fb!.bucket)}. `}</span>
          {fb!.ok ? <Rich text={fbItem.why} /> : <span className="text-muted">Re-read the card: which bucket's defining property does it have? Try again.</span>}
        </p>
      )}
      {done && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <p className="text-[12.5px] text-ok">
            Sorted all {ex.items.length}
            {miss ? ` with ${miss} miss${miss === 1 ? '' : 'es'}. Redo it in a day to lock it in.` : ' first time. Nice.'}
          </p>
          <Button
            size="xs"
            variant="secondary"
            icon={<RotateCcw size={12} />}
            onClick={() => {
              setPlaced({});
              setMiss(0);
              setFb(null);
            }}
          >
            Again
          </Button>
        </div>
      )}
    </div>
  );
}
