import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, Callout, Card, CodeBlock, Tag } from '@/shared/ui';
import { FlowBuilder } from '../builders';
import { useAI } from '../store';
import { ROLE_LABS } from './catalog';
import { NotFoundPanel } from '@/shared/ui/NotFoundPanel';
import { checkTicketProposal, chunkDocuments, searchChunks, selectFeature, simulateRequest, type FeatureValue, type RequestScenario, type TicketCheck } from './labMath';
import type { RoleId, RoleLabId } from './types';

const BACKEND_STAGES = [
  { id: 'Authenticate + limit', why: 'Identify the caller and enforce quotas before spending or accessing data.' },
  { id: 'Select allowed context', why: 'Retrieve only evidence the caller may access and fit it into the context budget.' },
  { id: 'Call model with deadline', why: 'Bound provider work and return an explicit failure if the dependency is unavailable.' },
  { id: 'Validate proposal', why: 'Parse and check the response against the expected schema and business rules.' },
  { id: 'Authorize action + respond', why: 'Check permissions and approval in trusted code before any side effect.' },
];
const DATA_STAGES = [
  { id: 'Read source + metadata', why: 'Keep source identity, version and access rules while collecting changes.' },
  { id: 'Validate + protect', why: 'Quarantine invalid records and apply the documented sensitive-data policy.' },
  { id: 'Chunk + attach lineage', why: 'Split into useful passages while retaining source, position and permissions.' },
  { id: 'Embed with version', why: 'Use a recorded embedding and preprocessing version compatible with queries.' },
  { id: 'Publish access-aware index', why: 'Store metadata and enforce the caller’s access during retrieval.' },
];

function RequestContract() {
  const [raw, setRaw] = useState('{"subject":"Refund request","priority":"normal","action":"draft"}');
  const [canCreate, setCanCreate] = useState(false), [approved, setApproved] = useState(false);
  const [result, setResult] = useState<TicketCheck | null>(null);
  const choose = (value: string) => { setRaw(value); setResult(null); };
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-2">
      <Button className="min-h-11" onClick={() => choose('{"subject":"Refund request","priority":"normal","action":"draft"}')}>Load draft</Button>
      <Button className="min-h-11" onClick={() => choose('{"subject":"Refund request","priority":"normal","action":"create"}')}>Load proposed write</Button>
      <Button className="min-h-11" onClick={() => choose('{"subject":"Refund request","priority":"critical","action":"create"}')}>Load invalid priority</Button>
    </div>
    <label className="block space-y-2 text-sm"><strong>Model proposal JSON</strong><textarea aria-label="Model proposal JSON" value={raw} maxLength={1000} onChange={(event) => choose(event.target.value)} className="min-h-28 w-full rounded border border-line bg-surface p-3 font-mono" /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" checked={canCreate} onChange={(event) => { setCanCreate(event.target.checked); setResult(null); }} /> Caller may create tickets</label>
      <label className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" checked={approved} onChange={(event) => { setApproved(event.target.checked); setResult(null); }} /> Required approval exists</label>
    </div>
    <Button variant="primary" className="min-h-11" onClick={() => setResult(checkTicketProposal(raw, canCreate, approved))}>Check proposal</Button>
    {result && <div role="status"><Callout tone={result.stage === 'ready' ? 'ok' : 'warn'} title={`Gate: ${result.stage}`}>{result.message}</Callout></div>}
    <p className="text-xs text-muted">Code sketch: the controls above execute the local checks, not these placeholder service functions.</p>
    <CodeBlock language="javascript" code={'const proposal = parseJson(modelText);       // syntax\nconst ticket = validateTicket(proposal);     // schema\nif (ticket.action === "create") {\n  requirePermissionAndApproval(user, ticket); // policy\n}\nreturn ticket; // this lab never performs a write'} />
    <p className="text-xs text-muted">The check is deliberately small: production validation also needs authentication, resource-level authorization, secure storage, auditing and an idempotent write.</p>
  </div>;
}

