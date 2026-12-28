import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { closeMatches, type MatchCandidate } from './closeMatches';

export interface NotFoundPanelProps {
  /** What was looked up, e.g. "Lesson", "Page", "Drill". Rendered as "<noun> not found". */
  noun?: string;
  /** The unknown id or sub-path from the URL. */
  id: string;
  /** Course home route and its label. */
  homeTo: string;
  homeLabel: string;
  /** The module's own catalog, searched for close matches. */
  candidates?: readonly MatchCandidate[];
  /** Text matched against the catalog; defaults to the last path segment of `id`. */
  query?: string;
  className?: string;
}

/** Consistent "unknown id" screen for course routes: one h1, the bad id, close matches and a way home. */
export function NotFoundPanel({ noun = 'Lesson', id, homeTo, homeLabel, candidates = [], query, className }: NotFoundPanelProps) {
  const q = query ?? id.split('/').filter(Boolean).pop() ?? id;
  const matches = useMemo(() => closeMatches(q, candidates), [q, candidates]);
  return (
    <section data-testid="not-found-panel" className={className ?? 'mx-auto max-w-2xl px-6 py-12'} aria-labelledby="not-found-title">
      <p className="eyebrow">404</p>
      <h1 id="not-found-title" className="mt-2 font-mono text-2xl font-semibold">
        {noun} not found
      </h1>
      <p className="mt-3 text-sm text-muted">
        Nothing in this course matches <code className="break-all rounded bg-sunken px-1.5 py-0.5 font-mono text-ink">{id || '(empty)'}</code>.
      </p>
      {matches.length > 0 ? (
        <div className="mt-5">
          <h2 className="font-mono text-sm font-semibold">Did you mean</h2>
          <ul className="mt-2 space-y-1.5 text-sm">
            {matches.map((m) => (
              <li key={m.to}>
                <Link to={m.to} className="text-accent underline-offset-4 hover:underline">
                  {m.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-5 text-sm text-muted">No close matches in this course.</p>
      )}
      <Link to={homeTo} className="mt-6 inline-block font-mono text-sm text-accent underline-offset-4 hover:underline">
        ← Back to {homeLabel}
      </Link>
    </section>
  );
}
