import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import type { MatchCandidate } from '@/shared/ui/closeMatches';
import { LLD_PROBLEMS } from '../data/problems';
import { SOLID } from '../data/solid';
import { DESIGN_PATTERNS } from '../data/patterns';

const B = '/system-design/lld';
type Section = 'solid' | 'patterns' | 'problems';

const BY_SECTION: Record<Section, MatchCandidate[]> = {
  solid: SOLID.map((s) => ({ id: s.id, title: `${s.letter}: ${s.name}`, to: `${B}/solid/${s.id}` })),
  patterns: DESIGN_PATTERNS.map((p) => ({ id: p.id, title: p.name, to: `${B}/patterns/${p.id}` })),
  problems: LLD_PROBLEMS.map((p) => ({ id: p.id, title: p.title, to: `${B}/p/${p.id}/learn` })),
};
const ALL: MatchCandidate[] = [
  ...[['uml', 'UML'], ['solid', 'SOLID'], ['patterns', 'Design patterns'], ['concurrency', 'Concurrency'], ['review', 'Review']].map(([id, title]) => ({ id, title, to: `${B}/${id}` })),
  ...Object.values(BY_SECTION).flat(),
];

/** Unknown principle, pattern, problem, mode or sub-page under /system-design/lld. */
export function LldNotFound({ noun = 'Page', id, query, section, candidates }: { noun?: string; id?: string; query?: string; section?: Section; candidates?: MatchCandidate[] }) {
  const { '*': rest = '' } = useParams();
  return (
    <div className="h-full overflow-y-auto">
      <NotFoundPanel noun={noun} id={id ?? rest} query={query} homeTo={B} homeLabel="the LLD track" candidates={candidates ?? (section ? BY_SECTION[section] : ALL)} />
    </div>
  );
}
