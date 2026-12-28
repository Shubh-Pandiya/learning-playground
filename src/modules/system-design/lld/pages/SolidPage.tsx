import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Coffee, Scale } from 'lucide-react';
import { cn } from '@/shared/cn';
import { Rich } from '../../ui/Rich';
import { QuizCard } from '../../ui/Quiz';
import { SOLID } from '../data/solid';
import { useLld } from '../store';
import { MiniUml, SortBoard } from '../ui/Mini';
import { LldPage, Section } from '../ui/Page';
import { LldNotFound } from '../ui/LldNotFound';

export function SolidPage() {
  const { id } = useParams();
  const done = useLld((s) => s.done);
  const mark = useLld((s) => s.mark);
  const grade = useLld((s) => s.grade);
  if (id && !SOLID.some((x) => x.id === id)) return <LldNotFound noun="SOLID principle" id={id} section="solid" />;
  const p = SOLID.find((x) => x.id === id) ?? SOLID[0];
  if (!p) return <LldPage eyebrow="LLD foundations" title="SOLID">Content is loading.</LldPage>;
  const idx = SOLID.indexOf(p);
  const next = SOLID[idx + 1];

  return (
    <LldPage
      eyebrow="LLD foundations · 2 of 4 · SOLID"
      title={`${p.letter}: ${p.name}`}
      intro={<Rich text={p.oneLiner} />}
      right={
        <div className="flex max-w-full overflow-x-auto rounded-lg border border-line bg-sunken/60 p-0.5">
          {SOLID.map((s) => (
            <Link key={s.id} to={`/system-design/lld/solid/${s.id}`} title={s.name} className={cn('relative grid h-8 w-9 place-items-center rounded-md font-mono text-[14px] font-semibold transition', s.id === p.id ? 'bg-surface text-accent shadow-sm' : 'text-muted hover:text-ink')}>
              {s.letter}
              {done[`solid:${s.id}`] && <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-ok" />}
            </Link>
          ))}
        </div>
      }
    >
      <div className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[13px] italic leading-relaxed text-muted">
        <Rich text={p.formal} />
      </div>

      <div className="mt-5 grid gap-3 lg:grid-cols-2">
        <MiniUml d={p.before} title="Before: the violation" tone="bad" height={250} />
        <MiniUml d={p.after} title="After: principle applied" tone="ok" height={250} />
      </div>
      <p className="mt-3 rounded-xl border border-accent/35 bg-accent/[0.05] px-4 py-2.5 text-[13px] leading-relaxed">
        <b className="text-accent">What changed and its impact: </b>
        <Rich text={p.impact} />
      </p>

      <div className="mt-5 grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-semibold"><AlertTriangle size={13} className="text-warn" /> Smells that reveal a violation</div>
          <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.smells.map((s, k) => <li key={k}>• <Rich text={s} /></li>)}</ul>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-semibold"><Coffee size={13} className="text-info" /> Where Java / Spring applies it</div>
          <ul className="space-y-1 text-[12px] leading-snug text-muted">{p.inJava.map((s, k) => <li key={k}>• <Rich text={s} /></li>)}</ul>
        </div>
        <div className="rounded-xl border border-warn/40 bg-warn/[0.05] p-3">
          <div className="mb-1.5 flex items-center gap-1.5 font-mono text-[12px] font-semibold"><Scale size={13} className="text-warn" /> When it is over-engineering</div>
          <p className="text-[12px] leading-relaxed text-muted"><Rich text={p.overdo} /></p>
        </div>
      </div>

      <Section className="mt-7" title="Drill" sub="Sorting forces the discrimination interviews test: is this a violation, and of what?">
        <SortBoard key={p.exercise.id} ex={p.exercise} onDone={() => { mark(`solid:${p.id}`); mark(`ex:${p.exercise.id}`); }} />
      </Section>

      <Section className="mt-7" title="Scenario questions" sub="Answers feed your spaced review">
        <div className="grid gap-3 md:grid-cols-2">{p.quiz.map((q) => <QuizCard key={q.id} item={q} onGraded={(g) => grade(q.id, g)} />)}</div>
      </Section>

      <div className="mt-6 flex items-center justify-between">
        {done[`solid:${p.id}`] ? <span className="flex items-center gap-1.5 text-[12.5px] text-ok"><CheckCircle2 size={15} /> {p.name} done</span> : <span className="text-[12px] text-faint">Finish the drill to mark this principle done.</span>}
        {next ? <Link to={`/system-design/lld/solid/${next.id}`} className="font-mono text-[12.5px] text-accent hover:underline">Next: {next.letter} · {next.name} →</Link> : <Link to="/system-design/lld/patterns" className="font-mono text-[12.5px] text-accent hover:underline">Next: design patterns →</Link>}
      </div>
    </LldPage>
  );
}
