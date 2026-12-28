import { lazy, Suspense } from 'react';
import { UPDATES_SUPPORTED } from './updates';

// Loaded only where updates are supported (the dev server), so framer-motion stays out of the
// first bundle on the hosted site.
const UpdateIndicatorInner = lazy(() => import('./UpdateIndicatorInner'));

/** Header badge (only when an update is blocked) + one-time "updated" toast. Dev server only. */
export function UpdateIndicator() {
  return UPDATES_SUPPORTED ? (
    <Suspense fallback={null}>
      <UpdateIndicatorInner />
    </Suspense>
  ) : null;
}
