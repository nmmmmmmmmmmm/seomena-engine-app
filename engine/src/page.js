// SEO MENA Engine — page reader for the content model: finds the main content of a page and returns its structure
// (headings, paragraphs, lists, tables, images, links, schema, dates) as plain data. Works on a linkedom document
// (Node) or a browser DOM, and on the editor's "markdown-lite" text. Does not change the input document.
import { norm, wordCount, sentences, tokenize } from './text.js';

export const PAGE_VERSION = '1.1';

const DROP = 'script,style,noscript,template,svg,iframe,canvas,select,input,textarea,dialog,[aria-hidden="true"]';
const CHROME = 'header,nav,footer,aside,[role="navigation"],[role="banner"],[role="contentinfo"],[role="complementary"],[role="search"]';
// Boilerplate by class or id, one name at a time: the name starts or ends with one of these words. A word in the middle says nothing
// ("elementor-widget-text-editor" holds the text of the page), "widget" alone is any box of a page builder, and "entry-header" or
// "hero-banner" hold the title.
const JUNK_WORD = 'nav|navbar|navigation|menu|footer|sidebar|cookies?|consent|breadcrumbs?|newsletter|popup|modal|pagination|pager|toolbar';
const JUNK_START = new RegExp(`^(?:${JUNK_WORD}|widget-area|widget_(?:recent|categor|archive|meta|search|tag|calendar|nav|rss|pages)[a-z]*|share|sharing|social|related|subscribe|advert|ads?|comments?|skip|search-form)(?:[-_]|$)`, 'i');
const JUNK_END = new RegExp(`[-_](?:${JUNK_WORD}|comments|advert|ads)$`, 'i');
const isJunk = (el) => `${el.getAttribute('class') || ''} ${el.getAttribute('id') || ''}`.split(/\s+/).some((n) => JUNK_START.test(n) || JUNK_END.test(n));
const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,td,th,dt,dd,figcaption,summary,pre';
const BLOCK = new Set(BLOCKS.split(',')); const HOLDS = `${BLOCKS},div,section,article,main,ul,ol,dl,table,form,fieldset,details,figure,center`;
const INLINE = new Set('a,span,b,strong,i,em,u,s,small,big,sup,sub,font,label,time,mark,abbr,cite,q,code,bdi,bdo,data,ins,del,button'.split(','));

function cleanClone(doc) {
  const body = doc.body || doc.documentElement;
  const root = body.cloneNode(true);
  for (const e of [...root.querySelectorAll(DROP)]) e.remove();
  // Closed parts that a button opens (questions and answers, tabs) belong to the page; what nothing opens does not.
  const opened = new Set([...root.querySelectorAll('[aria-controls]')].flatMap((e) => (e.getAttribute('aria-controls') || '').split(/\s+/)));
  for (const e of [...root.querySelectorAll('[hidden]')]) if (!opened.has(e.getAttribute('id') || '-')) e.remove();
  for (const e of [...root.querySelectorAll('button')]) if (!e.hasAttribute('aria-controls') && !e.hasAttribute('aria-expanded') && !e.closest('h1,h2,h3,h4,h5,h6')) e.remove();
  // Some systems (ASP.NET) put the whole page into one form. Only a form that is a part of the page goes.
  const all = wordCount(txt(root)); for (const e of [...root.querySelectorAll('form')]) if (e.parentNode && wordCount(txt(e)) < 0.4 * all) e.remove();
  return root;
}
function stripChrome(c, keepTitle = false) {
  for (const e of [...c.querySelectorAll(CHROME)]) if (!(keepTitle && e.tagName.toLowerCase() === 'header' && e.querySelector('h1'))) e.remove();
  for (const e of [...c.querySelectorAll('[class],[id]')]) if (e.parentNode && isJunk(e) && wordCount(txt(e)) < 120) e.remove();
  return c;
}

