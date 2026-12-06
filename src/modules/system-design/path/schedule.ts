/* Pure scheduling logic for the study path (no React, no store) so it can be checked headlessly. */
import type { ComponentKind } from '../types';
import { CORE_COMPONENTS, DESIGNS, DISTRIBUTED, DISTRIBUTED_COMPONENTS, FUNDAMENTALS, WORKED_COUNT } from './index';
import type { Dim } from './types';

/** Reviews are due 1, 3, 7 and 21 days after first learning. */
export const LADDER_DAYS = [1, 3, 7, 21] as const;
/** A design attempt schedules a redo this many days later. */
export const REDO_DAYS = 7;
/** A redo scoring at least this stops further redos. */
export const REDO_PASS = 80;
const DAY = 86_400_000;

export const DIMS: { id: Dim; label: string; minutes: number; ask: string }[] = [
  { id: 'requirements', label: 'Requirements', minutes: 5, ask: 'Functional features, non-functional targets (latency, availability, scale), and what is out of scope.' },
  { id: 'estimates', label: 'Estimates', minutes: 4, ask: 'QPS (average and peak), storage per year, bandwidth. State your assumptions.' },
  { id: 'api', label: 'API', minutes: 4, ask: 'The main endpoints or messages, their key parameters, idempotency and pagination.' },
  { id: 'data', label: 'Data model', minutes: 5, ask: 'Tables or keys, the partition key, and which store and why.' },
  { id: 'hld', label: 'High-level design', minutes: 7, ask: 'The main components and the path one request takes through them.' },
  { id: 'deep', label: 'Deep dives', minutes: 6, ask: 'The 1–3 hard parts an interviewer would drill into, and the mechanism you would use.' },
  { id: 'tradeoffs', label: 'Trade-offs', minutes: 2, ask: 'For each big decision: what you gain, what you lose, when it is wrong.' },
  { id: 'failures', label: 'Failures', minutes: 2, ask: 'What breaks, how you detect it, and how you mitigate it.' },
];
export const MOCK_MINUTES = DIMS.reduce((a, d) => a + d.minutes, 0);

/* ───────────── progress shapes (persisted inside the sd store under `path`) ───────────── */

export interface UnitProgress {
  /** Loop steps finished (ids from the loop definition). */
  steps: string[];
  /** When the loop was first completed; starts the 1/3/7/21-day ladder. */
  learnedAt?: string;
  /** How many ladder reviews passed (0..4). 4 = retained. */
  rung: number;
  /** Next review due (ISO). Absent before learning and after retention. */
  due?: string;
  lapses: number;
  lastReview?: string;
}

export interface DesignAttempt {
  at: string;
  mode: DesignMode;
  /** 0..100: share of reference points covered. */
  score: number;
  /** Per dimension: covered / total. */
  dims: Partial<Record<Dim, [number, number]>>;
  secs: number;
}
export interface DesignProgress {
  /** Read the worked example to the end. */
  studied?: boolean;
  attempts: DesignAttempt[];
  /** Redo due (ISO), set REDO_DAYS after each attempt until a redo passes. */
  redo?: string;
}

export interface Gap {
  /** `${designId}:${dim}:${index}` (stable; the same missed point is logged once). */
  id: string;
  design: string;
  dim: Dim;
  text: string;
  why: string;
  at: string;
  /** Set when a later attempt covered it. */
  closed?: string;
}

export interface PathState {
  start?: string;
  units: Record<string, UnitProgress>;
  designs: Record<string, DesignProgress>;
  gaps: Record<string, Gap>;
  mixed: { right: number; total: number };
  /** Free-text answers (device-only: `drafts` is never uploaded by cloud sync). */
  drafts: Record<string, string>;
}

export const emptyPath = (): PathState => ({ units: {}, designs: {}, gaps: {}, mixed: { right: 0, total: 0 }, drafts: {} });
export const emptyUnit = (): UnitProgress => ({ steps: [], rung: 0, lapses: 0 });

const iso = (ms: number) => new Date(ms).toISOString();

/** First completion of the loop: start the ladder (first review tomorrow). */
export function learn(u: UnitProgress, now = Date.now()): UnitProgress {
  if (u.learnedAt) return u;
  return { ...u, learnedAt: iso(now), rung: 0, due: iso(now + LADDER_DAYS[0] * DAY) };
}

/**
 * A review result. Pass → next rung (due on day 3, 7, 21 after learning; never sooner than tomorrow).
 * Fail → same rung, due again tomorrow.
 */
