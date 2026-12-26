// SEO MENA Engine — bilingual (Arabic / English) HTML report. Pure function: result object in, HTML string out.
import { SeoGeo } from './geo.js';
import { readableHost, readableAddress } from './decode.js';
export function renderReport(R, opts = {}) {
  const mini = !!opts.mini;
  const brand = Object.assign({ name: 'SEO MENA', nameAr: 'سيو مينا', site: '', whatsapp: '' }, opts.brand || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = (ar, en) => `<span class="ar">${ar}</span><span class="en">${en}</span>`;
  // escape + keep code and Latin words readable inside Arabic (right-to-left) text
  const fmt = (s, rtl) => {
    const codes = [];
    const keep = (html) => { codes.push(html); return '\u0000' + (codes.length - 1) + '\u0000'; }; const code = (m) => keep(`<code dir="ltr">${m}</code>`);
    let t = esc(s).replace(/&lt;.*?&gt;/g, code);
    // In an Arabic sentence a piece of code, an address and a figure with a sign are read as one piece, from left to right: lang="ar", {title|escape}, [gallery], %%title%%, /ar/?p=1, 8+, 123-456-7890; the two numbers of a place too, or the developer reads them in the wrong order: 31.95, 35.87
    if (rtl) t = t.replace(/[A-Za-z][\w:-]*=&quot;[^&\u0600-\u06ff]*&quot;|\{\{[^{}]{1,80}\}\}|\{%[^{}]{1,80}%\}|\{[A-Za-z_$][^{}\u0600-\u06ff]{0,80}\}|\[\/?[A-Za-z_][\w-]*(?:\s[^[\]]{0,80})?\]|%%[\w-]{2,40}%%|\bDisallow: \/|\btel:(?!\w)/g, code)
      .replace(/https?:\/\/[^\s()«»،؛\u0000]+|(?<![\w\/:.&;\u0000\u0600-\u06ff])\/(?:[\w%.-]+\/?)+/g, (m) => keep(`<bdi dir="ltr"${m[0] === '/' && m.length <= 40 ? ' class="nw"' : ''}>${m}</bdi>`)).replace(/(?<![\w.,\u0000])\d{1,3}\.\d{3,}, \d{1,3}\.\d{3,}(?!\d)|(?<![\w.,\u0000])(?:\+|0)\d[\d -]{6,16}\d(?!\d)|(?<![\w.,\u0000])\d[\d.,]*(?:(?:[-–\/:]\d[\d.,]*)+\+?|\+)/g, (m) => keep(`<bdi dir="ltr"${/, /.test(m) ? ' class="nw"' : ''}>${m}</bdi>`));
    // English words are one piece. A bracket that was opened before them belongs to the Arabic text, and so does what follows it: (alt): 23
    const latin = (x) => x.replace(/(?<![&#\w])[A-Za-z][A-Za-z0-9 ,.:_\/\-()+]*[A-Za-z0-9)]/g, (m) => { let open = 0; let end = 0; for (; end < m.length; end++) { if (m[end] === '(') open++; else if (m[end] === ')' && --open < 0) break; } const one = (x1) => `<bdi${x1.includes('-') && x1.length <= 24 ? ' class="nw"' : ''}>${x1}</bdi>`; return end < m.length ? `${one(m.slice(0, end))})${latin(m.slice(end + 1))}` : one(m); }); // a name with a hyphen is not cut in two at the end of a line
    if (rtl) t = latin(t);
    else t = t.replace(/[\u0621-\u064A][\u0621-\u0652\u0660-\u0669 .\-]*[\u0621-\u0652]/g, (m) => `<bdi>${m}</bdi>`);
    return t.replace(/\u0000(\d+)\u0000/g, (_, n) => codes[+n]);
  };
  const LT = (ar, en) => L(fmt(ar, true), fmt(en, false));
  const T = (k) => L(...S[k]);
  const S = {
    report: ['تقرير فحص الموقع', 'Website audit report'], mini: ['فحص سريع للموقع', 'Quick website check'],
    overall: ['صحة الموقع الإلكتروني', 'Website health'], scope: ['يقيس هذا الرقم الموقع الإلكتروني فقط: نبدأ من 100 ونخصم نقاطاً بحسب أهمية كل ملاحظة. نتائج البحث المحلية تعتمد أيضاً على ملفكم على جوجل والمسافة والتقييمات.', 'This number measures your website only: we start at 100 and take off points for every finding, more for the serious ones. Local results also depend on your Google profile, the distance and your reviews.'],
    off: ['خارج الموقع: ملف جوجل والتقييمات والأدلة', 'Off the website: Google profile, reviews and directories'],
    offNote: ['تقول جوجل إن النتائج المحلية تعتمد على الصلة والمسافة والشهرة، ومنها عدد التقييمات ودرجتها. هذه البنود لا تدخل في درجة الموقع.', 'Google says that local results depend on relevance, distance and prominence, which includes the number of reviews and the rating. These points are not part of the website score.'],
    offNone: ['لم نفحص ملف جوجل ولا التقييمات ولا الأدلة في هذا التقرير.', 'The Google profile, reviews and directories were not checked in this report.'],
    googleSays: ['ماذا تقول جوجل', 'What Google says'], checkedOn: ['فُحص في', 'Checked on'], pages: ['الصفحات المفحوصة', 'Pages checked'], sitemap: ['ملف <bdi>sitemap</bdi>', 'Sitemap'], date: ['تاريخ الفحص', 'Checked on'],
    fixFirst: ['ابدؤوا بهذه الإصلاحات', 'Fix these first'], all: ['كل الملاحظات', 'All findings'], speed: ['السرعة على الجوال (Google PageSpeed)', 'Mobile speed (Google PageSpeed)'],
    facts: ['حقائق عن الموقع', 'Site facts'], pagesT: ['الصفحات التي فُحصت', 'Pages checked'], fix: ['الإصلاح', 'Fix'], ex: ['أمثلة', 'Examples'],
    affected: ['الصفحات المتأثرة', 'Pages affected'], noIssues: ['لا توجد ملاحظات في هذا القسم', 'Nothing to fix here'], noSpeed: ['لم يعمل اختبار السرعة هذه المرة', 'The speed test did not run this time'], notes: ['لا يدخل في الدرجة', 'not part of the score'], parts: ['لكل قسم درجته، والدرجة الكلية ليست متوسط الأقسام: كل ملاحظة تخصم نقاطها من الـ100 مباشرة. الملاحظات منخفضة الأولوية تخصم معاً 15 نقطة على الأكثر، ومشكلة حرجة واحدة تُبقي الدرجة عند 40 أو أقل، ومشكلة عالية الأولوية في ربع الصفحات أو أكثر عند 74 أو أقل.', 'Every part has a score of its own. The total is not their average: each finding takes its points from the 100 directly. All low findings together take at most 15 points, one critical problem holds the total at 40 or less, and a high one on a quarter of the pages or more at 74 or less.'], seeTech: ['انظر القسم التقني', 'see Technical'], notMeasured: ['لم تُقَس', 'not measured'], partial: ['لم تُقَس السرعة، والنتيجة محسوبة بدونها. لا تقارنها بنتيجة تشمل السرعة.', 'Speed was not measured and is not in the score. Do not compare it with a score that includes speed.'], partialMini: ['لم تُقَس السرعة ولا تدخل في هذه النتيجة.', 'Speed was not measured and is not part of this score.'],
    unread: ['لم نتمكن من قراءة أغلب صفحات الموقع، لذلك لا توجد نتيجة.', 'Most pages of the website could not be read, so there is no score.'],
    field: ['بيانات زوار حقيقيين (آخر 28 يوماً)', 'Real-user data (last 28 days)'], lab: ['اختبار مخبري', 'Lab test'],
    note: ['فحص آلي يقرأ كود الصفحات. لا يعرف إن كانت الصور والمعلومات الطبية صحيحة أو إن كانت كل الأزرار تعمل: المراجعة البشرية هي الخطوة التالية.', 'An automated check that reads the code of the pages. It cannot tell whether photos and medical statements are right or whether every button works: a human review comes next.'],
    checked: ['قرأ الفحص الآلي كود الصفحات، ثم راجعنا هذه الملاحظات واحدة واحدة بتاريخ', 'An automated check read the code of the pages. We then went through these findings one by one on'],
    clean: ['لا ملاحظات', 'no findings'], homePage: ['الصفحة الرئيسية', 'the home page'], notFound: ['غير موجود', 'not found'], one: ['مثال', 'Example'], theOne: ['الصفحة', 'Page'], these: ['الصفحات', 'Pages'], now: ['العنوان الآن', 'The title now'],
    by: ['أُعدّ بواسطة محرك SEO MENA', 'Prepared with the SEO MENA Engine'],
    ctaT: ['هل تريدون أن نصلح هذا لكم؟', 'Want us to fix this for you?'],
    ctaP: ['نبني لكم موقعاً سريعاً ونعمل على تحسين ظهوركم في جوجل وأدوات الذكاء الاصطناعي، باشتراك شهري واضح وبدون عقد سنوي.', 'We build a fast website and work on your visibility on Google and in AI assistants, for a clear monthly price and without a yearly contract.'],
    cta: ['تواصلوا معنا على واتساب', 'Message us on WhatsApp'],
    status: ['الحالة', 'Status'], words: ['كلمات', 'Words'], title: ['طول العنوان', 'Title length'], schema: ['Schema', 'Schema'], ms: ['زمن', 'Time'],
    yes: ['نعم', 'Yes'], no: ['لا', 'No'],
  };
  const CAT = { tech: ['تقني', 'Technical'], onpage: ['عناصر الصفحة', 'On-page'], content: ['المحتوى', 'Content'], local: ['بيانات المنشأة في الموقع', 'Business details on the site'], ai: ['أدوات الذكاء الاصطناعي', 'AI tools'], geo: ['المصادر والكاتب والنص المخفي', 'Sources, authors, hidden text'], speed: ['السرعة', 'Speed'] };
  const SEV = { critical: ['أولوية قصوى', 'Critical'], high: ['أولوية عالية', 'High'], medium: ['أولوية متوسطة', 'Medium'], low: ['أولوية منخفضة', 'Low'], info: ['للعلم', 'Info'] };
  const color = (v) => (v == null ? 'var(--muted)' : v >= 75 ? 'var(--good)' : v >= 50 ? 'var(--warn)' : 'var(--bad)'); // green from a B on, as the grades (scoring.js)
  const verdict = (v) => (v >= 90 ? ['مشاكل قليلة في الصفحات التي فحصناها', 'Few problems on the pages we checked'] : v >= 75 ? ['جيد، وفيه فرص واضحة للتحسين', 'Good, with clear things to improve'] : v >= 60 ? ['متوسط، وفيه فرص كبيرة للتحسين', 'Average, with a lot to improve'] : v >= 40 ? ['ضعيف، ويحتاج إلى إصلاح قريباً', 'Weak: it needs repairs soon'] : ['ضعيف جداً، ويحتاج إلى إصلاح عاجل', 'Poor: it needs repairs now']);
  const path = (u) => { try { const x = new URL(u); let p = x.pathname + x.search; try { p = decodeURIComponent(p); } catch (e) {} return p || '/'; } catch (e) { return u; } };
  // A day as people in Jordan write it (25/12/2026); in English with the name of the month, because 05/12 has two readings.
  // A moment is shown as the day on this computer's calendar: a check at 01:20 at night in Amman or Kaunas belongs to the new day, not to the day London still has.
  const two = (n) => String(n).padStart(2, '0'); const localDay = (d) => { const t = new Date(d); if (Number.isNaN(t.getTime())) throw new Error('no date'); return `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`; };
  const day = (d) => { let iso; try { iso = /^\d{4}-\d\d-\d\d$/.test(d) ? d : localDay(d); } catch (e) { return ''; } const [y, m, x] = iso.split('-'); return L(`<bdi dir="ltr">${x}/${m}/${y}</bdi>`, `${+x} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`); };
  /** Counted things in Arabic: رابط واحد، رابطان، 3 روابط، 11 رابطاً، 100 رابط */
  const counted = (n, [one, two, few, many, hundred]) => { const r = n % 100; return n === 1 ? one : n === 2 ? two : `${n} ${r >= 3 && r <= 10 ? few : r >= 11 ? many : hundred}`; };
  const sc = R.scores || {};
  const byId = Object.fromEntries((R.issues || []).map((i) => [i.id, i]));
  const wins = (R.quickWins || []).map((id) => byId[id]).filter(Boolean);
  const pill = (sev) => `<span class="pill s-${sev}">${L(...SEV[sev])}</span>`;
  const ofAll = (i) => (i.of >= i.count && i.of > 1 ? L(` من أصل ${i.of}`, ` of ${i.of} checked`) : ''); // "17" alone says little: 17 of how many?
  const atLeast = (i) => (i.least ? L(`${i.count} على الأقل`, `at least ${i.count}`) : i.count);
  const cnt = (i) => (i.scope === 'page' ? `<span class="cnt">${T('affected')}: <b>${atLeast(i)}</b>${ofAll(i)}</span>` : '');
  const exList = (i) => (i.examples && i.examples.length ? `<details><summary>${T('ex')}</summary><ul class="ex">${i.examples.map((e) => `<li dir="ltr">${esc(e.split(/(  ←  |  =  )/).map((x, k) => (k % 2 ? x : path(x))).join(''))}</li>`).join('')}</ul>${i.same ? `<p class="ex"><bdi>«${esc(i.same)}»</bdi></p>` : ''}</details>` : '');

  // The short report names a place for every finding, so that the owner can look at it: all pages when they are few, two pages that share a title together with that title.
  const place = (u) => (path(u) === '/' ? T('homePage') : `<bdi dir="ltr">${esc(path(u))}</bdi>`);
  const exOne = (i) => { const list = i.examples || []; const [a, k, b] = (list[0] || '').split(/(  ←  |  =  )/); if (!a && !i.quote) return ''; const line = (label, x) => `<p class="one">${T(label)}: ${x}</p>`;
    if (i.quote) return line('now', `<bdi>«${esc(i.quote)}»</bdi>`);
    if (i.same && list[1]) { const same = i.same.length > 90 ? i.same.slice(0, 90).replace(/\s+\S*$/, '') + ' …' : i.same; const both = [place(a), place(list[1])]; return line('one', L(`${both.join(' و ')} <span class="nw">←</span> <bdi>«${esc(same)}»</bdi>`, `${both.join(' and ')} → <bdi>“${esc(same)}”</bdi>`)); }
    if ((i.scope === 'page' || i.count > 1) && !k && i.count <= list.length && !list.some((x) => /  [←=]  /.test(x))) return list.length === 1 ? line('theOne', place(a)) : line('these', list.map(place).join(' · ')); const say = !k ? place(a) : k.trim() === '=' ? L(`${place(a)} و ${place(b)}`, `${place(a)} and ${place(b)}`) : L(`في ${place(b)} رابط إلى ${place(a)}`, `on ${place(b)} a link to ${place(a)}`); return line('one', say); };

  const catCards = Object.keys(CAT).map((c) => {
    const v = c === 'geo' && byId.hacked ? null : sc[c]; const why = c === 'content' ? T('notes') : c === 'geo' && byId.hacked ? T('seeTech') : T('notMeasured'); // hidden links were found: "no findings" beside "hidden text" would be wrong
    return `<div class="cat"><div class="cat-top"><span>${L(...CAT[c])}</span>${v == null ? `<small class="muted">${why}</small>` : v === 100 ? `<small style="color:var(--good)">${T('clean')}</small>` : `<b style="color:${color(v)}">${v}</b>`}</div><div class="bar"><i style="width:${v == null ? 0 : v}%;background:${color(v)}"></i></div></div>`;
  }).join('');

  const winList = wins.length ? `<ol class="wins">${wins.map((i) => `<li><div class="win-h">${pill(i.sev)}${cnt(i)}</div><p class="t">${LT(i.ar, i.en)}</p><p class="fix">${LT(i.fixAr, i.fixEn)}</p>${mini ? exOne(i) : exList(i)}</li>`).join('')}</ol>` : `<p class="muted">${T('noIssues')}</p>`;

  const allIssues = Object.keys(CAT).map((c) => {
    const list = (R.issues || []).filter((i) => i.cat === c);
    return `<div class="grp"><h3>${L(...CAT[c])} <span class="muted">· ${c === 'geo' && byId.hacked ? T('seeTech') : sc[c] == null ? (c === 'content' ? T('notes') : T('notMeasured')) : sc[c] + '/100'}</span></h3>${list.length ? `<table class="tbl"><tbody>${list.map((i) => `<tr><td class="w1">${pill(i.sev)}</td><td><p class="t">${LT(i.ar, i.en)}</p>${exList(i)}</td><td class="w2">${i.scope === 'page' ? `<b>${i.count}${i.least ? '+' : ''}</b>${i.of >= i.count && i.of > 1 ? `<br><small class="muted nw" dir="ltr">/ ${i.of}</small>` : ''}` : ''}</td><td class="fixc">${LT(i.fixAr, i.fixEn)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${T('noIssues')}</p>`}</div>`;
  }).join('');

  const P = R.psi;
  const ms = (v) => (v == null ? '—' : (v / 1000).toFixed(1) + ' s');
  const metric = (labAr, labEn, val, good) => `<div class="m"><span>${L(labAr, labEn)}</span><b style="color:${good == null ? 'var(--ink)' : good ? 'var(--good)' : 'var(--bad)'}">${val}</b></div>`;
  const speed = P && !P.error ? `<div class="metrics">
      ${metric('الأداء', 'Performance', P.performance == null ? '—' : P.performance + '/100', P.performance == null ? null : P.performance >= 70)}
      ${metric('تحميل المحتوى الرئيسي LCP', 'Largest paint (LCP)', ms(P.lcp), P.lcp == null ? null : P.lcp <= 2500)}
      ${metric('اهتزاز الصفحة CLS', 'Layout shift (CLS)', P.cls == null ? '—' : P.cls.toFixed(2), P.cls == null ? null : P.cls <= 0.1)}
      ${metric('زمن الحظر TBT', 'Blocking time (TBT)', P.tbt == null ? '—' : Math.round(P.tbt) + ' ms', P.tbt == null ? null : P.tbt <= 200)}
      ${metric('فحوصات SEO الأساسية في Lighthouse', 'Basic SEO checks (Lighthouse)', P.seo == null ? '—' : P.seo + '/100', P.seo == null ? null : P.seo >= 90)}
      ${metric('سهولة الوصول', 'Accessibility', P.accessibility == null ? '—' : P.accessibility + '/100', P.accessibility == null ? null : P.accessibility >= 90)}
    </div>${P.field && (P.field.lcp || P.field.inp) ? `<p class="muted small">${T('field')}: LCP ${ms(P.field.lcp)} · INP ${P.field.inp == null ? '—' : P.field.inp + ' ms'} · CLS ${P.field.cls == null ? '—' : P.field.cls.toFixed(2)}</p>` : ''}`
    : `<p class="muted">${T('noSpeed')}${P && P.error ? ` <span dir="ltr">(${esc(P.error)})</span>` : ''}</p>`;

  const st = R.stats || {}; const E = R.entity || {};
  const read = !R.coverage || R.coverage.known; // with most pages unread, "No" would be a guess
  const yn = (b) => (b ? `<b class="ok">${T('yes')}</b>` : `<b class="bad">${T('no')}</b>`); const seen = (b) => (b || read ? yn(b) : `<b>${T('notMeasured')}</b>`);
  const fact = (ar, en, v) => `<div class="f"><span>${L(ar, en)}</span>${v}</div>`;
  const facts = `<div class="facts">
    ${fact('اتصال آمن HTTPS', 'Secure HTTPS', yn(R.site.https))}
    ${fact('ملف robots.txt', 'robots.txt', yn(R.robots.found))}
    ${fact('ملف sitemap', 'Sitemap', R.sitemap.found ? `<b class="ok">${R.sitemap.urls}</b>` : yn(false))}
    ${fact('زر اتصال مباشر', 'Click-to-call', seen(st.clickToCall))}
    ${fact('زر واتساب', 'WhatsApp button', seen(st.whatsapp))}
    ${fact('خريطة جوجل', 'Google Map', seen(st.map))}
    ${fact('أسئلة شائعة', 'FAQ', seen(st.faq))}
    ${fact('كود Schema للمنشأة', 'Business schema', E.found ? `<b class="ok" dir="ltr">${esc((E.types || []).join(', '))}</b>` : seen(false))}
    ${fact('روابط الحسابات sameAs', 'Profile links (sameAs)', E.found ? `<b>${E.sameAs || 0}</b>` : '—')}
    ${fact('صفحات عربية / إنجليزية', 'Arabic / English pages', `<b>${st.arabicPages || 0} / ${st.englishPages || 0}</b>`)}
    ${fact('صور بدون وصف مكتوب (alt)، على الأقل', 'Images without alt, at least', `<b>${st.imagesNoAlt || 0} / ${st.images || 0}</b>`)}
    ${fact('متوسط الكلمات في الصفحة', 'Average words per page', `<b>${st.avgWords || 0}</b>`)}
    ${fact('زواحف بحث الذكاء الاصطناعي الممنوعة', 'AI search crawlers blocked', R.robots.aiBlocked && R.robots.aiBlocked.length ? `<b class="bad" dir="ltr">${esc(R.robots.aiBlocked.join(', '))}</b>` : `<b class="ok">${T('no')}</b>`)}
    ${fact('ملف llms.txt', 'llms.txt file', yn(R.llms))}
  </div>${st.schemaTypes && st.schemaTypes.length ? `<p class="chips" dir="ltr">${st.schemaTypes.map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}`;

  const pageRows = (R.pages || []).slice(0, 80).map((p) => `<tr><td dir="ltr" class="u">${esc(path(p.url))}</td><td>${p.status || '—'}</td><td>${p.words == null ? '—' : p.words}</td><td>${p.title ? p.title.length : 0}</td><td>${p.h1n == null ? '—' : p.h1n}</td><td dir="ltr" class="u">${esc((p.schema || []).slice(0, 3).join(', '))}</td><td>${p.ms == null ? '—' : p.ms + ' ms'}</td></tr>`).join('');
  const G = R.geo;
  const PL = Object.fromEntries(SeoGeo.PILLARS.map((p) => [p.id, p]));
  const geoSec = G && G.pages ? (() => {
    const pills = Object.entries(G.pillars).filter(([, b]) => b != null).sort((a, b) => a[1] - b[1]).map(([id, b]) => `<div class="pl"><span>${L(esc(PL[id].ar), esc(PL[id].en))}${PL[id].src === 'derived' ? ' <small class="muted">*</small>' : ''}</span><div class="bar"><i style="width:${Math.round((b / 3) * 100)}%;background:${color(Math.round((b / 3) * 100))}"></i></div><b>${b}</b></div>`).join('');
    const rows = (R.pages || []).filter((p) => p.geo && p.geo.applicable).sort((a, b) => a.geo.G - b.geo.G).slice(0, 60).map((p) => `<tr><td dir="ltr" class="u">${esc(path(p.url))}</td><td><b style="color:${color(Math.round(p.geo.G * 100))}">${p.geo.G.toFixed(2)}</b></td><td>${p.geo.hits}/16</td><td>${p.geo.pass ? `<b class="ok">✓</b>` : `<b class="bad">✗</b>`}</td><td class="small">${(p.geo.fixes || []).slice(0, 3).map((id) => L(esc(PL[id].ar), esc(PL[id].en))).join(' · ')}</td></tr>`).join('');
    const weak = (G.weakest || []).filter((id) => SeoGeo.FIX[id]).slice(0, 3).map((id) => `<li><b>${L(esc(PL[id].ar), esc(PL[id].en))}</b> — ${LT(SeoGeo.FIX[id][1], SeoGeo.FIX[id][0])}</li>`).join('');
    return `<section><h2>${L('قائمة فحص المحتوى (16 نقطة)', 'Content checklist (16 points)')}</h2>
      <div class="metrics">${metric('المتوسط في القائمة', 'Average on the checklist', G.avg.toFixed(2) + ' / 1')}${metric('صفحات بدرجة 0.70 و12 نقطة أو أكثر', 'Pages with 0.70 and 12 points or more', G.pass + ' / ' + G.pages)}${metric('متوسط النقاط المحققة', 'Average points met', G.hits + ' / 16')}</div>
      <p class="muted small">${L('هذه قائمتنا الخاصة، مستوحاة من دراسة GEO-16 (2025) على صفحات برمجيات بالإنجليزية. لم يثبت أنها تتوقع ذكر مواقع مثل موقعكم في إجابات الذكاء الاصطناعي، ولا تدخل في النتيجة.', 'This is our own checklist, inspired by the GEO-16 study (2025) of English software pages. It has not been shown to predict AI citations for sites like yours, and it is not part of the score.')}</p>
      ${weak ? `<h3>${L('أفكار للتحسين', 'Ideas to improve')}</h3><ol class="geofix">${weak}</ol>` : ''}
      <h3>${L('النقاط الـ16 (من 0 إلى 3)', 'The 16 points (0–3)')}</h3><div class="pls">${pills}</div><p class="muted small">* ${L('ركيزتان مشتقتان من مبادئ الدراسة لأن الورقة لا تسمّي كل الركائز؛ الأوزان والحدود من تصميمنا.', 'Two pillars are derived from the paper’s principles because it does not name all 16; sub-signal weights and band cut-offs are ours.')}</p>
      <div class="scroll"><table class="pages"><thead><tr><th>URL</th><th>GEO</th><th>${L('ركائز', 'Pillars')}</th><th>${L('ناجحة', 'Pass')}</th><th>${L('الأضعف', 'Weakest')}</th></tr></thead><tbody>${rows}</tbody></table></div></section>`;
  })() : '';
  // Off the website: what was looked at, where the fact comes from and on which day. A thing nobody looked at says so.
  const OFF = R.offsite; const STATE = { fix: ['يحتاج إصلاحاً', 'To fix', 's-medium'], ok: ['سليم', 'OK', 's-ok'], info: ['للعلم', 'Noted', 's-low'], unknown: ['لم يُقَس', 'Not measured', 's-info'] };
  const offSec = (() => {
    if (!OFF || !OFF.measured) return mini ? '' : `<section><h2>${T('off')}</h2><p>${T('offNone')}</p><p class="muted small">${T('offNote')} <a href="https://support.google.com/business/answer/7091" dir="ltr">support.google.com</a></p></section>`;
    const order = ['fix', 'info', 'ok', 'unknown']; const list = [...OFF.items].sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.weight - a.weight).filter((i) => !mini || i.state === 'fix').slice(0, mini ? 4 : 99);
    const chips = order.filter((k) => OFF[k]).map((k) => `<span>${L(...STATE[k])}: <b>${OFF[k]}</b></span>`).join('');
    const from = (i) => (i.date ? `<span class="nw">${T('checkedOn')} ${day(i.date)}</span>` : '') + (i.byEn && !mini ? `<br>${LT(i.byAr, i.byEn)}` : '') + (i.source && i.state === 'fix' && !mini ? `<br><a href="${esc(i.source)}">${T('googleSays')}</a>` : '');
    return `<section><h2>${T('off')}</h2><p class="chips">${chips}</p>${list.length ? `<table class="tbl off"><tbody>${list.map((i) => `<tr><td class="w1"><span class="pill ${STATE[i.state][2]}">${L(...STATE[i.state])}</span></td><td><p class="t">${LT(i.ar, i.en)}</p>${i.fixEn ? `<p class="fix">${LT(i.fixAr, i.fixEn)}</p>` : ''}</td><td class="small muted by">${from(i)}</td></tr>`).join('')}</tbody></table>` : ''}<p class="muted small">${T('offNote')} <a href="https://support.google.com/business/answer/7091" dir="ltr">support.google.com</a></p></section>`;
  })();
  const answered = (R.pages || []).filter((p) => p.status >= 200 && p.status < 400 && !p.dupOf).length || (R.pages && R.pages.length ? 0 : R.crawl ? R.crawl.fetched : 0); const checkedPages = R.crawl && R.crawl.opened != null ? R.crawl.opened : Math.max(0, answered - ((R.crawl && R.crawl.twice) || 0)); // an address that shows an error is no page, and two addresses of a page are one
  const none = sc.overall == null; const v = none ? 0 : sc.overall; const vd = none ? S.unread : R.critical ? ['مشكلة حرجة: أصلحوها أولاً', 'A critical problem: fix it first'] : verdict(v);
  const callable = (n) => { const d = String(n).replace(/\D/g, ''); return '+' + (/^962\d{9}$/.test(d) ? d.replace(/^(\d{3})(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3 $4') : d); }; // printed too: a button does nothing on paper
  const cta = mini ? `<section class="cta"><h2>${T('ctaT')}</h2><p>${T('ctaP')}</p>${brand.whatsapp ? `<a class="btn" href="https://wa.me/${esc(String(brand.whatsapp).replace(/\D/g, ''))}">${T('cta')}</a><p class="small"><bdi dir="ltr">${esc(callable(brand.whatsapp))}</bdi></p>` : ''}${brand.site ? `<p class="muted small" dir="ltr">${esc(brand.site)}</p>` : ''}</section>` : '';

  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(readableHost(R.site.host))} — ${mini ? 'Quick check' : 'Audit'} · ${esc(brand.name)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=IBM+Plex+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--paper:#f6f3ec;--card:#fff;--ink:#17211f;--muted:#5d6a67;--line:#e4dfd3;--brand:#1f3a3d;--accent:#d9773b;--good:#1e8a5a;--warn:#b7800d;--bad:#bf3f2a}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.75 "IBM Plex Sans Arabic","IBM Plex Sans","Segoe UI",Tahoma,sans-serif}
input[name=lang]{position:absolute;opacity:0;pointer-events:none}
#lang-ar:checked~.page .en,#lang-en:checked~.page .ar{display:none}
#lang-en:checked~.page{direction:ltr;font-family:"IBM Plex Sans","IBM Plex Sans Arabic","Segoe UI",sans-serif;line-height:1.6}
.page{max-width:1040px;margin:0 auto;padding:20px 16px 48px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px}
.brand{font-weight:700;color:var(--brand);letter-spacing:.2px}.brand small{color:var(--muted);font-weight:500}
.toggle{display:inline-flex;border:1px solid var(--line);border-radius:999px;background:var(--card);padding:3px}
.toggle label{padding:4px 12px;border-radius:999px;cursor:pointer;font-size:13px;color:var(--muted)}
#lang-ar:checked~.page label[for=lang-ar],#lang-en:checked~.page label[for=lang-en]{background:var(--brand);color:#fff}
.hero{background:var(--brand);color:#fff;border-radius:18px;padding:24px;display:grid;grid-template-columns:auto 1fr;gap:22px;align-items:center}
.ring{--v:0;width:128px;height:128px;border-radius:50%;background:conic-gradient(var(--c) calc(var(--v)*1%),rgba(255,255,255,.18) 0);display:grid;place-items:center;position:relative}
.ring::before{content:"";position:absolute;inset:11px;border-radius:50%;background:var(--brand)}
.ring div{position:relative;text-align:center;line-height:1}.ring b{font-size:40px;font-weight:700}.ring small{display:block;font-size:12px;opacity:.75;margin-top:4px}
.hero h1{margin:0 0 4px;font-size:24px;line-height:1.35}.hero .site{font-size:15px;opacity:.85;word-break:break-all}
.hero .verdict{display:inline-block;margin-top:10px;background:rgba(255,255,255,.12);padding:4px 12px;border-radius:999px;font-size:14px}
.hero .meta{margin-top:8px;font-size:13px;opacity:.8}.hero .scope{margin:10px 0 0;font-size:13px;opacity:.85;max-width:640px}.grade{display:inline-grid;place-items:center;width:30px;height:30px;border-radius:8px;background:var(--accent);color:#fff;font-weight:700;margin-inline-end:8px}
section{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:20px;margin-top:16px}
h2{font-size:18px;margin:0 0 14px;color:var(--brand)}h3{font-size:16px;margin:0 0 10px}
.cats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.pls{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px}.pl{display:grid;grid-template-columns:1fr 90px 24px;gap:10px;align-items:center;font-size:13px}.pl .bar{margin:0}.pl b{text-align:end}.geofix{margin:0 0 12px;padding-inline-start:20px;font-size:14px}.geofix li{margin-bottom:6px}
.cat{border:1px solid var(--line);border-radius:12px;padding:12px}.cat-top{display:flex;justify-content:space-between;align-items:baseline;gap:8px;font-size:14px}.cat-top b{font-size:22px}
.bar{height:8px;background:#efebe2;border-radius:99px;overflow:hidden;margin-top:8px}.bar i{display:block;height:100%;border-radius:99px}
.wins{list-style:none;margin:0;padding:0;counter-reset:w;display:grid;gap:10px}
.wins li{border:1px solid var(--line);border-radius:12px;padding:12px 14px;counter-increment:w;position:relative;padding-inline-start:52px}
.wins li::before{content:counter(w);position:absolute;inset-inline-start:14px;top:12px;width:26px;height:26px;border-radius:50%;background:var(--brand);color:#fff;display:grid;place-items:center;font-weight:700;font-size:13px}
.win-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.t{margin:6px 0 2px;font-weight:600}.fix{margin:0;color:var(--muted);font-size:14px}.one{margin:4px 0 0;font-size:13px;color:var(--muted);word-break:break-word}
.pill{font-size:12px;font-weight:600;padding:2px 10px;border-radius:999px;white-space:nowrap}
.s-ok{background:#dcefe4;color:#14643f}.s-critical{background:#f9d9d2;color:#7d1e10}.s-high{background:#fbe3da;color:#a33a24}.s-medium{background:#fbefd3;color:#8a6106}.s-low{background:#e3ebf5;color:#34507a}.s-info{background:#ece9e2;color:#5d6a67}
.cnt{font-size:13px;color:var(--muted)}
.grp{margin-bottom:18px}.tbl{width:100%;border-collapse:collapse;font-size:14px}.tbl td{border-top:1px solid var(--line);padding:10px 6px;vertical-align:top}
.tbl .w1{width:128px}.off .w1{width:104px}.off .by{width:30%}.tbl .w2{width:44px;text-align:center}.tbl .fixc{color:var(--muted);width:38%}.tbl .t{margin:0}
details{margin-top:4px}summary{cursor:pointer;color:var(--muted);font-size:13px}.ex{margin:6px 0 0;padding-inline-start:18px;font-size:12px;color:var(--muted);word-break:break-all}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.m{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:2px}.m span{font-size:13px;color:var(--muted)}.m b{font-size:20px}
.facts{display:grid;grid-template-columns:repeat(2,1fr);gap:0 24px}.f{display:flex;justify-content:space-between;gap:10px;border-bottom:1px dashed var(--line);padding:8px 0;font-size:14px}.f span{color:var(--muted)}
.nw{white-space:nowrap}code{font:12px/1.4 ui-monospace,Consolas,monospace;background:#efebe2;border-radius:4px;padding:1px 4px;unicode-bidi:isolate}.ok{color:var(--good)}.bad{color:var(--bad)}.muted{color:var(--muted)}.small{font-size:13px}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin:12px 0 0}.chips>span{font-size:12px;background:#efebe2;border-radius:6px;padding:2px 8px}
.scroll{overflow-x:auto}.pages{width:100%;border-collapse:collapse;font-size:13px;min-width:640px}.pages th{text-align:start;color:var(--muted);font-weight:600;padding:6px;border-bottom:1px solid var(--line)}.pages td{padding:6px;border-bottom:1px solid var(--line)}.u{word-break:break-all;max-width:320px}
.cta{background:#fff7f0;border-color:#f1d5c0;text-align:center}.cta p{margin:6px auto;max-width:640px}.btn{display:inline-block;margin-top:10px;background:#1f8f55;color:#fff;text-decoration:none;padding:10px 20px;border-radius:999px;font-weight:600}
footer{margin-top:22px;font-size:12px;color:var(--muted);text-align:center}
@media (max-width:720px){.hero{grid-template-columns:1fr;justify-items:center;text-align:center}.cats,.metrics{grid-template-columns:repeat(2,1fr)}.pls{grid-template-columns:1fr}.facts{grid-template-columns:1fr}.tbl .fixc{display:none}}
@page{size:A4;margin:11mm}
@media print{.toggle{display:none}body{background:#fff;print-color-adjust:exact;-webkit-print-color-adjust:exact}.page{max-width:none;padding:0}.hero{grid-template-columns:auto 1fr;justify-items:start;text-align:start}.cats{grid-template-columns:repeat(4,1fr)}section{padding:14px;margin-top:12px}.wins li,.cat,.cta,.m,.hero,tr{break-inside:avoid}h2,h3{break-after:avoid}}
</style></head><body>
<input type="radio" name="lang" id="lang-ar" checked><input type="radio" name="lang" id="lang-en">
<div class="page">
<div class="top"><div class="brand">${esc(brand.nameAr)} · ${esc(brand.name)} <small>— ${mini ? T('mini') : T('report')}</small></div><div class="toggle"><label for="lang-ar">العربية</label><label for="lang-en">English</label></div></div>
<header class="hero">
  <div class="ring" style="--v:${v};--c:${v >= 75 ? '#5fd39b' : v >= 50 ? '#f3c35b' : '#ff8a70'}"><div><b>${none ? '—' : v}</b><small dir="ltr">/ 100</small></div></div>
  <div><h1>${T('overall')}</h1><div class="site" dir="ltr">${esc(readableAddress(R.site.final))}</div>
  <div class="verdict">${none ? '' : `<span class="grade">${esc(R.grade || '')}</span>`}${L(...vd)}</div>
  <p class="scope">${T('scope')}${sc.speed == null && !none ? ` ${T(mini ? 'partialMini' : 'partial')}` : ''}</p><div class="meta"><span class="nw">${T('pages')}: <b>${checkedPages}</b></span> · <span class="nw">${T('sitemap')}: <b>${R.sitemap && R.sitemap.found ? L(counted(R.sitemap.urls, ['رابط واحد', 'رابطان', 'روابط', 'رابطاً', 'رابط']), R.sitemap.urls === 1 ? '1 address' : `${R.sitemap.urls} addresses`) : T('notFound')}</b></span> · <span class="nw">${T('date')}: ${day(R.startedAt)}</span></div></div>
</header>
${mini ? '' : `<section><div class="cats">${catCards}</div><p class="muted small">${T('parts')}</p></section>
`}<section><h2>${T('fixFirst')}</h2>${winList}</section>
${offSec}
${mini ? cta : `<section><h2>${T('all')}</h2>${allIssues}</section>
${geoSec}
<section><h2>${T('speed')}</h2>${speed}</section>
<section><h2>${T('facts')}</h2>${facts}</section>
<section><h2>${T('pagesT')}</h2><div class="scroll"><table class="pages"><thead><tr><th>URL</th><th>${T('status')}</th><th>${T('words')}</th><th>${T('title')}</th><th>H1</th><th>${T('schema')}</th><th>${T('ms')}</th></tr></thead><tbody>${pageRows}</tbody></table></div></section>`}
<footer>${T('by')} v${esc(R.version)}${brand.site ? ` · <span dir="ltr">${esc(brand.site)}</span>` : ''}<br>${opts.checked ? `${T('checked')} ${day(opts.checked)}.` : T('note')}</footer>
</div></body></html>`;
}

// AI visibility (share of AI voice) report — from trackVisibility() in src/visibility.js
export function renderVisibility(V, opts = {}) {
  const brand = Object.assign({ name: 'SEO MENA', nameAr: 'سيو مينا', site: '' }, opts.brand || {});
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = (ar, en) => `<span class="ar">${ar}</span><span class="en">${en}</span>`;
  const pct = (x) => Math.round((x || 0) * 100) + '%';
  const ENG = { openai: 'ChatGPT', gemini: 'Gemini', perplexity: 'Perplexity', claude: 'Claude' };
  const O = V.overall || {}; const b = V.config.brand;
  const card = (ar, en, val, sub) => `<div class="m"><span>${L(ar, en)}</span><b>${val}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const engRows = Object.entries(V.byEngine || {}).map(([e, s]) => `<tr><td>${esc(ENG[e] || e)}${(s.models || []).length ? `<br><small class="muted" dir="ltr">${s.models.map(esc).join(', ')}</small>` : ''}</td><td>${s.answers}</td><td><b>${pct(s.mentionRate)}</b> <small class="muted" dir="ltr">(${pct(s.ci95[0])}–${pct(s.ci95[1])})</small></td><td>${s.avgRank == null ? '—' : s.avgRank}</td><td>${pct(s.citedRate)}</td><td>${pct(s.shareOfVoice)}</td></tr>`).join('');
  const prRows = (V.byPrompt || []).map((p) => `<tr><td>${esc(p.prompt)}</td><td>${pct(p.mentionRate)}</td><td>${p.avgRank == null ? '—' : p.avgRank}</td><td>${pct(p.shareOfVoice)}</td></tr>`).join('');
  const ent = Object.entries(O.entities || {}).sort((a, b2) => b2[1] - a[1]).map(([n, k]) => `<tr${n === b.name ? ' class="me"' : ''}><td>${esc(n)}</td><td>${k}</td><td>${O.answers ? pct(k / O.answers) : '—'}</td></tr>`).join('');
  const dom = (list) => (list || []).map((d) => `<li dir="ltr">${esc(d.host)} <span class="muted">· ${d.answers}</span></li>`).join('');
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.name)} — AI visibility · ${esc(brand.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&family=IBM+Plex+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>:root{--paper:#f6f3ec;--card:#fff;--ink:#17211f;--muted:#5d6a67;--line:#e4dfd3;--brand:#1f3a3d}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.7 "IBM Plex Sans Arabic","IBM Plex Sans",sans-serif}
input[name=lang]{position:absolute;opacity:0}#la:checked~.page .en,#le:checked~.page .ar{display:none}#le:checked~.page{direction:ltr;font-family:"IBM Plex Sans","IBM Plex Sans Arabic",sans-serif}
.page{max-width:1000px;margin:0 auto;padding:20px 16px 48px}.top{display:flex;justify-content:space-between;align-items:center;gap:12px}.toggle label{padding:4px 12px;border:1px solid var(--line);border-radius:999px;cursor:pointer;font-size:13px;background:#fff}
h1{font-size:24px;margin:14px 0 4px;color:var(--brand)}section{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:18px;margin-top:14px}h2{font-size:17px;margin:0 0 12px;color:var(--brand)}
.metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.m{border:1px solid var(--line);border-radius:12px;padding:10px 12px;display:flex;flex-direction:column}.m span{font-size:13px;color:var(--muted)}.m b{font-size:24px}.m small{font-size:12px;color:var(--muted)}
table{width:100%;border-collapse:collapse;font-size:14px}th{text-align:start;color:var(--muted);font-weight:600;padding:6px;border-bottom:1px solid var(--line)}td{padding:7px 6px;border-bottom:1px solid var(--line);vertical-align:top}.me td{font-weight:700;background:#f0f6f3}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:14px}ul{margin:0;padding-inline-start:18px}.muted{color:var(--muted)}.small{font-size:13px}footer{margin-top:20px;font-size:12px;color:var(--muted);text-align:center}
@media(max-width:720px){.metrics{grid-template-columns:repeat(2,1fr)}.cols{grid-template-columns:1fr}.scroll{overflow-x:auto}}</style></head><body>
<input type="radio" name="lang" id="la" checked><input type="radio" name="lang" id="le"><div class="page">
<div class="top"><b>${esc(brand.nameAr)} · ${esc(brand.name)}</b><div class="toggle"><label for="la">العربية</label> <label for="le">English</label></div></div>
<h1>${L('الظهور في إجابات الذكاء الاصطناعي', 'Visibility in AI answers')} — ${esc(b.name)}</h1>
<p class="muted small">${L(`${V.config.prompts.length} سؤالاً × ${V.config.engines.length - V.skipped.length} محركات × ${V.config.runs} مرات لكل سؤال · ${esc(V.at.slice(0, 10))}`, `${V.config.prompts.length} questions × ${V.config.engines.length - V.skipped.length} engines × ${V.config.runs} runs each · ${esc(V.at.slice(0, 10))}`)}</p>
<section><div class="metrics">${card('نسبة الذكر', 'Mention rate', pct(O.mentionRate), `<span dir="ltr">95%: ${pct((O.ci95 || [0, 0])[0])}–${pct((O.ci95 || [0, 0])[1])}</span>`)}${card('حصة الصوت', 'Share of AI voice', pct(O.shareOfVoice), L('مقارنة بالمنافسين', 'vs competitors'))}${card('متوسط الترتيب عند الذكر', 'Average rank when named', O.avgRank == null ? '—' : O.avgRank)}${card('موقعك ضمن المصادر', 'Your site cited', pct(O.citedRate))}</div>
<p class="muted small">${L('الإجابات تتغير من مرة لأخرى، لذلك نسأل كل سؤال عدة مرات ونعرض هامش الخطأ (95%). اسم النموذج تحت كل محرك: لا تقارن نتيجتين من نموذجين مختلفين.', 'Answers change from run to run, so each question is asked several times and shown with a 95% margin. The model is named under each engine: do not compare two results from different models.')}</p></section>
<section><h2>${L('حسب المحرك', 'By engine')}</h2><div class="scroll"><table><thead><tr><th>${L('المحرك', 'Engine')}</th><th>${L('إجابات', 'Answers')}</th><th>${L('نسبة الذكر', 'Mentioned')}</th><th>${L('الترتيب', 'Rank')}</th><th>${L('مصدر', 'Cited')}</th><th>${L('حصة الصوت', 'Share')}</th></tr></thead><tbody>${engRows}</tbody></table></div>${V.skipped.length ? `<p class="muted small">${L('لم تُفحص (لا يوجد مفتاح):', 'Not checked (no key):')} <span dir="ltr">${esc(V.skipped.join(', '))}</span></p>` : ''}</section>
<section><h2>${L('أنت والمنافسون', 'You vs competitors')}</h2><table><thead><tr><th>${L('الاسم', 'Name')}</th><th>${L('إجابات ذكرته', 'Answers naming it')}</th><th>%</th></tr></thead><tbody>${ent}</tbody></table></section>
<section><h2>${L('حسب السؤال', 'By question')}</h2><div class="scroll"><table><thead><tr><th>${L('السؤال', 'Question')}</th><th>${L('الذكر', 'Mentioned')}</th><th>${L('الترتيب', 'Rank')}</th><th>${L('الحصة', 'Share')}</th></tr></thead><tbody>${prRows}</tbody></table></div></section>
<section class="cols"><div><h2>${L('المواقع التي تقتبسها المحركات', 'Sites the engines cite')}</h2><ul>${dom(V.topCited)}</ul></div><div><h2>${L('فرص: مصادر تُقتبس عندما لا تُذكر', 'Gaps: sources cited when you are not named')}</h2><ul>${dom(V.gapSources)}</ul><p class="muted small">${L('احصل على ذكر أو تقييم أو صفحة في هذه المواقع.', 'Get listed, reviewed or quoted on these sites.')}</p></div></section>
<footer>${L('أُعدّ بواسطة محرك SEO MENA', 'Prepared with the SEO MENA Engine')}${brand.site ? ` · <span dir="ltr">${esc(brand.site)}</span>` : ''}</footer></div></body></html>`;
}
