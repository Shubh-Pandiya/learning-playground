import type { Question } from '../data';

/** One box drawn inside a zone, e.g. a stack variable, a heap object or a bean. */
export interface Box {
  /** Unique within a scene. Other boxes point at it with `to`. */
  id: string;
  text: string;
  /** new = just appeared; active = focus of this step; gone = removed/garbage; muted = background. */
  tone?: 'new' | 'active' | 'gone' | 'muted';
  /** Draws an arrow from this box to the box with this id (a reference, a call, a hand-off). */
  to?: string;
}

/** A labelled region of the picture: Stack, Heap, Container, Thread 1, Filter chain… */
export interface Zone {
  label: string;
  boxes: Box[];
}

/** One step of the step-through visual. `line` highlights that 1-based line of the lesson code. */
export interface Scene {
  line?: number;
  title: string;
  caption: string;
  zones: Zone[];
}

export interface BasicLesson {
  id: string;
  track: 'Java' | 'Spring';
  /** Groups lessons on the Basics page, e.g. "1. Java runtime". */
  unit: string;
  title: string;
  /** One short sentence shown on the lesson card. */
  summary: string;
  /** 1. The problem this exists to solve. */
  why: string;
  /** 2. Plain-English explanation: short paragraphs, short sentences. */
  explain: string[];
  /** Jargon defined the first time it appears: [term, simple meaning]. */
  terms: [string, string][];
  /** 3. Everyday analogy. */
  analogy: string;
  /** 4. Step-through visual; each scene may highlight a code line. */
  scenes: Scene[];
  /** 5. Small code. Runnable Java is a complete file whose public class is Main (include imports); excerpts are Spring app snippets. */
  code: string;
  codeKind: 'runnable' | 'excerpt';
  /** Exact stdout for runnable code (verified by the test when Java is installed). */
  output?: string;
  /** 6. Common mistakes: [mistake, what to do instead]. */
  mistakes: [string, string][];
  /** 7. Check yourself: only shown after teaching. */
  quiz: Question[];
  /** Related SDE-2/3 depth topic ids. */
  deep?: string[];
}
