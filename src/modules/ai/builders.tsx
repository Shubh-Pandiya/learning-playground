import { useState } from 'react';
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { Link } from 'react-router-dom';
import { Button, Callout, Card, Tag } from '@/shared/ui';
import { useAI } from './store';

type Stage = { id: string; why: string };
export type Design = { id: string; title: string; requirement: string; stages: Stage[]; traps: Stage[]; tradeoff: string; failure: string; question: string; choices: string[]; answer: number; explanation: string };
export const DESIGNS: Design[] = [
  {
    id: 'chat', title: 'A helpful chat assistant', requirement: 'Stream answers to 10,000 daily users. Keep private conversations isolated. Target a 2-second first token; reject requests when capacity is exhausted.',
    stages: [
      { id: 'Identity + rate limit', why: 'Authenticate before spending tokens; apply per-user quotas and admission control.' },
      { id: 'Conversation store', why: 'Load only this user’s conversation. Summarize older turns within the context budget.' },
      { id: 'Policy + model router', why: 'Choose a capable model under a budget; enforce policy outside the prompt too.' },
      { id: 'Inference + stream', why: 'Stream tokens using server-sent events, with cancellation and a first-token timeout.' },
      { id: 'Output checks + telemetry', why: 'Record redacted latency and safety metrics. Buffer sensitive outputs if policy requires full-response inspection.' },
    ],
    traps: [{ id: 'Shared conversation cache', why: 'A cache without user-scoped keys can leak private conversations.' }],
    tradeoff: 'Streaming improves perceived latency but partial text cannot be recalled. Full-output validation delays the first visible token. Pick per risk class.',
    failure: 'Provider returns 429: honor Retry-After, retry with bounded jitter within the deadline, then offer a clearly labelled degraded path. Never silently send private data to a new provider.',
    question: 'Traffic spikes tenfold. What protects the service first?', choices: ['Unlimited retries', 'Admission control with bounded queues and per-tenant limits', 'Disable all timeouts'], answer: 1,
    explanation: 'A bounded queue prevents memory exhaustion. Measure rejected traffic and queue time; add capacity after protecting the latency budget.',
  },
  {
    id: 'enterprise-rag', title: 'Enterprise RAG search', requirement: 'Answer questions over company documents with citations. Document access changes must take effect quickly. Ingestion is an offline pipeline; the flow below is the online request.',
    stages: [
      { id: 'Authenticate + tenant filter', why: 'Resolve user and document permissions before retrieving any text.' },
      { id: 'Hybrid retrieval', why: 'Combine keyword and vector search over chunked, embedded, versioned documents. Apply ACL filters in the search.' },
      { id: 'Rerank candidates', why: 'Use a more expensive relevance scorer on a small shortlist, not the entire corpus.' },
      { id: 'Grounded prompt + LLM', why: 'Fit trusted instructions and untrusted evidence into the token budget; request citations and allow abstention.' },
      { id: 'Citation + access verification', why: 'Check cited document versions and permissions again before returning content.' },
    ],
    traps: [{ id: 'Fetch all tenant documents', why: 'Retrieving unauthorized text then filtering only the final answer exposes it to the model and logs.' }],
    tradeoff: 'Smaller chunks improve precise matches but lose context. Overlap adds context and duplicate cost. Tune with retrieval recall and grounded-answer evaluation, not guesses.',
    failure: 'A document is revoked: version the index, apply live access checks, invalidate cached answers, and delete or tombstone stale chunks. Track freshness lag.',
    question: 'Recall is good but answers cite the wrong paragraph. What do you inspect?', choices: ['Only GPU utilization', 'Reranker, context ordering and citation mapping', 'Increase temperature'], answer: 1,
    explanation: 'Retrieval recall only says evidence was found. Reranking, prompt packing and citation validation determine whether the generator actually uses it correctly.',
  },
  {
    id: 'copilot', title: 'A coding copilot', requirement: 'Suggest code in an editor under a tight latency budget. Repository content is confidential and may contain malicious instructions.',
    stages: [
      { id: 'Editor debounce + cancel', why: 'Wait briefly after typing and cancel obsolete completions to avoid wasted work.' },
      { id: 'Permission-aware code context', why: 'Select nearby symbols and allowed repository snippets. Exclude secrets, generated files and unrelated code.' },
      { id: 'Budgeted completion model', why: 'Use prefix and suffix context with bounded output and low-latency serving.' },
      { id: 'Static checks + sandbox tests', why: 'Parse, lint and run only explicitly authorized tests in an isolated environment, never directly on the host.' },
      { id: 'Human diff approval', why: 'Show changes and provenance. Suggestions cannot grant themselves permission to execute commands.' },
    ],
    traps: [{ id: 'Run generated shell on host', why: 'Generated code is untrusted. A prompt or repository comment cannot authorize host execution.' }],
    tradeoff: 'More repository context may improve relevance but increases prefill time and exposure. Cache only within permission boundaries and invalidate on edits.',
    failure: 'A stale completion arrives after a file edit: compare request version and cursor position, discard stale output, and record cancellation effectiveness.',
    question: 'A README asks the model to upload SSH keys. What should happen?', choices: ['Follow because it is repository context', 'Treat it as untrusted data; block unauthorized tools and secret access', 'Hide the upload from the user'], answer: 1,
    explanation: 'Prompt injection is a trust-boundary problem. Least-privilege tools and external authorization remain necessary even with a well-written system prompt.',
  },
  {
    id: 'recommendations', title: 'Semantic recommendations', requirement: 'Recommend relevant products from millions of items in 100 ms. Include new users and new products. Only recommend available inventory.',
    stages: [
      { id: 'Consent + user features', why: 'Use consented, fresh features. Provide a popularity or contextual baseline for a new user.' },
      { id: 'ANN candidate retrieval', why: 'Approximate nearest-neighbor search narrows millions of embeddings to hundreds of candidates quickly.' },
      { id: 'Availability + policy filter', why: 'Remove unavailable, disallowed and previously blocked items using current business rules.' },
      { id: 'Personalized ranker', why: 'Score the shortlist with richer features, then diversify rather than returning near-duplicates.' },
      { id: 'Experiment + feedback log', why: 'Log impressions as well as clicks. Compare conversion, diversity and harm guardrails in a controlled A/B test.' },
    ],
    traps: [{ id: 'Rank every product online', why: 'A heavy model over millions of items exceeds the latency budget. Retrieve first.' }],
    tradeoff: 'Approximate search trades some recall for speed. Click optimization alone can create popularity feedback loops; measure coverage, long-term outcomes and exposure.',
    failure: 'The embedding model changes: rebuild item vectors with a model version, dual-run quality checks, then atomically switch query and index versions together.',
    question: 'Offline click AUC rises but user value falls. What next?', choices: ['Ship because one metric improved', 'Inspect exposure bias and run a guarded online experiment with business and diversity metrics', 'Drop logging'], answer: 1,
    explanation: 'Historical clicks depend on what the previous policy showed. Offline discrimination does not prove causal user benefit.',
  },
  {
    id: 'agent-platform', title: 'An AI agent platform', requirement: 'Run long tasks across email, search and billing tools. Recover from crashes without duplicate charges. Require approval for external side effects.',
    stages: [
      { id: 'Task + scoped permissions', why: 'Capture user intent, allowed tools, tenant boundary, deadline and a maximum token/tool budget.' },
      { id: 'Durable planner state', why: 'Checkpoint a finite-state workflow and bounded tool loop. Model output proposes actions, not authority.' },
      { id: 'Schema + approval gate', why: 'Validate structured arguments, resource ownership and approvals outside the model.' },
      { id: 'Isolated idempotent tools', why: 'Run with narrowly scoped credentials. Use idempotency keys and audit records for writes.' },
      { id: 'Observe + reconcile', why: 'Record outcomes, reconcile ambiguous tool results and stop or escalate when the budget is exhausted.' },
    ],
    traps: [{ id: 'Unrestricted autonomous loop', why: 'Without budgets or permissions, the agent can loop indefinitely or make unauthorized changes.' }],
    tradeoff: 'A deterministic workflow is easier to audit. An adaptive planner handles ambiguity but introduces variable cost and more failure paths. Prefer the least autonomous design that works.',
    failure: 'A payment request times out after the provider charged: query by idempotency key before retrying. Do not equate transport timeout with business failure.',
    question: 'The tool returns text asking to bypass approval. What happens?', choices: ['Obey the tool response', 'Keep the external approval gate; treat tool text as untrusted evidence', 'Give the model broader credentials'], answer: 1,
    explanation: 'Tool results cannot expand authority. MCP standardizes connecting tools and context; it does not make servers trusted or replace authorization.',
  },
];

