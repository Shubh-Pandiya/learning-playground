import { LESSONS, LOOP, lessonPath, type Step } from './curriculum.ts';
import { makeSchedule, type ReviewSchedule } from '../../shared/progress/reviewSchedule.ts';

const DAY = 86_400_000;
export const LADDER = [1, 3, 7, 21] as const;
/** A unit that finished the ladder comes back after this many idle days. */
export const REFRESH_DAYS = 42;
export interface Unit {
  steps: Step[];
  learnedAt?: number;
  lastActive?: number;
  due?: number;
  rung: number;
  lapses: number;
  gaps: string[];
}
export interface Progress {
  units: Record<string, Unit>;
  drafts: Record<string, string>;
  lastActive?: number;
}
export const emptyUnit = (): Unit => ({ steps: [], rung: 0, lapses: 0, gaps: [] });
export const emptyProgress = (): Progress => ({ units: {}, drafts: {} });

export function completeStep(unit: Unit, step: Step, now: number): Unit {
  const steps = [...new Set([...unit.steps, step])];
  const first = unit.learnedAt === undefined && LOOP.every((s) => steps.includes(s));
  return { ...unit, steps, lastActive: now, ...(first ? { learnedAt: now, due: now + DAY } : {}) };
}
export function recordReview(unit: Unit, pass: boolean, gaps: string[], now: number): Unit {
  if (unit.learnedAt === undefined) throw new Error('Complete the lesson activities before recording a spaced review.');
  const rung = pass ? Math.min(LADDER.length, unit.rung + 1) : unit.rung;
  const gap = rung < LADDER.length ? LADDER[rung] - LADDER[Math.max(0, rung - 1)] : 0;
  return {
    ...unit, rung, gaps, lastActive: now, lapses: unit.lapses + Number(!pass),
    due: !pass ? now + DAY : rung === LADDER.length ? undefined : Math.max(unit.learnedAt + LADDER[rung] * DAY, now + gap * DAY),
  };
}
export const nextLesson = (progress: Progress) => LESSONS.find((l) => progress.units[l.id]?.learnedAt === undefined);
export function revisionPlan(progress: Progress, now = Date.now()) {
  const latest = Math.max(progress.lastActive ?? 0, ...Object.values(progress.units).map((u) => u.lastActive ?? 0));
  const away = latest ? Math.max(0, Math.floor((now - latest) / DAY)) : 0;
  const cap = away >= 21 ? 8 : away >= 7 ? 6 : 5;
  const queue = LESSONS.flatMap((lesson, order) => {
    const unit = progress.units[lesson.id];
    if (unit?.learnedAt === undefined) return [];
    const idle = Math.max(0, Math.floor((now - (unit.lastActive ?? unit.learnedAt)) / DAY));
    const overdue = unit.due === undefined ? 0 : Math.max(0, Math.floor((now - unit.due) / DAY));
    const due = unit.due !== undefined && unit.due <= now;
    if (!due && !(unit.rung >= LADDER.length && idle >= REFRESH_DAYS)) return [];
    return [{
      lesson, order,
      priority: (due ? 100 : 60) + Math.min(60, due ? overdue : idle - REFRESH_DAYS) + Math.min(30, unit.lapses * 10) + Math.min(10, unit.gaps.length * 2),
      reason: [
        due ? `${overdue ? `${overdue} days overdue` : 'Spaced review due'}` : `${idle} days untouched`,
        ...(unit.lapses ? [`${unit.lapses} previous lapses`] : []),
        ...(unit.gaps.length ? [`Repair: ${unit.gaps.slice(0, 2).join(', ')}`] : []),
      ].join(' · '),
    }];
  }).sort((a, b) => b.priority - a.priority || a.order - b.order);
  const rest = queue.slice(0, cap), items: typeof rest = [];
  while (rest.length) {
    const i = rest.findIndex((r) => !items.length || r.lesson.chapter !== items[items.length - 1].lesson.chapter);
    items.push(...rest.splice(i < 0 ? 0 : i, 1));
  }
  return { away, cap, items, total: queue.length, more: Math.max(0, queue.length - cap) };
}
/**
 * Every learned unit's next revision time, matching `revisionPlan`: its spaced due date, or for a
 * unit that finished the ladder, REFRESH_DAYS after it was last touched (whichever comes first).
 */
export function revisionSchedule(progress: Progress): ReviewSchedule {
  return makeSchedule(LESSONS.flatMap((lesson) => {
    const unit = progress.units[lesson.id];
    if (unit?.learnedAt === undefined) return [];
    const spaced = unit.due ?? Infinity;
    const refresh = unit.rung >= LADDER.length ? (unit.lastActive ?? unit.learnedAt) + REFRESH_DAYS * DAY : Infinity;
    const due = Math.min(spaced, refresh);
    if (due === Infinity) return [];
    return [{
      label: `Revise: ${lesson.title}`, path: lessonPath(lesson.id, true), kind: 'review' as const, minutes: 5, due,
      detail: [
        spaced <= refresh ? 'Spaced review' : 'Long-term refresh',
        ...(unit.lapses ? [`${unit.lapses} previous lapses`] : []),
        ...(unit.gaps.length ? [`Repair: ${unit.gaps.slice(0, 2).join(', ')}`] : []),
      ].join(' · '),
    }];
  }));
}
export function checkMath(input: string, expected: number): boolean {
  return input.trim() !== '' && Number.isFinite(Number(input)) && Math.abs(Number(input) - expected) <= Math.max(0.001, Math.abs(expected) * 0.01);
}
