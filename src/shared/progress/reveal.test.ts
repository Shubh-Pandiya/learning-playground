import assert from 'node:assert/strict';
import test from 'node:test';
import { canReveal, countWords, REVEAL_MIN_WORDS } from './reveal.ts';

test('a reveal stays locked until a 15-word draft or a scored pick', () => {
  assert.equal(REVEAL_MIN_WORDS, 15);
  assert.equal(canReveal({}), false);
  assert.equal(canReveal({ words: 14 }), false);
  assert.equal(canReveal({ words: 15 }), true);
  assert.equal(canReveal({ picked: false, words: 3 }), false);
  assert.equal(canReveal({ picked: true }), true);
});

test('an activity can ask for more words but never fewer than the shared minimum', () => {
  assert.equal(canReveal({ words: 15, min: 5 }), true);
  assert.equal(canReveal({ words: 14, min: 5 }), false);
  assert.equal(canReveal({ words: 39, min: 40 }), false);
  assert.equal(canReveal({ words: 40, min: 40 }), true);
});

test('words are counted on whitespace, ignoring padding', () => {
  assert.equal(countWords('   '), 0);
  assert.equal(countWords('  a  write-ahead\nlog  '), 3);
});
