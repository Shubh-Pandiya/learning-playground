import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, BookOpen, CheckCircle2, Code2, Dumbbell, Globe, Lightbulb, MessageSquareQuote, PlayCircle, Shuffle, ThumbsDown, ThumbsUp, UserCheck } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Tag } from '@/shared/ui';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import { DESIGN_PATTERNS, PATTERN_EXERCISE } from '../data/patterns';
import { useLld } from '../store';
import { useLab } from '../data/code';
import { DeepInterview } from '../../internals/deep/DeepInterview';
import { BeforeAfter, CodeQuiz, SlotDiagram, Terms } from '../ui/Code';
import { SeqView } from '../ui/Seq';
import type { DesignPattern } from '../types';
import { MiniUml, SortBoard } from '../ui/Mini';
import { LldPage, Section } from '../ui/Page';
import { LldNotFound } from '../ui/LldNotFound';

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

const TABS = [
  { id: 'understand', label: 'Understand', icon: BookOpen },
  { id: 'code', label: 'Code', icon: Code2 },
  { id: 'run', label: 'See it run', icon: PlayCircle },
  { id: 'practice', label: 'Practice', icon: Dumbbell },
  { id: 'interview', label: 'Interview', icon: UserCheck },
] as const;
type TabId = (typeof TABS)[number]['id'];

