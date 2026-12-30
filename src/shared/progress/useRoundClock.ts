import { useEffect, useState } from 'react';

/** Whole seconds since `startedAt`, ticking once a second while `running`, frozen at `stoppedAt`. */
export function useRoundClock(startedAt: number, stoppedAt: number | null, running: boolean): number {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  return Math.max(0, Math.round(((stoppedAt ?? Math.max(now, startedAt)) - startedAt) / 1000));
}
