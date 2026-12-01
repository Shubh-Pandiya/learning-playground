import { BACKEND_LESSONS } from './backend.ts';
import { DATA_LESSONS } from './data.ts';
import type { RoleId, RoleLabId, RoleLesson } from './types';

type RoleCourse = { title: string; short: string; description: string; analogy: string; lessons: RoleLesson[] };
type RoleLab = { id: RoleLabId; title: string; subtitle: string; concept: string; mission: string; mode: string };

export const ROLE_COURSES: Record<RoleId, RoleCourse> = {
  backend: {
    title: 'AI for Backend Engineers',
    short: 'Backend',
    description: 'Build and operate AI-backed APIs, retrieval, tools and reliable services using skills you already know.',
    analogy: 'Start with an API request, not a neural-network textbook.',
    lessons: BACKEND_LESSONS,
  },
  data: {
    title: 'AI for Data Engineers',
    short: 'Data',
    description: 'Prepare, protect and operate the data pipelines, retrieval indexes and features that AI products depend on.',
    analogy: 'Start with a data pipeline, not a research paper.',
    lessons: DATA_LESSONS,
  },
};

export const ROLE_LABS: Record<RoleId, RoleLab[]> = {
  backend: [
    { id: 'request-contract', title: 'The model output checkpoint', subtitle: 'Parse, validate, authorize and approve a proposed ticket.', mode: 'Real local checks · simulated permissions',
      concept: 'A schema checks the shape and allowed values of data. Permission and approval are separate decisions made in trusted code. This lab really parses and checks the JSON in your browser; its model, user and permissions are pretend, and no ticket is created.',
      mission: 'Load the proposed write. Predict which gate stops it, then grant permission and approval one at a time. Try an invalid field value.' },
    { id: 'failure-lab', title: 'Timeout and retry simulator', subtitle: 'Protect a request deadline and avoid duplicate writes.', mode: 'Deterministic simulation',
      concept: 'A deadline caps the whole request. A retry limit bounds attempts. A timed-out write may have succeeded, so reconcile it or retry only with an idempotency key that the provider enforces. This timeline is a deterministic toy, not a real provider or network.',
      mission: 'Choose a timed-out write without an idempotency key. Predict the outcome, then enable a provider-enforced key and compare the retry timeline.' },
    { id: 'backend-flow', title: 'Build the AI service', subtitle: 'Assemble the request path and reject an unsafe shortcut.', mode: 'Architecture simulation',
      concept: 'An AI service authenticates a caller, selects allowed context, calls a model within limits, and checks its response. A model proposes actions; trusted application code authorizes them. This is one simplified architecture, not the only valid design.',
      mission: 'Drag or tap the stages into a safe order. Include the unsafe shortcut once to see why it fails, then build the correct flow.' },
  ],
  data: [
    { id: 'chunk-search', title: 'Chunk and search workshop', subtitle: 'Change chunk size, overlap, query and tenant.', mode: 'Real local keyword search · toy data',
      concept: 'A chunk is a passage cut from a document. This lab really splits and searches its small sample documents in your browser using exact keyword matches and a toy tenant filter. It does not create embeddings, call a model, or enforce production security.',
      mission: 'Search for “refund policy”, change the chunk size and overlap, and compare the results. Switch tenant and search for “project” to see the filter change.' },
    { id: 'time-travel', title: 'The time-travel join', subtitle: 'Compare the latest value with what was known at decision time.', mode: 'Real local join · toy data',
      concept: 'A historical feature must have an event time and an availability time no later than the prediction. This local calculation compares a naive newest-value join with a point-in-time join over synthetic records; it trains no model.',
      mission: 'Predict which customers have future information in the newest-value join. Switch to point-in-time and explain why one value becomes missing.' },
    { id: 'data-flow', title: 'Build the evidence factory', subtitle: 'Assemble an ingestion pipeline with lineage and access.', mode: 'Architecture simulation',
      concept: 'A source-backed index needs validated input, privacy policy, traceable chunks, compatible embeddings and access-aware publication. The flow is a simplified teaching example; real pipelines must also propagate updates and deletes.',
      mission: 'Drag or tap the ingestion stages into order. Try the unsafe shortcut to see the feedback, then rebuild the flow.' },
  ],
};
