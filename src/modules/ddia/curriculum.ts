import { foundations } from './data/part-one.ts';
import { distribution } from './data/part-two-a.ts';
import { correctness } from './data/part-two-b.ts';
import { derived } from './data/part-three.ts';
import type { Chapter } from './types.ts';

export const CHAPTERS: Chapter[] = [
  { id: 1, part: 1, title: 'Reliable, scalable, maintainable', goal: 'Define the workload and the promises before choosing technology.' },
  { id: 2, part: 1, title: 'Data models and query languages', goal: 'Choose a representation from relationships and access patterns.' },
  { id: 3, part: 1, title: 'Storage and retrieval', goal: 'Trace bytes from a write to an index lookup or analytical scan.' },
  { id: 4, part: 1, title: 'Encoding and evolution', goal: 'Change a running system without breaking old readers and writers.' },
  { id: 5, part: 2, title: 'Replication', goal: 'Make copies useful without pretending they always agree.' },
  { id: 6, part: 2, title: 'Partitioning', goal: 'Spread data and work while handling hot keys and movement.' },
  { id: 7, part: 2, title: 'Transactions', goal: 'Identify anomalies and choose the isolation the invariant needs.' },
  { id: 8, part: 2, title: 'The trouble with distributed systems', goal: 'Reason under network delay, clock error and process pauses.' },
  { id: 9, part: 2, title: 'Consistency and consensus', goal: 'Separate real-time order, causality, atomic commit and agreement.' },
  { id: 10, part: 3, title: 'Batch processing', goal: 'Derive useful state from bounded inputs, joins and dataflow.' },
  { id: 11, part: 3, title: 'Stream processing', goal: 'Handle changing data, time, joins, replay and recovery.' },
  { id: 12, part: 3, title: 'The future of data systems', goal: 'Compose systems with end-to-end correctness and human consequences in mind.' },
];
export const PARTS = ['Foundations of data systems', 'Distributed data', 'Derived data'];
export const LESSONS = [...foundations, ...distribution, ...correctness, ...derived];
export const getLesson = (id: string) => LESSONS.find((lesson) => lesson.id === id);
export const LOOP = ['predict', 'study', 'recall', 'explain', 'mix', 'lab'] as const;
export type Step = typeof LOOP[number];
export const lessonPath = (id: string, review = false) => `/ddia/learn/${id}${review ? '?review=1' : ''}`;

/** Every entry deep-links to its actual explanation, not a glossary-only mention. */
export const COVERAGE = LESSONS.flatMap((lesson) => lesson.concepts.map((concept, index) => ({
  chapter: lesson.chapter, lesson: lesson.id, term: concept.term,
  path: `${lessonPath(lesson.id)}?section=concept-${index}`,
})));
