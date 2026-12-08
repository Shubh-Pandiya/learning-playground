import { foundations } from './data/foundations.ts';
import { correctness } from './data/correctness.ts';
import { operations } from './data/operations.ts';
import { engineering } from './data/engineering.ts';
import type { Phase } from './types.ts';

export const PHASES: { id: Phase; title: string; goal: string }[] = [
  { id: 'network', title: 'Networking and request lifecycle', goal: 'Find where bytes go before tuning handlers.' },
  { id: 'runtime', title: 'Runtime foundations', goal: 'Reason about execution, shared state and finite resources.' },
  { id: 'api', title: 'API engineering', goal: 'Publish bounded, compatible contracts that protect consumers.' },
  { id: 'data', title: 'Data and caches', goal: 'Protect invariants and measure authoritative access paths.' },
  { id: 'distributed', title: 'Distributed correctness', goal: 'Make time, coordination and retries explicit.' },
  { id: 'messaging', title: 'Messaging and workflows', goal: 'Deliver and repair asynchronous effects safely.' },
  { id: 'reliability', title: 'Reliability and operations', goal: 'Measure user outcomes and recover from real faults.' },
  { id: 'performance', title: 'Performance and cost', goal: 'Profile bottlenecks and budget useful work.' },
  { id: 'security', title: 'Security engineering', goal: 'Establish identity, constrain authority and protect boundaries.' },
  { id: 'cloud', title: 'Infrastructure and cloud', goal: 'Package, schedule and recover across failure domains.' },
  { id: 'delivery', title: 'Testing and safe delivery', goal: 'Change behavior and data without breaking old consumers.' },
  { id: 'leadership', title: 'Architecture and technical leadership', goal: 'Make decisions legible and ownership transferable.' },
];
export const LESSONS = [...foundations, ...correctness, ...operations, ...engineering];
export const getLesson = (id: string) => LESSONS.find((l) => l.id === id);
export const LOOP = ['predict', 'study', 'recall', 'explain', 'mix', 'lab'] as const;
export type LoopStep = typeof LOOP[number];
