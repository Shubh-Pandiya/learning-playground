export type RateAlgorithm = 'token' | 'leaky' | 'fixed' | 'log' | 'counter';
export interface RateConfig { capacity: number; rate: number; window: number }
export interface RateEvent { at: number; allowed: boolean; release?: number }
export interface RateState {
  now: number;
  level: number;
  epoch: number;
  count: number;
  previous: number;
  log: number[];
  queue: number[];
  events: RateEvent[];
  allowed: number;
  rejected: number;
  forwarded: number;
}

function validate(c: RateConfig) {
  if (![c.capacity, c.rate, c.window].every(Number.isFinite) || !Number.isInteger(c.capacity) || c.capacity < 1 || c.rate <= 0 || c.window <= 0)
    throw new RangeError('Capacity must be a positive integer; rate and window must be positive finite numbers.');
}

export function newRateState(c: RateConfig): RateState {
  validate(c);
  return { now: 0, level: c.capacity, epoch: 0, count: 0, previous: 0, log: [], queue: [], events: [], allowed: 0, rejected: 0, forwarded: 0 };
}

/** Pure virtual clock. Log windows are (now - window, now]; queue service starts after one interval. */
export function advanceRate(s: RateState, algo: RateAlgorithm, c: RateConfig, now: number): RateState {
  validate(c);
  if (!Number.isFinite(now) || now < s.now) throw new RangeError('Virtual time cannot move backwards.');
  const epoch = Math.floor(now / c.window);
  const queue = s.queue.filter((at) => at > now);
  return {
    ...s, now, epoch, queue,
    level: algo === 'token' ? Math.min(c.capacity, s.level + (now - s.now) * c.rate) : s.level,
    count: epoch === s.epoch ? s.count : 0,
    previous: epoch === s.epoch ? s.previous : epoch === s.epoch + 1 ? s.count : 0,
    log: s.log.filter((at) => at > now - c.window),
    forwarded: s.forwarded + (algo === 'leaky' ? s.queue.length - queue.length : 0),
  };
}

export function windowEstimate(s: RateState, c: RateConfig) {
  return s.previous * (1 - (s.now - s.epoch * c.window) / c.window) + s.count;
}

export function requestRate(state: RateState, algo: RateAlgorithm, c: RateConfig, at = state.now): RateState {
  const s = advanceRate(state, algo, c, at);
  const allowed = algo === 'token' ? s.level >= 1
    : algo === 'leaky' ? s.queue.length < c.capacity
    : algo === 'fixed' ? s.count < c.capacity
    : algo === 'log' ? s.log.length < c.capacity
    : windowEstimate(s, c) + 1 <= c.capacity;
  const release = algo === 'leaky' && allowed ? Math.max(at, s.queue.at(-1) ?? at) + 1 / c.rate : undefined;
  return {
    ...s,
    level: s.level - (algo === 'token' && allowed ? 1 : 0),
    count: s.count + (allowed && (algo === 'fixed' || algo === 'counter') ? 1 : 0),
    log: algo === 'log' && allowed ? [...s.log, at] : s.log,
    queue: release !== undefined ? [...s.queue, release] : s.queue,
    events: [...s.events.slice(-199), { at, allowed, release }],
    allowed: s.allowed + Number(allowed),
    rejected: s.rejected + Number(!allowed),
    forwarded: s.forwarded + Number(allowed && algo !== 'leaky'),
  };
}

export function burstRate(s: RateState, algo: RateAlgorithm, c: RateConfig, n = c.capacity) {
  for (let i = 0; i < n; i++) s = requestRate(s, algo, c);
  return s;
}

export function boundaryRate(algo: RateAlgorithm, c: RateConfig) {
  let s = advanceRate(newRateState(c), algo, c, c.window - 0.01);
  s = burstRate(s, algo, c);
  s = advanceRate(s, algo, c, c.window + 0.01);
  return burstRate(s, algo, c);
}
