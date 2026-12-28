export type Level = 'SDE-1' | 'SDE-2' | 'SDE-3';
export type LabId = 'gradient' | 'eval' | 'neural' | 'embeddings' | 'attention' | 'tokenizer' | 'sampling' | 'rag' | 'kv-cache' | 'cost' | 'injection';

export interface Lesson {
  id: string;
  unit: string;
  level: Level;
  title: string;
  why: string;
  explain: string[];
  terms: [string, string][];
  analogy: string;
  steps: { title: string; detail: string; values: string[]; line: number }[];
  code: string;
  mistakes: [string, string][];
  quiz: { prompt: string; options: string[]; answer: number; why: string }[];
  lab?: LabId;
  /** Asked before the explanation; the reference answer unlocks after a written attempt. */
  predict?: { prompt: string; answer: string };
  /** A solved sizing or cost calculation shown with the explanation. */
  worked?: { title: string; lines: string[]; result: string };
  /** Primary sources for the lesson's facts: [title, https URL]. */
  sources?: [string, string][];
}

export interface Interview {
  level: Level;
  lesson: string;
  question: string;
  answer: string;
}

export interface CaseStudy {
  id: string;
  title: string;
  brief: string;
  requirements: string[];
  flow: string[];
  decisions: [string, string][];
  failure: string;
  experiment: string;
  lessons: string[];
}
