import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle, RotateCcw } from 'lucide-react';
import { ProgressBar, Tag } from '@/shared/ui';
import { PHASES, LESSONS } from '../curriculum';
import { CAPSTONES, guidance, MOCK_MINUTES } from '../capstones';
import { ROADMAP, done, nextStep, revisionPlan, stepPath } from '../schedule';
import { useDb } from '../store';
import { Page, Panel } from '../ui';

export function Home() {
  const p = useDb((s) => s.progress), rev = revisionPlan(p), next = nextStep(p);
  const completed = ROADMAP.filter((s) => done(s, p)).length;
  return <Page title="Database design and scaling" sub="One shared foundation for backend engineers and data engineers. Follow this ordered roadmap at your pace: no start date, weeks or deadlines. Learn the mechanism before choosing a database.">
    <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
      <Panel title="Revise, then continue">
        <p className="mb-2 text-xs text-muted">{completed}/{ROADMAP.length} steps completed · {LESSONS.length} lessons · 9 capstones</p>
        <ProgressBar value={completed} max={ROADMAP.length} ariaLabel="Roadmap steps completed" />
        {rev.away > 0 && <p className="mt-3 text-sm text-muted">{rev.away} days since your last activity. Start with the highest-priority revisions.</p>}
        <ol className="mt-3 space-y-2" data-testid="db-revisions">{rev.items.map((r) => <li key={`${r.kind}:${r.id}`}><Link to={`${stepPath(r)}${r.kind === 'lesson' && r.review ? '?review=1' : ''}`} className="flex gap-2 rounded-lg border border-line p-3 text-sm hover:border-accent">
          <RotateCcw size={16} className="shrink-0 text-accent" /><span>{ROADMAP.find((s) => s.id === r.id)?.title}<span className="block text-xs text-muted">{r.reason.join(' · ')}</span></span>
        </Link></li>)}</ol>
        {!rev.items.length && <p className="mt-3 text-sm text-muted">Nothing due now. Completed lessons return after 1, 3, 7 and 21 days. Retained topics refresh after 42 untouched days.</p>}
        {rev.more > 0 && <p className="mt-2 text-xs text-muted">{rev.more} more waiting. They move up as you clear the list.</p>}
        {next ? <Link data-testid="db-next" to={stepPath(next)} className="mt-4 flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/5 p-3 text-sm font-semibold"><ArrowRight size={16} />Next unfinished step: {next.title}</Link>
          : <p className="mt-4 text-sm text-ok">Roadmap complete. Keep reviewing and use timed attempts to test transfer.</p>}
      </Panel>
      <Panel title="How you learn">
        <ol className="space-y-2 text-sm text-muted">
          <li>1. Predict before opening the reference.</li><li>2. Study a picture with plain-English narration.</li>
          <li>3. Redraw and explain from memory, then compare.</li><li>4. Explain why: gain, cost, number and wrong-choice case.</li>
          <li>5. Mix SDE and DE scenarios, then do a lab.</li><li>6. Space reviews at 1/3/7/21 days.</li>
          <li>7. Worked designs fade into solo attempts.</li><li>8. Use {MOCK_MINUTES}-minute rubric practice and specific gap feedback.</li>
        </ol>
        <div className="mt-4 flex flex-wrap gap-3 text-sm text-accent">
          <Link to="/databases/mixed" className="underline">Mixed review</Link><Link to="/databases/gaps" className="underline">Gap log</Link><Link to="/databases/resources" className="underline">Resources</Link>
        </div>
      </Panel>
    </div>
    <Panel title="Where this fits">
      <p className="text-sm leading-relaxed text-muted">Databases sits between systems and data engineering. This path teaches design and scaling; the existing playgrounds let you practise the underlying queries, schemas and pipelines without duplicated courses.</p>
      <div className="mt-3 flex flex-wrap gap-3 text-sm text-accent"><Link to="/sql" className="underline">Advanced SQL</Link><Link to="/data-modeling" className="underline">Data Modelling</Link><Link to="/de-system-design" className="underline">DE System Design</Link><Link to="/system-design/path" className="underline">System Design path</Link><Link to="/ddia" className="underline">DDIA: the underlying mechanisms</Link></div>
    </Panel>
    <div className="grid gap-4 md:grid-cols-2">{PHASES.map((phase) => <Panel key={phase.id} title={phase.title}>
      <p className="mb-3 text-sm text-muted">{phase.goal}</p><ol className="space-y-2">{LESSONS.filter((l) => l.phase === phase.id).map((l) => <li key={l.id}><Link to={`/databases/learn/${l.id}`} className="flex items-start gap-2 rounded-lg border border-line p-2 text-sm hover:border-accent">
        {!!p.units[l.id]?.learnedAt && <CheckCircle size={15} className="mt-0.5 shrink-0 text-ok" />}<span className="flex-1">{LESSONS.indexOf(l) + 1}. {l.title}</span><Tag>{l.track}</Tag>
      </Link></li>)}</ol>
    </Panel>)}</div>
    <Panel title="Capstones: worked → faded → solo">
      <p className="mb-3 text-sm text-muted">Try first even in worked mode. Guidance decreases along the roadmap; you can choose any level. All designs include a backend use case and a {MOCK_MINUTES}-minute, eight-dimension rubric.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{CAPSTONES.map((c, i) => <Link key={c.id} to={`/databases/design/${c.id}`} className="rounded-lg border border-line p-3 hover:border-accent"><div className="flex flex-wrap gap-1"><Tag>{c.track}</Tag><Tag>{guidance(i)}</Tag>{done({ id: c.id, kind: 'design', title: c.title, group: c.track }, p) && <Tag>done</Tag>}</div><h3 className="mt-2 font-mono text-sm font-semibold">{c.title}</h3><p className="mt-1 text-xs text-muted">{c.use}</p></Link>)}</div>
    </Panel>
  </Page>;
}
