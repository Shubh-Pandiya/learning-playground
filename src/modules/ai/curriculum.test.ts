import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS, SOURCES } from './curriculum.ts';
import { INTERVIEWS } from './interviews.ts';

test('every lesson has a complete teach-first contract and code-synced visual steps', () => {
  assert.ok(LESSONS.length >= 40);
  const ids = new Set<string>();
  for (const lesson of LESSONS) {
    const at = lesson.id;
    assert.match(at, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(at), `${at}: duplicate id`); ids.add(at);
    assert.ok(lesson.title && lesson.unit && lesson.level, `${at}: metadata`);
    assert.ok(lesson.why.length >= 60, `${at}: explain the need`);
    assert.ok(lesson.explain.length >= 3 && lesson.explain.every((p) => p.length >= 60), `${at}: explain before asking`);
    assert.ok(lesson.analogy.length >= 50, `${at}: everyday analogy`);
    assert.ok(lesson.terms.length >= 2 && lesson.terms.every(([t, meaning]) => t && meaning.length > 10), `${at}: define new terms`);
    assert.ok(lesson.code.split('\n').length >= 3, `${at}: code`);
    assert.ok(lesson.steps.length >= 3, `${at}: visual sequence`);
    assert.equal(new Set(lesson.steps.map((s) => s.line)).size, lesson.steps.length, `${at}: each step highlights a new code line`);
    for (const step of lesson.steps) {
      assert.ok(step.title && step.detail.length >= 30 && step.values.length >= 2, `${at}: meaningful step and picture`);
      assert.ok(step.values.every((v) => v && v.length < 100), `${at}: concise visual boxes`);
      assert.ok(Number.isInteger(step.line) && step.line >= 1 && step.line <= lesson.code.split('\n').length, `${at}: valid code line`);
    }
    assert.ok(lesson.mistakes.length >= 2 && lesson.mistakes.every(([wrong, fix]) => wrong && fix), `${at}: correct misconceptions`);
    assert.ok(lesson.quiz.length >= 1, `${at}: quiz after teaching`);
    for (const q of lesson.quiz) {
      assert.ok(q.prompt && q.why && q.options.length >= 3, `${at}: useful quiz`);
      assert.equal(new Set(q.options).size, q.options.length, `${at}: unique options`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${at}: correct answer index`);
    }
  }
});

test('interview bank has useful answers at every level and resolves lesson links', () => {
  assert.equal(new Set(INTERVIEWS.map((q) => q.question)).size, INTERVIEWS.length);
  for (const level of ['SDE-1', 'SDE-2', 'SDE-3']) {
    assert.ok(INTERVIEWS.filter((q) => q.level === level).length >= 20, level);
  }
  for (const q of INTERVIEWS) {
    assert.ok(LESSONS.some((l) => l.id === q.lesson), `${q.question}: missing lesson`);
    assert.ok(q.answer.length > 80, `${q.question}: needs a model answer`);
  }
  assert.ok(SOURCES.length >= 8);
  for (const [title, url] of SOURCES) assert.ok(title && new URL(url).protocol === 'https:');
});

test('teaching renders before quiz and quiz is gated by every visited visual frame', () => {
  const ui = readFileSync(new URL('./index.tsx', import.meta.url), 'utf8');
  const lesson = ui.slice(ui.indexOf('function LessonBody'), ui.indexOf('function LessonRoute'));
  const headings = ['1. Why does this exist?', '2. Explained simply', '3. An everyday analogy', '4. Open the mechanism', '5. Explain it back', '6. Common mistakes', '7. Retrieve it from memory'];
  let position = -1;
  for (const heading of headings) {
    const next = lesson.indexOf(heading);
    assert.ok(next > position, `${heading} must precede quiz`);
    position = next;
  }
  assert.match(lesson, /seen\.size === lesson\.steps\.length/);
  assert.match(lesson, /!unlocked \?/);
});
