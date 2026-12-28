import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { CONCEPTS } from '../content';

const CATALOG = [
  ...[['concepts', 'Concepts'], ['lab', 'Query lab'], ['indexes', 'Index lab'], ['isolation', 'Isolation lab'], ['drill', 'Drill'], ['judgment', 'Judgment'], ['review', 'Review'], ['method', 'How it teaches']]
    .map(([id, title]) => ({ id, title, to: `/sql/${id}` })),
  ...CONCEPTS.map((c) => ({ id: c.id, title: c.title, to: `/sql/c/${c.id}` })),
];

/** Unknown concept or sub-page under /sql. */
export function SqlNotFound({ noun = 'Page', id }: { noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo="/sql" homeLabel="SQL home" candidates={CATALOG} />;
}
