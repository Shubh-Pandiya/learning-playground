import type { PlanItem, ScheduledReview } from '@/shared/progress';
import { COMPONENTS } from '../data/components';
import type { ComponentKind } from '../types';
import { conceptMeta, designMeta } from './index';
import { DIM_REFRESH, MOCK_MINUTES, REFRESH_DAYS, ROADMAP, WEAK_DIM, dimStrength, isStepDone, nextStep, revisionPlan, type PathState, type PathStep, type RevisionItem } from './schedule';
import { pathReviewTimes } from './reviewTimes';
import type { Dim } from './types';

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

/** Where a revision item leads: a recall review, a timed redo, or the unit itself if it was never learned. */
export const revisionPath = (r: Pick<RevisionItem, 'id' | 'kind'>, p: PathState) =>
  r.kind === 'weak' && !p.units[r.id]?.learnedAt ? `${BASE}/u/${r.id}` : reviewPath(r.id);

export const revisionLabel = (r: Pick<RevisionItem, 'id' | 'kind'>, p: PathState) =>
  `${r.id.startsWith('d-') ? 'Timed redo' : r.kind === 'weak' && !p.units[r.id]?.learnedAt ? 'Study' : 'Recall'}: ${itemTitle(r.id)}`;

/** Study-path items for the app home plan: the capped revision list, then the next unfinished roadmap step. */
export function pathPlan(p: PathState) {
  const rev = revisionPlan(p);
  const reviews: PlanItem[] = rev.items.slice(0, 4).map((r) => ({
    label: revisionLabel(r, p),
    path: revisionPath(r, p),
    kind: r.id.startsWith('d-') ? 'challenge' : 'review',
    minutes: r.id.startsWith('d-') ? MOCK_MINUTES : 5,
    detail: r.reasons[0],
  }));
  const n = nextStep(p);
  const next: PlanItem[] = n
    ? [{ label: `Study path: ${stepTitle(n)}`, path: stepPath(n), kind: n.kind === 'design' ? 'challenge' : 'learn', minutes: n.kind === 'design' ? MOCK_MINUTES : 25, detail: `Step ${n.n} of ${ROADMAP.length} in the System Design roadmap` }]
    : [];
  return { reviews, next, due: rev.total, away: rev.away, done: ROADMAP.filter((s) => isStepDone(s, p)).length, total: ROADMAP.length };
}

const SCHEDULE_DETAIL: Record<RevisionItem['kind'], string> = {
  review: 'next spaced review',
  refresh: 'retained, worth a refresh',
  redo: 'timed redo',
  weak: 'your designs are weak on this',
};

/** Every revision item, due or not, with its due time, for the home page's review schedule (see `pathReviewTimes`). */
export function pathSchedule(p: PathState): ScheduledReview[] {
  const weak = new Set(
    (Object.entries(dimStrength(p)) as [Dim, { ratio: number; total: number }][])
      .filter(([, v]) => v.total >= 2 && v.ratio < WEAK_DIM)
      .flatMap(([d]) => (DIM_REFRESH[d] ? [DIM_REFRESH[d]!] : [])),
  );
  return pathReviewTimes(p, weak, REFRESH_DAYS).map((r) => ({
    label: revisionLabel(r, p),
    path: revisionPath(r, p),
    kind: r.id.startsWith('d-') ? 'challenge' : 'review',
    minutes: r.id.startsWith('d-') ? MOCK_MINUTES : 5,
    detail: r.score === undefined ? SCHEDULE_DETAIL[r.kind] : `${SCHEDULE_DETAIL[r.kind]} · last score ${r.score}%`,
    due: r.due,
  }));
}
