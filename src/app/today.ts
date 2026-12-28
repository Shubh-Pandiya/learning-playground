import type { ModuleId, PlanItem, ProgressSummary } from '@/shared/progress';
import { addActiveDay, createPersistedStore, localDay, onLearningActivity } from '@/shared/progress';
import { tracks, type ModuleDef } from './modules';

export interface TodayItem extends Required<Pick<PlanItem, 'label' | 'path' | 'kind' | 'minutes'>> {
  detail?: string;
  module: ModuleDef;
  /** Stable id used for the "done today" checkbox. */
  key: string;
}

const DEFAULT_MINUTES: Record<NonNullable<PlanItem['kind']>, number> = {
  review: 5,
  learn: 15,
  practice: 20,
  challenge: 25,
};

const MAX_REVIEWS = 6;
const MAX_NEXT = 3;

function toItem(m: ModuleDef, p: PlanItem, fallbackKind: NonNullable<PlanItem['kind']>): TodayItem {
  const kind = p.kind ?? fallbackKind;
  return {
    label: p.label,
    path: p.path,
    kind,
    minutes: p.minutes ?? DEFAULT_MINUTES[kind],
    detail: p.detail,
    module: m,
    key: `${m.id}:${kind}:${p.path}:${p.label}`,
  };
}

function reviewsFor(m: ModuleDef, s: ProgressSummary | undefined): TodayItem[] {
  if (!s) return [];
  const listed = (s.reviews ?? []).map((r) => toItem(m, r, 'review'));
  const remaining = (s.dueForReview ?? 0) - listed.length;
  if (remaining > 0) {
    listed.push(
      toItem(
        m,
        {
          label: `${listed.length ? `${remaining} more` : remaining} ${m.short} review${remaining === 1 ? '' : 's'} due`,
          path: s.resume?.path ?? m.path,
          minutes: Math.min(30, remaining * 3),
          detail: 'spaced recall — before you forget',
        },
        'review',
      ),
    );
  }
  return listed;
}

/**
 * Build today's session from what modules report via `useReportProgress`:
 * due reviews first (interleaved across modules, so you practise *choosing* the right
 * tool), then one next step per track (least-progressed module first, ties rotating
 * daily so every module gets turns), then suggestions to start untouched modules.
 */
export function buildTodayPlan(
  modules: ModuleDef[],
  summaries: Partial<Record<ModuleId, ProgressSummary>>,
  now = new Date(),
): TodayItem[] {
  const perModule = modules.map((m) => reviewsFor(m, summaries[m.id]));
  const reviews: TodayItem[] = [];
  for (let round = 0; reviews.length < MAX_REVIEWS && perModule.some((l) => l.length > round); round++) {
    for (const list of perModule) if (list[round] && reviews.length < MAX_REVIEWS) reviews.push(list[round]);
  }

  const candidates: TodayItem[] = [];
  for (const m of modules) {
    const s = summaries[m.id];
    if (!s) continue;
    const step = s.nextSteps?.[0];
    if (step) candidates.push(toItem(m, step, 'learn'));
    else if (!s.nextSteps && s.resume) candidates.push(toItem(m, { label: `Continue · ${s.resume.label}`, path: s.resume.path }, 'learn'));
  }
  // Least progress first; equal progress rotates by day so no module is starved.
  const day = Math.floor(now.getTime() / 86_400_000);
  candidates.sort((a, b) => ratio(summaries[a.module.id]) - ratio(summaries[b.module.id]));

  // One per track first (cross-track interleaving): the least-progressed module of the
  // track, ties rotating daily so every module gets turns. Then fill with the rest.
  const ordered: TodayItem[] = [];
  for (const t of tracks) {
    const inTrack = candidates.filter((c) => t.modules.some((m) => m.id === c.module.id));
    if (!inTrack.length) continue;
    const low = ratio(summaries[inTrack[0].module.id]);
    const tied = inTrack.filter((c) => ratio(summaries[c.module.id]) === low);
    ordered.push(tied[day % tied.length]);
  }
  for (const c of candidates) if (!ordered.includes(c)) ordered.push(c);
  const next = ordered.slice(0, MAX_NEXT);

  for (const m of modules) {
    if (next.length >= MAX_NEXT) break;
    if (!summaries[m.id]) {
      next.push(toItem(m, { label: `Start ${m.title}`, path: m.path, detail: 'new course — first look' }, 'learn'));
    }
  }

  return [...reviews, ...next];
}

/**
 * Trim a plan to a daily time budget, keeping order (reviews first). Always keeps the first
 * item so a short budget still has something to do.
 */
export function fitToBudget(items: TodayItem[], budget: number | null | undefined): TodayItem[] {
  if (!budget) return items;
  let used = 0;
  return items.filter((it, i) => {
    if (i > 0 && used + it.minutes > budget) return false;
    used += it.minutes;
    return true;
  });
}

function ratio(s: ProgressSummary | undefined): number {
  return s && s.total > 0 ? s.completed / s.total : 0;
}

export { localDay, streak } from '@/shared/progress';

interface ActivityState {
  /**
   * Local dates (YYYY-MM-DD) with learning activity, ascending, capped. Days saved before
   * streaks needed activity were app-open days; they are kept as they are.
   */
  days: string[];
  /** Plan items ticked off, only for `doneDay`. */
  doneDay: string;
  done: string[];
  /** Record today as a streak day. Call only after real learning (not on app open). */
  markActive: () => void;
  toggleDone: (key: string) => void;
}

/** Persisted at `lp:app:activity`: active days (streak) + today's ticked-off plan items. */
export const useActivity = createPersistedStore<ActivityState>('app', 'activity', (set, get) => ({
  days: [],
  doneDay: '',
  done: [],
  markActive: () => {
    const { days } = get();
    const today = localDay();
    if (!days.includes(today)) set({ days: addActiveDay(days, today) });
  },
  toggleDone: (key) => {
    const today = localDay();
    const s = get();
    const done = s.doneDay === today ? s.done : [];
    const finishing = !done.includes(key);
    set({ doneDay: today, done: finishing ? [...done, key] : done.filter((k) => k !== key) });
    if (finishing) get().markActive();
  },
}));

// Completing items or answering reviews in any course counts as today's activity.
onLearningActivity(() => useActivity.getState().markActive());
