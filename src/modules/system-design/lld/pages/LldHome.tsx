import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock, Cpu, GitFork, Layers, Puzzle, Shapes } from 'lucide-react';
import { cn } from '@/shared/cn';
import { buttonClass, ProgressBar, Tag } from '@/shared/ui';
import { LLD_PROBLEMS } from '../data/problems';
import { SOLID } from '../data/solid';
import { DESIGN_PATTERNS } from '../data/patterns';
import { CONCURRENCY, MACHINES } from '../data/concurrency';
import { lldDueIds, useLld, type LldProblemProgress } from '../store';
import type { LldProblem } from '../types';
import { LldPage } from '../ui/Page';

function Pip({ on, label, title }: { on: boolean; label: string; title: string }) {
  return (
    <span title={title} className={cn('grid h-5 w-5 place-items-center rounded font-mono text-[10px] font-semibold', on ? 'bg-ok text-paper' : 'border border-line text-faint')}>
      {label}
    </span>
  );
}

const nextMode = (pr?: LldProblemProgress) => (!pr?.guidedDone ? 'learn' : !pr.buildSolved ? 'build' : 'deep');

function ProblemCard({ p, pr, done }: { p: LldProblem; pr?: LldProblemProgress; done: Record<string, boolean> }) {
  const mastered = !!pr?.guidedDone && !!pr.buildSolved && !!pr.deepDone;
  return (
    <Link
      to={`/system-design/lld/p/${p.id}/${nextMode(pr)}`}
      className={cn('group flex flex-col rounded-xl border bg-surface p-3.5 transition hover:-translate-y-0.5 hover:shadow-lift', mastered ? 'border-ok/50' : 'border-line hover:border-accent/50')}
    >
      <div className="font-mono text-[10px] text-faint">
        #{String(p.num).padStart(2, '0')} · {p.level} · {p.minutes} min · {p.classes.length} classes
      </div>
      <h3 className="mt-0.5 font-mono text-[14px] font-semibold leading-snug group-hover:text-accent">{p.title}</h3>
      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-muted">{p.tagline}</p>
      <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-faint">Tests: {p.tests}</p>
      <div className="mt-auto flex items-center justify-between pt-3">
        <div className="flex gap-1">
          <Pip on={!!pr?.guidedDone} label="L" title="Learn: guided class design" />
          <Pip on={!!done[`approach:${p.id}`]} label="A" title="Approach: the interview framework, step by step" />
          <Pip on={!!pr?.buildSolved} label="B" title="Build: assembled the diagram yourself" />
          <Pip on={!!done[`code:${p.id}`]} label="C" title="Code: Java, call flows and code review" />
          <Pip on={!!pr?.deepDone} label="D" title="Deep dive: extensions, concurrency, interview" />
        </div>
        {mastered ? (
          <Tag size="sm" tone="ok">
            mastered
          </Tag>
        ) : pr && !pr.buildSolved && pr.buildBest > 0 ? (
          <span className="font-mono text-[10px] text-faint">best {pr.buildBest}%</span>
        ) : null}
      </div>
    </Link>
  );
}

