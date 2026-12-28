import { createPersistedStore, type ModuleId } from '@/shared/progress';
import { allModules } from './modules';
import type { DailyMinutes, StudyGoal } from './onboarding';

interface StudySelection {
  /** null follows the full catalog, including courses added later. */
  courseIds: ModuleId[] | null;
  /** Answers from first-run onboarding (null until answered). */
  goal: StudyGoal | null;
  dailyMinutes: DailyMinutes | null;
  /** True once onboarding was finished or skipped; it is never shown again. */
  onboarded: boolean;
  toggleCourses: (ids: readonly ModuleId[]) => void;
  selectAll: () => void;
  clear: () => void;
  completeOnboarding: (answers: { goal: StudyGoal; dailyMinutes: DailyMinutes; courseIds: readonly ModuleId[] }) => void;
  /** Dismiss onboarding and keep the current selection. */
  skipOnboarding: () => void;
}

const catalogIds = allModules.map(({ id }) => id);

/** Persisted (and synced) at `lp:app:study-courses`. */
export const useStudySelection = createPersistedStore<StudySelection>('app', 'study-courses', (set) => ({
  courseIds: null,
  goal: null,
  dailyMinutes: null,
  onboarded: false,
  toggleCourses: (ids) =>
    set(({ courseIds }) => {
      const current = new Set(courseIds ?? catalogIds);
      const remove = ids.every((id) => current.has(id));
      for (const id of ids) {
        if (remove) current.delete(id);
        else current.add(id);
      }
      return { courseIds: catalogIds.filter((id) => current.has(id)) };
    }),
  selectAll: () => set({ courseIds: null }),
  clear: () => set({ courseIds: [] }),
  completeOnboarding: ({ goal, dailyMinutes, courseIds }) => {
    const picked = catalogIds.filter((id) => courseIds.includes(id));
    set({ goal, dailyMinutes, onboarded: true, courseIds: picked.length === catalogIds.length ? null : picked });
  },
  skipOnboarding: () => set({ onboarded: true }),
}));

export function selectedModules(courseIds: StudySelection['courseIds']) {
  return courseIds === null ? allModules : allModules.filter(({ id }) => courseIds.includes(id));
}
