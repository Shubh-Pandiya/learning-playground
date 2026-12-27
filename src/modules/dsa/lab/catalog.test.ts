import assert from 'node:assert/strict';
import test from 'node:test';
import { groups, lessons, methodInput } from './catalog.ts';

test('every lesson can be deep-linked and its example produces an illustrated trace', () => {
  assert.equal(new Set(lessons.map((lesson) => lesson.id)).size, lessons.length);
  for (const lesson of lessons) {
    const frames = lesson.run(lesson.example, lesson.operations?.[0] ?? '');
    assert.ok(frames.length > 1, `${lesson.id} should have a step after the opening frame`);
    for (const frame of frames) {
      assert.ok(frame.note.trim() && frame.diagrams.length, `${lesson.id} should narrate and illustrate each step`);
      if (frame.prediction) {
        assert.ok(frame.prediction.options[frame.prediction.answer], `${lesson.id} should have a valid prediction answer`);
      }
    }
  }
});

test('all structure chapters have theory, recall, and interactive edge cases', () => {
  const [linear, nonlinear, algorithms] = groups;
  for (const id of ['arrays', 'dynamic-array', 'strings', 'linked-list', 'doubly-linked-list', 'circular-linked-list', 'stack', 'queue-deque', 'circular-queue', 'matrix']) {
    assert.ok(linear.lessons.some((lesson) => lesson.id === id), id);
  }
  for (const id of ['hash-map', 'hash-set', 'binary-tree', 'bst', 'avl', 'heap', 'trie', 'segment-tree', 'fenwick-tree', 'graph', 'union-find', 'lru']) {
    assert.ok(nonlinear.lessons.some((lesson) => lesson.id === id), id);
  }
  assert.ok(algorithms.lessons.some((lesson) => lesson.id === 'binary-search'));
  for (const lesson of [...linear.lessons, ...nonlinear.lessons]) {
    const { study } = lesson;
    assert.ok(study && study.theory.length && study.scenario && study.choose && study.storage, lesson.id);
    assert.ok(study.check.options[study.check.answer], lesson.id);
    assert.ok(study.methods.length >= 2 && study.cases.length >= 2, lesson.id);
    assert.ok(study.methods.some((method) => method.operation !== undefined), `${lesson.id} should have a runnable method`);
    for (const method of study.methods) {
      assert.ok(method.time && method.space, `${lesson.id}: ${method.name} has cost data`);
      if (method.operation === undefined) continue;
      const { input, operation } = methodInput(lesson, method);
      if (lesson.operations) assert.ok(lesson.operations.includes(operation), `${lesson.id}: ${method.name} links to a real operation`);
      assert.doesNotThrow(() => {
        assert.ok(lesson.run(input, operation).length > 1);
      }, `${lesson.id}: ${method.name} loads an animated example`);
    }
    for (const example of study.cases) {
      const operation = example.operation ?? lesson.operations?.[0] ?? '';
      assert.doesNotThrow(() => {
        assert.ok(lesson.run(example.input, operation).length > 1);
      }, `${lesson.id}: ${example.label} loads an animated example`);
    }
  }
});
