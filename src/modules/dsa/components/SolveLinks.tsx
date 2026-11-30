import { ExternalLink } from 'lucide-react';
import { cn } from '@/shared/cn';
import type { Problem } from '../engine/types';
import { NEETCODE_SLUGS } from '../problems/neetcode';

export const leetcodeUrl = (p: Pick<Problem, 'id'>) => `https://leetcode.com/problems/${p.id}/`;

/** NeetCode's own slug when it has the problem, otherwise a site search for the title. */
export function neetcodeUrl(p: Pick<Problem, 'id' | 'title'>): string {
  const slug = NEETCODE_SLUGS[p.id];
  return slug
    ? `https://neetcode.io/problems/${slug}/question`
    : `https://www.google.com/search?q=${encodeURIComponent(`site:neetcode.io ${p.title}`)}`;
}

const linkCls =
  'inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-xs text-muted transition hover:border-ink/30 hover:text-ink';

/** "Open on LeetCode" + "Open on NeetCode": the official places to submit. */
export function SolveLinks({ problem, className, verb = 'Open on' }: { problem: Problem; className?: string; verb?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      <a href={leetcodeUrl(problem)} target="_blank" rel="noreferrer" className={linkCls}>
        {verb} LeetCode <ExternalLink className="h-3 w-3" />
      </a>
      <a
        href={neetcodeUrl(problem)}
        target="_blank"
        rel="noreferrer"
        className={linkCls}
        title={NEETCODE_SLUGS[problem.id] ? undefined : 'Not in NeetCode’s list — searches for it instead'}
      >
        {verb} NeetCode <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}
