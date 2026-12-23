// One audit in a thread of its own, so that work on one website is never counted in the page times of another.
import { parentPort, workerData } from 'node:worker_threads';
import { createStore } from './store.mjs';
import { isOnline } from './polite.mjs';
import { auditSite, CRAWL } from './audits.mjs';

const { site, tries, area, dir, secrets, psiKey, gapMs, leadsTo, fast } = workerData; // the keys stay in memory
const real = globalThis.fetch; let log = [];
const row = await auditSite(site, { fetch: real, store: createStore(dir, { secrets }), tries, area, psiKey, gapMs, leadsTo, online: () => isOnline(real), crawl: fast ? { ...CRAWL, delay: 0 } : CRAWL, onLog: (l) => { log = l; }, onOffline: () => parentPort.postMessage({ offline: true }), ...(fast ? { sleep: async () => {} } : {}) });
parentPort.postMessage({ row, log });
