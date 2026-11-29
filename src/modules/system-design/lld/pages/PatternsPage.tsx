import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Globe, MessageSquareQuote, Shuffle, ThumbsDown, ThumbsUp } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Tag } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import { DESIGN_PATTERNS, PATTERN_EXERCISE } from '../data/patterns';
import { useLld } from '../store';
import type { DesignPattern } from '../types';
import { MiniUml, SortBoard } from '../ui/Mini';
import { LldPage, Section } from '../ui/Page';

const FAMILIES: DesignPattern['family'][] = ['Creational', 'Structural', 'Behavioral'];
const FAMILY_SUB: Record<DesignPattern['family'], string> = {
  Creational: 'Who creates objects, and how the caller stays unaware of the concrete class',
  Structural: 'How objects are wrapped and composed to add behaviour or adapt interfaces',
  Behavioral: 'How responsibilities and algorithms are distributed and objects communicate',
};

export function PatternsPage() {
  const done = useLld((s) => s.done);
  const mark = useLld((s) => s.mark);
  const n = DESIGN_PATTERNS.filter((p) => done[`pattern:${p.id}`]).length;
  return (
    <LldPage
      eyebrow={`LLD foundations · 3 of 4 · ${DESIGN_PATTERNS.length} patterns`}
      title="Patterns are answers to recurring change requests"
      intro="Learn each pattern by its cue (the interviewer sentence that should make you reach for it) and by the look-alike it gets confused with. Names matter less than the change they absorb."
      right={<span className="font-mono text-[12px] text-faint">{n}/{DESIGN_PATTERNS.length} studied</span>}
    >
      <div className="space-y-7">
        {FAMILIES.map((f) => (
          <Section key={f} title={f} sub={FAMILY_SUB[f]}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DESIGN_PATTERNS.filter((p) => p.family === f).map((p) => (
                <Link key={p.id} to={`/system-design/lld/patterns/${p.id}`} className={cn('group flex flex-col rounded-xl border bg-surface p-3.5 transition hover:-translate-y-0.5 hover:shadow-lift', done[`pattern:${p.id}`] ? 'border-ok/50' : 'border-line hover:border-accent/50')}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-mono text-[14px] font-semibold group-hover:text-accent">{p.name}</h3>
                    {done[`pattern:${p.id}`] && <CheckCircle2 size={14} className="text-ok" />}
                  </div>
                  <p className="mt-1 text-[12px] leading-relaxed text-muted"><Rich text={p.intent} /></p>
                  {p.cues[0] && <p className="mt-auto pt-2 text-[11.5px] italic leading-snug text-faint">“{p.cues[0]}”</p>}
                </Link>
              ))}
            </div>
          </Section>
        ))}
        {PATTERN_EXERCISE.items.length > 0 && (
          <Section title="Interleaved drill: which pattern?" sub="Mixed prompts, as an interviewer would phrase them. Discriminating between look-alikes is the skill.">
            <SortBoard ex={PATTERN_EXERCISE} onDone={() => mark(`ex:${PATTERN_EXERCISE.id}`)} />
          </Section>
        )}
      </div>
    </LldPage>
  );
}

export function PatternDetail() {
  const { id } = useParams();
  const mark = useLld((s) => s.mark);
  const grade = useLld((s) => s.grade);
  const done = useLld((s) => !!s.done[`pattern:${id}`]);
  const p = DESIGN_PATTERNS.find((x) => x.id === id);
  if (!p) return <Navigate to="/system-design/lld/patterns" replace />;
  const i = DESIGN_PATTERNS.indexOf(p);
  const next = DESIGN_PATTERNS[i + 1];
  return (
    <LldPage
      eyebrow={`${p.family} pattern · ${i + 1} of ${DESIGN_PATTERNS.length}`}
      title={p.name}
      intro={<Rich text={p.intent} />}
      right={<Link to="/system-design/lld/patterns" className="flex items-center gap-1 font-mono text-[12px] text-faint hover:text-ink"><ArrowLeft size={13} /> all patterns</Link>}
    >
      <div className="grid gap-4 lg:grid-cols-[1fr_440px]">
        <div className="space-y-3">
          <div className="rounded-xl border border-bad/30 bg-bad/[0.04] px-4 py-3 text-[13px] leading-relaxed">
            <b className="text-bad">The problem: </b><Rich text={p.problem} />
          </div>
          <div className="rounded-xl border border-line bg-surface p-3">
            <div className="eyebrow mb-1.5">Participants</div>
            <div className="space-y-1">
              {p.participants.map((x) => (
                <div key={x.role} className="grid grid-cols-[140px_1fr] gap-2 text-[12.5px] leading-snug">
                  <span className="font-mono font-semibold">{x.role}</span>
                  <span className="text-muted"><Rich text={x.does} /></span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-accent/35 bg-accent/[0.04] p-3">
            <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-accent"><MessageSquareQuote size={13} /> Interview cues</div>
            <ul className="space-y-0.5 text-[12.5px] italic leading-snug">{p.cues.map((c, k) => <li key={k}>“{c}”</li>)}</ul>
          </div>
        </div>
        <MiniUml d={p.structure} title="Structure" height={300} />
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-ok/35 bg-surface p-3">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ok"><ThumbsUp size={13} /> Use when</div>
          <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.useWhen.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
        </div>
        <div className="rounded-xl border border-bad/35 bg-surface p-3">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-bad"><ThumbsDown size={13} /> Avoid when</div>
          <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.avoidWhen.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold"><Globe size={13} className="text-info" /> In the wild</div>
          <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.inTheWild.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
        </div>
      </div>

      {p.confusedWith.length > 0 && (
        <Section className="mt-6" title="Don't confuse it with" sub="The distinguishing question">
          <div className="grid gap-2 md:grid-cols-2">
            {p.confusedWith.map((c) => (
              <div key={c.pattern} className="flex gap-2 rounded-xl border border-violet/35 bg-violet/[0.04] px-3 py-2.5">
                <Shuffle size={14} className="mt-0.5 shrink-0 text-violet" />
                <div className="text-[12.5px] leading-relaxed"><Tag size="sm" tone="violet">{c.pattern}</Tag> <Rich text={c.difference} /></div>
              </div>
            ))}
          </div>
        </Section>
      )}

      <Section className="mt-6" title="Scenario check" sub="Answering marks the pattern studied and schedules it for review">
        <div className="grid gap-3 md:grid-cols-2">{p.quiz.map((q) => <QuizCard key={q.id} item={q} onGraded={(g) => { grade(q.id, g); mark(`pattern:${p.id}`); }} />)}</div>
      </Section>

      <div className="mt-6 flex items-center justify-between">
        {done ? <span className="flex items-center gap-1.5 text-[12.5px] text-ok"><CheckCircle2 size={15} /> studied</span> : <span />}
        {next && <Link to={`/system-design/lld/patterns/${next.id}`} className="font-mono text-[12.5px] text-accent hover:underline">Next: {next.name} →</Link>}
      </div>
    </LldPage>
  );
}
