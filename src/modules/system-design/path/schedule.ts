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
  /** Legacy (dated-course era); no longer read. */
  start?: string;
  /** Last study action (any step, review, attempt or quiz answer). Drives the "days away" revision boost. */
  lastActive?: string;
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
 * A review result. Pass → next rung: due on day 3, 7, 21 after learning when on time; when late, at least the
 * gap between rungs from now (2, 4, 14 days), so a returning learner is not handed the same topic every day.
 * Fail → same rung, due again tomorrow.
 */
export function reviewUnit(u: UnitProgress, pass: boolean, now = Date.now()): UnitProgress {
  const learned = u.learnedAt ? Date.parse(u.learnedAt) : now;
  if (!pass) return { ...u, learnedAt: u.learnedAt ?? iso(now), due: iso(now + DAY), lapses: u.lapses + 1, lastReview: iso(now) };
  const rung = Math.min(LADDER_DAYS.length, u.rung + 1);
  const gap = rung < LADDER_DAYS.length ? LADDER_DAYS[rung] - LADDER_DAYS[rung - 1] : 0;
  const due = rung >= LADDER_DAYS.length ? undefined : iso(Math.max(learned + LADDER_DAYS[rung] * DAY, now + gap * DAY));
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
  /** 1-based position in the roadmap (order only, no dates). */
  n: number;
  kind: 'concept' | 'component' | 'design';
  ref: string;
  /** For designs: the guidance level (worked → faded → timed). */
  mode?: DesignMode;
}

export const PHASES: { id: PhaseId; title: string; goal: string }[] = [
  { id: 'fundamentals', title: 'Fundamentals', goal: 'Networking, HTTP, databases, latency numbers and estimation, with flashcards.' },
  { id: 'components', title: 'Components', goal: 'The core building blocks: predict, study, redraw from memory, explain, mix, lab.' },
  { id: 'distributed', title: 'Distributed systems', goal: 'Replication, partitioning, consistency, consensus and transactions (DDIA ch. 5–9, MIT 6.5840).' },
  { id: 'designs', title: 'Classic designs', goal: '15 problems: worked examples first, then less help, then timed 35-minute attempts.' },
  { id: 'mocks', title: 'Mocks', goal: 'Timed mocks scored on 8 dimensions and mixed review, whenever you want a check.' },
];

export const designMode = (i: number): DesignMode => (i < WORKED_COUNT ? 'worked' : i < WORKED_COUNT + 3 ? 'faded' : 'timed');
export const componentId = (k: ComponentKind) => `c-${k}`;
export const designId = (id: string) => `d-${id}`;

export function buildRoadmap(): PathStep[] {
  const out: Omit<PathStep, 'n'>[] = [];
  FUNDAMENTALS.forEach((c) => out.push({ id: c.id, phase: 'fundamentals', kind: 'concept', ref: c.id }));
  CORE_COMPONENTS.flat().forEach((k) => out.push({ id: componentId(k), phase: 'components', kind: 'component', ref: k }));
  DISTRIBUTED.forEach((c) => {
    out.push({ id: c.id, phase: 'distributed', kind: 'concept', ref: c.id });
    for (const k of DISTRIBUTED_COMPONENTS[c.id] ?? []) out.push({ id: componentId(k), phase: 'distributed', kind: 'component', ref: k });
  });
  DESIGNS.forEach((d, i) => out.push({ id: designId(d.id), phase: 'designs', kind: 'design', ref: d.id, mode: designMode(i) }));
  return out.map((s, i) => ({ ...s, n: i + 1 }));
}
export const ROADMAP = buildRoadmap();
export const stepById = (id: string) => ROADMAP.find((s) => s.id === id);
const ORDER = new Map(ROADMAP.map((s, i) => [s.id, i]));

export const isStepDone = (s: PathStep, p: PathState) =>
  s.kind === 'design' ? (p.designs[s.ref]?.attempts.length ?? 0) > 0 || (s.mode === 'worked' && !!p.designs[s.ref]?.studied) : !!p.units[s.id]?.learnedAt;

/** The first unfinished step in path order. */
export const nextStep = (p: PathState) => ROADMAP.find((s) => !isStepDone(s, p));

/* ───────────── revision recommender (self-paced, no calendar) ───────────── */

