/* Turns a component (deep guide + curriculum + internals) or a concept unit into one uniform "unit view"
 * so the 7-step study loop renders both the same way. No new component content is authored here. */
import { useEffect, useState } from 'react';
import { COMPONENTS } from '../data/components';
import { getInternals } from '../internals';
import type { Ascii } from '../internals/curriculum/types';
import { loadCurriculum } from '../internals/curriculum';
import { CURRICULUM_KINDS } from '../internals/curriculum';
import { loadDeep } from '../internals/deep';
import type { Diagram, Internals } from '../internals/types';
import type { ComponentKind } from '../types';
import type { QuizItem } from '../ui/Quiz';
import { DISTRIBUTED, FUNDAMENTALS, loadConcept } from './index';
import { autoKeywords, seeded } from './schedule';
import type { ConceptUnit, Estimation, Reading, RefPoint } from './types';
import { rateLesson } from './data/rate-limiting';

export interface UnitFigure {
  diagram?: Diagram;
  ascii?: Ascii;
  title?: string;
  words: string[];
}

export interface UnitView {
  id: string;
  type: 'component' | 'concept';
  title: string;
  tag: string;
  hook: string;
  /** Step 1: question to try before reading. */
  predict: string;
  /** Step 1 reveal. */
  answer: { lead: string; points: string[] };
  /** Step 2: the solved example / plain walk-through. */
  analogy?: { title?: string; text: string[] };
  plain: string[];
  terms: { term: string; means: string }[];
  /** Step 3. */
  figures: UnitFigure[];
  /** Step 4: from-memory prompt + the reference to compare with. */
  recall: string;
  keyPoints: RefPoint[];
  /** Drag-to-assemble exercise (components only). */
  assemble?: Internals;
  /** Step 5. */
  explain: string;
  /** Step 6: this unit's own questions (mixed with others at render time). */
  quiz: QuizItem[];
  cards: { q: string; a: string }[];
  /** Production scenarios (transfer practice) for the Practise step; concept units only. */
  scenarios?: { q: string; a: string }[];
  /** Step 7. */
  estimation?: Estimation;
  capacity?: { question: string; steps: string[]; answer: string };
  lab?: { to: string; label: string; detail: string };
  numbers?: { label: string; value: string; note?: string }[];
  read: Reading[];
}

const REAL = new Set<ComponentKind>(CURRICULUM_KINDS);

async function componentView(kind: ComponentKind): Promise<UnitView | null> {
  const def = COMPONENTS[kind];
  const [deep, cur] = await Promise.all([loadDeep(kind), loadCurriculum(kind)]);
  if (!def || !deep) return null;
  const figures: UnitFigure[] = [];
  if (deep.problem.diagram) figures.push({ diagram: deep.problem.diagram, words: [deep.problem.position] });
  figures.push({ diagram: deep.architecture.diagram, words: [deep.architecture.overview, ...deep.architecture.blocks.slice(0, 3).map((b) => `**${b.name}**: ${b.what}`)] });
  if (cur) figures.push({ ascii: cur.internals.lifecycle, title: cur.internals.lifecycle.title, words: [cur.internals.lifecycle.alt] });
  const firstDive = deep.deepDives.find((d) => d.diagram);
  if (firstDive?.diagram) figures.push({ diagram: firstDive.diagram, title: firstDive.title, words: [firstDive.hook, firstDive.body[0]] });
  const quiz: QuizItem[] = (cur?.practice ?? []).map((p, i) => ({ id: `c-${kind}:p${i}`, q: p.q, options: p.options, answer: p.answer, why: p.why, source: def.name }));
  return {
    id: `c-${kind}`,
    type: 'component',
    title: def.name,
    tag: def.tech,
    hook: def.solves,
    predict: `Before reading: what problem does a **${def.name}** solve, and what breaks in a system that does not have one? Write 2–4 lines.`,
    answer: { lead: deep.problem.why, points: deep.problem.withoutIt },
    analogy: cur ? { title: cur.eli5.analogy, text: cur.eli5.story } : undefined,
    plain: [deep.lifecycle.summary],
    terms: cur?.eli5.terms ?? [],
    figures,
    recall: `From memory: explain how a ${def.name} works inside (its parts in request order), and the key points you would tell an interviewer. Then compare.`,
    keyPoints: deep.takeaways.map((t) => ({ text: t, why: 'A key takeaway from the deep guide.', kw: autoKeywords(t) })),
    assemble: getInternals(kind),
    explain: `Explain to a new teammate, in plain words, why we would add a ${def.name} — and when we should not.`,
    quiz,
    cards: (cur?.rapidFire ?? deep.interview.map((x) => ({ q: x.q, a: x.a }))).slice(0, 8),
    capacity: deep.capacity,
    lab: { to: `/system-design/inside/${kind}?tab=lab`, label: `${def.name} lab`, detail: cur ? `Runnable lab: ${cur.lab.title}` : 'Interactive lab and mini-labs' },
    numbers: deep.numbers.slice(0, 6),
    read: (cur?.sources ?? []).slice(0, 3).map((s) => ({ title: s.title, url: s.url, note: 'Source used by the guide', free: true })),
  };
}

