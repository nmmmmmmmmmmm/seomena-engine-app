// The data collector (research/collect.mjs) in a real Electron, with encrypted keys, its audit threads, its hidden browser
// windows and a made-up internet. Checks that it reads the keys from the app's Settings without changing them, saves
// everything, stays within its limits, says honestly what failed, and never shows or writes a key.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
if (process.platform === 'linux' && !process.env.DISPLAY) {
  const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1280x800x24', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(r.status ?? 1);
}
let failures = 0; const check = (ok, what) => { console.log((ok ? '  ok  ' : '  FAIL ') + what); if (!ok) failures++; };
const tmp = mkdtempSync(join(tmpdir(), 'seomena-collector-')); const userData = join(tmp, 'userData'); mkdirSync(userData, { recursive: true });
const KEYS = { serper: 'E2E-SERPER-KEY-abcdef123456', openai: 'E2E-OPENAI-KEY-abcdef123456', psi: 'E2E-PSI-KEY-abcdef123456', opr: 'E2E-OPR-KEY-abcdef123456', gscClientId: '1234567890-abcdef.apps.googleusercontent.com', gscRefresh: 'E2E-REFRESH' };
const root2 = join(root, 'test', 'helpers', 'research-web.cjs'); const fakeLog = join(tmp, 'requests.json');
const env = { ...process.env, SEOMENA_USER_DATA: userData, SEOMENA_TEST_KEYSTORE: 'basic', SEOMENA_TEST_KEYS: JSON.stringify(KEYS), SEOMENA_RESEARCH_FAST: '1', SEOMENA_RESEARCH_OUT: join(tmp, 'data'), SEOMENA_RESEARCH_WORK: join(tmp, 'work'), SEOMENA_RESEARCH_FAKE: fakeLog, SEOMENA_RESEARCH_FAKE_SERPER: KEYS.serper, SEOMENA_RESEARCH_PRELOAD: root2 };
delete env.NODE_OPTIONS;
const sys = process.platform === 'linux' ? ['--no-sandbox', '--password-store=basic'] : [];
const electron = (more, ...a) => spawnSync(process.execPath, [join(root, 'node_modules', 'electron', 'cli.js'), ...sys, ...a], { cwd: root, env: { ...env, ...more }, encoding: 'utf8', timeout: 280000 });
const script = join(root, 'research', 'collect.mjs'); const collect = (more, ...a) => { for (const f of logs()) rmSync(f, { force: true }); return electron(more, '-r', root2, script, ...a); };
const logs = () => readdirSync(tmp).filter((f) => f.startsWith('requests.json')).map((f) => join(tmp, f)); const asked = () => logs().flatMap((f) => JSON.parse(readFileSync(f, 'utf8'))); // main program and audit threads
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)])) : []);
const text = (f) => { const b = readFileSync(f); return f.endsWith('.gz') ? gunzipSync(b).toString('utf8') : b.toString('utf8'); }; const json = (f) => JSON.parse(text(f)); const jsonl = (f) => text(f).split('\n').filter(Boolean).map((l) => JSON.parse(l));
const done = (r) => /Go back to Claude and write: done/.test(r.stdout); const print = (d) => createHash('sha256').update(walk(d).sort().map((f) => f + readFileSync(f).toString('base64')).join('\n')).digest('hex');

