// SEO MENA Engine — page reader for the content model: finds the main content of a page and returns its structure
// (headings, paragraphs, lists, tables, images, links, schema, dates) as plain data. Works on a linkedom document
// (Node) or a browser DOM, and on the editor's "markdown-lite" text. Does not change the input document.
import { norm, wordCount, sentences, tokenize } from './text.js';

export const PAGE_VERSION = '1.3';

const DROP = 'script,style,noscript,template,svg,iframe,canvas,select,input,textarea,dialog,video,audio,object,title';
const CHROME = 'nav,aside,[role="navigation"],[role="complementary"],[role="search"]';
const BOXES = 'div,section,ul,ol,table,form,header'; // only a box can be a menu or a sidebar: a heading called "social-media-management" is a heading
const word = (list, more) => new RegExp(`^(?:[a-z0-9]+[-_])*(?:${list})(?:[-_](?:${more}|\\d+))*$`, 'i');
// Parts of a page that are not its content, by the names web designers give them. A name alone is never enough: page builders call every box a "widget",
// a restaurant calls its dishes "menu-item", a carousel is "owl-nav-show" and a page beside no sidebar is "sidebar-none". What the box holds and where it stands decides too.
const MENU = word('nav|nav-?bar|navigation|menu|menu-?bar|pagination|pager|toolbar', 'wrap|wrapper|container|area|bar|box|list|items|inner|holder|links|main|primary|secondary|top|header|mobile|desktop|left|right|center|menu|nav');
const CRUMBS = /(?:^|[-_])bread-?crumbs?(?:$|[-_])/i; const TOP = /(?:^|[-_])(?:top-?bar|tool-?bar|header-?top|top-?header|pre-?header|announcement)(?:$|[-_])/i;
const PANEL = /^(?:off-?canvas|mobile-?(?:menu|nav)|slide-?menu|side-?nav|drawer|hamburger)(?:[-_]\w+)*$|(?:^|[-_])(?:offcanvas|sidemenu)(?:$|[-_])/i;
const FOOT = /(?:^|[-_])footer(?:$|[-_])|^copyrights?(?:$|[-_])/i; const PART_FOOT = /(?:^|[-_])(?:card|modal|entry|post|article|item|product|box|panel|table|comment|dialog|popup|quote|blockquote|review|testimonial|slide|section|widget|form|tab|faq|price|pricing|plan)s?[-_]footer(?:$|[-_])/i; const LAYOUT = /^(?:has|with|without|no|sticky|fixed|js)-/i; // the foot of a card; a layout that has a foot
// The article before and the article after this one.
const NEXT = /(?:^|[-_])(?:pagination|pager|posts?-?nav(?:igation)?|nav-?links|single-?nav(?:igation)?|nav-(?:below|above|previous|next|single)|prev-?next|next-?prev|(?:entry|article)-?nav(?:igation)?)(?:$|[-_])/i; const SLIDER = /elementor|swiper|owl|slick|carousel|slide|splide|glide|flickity/i;
const SIDE = word('side-?bar|side-?menu|widget-area', 'left|right|widgets?|area|primary|main|wrap|wrapper|inner|container|content|col');
const COOKIE = /(?:^|[-_])cookies?[-_]?(?:notice|bar|banner|consent|law|popup|modal|message|policy|info|overlay|container|wrapper|wrap|box|alert|settings|preferences|compliance|script)(?:$|[-_])|gdpr|onetrust|consent[-_]?(?:banner|bar|popup|manager|root|box|modal)|^(?:cc-(?:window|banner)|cky|cmplz|iubenda|cybot|moove)/i;
const ABOUT_COOKIES = /cookie|consent|privacy|كوكيز|الكوكي|ملفات تعريف|ملفات الارتباط|الخصوصية/i;
const EXTRA = /(?:^|[-_])(?:popup|modal|newsletter|subscribe)(?:$|[-_])/i; const LIGHTBOX = /(?:^|[-_])lightbox(?:$|[-_])/i; const AROUND = /(?:^|[-_])related[-_](?:articles|posts|products|topics|links)(?:$|[-_])|^(?:related|adverts?|advertisement|ads?|adsbygoogle|comments?|skip|search-?form)(?:$|[-_])/i; const SHARE = /^(?:share|sharing|social)(?:$|[-_])/i;
const RIGHTS = /all rights reserved|(?:جميع|كل|كافة) الحقوق محفوظة|حقوق النشر (?:محفوظة|\d{4})|\bcopyright\s*(?:©|\(c\)|\d{4})|©\s*(?:\d{4}|copyright)|\d{4}\s*©/i; // a lawyer's page about copyright keeps its text
const MADE = /^\s*(?:crafted|designed|developed|powered)\b.{0,30}\bby\b|^\s*(?:تم )?(?:ال)?(?:تصميم|تطوير|برمجة).{0,30}بواسطة/i; const FORMAL = /^(?:contact(?: us)?|about(?: us)?|home|blog|faqs?|privacy.*|terms.*|site ?map|careers?|jobs|cookies?(?: policy)?|disclaimer|اتصل بنا|تواصل معنا|من نحن|الرئيسية|(?:سياسة )?الخصوصية|الشروط.*|وظائف.*|خارطة.*|خريطة الموقع|إخلاء.*|الأسئلة.*)$/i;
const NONE = /(?:^|;)\s*display\s*:\s*none/i;
const OPENS = /accordion|faq|toggle|collaps|question/i; const SKIP_LINK = /^\s*(?:skip to|تجاوز إلى|تخط|انتقل إلى)/i;
const QUIET = /[\u200b\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/g; // marks for the writing direction and the like: nobody sees them, and «؟» stands before them
const txt = (el) => (el && el.textContent ? el.textContent.replace(/\s+/g, ' ').trim() : '');
const nameOf = (el) => `${el.getAttribute('class') || ''} ${el.getAttribute('id') || ''}`.trim(); const namesOf = (el) => nameOf(el).replace(/([a-z])([A-Z])/g, '$1-$2').split(/\s+/).filter(Boolean); const tagOf = (el) => el.tagName.toLowerCase();
const BLOCKS = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,td,th,dt,dd,figcaption,summary,pre';
const BLOCK = new Set(BLOCKS.split(',')); const HOLDS = `${BLOCKS},div,section,article,main,header,ul,ol,dl,table,form,fieldset,details,figure,center`;
const INLINE = new Set('a,span,b,strong,i,em,u,s,small,big,sup,sub,font,label,time,mark,abbr,cite,q,code,bdi,bdo,data,ins,del,button,wbr,img,picture,source'.split(','));

/** Of every element: its words (w), the words (l) and the number (n) of its links, the words before it (b), and whether an h1 or h2 stands before it (h). One pass, so a deeply nested page costs no extra time. */
function measure(root) {
  const M = new Map(); let before = 0; let heading = false;
  const go = (el, link, depth) => {
    const r = { w: 0, l: 0, n: 0, b: before, h: heading }; M.set(el, r); if (depth > 2000) { r.w = wordCount(el.textContent); before += r.w; return r; } if (/^H[12]$/.test(el.tagName)) heading = true;
    for (const c of el.childNodes) { if (c.nodeType === 3) { const k = /\S/.test(c.data) ? wordCount(c.data) : 0; r.w += k; before += k; if (link) r.l += k; } else if (c.nodeType === 1) { const a = c.tagName === 'A'; const x = go(c, link || a, depth + 1); r.w += x.w; r.l += x.l; r.n += x.n + (a ? 1 : 0); } }
    return r;
  };
  go(root, false, 0); return M;
}

/** The page without its menus, header, footer, sidebars, cookie notes, small forms and code. */
function cleanClone(doc) {
  const body = doc.documentElement ? doc.body || doc.documentElement : null; if (!body) return null;
  const root = body.cloneNode(true); const all = (sel) => [...root.querySelectorAll(sel)].filter((e) => root.contains(e)); const drop = (e) => { if (e.parentNode) e.remove(); };
  all(DROP).forEach(drop); if (root.normalize) root.normalize(); // the parser used outside a browser makes a text node of every &amp; and of every letter written as a number
  // Closed parts that something opens (questions and answers, tabs) belong to the page; what nothing opens does not. "S:0" is how Next.js sends parts of a page.
  const opened = new Set(all('[aria-controls]').flatMap((e) => (e.getAttribute('aria-controls') || '').split(/\s+/)));
  for (const e of all('[hidden],[aria-hidden="true"]')) { const id = e.getAttribute('id') || ''; if (!(id && opened.has(id)) && !/^S:/.test(id)) drop(e); }
  dropCopies(root, all, drop);
  for (const e of all('button')) {
    if (e.hasAttribute('aria-controls') || e.hasAttribute('aria-expanded') || e.closest('h1,h2,h3,h4,h5,h6') || OPENS.test(nameOf(e)) || /[?؟]\s*$/.test(txt(e).replace(QUIET, '')) || wordCount(txt(e)) >= 5 || PRICE.test(txt(e))) continue; // a card that is a button as a whole
    if (!e.querySelector('img')) { drop(e); continue; } for (const n of [...e.childNodes]) if (n.nodeType === 3) n.remove(); // the words of a picture button go, the picture stays
  }
  for (const e of all('a[href^="#"]')) if (SKIP_LINK.test(txt(e))) drop(e);
  all(CHROME).forEach(drop); const inside = (e) => e.parentNode && e.parentNode.closest && e.parentNode.closest('main,article,section,[role="main"]');
  for (const e of all('footer,[role="contentinfo"]')) if (!inside(e)) drop(e);
  for (const e of all('header,[role="banner"]')) if (e.parentNode && !inside(e) && !e.querySelector('h1,h2,h3') && !e.querySelector('main,article,[role="main"]')) drop(e); // the header of a section or an article, and one with a heading, is content

  let M = measure(root); let total = M.get(root).w; const of = (e) => M.get(e) || { w: 0, l: 0, n: 0, b: 0 }; const again = () => { M = measure(root); total = M.get(root).w; };
  const seen = new Map(); const boxes = all(BOXES).map((e) => ({ e, names: namesOf(e) })); for (const { names } of boxes) for (const n of new Set(names)) seen.set(n, (seen.get(n) || 0) + 1);
  const pictures = (e) => e.querySelectorAll('img').length; const called = (names, re, most = Infinity) => names.some((n) => re.test(n) && seen.get(n) <= most);
  for (const { e, names } of boxes) {
    if (!names.length || !root.contains(e)) continue; const { w, l, n, b, h } = of(e); if (w >= 0.5 * total || e.querySelector('h1')) continue;
    // A menu: short links, and it stands above the content or at the very end. Breadcrumbs may stand below the heading.
    const start = b <= Math.max(30, 0.1 * total); const end = total - b - w <= 0.1 * total; const menu = w > 0 && l >= 0.6 * w && called(names, MENU, 3) && !names.some((x) => /tabs?(?:$|[-_])/i.test(x)) && l <= 5 * n && pictures(e) <= 2 && ((n >= 3 && (!h || start || end || called(names, /(?:nav|menu)-?bar/i))) || (w <= 25 && called(names, /pagination|pager/i)));
    const rival = () => { let x = e; while (x.parentNode && x.parentNode !== root && of(x.parentNode).w === w) x = x.parentNode; return !!x.parentNode && [...x.parentNode.children].some((y) => y !== x && of(y).w >= w); }; // a sidebar stands beside something bigger
    const next = n >= 1 && n <= 4 && h && w <= 60 && l >= 0.6 * w && pictures(e) <= 2 && names.some((x) => NEXT.test(x) && !SLIDER.test(x));
    if (menu || next || (w <= 25 && called(names, CRUMBS) && !e.querySelector('h2,h3')) || (w < 0.4 * total && start && called(names, TOP) && w - [...e.querySelectorAll('form')].reduce((s, f) => s + of(f).w, 0) < 40) || (called(names, PANEL) && (!h || end) && w < 0.4 * total) || (called(names, SIDE, 2) && rival()) || called(names, COOKIE) || (called(names, /^cookies?$/i) && ABOUT_COOKIES.test(e.textContent))
      || (w > 0 && w < 120 && ((names.some((x) => EXTRA.test(x) && !/gallery/i.test(x)) && (pictures(e) < 2 || w <= 12)) || (called(names, LIGHTBOX) && !pictures(e)) || called(names, AROUND))) || (w < 40 && called(names, SHARE))) drop(e);
  }
  // The foot of the page: the last thing on it, called or tagged "footer". What carries that name in three places is the foot of a card.
  again(); let end = total; const last = (e, most) => end - of(e).b - of(e).w <= most; const out = (e) => { end = Math.min(end, of(e).b); drop(e); };
  const feet = all('footer'); const signed = new Set(feet.filter((e) => RIGHTS.test(e.textContent)));
  for (const e of all(`${BOXES},footer`).reverse()) {
    if (!root.contains(e)) continue; const { w, l, n, b } = of(e); if (!last(e, Math.max(25, 0.05 * total)) || e.querySelector('h1')) continue; const names = namesOf(e);
    // On a short page the foot can be longer than the page itself. It is one when something stands before it.
    const site = names.some((x) => FOOT.test(x) && !PART_FOOT.test(x) && !LAYOUT.test(x) && seen.get(x) <= 2); if (w >= 0.5 * total && !(site && b >= Math.max(10, 0.12 * total) && !e.querySelector('main,article'))) continue;
    const byName = tagOf(e) === 'footer' ? feet.length < 3 : called(names, FOOT, 2); const links = n >= 8 && l >= 0.9 * w && l <= 5 * n && pictures(e) < 2 && !e.querySelector('h1,h2,h3,h4,h5,h6') && [...e.querySelectorAll('a')].filter((a) => FORMAL.test(txt(a))).length >= 2; // a row of links to the contact page, jobs and the like
    if (site || (byName && (w >= 30 || n >= 3 || signed.has(e) || RIGHTS.test(e.textContent))) || links) out(e);
  }
  // A line with the copyright or the maker of the website, when it is the end of the page, and the box around it when that holds nothing else but links.
  for (const e of all('p,div,span,small,h5,h6').reverse()) {
    if (!root.contains(e) || of(e).w >= 40 || pictures(e) || e.closest('a,li,figure') || !last(e, Math.max(25, 0.05 * total))) continue; const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ');
    if (!RIGHTS.test(own) && !(of(e).w < 12 && MADE.test(own) && e.querySelector('a'))) continue; const plain = (x) => of(x).w - of(x).l; let box = e;
    for (let p = e.parentNode; p && p !== root && plain(p) - plain(e) <= 3 && of(p).w < 0.5 * total && pictures(p) < 2 && !p.querySelector('h1,h2,h3'); p = p.parentNode) box = p; out(box);
  }
  // Some systems (ASP.NET) put the whole page into one form. Only a form that is a part of the page goes.
  again(); for (const e of all('form')) if (e.parentNode && of(e).w < 0.4 * total) drop(e);
  return root;
}

/**
 * style="display:none": closed answers and tabs are written that way too, so only two kinds go. Short labels in a line (a date for machines), and the page a second time
 * in the other language: then the hidden parts in that language hold about as much as the page shows.
 */
function dropCopies(root, all, drop) {
  const none = all('[style]').filter((e) => NONE.test(e.getAttribute('style'))); if (!none.length) return; const one = new Set(none); const outer = (e) => { for (let p = e.parentNode; p; p = p.parentNode) if (one.has(p)) return false; return true; };
  const letters = (e) => { const t = e.textContent; return [(t.match(/[\u0621-\u064A]/g) || []).length, (t.match(/[A-Za-z]/g) || []).length]; }; const parts = none.filter(outer).map((e) => ({ e, n: letters(e) }));
  const shown = parts.reduce((t, { n }) => [t[0] - n[0], t[1] - n[1]], letters(root)); const ar = shown[0] >= shown[1]; const other = parts.filter(({ n }) => n[0] + n[1] > 0 && (n[0] >= n[1]) !== ar); const sum = other.reduce((t, { n }) => t + n[0] + n[1], 0); const page = shown[0] + shown[1];
  const copy = page >= 60 && sum >= 0.4 * page && sum <= 2.5 * page; for (const { e } of copy ? other : []) drop(e);
  for (const { e } of parts) if (e.parentNode && INLINE.has(tagOf(e)) && wordCount(txt(e)) < 8) drop(e);
}

/** The main content: <main> or [role=main] when it holds much of the text, <article> when it holds nearly all, else the smallest element that leaves nothing behind but links. */
export function mainContent(doc) {
  const root = cleanClone(doc); if (!root) return null; const M = measure(root); const words = (e) => (M.get(e) || { w: 0 }).w; const total = words(root); const top = root.querySelector('h1') || root.querySelector('h1,h2,h3');
  for (const [sel, share] of [['main,[role="main"]', 0.45], ['article', 0.8]]) {
    let c = [...root.querySelectorAll(sel)].sort((a, b) => words(b) - words(a))[0]; if (!c || words(c) < 80 || words(c) < share * total) continue;
    if (top && !c.contains(top) && !c.querySelector('h1') && M.get(top).b < M.get(c).b + 1) while (c !== root && !c.contains(top)) c = c.parentNode; return c; // the heading and the opening stand above <main>
  }
  let best = root;
  for (;;) {
    const next = [...best.children].find((e) => !BLOCK.has(tagOf(e)) && words(e) >= 0.8 * total); if (!next || !total) return best;
    const left = [...best.childNodes].filter((n) => n !== next); const own = left.reduce((s, n) => s + (n.nodeType === 3 ? wordCount(n.data) : n.nodeType === 1 ? M.get(n).w - M.get(n).l : 0), 0);
    if (own >= 8 || left.some((n) => n.nodeType === 1 && (/^H[1-4]$/.test(n.tagName) || n.querySelector('h1,h2,h3,h4')))) return best; best = next;
  }
}

const SENTENCE = new Set('h1,h2,h3,h4,h5,h6,p,span,b,strong,em,i,u,font,figcaption,summary,blockquote'.split(','));
const ENDS = /[\p{L}\p{M}]+$/u; const STARTS = /^[\p{L}\p{M}]+/u; const ARABIC = /[\u0621-\u064A]/; const LITTLE = /^(?:قد|في|من|عن|أو|او|لا|ما|هو|هي|إن|أن|كل|مع|لم|لن|ثم|بل|to|of|in|on|at|is|or|and|the)$/; // whole words, not endings
const isLink = (tag, t) => tag === 'a' || tag === 'button' || ((tag === 'strong' || tag === 'b') && /\S\s+\S/.test(t)); // a bold phrase ends with a whole word, as a link does
const LONGEST = 2000; const clear = (s) => s.replace(QUIET, '').replace(/\s+/g, ' ').trim();

/**
 * Reads the words of an element as a visitor sees them. In the code nothing may stand between two labels of a row ("<span>Laser</span><span>Botox</span>"); in a heading or a
 * sentence the same is one word in two colours ("<span>Consulta</span><span>nt</span>"). There the parts are kept apart where no word can go on: after «ة», «ى» and «اً», after a mark,
 * before «ال», between a small and a capital letter, between Arabic and Latin letters, a number and a word, beside a link. Else the page itself decides: it writes "consultant"
 * in another place, or both parts as words of their own.
 * as: only for the import into the editor. It turns a link or a picture into its text form; without it a link is its words and a picture is nothing.
 */
function createReader(root, as = null) {
  const known = new Set(); const learn = (el, depth) => { if (depth > 2000) return; for (const n of el.childNodes) { if (n.nodeType === 1) learn(n, depth + 1); else if (n.nodeType === 3) for (const x of clear(n.data).split(/[^\p{L}\p{M}]+/u).slice(/^\s/.test(n.data) ? 0 : 1, /\s$/.test(n.data) ? undefined : -1)) if (x) known.add(x.toLowerCase()); } }; learn(root, 0);
  const gap = (before, after, inSentence, link = false, tag = '') => {
    if (!before || !after || /\s$/.test(before) || /^\s/.test(after) || tag === 'sub' || tag === 'sup') return ''; const a = (before.match(ENDS) || [''])[0]; const b = (after.match(STARTS) || [''])[0]; const number = /^\p{N}/u.test(after);
    if (/(?:[ةى\u064B]|\u064Bا)$/.test(a) && (ARABIC.test(b) || number)) return ' '; if (a.length >= 3 && b.length >= 4 && /^ال/.test(b)) return ' ';
    if ((/\p{Ll}$/u.test(a) && /^\p{Lu}\p{L}{2}/u.test(b)) || (a.length >= 3 && b.length >= 2 && ARABIC.test(a) !== ARABIC.test(b))) return ' ';
    if ((b.length >= 3 && /(?:\p{N}|[!?؟،,;؛%]|\p{S})$/u.test(before)) || (/\p{N}$/u.test(before) && /^\p{Lu}\p{Ll}/u.test(b)) || (/[^.]\.$/.test(before) && /^(?:\p{Lu}|[\u0621-\u064A])\p{L}{2}/u.test(b)) || (a.length >= 3 && number) || (/\)$/.test(before) && (number || b.length >= 3))) return ' ';
    if (link && a.length >= 4 && (b.length >= 3 || LITTLE.test(b))) return ' '; if (a && b && a.length === before.trim().length && a.length === 1 && b.length >= 3 && b[0] === a) return ' '; // an initial beside the name
    if (a.length >= 2 && b.length >= 2 && !known.has((a + b).toLowerCase()) && known.has(a.toLowerCase()) && known.has(b.toLowerCase())) return ' ';
    if (inSentence) return ''; return after.trim().length >= 3 && before.trim().length >= 3 ? ' ' : '';
  };
  const words = (n) => (as ? as(n, said(n)) : said(n));
  function said(node) {
    const sentence = SENTENCE.has(tagOf(node)); let out = ''; let before = null; let link = false; let tag = ''; // before: the element right before, null when words of the parent stand between
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { if (n.data) { out += before != null ? gap(out, n.data, true, link, tag) + n.data : n.data; before = null; link = false; tag = ''; } continue; } if (n.nodeType !== 1) continue; tag = tagOf(n);
      if (tag === 'br') { out += ' '; before = null; continue; } if (tag === 'wbr') continue; const t = words(n); if (!t) continue;
      out += INLINE.has(tag) ? gap(before ?? out, t, sentence || before == null, link || isLink(tag, ''), tag) + t : ` ${t} `; before = t; link = isLink(tag, t);
    }
    return out;
  }
  /** Headings, paragraphs, list items ... in their order. Text that stands in a plain div or span is a paragraph too: page builders write most of a page that way. */
  function blocks() {
    const out = []; let run = ''; let before = null; let link = false; let was = ''; let breaks = 0;
    const push = (type, text, level = 0) => { let t = clear(text); while (t) { const cut = t.length > LONGEST ? t.lastIndexOf(' ', LONGEST) : -1; const k = t.length > LONGEST ? (cut > 0 ? cut : LONGEST) : t.length; out.push({ type, level, text: t.slice(0, k) }); t = t.slice(k).trim(); if (type === 'h') return; } };
    const flush = (type) => { if (/[\p{L}\p{N}]/u.test(run) || run.includes('![')) push(type, run); run = ''; before = null; link = false; breaks = 0; };
    const cell = (c) => clear(words(c)).replace(/\|/g, '/') || ' '; const isRow = (n) => n.children.length > 0 && !n.querySelector('table,ul,ol,dl,form') && [...n.children].every((c) => /^t[dh]$/.test(tagOf(c)) && wordCount(c.textContent) <= 40) && (n.children.length > 1 || !!(n.closest('table') || n).querySelector('tr>:nth-child(2)'));
    const walk = (node, type, depth) => {
      const sentence = SENTENCE.has(tagOf(node)); if (depth > 2000) { run += ` ${node.textContent} `; return; }
      for (const n of [...node.childNodes]) {
        if (n.nodeType === 3) { if (n.data) { if (/\S/.test(n.data)) breaks = 0; run += (before != null ? gap(run, n.data, true, link, was) : '') + n.data; before = null; link = false; } continue; } if (n.nodeType !== 1) continue; const tag = tagOf(n);
        if (tag === 'br') { if (++breaks >= 2) flush(type); else { run += ' '; before = null; } continue; } if (tag === 'wbr') continue; // an empty line between two parts of a text makes two paragraphs
        if (INLINE.has(tag) && !n.querySelector(HOLDS)) { const t = words(n); if (!t) continue; breaks = 0; run += (isLink(tag, '') && !sentence && (link || !run.trim()) ? ' ' : gap(before ?? run, t, sentence || before == null, link || isLink(tag, ''), tag)) + t; before = t; link = isLink(tag, t); was = tag; continue; }
        flush(type); const at = out.length;
        if (as && tag === 'tr' && isRow(n)) { push('row', `| ${[...n.children].map(cell).join(' | ')} |${[...n.children].every((c) => tagOf(c) === 'th') ? 'th' : ''}`); continue; }
        if (!BLOCK.has(tag)) { walk(n, type, depth + 1); flush(type); if (as && tag === 'a') { const b = out.slice(at).find((x) => x.type !== 'row' && !x.text.startsWith('![') && !x.text.startsWith('[')); if (b) b.text = as(n, b.text); } continue; }
        const kind = /^h[1-6]$/.test(tag) ? 'h' : tag === 'li' || tag === 'dd' ? 'li' : tag === 'td' || tag === 'th' ? 'td' : tag === 'blockquote' ? 'quote' : 'p';
        if (kind !== 'h' && kind !== 'quote' && tag !== 'p' && n.querySelector(HOLDS)) { walk(n, kind, depth + 1); flush(kind); } else push(kind, said(n), kind === 'h' ? Number(tag[1]) : 0);
      }
    };
    walk(root, 'p', 0); flush('p');
    // What stands there a second time, word for word and in the same order, is the copy for phones, or the article again in the foot of the theme: a visitor sees one of them.
    const plain = (t) => (as ? clear(t.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')) : t); const text = out.map((b) => (b.type === 'h' ? '# ' : '') + plain(b.text)); const size = text.map((t) => wordCount(t));
    const first = new Map(); const kept = [];
    for (let i = 0; i < out.length;) {
      const j = first.get(text[i]); let k = 0; let w = 0; let title = false; if (j == null) first.set(text[i], i); else while (i + k < out.length && j + k < i && text[i + k] === text[j + k]) { w += size[i + k]; title ||= out[i + k].type === 'h' && out[i + k].level === 1; k++; }
      if (k && (w >= 40 || (title && k >= 2))) { i += k; continue; } if (!(k && out[i].type !== 'h' && size[i] >= 25)) kept.push(out[i]); i++;
    }
    return kept;
  }
  return { said, blocks };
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
  const reader = createReader(main); const blocks = reader.blocks();
  const top = doc.querySelector('h1'); const pageH1 = top ? clear(reader.said(top)) : '';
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
  const reader = createReader(main, as); const blocks = reader.blocks(); const top = doc.querySelector('h1'); const h1 = top ? clear(createReader(main).said(top)) : '';
  if (h1 && !blocks.some((b) => b.type === 'h' && b.level === 1)) blocks.unshift({ type: 'h', level: 1, text: h1 });
  return toDraftText({ blocks });
}
