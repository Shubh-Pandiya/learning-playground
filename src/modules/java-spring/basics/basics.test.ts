import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { JAVA_CORE } from './java-core.ts';
import { JAVA_COLLECTIONS } from './java-collections.ts';
import { JAVA_CONCURRENCY } from './java-concurrency.ts';
import { SPRING_CORE } from './spring-core.ts';
import { SPRING_WEB_DATA } from './spring-web-data.ts';
import { WHATS_NEW } from './whats-new.ts';
import { INTERVIEW_BANK } from './interviews.ts';
import type { BasicLesson } from './types.ts';

const GROUPS: Record<string, BasicLesson[]> = { JAVA_CORE, JAVA_COLLECTIONS, JAVA_CONCURRENCY, SPRING_CORE, SPRING_WEB_DATA, WHATS_NEW };
const ALL: BasicLesson[] = Object.values(GROUPS).flat();
// BASICS_ONLY=JAVA_CORE checks one content file while others are being written.
const ONLY = process.env.BASICS_ONLY;
const LESSONS: BasicLesson[] = ONLY ? GROUPS[ONLY] : ALL;
const DEEP_IDS = ['data.ts', 'interview-topics.ts', 'security-topics.ts'].flatMap((file) =>
  [...readFileSync(new URL(`../${file}`, import.meta.url), 'utf8').matchAll(/id: '([^']+)', domain:/g)].map((m) => m[1]));

const sentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter(Boolean);
const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

test('every Basics lesson teaches all seven parts before its quiz', () => {
  assert.ok(ONLY || LESSONS.length >= 60, `only ${LESSONS.length} lessons`);
  const ids = new Set<string>(ONLY ? ALL.filter((l) => !LESSONS.includes(l)).map((l) => l.id) : []);
  for (const l of LESSONS) {
    const at = `lesson ${l.id}`;
    assert.ok(/^[a-z0-9-]+$/.test(l.id), at);
    assert.ok(!ids.has(l.id), `${at}: duplicate id`);
    ids.add(l.id);
    assert.ok(l.unit && l.title && l.summary, `${at}: title/unit/summary`);
    assert.ok(l.why.length > 60, `${at}: why`);
    assert.ok(l.explain.length >= 3, `${at}: needs >= 3 explanation paragraphs`);
    // Plain English: keep every sentence short.
    for (const text of [l.why, ...l.explain]) for (const s of sentences(text)) assert.ok(words(s) <= 32, `${at}: long sentence (${words(s)} words): ${s}`);
    assert.ok(l.terms.length >= 2 && l.terms.every(([t, m]) => t && m), `${at}: >= 2 defined terms`);
    assert.ok(l.analogy.length > 40, `${at}: analogy`);
    const lines = l.code.split('\n').length;
    assert.ok(lines >= 3 && lines <= 45, `${at}: code length ${lines}`);
    assert.ok(l.scenes.length >= 3, `${at}: >= 3 visual steps`);
    assert.ok(l.scenes.filter((s) => s.line).length >= 2, `${at}: visuals must sync to code lines`);
    for (const [i, s] of l.scenes.entries()) {
      assert.ok(s.title && s.caption, `${at} scene ${i}`);
      if (s.line !== undefined) assert.ok(Number.isInteger(s.line) && s.line >= 1 && s.line <= lines, `${at} scene ${i}: line ${s.line}`);
      assert.ok(s.zones.length >= 1 && s.zones.length <= 4, `${at} scene ${i}: 1-4 zones`);
      const boxIds = s.zones.flatMap((z) => z.boxes.map((b) => b.id));
      assert.equal(new Set(boxIds).size, boxIds.length, `${at} scene ${i}: duplicate box id`);
      for (const z of s.zones) {
        assert.ok(z.label && z.boxes.length >= 1 && z.boxes.length <= 6, `${at} scene ${i}: zone ${z.label}`);
        for (const b of z.boxes) {
          assert.ok(b.text && b.text.length <= 48, `${at} scene ${i}: box text too long: ${b.text}`);
          if (b.to) assert.ok(boxIds.includes(b.to) && b.to !== b.id, `${at} scene ${i}: arrow ${b.id} -> ${b.to}`);
        }
      }
    }
    if (l.codeKind === 'runnable') {
      assert.ok(l.output !== undefined && /public class Main\b/.test(l.code), `${at}: runnable needs public class Main and output`);
    } else assert.equal(l.output, undefined, `${at}: excerpt has no output`);
    assert.ok(l.mistakes.length >= 2 && l.mistakes.every(([m, f]) => m && f), `${at}: >= 2 mistakes`);
    assert.ok(l.quiz.length >= 3, `${at}: >= 3 quiz questions`);
    for (const q of l.quiz) {
      assert.ok(q.prompt && q.why && q.options.length >= 3, `${at}: quiz`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `${at}: quiz answer`);
      assert.equal(new Set(q.options).size, q.options.length, `${at}: duplicate options`);
    }
    for (const d of l.deep ?? []) assert.ok(DEEP_IDS.includes(d), `${at}: unknown depth topic ${d}`);
  }
  if (!ONLY) for (const id of DEEP_IDS) assert.ok(LESSONS.some((l) => l.deep?.includes(id)), `depth topic ${id} has no Basics prerequisite`);
});

test('interview bank covers each experience band and links to real lessons', { skip: ONLY ? 'single content file' : false }, () => {
  const lessonIds = new Set(LESSONS.map((l) => l.id));
  for (const band of ['0-2', '2-5', '5+'] as const) {
    const items = INTERVIEW_BANK.filter((q) => q.band === band);
    assert.ok(items.length >= 15, `band ${band}: ${items.length}`);
    for (const q of items) {
      assert.ok(q.q && q.a && q.lesson, q.q);
      assert.ok(lessonIds.has(q.lesson), `${q.q}: unknown lesson ${q.lesson}`);
      if (q.deep) assert.ok(DEEP_IDS.includes(q.deep), `${q.q}: unknown depth ${q.deep}`);
    }
  }
});

const java = spawnSync('java', ['-version'], { encoding: 'utf8', timeout: 10_000 });
test('runnable Basics examples print exactly what the lesson says', { skip: java.status !== 0 ? 'Java is not installed' : false }, () => {
  const root = mkdtempSync(join(tmpdir(), 'lp-java-basics-'));
  try {
    for (const l of LESSONS.filter((x) => x.codeKind === 'runnable')) {
      const dir = join(root, l.id);
      mkdirSync(dir);
      writeFileSync(join(dir, 'Main.java'), l.code);
      const run = spawnSync('java', ['Main.java'], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
      assert.equal(run.status, 0, `${l.id}: ${run.stderr}`);
      assert.equal(run.stdout.trim(), l.output!.trim(), `${l.id}: output differs`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
