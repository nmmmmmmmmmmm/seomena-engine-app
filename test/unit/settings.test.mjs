import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSettings, testKey } from '../../app/backend/settings.mjs';

// Stand-in for Electron safeStorage: reversible but not plain text.
const fakeSafe = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(Buffer.from(s, 'utf8').map((b) => b ^ 0x5a)),
  decryptString: (b) => Buffer.from(b.map((x) => x ^ 0x5a)).toString('utf8'),
};

test('keys are stored encrypted and only status + last 4 come back', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-set-'));
  const s = createSettings({ dir, documents: '/docs', safeStorage: fakeSafe });
  assert.equal(s.get().reportsDir, join('/docs', 'SEO MENA Engine', 'reports'));
  assert.equal(s.get().whatsapp, '962794455040');
  assert.equal(s.get().maxPages, 40);
  const st = s.setKey('psi', 'AIzaSyTESTKEY12345678wxyz');
  assert.deepEqual(st.psi, { set: true, last4: 'wxyz' });
  assert.deepEqual(st.places, { set: false, last4: '' });
  assert.ok(!JSON.stringify(st).includes('AIzaSy'));
  const raw = readFileSync(join(dir, 'keys.bin'));
  assert.ok(!raw.toString('utf8').includes('AIzaSy'), 'key must not be stored in plain text');
  s.set({ maxPages: 50, visibilityRuns: 5, unknownField: 'x' });
  assert.equal(s.get().visibilityRuns, 5); assert.equal(s.get().unknownField, undefined);
  assert.ok(!readFileSync(join(dir, 'settings.json'), 'utf8').includes('AIzaSy'));
  assert.ok(!JSON.stringify(s.get()).includes('AIzaSy'));
  assert.equal(s.getKey('psi'), 'AIzaSyTESTKEY12345678wxyz');
  // Survives a restart.
  const s2 = createSettings({ dir, documents: '/docs', safeStorage: fakeSafe });
  assert.equal(s2.keyStatus().psi.last4, 'wxyz');
  s2.clearKey('psi');
  assert.equal(s2.keyStatus().psi.set, false);
  assert.throws(() => s2.setKey('nope', 'x'));
  assert.throws(() => s2.setKey('psi', 'has space'));
  rmSync(dir, { recursive: true, force: true });
});

test('no keys are written when encryption is unavailable', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-set-'));
  const s = createSettings({ dir, documents: '/docs', safeStorage: { ...fakeSafe, isEncryptionAvailable: () => false } });
  assert.throws(() => s.setKey('psi', 'abc'), /Encryption is not available/);
  assert.ok(!existsSync(join(dir, 'keys.bin')));
  rmSync(dir, { recursive: true, force: true });
});

test('settings persist and only known fields change', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-set-'));
  const s = createSettings({ dir, documents: '/docs', safeStorage: fakeSafe });
  s.set({ maxPages: 80, whatsapp: '+962 79 000 1111', evil: 1, models: { openai: 'gpt-x', bad: 'y' } });
  const s2 = createSettings({ dir, documents: '/docs', safeStorage: fakeSafe });
  assert.equal(s2.get().maxPages, 80); assert.equal(s2.get().whatsapp, '962790001111');
  assert.equal(s2.get().evil, undefined); assert.equal(s2.get().models.openai, 'gpt-x'); assert.equal(s2.get().models.bad, undefined);
  rmSync(dir, { recursive: true, force: true });
});

test('AI models: our old saved defaults become the defaults of today, a chosen model stays', () => {
  const dir = mkdtempSync(join(tmpdir(), 'seomena-set-'));
  writeFileSync(join(dir, 'settings.json'), JSON.stringify({ maxPages: 60, models: { openai: 'gpt-4.1-mini', gemini: 'gemini-2.5-flash', perplexity: 'sonar', claude: 'claude-sonnet-5-6' } }));
  const s = createSettings({ dir, documents: '/docs', safeStorage: fakeSafe });
  assert.deepEqual(s.get().models, { openai: 'gpt-6-luna', gemini: 'gemini-3.5-flash-lite', perplexity: 'perplexity/sonar', claude: 'claude-sonnet-5-6' }); assert.equal(s.get().maxPages, 60);
  rmSync(dir, { recursive: true, force: true });
});

test('the Perplexity key test uses the address and the model of the real run', async () => {
  let asked; const r = await testKey('perplexity', 'pplx-123456', { models: { perplexity: 'sonar' }, fetch: async (url, init) => { asked = { url, body: JSON.parse(init.body) }; return { ok: true, status: 200, json: async () => ({}) }; } });
  assert.equal(r.ok, true); assert.equal(asked.url, 'https://api.perplexity.ai/v1/agent'); assert.equal(asked.body.model, 'perplexity/sonar'); assert.ok(asked.body.max_output_tokens <= 20 && !asked.body.tools, 'a key test buys no search');
});

test('key test masks the key in error text', async () => {
  const key = 'sk-secret-123456';
  const fetch = async () => ({ ok: false, status: 401, json: async () => ({ error: { message: `Incorrect API key provided: ${key}` } }) });
  const r = await testKey('openai', key, { fetch });
  assert.equal(r.ok, false);
  assert.ok(!r.message.includes(key)); assert.ok(r.message.includes('****'));
  const ok = await testKey('anthropic', key, { fetch: async () => ({ ok: true, status: 200, json: async () => ({ data: [] }) }) });
  assert.deepEqual(ok, { ok: true, message: 'OK' });
  assert.equal((await testKey('psi', '')).ok, false);
});
