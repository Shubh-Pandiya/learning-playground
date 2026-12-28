import { Component, type ReactNode } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import ProgressReporter from './ProgressReporter';
import { CoveragePage, DdiaNotFound, LessonPage, ReviewPage, Roadmap } from './pages';

class Boundary extends Component<{ children: ReactNode; resetKey: string }, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidUpdate(previous: { resetKey: string }) {
    if (previous.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: undefined });
  }
  render() {
    return this.state.error ? <div role="alert" className="space-y-3 p-6"><h1 className="font-mono text-lg">DDIA screen could not load</h1><p className="text-sm text-warn">{this.state.error.message}</p><button className="text-accent underline" onClick={() => this.setState({ error: undefined })}>Try again</button></div> : this.props.children;
  }
}
export default function DdiaModule() {
  const location = useLocation();
  return <div className="app-fill flex flex-col"><ProgressReporter /><nav aria-label="DDIA navigation" className="flex flex-wrap gap-2 border-b border-line px-4 py-3">{[['/ddia', 'Roadmap'], ['/ddia/coverage', 'Concept map'], ['/ddia/review', 'Mixed recall & gaps']].map(([to, label]) => <NavLink key={to} end to={to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-accent/10 text-accent' : 'text-muted'}`}>{label}</NavLink>)}</nav>
    <div className="min-h-0 flex-1 overflow-y-auto"><Boundary resetKey={location.pathname}><Routes><Route index element={<Roadmap />} /><Route path="learn/:id" element={<LessonPage />} /><Route path="coverage" element={<CoveragePage />} /><Route path="review" element={<ReviewPage />} /><Route path="*" element={<DdiaNotFound />} /></Routes></Boundary></div>
  </div>;
}
