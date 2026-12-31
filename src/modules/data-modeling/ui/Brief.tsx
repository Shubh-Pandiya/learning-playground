import { useState } from 'react';
import { Building2, CheckCircle2 } from 'lucide-react';
import { Tag } from '@/shared/ui';
import { RevealButton } from '@/shared/ui/RevealButton';
import { countWords } from '@/shared/progress/reveal';
import { explainPoints } from '../practice';
import { useDm } from '../store';
import type { Topic } from '../types';
import { QuizCard } from './Quiz';
import { Rich } from './Rich';

export function Brief({ topic }: { topic: Topic }) {
  return (
    <div className="space-y-4">
      <p className="text-[14px] leading-relaxed text-ink">
        <Rich text={topic.tagline} />
      </p>
      <section>
        <div className="eyebrow mb-1.5">Interview signals → reach for this</div>
        <div className="flex flex-wrap gap-1.5">
          {topic.signals.map((s) => (
            <Tag key={s} size="sm" tone="accent" className="!h-auto whitespace-normal py-0.5">
              {s}
            </Tag>
          ))}
        </div>
      </section>
      <section>
        <div className="eyebrow mb-1.5">You'll be able to</div>
        <ul className="space-y-1 text-[13px] text-muted">
          {topic.learn.map((l) => (
            <li key={l} className="flex gap-2">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" />
              <span>
                <Rich text={l} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <div className="eyebrow mb-1.5">In production</div>
        <div className="space-y-2">
          {topic.realWorld.map((r) => (
            <div key={r.who} className="rounded-lg border border-line bg-surface p-2.5">
              <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold">
                <Building2 size={13} className="text-accent" /> {r.who}
              </div>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">
                <Rich text={r.how} />
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function Recall({ topic }: { topic: Topic }) {
  const grade = useDm((s) => s.grade);
  return (
    <div className="space-y-3">
      <p className="text-[12px] text-faint">Answer from memory, then rate how sure you were. Questions come back in the Review deck on a spaced schedule.</p>
      {topic.quiz.map((q) => (
        <QuizCard key={q.id} item={q} onGraded={(g) => grade(q.id, g)} />
      ))}
      <ExplainBack key={topic.id} topic={topic} />
    </div>
  );
}

/** "Why this model, and what does it cost?" in the learner's words, then a reference (LEARNING_STANDARD.md L8). Not saved. */
function ExplainBack({ topic }: { topic: Topic }) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState<Set<number>>(new Set());
  const points = explainPoints(topic.quiz);
  if (!points.length) return null;
  return (
    <section className="space-y-2 rounded-xl border border-line bg-surface p-3">
      <div className="eyebrow">Explain it to a teammate</div>
      {!shown ? (
        <>
          <label className="block text-[12.5px] leading-relaxed text-muted">
            Why would you choose this model, and what does it cost you? Use one concrete row or query as your example.
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="I'd model it this way because… For example, a row like… The cost is…" className="mt-1 block w-full resize-y rounded-lg border border-line bg-paper p-2 text-[12.5px] leading-relaxed text-ink focus:border-accent" />
          </label>
          <RevealButton size="xs" variant="secondary" words={countWords(text)} min={25} onReveal={() => setShown(true)}>
            Compare with the key points
          </RevealButton>
        </>
      ) : (
        <>
          <p className="text-[12px] text-muted">Tick each point your explanation included.</p>
          <ul className="space-y-1.5">
            {points.map((p, k) => (
              <li key={p}>
                <label className="flex gap-2 text-[12.5px] leading-relaxed">
                  <input type="checkbox" className="mt-1 shrink-0" checked={said.has(k)} onChange={(e) => setSaid((cur) => { const n = new Set(cur); if (e.target.checked) n.add(k); else n.delete(k); return n; })} />
                  <span><Rich text={p} /></span>
                </label>
              </li>
            ))}
          </ul>
          <p role="status" className="text-[12px] text-muted">
            {said.size === points.length ? 'You covered every key point.' : `You covered ${said.size} of ${points.length}. Explain the missing ones out loud, then try again tomorrow.`}
          </p>
        </>
      )}
    </section>
  );
}