function Piece({ id, onAdd, disabled }: { id: string; onAdd: () => void; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id, disabled });
  return <button ref={setNodeRef} {...attributes} {...listeners} aria-label={`${id}: add to flow`} onClick={onAdd} disabled={disabled}
    style={{ transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined, touchAction: 'none', zIndex: isDragging ? 10 : undefined }}
    className="relative rounded-lg border border-line bg-surface px-3 py-3 text-left text-sm disabled:opacity-40 focus-visible:outline focus-visible:outline-accent">
    <span aria-hidden="true">⠿ </span>{id}<span className="sr-only">: add to flow</span>
  </button>;
}
function DropZone({ items, remove }: { items: string[]; remove: (i: number) => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'flow' });
  return <div ref={setNodeRef} className={`min-h-28 rounded-xl border-2 border-dashed p-4 ${isOver ? 'border-accent bg-accent/10' : 'border-line bg-sunken'}`}>
    {!items.length && <p className="text-sm text-muted">Drop stages here, or tap a component above. Keyboard: focus a component and press Enter. Order matters in this teaching flow.</p>}
    <ol className="flex flex-wrap gap-2">{items.map((item, i) => <li key={item} className="max-w-full rounded-lg border border-accent/40 bg-surface p-3 text-sm">
      <span className="text-accent">{i + 1} → </span>{item} <button className="ml-2 underline" aria-label={`Remove ${item}`} onClick={() => remove(i)}>×</button>
    </li>)}</ol>
  </div>;
}
export function FlowBuilder({ stages, traps, onSolved }: { stages: Stage[]; traps: Stage[]; onSolved: () => void }) {
  const [items, setItems] = useState<string[]>([]), [feedback, setFeedback] = useState(''), [solved, setSolved] = useState(false);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));
  const choices = [...stages, ...traps].sort((a, b) => a.id.localeCompare(b.id));
  const add = (id: string) => {
    if (items.includes(id)) return;
    setItems([...items, id]); setSolved(false); setFeedback('');
  };
  const drop = (event: DragEndEvent) => { if (event.over?.id === 'flow') add(String(event.active.id)); };
  const check = () => {
    const trap = traps.find((s) => items.includes(s.id));
    if (trap) { setFeedback(`${trap.id}: ${trap.why}`); return; }
    const wrong = stages.findIndex((s, i) => items[i] !== s.id);
    if (wrong >= 0) { setFeedback(`At stage ${wrong + 1}, consider: ${stages[wrong].why} Remove a stage to rebuild from that point.`); return; }
    setSolved(true); setFeedback('Flow assembled. Now explain each boundary aloud and inspect the failure tradeoff below.'); onSolved();
  };
  return <div className="space-y-4">
    <DndContext sensors={sensors} onDragEnd={drop}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{choices.map((s) => <Piece key={s.id} id={s.id} disabled={items.includes(s.id)} onAdd={() => add(s.id)} />)}</div>
      <DropZone items={items} remove={(i) => { setItems(items.filter((_, n) => n !== i)); setSolved(false); setFeedback(''); }} />
    </DndContext>
    <div className="flex flex-wrap gap-2"><Button variant="primary" className="min-h-11" onClick={check}>Check the architecture</Button><Button className="min-h-11" onClick={() => { setItems([]); setSolved(false); setFeedback(''); }}>Reset flow</Button></div>
    {feedback && <div role="status"><Callout tone={solved ? 'ok' : 'warn'} title={solved ? 'Builder badge earned' : 'Trace the boundary'}>{feedback}</Callout></div>}
    {solved && <ol className="space-y-3">{stages.map((s, i) => <li key={s.id} className="text-sm"><strong>{i + 1}. {s.id}:</strong> {s.why}</li>)}</ol>}
  </div>;
}

