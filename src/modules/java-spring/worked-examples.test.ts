import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { WORKED_EXAMPLES } from './worked-examples.ts';

test('every published topic has a line-linked example, faded exercise and follow-up', () => {
  const files = ['data.ts', 'interview-topics.ts', 'security-topics.ts'];
  const ids = files.flatMap((file) => [...readFileSync(new URL(file, import.meta.url), 'utf8')
    .matchAll(/id: '([^']+)', domain:/g)].map((match) => match[1]));
  assert.deepEqual(Object.keys(WORKED_EXAMPLES).sort(), ids.sort());
  for (const [id, example] of Object.entries(WORKED_EXAMPLES)) {
    const lines = example.code.split('\n');
    assert.ok(example.steps.length >= 4, id);
    assert.ok(example.hook && example.analogy && example.terms && example.method && example.assumptions, id);
    for (const step of example.steps) {
      assert.ok(Number.isInteger(step.line) && step.line > 0 && step.line <= lines.length, `${id}: line ${step.line}`);
      assert.ok(step.active >= 0 && step.active < step.nodes.length, id);
      assert.ok(step.nodes.every(Boolean) && step.explain && step.edge, id);
    }
    for (const question of [example.prediction, example.faded]) {
      assert.ok(question.answer >= 0 && question.answer < question.options.length, id);
      assert.equal(new Set(question.options).size, question.options.length, id);
      assert.ok(question.why && question.prompt, id);
    }
    assert.ok(example.faded.code.includes('___'), `${id}: faded example has missing step`);
    assert.ok(example.followup.prompt && example.followup.answer, id);
  }
});

const java = spawnSync('java', ['-version'], { encoding: 'utf8', timeout: 10_000 });
test('executable Java examples produce their taught outputs', { skip: java.status !== 0 ? 'Java is not installed' : false }, () => {
  const cases: [string, string][] = [
    ['collection-framework', '[A, B]'],
    ['collections', '2\n3'],
    ['concurrent-collections', '2'],
    ['ordering', '1'],
    ['streams', '[20, 40]'],
    ['interfaces', 'email'],
    ['patterns', '90'],
    ['language', 'Grace'],
  ];
  const folder = mkdtempSync(join(tmpdir(), 'lp-java-examples-'));
  try {
    for (const [id, output] of cases) {
      const source = `import java.util.*;\nimport java.util.concurrent.*;\nclass Example {\npublic static void main(String[] args) throws Exception {\n${WORKED_EXAMPLES[id].code}\n}\n}`;
      const file = join(folder, 'Example.java');
      writeFileSync(file, source);
      const run = spawnSync('java', [file], { encoding: 'utf8', timeout: 20_000 });
      assert.equal(run.status, 0, `${id}: ${run.stderr}`);
      assert.equal(run.stdout.trim(), output, id);
    }
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
