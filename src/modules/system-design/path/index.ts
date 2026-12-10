import { useEffect, useState } from 'react';
import type { ComponentKind } from '../types';
import type { ConceptUnit, DesignProblem } from './types';
import { RATE_LESSONS, rateConcept, rateLesson } from './data/rate-limiting';

/* Metadata only; the full unit/problem content is lazy-loaded per file. */

export interface ConceptMeta {
  id: string;
  title: string;
  minutes: number;
  blurb: string;
}
export interface DesignMeta {
  id: string;
  title: string;
  level: 'SDE-1' | 'SDE-2' | 'SDE-3';
  blurb: string;
}

export const FUNDAMENTALS: ConceptMeta[] = [
  { id: 'networking', title: 'Networking basics', minutes: 35, blurb: 'IP, TCP vs UDP, TLS, connections and what a round trip costs' },
  { id: 'http', title: 'HTTP and APIs', minutes: 35, blurb: 'HTTP/1.1 → 2 → 3, REST, status codes, idempotent methods, caching headers, push' },
  { id: 'db-basics', title: 'Database basics', minutes: 40, blurb: 'Tables vs documents, indexes, transactions (ACID), when SQL vs NoSQL' },
  { id: 'latency-numbers', title: 'Latency numbers', minutes: 25, blurb: 'Memory vs SSD vs network vs cross-region: the orders of magnitude' },
  { id: 'estimation', title: 'Back-of-the-envelope estimation', minutes: 40, blurb: 'QPS, storage, bandwidth and server counts in five minutes' },
];

export const DISTRIBUTED: ConceptMeta[] = [
  { id: 'replication', title: 'Replication', minutes: 45, blurb: 'Leader/follower, sync vs async, lag, failover, multi-leader and leaderless quorums' },
  { id: 'partitioning', title: 'Partitioning', minutes: 40, blurb: 'Range vs hash, hot spots, rebalancing, secondary indexes, routing' },
  { id: 'consistency', title: 'Consistency models', minutes: 45, blurb: 'Linearizable, read-your-writes, eventual; CAP and PACELC; clocks' },
  { id: 'consensus', title: 'Consensus and coordination', minutes: 45, blurb: 'Leader election, Raft, quorums, leases and fencing tokens' },
  { id: 'transactions', title: 'Transactions across boundaries', minutes: 45, blurb: 'Isolation anomalies, 2PC, sagas, outbox, idempotency and exactly-once' },
  ...RATE_LESSONS.map((l) => ({ id: l.id, title: l.title, minutes: 30, blurb: l.tradeoff })),
];

/** Classic design problems, in study order. The first three are worked examples; guidance fades after that. */
export const DESIGNS: DesignMeta[] = [
  { id: 'url-shortener', title: 'URL shortener', level: 'SDE-1', blurb: 'Read-heavy key → value with ID generation and caching' },
  { id: 'rate-limiter', title: 'API rate limiter', level: 'SDE-1', blurb: 'Distributed counters, algorithms and fail-open vs fail-closed' },
  { id: 'notifications', title: 'Notification system', level: 'SDE-2', blurb: 'Fan-out over push, email and SMS with retries and preferences' },
  { id: 'news-feed', title: 'News feed', level: 'SDE-2', blurb: 'Fan-out on write vs read, the celebrity problem, ranking' },
  { id: 'chat', title: 'Chat (1:1 and groups)', level: 'SDE-2', blurb: 'WebSockets, ordering, delivery receipts, offline sync' },
  { id: 'file-storage', title: 'File storage and sync', level: 'SDE-2', blurb: 'Chunking, dedup, metadata vs blob, sync conflicts' },
  { id: 'autocomplete', title: 'Search autocomplete', level: 'SDE-2', blurb: 'Tries vs prefix tables, top-K per prefix, freshness' },
  { id: 'web-crawler', title: 'Web crawler', level: 'SDE-2', blurb: 'Frontier, politeness, dedup, scale-out and traps' },
  { id: 'video-streaming', title: 'Video streaming', level: 'SDE-2', blurb: 'Upload pipeline, transcoding, adaptive bitrate, CDN' },
  { id: 'distributed-cache', title: 'Distributed cache', level: 'SDE-3', blurb: 'Partitioning, replication, eviction, hot keys, consistency' },
  { id: 'top-k', title: 'Top-K / trending', level: 'SDE-3', blurb: 'Streaming counts, sketches, windows and exact vs approximate' },
  { id: 'metrics', title: 'Metrics and monitoring', level: 'SDE-3', blurb: 'Time-series ingest, cardinality, downsampling and alerting' },
  { id: 'ticket-booking', title: 'Ticket booking', level: 'SDE-3', blurb: 'Seat holds, contention, queues for hot events, no double booking' },
  { id: 'ride-sharing', title: 'Ride sharing', level: 'SDE-3', blurb: 'Location ingest, geo-index, matching and trip state' },
  { id: 'payments', title: 'Payment system', level: 'SDE-3', blurb: 'Idempotency, ledgers, PSP integration and reconciliation' },
];

