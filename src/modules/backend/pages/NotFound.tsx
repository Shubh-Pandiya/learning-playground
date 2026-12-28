import { useParams } from 'react-router-dom';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { ROADMAP, stepPath } from '../schedule';

const CATALOG = [
  ...[['mixed', 'Mixed review'], ['gaps', 'Gap log'], ['labs', 'Local labs'], ['resources', 'Resources']].map(([id, title]) => ({ id, title, to: `/backend/${id}` })),
  ...ROADMAP.map((s) => ({ id: s.id, title: s.title, to: stepPath(s) })),
];

/** Unknown lesson, capstone or sub-page under /backend. */
export function NotFound({ noun = 'Page', id }: { noun?: string; id?: string }) {
  const { '*': rest = '' } = useParams();
  return <NotFoundPanel noun={noun} id={id ?? rest} homeTo="/backend" homeLabel="the backend roadmap" candidates={CATALOG} />;
}
