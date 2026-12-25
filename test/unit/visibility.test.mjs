// AI visibility backend (what visibility:* IPC handlers run). AI APIs are mocked; keys must never reach files or errors.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as Vis from '../../app/backend/visibility.mjs';
import { visibilityMd } from '../../app/backend/sync.mjs';
import { listReports } from '../../app/backend/reports.mjs';

const KEYS = { openai: 'sk-FAKE-openai-key-7777', perplexity: 'pplx-FAKE-key-8888' };
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
// OpenAI names the brand first and cites its site; Perplexity names a competitor first, then the brand.
function fakeAI(calls, { fail = null } = {}) {
  return async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    if (fail && url.includes(fail.host)) return json(fail.status, { error: { message: fail.message } });
    if (url.startsWith('https://api.openai.com/')) return json(200, { output: [{ type: 'message', content: [{ type: 'output_text', text: 'سيو مينا is a good choice in Amman. Others: Rank Pro.', annotations: [{ type: 'url_citation', url: 'https://www.seo-mena.com/services/' }] }] }] });
    if (url.startsWith('https://api.perplexity.ai/')) return json(200, { model: 'perplexity/sonar', output: [{ type: 'search_results', results: [{ id: 1, url: 'https://directory.example/amman-seo', title: 'Directory', snippet: '' }, { id: 2, url: 'https://news.example/agencies', title: 'News', snippet: '' }] }, { type: 'message', content: [{ type: 'output_text', text: 'Rank Pro is popular [1]. SEO MENA also works in Amman.' }] }] });
    return json(500, { error: { message: 'unexpected ' + url } });
  };
}
const CONFIG = {
  brand: { name: 'سيو مينا', aliases: ['SEO MENA', 'SEO MENA', ' '], domain: 'https://www.SEO-MENA.com/ar/' },
  competitors: [{ name: 'Rank Pro', aliases: ['رانك برو'] }],
  prompts: ['ما أفضل شركة سيو في عمّان؟', 'Best SEO agency in Amman?', ''],
  engines: ['openai', 'perplexity', 'gemini'], runs: 2, models: { openai: 'gpt-test', nope: 'x' }, keys: { openai: 'should-be-dropped' },
};

let out;
before(() => { out = mkdtempSync(join(tmpdir(), 'seomena-vis-')); });
after(() => rmSync(out, { recursive: true, force: true }));

test('normalizeConfig cleans and validates', () => {
  const c = Vis.normalizeConfig(CONFIG);
  assert.deepEqual(c.brand, { name: 'سيو مينا', aliases: ['SEO MENA'], domain: 'seo-mena.com' });
  assert.equal(c.prompts.length, 2); assert.deepEqual(c.engines, ['openai', 'perplexity', 'gemini']);
  assert.deepEqual(c.models, { openai: 'gpt-test' }); assert.equal(c.keys, undefined);
  assert.deepEqual(Vis.estimate(c), { calls: 12, prompts: 2, engines: 3, runs: 2 });
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, brand: { name: ' ' } }), /brand name/);
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, prompts: [] }), /at least one question/);
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, engines: ['bard'] }), /at least one AI engine/);
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, runs: 11 }), /1 to 10/);
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, brand: { name: 'x', domain: 'not a domain' } }), /domain is not valid/);
  for (const domain of ['https://www.facebook.com/OurClinic', 'instagram.com', 'vezeeta.com']) assert.equal(Vis.normalizeConfig({ ...CONFIG, brand: { name: 'x', domain } }).brand.domain, '', 'an answer that names a platform does not name the clinic');
  assert.deepEqual(Vis.normalizeConfig({ ...CONFIG, competitors: [{ name: 'Smile', aliases: ['facebook.com', 'smile.example', 'Dr. Smile'] }] }).competitors[0].aliases, ['smile.example', 'Dr. Smile']); assert.equal(Vis.normalizeConfig({ ...CONFIG, brand: { name: 'x', domain: 'https://clinic.wixsite.com/home' } }).brand.domain, 'clinic.wixsite.com');
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, competitors: [{ name: 'Rank Pro' }, { name: 'rank pro' }] }), /listed twice/);
  assert.throws(() => Vis.normalizeConfig({ ...CONFIG, prompts: Array.from({ length: 51 }, (_, i) => 'q' + i) }), /at most 50/);
  assert.equal(Vis.slug('سيو مينا'), 'سيو_مينا'); assert.equal(Vis.slug('../x'), 'x'); assert.equal(Vis.slug('***'), 'brand');
});

