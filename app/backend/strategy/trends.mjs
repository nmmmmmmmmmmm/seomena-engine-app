// "Zero-day" topics: Google Trends trending searches per country (public RSS), with approximate traffic.
// Used to publish first on new topics. robots.txt on trends.google.com blocks only /explore, not /trending/rss.
import { normKey, stems } from './normalize.mjs';

export const COUNTRIES = { JO: 'Jordan', SA: 'Saudi Arabia', AE: 'United Arab Emirates', IQ: 'Iraq', KW: 'Kuwait', QA: 'Qatar', BH: 'Bahrain', OM: 'Oman', EG: 'Egypt', PS: 'Palestine', LB: 'Lebanon', LT: 'Lithuania', US: 'United States', GB: 'United Kingdom' };
// Main cities per country (Arabic and English), so "in Amman" style queries count as local.
export const CITIES = {
  JO: ['عمان', 'اربد', 'الزرقاء', 'العقبة', 'السلط', 'مادبا', 'جرش', 'الكرك', 'amman', 'irbid', 'zarqa', 'aqaba', 'jordan', 'الاردن'],
  SA: ['الرياض', 'جدة', 'مكة', 'المدينة المنورة', 'الدمام', 'الخبر', 'riyadh', 'jeddah', 'dammam', 'السعودية'],
  AE: ['دبي', 'ابوظبي', 'الشارقة', 'dubai', 'abu dhabi', 'sharjah', 'الامارات'],
  IQ: ['بغداد', 'البصرة', 'اربيل', 'الموصل', 'النجف', 'baghdad', 'basra', 'erbil', 'العراق'],
  KW: ['الكويت', 'kuwait'], QA: ['الدوحة', 'قطر', 'doha', 'qatar'], BH: ['المنامة', 'البحرين', 'bahrain'], OM: ['مسقط', 'عمان السلطنة', 'muscat', 'oman'],
  EG: ['القاهرة', 'الاسكندرية', 'الجيزة', 'cairo', 'alexandria', 'مصر'], PS: ['رام الله', 'نابلس', 'الخليل', 'غزة', 'فلسطين'], LB: ['بيروت', 'beirut', 'لبنان'],
};
export const trendsUrl = (geo) => `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`;

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };
const decode = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
}).trim();
const tag = (block, name) => { const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i')); return m ? decode(m[1]) : ''; };

export function parseTrendsRss(xml, geo = '') {
  return [...String(xml).matchAll(/<item>([\s\S]*?)<\/item>/gi)].map((m) => {
    const b = m[1];
    const traffic = tag(b, 'ht:approx_traffic');
    const n = Number(traffic.replace(/[^\d]/g, '')) || 0;
    return {
      title: tag(b, 'title'), geo, traffic, trafficMin: n, published: tag(b, 'pubDate'),
      news: [...b.matchAll(/<ht:news_item>([\s\S]*?)<\/ht:news_item>/gi)].slice(0, 3).map((x) => ({ title: tag(x[1], 'ht:news_item_title'), url: tag(x[1], 'ht:news_item_url'), source: tag(x[1], 'ht:news_item_source') })),
    };
  }).filter((x) => x.title);
}

export async function fetchTrending(geos, { fetch: f = fetch, signal = null } = {}) {
  const out = []; const errors = [];
  for (const geo of geos) {
    try {
      const r = await f(trendsUrl(geo), { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, signal: signal || undefined });
      if (!r.ok) { errors.push(`${geo}: HTTP ${r.status}`); continue; }
      out.push(...parseTrendsRss(await r.text(), geo));
    } catch (e) { if (signal && signal.aborted) throw e; errors.push(`${geo}: ${e.message}`); }
  }
  return { items: out, errors };
}

// Trending items that share a meaningful word with the client's topics.
export function relevantTrends(items, topicTexts) {
  const vocab = new Set(topicTexts.flatMap((t) => stems(t)).filter((s) => s.length >= 3));
  return items.map((it) => {
    const words = [it.title, ...it.news.map((n) => n.title)].flatMap((t) => stems(t));
    const hit = [...new Set(words.filter((w) => vocab.has(w)))];
    return { ...it, matches: hit };
  }).filter((it) => it.matches.length).sort((a, b) => b.matches.length - a.matches.length || b.trafficMin - a.trafficMin);
}

export const trendKey = (t) => normKey(t.title) + '|' + t.geo;
