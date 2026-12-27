import { balancedPractice, balancedStructures } from './balanced-lessons.ts';
import { graphAlgorithms, graphPractice, graphStructures } from './graph-lessons.ts';
import { linearPractice, linearStructures } from './linear-lessons.ts';
import type { LabLesson, LabMethod } from './model.ts';
import { sequenceAlgorithms, sequencePractice, sequenceStructures } from './sequence-lessons.ts';
import { strategyLessons, strategyPractice, strategyStructures } from './strategy-lessons.ts';
import { guides, linearOrder, nonLinearOrder } from './structure-guide.ts';

const structures = [...sequenceStructures, ...linearStructures, ...graphStructures, ...balancedStructures, ...strategyStructures];
const practices = { ...sequencePractice, ...linearPractice, ...graphPractice, ...balancedPractice, ...strategyPractice };
const structureById = new Map(structures.map((lesson) => [lesson.id, lesson]));

function catalogGroup(ids: string[]): LabLesson[] {
  return ids.flatMap((id) => {
    const lesson = structureById.get(id);
    if (!lesson) return [];
    return [{ ...lesson, study: { ...guides[id], ...practices[id] } }];
  });
}

export const groups = [
  { id: 'linear', title: 'Linear structures', lessons: catalogGroup(linearOrder) },
  { id: 'non-linear', title: 'Non-linear structures', lessons: catalogGroup(nonLinearOrder) },
  { id: 'algorithms', title: 'Algorithms', lessons: [...sequenceAlgorithms, ...graphAlgorithms, ...strategyLessons] },
];

export const lessons = groups.flatMap((group) => group.lessons);

export function methodInput(lesson: LabLesson, method: LabMethod) {
  const first = lesson.operations?.[0] ?? '';
  const operation = method.operation ?? first;
  const preset = lesson.study?.cases.find((item) => item.operation === operation);
  return { operation, input: method.input ?? (operation !== first ? preset?.input : undefined) ?? lesson.example };
}
