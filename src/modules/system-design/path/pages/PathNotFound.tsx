import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import type { MatchCandidate } from '@/shared/ui/closeMatches';
import { RATE_LESSONS } from '../data/rate-limiting';
import { BASE, stepPath, stepTitle } from '../plan';
import { ROADMAP } from '../schedule';

type Section = 'unit' | 'design' | 'rate';

const BY_SECTION: Record<Section, MatchCandidate[]> = {
  unit: ROADMAP.filter((s) => s.kind !== 'design').map((s) => ({ id: s.id, title: stepTitle(s), to: stepPath(s) })),
  design: ROADMAP.filter((s) => s.kind === 'design').map((s) => ({ id: s.ref, title: stepTitle(s), to: stepPath(s) })),
  rate: RATE_LESSONS.map((l) => ({ id: l.id, title: l.title, to: `${BASE}/rate-limiting/${l.id}` })),
};
const ALL: MatchCandidate[] = [
  ...[['mixed', 'Mixed review'], ['mock', 'Mock interview'], ['resources', 'Resources'], ['gaps', 'Gap log']].map(([id, title]) => ({ id, title, to: `${BASE}/${id}` })),
  ...Object.values(BY_SECTION).flat(),
];

/** Unknown unit, design, lesson, review item or sub-page under /system-design/path. */
export function PathNotFound({ noun = 'Page', id, section }: { noun?: string; id?: string; section?: Section }) {
  const { '*': rest = '' } = useParams();
  return (
    <div className="h-full overflow-y-auto">
      <NotFoundPanel noun={noun} id={id ?? rest} homeTo={BASE} homeLabel="the System Design study path" candidates={section ? BY_SECTION[section] : ALL} />
    </div>
  );
}
