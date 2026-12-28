import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessons } from './catalog.ts';
import { RECALL_TITLES } from './recallTitles.ts';

test('every Visual Lab self-test lesson has its title in the light lookup used by the home plan', () => {
  const expected = Object.fromEntries(lessons.filter((l) => l.study).map((l) => [l.id, l.title]));
  assert.deepEqual(RECALL_TITLES, expected);
});
