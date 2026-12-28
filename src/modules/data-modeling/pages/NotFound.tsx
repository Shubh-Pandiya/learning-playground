import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import type { MatchCandidate } from '@/shared/ui/closeMatches';
import { TOPICS } from '../data/topics';
import { topicPath } from '../store';

const CATALOG: MatchCandidate[] = [
  { id: 'review', title: 'Review', to: '/data-modeling/review' },
  { id: 'method', title: 'Method', to: '/data-modeling/method' },
  ...TOPICS.map((t) => ({ id: t.id, title: t.title, to: topicPath(t, 'learn') })),
];

/** Unknown topic, mode or sub-page under /data-modeling. */
export function DmNotFound({ noun = 'Page', id, query, candidates = CATALOG }: { noun?: string; id?: string; query?: string; candidates?: MatchCandidate[] }) {
  const { '*': rest = '' } = useParams();
  return (
    <div className="h-full overflow-y-auto">
      <NotFoundPanel noun={noun} id={id ?? rest} query={query} homeTo="/data-modeling" homeLabel="Data Modeling home" candidates={candidates} />
    </div>
  );
}
