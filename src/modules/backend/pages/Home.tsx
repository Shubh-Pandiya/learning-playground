import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle, RotateCcw } from 'lucide-react';
import { ProgressBar, Tag } from '@/shared/ui';
import { LESSONS, PHASES } from '../curriculum';
import { CAPSTONES } from '../capstones';
import { done, nextStep, revisionPlan, ROADMAP, stepPath } from '../schedule';
import { useBackend } from '../store';
import { Page, Panel } from '../ui';

export function Home() {
  const p = useBackend((s) => s.progress), revision = revisionPlan(p), next = nextStep(p);
  const completed = ROADMAP.filter((s) => done(s, p)).length;
  return <Page title="Backend Engineering Mastery" sub="A senior/staff backend competency map: learn how systems work, keep them correct, operate them safely and make decisions others can trust. Start with plain English, then work into SDE-2/3 production depth.">
    <Panel title={'Beyond the "top 0.1%" claim'}>
      <p className="text-sm leading-relaxed text-muted">That percentile is marketing, not a credible course outcome. No topic list can rank the world&apos;s engineers. This course develops demonstrable competencies through explanations, practice, failure analysis and decision-making. Sources include DDIA, Google SRE, the AWS Builders&apos; Library, staff-engineering references and official documentation.</p>
      <Link to="/backend/resources" className="mt-3 inline-block text-sm text-accent underline">Sources, limitations and learning evidence</Link>
    </Panel>
    <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
      <Panel title="Revise, then continue">
        <p className="mb-3 text-sm text-muted">{completed}/{ROADMAP.length} steps recorded / 36 lessons / 6 capstones</p><ProgressBar value={completed} max={ROADMAP.length} ariaLabel="Roadmap steps recorded" />
        {revision.away > 0 && <p className="mt-3 text-sm text-muted">{revision.away} days since your last activity. Start with a manageable revision list.</p>}
        <ol className="mt-3 space-y-2" data-testid="backend-revisions">{revision.items.map((r) => <li key={`${r.kind}:${r.id}`}><Link to={`${stepPath(r)}${r.review ? '?review=1' : ''}`} className="flex gap-2 rounded-lg border border-line p-3 text-sm hover:border-accent">
          <RotateCcw size={16} className="mt-0.5 shrink-0 text-accent" /><span>{ROADMAP.find((s) => s.id === r.id)?.title}<span className="mt-1 block text-xs text-muted">{r.reason.join(' / ')}</span></span>
        </Link></li>)}</ol>
        {!revision.items.length && <p className="mt-3 text-sm text-muted">Nothing due now. Finish a lesson to start reviews at 1, 3, 7 and 21 days; retained topics return after 42 untouched days.</p>}
        {revision.more > 0 && <p className="mt-3 text-sm text-muted">{revision.more} more waiting. Clear today&apos;s list first.</p>}
        {next ? <Link data-testid="backend-next" to={stepPath(next)} className="mt-4 flex gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3 text-sm font-semibold"><ArrowRight size={18} className="shrink-0" />Next unfinished step: {next.title}</Link>
          : <p className="mt-4 text-sm text-ok">Roadmap recorded. Continue retrieval and solo practice; completion is not proof of mastery.</p>}
      </Panel>
      <Panel title="Learn, retrieve, transfer">
        <ol className="space-y-2 text-sm text-muted"><li>1. Predict before the reference.</li><li>2. Study a diagram beside its explanation.</li><li>3. Hide it, redraw and recall; compare honestly.</li><li>4. Explain why in everyday words.</li><li>5. Interleave decisions and do a concrete lab.</li><li>6. Space reviews and repair weak rubric areas.</li><li>7. Fade worked guidance into solo timed practice.</li></ol>
        <p className="mt-3 text-xs text-muted">No weeks, start dates or course deadlines. Scores are learner-confirmed coverage, not an independent grade.</p>
      </Panel>
    </div>
    <Panel title="Practice without rebuilding existing courses">
      <div className="flex flex-wrap gap-3 text-sm text-accent">{[['/system-design/path', 'System Design'], ['/databases', 'Databases'], ['/kafka', 'Kafka'], ['/sql', 'SQL'], ['/java-spring', 'Java / Spring'], ['/ai', 'AI']].map(([to, label]) => <Link key={to} to={to} className="underline">{label}</Link>)}</div>
      <p className="mt-3 text-sm text-muted">Core labs are browser exercises and explicit design rehearsals. Optional local labs use synthetic data and include setup, expected observations and cleanup. No hosted backend, paid cloud account or AI API is required.</p>
      <Link className="mt-3 inline-block text-sm text-accent underline" to="/backend/labs">Runnable optional labs</Link>
    </Panel>
    <div className="grid gap-4 md:grid-cols-2">{PHASES.map((phase, i) => <Panel key={phase.id} title={`${i + 1}. ${phase.title}`}>
      <p className="mb-3 text-sm text-muted">{phase.goal}</p><ol className="space-y-2">{LESSONS.filter((l) => l.phase === phase.id).map((l) => <li key={l.id}><Link to={`/backend/learn/${l.id}`} className="flex gap-2 rounded-lg border border-line p-3 text-sm hover:border-accent">{p.units[l.id]?.learnedAt && <CheckCircle size={16} className="mt-0.5 shrink-0 text-ok" />}<span>{LESSONS.indexOf(l) + 1}. {l.title}</span></Link></li>)}</ol>
    </Panel>)}</div>
    <Panel title="Production capstones: worked, faded, solo">
      <p className="mb-3 text-sm text-muted">Try before comparing at every level. Worked study is not independent mastery; each capstone records a 35-minute attempt and specific rubric gaps.</p>
      <div className="grid gap-3 sm:grid-cols-2">{CAPSTONES.map((c, i) => <Link to={`/backend/design/${c.id}`} key={c.id} className="rounded-lg border border-line p-4 hover:border-accent"><Tag>{c.mode}</Tag><h3 className="mt-2 text-sm font-semibold">{i + 1}. {c.title}</h3><p className="mt-1 text-xs text-muted">{p.designs[c.id]?.attempts.length ?? 0} recorded attempts</p></Link>)}</div>
    </Panel>
  </Page>;
}
