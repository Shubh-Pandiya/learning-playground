// Lazy spec loader for the browser: one chunk per category, fetched when its Code tab opens.

import type { JudgeSpec } from '../types.ts';

const files = import.meta.glob<{ specs: JudgeSpec[] }>(['./*.ts', '!./index.ts']);

export async function loadSpec(category: string, id: string): Promise<JudgeSpec | undefined> {
  const load = files[`./${category}.ts`];
  if (!load) return undefined;
  return (await load()).specs.find((s) => s.id === id);
}
