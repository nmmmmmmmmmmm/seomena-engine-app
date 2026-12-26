// Before anything is pushed. The repository is public, and no clinic may be named in it. This looks through every commit a push would send
// for the websites, page names and numbers of the clinics in the private data of this computer (research/checks, research/data*, out/final-*).
//   node research/privacy.mjs                 every commit that is on no remote branch yet
//   node research/privacy.mjs --base=<ref>    every commit after that one
//   node research/privacy.mjs --data=<a>,<b>  more folders with collected data (serps.json, sites.json, clinics.json)
// It ends with code 1 when it finds something. Found with it on 26 Dec 2026: the number of a real Facebook page and the numbers of two doctors in
// a directory stood in a test, copied from a tester's report. They were taken out of the test and out of the commits before the first push.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOCIAL, VIDEO, LISTINGS, REFERENCE, kindOf } from '../engine/src/serp.js';
import { hostOf, siteOf, under } from './lib/host.mjs';

/** Parts of an address on a platform that name nobody. */
const GENERIC = /^(?:profile\.php|people|pages|posts?|videos?|photos?|reels?|watch|company|groups?|events?|stories|explore|hashtag|share|p|in|jordan|amman|doctors?|clinics?|details|search|category|dentists?|dermatology|physiotherapy|about|home|index)$/i;
const PLATFORMS = [...SOCIAL, ...VIDEO, ...LISTINGS, ...REFERENCE];
/** Where a business has a page with a name of its own. In a forum the name in the address is that of a talk. */
const PAGES = ['facebook.com', 'instagram.com', 'tiktok.com', 'linkedin.com', 'youtube.com', 'x.com', 'twitter.com', 'snapchat.com', 'threads.net'];

/**
 * What must not stand in the repository → Map: text -> why. clinics: addresses of clinic websites; links: addresses from Google's results.
 * A website that the engine names itself (a directory, a social network, a reference site) is no secret, and neither is a university or a ministry.
 * A page on a platform is: its name, and its number.
 */
export function privateTokens({ clinics = [], links = [], platforms = PLATFORMS } = {}) {
  const out = new Map(); const add = (t, why) => { const k = String(t).toLowerCase(); if (k.length >= 5 && !out.has(k)) out.set(k, why); };
  const known = (h, url) => under(h, platforms) || under(siteOf(h), platforms) || ['reference', 'big', 'listing'].includes(kindOf({ url, title: '' }));
  // The list of clinics from Google's results is a first guess: a directory in it that the engine names itself stays a directory.
  for (const c of clinics) { const url = /^https?:/i.test(c) ? c : `https://${c}`; const h = hostOf(url); if (h && !known(h, url)) add(siteOf(h), 'the website of a clinic'); }
  for (const link of links) {
    let u; try { u = new URL(link); } catch { continue; } const h = hostOf(link); if (!h) continue;
    if (!under(h, platforms) && !under(siteOf(h), platforms)) { if (!known(h, link)) add(siteOf(h), 'a website from Google\'s first page'); continue; }
    let path = u.pathname; try { path = decodeURIComponent(path); } catch { /* as it is */ }
    for (const part of path.split('/').filter(Boolean)) {
      for (const n of part.match(/\d{5,}/g) || []) add(n, `a number in an address on ${h}`);
      if (under(h, PAGES) && /^[@\w.-]{5,}$/.test(part) && !GENERIC.test(part) && !/^\d+$/.test(part)) add(part.replace(/^@/, ''), `the name of a page on ${h}`);
    }
    for (const [k, v] of u.searchParams) if (/^\d{5,}$/.test(v) && !/^(?:utm_|gclid|fbclid|locale|hl|lang)/i.test(k)) add(v, `a number in an address on ${h}`);
  }
  return out;
}

/** The private texts that stand in this text → [{ token, why, times }]. A number counts only as a whole number, a name only as a whole word. */
export function findPrivate(text, tokens) {
  const low = String(text).toLowerCase(); const found = [];
  for (const [token, why] of tokens) {
    if (!low.includes(token)) continue; const edge = /^\d+$/.test(token) ? '\\d' : '[a-z0-9]'; const rx = new RegExp(`(?<!${edge})${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!${edge})`, 'g');
    const times = (low.match(rx) || []).length; if (times) found.push({ token, why, times });
  }
  return found.sort((a, b) => b.times - a.times);
}

/** The collected data of one folder: clinic websites and result addresses. A folder without data gives nothing. */
export function readPrivate(dir) {
  const json = (f) => { try { return existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : null; } catch { return null; } }; const clinics = []; const links = [];
  for (const c of (json('clinics.json') || {}).clinics || []) clinics.push(c.origin);
  const sites = json('sites.json'); for (const s of [...((sites || {}).audit || []), ...((sites || {}).holdout || [])]) clinics.push(s.origin);
  for (const s of json('serps.json') || []) for (const o of [...((s.answer || {}).organic || []), ...((s.answer || {}).places || [])]) { if (o.link) links.push(o.link); if (o.website) clinics.push(o.website); }
  for (const p of json('places.json') || []) for (const o of (p.answer || {}).places || []) if (o.website) clinics.push(o.website);
  return { clinics, links };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const here = dirname(fileURLToPath(import.meta.url)); const root = join(here, '..'); const arg = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1] || '';
  const dirs = [join(here, 'checks'), join(here, 'data'), join(here, 'data-list'), join(here, 'data-list-again'), join(root, 'out', 'final-google'), join(root, 'out', 'final-list'), ...arg('data').split(',').filter(Boolean)];
  const all = { clinics: [], links: [] }; for (const d of dirs) { const p = readPrivate(d); all.clinics.push(...p.clinics); all.links.push(...p.links); }
  const tokens = privateTokens(all); if (!tokens.size) { console.log('No collected data on this computer, so there is nothing to compare with. Run this where research/data is.'); process.exit(2); }
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
  const range = arg('base') ? [`${arg('base')}..HEAD`] : ['HEAD', '--not', '--remotes']; const count = Number(git('rev-list', '--count', ...range).trim());
  // The commits as a push sends them: every version of every file, and the messages.
  const found = findPrivate(git('log', '-p', '--no-color', ...range), tokens);
  console.log(`${count} commit${count === 1 ? '' : 's'} that ${arg('base') ? `come after ${arg('base')}` : 'are on no remote branch'}, compared with ${tokens.size} names, websites and numbers from the collected data.`);
  if (!found.length) { console.log('Nothing private found.'); process.exit(0); }
  for (const f of found) console.log(`  ${String(f.times).padStart(4)} times: ${f.token} (${f.why})`);
  console.log('Do not push. Take these out of the files and out of the commits first.'); process.exit(1);
}
