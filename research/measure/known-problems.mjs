// Engine problems found while the data collection was prepared. Each one is shown by running the engine as it is now, without the
// network. The two pages, the robots.txt lines and the PageSpeed error text are made up for this check; the 40 searches and the
// autocomplete lists are the real ones of this folder. After a fix the line must change from "yes" to "no".
//   node research/measure/known-problems.mjs
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseRobots, rulesFor, robotsAllowed } from '../../engine/src/engine.js';
import { runAuditJob } from '../../app/backend/audit.mjs';
import { demandSignals, todaysVerdict } from './keywords.mjs';

const here = join(dirname(fileURLToPath(import.meta.url)), '..'); const readJson = (f) => JSON.parse(readFileSync(join(here, f), 'utf8'));
const html = (body, type = 'text/html; charset=utf-8', status = 200) => new Response(body, { status, headers: { 'content-type': type } });

/** One audit with a made-up website in the place of the network. Returns the result and the three report files. */
async function auditWith(fetch, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-problem-')); const real = globalThis.fetch; globalThis.fetch = fetch;
  try {
    const job = await runAuditJob({ url: 'https://clinic.example/', maxPages: 5, psi: false, whatsapp: '', outDir: dir, engineOpts: { delay: 0 }, ...opts });
    return { result: JSON.parse(readFileSync(job.files.json, 'utf8')), reports: readdirSync(dir).map((f) => readFileSync(join(dir, f), 'utf8')) };
  } finally { globalThis.fetch = real; rmSync(dir, { recursive: true, force: true }); }
}

