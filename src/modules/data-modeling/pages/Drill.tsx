import { CueDrill } from '@/shared/ui/CueDrill';
import { TOPICS } from '../data/topics';
import { topicPath } from '../store';
import { Rich } from '../ui/Rich';

const revise = (t: { id: string }) => topicPath(TOPICS.find((x) => x.id === t.id)!, 'learn');

export function Drill() {
  return (
    <CueDrill
      items={TOPICS}
      backTo="/data-modeling/review"
      title="Timed: which technique?"
      intro={<>Interviewers never say "use SCD Type 2". They describe a need. Pick the technique fast, like the first minute of a design round.</>}
      revisePath={revise}
      renderText={(t) => <Rich text={t} />}
    />
  );
}