function FailureLab() {
  const [scenario, setScenario] = useState<RequestScenario>('throttled');
  const [deadline, setDeadline] = useState(500), [retries, setRetries] = useState(1);
  const [write, setWrite] = useState(false), [idempotent, setIdempotent] = useState(false);
  const [run, setRun] = useState<ReturnType<typeof simulateRequest> | null>(null);
  const reset = () => setRun(null);
  const outcome = run && {
    success: 'A response arrived within the budget.',
    deadline: 'The deadline expired. Return an explicit unavailable response.',
    unavailable: 'No eligible attempts remain. Return an explicit unavailable response.',
    uncertain: 'The write may have happened. Reconcile the original operation before deciding what to do next.',
  }[run.outcome];
  return <div className="space-y-5">
    <label className="block space-y-2 text-sm"><strong>Provider scenario</strong><select aria-label="Provider scenario" value={scenario} onChange={(event) => { setScenario(event.target.value as RequestScenario); reset(); }} className="w-full rounded border border-line bg-surface p-3">
      <option value="success">Success in 120 ms</option><option value="throttled">429 once, then success</option><option value="timeout">Every attempt times out</option>
    </select></label>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-2 text-sm"><span>Overall deadline: <strong>{deadline} ms</strong></span><input aria-label="Overall deadline" type="range" min="100" max="1200" step="50" value={deadline} onChange={(event) => { setDeadline(Number(event.target.value)); reset(); }} className="w-full accent-orange-600" /></label>
      <label className="block space-y-2 text-sm"><span>Maximum retries: <strong>{retries}</strong></span><input aria-label="Maximum retries" type="range" min="0" max="3" value={retries} onChange={(event) => { setRetries(Number(event.target.value)); reset(); }} className="w-full accent-orange-600" /></label>
    </div>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" checked={write} onChange={(event) => { setWrite(event.target.checked); reset(); }} /> Operation changes data</label>
      <label className="flex items-start gap-3 rounded-lg border border-line p-3 text-sm"><input type="checkbox" checked={idempotent} onChange={(event) => { setIdempotent(event.target.checked); reset(); }} /> Provider enforces a stable idempotency key</label>
    </div>
    <Button variant="primary" className="min-h-11" onClick={() => setRun(simulateRequest(scenario, deadline, retries, !write || idempotent, write))}>Run simulation</Button>
    {run && <div role="status" className="space-y-3"><Callout tone={run.outcome === 'success' ? 'ok' : 'warn'} title={`Outcome: ${run.outcome} · ${run.elapsedMs} ms`}>{outcome}</Callout><ol className="space-y-2">{run.steps.map((step, index) => <li key={`${index}-${step}`} className="rounded border border-line bg-sunken p-3 text-sm"><strong>{index + 1}.</strong> {step}</li>)}</ol></div>}
    <p className="text-xs text-muted">Assumptions: a 429 arrives after 100 ms and asks for a 200 ms wait; other retries wait 100 ms. Timeouts take 250 ms. This conservative exercise allows a write retry only with a provider-enforced key; it does not model network jitter, pricing or real provider behavior.</p>
  </div>;
}

const DOCUMENTS = [
  { id: 'refund-policy', tenant: 'north', text: 'Refund policy: customers may request a refund within thirty days. Keep the receipt and contact support for help.' },
  { id: 'delivery-guide', tenant: 'north', text: 'Delivery guide: tracked packages show an estimated arrival date. Contact support if a delivery is late.' },
  { id: 'project-plan', tenant: 'south', text: 'Project comet launch plan: the project starts in June. Only the south team can read this sample plan.' },
];