/** The main content: <main>, [role=main] or <article> when it holds much of the text, else the smallest element that holds nearly all of it. */
export function mainContent(doc) {
  const root = cleanClone(doc); const own = [];
  for (const sel of ['main', '[role="main"]', 'article']) {
    const c = [...root.querySelectorAll(sel)].map((e) => stripChrome(e, true)).sort((a, b) => wordCount(txt(b)) - wordCount(txt(a)))[0]; if (c) own.push(c);
  }
  // The header of the page goes, that of an article (title, author, date) stays.
  for (const e of [...root.querySelectorAll(CHROME)]) if (!own.some((c) => c !== e && c.contains(e))) e.remove();
  stripChrome(root, own.length > 0); const total = wordCount(txt(root));
  for (const c of own) { const n = wordCount(txt(c)); if (n >= 80 && n >= 0.45 * total) return c; }
  let best = root; for (;;) { const next = [...best.children].find((e) => !BLOCK.has(e.tagName.toLowerCase()) && wordCount(txt(e)) >= 0.8 * total); if (!next || !total) return best; best = next; }
}

/** The words of an element. Two labels side by side in the code ("<span>Laser</span><span>Botox</span>") are two words, single letters are not. */
const apart = (a, b) => !/\s$/.test(a) && !/^\s/.test(b) && b.trim().length >= 3 && (a.trim().length >= 3 || (/[\d+%★]$/.test(a) && /^\p{L}/u.test(b)));
function said(node) {
  let out = ''; let before = null; // the element right before this one, with nothing in between
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { out += n.data; if (n.data) before = null; continue; } if (n.nodeType !== 1) continue; const tag = n.tagName.toLowerCase();
    if (tag === 'br') { out += ' '; before = null; continue; } const t = said(n);
    if (!INLINE.has(tag) || (before != null && apart(before, t))) out += ' '; out += t; before = INLINE.has(tag) ? t : ' ';
  }
  return out;
}
/** Headings, paragraphs, list items ... in their order. Text that stands in a plain div or span is a paragraph too: page builders write most of a page that way. */
function blocksOf(main) {
  const out = []; let run = ''; let before = null;
  const push = (type, text, level = 0) => { const t = text.replace(/\s+/g, ' ').trim(); if (t) out.push({ type, level, text: t.slice(0, 2000) }); };
  const flush = (type) => { if (/[\p{L}\p{N}]/u.test(run)) push(type, run); run = ''; before = null; };
  const walk = (node, type) => {
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) { run += n.data; if (n.data) before = null; continue; } if (n.nodeType !== 1) continue; const tag = n.tagName.toLowerCase();
      if (tag === 'br') { run += ' '; before = null; continue; }
      if (INLINE.has(tag) && !n.querySelector(HOLDS)) { const t = said(n); if (tag === 'a' || tag === 'button' || (before != null && apart(before, t))) run += ' '; run += t; before = t; continue; }
      flush(type);
      if (!BLOCK.has(tag)) { walk(n, type); flush(type); continue; }
      const kind = /^h[1-6]$/.test(tag) ? 'h' : tag === 'li' || tag === 'dd' ? 'li' : tag === 'td' || tag === 'th' ? 'td' : tag === 'blockquote' ? 'quote' : 'p';
      if (kind !== 'h' && tag !== 'p' && n.querySelector(HOLDS)) { walk(n, kind); flush(kind); } else push(kind, said(n), kind === 'h' ? Number(tag[1]) : 0);
    }
  };
  walk(main, 'p'); flush('p'); return out;
}

function schemaTypes(doc) {
  const out = new Set(); const dates = {};
  const walk = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(walk); return; }
    const t = o['@type']; (Array.isArray(t) ? t : t ? [t] : []).forEach((x) => out.add(String(x)));
    if (o.datePublished && !dates.published) dates.published = String(o.datePublished);
    if (o.dateModified && !dates.modified) dates.modified = String(o.dateModified);
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  for (const s of doc.querySelectorAll('script[type="application/ld+json"]')) { try { walk(JSON.parse(s.textContent)); } catch { /* bad JSON-LD is reported by the audit */ } }
  return { types: [...out], dates };
}

const QUESTION = /[?؟]\s*$|^(?:ما|ماذا|كيف|كم|هل|متى|اين|أين|لماذا|ليش|شو|وين|مين|من هو|من هي|اي|أي)(?=\s)|^(?:what|how|why|when|where|which|who|can|does|do|is|are|should|will)\b/i; // \b knows no Arabic letters
export const isQuestion = (s) => QUESTION.test(String(s || '').trim());
const NUMBER = /\d/;
const DEFINE = /\b(is|are|means|refers to|defined as)\b|\s(هو|هي|يعني|تعني|يُعرف|يعرف|تعرف|عبارة عن)\s/i;
const SOURCE = /(according to|source:|sources:|study|survey|report by|data from|وفقًا|وفقا|بحسب|حسب|المصدر|المصادر|دراسة|تقرير|إحصاء|احصاء|استطلاع)/i;
const PRICE = /(\d[\d,.]*\s*(jod|jd|usd|\$|€|دينار|د\.أ|دولار|ريال|درهم|جنيه|ليرة))|((jod|jd|usd|\$|دينار|دولار)\s*\d)/i;
const DATE_TXT = /(updated|last updated|published|آخر تحديث|تاريخ التحديث|تم التحديث|نُشر|نشر في)/i;

