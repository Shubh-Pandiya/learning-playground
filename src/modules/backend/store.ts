import { createPersistedStore } from '@/shared/progress';
import { getLesson, type LoopStep } from './curriculum';
import { attemptFor, completeStep, emptyProgress, emptyUnit, recordAttempt, review, type Attempt, type Progress } from './schedule';

interface Store {
  progress: Progress;
  draft: (id: string, value: string) => void;
  sketch: (id: string, strokes: { x: number; y: number }[][]) => void;
  complete: (id: string, step: LoopStep) => void;
  review: (id: string, pass: boolean) => void;
  attempt: (id: string, value: Omit<Attempt, 'score'>) => void;
  /** Scores a mixed-practice pick once; later picks for the same question are ignored. */
  mixed: (right: boolean, question?: string, pick?: number) => void;
}
const knownLesson = (id: string) => {
  if (!getLesson(id)) throw new Error(`Unknown backend lesson: ${id}`);
};
export const useBackend = createPersistedStore<Store>('backend', 'progress', (set) => ({
  progress: emptyProgress(),
  draft: (id, value) => set((s) => ({ progress: { ...s.progress, drafts: { ...s.progress.drafts, [id]: value } } })),
  sketch: (id, strokes) => set((s) => ({ progress: { ...s.progress, canvases: { ...s.progress.canvases, [id]: strokes } } })),
  complete: (id, step) => {
    knownLesson(id);
    const now = Date.now();
    set((s) => ({ progress: { ...s.progress, lastActive: new Date(now).toISOString(), units: { ...s.progress.units, [id]: completeStep(s.progress.units[id] ?? emptyUnit(), step, now) } } }));
  },
  review: (id, pass) => {
    knownLesson(id);
    const now = Date.now();
    set((s) => ({ progress: { ...s.progress, lastActive: new Date(now).toISOString(), units: { ...s.progress.units, [id]: review(s.progress.units[id] ?? emptyUnit(), pass, now) } } }));
  },
  attempt: (id, value) => {
    const a = attemptFor(id, value);
    set((s) => ({ progress: { ...s.progress, lastActive: a.at, designs: { ...s.progress.designs, [id]: recordAttempt(s.progress.designs[id], a) } } }));
  },
  mixed: (right, question, pick) => set((s) => {
    if (question !== undefined && s.progress.picks?.[question] !== undefined) return s;
    const picks = question !== undefined && pick !== undefined ? { ...s.progress.picks, [question]: pick } : s.progress.picks;
    return { progress: { ...s.progress, lastActive: new Date().toISOString(), mixed: { right: s.progress.mixed.right + Number(right), total: s.progress.mixed.total + 1 }, ...(picks ? { picks } : {}) } };
  }),
}), {
  partialize: (s) => ({ progress: s.progress }),
  merge: (persisted, current) => {
    if (!persisted || typeof persisted !== 'object' || !('progress' in persisted) || !persisted.progress || typeof persisted.progress !== 'object') return current;
    return { ...current, progress: { ...emptyProgress(), ...persisted.progress } };
  },
});