/** Retained topics (all 4 ladder reviews passed) and passed designs come back after this long untouched. */
export const REFRESH_DAYS = 42;
/** A rubric dimension below this share of reference points counts as weak. */
export const WEAK_DIM = 0.5;
/** Weak design dimensions that map cleanly to a fundamentals unit worth revising. */
export const DIM_REFRESH: Partial<Record<Dim, string>> = { estimates: 'estimation', api: 'http', data: 'db-basics' };

export interface RevisionItem {
  /** Path item id (concept id, `c-<kind>`, `d-<design>`). */
  id: string;
  /** review = ladder review due; redo = timed design redo due; refresh = long-untouched retained topic; weak = rubric weakness. */
  kind: 'review' | 'redo' | 'refresh' | 'weak';
  phase: PhaseId;
  ref: string;
  /** Higher first. Whole numbers that only change day by day, so the order is stable within a day. */
  priority: number;
  /** Plain reasons shown to the learner, most important first. */
  reasons: string[];
  /** Days since this topic was last studied or reviewed. */
  idle: number;
}

/** End of the local day: anything due before then counts as due now. */
export const endOfToday = (now = Date.now()) => {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
};

const days = (ms: number) => Math.max(0, Math.floor(ms / DAY));
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const ts = (x?: string) => (x ? Date.parse(x) : NaN);

/** Latest study activity. Older saves have no `lastActive`, so fall back to the newest learn/review/attempt time. */
export function lastActivity(p: PathState): number | undefined {
  const all = [
    ts(p.lastActive),
    ...Object.values(p.units).flatMap((u) => [ts(u.learnedAt), ts(u.lastReview)]),
    ...Object.values(p.designs).flatMap((d) => d.attempts.map((a) => ts(a.at))),
  ].filter((x) => !Number.isNaN(x));
  return all.length ? Math.max(...all) : undefined;
}

/** Whole days since the last study activity (0 when active today or never started). */
export const daysAway = (p: PathState, now = Date.now()) => {
  const last = lastActivity(p);
  return last === undefined ? 0 : days(now - last);
};

/** How many revision items to suggest: a bit more after a long break, but capped so a gap never floods the list. */
export const revisionCap = (away: number) => (away >= 21 ? 8 : away >= 7 ? 6 : 5);

/** Share of reference points covered per dimension, over the latest attempt of each design. */
export function dimStrength(p: PathState): Partial<Record<Dim, { ratio: number; total: number }>> {
  const acc: Partial<Record<Dim, [number, number]>> = {};
  for (const d of Object.values(p.designs)) {
    const last = d.attempts[d.attempts.length - 1];
    if (!last) continue;
    for (const [dim, v] of Object.entries(last.dims) as [Dim, [number, number]][]) {
      const cur = acc[dim] ?? [0, 0];
      acc[dim] = [cur[0] + v[0], cur[1] + v[1]];
    }
  }
  return Object.fromEntries(Object.entries(acc).map(([k, [c, t]]) => [k, { ratio: t ? c / t : 1, total: t }]));
}

/**
 * Every topic worth revising now, best first. Mirrors the DSA review queue (most overdue first, ties in
 * roadmap order) and adds per-topic recency (retained topics fade after REFRESH_DAYS idle days), lapses
 * (topics you forgot before) and weak rubric dimensions from design attempts.
 */