function ChunkSearch() {
  const [size, setSize] = useState(8), [overlap, setOverlap] = useState(2);
  const [query, setQuery] = useState('refund policy'), [tenant, setTenant] = useState('north');
  const chunks = chunkDocuments(DOCUMENTS, size, overlap), hits = searchChunks(chunks, query, tenant);
  const allowed = chunks.filter((chunk) => chunk.tenant === tenant);
  return <div className="space-y-5">
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-2 text-sm"><span>Words per chunk: <strong>{size}</strong></span><input aria-label="Words per chunk" type="range" min="3" max="16" value={size} onChange={(event) => { const next = Number(event.target.value); setSize(next); setOverlap((previous) => Math.min(previous, next - 1)); }} className="w-full accent-orange-600" /></label>
      <label className="block space-y-2 text-sm"><span>Overlapping words: <strong>{overlap}</strong></span><input aria-label="Overlapping words" type="range" min="0" max={Math.min(5, size - 1)} value={overlap} onChange={(event) => setOverlap(Number(event.target.value))} className="w-full accent-orange-600" /></label>
    </div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-2 text-sm"><strong>Search words</strong><input aria-label="Search words" value={query} maxLength={100} onChange={(event) => setQuery(event.target.value)} className="w-full rounded border border-line bg-surface p-3" /></label>
      <label className="block space-y-2 text-sm"><strong>Searching as tenant</strong><select aria-label="Searching as tenant" value={tenant} onChange={(event) => setTenant(event.target.value)} className="w-full rounded border border-line bg-surface p-3"><option value="north">North</option><option value="south">South</option></select></label>
    </div>
    <div aria-live="polite" className="space-y-3"><p className="text-sm"><strong>{hits.length} matching passages</strong> · {allowed.length} chunks visible to {tenant}</p>
      {hits.length ? <ol className="space-y-2">{hits.map((hit) => <li key={hit.id} className="rounded-lg border border-line bg-sunken p-3 text-sm"><div className="flex flex-wrap justify-between gap-2"><strong>{hit.documentId} · word {hit.start + 1}</strong><span>keyword match {(hit.score * 100).toFixed(0)}%</span></div><p className="mt-2">{hit.text}</p></li>)}</ol> : <Callout tone="info">No permitted passages contain those exact words. Try another query or tenant.</Callout>}
    </div>
    <details className="text-sm"><summary className="cursor-pointer">Inspect all chunks visible to this tenant</summary><ol className="mt-3 space-y-2">{allowed.map((chunk) => <li key={chunk.id} className="rounded border border-line p-2"><strong>{chunk.id}:</strong> {chunk.text}</li>)}</ol></details>
    <p className="text-xs text-muted">Code sketch: the controls above run the local chunking and search implementation.</p>
    <CodeBlock language="javascript" code={'const chunks = chunkDocuments(documents, size, overlap);\nconst allowed = chunks.filter(chunk => chunk.tenant === user.tenant);\nconst results = rankByExactQueryWords(allowed, query);'} />
    <p className="text-xs text-muted">The score is the fraction of unique query words present in a chunk. This is actual local lexical matching, not vector search, a reranker, a production ACL or a quality benchmark. Splits use word counts rather than model tokens.</p>
  </div>;
}

const FEATURES: FeatureValue[] = [
  { entity: 'A', eventAt: '2026-03-01', availableAt: '2026-03-02', value: 2 },
  { entity: 'A', eventAt: '2026-03-09', availableAt: '2026-03-11', value: 10 },
  { entity: 'B', eventAt: '2026-03-02', availableAt: '2026-03-03', value: 1 },
  { entity: 'B', eventAt: '2026-03-12', availableAt: '2026-03-12', value: 5 },
  { entity: 'C', eventAt: '2026-03-09', availableAt: '2026-03-11', value: 7 },
];
const DECISIONS = ['A', 'B', 'C'].map((entity) => ({ entity, at: '2026-03-10' }));

function TimeTravel() {
  const [mode, setMode] = useState<'latest' | 'as-of'>('latest');
  return <div className="space-y-5">
    <div className="flex flex-wrap gap-2"><Button className="min-h-11" active={mode === 'latest'} aria-pressed={mode === 'latest'} onClick={() => setMode('latest')}>Newest value (unsafe)</Button><Button className="min-h-11" active={mode === 'as-of'} aria-pressed={mode === 'as-of'} onClick={() => setMode('as-of')}>Point-in-time join</Button></div>
    <p className="text-sm">All three predictions happen on <strong>2026-03-10</strong>. The feature is the customer’s recent order count. Event time describes the value; available time is when this pipeline could first know it.</p>
    <div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Feature selection at each historical decision time</caption><thead><tr><th className="p-2">Customer</th><th className="p-2">Selected</th><th className="p-2">Event</th><th className="p-2">Available</th><th className="p-2">Result</th></tr></thead><tbody>
      {DECISIONS.map(({ entity, at }) => {
        const selected = selectFeature(FEATURES, entity, at, mode);
        const late = selected && (selected.eventAt > at || selected.availableAt > at);
        return <tr key={entity} className="border-t border-line"><td className="p-2">{entity}</td><td className="p-2">{selected?.value ?? 'Missing'}</td><td className="p-2">{selected?.eventAt ?? '—'}</td><td className="p-2">{selected?.availableAt ?? '—'}</td><td className="p-2">{!selected ? 'No known value' : late ? 'Future information' : 'Known in time'}</td></tr>;
      })}
    </tbody></table></div>
    <Callout tone={mode === 'latest' ? 'warn' : 'ok'} title={mode === 'latest' ? 'Look for future information' : 'Only known values are eligible'}>{mode === 'latest' ? 'The newest value can describe the future or arrive after the decision. Both leak information unavailable at prediction time.' : 'Customer C has no eligible value, so the join returns missing. A production pipeline needs an explicit missing-value policy fitted without leakage.'}</Callout>
    <p className="text-xs text-muted">Code sketch: the table above is computed by the local join implementation.</p>
    <CodeBlock language="javascript" code={'const eligible = features.filter(f =>\n  f.entity === prediction.entity &&\n  f.eventAt <= prediction.at && f.availableAt <= prediction.at);\nconst value = latestByEventTime(eligible); // may be missing'} />
    <p className="text-xs text-muted">Synthetic dates use the same ISO date format, so lexical order is chronological. Production systems need precise time zones, event semantics and a documented late-arrival policy.</p>
  </div>;
}

