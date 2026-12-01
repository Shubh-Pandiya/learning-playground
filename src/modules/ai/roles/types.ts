import type { Lesson, Level } from '../types';

export type RoleId = 'backend' | 'data';
export type RoleLabId = 'request-contract' | 'failure-lab' | 'backend-flow' | 'chunk-search' | 'time-travel' | 'data-flow';
export type RoleLesson = Lesson & { roleLab: RoleLabId };

type StepSeed = [title: string, detail: string, values: string[]];
export type LessonSeed = [
  id: string, title: string, why: string, explain: string[],
  terms: [string, string][], analogy: string,
  steps: [StepSeed, StepSeed, StepSeed], code: [string, string, string],
  mistakes: [string, string][],
  quiz: [prompt: string, options: [string, string, string], answer: number, feedback: string],
  lab: RoleLabId,
];

export function lessons(unit: string, level: Level, seeds: LessonSeed[]): RoleLesson[] {
  return seeds.map(([id, title, why, explain, terms, analogy, steps, code, mistakes, quiz, roleLab]) => ({
    id, title, unit, level, why, explain, terms, analogy, mistakes, roleLab,
    code: code.join('\n'),
    steps: steps.map(([heading, detail, values], index) => ({ title: heading, detail, values, line: index + 1 })),
    quiz: [{ prompt: quiz[0], options: quiz[1], answer: quiz[2], why: quiz[3] }],
  }));
}
