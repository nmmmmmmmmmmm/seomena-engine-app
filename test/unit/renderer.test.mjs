// Renderer hygiene: the screens are plain scripts sharing one global scope, so a second top-level `function render...`
// silently replaces the first, and a repeated element id breaks the other screen. Both happened once; these keep it from coming back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(fileURLToPath(new URL('../../app/renderer/', import.meta.url)));
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !s.startsWith('http'));

test('no top-level name is declared in two renderer scripts', () => {
  const seen = new Map(); const dups = [];
  for (const s of scripts) {
    const src = readFileSync(join(dir, s), 'utf8');
    for (const m of src.matchAll(/^(?:const|let|var|function|async function|class) ([A-Za-z_$][\w$]*)/gm)) {
      if (seen.has(m[1]) && seen.get(m[1]) !== s) dups.push(`${m[1]} (${seen.get(m[1])}, ${s})`); else seen.set(m[1], s);
    }
  }
  assert.ok(scripts.length >= 8, 'found the renderer scripts');
  assert.deepEqual(dups, []);
});

test('no element id is used twice in index.html', () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))], []);
});
