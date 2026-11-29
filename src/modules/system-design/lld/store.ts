import { createPersistedStore, isDue, newCard, review, type PlanItem, type RecallGrade, type ReviewCard } from '@/shared/progress';
import type { RelKind } from './types';
import { LLD_CATALOG } from './data/catalog';

export interface LldProblemProgress {
  guidedDone: boolean;
  buildBest: number;
  buildSolved: boolean;
  deepDone: boolean;
}

export interface LldCanvas {
  nodes: { id: string; x: number; y: number }[];
  rels: { from: string; to: string; kind: RelKind }[];
}

interface LldData {
  problems: Record<string, LldProblemProgress>;
  /** Concept milestones, e.g. `solid:srp`, `uml`, `pattern:strategy`, `ex:which-pattern`, `lab:race`. */
  done: Record<string, boolean>;
  cards: Record<string, ReviewCard>;
  canvases: Record<string, LldCanvas>;
  last?: { path: string; label: string };
}

interface LldActions {
  patchProblem: (id: string, p: Partial<LldProblemProgress>) => void;
  mark: (key: string) => void;
  grade: (qid: string, g: RecallGrade) => void;
  saveCanvas: (id: string, c: LldCanvas) => void;
  setLast: (path: string, label: string) => void;
}

export const emptyLld = (): LldProblemProgress => ({ guidedDone: false, buildBest: 0, buildSolved: false, deepDone: false });

export const useLld = createPersistedStore<LldData & LldActions>(
  'sd',
  'lld',
  (set) => ({
    problems: {},
    done: {},
    cards: {},
    canvases: {},
    patchProblem: (id, p) =>
      set((s) => {
        const cur = s.problems[id] ?? emptyLld();
        const next = { ...cur, ...p, buildBest: Math.max(cur.buildBest, p.buildBest ?? 0), buildSolved: cur.buildSolved || !!p.buildSolved };
        return { problems: { ...s.problems, [id]: next } };
      }),
    mark: (key) => set((s) => (s.done[key] ? s : { done: { ...s.done, [key]: true } })),
    grade: (qid, g) => set((s) => ({ cards: { ...s.cards, [qid]: review(s.cards[qid] ?? newCard(), g) } })),
    saveCanvas: (id, c) => set((s) => ({ canvases: { ...s.canvases, [id]: c } })),
    setLast: (path, label) => set({ last: { path, label } }),
  }),
  {
    version: 1,
    partialize: (s) => ({ problems: s.problems, done: s.done, cards: s.cards, canvases: s.canvases, last: s.last }) as LldData & LldActions,
  },
);

export const lldDueIds = (cards: Record<string, ReviewCard>) => Object.keys(cards).filter((id) => isDue(cards[id]));

/** LLD contribution to the System Design home-page card and the cross-module "Today" plan. */
export function lldSummary(s: Pick<LldData, 'problems' | 'cards' | 'done'>) {
  const solved = LLD_CATALOG.filter((p) => s.problems[p.id]?.buildSolved).length;
  const due = lldDueIds(s.cards).length;
  const reviews: PlanItem[] = due ? [{ label: 'Review: LLD design decisions', path: '/system-design/lld/review', kind: 'review', minutes: Math.max(2, Math.round(due * 1.2)), detail: `${due} LLD card${due > 1 ? 's' : ''} due` }] : [];
  const next: PlanItem[] = [];
  const foundations = ['uml', 'solid:srp', 'solid:ocp', 'solid:lsp', 'solid:isp', 'solid:dip'];
  if (!foundations.every((k) => s.done[k])) next.push({ label: 'LLD foundations: UML relationships and SOLID', path: !s.done.uml ? '/system-design/lld/uml' : '/system-design/lld/solid', kind: 'learn', minutes: 12, detail: 'Before/after diagrams and sorting drills' });
  else {
    const p = LLD_CATALOG.find((x) => !s.problems[x.id]?.buildSolved);
    if (p) {
      const pr = s.problems[p.id];
      next.push(
        !pr?.guidedDone
          ? { label: `LLD learn: ${p.title}`, path: `/system-design/lld/p/${p.id}/learn`, kind: 'learn', minutes: 12, detail: 'Guided class design with predictions' }
          : { label: `LLD build: ${p.title}`, path: `/system-design/lld/p/${p.id}/build`, kind: 'practice', minutes: 15, detail: 'Assemble the class diagram yourself' },
      );
    }
  }
  return { solved, total: LLD_CATALOG.length, due, reviews, next };
}
