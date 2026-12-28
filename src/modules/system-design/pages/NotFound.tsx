import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import type { MatchCandidate } from '@/shared/ui/closeMatches';
import { COMPONENTS } from '../data/components';
import { PATTERNS } from '../data/patterns';
import { ALL_INTERNALS } from '../internals';
import { ADRS } from '../judgment/data/adrs';
import { INCIDENTS } from '../judgment/data/incidents';
import { REVIEWS } from '../judgment/data/reviews';

const B = '/system-design';
type Section = 'pattern' | 'inside' | 'review' | 'incident' | 'adr';

const BY_SECTION: Record<Section, MatchCandidate[]> = {
  pattern: PATTERNS.map((p) => ({ id: p.id, title: p.title, to: `${B}/p/${p.id}/learn` })),
  inside: ALL_INTERNALS.map((i) => ({ id: i.kind, title: COMPONENTS[i.kind].name, to: `${B}/inside/${i.kind}` })),
  review: REVIEWS.map((c) => ({ id: c.id, title: c.title, to: `${B}/practice/review/${c.id}` })),
  incident: INCIDENTS.map((c) => ({ id: c.id, title: c.title, to: `${B}/practice/incident/${c.id}` })),
  adr: ADRS.map((c) => ({ id: c.id, title: c.title, to: `${B}/practice/adr/${c.id}` })),
};
const PAGES: MatchCandidate[] = [['inside', 'Component internals'], ['practice', 'Practice drills'], ['review', 'Review'], ['method', 'Method'], ['lld', 'Low-level design'], ['path', 'Study path']].map(([id, title]) => ({ id, title, to: `${B}/${id}` }));
const ALL: MatchCandidate[] = [...PAGES, ...Object.values(BY_SECTION).flat()];

/** Unknown pattern, component, drill or sub-page under {B}. */
export function NotFound({ noun = 'Page', id, query, section, candidates }: { noun?: string; id?: string; query?: string; section?: Section; candidates?: MatchCandidate[] }) {
  const { '*': rest = '' } = useParams();
  return (
    <div className="h-full overflow-y-auto">
      <NotFoundPanel noun={noun} id={id ?? rest} query={query} homeTo={B} homeLabel="System Design home" candidates={candidates ?? (section ? BY_SECTION[section] : ALL)} />
    </div>
  );
}
