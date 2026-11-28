import type { Deep, DeepSection, DeepTable } from '../internals/types';

/**
 * SDE-3 layer for one pattern (`senior/data/<patternId>.ts`, default export), shown in the pattern's "Senior" mode.
 * Component mechanics live in the component guides (Inside); this layer is about *design judgment* for the pattern.
 */
export interface PatternSenior {
  /** Pattern id this layer belongs to. */
  id: string;
  /** How a senior opens: 4–6 clarifying questions, and 3–5 requirements that actually decide the design. */
  framing: { clarify: string[]; drivers: string[] };
  /** The pattern's variants compared side by side (3–6 rows, first column = variant). */
  variants: DeepTable;
  /** 3–6 collapsible deep dives on the decisions that matter (consistency, ordering, failure semantics, cost…). */
  decisions: DeepSection[];
  /** How the design evolves with scale: 3–5 stages, each with the signal that forces the next step. */
  evolution: { scale: string; design: string; trigger: string }[];
  /** 4–6 failure modes with detection and mitigation. */
  failures: Deep['failures'];
  /** 5–10 numbers worth remembering for this pattern. */
  numbers: Deep['numbers'];
  /** Worked napkin estimate. */
  capacity: Deep['capacity'];
  /** 3–6 answers that get an SDE-2 down-levelled, and what an SDE-3 says instead. */
  pitfalls: { trap: string; better: string }[];
  /** 5–7 interview questions with model answer, follow-up probes and the senior signal. */
  interview: Deep['interview'];
  /** 5–7 one-line takeaways. */
  takeaways: string[];
}
