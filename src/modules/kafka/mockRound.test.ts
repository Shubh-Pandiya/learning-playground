import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { addResult, coverage, keyPoints, pickRound, type RoundQuestion } from './mockRound.ts';

// Strong answers straight from the lesson sources (the data files use extensionless imports Node can't load).
const dir = new URL('./data/', import.meta.url);
const answers = readdirSync(dir).filter((f) => f.startsWith('lessons')).flatMap((f) =>
  [...readFileSync(new URL(f, dir), 'utf8').matchAll(/\{ q: '((?:[^'\\]|\\.)+)', a: '((?:[^'\\]|\\.)+)' \}/g)].map((m) => m[2]));

test('lesson interview answers split into several key points', () => {
  assert.ok(answers.length >= 20, `found ${answers.length} answers`);
  for (const a of answers) assert.ok(keyPoints(a).length >= 2, a);
  assert.deepEqual(keyPoints('Use acks=all. With acks=1, data can be lost! "Quotes" too.'), ['Use acks=all.', 'With acks=1, data can be lost!', '"Quotes" too.']);
  assert.deepEqual(keyPoints('linger.ms 20; zstd (or lz4; both fine); acks=all.'), ['linger.ms 20', 'zstd (or lz4; both fine)', 'acks=all.']);
  assert.deepEqual(keyPoints('Use a registry, mode BACKWARD (or FULL, rarely), add optional fields, and upgrade consumers first.'),
    ['Use a registry', 'mode BACKWARD (or FULL, rarely)', 'add optional fields', 'upgrade consumers first.']);
  assert.deepEqual(keyPoints('One idea, with a comma.'), ['One idea, with a comma.']);
});

test('a round takes one question per lesson and is reproducible', () => {
  const pool: RoundQuestion[] = Array.from({ length: 30 }, (_, i) => ({ id: `l${i % 10}:${i}`, lessonId: `l${i % 10}`, q: `q${i}`, a: 'A. B.' }));
  const a = pickRound(pool, 9), b = pickRound(pool, 9);
  assert.deepEqual(a, b);
  assert.equal(a.length, 5);
  assert.equal(new Set(a.map((q) => q.lessonId)).size, 5);
  assert.notDeepEqual(pickRound(pool, 1).map((q) => q.id), pickRound(pool, 2).map((q) => q.id));
  assert.equal(pickRound(pool.filter((q) => q.lessonId === 'l1'), 3).length, 1);
});

test('coverage and capped history', () => {
  assert.equal(coverage([{ id: 'a', covered: 2, total: 4 }, { id: 'b', covered: 4, total: 4 }]), 75);
  assert.equal(coverage([]), 0);
  const r = { at: 'x', seconds: 1, items: [] };
  assert.equal(addResult(Array.from({ length: 20 }, () => r), { ...r, at: 'new' })[0].at, 'new');
  assert.equal(addResult(Array.from({ length: 20 }, () => r), r).length, 20);
});
