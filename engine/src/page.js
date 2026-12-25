// SEO MENA Engine — page reader for the content model: finds the main content of a page and returns its structure
// (headings, paragraphs, lists, tables, images, links, schema, dates) as plain data. Works on a linkedom document
// (Node) or a browser DOM, and on the editor's "markdown-lite" text. Does not change the input document.
import { norm, wordCount, sentences, tokenize } from './text.js';

export const PAGE_VERSION = '1.1';

const DROP = 'script,style,noscript,template,svg,iframe,canvas,select,input,textarea,dialog,video,audio,object,title';
const CHROME = 'nav,footer,aside,[role="navigation"],[role="contentinfo"],[role="complementary"],[role="search"]';
const BOXES = 'div,section,ul,ol,table,form,header'; // only a box can be a menu or a sidebar: a heading called "social-media-management" is a heading
// Parts of a page that are not its content, by the names web designers give them. A name alone is not enough: page builders call every box a "widget",
// a restaurant calls its dishes "menu-item". So a menu has to consist of links, a footer or sidebar may not hold half of the page, and what
// stands on a page three times ("card-footer", "footer" in a row of cards) is a part of the content.
const MENU = /(?:^|[-_])(?:nav|navbar|navigation|menu|menubar|breadcrumbs?|pagination|pager|toolbar)(?:$|[-_])/i;
const FOOT = /^(?:(?:site|page|main|global|app|web|theme|bottom|layout)[-_]?)?footer(?:[-_](?:area|wrapper|wrap|container|inner|main|content|bottom|top|section|widgets?|menu|links|copyright))?$|^copyrights?(?:$|[-_])/i;
const SIDE = /^(?:(?:left|right|main|primary|secondary|page|blog|post|site)[-_])?side-?bar(?:$|[-_])|^widget-area(?:$|[-_])|^widget_(?:recent|categor|archive|meta|search|tag|calendar|nav|rss|pages)/i;
const COOKIE = /cookie|consent|gdpr|onetrust|(?:^|[-_])(?:cc-window|cc-banner|cky|cmplz|iubenda|cybot)(?:$|[-_])/i;
const EXTRA = /(?:^|[-_])(?:popup|modal|lightbox|newsletter|subscribe)(?:$|[-_])|^(?:share|sharing|social(?!-proof)|related|adverts?|advertisement|ads?|adsbygoogle|comments?|skip|search-?form)(?:$|[-_])/i;
const RIGHTS = /©|\bcopyright\s*(?:\(c\)|\d{4})|all rights reserved|(?:جميع|كل|كافة) الحقوق محفوظة|حقوق النشر (?:محفوظة|\d{4})/i; // a lawyer's page about copyright keeps its text
const MADE = /^\s*(?:crafted|designed|developed|powered)\b.{0,30}\bby\b|^\s*(?:تم )?(?:ال)?(?:تصميم|تطوير|برمجة).{0,30}بواسطة/i;
const HIDDEN = /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)/i;
const OPENS = /accordion|faq|toggle|collaps|question/i; const SKIP_LINK = /^\s*(?:skip to|تجاوز إلى|تخط|انتقل إلى)/i;
const QUIET = /[\u200b\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g; // marks for the writing direction and the like: nobody sees them, and «؟» stands before them
const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const nameOf = (el) => `${el.getAttribute('class') || ''} ${el.getAttribute('id') || ''}`.trim(); const tagOf = (el) => el.tagName.toLowerCase();
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,td,th,dt,dd,figcaption,summary,pre';
const BLOCK = new Set(BLOCKS.split(',')); const HOLDS = `${BLOCKS},div,section,article,main,header,ul,ol,dl,table,form,fieldset,details,figure,center`;
const INLINE = new Set('a,span,b,strong,i,em,u,s,small,big,sup,sub,font,label,time,mark,abbr,cite,q,code,bdi,bdo,data,ins,del,button,wbr,img,picture,source'.split(','));

/** Words, and words inside links, of every element: one pass, so a deeply nested page costs no extra time. */
function measure(root) {
  const M = new Map();
  const go = (el, link, depth) => {
    const r = { w: 0, l: 0 }; M.set(el, r); if (depth > 2000) { r.w = wordCount(el.textContent); return r; }
    for (const n of el.childNodes) { if (n.nodeType === 3) { const k = /\S/.test(n.data) ? wordCount(n.data) : 0; r.w += k; if (link) r.l += k; } else if (n.nodeType === 1) { const c = go(n, link || n.tagName === 'A', depth + 1); r.w += c.w; r.l += c.l; } }
    return r;
  };
  go(root, false, 0); return M;
}

/** The page without its menus, header, footer, sidebars, cookie notes, small forms and code. */
function cleanClone(doc) {
  const body = doc.documentElement ? doc.body || doc.documentElement : null; if (!body) return null;
  const root = body.cloneNode(true); const all = (sel) => [...root.querySelectorAll(sel)].filter((e) => root.contains(e)); const drop = (e) => { if (e.parentNode) e.remove(); };
  all(DROP).forEach(drop);
  // Closed parts that something opens (questions and answers, tabs) belong to the page; what nothing opens does not. "S:0" is how Next.js sends parts of a page.
  const opened = new Set(all('[aria-controls]').flatMap((e) => (e.getAttribute('aria-controls') || '').split(/\s+/)));
  for (const e of all('[hidden],[aria-hidden="true"]')) { const id = e.getAttribute('id') || ''; if (!(id && opened.has(id)) && !/^S:/.test(id)) drop(e); }
  // style="display:none": closed answers and tabs are written that way too, so only two kinds go: short labels in a line (a date for machines), and a copy of the page in the other language.
  const none = all('[style]').filter((e) => HIDDEN.test(e.getAttribute('style'))); const letters = (e) => { const t = e.textContent; return [(t.match(/[\u0621-\u064A]/g) || []).length, (t.match(/[A-Za-z]/g) || []).length]; };
  if (none.length) {
    const one = new Set(none); const outer = (e) => { for (let p = e.parentNode; p; p = p.parentNode) if (one.has(p)) return false; return true; }; const blocks = none.filter(outer).map((e) => ({ e, n: letters(e) })); const seen = blocks.reduce((t, { n }) => [t[0] - n[0], t[1] - n[1]], letters(root)); const arabic = (n) => n[0] / (n[0] + n[1] || 1);
    for (const { e, n } of blocks) if (INLINE.has(tagOf(e)) ? wordCount(txt(e)) < 8 : n[0] + n[1] >= 60 && seen[0] + seen[1] >= 60 && Math.abs(arabic(n) - arabic(seen)) > 0.6) drop(e);
  }
  for (const e of all('button')) {
    if (e.hasAttribute('aria-controls') || e.hasAttribute('aria-expanded') || e.closest('h1,h2,h3,h4,h5,h6') || OPENS.test(nameOf(e)) || /[?؟]\s*$/.test(txt(e).replace(QUIET, ''))) continue;
    if (!e.querySelector('img')) { drop(e); continue; } for (const n of [...e.childNodes]) if (n.nodeType === 3) n.remove(); // the words of a picture button go, the picture stays
  }
  for (const e of all('a[href^="#"]')) if (SKIP_LINK.test(txt(e))) drop(e);

  let M = measure(root); let total = M.get(root).w; const of = (e) => M.get(e) || { w: 0, l: 0 };
  const seen = new Map(); const boxes = all(BOXES).map((e) => ({ e, names: nameOf(e).split(/\s+/).filter(Boolean) })); for (const { names } of boxes) for (const n of new Set(names)) seen.set(n, (seen.get(n) || 0) + 1);
  for (const { e, names } of boxes) {
    if (!e.parentNode || !names.length) continue; const { w, l } = of(e); const once = (re) => names.some((n) => re.test(n) && seen.get(n) < 3);
    if ((w < 0.5 * total && ((names.some((n) => MENU.test(n)) && l >= 0.6 * w) || once(FOOT) || once(SIDE) || names.some((n) => COOKIE.test(n)))) || (w < 120 && w < 0.5 * total && names.some((n) => EXTRA.test(n)))) drop(e);
  }
  // The line with the copyright, and the box around it as long as that holds little but links.
  M = measure(root); total = M.get(root).w;
  for (const e of all('p,div,span,li,small,a,td,h5,h6')) {
    if (!e.parentNode || !root.contains(e) || of(e).w >= 40 || of(e).w >= 0.35 * total || ![...e.childNodes].some((n) => n.nodeType === 3 && (RIGHTS.test(n.data) || (of(e).w < 12 && MADE.test(n.data))))) continue;
    let box = e; for (let p = e.parentNode; p && p !== root && M.has(p); p = p.parentNode) { const { w, l } = of(p); if (w >= 0.35 * total || p.querySelector('h1,h2') || (w >= 40 && l < 0.5 * w)) break; box = p; } drop(box);
  }
  const inside = (e) => e.parentNode && e.parentNode.closest && e.parentNode.closest('main,article,section,[role="main"]');
  for (const e of all(CHROME)) if (tagOf(e) !== 'footer' || !inside(e)) drop(e);
  for (const e of all('header,[role="banner"]')) if (e.parentNode && !inside(e) && !e.querySelector('h1,h2,h3') && !e.querySelector('main,article,[role="main"]')) drop(e); // the header of a section or an article, and one with a heading, is content
  // Some systems (ASP.NET) put the whole page into one form. Only a form that is a part of the page goes.
  M = measure(root); total = M.get(root).w; for (const e of all('form')) if (e.parentNode && of(e).w < 0.4 * total) drop(e);
  return root;
}

/** The main content: <main> or [role=main] when it holds much of the text, <article> when it holds nearly all, else the smallest element that leaves nothing behind but links. */
export function mainContent(doc) {
  const root = cleanClone(doc); if (!root) return null; const M = measure(root); const words = (e) => (M.get(e) || { w: 0 }).w; const total = words(root);
  for (const [sel, share] of [['main,[role="main"]', 0.45], ['article', 0.8]]) { const c = [...root.querySelectorAll(sel)].sort((a, b) => words(b) - words(a))[0]; if (c && words(c) >= 80 && words(c) >= share * total) return c; }
  let best = root;
  for (;;) {
    const next = [...best.children].find((e) => !BLOCK.has(tagOf(e)) && words(e) >= 0.8 * total); if (!next || !total) return best;
    const left = [...best.childNodes].filter((n) => n !== next); const own = left.reduce((s, n) => s + (n.nodeType === 3 ? wordCount(n.data) : n.nodeType === 1 ? M.get(n).w - M.get(n).l : 0), 0);
    if (own >= 8 || left.some((n) => n.nodeType === 1 && (/^H[1-4]$/.test(n.tagName) || n.querySelector('h1,h2,h3,h4')))) return best; best = next;
  }
}

/**
 * The words of an element as a visitor reads them. In the code nothing may stand between two labels of a row ("<span>Laser</span><span>Botox</span>"); in
 * a heading or a sentence the same is one word in two colours ("<span>Consulta</span><span>nt</span>"), so there the parts are only kept apart where
 * no word can go on: after «ة», «ى» and «اً», after a mark, between a small and a capital letter, between Arabic and Latin letters, a number and a word,
 * and beside a link, unless only «و», «ب», «ال» and the like stand before it.
 */
const SENTENCE = new Set('h1,h2,h3,h4,h5,h6,p,span,b,strong,em,i,u,font,figcaption,summary,blockquote'.split(','));
const ENDS = /[\p{L}\p{M}]+$/u; const STARTS = /^[\p{L}\p{M}]+/u; const ARABIC = /[\u0621-\u064A]/; const LITTLE = /^(?:قد|في|من|عن|أو|او|لا|ما|هو|هي|إن|أن|كل|مع|لم|لن|ثم|بل|to|of|in|on|at|is|or|and|the)$/; // whole words, not endings
function gap(before, after, inSentence, link = false) {
  if (!before || !after || /\s$/.test(before) || /^\s/.test(after)) return ''; const a = (before.match(ENDS) || [''])[0]; const b = (after.match(STARTS) || [''])[0];
  if (/(?:[ةى\u064B]|\u064Bا)$/.test(a) && (ARABIC.test(b) || /^\p{N}/u.test(after))) return ' ';
  if ((/\p{Ll}$/u.test(a) && /^\p{Lu}\p{L}{2}/u.test(b)) || (a.length >= 3 && b.length >= 2 && ARABIC.test(a) !== ARABIC.test(b))) return ' ';
  if ((b.length >= 3 && /(?:\p{N}|[!?؟،,;؛%]|\p{S})$/u.test(before)) || (/[^.]\.$/.test(before) && /^(?:\p{Lu}|[\u0621-\u064A])\p{L}{2}/u.test(b)) || (a.length >= 3 && /^\p{N}/u.test(after))) return ' ';
  if (link && a.length >= 4 && (b.length >= 3 || LITTLE.test(b))) return ' '; if (inSentence) return '';
  return after.trim().length >= 3 && before.trim().length >= 3 ? ' ' : '';
}
const isLink = (tag, t) => tag === 'a' || tag === 'button' || ((tag === 'strong' || tag === 'b') && /\S\s+\S/.test(t)); // a bold phrase ends with a whole word, as a link does
/** `as` (only for the import into the editor) turns a link or a picture into its text form; without it a link is its words and a picture is nothing. */
function said(node, as) {
  const sentence = SENTENCE.has(tagOf(node)); let out = ''; let before = null; let link = false; // before: the element right before, null when words of the parent stand between
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { if (n.data) { out += before != null ? gap(out, n.data, true, link) + n.data : n.data; before = null; link = false; } continue; } if (n.nodeType !== 1) continue; const tag = tagOf(n);
    if (tag === 'br') { out += ' '; before = null; continue; } if (tag === 'wbr') continue; const t = words(n, as); if (!t) continue;
    out += INLINE.has(tag) ? gap(before ?? out, t, sentence || before == null, link || isLink(tag, '')) + t : ` ${t} `; before = t; link = isLink(tag, t);
  }
  return out;
}
const words = (n, as) => (as ? as(n, said(n, as)) : said(n));
const LONGEST = 2000; const clear = (s) => s.replace(QUIET, '').replace(/\s+/g, ' ').trim();
/** Headings, paragraphs, list items ... in their order. Text that stands in a plain div or span is a paragraph too: page builders write most of a page that way. */
function blocksOf(main, as = null) {
  const out = []; let run = ''; let before = null; let link = false; let breaks = 0;
  const push = (type, text, level = 0) => { let t = clear(text); while (t) { const cut = t.length > LONGEST ? t.lastIndexOf(' ', LONGEST) : -1; const k = t.length > LONGEST ? (cut > 0 ? cut : LONGEST) : t.length; out.push({ type, level, text: t.slice(0, k) }); t = t.slice(k).trim(); if (type === 'h') return; } };
  const flush = (type) => { if (/[\p{L}\p{N}]/u.test(run) || run.includes('![')) push(type, run); run = ''; before = null; link = false; breaks = 0; };
  const walk = (node, type, depth) => {
    const sentence = SENTENCE.has(tagOf(node)); if (depth > 2000) { run += ` ${node.textContent} `; return; }
    for (const n of [...node.childNodes]) {
      if (n.nodeType === 3) { if (n.data) { if (/\S/.test(n.data)) breaks = 0; run += (before != null ? gap(run, n.data, true, link) : '') + n.data; before = null; link = false; } continue; } if (n.nodeType !== 1) continue; const tag = tagOf(n);
      if (tag === 'br') { if (++breaks >= 2) flush(type); else { run += ' '; before = null; } continue; } if (tag === 'wbr') continue; // an empty line between two parts of a text makes two paragraphs
      if (INLINE.has(tag) && !n.querySelector(HOLDS)) { const t = words(n, as); if (!t) continue; breaks = 0; run += (isLink(tag, '') && !sentence && (link || !run.trim()) ? ' ' : gap(before ?? run, t, sentence || before == null, link || isLink(tag, ''))) + t; before = t; link = isLink(tag, t); continue; }
      flush(type); const at = out.length;
      if (as && tag === 'tr' && n.children.length > 1 && ![...n.children].some((c) => c.querySelector(HOLDS))) { push('row', `| ${[...n.children].map((c) => clear(words(c, as)).replace(/\|/g, '/') || ' ').join(' | ')} |${[...n.children].every((c) => tagOf(c) === 'th') ? 'th' : ''}`); continue; }
      if (!BLOCK.has(tag)) { walk(n, type, depth + 1); flush(type); if (as && tag === 'a') { const b = out.slice(at).find((x) => x.type !== 'row' && !x.text.startsWith('![') && !x.text.startsWith('[')); if (b) b.text = as(n, b.text); } continue; }
      const kind = /^h[1-6]$/.test(tag) ? 'h' : tag === 'li' || tag === 'dd' ? 'li' : tag === 'td' || tag === 'th' ? 'td' : tag === 'blockquote' ? 'quote' : 'p';
      if (kind !== 'h' && kind !== 'quote' && tag !== 'p' && n.querySelector(HOLDS)) { walk(n, kind, depth + 1); flush(kind); } else push(kind, said(n, as), kind === 'h' ? Number(tag[1]) : 0);
    }
  };
  walk(main, 'p', 0); flush('p');
  // The same text a second time is the copy for phones: a visitor sees one of them.
  const plain = (t) => (as ? clear(t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')) : t);
  const seen = new Set(); return out.filter((b) => { const t = plain(b.text); if (wordCount(t) < (b.type === 'h' ? 3 : 8)) return true; const k = `${b.type === 'h' ? 'h' : ''}${t}`; if (seen.has(k)) return false; seen.add(k); return true; });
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
export const isQuestion = (s) => QUESTION.test(String(s || '').replace(QUIET, '').trim());
const NUMBER = /\d/; const western = (s) => String(s).replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) % 16)); // ٢٥ is a number too
const NO_SOURCE = /^(?:[a-z0-9-]+\.)*(?:wa\.me|whatsapp\.com|facebook\.com|fb\.com|instagram\.com|tiktok\.com|snapchat\.com|twitter\.com|x\.com|linkedin\.com|youtube\.com|youtu\.be|t\.me|goo\.gl|maps\.google\.[a-z.]+)$/i; // the business itself elsewhere, and maps: not a source
const isSource = (u, own = '') => {
  const bare = (h) => h.replace(/^www\./, ''); const h = bare(u.hostname); const o = bare(own); if (o && (h === o || h.endsWith(`.${o}`) || o.endsWith(`.${h}`))) return false; // the website itself, or where it keeps its pictures
  return !NO_SOURCE.test(u.hostname) && !(/(?:^|\.)google\./.test(u.hostname) && /^\/(?:maps|search)/.test(u.pathname)) && !/\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(u.pathname);
};
const DEFINE = /\b(is|are|means|refers to|defined as)\b|\s(هو|هي|يعني|تعني|يُعرف|يعرف|تعرف|عبارة عن)\s/i;
const SOURCE = /(according to|source:|sources:|study|survey|report by|data from|وفقًا|وفقا|بحسب|حسب|المصدر|المصادر|دراسة|تقرير|إحصاء|احصاء|استطلاع)/i;
const PRICE = /(\d[\d,.]*\s*(jod|jd|usd|\$|€|دينار|د\.\s?[أا]|دولار|ريال|درهم|جنيه|ليرة))|((jod|jd|usd|\$|دينار|دولار)\s*\d)/i;
const DATE_TXT = /(updated|last updated|published|آخر تحديث|تاريخ التحديث|تم التحديث|نُشر|نشر في)/i;

