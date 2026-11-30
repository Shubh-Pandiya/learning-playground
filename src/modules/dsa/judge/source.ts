// The runnable reference solution per language (used for relative time limits and by the runner).

import type { LangPack, Problem } from '../engine/types.ts';
import type { JudgeSpec } from './types.ts';

export type JudgeLang = 'python' | 'java' | 'cpp';

/** Remove the trailing `@marker` ids that drive the step-through highlighting. */
export const stripMarkers = (code: string) =>
  code
    .replace(/^\n/, '')
    .split('\n')
    .map((l) => l.replace(/\s+@[\w-]+(\s+@[\w-]+)*\s*$/, ''))
    .join('\n')
    .trimEnd() + '\n';

export function refSource(lang: JudgeLang, spec: JudgeSpec, problem: Pick<Problem, 'code'> & { langs?: LangPack }): string {
  const o = spec.solutions?.[lang];
  if (o) return o;
  if (lang === 'python') return stripMarkers(problem.code);
  const c = problem.langs?.[lang];
  return c ? stripMarkers(c) : '';
}
