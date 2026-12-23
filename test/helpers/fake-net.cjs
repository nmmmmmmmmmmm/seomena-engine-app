// Fake internet for strategy tests: autocomplete (Google, YouTube, Bing), Google Trends RSS and the Anthropic API.
// Everything else (the local fixture sites) goes to the real fetch. CommonJS so the e2e can load it inside the Electron main process
// (through createRequire); fake-net.mjs re-exports it for the unit tests.
'use strict';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// Deterministic suggestions built from the query, so the same keywords appear across queries and sources.
function fakeSuggestions(q, source) {
  const base = q.replace(/\s\S$/u, '').replace(/^(كيف|افضل|سعر|اسعار|كم|هل|وين|شو|ليش|متى|رقم|عروض|تجربتي|ما هو|ما هي|how|best|price of|cost of|what is|is|can|why|when|where|which)\s+/u, '').trim();
  const ar = /[؀-ۿ]/.test(base);
  const list = ar ? [base, `${base} في عمان`, `اسعار ${base}`, `افضل ${base} في عمان`, `${base} في المنزل`, `كيف ${base}`, `وظيفة ${base}`]
    : [base, `${base} price`, `best ${base} amman`, `${base} near me`, `how ${base}`];
  return source === 'youtube' ? list.slice(0, 4) : source === 'bing' ? [...list].reverse() : list;
}

const TRENDS_RSS = `<?xml version="1.0" encoding="UTF-8"?><rss xmlns:ht="https://trends.google.com/trending/rss" version="2.0"><channel><title>Daily Search Trends</title>
<item><title>تبييض الاسنان بالفحم</title><ht:approx_traffic>500+</ht:approx_traffic><pubDate>Wed, 9 Dec 2026 09:00:00 -0800</pubDate><ht:news_item><ht:news_item_title>خبر عن تبييض الاسنان</ht:news_item_title><ht:news_item_url>https://news.example/teeth</ht:news_item_url><ht:news_item_source>News</ht:news_item_source></ht:news_item></item>
<item><title>مباراة الدوري</title><ht:approx_traffic>2000+</ht:approx_traffic><pubDate>Wed, 9 Dec 2026 08:00:00 -0800</pubDate></item>
</channel></rss>`;

const MAP = {
  central_entity: 'عيادة سمايل للاختبار: عيادة اسنان في عمان', source_context: 'Paid dental treatments: whitening, implants, braces',
  pillars: [
    { id: 'p1', name_en: 'Dental services', name_ar: 'خدمات الاسنان', core: true, clusters: [
      { id: 'p1c1', name_en: 'Teeth whitening', name_ar: 'تبييض الاسنان', page_type: 'service', intent: 'commercial', primary_hint: 'تبييض الاسنان', questions: ['كم يدوم التبييض؟'] },
      { id: 'p1c2', name_en: 'Dental implants', name_ar: 'زراعة الاسنان', page_type: 'service', intent: 'commercial', primary_hint: 'زراعة الاسنان' },
      { id: 'p1c3', name_en: 'Braces', name_ar: 'تقويم الاسنان', page_type: 'service', intent: 'commercial', primary_hint: 'تقويم الاسنان' }] },
    { id: 'p2', name_en: 'Prices', name_ar: 'الاسعار', core: true, clusters: [
      { id: 'p2c1', name_en: 'Whitening prices', name_ar: 'اسعار تبييض الاسنان', page_type: 'price', intent: 'transactional', primary_hint: 'اسعار تبييض الاسنان' }] },
    { id: 'p3', name_en: 'Guides', name_ar: 'ادلة', core: false, clusters: [
      { id: 'p3c1', name_en: 'Whitening at home', name_ar: 'تبييض الاسنان في المنزل', page_type: 'article', intent: 'informational', primary_hint: 'تبييض الاسنان في المنزل' },
      { id: 'p3c2', name_en: 'Hollywood smile', name_ar: 'ابتسامة هوليود', page_type: 'article', intent: 'informational', primary_hint: 'ابتسامة هوليود' }] },
  ],
  expert_plan: ['Author page for the lead dentist'], differentiator_angles: ['Female orthodontist'], zero_day_angles: ['New whitening trends'],
};

