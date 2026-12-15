import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { createServer } from 'vite';

const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
});

const server = await createServer({
  configFile: false,
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('../src', import.meta.url)) } },
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false },
});
after(() => server.close());

const { buildTodayPlan } = await server.ssrLoadModule('/src/app/today.ts');
const { selectedModules, useStudySelection } = await server.ssrLoadModule('/src/app/studySelection.ts');
const { tracks } = await server.ssrLoadModule('/src/app/modules.tsx');
const { isSyncKey } = await server.ssrLoadModule('/src/shared/cloud/policy.ts');

const selected = () => selectedModules(useStudySelection.getState().courseIds);
const picked = () => selected().map(({ id }) => id);
const now = new Date('2026-12-15T12:00:00Z');

test('category and course toggles retain a partial selection and persist an intentional empty plan', async () => {
  const { toggleCourses, selectAll, clear } = useStudySelection.getState();
  assert.equal(picked().length, 11);
  const systems = tracks.find(({ id }) => id === 'systems').modules.map(({ id }) => id);

  clear();
  toggleCourses(['dsa']);
  toggleCourses(systems);
  toggleCourses(['backend']);
  assert.deepEqual(picked(), ['dsa', ...systems.filter((id) => id !== 'backend')]);
  toggleCourses(systems);
  assert.deepEqual(picked(), ['dsa', ...systems]);
  toggleCourses(systems);
  assert.deepEqual(picked(), ['dsa']);

  const key = 'lp:app:study-courses';
  clear();
  const savedEmpty = storage.get(key);
  assert.ok(savedEmpty);
  selectAll();
  storage.set(key, savedEmpty);
  await useStudySelection.persist.rehydrate();
  assert.deepEqual(picked(), []);
  assert.equal(isSyncKey(key), false);
  selectAll();
});

test('the plan only includes selected course reviews, next steps and fresh starts', () => {
  const summaries = {
    dsa: {
      completed: 1, total: 10, dueForReview: 2,
      reviews: [{ label: 'Recall Two Sum', path: '/dsa/review' }],
      nextSteps: [{ label: 'Build Valid Anagram', path: '/dsa/problem/valid-anagram' }],
    },
    backend: {
      completed: 2, total: 12, dueForReview: 4,
      reviews: [{ label: 'Recall HTTP', path: '/backend/review' }],
      nextSteps: [{ label: 'Learn TLS', path: '/backend/learn/tls' }],
    },
    databases: { completed: 1, total: 1, nextSteps: [], resume: { label: 'Roadmap', path: '/databases' } },
  };
  const plan = buildTodayPlan(selectedModules(['dsa', 'sql', 'ddia', 'databases']), summaries, now);
  assert.deepEqual(plan.map(({ module, kind }) => [module.id, kind]), [
    ['dsa', 'review'], ['dsa', 'review'], ['dsa', 'learn'], ['sql', 'learn'], ['ddia', 'learn'],
  ]);
  assert.equal(plan[2].label, 'Build Valid Anagram');
  assert.deepEqual(buildTodayPlan(selectedModules([]), summaries, now), []);
});