/** How many problems are shown as fully worked examples before guidance fades. */
export const WORKED_COUNT = 3;

/** Core components in study order (grouped in small batches). Others are electives. */
export const CORE_COMPONENTS: ComponentKind[][] = [
  ['lb', 'cache', 'db'],
  ['cdn', 'api-gateway', 'rate-limiter'],
  ['queue', 'nosql', 'object-store'],
  ['stream', 'search', 'registry'],
];
/** Distributed-systems phase: which component loops pair with each concept. */
export const DISTRIBUTED_COMPONENTS: Record<string, ComponentKind[]> = {
  replication: ['replica'],
  partitioning: ['shard', 'hash-ring'],
  consistency: [],
  consensus: ['coordinator'],
  transactions: ['saga', 'idem-store'],
};

const CONCEPTS = import.meta.glob<{ default: ConceptUnit }>('./data/concepts/*.ts');
const PROBLEMS = import.meta.glob<{ default: DesignProblem }>('./data/designs/*.ts');

export const hasConcept = (id: string) => !!rateLesson(id) || `./data/concepts/${id}.ts` in CONCEPTS;
export const hasDesign = (id: string) => `./data/designs/${id}.ts` in PROBLEMS;

const cCache = new Map<string, ConceptUnit>();
const dCache = new Map<string, DesignProblem>();

export async function loadConcept(id: string): Promise<ConceptUnit | undefined> {
  if (cCache.has(id)) return cCache.get(id);
  const rate = rateLesson(id);
  if (rate) {
    const unit = rateConcept(rate);
    cCache.set(id, unit);
    return unit;
  }
  const l = CONCEPTS[`./data/concepts/${id}.ts`];
  if (!l) return undefined;
  const u = (await l()).default;
  cCache.set(id, u);
  return u;
}
export async function loadDesign(id: string): Promise<DesignProblem | undefined> {
  if (dCache.has(id)) return dCache.get(id);
  const l = PROBLEMS[`./data/designs/${id}.ts`];
  if (!l) return undefined;
  const d = (await l()).default;
  dCache.set(id, d);
  return d;
}

function useLazy<T>(id: string | undefined, has: (id: string) => boolean, load: (id: string) => Promise<T | undefined>, cache: Map<string, T>) {
  const [v, setV] = useState<T | null | undefined>(() => (id && has(id) ? cache.get(id) : null));
  useEffect(() => {
    let live = true;
    if (!id || !has(id)) return setV(null);
    setV(cache.get(id));
    load(id).then((x) => live && setV(x ?? null));
    return () => {
      live = false;
    };
  }, [id, has, load, cache]);
  return v;
}

/** `undefined` while loading, `null` if missing. */
export const useConcept = (id?: string) => useLazy(id, hasConcept, loadConcept, cCache);
export const useDesign = (id?: string) => useLazy(id, hasDesign, loadDesign, dCache);

export const conceptMeta = (id: string) => [...FUNDAMENTALS, ...DISTRIBUTED].find((c) => c.id === id);
export const designMeta = (id: string) => DESIGNS.find((d) => d.id === id);
