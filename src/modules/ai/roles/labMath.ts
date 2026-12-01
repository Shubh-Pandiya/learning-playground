export type TicketCheck = {
  stage: 'syntax' | 'schema' | 'permission' | 'approval' | 'ready';
  message: string;
};

export function checkTicketProposal(raw: string, canCreate: boolean, approved: boolean): TicketCheck {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return { stage: 'syntax', message: 'Invalid JSON: the proposal cannot be parsed.' };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { stage: 'schema', message: 'Expected an object with subject, priority and action.' };
  }
  const proposal = value as Record<string, unknown>;
  const fields = Object.keys(proposal);
  if (fields.length !== 3 || !fields.every((field) => ['subject', 'priority', 'action'].includes(field)) ||
      typeof proposal.subject !== 'string' || proposal.subject.trim().length < 1 || proposal.subject.length > 80 ||
      typeof proposal.priority !== 'string' || !['low', 'normal', 'urgent'].includes(proposal.priority) ||
      typeof proposal.action !== 'string' || !['draft', 'create'].includes(proposal.action)) {
    return { stage: 'schema', message: 'Check the exact fields, a 1–80 character subject, priority and action.' };
  }
  if (proposal.action === 'create' && !canCreate) {
    return { stage: 'permission', message: 'Blocked: this caller cannot create tickets.' };
  }
  if (proposal.action === 'create' && !approved) {
    return { stage: 'approval', message: 'Blocked: creating this ticket needs approval.' };
  }
  return { stage: 'ready', message: proposal.action === 'create'
    ? 'All simulated checks passed. No ticket was created.'
    : 'Valid draft. No ticket was created.' };
}

export type RequestScenario = 'success' | 'throttled' | 'timeout';
export type RequestOutcome = 'success' | 'deadline' | 'unavailable' | 'uncertain';
export type RequestTrace = { elapsedMs: number; steps: string[]; outcome: RequestOutcome };

export function simulateRequest(scenario: RequestScenario, deadlineMs: number, maxRetries: number, safeToRetry: boolean, write: boolean): RequestTrace {
  if (!Number.isInteger(deadlineMs) || deadlineMs < 1 || !Number.isInteger(maxRetries) || maxRetries < 0) {
    throw new RangeError('Deadline must be positive and retries must be a non-negative integer.');
  }
  let elapsedMs = 0;
  const steps: string[] = [];
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const timedOut = scenario === 'timeout';
    const throttled = scenario === 'throttled' && attempt === 0;
    const duration = timedOut ? 250 : throttled ? 100 : 120;
    if (elapsedMs + duration > deadlineMs) {
      elapsedMs = deadlineMs;
      steps.push('The overall deadline expired before this attempt completed.');
      return { elapsedMs, steps, outcome: write ? 'uncertain' : 'deadline' };
    }
    elapsedMs += duration;
    steps.push(`Attempt ${attempt + 1}: ${timedOut ? 'timed out after 250 ms' : throttled ? '429; Retry-After is 200 ms' : 'response received in 120 ms'}.`);
    if (!timedOut && !throttled) return { elapsedMs, steps, outcome: 'success' };
    if (attempt === maxRetries || !safeToRetry) {
      steps.push(!safeToRetry ? (write ? 'No retry: this write lacks a provider-enforced idempotency key.' : 'Retry disabled by policy.') : 'The retry limit was reached.');
      return { elapsedMs, steps, outcome: timedOut && write ? 'uncertain' : 'unavailable' };
    }
    const wait = throttled ? 200 : 100;
    if (elapsedMs + wait >= deadlineMs) {
      elapsedMs = deadlineMs;
      steps.push('The deadline leaves no time for another attempt.');
      return { elapsedMs, steps, outcome: timedOut && write ? 'uncertain' : 'deadline' };
    }
    elapsedMs += wait;
    steps.push(`Wait ${wait} ms before retrying.`);
  }
  throw new Error('Unreachable request simulation state.');
}

export type ToyDocument = { id: string; tenant: string; text: string };
export type ToyChunk = { id: string; documentId: string; tenant: string; start: number; text: string };
export type SearchHit = ToyChunk & { score: number };

export function chunkDocuments(documents: ToyDocument[], size: number, overlap: number): ToyChunk[] {
  if (!Number.isInteger(size) || size < 1 || !Number.isInteger(overlap) || overlap < 0 || overlap >= size) {
    throw new RangeError('Chunk size must be positive and overlap must be smaller than size.');
  }
  return documents.flatMap((document) => {
    const words = document.text.trim() ? document.text.trim().split(/\s+/) : [];
    const chunks: ToyChunk[] = [];
    for (let start = 0; start < words.length; start += size - overlap) {
      chunks.push({
        id: `${document.id}:${start}`, documentId: document.id, tenant: document.tenant,
        start, text: words.slice(start, start + size).join(' '),
      });
      if (start + size >= words.length) break;
    }
    return chunks;
  });
}

function words(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function searchChunks(chunks: ToyChunk[], query: string, tenant: string): SearchHit[] {
  const terms = [...new Set(words(query))];
  if (!terms.length) return [];
  return chunks.filter((chunk) => chunk.tenant === tenant).map((chunk) => {
    const passageTerms = new Set(words(chunk.text));
    const score = terms.filter((term) => passageTerms.has(term)).length / terms.length;
    return { ...chunk, score };
  }).filter((hit) => hit.score > 0).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));
}

export type FeatureValue = { entity: string; eventAt: string; availableAt: string; value: number };
export type FeatureMode = 'latest' | 'as-of';

export function selectFeature(features: FeatureValue[], entity: string, decisionAt: string, mode: FeatureMode): FeatureValue | undefined {
  return features.filter((feature) => feature.entity === entity &&
    (mode === 'latest' || (feature.eventAt <= decisionAt && feature.availableAt <= decisionAt)))
    .sort((a, b) => b.eventAt.localeCompare(a.eventAt) || b.availableAt.localeCompare(a.availableAt))[0];
}
