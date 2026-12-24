// Settings: plain JSON in userData/settings.json; API keys encrypted (safeStorage, injected) in userData/keys.bin.
// The renderer never receives a key: only whether it is set and its last 4 characters.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { InputError } from './validate.mjs';
import { ENGINES, currentModel } from '../../engine/src/visibility.js';

export const KEY_NAMES = ['psi', 'places', 'kg', 'openai', 'gemini', 'perplexity', 'anthropic', 'serper', 'opr', 'gsc'];
export const KEY_LABELS = {
  psi: 'PageSpeed Insights', places: 'Places', kg: 'Knowledge Graph',
  openai: 'OpenAI', gemini: 'Gemini', perplexity: 'Perplexity', anthropic: 'Anthropic',
  serper: 'Serper (Google results, optional)', opr: 'Open PageRank (optional)', gsc: 'Google OAuth client secret (Search Console, optional)',
};

export function defaults(documents) {
  return {
    reportsDir: join(documents, 'SEO MENA Engine', 'reports'),
    whatsapp: '962794455040',
    maxPages: 40,
    psi: true,
    visibilityRuns: 3,
    strategyModel: 'claude-sonnet-5-5',
    models: Object.fromEntries(Object.entries(ENGINES).map(([id, e]) => [id, e.model])), // AI visibility
    lastScreen: 'home',
    window: { width: 1240, height: 820 },
    activeClient: '', // id of the client the screens are filled for (reports/clients/<id>.json)
    syncDir: '', // Claude sync folder; empty = the default (see sync.mjs)
    gscClientId: '', // Google OAuth client ID ("Desktop app") for Search Console; not secret, the secret and token are keys
    gscCountry: '',
    gscWeekly: true, // save a Search Console snapshot of every client once a week, while the app is open (gsc-weekly.mjs)
  };
}

function writeAtomic(file, data) {
  const tmp = file + '.tmp';
  writeFileSync(tmp, data);
  renameSync(tmp, file);
}

export function createSettings({ dir, documents, safeStorage }) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'settings.json');
  const keyFile = join(dir, 'keys.bin');
  const base = defaults(documents);
  let data = { ...base };
  if (existsSync(file)) {
    try { const j = JSON.parse(readFileSync(file, 'utf8')); data = { ...base, ...j, models: { ...base.models, ...(j.models || {}) } }; } catch { /* corrupt file: start from defaults */ }
  }
  for (const id of Object.keys(ENGINES)) data.models[id] = currentModel(id, data.models[id]); // our old defaults were saved with the file
  const save = () => writeAtomic(file, JSON.stringify(data, null, 2));

  const readKeys = () => {
    if (!existsSync(keyFile)) return {};
    try { return JSON.parse(safeStorage.decryptString(readFileSync(keyFile))); } catch { return {}; }
  };
  const writeKeys = (k) => {
    if (!safeStorage.isEncryptionAvailable()) throw new InputError('Encryption is not available on this computer, so keys cannot be saved.');
    writeAtomic(keyFile, safeStorage.encryptString(JSON.stringify(k)));
  };

  return {
    file, keyFile,
    get: () => structuredClone(data),
    // Only known, validated fields can be changed from the renderer.
    set(patch) {
      const p = patch || {};
      if ('reportsDir' in p) data.reportsDir = String(p.reportsDir);
      if ('whatsapp' in p) data.whatsapp = String(p.whatsapp).replace(/\D/g, '');
      if ('maxPages' in p) data.maxPages = Number(p.maxPages);
      if ('psi' in p) data.psi = !!p.psi;
      if ('visibilityRuns' in p) data.visibilityRuns = Number(p.visibilityRuns);
      if ('strategyModel' in p) data.strategyModel = String(p.strategyModel).trim() || base.strategyModel;
      if ('lastScreen' in p) data.lastScreen = String(p.lastScreen);
      if ('window' in p) data.window = p.window;
      if ('models' in p) for (const [k, v] of Object.entries(p.models || {})) if (k in base.models) data.models[k] = String(v).trim() || base.models[k];
      if ('activeClient' in p) data.activeClient = String(p.activeClient || '').slice(0, 80);
      if ('syncDir' in p) data.syncDir = String(p.syncDir || '');
      if ('gscClientId' in p) { const v = String(p.gscClientId || '').trim(); if (v && !/^[\w.-]{10,200}\.apps\.googleusercontent\.com$/.test(v)) throw new InputError('That is not a Google OAuth client ID (it ends in .apps.googleusercontent.com).'); data.gscClientId = v; }
      if ('gscCountry' in p) data.gscCountry = /^[A-Z]{2}$/.test(String(p.gscCountry || '')) ? String(p.gscCountry) : '';
      save();
      return this.get();
    },
    keyStatus() {
      const k = readKeys();
      return Object.fromEntries(KEY_NAMES.map((n) => [n, k[n] ? { set: true, last4: k[n].slice(-4) } : { set: false, last4: '' }]));
    },
    setKey(name, value) {
      if (!KEY_NAMES.includes(name)) throw new InputError('Unknown key.');
      const v = String(value ?? '').trim();
      if (!v || v.length > 400 || /\s/.test(v)) throw new InputError('Paste the key without spaces.');
      const k = readKeys(); k[name] = v; writeKeys(k);
      return this.keyStatus();
    },
    clearKey(name) {
      if (!KEY_NAMES.includes(name)) throw new InputError('Unknown key.');
      const k = readKeys(); delete k[name]; writeKeys(k);
      return this.keyStatus();
    },
    // Main process only: never send the result to the renderer.
    getKey: (name) => readKeys()[name] || '',
    // Tokens the app gets by itself (the Search Console refresh token). Stored with the keys, never listed or shown.
    getSecret: (name) => readKeys()['secret:' + name] || '',
    setSecret(name, value) { const k = readKeys(); if (value) k['secret:' + name] = String(value); else delete k['secret:' + name]; writeKeys(k); },
  };
}

