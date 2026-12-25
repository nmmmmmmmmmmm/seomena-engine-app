// AI visibility: runs the engine's trackVisibility with keys from Settings and writes the same files as the CLI.
// Keys are passed in memory only; every file and every error text is scrubbed of them before it is written or returned.
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { trackVisibility, ENGINES, currentModel } from '../../engine/src/visibility.js';
import { renderVisibility } from '../../engine/src/report.js';
import { addressOf } from '../../engine/src/serp.js';
import { InputError } from './validate.mjs';

export const ENGINE_IDS = Object.keys(ENGINES);
// Settings key for each engine ("claude" uses the Anthropic key).
export const ENGINE_KEY = { openai: 'openai', gemini: 'gemini', perplexity: 'perplexity', claude: 'anthropic' };
const SHORT = { openai: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity', claude: 'Claude' };
const KEY_LABEL = { openai: 'OpenAI', gemini: 'Gemini', perplexity: 'Perplexity', anthropic: 'Anthropic' };
export const ENGINE_LIST = ENGINE_IDS.map((id) => ({ id, short: SHORT[id] || id, label: ENGINES[id].label, defaultModel: ENGINES[id].model, keyName: ENGINE_KEY[id], keyLabel: KEY_LABEL[ENGINE_KEY[id]] }));
export const LIMITS = { aliases: 30, competitors: 20, prompts: 50, text: 120, prompt: 500, runs: [1, 10] };

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
function list(v, max, maxLen, name) {
  const arr = (Array.isArray(v) ? v : String(v ?? '').split(/\r?\n/)).map(clean).filter(Boolean);
  const uniq = [...new Set(arr)];
  if (uniq.length > max) throw new InputError(`${name}: at most ${max}.`);
  for (const x of uniq) if (x.length > maxLen) throw new InputError(`${name}: one line is too long (at most ${maxLen} characters).`);
  return uniq;
}
/** facebook.com is nobody's name: as another name of a business it would count every answer that links to Facebook. */
const isName = (a) => { const A = /^\S+\.\S+$/.test(a) ? addressOf(a) : null; return !(A && !A.own && !A.page); };
export function cleanDomain(d) {
  d = clean(d).toLowerCase();
  if (!d) return ''; const A = addressOf(d); // before the path goes
  d = d.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '').replace(/:\d+$/, '');
  if (!/^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+$/u.test(d) || d.length > 253) throw new InputError('The domain is not valid. Use something like example.com.');
  return A && (!A.own || A.host === 'sites.google.com') ? '' : d; // facebook.com in an answer is not the clinic that has a page there
}

// Validates a config from the form or a saved file. Output is the engine's config format (also works with the CLI).
export function normalizeConfig(c = {}) {
  const b = c.brand || {};
  const name = clean(b.name);
  if (!name) throw new InputError('Enter the brand name.');
  if (name.length > LIMITS.text) throw new InputError('The brand name is too long.');
  const brand = { name, aliases: list(b.aliases, LIMITS.aliases, LIMITS.text, 'Brand aliases').filter((a) => a !== name && isName(a)), domain: cleanDomain(b.domain) };
  const compsIn = Array.isArray(c.competitors) ? c.competitors : [];
  if (compsIn.length > LIMITS.competitors) throw new InputError(`Competitors: at most ${LIMITS.competitors}.`);
  const competitors = compsIn.map((x) => {
    const n = clean(x && x.name);
    if (!n || n.length > LIMITS.text) throw new InputError('Every competitor needs a name (at most 120 characters).');
    return { name: n, aliases: list(x.aliases, LIMITS.aliases, LIMITS.text, 'Competitor aliases').filter((a) => a !== n && isName(a)) };
  });
  const seen = new Set([name.toLowerCase()]);
  for (const x of competitors) { if (seen.has(x.name.toLowerCase())) throw new InputError(`"${x.name}" is listed twice.`); seen.add(x.name.toLowerCase()); }
  const prompts = list((c.prompts || []).map((p) => (typeof p === 'string' ? p : p && p.text)), LIMITS.prompts, LIMITS.prompt, 'Questions');
  if (!prompts.length) throw new InputError('Add at least one question.');
  const engines = [...new Set(Array.isArray(c.engines) ? c.engines : [])].filter((e) => ENGINE_IDS.includes(e));
  if (!engines.length) throw new InputError('Choose at least one AI engine.');
  const runs = Number(c.runs ?? 3);
  if (!Number.isInteger(runs) || runs < LIMITS.runs[0] || runs > LIMITS.runs[1]) throw new InputError('Runs must be a whole number from 1 to 10.');
  const models = {};
  for (const [k, v] of Object.entries(c.models || {})) { if (!ENGINE_IDS.includes(k)) continue; const m = clean(v); if (m.length > 80) throw new InputError('A model name is too long.'); if (m) models[k] = currentModel(k, m); }
  return { brand, competitors, prompts, engines, runs, models };
}

export const estimate = (cfg) => ({ calls: cfg.prompts.length * cfg.engines.length * cfg.runs, prompts: cfg.prompts.length, engines: cfg.engines.length, runs: cfg.runs });

