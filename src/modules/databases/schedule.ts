import { LESSONS, LOOP, type LoopStep } from './curriculum.ts';
import { CAPSTONES, DIMS } from './capstones.ts';
import type { Dim } from './types.ts';
import type { ScheduledReview } from '../../shared/progress/reviewSchedule.ts';

const DAY = 86_400_000;
export const LADDER = [1, 3, 7, 21] as const;
export const REFRESH_DAYS = 42;
export const REDO_DAYS = 7;
export const PASS = 80;
export interface UnitProgress {
  steps: LoopStep[]; learnedAt?: string; lastActive?: string; lastReview?: string; rung: number; lapses: number; due?: string;
}
export interface Attempt {
  id: string; at: string; seconds: number; mode: 'worked' | 'faded' | 'solo';
  covered: Partial<Record<Dim, number[]>>; score: number;
}
export interface DesignProgress { studied?: string; attempts: Attempt[]; redo?: string }
export interface Progress {
  units: Record<string, UnitProgress>; designs: Record<string, DesignProgress>;
  lastActive?: string; drafts: Record<string, string>; canvases: Record<string, { x: number; y: number }[][]>; mixed: { right: number; total: number };
  /** First scored pick per mixed-practice question (original option index). Optional: older saves lack it. */
  picks?: Record<string, number>;
}
export const emptyProgress = (): Progress => ({ units: {}, designs: {}, drafts: {}, canvases: {}, mixed: { right: 0, total: 0 } });
export const emptyUnit = (): UnitProgress => ({ steps: [], rung: 0, lapses: 0 });
const iso = (time: number) => new Date(time).toISOString();
const time = (s?: string) => s ? Date.parse(s) : 0;
const days = (ms: number) => Math.max(0, Math.floor(ms / DAY));
export function completeStep(unit: UnitProgress, step: LoopStep, now: number): UnitProgress {
  if (unit.steps.includes(step)) return { ...unit, lastActive: iso(now) };
  const steps = [...unit.steps, step];
  const first = !unit.learnedAt && LOOP.every((s) => steps.includes(s));
  return { ...unit, steps, lastActive: iso(now), ...(first ? { learnedAt: iso(now), due: iso(now + DAY), rung: 0 } : {}) };
}
/** True when a review is taken before its scheduled date. */
export const isEarly = (u: { due?: string }, now: number): boolean => !!u.due && now < Date.parse(u.due);
export function review(unit: UnitProgress, pass: boolean, now: number): UnitProgress {
  if (!unit.learnedAt) throw new Error('Complete the learning loop before reviewing.');
  // Before the due date a pass is extra practice: it must not climb the 1/3/7/21 ladder.
  if (pass && isEarly(unit, now)) return { ...unit, lastActive: iso(now) };
  if (!pass) return { ...unit, lastActive: iso(now), lastReview: iso(now), lapses: unit.lapses + 1, due: iso(now + DAY) };
  const rung = Math.min(4, unit.rung + 1);
  const gap = rung < 4 ? LADDER[rung] - LADDER[rung - 1] : 0;
  return { ...unit, rung, lastActive: iso(now), lastReview: iso(now), due: rung === 4 ? undefined : iso(Math.max(time(unit.learnedAt) + LADDER[rung] * DAY, now + gap * DAY)) };
}
export function recordAttempt(progress: DesignProgress | undefined, attempt: Attempt): DesignProgress {
  const current = progress ?? { attempts: [] };
  const passedRedo = current.attempts.length > 0 && attempt.score >= PASS;
  return { ...current, attempts: [...current.attempts, attempt], redo: passedRedo ? undefined : iso(time(attempt.at) + REDO_DAYS * DAY) };
}
export const ROADMAP = [
  ...LESSONS.map((l) => ({ id: l.id, kind: 'lesson' as const, title: l.title, group: l.phase })),
  ...CAPSTONES.map((c) => ({ id: c.id, kind: 'design' as const, title: c.title, group: c.track })),
];
export const done = (step: typeof ROADMAP[number], p: Progress) => step.kind === 'lesson' ? !!p.units[step.id]?.learnedAt : !!p.designs[step.id]?.studied || !!p.designs[step.id]?.attempts.length;
export const nextStep = (p: Progress) => ROADMAP.find((s) => !done(s, p));
export const stepPath = (s: { id: string; kind: 'lesson' | 'design' }) => `/databases/${s.kind === 'lesson' ? 'learn' : 'design'}/${s.id}`;
export function lastActivity(p: Progress) {
  return Math.max(time(p.lastActive), ...Object.values(p.units).flatMap((u) => [time(u.learnedAt), time(u.lastReview), time(u.lastActive)]), ...Object.values(p.designs).flatMap((d) => [time(d.studied), ...d.attempts.map((a) => time(a.at))]));
}
export function interleave<T>(items: T[], group: (item: T) => string): T[] {
  const rest = [...items], out: T[] = [];
  while (rest.length) {
    const index = rest.findIndex((item) => !out.length || group(item) !== group(out[out.length - 1]));
    out.push(...rest.splice(index < 0 ? 0 : index, 1));
  }
  return out;
}
const DIM_LESSON: Record<Dim, string> = { requirements: 'workloads', capacity: 'capacity', model: 'schema-contracts', access: 'access-indexes', scaling: 'partition-shard', correctness: 'transactions', operations: 'backup-pitr', tradeoffs: 'replication' };
export interface Revision { id: string; kind: 'lesson' | 'design'; reason: string[]; priority: number; group: string; review: boolean }
export function revisionPlan(p: Progress, now = Date.now()) {
  const end = new Date(now); end.setHours(23, 59, 59, 999);
  const latest = lastActivity(p);
  const away = latest ? days(now - latest) : 0;
  const cap = away >= 21 ? 8 : away >= 7 ? 6 : 5;
  const strength: Partial<Record<Dim, [number, number]>> = {};
  for (const c of CAPSTONES) {
    const attempts = p.designs[c.id]?.attempts ?? [], a = attempts[attempts.length - 1];
    if (!a) continue;
    for (const { id } of DIMS) {
      const prev = strength[id] ?? [0, 0];
      strength[id] = [prev[0] + (a.covered[id]?.length ?? 0), prev[1] + c.ref[id].length];
    }
  }
  const weak = DIMS.filter(({ id }) => { const s = strength[id]; return s && s[1] >= 2 && s[0] / s[1] < 0.5; });
  const queue: Revision[] = [];
  for (const l of LESSONS) {
    const u = p.units[l.id]; if (!u?.learnedAt) continue;
    const idle = days(now - Math.max(time(u.learnedAt), time(u.lastActive), time(u.lastReview)));
    const due = !!u.due && time(u.due) <= end.getTime();
    if (!due && !(u.rung >= 4 && idle >= REFRESH_DAYS)) continue;
    const late = u.due ? days(now - time(u.due)) : idle - REFRESH_DAYS;
    const dims = weak.filter((d) => DIM_LESSON[d.id] === l.id);
    queue.push({ id: l.id, kind: 'lesson', group: l.phase, review: true,
      priority: (due ? 100 : 60) + Math.min(60, late) + Math.min(30, u.lapses * 10) + (dims.length ? 10 : 0),
      reason: [due ? (late ? `${late} days overdue` : 'Next spaced review due') : `${idle} days untouched after retention`,
        ...(u.lapses ? [`Forgotten ${u.lapses} times before`] : []), ...dims.map((d) => `Weak on ${d.title.toLowerCase()}`)] });
  }
  for (const c of CAPSTONES) {
    const d = p.designs[c.id], a = d?.attempts[d.attempts.length - 1]; if (!a) continue;
    const idle = days(now - time(a.at)), due = !!d.redo && time(d.redo) <= end.getTime();
    if (!due && !(d.redo === undefined && idle >= REFRESH_DAYS)) continue;
    const missed = DIMS.filter(({ id }) => (a.covered[id]?.length ?? 0) / c.ref[id].length < 0.5);
    queue.push({ id: c.id, kind: 'design', group: c.track, review: false, priority: (due ? 90 : 55) + Math.min(60, due ? days(now - time(d.redo)) : idle - REFRESH_DAYS) + Math.min(20, missed.length * 5),
      reason: [due ? 'Timed redo due' : `${idle} days since passed attempt`, `Last score ${a.score}%`, ...missed.slice(0, 3).map((x) => `Weak: ${x.title}`)] });
  }
  for (const d of weak) {
    const id = DIM_LESSON[d.id], l = LESSONS.find((x) => x.id === id)!;
    if (queue.some((x) => x.kind === 'lesson' && x.id === id)) continue;
    queue.push({ id, kind: 'lesson', group: l.phase, review: !!p.units[id]?.learnedAt, priority: 40, reason: [`Your latest designs are weak on ${d.title.toLowerCase()}`] });
  }
  const order = new Map(ROADMAP.map((s, i) => [s.id, i]));
  queue.sort((a, b) => b.priority - a.priority || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  return { away, cap, items: interleave(queue.slice(0, cap), (x) => x.group), more: Math.max(0, queue.length - cap), total: queue.length };
}
export function scoreAttempt(covered: Attempt['covered'], capstone: typeof CAPSTONES[number]): number {
  const total = DIMS.reduce((n, d) => n + capstone.ref[d.id].length, 0);
  const count = DIMS.reduce((n, d) => n + new Set((covered[d.id] ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < capstone.ref[d.id].length)).size, 0);
  return Math.round(count / total * 100);
}
const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/**
 * Every item `revisionPlan` counts, with the time it becomes due, for the home page's review
 * schedule. A dated review/redo counts from the start of its day (the plan counts anything due by
 * the end of today); retained units and passed designs come back REFRESH_DAYS after they were
 * last touched; a lesson behind a weak rubric dimension is due from the attempt that exposed it.
 */
export function revisionSchedule(p: Progress) {
  const weak = new Set<string>();
  let weakSince = 0;
  const strength: Partial<Record<Dim, [number, number]>> = {};
  for (const c of CAPSTONES) {
    const attempts = p.designs[c.id]?.attempts ?? [], a = attempts[attempts.length - 1];
    if (!a) continue;
    weakSince = Math.max(weakSince, time(a.at));
    for (const { id } of DIMS) {
      const prev = strength[id] ?? [0, 0];
      strength[id] = [prev[0] + (a.covered[id]?.length ?? 0), prev[1] + c.ref[id].length];
    }
  }
  for (const { id } of DIMS) { const s = strength[id]; if (s && s[1] >= 2 && s[0] / s[1] < 0.5) weak.add(DIM_LESSON[id]); }
  const out: ScheduledReview[] = [];
  for (const l of LESSONS) {
    const u = p.units[l.id], learned = !!u?.learnedAt;
    const spaced = learned && u.due ? startOfDay(time(u.due)) : Infinity;
    const refresh = learned && u.rung >= 4 ? Math.max(time(u.learnedAt), time(u.lastActive), time(u.lastReview)) + REFRESH_DAYS * DAY : Infinity;
    const weakDue = weak.has(l.id) ? weakSince : Infinity;
    const due = Math.min(spaced, refresh, weakDue);
    if (due === Infinity) continue;
    const why = due === spaced ? 'Spaced review' : due === refresh ? 'Refresh after retention' : 'Your latest designs are weak here';
    out.push({ label: `Revise: ${l.title}`, path: `${stepPath({ id: l.id, kind: 'lesson' })}${learned ? '?review=1' : ''}`, kind: 'review', minutes: 5,
      detail: [why, ...(u?.lapses ? [`Forgotten ${u.lapses} times before`] : [])].join(' · '), due });
  }
  for (const c of CAPSTONES) {
    const d = p.designs[c.id], a = d?.attempts[d.attempts.length - 1]; if (!a) continue;
    const due = d.redo ? startOfDay(time(d.redo)) : d.redo === undefined ? time(a.at) + REFRESH_DAYS * DAY : Infinity;
    if (due === Infinity) continue;
    out.push({ label: `Revise: ${c.title}`, path: stepPath({ id: c.id, kind: 'design' }), kind: 'review', minutes: 35, detail: `${d.redo ? 'Timed redo' : 'Refresh a passed design'} · Last score ${a.score}%`, due });
  }
  return out;
}
