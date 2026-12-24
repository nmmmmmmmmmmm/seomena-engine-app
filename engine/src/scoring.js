// SEO MENA Engine: how findings become scores, and which scores may stand side by side.
//  · A website starts at 100 and loses the points of every finding: critical 35, high 18, medium 9, low 4. A finding about pages counts by
//    the share of pages it touches. Never below 0. Every part (technical, on-page ...) is counted the same way from its own findings.
//  · Findings marked "info" take no points. The content part has only such findings, so it is shown without a score: no source ties the
//    length of a page, the number of pages or a blog to a place on Google (research/RULES-EVIDENCE.md).
//  · Until 2.1 the overall score was a weighted mean of the parts. With the corrected rules that mean gave 22 of 22 clinic websites in Amman
//    an A (86 to 100, recorded on 24 Dec 2026): a website that hides links to casinos would have lost 3 points.
//  · Speed: the part shows Google's own Lighthouse performance score for phones, one lab run of the home page. The overall score loses the
//    points of the speed findings. When speed was not measured it is left out, and comparable() decides which scores may be compared.
//  · A critical finding (no HTTPS, Google shut out, hidden orders to AI tools) holds the overall score at 40 or less.
//  · Points and grades are set by hand. The score counts problems on the website; it does not predict a place on Google.
/** The rule set that made a score. It changes whenever rules or points change: scores of two rule sets are not compared. */
export const SCORING = '2.2.0';
export const SEV_POINTS = { critical: 35, high: 18, medium: 9, low: 4, info: 0 };
export const PARTS = ['tech', 'onpage', 'content', 'local', 'ai', 'geo', 'speed'];
const UNSCORED = ['content']; const ON_PAGES = ['onpage', 'local', 'ai', 'geo'];
export const CRITICAL_CAP = 40;

export const penalty = (i) => SEV_POINTS[i.sev] * (i.scope === 'page' ? 0.35 + 0.65 * Math.min(1, i.share * 1.5) : 1);
/** Half of the 22 websites of the sample stand below 88: a B is the middle of the field, an A means that few problems were found. */
export const gradeOf = (n) => (n == null ? null : n >= 90 ? 'A' : n >= 75 ? 'B' : n >= 60 ? 'C' : n >= 40 ? 'D' : 'F');

/** 100 minus the points of the parts that were measured, without the parts named in `without`. */
export function overallOf(points, { without = [], critical = false } = {}) {
  const lost = PARTS.reduce((sum, c) => sum + (without.includes(c) || points[c] == null ? 0 : points[c]), 0); return Math.min(Math.max(0, Math.round(100 - lost)), critical ? CRITICAL_CAP : 100);
}

/** Scores, order, grade and quick wins from R.issues and R.psi. */
export function finalize(R) {
  const ps = R.psi; const scores = {}; const points = {}; const timed = !!ps && !ps.error && ps.performance != null;
  for (const c of PARTS) { points[c] = Math.round(R.issues.filter((i) => i.cat === c).reduce((t, i) => t + penalty(i), 0) * 10) / 10; scores[c] = Math.max(0, Math.round(100 - points[c])); }
  scores.speed = timed ? ps.performance : null; if (!timed) points.speed = null; for (const c of UNSCORED) scores[c] = null;
  // Without a content page there is nothing to say about content for AI answers. The GEO-16 average is shown beside the score, not in it.
  if (!(R.geo && R.geo.pages) && !R.issues.some((i) => i.cat === 'geo')) scores.geo = null;
  // Most pages could not be read (they need JavaScript, or refused our checker): nothing is known about what stands on them, so there is no overall score.
  const read = !R.coverage || R.coverage.known; if (!read) for (const c of ON_PAGES) { scores[c] = null; points[c] = null; }
  R.critical = R.issues.some((i) => i.sev === 'critical'); scores.overall = read ? overallOf(points, { critical: R.critical }) : null;
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  R.issues.sort((a, b) => order[a.sev] - order[b.sev] || b.share - a.share || b.count - a.count);
  R.scores = scores; R.points = points; R.scoring = SCORING; R.grade = gradeOf(scores.overall);
  R.quickWins = R.issues.filter((i) => i.sev !== 'info').map((i) => ({ id: i.id, v: penalty(i) / i.effort + (i.sev === 'critical' ? 100 : 0) })).sort((a, b) => b.v - a.v).slice(0, 5).map((x) => x.id);
  return R;
}

/** The rule set of a saved result. Results saved before 0.7.0 name only the engine that made them. */
export const scoringOf = (R) => R.scoring || (R.version ? String(R.version) : null);

/**
 * The scores of a list that may be compared. list: [{ scores, points, scoring, critical, ... }], oldest first; the last one decides.
 * A score of another rule set is left out. If some lack a part (speed was not measured), every score is counted again without it.
 * → { rows: [{ ...item, value }], without: [parts left out of every value], left: how many results are not in rows }
 */
export function comparable(list) {
  const last = [...list].reverse().find((x) => x && x.scores && x.scores.overall != null && x.scoring); if (!last) return { rows: [], without: [], left: list.length };
  let same = list.filter((x) => x && x.scores && x.scores.overall != null && x.scoring === last.scoring); let without = [];
  if (same.some((x) => (x.scores.speed == null) !== (last.scores.speed == null))) {
    if (same.every((x) => x.points)) without = ['speed']; else same = same.filter((x) => (x.scores.speed == null) === (last.scores.speed == null)); // older results do not say how many points each part took
  }
  return { rows: same.map((x) => ({ ...x, value: without.length ? overallOf(x.points, { without, critical: x.critical }) : x.scores.overall })), without, left: list.length - same.length };
}
