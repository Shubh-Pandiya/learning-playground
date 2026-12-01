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

const base =
  'inline-flex select-none items-center justify-center gap-2 rounded border font-mono font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-accent';
const sizes = { sm: 'h-8 px-3 text-xs', md: 'h-10 px-4 text-sm' } as const;

/**
 * Big "Try it on LeetCode" / "Try it on NeetCode" buttons: the official places to code and submit.
 * The NeetCode button is hidden when NeetCode has no page for the problem.
 */
export function TryButtons({ problem, className, size = 'md' }: { problem: Problem; className?: string; size?: keyof typeof sizes }) {
  const nc = NEETCODE_SLUGS[problem.id] ? neetcodeUrl(problem) : null;
  return (
    <div data-testid="try-buttons" className={cn('flex flex-wrap items-center gap-2', className)}>
      <a
        href={leetcodeUrl(problem)}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(base, sizes[size], 'border-ink bg-ink text-paper hover:bg-ink/85')}
      >
        Try it on LeetCode <ExternalLink className="h-3.5 w-3.5" />
      </a>
      {nc && (
        <a
          href={nc}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(base, sizes[size], 'border-line bg-surface text-ink hover:border-ink/40')}
        >
          Try it on NeetCode <ExternalLink className="h-3.5 w-3.5" />
        </a>
      )}
    </div>
  );
}
