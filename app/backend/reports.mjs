// Reports folder: list audit and visibility reports, newest first. Deleting is done by main (shell.trashItem).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { scoringOf } from '../../engine/src/scoring.js';

const AUDIT = /^(.+)-(\d{4}-\d{2}-\d{2})-(report|mini)\.html$/;
const VIS = /^(.+)-ai-visibility-(\d{4}-\d{2}-\d{2})\.html$/;
const STRAT = /^(.+)-strategy-(\d{4}-\d{2}-\d{2})\.html$/;
const LAB = /^(.+)-geolab-(\d{4}-\d{2}-\d{2})\.html$/;

// The score of one result. Audits also give their parts and the rule set, because only some scores may be compared (engine/src/scoring.js).
function factsOf(jsonFile, kind) {
  try {
    const j = JSON.parse(readFileSync(jsonFile, 'utf8'));
    if (kind === 'visibility') return { score: j.overall && j.overall.mentionRate != null ? Math.round(j.overall.mentionRate * 100) + '%' : null };
    if (kind === 'strategy') return { score: Array.isArray(j.keywords) ? j.keywords.filter((k) => k.verdict === 'GO').length + ' GO' : null };
    if (kind === 'geolab') { const v = j.variants && j.variants[j.variants.length - 1]; return { score: v && v.pawc ? Math.round(v.pawc.mean * 100) + '% share' : null }; }
    return j.scores && j.scores.overall != null ? { score: j.scores.overall, scores: j.scores, points: j.points, small: j.small, cap: j.cap, reach: j.crawl ? { limit: j.crawl.maxPages, all: j.crawl.complete } : undefined, scoring: scoringOf(j), critical: !!j.critical, noSpeed: j.scores.speed == null } : { score: null };
  } catch { return { score: null }; }
}

export function listReports(dir) {
  if (!dir || !existsSync(dir)) return [];
  const rows = [];
  const facts = new Map();
  for (const name of readdirSync(dir)) {
    let m; let row = null;
    if ((m = LAB.exec(name))) row = { file: name, site: m[1].replace(/-/g, ' '), date: m[2], type: 'geolab', json: name.replace(/\.html$/, '.json') };
    else if ((m = STRAT.exec(name))) row = { file: name, site: m[1].replace(/_/g, ' '), date: m[2], type: 'strategy', json: name.replace(/\.html$/, '.json') };
    else if ((m = VIS.exec(name))) row = { file: name, site: m[1].replace(/_/g, ' '), date: m[2], type: 'visibility', json: name.replace(/\.html$/, '.json') };
    else if ((m = AUDIT.exec(name))) row = { file: name, site: m[1], date: m[2], type: m[3] === 'report' ? 'full' : 'mini', json: `${m[1]}-${m[2]}.json` };
    if (!row) continue;
    const full = join(dir, name);
    let st; try { st = statSync(full); } catch { continue; }
    if (!st.isFile()) continue;
    const jf = join(dir, row.json);
    if (!facts.has(jf)) facts.set(jf, existsSync(jf) ? factsOf(jf, row.type) : { score: null });
    rows.push({ path: full, file: name, site: row.site, date: row.date, type: row.type, ...facts.get(jf), mtime: st.mtimeMs });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || b.mtime - a.mtime);
}

// A path from the renderer is accepted only if it is a listed report inside the reports folder.
export function checkReportPath(dir, p) {
  const root = resolve(dir) + sep; const full = resolve(String(p || ''));
  if (!full.startsWith(root)) return null;
  const name = full.slice(root.length);
  if (name.includes(sep) || !(AUDIT.test(name) || VIS.test(name) || STRAT.test(name) || LAB.test(name))) return null;
  return existsSync(full) ? full : null;
}

// When both HTML files of an audit are gone, its JSON goes too.
export function orphanJson(dir, deletedFile) {
  const m = AUDIT.exec(deletedFile); if (!m) { const v = VIS.exec(deletedFile) || STRAT.exec(deletedFile) || LAB.exec(deletedFile); return v ? join(dir, deletedFile.replace(/\.html$/, '.json')) : null; }
  const base = `${m[1]}-${m[2]}`;
  if (existsSync(join(dir, base + '-report.html')) || existsSync(join(dir, base + '-mini.html'))) return null;
  const j = join(dir, base + '.json');
  return existsSync(j) ? j : null;
}
