// Anthropic Messages API client for the strategy run. Every call forces one tool, so the answer is JSON that matches a schema.
// The key goes in a header only and is removed from any error text.

export const DEFAULT_STRATEGY_MODEL = 'claude-sonnet-5-5';
// USD per million tokens (input, output), from platform.claude.com models overview, Dec 2026. Unknown models use Sonnet prices.
export const PRICES = { 'claude-opus': [4, 20], 'claude-sonnet': [2, 10], 'claude-haiku': [0.1, 0.5], 'claude-fable': [8, 40] };
export const priceOf = (model) => { const k = Object.keys(PRICES).find((p) => String(model).startsWith(p)); return PRICES[k] || PRICES['claude-sonnet']; };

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
  const cost = () => { const [pi, po] = priceOf(model); return Math.round(((usage.input * pi + usage.output * po) / 1e6) * 100) / 100; };
  return { tool, usage: () => ({ ...usage, usd: cost(), model }) };
}
