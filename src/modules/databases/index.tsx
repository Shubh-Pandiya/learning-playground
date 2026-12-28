import { Component, useMemo, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { makeSchedule, useReportProgress } from '@/shared/progress';
import { useDb } from './store';
import { done, nextStep, revisionPlan, revisionSchedule, ROADMAP, stepPath } from './schedule';
import { Home } from './pages/Home';
import { NotFound } from './pages/NotFound';
import { Lesson } from './pages/Lesson';
import { Design } from './pages/Design';
import { Gaps, Mixed, Resources } from './pages/Extras';

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  render() {
    return this.state.error ? <div className="p-6"><h1 className="font-mono text-lg">Database screen could not load</h1><p className="mt-2 text-sm text-warn">{this.state.error.message}</p><button className="mt-3 text-accent underline" onClick={() => this.setState({ error: undefined })}>Try again</button></div> : this.props.children;
  }
}
export function ProgressReporter() {
  const p = useDb((s) => s.progress);
  const summary = useMemo(() => {
    const next = nextStep(p), rev = revisionPlan(p);
    return {
      completed: ROADMAP.filter((s) => done(s, p)).length, total: ROADMAP.length, unit: 'steps', dueForReview: rev.total,
      resume: next ? { label: next.title, path: stepPath(next) } : { label: 'Database revision', path: '/databases' },
      reviews: rev.items.map((r) => ({ label: `Revise: ${ROADMAP.find((s) => s.id === r.id)?.title}`, path: `${stepPath(r)}${r.kind === 'lesson' && r.review ? '?review=1' : ''}`, kind: 'review' as const, minutes: r.kind === 'design' ? 35 : 5, detail: r.reason.join(' · ') })),
      nextSteps: next ? [{ label: `Learn: ${next.title}`, path: stepPath(next), kind: 'learn' as const, minutes: next.kind === 'design' ? 35 : 15, detail: 'Self-paced SDE + DE database roadmap' }] : [],
      schedule: makeSchedule(revisionSchedule(p)),
    };
  }, [p]);
  useReportProgress('databases', summary);
  return null;
}

export default function DatabasesModule() {
  const location = useLocation();
  return <div className="app-fill"><ProgressReporter /><nav className="flex flex-wrap gap-2 border-b border-line px-4 py-3" aria-label="Database navigation">
    {[['/databases', 'Roadmap'], ['/databases/mixed', 'Mixed review'], ['/databases/gaps', 'Gap log'], ['/databases/resources', 'Resources']].map(([to, label]) => <NavLink key={to} to={to} end className={({ isActive }) => `rounded-lg px-3 py-1 text-sm ${isActive ? 'bg-accent/10 text-accent' : 'text-muted'}`}>{label}</NavLink>)}
  </nav><div className="min-h-0 flex-1 overflow-y-auto"><Boundary resetKey={location.pathname}><Routes>
    <Route index element={<Home />} /><Route path="learn/:id" element={<Lesson />} /><Route path="design/:id" element={<Design />} />
    <Route path="mixed" element={<Mixed />} /><Route path="gaps" element={<Gaps />} /><Route path="resources" element={<Resources />} />
    <Route path="*" element={<NotFound />} />
  </Routes></Boundary></div></div>;
}
