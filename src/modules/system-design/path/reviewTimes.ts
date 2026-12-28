/* Pure (type-only imports) so it can be checked headlessly; `revisionQueue` in ./schedule pulls in the lazy content index. */
import type { PathState, RevisionItem } from './schedule';

const DAY = 86_400_000;
const ts = (x?: string) => (x ? Date.parse(x) : NaN);
const startOfDay = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export interface PathReviewTime {
  id: string;
  kind: RevisionItem['kind'];
  /** When `revisionQueue` starts listing it (ms). */
  due: number;
  /** Designs: score of the latest attempt. */
  score?: number;
}

/**
 * When each item `revisionQueue` can list becomes due, mirroring its rules: a dated review or redo
 * counts from the start of its day (the queue takes anything due by the end of today); a retained
 * unit or passed design comes back `refreshDays` after it was last touched; a unit behind a weak
 * rubric dimension (`weakUnits`) is due from the latest design attempt, which is what exposed it.
 */
export function pathReviewTimes(p: PathState, weakUnits: ReadonlySet<string>, refreshDays: number): PathReviewTime[] {
  const out: PathReviewTime[] = [];
  const attempts = Object.values(p.designs).flatMap((d) => (d.attempts.length ? [ts(d.attempts[d.attempts.length - 1].at)] : []));
  const weakSince = attempts.length ? Math.max(...attempts) : NaN;
  for (const [id, u] of Object.entries(p.units)) {
    if (!u.learnedAt) continue;
    const review = u.due ? startOfDay(ts(u.due)) : Infinity;
    const touched = Math.max(ts(u.learnedAt), Number.isNaN(ts(u.lastReview)) ? 0 : ts(u.lastReview));
    const refresh = u.due ? Infinity : touched + refreshDays * DAY;
    const weak = weakUnits.has(id) && !Number.isNaN(weakSince) ? weakSince : Infinity;
    const due = Math.min(review, refresh, weak);
    if (due !== Infinity) out.push({ id, kind: due === review ? 'review' : due === refresh ? 'refresh' : 'weak', due });
  }
  for (const id of weakUnits) {
    if (!p.units[id]?.learnedAt && !Number.isNaN(weakSince)) out.push({ id, kind: 'weak', due: weakSince });
  }
  for (const [ref, d] of Object.entries(p.designs)) {
    const last = d.attempts[d.attempts.length - 1];
    if (!last) continue;
    const due = d.redo ? startOfDay(ts(d.redo)) : ts(last.at) + refreshDays * DAY;
    out.push({ id: `d-${ref}`, kind: d.redo ? 'redo' : 'refresh', due, score: last.score });
  }
  return out;
}
