import { createPersistedStore } from '@/shared/progress';
import { getCapstone } from './capstones';
import { getLesson, type LoopStep } from './curriculum';
import { completeStep, emptyProgress, emptyUnit, recordAttempt, review, scoreAttempt, type Attempt, type Progress } from './schedule';

interface Store {
  progress: Progress;
  draft: (key: string, text: string) => void;
  sketch: (key: string, strokes: { x: number; y: number }[][]) => void;
  complete: (id: string, step: LoopStep) => void;
  review: (id: string, pass: boolean) => void;
  studied: (id: string) => void;
  attempt: (id: string, attempt: Omit<Attempt, 'score'>) => void;
  /** Scores a mixed-practice pick once; later picks for the same question are ignored. */
  mixed: (right: boolean, question?: string, pick?: number) => void;
}
export const useDb = createPersistedStore<Store>('db', 'progress', (set) => ({
  progress: emptyProgress(),
  draft: (key, text) => set((s) => ({ progress: { ...s.progress, drafts: { ...s.progress.drafts, [key]: text } } })),
  sketch: (key, strokes) => set((s) => ({ progress: { ...s.progress, canvases: { ...s.progress.canvases, [key]: strokes } } })),
  complete: (id, step) => {
    if (!getLesson(id)) throw new Error(`Unknown database lesson: ${id}`);
    const now = Date.now();
    set((s) => ({ progress: { ...s.progress, lastActive: new Date(now).toISOString(), units: { ...s.progress.units, [id]: completeStep(s.progress.units[id] ?? emptyUnit(), step, now) } } }));
  },
  review: (id, pass) => set((s) => ({ progress: { ...s.progress, lastActive: new Date().toISOString(), units: { ...s.progress.units, [id]: review(s.progress.units[id] ?? emptyUnit(), pass, Date.now()) } } })),
  studied: (id) => {
    if (!getCapstone(id)) throw new Error(`Unknown capstone: ${id}`);
    const at = new Date().toISOString();
    set((s) => ({ progress: { ...s.progress, lastActive: at, designs: { ...s.progress.designs, [id]: { ...(s.progress.designs[id] ?? { attempts: [] }), studied: at } } } }));
  },
  attempt: (id, attempt) => {
    const c = getCapstone(id); if (!c) throw new Error(`Unknown capstone: ${id}`);
    const a = { ...attempt, score: scoreAttempt(attempt.covered, c) };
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
