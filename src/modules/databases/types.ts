export type Track = 'SDE' | 'DE' | 'Both';
export type Phase = 'internals' | 'relational' | 'tuning' | 'nosql' | 'scaling' | 'analytics' | 'operations';
export type Dim = 'requirements' | 'capacity' | 'model' | 'access' | 'scaling' | 'correctness' | 'operations' | 'tradeoffs';
export interface Point { q: string; a: string; why: string }
export interface Figure { steps: { label: string; words: string }[] }
export interface Lesson {
  id: string; phase: Phase; title: string; track: Track;
  analogy: string; use: string;
  /** 3–6 terms from this lesson, each defined in one plain sentence. */
  terms: { term: string; means: string }[];
  points: Point[]; figure: Figure;
  /** Exactly 5 interview rapid-fire probes, distinct from `points` (whose answers are shown while studying). */
  rapid: { q: string; a: string }[];
  strategies: string[]; failure: string; tradeoff: string; tools: string;
  lab: { to: string; task: string; expect: string };
  math: { question: string; expression: string; value: number; unit: string; caveat: string };
  scenarios: { q: string; a: string }[];
  source: { title: string; url: string };
}
export interface Capstone {
  id: string; title: string; track: Track; use: string; prompt: string;
  hints: string[]; figure: Figure; ref: Record<Dim, Point[]>;
}
