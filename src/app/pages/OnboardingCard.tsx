import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { ModuleId } from '@/shared/progress';
import { Button, Card } from '@/shared/ui';
import { allModules } from '../modules';
import { DAILY_MINUTES, goalCourses, STUDY_GOALS, type DailyMinutes, type StudyGoal } from '../onboarding';
import { useStudySelection } from '../studySelection';

/**
 * Inline, skippable first-run setup: goal, minutes per day and courses. Saving writes the study
 * selection the Today plan already uses. `reopened` is the "Change goal" flow from the plan.
 */
export function OnboardingCard({ reopened = false, onDone }: { reopened?: boolean; onDone: () => void }) {
  const saved = useStudySelection();
  const id = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [goal, setGoal] = useState<StudyGoal | null>(saved.goal);
  const [minutes, setMinutes] = useState<DailyMinutes>(saved.dailyMinutes ?? 30);
  const [courses, setCourses] = useState<ModuleId[]>(() =>
    reopened ? (saved.courseIds ?? allModules.map((m) => m.id)) : saved.goal ? goalCourses(saved.goal) : [],
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (reopened) headingRef.current?.focus();
  }, [reopened]);

  const pickGoal = (g: StudyGoal) => {
    setGoal(g);
    setCourses(goalCourses(g));
    setError('');
  };
  const toggleCourse = (c: ModuleId) => {
    setCourses((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]));
    setError('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!goal) return setError('Choose a goal to build your plan.');
    if (courses.length === 0) return setError('Pick at least one course.');
    saved.completeOnboarding({ goal, dailyMinutes: minutes, courseIds: courses });
    onDone();
  };
  const skip = () => {
    if (!reopened) saved.skipOnboarding();
    onDone();
  };

  const legend = 'font-mono text-[11px] uppercase tracking-wider text-muted';
  const option =
    'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent';

  return (
    <Card padded={false} className="overflow-hidden">
      <section aria-labelledby={`${id}-title`} className="px-5 py-5 sm:px-6">
        <p className="eyebrow">{reopened ? 'your goal' : 'new here? · 3 quick questions'}</p>
        <h2 id={`${id}-title`} ref={headingRef} tabIndex={-1} className="mt-1 text-lg font-semibold focus:outline-none">
          {reopened ? 'Change your goal' : 'Set up your daily plan'}
        </h2>
        <p className="mt-1 text-sm text-muted">
          Your answers pick the courses in Today’s plan. You can change them any time{reopened ? '' : ', or skip and keep the default mix'}.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-5" noValidate>
          <fieldset>
            <legend className={legend}>1 · What is your goal?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {STUDY_GOALS.map((g) => (
                <label key={g.id} className={option}>
                  <input type="radio" name={`${id}-goal`} className="size-4 shrink-0 accent-accent" checked={goal === g.id} onChange={() => pickGoal(g.id)} />
                  <span>
                    <span className="block font-medium text-ink">{g.label}</span>
                    <span className="block text-xs text-muted">{g.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={legend}>2 · Minutes per day</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {DAILY_MINUTES.map((m) => (
                <label key={m} className={option}>
                  <input type="radio" name={`${id}-minutes`} className="size-4 shrink-0 accent-accent" checked={minutes === m} onChange={() => setMinutes(m)} />
                  {m} min
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className={legend}>3 · Courses {goal ? '(pre-checked for your goal)' : ''}</legend>
            <div className="mt-2 grid grid-cols-2 gap-x-3 sm:grid-cols-3 lg:grid-cols-4">
              {allModules.map((m) => (
                <label key={m.id} className="flex min-h-11 cursor-pointer items-center gap-2 py-1 text-sm text-muted">
                  <input type="checkbox" className="size-4 shrink-0 accent-accent" checked={courses.includes(m.id)} onChange={() => toggleCourse(m.id)} />
                  <span>
                    <span className="sm:hidden">{m.short}</span>
                    <span className="hidden sm:inline">{m.title}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <p role="alert" className="min-h-[1.25rem] text-sm text-bad">
            {error}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" size="lg">
              {reopened ? 'Save goal' : 'Build my plan'}
            </Button>
            <Button type="button" variant="ghost" size="lg" onClick={skip}>
              {reopened ? 'Cancel' : 'Skip for now'}
            </Button>
          </div>
        </form>
      </section>
    </Card>
  );
}
