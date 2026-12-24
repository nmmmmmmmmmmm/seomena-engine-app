// Keeps what the black window shows in a file as well (research/data/log.txt), so a problem can be looked up later without a
// photo of the screen. Only the collector's own lines get here; error texts are cleaned from keys before. Never in git.
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/** note(text) adds the text to the file, every line with the time. If the file cannot be written, the window still shows it. */
export const createLog = (file) => (text) => { try { mkdirSync(dirname(file), { recursive: true }); const at = new Date().toISOString().slice(0, 19).replace('T', ' '); appendFileSync(file, String(text).split('\n').map((l) => `${at}  ${l}\n`).join('')); } catch { /* the window shows it */ } };