console.log('Data collector');
try {
  const none = collect({}); check(none.status === 1 && /No settings of SEO MENA Engine/.test(none.stdout), 'without the app\'s settings it stops and says what to do');
  const saved = electron({}, join(root, 'test', 'helpers', 'save-keys.mjs')); check(saved.status === 0 && existsSync(join(userData, 'keys.bin')) && !readFileSync(join(userData, 'keys.bin')).includes(KEYS.serper), 'made-up keys saved encrypted, like the app does');
  const before = print(userData); const st = collect({}, '--status'); check(st.status === 0 && /Serper yes, PageSpeed yes, Open PageRank yes, Search Console yes, OpenAI yes, Gemini no/.test(st.stdout), '--status shows which keys are saved, by name only');
  const d = env.SEOMENA_RESEARCH_OUT; const w = env.SEOMENA_RESEARCH_WORK; mkdirSync(join(d, 'serps.json'), { recursive: true }); // something in the way of one file: the run must go on
  const run = collect({}); rmSync(join(d, 'serps.json'), { recursive: true, force: true }); const out = run.stdout + run.stderr; if (run.status !== 1) console.log(out.slice(-3000));
  check(run.status === 1 && /1 files could not be saved/.test(run.stdout) && /Clinic websites audited: \d+ of 34/.test(run.stdout) && !done(run), 'a file that cannot be saved is reported and does not stop the run');
  check(/Free Serper searches used: 45 of 2,500\./.test(run.stdout), 'it tells how many free searches it used');
  const first = asked(); const again = collect({}); const second = asked().filter((r) => !/gstatic|clinic06\.example\/robots\.txt$/.test(r.url)); if (again.status !== 0 || second.length) console.log(again.status, again.stdout.slice(-1500), JSON.stringify(second.slice(0, 5)));
  check(again.status === 0 && done(again) && second.length === 0, 'the second run saves it, asks for nothing again (except the site that answered with an error) and finishes');
  const S = json(join(d, 'summary.json')); const serps = json(join(d, 'serps.json')); const sites = json(join(d, 'sites.json')); const index = json(join(d, 'audits', 'index.json')); const later = json(join(d, 'later', 'index.json')); const ok = index.filter((r) => r.ok);
  check(serps.length === 45 && serps.every((s) => s.at && s.source && s.answer.organic.length === 10), '45 raw answers with date and source');
  check(json(join(d, 'strength.json')).rows.length > 5 && json(join(d, 'searchconsole.json')).length === 2, 'domain strength and Search Console saved');
  const kept = text(join(d, 'log.txt')); check(/Step 1 of 7/.test(kept) && /  Finished\.\n/.test(kept) && /Not everything worked/.test(kept), 'what the window shows is also in log.txt');
  check(S.steps.pages.read > 10 && existsSync(join(d, 'pages.jsonl.gz')), `ranking pages saved (${S.steps.pages.read} of ${S.steps.pages.pages})`);
  check(ok.length >= 25 && ok.some((r) => r.level === 'high') && ok.some((r) => r.level === 'low'), `clinics audited in their own threads (${ok.length} of ${index.length})`);
  check(ok.every((r) => ['result.json.gz', 'answers.jsonl.gz', 'pagespeed.json.gz', 'rendered.jsonl.gz'].every((f) => existsSync(join(d, 'audits', `${r.host}.${f}`)))), 'each audit with its answers, the PageSpeed reply and the browser view');
  const seen = ok.flatMap((r) => jsonl(join(d, 'audits', `${r.host}.rendered.jsonl.gz`))); check(seen.length >= ok.length * 3 && seen.every((p) => p.status === 200 && p.html && p.text && /<h1>/.test(p.html)), `${seen.length} pages opened in the hidden browser`);
  const contact = seen.filter((p) => /\/contact\/$/.test(p.page)); check(contact.length > 5 && contact.every((p) => p.closedParts === 1 && /<title>[^<]* \*<\/title>/.test(p.html)) && first.some((r) => /open\.js$/.test(r.url)), 'parts of a page that robots.txt closes are left out and counted, the others are loaded');
  check(first.filter((r) => /^browser /.test(r.agent)).every((r) => /SEOMENAEngine/.test(r.agent) && !/Electron/.test(r.agent)), 'the hidden browser says who it is');
  check(index.some((r) => /closed by robots/.test(r.reason || '')) && [...index, ...later].some((r) => /HTTP 503/.test(r.reason || '')), 'sites that refuse our crawler are left alone');
  const hosts = new Set(index.map((r) => r.host)); check(later.length === sites.holdout.length && later.filter((r) => r.ok).length >= 3 && later.every((r) => r.level === 'later' && !hosts.has(r.host) && !existsSync(join(d, 'audits', `${r.host}.result.json.gz`))), 'the clinics for the last phase are recorded in a folder of their own');
  check(!first.some((r) => /openai/.test(r.url)) && !existsSync(join(d, 'ai.jsonl.gz')), 'the paid part does not run without an approved amount');
  check(!first.some((r) => /\/private\//.test(r.url)), 'no page closed by robots.txt was requested');
  const plan = collect({}, '--plan'); check(plan.status === 0 && /ChatGPT \(OpenAI\), gpt-4\.1-mini: 70 answers, about \$0\.98 to \$2\.83/.test(plan.stdout) && json(join(w, 'plan.json')).ai.calls === 70, 'the price of the paid part is shown first');
  const paid = collect({}, '--only=serps', '--pay-up-to=2.83'); const ai = jsonl(join(d, 'ai.jsonl.gz')); check(paid.status === 0 && ai.length === 70 && ai.every((a) => a.answered === 'gpt-4.1-mini-2025-04-14' && a.urls.length) && /AI answers: 70 of 70, about \$/.test(paid.stdout), 'with an approved amount: 70 answers with model, sources and cost');
  rmSync(w, { recursive: true, force: true }); const fresh = collect({}, '--only=serps', '--pay-up-to=2.83'); check(fresh.status === 0 && !asked().some((r) => /serper|openai/.test(r.url)), 'if the private folder is deleted, no free search and no paid answer is asked again');
  writeFileSync(join(w, 'collect.lock'), JSON.stringify({ pid: process.pid })); const twice = collect({}, '--only=serps'); check(twice.status === 1 && /already running/.test(twice.stdout), 'two collectors cannot run at the same time');
  rmSync(join(w, 'collect.lock'), { force: true });

  // A second folder for runs that go wrong.
  const bad = { SEOMENA_RESEARCH_OUT: join(tmp, 'data2'), SEOMENA_RESEARCH_WORK: join(tmp, 'work2') }; const d2 = bad.SEOMENA_RESEARCH_OUT;
  const half = collect({ ...bad, SEOMENA_RESEARCH_FAULT: 'serper' }, '--only=serps,audits'); check(half.status === 1 && /only 12 of 40 searches are saved/.test(half.stdout) && !done(half) && !existsSync(join(d2, 'sites.json')), 'with only 12 searches no clinics are chosen, and it says so');
  const dead = collect({ ...bad, SEOMENA_RESEARCH_FAULT: 'websites' }); check(dead.status === 1 && /pages gave no good answer \(mostly: /.test(dead.stdout) && /only 0 clinic websites could be audited/.test(dead.stdout) && !done(dead), 'when no website answers, it says so');
  const well = collect(bad); const idx = json(join(d2, 'audits', 'index.json')); check(well.status === 0 && json(join(d2, 'serps.json')).length === 45 && idx.filter((r) => r.ok).length >= 25 && new Set(json(join(d2, 'sites.json')).audit.map((s) => s.groups[0])).size === 4, 'the next run fills all the gaps, and the clinics come from the whole list');
  const one = idx.find((r) => r.ok); rmSync(join(bad.SEOMENA_RESEARCH_WORK, 'audits', one.host), { recursive: true }); const redo = collect(bad, '--only=audits'); const now = json(join(d2, 'audits', 'index.json')).find((r) => r.host === one.host);
  check(redo.status === 0 && now.startedAt > one.startedAt && json(join(d2, 'audits', `${one.host}.result.json.gz`)).startedAt >= now.startedAt, 'an audit that is done again replaces the old files in the data');

  // Our own list of clinics: no Google search, and its data stands apart.
  const own = { SEOMENA_RESEARCH_OUT: join(tmp, 'data-list'), SEOMENA_RESEARCH_WORK: join(tmp, 'work-list'), SEOMENA_RESEARCH_LIST: join(tmp, 'clinics.json') }; const d3 = own.SEOMENA_RESEARCH_OUT;
  writeFileSync(own.SEOMENA_RESEARCH_LIST, JSON.stringify({ rule: 'made up for this test', foundOn: '2026-12-24', seed: 5, audit: 28, holdout: 4, clinics: Array.from({ length: 48 }, (_, i) => ({ origin: `https://clinic${String(i + 1).padStart(2, '0')}.example`, group: ['dental', 'physio', 'derm', 'other'][Math.floor(i / 12)] })) }));
  const mine = collect(own, '--list'); const rows = json(join(d3, 'audits', 'index.json')); const kept3 = json(join(d3, 'sites.json'));
  check(/of our own list/.test(mine.stdout) && /Step 1 of 3/.test(mine.stdout) && rows.length === 28 && rows.filter((r) => r.ok).length >= 22 && new Set(rows.map((r) => r.groups[0])).size === 4 && rows.every((r) => r.level === 'place not known' && r.best === null), `clinics of our own list audited without a Google search (${rows.filter((r) => r.ok).length} of ${rows.length})`);
  check(!asked().some((r) => /serper|openai/.test(r.url)) && kept3.rule === 'made up for this test' && json(join(d3, 'later', 'index.json')).length === 4 && !existsSync(join(d3, 'serps.json')) && !rows.some((r) => kept3.holdout.some((h) => h.host === r.host)), 'the clinics for the last phase are set aside there too');

  const secret = [KEYS.serper, KEYS.psi, KEYS.opr, KEYS.openai, KEYS.gscRefresh]; const leaks = [d, w, d2, bad.SEOMENA_RESEARCH_WORK, d3, own.SEOMENA_RESEARCH_WORK].flatMap(walk).filter((f) => secret.some((k) => text(f).includes(k)));
  check(leaks.length === 0 && ![out, st.stdout, again.stdout, plan.stdout, paid.stdout + paid.stderr, half.stdout, dead.stdout + dead.stderr, well.stdout].some((t) => secret.some((k) => t.includes(k))), 'no key in any file or on the screen');
  check(print(userData) === before, 'the app\'s own folder is not changed');
} finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failures ? `\n${failures} COLLECTOR CHECK(S) FAILED` : '\nALL COLLECTOR CHECKS PASSED');
process.exit(failures ? 1 : 0);
