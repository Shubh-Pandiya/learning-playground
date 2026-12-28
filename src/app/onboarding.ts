import type { ModuleId, ProgressSummary } from '@/shared/progress';

export type StudyGoal = 'interview' | 'job' | 'deep';
export type DailyMinutes = 15 | 30 | 60;

export const STUDY_GOALS: readonly { id: StudyGoal; label: string; hint: string; courses: readonly ModuleId[] }[] = [
  { id: 'interview', label: 'Interview prep', hint: 'Patterns, system design and backend fundamentals', courses: ['dsa', 'system-design', 'backend'] },
  { id: 'job', label: 'Job skills', hint: 'Build and run production backends day to day', courses: ['backend', 'java-spring', 'databases', 'ai'] },
  { id: 'deep', label: 'Deep understanding', hint: 'How data systems really work inside', courses: ['ddia', 'databases', 'system-design', 'kafka'] },
];

export const DAILY_MINUTES: readonly DailyMinutes[] = [15, 30, 60];

export function goalCourses(goal: StudyGoal): ModuleId[] {
  return [...(STUDY_GOALS.find((g) => g.id === goal)?.courses ?? [])];
}

export interface OnboardingInput {
  /** The study-courses store's flag (set by finishing or skipping onboarding). */
  onboarded: boolean;
  /** The saved study selection; `null` is the untouched default. */
  courseIds: readonly ModuleId[] | null;
  summaries: Partial<Record<ModuleId, ProgressSummary>>;
  /** Streak history (`lp:app:activity` days) and today's ticked plan items. */
  activityDays: readonly string[];
  doneToday: readonly string[];
}

/**
 * A returning learner already has something: a finished/skipped onboarding, a saved course
 * selection, course progress (completed items or scheduled reviews) or streak history.
 */
export function isReturningLearner(i: OnboardingInput): boolean {
  if (i.onboarded || i.courseIds !== null) return true;
  if (i.activityDays.length > 0 || i.doneToday.length > 0) return true;
  return Object.values(i.summaries).some((s) => !!s && (s.completed > 0 || (s.schedule?.at.length ?? 0) > 0));
}

/** First-run onboarding shows only to a brand-new visitor who hasn't dismissed it. */
export const shouldShowOnboarding = (i: OnboardingInput): boolean => !isReturningLearner(i);
