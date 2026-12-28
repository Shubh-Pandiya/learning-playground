import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PATTERNS } from './patterns/index.ts';

// Learning standard L1: a predict step must not state its answer in the text shown before the learner picks.
const STOP = new Set(
  'the a an and or but of to in on at by for with from as is are was were be been it its this that these those then than so if no not nothing only just one two each every all any into onto out up down over under after before your you they them their there here what which who when where why how does do did can could would should will may might more most less much many some same other new old about also because while just very own per via vs still now'.split(' '),
);
const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, (m) => (w.length - m.length >= 4 ? '' : m));
const words = (t: string) =>
  t
    .toLowerCase()
    .replace(/[*`’']/g, '')
    .split(/[^a-z0-9_]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(stem);

/** Share of the correct option's distinctive words (not in the question or any wrong option) that the pre-answer text already contains. */
export function leakRatio(preAnswer: string, question: string, options: string[], answer: number): { ratio: number; distinctive: string[] } {
  const shared = new Set([...words(question), ...options.filter((_, i) => i !== answer).flatMap(words)]);
  const distinctive = [...new Set(words(options[answer]))].filter((w) => !shared.has(w));
  const pre = new Set(words(preAnswer));
  const hit = distinctive.filter((w) => pre.has(w));
  return { ratio: distinctive.length ? hit.length / distinctive.length : 0, distinctive };
}

test('DE predict steps do not give the answer away before the learner picks', () => {
  const leaks: string[] = [];
  let n = 0;
  for (const p of PATTERNS)
    p.guided.forEach((s, i) => {
      if (!s.predict) return;
      n++;
      const { ratio, distinctive } = leakRatio([s.title, ...s.body].join(' '), s.predict.question, s.predict.options, s.predict.answer);
      if (distinctive.length >= 2 && ratio >= 0.6) leaks.push(`${p.id} step ${i} (${Math.round(ratio * 100)}% of [${distinctive.join(', ')}])`);
    });
  assert.ok(n > 0, 'found no predict steps');
  assert.deepEqual(leaks, [], `pre-answer text repeats the correct option:\n${leaks.join('\n')}`);
});
