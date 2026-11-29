import { useMemo, useState } from 'react';
import { CalendarClock, Shuffle } from 'lucide-react';
import { Button } from '@/shared/ui';
import { QuizCard, type QuizItem } from '../../ui/Quiz';
import { LLD_PROBLEMS } from '../data/problems';
import { SOLID } from '../data/solid';
import { DESIGN_PATTERNS } from '../data/patterns';
import { lldDueIds, useLld } from '../store';
import { LldPage } from '../ui/Page';

const BANK: QuizItem[] = [
  ...LLD_PROBLEMS.flatMap((p) => p.extensions.map((q) => ({ ...q, source: `LLD · ${p.title}` }))),
  ...SOLID.flatMap((s) => s.quiz.map((q) => ({ ...q, source: `SOLID · ${s.name}` }))),
  ...DESIGN_PATTERNS.flatMap((d) => d.quiz.map((q) => ({ ...q, source: `Pattern · ${d.name}` }))),
];
const byId = new Map(BANK.map((q) => [q.id, q]));

/** Interleaved retrieval across problems, SOLID and patterns; source hidden until answered. */
export function LldReview() {
  const cards = useLld((s) => s.cards);
  const grade = useLld((s) => s.grade);
  const [seed, setSeed] = useState(0);
  const [round, setRound] = useState<string[] | null>(null);
  const due = useMemo(() => lldDueIds(cards).filter((id) => byId.has(id)), [cards]);
  const mixed = useMemo(() => {
    const unseen = BANK.filter((q) => !cards[q.id]);
    const pool = unseen.length >= 6 ? unseen : BANK;
    return [...pool].sort(() => Math.random() - 0.5).slice(0, 6).map((q) => q.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);
  const ids = round ?? (due.length ? due.slice(0, 10) : mixed);

  return (
    <LldPage
      eyebrow="LLD · spaced review"
      title={due.length ? `${due.length} decision${due.length > 1 ? 's' : ''} due` : 'Nothing due: mixed practice'}
      intro="Questions are interleaved across problems, SOLID and patterns, with the source hidden until you answer: you have to recognise which idea applies, exactly as in an interview. Grade honestly; a lucky guess is “Hard”."
      right={
        <div className="flex gap-2">
          {due.length > 0 && (
            <Button variant="secondary" size="sm" icon={<CalendarClock size={13} />} onClick={() => setRound(due.slice(0, 10))}>
              Due round
            </Button>
          )}
          <Button variant="secondary" size="sm" icon={<Shuffle size={13} />} onClick={() => { setSeed((s) => s + 1); setRound(null); }}>
            New mixed set
          </Button>
        </div>
      }
    >
      <p className="mb-3 font-mono text-[11px] text-faint">{BANK.length} questions in the bank · {Object.keys(cards).length} scheduled</p>
      <div className="grid gap-3 md:grid-cols-2">
        {ids.map((id) => {
          const q = byId.get(id);
          return q ? <QuizCard key={`${seed}-${id}`} item={q} revealSource={false} onGraded={(g) => grade(id, g)} /> : null;
        })}
      </div>
    </LldPage>
  );
}
