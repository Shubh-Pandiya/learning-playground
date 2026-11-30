import { createPersistedStore, isDue, newCard, review, type RecallGrade, type ReviewCard } from '@/shared/progress';
import type { Question } from '../data';
import { BASICS, quizCardId, type BasicLesson } from './index';

interface BasicsState {
  /** Walked through every visual step of the lesson. */
  learned: Record<string, boolean>;
  /** Answered every "check yourself" question. */
  done: Record<string, boolean>;
  cards: Record<string, ReviewCard>;
  /** Interview questions the learner marked "I can answer this". */
  interviewOk: Record<string, boolean>;
  last?: string;
  visit: (id: string) => void;
  learn: (id: string) => void;
  finish: (id: string) => void;
  grade: (id: string, grade: RecallGrade, correct: boolean) => void;
  markInterview: (id: string, ok: boolean) => void;
}

export const useBasics = createPersistedStore<BasicsState>('java', 'basics', (set) => ({
  learned: {}, done: {}, cards: {}, interviewOk: {},
  visit: (last) => set({ last }),
  learn: (id) => set((s) => ({ learned: { ...s.learned, [id]: true } })),
  finish: (id) => set((s) => ({ done: { ...s.done, [id]: true } })),
  grade: (id, grade, correct) => set((s) => ({ cards: { ...s.cards, [id]: review(s.cards[id] ?? newCard(), correct ? grade : 0) } })),
  markInterview: (id, ok) => set((s) => ({ interviewOk: { ...s.interviewOk, [id]: ok } })),
}), { version: 1, partialize: (s) => ({ learned: s.learned, done: s.done, cards: s.cards, interviewOk: s.interviewOk, last: s.last }) });

export interface BasicReviewItem { id: string; kind: 'basic'; lesson: BasicLesson; question: Question }

export function dueBasics(state: Pick<BasicsState, 'cards'>, now = new Date()): BasicReviewItem[] {
  return BASICS.flatMap((lesson) => lesson.quiz.flatMap((question, i) => {
    const id = quizCardId(lesson, i);
    return state.cards[id] && isDue(state.cards[id], now) ? [{ id, kind: 'basic' as const, lesson, question }] : [];
  }));
}
