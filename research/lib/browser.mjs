// Hidden browser windows for pages of other people's websites. Runs in Electron. The pages get nothing from this computer: no
// Node, a sandbox, a memory-only profile, no permissions, no certificates, no downloads, no new windows. Pictures are not loaded.
// Every page gets a window of its own, so a page that hangs, prints or closes itself cannot spoil the next one.
// robots.txt holds here too: for the page, for every address it leads to, and for the scripts, frames and data it loads from its
// own website. What was left out that way is counted (closedParts). Google's browser does the same.
import { app, BrowserWindow, session } from 'electron';
import { UA } from '../../app/backend/content.mjs';
import { siteOfUrl } from './host.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const MAX = 3 * 1024 * 1024;
const READ = '({ url: location.href, html: document.documentElement.outerHTML, text: document.body ? document.body.innerText : "" })';
export const CLOSED = 'closed by robots.txt'; const NO_PAGE = 'no page at this address (a download or an empty answer)';

const tabs = new Map(); // open page -> { site, allowed, closed (parts left out), shut (it led to a closed address), done }
/** A website may ask for a personal certificate of this computer's owner. Without this answer Electron would send the first one. */
const noCertificate = (e, page, url, list, answer) => { e.preventDefault(); answer(); };

/** open(url) -> { status, url, html, text } or { status, error }. allowed(url) says whether robots.txt lets us open an address. */
export function createBrowser({ allowed, timeoutMs = 30000, settleMs = 3000 }) {
  const own = session.fromPartition('research'); // in memory only
  own.setPermissionRequestHandler((w, p, answer) => answer(false)); own.setPermissionCheckHandler(() => false); own.setDevicePermissionHandler(() => false); own.setSpellCheckerEnabled(false);
  app.off('select-client-certificate', noCertificate); app.on('select-client-certificate', noCertificate); // once, also with a second browser
  own.on('will-download', (e, item, page) => { e.preventDefault(); if (tabs.has(page)) tabs.get(page).done(NO_PAGE); }); // nothing is ever saved
  own.webRequest.onBeforeRequest((d, answer) => {
    const tab = tabs.get(d.webContents); const main = d.resourceType === 'mainFrame';
    if (!/^https?:/i.test(d.url) || (!main && (!tab || siteOfUrl(d.url) !== tab.site))) return answer({}); // fonts, maps and other parts from elsewhere load as in any browser
    const no = () => { if (tab && main) tab.shut = true; else if (tab) tab.closed++; answer({ cancel: true }); };
    return void (tab ? tab.allowed : allowed)(d.url).then((ok) => { if (!ok) return no(); if (tab && main) tab.site = siteOfUrl(d.url); return answer({}); }, no);
  });
  let agent = '';

  async function open(url) {
    const win = new BrowserWindow({ show: false, width: 1280, height: 900, webPreferences: { session: own, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, images: false, backgroundThrottling: false, disableDialogs: true, spellcheck: false } }); const page = win.webContents;
    page.setWindowOpenHandler(() => ({ action: 'deny' })); page.setAudioMuted(true); for (const e of ['will-navigate', 'will-redirect']) page.on(e, (event, to) => { if (!/^https?:/i.test(event.url || to)) event.preventDefault(); });
    // The browser's own name without the app's, and our crawler's name added, the way Google's crawler does it.
    agent ||= `${page.getUserAgent().replace(/\s(?:Electron|seo[^/\s]*)\/\S+/gi, '')} (${UA.replace(/^.*\((.*)\)$/, '$1')})`;
    let status = null; let limit; let quiet; const tab = { site: siteOfUrl(url), allowed, closed: 0, shut: false, done: () => {} }; tabs.set(page, tab);
    const failed = (error) => ({ status, error: tab.shut ? CLOSED : error });
    try {
      const ended = new Promise((done) => {
        // An empty answer or a download ends the loading without a page. A script can also start the next page at that moment, so it waits a little.
        const nothing = () => { clearTimeout(quiet); if (status == null) quiet = setTimeout(() => done(NO_PAGE), 3000); }; tab.done = (why) => { if (status == null) done(why); };
        page.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) clearTimeout(quiet); }); page.on('did-stop-loading', nothing);
        page.on('did-navigate', (e, to, code) => { status = code; clearTimeout(quiet); }); page.on('did-finish-load', () => { if (status != null) done(''); });
        page.on('did-fail-load', (e, code, why, to, main) => { if (!main) return; if (code === -20) done(CLOSED); else if (code !== -3) done(why || 'error ' + code); else nothing(); });
        page.on('render-process-gone', () => done('the page crashed')); page.on('destroyed', () => done('the page closed itself')); limit = setTimeout(() => done('slow'), timeoutMs);
      });
      page.loadURL(url, { userAgent: agent }).catch(() => {}); const why = await ended;
      if (why && why !== 'slow') return failed(why); if (status == null) return failed(`no answer in ${Math.round(timeoutMs / 1000)} seconds`);
      if (!why) await wait(settleMs); // late scripts
      if (win.isDestroyed()) return failed('the page closed itself');
      page.stop(); const r = await Promise.race([page.executeJavaScript(READ), wait(8000).then(() => null)]);
      if (!r || !/^https?:/i.test(r.url)) return failed('the page did not answer');
      return { status, url: r.url, html: String(r.html).slice(0, MAX), text: String(r.text).slice(0, 200000), ...(tab.closed ? { closedParts: tab.closed } : {}), ...(why ? { slow: true } : {}) };
    } finally { tabs.delete(page); clearTimeout(limit); clearTimeout(quiet); if (!win.isDestroyed()) win.destroy(); }
  }
  return { open, agent: () => agent };
}
