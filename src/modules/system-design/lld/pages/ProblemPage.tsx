import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpen, ChevronLeft, ChevronRight, Code2, Hammer, ListChecks, Microscope } from 'lucide-react';
import { cn } from '@/shared/cn';
import { LLD_PROBLEMS, lldProblem } from '../data/problems';
import { useLld } from '../store';
import { LldLearn } from './LldLearn';
import { LldBuild } from './LldBuild';
import { LldDeep } from './LldDeep';
import { LldApproach } from './LldApproach';
import { LldCode } from './LldCode';
import { LldNotFound } from '../ui/LldNotFound';

const MODES = [
  { id: 'learn', label: 'Learn', icon: BookOpen, title: 'Guided build with predictions' },
  { id: 'approach', label: 'Approach', icon: ListChecks, title: 'The interview framework: requirements → classes → relationships → patterns → concurrency → API' },
  { id: 'build', label: 'Build', icon: Hammer, title: 'Assemble the class diagram yourself' },
  { id: 'code', label: 'Code', icon: Code2, title: 'Java for each class, animated call flows, code review' },
  { id: 'deep', label: 'Deep dive', icon: Microscope, title: 'Extensions, concurrency, tradeoffs, interview' },
] as const;

export function ProblemPage() {
  const { id, mode = 'learn' } = useParams();
  const p = lldProblem(id ?? '');
  const prog = useLld((s) => (p ? s.problems[p.id] : undefined));
  const done = useLld((s) => s.done);
  const setLast = useLld((s) => s.setLast);
  const m = MODES.find((x) => x.id === mode) ?? MODES[0];
  const validMode = MODES.some((x) => x.id === mode);
  useEffect(() => {
    if (p && validMode) setLast(`/system-design/lld/p/${p.id}/${m.id}`, `${p.title} (${m.label.toLowerCase()})`);
  }, [p, m, validMode, setLast]);
  if (!p) return <LldNotFound noun="LLD problem" id={id ?? ''} section="problems" />;
  if (!validMode)
    return (
      <LldNotFound
        noun="Problem mode"
        id={`${p.id}/${mode}`}
        query={mode}
        candidates={MODES.map((x) => ({ id: x.id, title: `${p.title} · ${x.label}`, to: `/system-design/lld/p/${p.id}/${x.id}` }))}
      />
    );
  const idx = LLD_PROBLEMS.indexOf(p);
  const prev = LLD_PROBLEMS[idx - 1];
  const next = LLD_PROBLEMS[idx + 1];
  const doneOf = { learn: prog?.guidedDone, approach: done[`approach:${p.id}`], build: prog?.buildSolved, code: done[`code:${p.id}`], deep: prog?.deepDone };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-1.5">
        <div className="flex items-center gap-1">
          {prev ? (
            <Link to={`/system-design/lld/p/${prev.id}/${m.id}`} title={prev.title} className="rounded p-0.5 text-faint hover:bg-ink/5 hover:text-ink">
              <ChevronLeft size={16} />
            </Link>
          ) : (
            <span className="w-5" />
          )}
          <div className="min-w-0">
            <div className="font-mono text-[10px] text-faint">
              LLD #{String(p.num).padStart(2, '0')} · {p.level} · {p.minutes} min
            </div>
            <h1 className="font-mono text-[14px] font-semibold leading-tight">{p.title}</h1>
          </div>
          {next && (
            <Link to={`/system-design/lld/p/${next.id}/${m.id}`} title={next.title} className="rounded p-0.5 text-faint hover:bg-ink/5 hover:text-ink">
              <ChevronRight size={16} />
            </Link>
          )}
        </div>
        <div className="flex max-w-full overflow-x-auto rounded-lg border border-line bg-sunken/60 p-0.5">
          {MODES.map(({ id: mid, label, icon: Icon, title }) => (
            <Link
              key={mid}
              to={`/system-design/lld/p/${p.id}/${mid}`}
              title={title}
              className={cn('flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 font-mono text-[11.5px] transition', mid === m.id ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}
            >
              <Icon size={12} /> {label}
              {doneOf[mid] && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-ok" />}
            </Link>
          ))}
        </div>
        <p className="hidden min-w-0 flex-1 truncate text-[12px] text-muted lg:block">{p.tagline}</p>
      </div>
      <div className="min-h-0 flex-1">
        {m.id === 'learn' && <LldLearn key={p.id} p={p} />}
        {m.id === 'approach' && <LldApproach key={p.id} p={p} />}
        {m.id === 'build' && <LldBuild key={p.id} p={p} />}
        {m.id === 'code' && <LldCode key={p.id} p={p} />}
        {m.id === 'deep' && <LldDeep key={p.id} p={p} />}
      </div>
    </div>
  );
}
