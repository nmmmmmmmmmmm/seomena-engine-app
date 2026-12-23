// Small statistics for the measurements. Everything random starts from a fixed seed, so each number can be reproduced.
import { seeded } from './sites.mjs';

export const SEED = 20261223;
export const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
export const round = (x, d = 2) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10 ** d) / 10 ** d);

/** Ranks from 1, ties get their average rank. */
export function ranks(a) {
  const order = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]); const r = new Array(a.length);
  for (let i = 0; i < order.length;) { let j = i; while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++; for (let k = i; k <= j; k++) r[order[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}

/** Spearman's rank correlation. null when there are fewer than 3 pairs or one side never changes. */
export function spearman(x, y) {
  if (x.length !== y.length) throw new Error('spearman: the two lists differ in length');
  if (x.length < 3) return null;
  const a = ranks(x); const b = ranks(y); const ma = mean(a); const mb = mean(b);
  let ab = 0; let aa = 0; let bb = 0;
  for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; }
  return aa && bb ? ab / Math.sqrt(aa * bb) : null;
}

export function quantile(sorted, p) { const i = (sorted.length - 1) * p; const lo = Math.floor(i); const hi = Math.ceil(i); return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo); }

/** Percentile bootstrap: draws the items again with replacement and repeats the statistic. Draws without a value are left out and counted. */
export function bootstrap(items, stat, { times = 10000, seed = SEED, level = 0.95 } = {}) {
  const value = stat(items); if (value == null || items.length < 3) return { value, low: null, high: null, n: items.length };
  const rnd = seeded(seed); const out = [];
  for (let t = 0; t < times; t++) { const draw = new Array(items.length); for (let i = 0; i < draw.length; i++) draw[i] = items[Math.floor(rnd() * items.length)]; const v = stat(draw); if (v != null) out.push(v); }
  out.sort((a, b) => a - b); const q = (1 - level) / 2;
  return { value, low: quantile(out, q), high: quantile(out, 1 - q), n: items.length, draws: out.length };
}

/** Wilson interval for "k of n". */
export function wilson(k, n, z = 1.959964) {
  if (!n) return { k, n, rate: null, low: null, high: null };
  const p = k / n; const d = 1 + (z * z) / n; const c = p + (z * z) / (2 * n); const m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return { k, n, rate: p, low: Math.max(0, (c - m) / d), high: Math.min(1, (c + m) / d) };
}
