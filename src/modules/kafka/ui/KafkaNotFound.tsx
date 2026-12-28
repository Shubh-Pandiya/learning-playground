import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import type { MatchCandidate } from '@/shared/ui/closeMatches';
import { LESSONS } from '../data/lessons';
import { DIVES } from '../data/internals';
import { DECISIONS, INCIDENTS, SIZING, SPOT } from '../data/drills';

const PAGES: MatchCandidate[] = [
  { id: 'lab', title: 'Lab', to: '/kafka/lab' },
  { id: 'internals', title: 'Internals', to: '/kafka/internals' },
  { id: 'drills', title: 'Drills', to: '/kafka/drills' },
  { id: 'compare', title: 'Compare', to: '/kafka/compare' },
  { id: 'review', title: 'Review', to: '/kafka/review' },
  { id: 'method', title: 'Method', to: '/kafka/method' },
];

export const KAFKA_CATALOG: MatchCandidate[] = [
  ...PAGES,
  ...LESSONS.map((l) => ({ id: l.id, title: l.title, to: `/kafka/l/${l.id}/learn` })),
  ...DIVES.map((d) => ({ id: d.id, title: d.title, to: `/kafka/internals/${d.id}` })),
  ...INCIDENTS.map((x) => ({ id: x.id, title: x.title, to: `/kafka/drills/incident/${x.id}` })),
  ...SIZING.map((x) => ({ id: x.id, title: x.story, to: `/kafka/drills/sizing/${x.id}` })),
  ...SPOT.map((x) => ({ id: x.id, title: x.title, to: `/kafka/drills/spot/${x.id}` })),
  ...DECISIONS.map((x) => ({ id: x.id, title: x.scenario, to: `/kafka/drills/decision/${x.id}` })),
];

interface Props {
  noun: string;
  id: string;
  query?: string;
  homeTo?: string;
  homeLabel?: string;
  candidates?: MatchCandidate[];
}

export function KafkaNotFound({ noun, id, query, homeTo = '/kafka', homeLabel = 'Kafka home', candidates = KAFKA_CATALOG }: Props) {
  return (
    <div className="h-full overflow-y-auto">
      <NotFoundPanel noun={noun} id={id} query={query} homeTo={homeTo} homeLabel={homeLabel} candidates={candidates} />
    </div>
  );
}
