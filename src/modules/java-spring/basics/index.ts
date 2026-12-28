import { JAVA_CORE } from './java-core';
import { JAVA_COLLECTIONS } from './java-collections';
import { JAVA_CONCURRENCY } from './java-concurrency';
import { SPRING_CORE } from './spring-core';
import { SPRING_WEB_DATA } from './spring-web-data';
import { WHATS_NEW } from './whats-new';
import type { BasicLesson } from './types';

export type { BasicLesson } from './types';

/** Teaching order: Java runtime → OOP → collections → functional → memory → concurrency → modern Java → Spring → what changed in Java 25 / Spring Boot 4. */
export const BASICS: BasicLesson[] = [...JAVA_CORE, ...JAVA_COLLECTIONS, ...JAVA_CONCURRENCY, ...SPRING_CORE, ...SPRING_WEB_DATA, ...WHATS_NEW].map(balanceAnswers);

/** Rotate options by a stable per-question offset so the right answer is not usually in the same slot. */
function balanceAnswers(lesson: BasicLesson): BasicLesson {
  return { ...lesson, quiz: lesson.quiz.map((q, i) => {
    let h = i;
    for (const c of lesson.id + q.prompt) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const shift = h % q.options.length;
    const options = q.options.map((_, j) => q.options[(j + shift) % q.options.length]);
    return { ...q, options, answer: (q.answer - shift + q.options.length) % q.options.length };
  }) };
}

export const basicById = (id: string) => BASICS.find((lesson) => lesson.id === id);

export const basicsFor = (deepId: string) => BASICS.filter((lesson) => lesson.deep?.includes(deepId));

export const quizCardId = (lesson: BasicLesson, index: number) => `basic:${lesson.id}:${index}`;

export function basicUnits(track?: 'Java' | 'Spring') {
  const units = new Map<string, BasicLesson[]>();
  for (const lesson of BASICS) {
    if (track && lesson.track !== track) continue;
    units.set(lesson.unit, [...(units.get(lesson.unit) ?? []), lesson]);
  }
  return [...units.entries()];
}
