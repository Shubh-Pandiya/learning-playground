import assert from 'node:assert/strict';
import { test } from 'node:test';
import { REQUEST_SCENARIOS, traceSecurityRequest, type SecurityRequest } from './security-model.ts';

test('all request scenarios stop at the intended boundary with the intended outcome', () => {
  const expected: Record<string, [number, boolean]> = {
    valid: [200, true], expired: [401, false], audience: [401, false], signature: [401, false],
    anonymous: [401, false], scope: [403, false], ownership: [403, true],
    shadowed: [200, true], unmatched: [200, true], csrf: [403, false],
    preflight: [200, false], 'cors-denied': [403, false], session: [200, true],
  };
  assert.equal(REQUEST_SCENARIOS.length, Object.keys(expected).length);
  for (const scenario of REQUEST_SCENARIOS) {
    const trace = traceSecurityRequest(scenario.request);
    assert.deepEqual([trace.status, trace.controllerReached], expected[scenario.id], scenario.id);
    assert.equal(trace.frames.at(-1)?.flow?.active, 8, `${scenario.id}: response unwinds`);
    assert.equal(trace.frames.at(-1)?.lanes[1].value, 'cleared from request thread', scenario.id);
    assert.ok(trace.frames.every((frame) => frame.flow && frame.flow.active >= 0 && frame.flow.active < frame.flow.nodes.length));
  }
});

test('invalid credentials are rejected before authority checks or controller execution', () => {
  for (const credential of ['expired', 'wrong-audience', 'bad-signature'] as const) {
    const trace = traceSecurityRequest({ credential, scope: true, owner: true, chain: 'api' });
    assert.equal(trace.status, 401);
    assert.ok(!trace.frames.some((frame) => frame.flow?.active === 6 || frame.flow?.active === 7));
    assert.ok(!trace.frames.some((frame) => frame.title === 'Publish authenticated request context'));
  }
});

test('scope denial precedes ownership denial; object denial prevents the service target but not MVC entry', () => {
  const request: SecurityRequest = { credential: 'valid-jwt', scope: false, owner: false, chain: 'api' };
  const scopeDenied = traceSecurityRequest(request);
  assert.equal(scopeDenied.controllerReached, false);
  assert.ok(!scopeDenied.frames.some((frame) => frame.flow?.active === 7));
  const ownerDenied = traceSecurityRequest({ ...request, scope: true });
  assert.equal(ownerDenied.status, 403);
  assert.equal(ownerDenied.controllerReached, true);
  assert.match(ownerDenied.frames.at(-1)!.explain, /service target was not/);
});

test('CSRF denial and CORS preflight terminate before authentication and MVC', () => {
  for (const variant of [
    { credential: 'session' as const, csrf: 'missing' as const },
    { credential: 'missing' as const, preflight: 'allowed' as const },
    { credential: 'missing' as const, preflight: 'denied' as const },
  ]) {
    const trace = traceSecurityRequest({ ...variant, scope: true, owner: true, chain: 'api' });
    assert.ok(trace.frames.some((frame) => frame.flow?.active === 3), 'context setup precedes exploit protection');
    assert.ok(trace.frames.some((frame) => frame.flow?.active === 4), 'exploit protection/preflight boundary runs');
    assert.ok(!trace.frames.some((frame) => [5, 6, 7].includes(frame.flow!.active)));
    assert.equal(trace.controllerReached, false);
  }
});

test('first-match shadowing/no coverage are explicitly insecure outcomes, not cumulative authorization', () => {
  for (const chain of ['shadowed', 'unmatched'] as const) {
    const trace = traceSecurityRequest({ credential: 'missing', scope: false, owner: false, chain });
    assert.equal(trace.status, 200);
    assert.ok(!trace.frames.some((frame) => [3, 4, 5, 6].includes(frame.flow!.active)));
    assert.equal(trace.frames.at(-1)?.flow?.result, 'neutral');
    assert.match(trace.frames.at(-1)!.explain, /insecure configuration/);
  }
});

test('saved session bypasses bearer decoding but still authorizes; subsequent anonymous requests retain no identity', () => {
  const session: SecurityRequest = { credential: 'session', csrf: 'valid', scope: true, owner: true, chain: 'api' };
  const before = structuredClone(session);
  const sessionTrace = traceSecurityRequest(session);
  assert.equal(sessionTrace.status, 200);
  assert.ok(sessionTrace.frames.some((frame) => frame.flow?.active === 6));
  assert.ok(!sessionTrace.frames.some((frame) => frame.flow?.active === 5));
  assert.deepEqual(session, before);
  const anonymous = traceSecurityRequest({ ...session, csrf: undefined, credential: 'missing' });
  assert.equal(anonymous.status, 401);
  assert.ok(!anonymous.frames.some((frame) => frame.lanes[1].value.includes('alice')));
});
