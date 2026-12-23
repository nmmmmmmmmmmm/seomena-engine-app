// Does the audit score go with the best place of the website? One row per audited clinic, Spearman's rho with a bootstrap
// interval, and the mean score of the high group against the low group. The best place is the best of the 40 saved searches.
import { mean, spearman, bootstrap, SEED } from '../lib/stats.mjs';
import { seeded } from '../lib/sites.mjs';

export const PARTS = ['overall', 'tech', 'onpage', 'content', 'local', 'ai', 'geo', 'speed'];

export function audits(rows) {
  const ok = rows.filter((r) => r.ok && r.scores);
  const rho = Object.fromEntries(PARTS.map((k) => { const use = ok.filter((r) => r.scores[k] != null); return [k, bootstrap(use, (d) => spearman(d.map((r) => -r.best), d.map((r) => r.scores[k])))]; }));
  const group = (level) => ok.filter((r) => r.level === level);
  const gap = Object.fromEntries(PARTS.map((k) => {
    const hi = group('high').map((r) => r.scores[k]).filter((x) => x != null); const lo = group('low').map((r) => r.scores[k]).filter((x) => x != null);
    if (hi.length < 3 || lo.length < 3) return [k, { high: mean(hi), low: mean(lo), gap: null, from: null, to: null }];
    const rnd = seeded(SEED); const draw = (a) => a.map(() => a[Math.floor(rnd() * a.length)]); const d = []; for (let i = 0; i < 10000; i++) d.push(mean(draw(hi)) - mean(draw(lo))); d.sort((a, b) => a - b);
    return [k, { high: mean(hi), low: mean(lo), gap: mean(hi) - mean(lo), from: d[250], to: d[9749] }];
  }));
  return { sites: ok.length, high: group('high').length, low: group('low').length, speedMeasured: ok.filter((r) => r.scores.speed != null).length, rho, gap, rows: ok.map((r) => ({ host: r.host, level: r.level, best: r.best, groups: r.groups, pages: r.pages, issues: r.issues, ...r.scores })) };
}