export function reviewUnit(u: UnitProgress, pass: boolean, now = Date.now()): UnitProgress {
  const learned = u.learnedAt ? Date.parse(u.learnedAt) : now;
  if (!pass) return { ...u, learnedAt: u.learnedAt ?? iso(now), due: iso(now + DAY), lapses: u.lapses + 1, lastReview: iso(now) };
  const rung = Math.min(LADDER_DAYS.length, u.rung + 1);
  const due = rung >= LADDER_DAYS.length ? undefined : iso(Math.max(learned + LADDER_DAYS[rung] * DAY, now + DAY));
  return { ...u, learnedAt: u.learnedAt ?? iso(now), rung, due, lastReview: iso(now) };
}

export function recordAttempt(d: DesignProgress | undefined, a: DesignAttempt): DesignProgress {
  const cur = d ?? { attempts: [] };
  const wasRedo = cur.attempts.length > 0;
  const done = wasRedo && a.score >= REDO_PASS;
  return { ...cur, attempts: [...cur.attempts, a], redo: done ? undefined : iso(Date.parse(a.at) + REDO_DAYS * DAY) };
}

/* ───────────── the roadmap ───────────── */

export type PhaseId = 'fundamentals' | 'components' | 'distributed' | 'designs' | 'mocks';
export type DesignMode = 'worked' | 'faded' | 'timed';

export interface PathStep {
  /** Item id: concept id, `c-<kind>` for a component loop, `d-<design>` for a design. */
  id: string;
  phase: PhaseId;
  week: number;
  kind: 'concept' | 'component' | 'design';
  ref: string;
  /** For designs: the guidance level (worked → faded → timed). */
  mode?: DesignMode;
}

export const PHASES: { id: PhaseId; title: string; weeks: string; goal: string }[] = [
  { id: 'fundamentals', title: 'Fundamentals', weeks: 'Weeks 1–2', goal: 'Networking, HTTP, databases, latency numbers and estimation, with flashcards.' },
  { id: 'components', title: 'Components', weeks: 'Weeks 3–6', goal: '2–3 components a week: predict, study, redraw from memory, explain, mix, lab.' },
  { id: 'distributed', title: 'Distributed systems', weeks: 'Weeks 7–10', goal: 'Replication, partitioning, consistency, consensus and transactions (DDIA ch. 5–9, MIT 6.5840).' },
  { id: 'designs', title: 'Classic designs', weeks: 'Weeks 11–14', goal: '15 problems: worked examples first, then less help, then timed 35-minute attempts.' },
  { id: 'mocks', title: 'Mocks', weeks: 'Ongoing', goal: 'Timed mocks scored on 8 dimensions, plus 20 minutes of mixed review each day.' },
];

export const designMode = (i: number): DesignMode => (i < WORKED_COUNT ? 'worked' : i < WORKED_COUNT + 3 ? 'faded' : 'timed');
export const componentId = (k: ComponentKind) => `c-${k}`;
export const designId = (id: string) => `d-${id}`;

export function buildRoadmap(): PathStep[] {
  const out: PathStep[] = [];
  FUNDAMENTALS.forEach((c, i) => out.push({ id: c.id, phase: 'fundamentals', week: i < 3 ? 1 : 2, kind: 'concept', ref: c.id }));
  CORE_COMPONENTS.forEach((wk, w) => wk.forEach((k) => out.push({ id: componentId(k), phase: 'components', week: 3 + w, kind: 'component', ref: k })));
  DISTRIBUTED.forEach((c, i) => {
    const week = 7 + Math.min(3, Math.floor((i * 4) / DISTRIBUTED.length));
    out.push({ id: c.id, phase: 'distributed', week, kind: 'concept', ref: c.id });
    for (const k of DISTRIBUTED_COMPONENTS[c.id] ?? []) out.push({ id: componentId(k), phase: 'distributed', week, kind: 'component', ref: k });
  });
  DESIGNS.forEach((d, i) => out.push({ id: designId(d.id), phase: 'designs', week: 11 + Math.min(3, Math.floor((i * 4) / DESIGNS.length)), kind: 'design', ref: d.id, mode: designMode(i) }));
  return out;
}
export const ROADMAP = buildRoadmap();
export const stepById = (id: string) => ROADMAP.find((s) => s.id === id);

export const isStepDone = (s: PathStep, p: PathState) =>
  s.kind === 'design' ? (p.designs[s.ref]?.attempts.length ?? 0) > 0 || (s.mode === 'worked' && !!p.designs[s.ref]?.studied) : !!p.units[s.id]?.learnedAt;

/** The first unfinished step in path order. */
export const nextStep = (p: PathState) => ROADMAP.find((s) => !isStepDone(s, p));

/* ───────────── Today queue ───────────── */

export interface DueItem {
  id: string;
  kind: 'review' | 'redo';
  /** Phase of the underlying step, used to interleave. */
  phase: PhaseId;
  due: string;
  ref: string;
}

/** End of the local day: anything due before then counts as "today". */
export const endOfToday = (now = Date.now()) => {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
};

/**
 * Everything due today in a stable order: by due time then id, then re-ordered so two neighbours never come
 * from the same phase when another phase is available (interleaving instead of blocking by topic).
 */
