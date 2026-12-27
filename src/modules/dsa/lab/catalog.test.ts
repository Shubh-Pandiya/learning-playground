import assert from 'node:assert/strict';
import test from 'node:test';
import { graphAlgorithms, graphStructures } from './graph-lessons.ts';
import { sequenceAlgorithms, sequenceStructures } from './sequence-lessons.ts';
import { strategyLessons, strategyStructures } from './strategy-lessons.ts';

const lessons = [...sequenceStructures, ...graphStructures, ...strategyStructures, ...sequenceAlgorithms, ...graphAlgorithms, ...strategyLessons];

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