// One cheap call per key. Errors are returned as text with the key masked.
export async function testKey(name, key, { fetch: f = fetch, models = {} } = {}) {
  if (!key) return { ok: false, message: 'No key saved.' };
  const mask = (s) => String(s || '').split(key).join('****').slice(0, 200);
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 90000);
  const get = async (url, init = {}) => {
    const res = await f(url, { ...init, signal: ctrl.signal });
    let body = null; try { body = await res.json(); } catch { /* not JSON */ }
    if (!res.ok) {
      const m = body && (body.error?.message || body.error?.type || body.message || (typeof body.error === 'string' ? body.error : ''));
      throw new Error(m || 'HTTP ' + res.status);
    }
    return body;
  };
  try {
    switch (name) {
      case 'psi': await get('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?category=seo&strategy=mobile&url=' + encodeURIComponent('https://example.com/') + '&key=' + encodeURIComponent(key)); break;
      case 'places': {
        const j = await get('https://maps.googleapis.com/maps/api/place/findplacefromtext/json?inputtype=textquery&fields=place_id&input=Amman&key=' + encodeURIComponent(key));
        if (j && j.status && j.status !== 'OK' && j.status !== 'ZERO_RESULTS') throw new Error(j.error_message || j.status);
        break;
      }
      case 'kg': await get('https://kgsearch.googleapis.com/v1/entities:search?limit=1&query=Amman&key=' + encodeURIComponent(key)); break;
      case 'openai': await get('https://api.openai.com/v1/models', { headers: { authorization: 'Bearer ' + key } }); break;
      case 'gemini': await get('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': key } }); break;
      case 'perplexity': await get('https://api.perplexity.ai/v1/agent', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model: currentModel('perplexity', models.perplexity), max_output_tokens: 16, input: 'Hi' }) }); break;
      case 'anthropic': await get('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }); break;
      case 'serper': await get('https://google.serper.dev/search', { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ q: 'amman', num: 1 }) }); break;
      case 'opr': await get('https://openpagerank.keywordseverywhere.com/v1/domains/bulk', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ domains: ['seo-mena.com'] }) }); break;
      case 'gsc': return { ok: true, message: 'Saved. Google checks it when you press Connect in the Search Console section.' };
      default: return { ok: false, message: 'Unknown key.' };
    }
    return { ok: true, message: 'OK' };
  } catch (e) {
    return { ok: false, message: e.name === 'AbortError' ? 'No answer within 90 seconds.' : mask(e.message) };
  } finally { clearTimeout(timer); }
}
