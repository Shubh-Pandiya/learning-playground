import { CueDrill } from '@/shared/ui/CueDrill';
import { PATTERNS } from '../data/patterns';
import { Rich } from '../ui/Rich';

export function Drill() {
  return (
    <CueDrill
      items={PATTERNS}
      backTo="/de-system-design/review"
      title="Timed: which pattern?"
      intro={<>Interviewers rarely say "use a lambda architecture" or "add CDC". They describe a need. Pick the pattern fast, like the first minute of a data design round.</>}
      revisePath={(p) => `/de-system-design/p/${p.id}/learn`}
      renderText={(t) => <Rich text={t} />}
    />
  );
}
