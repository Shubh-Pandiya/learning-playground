import { useEffect, useState } from 'react';
import { useReportProgress } from '@/shared/progress';
import { useDdia } from './store';
import { courseSummary } from './summary';

export default function ProgressReporter() {
  const progress = useDdia((s) => s.progress), [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  useReportProgress('ddia', courseSummary(progress, now));
  return null;
}
