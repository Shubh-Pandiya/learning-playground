import { createPersistedStore } from '@/shared/progress';
import type { JudgeLang } from '../source';

export interface LastRun {
  outcome: string;
  passed: number;
  total: number;
  at: string;
}

interface CodeState {
  /** Draft per `${problemId}:${lang}`. */
  code: Record<string, string>;
  /** Most recent verdict per `${problemId}:${lang}`. */
  last: Record<string, LastRun>;
  /** Editor language (null = follow the DSA language). */
  lang: JudgeLang | null;
  /** The learner agreed to send Java / C++ code to Judge0 CE. */
  consent: boolean;
  setCode: (key: string, code: string) => void;
  clearCode: (key: string) => void;
  setLast: (key: string, r: LastRun) => void;
  setLang: (l: JudgeLang) => void;
  setConsent: (v: boolean) => void;
}

export const codeKey = (id: string, lang: JudgeLang) => `${id}:${lang}`;

/** Persisted at `lp:dsa:code`. */
export const useCode = createPersistedStore<CodeState>('dsa', 'code', (set) => ({
  code: {},
  last: {},
  lang: null,
  consent: false,
  setCode: (key, code) => set((s) => ({ code: { ...s.code, [key]: code } })),
  clearCode: (key) =>
    set((s) => {
      const rest = { ...s.code };
      delete rest[key];
      return { code: rest };
    }),
  setLast: (key, r) => set((s) => ({ last: { ...s.last, [key]: r } })),
  setLang: (lang) => set({ lang }),
  setConsent: (consent) => set({ consent }),
}));
