import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Tag } from '@/shared/ui';
import { CAPSTONES, DIMS } from '../capstones';
import { LESSONS } from '../curriculum';
import { QUESTIONS } from '../questions';
import { useDb } from '../store';
import { Page, Panel, Quiz } from '../ui';

export function Mixed() {
  const [index, setIndex] = useState(0), p = useDb((s) => s.progress), [picks, setPicks] = useState<Record<string, number>>({});
  return <Page title="Mixed SDE + DE review" sub="Alternate transactional and analytical decisions. Every wrong choice points back to the mechanism behind it.">
    <Panel title={`Question ${index + 1} / ${QUESTIONS.length}`}><Quiz key={QUESTIONS[index].id} question={QUESTIONS[index]} pick={picks[QUESTIONS[index].id]} onPick={(i) => setPicks((m) => ({ ...m, [QUESTIONS[index].id]: i }))} /><Button className="mt-4" onClick={() => setIndex((i) => (i + 1) % QUESTIONS.length)}>Next problem type</Button></Panel>
    <p className="text-sm text-muted">{p.mixed.right}/{p.mixed.total} choices correct across your practice. Repeated questions are practice, not an exam score.</p>
  </Page>;
}
export function Gaps() {
  const p = useDb((s) => s.progress);
  const gaps = CAPSTONES.flatMap((c) => {
    const attempts = p.designs[c.id]?.attempts ?? [], latest = attempts[attempts.length - 1];
    if (!latest) return [];
    return DIMS.flatMap((d) => c.ref[d.id].flatMap((point, i) => latest.covered[d.id]?.includes(i) ? [] : [{ c, d, point }]));
  });
  return <Page title="Specific design gaps" sub="Missing points from each design’s latest attempt. A later attempt covering a point closes that gap; previous attempts remain in progress history.">
    {!gaps.length && <Panel title="No open gaps"><p className="text-sm text-muted">Run a timed capstone and compare honestly. Empty gaps before an attempt do not prove mastery.</p></Panel>}
    {gaps.map(({ c, d, point }) => <Panel key={`${c.id}:${d.id}:${point.a}`} title={`${c.title} · ${d.title}`}><p className="text-sm">{point.a}</p><p className="mt-2 text-sm text-muted">Why this matters: {point.why}</p><Link className="mt-3 inline-block text-sm text-accent underline" to={`/databases/design/${c.id}`}>Redo this design</Link></Panel>)}
  </Page>;
}
export function Resources() {
  const unique = [...new Map(LESSONS.map((l) => [l.source.url, l.source])).values()];
  return <Page title="Resources and practical tools" sub="Read primary sources after your own attempt. Product details change; verify current limitations and pricing before using a production design.">
    <Panel title="Primary references"><div className="grid gap-3 sm:grid-cols-2">{unique.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="rounded-lg border border-line p-3 text-sm text-accent hover:border-accent">{s.title} <Tag>free</Tag></a>)}</div></Panel>
    <Panel title="Deep reading"><p className="text-sm text-muted">Designing Data-Intensive Applications (paid book): storage, replication, partitioning and transactions. CMU database courses (free): query execution and concurrency. Read selectively after retrieval, not as a prerequisite to starting.</p><a className="mt-3 inline-block text-sm text-accent underline" href="https://15445.courses.cs.cmu.edu/" target="_blank" rel="noreferrer">CMU database systems</a></Panel>
    <Panel title="Existing hands-on playgrounds"><div className="flex flex-wrap gap-3 text-sm text-accent"><Link to="/sql/lab" className="underline">Real browser Postgres</Link><Link to="/sql/indexes" className="underline">Index lab</Link><Link to="/sql/isolation" className="underline">Isolation lab</Link><Link to="/data-modeling" className="underline">Schema modelling</Link><Link to="/de-system-design" className="underline">Pipeline design</Link></div><p className="mt-3 text-xs text-faint">Distributed, restore and managed-vendor exercises in this path are design rehearsals. Production commands require your own safe test environment; never test destructive recovery on live customer data.</p></Panel>
  </Page>;
}