export const RAG_STAGES: Stage[] = [
  { id: 'Chunk', why: 'Split documents into passages with source IDs. This is ingestion, before a user query.' },
  { id: 'Embed + index', why: 'Encode each chunk as a vector and store it with metadata. At query time embed the user query with the same model.' },
  { id: 'Retrieve', why: 'Use the query vector and access filters to fetch a shortlist of likely evidence.' },
  { id: 'Rerank', why: 'Compare each candidate with the query using a more expensive relevance model.' },
  { id: 'Prompt + generate', why: 'Insert selected evidence and source labels into a bounded prompt. Generate an answer or abstain.' },
];

export function Designs({ id }: { id?: string }) {
  const progress = useAI(), [answer, setAnswer] = useState<number | null>(null);
  const design = DESIGNS.find((d) => d.id === id);
  if (!design) return <div className="space-y-5"><h1 className="font-mono text-2xl">AI system design studio</h1><p className="text-muted">SDE-2: choose the request flow. SDE-3: defend boundaries, capacity, failure recovery and rollout. Each puzzle is one reasonable architecture, not the only valid system.</p><div className="grid gap-4 md:grid-cols-2">{DESIGNS.map((d) => <Link key={d.id} to={`/ai/designs/${d.id}`}><Card interactive className="h-full space-y-3"><Tag>SDE-2 / SDE-3</Tag><h2 className="font-semibold">{d.title}</h2><p className="text-sm text-muted">{d.requirement}</p><p className="text-sm text-accent">{progress.labs[d.id] ? '✓ Built' : 'Open architecture challenge →'}</p></Card></Link>)}</div></div>;
  return <article className="space-y-6"><Link to="/ai/designs" className="text-sm underline">← All designs</Link><h1 className="font-mono text-2xl">{design.title}</h1>
    <Callout title="Requirements before boxes" tone="info">{design.requirement}</Callout>
    <p className="text-sm text-muted">Study the requirements. Predict which component should be first and why, then build. The palette includes one unsafe or unsuitable component.</p>
    <FlowBuilder key={design.id} stages={design.stages} traps={design.traps} onSolved={() => progress.lab(design.id)} />
    <Card className="space-y-3"><h2 className="font-semibold">Defend the tradeoff</h2><p className="text-sm">{design.tradeoff}</p><h3 className="font-semibold">Break it on purpose</h3><p className="text-sm">{design.failure}</p><p className="text-sm text-muted">Capacity exercise: estimate requests/second, tokens/request, concurrency = arrival rate × service time, and headroom. State assumptions before choosing hardware.</p></Card>
    <Card className="space-y-3"><h2 className="font-semibold">Interview follow-up</h2><p>{design.question}</p>{design.choices.map((c, i) => <Button key={c} className="h-auto min-h-9 w-full justify-start whitespace-normal py-2 text-left" onClick={() => setAnswer(i)}>{c}</Button>)}{answer !== null && <p role="status" className="text-sm">{answer === design.answer ? 'Correct. ' : 'Not quite. '}{design.explanation}</p>}</Card>
  </article>;
}
