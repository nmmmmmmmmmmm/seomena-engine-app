// Electron smoke test with Playwright _electron. On Linux it re-runs itself under xvfb.
//   node test/e2e/run-e2e.mjs                 smoke test
//   node test/e2e/run-e2e.mjs --screenshots   also saves screenshots to docs/screenshots/
import { _electron as electron } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from '../helpers/static-server.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHOTS = process.argv.includes('--screenshots');

if (process.platform === 'linux' && !process.env.DISPLAY) {
  const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1440x960x24', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}

const fx = JSON.parse(readFileSync(join(root, 'fixtures/lead-openers.json'), 'utf8'));
const tmp = mkdtempSync(join(tmpdir(), 'seomena-e2e-'));
const userData = join(tmp, 'userData'); const documents = join(tmp, 'Documents');
mkdirSync(userData, { recursive: true }); mkdirSync(documents, { recursive: true });
const shotDir = join(root, 'docs', 'screenshots'); if (SHOTS) mkdirSync(shotDir, { recursive: true });

let failures = 0;
const check = (cond, msg) => { if (cond) console.log('  ok  ' + msg); else { failures++; console.log('  FAIL ' + msg); } };

const site = await startStaticServer(join(root, 'test/fixtures/site'));
// SEOMENA_E2E_EXE=path/to/packaged/app runs the same checks against a packaged build.
const exe = process.env.SEOMENA_E2E_EXE || '';
const args = exe ? [] : [root];
if (process.platform === 'linux') args.push('--no-sandbox', '--password-store=basic');
const env = { ...process.env, SEOMENA_USER_DATA: userData, SEOMENA_DOCUMENTS: documents, SEOMENA_HIDDEN: '', SEOMENA_TEST_KEYSTORE: 'basic' };
delete env.NODE_OPTIONS;
const app = await electron.launch(exe ? { executablePath: exe, args, env } : { args, env });
const errors = [];
try {
  // Stub shell.openExternal so the test never opens a browser or WhatsApp; record what would open.
  await app.evaluate(({ shell }) => { globalThis.__opened = []; shell.openExternal = async (u) => { globalThis.__opened.push(u); }; });
  const win = await app.firstWindow();
  win.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  win.on('pageerror', (e) => errors.push(String(e)));
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setContentSize(1280, 860); });
  await win.waitForSelector('#nav button.active');
  const shot = async (name) => { if (SHOTS) { await win.evaluate(() => document.getElementById('toast').classList.remove('show')); await win.waitForTimeout(300); await win.screenshot({ path: join(shotDir, name + '.png') }); } };

  console.log('Window');
  check(await win.title() === 'SEO MENA Engine', 'title is "SEO MENA Engine"');
  const sec = await app.evaluate(({ BrowserWindow }) => { const p = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(); return { ci: p.contextIsolation, sb: p.sandbox, ni: p.nodeIntegration }; });
  check(sec.ci === true && sec.sb === true && !sec.ni, 'contextIsolation, sandbox, no nodeIntegration');
  check(await win.evaluate(() => typeof require === 'undefined' && typeof process === 'undefined'), 'no Node in the renderer');
  const font = await win.evaluate(async () => { await document.fonts.load('16px "Readex Pro"', 'سيو مينا'); await document.fonts.load('16px "Readex Pro"', 'SEO'); return document.fonts.check('16px "Readex Pro"', 'سيو') && document.fonts.check('16px "Readex Pro"', 'SEO'); });
  check(font, 'Readex Pro loaded (Arabic and Latin)');

  console.log('Screens');
  for (const s of ['audit', 'lead', 'geo', 'toolbox', 'visibility', 'reports', 'settings']) {
    await win.click(`#nav button[data-screen="${s}"]`);
    await win.waitForSelector(`#screen-${s}:not([hidden])`);
    const h = await win.textContent(`#screen-${s} h1`);
    check(!!h && h.length > 2, `${s} renders ("${h}")`);
  }

  console.log('Settings');
  await win.click('#nav button[data-screen="settings"]');
  await win.waitForSelector('#k-psi');
  await shot('settings-empty');
  await win.fill('#k-psi', 'AIzaSyFAKE-test-key-0000wxyz');
  await win.click('#k-psi ~ .btns .btn.primary');
  await win.waitForSelector('.key-row .state.set');
  check((await win.textContent('.key-row .state.set')).includes('wxyz'), 'saved key shows only the last 4');
  check(!(await win.content()).includes('AIzaSyFAKE'), 'full key never reaches the page');
  const kb = join(userData, 'keys.bin');
  check(existsSync(kb) && !readFileSync(kb).toString('latin1').includes('AIzaSyFAKE'), 'keys.bin is encrypted');
  check(!readFileSync(join(userData, 'settings.json'), 'utf8').includes('AIzaSyFAKE'), 'settings.json has no key');
  await shot('settings');
  // Run audits without PageSpeed so the test never calls Google.
  await win.uncheck('#s-psi'); await win.click('#s-form button[type=submit]'); await win.waitForTimeout(200);

  console.log('Audit');
  await win.click('#nav button[data-screen="audit"]');
  await win.fill('#a-site', '');
  await shot('audit');
  await win.fill('#a-site', site.origin + '/');
  await win.fill('#a-max', '10');
  await win.click('#a-run');
  await win.waitForSelector('#a-progress-card:not([hidden])');
  check(await win.isDisabled('#a-run'), 'Run is disabled while running');
  await win.waitForSelector('#a-result:not([hidden])', { timeout: 120000 });
  check(/^\d+$/.test((await win.textContent('#r-score .n')).trim()), 'result card shows the score');
  check((await win.$$('#r-cats .cat')).length === 7, 'seven category scores');
  check((await win.$$('#r-fixes li')).length > 0, 'top fixes listed');
  check((await win.textContent('#a-log')).includes('Done'), 'live log ends with Done');
  check(!(await win.isDisabled('#a-run')), 'Run is enabled again');
  await shot('audit-result');
  await win.click('#r-full');
  await win.waitForTimeout(800);
  const views = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ url: w.webContents.getURL(), js: w.webContents.getLastWebPreferences().javascript, preload: !!w.webContents.getLastWebPreferences().preload })));
  const viewerInfo = views.find((v) => v.url.endsWith('-report.html'));
  check(!!viewerInfo, 'full report opens in the viewer window');
  check(viewerInfo && viewerInfo.js === false && !viewerInfo.preload, 'viewer has JavaScript off and no preload');
  if (SHOTS) {
    const viewer = app.windows().find((w) => w !== win);
    if (viewer) { await viewer.setViewportSize({ width: 1100, height: 800 }).catch(() => {}); await viewer.waitForTimeout(500); await viewer.screenshot({ path: join(shotDir, 'report-viewer.png') }); }
  }
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().endsWith('.html') && !w.webContents.getURL().endsWith('index.html')) w.close(); });

  console.log('Reports');
  await win.click('#nav button[data-screen="reports"]');
  await win.waitForSelector('#rep-rows tr td .btn');
  const rows = await win.$$eval('#rep-rows tr', (trs) => trs.map((t) => t.textContent));
  check(rows.length === 2 && rows.some((r) => r.includes('Full')) && rows.some((r) => r.includes('Mini')), 'full and mini reports listed');
  await shot('reports');

  console.log('Lead check');
  await win.click('#nav button[data-screen="lead"]');
  await shot('lead-empty');
  const c = fx.cases.find((x) => x.id === 'lead-01'); const i = c.input;
  await win.fill('#l-paste', 'شركة النجمة لنقل الأثاث\n4.8\n(6)\nشركة نقل أثاث · XVP8+VMR، عمّان\nمفتوح ⋅ يغلق 10 م\n07 9833 5584');
  await win.click('#l-parse');
  await win.waitForTimeout(200);
  check(await win.inputValue('#l-name') === i.name, 'parser filled the business name');
  check(await win.inputValue('#l-code') === 'XVP8+VMR' && await win.inputValue('#l-issue') === 'pluscode', 'parser found the plus code issue');
  check(await win.inputValue('#l-phone') === '962798335584', 'parser normalised the phone');
  await win.fill('#l-query', i.query);
  await win.fill('#l-rank', String(i.rank));
  await win.fill('#l-leader', String(i.leaderReviews));
  await win.selectOption('#l-leader-label', i.leaderLabel);
  await win.selectOption('#l-leader-verb', i.leaderVerb);
  await win.waitForFunction(() => document.getElementById('l-opener').value.length > 50);
  const opener = await win.inputValue('#l-opener');
  check(opener === c.expectedOpener, 'Lead check produces the lead-01 fixture text exactly');
  check(await win.getAttribute('#l-opener', 'dir') === 'rtl', 'opener box is right-to-left');
  check((await win.$$('#l-warn li')).length === 0, 'no red warnings on the fixture opener');
  check((await win.inputValue('#l-steps')).endsWith(fx.offerLine), 'three steps end with the 39 JOD offer line');
  check((await win.inputValue('#l-price')).includes('39 دينار'), 'price answer shown');
  await win.click('#l-wa');
  await win.waitForTimeout(200);
  const opened = await app.evaluate(() => globalThis.__opened);
  check(opened.length === 1 && opened[0] === 'https://wa.me/962798335584?text=' + encodeURIComponent(c.expectedOpener), 'Open in WhatsApp opens the wa.me link only');
  await win.click('#l-save');
  await win.waitForSelector('#l-log tr select');
  check(existsSync(join(documents, 'SEO MENA Engine', 'reports', 'leads.csv')), 'leads.csv written in the reports folder');
  await win.selectOption('#l-log tr select', 'sent');
  await win.waitForTimeout(200);
  check((await win.textContent('#l-sent-today')).startsWith('1 sent'), 'daily sent counter');
  await shot('lead-check');
  await win.evaluate(() => document.querySelector('#l-log').scrollIntoView());
  await shot('lead-log');

  console.log('Console');
  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  failures++; console.log('  FAIL ' + (e && e.stack || e));
} finally {
  await app.close().catch(() => {});
  await site.close();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} E2E CHECK(S) FAILED` : '\nALL E2E CHECKS PASSED');
process.exit(failures ? 1 : 0);
