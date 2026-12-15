import { createPersistedStore, type ModuleId } from '@/shared/progress';
import { allModules } from './modules';

interface StudySelection {
  /** null follows the full catalog, including courses added later. */
  courseIds: ModuleId[] | null;
  toggleCourses: (ids: readonly ModuleId[]) => void;
  selectAll: () => void;
  clear: () => void;
}

const catalogIds = allModules.map(({ id }) => id);

export const useStudySelection = createPersistedStore<StudySelection>('app', 'study-courses', (set) => ({
  courseIds: null,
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
}));

export function selectedModules(courseIds: StudySelection['courseIds']) {
  return courseIds === null ? allModules : allModules.filter(({ id }) => courseIds.includes(id));
}