function Experiment({ id, onSolved }: { id: RoleLabId; onSolved: () => void }) {
  if (id === 'request-contract') return <RequestContract />;
  if (id === 'failure-lab') return <FailureLab />;
  if (id === 'chunk-search') return <ChunkSearch />;
  if (id === 'time-travel') return <TimeTravel />;
  if (id === 'backend-flow') return <FlowBuilder stages={BACKEND_STAGES} traps={[{ id: 'Trust model to authorize', why: 'Generated text cannot grant access or approve a side effect. Keep authorization in trusted backend code.' }]} onSolved={onSolved} />;
  return <FlowBuilder stages={DATA_STAGES} traps={[{ id: 'Publish without source permissions', why: 'An index without source access metadata cannot enforce the intended document permissions.' }]} onSolved={onSolved} />;
}

export function RoleLabs({ role, id }: { role: RoleId; id?: string }) {
  const progress = useAI(), [prediction, setPrediction] = useState(''), [reflection, setReflection] = useState('');
  const base = `/ai/${role}`, lab = ROLE_LABS[role].find((item) => item.id === id);
  if (!id) return <div className="space-y-5"><h1 className="font-mono text-2xl">Role-specific lab arcade</h1><p className="text-muted">Everything runs in your browser without an account or paid API. Each activity labels real local computation versus a simplified simulation.</p><div className="grid gap-4 md:grid-cols-3">{ROLE_LABS[role].map((item) => <Link key={item.id} to={`${base}/labs/${item.id}`}><Card interactive className="h-full space-y-3"><Tag>{item.mode}</Tag><h2 className="font-mono font-semibold">{item.title}</h2><p className="text-sm text-muted">{item.subtitle}</p><p className="text-sm text-accent">{progress.labs[`role:${item.id}`] ? '✓ Reflected or built' : 'Enter lab →'}</p></Card></Link>)}</div><Callout tone="tip" title="More experiments">The general AI arcade also has <Link className="underline" to="/ai/labs/rag">a RAG builder</Link>, <Link className="underline" to="/ai/labs/eval">an evaluation experiment</Link>, and <Link className="underline" to="/ai/labs/cost">a token cost calculator</Link>.</Callout></div>;
  if (!lab) return <NotFoundPanel noun="Lab" id={id} homeTo={`${base}/labs`} homeLabel="the role labs" className="max-w-2xl py-6"
    candidates={ROLE_LABS[role].map((l) => ({ id: l.id, title: l.title, to: `${base}/labs/${l.id}` }))} />;
  const experiment: ReactNode = <Experiment id={lab.id} onSolved={() => progress.lab(`role:${lab.id}`)} />;
  return <article className="space-y-6"><Link to={`${base}/labs`} className="text-sm underline">← Role-specific labs</Link><header className="space-y-2"><Tag>{lab.mode}</Tag><h1 className="font-mono text-2xl">{lab.title}</h1><p className="text-muted">{lab.subtitle}</p></header>
    <Callout title="Learn before experimenting" tone="info">{lab.concept}</Callout>
    <Card className="space-y-3"><h2 className="font-semibold">Your mission</h2><p className="text-sm">{lab.mission}</p><label className="block space-y-2 text-sm"><span>Predict what will happen before changing anything (optional, ungraded).</span><input aria-label="My prediction" value={prediction} onChange={(event) => setPrediction(event.target.value)} className="w-full rounded border border-line bg-surface p-3" placeholder="I think ... because ..." /></label></Card>
    <Card className="space-y-5">{experiment}</Card>
    <Card className="space-y-3"><h2 className="font-semibold">Explain it back</h2><label className="block space-y-2 text-sm"><span>What changed, why, and how would you use it at work? This reflection is self-assessed.</span><textarea aria-label="My reflection" value={reflection} onChange={(event) => setReflection(event.target.value)} className="min-h-20 w-full rounded border border-line bg-surface p-3" /></label><Button className="min-h-11 h-auto whitespace-normal py-2" disabled={reflection.trim().length < 20} onClick={() => progress.lab(`role:${lab.id}`)}>{progress.labs[`role:${lab.id}`] ? '✓ Practice recorded' : 'Record reflection (20+ characters)'}</Button></Card>
  </article>;
}
