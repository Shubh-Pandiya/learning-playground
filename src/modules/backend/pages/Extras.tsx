import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/shared/ui';
import { CAPSTONES, DIMS } from '../capstones';
import { LESSONS } from '../curriculum';
import { QUESTIONS } from '../questions';
import { LOCAL_LABS } from '../localLabs';
import { useBackend } from '../store';
import { Page, Panel, Quiz } from '../ui';

export function Mixed() {
  const [index, setIndex] = useState(0), p = useBackend((s) => s.progress), [picks, setPicks] = useState<Record<string, number>>({});
  // Jump across the curriculum before returning to adjacent lessons.
  const order = Array.from({ length: 12 }, (_, i) => [i * 3, ((i + 4) % 12) * 3 + 1, ((i + 8) % 12) * 3 + 2]).flat();
  const q = QUESTIONS[order[index]];
  return <Page title="Mixed backend decisions" sub="Switch between distinct competency areas. Decide from the workload and failure mode, not the last tool you read about.">
    <Panel title={`Question ${index + 1} / ${QUESTIONS.length}`}><Quiz key={q.id} question={q} pick={picks[q.id]} onPick={(i) => setPicks((m) => ({ ...m, [q.id]: i }))} /><Button className="mt-4" onClick={() => setIndex((n) => (n + 1) % QUESTIONS.length)}>Next problem type</Button></Panel>
    <p className="text-sm text-muted">{p.mixed.right}/{p.mixed.total} choices correct across practice. Repetition is practice, not an exam score.</p>
  </Page>;
}
export function Gaps() {
  const p = useBackend((s) => s.progress);
  const gaps = CAPSTONES.flatMap((c) => {
    const a = p.designs[c.id]?.attempts.at(-1);
    return a ? DIMS.flatMap((d) => c.ref[d.id].flatMap((point, i) => a.covered[d.id]?.includes(i) ? [] : [{ c, d, point }])) : [];
  });
  return <Page title="Specific competency gaps" sub="Missing points from the latest attempt at each capstone. A later attempt covering a point closes it; an empty log before practice proves nothing.">
    {!gaps.length && <Panel title="No recorded open gaps"><p className="text-sm text-muted">Attempt a production brief and compare honestly to discover what needs repair.</p></Panel>}
    {gaps.map(({ c, d, point }) => <Panel key={`${c.id}:${d.id}:${point.a}`} title={`${c.title} / ${d.title}`}><p className="text-sm">{point.a}</p><p className="mt-2 text-sm text-muted">Why: {point.why}</p><div className="mt-3 flex flex-wrap gap-3 text-sm text-accent"><Link to={`/backend/learn/${d.lesson}`} className="underline">Repair competency</Link><Link to={`/backend/design/${c.id}`} className="underline">Redo this brief</Link></div></Panel>)}
  </Page>;
}
export function Labs() {
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.getElementById(hash.slice(1))?.scrollIntoView(); }, [hash]);
  return <Page title="Optional runnable labs" sub="The core course remains browser-first. These bounded exercises provide real observations using synthetic data, with explicit prerequisites, cleanup and production limitations.">
    {LOCAL_LABS.map((lab) => <div key={lab.id} id={lab.id} className="scroll-mt-4"><Panel title={lab.title}><p className="text-sm">{lab.setup}</p><pre tabIndex={0} role="region" aria-label={`${lab.title} commands`} className="my-4 max-w-full overflow-x-auto rounded-lg border border-line bg-paper p-3 text-xs leading-relaxed"><code>{lab.commands}</code></pre>
      <p className="text-sm"><strong>Try:</strong> {lab.experiment}</p><p className="mt-3 text-sm"><strong>Expected:</strong> {lab.expected}</p><p className="mt-3 text-sm"><strong>Cleanup:</strong> {lab.cleanup}</p><p className="mt-3 text-sm text-muted"><strong>Limit:</strong> {lab.limitation}</p>
      <div className="mt-3 flex flex-wrap gap-3 text-sm text-accent">{lab.lessons.map((id) => <Link key={id} to={`/backend/learn/${id}`} className="underline">{LESSONS.find((l) => l.id === id)?.title}</Link>)}</div>
    </Panel></div>)}
  </Page>;
}
export function Resources() {
  const refs = [...new Map(LESSONS.map((l) => [l.source.url, l.source])).values()];
  return <Page title="Evidence, sources and limitations" sub="An evidence-informed competency map, not a ranking system. These are original teaching explanations; primary references supply deeper mechanisms and current product semantics.">
    <Panel title="Core references"><div className="space-y-3 text-sm">
      <p><a className="text-accent underline" href="https://martin.kleppmann.com/2017/03/27/designing-data-intensive-applications.html" target="_blank" rel="noreferrer">Designing Data-Intensive Applications</a>: paid book; data models, storage and distributed correctness. This author page describes the 2017 first edition; verify current edition availability separately. The course does not reproduce the book.</p>
      <p><a className="text-accent underline" href="https://sre.google/books/" target="_blank" rel="noreferrer">Google SRE books</a>: free online reliability, SLO and operations references.</p>
      <p><a className="text-accent underline" href="https://aws.amazon.com/builders-library/" target="_blank" rel="noreferrer">AWS Builders&apos; Library</a>: production experience and trade-offs, not universal vendor-independent prescriptions.</p>
      <p><a className="text-accent underline" href="https://www.noidea.dog/staff" target="_blank" rel="noreferrer">The Staff Engineer&apos;s Path</a>: paid book by Tanya Reilly; the author also links library options. <a className="text-accent underline" href="https://staffeng.com/guides/" target="_blank" rel="noreferrer">StaffEng guides</a> are a separate free resource, not the same book.</p>
    </div></Panel>
    <Panel title="Official and primary technical references"><div className="grid gap-3 sm:grid-cols-2">{refs.map((r) => <a key={r.url} href={r.url} target="_blank" rel="noreferrer" className="rounded-lg border border-line p-3 text-sm text-accent hover:border-accent">{r.title}</a>)}</div></Panel>
    <Panel title="Why this learning loop"><p className="text-sm leading-relaxed text-muted">Retrieval, distributed practice, interleaving and worked-example fading are evidence-informed aids, not guarantees. The 1/3/7/21-day ladder, 80% self-coverage threshold and daily caps are transparent course heuristics, not a scientifically universal optimum. Analogies introduce mechanisms; production cases expose where those analogies stop working.</p>
      <div className="mt-3 space-y-2 text-sm"><a className="block text-accent underline" href="https://doi.org/10.1177/1529100612453266" target="_blank" rel="noreferrer">Dunlosky et al.: learning-technique evidence review (2013)</a><a className="block text-accent underline" href="https://ies.ed.gov/ncee/wwc/PracticeGuide/1" target="_blank" rel="noreferrer">IES practice guide: organizing instruction and study</a></div>
    </Panel>
    <Panel title="What completion does not prove"><p className="text-sm leading-relaxed text-muted">Reading, word counts and checked rubrics cannot establish independent production competence. Repeat solo attempts, explain assumptions to another engineer, run safe local experiments and seek external review. Browser models do not deploy real clusters; local examples do not establish production performance or security. Verify current official documentation, actual prices and organizational requirements before applying a design.</p></Panel>
  </Page>;
}
