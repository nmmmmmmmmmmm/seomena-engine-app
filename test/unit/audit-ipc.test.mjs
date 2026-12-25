// Audit job (what the audit:start IPC handler runs) against a local static server.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';
import { runAuditJob, progressFromLog, whatsappSummary } from '../../app/backend/audit.mjs';
import { listReports } from '../../app/backend/reports.mjs';
import { auditMd } from '../../app/backend/sync.mjs';

const siteRoot = fileURLToPath(new URL('../fixtures/site/', import.meta.url));
let srv; let out;
before(async () => { srv = await startStaticServer(siteRoot); out = mkdtempSync(join(tmpdir(), 'seomena-audit-')); });
after(async () => { await srv.close(); rmSync(out, { recursive: true, force: true }); });

test('writes the three report files and returns the result card', async () => {
  const lines = []; const pcts = [];
  const r = await runAuditJob({ url: srv.origin + '/', maxPages: 10, psi: false, psiKey: 'SECRET-KEY-should-not-appear', whatsapp: '962794455040', outDir: out,
    engineOpts: { delay: 0 }, onProgress: (p) => { lines.push(p.line); if (p.pct != null) pcts.push(p.pct); } });
  for (const f of Object.values(r.files)) assert.ok(existsSync(f), f);
  assert.match(r.files.full, /localhost_\d+-\d{4}-\d{2}-\d{2}-report\.html$|localhost:\d+-\d{4}-\d{2}-\d{2}-report\.html$/);
  assert.ok(r.files.mini.endsWith('-mini.html')); assert.ok(r.files.json.endsWith('.json'));
  const s = r.summary;
  assert.ok(Number.isInteger(s.scores.overall) && s.scores.overall >= 0 && s.scores.overall <= 100);
  assert.ok(['A', 'B', 'C', 'D', 'F'].includes(s.grade));
  assert.equal(s.pages >= 3, true, 'crawled the test site');
  assert.ok(s.top.length > 0 && s.top.length <= 5);
  assert.ok(s.top.every((i) => i.en && i.ar && i.sev));
  assert.equal(s.psi, null, 'PageSpeed off');
  assert.ok(lines.some((l) => l.startsWith('Opening ')) && lines.includes('Done'));
  assert.equal(pcts.at(-1), 1);
  for (let i = 1; i < pcts.length; i++) assert.ok(pcts[i] >= pcts[i - 1], 'progress never goes back');
  // The key is never written anywhere.
  for (const f of Object.values(r.files)) assert.ok(!readFileSync(f, 'utf8').includes('SECRET-KEY'), 'key leaked into ' + f);
  assert.ok(readFileSync(r.files.mini, 'utf8').includes('wa.me/962794455040'));
  // The WhatsApp summary has no link and no domain.
  assert.ok(!/https?:|wa\.me|localhost|\.com/.test(s.whatsappSummary));
  assert.match(s.whatsappSummary, new RegExp(`النتيجة ${s.scores.overall} من 100`));
  // The Reports screen sees them.
  const rows = listReports(out);
  assert.deepEqual(rows.map((x) => x.type).sort(), ['full', 'mini']);
  assert.equal(rows[0].score, s.scores.overall); assert.equal(rows[0].noSpeed, true); assert.equal(rows[0].scoring, s.scoring); assert.equal(rows[0].scores.tech, s.scores.tech);
  const shared = auditMd(r).md; assert.match(shared, /Speed was not measured and is not in the score/); assert.ok(!shared.includes('undefined'));
});

test('cancel stops the audit with AbortError and writes nothing', async () => {
  const out2 = mkdtempSync(join(tmpdir(), 'seomena-cancel-'));
  const ctrl = new AbortController();
  await assert.rejects(runAuditJob({ url: srv.origin + '/', maxPages: 10, psi: false, outDir: out2, signal: ctrl.signal, engineOpts: { delay: 0 },
    onProgress: (p) => { if (p.line.startsWith('Reading robots')) ctrl.abort(); } }), { name: 'AbortError' });
  assert.equal(existsSync(out2) ? listReports(out2).length : 0, 0);
  rmSync(out2, { recursive: true, force: true });
});

test('progress mapping', () => {
  assert.deepEqual(progressFromLog('Crawling 1–4 of up to 40', 40), { pct: 0, fetched: 0 });
  assert.equal(progressFromLog('Crawling 21–24 of up to 40', 40).pct, 0.4);
  assert.equal(progressFromLog('Checking internal links', 40).pct, 0.85);
  assert.equal(progressFromLog('Done', 40).pct, 1);
  assert.equal(progressFromLog('Reading robots.txt and sitemap', 40), null);
});

test('WhatsApp summary lists three fixes', () => {
  const t = whatsappSummary(72, [{ ar: 'أ' }, { ar: 'ب' }, { ar: 'ج' }, { ar: 'د' }]);
  assert.ok(t.includes('1. أ\n2. ب\n3. ج'));
  assert.ok(!t.includes('د'));
  // It speaks of Google only when Google's own pages say so for all three; without a score or a finding there is nothing to send.
  const google = [{ id: 'title_missing', ar: 'أ' }, { id: 'noindex', ar: 'ب' }, { id: 'lcp_slow', ar: 'ج' }]; const other = [...google.slice(0, 2), { id: 'no_entity_schema', ar: 'ج' }];
  assert.match(whatsappSummary(60, google), /أهم 3 أشياء بتحسّن ظهوركم على جوجل:/); assert.ok(!/جوجل/.test(whatsappSummary(60, other))); assert.match(whatsappSummary(60, other), /أهم الملاحظات على الموقع:/); assert.match(whatsappSummary(90, other.slice(2)), /أهم ملاحظة على الموقع:/);
  assert.equal(whatsappSummary(null, google), ''); assert.equal(whatsappSummary(100, []), '');
  // The texts of some findings name an address. WhatsApp would make a link of it.
  const said = whatsappSummary(40, [{ id: 'hacked', ar: 'روابط لا علاقة لها بالنشاط (pills.example.com)' }, { id: 'canonical_other', ar: 'صفحات تطلب من جوجل عرض صفحة أخرى بدلاً منها (https://clinic.example/)' }, { id: 'canonical_cross', ar: 'وسم canonical يقول لجوجل إن الصفحات الأصلية في staging.clinic.jo وليس في www.clinic.jo' }]);
  assert.ok(!/https?:|www\.|\.jo|\.com|example/.test(said), said); assert.match(said, /بالنشاط\n2\. .* بدلاً منها\n3\. .* في عنوان آخر وليس في عنوان الموقع\n/);
  for (const x of ['عيادة.الاردن', 'xn--mgbb9fbpob.xn--mgbayh7gpa', '185.12.33.4', 'https://clinic.example/a(b)c/']) assert.ok(!/الاردن|xn--|mgbayh7gpa|185|clinic|example|c\//.test(whatsappSummary(80, [{ id: 'x', ar: `يظهر تحذير أمني عند فتح ${x}` }, { id: 'y', ar: `ملف robots.txt يعطي خطأ من الخادم (${x})` }])), x);
  assert.match(whatsappSummary(80, [{ id: 'x', ar: 'ملف robots.txt غير موجود (اختياري)' }, { id: 'y', ar: 'روابط معطلة (8+)' }, { id: 'z', ar: 'لا توجد خريطة sitemap.xml' }]), /robots\.txt غير موجود \(اختياري\)\n2\. روابط معطلة \(8\+\)\n3\. .*sitemap\.xml/);
});
