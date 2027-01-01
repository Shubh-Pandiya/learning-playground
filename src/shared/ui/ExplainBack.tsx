import { useState, type ReactNode } from 'react';
import { countWords } from '@/shared/progress/reveal';
import { RevealButton } from './RevealButton';

interface Props {
  title: string;
  prompt: string;
  placeholder: string;
  /** Reference points shown after the attempt (e.g. `explainPoints(quiz)`). */
  points: readonly string[];
  minWords?: number;
  renderText?: (text: string) => ReactNode;
}

/** Explain the "why" in your own words, then tick the reference points you covered (LEARNING_STANDARD.md L8). Not saved. */
export function ExplainBack({ title, prompt, placeholder, points, minWords = 25, renderText = (t) => t }: Props) {
  const [text, setText] = useState('');
  const [shown, setShown] = useState(false);
  const [said, setSaid] = useState<Set<number>>(new Set());
  if (!points.length) return null;
  return (
    <section className="space-y-2 rounded-xl border border-line bg-surface p-3">
      <div className="eyebrow">{title}</div>
      {!shown ? (
        <>
          <label className="block text-[12.5px] leading-relaxed text-muted">
            {prompt}
            <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} className="mt-1 block w-full resize-y rounded-lg border border-line bg-paper p-2 text-[12.5px] leading-relaxed text-ink focus:border-accent" />
          </label>
          <RevealButton size="xs" variant="secondary" words={countWords(text)} min={minWords} onReveal={() => setShown(true)}>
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
                  <span>{renderText(p)}</span>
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