async function encoding() {
  const letters = new Map(Array.from({ length: 256 }, (_, i) => [new TextDecoder('windows-1256').decode(Uint8Array.of(i)), i])); const ar = 'تقدم العيادة خدمة العلاج الطبيعي في عمان مع شرح خطوات العلاج ومدة الجلسة وما يحتاجه المريض قبل الموعد. ';
  const page = (cs) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="${cs}"><meta name="viewport" content="width=device-width"><title>عيادة العلاج الطبيعي في عمان</title><meta name="description" content="${ar}"></head><body><main><h1>عيادة العلاج الطبيعي</h1><p>${ar.repeat(30)}</p><a href="tel:0790000000">اتصل</a></main></body></html>`;
  const one = async (cs) => { const body = cs === 'utf-8' ? page(cs) : Uint8Array.from([...page(cs)].map((c) => letters.get(c))); const { result: r } = await auditWith(async (u) => (new URL(u).pathname === '/' ? html(body, `text/html; charset=${cs}`) : html('no', 'text/html', 404))); return { words: r.pages[0].words, score: r.scores.overall, ids: r.issues.map((i) => i.id) }; };
  const a = await one('utf-8'); const b = await one('windows-1256'); const extra = b.ids.filter((i) => !a.ids.includes(i));
  return { there: a.words !== b.words, shown: `the same page: ${a.words} words and score ${a.score} in UTF-8, ${b.words} words and score ${b.score} in windows-1256${extra.length ? `; findings only there: ${extra.join(', ')}` : ''}` };
}

async function outerTags() {
  const text = 'تقدم العيادة خدمة العلاج الطبيعي في عمان مع شرح خطوات العلاج ومدة الجلسة وما يحتاجه المريض قبل الموعد. '.repeat(20); const head = '<meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>عيادة العلاج الطبيعي في عمان</title>'; const body = `<div><h1>عيادة العلاج الطبيعي</h1><p>${text}</p></div>`;
  const forms = { 'all tags': `<!doctype html><html lang="ar" dir="rtl"><head>${head}</head><body>${body}</body></html>`, 'no head and body tags': `<!doctype html><html lang="ar" dir="rtl">${head}${body}</html>`, 'a script in front': `<script>var a=1</script><!doctype html><html lang="ar" dir="rtl"><head>${head}</head><body>${body}</body></html>` };
  const words = {}; const ids = {}; for (const [k, h] of Object.entries(forms)) { const { result: r } = await auditWith(async (u) => (new URL(u).pathname === '/' ? html(h) : html('no', 'text/html', 404))); words[k] = r.pages[0].words; ids[k] = r.issues.map((i) => i.id); }
  const extra = [...new Set(Object.values(ids).flat())].filter((i) => !ids['all tags'].includes(i));
  return { there: new Set(Object.values(words)).size > 1, shown: `the same page: ${Object.entries(words).map(([k, n]) => `${n} words with ${k}`).join(', ')}${extra.length ? `; findings only without the tags: ${extra.join(', ')}` : ''}` };
}

function verdicts() {
  const signals = demandSignals(readJson('autocomplete-jo-2026-12-23.json')); const rows = readJson('searches.json').searches.map((s) => ({ q: s.q, ...todaysVerdict(s.q, signals) })); return rows;
}
const count = (list) => Object.entries(list.reduce((n, x) => ({ ...n, [x]: (n[x] || 0) + 1 }), {})).map(([k, v]) => `${v} ${k}`).join(', ');

function robots() {
  const path = new URL('https://clinic.example/عروض/1').pathname; const spellings = { 'Arabic letters': '/عروض/', '%d8 in small letters': encodeURI('/عروض/').toLowerCase(), '%D8 in capital letters': encodeURI('/عروض/') };
  const missed = Object.entries(spellings).filter(([, rule]) => robotsAllowed(rulesFor(parseRobots(`User-agent: *\nDisallow: ${rule}`), 'seomenaengine'), path)).map(([name]) => name);
  return { there: missed.length > 0, shown: missed.length ? `the rule is not followed when it is written with ${missed.join(' or ')}` : 'the rule is followed in all three spellings' };
}

async function keyInReport() {
  const key = 'MADE-UP-KEY-123456'; const { reports } = await auditWith(async (u) => (/runPagespeed/.test(String(u)) ? html(JSON.stringify({ error: { message: `Consumer 'api_key:${key}' has been suspended.` } }), 'application/json', 403) : new URL(u).pathname === '/' ? html('<html><body><h1>x</h1></body></html>') : html('no', 'text/html', 404)), { psi: true, psiKey: key });
  const n = reports.filter((t) => t.includes(key)).length; return { there: n > 0, shown: `an error text that repeats the key: it stands in ${n} of ${reports.length} report files` };
}

/** [{ problem, there, shown }] */
export async function knownProblems() {
  const rows = verdicts(); const odd = rows.filter((r) => /طبيعي|ديسك/.test(r.q) && r.intent === 'informational'); const wins = [...new Set(rows.map((r) => r.win))].sort();
  return [
    { problem: 'Pages in an older Arabic encoding (windows-1256) are read as if they were UTF-8', ...await encoding() },
    { problem: 'Almost every search gets the same keyword verdict, because the estimate does not look at who ranks', there: wins.length <= 3, shown: `40 searches, new clinic website, nobody on the topic yet: ${count(rows.map((r) => r.verdict))}; winnability takes only the values ${wins.join(', ')} of 5` },
    { problem: 'Searches for a treatment in Amman are read as questions, not as patients looking for a clinic', there: odd.length > 0, shown: odd.length ? odd.map((r) => `«${r.q}» ${r.intent}, ${r.verdict} ${r.score}`).join('; ') : 'all of them are read as local' },
    { problem: 'Rules in robots.txt about Arabic addresses are not always followed', ...robots() },
    { problem: 'A PageSpeed error text can carry the API key into the report', ...await keyInReport() },
    { problem: 'A page that leaves out the html, head or body tag, or prints something in front of them, is read as a page without text', ...await outerTags() },
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const p of await knownProblems()) console.log(`${p.there ? 'yes' : 'no '}  ${p.problem}\n     ${p.shown}`);
