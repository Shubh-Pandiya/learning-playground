import type { Phase } from './types.ts';
import { internals } from './data/internals.ts';
import { relational } from './data/relational.ts';
import { tuning } from './data/tuning.ts';
import { nosql } from './data/nosql.ts';
import { scaling } from './data/scaling.ts';
import { analytics } from './data/analytics.ts';
import { operations } from './data/operations.ts';

export const PHASES: { id: Phase; title: string; goal: string }[] = [
  { id: 'internals', title: 'Inside the database', goal: 'Storage, query work and concurrency before choosing products.' },
  { id: 'relational', title: 'Relational design', goal: 'Keys, dependencies, history, tenants and compatible migrations.' },
  { id: 'tuning', title: 'Access patterns and tuning', goal: 'Measure plans, match indexes and remove hot paths.' },
  { id: 'nosql', title: 'NoSQL modelling', goal: 'Choose aggregates and partition keys from actual queries.' },
  { id: 'scaling', title: 'SDE scaling', goal: 'Pools, replicas, sharding, distributed correctness and regions.' },
  { id: 'analytics', title: 'DE storage and scaling', goal: 'Columnar layout, historical models, CDC, lakehouse and quality.' },
  { id: 'operations', title: 'Operations and capacity', goal: 'Restore, fail over and size a system with evidence.' },
];
export const LESSONS = [...internals, ...relational, ...tuning, ...nosql, ...scaling, ...analytics, ...operations];
export const getLesson = (id: string) => LESSONS.find((l) => l.id === id);
export const LOOP = ['predict', 'study', 'recall', 'explain', 'mix', 'lab'] as const;
export type LoopStep = typeof LOOP[number];
