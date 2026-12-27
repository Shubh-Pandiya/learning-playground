export type Phase = 'network' | 'runtime' | 'api' | 'data' | 'distributed' | 'messaging' | 'reliability' | 'performance' | 'security' | 'cloud' | 'delivery' | 'leadership';
export type Dim = 'requirements' | 'capacity' | 'architecture' | 'correctness' | 'security' | 'operations' | 'delivery' | 'communication';
export interface Point { q: string; a: string; why: string }
export interface Figure { steps: { label: string; words: string }[] }
export interface Lesson {
  id: string; phase: Phase; title: string; analogy: string; use: string;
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
  id: string; title: string; mode: 'worked' | 'faded' | 'solo'; prompt: string;
  hints: string[]; figure: Figure; ref: Record<Dim, Point[]>;
}