function assignOne(kw) {
  const k = kw.toLowerCase();
  if (/وظيف|راتب/.test(k)) return { cluster: null, intent: 'jobs', relevance: 0, note: 'job search' };
  const intent = /سعر|اسعار|price/.test(k) ? 'transactional' : /كيف|how/.test(k) ? 'informational' : 'commercial';
  if (/تبييض/.test(k) && /سعر|اسعار/.test(k)) return { cluster: 'p2c1', intent, relevance: 5 };
  if (/تبييض/.test(k) && /منزل|البيت/.test(k)) return { cluster: 'p3c1', intent: 'informational', relevance: 4 };
  if (/تبييض|whitening/.test(k)) return { cluster: 'p1c1', intent, relevance: 5 };
  if (/زراع/.test(k)) return { cluster: 'p1c2', intent, relevance: 5 };
  if (/تقويم/.test(k)) return { cluster: 'p1c3', intent, relevance: 5 };
  return { cluster: null, intent, relevance: 2 };
}

// Answers like the Messages API with a forced tool call.
function fakeAnthropic(body, log = []) {
  const name = body.tool_choice && body.tool_choice.name; const user = body.messages[0].content;
  log.push({ name, model: body.model });
  // GEO Lab: free-text answer citing the sources that mention prices and gas refills most.
  if (!name) {
    const blocks = user.split(/\n\n(?=\[\d+\])/).slice(1);
    const best = blocks.map((b, i) => ({ i, s: (b.match(/دينار|الفريون|تنظيف|سعر/g) || []).length })).sort((a, b) => b.s - a.s || a.i - b.i);
    const c = (k) => `[${(best[k] || best[0]).i + 1}]`;
    return json({ id: 'msg_test', type: 'message', role: 'assistant', model: body.model, stop_reason: 'end_turn', content: [{ type: 'text', text: `تنظيف المكيف يبدأ من 15 دينار ${c(0)}. تعبئة غاز الفريون من 25 إلى 40 دينار ${c(1)}${c(0)}. ننصح بالصيانة كل 6 أشهر ${c(2)}.` }], usage: { input_tokens: 1500, output_tokens: 120 } });
  }
  let input;
  if (name === 'seeds') input = { seeds: [{ text: 'تبييض الاسنان', lang: 'ar' }, { text: 'زراعة الاسنان', lang: 'ar' }, { text: 'تقويم الاسنان', lang: 'ar' }, { text: 'teeth whitening', lang: 'en' }] };
  else if (name === 'topical_map') input = MAP;
  else if (name === 'answer_facts') input = { facts: [{ fact: 'سعر تنظيف المكيف السبليت بالدينار', terms: ['سعر', 'تنظيف'], numeric: true }, { fact: 'مدة زيارة الفني', terms: ['مدة', 'زيارة'], numeric: true }, { fact: 'ضمان تعبئة الغاز', terms: ['ضمان', 'تعبئة'], numeric: false }, { fact: 'عدد مرات الصيانة في السنة', terms: ['صيانة', 'السنة'], numeric: true }, { fact: 'نوع غاز الفريون', terms: ['نوع', 'غاز'], numeric: false }, { fact: 'مناطق الخدمة في عمان', terms: ['مناطق', 'عمان'], numeric: false }] };
  else if (name === 'fanout') input = { queries: [{ q: 'كم سعر تنظيف المكيف السبليت في عمان', type: 'price' }, { q: 'كم مرة أنظف المكيف في السنة', type: 'how' }, { q: 'أفضل فني صيانة مكيفات في خلدا', type: 'local' }, { q: 'تعبئة غاز الفريون R410 السعر', type: 'entity' }, { q: 'المكيف لا يبرد ما السبب', type: 'problem' }, { q: 'صيانة المكيف مقابل شراء مكيف جديد', type: 'comparative' }, { q: 'هل تنظيف المكيف يوفر الكهرباء', type: 'implicit' }, { q: 'ضمان صيانة المكيفات', type: 'related' }] };
  else if (name === 'assign') {
    const items = [...user.matchAll(/^(\d+): (.+)$/gm)].map((m) => ({ k: Number(m[1]), ...assignOne(m[2]) }));
    input = { items };
  } else if (name === 'offsite') input = { places: [{ name: 'Google Business Profile', url: 'https://business.google.com/', kind: 'profile', priority: 1, action: 'Claim and complete the profile' }, { name: 'Vezeeta Jordan', url: 'https://jordan.vezeeta.com/', kind: 'booking', priority: 1, action: 'Create the clinic profile' }, { name: 'Amman dental forum', priority: 3, action: 'Check it exists', verify: true }], press_angles: ['Local news: whitening safety'], expert_actions: ['Publish the dentist\'s licence number on the author page'] };
  else if (name === 'briefs') input = { briefs: [...user.matchAll(/^Page (p\d+c\d+):/gm)].map((m) => ({ page: m[1], h1: 'دليل ' + m[1], meta_title: 'عنوان ' + m[1], meta_description: 'وصف', answer_first: 'جواب مباشر في 40 كلمة.', sections: [{ h2: 'القسم الاول', points: ['نقطة'] }], questions: ['سؤال؟'], quotes_needed: ['رأي الطبيب'], stats_to_find: ['نسبة النجاح من مصدر رسمي'], sources_to_cite: ['وزارة الصحة'], schema: ['Service', 'FAQPage'], cta: 'احجز عبر واتساب' })) };
  else return json({ type: 'error', error: { type: 'invalid_request_error', message: 'unknown tool' } }, 400);
  return json({ id: 'msg_test', type: 'message', role: 'assistant', model: body.model, stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu_1', name, input }], usage: { input_tokens: 2000, output_tokens: 800 } });
}

// Fake Serper /search: a deterministic top 10 per keyword. Keywords about the same service share most URLs (one cluster):
// a price keyword shares 6 of 10 with the plain one, a "how" keyword only 2.
function fakeSerper(body) {
  const q = String(body.q || '');
  const topic = /زراع/.test(q) ? 'implant' : /تبييض/.test(q) ? 'white' : /مكيف/.test(q) ? 'ac' : 'misc';
  const price = /سعر|اسعار|أسعار/.test(q); const how = /^(كيف|how)/.test(q);
  const organic = [];
  for (let i = 1; i <= 10; i++) {
    let link = `https://${topic}${i}.example.jo/${i % 3 === 0 ? 'blog/guide' : ''}`;
    if (price && i > 6) link = `https://${topic}-price${i}.example.jo/`;
    if (how && i > 1) link = `https://${topic}-how${i}.example.jo/`;
    organic.push({ title: `${q} ${i}`, link, snippet: 'snippet', position: i });
  }
  organic[3] = { title: `${q} - منشور`, link: `https://www.facebook.com/${topic}.page/posts/1`, snippet: '', position: 4 };
  if (topic !== 'misc') organic[6] = { title: `ما هو ${q}`, link: `https://mawdoo3.com/${encodeURIComponent(q)}`, snippet: '', position: 7 };
  const res = { searchParameters: { q, gl: body.gl, hl: body.hl }, organic, peopleAlsoAsk: [{ question: `كم سعر ${q}؟` }, { question: `هل ${q} ضروري؟` }], relatedSearches: [{ query: `${q} عروض` }] };
  if (/عمان/.test(q)) res.places = [{ title: 'Shop A' }, { title: 'Shop B' }, { title: 'Shop C' }];
  if (how) { res.answerBox = { snippet: 'جواب' }; res.peopleAlsoAsk.push({ question: 'متى أنظف المكيف؟' }, { question: 'ما أدوات تنظيف المكيف؟' }); }
  return res;
}
// Fake Open PageRank bulk answer (same shape as openpagerank.keywordseverywhere.com/v1/domains/bulk).
function fakeOpr(body) {
  const pr = (d) => (d === 'facebook.com' ? 10 : d === 'mawdoo3.com' ? 6.2 : d.endsWith('.example.jo') ? 1.5 + (d.length % 4) * 0.5 : null);
  return { status_code: 200, results: (body.domains || []).map((d, i) => (pr(d) == null ? { domain: d, found: false } : { domain: d, found: true, open_page_rank: pr(d), rank: 1000 + i, referring_domains: 10 * (i + 1) })) };
}

// Fake Google sign-in and Search Console API. Code "E2E-CODE" gives refresh token "E2E-REFRESH"; data is deterministic:
// 20 impressions a day in the current period and 10 before, two queries, one page, and query+page pairs for quick wins.
function fakeGoogle(u, init = {}) {
  const json = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json' } });
  if (u === 'https://oauth2.googleapis.com/token') {
    const p = new URLSearchParams(String(init.body));
    if (p.get('grant_type') === 'authorization_code') return p.get('code') === 'E2E-CODE' && p.get('code_verifier') ? json({ access_token: 'E2E-AT', expires_in: 3600, refresh_token: 'E2E-REFRESH' }) : json({ error: 'invalid_grant' }, 400);
    return p.get('refresh_token') === 'E2E-REFRESH' ? json({ access_token: 'E2E-AT2', expires_in: 3600 }) : json({ error: 'invalid_grant' }, 400);
  }
  if (u.startsWith('https://oauth2.googleapis.com/revoke')) return new Response('', { status: 200 });
  if (u === 'https://www.googleapis.com/webmasters/v3/sites') return json({ siteEntry: [{ siteUrl: 'sc-domain:seo-mena.com', permissionLevel: 'siteOwner' }, { siteUrl: 'https://clinic.example.jo/', permissionLevel: 'siteFullUser' }] });
  const m = /^https:\/\/www\.googleapis\.com\/webmasters\/v3\/sites\/([^/]+)\/searchAnalytics\/query$/.exec(u);
  if (m) {
    const b = JSON.parse(init.body); const dims = b.dimensions.join(',');
    const start = new Date(b.endDate + 'T12:00:00Z'); start.setUTCDate(start.getUTCDate() - 27); const cutoff = start.toISOString().slice(0, 10);
    if (b.scope === 'generativeAi') { // Google's AI answers: no queries, no positions
      if (dims === 'date') { const rows = []; for (let d = new Date(b.startDate + 'T12:00:00Z'); d <= new Date(b.endDate + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) { const day = d.toISOString().slice(0, 10); rows.push({ keys: [day], clicks: day === b.endDate ? 2 : 0, impressions: day >= cutoff ? 2 : 1, ctr: 0 }); } return json({ rows }); }
      return json({ rows: [{ keys: ['https://seo-mena.com/en/insights/how-ai-chooses-businesses/'], clicks: 2, impressions: 41, ctr: 0.049 }, { keys: ['https://seo-mena.com/ai-agent/'], clicks: 0, impressions: 15, ctr: 0 }] });
    }
    if (dims === 'date') { const rows = []; for (let d = new Date(b.startDate + 'T12:00:00Z'); d <= new Date(b.endDate + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) { const day = d.toISOString().slice(0, 10); const cur = day >= cutoff; rows.push({ keys: [day], clicks: cur && d.getUTCDate() % 7 === 0 ? 1 : 0, impressions: cur ? 18 + (d.getUTCDate() % 5) : 9 + (d.getUTCDate() % 3), ctr: 0, position: cur ? 44 : 49 }); } return json({ rows }); }
    if (dims === 'query') return json({ rows: [{ keys: ['seo amman'], clicks: 1, impressions: 44, ctr: 0.023, position: 8.6 }, { keys: ['mena seo agency'], clicks: 2, impressions: 12, ctr: 0.17, position: 2.1 }, { keys: ['how does chatgpt choose which businesses to recommend'], clicks: 0, impressions: 31, ctr: 0, position: 11.4 }] });
    if (dims === 'page') return json({ rows: [{ keys: ['https://seo-mena.com/en/'], clicks: 3, impressions: 60, ctr: 0.05, position: 12 }, { keys: ['https://seo-mena.com/en/insights/how-ai-chooses-businesses/'], clicks: 0, impressions: 31, ctr: 0, position: 11.4 }] });
    if (dims === 'query,page') return json({ rows: [{ keys: ['seo amman', 'https://seo-mena.com/en/'], clicks: 1, impressions: 44, ctr: 0.023, position: 8.6 }, { keys: ['how does chatgpt choose which businesses to recommend', 'https://seo-mena.com/en/insights/how-ai-chooses-businesses/'], clicks: 0, impressions: 31, ctr: 0, position: 11.4 }] });
    return json({ rows: [] });
  }
  return null;
}

// fetch replacement. opts.anthropicLog collects the tool names; opts.blockBing makes Bing answer 429 (blocked source test).
function makeFakeFetch(realFetch, opts = {}) {
  const calls = { suggest: 0, trends: 0, anthropic: 0, keys: [] };
  const fn = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith('https://suggestqueries.google.com/')) {
      calls.suggest++; const p = new URL(u); const src = p.searchParams.get('ds') === 'yt' ? 'youtube' : 'google';
      return new Response(JSON.stringify([p.searchParams.get('q'), fakeSuggestions(p.searchParams.get('q'), src)]), { status: 200, headers: { 'content-type': 'text/javascript; charset=UTF-8' } });
    }
    if (u.startsWith('https://api.bing.com/')) {
      calls.suggest++; if (opts.blockBing) return new Response('Too many', { status: 429 });
      const q = new URL(u).searchParams.get('query'); return json([q, fakeSuggestions(q, 'bing')]);
    }
    if (u.startsWith('https://trends.google.com/trending/rss')) { calls.trends++; return new Response(TRENDS_RSS, { status: 200, headers: { 'content-type': 'application/rss+xml' } }); }
    if (u === 'https://api.anthropic.com/v1/messages') {
      calls.anthropic++; calls.keys.push((init.headers || {})['x-api-key']);
      if (opts.anthropicFail) return json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key ' + (init.headers || {})['x-api-key'] } }, 401);
      return fakeAnthropic(JSON.parse(init.body), opts.anthropicLog || []);
    }
    if (u === 'https://google.serper.dev/search') {
      calls.serper = (calls.serper || 0) + 1; calls.keys.push((init.headers || {})['x-api-key']);
      if (opts.serperFail) return json({ message: 'Unauthorized: bad key ' + (init.headers || {})['x-api-key'] }, 403);
      return json(fakeSerper(JSON.parse(init.body)));
    }
    if (u === 'https://openpagerank.keywordseverywhere.com/v1/domains/bulk') { calls.opr = (calls.opr || 0) + 1; return json(fakeOpr(JSON.parse(init.body))); }
    if (u.startsWith('https://oauth2.googleapis.com/') || u.startsWith('https://www.googleapis.com/webmasters/')) { calls.google = (calls.google || 0) + 1; const r = fakeGoogle(u, init); if (r) return r; }
    if (/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u)) return realFetch(url, init);
    throw new Error('unexpected network call in test: ' + u);
  };
  fn.calls = calls;
  return fn;
}

module.exports = { fakeSuggestions, TRENDS_RSS, fakeAnthropic, fakeSerper, fakeOpr, fakeGoogle, makeFakeFetch };
