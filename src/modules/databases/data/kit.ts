import type { Figure, Lesson, Point } from '../types.ts';

export const point = (q: string, a: string, why: string): Point => ({ q, a, why });
export const flow = (...steps: [string, string][]): Figure => ({ steps: steps.map(([label, words]) => ({ label, words })) });
export const pg = { title: 'PostgreSQL documentation', url: 'https://www.postgresql.org/docs/current/' };
export const lesson = (data: Lesson): Lesson => data;
