// SEO MENA Engine: how findings become scores, and which scores may stand side by side.
//  · A website starts at 100 and loses the points of every finding: critical 35, high 18, medium 9, low 4. A finding about pages counts by
//    the share of pages it touches. Never below 0. Every part (technical, on-page ...) is counted the same way from its own findings.
//  · Findings marked "info" take no points. The content part has only such findings, so it is shown without a score: no source ties the
//    length of a page, the number of pages or a blog to a place on Google (research/RULES-EVIDENCE.md).
//  · Until 2.1 the overall score was a weighted mean of the parts. With the corrected rules that mean gave 22 of 22 clinic websites in Amman
//    an A (86 to 100, recorded on 24 Dec 2026): a website that hides links to casinos would have lost 3 points.
//  · Speed: the part shows Google's own Lighthouse performance score for phones, one lab run of the home page. The overall score loses the
//    points of the speed findings. When speed was not measured it is left out, and comparable() decides which scores may be compared.
//  · A critical finding (no HTTPS, Google shut out, a hacked page) holds the overall score at 40 or less. A high finding about the website itself, on a
//    quarter of the pages or more (no title, not made for phones, another page named as the original), holds it at 74 or less: such a website is no B.
//    Low findings together take at most 15 points: ten cosmetic notes are not worse than one serious problem. The three limits hold for the overall score and for each part.
//  · Points and grades are set by hand. The score counts problems on the website; it does not predict a place on Google.
/** The rule set that made a score. It changes whenever rules or points change: scores of two rule sets are not compared. */
export const SCORING = '2.2.0';
export const SEV_POINTS = { critical: 35, high: 18, medium: 9, low: 4, info: 0 };
export const PARTS = ['tech', 'onpage', 'content', 'local', 'ai', 'geo', 'speed'];
const UNSCORED = ['content']; const ON_PAGES = ['onpage', 'local', 'ai', 'geo'];
export const CRITICAL_CAP = 40;
export const SERIOUS_CAP = 74;
export const SMALL_MAX = 15;

export const penalty = (i) => SEV_POINTS[i.sev] * (i.scope === 'page' ? 0.35 + 0.65 * Math.min(1, i.share * 1.5) : 1);
/** 24 clinic websites in Amman recorded on 24 Dec 2026: 3 could not be read, the other 21 got 40 to 100, the middle one 85 (6 A, 8 B, 3 C, 4 D). An A means that few problems were found, not that there are none. */
export const gradeOf = (n) => (n == null ? null : n >= 90 ? 'A' : n >= 75 ? 'B' : n >= 60 ? 'C' : n >= 40 ? 'D' : 'F');

/** 100 minus the points of the parts that were measured, without the parts named in `without`. small: the points of the low findings of each part, cap: the most the score can be. */
export function overallOf(points, { without = [], small = {}, cap = 100 } = {}) {
  const parts = PARTS.filter((c) => !without.includes(c) && points[c] != null); const few = parts.reduce((t, c) => t + (small[c] || 0), 0);
  return Math.min(Math.max(0, Math.round(100 - (parts.reduce((t, c) => t + points[c], 0) - few + Math.min(SMALL_MAX, few)))), cap);
}
/** The most a score can be with these findings. Speed takes points only: it is one run of one page. */
const capOf = (issues) => (issues.some((i) => i.sev === 'critical') ? CRITICAL_CAP : issues.some((i) => i.sev === 'high' && i.cat !== 'speed' && (i.scope !== 'page' || i.share >= 0.25)) ? SERIOUS_CAP : 100);

/** Scores, order, grade and the first five repairs from R.issues and R.psi. */
export function finalize(R) {
  const ps = R.psi; const scores = {}; const points = {}; const small = {}; const timed = !!ps && !ps.error && ps.performance != null; const sum = (list) => Math.round(list.reduce((t, i) => t + penalty(i), 0) * 10) / 10;
  for (const c of PARTS) { const list = R.issues.filter((i) => i.cat === c); points[c] = sum(list); small[c] = sum(list.filter((i) => i.sev === 'low')); scores[c] = Math.min(Math.max(0, Math.round(100 - (points[c] - small[c] + Math.min(SMALL_MAX, small[c])))), capOf(list)); } // a part with a serious problem does not look good either
  scores.speed = timed ? ps.performance : null; if (!timed) points.speed = null; for (const c of UNSCORED) scores[c] = null;
  // Without a content page there is nothing to say about content for AI answers. The GEO-16 average is shown beside the score, not in it.
  if (!(R.geo && R.geo.pages) && !R.issues.some((i) => i.cat === 'geo')) scores.geo = null;
  // Most pages could not be read (they need JavaScript, or refused our checker): nothing is known about what stands on them, so there is no overall score.
  const read = !R.coverage || R.coverage.known; if (!read) for (const c of ON_PAGES) { scores[c] = null; points[c] = null; }
  R.critical = R.issues.some((i) => i.sev === 'critical'); R.cap = capOf(R.issues); R.small = small; scores.overall = read ? overallOf(points, { small, cap: R.cap }) : null;
  const order = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  R.issues.sort((a, b) => order[a.sev] - order[b.sev] || b.share - a.share || b.count - a.count);
  R.scores = scores; R.points = points; R.scoring = SCORING; R.grade = gradeOf(scores.overall);
  // What to repair first: the serious before the small, then what costs the most points, in five steps: 9 points and 8 are no real difference.
  // Within a step, what a searcher sees (titles, the city) before the plumbing, then the points, then what is done quickest. (Until 2.1 the quickest repairs came first: a redirect stood before a missing title.)
  const near = ['onpage', 'local', 'tech', 'ai', 'geo', 'speed', 'content']; const step = (i) => Math.ceil((5 * penalty(i)) / SEV_POINTS[i.sev]);
  R.quickWins = R.issues.filter((i) => i.sev !== 'info').sort((a, b) => order[a.sev] - order[b.sev] || step(b) - step(a) || near.indexOf(a.cat) - near.indexOf(b.cat) || penalty(b) - penalty(a) || a.effort - b.effort).slice(0, 5).map((x) => x.id);
  return R;
}

/** The rule set of a saved result. Results saved before 0.7.0 name only the engine that made them. */
export const scoringOf = (R) => R.scoring || (R.version ? String(R.version) : null);

/**
 * The scores of a list that may be compared. list: [{ scores, points, small, cap, scoring, ... }], oldest first; the last one decides.
 * A score of another rule set is left out, and so is one that saw another part of the website (10 pages, then 40). If some lack a part (speed was not measured), every score is counted again without it.
 * → { rows: [{ ...item, value }], without: [parts left out of every value], left: how many results are not in rows }
 */
export function comparable(list) {
  const last = [...list].reverse().find((x) => x && x.scores && x.scores.overall != null && x.scoring); if (!last) return { rows: [], without: [], left: list.length };
  const asFar = (x) => !x.reach || !last.reach || x.reach.limit === last.reach.limit || (x.reach.all && last.reach.all); let same = list.filter((x) => x && x.scores && x.scores.overall != null && x.scoring === last.scoring && asFar(x)); let without = [];
  if (same.some((x) => (x.scores.speed == null) !== (last.scores.speed == null))) {
    if (same.every((x) => x.points)) without = ['speed']; else same = same.filter((x) => (x.scores.speed == null) === (last.scores.speed == null)); // older results do not say how many points each part took
  }
  return { rows: same.map((x) => ({ ...x, value: without.length ? overallOf(x.points, { without, small: x.small, cap: x.cap }) : x.scores.overall })), without, left: list.length - same.length };
}
