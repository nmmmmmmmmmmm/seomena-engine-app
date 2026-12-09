// Settings: plain JSON in userData/settings.json; API keys encrypted (safeStorage, injected) in userData/keys.bin.
// The renderer never receives a key: only whether it is set and its last 4 characters.
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { InputError } from './validate.mjs';

export const KEY_NAMES = ['psi', 'places', 'kg', 'openai', 'gemini', 'perplexity', 'anthropic'];
export const KEY_LABELS = {
  psi: 'PageSpeed Insights', places: 'Places', kg: 'Knowledge Graph',
  openai: 'OpenAI', gemini: 'Gemini', perplexity: 'Perplexity', anthropic: 'Anthropic',
};

export function defaults(documents) {
  return {
    reportsDir: join(documents, 'SEO MENA Engine', 'reports'),
    whatsapp: '962794455040',
    maxPages: 40,
    psi: true,
    visibilityRuns: 3,
    strategyModel: 'claude-sonnet-5-5',
    models: { openai: 'gpt-4.1-mini', gemini: 'gemini-2.5-flash', perplexity: 'sonar', claude: 'claude-haiku-4-5' },
    lastScreen: 'audit',
    window: { width: 1240, height: 820 },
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
      case 'perplexity': await get('https://api.perplexity.ai/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model: models.perplexity || 'sonar', max_tokens: 1, messages: [{ role: 'user', content: 'Hi' }] }) }); break;
      case 'anthropic': await get('https://api.anthropic.com/v1/models?limit=1', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' } }); break;
      default: return { ok: false, message: 'Unknown key.' };
    }
    return { ok: true, message: 'OK' };
  } catch (e) {
    return { ok: false, message: e.name === 'AbortError' ? 'No answer within 90 seconds.' : mask(e.message) };
  } finally { clearTimeout(timer); }
}
