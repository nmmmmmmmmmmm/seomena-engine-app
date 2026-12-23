// Only one collector at a time: two of them would use the free searches twice and open the websites twice as often.
// A lock holds a process number and is touched every 20 seconds while its program lives. A lock that nobody has touched for a
// while is left over (the window was closed, the computer was switched off), also when Windows has given its number to another program.
import { readFileSync, writeFileSync, rmSync, mkdirSync, statSync, utimesSync } from 'node:fs';
import { dirname } from 'node:path';

export const FRESH_MS = 2 * 60000;
export const isAlive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
/** The process number of a running collector, or 0. */
export function lockedBy(file, { alive = isAlive, freshMs = FRESH_MS } = {}) { try { const { pid } = JSON.parse(readFileSync(file, 'utf8')); return pid && pid !== process.pid && Date.now() - statSync(file).mtimeMs < freshMs && alive(pid) ? pid : 0; } catch { return 0; } }
/** Take the lock. Returns a function that gives it back, or null when another one is running. */
export function takeLock(file, o = {}) {
  mkdirSync(dirname(file), { recursive: true }); const mine = JSON.stringify({ pid: process.pid, at: new Date().toISOString() }); const isMine = () => { try { return JSON.parse(readFileSync(file, 'utf8')).pid === process.pid; } catch { return false; } };
  for (let i = 0; i < 2; i++) {
    try {
      writeFileSync(file, mine, { flag: 'wx' }); const beat = setInterval(() => { try { if (isMine()) utimesSync(file, new Date(), new Date()); } catch { /* the next beat */ } }, 20000); beat.unref();
      return () => { clearInterval(beat); if (isMine()) rmSync(file, { force: true }); };
    } catch (e) { if (e.code !== 'EEXIST') throw e; if (lockedBy(file, o)) return null; rmSync(file, { force: true }); }
  }
  return null;
}
