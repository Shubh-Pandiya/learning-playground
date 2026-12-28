export type Point = { x: number; y: number };

export function softmax(logits: number[], temperature = 1): number[] {
  if (!logits.length || temperature <= 0 || !Number.isFinite(temperature)) throw new Error('Use finite logits and a positive temperature.');
  if (!logits.every(Number.isFinite)) throw new Error('Logits must be finite.');
  const max = Math.max(...logits);
  const weights = logits.map((x) => Math.exp((x - max) / temperature));
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((x) => x / sum);
}

export function distribution(logits: number[], temperature: number, k: number, p: number): number[] {
  if (!Number.isInteger(k) || k < 1 || p <= 0 || p > 1) throw new Error('Use k >= 1 and 0 < p <= 1.');
  const probabilities = softmax(logits, temperature);
  const ranked = probabilities.map((value, i) => ({ value, i })).sort((a, b) => b.value - a.value).slice(0, k);
  const topKSum = ranked.reduce((s, item) => s + item.value, 0);
  let cumulative = 0;
  const keep = ranked.filter((item) => {
    const before = cumulative;
    cumulative += item.value / topKSum;
    return before < p;
  });
  const sum = keep.reduce((s, item) => s + item.value, 0);
  return probabilities.map((_, i) => (keep.find((item) => item.i === i)?.value ?? 0) / sum);
}

export function sample(probabilities: number[], random = Math.random()): number {
  let total = 0;
  for (let i = 0; i < probabilities.length; i++) {
    total += probabilities[i];
    if (random < total) return i;
  }
  return probabilities.length - 1;
}

export function fitStep(points: Point[], slope: number, bias: number, rate: number) {
  const errors = points.map((p) => slope * p.x + bias - p.y);
  return {
    slope: slope - rate * 2 * errors.reduce((s, e, i) => s + e * points[i].x, 0) / points.length,
    bias: bias - rate * 2 * errors.reduce((s, e) => s + e, 0) / points.length,
    loss: errors.reduce((s, e) => s + e * e, 0) / points.length,
  };
}

// A real 2 -> 4 tanh -> 1 sigmoid network, trained with binary cross-entropy.
export type Net = { w: number[][]; b: number[]; v: number[]; c: number };
export const initialNet = (): Net => ({
  w: Array.from({ length: 4 }, (_, j) => [Math.sin(1 + j * 2), Math.sin(2 + j * 2)]),
  b: Array.from({ length: 4 }, (_, j) => Math.cos(1 + j) * 0.5),
  v: Array.from({ length: 4 }, (_, j) => Math.sin(2 + j)), c: 0,
});
export const XOR = [{ x: -1, y: -1, label: 0 }, { x: -1, y: 1, label: 1 }, { x: 1, y: -1, label: 1 }, { x: 1, y: 1, label: 0 }];
export function predict(net: Net, x: number, y: number) {
  const h = net.w.map((w, j) => Math.tanh(w[0] * x + w[1] * y + net.b[j]));
  return { h, p: 1 / (1 + Math.exp(-(net.c + h.reduce((s, a, j) => s + a * net.v[j], 0)))) };
}
export function train(net: Net, rate: number, epochs: number): { net: Net; loss: number } {
  const n: Net = { w: net.w.map((r) => [...r]), b: [...net.b], v: [...net.v], c: net.c };
  for (let epoch = 0; epoch < epochs; epoch++) {
    const dw = n.w.map(() => [0, 0]), db = n.b.map(() => 0), dv = n.v.map(() => 0);
    let dc = 0;
    for (const point of XOR) {
      const { h, p } = predict(n, point.x, point.y), error = (p - point.label) / XOR.length;
      dc += error;
      h.forEach((value, j) => {
        dv[j] += error * value;
        const hidden = error * n.v[j] * (1 - value * value);
        db[j] += hidden; dw[j][0] += hidden * point.x; dw[j][1] += hidden * point.y;
      });
    }
    n.c -= rate * dc;
    n.w.forEach((row, j) => { n.b[j] -= rate * db[j]; n.v[j] -= rate * dv[j]; row.forEach((_, i) => { row[i] -= rate * dw[j][i]; }); });
  }
  const loss = -XOR.reduce((s, point) => {
    const p = Math.max(1e-9, Math.min(1 - 1e-9, predict(n, point.x, point.y).p));
    return s + point.label * Math.log(p) + (1 - point.label) * Math.log(1 - p);
  }, 0) / XOR.length;
  return { net: n, loss };
}

export const cosine = (a: number[], b: number[]) => {
  const length = Math.hypot(...a) * Math.hypot(...b);
  return length ? a.reduce((s, value, i) => s + value * b[i], 0) / length : 0;
};

const CORPUS = 'low lower lowest low low new newer newest new wide wider widest learn learning learner learning';
export function tokenize(text: string, merges: number) {
  let words = CORPUS.split(' ').map((word) => [...word, '</w>']);
  const rules: [string, string][] = [];
  for (let i = 0; i < merges; i++) {
    const counts = new Map<string, number>();
    for (const word of words) for (let j = 0; j < word.length - 1; j++) {
      const pair = JSON.stringify([word[j], word[j + 1]]);
      counts.set(pair, (counts.get(pair) ?? 0) + 1);
    }
    const best = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (!best) break;
    const pair = JSON.parse(best[0]) as [string, string];
    rules.push(pair); words = words.map((word) => merge(word, pair));
  }
  // IDs come from a fixed character + learned-merge vocabulary, not input position.
  const vocabulary = [...new Set([...CORPUS.replaceAll(' ', ''), '</w>', ...rules.map(([a, b]) => a + b)])];
  const tokens = text.split(/(\s+)/).filter(Boolean).flatMap((word) => {
    if (/^\s+$/.test(word)) return [{ text: word, id: -1 }];
    let pieces = [...word, '</w>'];
    rules.forEach((pair) => { pieces = merge(pieces, pair); });
    return pieces.map((piece) => ({ text: piece, id: vocabulary.indexOf(piece) }));
  });
  return { tokens, rules, vocabulary };
}
function merge(word: string[], [a, b]: [string, string]) {
  const result: string[] = [];
  for (let j = 0; j < word.length; j++) {
    if (word[j] === a && word[j + 1] === b) { result.push(a + b); j++; } else result.push(word[j]);
  }
  return result;
}

/** Cached input is billed at `cachedRate` times the input price; providers set their own rate. */
export const DEFAULT_CACHED_RATE = 0.1;

export function servingCost(input: number, output: number, requests: number, inputPrice: number, outputPrice: number, prefill: number, decode: number, hitRate: number, cachedRate = DEFAULT_CACHED_RATE) {
  return {
    daily: requests * (input * inputPrice * (1 - hitRate + hitRate * cachedRate) + output * outputPrice) / 1e6,
    firstToken: input / prefill,
    total: input / prefill + output / decode,
    tokens: requests * (input + output),
  };
}
