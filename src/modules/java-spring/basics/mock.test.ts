import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readdirSync, readFileSync } from 'node:fs';
import { INTERVIEW_BANK } from './interviews.ts';
import { addResult, coverage, keyPoints, pickMock } from './mock.ts';

// Lesson tracks straight from the lesson sources (index.ts uses extensionless imports Node can't load).
const dir = new URL('.', import.meta.url);
const TRACKS = new Map<string, 'Java' | 'Spring'>();
for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts')))
  for (const m of readFileSync(new URL(f, dir), 'utf8').matchAll(/id: '([^']+)',\s*track: '(Java|Spring)'/g)) TRACKS.set(m[1], m[2] as 'Java' | 'Spring');
const trackOf = (lesson: string) => TRACKS.get(lesson);

test('every interview question links a known lesson', () => {
  for (const q of INTERVIEW_BANK) assert.ok(TRACKS.has(q.lesson), q.lesson);
});

test('every model answer splits into at least one key point', () => {
  for (const q of INTERVIEW_BANK) assert.ok(keyPoints(q.a).length >= 1, q.q);
  assert.deepEqual(keyPoints('One part. Two parts! "Three" here.'), ['One part.', 'Two parts!', '"Three" here.']);
});

test('a mock round mixes lessons and is reproducible from its seed', () => {
  for (const band of ['0-2', '2-5', '5+'] as const) {
    const a = pickMock(INTERVIEW_BANK, band, 42, trackOf), b = pickMock(INTERVIEW_BANK, band, 42, trackOf);
    assert.deepEqual(a.map((x) => x.id), b.map((x) => x.id));
    assert.equal(a.length, 5, band);
    assert.equal(new Set(a.map((x) => x.item.lesson)).size, a.length, 'one question per lesson');
    assert.ok(a.every((x) => x.item.band === band));
  }
  const seeds = new Set([1, 2, 3, 4, 5].map((s) => pickMock(INTERVIEW_BANK, '0-2', s, trackOf).map((x) => x.id).join()));
  assert.ok(seeds.size > 1, 'different seeds give different rounds');
});

test('a round alternates Java and Spring when both exist', () => {
  const round = pickMock(INTERVIEW_BANK, '2-5', 7, trackOf).map((x) => trackOf(x.item.lesson));
  assert.ok(round.includes('Java') && round.includes('Spring'));
});

test('coverage and history', () => {
  assert.equal(coverage([{ id: 'a', covered: 1, total: 2 }, { id: 'b', covered: 3, total: 3 }]), 80);
  assert.equal(coverage([]), 0);
  const r = { at: 'x', band: '0-2' as const, seconds: 1, items: [] };
  assert.equal(addResult(Array.from({ length: 20 }, () => r), { ...r, at: 'new' }).length, 20);
  assert.equal(addResult(undefined, r)[0], r);
});
