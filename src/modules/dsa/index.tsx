import { lazy, Suspense, useMemo } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { BookOpen, CalendarClock, Compass, GraduationCap, LayoutDashboard, ListChecks, Play, Target } from 'lucide-react';
import { isDue, useReportProgress, type PlanItem, type ProgressSummary, type ReviewCard } from '@/shared/progress';
import { RECALL_TITLES } from './lab/recallTitles';
import { cn } from '@/shared/cn';
import { patternById, patterns } from './data/patterns';
import { problemById, problems, TOTAL_PROBLEMS, variants } from './problems';
import { dueQueue, isProblemDue, isSolved, mastery, useDsa, type ProblemProgress } from './store';
import Dashboard from './pages/Dashboard';
import ProblemList from './pages/ProblemList';
import Playground from './pages/Playground';
import { PatternDetail, PatternList } from './pages/Patterns';
import Drill from './pages/Drill';
import Review from './pages/Review';
import Transfer from './pages/Transfer';
import Method from './pages/Method';
import { ErrorBoundary } from './components/common';
import { LangPicker, LangSwitch } from './components/LangSwitch';
import './lang/prism-java';

const VisualLab = lazy(() => import('./pages/VisualLab'));

const NAV = [
  { to: '/dsa', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/dsa/visual-lab', label: 'Visual Lab', icon: Play },
  { to: '/dsa/patterns', label: 'Patterns', icon: BookOpen },
  { to: '/dsa/problems', label: 'Problems', icon: ListChecks },
  { to: '/dsa/drill', label: 'Drill', icon: Target },
  { to: '/dsa/review', label: 'Review', icon: CalendarClock, badge: 'due' as const },
  { to: '/dsa/transfer', label: 'New problems', icon: Compass },
  { to: '/dsa/method', label: 'How it teaches', icon: GraduationCap },
];

const DAY = 86_400_000;

function buildPlan(prog: Record<string, ProblemProgress>, transfer: Record<string, unknown>, last?: string) {
  const now = Date.now();
  const reviews: PlanItem[] = dueQueue(problems.map((p) => p.id), prog)
    .slice(0, 5)
    .map((id) => {
      const p = problemById[id];
      const days = Math.floor((now - new Date(prog[p.id].card!.due).getTime()) / DAY);
      return {
        label: `Review: ${patternById[p.pattern].name} · ${p.title}`,
        path: `/dsa/review?problem=${p.id}`,
        kind: 'review',
        minutes: 3,
        detail: days > 0 ? `recall from memory · ${days} day${days === 1 ? '' : 's'} overdue` : 'recall from memory · due today',
      };
    });

  const nextSteps: PlanItem[] = [];
  const inProgress = [last, ...problems.map((p) => p.id)].find((id) => id && problemById[id] && mastery(prog[id]) > 0 && !isSolved(prog[id]));
  if (inProgress) {
    const p = problemById[inProgress];
    nextSteps.push({
      label: `Build: ${p.title}`,
      path: `/dsa/problem/${p.id}?tab=build`,
      kind: 'practice',
      minutes: 10,
      detail: `${patternById[p.pattern].name} · finish it with the faded blocks`,
    });
  }
  const fresh = problems.find((p) => mastery(prog[p.id]) === 0);
  if (fresh) {
    const pt = patternById[fresh.pattern];
    const patternNew = !problems.some((p) => p.pattern === fresh.pattern && mastery(prog[p.id]) > 0);
    nextSteps.push({
      label: `Learn: ${fresh.title}`,
      path: patternNew ? `/dsa/patterns/${pt.id}` : `/dsa/problem/${fresh.id}`,
      kind: 'learn',
      minutes: patternNew ? 15 : 12,
      detail: patternNew ? `new pattern: ${pt.name} — read it, then try ${fresh.title}` : `next in the roadmap · ${pt.name}`,
    });
  }
  const startedPatterns = new Set(problems.filter((p) => isSolved(prog[p.id])).map((p) => p.pattern));
  const challenge = variants.find((v) => startedPatterns.has(v.pattern) && !transfer[v.id]);
  if (challenge) {
    nextSteps.push({
      label: `Unseen problem: ${challenge.title}`,
      path: `/dsa/transfer?variant=${challenge.id}`,
      kind: 'challenge',
      minutes: 5,
      detail: 'spot the pattern in a problem you have not seen',
    });
  }
  return { reviews, nextSteps: nextSteps.slice(0, 3) };
}

/** Visual Lab self-tests that are due, most overdue first. */
export function visualReviews(cards: Partial<Record<string, ReviewCard>>, now = Date.now()): PlanItem[] {
  return Object.keys(RECALL_TITLES)
    .filter((id) => isDue(cards[id], new Date(now)))
    .sort((a, b) => Date.parse(cards[a]!.due) - Date.parse(cards[b]!.due))
    .map((id) => {
      const days = Math.floor((now - Date.parse(cards[id]!.due)) / DAY);
      return {
        label: `Review: Visual Lab · ${RECALL_TITLES[id]}`,
        path: `/dsa/visual-lab?topic=${id}&recall=1`,
        kind: 'review' as const,
        minutes: 2,
        detail: days > 0 ? `self-test from memory · ${days} day${days === 1 ? '' : 's'} overdue` : 'self-test from memory · due today',
      };
    });
}

function useSummary(): ProgressSummary {
  const prog = useDsa((s) => s.problems);
  const visualCards = useDsa((s) => s.visualRecall);
  const transfer = useDsa((s) => s.transfer);
  const last = useDsa((s) => s.lastProblem);
  return useMemo(() => {
    const solved = problems.filter((p) => isSolved(prog[p.id])).length;
    const due = problems.filter((p) => isProblemDue(prog[p.id])).length;
    const started = patterns.filter((pt) => problems.some((p) => p.pattern === pt.id && mastery(prog[p.id]) > 0)).length;
    const lp = last ? problemById[last] : undefined;
    const visual = visualReviews(visualCards);
    return {
      completed: solved,
      total: TOTAL_PROBLEMS,
      unit: 'problems',
      detail: `${started} / ${patterns.length} patterns started`,
      dueForReview: due + visual.length,
      resume: lp ? { label: lp.title, path: `/dsa/problem/${lp.id}` } : { label: 'Problem roadmap', path: '/dsa/problems' },
      ...(() => {
        const plan = buildPlan(prog, transfer, last ?? undefined);
        // Interleave problem and Visual Lab reviews so neither crowds the other out.
        const reviews: PlanItem[] = [];
        for (let i = 0; reviews.length < 5 && (i < plan.reviews.length || i < visual.length); i++) {
          if (plan.reviews[i]) reviews.push(plan.reviews[i]);
          if (visual[i] && reviews.length < 5) reviews.push(visual[i]);
        }
        return { ...plan, reviews };
      })(),
    };
  }, [prog, transfer, last, visualCards]);
}

function useDsaReport() {
  const summary = useSummary();
  useReportProgress('dsa', summary);
  return summary;
}

export function ProgressReporter() {
  useDsaReport();
  return null;
}

export default function DsaModule() {
  const summary = useDsaReport();
  const due = summary.dueForReview ?? 0;
  const location = useLocation();
  const inVisualLab = location.pathname.replace(/\/$/, '') === '/dsa/visual-lab';

  return (
    <div>
      <nav className="sticky top-[var(--header-h)] z-20 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-[1600px] items-center gap-1 px-5 py-1.5">
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
          {NAV.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] transition',
                  isActive ? 'bg-ink text-paper' : 'text-muted hover:bg-sunken hover:text-ink',
                )
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {badge && due > 0 && <span className="rounded-full bg-warn px-1.5 font-mono text-[10px] leading-4 text-paper">{due}</span>}
            </NavLink>
          ))}
          </div>
          {!inVisualLab && <LangSwitch className="ml-2 shrink-0" />}
        </div>
      </nav>
      {!inVisualLab && <LangPicker />}
      <div className="mx-auto max-w-[1600px] px-5 py-6">
        <ErrorBoundary resetKey={location.pathname}>
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="visual-lab" element={<Suspense fallback={<p role="status">Loading Visual Lab...</p>}><VisualLab /></Suspense>} />
          <Route path="patterns" element={<PatternList />} />
          <Route path="patterns/:id" element={<PatternDetail />} />
          <Route path="problems" element={<ProblemList />} />
          <Route path="problem/:id" element={<Playground />} />
          <Route path="drill" element={<Drill />} />
          <Route path="review" element={<Review />} />
          <Route path="transfer" element={<Transfer />} />
          <Route path="method" element={<Method />} />
          <Route path="*" element={<Navigate to="/dsa" replace />} />
        </Routes>
        </ErrorBoundary>
      </div>
    </div>
  );
}