/** Read one parsed page into plain data. `url` is used to tell internal from external links. */
export function readPage(doc, url = '') {
  let origin = ''; try { origin = new URL(url).origin; } catch { /* no URL: links count as external */ }
  const main = mainContent(doc);
  const blocks = blocksOf(main);
  const pageH1 = txt(doc.querySelector('h1'));
  if (pageH1 && !blocks.some((b) => b.type === 'h' && b.level === 1)) blocks.unshift({ type: 'h', level: 1, text: pageH1 });
  const imgs = [...main.querySelectorAll('img')];
  const links = [...main.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
  let internal = 0; let external = 0;
  for (const h of links) {
    if (/^(#|mailto:|tel:|javascript:)/i.test(h)) continue;
    let u; try { u = new URL(h, url || 'http://x.invalid/'); } catch { continue; }
    if (origin && u.origin === origin) internal++; else if (/^https?:/.test(u.protocol)) external++;
  }
  const sch = schemaTypes(doc);
  const timeEl = doc.querySelector('time[datetime]');
  const metaMod = doc.querySelector('meta[property="article:modified_time"],meta[itemprop="dateModified"]');
  return finish({
    url, lang: (doc.documentElement.getAttribute('lang') || '').slice(0, 5),
    title: txt(doc.querySelector('title')),
    description: (doc.querySelector('meta[name="description"]') || { getAttribute: () => '' }).getAttribute('content') || '',
    canonical: (doc.querySelector('link[rel="canonical"]') || { getAttribute: () => '' }).getAttribute('href') || '',
    blocks, images: imgs.length, imagesWithAlt: imgs.filter((i) => (i.getAttribute('alt') || '').trim()).length,
    tables: main.querySelectorAll('table').length, lists: main.querySelectorAll('ul,ol').length,
    links: { internal, external },
    schema: sch.types,
    dates: { published: sch.dates.published || '', modified: sch.dates.modified || (metaMod && metaMod.getAttribute('content')) || (timeEl && timeEl.getAttribute('datetime')) || '' },
    faq: sch.types.includes('FAQPage') || main.querySelectorAll('details summary').length > 0,
  });
}

/**
 * Read the editor's "markdown-lite" draft: "# " H1, "## " H2, "### " H3, "- " or "* " list item, "> " quote,
 * "![alt](src)" image, "| a | b |" table row, blank line between paragraphs. Links [text](url) are kept as text.
 */
export function readDraft({ text = '', title = '', description = '', url = '' } = {}) {
  const blocks = []; let images = 0; let imagesWithAlt = 0; let tables = 0; let inTable = false; let lists = 0; let inList = false;
  let internal = 0; let external = 0; let para = [];
  const flush = () => { if (para.length) { blocks.push({ type: 'p', level: 0, text: para.join(' ').trim() }); para = []; } };
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    for (const m of line.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)) { if (/^https?:/i.test(m[2]) && !(url && m[2].startsWith(new URL(url).origin))) external++; else internal++; }
    const clean = (s) => s.replace(/!\[([^\]]*)\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]{1,2}([^*_`]+)[*_`]{1,2}/g, '$1').trim();
    if (!line) { flush(); inList = false; inTable = false; continue; }
    const img = [...line.matchAll(/!\[([^\]]*)\]\(([^)]*)\)/g)];
    if (img.length) { images += img.length; imagesWithAlt += img.filter((m) => m[1].trim()).length; if (!clean(line)) { flush(); continue; } }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) { flush(); inList = false; blocks.push({ type: 'h', level: m[1].length, text: clean(m[2]) }); continue; }
    if ((m = line.match(/^([-*+•]|\d+[.)])\s+(.*)$/))) { flush(); if (!inList) { lists++; inList = true; } blocks.push({ type: 'li', level: 0, text: clean(m[2]) }); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { flush(); blocks.push({ type: 'quote', level: 0, text: clean(m[1]) }); continue; }
    if (/^\|.*\|$/.test(line)) { flush(); if (!inTable) { tables++; inTable = true; } if (!/^\|[\s:|-]+\|$/.test(line)) for (const cell of line.slice(1, -1).split('|')) { const c = clean(cell); if (c) blocks.push({ type: 'td', level: 0, text: c }); } continue; }
    inList = false; inTable = false; para.push(clean(line));
  }
  flush();
  return finish({ url, lang: '', title, description, canonical: '', blocks, images, imagesWithAlt, tables, lists, links: { internal, external }, schema: [], dates: { published: '', modified: '' }, faq: false });
}

