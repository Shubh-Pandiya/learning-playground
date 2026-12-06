import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Button, Callout, Tag } from '@/shared/ui';
import { useSd } from '../../store';
import type { QuizItem } from '../../ui/Quiz';
import { Rich } from '../../ui/Rich';
import { DESIGNS, designMeta } from '../index';
import { RESOURCES } from '../data/resources';
import { BASE } from '../plan';
import { DIMS, ROADMAP, emptyPath, isStepDone } from '../schedule';
import type { Resource } from '../types';
import { isUnitId, mixedSet } from '../units';
import { MixedQuiz, SectionTitle } from '../ui';
import { Back } from './UnitLoop';

/** Interleaved review: questions from several learned units, never two from the same topic in a row. */
export function MixedReview() {
  const path = useSd((s) => s.path) ?? emptyPath();
  const record = useSd((s) => s.pathMixed);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const [items, setItems] = useState<QuizItem[]>([]);
  const units = ROADMAP.filter((s) => s.kind !== 'design' && isUnitId(s.id));
  const learned = units.filter((s) => isStepDone(s, path)).map((s) => s.id);
  // Until a few units are learned, mix from the first units of the path so the drill still works.
  const pool = learned.length >= 4 ? learned : [...new Set([...learned, ...units.slice(0, 8).map((s) => s.id)])];
  const key = pool.join(',');
  useEffect(() => {
    let live = true;
    setItems([]);
    mixedSet(pool, 8, seed).then((x) => live && setItems(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, seed]);
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <Back />
        <h1 className="mt-2 font-mono text-[20px] font-semibold text-ink">Mixed review</h1>
        <p className="mt-1 text-[13px] text-muted">
          8 questions drawn from {learned.length >= 4 ? `the ${learned.length} units you have learned` : 'the first units of the path (learn 4 units to mix only your own)'}. Topics are shuffled
          so you must first work out which tool the question is about. That is the skill an interview tests.
        </p>
        <p className="mt-1 font-mono text-[11.5px] text-faint">
          All-time: {path.mixed.right}/{path.mixed.total} right
        </p>
        <div className="mt-4">
          <MixedQuiz items={items} onAnswer={(ok) => record(ok)} />
        </div>
        <Button className="mt-4" size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={() => setSeed((s) => s + 7)}>
          New mixed set
        </Button>
      </div>
    </div>
  );
}

/** Picks the design you practised least recently (never-tried first, in path order) and opens it timed. */
export function MockPick() {
  const designs = useSd((s) => s.path?.designs) ?? {};
  const pick = useMemo(() => {
    const last = (id: string) => designs[id]?.attempts.at(-1)?.at ?? '';
    return [...DESIGNS].sort((a, b) => last(a.id).localeCompare(last(b.id)))[0];
  }, [designs]);
  return <Navigate replace to={`${BASE}/design/${pick.id}?mode=timed`} />;
}

const KIND_LABEL: Record<Resource['kind'], string> = {
  course: 'Courses and guides',
  book: 'Books',
  paper: 'Key papers',
  blog: 'Engineering blogs',
  science: 'Learning science (why this path works)',
  tool: 'Tools',
};

export function Resources() {
  const order: Resource['kind'][] = ['course', 'book', 'paper', 'blog', 'tool', 'science'];
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <Back />
        <h1 className="mt-2 font-mono text-[20px] font-semibold text-ink">Resources</h1>
        <p className="mt-1 text-[13px] text-muted">
          Hand-picked, primary sources first. Every link was checked when this list was made; sites change, so report any that break. Nothing is copied into the app: these are
          for going deeper. <b>Free</b> means you can read the whole thing at no cost.
        </p>
        <Callout className="mt-3" tone="tip" title="How to use them without wasting time">
          Read after you attempt, not before (try first, then compare). After reading, close it and write the main idea from memory. Rereading and highlighting feel productive but help
          far less than testing yourself (Dunlosky et al., 2013).
        </Callout>
        {order.map((k) => {
          const xs = RESOURCES.filter((r) => r.kind === k);
          if (!xs.length) return null;
          return (
            <section key={k} className="mt-6">
              <SectionTitle title={KIND_LABEL[k]} />
              <ul className="grid gap-2 md:grid-cols-2">
                {xs.map((r) => (
                  <li key={r.url} className="rounded-xl border border-line bg-surface p-3">
                    <a href={r.url} target="_blank" rel="noreferrer" className="group flex items-start gap-1.5 text-[13px] font-medium text-ink">
                      <span className="underline decoration-line underline-offset-2 group-hover:decoration-ink">{r.title}</span>
                      <ExternalLink size={12} className="mt-1 shrink-0 text-faint" />
                    </a>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-faint">
                      {r.by}
                      <Tag tone={r.free ? 'ok' : 'warn'}>{r.free ? 'free' : 'paid'}</Tag>
                    </div>
                    <p className="mt-1 text-[12px] leading-snug text-muted">{r.note}</p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        <p className="mt-6 text-[11.5px] text-faint">Labs in this app are simulations unless a lab says it runs real software on your machine. Numbers marked "about" are rough, for estimation.</p>
      </div>
    </div>
  );
}

/** Gap log: every missed reference point from design attempts, open first, grouped by dimension. */
export function Gaps() {
  const gaps = useSd((s) => s.path?.gaps) ?? {};
  const [showClosed, setShowClosed] = useState(false);
  const all = Object.values(gaps).sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  const open = all.filter((g) => !g.closed);
  const list = showClosed ? all : open;
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <Back />
        <h1 className="mt-2 font-mono text-[20px] font-semibold text-ink">Gap log</h1>
        <p className="mt-1 text-[13px] text-muted">
          Points you missed in design attempts. A gap closes when a later attempt covers it. The dimension with the most open gaps is what to practise next.
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {DIMS.map((d) => {
            const n = open.filter((g) => g.dim === d.id).length;
            return (
              <Tag key={d.id} tone={n ? 'warn' : 'neutral'}>
                {d.label}: {n}
              </Tag>
            );
          })}
        </div>
        <label className="mt-3 flex items-center gap-2 text-[12px] text-muted">
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> Show closed gaps ({all.length - open.length})
        </label>
        {list.length === 0 ? (
          <p className="mt-6 text-[13px] text-faint">
            No gaps yet. Try a <Link className="underline" to={`${BASE}/mock`}>timed mock</Link>; anything you miss shows up here.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {list.map((g) => (
              <li key={g.id} className={cn('rounded-xl border p-3 text-[12.5px] leading-snug', g.closed ? 'border-ok/30 bg-ok/[0.04] opacity-75' : 'border-line bg-surface')}>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <Link to={`${BASE}/design/${g.design}?mode=timed`} className="font-mono text-accent underline">
                    {designMeta(g.design)?.title ?? g.design}
                  </Link>
                  <Tag>{DIMS.find((d) => d.id === g.dim)?.label}</Tag>
                  {g.closed && <Tag tone="ok">closed</Tag>}
                  <span className="text-faint">{new Date(g.at).toLocaleDateString()}</span>
                </div>
                <p className="mt-1 text-ink">
                  <Rich text={g.text} />
                </p>
                <p className="mt-0.5 text-warn">
                  <Rich text={g.why} />
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