// File names keep Arabic and Latin letters; anything else becomes "_".
export const slug = (s) => clean(s).replace(/[^\p{L}\p{N}.-]+/gu, '_').replace(/^[_.]+|[_.]+$/g, '').slice(0, 80) || 'brand';
export const scrubKeys = (s, keys) => { let t = String(s ?? ''); for (const k of Object.values(keys || {})) if (k && k.length >= 6) t = t.split(k).join('[key]'); return t; };

const pct = (x) => Math.round((x || 0) * 100);
export function resultCard(V) {
  const row = (x) => ({ answers: x.answers, mentioned: x.mentioned, mentionRate: pct(x.mentionRate), ci95: (x.ci95 || [0, 0]).map(pct), shareOfVoice: pct(x.shareOfVoice), avgRank: x.avgRank, citedRate: pct(x.citedRate) });
  return {
    brand: V.config.brand.name, domain: V.config.brand.domain || '', at: V.at, runs: V.config.runs,
    overall: row(V.overall), entities: V.overall.entities,
    byEngine: Object.entries(V.byEngine).map(([id, x]) => ({ id, engine: SHORT[id] || id, model: (x.models || []).join(', ') || null, ...row(x) })), // the model that answered; null in results saved before 0.7.0
    byPrompt: V.byPrompt.map((x) => ({ prompt: x.prompt, ...row(x) })),
    topCited: V.topCited, gapSources: V.gapSources,
    skipped: V.skipped.map((id) => SHORT[id] || id), errors: V.errors.length, errorSamples: V.errors.slice(0, 3).map((e) => `${SHORT[e.engine] || e.engine}: ${e.error}`),
  };
}

// Runs one tracker job. keys: { openai, gemini, perplexity, claude } (engine ids), from Settings.
export async function runVisibilityJob({ config, keys = {}, outDir, signal, onProgress = () => {}, engineOpts = {} }) {
  const cfg = normalizeConfig(config);
  const withKey = cfg.engines.filter((e) => keys[e]);
  const noKey = cfg.engines.filter((e) => !keys[e]);
  if (!withKey.length) throw new InputError('None of the chosen engines has a key. Add one in Settings.');
  const run = { ...cfg, engines: withKey };
  const total = estimate(run).calls; let n = 0;
  const say = (line, p) => onProgress({ line: scrubKeys(line, keys), pct: p });
  say(`Asking ${withKey.map((e) => SHORT[e]).join(', ')}: ${total} ${total === 1 ? 'call' : 'calls'}.` + (noKey.length ? ` Skipped (no key): ${noKey.map((e) => SHORT[e]).join(', ')}.` : ''), 0);
  const log = (m) => { say(String(m).replace(/^(\w+) ·/, (all, id) => (SHORT[id] ? SHORT[id] + ' ·' : all)), Math.min(0.99, n / total)); n++; };
  const passKeys = Object.fromEntries(withKey.map((e) => [e, keys[e]]));
  const V = await trackVisibility(run, { keys: passKeys, signal, log, ...engineOpts });
  for (const e of noKey) if (!V.skipped.includes(e)) V.skipped.push(e);
  V.errors = V.errors.map((e) => ({ ...e, error: scrubKeys(e.error, keys) }));
  mkdirSync(outDir, { recursive: true });
  const base = join(outDir, slug(cfg.brand.name) + '-ai-visibility-' + V.at.slice(0, 10));
  const files = { html: base + '.html', json: base + '.json' };
  writeFileSync(files.json, scrubKeys(JSON.stringify(V, null, 2), keys));
  writeFileSync(files.html, scrubKeys(renderVisibility(V), keys));
  say(`Done: ${V.overall.answers} answers` + (V.errors.length ? `, ${V.errors.length} failed calls` : '') + '.', 1);
  return { files, card: resultCard(V) };
}

// Saved configs: <reports>/visibility-configs/<slug>.json
export const configsDir = (reportsDir) => join(reportsDir, 'visibility-configs');
const ID_RE = /^[\p{L}\p{N}._-]{1,80}$/u;
export function configPath(dir, id) {
  id = String(id ?? '');
  if (!ID_RE.test(id) || id.startsWith('.')) throw new InputError('That saved client is not valid.');
  const root = resolve(dir) + sep; const f = resolve(dir, id + '.json');
  if (!f.startsWith(root)) throw new InputError('That saved client is not valid.');
  return f;
}
export function listConfigs(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    const id = f.slice(0, -5); if (!ID_RE.test(id)) continue;
    const p = join(dir, f);
    try { const st = statSync(p); if (!st.isFile()) continue; const c = JSON.parse(readFileSync(p, 'utf8')); out.push({ id, name: clean(c.brand && c.brand.name) || id, mtime: st.mtimeMs }); } catch { /* skip broken files */ }
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
export function saveConfig(dir, config) {
  const cfg = normalizeConfig(config);
  mkdirSync(dir, { recursive: true });
  const id = slug(cfg.brand.name);
  writeFileSync(configPath(dir, id), JSON.stringify(cfg, null, 2));
  return { id, config: cfg };
}
export function loadConfig(dir, id) {
  const f = configPath(dir, id);
  if (!existsSync(f)) throw new InputError('That saved client no longer exists.');
  let c; try { c = JSON.parse(readFileSync(f, 'utf8')); } catch { throw new InputError('That saved client file is damaged.'); }
  return normalizeConfig(c);
}