/** Read one parsed page into plain data. `url` is used to tell internal from external links. */
export function readPage(doc, url = '') {
  let origin = ''; try { origin = new URL(url).origin; } catch { /* no URL: links count as external */ }
  const main = mainContent(doc); if (!main) return finish({ url, lang: '', title: '', description: '', canonical: '', blocks: [], images: 0, imagesWithAlt: 0, tables: 0, lists: 0, links: { internal: 0, external: 0, sources: 0 }, schema: [], dates: { published: '', modified: '' }, faq: false }); // an empty answer
  const blocks = blocksOf(main);
  const top = doc.querySelector('h1'); const pageH1 = top ? clear(said(top)) : '';
  if (pageH1 && !blocks.some((b) => b.type === 'h' && b.level === 1)) blocks.unshift({ type: 'h', level: 1, text: pageH1 });
  const imgs = [...main.querySelectorAll('img')];
  let internal = 0; let external = 0; let sources = 0; const own = origin ? new URL(origin).hostname : '';
  for (const a of main.querySelectorAll('a[href]')) {
    const h = a.getAttribute('href'); if (/^(#|mailto:|tel:|javascript:)/i.test(h)) continue;
    let u; try { u = new URL(h, url || 'http://x.invalid/'); } catch { continue; }
    if (origin && u.origin === origin) internal++; else if (/^https?:/.test(u.protocol)) { external++; if (isSource(u, own) && /[\p{L}\p{N}]/u.test(a.textContent)) sources++; } // an icon or a picture names no source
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
    links: { internal, external, sources },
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
  let internal = 0; let external = 0; let sources = 0; let para = []; let own = ''; try { own = new URL(url).hostname; } catch { /* a draft without an address */ }
  const flush = () => { if (para.length) { blocks.push({ type: 'p', level: 0, text: para.join(' ').trim() }); para = []; } };
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    for (const m of line.matchAll(/(?<!!)\[([^\]]*)\]\(([^)\s]+)\)/g)) { if (/^https?:/i.test(m[2]) && !(url && m[2].startsWith(new URL(url).origin))) { external++; try { if (isSource(new URL(m[2]), own)) sources++; } catch { /* half an address: still being typed */ } } else internal++; }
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
  return finish({ url, lang: '', title, description, canonical: '', blocks, images, imagesWithAlt, tables, lists, links: { internal, external, sources }, schema: [], dates: { published: '', modified: '' }, faq: false });
}

// Shared derived fields: body text, words, headings, paragraphs, intro, sentences with facts, questions.
// Exported as finishPage so saved (slim) pages can be rebuilt without the HTML.
export function finishPage(P) { return finish({ images: 0, imagesWithAlt: 0, tables: 0, lists: 0, links: { internal: 0, external: 0 }, schema: [], dates: { published: '', modified: '' }, faq: false, title: '', description: '', url: '', lang: '', ...P }); }
const PARAGRAPH = 8; // words
function finish(P) {
  const body = P.blocks.filter((b) => b.type !== 'h');
  P.text = P.blocks.map((b) => b.text).join('\n');
  P.bodyText = body.map((b) => b.text).join('\n');
  P.words = wordCount(P.bodyText) + wordCount(P.blocks.filter((b) => b.type === 'h').map((b) => b.text).join(' '));
  P.h1 = (P.blocks.find((b) => b.type === 'h' && b.level === 1) || { text: '' }).text;
  P.headings = P.blocks.filter((b) => b.type === 'h' && b.level >= 2).map((b) => ({ level: b.level, text: b.text }));
  P.paragraphs = P.blocks.filter((b) => b.type === 'p' && wordCount(b.text) >= PARAGRAPH).length; // a label in a box ("Book now", "25 JOD") is no paragraph
  // Intro: the first 120 words of body text after the H1 (what an answer engine reads first).
  const firstH1 = P.blocks.findIndex((b) => b.type === 'h' && b.level === 1);
  const after = P.blocks.slice(firstH1 + 1).filter((b) => b.type !== 'h');
  const introWords = []; for (const b of after) { for (const w of b.text.split(/\s+/)) { if (introWords.length < 120) introWords.push(w); } if (introWords.length >= 120) break; }
  P.intro = introWords.join(' ');
  P.firstParagraph = (after.find((b) => wordCount(b.text) >= PARAGRAPH) || after[0] || { text: '' }).text;
  const sents = sentences(P.bodyText);
  P.sentences = sents.length;
  P.facts = sents.filter((s) => NUMBER.test(western(s)) || DEFINE.test(` ${s} `)).slice(0, 400);
  P.numbers = sents.filter((s) => NUMBER.test(western(s).replace(/\b(19|20)\d\d\b/g, ''))).length;
  P.sources = sents.filter((s) => SOURCE.test(s)).length + (P.links.sources ?? P.links.external);
  P.quotes = P.blocks.filter((b) => b.type === 'quote').length + P.blocks.filter((b) => b.type !== 'quote' && b.type !== 'h').reduce((a, b) => a + (b.text.match(/[«“"][^«»“”"]{20,}[»”"]/g) || []).length, 0);
  P.hasPrice = PRICE.test(western(P.bodyText).replace(QUIET, ''));
  P.hasDateText = DATE_TXT.test(P.text) || !!(P.dates && (P.dates.modified || P.dates.published));
  P.questions = P.headings.filter((h) => isQuestion(h.text)).map((h) => h.text);
  P.tokens = tokenize(P.bodyText).length;
  P.lang = P.lang || (/[\u0621-\u064A]/.test(P.text) ? 'ar' : 'en');
  P.key = norm(P.url || P.title || P.h1).slice(0, 200);
  return P;
}

/** The text of blocks in the editor's markdown-lite form. */
export function toDraftText(P) {
  const out = []; let prev = '';
  for (const b of P.blocks) {
    if (b.type === 'h') out.push(`${prev && prev !== 'h' ? '\n' : ''}${'#'.repeat(Math.min(6, b.level || 2))} ${b.text}`);
    else if (b.type === 'li') out.push(`${prev && prev !== 'li' ? '\n' : ''}- ${b.text}`);
    else if (b.type === 'quote') out.push(`\n> ${b.text}`);
    else if (b.type === 'td') out.push(`${prev && prev !== 'td' ? '\n' : ''}| ${b.text} |`);
    else if (b.type === 'row') { const head = b.text.endsWith('th'); const row = head ? b.text.slice(0, -2) : b.text; out.push(`${prev && prev !== 'row' ? '\n' : ''}${row}`); if (head && prev !== 'row') out.push(row.replace(/[^|]+/g, '---')); } else out.push(`\n${b.text}`);
    prev = b.type;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

/** A live page as a draft for the editor ("Import from URL"): the same text that readPage() counts, with its pictures, links and tables. */
export function pageToDraft(doc, url = '') {
  const main = mainContent(doc); if (!main) return '';
  const address = (h) => { try { const u = new URL(h, url || undefined); if (!/^https?:$/.test(u.protocol)) return ''; let s = u.href; try { s = decodeURI(s); } catch { /* stays encoded */ } return s.replace(/\s/g, '%20').replace(/\(/g, '%28').replace(/\)/g, '%29'); } catch { return ''; } };
  const inOne = (s) => clear(s).replace(/\[/g, '(').replace(/\]/g, ')');
  const as = (n, t) => {
    const tag = tagOf(n);
    if (tag === 'img') { const src = ['src', 'data-src', 'data-lazy-src', 'data-original'].map((k) => n.getAttribute(k) || '').filter((x) => x && !/^data:/i.test(x)).map(address).find(Boolean); return ` ![${inOne(n.getAttribute('alt') || '')}](${src || '#'}) `; }
    if (tag !== 'a' || !t.trim() || /\]\(/.test(t)) return t; const h = n.getAttribute('href') || ''; const to = /^\s*#/.test(h) ? '' : address(h); return to ? `[${inOne(t)}](${to})` : t;
  };
  const blocks = blocksOf(main, as); const top = doc.querySelector('h1'); const h1 = top ? clear(said(top)) : '';
  if (h1 && !blocks.some((b) => b.type === 'h' && b.level === 1)) blocks.unshift({ type: 'h', level: 1, text: h1 });
  return toDraftText({ blocks });
}
