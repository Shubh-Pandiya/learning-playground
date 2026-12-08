import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { BookOpen, Check, ChevronDown } from 'lucide-react';
import { cn } from '@/shared/cn';
import { allModules, tracks } from './modules';

export function CourseMenu() {
  const { pathname, search } = useLocation();
  const active = allModules.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`));
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLElement>(null);

  useEffect(() => setOpen(false), [pathname, search]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return <div ref={root} className="shrink-0"
    onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
    <button ref={trigger} type="button" aria-expanded={open} aria-controls="course-navigation"
      aria-label={active ? `Courses, current course: ${active.short}` : 'Courses'}
      onClick={() => setOpen((value) => !value)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setOpen(true);
          requestAnimationFrame(() => panel.current?.querySelector('a')?.focus());
        }
      }}
      className={cn('inline-flex h-10 items-center gap-1.5 rounded-lg border px-2 font-mono text-xs transition-colors sm:px-3',
        open ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface hover:border-accent')}>
      <BookOpen size={16} aria-hidden /><span>Courses</span>
      {active && <span className="ml-1 hidden max-w-36 truncate border-l border-current/20 pl-2 sm:inline">{active.short}</span>}
      <ChevronDown size={14} aria-hidden className={cn('shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} />
    </button>
    {open && <nav ref={panel} id="course-navigation" aria-label="Courses"
      className="absolute inset-x-3 top-full z-50 mx-auto mt-2 max-h-[calc(100svh-5rem)] max-w-6xl overflow-y-auto overscroll-contain rounded-xl border border-line bg-paper p-4 shadow-lift sm:inset-x-5 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <p className="font-mono text-sm font-semibold">Explore courses</p>
        <span className="text-xs text-muted">{allModules.length} courses · progress saved as you learn</span>
      </div>
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-[0.9fr_1.3fr_1.2fr_1fr]">{tracks.map((track) => <section key={track.id} aria-labelledby={`courses-${track.id}`}>
        <h2 id={`courses-${track.id}`} className="eyebrow mb-2">{track.title}</h2>
        <ul className="space-y-1">{track.modules.map((course) => <li key={course.id}>
          <NavLink to={course.path} onClick={() => setOpen(false)} className={({ isActive }) => cn(
            'flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
            isActive ? 'border-accent/30 bg-accent/10 text-accent' : 'border-transparent text-ink hover:border-line hover:bg-surface',
          )}>
            <span aria-hidden className="shrink-0 opacity-70">{course.icon}</span>
            <span className="min-w-0 flex-1 leading-snug">{course.title}</span>
            {active?.id === course.id && <Check size={16} className="shrink-0" aria-label="Current course" />}
          </NavLink>
        </li>)}</ul>
      </section>)}</div>
    </nav>}
  </div>;
}
