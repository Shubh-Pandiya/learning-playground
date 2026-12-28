import type { PlanItem } from '../../shared/progress/summary';
import { LESSONS } from './curriculum.ts';
import { ROLE_COURSES } from './roles/catalog.ts';

type Due = { due: number };
type QuizLesson = { id: string; title: string; quiz: readonly unknown[] };

/** Same id scheme as `quizId` in lesson.tsx. */
const qid = (lessonId: string, i: number) => `${lessonId}:${i}`;

/**
 * Every due AI quiz question, from the general course and both role courses (they share one
 * review store), most overdue first, plus one home-plan item per lesson.
 */
export function aiDueReviews(reviews: Record<string, Due | undefined>, now = Date.now()) {
  const sources: { lessons: readonly QuizLesson[]; path: string; prefix: string }[] = [
    { lessons: LESSONS, path: '/ai/review', prefix: '' },
    ...(Object.keys(ROLE_COURSES) as (keyof typeof ROLE_COURSES)[]).map((role) => ({
      lessons: ROLE_COURSES[role].lessons,
      path: `/ai/${role}/review`,
      prefix: `${ROLE_COURSES[role].short}: `,
    })),
  ];
  const due = sources
    .flatMap(({ lessons, path, prefix }) =>
      lessons.flatMap((l) => l.quiz.map((_, i) => ({ l, id: qid(l.id, i), path, prefix }))),
    )
    .filter(({ id }) => (reviews[id]?.due ?? Infinity) <= now)
    .sort((a, b) => reviews[a.id]!.due - reviews[b.id]!.due);
  const perLesson = [...new Map(due.map((d) => [d.path + d.l.id, d])).values()];
  const items: PlanItem[] = perLesson.map(({ l, path, prefix }) => ({ label: `Review: ${prefix}${l.title}`, path, kind: 'review', minutes: 2 }));
  return { count: due.length, items };
}
