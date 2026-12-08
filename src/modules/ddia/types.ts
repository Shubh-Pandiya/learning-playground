export type LabKind = 'latency' | 'storage' | 'schema' | 'replication' | 'quorum' | 'partition' | 'transaction' | 'fencing' | 'ordering' | 'commit' | 'batch' | 'stream';
export interface Concept {
  term: string;
  explanation: string;
  example: string;
}
export interface Question { q: string; a: string }
export interface Lesson {
  id: string;
  chapter: number;
  title: string;
  intuition: string;
  concepts: Concept[];
  diagram: { label: string; detail: string }[];
  strategies: string[];
  failure: { story: string; signal: string; fix: string };
  tradeoff: { gain: string; cost: string; avoid: string };
  tools: string;
  lab: { kind: LabKind; task: string; observe: string; link?: string };
  math: { prompt: string; expression: string; answer: number; unit: string; caveat: string };
  questions: [Question, Question, Question, Question, Question];
  scenarios: [{ q: string; a: string; followUp: string }, { q: string; a: string; followUp: string }];
  example?: { language: string; code: string; explanation: string };
  references: { title: string; url: string }[];
}
export interface Chapter {
  id: number;
  part: 1 | 2 | 3;
  title: string;
  goal: string;
}
