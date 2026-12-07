export type Track = 'SDE' | 'DE' | 'Both';
export type Phase = 'internals' | 'relational' | 'tuning' | 'nosql' | 'scaling' | 'analytics' | 'operations';
export type Dim = 'requirements' | 'capacity' | 'model' | 'access' | 'scaling' | 'correctness' | 'operations' | 'tradeoffs';
export interface Point { q: string; a: string; why: string }
export interface Figure { steps: { label: string; words: string }[] }
export interface Lesson {
  id: string; phase: Phase; title: string; track: Track;
  analogy: string; use: string; points: Point[]; figure: Figure;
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
