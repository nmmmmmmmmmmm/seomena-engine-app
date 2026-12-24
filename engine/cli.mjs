#!/usr/bin/env node
// SEO MENA Engine CLI — site audit + technical SEO toolbox.
import { DOMParser } from 'linkedom';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runAudit, summarize, VERSION } from './src/engine.js';
import { renderReport, renderVisibility } from './src/report.js';
import { trackVisibility, ENGINES } from './src/visibility.js';
import * as T from './src/tools.js';
import { bodyText, wholePage } from './src/decode.js';

const args = process.argv.slice(2);
const cmd = args[0]; const arg1 = args[1];
const flag = (name, def) => { const i = args.indexOf('--' + name); if (i === -1) return def; const v = args[i + 1]; return !v || v.startsWith('--') ? true : v; };
const parse = (h) => new DOMParser().parseFromString(wholePage(h), 'text/html');
const site = (s) => (/^https?:\/\//i.test(s) ? s : 'https://' + s);
const show = (o) => console.log(JSON.stringify(o, null, 2));
const table = (rows, cols) => { console.log(cols.join('\t')); for (const r of rows) console.log(cols.map((c) => (r[c] == null ? '' : String(r[c]))).join('\t')); };

const HELP = `SEO MENA Engine v${VERSION}
Audit
  audit <site> [--max 40] [--psi-key KEY] [--no-psi] [--whatsapp 9627...] [--out reports]
Toolbox
  robots <url> [--ua googlebot]          robots.txt tester (+ page files blocked for Google)
  aibots <url>                           AI bot access tester (robots.txt + what each bot receives)
  serp "<title>" "<description>"         SERP snippet simulator (pixel widths, truncation)   or: serp --url <url>
  schema <Type> <data.json>              Schema (JSON-LD) generator + missing fields
  review-link <placeId> | --query "name city" --key KEY    Google review link generator
  sitemap <urls.csv> [--out sitemap.xml] Sitemap generator (url,lastmod,ar=..|en=..|x-default=..)
  hreflang <url>                         hreflang tester (codes, self, x-default, return links)
  compare <url>                          Fetch as Google / mobile / desktop / GPTBot / Arabic / English and diff
  render <url> [--shot page.png]         Raw HTML vs JavaScript-rendered content (needs Playwright)
  rss <feed-url>                         RSS / Atom parser
  kg "<query>" --key KEY                 Knowledge Graph search
  algo                                   Where to track Google algorithm updates
GEO (AI search)
  geo <url | page.html> [--json]         GEO-16 score, GEO methods, AutoGEO rules, manipulation risks for one page
  visibility <config.json> [--out dir]   Share of AI voice: asks ChatGPT / Gemini / Perplexity / Claude your customers' questions
                                         several times and measures mentions, rank vs competitors and cited sites.
                                         Keys from env: ${Object.values(ENGINES).map((e) => e.key).join(', ')}`;

async function main() {
  switch (cmd) {
    case 'audit': {
      if (!arg1) break;
      const env = { runtime: 'node', parse, headers: { 'user-agent': 'Mozilla/5.0 (compatible; SEOMENAEngine/' + VERSION + ')', 'accept-language': 'ar,en;q=0.8' }, log: (m) => process.stderr.write('· ' + m + '\n') };
      const R = await runAudit({ url: site(arg1), maxPages: +flag('max', 40), psi: !flag('no-psi', false), psiKey: flag('psi-key', process.env.PSI_KEY || '') || '' }, env);
      const out = flag('out', 'reports'); mkdirSync(out, { recursive: true });
      const base = join(out, R.site.host.replace(/[^a-z0-9.-]/gi, '_') + '-' + R.startedAt.slice(0, 10));
      const brand = { whatsapp: flag('whatsapp', '') || '' };
      writeFileSync(base + '.json', JSON.stringify(R, null, 2));
      writeFileSync(base + '-report.html', renderReport(R, { brand }));
      writeFileSync(base + '-mini.html', renderReport(R, { mini: true, brand }));
      const s = summarize(R);
      console.log(`\n${s.site}  →  ${s.scores.overall}/100 (grade ${s.grade})`);
      console.log(Object.entries(s.scores).filter(([k]) => k !== 'overall').map(([k, v]) => `${k}: ${v == null ? '—' : v}`).join('  ·  '));
      if (R.geo && R.geo.pages) console.log(`GEO-16: average ${R.geo.avg} · ${R.geo.pass}/${R.geo.pages} content pages above the AI-citation bar · weakest: ${R.geo.weakest.join(', ')}`);
      console.log('\nTop fixes:'); s.quickWins.forEach((id, n) => { const i = R.issues.find((x) => x.id === id); console.log(`  ${n + 1}. [${i.sev}] ${i.en}${i.scope === 'page' ? ` — ${i.count} pages` : ''}`); });
      console.log(`\nSaved: ${base}-report.html  ·  ${base}-mini.html  ·  ${base}.json`);
      return;
    }
    case 'robots': if (!arg1) break; return show(await T.robotsTest(site(arg1), { ua: flag('ua', 'googlebot'), parse }));
    case 'aibots': { if (!arg1) break; const r = await T.aiBotAccess(site(arg1), { parse }); table(r.rows, ['bot', 'robots', 'status', 'words', 'verdict']); return; }
    case 'serp': {
      if (flag('url')) { const r = await fetch(site(flag('url'))); const h = parse(await bodyText(r)); const m = Array.from(h.querySelectorAll('meta')).find((x) => (x.getAttribute('name') || '').toLowerCase() === 'description'); return show(T.serpPreview((h.querySelector('title') || {}).textContent || '', m ? m.getAttribute('content') : '', flag('url'))); }
      if (!arg1) break; return show(T.serpPreview(arg1, args[2] || ''));
    }
    case 'schema': { if (!arg1) break; const data = args[2] ? JSON.parse(readFileSync(args[2], 'utf8')) : {}; const r = T.makeSchema(arg1, data); console.log(`<script type="application/ld+json">\n${JSON.stringify(r.json, null, 2)}\n</script>`); if (r.missing && r.missing.length) console.error('Missing required: ' + r.missing.join(', ')); if (r.recommended && r.recommended.length) console.error('Recommended to add: ' + r.recommended.join(', ')); return; }
    case 'review-link': return show(await T.reviewLink({ placeId: arg1 && !arg1.startsWith('--') ? arg1 : null, query: flag('query'), key: flag('key', process.env.PLACES_KEY) }));
    case 'sitemap': { if (!arg1) break; const xml = T.makeSitemap(readFileSync(arg1, 'utf8')); const out = flag('out', 'sitemap.xml'); writeFileSync(out, xml); console.log('Saved ' + out + ' (' + (xml.match(/<url>/g) || []).length + ' URLs). Submit it in Google Search Console; Google no longer accepts sitemap "pings".'); return; }
    case 'hreflang': if (!arg1) break; return show(await T.hreflangTest(site(arg1), { parse }));
    case 'compare': { if (!arg1) break; const r = await T.compareFetch(site(arg1), { parse }); table(r.rows, ['label', 'status', 'words', 'links', 'lang', 'title']); console.log('\nDifferences:\n' + (r.diffs.length ? r.diffs.map((d) => '  - ' + d).join('\n') : '  none — every agent gets the same page')); return; }
    case 'render': if (!arg1) break; return show(await T.renderCompare(site(arg1), { parse, screenshot: flag('shot') || null }));
    case 'rss': { if (!arg1) break; const r = await T.parseFeed(site(arg1)); table(r.items, ['date', 'title', 'link']); return; }
    case 'kg': if (!arg1) break; return show(await T.kgSearch(arg1, flag('key', process.env.KG_KEY)));
    case 'algo': return show(T.LINKS);
    case 'geo': {
      if (!arg1) break;
      const local = !/^https?:\/\//i.test(arg1) && /\.html?$/i.test(arg1);
      const r = await T.geoCheck(local ? 'https://local.file/' + arg1.split(/[\\/]/).pop() : site(arg1), { parse, html: local ? readFileSync(arg1, 'utf8') : null });
      if (flag('json') || r.error) return show(r);
      console.log(`\n${r.url}\nGEO-16 score ${r.score} · pillars ${r.pillarsHit} · ${r.verdict}\n`);
      table(r.pillars, ['pillar', 'band', 'score']);
      console.log('\nAutoGEO rules: ' + Object.entries(r.autoGeoRules).map(([k, v]) => `${v === null ? '·' : v ? '✓' : '✗'} ${k}`).join('  '));
      const m = r.metrics; console.log(`GEO methods: quotes ${m.quotes} · statistics ${m.stats} · sources ${m.cites} · avg sentence ${m.avgSent} words · keyword stuffing ${m.stuffing ? 'YES (' + m.topTerm + ' ' + m.topDensity + '%)' : 'no'} · words ${m.words}`);
      if (r.risks.length) { console.log('\nRISKS:'); r.risks.forEach((x) => console.log(`  [${x.sev}] ${x.risk} — "${x.sample}"`)); }
      if (r.fixes.length) { console.log('\nFix first:'); r.fixes.forEach((f, i) => console.log(`  ${i + 1}. ${f.pillar}: ${f.fix}`)); }
      return;
    }
    case 'visibility': {
      if (!arg1) break;
      const cfg = JSON.parse(readFileSync(arg1, 'utf8'));
      const V = await trackVisibility(cfg, { log: (m) => process.stderr.write('· ' + m + '\n') });
      const out = flag('out', 'reports'); mkdirSync(out, { recursive: true });
      const base = join(out, String(cfg.brand.name).replace(/[^a-z0-9.-]/gi, '_') + '-ai-visibility-' + V.at.slice(0, 10));
      writeFileSync(base + '.json', JSON.stringify(V, null, 2)); writeFileSync(base + '.html', renderVisibility(V));
      const O = V.overall;
      console.log(`\n${cfg.brand.name}: named in ${Math.round(O.mentionRate * 100)}% of ${O.answers} answers (95%: ${Math.round(O.ci95[0] * 100)}–${Math.round(O.ci95[1] * 100)}%) · share of AI voice ${Math.round(O.shareOfVoice * 100)}% · avg rank ${O.avgRank ?? '—'} · site cited ${Math.round(O.citedRate * 100)}%`);
      if (V.skipped.length) console.log('Skipped (no key): ' + V.skipped.join(', '));
      if (V.errors.length) console.log('Errors: ' + V.errors.length + ' (see JSON)');
      console.log(`Saved: ${base}.html · ${base}.json`);
      return;
    }
  }
  console.log(HELP); process.exit(1);
}
await main();
