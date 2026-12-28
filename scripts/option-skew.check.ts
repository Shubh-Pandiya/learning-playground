/* Multiple-choice "length tell" check (audit FA-07). A learner should not be able to pick the right answer by
   choosing the longest option. For each data set this prints the item count, the share of items where the
   correct option is the strictly longest one, and the mean ratio correct length / mean distractor length.
   Fails when any data set has more than 50% correct-is-longest or a mean ratio above 1.5.
   Run: npm run test:option-skew */
import { register } from 'node:module';
import { readdirSync } from 'node:fs';

/* Source files import siblings without the `.ts` extension (Vite resolves them). Teach Node to do the same. */
const hooks = `
const exts = ['.ts', '/index.ts'];
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (err) {
    if (!(spec.startsWith('.') || spec.startsWith('/')) || /\\.[cm]?[jt]sx?$/.test(spec)) throw err;
    for (const e of exts) { try { return await next(spec + e, ctx); } catch {} }
    throw err;
  }
}`;
register('data:text/javascript,' + encodeURIComponent(hooks), import.meta.url);

const MAX_LONGEST_SHARE = 0.5;
const MAX_MEAN_RATIO = 1.5;

interface Mcq { id: string; options: string[]; answer: number }
const src = new URL('../src/modules/', import.meta.url);
const load = async (rel: string) => (await import(new URL(rel, src).href)) as Record<string, unknown>;
const ls = (rel: string, re: RegExp) => readdirSync(new URL(rel, src)).filter((f) => re.test(f)).sort();

/* Walks any data structure and collects { options: string[], answer: number } and { options: [{ text, correct }] } items. */
function collect(root: unknown, label: string): Mcq[] {
  const out: Mcq[] = [];
  const seen = new Set<unknown>();
  const walk = (v: unknown, path: string) => {
    if (!v || typeof v !== 'object' || seen.has(v)) return;
    seen.add(v);
    if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}[${i}]`)); return; }
    const o = v as Record<string, unknown>;
    const opts = o.options;
    if (Array.isArray(opts) && opts.length > 1) {
      const id = String(o.id ?? o.title ?? o.question ?? o.q ?? path).slice(0, 60);
      if (opts.every((x) => typeof x === 'string') && typeof o.answer === 'number') out.push({ id, options: opts as string[], answer: o.answer });
      else if (opts.every((x) => x && typeof x === 'object' && typeof (x as { text?: unknown }).text === 'string')) {
        const answer = opts.findIndex((x) => (x as { correct?: boolean }).correct);
        if (answer >= 0) out.push({ id, options: opts.map((x) => (x as { text: string }).text), answer });
      }
    }
    for (const [k, x] of Object.entries(o)) walk(x, `${path}.${k}`);
  };
  walk(root, label);
  return out;
}

const pick = <T>(mods: Record<string, unknown>[], key: string): T[] => mods.flatMap((m) => (m[key] as T[] | undefined) ?? []);

const DATA_SETS: { name: string; items: () => Promise<Mcq[]> }[] = [
  {
    name: 'system-design incidents',
    items: async () => collect((await load('system-design/judgment/data/incidents.ts')).INCIDENTS, 'incidents'),
  },
  {
    name: 'LLD extras (quiz + code review)',
    items: async () => {
      const mods = await Promise.all(ls('system-design/lld/data/extras/', /\.ts$/).map((f) => load(`system-design/lld/data/extras/${f}`)));
      return mods.flatMap((m) => {
        const x = m.default as { id: string; quiz?: unknown; codeReview?: unknown };
        return collect([x.quiz ?? [], x.codeReview ?? []], x.id);
      });
    },
  },
  ...['batch', 'lakehouse', 'streaming', 'serving', 'interview', 'trust'].map((f) => ({
    name: `DE patterns: ${f}`,
    items: async () => collect(await load(`de-system-design/data/patterns/${f}.ts`), f),
  })),
  {
    name: 'data modelling (topic quizzes)',
    items: async () => {
      const files = [...ls('data-modeling/data/canvas/', /\.ts$/).map((f) => `data-modeling/data/canvas/${f}`), ...ls('data-modeling/labs/', /^[a-z]+$/).map((d) => `data-modeling/labs/${d}/topic.ts`)];
      const mods = await Promise.all(files.map(load));
      return mods.flatMap((m) => Object.values(m).flatMap((t) => (t && typeof t === 'object' && 'quiz' in t ? collect((t as { quiz: unknown }).quiz, 'quiz') : [])));
    },
  },
  {
    name: 'SQL judgments',
    items: async () => {
      const { CONCEPTS } = await load('sql/content/index.ts');
      return collect(pick<{ judgment?: unknown }>(CONCEPTS as Record<string, unknown>[], 'judgment'), 'judgment');
    },
  },
];

const len = (s: string) => s.trim().length;
let failed = false;
console.log('data set                          items  longest  ratio');
for (const ds of DATA_SETS) {
  const items = await ds.items();
  if (!items.length) { console.log(`${ds.name.padEnd(32)}  no items found`); failed = true; continue; }
  let longest = 0;
  let ratioSum = 0;
  for (const it of items) {
    const c = len(it.options[it.answer]);
    const others = it.options.filter((_, i) => i !== it.answer).map(len);
    if (others.every((o) => c > o)) longest++;
    ratioSum += c / (others.reduce((a, b) => a + b, 0) / others.length || 1);
  }
  const share = longest / items.length;
  const ratio = ratioSum / items.length;
  const bad = share > MAX_LONGEST_SHARE || ratio > MAX_MEAN_RATIO;
  if (bad) failed = true;
  console.log(`${ds.name.padEnd(32)}  ${String(items.length).padStart(5)}  ${(share * 100).toFixed(0).padStart(6)}%  ${ratio.toFixed(2).padStart(5)}${bad ? '  FAIL' : ''}`);
  if (process.argv.includes('--list'))
    for (const it of items) {
      const c = len(it.options[it.answer]);
      const m = it.options.filter((_, i) => i !== it.answer).reduce((a, b) => a + len(b), 0) / (it.options.length - 1);
      console.log(`    ${(c / m).toFixed(2)}  ${it.id}`);
    }
}
if (failed) {
  console.error(`\noption-skew: FAIL (limits: correct-is-longest <= ${MAX_LONGEST_SHARE * 100}%, mean ratio <= ${MAX_MEAN_RATIO})`);
  process.exit(1);
}
console.log('\noption-skew: ok');