export function PatternDetail() {
  const { id = '' } = useParams();
  const [sp, setSp] = useSearchParams();
  const lab = useLab(id);
  const mark = useLld((s) => s.mark);
  const grade = useLld((s) => s.grade);
  const done = useLld((s) => !!s.done[`pattern:${id}`]);
  const practiced = useLld((s) => !!s.done[`practice:${id}`]);
  const [, setGraded] = useState<Set<string>>(new Set());
  const p = DESIGN_PATTERNS.find((x) => x.id === id);
  if (!p) return <LldNotFound noun="Design pattern" id={id} section="patterns" />;
  const i = DESIGN_PATTERNS.indexOf(p);
  const next = DESIGN_PATTERNS[i + 1];
  const tabs = lab ? TABS : TABS.filter((t) => t.id === 'understand' || t.id === 'practice');
  const want = sp.get('tab') as TabId | null;
  const tab: TabId = tabs.some((t) => t.id === want) ? (want as TabId) : 'understand';
  const go = (t: TabId) => {
    setSp(t === 'understand' ? {} : { tab: t }, { replace: true });
    document.getElementById('lld-pattern-top')?.scrollIntoView({ block: 'start' });
  };
  const practiceIds = [...p.quiz.map((q) => q.id), ...(lab ? [...lab.misuse, ...lab.lookalike].map((q) => q.id).concat('complete') : [])];
  const onGrade = (qid: string, g?: Parameters<typeof grade>[1]) => {
    if (g !== undefined) grade(qid, g);
    mark(`pattern:${p.id}`);
    setGraded((prev) => {
      const nx = new Set(prev).add(qid);
      if (practiceIds.every((x) => nx.has(x))) mark(`practice:${p.id}`);
      return nx;
    });
  };
  const nextTab = tabs[tabs.findIndex((t) => t.id === tab) + 1];

  return (
    <LldPage
      eyebrow={`${p.family} pattern · ${i + 1} of ${DESIGN_PATTERNS.length}`}
      title={p.name}
      intro={<Rich text={lab?.plain ?? p.intent} />}
      right={<Link to="/system-design/lld/patterns" className="flex items-center gap-1 font-mono text-[12px] text-faint hover:text-ink"><ArrowLeft size={13} /> all patterns</Link>}
    >
      <div id="lld-pattern-top" className="sticky top-0 z-10 -mx-2 mb-4 flex flex-wrap items-center gap-2 bg-paper/95 px-2 py-1.5 backdrop-blur">
        <div className="flex max-w-full overflow-x-auto rounded-lg border border-line bg-sunken/60 p-0.5">
          {tabs.map(({ id: tid, label, icon: Icon }, k) => (
            <button key={tid} onClick={() => go(tid)} className={cn('flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[11.5px] transition', tid === tab ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink')}>
              <span className="text-[10px] text-faint">{k + 1}</span> <Icon size={12} /> {label}
              {tid === 'practice' && practiced && <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-ok" />}
            </button>
          ))}
        </div>
        {lab === undefined && <span className="font-mono text-[11px] text-faint">loading code…</span>}
        <span className="hidden text-[11.5px] text-faint md:inline">Read the idea → see the code → watch it run → practice → answer like a senior.</span>
      </div>

      {tab === 'understand' && (
        <div className="space-y-4">
          {lab && (
            <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
              <div className="rounded-xl border border-info/35 bg-info/[0.05] px-4 py-3">
                <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-info"><Lightbulb size={13} /> Picture it: {lab.analogy.title}</div>
                <p className="text-[13.5px] leading-relaxed"><Rich text={lab.analogy.text} /></p>
              </div>
              <Terms terms={lab.terms} />
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-[1fr_440px]">
            <div className="space-y-3">
              <div className="rounded-xl border border-bad/30 bg-bad/[0.04] px-4 py-3 text-[13px] leading-relaxed">
                <b className="text-bad">The problem in a real codebase: </b><Rich text={p.problem} />
              </div>
              <div className="rounded-xl border border-line bg-surface p-3">
                <div className="eyebrow mb-1.5">Who does what</div>
                <div className="space-y-1">
                  {p.participants.map((x) => (
                    <div key={x.role} className="grid grid-cols-[150px_1fr] gap-2 text-[12.5px] leading-snug">
                      <span className="font-mono font-semibold"><Rich text={x.role} /></span>
                      <span className="text-muted"><Rich text={x.does} /></span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-accent/35 bg-accent/[0.04] p-3">
                <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-accent"><MessageSquareQuote size={13} /> Interview cues: when you hear this, think {p.name}</div>
                <ul className="space-y-0.5 text-[12.5px] italic leading-snug">{p.cues.map((c, k) => <li key={k}>“{c}”</li>)}</ul>
              </div>
            </div>
            <MiniUml d={p.structure} title="Structure (class diagram)" height={300} />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-ok/35 bg-surface p-3">
              <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ok"><ThumbsUp size={13} /> Use when</div>
              <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.useWhen.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
            </div>
            <div className="rounded-xl border border-bad/35 bg-surface p-3">
              <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-bad"><ThumbsDown size={13} /> Avoid when</div>
              <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.avoidWhen.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
            </div>
            <div className="rounded-xl border border-line bg-surface p-3">
              <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold"><Globe size={13} className="text-info" /> In the wild (JDK / Spring)</div>
              <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.inTheWild.map((x, k) => <li key={k}>• <Rich text={x} /></li>)}</ul>
            </div>
          </div>
          {p.confusedWith.length > 0 && (
            <Section title="Don't confuse it with" sub="Ask the distinguishing question">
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
        </div>
      )}

      {tab === 'code' && lab && <BeforeAfter lab={lab} />}

      {tab === 'run' && lab && (
        <div className="space-y-3">
          <p className="text-[13px] text-muted">Press play (or step). Each arrow is one method call. The highlighted line is the code running at that moment.</p>
          <SeqView d={lab.seq} code={lab.after.code} />
          <MiniUml d={p.structure} title="The same classes, as a class diagram" height={240} />
        </div>
      )}

      {tab === 'practice' && (
        <div className="space-y-6">
          <Section title="1 · Identify it" sub="A scenario as an interviewer would say it">
            <div className="grid gap-3 md:grid-cols-2">{p.quiz.map((q) => <QuizCard key={q.id} item={q} onGraded={(g) => onGrade(q.id, g)} />)}</div>
          </Section>
          {lab && (
            <>
              <Section title="2 · Complete the class diagram" sub="Rebuild the shape from memory: which class goes where?">
                <SlotDiagram d={p.structure} hide={lab.complete.hide} decoys={lab.complete.decoys} prompt={lab.complete.prompt} why={lab.complete.why} onDone={() => onGrade('complete')} />
              </Section>
              <Section title="3 · Spot the misuse" sub="Code that claims to use the pattern, but gets it wrong">
                <div className="grid gap-3 lg:grid-cols-2">{lab.misuse.map((q) => <CodeQuiz key={q.id} item={q} onGraded={(g) => onGrade(q.id, g)} />)}</div>
              </Section>
              <Section title="4 · Pick between look-alikes" sub="Sometimes the answer is a different pattern">
                <div className="grid gap-3 md:grid-cols-2">{lab.lookalike.map((q) => <QuizCard key={q.id} item={q} onGraded={(g) => onGrade(q.id, g)} />)}</div>
              </Section>
            </>
          )}
          {PATTERN_EXERCISE.items.length > 0 && <p className="text-[12px] text-faint">More mixed practice: the “which pattern?” drill on the <Link className="text-accent hover:underline" to="/system-design/lld/patterns">patterns page</Link>.</p>}
        </div>
      )}

      {tab === 'interview' && lab && (
        <div className="space-y-4">
          <div className="rounded-xl border border-warn/40 bg-warn/[0.05] px-4 py-3">
            <div className="mb-1 flex items-center gap-1.5 font-mono text-[12px] font-semibold text-warn"><AlertTriangle size={13} /> Mistakes interviewers catch</div>
            <ul className="space-y-1 text-[13px] leading-snug">{lab.mistakes.map((m, k) => <li key={k}>• <Rich text={m} /></li>)}</ul>
          </div>
          <DeepInterview d={lab} />
        </div>
      )}

      <div className="mt-6 flex items-center justify-between">
        {done ? <span className="flex items-center gap-1.5 text-[12.5px] text-ok"><CheckCircle2 size={15} /> studied{practiced ? ' · all practice done' : ''}</span> : <span />}
        {nextTab ? (
          <button onClick={() => go(nextTab.id)} className="font-mono text-[12.5px] text-accent hover:underline">Next: {nextTab.label} →</button>
        ) : (
          next && <Link to={`/system-design/lld/patterns/${next.id}`} className="font-mono text-[12.5px] text-accent hover:underline">Next pattern: {next.name} →</Link>
        )}
      </div>
    </LldPage>
  );
}
