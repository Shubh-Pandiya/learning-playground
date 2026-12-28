import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useReportProgress } from '@/shared/progress';
import { done, nextStep, revisionPlan, revisionSchedule, ROADMAP, stepPath } from './schedule';
import { useBackend } from './store';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { Lesson } from './pages/Lesson';
import { Design } from './pages/Design';
import { Gaps, Labs, Mixed, Resources } from './pages/Extras';

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error('Backend course screen failed', error); }
  componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  render() {
    return this.state.error ? <div className="p-6"><h1 className="font-mono text-lg">Backend screen could not load</h1><p role="alert" className="mt-2 text-sm text-warn">{this.state.error.message}</p><button className="mt-3 text-accent underline" onClick={() => this.setState({ error: undefined })}>Try again</button></div> : this.props.children;
  }
}
export function ProgressReporter() {
  const p = useBackend((s) => s.progress);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const refresh = () => setNow(Date.now()); const timer = window.setInterval(refresh, 60000); window.addEventListener('focus', refresh); return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh); }; }, []);
  const summary = useMemo(() => {
    const next = nextStep(p), rev = revisionPlan(p, now);
    return {
      completed: ROADMAP.filter((s) => done(s, p)).length, total: ROADMAP.length, unit: 'steps', dueForReview: rev.total,
      resume: next ? { label: next.title, path: stepPath(next) } : { label: 'Backend revision', path: '/backend' },
      reviews: rev.items.map((r) => ({ label: `Revise: ${ROADMAP.find((s) => s.id === r.id)?.title}`, path: `${stepPath(r)}${r.review ? '?review=1' : ''}`, kind: 'review' as const, minutes: r.kind === 'design' ? 35 : 5, detail: r.reason.join(' / ') })),
      schedule: revisionSchedule(p),
      nextSteps: next ? [{ label: `Learn: ${next.title}`, path: stepPath(next), kind: 'learn' as const, minutes: next.kind === 'design' ? 35 : 15, detail: 'Self-paced senior/staff backend competency map' }] : [],
    };
  }, [p, now]);
  useReportProgress('backend', summary);
  return null;
}

export default function BackendModule() {
  const location = useLocation();
  return <div className="app-fill"><ProgressReporter /><nav aria-label="Backend navigation" className="flex flex-wrap gap-2 border-b border-line px-4 py-3">{[['/backend', 'Roadmap'], ['/backend/mixed', 'Mixed review'], ['/backend/gaps', 'Gap log'], ['/backend/labs', 'Local labs'], ['/backend/resources', 'Resources']].map(([to, label]) => <NavLink key={to} to={to} end className={({ isActive }) => `rounded-lg px-3 py-1 text-sm ${isActive ? 'bg-accent/10 text-accent' : 'text-muted'}`}>{label}</NavLink>)}</nav>
    <div className="min-h-0 flex-1 overflow-y-auto"><Boundary resetKey={`${location.pathname}:${location.search}`}><Routes>
      <Route index element={<Home />} /><Route path="learn/:id" element={<Lesson />} /><Route path="design/:id" element={<Design />} /><Route path="mixed" element={<Mixed />} /><Route path="gaps" element={<Gaps />} /><Route path="labs" element={<Labs />} /><Route path="resources" element={<Resources />} />
      <Route path="*" element={<NotFound />} />
    </Routes></Boundary></div>
  </div>;
}
