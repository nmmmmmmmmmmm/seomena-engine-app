// Anthropic Messages API client for the strategy run. Every call forces one tool, so the answer is JSON that matches a schema.
// The key goes in a header only and is removed from any error text.

export const DEFAULT_STRATEGY_MODEL = 'claude-sonnet-5-5';
// USD per million tokens (input, output), from platform.claude.com pricing and models overview, Dec 2026.
// Current models by family; older models that are still callable by exact ID (a date suffix is ignored). Haiku 5.5 input is
// $0.10 for prompts up to 100k tokens (GEO Lab prompts are far below). Unknown models use Sonnet prices.
export const PRICES = { 'claude-opus': [4, 20], 'claude-sonnet': [2, 10], 'claude-haiku': [0.1, 0.5], 'claude-fable': [8, 40] };
export const LEGACY_PRICES = {
  'claude-haiku-4-5': [1, 5], 'claude-haiku-3-5': [0.8, 4], 'claude-sonnet-5': [2, 10], 'claude-sonnet-4-6': [3, 15], 'claude-sonnet-4-5': [3, 15], 'claude-sonnet-4': [3, 15],
  'claude-opus-5': [5, 25], 'claude-opus-4-5': [5, 25], 'claude-opus-4-1': [15, 75], 'claude-opus-4': [15, 75], 'claude-fable-5': [10, 50],
};
/** USD with cents, or a tenth of a cent under $1, so small runs don't show as $0. */
export const roundUsd = (x) => (x >= 1 ? Math.round(x * 100) / 100 : Math.round(x * 1000) / 1000);
export const priceOf = (model) => {
  const id = String(model || '').replace(/-\d{8}$/, '').replace(/-0$/, '');
  if (LEGACY_PRICES[id]) return LEGACY_PRICES[id];
  const k = Object.keys(PRICES).find((p) => id.startsWith(p)); return PRICES[k] || PRICES['claude-sonnet'];
};
/** Claude 5 generation: no temperature, thinking on unless disabled (Opus and Fable think always), ~30% more tokens per text. */
export const isGen5 = (model) => /^claude-(haiku|sonnet|opus|fable|mythos)-5/.test(String(model || ''));
const thinksAlways = (model) => /^claude-(opus|fable|mythos)-5/.test(String(model || ''));

const scrub = (s, key) => { s = String(s ?? ''); return key ? s.split(key).join('[key]') : s; };
const sleep = (ms, signal) => new Promise((ok) => { const t = setTimeout(done, ms); function done() { clearTimeout(t); if (signal) signal.removeEventListener('abort', done); ok(); } if (signal) signal.addEventListener('abort', done, { once: true }); });
const abortError = () => { const e = new Error('Cancelled'); e.name = 'AbortError'; return e; };

export function createLlm({ key, model = DEFAULT_STRATEGY_MODEL, fetch: f = fetch, signal = null, timeout = 240000, retries = 3 } = {}) {
  if (!key) throw new Error('No Anthropic key in Settings. The strategy run needs it.');
  const usage = { calls: 0, input: 0, output: 0 };
  async function tool({ system, user, name, description, schema, maxTokens = 8000 }) {
    const body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }], tools: [{ name, description, input_schema: schema }], tool_choice: { type: 'tool', name } };
    let lastErr = '';
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw abortError();
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
      const onAbort = () => ctrl.abort(); if (signal) signal.addEventListener('abort', onAbort, { once: true });
      let r; let j;
      try {
        r = await f('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: ctrl.signal });
        j = await r.json().catch(() => ({}));
      } catch (e) {
        if (signal && signal.aborted) throw abortError();
        lastErr = e.name === 'AbortError' ? 'timeout' : scrub(e.message, key);
        await sleep(2000 * (attempt + 1), signal); continue;
      } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); }
      if (r.status === 429 || r.status === 529 || r.status >= 500) {
        lastErr = `HTTP ${r.status}`;
        const ra = Number(r.headers.get('retry-after')); await sleep((Number.isFinite(ra) && ra > 0 ? ra * 1000 : 3000 * (attempt + 1)), signal); continue;
      }
      if (!r.ok) throw new Error(scrub(`Anthropic API: HTTP ${r.status} ${(j.error && (j.error.message || j.error.type)) || ''}`.trim(), key));
      usage.calls++; usage.input += (j.usage && j.usage.input_tokens) || 0; usage.output += (j.usage && j.usage.output_tokens) || 0;
      if (j.stop_reason === 'max_tokens') { lastErr = 'the answer was cut off (max tokens)'; body.max_tokens = Math.min(32000, body.max_tokens * 2); continue; }
      const block = (j.content || []).find((b) => b.type === 'tool_use' && b.name === name);
      if (!block || typeof block.input !== 'object') { lastErr = 'no structured answer'; continue; }
      return block.input;
    }
    throw new Error(scrub(`Anthropic API failed after ${retries + 1} tries: ${lastErr}`, key));
  }
  // Free-text answer (used by the GEO Lab, which needs prose with citation markers, not JSON).
  async function text({ system, user, maxTokens = 900, temperature = 0.7 }) {
    // Claude 5 models take no temperature; Haiku and Sonnet 5 get thinking off, Opus and Fable (always thinking) get room for it.
    const body = { model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] };
    if (!isGen5(model)) body.temperature = temperature;
    else if (thinksAlways(model)) body.max_tokens = maxTokens + 4000;
    else body.thinking = { type: 'disabled' };
    let lastErr = ''; let relaxed = false;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (signal && signal.aborted) throw abortError();
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
      const onAbort = () => ctrl.abort(); if (signal) signal.addEventListener('abort', onAbort, { once: true });
      let r; let j;
      try {
        r = await f('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: ctrl.signal });
        j = await r.json().catch(() => ({}));
      } catch (e) {
        if (signal && signal.aborted) throw abortError();
        lastErr = e.name === 'AbortError' ? 'timeout' : scrub(e.message, key);
        await sleep(2000 * (attempt + 1), signal); continue;
      } finally { clearTimeout(t); if (signal) signal.removeEventListener('abort', onAbort); }
      if (r.status === 429 || r.status === 529 || r.status >= 500) { lastErr = `HTTP ${r.status}`; const ra = Number(r.headers.get('retry-after')); await sleep((Number.isFinite(ra) && ra > 0 ? ra * 1000 : 3000 * (attempt + 1)), signal); continue; }
      const msg = (j.error && (j.error.message || j.error.type)) || '';
      // A model that refuses a sampling or thinking setting gets one retry without them (and room for thinking).
      if (r.status === 400 && !relaxed && /temperature|top_p|top_k|thinking/i.test(msg)) { relaxed = true; delete body.temperature; delete body.thinking; body.max_tokens += 4000; attempt--; continue; }
      if (!r.ok) throw new Error(scrub(`Anthropic API: HTTP ${r.status} ${msg}`.trim(), key));
      usage.calls++; usage.input += (j.usage && j.usage.input_tokens) || 0; usage.output += (j.usage && j.usage.output_tokens) || 0;
      const out = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
      if (!out && j.stop_reason === 'max_tokens') { lastErr = 'the answer was cut off (max tokens)'; body.max_tokens = Math.min(32000, body.max_tokens * 2); continue; }
      return out;
    }
    throw new Error(scrub(`Anthropic API failed after ${retries + 1} tries: ${lastErr}`, key));
  }
  const cost = () => { const [pi, po] = priceOf(model); return roundUsd((usage.input * pi + usage.output * po) / 1e6); };
  return { tool, text, usage: () => ({ ...usage, usd: cost(), model }) };
}
