// Electron smoke test with Playwright _electron. On Linux it re-runs itself under xvfb.
//   node test/e2e/run-e2e.mjs                 smoke test
//   node test/e2e/run-e2e.mjs --screenshots   also saves screenshots to docs/screenshots/
//   node test/e2e/run-e2e.mjs --packaged      runs against the packaged app in dist/
import { _electron as electron } from 'playwright-core';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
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
// A desktop with a "website" folder, like the laptop: the Claude sync folder defaults to <desktop>/website/claude-sync.
const desktop = join(tmp, 'Desktop'); mkdirSync(join(desktop, 'website'), { recursive: true }); const syncDir = join(desktop, 'website', 'claude-sync');
mkdirSync(userData, { recursive: true }); mkdirSync(documents, { recursive: true });
const shotDir = join(root, 'docs', 'screenshots'); if (SHOTS) mkdirSync(shotDir, { recursive: true });

let failures = 0;
const check = (cond, msg) => { if (cond) console.log('  ok  ' + msg); else { failures++; console.log('  FAIL ' + msg); } };

const site = await startStaticServer(join(root, 'test/fixtures/site'));
const geoSite = await startStaticServer(join(root, 'engine/test/fixtures'));
// The toolbox fixture server refuses ClaudeBot, like a firewall rule would.
const stClient = await startStaticServer(join(root, 'test/fixtures/strategy/client'));
const stCompA = await startStaticServer(join(root, 'test/fixtures/strategy/compa'));
const stCompB = await startStaticServer(join(root, 'test/fixtures/strategy/compb'));
const toolsSite = await startStaticServer(join(root, 'test/fixtures/tools-site'), { onRequest: (req, res) => { if (/ClaudeBot/.test(req.headers['user-agent'] || '')) { res.writeHead(403); res.end('Forbidden'); return true; } return false; } });
// SEOMENA_E2E_EXE=path/to/packaged/app, or --packaged (after npm run pack:linux / npm run dist), runs the same checks against a packaged build.
const PACKAGED = { linux: 'dist/linux-unpacked/seomena-engine-app', win32: 'dist/win-unpacked/SEO MENA Engine.exe' };
const exe = process.env.SEOMENA_E2E_EXE || (process.argv.includes('--packaged') && PACKAGED[process.platform] ? join(root, PACKAGED[process.platform]) : '');
if (exe && !existsSync(exe)) { console.log('Packaged app not found: ' + exe + '\nBuild it first (npm run pack:linux on Linux, npm run dist on Windows).'); process.exit(1); }
if (exe) console.log('Testing the packaged app: ' + exe);
const args = exe ? [] : [root];
if (process.platform === 'linux') args.push('--no-sandbox', '--password-store=basic');
const env = { ...process.env, SEOMENA_USER_DATA: userData, SEOMENA_DOCUMENTS: documents, SEOMENA_DESKTOP: desktop, SEOMENA_HIDDEN: '', SEOMENA_TEST_KEYSTORE: 'basic', SEOMENA_SUGGEST_DELAY_MS: '0' };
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
  const dupIds = await win.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((x) => x.id); return [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))]; });
  check(dupIds.length === 0, 'no duplicate element ids' + (dupIds.length ? ': ' + dupIds.join(', ') : ''));
  const font = await win.evaluate(async () => { await document.fonts.load('16px "Readex Pro"', 'سيو مينا'); await document.fonts.load('16px "Readex Pro"', 'SEO'); return document.fonts.check('16px "Readex Pro"', 'سيو') && document.fonts.check('16px "Readex Pro"', 'SEO'); });
  check(font, 'Readex Pro loaded (Arabic and Latin)');

  console.log('Screens');
  check(await win.isVisible('#screen-home'), 'the app opens on Home');
  check((await win.$$('#nav .nav-group')).length === 5, 'sidebar grouped: Research, Write, Check, Sell, Library');
  for (const s of ['home', 'strategy', 'keywords', 'content', 'geolab', 'audit', 'geo', 'visibility', 'gsc', 'lead', 'reports', 'toolbox', 'settings']) {
    await win.click(`#nav button[data-screen="${s}"]`);
    await win.waitForSelector(`#screen-${s}:not([hidden])`);
    await win.waitForSelector(`#screen-${s} h1`);
    const h = await win.textContent(`#screen-${s} h1`);
    check(!!h && h.length > 2, `${s} renders ("${h}")`);
  }

  console.log('Shortcuts and About');
  await win.click('#nav button[data-screen="audit"]');
  await win.keyboard.press('Control+7');
  await win.waitForSelector('#screen-geo:not([hidden])');
  check(await win.getAttribute('#nav button[data-screen="geo"]', 'title') === 'Ctrl+7', 'Ctrl+7 opens GEO check (sidebar order, shown as a tooltip)');
  await win.keyboard.press('Control+1');
  await win.waitForSelector('#screen-home:not([hidden])');
  check(true, 'Ctrl+1 opens Home');
  await win.click('#nav button[data-screen="settings"]');
  await win.waitForSelector('#screen-settings:not([hidden])');
  await app.evaluate(({ dialog }) => { globalThis.__boxes = []; dialog.showMessageBox = async (w, o) => { globalThis.__boxes.push(o || w); return { response: 0 }; }; });
  await win.click('#about');
  await win.waitForTimeout(200);
  const box = (await app.evaluate(() => globalThis.__boxes))[0] || {};
  check(/App version \d+\.\d+\.\d+/.test(box.detail || '') && /Engine version/.test(box.detail) && /seo-mena\.com/.test(box.detail), 'About shows app and engine versions and seo-mena.com');
  check(await win.inputValue('#s-runs') === '3', 'default runs per question in Settings');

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
  check((await win.textContent('#r-nospeed')).includes('do not compare it with a score that has speed'), 'the result says that speed is not in the score');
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

  console.log('Off the website');
  {
    const dirSite = await startStaticServer(join(root, 'test/fixtures/directory')); const at = (o) => o.replace('localhost', '127.0.0.1');
    await win.waitForSelector('#o-card:not([hidden])');
    check((await win.textContent('#o-for')).includes('localhost'), 'the card names the audited website');
    check(await win.isDisabled('#o-pack') && (await win.textContent('#o-pack-note')).includes('Serper key'), 'the map box needs the Serper key');
    const scoreBefore = (await win.textContent('#r-score .n')).trim();
    await win.fill('#o-names', 'عيادة الاختبار\nTest Clinic');
    for (const [k, v] of [['found', 'yes'], ['claimed', 'no'], ['hours', 'yes'], ['replies', 'no']]) await win.selectOption('#o-' + k, v);
    for (const [k, v] of [['name', 'Test Clinic'], ['category', 'Dental clinic'], ['phone', '079 000 0000'], ['website', 'https://www.instagram.com/test'], ['count', '٤١'], ['rating', '9']]) await win.fill('#o-' + k, v);
    await win.fill('#o-rivals', 'A | 4.7 | 300\nB | 4.8 | 120');
    await win.click('#o-save'); await win.waitForSelector('#o-error:not([hidden])');
    check((await win.textContent('#o-error')).includes('from 1 to 5') && await win.inputValue('#o-name') === 'Test Clinic', 'a wrong rating is refused and nothing typed is lost');
    await win.fill('#o-rating', '4.6');
    await win.selectOption('#o-listings tr:first-child .o-l-state', 'missing');
    await win.fill('#o-listings tr:last-child .o-l-name', 'Test directory'); await win.selectOption('#o-listings tr:last-child .o-l-state', 'listed'); await win.fill('#o-listings tr:last-child .o-l-url', at(dirSite.origin) + '/listing.html');
    await win.click('#o-read');
    await win.waitForSelector('#o-summary');
    check(/[1-9]\d* to fix, \d+ OK/.test(await win.textContent('#o-summary')), 'the findings are counted');
    const lines = await win.textContent('#o-result');
    check(['Nobody has claimed the profile', 'social media page', 'Google reviews: 41; the middle of 2 competitors is 210', 'The same phone number on the profile and the website', 'Photos on the profile'].every((t) => lines.includes(t)), 'typed facts become findings, empty fields stay "not measured"');
    check((await win.textContent('#o-listings')).includes('name found') && lines.includes('Test directory'), 'the directory page was read and compared');
    check((await win.textContent('#r-score .n')).trim() === scoreBefore, 'the website score does not change');
    const dir = join(documents, 'SEO MENA Engine', 'reports'); const full = readdirSync(dir).find((f) => f.endsWith('-report.html')); const mini = readdirSync(dir).find((f) => f.endsWith('-mini.html'));
    check(['Nobody has claimed the profile', 'لا أحد يدير الملف', 'Not measured', 'answer/7091'].every((t) => readFileSync(join(dir, full), 'utf8').includes(t)) && readFileSync(join(dir, mini), 'utf8').includes('Nobody has claimed the profile'), 'both reports have the section');
    check(existsSync(join(dir, 'offsite')) && !readdirSync(join(desktop, 'website', 'claude-sync', 'outbox')).some((f) => /79\s?0?00\s?0000|790000000/.test(readFileSync(join(desktop, 'website', 'claude-sync', 'outbox', f), 'utf8'))), 'the facts stay in the reports folder, no phone number in the sync folder');
    await win.evaluate(() => document.getElementById('o-card').scrollIntoView({ block: 'start' })); await win.waitForTimeout(150); await shot('audit-offsite');
    await win.click('#nav button[data-screen="reports"]'); await win.waitForSelector('#rep-rows tr td .btn');
    await win.click('#rep-rows .btn:has-text("Off the website")'); await win.waitForSelector('#screen-audit:not([hidden]) #o-card:not([hidden])'); await win.waitForTimeout(200);
    check(await win.inputValue('#o-count') === '41' && await win.inputValue('#o-names') === 'عيادة الاختبار\nTest Clinic', 'opened again from Reports with the saved facts');
    await dirSite.close();
  }

  console.log('Reports');
  await win.click('#nav button[data-screen="reports"]');
  await win.waitForSelector('#rep-rows tr td .btn');
  const rows = await win.$$eval('#rep-rows tr', (trs) => trs.map((t) => t.textContent));
  check(rows.length === 2 && rows.some((r) => r.includes('Full')) && rows.some((r) => r.includes('Mini')), 'full and mini reports listed');
  check(rows.every((r) => r.includes('no speed')), 'a score without speed is marked in the list');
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
  // The line for the Telegram bot: what the form shows, plus what was ticked after looking at the page.
  const before = await win.inputValue('#l-notes');
  await win.click('#l-saw [data-saw="services"]'); await win.click('#l-saw [data-saw="hours"]');
  await win.waitForFunction(() => /\u062e\u062f\u0645\u0627\u062a.*\u062f\u0648\u0627\u0645|\u062f\u0648\u0627\u0645.*\u062e\u062f\u0645\u0627\u062a/.test(document.getElementById('l-notes').value));
  const nl = await win.inputValue('#l-notes');
  check(/^\/notes [^|\n]+ \| [^|\n]+ \| \d* \| [^|\n]+$/.test(nl) && nl.length > before.length && await win.isEnabled('#l-copy-notes'), `lead check: the notes line for the bot [${nl}]`);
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

  // Dialogs are stubbed: the next open dialog returns `open`, the next save dialog returns `save`.
  const stubDialogs = (open, save) => app.evaluate(({ dialog }, [o, sv]) => {
    dialog.showOpenDialog = async () => (o ? { canceled: false, filePaths: [o] } : { canceled: true, filePaths: [] });
    dialog.showSaveDialog = async () => (sv ? { canceled: false, filePath: sv } : { canceled: true });
  }, [open, save]);

  console.log('GEO check');
  await win.click('#nav button[data-screen="geo"]');
  await shot('geo-empty');
  await win.fill('#g-url', geoSite.origin + '/geo-good.html');
  await win.click('#g-run');
  await win.waitForSelector('#g-result:not([hidden]) #g-verdict.ok');
  check(/^0\.\d\d$|^1\.00$/.test((await win.textContent('#g-score .n')).trim()), 'GEO score shown as G (0 to 1)');
  check((await win.textContent('#g-meta')).startsWith('16 of 16') || /^1[2-6] of 16/.test(await win.textContent('#g-meta')), 'pillars hit shown');
  check((await win.$$('#g-pillars tr')).length === 16, '16 pillars in the table');
  check((await win.$$('#g-rules li')).length === 14, '14 AutoGEO rules');
  check((await win.$$('#g-metrics dt')).length >= 8, 'GEO method metrics listed');
  check((await win.textContent('#g-risks')).includes('No manipulation risks'), 'good page has no risks');
  await win.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  await shot('geo-good');
  await win.fill('#g-url', geoSite.origin + '/geo-bad.html');
  await win.click('#g-run');
  await win.waitForSelector('#g-verdict.warn');
  check((await win.textContent('#g-verdict')).includes('Below the GEO-16 bar'), 'bad page is below the bar');
  check((await win.$$('#g-risks .sev.critical')).length > 0, 'prompt-injection risk shown as critical');
  check((await win.$$('#g-fixes li')).length > 0, 'fixes listed');
  check(await win.getAttribute('#g-risks .sample', 'dir') === 'auto', 'risk samples keep their own direction');
  await win.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  await shot('geo-bad');
  await win.evaluate(() => document.querySelector('#g-risks').scrollIntoView());
  await shot('geo-bad-risks');
  await stubDialogs(join(root, 'engine/test/fixtures/geo-good.html'), join(tmp, 'export', 'geo.json'));
  mkdirSync(join(tmp, 'export'), { recursive: true });
  await win.click('#g-file');
  await win.waitForSelector('#g-verdict.ok');
  check((await win.textContent('#g-target')) === 'geo-good.html', 'Open .html file checks the local file');
  await win.click('#g-export');
  await win.waitForTimeout(400);
  const gj = join(tmp, 'export', 'geo.json');
  check(existsSync(gj) && JSON.parse(readFileSync(gj, 'utf8')).pillarsHit === '16/16', 'Export JSON writes the engine result');

  // From here on, autocomplete, Google Trends and the Anthropic API are faked in the main process (local sites stay real).
  await app.evaluate((_e, file) => { const req = process.getBuiltinModule('module').createRequire(file); const m = req(file); globalThis.__fakeNet = m.makeFakeFetch(globalThis.fetch); globalThis.fetch = globalThis.__fakeNet; }, join(root, 'test/helpers/fake-net.cjs'));

  console.log('Toolbox');
  const tool = async (t) => { await win.click(`#tb-nav button[data-tool="${t}"]`); await win.waitForSelector(`#tool-${t}:not([hidden])`); };
  await win.click('#nav button[data-screen="keywords"]');
  await win.click('#kw-nav button[data-kw="ideas"]');
  await win.waitForSelector('#tool-ideas:not([hidden])');
  await win.fill('#t-ideas-seed', 'تبييض الاسنان');
  await win.click('#t-ideas-form button[type=submit]');
  await win.waitForSelector('#t-ideas-out table', { timeout: 60000 });
  const ideasText = await win.textContent('#t-ideas-out');
  check((await win.$$('#t-ideas-out tbody tr')).length > 5 && ideasText.includes('اسعار تبييض الاسنان'), 'Keyword ideas: autocomplete ideas listed');
  check(ideasText.includes('Buy / price') && ideasText.includes('Jobs'), 'Keyword ideas: intent labels');
  await shot('toolbox-keyword-ideas');
  await win.click('#kw-nav button[data-kw="trending"]');
  await win.waitForSelector('#tool-trending:not([hidden])');
  await win.click('#t-trending-form button[type=submit]');
  await win.waitForSelector('#t-trending-out table');
  check((await win.textContent('#t-trending-out')).includes('تبييض الاسنان بالفحم'), 'Trending now: trending searches with traffic');
  await shot('toolbox-trending');
  await win.click('#nav button[data-screen="toolbox"]');
  await tool('robots');
  check((await win.$$('#t-robots-ua option')).length >= 10, 'robots tester lists crawlers');
  await win.fill('#t-robots-url', toolsSite.origin + '/private/page.html');
  await win.selectOption('#t-robots-ua', '*');
  await win.click('#t-robots-form button[type=submit]');
  await win.waitForSelector('#t-robots-out .note');
  check((await win.textContent('#t-robots-out')).includes('Blocked') && (await win.textContent('#t-robots-out')).includes('Disallow: /private/'), 'robots: blocked, with the rule that decides');
  await shot('toolbox-robots');

  await tool('aibots');
  await win.fill('#t-aibots-url', toolsSite.origin + '/');
  await win.click('#t-aibots-form button[type=submit]');
  await win.waitForSelector('#t-aibots-out table');
  const aiText = await win.textContent('#t-aibots-out');
  check((await win.$$('#t-aibots-out tbody tr')).length === 11 && aiText.includes('blocked by robots.txt') && aiText.includes('blocked by server (403)'), 'AI bots: robots and server blocks shown');
  await shot('toolbox-aibots');

  await tool('serp');
  await win.fill('#t-serp-src', toolsSite.origin + '/');
  await win.click('#t-serp-read button[type=submit]');
  await win.waitForSelector('#t-serp-out .serp-title');
  check(await win.inputValue('#t-serp-title') === 'Tools Test Clinic | Dentist in Amman', 'SERP: title read from the page');
  await win.fill('#t-serp-title', 'Dentist in Amman for implants, whitening, braces and children: book a same-day visit with our team');
  await win.waitForFunction(() => /will be cut/.test(document.getElementById('t-serp-out').textContent));
  check((await win.textContent('#t-serp-out .serp.desktop .serp-title')).endsWith('…'), 'SERP: long title is cut in the preview');
  await shot('toolbox-serp');

  await tool('schema');
  await win.waitForSelector('#t-schema-snippet');
  check((await win.textContent('#t-schema-snippet')).startsWith('<script type="application/ld+json">'), 'schema: JSON-LD block from the template');
  await win.fill('#t-schema-json', '{"name": "Clinic"}');
  await win.waitForFunction(() => /Missing required: address/.test(document.getElementById('t-schema-out').textContent));
  check(true, 'schema: missing required fields listed');
  await win.click('#t-schema-reset');
  await win.waitForFunction(() => /All required fields/.test(document.getElementById('t-schema-out').textContent));
  await shot('toolbox-schema');

  await tool('review');
  check((await win.textContent('#t-review-key')).includes('No Places key'), 'review: says the Places key is missing');
  await win.fill('#t-review-id', 'ChIJN1t_tDeuEmsRUsoyG83frY4');
  await win.click('#t-review-form button[type=submit]');
  await win.waitForSelector('#t-review-out table');
  const rl = 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4';
  check((await win.textContent('#t-review-out')).includes(rl), 'review: link from the Place ID');
  await win.click('#t-review-out button:has-text("Open")');
  await win.waitForTimeout(200);
  check((await app.evaluate(() => globalThis.__opened)).includes(rl), 'review: Open goes to the default browser');
  await shot('toolbox-review');

  await tool('sitemap');
  await stubDialogs(join(root, 'test/fixtures/urls.csv'), join(tmp, 'export', 'sitemap.xml'));
  await win.click('#t-sitemap-open');
  await win.waitForSelector('#t-sitemap-save');
  check((await win.textContent('#t-sitemap-out .note')).startsWith('3 URLs'), 'sitemap: 3 URLs from the CSV file');
  await win.click('#t-sitemap-save');
  await win.waitForTimeout(400);
  const sx = join(tmp, 'export', 'sitemap.xml');
  check(existsSync(sx) && readFileSync(sx, 'utf8').includes('<urlset') && readFileSync(sx, 'utf8').includes('&amp;b=2'), 'sitemap: saved sitemap.xml');
  await shot('toolbox-sitemap');

  await tool('hreflang');
  await win.fill('#t-hreflang-url', toolsSite.origin + '/blog/');
  await win.click('#t-hreflang-form button[type=submit]');
  await win.waitForSelector('#t-hreflang-out .problems');
  check((await win.textContent('#t-hreflang-out')).includes('Invalid code "english"'), 'hreflang: problems listed');
  await shot('toolbox-hreflang');

  await tool('compare');
  await win.fill('#t-compare-url', toolsSite.origin + '/');
  await win.click('#t-compare-form button[type=submit]');
  await win.waitForSelector('#t-compare-out table');
  check((await win.$$('#t-compare-out tbody tr')).length === 7 && (await win.textContent('#t-compare-out')).includes('None. Every agent'), 'compare: 7 fetches, no differences');
  await shot('toolbox-compare');

  await tool('rss');
  await win.fill('#t-rss-url', toolsSite.origin + '/feed.xml');
  await win.click('#t-rss-form button[type=submit]');
  await win.waitForSelector('#t-rss-out table');
  check((await win.textContent('#t-rss-out')).includes('تبييض الأسنان'), 'RSS: Arabic item title shown');
  await shot('toolbox-rss');

  await tool('kg');
  await win.fill('#t-kg-q', 'SEO MENA');
  await win.click('#t-kg-form button[type=submit]');
  await win.waitForSelector('#t-kg-error:not([hidden])');
  check((await win.textContent('#t-kg-error')).includes('needs a key'), 'Knowledge Graph: asks for the key, no call made');
  await shot('toolbox-kg');

  await tool('updates');
  check((await win.$$('#t-updates-out .link-list li')).length === 2, 'algorithm update links listed');
  await win.click('#t-updates-out .link-list button');
  await win.waitForTimeout(200);
  check((await app.evaluate(() => globalThis.__opened)).some((u) => u.startsWith('https://status.search.google.com')), 'update link opens in the browser');
  await shot('toolbox-updates');

  console.log('AI visibility');
  // Fake OpenAI and Perplexity in the main process; any other AI API call fails the test. Keys are fake.
  await app.evaluate(() => {
    const real = globalThis.fetch; globalThis.__ai = [];
    globalThis.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.startsWith('https://api.openai.com/') || u.startsWith('https://api.perplexity.ai/')) {
        globalThis.__ai.push({ u, auth: !!(init.headers && init.headers.authorization) });
        await new Promise((ok) => setTimeout(ok, 60));
        const body = u.includes('openai')
          ? { output: [{ type: 'message', content: [{ type: 'output_text', text: 'سيو مينا is a good choice in Amman. Others: Rank Pro.', annotations: [{ type: 'url_citation', url: 'https://seo-mena.com/' }] }] }] }
          : { model: 'perplexity/sonar', output: [{ type: 'search_results', results: [{ id: 1, url: 'https://directory.example/amman-seo', title: 'Directory', snippet: '' }] }, { type: 'message', content: [{ type: 'output_text', text: 'Rank Pro is popular [1].' }] }] };
        return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (/generativelanguage|anthropic\.com/.test(u)) throw new Error('unexpected AI call');
      return real(url, init);
    };
  });
  const FAKE_OPENAI = 'sk-FAKE-e2e-openai-0000abcd'; const FAKE_PPLX = 'pplx-FAKE-e2e-0000efgh';
  await win.evaluate(async ([a, b]) => { await window.api.settings.setKey('openai', a); await window.api.settings.setKey('perplexity', b); }, [FAKE_OPENAI, FAKE_PPLX]);
  await win.click('#nav button[data-screen="visibility"]');
  await win.waitForSelector('#v-engines input[value="openai"]');
  check(!(await win.isDisabled('#v-engines input[value="openai"]')) && await win.isChecked('#v-engines input[value="perplexity"]'), 'engines with keys are on');
  check(await win.isDisabled('#v-engines input[value="gemini"]') && (await win.textContent('#v-engines')).includes('Add the Anthropic key in Settings'), 'engines without keys are off, with "add key in Settings"');
  await shot('visibility-empty');
  await win.fill('#v-brand', 'سيو مينا');
  await win.fill('#v-domain', 'seo-mena.com');
  await win.fill('#v-aliases', 'SEO MENA');
  await win.fill('#v-comps', 'Rank Pro | رانك برو');
  await win.fill('#v-questions', 'ما أفضل شركة سيو في عمّان؟\nBest SEO agency in Amman?');
  await win.fill('#v-runs', '2');
  check((await win.textContent('#v-estimate')).startsWith('8 calls: 2 questions × 2 engines × 2 runs'), 'call count shown before running');
  check(await win.getAttribute('#v-questions', 'dir') === 'auto' && await win.getAttribute('#v-brand', 'dir') === 'auto', 'Arabic fields keep their own direction');
  await win.click('#v-save');
  await win.waitForSelector('#v-saved option[value="سيو_مينا"]', { state: 'attached' });
  check(existsSync(join(documents, 'SEO MENA Engine', 'reports', 'visibility-configs', 'سيو_مينا.json')), 'client saved in reports/visibility-configs');
  await shot('visibility-form');
  await win.click('#v-run');
  await win.waitForSelector('#v-progress-card:not([hidden])');
  check(await win.isDisabled('#v-run'), 'Run is disabled while running');
  await win.waitForSelector('#v-result:not([hidden])', { timeout: 60000 });
  check((await win.textContent('#v-tiles .tile.main .v')).trim() === '50%', 'mention rate shown (named by ChatGPT, not by Perplexity)');
  check((await win.textContent('#v-r-gaps')).includes('directory.example'), 'gap sources listed');
  check((await win.textContent('#v-r-engines')).includes('perplexity/sonar') && (await win.textContent('#v-r-engines')).includes('gpt-6-luna'), 'each engine row names the model that answered');
  check((await win.textContent('#v-tiles')).includes('95%'), '95% interval shown');
  check((await win.$$('#v-r-engines tbody tr')).length === 2 && (await win.$$('#v-r-prompts tbody tr')).length === 2, 'per-engine and per-question tables');
  check((await win.textContent('#v-r-cited')).includes('directory.example'), 'cited sites listed');
  const ai = await app.evaluate(() => globalThis.__ai);
  check(ai.length === 8 && ai.every((x) => x.auth), '8 calls, keys sent to the APIs only in headers');
  const repDir = join(documents, 'SEO MENA Engine', 'reports');
  const visFiles = readdirSync(repDir).filter((f) => f.includes('-ai-visibility-'));
  check(visFiles.some((f) => f.endsWith('.html')) && visFiles.some((f) => f.endsWith('.json')), 'HTML and JSON report written');
  check(visFiles.every((f) => { const t = readFileSync(join(repDir, f), 'utf8'); return !t.includes(FAKE_OPENAI) && !t.includes(FAKE_PPLX); }), 'no key in the report files');
  check(!(await win.content()).includes(FAKE_OPENAI), 'no key in the page');
  await win.evaluate(() => { document.getElementById('main').scrollTop = document.getElementById('v-result').offsetTop - 16; });
  await shot('visibility-result');
  await win.click('#v-open');
  await win.waitForTimeout(800);
  const vv = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ url: decodeURIComponent(w.webContents.getURL()), js: w.webContents.getLastWebPreferences().javascript })));
  check(vv.some((v) => v.url.includes('-ai-visibility-') && v.js === false), 'visibility report opens in the viewer');
  if (SHOTS) {
    const viewer = app.windows().find((w) => w !== win);
    if (viewer) { await viewer.setViewportSize({ width: 1100, height: 800 }).catch(() => {}); await viewer.waitForTimeout(500); await viewer.screenshot({ path: join(shotDir, 'visibility-report.png') }); }
  }
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().endsWith('.html') && !w.webContents.getURL().endsWith('index.html')) w.close(); });
  // Cancel a second run.
  await win.click('#v-run');
  await win.waitForSelector('#v-cancel:not([hidden])');
  await win.waitForTimeout(150);
  await win.click('#v-cancel');
  await win.waitForFunction(() => document.getElementById('v-status').textContent === 'Cancelled', null, { timeout: 15000 });
  check(!(await win.isDisabled('#v-run')), 'cancel stops the run and enables Run again');
  // Load and delete the saved client (Recycle Bin and confirm are stubbed).
  await win.fill('#v-brand', '');
  await win.click('#v-load');
  await win.waitForFunction(() => document.getElementById('v-brand').value === 'سيو مينا');
  check((await win.inputValue('#v-comps')) === 'Rank Pro | رانك برو', 'Load fills the form from the saved client');
  await app.evaluate(({ dialog, shell }) => { globalThis.__trashed = []; dialog.showMessageBox = async () => ({ response: 0 }); shell.trashItem = async (p) => { globalThis.__trashed.push(p); }; });
  await win.click('#v-delete');
  await win.waitForTimeout(300);
  check((await app.evaluate(() => globalThis.__trashed)).some((p) => p.endsWith('سيو_مينا.json')), 'Delete moves the saved client to the Recycle Bin');
  await win.click('#nav button[data-screen="reports"]');
  await win.waitForSelector('#rep-rows tr td .btn');
  check((await win.textContent('#rep-rows')).includes('AI visibility'), 'Reports lists the AI visibility report');

  console.log('Client strategy');
  const FAKE_ANT = 'sk-ant-FAKE-e2e-strategy-0000ijkl';
  await app.evaluate(() => { globalThis.fetch = globalThis.__fakeNet; }); // drop the AI visibility wrapper, keep the fake internet
  await win.click('#nav button[data-screen="strategy"]');
  await win.waitForSelector('#st-countries input');
  check(await win.isVisible('#st-nokey'), 'asks for the Anthropic key when it is missing');
  await win.evaluate(async (k) => { await window.api.settings.setKey('anthropic', k); }, FAKE_ANT);
  await win.click('#nav button[data-screen="audit"]'); await win.click('#nav button[data-screen="strategy"]');
  await win.waitForFunction(() => document.getElementById('st-nokey').hidden);
  check(await win.isDisabled('#st-top10') && /needs the Serper key/.test(await win.textContent('#st-top10-note')), 'without a Serper key the screen says that winnability is an estimate');
  await win.evaluate(async () => { await window.api.settings.setKey('serper', 'FAKE-SERPER-KEY'); }); await win.click('#nav button[data-screen="audit"]'); await win.click('#nav button[data-screen="strategy"]');
  await win.waitForFunction(() => !document.getElementById('st-top10').disabled && document.getElementById('st-top10').checked);
  await shot('strategy-empty');
  await win.fill('#st-nameAr', 'عيادة سمايل للاختبار');
  await win.fill('#st-nameEn', 'Smile Test Clinic');
  await win.fill('#st-website', stClient.origin);
  await win.selectOption('#st-industry', 'dental');
  await win.fill('#st-oneLiner', 'عيادة اسنان في عمان: تبييض وزراعة وتقويم');
  await win.fill('#st-services', 'تبييض الاسنان | 120 دينار\nزراعة الاسنان\nتقويم الاسنان');
  await win.fill('#st-locations', 'عمان\nخلدا');
  await win.fill('#st-questions', 'كم يدوم التبييض؟\nهل الزراعة مؤلمة؟');
  await win.fill('#st-experts', 'د. سارة | طبيبة اسنان | رقم ترخيص 1234');
  await win.fill('#st-competitors', `مركز أ | ${stCompA.origin}\nعيادة ب | ${stCompB.origin}`);
  await win.fill('#st-seasons', 'قبل الاعراس في الصيف');
  await win.selectOption('#st-depth', 'quick');
  await win.fill('#st-pages', '10');
  await win.waitForFunction(() => /lookups/.test(document.getElementById('st-estimate').textContent));
  check(/About \d+ autocomplete lookups/.test(await win.textContent('#st-estimate')) && (await win.textContent('#st-estimate')).includes('$'), 'estimate shown before running (lookups, time, AI cost)');
  await win.click('#st-save');
  await win.waitForSelector('#st-saved option[value="Smile_Test_Clinic"]', { state: 'attached' });
  check(existsSync(join(documents, 'SEO MENA Engine', 'reports', 'clients', 'Smile_Test_Clinic.json')), 'client saved in reports/clients');
  await stubDialogs(join(root, 'test/fixtures/gsc-queries.csv'), null);
  await win.click('#st-gsc');
  await win.waitForFunction(() => /2 Search Console queries/.test(document.getElementById('st-gsc-note').textContent));
  check(true, 'Search Console CSV imported (2 queries)');
  await win.evaluate(() => { document.getElementById('main').scrollTop = 0; });
  await shot('strategy-form');
  await win.click('#st-run');
  await win.waitForSelector('#st-progress-card:not([hidden])');
  await win.waitForSelector('#st-result:not([hidden])', { timeout: 120000 }).catch(async (e) => { console.log((await win.textContent('#st-log')).slice(-1500)); throw e; });
  const stTiles = await win.textContent('#st-tiles');
  check(/Keywordsfound\d+/.test(stTiles.replace(/\s+/g, '')) && stTiles.includes('GO'), 'result: keyword counts');
  check(!(await win.isDisabled('#st-run')) && (await win.textContent('#st-log')).includes('Done:'), 'Run is enabled again and the log ends with Done');
  check((await win.$$('#st-pillars .pillar-block')).length === 3, 'result: 3 pillars');
  check((await win.textContent('#st-pillars')).includes('مركز أ'), 'result: competitor coverage from their pages');
  check((await win.textContent('#st-pillars')).includes('Nobody yet') && (await win.textContent('#st-pillars')).includes('Improve'), 'result: gaps and pages to improve');
  check((await win.$$('#st-calendar tbody tr')).length >= 5, 'result: content plan');
  check((await win.textContent('#st-trends')).includes('تبييض الاسنان بالفحم'), 'result: zero-day topic');
  check((await win.textContent('#st-places')).includes('Vezeeta Jordan'), 'result: third-party places');
  const kwText = await win.textContent('#st-keywords'); check(kwText.includes('measured') && kwText.includes('estimate') && /Winnability is measured for \d+ main keywords from the real Google top 10/.test(await win.textContent('#st-kw-note')), 'result: winnability says measured or estimate');
  await win.evaluate(() => document.getElementById('st-keywords').scrollIntoView()); await shot('strategy-keywords');
  await win.evaluate(async () => { await window.api.settings.clearKey('serper'); });
  const stDir = join(documents, 'SEO MENA Engine', 'reports');
  const stFiles = readdirSync(stDir).filter((f) => f.startsWith('Smile_Test_Clinic-'));
  const stJson = JSON.parse(readFileSync(join(stDir, stFiles.find((f) => f.includes('-strategy-') && f.endsWith('.json'))), 'utf8'));
  check(stJson.keywords.some((k) => k.demandBasis === 'search-console' && k.gscImpressions === 120), 'Search Console impressions used as demand');
  check(['-strategy-', '-keywords-', '-content-plan-'].every((x) => stFiles.some((f) => f.includes(x))), 'report, keywords CSV and content plan CSV written');
  check(stFiles.every((f) => !readFileSync(join(stDir, f), 'utf8').includes(FAKE_ANT)), 'no key in the strategy files');
  check((await app.evaluate(() => globalThis.__fakeNet.calls.keys)).every((k) => k === FAKE_ANT || k === 'FAKE-SERPER-KEY'), 'each key is sent only to its own service');
  await win.evaluate(() => { document.getElementById('main').scrollTop = document.getElementById('st-result').offsetTop - 16; });
  await shot('strategy-result');
  await win.evaluate(() => document.getElementById('st-pillars').scrollIntoView());
  await shot('strategy-pillars');
  await win.click('#st-open');
  await win.waitForTimeout(800);
  const sv = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ url: decodeURIComponent(w.webContents.getURL()), js: w.webContents.getLastWebPreferences().javascript })));
  check(sv.some((v) => v.url.includes('-strategy-') && v.js === false), 'strategy report opens in the viewer');
  if (SHOTS) {
    const viewer = app.windows().find((w) => w !== win && w.url().includes('-strategy-'));
    if (viewer) { await viewer.setViewportSize({ width: 1100, height: 800 }).catch(() => {}); await viewer.waitForTimeout(500); await viewer.screenshot({ path: join(shotDir, 'strategy-report.png') }); }
  }
  await app.evaluate(({ BrowserWindow }) => { for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().endsWith('.html') && !w.webContents.getURL().endsWith('index.html')) w.close(); });
  await win.click('#nav button[data-screen="reports"]');
  await win.waitForSelector('#rep-rows tr td .btn');
  check((await win.textContent('#rep-rows')).includes('Strategy'), 'Reports lists the strategy report');

  console.log('Content editor');
  const cSite = await startStaticServer(join(root, 'engine/test/fixtures/content'));
  try {
    await win.click('#nav button[data-screen="content"]');
    await win.waitForSelector('#screen-content:not([hidden])');
    await win.waitForFunction(() => document.getElementById('c-geo').options.length > 0);
    check(await win.isDisabled('#c-serp'), '"Get Google top 10" waits for a Serper key');
    await shot('content-empty');
    await win.fill('#c-keyword', 'صيانة مكيفات في عمان');
    await win.fill('#c-urls', ['c1', 'c2', 'c3', 'c4', 'c5'].map((f) => `${cSite.origin}/${f}.html`).join('\n'));
    await win.fill('#c-questions', 'كم سعر صيانة المكيف');
    await win.click('#c-build');
    await win.waitForSelector('#c-workspace:not([hidden])', { timeout: 60000 });
    await win.waitForFunction(() => /^\d+$/.test(document.querySelector('#c-score .n').textContent));
    const s0 = Number(await win.textContent('#c-score .n'));
    check(s0 < 50, `a new draft starts low (${s0})`);
    check((await win.textContent('#c-tab-terms')).includes('غاز الفريون'), 'terms panel lists the competitor terms');
    const good = readFileSync(join(root, 'engine/test/fixtures/content/good-draft.md'), 'utf8');
    await win.fill('#c-title', 'صيانة مكيفات في عمان | تنظيف وتعبئة غاز من 15 دينار');
    await win.fill('#c-desc', 'صيانة مكيفات في عمان: تنظيف المكيف السبليت من 15 دينار، تعبئة غاز الفريون من 25 دينار، فني يصلك خلال ساعتين وضمان 3 أشهر.');
    await win.fill('#c-text', good);
    await win.waitForFunction((x) => Number(document.querySelector('#c-score .n').textContent) > x + 30, s0, { timeout: 10000 });
    const s1 = Number(await win.textContent('#c-score .n'));
    check(s1 >= 70, `the complete draft scores high (${s1}), live as you type`);
    check(Number(await win.textContent('#c-seo')) > 0 && Number(await win.textContent('#c-ai')) > 0, 'SEO and AI search halves shown');
    check(/Competitors: average \d+/.test(await win.textContent('#c-bench')), 'competitor benchmark shown');
    await win.click('#c-tabs button[data-tab="facts"]');
    await win.click('#c-tab-facts .btn');
    await win.waitForFunction(() => /AI answer/.test(document.getElementById('c-tab-facts').textContent));
    check(true, 'AI answer facts added (mocked Claude)');
    await win.click('#c-tabs button[data-tab="fanout"]');
    await win.click('#c-tab-fanout .btn.primary');
    await win.waitForFunction(() => /Coverage \d+%/.test(document.getElementById('c-tab-fanout').textContent));
    await win.click('#c-tab-fanout .btn:not(.primary)');
    await win.waitForFunction(() => /AI sub-query/.test(document.getElementById('c-tab-fanout').textContent));
    check(/Coverage \d+%/.test(await win.textContent('#c-tab-fanout')), 'fan-out coverage with AI sub-queries');
    await win.evaluate(() => { document.getElementById('c-workspace').scrollIntoView(); document.querySelector('#screen-content .side-card').scrollTop = 0; });
    await shot('content-fanout');
    await win.click('#c-tabs button[data-tab="terms"]');
    await shot('content-editor');
    await win.click('#c-tabs button[data-tab="competitors"]');
    check((await win.$$('#c-tab-competitors tbody tr')).length === 5, 'competitor scores (leave-one-out) for 5 pages');
    await win.click('#c-tabs button[data-tab="terms"]');
    await win.click('#c-save');
    await win.waitForFunction(() => document.getElementById('c-saved').options.length > 1);
    check(readdirSync(join(documents, 'SEO MENA Engine', 'reports', 'content')).some((f) => f.endsWith('.json')), 'project saved to reports/content');

    console.log('GEO Lab');
    await win.click('#nav button[data-screen="geolab"]');
    await win.waitForSelector('#screen-geolab:not([hidden])');
    await win.waitForFunction(() => !document.getElementById('gl-useproject').disabled);
    check(await win.isHidden('#gl-key-note'), 'no key warning once the Anthropic key is set');
    check((await win.textContent('#gl-project-note')).includes('5 pages'), 'offers the Content Editor pages');
    await win.check('#gl-useproject');
    await win.selectOption('#gl-mode', 'url');
    await win.fill('#gl-url', `${cSite.origin}/c3.html`);
    await win.check('#gl-edited');
    await win.fill('#gl-trials', '4');
    await win.waitForFunction(() => /8 calls/.test(document.getElementById('gl-estimate').textContent));
    check(true, 'estimate shown before running (8 calls for 4 runs × 2 versions)');
    await shot('geolab-form');
    await win.click('#gl-run');
    await win.waitForSelector('#gl-result:not([hidden])', { timeout: 60000 });
    const res = await win.textContent('#gl-result');
    check(/Cited in/.test(res) && /Fair share/.test(res) && /paired runs/.test(res), 'result: citation rate, answer share, paired comparison');
    await win.evaluate(() => document.getElementById('gl-result').scrollIntoView());
    await shot('geolab-result');
    await win.click('#nav button[data-screen="reports"]');
    await win.waitForSelector('#rep-rows tr td .btn');
    check((await win.textContent('#rep-rows')).includes('GEO Lab'), 'Reports lists the GEO Lab report');

    console.log('Keyword data');
    await win.click('#nav button[data-screen="keywords"]');
    await win.click('#kw-nav button[data-kw="kwdata"]');
    await win.waitForSelector('#tool-kwdata:not([hidden])');
    check((await win.textContent('#tool-kwdata h2')).includes('Keyword data'), 'Keyword data tab renders');
    await win.waitForFunction(() => document.getElementById('t-top10-note').textContent.length > 0);
    check(await win.isDisabled('#t-top10-run') && /Serper key/.test(await win.textContent('#t-top10-note')), 'top 10 check waits for a Serper key');
    await win.evaluate(async () => { await window.api.settings.setKey('serper', 'FAKE-SERPER-KEY'); await window.api.settings.setKey('opr', 'FAKE-OPR-KEY'); });
    await win.click('#nav button[data-screen="keywords"]');
    await win.waitForFunction(() => !document.getElementById('t-top10-run').disabled);
    await win.fill('#t-top10-kws', ['صيانة مكيفات في عمان', 'اسعار صيانة مكيفات في عمان', 'كيف انظف المكيف'].join('\n'));
    await win.fill('#t-top10-you', 'ac2.example.jo');
    await win.click('#t-top10-run');
    await win.waitForFunction(() => /Clusters/.test(document.getElementById('t-top10-out').textContent), null, { timeout: 30000 });
    const kwOut = await win.textContent('#t-top10-out');
    check(/\d+ · (very easy|easy|possible)/.test(kwOut) && /Local/.test(kwOut) && /Informational/.test(kwOut) && /#2/.test(kwOut), 'top 10 check: difficulty, intent and your position per keyword');
    check(kwOut.includes('اسعار صيانة مكيفات في عمان (6 shared)'), 'keywords clustered by shared top-10 URLs');
    check(!kwOut.includes('FAKE-SERPER-KEY') && !kwOut.includes('FAKE-OPR-KEY'), 'no key in the output');
    await win.evaluate(() => document.getElementById('t-top10-form').scrollIntoView());
    await shot('toolbox-keyword-data');
    await win.click('#t-top10-out details.serp-kw summary');
    await win.evaluate(() => document.querySelector('#t-top10-out details.serp-kw').scrollIntoView());
    await shot('toolbox-keyword-top10');
    await win.click('#t-top10-out details.serp-kw .btn');
    await win.waitForSelector('#screen-content:not([hidden])');
    check(await win.inputValue('#c-keyword') === 'صيانة مكيفات في عمان' && (await win.inputValue('#c-urls')).split('\n').length === 10, '"Open in Content Editor" fills the keyword and its top 10');
  } finally { await cSite.close(); }

  console.log('Home, Claude import and clients');
  // Claude leaves an import file in the sync inbox (the default folder under <desktop>/website).
  const bundle = { format: 'seomena-engine-import', version: 1, title: 'Seo bus project data (test)', source: 'Claude project "Seo bus"', createdAt: '2026-12-19T20:00:00Z',
    clients: [{ intake: { nameEn: 'SEO MENA', nameAr: 'سيو مينا', website: 'https://seo-mena.com/', oneLiner: 'SEO and AI search agency in Amman', services: ['Local SEO | 200 JOD'], locations: ['Amman'], countries: ['JO'], aliases: ['SEO MENA Amman'], gscProperty: 'sc-domain:seo-mena.com', competitors: ['SEO Amman | seoamman.com'] },
      workspace: { keywords: [{ family: 'شركة سيو في الأردن', verdict: 'GO', score: 73, page: '/markets/jordan/', variants: ['خدمات سيو الأردن'] }, { family: 'SEO Amman', verdict: 'GO', score: 71, page: '/en/', variants: ['seo company amman'] }, { family: 'إعلانات جوجل', verdict: 'NO', score: 51, page: 'None' }],
        pagePlan: [{ priority: '1', page: '/pricing/', keyword: 'أسعار السيو في الأردن', title: 'أسعار السيو في الأردن: باقات من 200 دينار', week: 'Week 1', status: 'To do' }, { priority: '1', page: '/websites/', keyword: 'شركة تصميم مواقع في الأردن', week: 'Week 1', status: 'To do' }],
        audits: [{ date: '2026-11-16', score: 80 }, { date: '2026-12-14', score: 99 }], metrics: [{ date: '2026-12-15', metric: 'gsc.impressions28', value: 514 }, { date: '2026-12-19', metric: 'gsc.impressions28', value: 594 }, { date: '2026-12-19', metric: 'linkedin.followers', value: 22 }, { date: '2026-12-10', metric: 'linkedin.followers', value: 20 }] } }],
    leads: [{ date: '2026-12-19', business: 'مؤسسة الواحة للتبريد', phone: '+962700000101', search: 'Appliance repair', rating: '4.0', reviews: '257', issue: 'low rating', status: 'replied-yes', updated: '2026-12-19', note: 'batch 9 · wants the picture' },
      { date: '2026-12-21', business: 'معرض الريان للسيارات', phone: '+962700000202', search: 'Car showroom', status: 'drafted', note: 'batch 9 day 2' }] };
  mkdirSync(join(syncDir, 'inbox'), { recursive: true });
  writeFileSync(join(syncDir, 'inbox', 'seo-bus-test.json'), JSON.stringify(bundle));
  await win.click('#nav button[data-screen="home"]');
  await win.waitForSelector('#h-inbox:not([hidden]) .btn');
  check((await win.textContent('#h-inbox')).includes('Seo bus project data (test)'), 'Home shows the file Claude left in the inbox');
  check(await win.isVisible('#tb-inbox'), 'top bar shows the waiting import');
  await win.click('#h-inbox .btn');
  await win.waitForSelector('#h-import:not([hidden]) table');
  const pv = await win.textContent('#h-import');
  check(pv.includes('SEO MENA') && pv.includes('new') && /2 new to the lead log/.test(pv), 'import preview: client, counts and leads before anything changes');
  await win.click('#h-import-go');
  await win.waitForFunction(() => /SEO MENA/.test((document.querySelector('#h-hero h1') || {}).textContent || ''));
  check(await win.inputValue('#client-switch') === 'SEO_MENA', 'the imported client becomes the active client');
  check(!existsSync(join(syncDir, 'inbox', 'seo-bus-test.json')) && readdirSync(join(syncDir, 'inbox', 'imported')).length === 1, 'the import file moves to inbox/imported');
  const kp = await win.textContent('#h-kpis');
  check(/99/.test(kp) && /594/.test(kp) && /2 GO/.test(kp), 'Home KPIs: site health, search impressions, keyword plan');
  check((await win.$$('#h-plan tbody tr')).length === 2 && (await win.textContent('#h-steps')).includes('Connect Google Search Console'), 'page plan and next steps');
  check(/interested/.test(await win.textContent('#h-sales')), 'sales pipeline card');
  await shot('home');
  // Page plan -> Content editor, with the keyword and the planned title.
  await win.click('#h-plan tbody tr:first-child .row-btns .btn');
  await win.waitForSelector('#screen-content:not([hidden])');
  check(await win.inputValue('#c-keyword') === 'أسعار السيو في الأردن', 'page plan "Write" opens the Content editor for that keyword');
  // Mark the first page done; it stays done.
  await win.click('#nav button[data-screen="home"]');
  await win.waitForSelector('#h-plan tbody tr');
  await win.selectOption('#h-plan tbody tr:first-child select', 'Done');
  await win.waitForFunction(() => /1 of 2 done/.test(document.getElementById('h-plan-note').textContent));
  check(true, 'page status saved from Home');
  // Switching clients fills empty fields (and fields that still hold the previous client's value).
  await win.click('#nav button[data-screen="audit"]');
  await win.fill('#a-site', '');
  const other = await win.evaluate(() => [...document.querySelectorAll('#client-switch option')].map((o) => o.value).find((v) => v && v !== 'SEO_MENA'));
  if (other) { await win.selectOption('#client-switch', other); await win.waitForFunction(() => document.getElementById('a-site').value !== ''); }
  await win.selectOption('#client-switch', 'SEO_MENA');
  await win.waitForFunction(() => document.getElementById('a-site').value === 'seo-mena.com');
  check(true, 'switching the client fills the audit site');
  // The lead log now holds the imported leads; the filter shows the interested ones with their notes.
  await win.click('#nav button[data-screen="lead"]');
  await win.selectOption('#l-filter', 'replied-yes');
  await win.waitForFunction(() => /الواحة للتبريد/.test(document.getElementById('l-log').textContent));
  check((await win.textContent('#l-log')).includes('wants the picture'), 'lead log filter: interested leads with their notes');
  await win.click('#l-log tr:first-child button.btn');
  await win.waitForTimeout(250);
  const line = await win.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check(line === '' || /^\/link [^|\n]*الواحة للتبريد[^|\n]* \| [^|\n]+ \| \+?[\d ]+$/.test(line), 'lead log: "Shop link" copies the line for the Telegram bot' + (line ? ` [${line}]` : ' (clipboard not readable here)'));
  await win.selectOption('#l-filter', '');
  // Outbox: every saved result left a summary for Claude.
  const outIdx = readFileSync(join(syncDir, 'outbox', 'INDEX.md'), 'utf8');
  check(['audit', 'ai-visibility', 'strategy', 'content', 'geo-lab', 'leads'].every((k) => outIdx.includes(`| ${k} |`)), 'outbox INDEX.md lists audit, AI visibility, strategy, content, GEO Lab and leads summaries');
  const outFiles = readdirSync(join(syncDir, 'outbox')).filter((f) => f.endsWith('.md')).map((f) => readFileSync(join(syncDir, 'outbox', f), 'utf8')).join('\n');
  check(!/FAKE|sk-ant|AIza/.test(outFiles) && !outFiles.includes('962700000101'), 'no keys and no phone numbers in the outbox');

  console.log('Search Console');
  // The browser sign-in: Google's page answers the app's loopback address with a code and the same state.
  await app.evaluate(({ shell }) => { shell.openExternal = async (u) => { globalThis.__opened.push(u); if (u.startsWith('https://accounts.google.com/')) { const x = new URL(u); setTimeout(() => fetch(`${x.searchParams.get('redirect_uri')}/?state=${x.searchParams.get('state')}&code=E2E-CODE`), 50); } }; });
  await win.click('#nav button[data-screen="gsc"]');
  await win.waitForSelector('#gsc-setup:not([hidden])');
  check(true, 'Search Console asks for setup first');
  await win.click('#gsc-setup-go');
  await win.waitForSelector('#screen-settings:not([hidden])');
  await win.fill('#s-gsc-id', 'not-a-client-id');
  await win.click('#s-gsc-form button[type=submit]');
  await win.waitForSelector('#s-gsc-error:not([hidden])');
  check(/client ID/.test(await win.textContent('#s-gsc-error')), 'a wrong client ID is refused');
  await win.fill('#s-gsc-id', '1234567890-e2etest.apps.googleusercontent.com');
  await win.click('#s-gsc-form button[type=submit]');
  await win.waitForFunction(() => !document.getElementById('s-gsc-connect').disabled);
  await win.click('#s-gsc-connect');
  await win.waitForFunction(() => /Connected/.test(document.getElementById('s-gsc-status').textContent), null, { timeout: 20000 });
  const googleOpened = await app.evaluate(() => globalThis.__opened.filter((u) => u.startsWith('https://accounts.google.com/')));
  const authUrl = new URL(googleOpened[googleOpened.length - 1]);
  check(authUrl.searchParams.get('code_challenge_method') === 'S256' && /webmasters\.readonly/.test(authUrl.searchParams.get('scope')) && /^http:\/\/127\.0\.0\.1:\d+$/.test(authUrl.searchParams.get('redirect_uri')), 'sign-in in the system browser: PKCE, read-only scope, loopback address');
  await win.evaluate(() => document.getElementById('s-gsc-card').scrollIntoView());
  await shot('settings-google');
  const keysOnDisk = readFileSync(join(userData, 'keys.bin'));
  check(!keysOnDisk.includes(Buffer.from('E2E-REFRESH')), 'the refresh token is stored encrypted');
  const weeklyDir = join(documents, 'SEO MENA Engine', 'reports', 'search-console', 'SEO_MENA'); for (let i = 0; i < 100 && !(existsSync(weeklyDir) && readdirSync(weeklyDir).some((f) => f.endsWith('.json'))); i++) await win.waitForTimeout(100);
  check(existsSync(weeklyDir) && readdirSync(weeklyDir).length === 1 && await win.isChecked('#s-gsc-weekly'), 'the first weekly Search Console snapshot is saved after the sign-in');
  await win.click('#nav button[data-screen="gsc"]');
  await win.waitForSelector('#gsc-out .kpis', { timeout: 20000 });
  check(await win.inputValue('#gsc-site') === 'sc-domain:seo-mena.com', 'the client\'s property is picked');
  const gscText = await win.textContent('#gsc-out');
  check(/Quick wins \(2\)/.test(gscText) && gscText.includes('seo amman') && /Impressions/.test(gscText), 'Search Console: totals, daily chart, quick wins, top queries');
  const gscAi = await win.textContent("#gsc-ai");
  check(/In Google's AI answers/.test(gscAi) && /56/.test(gscAi) && gscAi.includes('/en/insights/how-ai-chooses-businesses/') && /of all impressions/.test(gscAi), "Search Console: clicks and impressions in Google's AI answers, with the pages");
  await shot('gsc');
  await win.evaluate(() => document.getElementById('gsc-ai').scrollIntoView()); await shot('gsc-ai');
  check(await win.isVisible('#tb-gsc') && /connected/.test(await win.textContent('#tb-gsc')), 'top bar shows Search Console connected');
  await win.click('#gsc-wins tbody tr:first-child .row-btns .btn');
  await win.waitForSelector('#screen-content:not([hidden])');
  check(await win.inputValue('#c-keyword') === 'seo amman', 'a quick win opens the Content editor for that query');
  await win.click('#nav button[data-screen="home"]');
  await win.waitForFunction(() => /clicks/.test(document.getElementById('h-gsc').textContent) && /Quick wins/.test(document.getElementById('h-gsc').textContent));
  check(/3 points|514/.test(await win.getAttribute('#h-gsc .spark-box', 'title') || '') || (await win.$$('#h-gsc .spark-line')).length === 1, 'Home: Search Console totals, quick wins and the impressions history');
  check(/AI answers: shown 56 times, 2 clicks/.test(await win.textContent('#h-ai')), "Home: Google's AI answers");
  check(/Saved once a week while the app is open\. Last snapshot: data to \d/.test(await win.textContent('#h-weekly')), 'Home: says when the last weekly snapshot was saved');
  check(/Imported numbers do not say which rules and parts they used/.test(await win.textContent('#h-history')), 'Home: imported audit scores are listed, not joined into a line');
  await win.evaluate(() => document.getElementById('h-history').scrollIntoView()); await shot('home-history');
  await win.click('#nav button[data-screen="home"]');
  await win.click('#h-hero .btn.primary');
  await win.waitForTimeout(400);
  check(readdirSync(join(syncDir, 'outbox')).some((f) => /-client-SEO-MENA\.md$/.test(f)), '"Copy summary for Claude" also writes the client summary to the outbox');

  console.log('Console');
  check(errors.length === 0, 'no console errors' + (errors.length ? ': ' + errors.join(' | ') : ''));
} catch (e) {
  failures++; console.log('  FAIL ' + (e && e.stack || e));
} finally {
  await app.close().catch(() => {});
  await site.close(); await geoSite.close(); await toolsSite.close(); await stClient.close(); await stCompA.close(); await stCompB.close();
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failures ? `\n${failures} E2E CHECK(S) FAILED` : '\nALL E2E CHECKS PASSED');
process.exit(failures ? 1 : 0);
