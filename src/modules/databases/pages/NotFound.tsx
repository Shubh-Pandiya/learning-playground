import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { ROADMAP, stepPath } from '../schedule';

const CATALOG = [
  ...[['mixed', 'Mixed review'], ['gaps', 'Gap log'], ['resources', 'Resources']].map(([id, title]) => ({ id, title, to: `/databases/${id}` })),
  ...ROADMAP.map((s) => ({ id: s.id, title: s.title, to: stepPath(s) })),
];

/** Unknown lesson, capstone or sub-page under /databases. */
export function NotFound({ noun = 'Page', id }: { noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo="/databases" homeLabel="the database roadmap" candidates={CATALOG} />;
}