export function todayQueue(p: PathState, now = Date.now()): DueItem[] {
  const cutoff = endOfToday(now);
  const items: DueItem[] = [];
  for (const [id, u] of Object.entries(p.units)) {
    if (!u.due || Date.parse(u.due) > cutoff) continue;
    const s = stepById(id);
    items.push({ id, kind: 'review', phase: s?.phase ?? 'components', due: u.due, ref: s?.ref ?? id.replace(/^c-/, '') });
  }
  for (const [id, d] of Object.entries(p.designs)) {
    if (!d.redo || Date.parse(d.redo) > cutoff) continue;
    items.push({ id: designId(id), kind: 'redo', phase: 'designs', due: d.redo, ref: id });
  }
  items.sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id));
  return interleave(items, (x) => x.phase);
}

/** Greedy: take the earliest remaining item whose group differs from the previous one; fall back to the earliest. */
export function interleave<T>(xs: T[], group: (x: T) => string): T[] {
  const rest = [...xs];
  const out: T[] = [];
  while (rest.length) {
    const prev = out.length ? group(out[out.length - 1]) : undefined;
    const i = rest.findIndex((x) => group(x) !== prev);
    out.push(...rest.splice(i < 0 ? 0 : i, 1));
  }
  return out;
}

/** Deterministic shuffle (mulberry32) so a session keeps its order across re-renders. */
export function seeded<T>(xs: T[], seed: number): T[] {
  let a = seed >>> 0 || 1;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Plan week from the path start date (1-based, capped at 15 = "ongoing"). */
export const currentWeek = (p: PathState, now = Date.now()) => (p.start ? Math.min(15, 1 + Math.floor((now - Date.parse(p.start)) / (7 * DAY))) : 1);

/* ───────────── recall / explain helpers ───────────── */

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9+./%-]+/g, ' ');
/** Indices of reference points whose keywords appear in the learner's text (a hint, never a grade). */
export function suggestCovered(text: string, points: { kw: string[] }[]): number[] {
  const t = ` ${norm(text)} `;
  return points.flatMap((p, i) => (p.kw.some((k) => t.includes(norm(k).trim())) ? [i] : []));
}

/** Derive 2–4 keywords from a sentence (for reference lists that have none, e.g. guide takeaways). */
const STOP = new Set(
  'the a an and or of to in on for with without is are be by it its as at from that this when than then into your you can not no only one two per each more less most use uses used every any all over under also but so if do does'.split(
    ' ',
  ),
);
export function autoKeywords(s: string): string[] {
  const code = [...s.matchAll(/`([^`]+)`|\*\*([^*]+)\*\*/g)].map((m) => (m[1] ?? m[2]).toLowerCase()).filter((x) => x.length > 2 && x.length < 30);
  const words = norm(s.replace(/`[^`]*`|\*\*/g, ' '))
    .split(' ')
    .filter((w) => w.length > 4 && !STOP.has(w))
    .sort((a, b) => b.length - a.length);
  return [...new Set([...code, ...words])].slice(0, 4);
}

/** Automatic checks on a Feynman explanation: specific, plain and decision-focused. */
export function explainChecks(text: string) {
  const t = text.trim();
  const words = t ? t.split(/\s+/).length : 0;
  const sentences = t.split(/[.!?]+\s/).filter(Boolean);
  const avg = sentences.length ? words / sentences.length : 0;
  const lower = t.toLowerCase();
  return [
    { id: 'length', ok: words >= 40 && words <= 180, label: '40–180 words', tip: words < 40 ? 'Too short to show understanding; add the mechanism.' : 'Too long; a teammate stops listening. Cut to the core.' },
    { id: 'short', ok: words > 0 && avg <= 22, label: 'Short sentences (≤ 22 words on average)', tip: 'Split long sentences. One idea per sentence.' },
    { id: 'number', ok: /\d/.test(t), label: 'Uses a number', tip: 'Add one concrete number (latency, QPS, size, a timeout).' },
    { id: 'gain', ok: /\b(gain|faster|cheaper|so that|lets|allows|helps|saves|improv)/.test(lower), label: 'Says what you gain', tip: 'Say what this buys you.' },
    { id: 'lose', ok: /\b(cost|lose|but|however|trade|downside|slower|stale|complex)/.test(lower), label: 'Says what you lose', tip: 'Say the price you pay.' },
    { id: 'when', ok: /\b(when|unless|wrong|avoid|don't|do not|only if|not for)\b/.test(lower), label: 'Says when it is the wrong choice', tip: 'Name a case where you would not use it.' },
    { id: 'example', ok: /\b(for example|e\.g\.|like|imagine|such as|say)\b/.test(lower), label: 'Has an example or analogy', tip: 'Add an everyday example.' },
  ];
}
