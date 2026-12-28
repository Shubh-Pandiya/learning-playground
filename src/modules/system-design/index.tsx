import { Component, Suspense, lazy, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Boxes, Network } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button } from '@/shared/ui';
import { useSdReport } from './store';
import { Home } from './pages/Home';
import { Method } from './pages/Method';
import { PatternPage } from './pages/PatternPage';
import { Review } from './pages/Review';
import { Inside } from './pages/Inside';
import { Practice } from './pages/Practice';
import { DesignReview } from './pages/DesignReview';
import { Incident } from './pages/Incident';
import { Adr } from './pages/Adr';
import { NotFound } from './pages/NotFound';

const Lld = lazy(() => import('./lld'));
const StudyPath = lazy(() => import('./path/pages'));

const HLD_LINKS = [
  { to: '/system-design/path', label: 'Study path' },
  { to: '/system-design/path/rate-limiting/token-bucket', label: 'Rate limiting' },
  { to: '/system-design', label: 'Patterns', end: true },
  { to: '/system-design/inside', label: 'Components' },
  { to: '/system-design/practice', label: 'Judgment' },
  { to: '/system-design/review', label: 'Review' },
  { to: '/system-design/method', label: 'Method' },
];
const LLD_LINKS = [
  { to: '/system-design/lld', label: 'Problems', end: true },
  { to: '/system-design/lld/uml', label: 'UML' },
  { to: '/system-design/lld/solid', label: 'SOLID' },
  { to: '/system-design/lld/patterns', label: 'Design patterns' },
  { to: '/system-design/lld/concurrency', label: 'Concurrency & state' },
  { to: '/system-design/lld/review', label: 'Review' },
];

/** HLD (distributed architecture) vs LLD (classes, patterns, concurrency) switch plus per-track links. */
function TrackBar() {
  const { pathname } = useLocation();
  const lld = pathname.startsWith('/system-design/lld');
  const links = lld ? LLD_LINKS : HLD_LINKS;
  return (
    <nav className="flex h-[38px] shrink-0 items-center gap-3 overflow-x-auto border-b border-line bg-paper/90 px-4 backdrop-blur">
      <div className="flex shrink-0 rounded-lg border border-line bg-sunken/60 p-0.5 font-mono text-[11px] font-semibold">
        {[
          { to: '/system-design', on: !lld, label: 'HLD', icon: Network, title: 'High-level design: distributed components, scale, failure' },
          { to: '/system-design/lld', on: lld, label: 'LLD', icon: Boxes, title: 'Low-level design: classes, SOLID, design patterns, concurrency' },
        ].map(({ to, on, label, icon: Icon, title }) => (
          <NavLink key={label} to={to} title={title} className={cn('flex items-center gap-1 rounded-md px-2.5 py-1 transition', on ? 'bg-surface text-ink shadow-sm' : 'text-faint hover:text-ink')}>
            <Icon size={12} /> {label}
          </NavLink>
        ))}
      </div>
      <div className="flex min-w-0 items-center gap-0.5">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) => cn('whitespace-nowrap rounded-md px-2 py-1 font-mono text-[11.5px] transition', isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-ink/5 hover:text-ink')}
          >
            {l.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-xl px-6 py-20 text-center">
        <p className="eyebrow">System design playground</p>
        <h1 className="mt-2 font-mono text-xl font-semibold">Something broke on this screen</h1>
        <p className="mt-2 font-mono text-[12px] text-bad">{this.state.error.message}</p>
        <Button className="mt-4" onClick={() => this.setState({ error: undefined })}>
          Try again
        </Button>
      </div>
    );
  }
}

export default function SystemDesignModule() {
  useSdReport();
  return (
    <div className="flex app-fill flex-col">
      <TrackBar />
      <div className="min-h-0 flex-1">
      <Boundary>
        <Routes>
          <Route
            path="lld/*"
            element={
              <Suspense fallback={<div className="p-8 font-mono text-[12px] text-faint">Loading LLD track…</div>}>
                <Lld />
              </Suspense>
            }
          />
          <Route
            path="path/*"
            element={
              <Suspense fallback={<div className="p-8 font-mono text-[12px] text-faint">Loading study path…</div>}>
                <StudyPath />
              </Suspense>
            }
          />
          <Route index element={<Home />} />
          <Route path="review" element={<Review />} />
          <Route path="method" element={<Method />} />
          <Route path="inside" element={<Inside />} />
          <Route path="inside/:kind" element={<Inside />} />
          <Route path="practice" element={<Practice />} />
          <Route path="practice/review/:id" element={<DesignReview />} />
          <Route path="practice/incident/:id" element={<Incident />} />
          <Route path="practice/adr/:id" element={<Adr />} />
          <Route path="p/:id" element={<PatternPage />} />
          <Route path="p/:id/:mode" element={<PatternPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Boundary>
      </div>
    </div>
  );
}
