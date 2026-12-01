import type { ComponentKind } from '../../types';

/* ───────────────────────── 0-to-Hero component curriculum ─────────────────────────
 * One `Curriculum` per real component, in `internals/curriculum/data/<kind>.ts` (default export).
 * It completes the existing `Deep` guide (internals/deep/data/<kind>.ts) into the 8-part blueprint:
 *   1 ELI5 & intuition   2 architecture & internals   3 types/algorithms/strategies
 *   4 failure modes       5 trade-off matrix & CAP     6 real-world tools & companies
 *   7 playground (runnable lab + checked math + practice)   8 interview (rapid-fire + scenarios)
 * Deep already supplies: problem, architecture, lifecycle waterfall, deep dives, scaling, failures,
 * war stories, numbers, capacity, product comparison, whenNot, SDE-3 Q&A, takeaways. Do not repeat them here.
 * Text fields support **bold** and `code` inline markup only.
 */

/** Monospace ASCII diagram. ≤ 64 columns wide, ≤ 28 lines, ASCII only (no box-drawing unicode). */
export interface Ascii {
  title: string;
  art: string;
  /** Text alternative for screen readers: what the picture shows, in one or two sentences. */
  alt: string;
}

export interface Strategy {
  name: string;
  /** One plain-English sentence, no jargon. */
  plain: string;
  /** 2–5 short steps: how it works. */
  how: string[];
  diagram: Ascii;
  pros: string[];
  cons: string[];
  /** Exact, concrete use cases. */
  useCases: string[];
  /** When this is the wrong pick (one sentence). */
  avoidWhen: string;
}

export interface StrategyGroup {
  /** e.g. "Read & write strategies", "Eviction policies", "L4 vs L7". */
  name: string;
  intro: string;
  strategies: Strategy[];
}

export interface PracticeItem {
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface Scenario {
  prompt: string;
  level: 'SDE-2' | 'SDE-3';
  /** The structured senior answer. Each list has 2–5 items. */
  clarify: string[];
  estimate: string[];
  design: string[];
  failures: string[];
  tradeoffs: string[];
  diagram?: Ascii;
  /** What makes this answer senior. */
  signal: string;
}

export interface Source {
  title: string;
  url: string;
}

export interface Curriculum {
  kind: ComponentKind;
  /** Anti-pattern kinds whose full treatment lives in this curriculum (e.g. cache covers local-cache). */
  covers?: ComponentKind[];

  /** 1. ELI5 & core intuition. (Deep.problem supplies "why" and "without it".) */
  eli5: {
    /** Short title of the everyday analogy, e.g. "The chef's prep counter". */
    analogy: string;
    /** 2–4 short paragraphs of plain English. No jargon before it is defined. */
    story: string[];
    /** 3–6 rows mapping the analogy onto the technical parts. */
    mapping: { everyday: string; technical: string }[];
    /** 3–8 terms defined in one plain sentence each. */
    terms: { term: string; means: string }[];
  };

  /** 2. Under the hood. (Deep.architecture, lifecycle and deepDives are shown alongside.) */
  internals: {
    /** The full request/response lifecycle as ASCII. */
    lifecycle: Ascii;
    /** 3–6 resource-level details. */
    layers: { layer: 'Memory' | 'Disk' | 'Network' | 'Protocol' | 'CPU' | 'Control plane' | 'Data structure'; detail: string }[];
  };

  /** 3. Exhaustive types, algorithms and strategies. */
  strategyGroups: StrategyGroup[];

  /** 4. Failure modes and edge cases beyond Deep.failures (no duplicates of those names). */
  failures: {
    name: string;
    /** What goes wrong, in plain English. */
    plain: string;
    symptom: string;
    detect: string;
    prevent: string;
    fix: string;
    diagram?: Ascii;
  }[];

  /** 5. Trade-off matrix across strategies (Deep.comparison compares products). */
  matrix: {
    caption?: string;
    rows: { strategy: string; latency: string; consistency: string; complexity: string; cost: string; bestFor: string }[];
  };
  /** CAP/PACELC only where it genuinely applies. */
  cap: { applies: true; points: string[] } | { applies: false; why: string };

  /** 6. Real-world tools and how named companies use this component (cited, public sources only). */
  tools: { name: string; type: 'Open source' | 'Managed cloud' | 'Commercial' | 'Library' | 'Protocol'; pickWhen: string; avoidWhen: string }[];
  companies: { company: string; what: string; source: Source }[];

  /** 7a. Runnable local lab: one Python 3 standard-library file, deterministic output (checked by the validator). */
  lab: {
    title: string;
    goal: string;
    prereqs: string[];
    file: { name: string; code: string };
    run: string;
    /** Substrings that must appear in stdout. */
    expect: string[];
    /** A trimmed copy of the real output for the learner to compare with. */
    sample: string;
    observe: string[];
    tryNext: string[];
    /** Optional real-tool config (Docker/Nginx/Redis…). Shown as "not executed by our checks". */
    realTool?: { title: string; prereqs: string[]; files: { name: string; lang: string; code: string }[]; run: string[]; expected: string[] };
  };
  /**
   * 7b. Back-of-the-envelope maths. Each step's `expr` is a JS arithmetic expression; it may use earlier
   * step results as s1, s2, …. The validator evaluates it and checks `value` within 1%.
   */
  math: {
    question: string;
    assumptions: string[];
    steps: { say: string; expr: string; value: number; unit: string }[];
    answer: string;
    sanity: string;
  };
  /** 7c. 3–6 "pick the right strategy" questions. */
  practice: PracticeItem[];

  /** 8. Interview mastery. (Deep.interview has the longer SDE-3 Q&A.) */
  rapidFire: { q: string; a: string }[];
  scenarios: Scenario[];

  /** Primary sources for factual claims in this curriculum. */
  sources: Source[];
}
