// GEO check backend (what geo:check and geo:checkFile run): good and bad fixture pages, by file and by URL.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';
import { geoCheckUrl, geoCheckHtml, readHtmlFile, showHidden, RULE_LABELS, MAX_HTML_BYTES } from '../../app/backend/geo.mjs';
import { InputError } from '../../app/backend/validate.mjs';

const fx = fileURLToPath(new URL('../../engine/test/fixtures/', import.meta.url));
let srv; let tmp;
before(async () => { srv = await startStaticServer(fx); tmp = mkdtempSync(join(tmpdir(), 'seomena-geo-')); });
after(async () => { await srv.close(); rmSync(tmp, { recursive: true, force: true }); });

test('good page by file: above the bar, every label filled', async () => {
  const f = readHtmlFile(join(fx, 'geo-good.html'));
  assert.equal(f.name, 'geo-good.html');
  const r = await geoCheckHtml(f.html, f.name);
  assert.equal(r.file, 'geo-good.html'); assert.equal(r.url, null);
  assert.ok(r.pass); assert.ok(r.score >= 0.7); assert.ok(r.hits >= 12 && r.hits <= 16);
  assert.equal(r.pillars.length, 16);
  for (const p of r.pillars) { assert.ok(p.name && !p.name.endsWith('*')); assert.ok(p.band >= 0 && p.band <= 3); }
  assert.ok(r.pillars.some((p) => p.derived), 'derived pillars are flagged');
  assert.equal(r.rules.length, 14);
  for (const x of r.rules) { assert.equal(x.label, RULE_LABELS[x.id]); assert.ok([true, false, null].includes(x.value)); }
  const labels = r.metrics.map((m) => m.label);
  for (const l of ['Words', 'Quotations', 'Statistics', 'Cited sources', 'Average sentence', 'Keyword stuffing']) assert.ok(labels.includes(l), l);
  assert.deepEqual(r.risks, []);
  assert.ok(r.raw && r.raw.autoGeoRules, 'raw engine result kept for Export JSON');
});

test('bad page by URL: below the bar, risks with samples, fixes listed', async () => {
  const r = await geoCheckUrl(srv.origin + '/geo-bad.html');
  assert.equal(r.url, srv.origin + '/geo-bad.html'); assert.equal(r.status, 200);
  assert.equal(r.pass, false); assert.ok(r.score < 0.7);
  assert.match(r.verdict, /Below the GEO-16 bar/);
  assert.ok(r.risks.some((x) => x.sev === 'critical' && /prompt injection/i.test(x.risk) && x.sample.length > 10));
  assert.ok(r.risks.every((x) => x.sample.length <= 240));
  assert.ok(r.fixes.length > 0 && r.fixes.every((f) => f.pillar && f.fix));
  assert.ok(r.rules.some((x) => x.value === false));
});

test('same page gives the same score by file and by URL', async () => {
  const a = await geoCheckUrl(srv.origin + '/geo-good.html');
  const b = await geoCheckHtml(readFileSync(join(fx, 'geo-good.html'), 'utf8'), 'geo-good.html');
  assert.equal(a.hits, b.hits);
  assert.ok(Math.abs(a.score - b.score) < 0.05);
});

test('unreachable page gives a clear error', async () => {
  await assert.rejects(() => geoCheckUrl(srv.origin.replace(/:\d+$/, ':1') + '/x.html'), (e) => e instanceof InputError && /Could not read that page/.test(e.message));
});

test('readHtmlFile: only .html/.htm, up to 5 MB', () => {
  const txt = join(tmp, 'notes.txt'); writeFileSync(txt, '<p>x</p>');
  assert.throws(() => readHtmlFile(txt), /\.html or \.htm/);
  const big = join(tmp, 'big.html'); writeFileSync(big, Buffer.alloc(MAX_HTML_BYTES + 1, 'a'));
  assert.throws(() => readHtmlFile(big), /larger than 5 MB/);
  const htm = join(tmp, 'Page.HTM'); writeFileSync(htm, '<html><body><p>Hello</p></body></html>');
  assert.equal(readHtmlFile(htm).html.includes('Hello'), true);
});

test('risks: most severe first, hidden characters shown as a marker', async () => {
  const r = await geoCheckHtml(readFileSync(join(fx, 'geo-bad.html'), 'utf8'), 'geo-bad.html');
  const order = { critical: 0, high: 1, medium: 2, low: 3 };
  for (let i = 1; i < r.risks.length; i++) assert.ok(order[r.risks[i - 1].sev] <= order[r.risks[i].sev]);
  assert.ok(r.risks.some((x) => x.sample.includes('[hidden characters]')));
  assert.ok(r.risks.every((x) => !/[​-‏¤]|[\u{E0000}-\u{E007F}]/u.test(x.sample)));
  assert.equal(showHidden('a​‌b \u{E0041}\u{E0042} c'), 'a [hidden characters] b [hidden characters] c');
});
