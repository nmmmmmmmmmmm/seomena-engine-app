// Prepares and starts the data collector. Plain Node, no packages.
// The working copy lives in OneDrive, so nothing is installed there: the code is copied to a private folder on this computer
// (Windows: %LOCALAPPDATA%\seomena-research), the two packages it needs are installed there once, and only the finished data
// is written back to research/data in the working copy. No key is written there. Delete the private folder when the project is done.
//   --free   ask nothing and run the free part only (collect-free.cmd). Without a Serper key it waits until one is saved in the app
//   --list   audit the clinic websites of research/checks/clinics.json (collect-list.cmd). It needs no key and keeps its data apart,
//            in research/data-list, so it can run beside the other one
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { homedir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockedBy, takeLock } from './lib/lock.mjs';
import { createLog } from './lib/log.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.env.SEOMENA_RESEARCH_DIR || join(process.platform === 'win32' ? process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local') : join(homedir(), '.cache'), 'seomena-research');
const list = process.argv.includes('--list'); const code = join(base, 'code'); const work = join(base, list ? 'work-list' : 'work'); let unlock = () => {};
const out = process.env.SEOMENA_RESEARCH_OUT || join(root, 'research', list ? 'data-list' : 'data'); const note = createLog(join(out, 'log.txt')); const say = (s) => { console.log(s); note(s); };
const stop = (status) => { unlock(); process.exit(status); }; const fail = (m) => { console.error('\n' + m); note(m); stop(1); };

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) fail(`Node.js ${process.versions.node} is too old. Install the current LTS version from https://nodejs.org and run this again.`);
// One at a time. The first lock covers the installation (half an hour at most), the second one belongs to the program started below.
const locks = { install: join(base, 'start.lock'), collect: join(work, 'collect.lock') }; const busy = (file) => fail(`The collector is already running in another window. If you are sure it is not, wait two minutes and start again.\nIf that does not help, delete this file: ${file}`);
if (lockedBy(locks.collect)) busy(locks.collect); const mine = takeLock(locks.install, { freshMs: 30 * 60000 }); if (!mine) busy(locks.install); unlock = mine;

// 1. Copy the code (never the data, never installed packages).
const skip = { has: (p) => ['node_modules', 'dist', 'out'].includes(p) || /^data(-list(-again)?)?$/.test(p) }; const plainName = (p) => p.replace(/^\\\\\?\\/, ''); // Node can hand out Windows paths that start with \\?\
mkdirSync(code, { recursive: true });
for (const dir of ['app', 'engine', 'research']) cpSync(join(root, dir), join(code, dir), { recursive: true, force: true, filter: (from) => !relative(join(root, dir), plainName(from)).split(sep).some((p) => skip.has(p)) });
for (const f of ['package.json', 'package-lock.json']) cpSync(join(root, 'research', f), join(code, f), { force: true });

// 2. Install Electron and the HTML parser, once per version.
const stamp = join(code, 'installed.txt'); const want = createHash('sha256').update(readFileSync(join(code, 'package-lock.json'))).digest('hex');
if (!existsSync(stamp) || readFileSync(stamp, 'utf8') !== want || !existsSync(join(code, 'node_modules', 'linkedom'))) {
  say('First start: installing what the collector needs (about 120 MB, a few minutes) ...');
  // npm is a .cmd file on Windows, which Node only starts through the shell, so the fixed command is one string.
  const r = spawnSync('npm ci --no-audit --no-fund', { cwd: code, stdio: ['ignore', 'inherit', 'pipe'], shell: true, encoding: 'utf8' }); if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) note(String(r.stderr || r.error || 'npm did not start').slice(-1500)); if (r.status !== 0) fail('The installation did not finish. Check the internet connection and run this again.');
  writeFileSync(stamp, want);
}
const electronDir = join(code, 'node_modules', 'electron');
if (!existsSync(join(electronDir, 'path.txt')) || !existsSync(join(electronDir, 'dist'))) {
  say('Downloading Electron ...');
  const r = spawnSync(process.execPath, [join(electronDir, 'install.js')], { cwd: code, stdio: ['ignore', 'inherit', 'pipe'], encoding: 'utf8' }); if (r.stderr) process.stderr.write(r.stderr);
  if (r.status !== 0) note(String(r.stderr || r.error || '').slice(-1500)); if (r.status !== 0) fail('Electron could not be downloaded or unpacked. Run this again, or tell Claude what it says above.');
}

// 3. Run. The collector reads the keys from the app's own Settings.
const extra = process.env.SEOMENA_RESEARCH_ELECTRON_ARGS ? process.env.SEOMENA_RESEARCH_ELECTRON_ARGS.split(' ') : []; // used by the tests on Linux
const env = { ...process.env, SEOMENA_RESEARCH_OUT: out, SEOMENA_RESEARCH_WORK: work, SEOMENA_RESEARCH_PARENT: String(process.pid) };
delete env.ELECTRON_RUN_AS_NODE; unlock(); unlock = () => {};
const run = (...a) => { const r = spawnSync(process.execPath, [join(electronDir, 'cli.js'), ...extra, join(code, 'research', 'collect.mjs'), ...a], { cwd: code, stdio: ['ignore', 'inherit', 'inherit'], env }); if (r.status !== 0) note(`The program ended with ${r.error ? r.error.message : `code ${r.status ?? r.signal}`}.`); return r.status ?? 1; };
const waitMs = Number(process.env.SEOMENA_RESEARCH_WAIT) || 20000; const free = process.argv.includes('--free'); let args = process.argv.slice(2).filter((a) => a !== '--free');
if (list) say('This takes about an hour. Leave this window open, the lid open and the charger plugged in.\nDo not click inside this window: Windows then pauses the program (press Esc to go on).\n');
else if (free || !args.length) {
  // Everything the user has to decide comes before the long run, so nobody has to wait at the screen for a question.
  const status = run('--plan'); if (status) stop(status);
  const readPlan = () => JSON.parse(readFileSync(join(work, 'plan.json'), 'utf8')); let plan = readPlan(); const rl = createInterface({ input: process.stdin }); const typed = rl[Symbol.asyncIterator]();
  const ask = async (q) => { process.stdout.write(q); const a = await typed.next(); return a.done ? '' : a.value.trim(); };
  if (free && plan.missing.includes('Serper')) { // whoever starts it can save the key now; the collection then begins by itself
    say('\nWaiting for the Serper key: paste it in the app (Settings, API keys, Serper) and press Save. The collection then starts by itself.');
    for (let i = 0; i < 360 && plan.missing.includes('Serper'); i++) { await new Promise((r) => setTimeout(r, waitMs)); if (run('--plan', '--quiet') === 0) plan = readPlan(); }
    if (!plan.missing.includes('Serper')) say('The Serper key is there.');
  }
  if (plan.missing.includes('Serper')) fail('Without the Serper key nothing can be collected. Save it in the app (Settings) and start again.');
  if (plan.missing.length && !free) await ask(`\nPress Enter to go on without ${plan.missing.join(', ')}. Or close this window, save the key in the app (Settings), and start again: `);
  if (plan.ai.calls && !free && /^yes$/i.test(await ask('\nType YES to run the paid part too, or press Enter to skip it: '))) args = [`--pay-up-to=${plan.ai.high.toFixed(2)}`];
  rl.close(); say(args.some((a) => a.startsWith('--pay-up-to=')) ? '\nThe paid part runs at the end.' : '\nOnly the free part runs.');
  say('This takes about an hour and a half. Leave this window open, the lid open and the charger plugged in.\nDo not click inside this window: Windows then pauses the program (press Esc to go on).\n');
}
stop(run(...args));
