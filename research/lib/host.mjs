// Names of websites: which addresses belong to the same site, and which are social networks.
import { SOCIAL, VIDEO } from '../../engine/src/serp.js';

export const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
export const under = (host, list) => list.some((d) => host === d || host.endsWith('.' + d));
export const isSocial = (host) => under(host, SOCIAL) || under(host, VIDEO);

// Endings with two parts (clinic.com.jo), and services where every customer has a subdomain (clinic.wixsite.com).
const SECOND = new Set(['com', 'co', 'net', 'org', 'gov', 'edu', 'ac', 'med', 'sch', 'mil', 'name', 'phd', 'tv', 'eng', 'per', 'or', 'ne', 'go', 'gob', 'ltd', 'plc', 'dr', 'gen', 'web', 'biz', 'info']);
const HOSTED = ['wixsite.com', 'wixstudio.com', 'wordpress.com', 'blogspot.com', 'business.site', 'webflow.io', 'weebly.com', 'squarespace.com', 'myshopify.com', 'github.io', 'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'web.app', 'firebaseapp.com', 'godaddysites.com', 'site123.me', 'jimdosite.com', 'jimdofree.com', 'odoo.com', 'zyrosite.com',
  'hostingersite.com', 'framer.website', 'framer.app', 'carrd.co', 'canva.site', 'my.canva.site', 'lovable.app', 'base44.app', 'replit.app', 'onrender.com', 'herokuapp.com', 'azurewebsites.net', 'webnode.page', 'strikingly.com', 'mystrikingly.com', 'tilda.ws', 'ueniweb.com', 'salla.sa', 'zid.store', 'youcan.store', 'bio.link'];

/** The website a host belongs to: ar.clinic.com and www.clinic.com are both clinic.com. */
export function siteOf(host) {
  const h = String(host).toLowerCase().replace(/^www\./, ''); if (/^[\d.]+$|:/.test(h)) return h;
  const parts = h.split('.'); const home = HOSTED.filter((d) => h.endsWith('.' + d)).sort((a, b) => b.length - a.length)[0];
  if (home) return parts.slice(-(home.split('.').length + 1)).join('.');
  return parts.slice(-(parts.length > 2 && parts[parts.length - 1].length === 2 && SECOND.has(parts[parts.length - 2]) ? 3 : 2)).join('.');
}
export const siteOfUrl = (u) => siteOf(hostOf(u));
