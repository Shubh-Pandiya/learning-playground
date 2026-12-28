import { useId, type ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { canReveal, wordsNeeded } from '../progress/reveal';
import { cn } from '../cn';
import { Button, type ButtonSize, type ButtonVariant } from './Button';

/**
 * A reveal control that stays locked until the learner has attempted the answer (see
 * `canReveal`). It stays focusable while locked (aria-disabled, not disabled) and shows the
 * reason and a word counter, so keyboard and screen-reader users know how to unlock it.
 */
export function RevealButton({ words, picked, min, onReveal, children, hint, size = 'sm', variant, className }: {
  words?: number; picked?: boolean; min?: number; onReveal: () => void; children: ReactNode;
  /** Locked reason; defaults to the free-text rule. */
  hint?: string; size?: ButtonSize; variant?: ButtonVariant; className?: string;
}) {
  const id = useId(), open = canReveal({ words, picked, min }), need = wordsNeeded(min);
  return <div className={cn('space-y-1', className)}>
    <Button size={size} variant={variant} aria-disabled={!open} aria-describedby={open ? undefined : id} icon={open ? undefined : <Lock size={12} aria-hidden />}
      className={cn(!open && 'cursor-not-allowed opacity-60')} onClick={() => { if (open) onReveal(); }}>{children}</Button>
    {!open && <p id={id} className="text-xs text-muted">{hint ?? `Write your answer first (${need}+ words) to unlock.`}{words !== undefined && <span className="ml-1 font-mono text-faint">{Math.min(words, need)}/{need} words</span>}</p>}
  </div>;
}
