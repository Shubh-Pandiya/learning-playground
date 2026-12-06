import type { PlanItem } from '@/shared/progress';
import { COMPONENTS } from '../data/components';
import type { ComponentKind } from '../types';
import { conceptMeta, designMeta } from './index';
import { LADDER_DAYS, MOCK_MINUTES, ROADMAP, isStepDone, nextStep, todayQueue, type PathState, type PathStep } from './schedule';

export const BASE = '/system-design/path';

export function stepTitle(s: Pick<PathStep, 'kind' | 'ref'>): string {
  if (s.kind === 'component') return COMPONENTS[s.ref as ComponentKind]?.name ?? s.ref;
  if (s.kind === 'design') return designMeta(s.ref)?.title ?? s.ref;
  return conceptMeta(s.ref)?.title ?? s.ref;
}

/** Title for any path item id (concept id, `c-<kind>`, `d-<design>`). */
export function itemTitle(id: string): string {
  if (id.startsWith('c-')) return stepTitle({ kind: 'component', ref: id.slice(2) });
  if (id.startsWith('d-')) return stepTitle({ kind: 'design', ref: id.slice(2) });
  return stepTitle({ kind: 'concept', ref: id });
}

export const stepPath = (s: PathStep) => (s.kind === 'design' ? `${BASE}/design/${s.ref}?mode=${s.mode}` : `${BASE}/u/${s.id}`);
export const reviewPath = (id: string) => (id.startsWith('d-') ? `${BASE}/design/${id.slice(2)}?mode=timed` : `${BASE}/review/${id}`);

const rungLabel = (rung: number) => `day-${LADDER_DAYS[Math.min(rung, LADDER_DAYS.length - 1)]} review`;

/** Study-path items for the home page's "Today" plan. */
export function pathPlan(p: PathState) {
  const due = todayQueue(p);
  const reviews: PlanItem[] = due.slice(0, 4).map((d) =>
    d.kind === 'redo'
      ? { label: `Redo: ${itemTitle(d.id)}`, path: reviewPath(d.id), kind: 'challenge', minutes: MOCK_MINUTES, detail: 'Timed redo, 7 days after your last attempt' }
      : { label: `Recall: ${itemTitle(d.id)}`, path: reviewPath(d.id), kind: 'review', minutes: 5, detail: `Explain from memory (${rungLabel(p.units[d.id]?.rung ?? 0)})` },
  );
  const n = nextStep(p);
  const next: PlanItem[] = n
    ? [{ label: `Study path: ${stepTitle(n)}`, path: stepPath(n), kind: n.kind === 'design' ? 'challenge' : 'learn', minutes: n.kind === 'design' ? MOCK_MINUTES : 25, detail: `Week ${n.week} of the 0-to-Hero path` }]
    : [];
  return { reviews, next, due: due.length, done: ROADMAP.filter((s) => isStepDone(s, p)).length, total: ROADMAP.length };
}
