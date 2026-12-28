import type { Concept, TrackId } from '../types';
import { TRACKS } from './tracks.ts';
import { mechanics } from './mechanics.ts';
import { windows } from './windows.ts';
import { ctes } from './ctes.ts';
import { analytics } from './analytics.ts';
import { perfConcepts } from './performance.ts';
import { transactions } from './transactions.ts';

export { TRACKS } from './tracks.ts';

const byTrackId: Record<TrackId, Concept[]> = { mechanics, windows, ctes, analytics, performance: perfConcepts, transactions };

/** All concepts in curriculum order (track order, then authored order). */
export const CONCEPTS: Concept[] = [...TRACKS].sort((a, b) => a.order - b.order).flatMap((t) => byTrackId[t.id]);

export const conceptById = (id: string) => CONCEPTS.find((c) => c.id === id);
export const conceptsInTrack = (id: TrackId) => byTrackId[id];
