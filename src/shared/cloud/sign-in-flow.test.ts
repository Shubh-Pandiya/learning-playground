import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSignInFlow } from './sign-in-flow.ts';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function setup(signIn = async () => {}, start = async () => {}) {
  const states: { phase: string; error: string | null }[] = [];
  const sdk = { start, signIn };
  let loads = 0;
  const flow = createSignInFlow(async () => { loads++; return sdk; }, (state) => states.push(state));
  return { flow, states, loads: () => loads };
}

test('prepares once, then invokes popup synchronously in the click without another download', async () => {
  let clicked = false;
  const { flow, loads, states } = setup(async () => { clicked = true; });
  await Promise.all([flow.prepare(), flow.prepare()]);
  assert.equal(loads(), 1);
  const attempt = flow.signIn();
  assert.equal(clicked, true, 'popup invocation must not wait for an import or initialization');
  await attempt;
  assert.equal(loads(), 1);
  assert.equal(states.at(-1)?.phase, 'loading', 'Firebase listener owns successful signed-in state');
});

test('a cold retry only prepares, preserving the next tap for the popup', async () => {
  let popups = 0;
  const { flow } = setup(async () => { popups++; });
  await flow.signIn();
  assert.equal(popups, 0);
  await flow.signIn();
  assert.equal(popups, 1);
});

test('double taps do not start concurrent popups', async () => {
  const pending = deferred<void>();
  let popups = 0;
  const { flow } = setup(() => { popups++; return pending.promise; });
  await flow.prepare();
  const attempt = flow.signIn();
  await flow.signIn();
  assert.equal(popups, 1);
  pending.resolve();
  await attempt;
});

test('blocked popups show actionable errors and allow retry without a redirect', async () => {
  let attempts = 0;
  const { flow, states } = setup(async () => {
    if (++attempts === 1) throw { code: 'auth/popup-blocked' };
  });
  await flow.prepare();
  await flow.signIn();
  assert.equal(states.at(-1)?.phase, 'error');
  assert.match(states.at(-1)?.error ?? '', /Allow pop-ups/);
  await flow.signIn();
  assert.equal(attempts, 2);
  assert.equal(states.at(-1)?.error, null);
});

test('closing or cancelling Google returns to signed-out without an error', async () => {
  for (const code of ['auth/popup-closed-by-user', 'auth/cancelled-popup-request']) {
    const { flow, states } = setup(async () => { throw { code }; });
    await flow.prepare();
    await flow.signIn();
    assert.deepEqual(states.at(-1), { phase: 'signed-out', error: null });
  }
});

test('a stuck sign-in times out, permits retry, and ignores a late rejection', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pending = deferred<void>();
  let attempts = 0;
  const { flow, states } = setup(() => ++attempts === 1 ? pending.promise : Promise.resolve());
  await flow.prepare();
  const attempt = flow.signIn();
  t.mock.timers.tick(120_000);
  await attempt;
  assert.equal(states.at(-1)?.phase, 'error');
  assert.match(states.at(-1)?.error ?? '', /did not finish/);
  await flow.signIn();
  assert.equal(attempts, 2);
  const count = states.length;
  pending.reject({ code: 'auth/cancelled-popup-request' });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(states.length, count);
});

test('a hung startup times out and can be prepared again', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const states: { phase: string; error: string | null }[] = [];
  let loads = 0;
  const flow = createSignInFlow(
    () => ++loads === 1 ? new Promise(() => {}) : Promise.resolve({ start: async () => {}, signIn: async () => {} }),
    (state) => states.push(state),
  );
  const preparation = flow.prepare();
  t.mock.timers.tick(20_000);
  await preparation;
  assert.equal(states.at(-1)?.phase, 'error');
  await flow.prepare();
  assert.equal(loads, 2);
  assert.equal(states.at(-1)?.phase, 'signed-out');
});

test('download, initialization and unauthorized-domain failures are surfaced', async () => {
  for (const failure of ['download', 'initialization', 'domain']) {
    const states: { phase: string; error: string | null }[] = [];
    const flow = createSignInFlow(
      async () => {
        if (failure === 'download') throw new Error('SDK download failed');
        return {
          start: async () => { if (failure === 'initialization') throw new Error('Initialization failed'); },
          signIn: async () => { throw { code: 'auth/unauthorized-domain' }; },
        };
      },
      (state) => states.push(state),
    );
    await flow.prepare();
    if (failure === 'domain') await flow.signIn();
    assert.equal(states.at(-1)?.phase, 'error');
    assert.match(states.at(-1)?.error ?? '', /download failed|Initialization failed|Authorized domains/);
  }
});