function conceptView(u: ConceptUnit): UnitView {
  const tag = u.phase === 'fundamentals' ? 'Fundamentals' : 'Distributed systems';
  return {
    id: u.id,
    type: 'concept',
    title: u.title,
    tag,
    hook: u.hook,
    predict: `Before reading: what do you already know about **${u.title.toLowerCase()}**? Why does it matter for system design? Write 2–4 lines.`,
    answer: { lead: u.hook, points: u.keyPoints.map((k) => k.text) },
    analogy: { text: [u.analogy] },
    plain: u.plain,
    terms: u.terms,
    figures: u.figures.map((f) => ({ diagram: f.diagram, words: f.words })),
    recall: `From memory: explain ${u.title.toLowerCase()} as you would in an interview. Cover the main ideas and one example. Then compare.`,
    keyPoints: u.keyPoints,
    explain: u.explain,
    quiz: u.mcq.map((m, i) => ({ id: `${u.id}:m${i}`, q: m.q, options: m.options, answer: m.answer, why: m.why, source: u.title })),
    cards: u.cards,
    scenarios: u.scenarios,
    estimation: u.estimation,
    numbers: u.numbers,
    lab: rateLesson(u.id) ? { to: `/system-design/path/rate-limiting/${u.id}`, label: `${u.title}: guide & interactive lab`, detail: 'Eight-part lesson, deterministic request simulator, capacity math and interview scenarios' } : undefined,
    read: u.read,
  };
}

const vCache = new Map<string, UnitView | null>();
export async function loadUnitView(id: string): Promise<UnitView | null> {
  if (vCache.has(id)) return vCache.get(id)!;
  let v: UnitView | null = null;
  if (id.startsWith('c-')) {
    const k = id.slice(2) as ComponentKind;
    v = REAL.has(k) ? await componentView(k) : null;
  } else {
    const u = await loadConcept(id);
    v = u ? conceptView(u) : null;
  }
  vCache.set(id, v);
  return v;
}

/** `undefined` while loading, `null` if the id is unknown. */
export function useUnitView(id?: string) {
  const [v, setV] = useState<UnitView | null | undefined>(() => (id ? vCache.get(id) : null));
  useEffect(() => {
    let live = true;
    if (!id) return setV(null);
    setV(vCache.get(id));
    loadUnitView(id).then((x) => live && setV(x));
    return () => {
      live = false;
    };
  }, [id]);
  return v;
}

export const isUnitId = (id: string) => (id.startsWith('c-') ? REAL.has(id.slice(2) as ComponentKind) : [...FUNDAMENTALS, ...DISTRIBUTED].some((c) => c.id === id));

/**
 * "Which tool fits?" item built from the component catalogue: the need is described, the learner names the tool.
 * Distractors come from other real components so the choice is about fit, not recognition of a word.
 */
export function whichTool(kind: ComponentKind, seed: number): QuizItem | null {
  const def = COMPONENTS[kind];
  if (!def) return null;
  const mask = (s: string) => s.replace(new RegExp(def.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'it');
  const pool = seeded(
    CURRICULUM_KINDS.filter((k) => k !== kind && COMPONENTS[k]),
    seed,
  ).slice(0, 3);
  const opts = seeded([kind, ...pool], seed + 1);
  return {
    id: `tool:${kind}`,
    q: `Which tool fits this need? ${mask(def.solves)}`,
    options: opts.map((k) => COMPONENTS[k].name),
    answer: opts.indexOf(kind),
    why: `**${def.name}** — ${def.solves} Watch out: ${def.pitfall}`,
    source: 'Which tool fits?',
  };
}

/**
 * An interleaved set: questions from several different units, never two from the same unit in a row.
 * `ids` are unit ids (concept ids or `c-<kind>`); concept and component questions load lazily.
 */
export async function mixedSet(ids: string[], n: number, seed: number): Promise<QuizItem[]> {
  const picks = seeded(ids, seed).slice(0, Math.max(n, 4));
  const groups: QuizItem[][] = await Promise.all(
    picks.map(async (id, i) => {
      const v = await loadUnitView(id);
      const own = v ? seeded(v.quiz, seed + i).slice(0, 1) : [];
      const tool = id.startsWith('c-') ? whichTool(id.slice(2) as ComponentKind, seed + i) : null;
      return [...own, ...(tool ? [tool] : [])].map((q) => ({ ...q, id: `${q.id}`, source: q.source ?? v?.title }));
    }),
  );
  // round-robin across units so consecutive questions come from different topics
  const out: QuizItem[] = [];
  for (let r = 0; out.length < n && groups.some((g) => g.length > r); r++) for (const g of groups) if (g[r] && out.length < n) out.push(g[r]);
  return out;
}