export function revisionQueue(p: PathState, now = Date.now()): RevisionItem[] {
  const cutoff = endOfToday(now);
  const out: RevisionItem[] = [];
  const weakDims = new Set((Object.entries(dimStrength(p)) as [Dim, { ratio: number; total: number }][]).filter(([, v]) => v.total >= 2 && v.ratio < WEAK_DIM).map(([d]) => d));
  const dimLabel = (d: Dim) => DIMS.find((x) => x.id === d)?.label.toLowerCase() ?? d;

  for (const [id, u] of Object.entries(p.units)) {
    if (!u.learnedAt) continue;
    const s = stepById(id);
    const idle = days(now - Math.max(ts(u.learnedAt), Number.isNaN(ts(u.lastReview)) ? 0 : ts(u.lastReview)));
    const reasons: string[] = [];
    let priority = 0;
    let kind: RevisionItem['kind'] = 'review';
    if (u.due && ts(u.due) <= cutoff) {
      const late = days(now - ts(u.due));
      priority = 100 + Math.min(late, 60);
      reasons.push(late > 0 ? `${plural(late, 'day')} overdue` : 'due for its next spaced review');
    } else if (!u.due && idle >= REFRESH_DAYS) {
      kind = 'refresh';
      priority = 60 + Math.min(idle - REFRESH_DAYS, 60);
      reasons.push(`retained, but untouched for ${plural(idle, 'day')}`);
    } else continue;
    if (u.lapses) {
      priority += Math.min(30, 10 * u.lapses);
      reasons.push(`forgotten ${u.lapses}× before`);
    }
    const dim = (Object.keys(DIM_REFRESH) as Dim[]).find((d) => DIM_REFRESH[d] === id && weakDims.has(d));
    if (dim) {
      priority += 10;
      reasons.push(`your designs are weak on ${dimLabel(dim)}`);
    }
    if (kind === 'review' && idle >= 3) reasons.push(`last studied ${plural(idle, 'day')} ago`);
    out.push({ id, kind, phase: s?.phase ?? 'components', ref: s?.ref ?? id.replace(/^c-/, ''), priority, reasons, idle });
  }

  for (const [ref, d] of Object.entries(p.designs)) {
    const last = d.attempts[d.attempts.length - 1];
    if (!last) continue;
    const idle = days(now - ts(last.at));
    const reasons: string[] = [];
    let priority = 0;
    let kind: RevisionItem['kind'] = 'redo';
    if (d.redo && ts(d.redo) <= cutoff) {
      const late = days(now - ts(d.redo));
      priority = 90 + Math.min(late, 60);
      reasons.push(late > 0 ? `timed redo ${plural(late, 'day')} overdue` : `timed redo, ${REDO_DAYS} days after your last attempt`);
    } else if (!d.redo && idle >= REFRESH_DAYS) {
      kind = 'refresh';
      priority = 55 + Math.min(idle - REFRESH_DAYS, 60);
      reasons.push(`passed, but untouched for ${plural(idle, 'day')}`);
    } else continue;
    const weak = (Object.entries(last.dims) as [Dim, [number, number]][]).filter(([, [c, t]]) => t > 0 && c / t < WEAK_DIM).map(([k]) => k);
    if (weak.length) {
      priority += Math.min(20, 5 * weak.length);
      reasons.push(`weak last time: ${weak.slice(0, 3).map(dimLabel).join(', ')}`);
    }
    if (last.score < 50) priority += 10;
    reasons.push(`last score ${last.score}%`);
    out.push({ id: designId(ref), kind, phase: 'designs', ref, priority, reasons, idle });
  }

  // Weak dimensions point at a fundamentals unit that is not already listed.
  for (const dim of weakDims) {
    const id = DIM_REFRESH[dim];
    if (!id || out.some((x) => x.id === id)) continue;
    const s = stepById(id);
    const v = dimStrength(p)[dim]!;
    const u = p.units[id];
    const idle = u?.learnedAt ? days(now - Math.max(ts(u.learnedAt), Number.isNaN(ts(u.lastReview)) ? 0 : ts(u.lastReview))) : 0;
    out.push({
      id,
      kind: 'weak',
      phase: s?.phase ?? 'fundamentals',
      ref: id,
      priority: 40 + Math.round((1 - v.ratio) * 20),
      reasons: [`your designs cover ${Math.round(v.ratio * 100)}% of ${dimLabel(dim)} points`, u?.learnedAt ? 'revise the unit behind it' : 'study the unit behind it'],
      idle,
    });
  }

  return out.sort((a, b) => b.priority - a.priority || (ORDER.get(a.id) ?? 1e9) - (ORDER.get(b.id) ?? 1e9) || a.id.localeCompare(b.id));
}

/**
 * The capped revision list for this visit: the top items by priority (cap grows slightly with days away),
 * interleaved by phase so neighbours come from different topics. `more` counts what waits behind the cap.
 */
export function revisionPlan(p: PathState, now = Date.now()) {
  const all = revisionQueue(p, now);
  const away = daysAway(p, now);
  const cap = revisionCap(away);
  return { away, cap, items: interleave(all.slice(0, cap), (x) => x.phase), more: Math.max(0, all.length - cap), total: all.length };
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
