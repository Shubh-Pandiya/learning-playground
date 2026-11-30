import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { resetModuleProgress, resetProgress, type ModuleId, type ProgressNamespace } from '../progress';
import { Button, type ButtonSize } from './Button';

export interface ResetProgressButtonProps {
  /** Namespace to clear (`lp:<ns>:*`). Omit to clear everything. */
  namespace?: ProgressNamespace;
  /** Also drop this module's home-card summary. */
  moduleId?: ModuleId;
  label?: string;
  size?: ButtonSize;
  className?: string;
  /** Called after the keys are removed, before the page reloads. */
  onReset?: (removed: number) => void;
}

/**
 * Two-click reset: the first click arms it ("Click again to confirm", disarms after 4 s),
 * the second removes the keys and reloads so stores re-initialise.
 */
export function ResetProgressButton({ namespace, moduleId, label = 'Reset progress', size = 'sm', className, onReset }: ResetProgressButtonProps) {
  const [armed, setArmed] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  const onClick = () => {
    if (!armed) return setArmed(true);
    const n = namespace ? resetModuleProgress(namespace, moduleId) : resetProgress();
    setArmed(false);
    setDone(true);
    onReset?.(n);
    setTimeout(() => window.location.reload(), 500);
  };

  return (
    <Button
      variant="danger"
      size={size}
      className={className}
      icon={<RotateCcw size={13} />}
      onClick={onClick}
      disabled={done}
      title={namespace ? `Deletes lp:${namespace}:* from this browser` : 'Deletes every lp:* key from this browser'}
    >
      {done ? 'Reset — reloading…' : armed ? 'Click again to confirm' : label}
    </Button>
  );
}
