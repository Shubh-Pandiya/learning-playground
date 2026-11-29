/**
 * Low-level design (LLD) track: content schema.
 * Text fields support only **bold** and `code` inline markup. Audience: SDE-2 preparing for SDE-2/SDE-3 LLD rounds (Java-centric).
 * The learner never writes code: they assemble class diagrams, pick relationships, sort, predict and explain.
 */

/** Design qualities shown as live meters while a class diagram is assembled. */
export type Quality = 'cohesion' | 'extensibility' | 'decoupling' | 'concurrency' | 'testability';
export const QUALITIES: { q: Quality; label: string; hint: string }[] = [
  { q: 'cohesion', label: 'Cohesion (SRP)', hint: 'Each class has one reason to change' },
  { q: 'extensibility', label: 'Extensibility (OCP)', hint: 'New variants are added, not edited in' },
  { q: 'decoupling', label: 'Decoupling (DIP)', hint: 'Depends on abstractions, not concretions' },
  { q: 'concurrency', label: 'Thread safety', hint: 'Shared state is protected; no races' },
  { q: 'testability', label: 'Testability', hint: 'Collaborators can be swapped or mocked' },
];

export type Stereo = 'class' | 'interface' | 'abstract' | 'enum';

/**
 * UML relationship. Direction convention (`from` → `to`):
 * - inheritance (extends) / realization (implements): from = child/implementor, to = parent/interface (hollow triangle at `to`).
 * - composition / aggregation: from = whole, to = part (diamond drawn at `from`). Composition = the whole owns the part's lifecycle.
 * - association: from holds a long-lived reference to `to` (arrow at `to`).
 * - dependency: from uses `to` transiently (parameter, local, return type) (dashed arrow at `to`).
 */
export type RelKind = 'inheritance' | 'realization' | 'composition' | 'aggregation' | 'association' | 'dependency';
export const REL_KINDS: { k: RelKind; label: string; java: string; hint: string }[] = [
  { k: 'inheritance', label: 'Inheritance', java: 'extends', hint: 'is-a (class → superclass)' },
  { k: 'realization', label: 'Realization', java: 'implements', hint: 'implements an interface' },
  { k: 'composition', label: 'Composition', java: 'owns: created inside, dies with it', hint: 'whole owns part' },
  { k: 'aggregation', label: 'Aggregation', java: 'has: injected or shared', hint: 'part outlives whole' },
  { k: 'association', label: 'Association', java: 'field reference', hint: 'knows-a, long-lived' },
  { k: 'dependency', label: 'Dependency', java: 'parameter or local', hint: 'uses-a, transient' },
];

export interface LldClass {
  /** Unique within the problem, kebab-case (e.g. 'spot', 'pricing-strategy'). */
  id: string;
  /** Java-style name, e.g. `ParkingSpot`, `PricingStrategy`. */
  name: string;
  stereo: Stereo;
  /** 0–5 short members, UML style: `- spots: List<Spot>`. Enum: the values. */
  fields?: string[];
  /** 0–5 short members, UML style: `+ park(v: Vehicle): Ticket`. */
  methods?: string[];
  /** Shown when added: which problem this class solves, 1–2 sentences. */
  why: string;
  /** The cost or the alternative you gave up, 1 sentence. */
  tradeoff?: string;
  /** Principles / patterns applied, short tags, e.g. ['SRP', 'Strategy']. */
  tags?: string[];
  /** Qualities this class contributes to. */
  gives?: Quality[];
}

/** A tempting but wrong class. Shown red when dropped, with why and what to do instead. */
export interface LldDistractor extends LldClass {
  wrong: string;
  instead?: string;
  /** Qualities this hurts (at least one). */
  hurts: Quality[];
}

export interface LldRel {
  from: string;
  to: string;
  kind: RelKind;
  /** Other kinds that are also defensible (e.g. an injected strategy: association or aggregation). Graded as correct with a note. */
  accept?: RelKind[];
  /** Multiplicity / role label, e.g. '1..*'. */
  label?: string;
  /** Why this relationship, and why this kind, 1–2 sentences. */
  why: string;
}

/** A tempting wrong relationship with its explanation (e.g. ParkingSpot extends Vehicle). */
export interface LldWrongRel {
  from: string;
  to: string;
  /** Omit to match any kind in this direction. Reference rels are matched first, so a wrongRel never overrides a correct one. */
  kind?: RelKind;
  why: string;
}

export interface LldRequirement {
  id: string;
  text: string;
  /** Class ids that must be present. */
  needs: string[];
  /** Reference relationship keys `from>to` that must be present with the right kind. */
  rels?: string[];
}

/** One step of a use-case call flow, animated over the class diagram. */
export interface FlowStep {
  from: string;
  to: string;
  /** Method call, e.g. `findSpot(type)`. */
  call: string;
  note?: string;
}

export interface McqQ {
  id: string;
  q: string;
  options: string[];
  answer: number;
  why: string;
}

