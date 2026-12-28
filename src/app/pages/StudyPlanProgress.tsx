import { lazy, Suspense, useEffect, useState } from 'react';
import { listStorageKeys, useProgressSummaries, type ModuleId } from '@/shared/progress';
import type { ModuleDef } from '../modules';

function reporter(useReport: () => void) {
  return {
    default: function ProgressReporter() {
      useReport();
      return null;
    },
  };
}

const reporters = {
  dsa: lazy(() => import('@/modules/dsa').then((m) => ({ default: m.ProgressReporter }))),
  backend: lazy(() => import('@/modules/backend').then((m) => ({ default: m.ProgressReporter }))),
  ai: lazy(() => import('@/modules/ai').then((m) => ({ default: m.ProgressReporter }))),
  'system-design': lazy(() => import('@/modules/system-design/store').then((m) => reporter(m.useSdReport))),
  databases: lazy(() => import('@/modules/databases').then((m) => ({ default: m.ProgressReporter }))),
  'java-spring': lazy(() => import('@/modules/java-spring').then((m) => ({ default: m.ProgressReporter }))),
  kafka: lazy(() => import('@/modules/kafka/store').then((m) => reporter(m.useKafkaReport))),
  sql: lazy(() => import('@/modules/sql').then((m) => ({ default: m.ProgressReporter }))),
  'data-modeling': lazy(() => import('@/modules/data-modeling/store').then((m) => reporter(m.useDmReport))),
  'de-system-design': lazy(() => import('@/modules/de-system-design/store').then((m) => reporter(m.useDesdReport))),
  ddia: lazy(() => import('@/modules/ddia/ProgressReporter')),
} satisfies Record<ModuleId, unknown>;

export function StudyPlanProgress({ modules }: { modules: ModuleDef[] }) {
  const [refreshedAt, setRefreshedAt] = useState(Date.now);
  const summaries = useProgressSummaries((s) => s.summaries);
  useEffect(() => {
    const refresh = () => {
      const now = Date.now();
      setRefreshedAt((last) => now - last >= 60_000 ? now : last);
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  // A course that reports a review schedule is brought up to date from it without loading its
  // code (see liveSummary). Only older summaries with no schedule load the course once, so it can
  // write one.
  return modules.map(({ id, namespace }) => {
    if ((!summaries[id] && id !== 'ddia') || summaries[id]?.schedule || listStorageKeys(namespace).length === 0) return null;
    const Reporter = reporters[id];
    return (
      <Suspense key={`${id}:${refreshedAt}`} fallback={null}>
        <Reporter />
      </Suspense>
    );
  });
}
