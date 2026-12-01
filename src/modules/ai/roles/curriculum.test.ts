import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS } from '../curriculum.ts';
import { ROLE_COURSES, ROLE_LABS } from './catalog.ts';
import { ROLE_INTERVIEWS } from './interviews.ts';
import type { RoleId } from './types.ts';

test('both role courses have complete teach-first lessons with independent progress IDs', () => {
  const ids = new Set(LESSONS.map((lesson) => lesson.id));
  for (const role of ['backend', 'data'] satisfies RoleId[]) {
    const course = ROLE_COURSES[role];
    assert.ok(course.lessons.length >= 15, `${role}: course depth`);
    for (const level of ['SDE-1', 'SDE-2', 'SDE-3']) {
      assert.ok(course.lessons.filter((lesson) => lesson.level === level).length >= 5, `${role}: ${level} lessons`);
    }
    for (const lesson of course.lessons) {
      const at = lesson.id;
      assert.match(at, new RegExp(`^${role}-[a-z0-9-]+$`));
      assert.ok(!ids.has(at), `${at}: duplicate progress ID`);
      ids.add(at);
      assert.ok(lesson.title && lesson.unit && lesson.level, `${at}: metadata`);
      assert.ok(lesson.why.length >= 60, `${at}: why it exists`);
      assert.ok(lesson.explain.length >= 3 && lesson.explain.every((paragraph) => paragraph.length >= 60), `${at}: plain explanation`);
      assert.ok(lesson.terms.length >= 2 && lesson.terms.every(([term, meaning]) => term && meaning.length > 10), `${at}: definitions`);
      assert.ok(lesson.analogy.length >= 50, `${at}: analogy`);
      assert.ok(lesson.code.split('\n').length >= 3 && lesson.steps.length >= 3, `${at}: code and visual`);
      assert.equal(new Set(lesson.steps.map((step) => step.line)).size, lesson.steps.length, `${at}: distinct highlighted lines`);
      for (const step of lesson.steps) {
        assert.ok(step.title && step.detail.length >= 30 && step.values.length >= 2, `${at}: meaningful visual frame`);
        assert.ok(step.values.every((value) => value && value.length < 100), `${at}: concise visual boxes`);
        assert.ok(step.line >= 1 && step.line <= lesson.code.split('\n').length, `${at}: valid code line`);
      }
      assert.ok(lesson.mistakes.length >= 2 && lesson.mistakes.every(([wrong, fix]) => wrong && fix), `${at}: common mistakes`);
      assert.ok(lesson.quiz.length > 0, `${at}: retrieval quiz`);
      for (const question of lesson.quiz) {
        assert.ok(question.prompt && question.why && question.options.length >= 3, `${at}: useful quiz`);
        assert.equal(new Set(question.options).size, question.options.length, `${at}: unique options`);
        assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length, `${at}: answer index`);
      }
      assert.ok(ROLE_LABS[role].some((lab) => lab.id === lesson.roleLab), `${at}: role lab link`);
    }
  }
});

test('interview questions cover each role and level and link to their teaching', () => {
  for (const role of ['backend', 'data'] satisfies RoleId[]) {
    const questions = ROLE_INTERVIEWS[role];
    assert.equal(new Set(questions.map((question) => question.question)).size, questions.length);
    for (const level of ['SDE-1', 'SDE-2', 'SDE-3']) {
      assert.ok(questions.filter((question) => question.level === level).length >= 10, `${role}: ${level} interview coverage`);
    }
    for (const question of questions) {
      assert.ok(ROLE_COURSES[role].lessons.some((lesson) => lesson.id === question.lesson && lesson.level === question.level), `${question.question}: missing matching lesson`);
      assert.ok(question.answer.length > 80, `${question.question}: useful answer`);
    }
  }
});

test('role labs are distinct, labeled and reachable from their lessons', () => {
  const ids = new Set<string>();
  for (const role of ['backend', 'data'] satisfies RoleId[]) {
    assert.ok(ROLE_LABS[role].length >= 3);
    for (const lab of ROLE_LABS[role]) {
      assert.ok(!ids.has(lab.id), `${lab.id}: duplicate lab ID`);
      ids.add(lab.id);
      assert.ok(lab.title && lab.subtitle && lab.mode && lab.concept.length > 100 && lab.mission.length > 60);
      assert.ok(ROLE_COURSES[role].lessons.some((lesson) => lesson.roleLab === lab.id), `${lab.id}: no lesson links to this lab`);
    }
  }
  const ui = readFileSync(new URL('./index.tsx', import.meta.url), 'utf8');
  assert.match(ui, /<LessonBody[^>]*basePath=\{base\}[^>]*relatedLabPath=/);
  assert.match(ui, /state\.learned\[question\.lesson\] \?/);
});