export interface GuidedStepL {
  title: string;
  body: string[];
  /** Class ids revealed at this step. */
  add?: string[];
  /** Relationship keys `from>to` revealed at this step. */
  rels?: string[];
  /** Predict-before-reveal question, answered before the step's body shows. */
  predict?: { q: string; options: string[]; answer: number; why: string };
  keyIdea?: string;
}

export interface LldProblem {
  id: string;
  num: number;
  title: string;
  tagline: string;
  level: 'Core' | 'Intermediate' | 'Advanced';
  minutes: number;
  /** What this problem tests, 1–2 lines. */
  tests: string;
  /** Functional requirements as an interviewer states them (4–7). */
  brief: string[];
  /** Scope questions a senior asks first (3–5). */
  clarify: string[];
  /** Reference classes (8–14) with diagram positions in px (columns ~240 apart, rows ~170 apart). */
  classes: (LldClass & { x: number; y: number })[];
  /** 3–5 tempting wrong classes. */
  distractors: LldDistractor[];
  rels: LldRel[];
  wrongRels: LldWrongRel[];
  /** 4–7 checkable requirements. */
  requirements: LldRequirement[];
  /** 5–8 narrated steps that build the reference; every class and rel appears in exactly one step. */
  guided: GuidedStepL[];
  /** 1–3 use cases animated over the diagram. */
  flows: { name: string; steps: FlowStep[] }[];
  /** Interviewer change requests ("now add EV charging"): which design element absorbs it (3–5). */
  extensions: McqQ[];
  /** Concurrency hotspots: where the race is and how the design handles it (2–4). */
  concurrency: { where: string; race: string; fix: string }[];
  /** Key tradeoff decisions (2–4). */
  tradeoffs: { decision: string; options: string; pick: string }[];
  /** SDE-3 interview Q&A (4–6). */
  interview: { q: string; a: string; followUps: string[]; seniorSignal: string }[];
  /** 4–6 one-liners. */
  takeaways: string[];
}

/* ---------- concept pages ---------- */

/** Small read-only class diagram used by SOLID / UML / pattern pages. Positions in px (columns ~200 apart, rows ~140 apart). */
export interface MiniDiagram {
  classes: (Pick<LldClass, 'id' | 'name' | 'stereo' | 'fields' | 'methods'> & { x: number; y: number; tone?: 'ok' | 'bad' | 'accent' })[];
  rels: Omit<LldRel, 'why'>[];
  caption?: string;
}

/** Drag items into buckets (e.g. responsibilities → classes, scenarios → patterns). */
export interface SortExercise {
  id: string;
  prompt: string;
  buckets: { id: string; label: string; sub?: string }[];
  items: { id: string; text: string; bucket: string; why: string }[];
}

export interface SolidPrinciple {
  id: string;
  letter: string;
  name: string;
  /** One-line definition in plain words. */
  oneLiner: string;
  /** Precise statement (Martin / Liskov / Meyer). */
  formal: string;
  /** Code smells that signal a violation (3–5). */
  smells: string[];
  before: MiniDiagram;
  after: MiniDiagram;
  /** What changed between before and after, and its impact (2–3 sentences). */
  impact: string;
  /** Where Java / Spring itself applies it (2–3). */
  inJava: string[];
  /** Over-application risk: when following it blindly hurts (1–2 sentences). */
  overdo: string;
  exercise: SortExercise;
  /** 2–3 scenario questions. */
  quiz: McqQ[];
}

export interface DesignPattern {
  id: string;
  name: string;
  family: 'Creational' | 'Structural' | 'Behavioral';
  intent: string;
  /** The concrete problem, 2 sentences, ideally from a backend context. */
  problem: string;
  structure: MiniDiagram;
  /** Participants: role → what it does (3–5). */
  participants: { role: string; does: string }[];
  /** Real occurrences in the JDK / Spring / well-known libraries (2–4). */
  inTheWild: string[];
  useWhen: string[];
  avoidWhen: string[];
  /** Patterns it is confused with and the distinguishing question (1–2). */
  confusedWith: { pattern: string; difference: string }[];
  /** Interview prompts this pattern answers (2–3), e.g. "notify users when the price drops". */
  cues: string[];
  /** 2 scenario questions. */
  quiz: McqQ[];
}

export interface UmlTopic {
  kind: RelKind;
  meaning: string;
  lifecycle: string;
  javaShape: string;
  example: MiniDiagram;
  mistakes: string;
}

export interface ConcurrencyTopic {
  id: string;
  title: string;
  hook: string;
  body: string[];
  bullets?: string[];
  /** Small Java illustration to read (≤ 14 lines); the learner reads, never writes. */
  code?: string;
  insight: string;
}

