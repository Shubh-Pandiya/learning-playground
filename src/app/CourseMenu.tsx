import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Check, ChevronDown, Menu, X } from 'lucide-react';
import { cn } from '@/shared/cn';
import { allModules, tracks, type ModuleDef, type TrackDef } from './modules';

type OpenMenu = TrackDef['id'] | 'mobile' | null;

function CourseLink({ course, exact, onNavigate }: { course: Pick<ModuleDef, 'path' | 'title' | 'icon'>; exact?: boolean; onNavigate: () => void }) {
  return <NavLink to={course.path} end={exact} onClick={onNavigate} className={({ isActive }) => cn(
    'flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors',
    isActive ? 'border-accent/30 bg-accent/10 text-accent' : 'border-transparent text-ink hover:border-line hover:bg-surface',
  )}>{({ isActive }) => <>
    <span aria-hidden className="shrink-0 opacity-70">{course.icon}</span>
    <span className="min-w-0 flex-1 leading-snug">{course.title}</span>
    {isActive && <Check size={16} className="shrink-0" aria-hidden />}
  </>}</NavLink>;
}

function CourseLinks({ track, pathname, onNavigate }: { track: TrackDef; pathname: string; onNavigate: () => void }) {
  return track.modules.map((course) => <li key={course.id}>
    <CourseLink course={course} exact={course.menuPages?.some((page) => pathname.replace(/\/$/, '') === page.path)} onNavigate={onNavigate} />
    {course.menuPages?.length ? <ul className="ml-5 space-y-1 border-l border-line pl-2">
      {course.menuPages.map((page) => <li key={page.path}><CourseLink course={page} onNavigate={onNavigate} /></li>)}
    </ul> : null}
  </li>);
}

/** Category dropdowns on wide screens; a hamburger with collapsible categories below `lg`. */
export function CourseMenu() {
  const { pathname, search } = useLocation();
  const active = allModules.find((m) => pathname === m.path || pathname.startsWith(`${m.path}/`));
  const activeTrack = tracks.find((t) => t.modules.some((m) => m.id === active?.id));
  const [open, setOpen] = useState<OpenMenu>(null);
  const [expanded, setExpanded] = useState<Set<TrackDef['id']>>(new Set());
  const root = useRef<HTMLDivElement>(null);
  const triggers = useRef(new Map<Exclude<OpenMenu, null>, HTMLButtonElement | null>());

  useEffect(() => setOpen(null), [pathname, search]);
  useEffect(() => {
    if (open === 'mobile') setExpanded(new Set(activeTrack ? [activeTrack.id] : tracks.map((t) => t.id)));
  }, [open, activeTrack]);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(null);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  const close = () => setOpen(null);
  const openAndFocusFirst = (id: Exclude<OpenMenu, null>, event: ReactKeyboardEvent) => {
    if (event.key !== 'ArrowDown') return;
    event.preventDefault();
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`course-menu-${id}`)?.querySelector<HTMLElement>('a,button')?.focus());
  };

  return <div ref={root} className="min-w-0"
    onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(null);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.preventDefault();
        event.stopPropagation();
        triggers.current.get(open)?.focus();
        setOpen(null);
      }
    }}>
    <nav aria-label="Course categories" className="hidden items-center gap-1 lg:flex">
      {tracks.map((track) => {
        const isOpen = open === track.id, current = activeTrack?.id === track.id;
        return <div key={track.id} className="relative">
          <button ref={(el) => { triggers.current.set(track.id, el); }} type="button"
            aria-expanded={isOpen} aria-controls={`course-menu-${track.id}`}
            aria-label={current && active ? `${track.navLabel}, current course: ${active.short}` : track.navLabel}
            onClick={() => setOpen(isOpen ? null : track.id)}
            onKeyDown={(event) => openAndFocusFirst(track.id, event)}
            className={cn('inline-flex h-10 items-center gap-1 whitespace-nowrap rounded-lg px-3 font-mono text-xs transition-colors',
              isOpen ? 'bg-accent/10 text-accent' : current ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5 hover:text-ink')}>
            {track.navLabel}
            <ChevronDown size={14} aria-hidden className={cn('shrink-0 transition-transform motion-reduce:transition-none', isOpen && 'rotate-180')} />
          </button>
          {isOpen && <div id={`course-menu-${track.id}`} role="region" aria-label={`${track.title} courses`}
            className="absolute left-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-line bg-paper p-2 shadow-lift">
            <p className="eyebrow px-3 pb-1 pt-2">{track.title}</p>
            <ul className="space-y-1"><CourseLinks track={track} pathname={pathname} onNavigate={close} /></ul>
          </div>}
        </div>;
      })}
    </nav>

    <div className="lg:hidden">
      <button ref={(el) => { triggers.current.set('mobile', el); }} type="button"
        aria-expanded={open === 'mobile'} aria-controls="course-menu-mobile"
        aria-label={active ? `Courses menu, current course: ${active.short}` : 'Courses menu'}
        onClick={() => setOpen(open === 'mobile' ? null : 'mobile')}
        onKeyDown={(event) => openAndFocusFirst('mobile', event)}
        className={cn('inline-flex h-10 items-center gap-1.5 rounded-lg border px-2 font-mono text-xs transition-colors sm:px-3',
          open === 'mobile' ? 'border-accent bg-accent/10 text-accent' : 'border-line bg-surface hover:border-accent')}>
        {open === 'mobile' ? <X size={16} aria-hidden /> : <Menu size={16} aria-hidden />}
        <span>Courses</span>
        {active && <span className="ml-1 hidden max-w-28 truncate border-l border-current/20 pl-2 sm:inline">{active.short}</span>}
      </button>
      {open === 'mobile' && <nav id="course-menu-mobile" aria-label="Courses"
        className="absolute inset-x-3 top-full z-50 mt-2 max-h-[calc(100svh-5rem)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-paper p-2 shadow-lift sm:inset-x-5">
        {tracks.map((track) => {
          const isExpanded = expanded.has(track.id);
          return <section key={track.id} className="border-b border-line/70 last:border-b-0">
            <h2>
              <button type="button" aria-expanded={isExpanded} aria-controls={`course-group-${track.id}`}
                onClick={() => setExpanded((prev) => {
                  const next = new Set(prev);
                  if (next.has(track.id)) next.delete(track.id); else next.add(track.id);
                  return next;
                })}
                className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 text-left font-mono text-xs uppercase tracking-wider text-muted hover:bg-ink/5 hover:text-ink">
                <span className="min-w-0 truncate">{track.navLabel}{activeTrack?.id === track.id && <span className="ml-2 normal-case tracking-normal text-accent">· current</span>}</span>
                <span className="flex shrink-0 items-center gap-2"><span className="normal-case tracking-normal">{track.modules.length}</span>
                  <ChevronDown size={14} aria-hidden className={cn('transition-transform motion-reduce:transition-none', isExpanded && 'rotate-180')} /></span>
              </button>
            </h2>
            {isExpanded && <ul id={`course-group-${track.id}`} className="space-y-1 pb-2">
              <CourseLinks track={track} pathname={pathname} onNavigate={close} />
            </ul>}
          </section>;
        })}
      </nav>}
    </div>
  </div>;
}
