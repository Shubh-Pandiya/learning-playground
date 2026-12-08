import { createPersistedStore } from '@/shared/progress';
import { getLesson, type Step } from './curriculum';
import { completeStep, emptyProgress, emptyUnit, recordReview, type Progress } from './schedule';

interface Store {
  progress: Progress;
  draft: (id: string, value: string) => void;
  complete: (id: string, step: Step) => void;
  gaps: (id: string, gaps: string[]) => void;
  review: (id: string, pass: boolean, gaps: string[]) => void;
}
function requireLesson(id: string) {
  if (!getLesson(id)) throw new Error(`Unknown DDIA lesson: ${id}`);
}
export const useDdia = createPersistedStore<Store>('ddia', 'progress', (set) => ({
  progress: emptyProgress(),
  draft: (id, value) => set((s) => ({ progress: { ...s.progress, drafts: { ...s.progress.drafts, [id]: value } } })),
  complete: (id, step) => {
    requireLesson(id);
    const now = Date.now();
    set((s) => ({ progress: { ...s.progress, lastActive: now, units: { ...s.progress.units, [id]: completeStep(s.progress.units[id] ?? emptyUnit(), step, now) } } }));
  },
  gaps: (id, gaps) => {
    requireLesson(id);
    set((s) => ({ progress: { ...s.progress, units: { ...s.progress.units, [id]: { ...(s.progress.units[id] ?? emptyUnit()), gaps } } } }));
  },
  review: (id, pass, gaps) => {
    requireLesson(id);
    const now = Date.now();
    set((s) => ({ progress: { ...s.progress, lastActive: now, units: { ...s.progress.units, [id]: recordReview(s.progress.units[id] ?? emptyUnit(), pass, gaps, now) } } }));
  },
}), {
  partialize: (s) => ({ progress: s.progress }),
  merge: (saved, current) => {
    if (!saved || typeof saved !== 'object' || !('progress' in saved) || !saved.progress || typeof saved.progress !== 'object') return current;
    return { ...current, progress: { ...emptyProgress(), ...saved.progress } };
  },
});
