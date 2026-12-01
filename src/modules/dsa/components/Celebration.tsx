import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Flame, PartyPopper } from 'lucide-react';
import { Button } from '@/shared/ui';

export interface CelebrationInfo {
  title: string;
  streak: number;
}

const BURST = ['#d97706', '#16a34a', '#2563eb', '#db2777', '#7c3aed', '#0891b2', '#ca8a04', '#dc2626', '#059669', '#9333ea', '#ea580c', '#0284c7'];

/** Congratulations dialog shown right after the learner marks a problem complete. */
export function CelebrationDialog({ info, onClose }: { info: CelebrationInfo | null; onClose: () => void }) {
  const reduced = useReducedMotion();
  const panel = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const open = info !== null;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeBtn.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open, onClose]);

  const days = info?.streak ?? 0;
  return createPortal(
    <AnimatePresence>
      {info && (
        <motion.div
          key="celebration"
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/30 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.15 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
          data-testid="celebration-backdrop"
        >
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby="celebration-title"
            aria-describedby="celebration-desc"
            data-testid="celebration-dialog"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 16 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.95, y: 8, transition: { duration: 0.15 } }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 22 }}
            className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-paper p-6 text-center shadow-paper"
          >
            {!reduced && (
              <div aria-hidden className="pointer-events-none absolute left-1/2 top-14">
                {BURST.map((c, i) => {
                  const a = (i / BURST.length) * Math.PI * 2;
                  return (
                    <motion.span
                      key={i}
                      className="absolute h-2 w-2 rounded-sm"
                      style={{ backgroundColor: c }}
                      initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
                      animate={{ x: Math.cos(a) * 110, y: Math.sin(a) * 80, opacity: 0, rotate: 180 }}
                      transition={{ duration: 1.1, ease: 'easeOut', delay: 0.1 }}
                    />
                  );
                })}
              </div>
            )}
            <motion.div
              className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ok/10 text-ok"
              initial={reduced ? false : { rotate: -20, scale: 0.6 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 12, delay: 0.05 }}
            >
              <PartyPopper className="h-7 w-7" />
            </motion.div>
            <h2 id="celebration-title" className="mt-4 font-mono text-xl font-semibold text-ink">
              Congratulations!
            </h2>
            <p id="celebration-desc" className="mt-1 text-sm text-muted">
              You marked <span className="font-medium text-ink">{info.title}</span> complete. It is now in your spaced-review queue.
            </p>
            <div data-testid="celebration-streak" className="mx-auto mt-4 inline-flex items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 font-mono text-sm text-ink">
              <Flame className="h-4 w-4 text-accent" />
              <span>
                <strong>{days}</strong>-day streak
              </span>
            </div>
            <p className="mt-2 text-[11px] text-faint">Consecutive days with any DSA practice, today included.</p>
            <div className="mt-5 flex justify-center">
              <Button ref={closeBtn} variant="primary" onClick={onClose}>
                Keep going
              </Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
