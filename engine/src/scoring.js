// SEO MENA Engine: how findings become scores, and which scores may stand side by side.
//  · A part (technical, on-page ...) starts at 100 and loses the points of its findings. A finding about pages counts by the share
//    of pages it touches. Never below 0.
//  · Speed is Google's own Lighthouse performance score for phones, one lab run of the home page.
//  · The overall score is the weighted mean of the parts that were measured. A part that was not measured is left out, so the
//    number alone does not tell what is in it. comparable() decides which scores may be compared.
//  · Points and weights are set by hand. The score counts problems on the website; it does not predict a place on Google.
/** The rule set that made a score. It changes whenever rules, points or weights change: scores of two rule sets are not compared. */
export const SCORING = '2.1.0';
export const SEV_POINTS = { critical: 35, high: 18, medium: 9, low: 4, info: 0 };
export const WEIGHTS = { tech: 22, onpage: 15, content: 13, local: 13, ai: 12, geo: 15, speed: 10 };
export const PARTS = Object.keys(WEIGHTS);

export const penalty = (i) => SEV_POINTS[i.sev] * (i.scope === 'page' ? 0.35 + 0.65 * Math.min(1, i.share * 1.5) : 1);
export const gradeOf = (n) => (n >= 85 ? 'A' : n >= 70 ? 'B' : n >= 55 ? 'C' : n >= 40 ? 'D' : 'F');

/** Weighted mean of the given parts, leaving out the ones without a score. null when none has one. */
export function scoreOn(scores, parts = PARTS) {
  let sum = 0; let total = 0;
  for (const c of parts) if (scores[c] != null) { sum += WEIGHTS[c]; total += scores[c] * WEIGHTS[c]; }
  return sum ? Math.round(total / sum) : null;
}

/** Scores, order, grade and quick wins from R.issues and R.psi. */
export function finalize(R) {
  const ps = R.psi; const scores = {};
  for (const c of PARTS) scores[c] = Math.max(0, Math.round(100 - R.issues.filter((i) => i.cat === c).reduce((t, i) => t + penalty(i), 0)));
  scores.speed = !ps || ps.error || ps.performance == null ? null : ps.performance;
  // GEO: the lower of the average GEO-16 score and the issue-based score (so manipulation risks always pull it down)
  if (R.geo && R.geo.avg != null) scores.geo = Math.min(scores.geo, Math.round(R.geo.avg * 100)); else if (!R.issues.some((i) => i.cat === 'geo')) scores.geo = null;
  scores.overall = scoreOn(scores);
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  R.issues.sort((a, b) => order[a.sev] - order[b.sev] || b.share - a.share || b.count - a.count);
  R.scores = scores; R.scoring = SCORING; R.grade = gradeOf(scores.overall);
  R.quickWins = R.issues.filter((i) => i.sev !== 'info').map((i) => ({ id: i.id, v: penalty(i) / i.effort + (i.sev === 'critical' ? 100 : 0) })).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.id);
  return R;
}

/** The rule set of a saved result. Results saved before 0.7.0 name only the engine that made them. */
export const scoringOf = (R) => R.scoring || (R.version ? String(R.version) : null);

/**
 * The scores of a list that may be compared. list: [{ scores, scoring, ... }], oldest first; the last one decides.
 * A score of another rule set is left out. If some lack a part (speed was not measured), every score is counted again without it.
 * → { rows: [{ ...item, value }], without: [parts left out of every value], left: how many results are not in rows }
 */
export function comparable(list) {
  const last = [...list].reverse().find((x) => x && x.scores && x.scoring); if (!last) return { rows: [], without: [], left: list.length };
  const has = (x) => PARTS.filter((c) => x.scores[c] != null).join();
  let same = list.filter((x) => x && x.scores && x.scoring === last.scoring); let without = [];
  if (same.some((x) => has(x) !== has(last))) {
    if (last.scoring === SCORING) without = PARTS.filter((c) => same.some((x) => x.scores[c] != null) && same.some((x) => x.scores[c] == null));
    else same = same.filter((x) => has(x) === has(last)); // the weights of an older rule set are gone, so nothing is counted again
  }
  const parts = PARTS.filter((c) => !without.includes(c));
  return { rows: same.map((x) => ({ ...x, value: without.length ? scoreOn(x.scores, parts) : x.scores.overall })), without, left: list.length - same.length };
}
