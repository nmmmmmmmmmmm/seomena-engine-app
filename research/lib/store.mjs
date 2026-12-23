// Files of a collection run. Every text is checked against the API keys before it is written, so no key can end up in the data.
// Writes go to a temporary file first and are then renamed, so a run that is stopped never leaves half a file behind.
import { mkdirSync, writeFileSync, readFileSync, existsSync, renameSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
// OneDrive and virus scanners hold a new file for a moment, so a rename on Windows can fail once or twice.
function moveInto(tmp, file) {
  for (let i = 0; ; i++) {
    try { renameSync(tmp, file); return; } catch (e) { if (i >= 8 || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e; pause(150 * (i + 1)); }
  }
}

/** The text of an answer, read as UTF-8 like the engine reads it. Pages in an older Arabic encoding (windows-1256) lose their
 *  letters that way, so for those the bytes are kept too. */
export async function readBody(res, max) {
  const all = Buffer.from(await res.arrayBuffer()); const text = new TextDecoder().decode(all);
  return { text: text.slice(0, max), ...(text.length > max ? { cut: true } : {}), ...(text.includes('\uFFFD') ? { base64: all.subarray(0, max).toString('base64') } : {}) };
}

export const idOf = (s) => createHash('sha1').update(String(s)).digest('hex').slice(0, 20);
/** A host as a file name (letters, digits, dot and dash only). */
export const fileName = (s) => String(s).toLowerCase().replace(/[^a-z0-9.-]+/g, '_').slice(0, 120);

export function createStore(dir, { secrets = [] } = {}) {
  mkdirSync(dir, { recursive: true });
  const hidden = [...new Set(secrets.filter((s) => s && String(s).length >= 6).flatMap((s) => [String(s), encodeURIComponent(String(s))]))];
  let scrubbed = 0;
  const clean = (text) => { let t = String(text); for (const s of hidden) if (t.includes(s)) { t = t.split(s).join('[key]'); scrubbed++; } return t; };
  const path = (...p) => join(dir, ...p);
  const write = (rel, data) => { const f = path(rel); mkdirSync(dirname(f), { recursive: true }); const tmp = `${f}.${process.pid}.tmp`; try { writeFileSync(tmp, data); moveInto(tmp, f); } catch (e) { rmSync(tmp, { force: true }); throw e; } return f; };
  return {
    dir, path, clean,
    get scrubbed() { return scrubbed; },
    has: (rel) => existsSync(path(rel)),
    list: (rel) => (existsSync(path(rel)) ? readdirSync(path(rel)).filter((f) => !f.endsWith('.tmp')).sort() : []),
    json: (rel, value) => write(rel, clean(JSON.stringify(value, null, 1))),
    readJson: (rel) => JSON.parse(readFileSync(path(rel), 'utf8')),
    gz: (rel, value) => write(rel, gzipSync(clean(typeof value === 'string' ? value : JSON.stringify(value)))),
    readGz: (rel) => JSON.parse(gunzipSync(readFileSync(path(rel))).toString('utf8')),
    /** One JSON value per line, compressed: many pages in one file, which OneDrive handles better than thousands of files. */
    jsonl: (rel, values) => write(rel, gzipSync(clean(values.map((v) => JSON.stringify(v)).join('\n')))),
    readJsonl: (rel) => gunzipSync(readFileSync(path(rel))).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)),
  };
}
