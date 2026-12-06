import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, ChevronRight, Circle, Eye, Lightbulb, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, Callout, ProgressBar, Tag } from '@/shared/ui';
import { AsciiFig } from '../internals/curriculum/Blueprint';
import { Diagram } from '../internals/deep/Diagram';
import { useSd } from '../store';
import { QuizCard, type QuizItem } from '../ui/Quiz';
import { Rich } from '../ui/Rich';
import { explainChecks, suggestCovered } from './schedule';
import type { Estimation, RefPoint } from './types';
import type { UnitFigure } from './units';

export function useDraft(key: string): [string, (v: string) => void] {
  const v = useSd((s) => s.path?.drafts?.[key] ?? '');
  const set = useSd((s) => s.pathDraft);
  return [v, (x) => set(key, x)];
}

export function DraftBox({ k, placeholder, rows = 5, className, disabled }: { k: string; placeholder: string; rows?: number; className?: string; disabled?: boolean }) {
  const [v, setV] = useDraft(k);
  return (
    <textarea
      value={v}
      disabled={disabled}
      onChange={(e) => setV(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      aria-label={placeholder}
      className={cn(
        'w-full resize-y rounded-lg border border-line bg-surface px-3 py-2 text-[13.5px] leading-relaxed text-ink outline-none placeholder:text-faint focus:border-accent disabled:opacity-70',
        className,
      )}
    />
  );
}

export function SectionTitle({ n, title, why }: { n?: number; title: string; why?: string }) {
  return (
    <div className="mb-3">
      <div className="flex items-baseline gap-2">
        {n !== undefined && <span className="font-mono text-[11px] text-accent">{String(n).padStart(2, '0')}</span>}
        <h2 className="font-mono text-[15px] font-semibold text-ink">{title}</h2>
      </div>
      {why && <p className="mt-0.5 text-[12px] text-faint">{why}</p>}
    </div>
  );
}

/** A picture always next to its words (Mayer: spatial contiguity). Stacks on narrow screens. */
export function FigureCard({ fig, i }: { fig: UnitFigure; i?: number }) {
  return (
    <figure className="grid gap-3 rounded-xl border border-line bg-surface p-3 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 overflow-x-auto">{fig.diagram ? <Diagram d={fig.diagram} /> : fig.ascii ? <AsciiFig a={fig.ascii} /> : null}</div>
      <figcaption className="min-w-0 space-y-2 text-[13px] leading-relaxed text-muted">
        <div className="eyebrow">{i !== undefined ? `Figure ${i + 1} · ` : ''}In plain words</div>
        {fig.title && <p className="font-medium text-ink">{fig.title}</p>}
        {fig.words.map((w, j) => (
          <p key={j}>
            <Rich text={w} />
          </p>
        ))}
      </figcaption>
    </figure>
  );
}

/**
 * Free recall then compare (testing effect): write from memory, reveal the reference, tick what you covered.
 * Keyword matches are only suggestions; the learner decides.
 */
export function RecallCompare({
  k,
  prompt,
  points,
  onDone,
  passAt = 0.6,
  children,
}: {
  k: string;
  prompt: string;
  points: RefPoint[];
  onDone: (pass: boolean, covered: number, total: number) => void;
  passAt?: number;
  children?: React.ReactNode;
}) {
  const [text] = useDraft(k);
  const [shown, setShown] = useState(false);
  const [ticks, setTicks] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);
  const suggested = useMemo(() => new Set(suggestCovered(text, points)), [text, points]);
  const reveal = () => {
    setShown(true);
    setTicks(new Set(suggested));
  };
  const n = ticks.size;
  const pass = n >= Math.ceil(points.length * passAt);
  return (
    <div className="space-y-3">
      <p className="text-[13.5px] text-ink">
        <Rich text={prompt} />
      </p>
      {children}
      <DraftBox k={k} placeholder="Write from memory. No peeking: the effort is what makes it stick." rows={6} disabled={done} />
      {!shown ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" icon={<Eye size={14} />} onClick={reveal} disabled={text.trim().length < 20}>
            Reveal and compare
          </Button>
          <span className="text-[11.5px] text-faint">{text.trim().length < 20 ? 'Write at least a sentence first.' : `${text.trim().split(/\s+/).length} words`}</span>
        </div>
      ) : (
        <div className="rounded-xl border border-line bg-sunken/40 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="eyebrow">Reference · tick what you covered</div>
            <span className="font-mono text-[12px] text-ink">
              {n}/{points.length} covered
            </span>
          </div>
          <ul className="space-y-1.5">
            {points.map((p, i) => {
              const on = ticks.has(i);
              return (
                <li key={i}>
                  <button
                    disabled={done}
                    onClick={() => setTicks((t) => toggled(t, i))}
                    className={cn('flex w-full items-start gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[13px] leading-snug transition', on ? 'border-ok/40 bg-ok/[0.07]' : 'border-line bg-surface hover:border-ink/30')}
                  >
                    {on ? <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-ok" /> : <Circle size={15} className="mt-0.5 shrink-0 text-faint" />}
                    <span className="flex-1">
                      <Rich text={p.text} />
                      {suggested.has(i) && <Tag className="ml-1.5 align-middle">looks covered</Tag>}
                      {!on && done && (
                        <span className="mt-1 block text-[12px] text-warn">
                          <Rich text={p.why} />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {!done ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<Check size={14} />}
                onClick={() => {
                  setDone(true);
                  onDone(pass, n, points.length);
                }}
              >
                Done comparing
              </Button>
              <span className="text-[11.5px] text-faint">Be honest: a point counts only if you said it clearly.</span>
            </div>
          ) : (
            <Callout className="mt-3" tone={pass ? 'ok' : 'warn'} title={pass ? 'Good recall' : 'Some gaps'}>
              {pass ? 'You covered most of it. The ladder moves you to a longer gap.' : 'The missed points are shown in orange. You will see this again tomorrow; gaps shrink fastest when retested soon.'}
            </Callout>
          )}
        </div>
      )}
    </div>
  );
}

const SELF_RUBRIC = ['A teammate with no context would follow it.', 'I defined every term I used.', 'I could answer "why not the alternative?"'];

/** Pure Set toggle: state updaters must not mutate (StrictMode calls them twice). */
export function toggled<T>(s: Set<T>, v: T): Set<T> {
  const n = new Set(s);
  if (n.has(v)) n.delete(v);
  else n.add(v);
  return n;
}

/** Feynman box: explain in plain words; automatic checks plus a short self-rubric. */
export function ExplainBox({ k, prompt, onDone, done }: { k: string; prompt: string; onDone: () => void; done?: boolean }) {
  const [text] = useDraft(k);
  const checks = explainChecks(text);
  const [self, setSelf] = useState<Set<number>>(new Set());
  const passed = checks.filter((c) => c.ok).length;
  const ready = passed >= 5 && self.size === SELF_RUBRIC.length;
  return (
    <div className="space-y-3">
      <p className="text-[13.5px] text-ink">
        <Rich text={prompt} />
      </p>
      <p className="text-[12px] text-faint">Golden rule: say what you gain, what you lose, and when it is the wrong choice.</p>
      <DraftBox k={k} placeholder="Explain it like you would to a new teammate. Short sentences. One number. One example." rows={6} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="eyebrow mb-1.5">
            Automatic checks · {passed}/{checks.length}
          </div>
          <ul className="space-y-1">
            {checks.map((c) => (
              <li key={c.id} className="flex items-start gap-1.5 text-[12.5px]">
                {c.ok ? <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-ok" /> : <XCircle size={14} className="mt-0.5 shrink-0 text-faint" />}
                <span className={c.ok ? 'text-ink' : 'text-muted'}>
                  {c.label}
                  {!c.ok && text.trim() && <span className="block text-[11.5px] text-faint">{c.tip}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="eyebrow mb-1.5">Self-check (be strict)</div>
          {SELF_RUBRIC.map((r, i) => (
            <label key={i} className="flex cursor-pointer items-start gap-2 py-0.5 text-[12.5px] text-ink">
              <input type="checkbox" className="mt-0.5 accent-[rgb(var(--accent))]" checked={self.has(i)} onChange={() =>
                  setSelf((s) => toggled(s, i))
                } />
              {r}
            </label>
          ))}
          <Button className="mt-2" size="sm" variant={done ? 'success' : 'primary'} disabled={!ready && !done} onClick={onDone} icon={<Check size={14} />}>
            {done ? 'Explained' : ready ? 'Mark explained' : 'Pass 5 checks + self-check'}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** One question at a time, interleaved across topics. Reports each answer. */
export function MixedQuiz({ items, onAnswer, onFinish }: { items: QuizItem[]; onAnswer?: (right: boolean, item: QuizItem) => void; onFinish?: (right: number, total: number) => void }) {
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [answered, setAnswered] = useState(false);
  useEffect(() => {
    setI(0);
    setRight(0);
    setAnswered(false);
  }, [items]);
  if (!items.length) return <p className="text-[12.5px] text-faint">Loading questions…</p>;
  const finished = i >= items.length;
  if (finished)
    return (
      <Callout tone={right / items.length >= 0.7 ? 'ok' : 'warn'} title={`${right}/${items.length} right`}>
        Mixed sets feel harder than one topic at a time. That is the point: you practised choosing the tool, not just recognising it.
      </Callout>
    );
  const item = items[i];
  return (
    <div className="space-y-2">
      <ProgressBar value={i} max={items.length} size="xs" label={`Question ${i + 1} of ${items.length}`} showValue={false} />
      <QuizCard
        key={item.id + i}
        item={item}
        revealSource={false}
        onGraded={(g) => {
          if (answered) return;
          setAnswered(true);
          const ok = g > 0;
          if (ok) setRight((r) => r + 1);
          onAnswer?.(ok, item);
        }}
      />
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="secondary"
          disabled={!answered}
          icon={<ChevronRight size={14} />}
          onClick={() => {
            setAnswered(false);
            const nx = i + 1;
            setI(nx);
            if (nx >= items.length) onFinish?.(right, items.length);
          }}
        >
          {i + 1 < items.length ? 'Next question' : 'Finish'}
        </Button>
      </div>
    </div>
  );
}

/** Worked estimation: try each step, then reveal it (Renkl: fading the steps of a worked example). */
export function EstimationSteps({ e }: { e: Estimation }) {
  const [shown, setShown] = useState(0);
  return (
    <div className="rounded-xl border border-line bg-surface p-3">
      <p className="text-[13.5px] font-medium text-ink">
        <Rich text={e.question} />
      </p>
      <ul className="mt-1.5 list-disc pl-5 text-[12.5px] text-muted">
        {e.assumptions.map((a, i) => (
          <li key={i}>
            <Rich text={a} />
          </li>
        ))}
      </ul>
      <ol className="mt-2 space-y-1.5">
        {e.steps.slice(0, shown).map((s, i) => (
          <li key={i} className="rounded-lg bg-sunken/50 px-2.5 py-1.5 text-[12.5px]">
            <span className="font-mono text-[11px] text-faint">s{i + 1} · </span>
            <Rich text={s.say} />
            <span className="ml-1 font-mono text-[12px] text-ink">
              = {s.value.toLocaleString()} {s.unit}
            </span>
          </li>
        ))}
      </ol>
      {shown < e.steps.length ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={<Lightbulb size={14} />} onClick={() => setShown((x) => x + 1)}>
            Reveal step {shown + 1} of {e.steps.length}
          </Button>
          <span className="text-[11.5px] text-faint">Work out the next number yourself first.</span>
        </div>
      ) : (
        <Callout className="mt-2" tone="ok" title="Answer">
          <Rich text={e.answer} />
        </Callout>
      )}
    </div>
  );
}

export function Flashcards({ cards }: { cards: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<Set<number>>(new Set());
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {cards.map((c, i) => (
        <button
          key={i}
          onClick={() => setOpen((s) => toggled(s, i))}
          className="rounded-lg border border-line bg-surface p-2.5 text-left text-[12.5px] leading-snug transition hover:border-ink/30"
        >
          <div className="font-medium text-ink">
            <Rich text={c.q} />
          </div>
          {open.has(i) ? (
            <div className="mt-1.5 border-t border-line pt-1.5 text-muted">
              <Rich text={c.a} />
            </div>
          ) : (
            <div className="mt-1 flex items-center gap-1 text-[11px] text-faint">
              <RotateCcw size={11} /> Answer in your head, then tap
            </div>
          )}
        </button>
      ))}
    </div>
  );
}

export function StepDot({ state }: { state: 'done' | 'now' | 'todo' }) {
  return state === 'done' ? <CheckCircle2 size={14} className="text-ok" /> : state === 'now' ? <Sparkles size={14} className="text-accent" /> : <Circle size={14} className="text-faint" />;
}
