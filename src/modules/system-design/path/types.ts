/* ───────────────────────── 0-to-Hero study path ─────────────────────────
 * Content for the guided path lives in `path/data/`. Component units reuse the existing
 * deep guides and curricula; only fundamentals, distributed-systems concepts and the
 * classic design problems are authored here.
 * Text fields support **bold** and `code` inline markup only. Write short, plain sentences
 * and define every term before using it.
 */
import type { Diagram } from '../internals/types';
import type { ComponentKind } from '../types';

/** A reference point the learner compares their own recall/attempt against. */
export interface RefPoint {
  /** The point itself, one plain sentence (≤ 160 chars). */
  text: string;
  /** Why it matters / what goes wrong without it (one sentence). Shown as feedback when missed. */
  why: string;
  /** 2–5 lowercase keywords or short phrases; if any appears in the learner's text we suggest "looks covered". */
  kw: string[];
}

/** A diagram paired with its plain-words explanation (Mayer: words + picture together). */
export interface Figure {
  diagram: Diagram;
  /** 2–5 short sentences that walk through the picture in order. */
  words: string[];
}

export interface Reading {
  title: string;
  url: string;
  /** e.g. "DDIA ch. 5" or "MIT 6.5840 lecture" — what to read and why, one short line. */
  note: string;
  free: boolean;
}

export interface Mcq {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Estimation {
  question: string;
  assumptions: string[];
  /** `expr` is JS arithmetic; may reference earlier results as s1, s2, … (checked within 1%). */
  steps: { say: string; expr: string; value: number; unit: string }[];
  answer: string;
}

export type ConceptPhase = 'fundamentals' | 'distributed';

/** A fundamentals or distributed-systems unit. */
export interface ConceptUnit {
  /** kebab-case, unique across the path. */
  id: string;
  phase: ConceptPhase;
  title: string;
  /** Suggested study minutes for the first pass. */
  minutes: number;
  /** One line: why an engineer should care. */
  hook: string;
  /** Everyday analogy, 1–2 sentences. */
  analogy: string;
  /** 2–4 short plain-English paragraphs. */
  plain: string[];
  /** 3–8 terms defined in one plain sentence each. */
  terms: { term: string; means: string }[];
  /** 1–3 diagrams, each with plain-words narration. */
  figures: Figure[];
  /** 4–7 points that a good from-memory explanation covers. */
  keyPoints: RefPoint[];
  /** 6–10 recall flashcards (short answer). */
  cards: { q: string; a: string }[];
  /** 3–5 "which one and why" multiple-choice items, used in mixed (interleaved) sessions. */
  mcq: Mcq[];
  /** Exactly 2 production scenarios (transfer practice), shown in the Practise step with the answer hidden until revealed. */
  scenarios: { q: string; a: string }[];
  /** Feynman prompt: "Explain to a new teammate why…". */
  explain: string;
  /** Optional reference numbers (label them approximate when they are). */
  numbers?: { label: string; value: string; note?: string }[];
  estimation?: Estimation;
  /** Existing component guides that go deeper. */
  kinds: ComponentKind[];
  /** 1–4 external readings (primary sources preferred). */
  read: Reading[];
}

/** The 8 rubric dimensions used for design attempts and mocks. */
export type Dim = 'requirements' | 'estimates' | 'api' | 'data' | 'hld' | 'deep' | 'tradeoffs' | 'failures';

export interface DesignProblem {
  /** kebab-case, unique. */
  id: string;
  title: string;
  /** The interview prompt, as the interviewer would say it (1–2 sentences). */
  prompt: string;
  level: 'SDE-1' | 'SDE-2' | 'SDE-3';
  /** 3–6 clarifying questions a strong candidate asks first. */
  clarify: string[];
  /** Reference answer: 3–5 points per dimension. */
  ref: Record<Dim, RefPoint[]>;
  /** Reference high-level design as a `layers` diagram (top = client), 3–5 layers. */
  diagram: Extract<Diagram, { type: 'layers' }>;
  /** 4–7 narration steps synced to the diagram; `focus` lists layer names (exactly as in the diagram) to highlight. */
  narration: { say: string; focus: string[] }[];
  /** 2–3 decisions stated with the golden rule. */
  decisions: { decision: string; gain: string; lose: string; wrongWhen: string }[];
  /** 2–4 common mistakes candidates make on this problem. */
  pitfalls: string[];
  /** Interviewer follow-ups: exactly 5 rapid-fire probes and 2 production scenarios, answered before reveal. */
  followUps: { rapid: { q: string; a: string }[]; scenarios: { q: string; a: string }[] };
  /** Existing component guides and HLD patterns this design uses. */
  kinds: ComponentKind[];
  patterns: string[];
  read: Reading[];
}

export interface Resource {
  title: string;
  url: string;
  by: string;
  free: boolean;
  /** What it is good for, one line. */
  note: string;
  kind: 'course' | 'book' | 'paper' | 'blog' | 'science' | 'tool';
}
