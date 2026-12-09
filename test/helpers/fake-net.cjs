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
  let input;
  if (name === 'seeds') input = { seeds: [{ text: 'تبييض الاسنان', lang: 'ar' }, { text: 'زراعة الاسنان', lang: 'ar' }, { text: 'تقويم الاسنان', lang: 'ar' }, { text: 'teeth whitening', lang: 'en' }] };
  else if (name === 'topical_map') input = MAP;
  else if (name === 'assign') {
    const items = [...user.matchAll(/^(\d+): (.+)$/gm)].map((m) => ({ k: Number(m[1]), ...assignOne(m[2]) }));
    input = { items };
  } else if (name === 'offsite') input = { places: [{ name: 'Google Business Profile', url: 'https://business.google.com/', kind: 'profile', priority: 1, action: 'Claim and complete the profile' }, { name: 'Vezeeta Jordan', url: 'https://jordan.vezeeta.com/', kind: 'booking', priority: 1, action: 'Create the clinic profile' }, { name: 'Amman dental forum', priority: 3, action: 'Check it exists', verify: true }], press_angles: ['Local news: whitening safety'], expert_actions: ['Publish the dentist\'s licence number on the author page'] };
  else if (name === 'briefs') input = { briefs: [...user.matchAll(/^Page (p\d+c\d+):/gm)].map((m) => ({ page: m[1], h1: 'دليل ' + m[1], meta_title: 'عنوان ' + m[1], meta_description: 'وصف', answer_first: 'جواب مباشر في 40 كلمة.', sections: [{ h2: 'القسم الاول', points: ['نقطة'] }], questions: ['سؤال؟'], quotes_needed: ['رأي الطبيب'], stats_to_find: ['نسبة النجاح من مصدر رسمي'], sources_to_cite: ['وزارة الصحة'], schema: ['Service', 'FAQPage'], cta: 'احجز عبر واتساب' })) };
  else return json({ type: 'error', error: { type: 'invalid_request_error', message: 'unknown tool' } }, 400);
  return json({ id: 'msg_test', type: 'message', role: 'assistant', model: body.model, stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu_1', name, input }], usage: { input_tokens: 2000, output_tokens: 800 } });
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
    if (/^https?:\/\/(localhost|127\.0\.0\.1)[:/]/.test(u)) return realFetch(url, init);
    throw new Error('unexpected network call in test: ' + u);
  };
  fn.calls = calls;
  return fn;
}

module.exports = { fakeSuggestions, TRENDS_RSS, fakeAnthropic, makeFakeFetch };