// Shared derived fields: body text, words, headings, paragraphs, intro, sentences with facts, questions.
// Exported as finishPage so saved (slim) pages can be rebuilt without the HTML.
export function finishPage(P) { return finish({ images: 0, imagesWithAlt: 0, tables: 0, lists: 0, links: { internal: 0, external: 0 }, schema: [], dates: { published: '', modified: '' }, faq: false, title: '', description: '', url: '', lang: '', ...P }); }
function finish(P) {
  const body = P.blocks.filter((b) => b.type !== 'h');
  P.text = P.blocks.map((b) => b.text).join('\n');
  P.bodyText = body.map((b) => b.text).join('\n');
  P.words = wordCount(P.bodyText) + wordCount(P.blocks.filter((b) => b.type === 'h').map((b) => b.text).join(' '));
  P.h1 = (P.blocks.find((b) => b.type === 'h' && b.level === 1) || { text: '' }).text;
  P.headings = P.blocks.filter((b) => b.type === 'h' && b.level >= 2).map((b) => ({ level: b.level, text: b.text }));
  P.paragraphs = P.blocks.filter((b) => b.type === 'p').length;
  // Intro: the first 120 words of body text after the H1 (what an answer engine reads first).
  const firstH1 = P.blocks.findIndex((b) => b.type === 'h' && b.level === 1);
  const after = P.blocks.slice(firstH1 + 1).filter((b) => b.type !== 'h');
  const introWords = []; for (const b of after) { for (const w of b.text.split(/\s+/)) { if (introWords.length < 120) introWords.push(w); } if (introWords.length >= 120) break; }
  P.intro = introWords.join(' ');
  P.firstParagraph = (after[0] && after[0].text) || '';
  const sents = sentences(P.bodyText);
  P.sentences = sents.length;
  P.facts = sents.filter((s) => NUMBER.test(s) || DEFINE.test(` ${s} `)).slice(0, 400);
  P.numbers = sents.filter((s) => NUMBER.test(s.replace(/\b(19|20)\d\d\b/g, ''))).length;
  P.sources = sents.filter((s) => SOURCE.test(s)).length + P.links.external;
  P.quotes = P.blocks.filter((b) => b.type === 'quote').length + P.blocks.filter((b) => b.type !== 'quote' && b.type !== 'h').reduce((a, b) => a + (b.text.match(/[«“"][^«»“”"]{20,}[»”"]/g) || []).length, 0);
  P.hasPrice = PRICE.test(P.bodyText);
  P.hasDateText = DATE_TXT.test(P.text) || !!(P.dates && (P.dates.modified || P.dates.published));
  P.questions = P.headings.filter((h) => isQuestion(h.text)).map((h) => h.text);
  P.tokens = tokenize(P.bodyText).length;
  P.lang = P.lang || (/[\u0621-\u064A]/.test(P.text) ? 'ar' : 'en');
  P.key = norm(P.url || P.title || P.h1).slice(0, 200);
  return P;
}

/** Convert a page read with readPage() into the editor's markdown-lite text (for "Import from URL"). */
export function toDraftText(P) {
  const out = [];
  let prev = '';
  for (const b of P.blocks) {
    if (b.type === 'h') out.push(`${prev && prev !== 'h' ? '\n' : ''}${'#'.repeat(Math.min(6, b.level || 2))} ${b.text}`);
    else if (b.type === 'li') out.push(`${prev && prev !== 'li' ? '\n' : ''}- ${b.text}`);
    else if (b.type === 'quote') out.push(`\n> ${b.text}`);
    else if (b.type === 'td') out.push(`${prev && prev !== 'td' ? '\n' : ''}| ${b.text} |`);
    else out.push(`\n${b.text}`);
    prev = b.type;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