export function LldHome() {
  const problems = useLld((s) => s.problems);
  const done = useLld((s) => s.done);
  const cards = useLld((s) => s.cards);
  const last = useLld((s) => s.last);
  const due = lldDueIds(cards).length;
  const solved = LLD_PROBLEMS.filter((p) => problems[p.id]?.buildSolved).length;
  const solidDone = SOLID.filter((s) => done[`solid:${s.id}`]).length;
  const patDone = DESIGN_PATTERNS.filter((p) => done[`pattern:${p.id}`]).length;
  const concDone = (done['lab:race'] ? 1 : 0) + MACHINES.filter((m) => done[`sm:${m.id}`]).length;
  const next = LLD_PROBLEMS.find((p) => !problems[p.id]?.buildSolved);

  const concepts = [
    { to: 'uml', icon: GitFork, title: 'UML class relationships', sub: 'Inheritance, realization, composition, aggregation, association, dependency: the arrows and what they mean in Java.', prog: done.uml ? 1 : 0, total: 1 },
    { to: 'solid', icon: Layers, title: 'SOLID principles', sub: 'Before/after diagrams, the smells that reveal each violation, and when applying it is over-engineering.', prog: solidDone, total: SOLID.length || 5 },
    { to: 'patterns', icon: Puzzle, title: 'Design patterns', sub: 'GoF patterns that LLD interviews actually use, the cue that triggers each, and how to tell look-alikes apart.', prog: patDone, total: DESIGN_PATTERNS.length || 15 },
    { to: 'concurrency', icon: Cpu, title: 'Concurrency and state', sub: 'Step through races and deadlocks, then drive state machines event by event.', prog: concDone, total: 1 + (MACHINES.length || 4) },
  ];

  return (
    <LldPage
      eyebrow={`Low-level design · ${LLD_PROBLEMS.length} interview problems`}
      title="Design the classes, defend every arrow."
      intro={
        <>
          HLD asks which boxes run on which machines. LLD asks what the classes are, who owns whom, where the extension points sit and what happens when two
          threads hit the same object. You assemble class diagrams from a palette with tempting wrong classes; every class and arrow explains what it buys and
          costs, and wrong choices turn red with the reason.
        </>
      }
      right={
        <div className="flex gap-2">
          {last && (
            <Link to={last.path} className={buttonClass({ variant: 'secondary' })}>
              <ArrowRight size={15} />
              Resume {last.label}
            </Link>
          )}
          {next && (
            <Link to={`/system-design/lld/p/${next.id}/${nextMode(problems[next.id])}`} className={buttonClass({ variant: 'primary' })}>
              <ArrowRight size={15} />
              {solved ? 'Next' : 'Start with'} {next.title}
            </Link>
          )}
        </div>
      }
    >
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="rounded-xl border border-line bg-surface px-4 py-3">
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-faint">
            <Shapes size={12} /> How to use this track
          </div>
          <ol className="mt-1.5 grid gap-x-5 gap-y-1 text-[12.5px] leading-snug text-muted sm:grid-cols-2">
            <li>
              <b className="text-ink">1. Foundations first:</b> UML arrows and SOLID (30 min). Every problem's feedback speaks this language.
            </li>
            <li>
              <b className="text-ink">2. Learn a problem:</b> predict each decision before the reveal; watch the call flow animate.
            </li>
            <li>
              <b className="text-ink">3. Build it yourself:</b> drag classes, draw relationships, hit every requirement with zero red.
            </li>
            <li>
              <b className="text-ink">4. Deep dive:</b> interviewer extensions, concurrency hotspots, tradeoffs and SDE-3 follow-ups.
            </li>
          </ol>
        </div>
        <Link
          to="/system-design/lld/review"
          className={cn('flex min-w-[210px] flex-col justify-between rounded-xl border px-3.5 py-3 transition hover:shadow-lift', due ? 'border-accent/60 bg-accent/[0.07]' : 'border-line bg-surface')}
        >
          <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-faint">
            <CalendarClock size={12} /> spaced review
          </div>
          <div className="mt-1 flex items-end justify-between gap-3">
            <span className="font-mono text-2xl font-semibold">{due}</span>
            <span className="text-[12px] text-accent">{due ? 'due now' : `${Object.keys(cards).length} cards learned`}</span>
          </div>
        </Link>
      </div>

      <h2 className="mb-2 mt-7 font-mono text-[13px] font-semibold uppercase tracking-wider text-faint">Foundations</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {concepts.map(({ to, icon: Icon, title, sub, prog, total }) => (
          <Link key={to} to={`/system-design/lld/${to}`} className="group flex flex-col rounded-xl border border-line bg-surface p-3.5 transition hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lift">
            <Icon size={18} className="text-accent" />
            <h3 className="mt-1.5 font-mono text-[13.5px] font-semibold group-hover:text-accent">{title}</h3>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">{sub}</p>
            <div className="mt-auto pt-3">
              <div className="mb-1 font-mono text-[10px] text-faint">
                {prog}/{total}
              </div>
              <ProgressBar value={prog} max={total} ariaLabel={`${title} progress`} size="xs" tone={prog >= total ? 'ok' : 'accent'} />
            </div>
          </Link>
        ))}
      </div>
      {CONCURRENCY.length > 0 && <p className="mt-2 text-[11.5px] text-faint">{CONCURRENCY.length} concurrency topics · {MACHINES.length} state machines</p>}

      <div className="mb-2 mt-7 flex items-end justify-between">
        <h2 className="font-mono text-[13px] font-semibold uppercase tracking-wider text-faint">Interview problems</h2>
        <span className="font-mono text-[11px] text-faint">
          {solved}/{LLD_PROBLEMS.length} built
        </span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {LLD_PROBLEMS.map((p) => (
          <ProblemCard key={p.id} p={p} pr={problems[p.id]} done={done} />
        ))}
      </div>
    </LldPage>
  );
}