export interface StateMachine {
  id: string;
  title: string;
  context: string;
  states: { id: string; label: string; terminal?: boolean }[];
  initial: string;
  events: string[];
  transitions: { from: string; event: string; to: string; note?: string }[];
  /** Why an unhandled event is rejected in a state; otherwise a generic message is shown. */
  rejects?: { state: string; event: string; why: string }[];
  insight: string;
}

/* ---------- code-first layer: read real Java, watch it run, practise ---------- */

/** A note pinned to a 1-based line of a code block. */
export interface CodeNote {
  line: number;
  text: string;
}

/** One message in an animated sequence diagram. */
export interface SeqStep {
  /** Participant ids from `SeqDiagram.actors`. from === to is a self-call. */
  from: string;
  to: string;
  /** Java-style call or return value, e.g. `notifyAll(event)` or `Ticket`. */
  call: string;
  /** True for a return message (dashed, right to left). */
  ret?: boolean;
  /** Plain-English narration: one short sentence, no jargon. */
  say: string;
  /** Code line (1-based) highlighted while this step plays. Patterns: a line of `after.code`. Problems: a line of the code block of `codeOf`. */
  line?: number;
  /** Problems only: class id whose code block `line` refers to. */
  codeOf?: string;
}

export interface SeqDiagram {
  title: string;
  /** Lifelines, left to right (2–6). Label like `:OrderService` or `client`. */
  actors: { id: string; label: string }[];
  /** 4–10 steps. */
  steps: SeqStep[];
}

/** An MCQ that may show a code snippet (≤ 16 lines) above the question. */
export interface CodeMcq extends McqQ {
  code?: string;
}

export interface InterviewQA {
  q: string;
  a: string;
  followUps: string[];
  seniorSignal: string;
}

/** Plain-language + code + practice layer for one design pattern. File: data/pattern-labs/<patternId>.ts */
export interface PatternLab {
  /** = DesignPattern id. */
  id: string;
  /** The problem in plain English: 2–3 short sentences, no jargon. */
  plain: string;
  /** Everyday analogy that makes the structure easy to picture. */
  analogy: { title: string; text: string };
  /** 2–4 words the learner must know, each defined in one plain sentence. */
  terms: { term: string; means: string }[];
  /** Realistic Java that has the problem (10–28 lines). `smells` point at the bad lines (2–4). */
  before: { title: string; code: string; smells: CodeNote[] };
  /** The same feature refactored with the pattern (15–45 lines). `added` = new/changed lines to highlight; `notes` explain key lines (2–5). */
  after: { title: string; code: string; added: number[]; notes: CodeNote[] };
  /** What changed and why it matters, 2–4 short sentences. */
  changes: string[];
  /** Runtime interaction of `after.code`; step lines point into `after.code`. */
  seq: SeqDiagram;
  /** Complete the class diagram: ids of `DesignPattern.structure` classes to hide (2–3); `decoys` are wrong names offered too (2–3). */
  complete: { prompt: string; hide: string[]; decoys: string[]; why: string };
  /** Spot the misuse / bug (2, usually with code). Ids `dpl-<id>-m1`, `-m2`. */
  misuse: CodeMcq[];
  /** Pick between look-alike patterns (2). Ids `dpl-<id>-l1`, `-l2`. */
  lookalike: McqQ[];
  /** Implementation mistakes seen in interviews (2–4). */
  mistakes: string[];
  /** SDE-2/SDE-3 interview Q&A (3–4). */
  interview: InterviewQA[];
}

/** Code + interview-framework + practice layer for one LLD problem. File: data/extras/<problemId>.ts */
export interface ProblemExtra {
  /** = LldProblem id. */
  id: string;
  /** The final design in plain English: 3–4 short sentences. */
  plain: string;
  /** 2–5 words used in this problem, each defined in one plain sentence. */
  terms: { term: string; means: string }[];
  /** The standard LLD interview framework: requirements → entities → relationships → patterns → concurrency → API. */
  framework: {
    functional: string[];
    nonFunctional: string[];
    outOfScope: string[];
    /** Noun extraction from the brief (8–14): what each noun becomes. classId required when becomes is class or enum. */
    nouns: { noun: string; becomes: 'class' | 'enum' | 'field' | 'skip'; classId?: string; why: string }[];
    /** Patterns used (2–4); classIds must be problem class ids. */
    patterns: { pattern: string; classIds: string[]; why: string }[];
    /** Public API of the entry class (3–6). */
    api: { sig: string; does: string }[];
  };
  /** Java for 5–8 core classes (≤ 32 lines each). classId must be a problem class. notes 1–4. */
  code: { classId: string; code: string; notes: CodeNote[] }[];
  /** 1–2 sequence diagrams; actor ids are problem class ids or `client`. */
  seq: SeqDiagram[];
  /** Responsibility → class sorting drill; bucket ids are problem class ids (3–5 buckets, 6–10 items). */
  responsibilities: SortExercise;
  /** Code review MCQs (2–3), ids `<problem initials>-cr-<slug>`. */
  codeReview: CodeMcq[];
}
