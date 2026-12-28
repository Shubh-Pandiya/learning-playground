import { useEffect } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { Settings, Terminal } from 'lucide-react';
import { cn } from '@/shared/cn';
import { ThemeToggle } from '@/shared/ui';
import { checkPersistentStorage, hasLearningProgress, requestPersistentStorage } from '@/shared/progress';
import { BackupReminder } from './BackupReminder';
import { CloudMenu } from './CloudMenu';
import { ProgressMenu } from './ProgressMenu';
import { CourseMenu } from './CourseMenu';
import { useActivity } from './today';
import { UpdateIndicator } from './UpdateIndicator';

/**
 * Header is fixed at h-14 (3.5rem). Full-height module views can use
 * `h-[calc(100vh-var(--header-h))]`.
 */
export function AppLayout() {
  const touch = useActivity((s) => s.touch);
  useEffect(() => {
    touch();
    const onFocus = () => touch();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [touch]);
  useEffect(() => {
    // Ask the browser not to evict saved progress (only once there is some, so first visits never see a prompt).
    void (hasLearningProgress() ? requestPersistentStorage() : checkPersistentStorage());
  }, []);

  return (
    <div className="study-shell flex min-h-screen flex-col [--header-h:3.5rem]">
      <header className="study-toolbar sticky top-0 z-40 h-14 border-b border-line">
        <div className="mx-auto flex h-full max-w-[1600px] items-center gap-2 px-3 sm:gap-4 sm:px-5">
          <Link to="/" aria-label="Learning Playground home" className="flex min-w-0 items-center gap-2 rounded-md font-mono text-sm font-semibold tracking-tight">
            <Terminal size={26} aria-hidden className="hidden shrink-0 rounded-md bg-accent p-1 text-accent-ink sm:block" />
            <span className="truncate"><span className="hidden sm:inline">learning</span><span className="text-accent">/</span>playground</span>
          </Link>
          <nav aria-label="Primary" className="hidden sm:block">
            <NavLink to="/" end className={({ isActive }) => cn('rounded-lg px-3 py-2 font-mono text-xs', isActive ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5 hover:text-ink')}>Home</NavLink>
          </nav>
          <CourseMenu />
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <ProgressMenu />
            <UpdateIndicator />
            <CloudMenu />
            <NavLink
              to="/settings"
              aria-label="Settings"
              title="Settings · export / import progress"
              className={({ isActive }) =>
                cn(
                  'inline-flex h-10 w-10 items-center justify-center rounded transition-colors md:h-8 md:w-8',
                  isActive ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5 hover:text-ink',
                )
              }
            >
              <Settings size={16} />
            </NavLink>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <BackupReminder />
    </div>
  );
}
