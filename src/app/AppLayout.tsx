import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { Menu, Settings, X } from 'lucide-react';
import { cn } from '@/shared/cn';
import { ThemeToggle } from '@/shared/ui';
import { checkPersistentStorage, hasLearningProgress, requestPersistentStorage } from '@/shared/progress';
import { BackupReminder } from './BackupReminder';
import { CloudMenu } from './CloudMenu';
import { ProgressMenu } from './ProgressMenu';
import { tracks } from './modules';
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

  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="flex min-h-screen flex-col [--header-h:3.5rem]">
      <header className="sticky top-0 z-40 h-14 border-b border-line/70 bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-full max-w-[1600px] items-center gap-3 px-3 sm:px-5 md:gap-6">
          <button
            type="button"
            className="-ml-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded text-muted hover:bg-ink/5 hover:text-ink md:hidden"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((o) => !o)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link to="/" className="min-w-0 truncate font-mono text-sm font-semibold tracking-tight">
            learning<span className="text-accent">/</span>playground
          </Link>
          <nav className="hidden min-w-0 items-center gap-1 overflow-x-auto md:flex">
            {tracks.map((t, ti) => (
              <div key={t.id} className="flex shrink-0 items-center gap-1">
                {ti > 0 && <span className="mx-1.5 h-4 w-px bg-line" aria-hidden />}
                <span className="eyebrow mr-0.5 hidden !text-[10px] !text-faint xl:inline">{t.title}</span>
                {t.modules.map((m) => (
                  <NavLink
                    key={m.id}
                    to={m.path}
                    className={({ isActive }) =>
                      cn(
                        'whitespace-nowrap rounded px-2.5 py-1 font-mono text-xs transition-colors',
                        isActive ? 'bg-ink text-paper' : 'text-muted hover:bg-ink/5 hover:text-ink',
                      )
                    }
                  >
                    {m.short}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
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
        {menuOpen && (
          <>
            <div className="fixed inset-0 top-14 z-40 bg-ink/20 md:hidden" aria-hidden onClick={() => setMenuOpen(false)} />
            <nav
              id="mobile-nav"
              aria-label="Modules"
              className="absolute inset-x-0 top-14 z-50 max-h-[calc(100svh-3.5rem)] overflow-y-auto border-b border-line bg-paper px-3 pb-4 pt-2 shadow-lift md:hidden"
            >
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  cn('flex min-h-11 items-center rounded px-3 font-mono text-sm', isActive ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5')
                }
              >
                Home
              </NavLink>
              {tracks.map((t) => (
                <div key={t.id} className="mt-3">
                  <div className="eyebrow px-3 pb-1">{t.title}</div>
                  {t.modules.map((m) => (
                    <NavLink
                      key={m.id}
                      to={m.path}
                      className={({ isActive }) =>
                        cn(
                          'flex min-h-11 items-center gap-3 rounded px-3 font-mono text-sm',
                          isActive ? 'bg-ink text-paper' : 'text-ink hover:bg-ink/5',
                        )
                      }
                    >
                      <span className="shrink-0 opacity-70">{m.icon}</span>
                      <span className="truncate">{m.title}</span>
                    </NavLink>
                  ))}
                </div>
              ))}
            </nav>
          </>
        )}
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <BackupReminder />
    </div>
  );
}
