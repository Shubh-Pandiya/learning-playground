import type { ArrayViz, GridViz, MapViz, PatternId, Prediction, StackViz, Tone, Viz } from '../engine/types';

export interface LabStep {
  note: string;
  diagrams: Viz[];
  prediction?: Prediction;
}

export type Growth = 'constant' | 'log' | 'linear' | 'nlogn' | 'quadratic' | 'inverseAckermann';

export interface LabMethod {
  name: string;
  time: string;
  space: string;
  growth: Growth;
  operation?: string;
  input?: string;
}

export interface LabCase {
  label: string;
  input: string;
  operation?: string;
  note: string;
}

export interface LabStudy {
  theory: string[];
  methods: LabMethod[];
  cases: LabCase[];
  scenario: string;
  choose: string;
  storage: string;
  check: Prediction;
}

export type LabPractice = Record<string, Pick<LabStudy, 'methods' | 'cases'>>;

export interface LabLesson {
  id: string;
  title: string;
  analogy: string;
  detail: string;
  cost: string;
  pattern: PatternId;
  problemId?: string;
  example: string;
  inputLabel: string;
  operations?: readonly string[];
  study?: LabStudy;
  run: (input: string, operation: string) => LabStep[];
}

export class LabInputError extends Error {}

export function integers(text: string, min = 1, max = 8, low = -99, high = 99): number[] {
  const parts = text.trim().split(/\s*,\s*/);
  const values = parts.map(Number);
  if (parts.length < min || parts.length > max || parts.some((p, i) =>
    !/^-?\d+$/.test(p) || !Number.isInteger(values[i]) || values[i] < low || values[i] > high)) {
    throw new LabInputError(`Enter ${min === max ? min : `${min} to ${max}`} comma-separated integers from ${low} to ${high}.`);
  }
  return values;
}

export function partsAt(input: string, separator = ';'): [string, string] {
  const parts = input.split(separator).map((part) => part.trim());
  if (parts.length !== 2 || !parts.every(Boolean)) throw new LabInputError(`Separate the two inputs with "${separator}".`);
  return [parts[0], parts[1]];
}

export function array(
  name: string, values: readonly (string | number)[], pointers: Record<string, number> = {},
  tones: Record<number, Tone> = {}, window: [number, number] | null = null,
): ArrayViz {
  return { kind: 'array', name, values: values.map(String), pointers: { ...pointers }, tones: { ...tones }, window, showIndex: true };
}

export function queue(name: string, items: readonly (string | number)[], mode: 'stack' | 'queue' = 'queue', active = -1): StackViz {
  return { kind: 'stack', name, items: items.map(String), mode, tones: active < 0 ? {} : { [active]: 'active' } };
}

export function grid(name: string, cells: readonly (readonly (string | number)[])[], cell?: [number, number]): GridViz {
  return {
    kind: 'grid', name, cells: cells.map((row) => row.map(String)),
    tones: cell ? { [cell.join(',')]: 'active' } : {}, pointers: {},
  };
}

export function mapping(name: string, entries: Iterable<readonly [string | number, string | number]>, key?: string | number): MapViz {
  const tones: Record<string, Tone> = {};
  if (key !== undefined) tones[key] = 'active';
  return { kind: 'map', name, entries: Array.from(entries, ([k, v]) => [String(k), String(v)]), tones };
}

export function step(note: string, ...diagrams: Viz[]): LabStep {
  return { note, diagrams };
}
