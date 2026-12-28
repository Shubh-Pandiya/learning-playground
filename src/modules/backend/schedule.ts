import { LESSONS, LOOP, type LoopStep } from './curriculum.ts';
import { CAPSTONES, DIMS, getCapstone } from './capstones.ts';
import type { Capstone, Dim } from './types.ts';
import { makeSchedule, type ReviewSchedule, type ScheduledReview } from '../../shared/progress/reviewSchedule.ts';

const DAY = 86400000;
export const LADDER = [1, 3, 7, 21] as const;
export const PASS = 80;
export const REDO_DAYS = 7;
export const REFRESH_DAYS = 42;
export interface UnitProgress {
  steps: LoopStep[]; learnedAt?: string; lastActive?: string; lastReview?: string;
  rung: number; lapses: number; due?: string;
}
export interface Attempt {
  id: string; at: string; seconds: number; mode: Capstone['mode'];
  covered: Partial<Record<Dim, number[]>>; score: number;
}
export interface DesignProgress { attempts: Attempt[]; redo?: string }
export interface Progress {
  units: Record<string, UnitProgress>; designs: Record<string, DesignProgress>; lastActive?: string;
  drafts: Record<string, string>; canvases: Record<string, { x: number; y: number }[][]>;
  mixed: { right: number; total: number };
  /** First scored pick per mixed-practice question (original option index). Optional: older saves lack it. */
  picks?: Record<string, number>;
}
export const emptyProgress = (): Progress => ({ units: {}, designs: {}, drafts: {}, canvases: {}, mixed: { right: 0, total: 0 } });
export const emptyUnit = (): UnitProgress => ({ steps: [], rung: 0, lapses: 0 });
const iso = (at: number) => new Date(at).toISOString();
const time = (at?: string) => at ? Date.parse(at) : 0;
const days = (duration: number) => Math.max(0, Math.floor(duration / DAY));
export function completeStep(u: UnitProgress, step: LoopStep, now: number): UnitProgress {
  if (u.steps.includes(step)) return { ...u, lastActive: iso(now) };
  const steps = [...u.steps, step], first = !u.learnedAt && LOOP.every((s) => steps.includes(s));
  return { ...u, steps, lastActive: iso(now), ...(first ? { learnedAt: iso(now), due: iso(now + DAY), rung: 0 } : {}) };
}
/** True when a review is taken before its scheduled date. */
export const isEarly = (u: { due?: string }, now: number): boolean => !!u.due && now < Date.parse(u.due);
export function review(u: UnitProgress, pass: boolean, now: number): UnitProgress {
  if (!u.learnedAt) throw new Error('Complete the backend learning loop before reviewing.');
  // Before the due date a pass is extra practice: it must not climb the 1/3/7/21 ladder.
  if (pass && isEarly(u, now)) return { ...u, lastActive: iso(now) };
  if (!pass) return { ...u, lastReview: iso(now), lastActive: iso(now), lapses: u.lapses + 1, due: iso(now + DAY) };
  const rung = Math.min(4, u.rung + 1);
  const gap = rung < 4 ? LADDER[rung] - LADDER[rung - 1] : 0;
  return { ...u, rung, lastReview: iso(now), lastActive: iso(now), due: rung === 4 ? undefined : iso(Math.max(time(u.learnedAt) + LADDER[rung] * DAY, now + gap * DAY)) };
}
export function validCovered(indices: number[] | undefined, length: number): number[] {
  return [...new Set((indices ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < length))];
}
export function scoreAttempt(covered: Attempt['covered'], c: Capstone): number {
  const total = DIMS.reduce((n, d) => n + c.ref[d.id].length, 0);
  const count = DIMS.reduce((n, d) => n + validCovered(covered[d.id], c.ref[d.id].length).length, 0);
  return Math.round(count / total * 100);
}
export function recordAttempt(previous: DesignProgress | undefined, attempt: Attempt): DesignProgress {
  const attempts = previous?.attempts ?? [];
  return { attempts: [...attempts, attempt], redo: attempts.length && attempt.score >= PASS ? undefined : iso(time(attempt.at) + REDO_DAYS * DAY) };
}
export const ROADMAP = [
  ...LESSONS.map((l) => ({ id: l.id, kind: 'lesson' as const, title: l.title, group: l.phase })),
  ...CAPSTONES.map((c) => ({ id: c.id, kind: 'design' as const, title: c.title, group: c.mode })),
];
export const done = (s: typeof ROADMAP[number], p: Progress) => s.kind === 'lesson' ? !!p.units[s.id]?.learnedAt : !!p.designs[s.id]?.attempts.length;
export const nextStep = (p: Progress) => ROADMAP.find((s) => !done(s, p));
export const stepPath = (s: { id: string; kind: 'lesson' | 'design' }) => `/backend/${s.kind === 'lesson' ? 'learn' : 'design'}/${s.id}`;
export function lastActivity(p: Progress): number {
  return Math.max(time(p.lastActive), ...Object.values(p.units).flatMap((u) => [time(u.learnedAt), time(u.lastActive), time(u.lastReview)]), ...Object.values(p.designs).flatMap((d) => d.attempts.map((a) => time(a.at))));
}
export function interleave<T>(items: T[], group: (item: T) => string): T[] {
  const rest = [...items], out: T[] = [];
  while (rest.length) {
    const index = rest.findIndex((x) => !out.length || group(x) !== group(out[out.length - 1]));
    out.push(...rest.splice(index < 0 ? 0 : index, 1));
  }
  return out;
}
/** Rubric dimensions under 50% across every capstone's latest attempt. */
export function weakDims(p: Progress) {
  const strength: Partial<Record<Dim, [number, number]>> = {};
  for (const c of CAPSTONES) {
    const a = p.designs[c.id]?.attempts.at(-1);
    if (!a) continue;
    for (const { id } of DIMS) {
      const current = strength[id] ?? [0, 0];
      strength[id] = [current[0] + validCovered(a.covered[id], c.ref[id].length).length, current[1] + c.ref[id].length];
    }
  }
  return DIMS.filter(({ id }) => { const s = strength[id]; return s && s[1] >= 2 && s[0] / s[1] < 0.5; });
}
export interface Revision { id: string; kind: 'lesson' | 'design'; group: string; review: boolean; priority: number; reason: string[] }
export function revisionPlan(p: Progress, now = Date.now()) {
  const latest = lastActivity(p), away = latest ? days(now - latest) : 0;
  const cap = away >= 21 ? 8 : away >= 7 ? 6 : 5;
  const weak = weakDims(p);
  const queue: Revision[] = [];
  for (const l of LESSONS) {
    const u = p.units[l.id];
    if (!u?.learnedAt) continue;
    const idle = days(now - Math.max(time(u.learnedAt), time(u.lastActive), time(u.lastReview)));
    const due = !!u.due && time(u.due) <= now;
    if (!due && !(u.rung >= 4 && idle >= REFRESH_DAYS)) continue;
    const late = u.due ? days(now - time(u.due)) : idle - REFRESH_DAYS;
    const dimensions = weak.filter((d) => d.lesson === l.id);
    queue.push({ id: l.id, kind: 'lesson', group: l.phase, review: true,
      priority: (due ? 100 : 60) + Math.min(60, late) + Math.min(30, u.lapses * 10) + (dimensions.length ? 10 : 0),
      reason: [due ? late ? `${late} days overdue` : 'Spaced review due' : `${idle} days untouched after retention`,
        ...(u.lapses ? [`Forgotten ${u.lapses} times before`] : []), ...dimensions.map((d) => `Weak on ${d.title.toLowerCase()}`)] });
  }
  for (const c of CAPSTONES) {
    const d = p.designs[c.id], a = d?.attempts.at(-1);
    if (!a) continue;
    const idle = days(now - time(a.at)), due = !!d.redo && time(d.redo) <= now;
    if (!due && !(d.redo === undefined && idle >= REFRESH_DAYS)) continue;
    const missed = DIMS.filter(({ id }) => validCovered(a.covered[id], c.ref[id].length).length / c.ref[id].length < 0.5);
    queue.push({ id: c.id, kind: 'design', group: c.mode, review: false,
      priority: (due ? 90 : 55) + Math.min(60, due ? days(now - time(d.redo)) : idle - REFRESH_DAYS) + Math.min(20, missed.length * 5),
      reason: [due ? 'Timed redo due' : `${idle} days since passed attempt`, `Last coverage ${a.score}%`, ...missed.slice(0, 3).map((dim) => `Weak: ${dim.title}`)] });
  }
  for (const d of weak) {
    if (queue.some((r) => r.kind === 'lesson' && r.id === d.lesson)) continue;
    const l = LESSONS.find((x) => x.id === d.lesson)!;
    queue.push({ id: l.id, kind: 'lesson', group: l.phase, review: !!p.units[l.id]?.learnedAt, priority: 40, reason: [`Latest capstone coverage is weak on ${d.title.toLowerCase()}`] });
  }
  const order = new Map(ROADMAP.map((s, i) => [s.id, i]));
  queue.sort((a, b) => b.priority - a.priority || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { away, cap, items: interleave(queue.slice(0, cap), (r) => r.group), total: queue.length, more: Math.max(0, queue.length - cap) };
}
const earliest = (...at: number[]) => Math.min(...at.filter(Number.isFinite));
/**
 * Every item `revisionPlan` can count, with the time it enters the queue: a unit's spaced due date
 * or REFRESH_DAYS after its last activity once retained; a design's redo date or REFRESH_DAYS
 * after its passed attempt. A weak rubric dimension has no date of its own: it counts from the
 * latest capstone attempt (which is what made it weak), folded into its lesson's entry because
 * the plan counts that lesson once.
 */
export function revisionSchedule(p: Progress): ReviewSchedule {
  const lessons = new Map<string, ScheduledReview & { reasons: string[] }>();
  const out: ScheduledReview[] = [];
  for (const l of LESSONS) {
    const u = p.units[l.id];
    if (!u?.learnedAt) continue;
    const spaced = u.due ? time(u.due) : NaN;
    const refresh = u.rung >= 4 ? Math.max(time(u.learnedAt), time(u.lastActive), time(u.lastReview)) + REFRESH_DAYS * DAY : NaN;
    const due = earliest(spaced, refresh);
    if (!Number.isFinite(due)) continue;
    lessons.set(l.id, { label: `Revise: ${l.title}`, path: `${stepPath({ id: l.id, kind: 'lesson' })}?review=1`, kind: 'review', minutes: 5, due,
      reasons: [spaced === due ? 'Spaced review' : 'Refresh after retention', ...(u.lapses ? [`Forgotten ${u.lapses} times before`] : [])] });
  }
  for (const c of CAPSTONES) {
    const d = p.designs[c.id], a = d?.attempts.at(-1);
    if (!a) continue;
    const due = d.redo ? time(d.redo) : d.redo === undefined ? time(a.at) + REFRESH_DAYS * DAY : NaN;
    const missed = DIMS.filter(({ id }) => validCovered(a.covered[id], c.ref[id].length).length / c.ref[id].length < 0.5);
    out.push({ label: `Revise: ${c.title}`, path: stepPath({ id: c.id, kind: 'design' }), kind: 'review', minutes: 35, due,
      detail: [d.redo ? 'Timed redo' : 'Refresh passed design', `Last coverage ${a.score}%`, ...missed.slice(0, 3).map((dim) => `Weak: ${dim.title}`)].join(' / ') });
  }
  const weak = weakDims(p);
  if (weak.length) {
    const madeWeak = Math.max(0, ...CAPSTONES.map((c) => time(p.designs[c.id]?.attempts.at(-1)?.at)).filter(Number.isFinite));
    for (const dim of weak) {
      const entry = lessons.get(dim.lesson);
      if (entry) {
        entry.due = Math.min(entry.due, madeWeak);
        entry.reasons.push(`Weak on ${dim.title.toLowerCase()}`);
        continue;
      }
      const l = LESSONS.find((x) => x.id === dim.lesson)!;
      lessons.set(l.id, { label: `Revise: ${l.title}`, path: `${stepPath({ id: l.id, kind: 'lesson' })}${p.units[l.id]?.learnedAt ? '?review=1' : ''}`, kind: 'review', minutes: 5,
        due: madeWeak, reasons: [`Latest capstone coverage is weak on ${dim.title.toLowerCase()}`] });
    }
  }
  for (const { reasons, ...entry } of lessons.values()) out.push({ ...entry, detail: reasons.join(' / ') });
  return makeSchedule(out);
}
export function attemptFor(id: string, value: Omit<Attempt, 'score'>): Attempt {
  const c = getCapstone(id);
  if (!c) throw new Error(`Unknown backend capstone: ${id}`);
  if (!Number.isFinite(value.seconds) || value.seconds < 0 || !Number.isFinite(time(value.at))) throw new Error('Invalid backend attempt time.');
  const covered: Attempt['covered'] = {};
  for (const { id: dim } of DIMS) covered[dim] = validCovered(value.covered[dim], c.ref[dim].length);
  return { ...value, covered, score: scoreAttempt(covered, c) };
}
