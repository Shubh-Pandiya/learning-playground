import type { ProgressSummary } from '@/shared/progress';
import { LESSONS, lessonPath } from './curriculum.ts';
import { nextLesson, revisionPlan, revisionSchedule, type Progress } from './schedule.ts';

export function courseSummary(p: Progress, now = Date.now()): ProgressSummary {
  const next = nextLesson(p), rev = revisionPlan(p, now);
  return {
    completed: LESSONS.filter((l) => p.units[l.id]?.learnedAt !== undefined).length,
    total: LESSONS.length, unit: 'lessons', dueForReview: rev.total,
    resume: next ? { label: next.title, path: lessonPath(next.id) } : { label: 'DDIA revision', path: '/ddia/review' },
    reviews: rev.items.map((r) => ({ label: `Revise: ${r.lesson.title}`, path: lessonPath(r.lesson.id, true), kind: 'review', minutes: 5, detail: r.reason })),
    schedule: revisionSchedule(p),
    nextSteps: next ? [{ label: `Learn: ${next.title}`, path: lessonPath(next.id), kind: 'learn', minutes: 15, detail: `DDIA chapter ${next.chapter}` }] : [],
  };
}
