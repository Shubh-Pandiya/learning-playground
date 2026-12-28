import { ChevronDown } from 'lucide-react';
import { tracks, type ModuleDef } from '../modules';
import { STUDY_GOALS } from '../onboarding';
import { useStudySelection } from '../studySelection';

export function StudyCoursePicker({ modules, onChangeGoal }: { modules: ModuleDef[]; onChangeGoal: () => void }) {
  const goalId = useStudySelection((s) => s.goal);
  const goal = STUDY_GOALS.find((g) => g.id === goalId);
  const minutes = useStudySelection((s) => s.dailyMinutes);
  const toggleCourses = useStudySelection((s) => s.toggleCourses);
  const selectAll = useStudySelection((s) => s.selectAll);
  const clear = useStudySelection((s) => s.clear);
  const selectedIds = new Set(modules.map(({ id }) => id));

  return (
    <details className="group border-b border-line px-5">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm [&::-webkit-details-marker]:hidden">
        <span className="font-medium text-accent">Choose study courses</span>
        <span className="flex items-center gap-2 text-xs text-muted">
          {modules.length} selected
          <ChevronDown size={16} aria-hidden="true" className="group-open:rotate-180" />
        </span>
      </summary>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Pick whole categories or individual courses. Only your picks feed this plan; all courses stay available.
        Your selection is saved in this browser.
        {goal && ` Goal: ${goal.label}${minutes ? `, ${minutes} min a day` : ''}.`}
      </p>
      <div className="mt-2 flex flex-wrap gap-x-4 text-sm">
        <button type="button" className="min-h-11 text-accent hover:underline" onClick={onChangeGoal}>Change goal</button>
        <button type="button" className="min-h-11 text-accent hover:underline" onClick={selectAll}>Select all</button>
        <button type="button" className="min-h-11 text-accent hover:underline" onClick={clear}>Clear selection</button>
      </div>
      <div className="grid gap-3 pb-4 sm:grid-cols-2">
        {tracks.map((track) => {
          const ids = track.modules.map(({ id }) => id);
          const all = ids.every((id) => selectedIds.has(id));
          const some = ids.some((id) => selectedIds.has(id));
          return (
            <div key={track.id} role="group" aria-labelledby={`study-track-${track.id}`} className="min-w-0 rounded-lg border border-line px-3">
              <label className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-line py-2 text-sm font-medium">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-accent"
                  checked={all}
                  ref={(input) => { if (input) input.indeterminate = some && !all; }}
                  onChange={() => toggleCourses(ids)}
                />
                <span id={`study-track-${track.id}`}>{track.navLabel}</span>
              </label>
              {track.modules.map(({ id, title }) => (
                <label key={id} className="flex min-h-11 cursor-pointer items-center gap-2 py-2 pl-3 text-sm text-muted">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-accent"
                    checked={selectedIds.has(id)}
                    onChange={() => toggleCourses([id])}
                  />
                  {title}
                </label>
              ))}
            </div>
          );
        })}
      </div>
    </details>
  );
}