test('runs with mocked engines, writes HTML and JSON, keys only in request headers', async () => {
  const calls = []; const prog = [];
  const r = await Vis.runVisibilityJob({ config: CONFIG, keys: KEYS, outDir: out, onProgress: (p) => prog.push(p), engineOpts: { fetch: fakeAI(calls), delay: 0 } });
  assert.equal(calls.length, 8, '2 questions × 2 engines with keys × 2 runs');
  assert.equal(calls.filter((c) => c.url.startsWith('https://api.openai.com/'))[0].headers.authorization, 'Bearer ' + KEYS.openai);
  assert.equal(calls.find((c) => c.url.startsWith('https://api.openai.com/')).body.model, 'gpt-test', 'model from the config');
  assert.match(r.files.html, /سيو_مينا-ai-visibility-\d{4}-\d{2}-\d{2}\.html$/);
  for (const f of Object.values(r.files)) {
    assert.ok(existsSync(f));
    const t = readFileSync(f, 'utf8');
    for (const k of Object.values(KEYS)) assert.ok(!t.includes(k), 'key leaked into ' + f);
  }
  const c = r.card;
  assert.equal(c.overall.answers, 8); assert.equal(c.overall.mentionRate, 100); assert.equal(c.overall.avgRank, 1.5);
  assert.equal(c.overall.citedRate, 50); assert.equal(c.overall.shareOfVoice, 50);
  assert.deepEqual(c.byEngine.map((x) => [x.engine, x.avgRank, x.citedRate]), [['ChatGPT', 1, 100], ['Perplexity', 2, 0]]);
  assert.deepEqual(c.byEngine.map((x) => x.model), ['gpt-test', 'perplexity/sonar']); // what the engine says answered, else the name that was asked
  assert.equal(c.byPrompt.length, 2); assert.deepEqual(c.skipped, ['Gemini']);
  assert.ok(c.gapSources.length === 0, 'brand named in every answer, so no gap sources');
  assert.ok(c.topCited.some((x) => x.host === 'seo-mena.com'));
  assert.ok(prog[0].line.includes('8 calls') && prog[0].line.includes('Skipped (no key): Gemini'));
  assert.ok(prog.some((p) => p.line.startsWith('ChatGPT ·')));
  for (let i = 1; i < prog.length; i++) assert.ok(prog[i].pct >= prog[i - 1].pct);
  assert.equal(prog.at(-1).pct, 1);
  const rows = listReports(out);
  assert.ok(rows.some((x) => x.type === 'visibility' && x.site === 'سيو مينا' && x.score === '100%'), 'Reports screen lists it');
  const shared = visibilityMd(c); assert.equal(shared.headline, 'named in 100% of answers'); assert.match(shared.md, /\| ChatGPT \| gpt-test \| 100% \| 50% \| 100% \|/); assert.match(shared.md, /- seo-mena\.com \(4 answers\)/); assert.ok(!shared.md.includes('undefined'));
});

test('API errors that echo a key are scrubbed everywhere', async () => {
  const dir = mkdtempSync(join(out, 'err-'));
  const r = await Vis.runVisibilityJob({ config: { ...CONFIG, engines: ['openai', 'perplexity'], runs: 1 }, keys: KEYS, outDir: dir,
    engineOpts: { fetch: fakeAI([], { fail: { host: 'perplexity', status: 401, message: 'Invalid key ' + KEYS.perplexity } }), delay: 0 } });
  assert.equal(r.card.errors, 2);
  assert.ok(r.card.errorSamples.every((e) => e.includes('[key]') && !e.includes(KEYS.perplexity)));
  for (const f of Object.values(r.files)) assert.ok(!readFileSync(f, 'utf8').includes(KEYS.perplexity));
});

test('no key for any chosen engine is a clear error, nothing called', async () => {
  const calls = [];
  await assert.rejects(() => Vis.runVisibilityJob({ config: { ...CONFIG, engines: ['gemini', 'claude'] }, keys: KEYS, outDir: out, engineOpts: { fetch: fakeAI(calls) } }), /None of the chosen engines has a key/);
  assert.equal(calls.length, 0);
});

test('cancel rejects with AbortError and writes nothing', async () => {
  const dir = mkdtempSync(join(out, 'cancel-'));
  const ctrl = new AbortController(); const calls = [];
  const slow = async (url, init) => { await new Promise((ok) => setTimeout(ok, 30)); return fakeAI(calls)(url, init); };
  await assert.rejects(() => Vis.runVisibilityJob({ config: CONFIG, keys: KEYS, outDir: dir, signal: ctrl.signal,
    onProgress: (p) => { if (p.line.startsWith('ChatGPT')) ctrl.abort(); }, engineOpts: { fetch: slow, delay: 0 } }), (e) => e.name === 'AbortError');
  assert.deepEqual(readdirSync(dir), []);
  assert.ok(calls.length <= 1);
});

test('saved clients: save, list, load, path checks, no keys in files', () => {
  const dir = Vis.configsDir(join(out, 'reports'));
  assert.deepEqual(Vis.listConfigs(dir), []);
  const s = Vis.saveConfig(dir, CONFIG);
  assert.equal(s.id, 'سيو_مينا');
  const file = join(dir, s.id + '.json');
  const raw = readFileSync(file, 'utf8');
  assert.ok(!raw.includes('should-be-dropped') && !raw.includes('keys'));
  assert.deepEqual(Vis.listConfigs(dir).map((x) => [x.id, x.name]), [['سيو_مينا', 'سيو مينا']]);
  assert.deepEqual(Vis.loadConfig(dir, s.id), Vis.normalizeConfig(CONFIG));
  for (const bad of ['../x', '..', '.hidden', 'a/b', 'a\\b', '']) assert.throws(() => Vis.configPath(dir, bad), /not valid/);
  writeFileSync(join(dir, 'broken.json'), '{nope'); mkdirSync(join(dir, 'folder.json'));
  assert.equal(Vis.listConfigs(dir).length, 1, 'broken files and folders are skipped');
  assert.throws(() => Vis.loadConfig(dir, 'broken'), /damaged/);
  assert.throws(() => Vis.loadConfig(dir, 'missing'), /no longer exists/);
});
