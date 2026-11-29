import type { LldProblem } from '../../types';

const mods = import.meta.glob<{ default: LldProblem }>('./*.ts', { eager: true });

export const LLD_PROBLEMS: LldProblem[] = Object.entries(mods)
  .filter(([k]) => !k.endsWith('/index.ts'))
  .map(([, m]) => m.default)
  .sort((a, b) => a.num - b.num);

export const lldProblem = (id: string) => LLD_PROBLEMS.find((p) => p.id === id);
