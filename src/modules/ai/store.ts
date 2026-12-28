import { createPersistedStore } from '@/shared/progress';
import { nextInterval } from './ladder';

type Review = { due: number; interval: number; attempts: number; correct: boolean };
type Progress = {
  learned: Record<string, boolean>;
  reviews: Record<string, Review>;
  labs: Record<string, boolean>;
  learn: (id: string) => void;
  grade: (id: string, correct: boolean) => void;
  lab: (id: string) => void;
};
export const useAI = createPersistedStore<Progress>('ai', 'course', (set) => ({
  learned: {}, reviews: {}, labs: {},
  learn: (id) => set((s) => ({ learned: { ...s.learned, [id]: true } })),
  grade: (id, correct) => set((s) => {
    const previous = s.reviews[id];
    const interval = correct ? nextInterval(previous?.interval) : 0;
    return { reviews: { ...s.reviews, [id]: {
      due: Date.now() + (correct ? interval * 86_400_000 : 600_000), interval,
      attempts: (previous?.attempts ?? 0) + 1, correct,
    } } };
  }),
  lab: (id) => set((s) => ({ labs: { ...s.labs, [id]: true } })),
}));
