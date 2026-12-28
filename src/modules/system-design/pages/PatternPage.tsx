import { useEffect } from 'react';
import { Link, NavLink, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, Footprints, GraduationCap, Hammer, Trophy } from 'lucide-react';
import { cn } from '@/shared/cn';
import { PATTERNS, getPattern } from '../data/patterns';
import { useSd, type Mode } from '../store';
import { SeniorView } from '../senior/SeniorView';
import { Learn } from './Learn';
import { Workbench } from './Workbench';
import { NotFound } from './NotFound';

type PageMode = Mode | 'senior';

const MODES: { m: PageMode; label: string; icon: typeof Hammer; hint: string }[] = [
  { m: 'learn', label: 'Learn', icon: Footprints, hint: 'Guided, narrated walkthrough' },
  { m: 'build', label: 'Build', icon: Hammer, hint: 'Design it yourself' },
  { m: 'challenge', label: 'Challenge', icon: Trophy, hint: 'Same pattern, new problem' },
  { m: 'senior', label: 'Senior', icon: GraduationCap, hint: 'SDE-3 layer: variants, decisions, failures, numbers, interview' },
];

export function PatternPage() {
  const { id, mode: rawMode } = useParams();
  const p = getPattern(id);
  const mode: PageMode = rawMode === 'build' || rawMode === 'challenge' || rawMode === 'senior' ? rawMode : 'learn';
  const visit = useSd((s) => s.visit);
  const prog = useSd((s) => (id ? s.patterns[id] : undefined));

  useEffect(() => {
    if (p && mode !== 'senior') visit(p.id, mode);
  }, [p, mode, visit]);

  if (!p) return <NotFound noun="Pattern" id={id ?? ''} section="pattern" />;
  if (rawMode && rawMode !== mode)
    return (
      <NotFound
        noun="Pattern mode"
        id={`${p.id}/${rawMode}`}
        query={rawMode}
        candidates={MODES.map(({ m, label }) => ({ id: m, title: `${p.title} · ${label}`, to: `/system-design/p/${p.id}/${m}` }))}
      />
    );

  const idx = PATTERNS.indexOf(p);
  const prev = PATTERNS[idx - 1];
  const next = PATTERNS[idx + 1];
  const done: Record<PageMode, boolean> = { learn: !!prog?.guidedDone, build: !!prog?.buildSolved, challenge: !!prog?.challengeSolved, senior: false };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-line bg-paper px-3 py-1.5 lg:h-12 lg:flex-nowrap lg:py-0">
        <Link to="/system-design" className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wider text-faint hover:text-ink">
          <ArrowLeft size={13} /> Patterns
        </Link>
        <span className="h-5 w-px bg-line" />
        <div className="flex min-w-0 items-center gap-1">
          {prev && (
            <Link to={`/system-design/p/${prev.id}/${mode}`} title={prev.title} className="rounded p-0.5 text-faint hover:bg-ink/5 hover:text-ink">
              <ChevronLeft size={15} />
            </Link>
          )}
          <h1 className="truncate font-mono text-[14px] font-semibold tracking-normal">
            <span className="text-faint">#{String(p.num).padStart(2, '0')}</span> {p.title}
          </h1>
          {next && (
            <Link to={`/system-design/p/${next.id}/${mode}`} title={next.title} className="rounded p-0.5 text-faint hover:bg-ink/5 hover:text-ink">
              <ChevronRight size={15} />
            </Link>
          )}
        </div>
        <nav className="ml-auto flex max-w-full overflow-x-auto rounded-lg border border-line bg-surface p-0.5">
          {MODES.map(({ m, label, icon: Icon, hint }) => (
            <NavLink
              key={m}
              to={`/system-design/p/${p.id}/${m}`}
              title={hint}
              className={cn(
                'flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 font-mono text-[12px] transition lg:py-1',
                mode === m ? 'bg-ink text-paper' : 'text-muted hover:text-ink',
              )}
            >
              <Icon size={13} /> {label}
              {done[m] && <CheckCircle2 size={12} className={mode === m ? 'text-paper' : 'text-ok'} />}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="min-h-0 flex-1">
        {mode === 'senior' ? <SeniorView key={p.id} pattern={p} /> : mode === 'learn' ? <Learn key={p.id} pattern={p} /> : <Workbench key={`${p.id}:${mode}`} pattern={p} mode={mode} />}
      </div>
    </div>
  );
}
