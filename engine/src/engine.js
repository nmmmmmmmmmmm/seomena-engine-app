// SEO MENA Engine — website audit core (v2, formerly Bayyen Engine)
// Runs in Node 18+ (cli.mjs, with linkedom) or inside a browser page (dist/seomena-browser.js).
// Same-site crawl → technical, on-page, content, local & trust, AI-readiness and GEO (research-based AI-citation) checks → PageSpeed → scores 0–100.
import { SeoGeo } from './geo.js';
import { bodyText, wholePage } from './decode.js';
import { phoneOf, phonesInText } from './phone.js';
import { cityOf, citiesIn, saysWhere, namesJordan, kmBetween, markupPoints, mapsOn, pointIsOff, oddPoint, counterFigures, isFileName, templateHole } from './facts.js';
import { finalize } from './scoring.js';
import { createTurns } from './turns.js';
export { finalize, SEV_POINTS, SCORING, comparable, overallOf } from './scoring.js';
export const VERSION = '2.2.0';

const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
// Slow answers: the page in the middle takes longer than this. web.dev calls a first byte after 1.8 s poor (web.dev/articles/ttfb, read 23 Dec 2026).
const SLOW_MS = 1800; const SLOW_PAGES = 5;
/** The time of the page in the middle, or null when fewer than five pages were timed. */
const middleTime = (list) => { const t = list.filter((x) => x != null).sort((x, y) => x - y); return t.length >= SLOW_PAGES ? t[Math.floor(t.length / 2)] : null; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SKIP_EXT = /\.(jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|pdf|zip|rar|7z|gz|mp4|mov|avi|webm|mp3|wav|ogg|css|js|mjs|json|xml|txt|rss|atom|woff2?|ttf|otf|eot|docx?|xlsx?|pptx?|csv|apk|exe|dmg)$/i;
// ... and switches for language or country: without the page the visitor came from they answer with an error, for this checker only.
const SKIP_PATH = /\/(wp-admin|wp-login\.php|wp-json|xmlrpc\.php|feed|cart|checkout|my-account|cdn-cgi|wp-content|wp-includes|(?:set|change|switch|select)[-_]?(?:lang|language|culture|country|currency|locale))(\/|$)/i;
// Pages nobody needs to find on Google: contact, legal, shop and login pages. The last part of the address says it, or a title that says nothing
// else: "contact-lenses" and «شروط زراعة الأسنان» are topics.
const UTIL_PATH = /^(contacts?|contact-?us(-.*)?|get-in-touch|reach-us|privacy|privacy-?(policy|notice|statement)(-.*)?|polic(y|ies)|terms|terms-?(and|of|&)?-?(conditions|service|use)(-.*)?|conditions|cookies?(-?policy)?|cart|checkout|basket|(my-?)?account|log-?in|sign-?in|register|sign-?up|thank-?s?(-?you)?(-.*)?|sitemap|disclaimer|legal|refund(-.*)?|اتصل-?بنا(-.*)?|تواصل(-?معنا)?(-.*)?|سياسة-.*|الشروط(-.*)?|شروط-?(الاستخدام|الخدمة|و-?ا?ل?[أا]حكام).*|شكرا.*|.+-(privacy-(policy|notice|statement)|terms-(and-conditions|of-(use|service))|cookies?-policy|refund-policy))$/i;
const UTIL_TITLE = /^(contact( us)?|get in touch|privacy( policy| notice| statement)?|terms( (and|&) conditions| of (use|service))?|cookies?( policy)?|cart|checkout|(my )?account|log ?in|sign (in|up)|register|thank you.*|sitemap|disclaimer|اتصل بنا|تواصل( معنا)?|سياسة .{3,25}|الشروط( و ?ال[أا]حكام)?|شروط (و ?[أا]حكام|و ?ال[أا]حكام|الاستخدام|الخدمة)|شكرا.*|سلة (المشتريات|التسوق)|خريطة الموقع)$/i;
export function isUtilityPage(url, title = '') {
  let x; try { x = new URL(url); } catch (e) { return false; }
  const plain = (v) => safeDecode(String(v || '')).replace(/\.(html?|php\d?|aspx?)$/i, '').trim().replace(/[\s_+]+/g, '-').replace(/-\d+$/, ''); if (UTIL_PATH.test(plain(x.pathname.split('/').filter(Boolean).pop()))) return true;
  if (['page', 'p', 'view', 'route', 't', 'action'].some((k) => x.searchParams.has(k) && UTIL_PATH.test(plain(x.searchParams.get(k).split('/').pop())))) return true;
  return UTIL_TITLE.test(String(title || '').split(/\s[|–—:·-]\s/)[0].trim());
}
// Lists that WordPress, Blogger and others make by themselves. Keeping them out of Google is a normal choice.
const ARCHIVE = /\/(tag|tags|category|categories|author|archives?|attachment|date|product-tag|product-category|وسم|تصنيف)\/|\/search(\/|\?|$)|\/page\/\d+|\/\d{4}\/\d{2}\/?$|[?&](s|tag|cat|author|replytocom|attachment_id)=|[?&]paged?=\d+/i;
// The part of a website that belongs to patients, staff or the system. Closing it is right.
const PRIVATE = /\/(patients?|patient-portal|portal|dashboard|admin\w*|panel|account|profile|members?|users?|auth|results?|lab-results|internal|private|staff|crm|api)\//i;
// Parameters that only show the same page in another way: sorting, filters, search, calendars, sharing, sessions. Every other address with a "?" is a page of its own
// (page.php?id=3, ?lang=ar, ?view=services). A few names say it only by their value: ?view=grid is the same page, ?view=services is another.
const REPEATS = /^(s|q|search|sort\w*|order\w*|filter\w*|limit|per_?page|share|replytocom|add[-_]to[-_]\w+|remove_item|print|format|lightbox|month|year|day|date|cal\w*|tribe\w*|ical|session\w*|sid|phpsessid|jsessionid|token|\w*nonce|preview\w*|redirect\w*|return\w*|referrer|amp|noamp|doing_wp_cron|variant|colou?r|size|min_price|max_price|rating|unapproved|moderation-hash)$/i;
const BY_VALUE = /^(view|layout|action|do|ref|type|mode|v|ver|tab|display|d)$/i; const SAME_AGAIN = /^(grid|list|compact|print|pdf|login|logout|register|add|remove|delete|edit|update|search|asc|desc|\d[\d.]*|[0-9a-f]{8,}|)$/i;
const ownPage = (x) => { const all = [...x.searchParams]; return all.length <= 5 && x.search.length < 250 && !all.some(([k, v]) => REPEATS.test(k) || (BY_VALUE.test(k) && SAME_AGAIN.test(v))); };
const TRACKING = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'msclkid'];
// AI search / answer crawlers: blocking these keeps a site out of AI answers.
const AI_SEARCH_BOTS = ['oai-searchbot', 'chatgpt-user', 'perplexitybot', 'perplexity-user', 'claude-searchbot', 'claude-user', 'bingbot'];
// Training-only crawlers: blocking them is a business choice, reported as information.
const AI_TRAINING_BOTS = ['gptbot', 'claudebot', 'google-extended', 'ccbot', 'applebot-extended'];
const LOCAL_TYPES = new Set(['LocalBusiness', 'MedicalBusiness', 'MedicalClinic', 'Dentist', 'Physician', 'IndividualPhysician', 'PhysiciansOffice', 'Hospital', 'EmergencyService', 'Pharmacy', 'Physiotherapy', 'Optician', 'DiagnosticLab', 'MedicalOrganization', 'CommunityHealth', 'Dermatology', 'DietNutrition', 'Emergency', 'Geriatric', 'Gynecologic', 'Midwifery', 'Nursing', 'Obstetric', 'Oncologic', 'Optometric', 'Otolaryngologic', 'Pediatric', 'PlasticSurgery', 'Podiatric', 'PrimaryCare', 'Psychiatric', 'PublicHealth', 'HealthAndBeautyBusiness', 'BeautySalon', 'HairSalon', 'NailSalon', 'DaySpa', 'HealthClub', 'ExerciseGym', 'SportsActivityLocation', 'Restaurant', 'CafeOrCoffeeShop', 'FoodEstablishment', 'Bakery', 'BarOrPub', 'FastFoodRestaurant', 'IceCreamShop', 'Store', 'ClothingStore', 'ElectronicsStore', 'FurnitureStore', 'HomeGoodsStore', 'JewelryStore', 'GroceryStore', 'AutoRepair', 'AutomotiveBusiness', 'AutoDealer', 'RealEstateAgent', 'LegalService', 'Attorney', 'Notary', 'AccountingService', 'FinancialService', 'InsuranceAgency', 'ProfessionalService', 'HomeAndConstructionBusiness', 'GeneralContractor', 'Electrician', 'Plumber', 'HVACBusiness', 'RoofingContractor', 'HousePainter', 'Locksmith', 'MovingCompany', 'LodgingBusiness', 'Hotel', 'Hostel', 'Resort', 'BedAndBreakfast', 'TravelAgency', 'School', 'Preschool', 'ChildCare', 'EmploymentAgency', 'EntertainmentBusiness', 'VeterinaryCare', 'DryCleaningOrLaundry', 'ShoppingCenter']);
const ORG_TYPES = new Set(['Organization', 'Corporation', 'NGO', 'EducationalOrganization', 'CollegeOrUniversity', 'GovernmentOrganization', 'OnlineBusiness']);
const isLocalType = (t) => LOCAL_TYPES.has(t) || /(Business|Clinic|Store|Shop|Restaurant|Hotel|Agency)$/.test(t);
const Q_EN = /^(what|how|why|when|where|which|who|can|do|does|is|are|should|will)\b/i;
const Q_AR = /^(ما|ماذا|كيف|لماذا|لما|هل|متى|أين|اين|كم|بكم|أي|أيهما|ايش|شو|مين|من هو|من هي|ليش|وين|قديش)\s/;
const FAQ_WORD = /(الأسئلة|أسئلة|اسئلة|الاسئلة|أسئلتكم|اسئلتكم)\s+(الشائعة|شائعة|المتكررة|متكررة|المتداولة|متداولة|الأكثر|أكثر|[تي]طرح\p{L}*|[تي]سأل\p{L}*|[تي]هم\p{L}*|المرضى|مرضانا|وأجوبة|واجوبة|و أجوبة|وإجابات|والإجابات)|سؤال وجواب|س و ?ج|\bfaqs?\b|frequently asked|(common|popular) questions|questions? (&|and) answers?|\bq ?& ?a\b/iu;
const FAQ_PATH = /\/(faqs?|الأسئلة|اسئلة|أسئلة|الاسئلة)([/._-]|$)/i;
const CONTACT_PATH = /\/(contact|اتصل|تواصل)/i;
const WAITS = /BAILOUT_TO_CLIENT_SIDE_RENDERING|<!--\$\?-->/; // a part that Next.js or React fills in later
const SOMETHING = 'video,iframe,form,input,textarea,select,canvas,object,embed,audio,table,[aria-busy=true],[style*=background-image],[data-bg],[data-background],[data-src],' + ['skeleton', 'loading', 'loader', 'spinner', 'placeholder', 'pulse', 'shimmer', 'elfsight', 'slider', 'swiper', 'carousel', 'gallery', 'instagram', 'widget-container'].map((c) => `[class*=${c}]`).join(',');
const GENERIC_TITLE = /^(home( ?page)?|index|untitled|new page|page|welcome|الرئيسية|الصفحة الرئيسية|رئيسية|صفحة|بدون عنوان|أهلا وسهلا)$/i;
const BLOG_PATH = /\/(blogs?|articles?|news|insights|tips|health-tips|advice|(?:ال)?مقالات|(?:ال)?مقالة|(?:ال)?مقال|(?:ال)?مدونة|مدونتنا|(?:ال)?نصائح|(?:ال)?[أا]خبار)(?:\.(?:html?|php|aspx?))?(\/|$|\?)/i;
const BLOG_NAME = /^[^\p{L}\p{N}]*(?:(?:(?:our|the|health|medical|clinic) )?(?:blogs?|articles)|(?:\p{L}+ ){0,2}(?:ال)?(?:مدونة|مدونتنا|مقالات|مقالاتنا)(?: \p{L}+){0,3})[^\p{L}\p{N}]*$/iu;
const ARTICLE_TYPES = ['Article', 'BlogPosting', 'NewsArticle', 'MedicalScholarlyArticle'];
const POST_TYPES = ['BlogPosting', 'NewsArticle', 'MedicalScholarlyArticle'];
const LIST_TYPES = ['CollectionPage', 'ItemList', 'Blog', 'SearchResultsPage'];
/** The part of an address after /blog/ that names a list of articles, not one of them. */
const LIST_PART = /(^|\/)(categor(y|ies)|tags?|tagged|topics?|labels?|authors?|archives?|page|search|تصنيفات?|وسوم?|الأقسام|اقسام)(\/|\?|$)|^\/?\d{4}(\/\d{1,2})?\/?$|^\??(category|cat|tag|topic|label|author|paged?|year|month|search|q|s)=/i;
const LIST_PAGE = /(?<!\p{L})(blogs?|articles|news|posts|مدونة|المدونة|مقالات|المقالات|أخبار|الأخبار|اخبار)(?!\p{L})/iu;
const LANG_NAME = /^[^\p{L}\p{N}]*(en|eng|english( version| site| website)?|ar|ara|arabic( version| site| website| page)?|(?:switch to|view in|read in) (?:arabic|english)|ع|عربي|عربى|عربية|بالعربي|بالعربية|بالعربيه|العربية|العربيه|اللغة العربية|(ال)?(نسخة|موقع|صفحة) (ال)?عربية?|[إا]نجليزي|[إا]نجليزية|ال[إا]نجليزية)[^\p{L}\p{N}]*$/iu;
const LANG_PAIR = /^\s*(?:en|ar|english|arabic|عربي|العربية)\s*[|/•·-]\s*(?:en|ar|english|arabic|عربي|العربية)\s*$/i;
const ENGLISH_NAME = /^[^\p{L}\p{N}]*(en|eng|english.*|.* english|.*[إا]نجليزية?)[^\p{L}\p{N}]*$/iu;
// A button that leads to a chat on WhatsApp by its name, and one that only shares the page.
const WHATSAPP_NAME = /whats[\s-]?app|واتس\s?[اأ]?ب/i;
const SHARE_NAME = /share|a2a|addtoany|مشارك|شارك/i;
const BRANCHES = /(?<!\p{L})(?:فروعنا|فروع|الفروع|الفرع|فرع)(?!\p{L})|\b(?:branch|branches|our locations)\b/iu;
// Words that stand in the names of many clinics: they do not tell one from another.
const COMMON_NAME = /^(?:the|and|for|www|com|clinics?|cent(?:er|re)|hospital|university|medical|dental|jordan|amman|عياده|عيادات|مركز|مستشفي|الاردن|عمان|الطبي|طبي|دكتور|الدكتور)$/;
const nameWords = (t) => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g, '').replace(/\u0649/g, '\u064a').replace(/\u0629/g, '\u0647').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && !COMMON_NAME.test(w));
const TITLE_CUT = /\s*[|–—·•:»*★⭐~>/،,]\s*|\s+-\s+/; // what stands between the parts of a title
// Plain English words of titles that have an Arabic word: a mixed title made of them alone («Dental Implants | عيادة النور») is not in the language of its page. Names of treatments («HIFU», «Skin Booster») stay.
const PLAIN_ENGLISH = /^(?:a|an|the|our|your|you|we|us|my|what|how|why|when|who|where|is|are|do|does|say|says|and|or|for|with|in|of|to|at|by|from|about|home|welcome|services?|contact|blog|news|newsletter|articles?|events?|offers?|gallery|videos?|tour|testimonials?|reviews?|faqs?|questions|answers|appointments?|booking|book|prices?|results?|cases|before|after|photos?|pictures|team|doctors?|patients?|clinics?|cent(?:er|re)|care|medical|health|treatments?|therapy|dental|dentists?|dentistry|teeth|tooth|implants?|orthodontics?|braces|whitening|cleaning|fillings?|crowns?|bridges?|gums?|root|canal|extraction|children|kids|pediatric|cosmetic|dermatology|dermatologist|hair|removal|laser|physiotherapy|physical|rehabilitation|surgery|surgeon|knee|shoulder|spine|back|neck|pain|joints?|eyes?|vision|cataract)$/i;
/** Does an address say that its page is in Arabic: /ar/, home-ar.html, ?lang=ar, ar.clinic.com, or Arabic letters in it? */
const arabicWay = (u) => { const x = new URL(u); const at = safeDecode(x.pathname + x.search); return !FILE_LINK.test(x.pathname) && (/(^|[/_-])(ar|arabic)([/_-]|$|\.)|[?&](lang|language|locale|hl)=ar/i.test(at) || /[\u0620-\u064A]{3}/.test(at) || /^(ar|arabic)\./i.test(x.host)); };
const PAGED = /\/page\/\d+\/?$|\/(?:page|list)[-_]\d+\/?$|[?&](page|paged|pg|page_?n(?:o|um|umber)|start|offset)=\d+/i;
// Who is behind the website: a link to a page about the people or the clinic, or a doctor named in a title or heading.
const ABOUT_LINK = /about|who-we-are|our-story|our-team|\/team|medical-team|doctors?|physicians?|surgeon|dentists?|staff|\/dr[.-]|من-نحن|من_نحن|عن-|نبذة|تعرف-على|فريق|طاقم|كادر|طبيب|أطباء|اطباء|أطباؤنا|الدكتور/i;
const ABOUT_NAME = /^[^\p{L}\p{N}]*(about( us| me| the clinic| the center| dr.*)?|who we are|our (team|doctors?|story|clinic)|meet .{2,40}|the team|من نحن|نبذة.{0,30}|عن (ال)?(مركز|عيادة|طبيب|طبيبة|دكتور|دكتورة).{0,40}|تعرف(وا)? علي?(نا|ى).{0,40}|(ال)?(فريق|كادر)(نا)?( \p{L}+){0,2}|(ال)?طاقم(نا)?( (ال)?(طبي|عمل))?|[أا]طبا(ء|ؤنا).{0,20}|(ال)?سيرة (ال)?ذاتية.{0,30})[^\p{L}\p{N}]*$/iu;
const SPAM_TITLE = /(?<![a-z])(viagra|cialis|levitra|casinos?|slot gacor|slot online|situs judi|togel|judi online|1xbet|mostbet|melbet|bet365|plinko|free spins|sportsbook|porn|escorts?|payday loans?)(?![a-z])/i;
// What a template or a plug-in leaves on a page nobody finished: sample text, sample phone numbers, a shortcode that is not replaced, an empty place for a value.
const LEFTOVER = [/lorem ipsum|dolor sit amet|لوريم[\s-]*[إا]يبسوم|هذا النص هو مثال لنص يمكن/i, /(?<!\d)\(?123\)?[-. ]456[-. ]7890(?!\d)|(?<!\d)555[-. ]555[-. ]5555(?!\d)/,
  /in the first place we have granted to god, and by this our present charter/i, // the sample text of many themes
  /\b(?:your blog post|your heading text here|add your (?:title|heading|heading text|text) here|heading goes here|add a (?:short )?description here|i am (?:a )?text block|click (?:the )?edit button to change this text|this is a sample page|just another wordpress site|blog post description)\b|this is an example page\. it.?s different from a blog post|welcome to wordpress\. this is your first post|(?:هذه|هذا) (?:مقالتك|مقالك) (?:الأولى|الأول)/i, /\$\[[A-Z_]+\|[^\]\n]{0,40}\]\$|\*\|[A-Z_]{3,20}\|\*/,
  /\[\/?[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*\s+[a-z_-]+\s*=\s*["'“”″«][^\]]{0,200}\]|\[\/?(?:instagram-feed|contact-form(?:-7)?|elementor-template|rev_slider|metaslider|smartslider3|vc_\w+|et_pb_\w+|fusion_\w+|trustindex|woocommerce_\w+|wpforms|gravityform|ninja_form|formidable|forminator_form|fluentform|mc4wp_form|booknetic[\w-]*)\b[^\]]{0,200}\]/, /\{%\s*[^%{}\n]{1,60}%\}|%%[a-z_]{3,30}%%/i]; // {{ name }} is left out: JavaScript fills it in after the page has arrived
// Boxes with reviews that a script of another company fills in: what they show does not stand in the code of the page.
const REVIEW_BOX = /elfsight|trustindex|sociablekit|embedsocial|embedreviews|reviewsonmywebsite|featurable|shapo\.io|taggbox|tagembed|common-?ninja|birdeye|trustpilot|wprevpro|\brplg|reviews?-widget|widget-google-reviews|\bti-widget|grw-reviews|google-reviews-/i;
const FILE_LINK = /\.(pdf|docx?|xlsx?|pptx?|zip|jpe?g|png|gif|webp|avif|svg|mp4)$/i;
const EAST = /[\u3040-\u30FF]{2}|[\u4E00-\u9FFF]{3}|[\uAC00-\uD7AF]{3}|[\u0E00-\u0E7F]{4}/; // Japanese, Chinese, Korean, Thai: what hackers fill a website with
const DOCTOR = /(?<!\p{L})(?:(?:dr|prof)(?:\.\s*|\s+)|doctor\s+(?!appointments?|visits?|near|consult|on call|is|in|of|who|for|and|or)|أ\.\s?د\.?\s*|د\.\s*|(?:ال)?(?:دكتور|بروفيسور|بروفسور)[ةه]?\s+)\p{L}{2,}/iu;
// "Who we are", "What we do", «ما يميزنا» and «ما نقدمه لكم» begin like a question and are none.
const NO_QUESTION = /^(who|what|where|how|when|why|which)\s+(we|i|our|us|makes? (us|our)|sets? us|to (expect|bring|know)|you(('| wi)ll)? (get|receive|find))\b|^why (choose|us|dr)\b|^ما\s+(?:ي|ن\p{L}+(?:ه|ها)(?!\p{L}))/iu;
const isQuestion = (t) => /[?؟]\s*$/.test(t) || ((Q_EN.test(t) || Q_AR.test(t)) && !NO_QUESTION.test(t.trim()));
/** Questions with their answers in running text: "س: ... ج: ...", "Q: ... A: ...", or a list and paragraphs that begin with a question. */
const askedIn = (list) => list.filter((x) => /^(س|سؤال|q|question)\s*\d*\s*[:.\-–)]\s*\S/i.test(x) || /^[^.!?؟]{8,150}[?؟]\s*(\S.*)?$/s.test(x)).map((x) => x.split(/[?؟]/)[0]);

export function cleanUrl(href, base) {
  try {
    const u = new URL(href, base);
    if (!/^https?:$/.test(u.protocol)) return null;
    u.hash = '';
    for (const p of TRACKING) u.searchParams.delete(p);
    return u.toString();
  } catch (e) { return null; }
}
// One key per address: www, a slash at the end and the spelling of Arabic letters (%d8 or %D8) make no difference.
const keyOf = (s) => {
  try { const x = new URL(s); const q = x.search.length > 1 ? '?' + [...x.searchParams].map(([k, v]) => (v ? `${k}=${v}` : k)).sort().join('&') : ''; return x.host.replace(/^www\./, '').toLowerCase() + samePath(x.pathname.replace(/\/+$/, '') || '/') + q; } catch (e) { return s; }
};
/** One name for the usual spellings of an address: /about, /about/, /about.html and /about/index.php. */
const stemOf = (k) => k.toLowerCase().replace(/\/(index|default|home)\.(html?|php\d?|aspx?)(?=$|\?)/, '/').replace(/\.(html?|php\d?|aspx?)(?=$|\?)/, '').replace(/\/(?=$|\?)/, '');
const sameSite = (a, b) => a.replace(/^www\./, '').toLowerCase() === b.replace(/^www\./, '').toLowerCase();
/** The name a site is registered under: two parts, or three for endings like com.jo and gov.sa. */
const siteName = (h) => { const x = h.toLowerCase().replace(/\.$/, '').split('.'); return x.slice(x.length > 2 && /^(com|co|org|net|edu|gov|mil|ac|sch|info|biz|name|ltd|me)$/.test(x[x.length - 2]) && x[x.length - 1].length === 2 ? -3 : -2).join('.'); };
// An answer that proves an error. Refusals and silence (401, 403, 429, 503, Cloudflare's 52x, 999, no answer) can be meant for our checker only.
const REFUSED = new Set([0, 401, 403, 405, 406, 407, 408, 421, 423, 425, 429, 451, 503, 509, 520, 521, 522, 523, 524, 525, 526, 527, 530, 999]);
const isDead = (status) => status >= 400 && !REFUSED.has(status);
const textOf = (el) => (el && el.textContent ? el.textContent : '').replace(/\s+/g, ' ').trim();
const attr = (el, n) => (el ? el.getAttribute(n) || '' : '');
const relHas = (el, v) => (el.getAttribute('rel') || '').toLowerCase().split(/\s+/).includes(v);
function metaContent(doc, key, by = 'name') {
  const k = key.toLowerCase();
  for (const m of Array.from(doc.querySelectorAll('meta'))) if ((m.getAttribute(by) || '').toLowerCase() === k) return (m.getAttribute('content') || '').trim();
  return null;
}

// Why an address does not open, in plain words. An unknown authority has two causes that look the same from here: the server left out a part of its
// certificate chain, or a filter on this internet connection answers in place of the website (the app looks which one, app/backend/certificate.mjs).
const UNKNOWN_CA = 'its security certificate cannot be checked: the server does not send the whole chain, or a filter on this internet connection answers in its place';
const WHY = {
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: UNKNOWN_CA, UNABLE_TO_GET_ISSUER_CERT_LOCALLY: UNKNOWN_CA, UNABLE_TO_GET_ISSUER_CERT: UNKNOWN_CA, DEPTH_ZERO_SELF_SIGNED_CERT: UNKNOWN_CA, SELF_SIGNED_CERT_IN_CHAIN: UNKNOWN_CA,
  CERT_HAS_EXPIRED: 'the security certificate has expired, so browsers show a warning instead of the site', ERR_TLS_CERT_ALTNAME_INVALID: 'the security certificate belongs to another address, so browsers show a warning instead of the site',
  REDIRECT_LOOP: 'it sends every visitor around in a circle (redirect loop), so no page opens. A browser that keeps cookies may still show the website; Google reads without cookies',
  ENOTFOUND: 'no website exists at this address, or there is no internet connection', EAI_AGAIN: 'no internet connection, or the name server does not answer', ECONNREFUSED: 'the server refuses the connection', ECONNRESET: 'the server closed the connection', UND_ERR_CONNECT_TIMEOUT: 'the server does not answer',
};
const codeOf = (e) => (e && e.cause && /redirect count exceeded/i.test(e.cause.message) ? 'REDIRECT_LOOP' : (e && e.cause && e.cause.code) || (e && WHY[e.message] ? e.message : ''));
const whyNot = (e) => { if (e && e.name === 'AbortError') return 'timeout'; const m = String((e && e.message) || e); const code = codeOf(e); return (WHY[code] ? `${WHY[code]} (${code})` : code ? `${m}: ${code}` : m).slice(0, 260); };
/** Text of a packed file (sitemap.xml.gz), at most 60 MB. */
async function unpacked(res) {
  const raw = new Uint8Array(await res.arrayBuffer()); if (raw[0] !== 0x1f || raw[1] !== 0x8b || typeof DecompressionStream === 'undefined') return new TextDecoder().decode(raw);
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip')).getReader(); const parts = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); size += value.length; if (size > 60e6) { await reader.cancel(); break; } }
  return new Blob(parts).text();
}
async function fetchPage(url, env, { method = 'GET', timeout = 20000, manual = false, file = false, from = '' } = {}) {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeout) : null;
  const onCancel = ctrl && env.signal ? () => ctrl.abort() : null;
  if (onCancel) { if (env.signal.aborted) ctrl.abort(); else env.signal.addEventListener('abort', onCancel, { once: true }); }
  const t0 = now();
  try {
    const init = { method, redirect: manual ? 'manual' : 'follow', headers: from ? { ...(env.headers || {}), referer: from } : env.headers || {} }; // from: the page that links there, as a browser says it
    if (ctrl) init.signal = ctrl.signal;
    if (env.runtime === 'browser') { init.credentials = 'omit'; init.cache = 'no-store'; }
    const res = await fetch(url, init);
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    const isHtml = ct.includes('text/html') || ct.includes('application/xhtml');
    let body = '';
    if (method === 'GET' && file && res.status === 200 && !isHtml) body = await unpacked(res); // a sitemap counts whatever type the server gives it
    else if (method === 'GET' && (isHtml || ct.includes('xml') || ct.includes('text/plain'))) body = await bodyText(res);
    else if (res.body && !res.bodyUsed) { try { await res.body.cancel(); } catch (e) { /* already closed */ } } // a picture or a PDF is asked for its answer only, not downloaded
    const head = (n) => res.headers.get(n) || '';
    return { url, finalUrl: res.url || url, status: res.status, redirected: !!res.redirected, ct, isHtml, body, ms: Math.round(now() - t0), bytes: body.length, xrobots: head('x-robots-tag'), location: head('location'), link: head('link'), csp: head('content-security-policy'), auth: head('www-authenticate') };
  } catch (e) {
    return { url, finalUrl: url, status: 0, redirected: false, ct: '', isHtml: false, body: '', ms: Math.round(now() - t0), error: whyNot(e), code: codeOf(e) };
  } finally { if (timer) clearTimeout(timer); if (onCancel) env.signal.removeEventListener('abort', onCancel); }
}

// ---------- robots.txt ----------
/** One spelling for an address, so a rule matches however it was written (RFC 9309, 2.2.2): Arabic and other letters outside
 *  ASCII as %XX in capitals, and %XX of plain letters, digits, - . _ ~ as the character itself. */
export const samePath = (p) => String(p).replace(/[^\x00-\x7f]+/g, (s) => { try { return encodeURIComponent(s); } catch (e) { return s; } })
  .replace(/%[0-9a-f]{2}/gi, (x) => { const c = String.fromCharCode(parseInt(x.slice(1), 16)); return /[A-Za-z0-9._~-]/.test(c) ? c : x.toUpperCase(); });
function ruleRe(p) {
  const end = p.endsWith('$');
  const body = (end ? p.slice(0, -1) : p).split('*').map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp('^' + body + (end ? '$' : ''));
}
export function parseRobots(txt) {
  const groups = []; const sitemaps = []; let cur = null;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim(); if (!line) continue;
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/); if (!m) continue;
    const k = m[1].toLowerCase(); const v = m[2].trim();
    if (k === 'sitemap') { if (v) sitemaps.push(v); continue; }
    if (k === 'user-agent') { if (!cur || cur.rules.length) { cur = { agents: [], rules: [] }; groups.push(cur); } cur.agents.push(v.toLowerCase()); continue; }
    if ((k === 'disallow' || k === 'allow') && cur) cur.rules.push({ allow: k === 'allow', path: samePath(v), re: v ? ruleRe(samePath(v)) : null });
  }
  return { groups, sitemaps };
}
export function rulesFor(robots, agent) {
  if (!robots) return [];
  const a = agent.toLowerCase();
  const own = robots.groups.filter((g) => g.agents.includes(a));
  const use = own.length ? own : robots.groups.filter((g) => g.agents.includes('*'));
  return use.flatMap((g) => g.rules);
}
export function robotsAllowed(rules, path) {
  let best = null; const asked = samePath(path);
  for (const r of rules) {
    if (!r.re || !r.re.test(asked)) continue;
    if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
  }
  return !best || best.allow;
}

// ---------- sitemaps ----------
async function readSitemaps(cands, guessed, env, cap = 3000) {
  const urls = new Set(); const from = new Map(); const files = []; const queue = [...cands]; let tries = 0; let hreflang = false; const gone = []; const arabic = new Set();
  while (queue.length && tries < 14) {
    const u = queue.shift(); tries++;
    const r = await fetchPage(u, env, { file: true });
    if (r.status !== 200 || !/<(urlset|sitemapindex)[\s>]/i.test(r.body)) { if (isDead(r.status) || (r.status === 200 && r.isHtml) || r.code === 'ENOTFOUND') gone.push(u); continue; }
    files.push(u); if (/hreflang\s*=/i.test(r.body)) { hreflang = true; for (const m of r.body.matchAll(/<xhtml:link\b[^>]*>/gi)) { const to = /hreflang\s*=\s*["']ar\b/i.test(m[0]) && (/href\s*=\s*["']([^"']+)/i.exec(m[0].replace(/hreflang/gi, '')) || [])[1]; if (to && arabic.size < 50) arabic.add(to.replace(/&amp;/g, '&')); } }
    const locs = [...r.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, '&'));
    if (/<sitemapindex[\s>]/i.test(r.body)) locs.slice(0, 12).forEach((l) => queue.push(l));
    else for (const l of locs) if (urls.size < cap) { urls.add(l); if (!from.has(l)) from.set(l, u); }
    if (guessed && files.length === 1 && !/<sitemapindex[\s>]/i.test(r.body)) break; // first guessed sitemap is enough
    if (guessed && /<sitemapindex[\s>]/i.test(r.body)) { guessed = false; queue.splice(0, queue.length, ...locs.slice(0, 12)); }
  }
  return { found: files.length > 0, files, urls: [...urls], from, hreflang, gone, arabic: [...arabic] };
}

// ---------- structured data ----------
/** A block with a slip that no search engine forgives (a comma before the last bracket, a line break inside a text): read for its content, so that nothing in it is called missing. */
function mended(txt) { try { return JSON.parse(txt.replace(/\/\*[\s\S]*?\*\//g, '').replace(/[\u0000-\u001f]+/g, ' ').replace(/,(\s*[}\]])/g, '$1').replace(/;\s*$/, '')); } catch (e) { return null; } }
const OTHERS = /^(author|creator|contributor|reviewer|alumniOf|memberOf|affiliation|hospitalAffiliation|parentOrganization|recognizedBy|sponsor|funder|sourceOrganization|citation)$/; // an organisation named there is not the business of the website
const ELSEWHERE = /^(areaServed|serviceArea|containsPlace|containedInPlace|event|events|subjectOf|geoMidpoint)$/; // a point named there is not the place of the business
function schemaFrom(doc) {
  const aside = new Set(); let slip = ''; let hole = ''; const foreign = new Set(); const micro = new Set(); const types = new Set(); const objs = []; const errors = []; const top = new Set(); const slips = [];
  // main: the block speaks about this page or website itself, not about something it mentions ("about", "review", "citation").
  const walk = (n, d = 0, main = true, list = objs, away = false) => {
    if (!n || typeof n !== 'object' || d > 7) return;
    if (Array.isArray(n)) { n.forEach((x) => walk(x, d + 1, main, list, away)); return; }
    const ty = n['@type']; if (away) aside.add(n);
    if (ty) { if (list === objs) (Array.isArray(ty) ? ty : [ty]).forEach((x) => types.add(String(x).split(/[/:]/).pop())); list.push(n); if (main && list === objs) top.add(n); }
    for (const k of Object.keys(n)) if (n[k] && typeof n[k] === 'object') { if (OTHERS.test(k)) (Array.isArray(n[k]) ? n[k] : [n[k]]).forEach((x) => foreign.add(x)); walk(n[k], d + 1, main && (k === '@graph' || k === 'mainEntity' || k === 'mainEntityOfPage'), list, away || OTHERS.test(k) || ELSEWHERE.test(k)); }
  };
  for (const s of Array.from(doc.querySelectorAll('script'))) {
    if (!(s.getAttribute('type') || '').toLowerCase().includes('ld+json')) continue;
    const txt = (s.textContent || '').trim().replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '');
    if (!txt) continue; hole = hole || templateHole(txt);
    try { walk(JSON.parse(txt)); } catch (e) { errors.push(String(e.message).slice(0, 80)); const parses = (t) => { try { JSON.parse(t); return true; } catch (x) { return false; } }; slip = slip || (parses(txt.replace(/,(\s*[}\]])/g, '$1')) ? 'comma' : parses(txt.replace(/[\u0000-\u001f]+/g, ' ')) ? 'line' : ''); walk(mended(txt), 0, false, slips); }
  }
  for (const el of Array.from(doc.querySelectorAll('[itemtype]'))) {
    for (const x of (el.getAttribute('itemtype') || '').split(/\s+/)) { const m = x.match(/schema\.org\/([A-Za-z]+)/); if (m) { types.add(m[1]); if (!OTHERS.test(attr(el, 'itemprop'))) micro.add(m[1]); } }
  }
  return { slip, types: [...types], objs, errors, top, slips, foreign, aside, micro: [...micro], hole };
}
const typesOf = (o) => (Array.isArray(o['@type']) ? o['@type'] : [o['@type']]).map((x) => String(x).split(/[/:]/).pop());

// ---------- one page ----------
const APP_ROOT = '#root,#app,#__next,#__nuxt,#react-root,#main-app,#svelte,#q-app,app-root,[data-reactroot],[ng-version],[data-v-app]';
/** An image whose alt text is missing. An empty alt is the right way to mark decoration (W3C), except when the image is all a link has. */
function needsAlt(i) {
  if (/^(presentation|none)$/i.test(attr(i, 'role')) || attr(i, 'aria-hidden') === 'true') return false;
  if (+attr(i, 'width') === 1 || +attr(i, 'height') === 1 || /facebook\.com\/tr\?|\/pixel[.?/]/i.test(attr(i, 'src'))) return false; // counting pixels
  if (/captcha/i.test(`${attr(i, 'src')} ${attr(i, 'id')} ${attr(i, 'class')}`)) return false; // the picture of a security code: its words must not stand in the code
  if (i.closest && (i.closest('noscript') || i.closest('[aria-hidden="true"]'))) return false; // the copy for browsers without JavaScript, and what screen readers are told to pass over
  if (!i.hasAttribute('alt')) return true;
  if (attr(i, 'alt').trim()) return false;
  const a = i.closest ? i.closest('a[href]') : null;
  const box = a && (a.closest('article,li,[class*=post],[class*=card],[class*=item]') || a.parentElement); const twin = !!box && Array.from(box.querySelectorAll('a[href]')).some((x) => x !== a && attr(x, 'href') === attr(a, 'href') && textOf(x)); // the title beside the picture links to the same page
  return !!a && !twin && !textOf(a) && !attr(a, 'aria-label').trim() && !attr(a, 'title').trim() && !Array.from(a.querySelectorAll('img')).some((x) => attr(x, 'alt').trim());
}
/** The robots rules for Google in an X-Robots-Tag header, which can name the robot a rule is for ("otherbot: noindex"). */
function headerRules(h) {
  let bot = ''; const out = [];
  for (const part of String(h || '').toLowerCase().split(',')) { const m = /^\s*([a-z][\w*-]*)\s*:\s*(.*)$/.exec(part); let v = part; if (m && !/^(max-snippet|max-image-preview|max-video-preview|unavailable_after)$/.test(m[1])) { bot = m[1]; v = m[2]; } if (!bot || bot === 'googlebot') out.push(v.trim()); }
  return out;
}
/** Three-word groups of a text, at most 3,000 words of it. */
const gramsOf = (text) => { const w = text.toLowerCase().split(' ').slice(0, 3000); const g = new Set(); for (let i = 2; i < w.length; i++) g.add(`${w[i - 2]} ${w[i - 1]} ${w[i]}`); return g; };
/** Part of the shorter text that also stands in the longer one, 0 to 1; null when there is too little text to say. */
const shared = (a, b) => { if (!a || !b || Math.min(a.size, b.size) < 12) return null; const [x, y] = a.size < b.size ? [a, b] : [b, a]; let n = 0; for (const g of x) if (y.has(g)) n++; return n / x.size; };
function extractPage(doc, pageUrl, res, site) {
  const p = {};
  const u = new URL(pageUrl);
  const baseTag = doc.querySelector('base[href]'); const base = (baseTag && cleanUrl(attr(baseTag, 'href'), pageUrl)) || pageUrl; // links are read from here
  const html = doc.documentElement;
  p.lang = attr(html, 'lang').trim();
  p.dir = attr(html, 'dir').trim().toLowerCase();
  p.title = textOf(Array.from(doc.querySelectorAll('title')).find((x) => !(x.closest && x.closest('svg')))); // an icon can have a <title> too
  const metas = (...names) => Array.from(doc.querySelectorAll('meta')).filter((m) => names.includes(attr(m, 'name').toLowerCase())).map((m) => attr(m, 'content').trim());
  p.desc = metas('description').find(Boolean) || null;
  // Every robots tag counts, the strictest rule wins, and "none" means noindex, nofollow (Google, robots meta tag page, 24 Mar 2026).
  p.noindex = [...metas('robots', 'googlebot').flatMap((c) => c.toLowerCase().split(/[\s,]+/)), ...headerRules(res.xrobots)].some((r) => r === 'noindex' || r === 'none');
  const vp = metas('viewport').join(','); p.viewport = /(^|[,;\s])(width|initial-scale)\s*=/i.test(vp); p.fixedWidth = +(/(?:^|[,;\s])width\s*=\s*(\d+)/i.exec(vp) || [])[1] > 500;
  p.ogPic = ['og:image', 'og:image:url', 'og:image:secure_url'].some((n) => metaContent(doc, n, 'property') || metaContent(doc, n)); p.og = p.ogPic || !!metaContent(doc, 'og:title', 'property');
  const links = Array.from(doc.querySelectorAll('link'));
  const canon = links.find((l) => relHas(l, 'canonical'));
  const inHeader = /<([^>]+)>\s*;[^,]*rel\s*=\s*"?canonical/i.exec(res.link || '');
  const named = links.filter((l) => relHas(l, 'canonical')).map((l) => attr(l, 'href').trim()).filter(Boolean); const real = named.filter((h) => !h.startsWith('#')); // href="#" is a place that the template left open
  p._canons = [...new Map((real.length ? real : named).map((h) => cleanUrl(h, base)).filter(Boolean).map((u2) => [keyOf(u2), u2])).values()]; p.canonicals = p._canons.length;
  p.canonical = p._canons[0] || (inHeader && !named.length ? cleanUrl(inHeader[1], pageUrl) : null); p.emptyCanonical = !p.canonical && !!canon;
  if (p.canonicals > 1) p.canonical = null; // two tags that contradict each other name no original: Google will likely ignore both
  p.hreflang = links.filter((l) => relHas(l, 'alternate') && l.getAttribute('hreflang')).map((l) => (l.getAttribute('hreflang') || '').toLowerCase());
  p._alt = links.filter((l) => relHas(l, 'alternate') && l.getAttribute('hreflang')).map((l) => ({ code: attr(l, 'hreflang').toLowerCase().trim(), url: cleanUrl(attr(l, 'href'), base) })).filter((x) => x.url);
  for (const m of String(res.link || '').matchAll(/<([^>]+)>\s*;([^<]*)/g)) { const code = ((/hreflang\s*=\s*"?([\w-]+)/i.exec(m[2]) || [])[1] || '').toLowerCase(); const url = code && cleanUrl(m[1], pageUrl); if (url) { p.hreflang.push(code); p._alt.push({ code, url }); } } // language tags can stand in the header of the answer
  p._share = metas('twitter:image').concat(metaContent(doc, 'og:image', 'property') || []).filter(Boolean).map((x) => cleanUrl(x, base)).filter(Boolean);
  const headText = (h) => textOf(h) || Array.from(h.querySelectorAll('img[alt]')).map((i) => attr(i, 'alt').trim()).join(' ').trim(); // a logo with alt text is a heading with text
  const h1 = Array.from(doc.querySelectorAll('h1')).map(headText).filter(Boolean);
  p.h1 = h1.slice(0, 2).map((t) => t.slice(0, 120)); p.h1n = h1.length; p._h1 = h1;
  const subs = Array.from(doc.querySelectorAll('h2,h3')).map(textOf).filter(Boolean);
  p.h2n = doc.querySelectorAll('h2').length; p._arHeads = subs.length ? subs.filter((x) => /[\u0620-\u064A]{2}/.test(x)).length / subs.length : 0; p.subHeads = subs.length; p.qHeads = subs.filter(isQuestion).length;
  const sc = schemaFrom(doc);
  p._points = markupPoints(sc.objs.filter((o) => !sc.aside.has(o)), doc); const maps = mapsOn(doc); p._pins = maps.pins; p._mapsBlind = maps.blind; p._mapLinksBlind = maps.blindLinks; p.figures = counterFigures(doc).slice(0, 8);
  p._share.push(...sc.objs.flatMap((o) => [o.image, o.logo, o.contentUrl, o.thumbnailUrl]).flat().map((x) => (x && typeof x === 'object' ? x.url || x.contentUrl : x)).filter((x) => typeof x === 'string').map((x) => cleanUrl(x, base)).filter(Boolean)); // pictures the markup names
  p.schema = sc.types; p.schemaErr = sc.errors.length; p.schemaSlip = sc.slip; p._objs = sc.objs; p._top = sc.top; p._slips = sc.slips; p._foreign = sc.foreign; p._micro = sc.micro;
  // Questions are also written in accordions: buttons, tabs and toggles of page builders.
  const asked = Array.from(doc.querySelectorAll('h4,h5,h6,summary,dt,button,strong,b,[role=button],[role=tab],[class*=accordion],[class*=toggle-title],[class*=tab-title],[class*=question]')).map(textOf).filter((x) => x.length > 8 && x.length < 160 && isQuestion(x));
  const told = new Set(askedIn(Array.from(doc.querySelectorAll('li,p')).map(textOf).filter((x) => x.length > 10 && x.length < 1500))).size;
  p.faq = sc.types.includes('FAQPage') || doc.querySelectorAll('details summary').length >= 2 || p.qHeads >= 3 || new Set(asked).size >= 2 || told >= 3
    || Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')).some((h) => FAQ_WORD.test(textOf(h)));
  const imgs = Array.from(doc.querySelectorAll('img')).filter((i) => !(i.closest && i.closest('noscript')));
  p.imgs = imgs.length; const fileOf = (i) => cleanUrl(attr(i, 'data-src') || attr(i, 'data-lazy-src') || attr(i, 'src') || '', base) || attr(i, 'src').slice(0, 200); p._imgs = imgs.map(fileOf);
  const mute = imgs.filter(needsAlt); p.noAlt = mute.length; p._noAlt = mute.map(fileOf); // a logo on every page is one image
  p._fileAlt = imgs.filter((i) => isFileName(attr(i, 'alt'))).map(fileOf);
  // Nothing jumps when the style of the image keeps its place: laid over a frame ("fill" in Next.js) or measured in CSS.
  const placed = (st) => /position\s*:\s*(?:absolute|fixed)|aspect-ratio\s*:/i.test(st) || (/(?<![-\w])width\s*:\s*\d/i.test(st) && /(?<![-\w])height\s*:\s*\d/i.test(st));
  // The same written in the page's own style block for the id or a class of the image (`#poster{position:absolute;width:1080px;height:1350px}`, seen on 26 Dec 2026:
  // a checker called the finding false, and Google's test listed no image without a size). Only plain names are read, not what a style file holds.
  const kept = new Set(); for (const s of Array.from(doc.querySelectorAll('style'))) for (const m of (s.textContent || '').slice(0, 400000).matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (placed(m[2])) for (const name of m[1].split(',')) { const x = /^\s*(?:img)?([#.][\w-]+)\s*$/.exec(name); if (x) kept.add(x[1]); }
  const keepsPlace = (i) => { const st = attr(i, 'style'); const cl = ' ' + attr(i, 'class') + ' '; return (/ (?:absolute|fixed) /.test(cl) && / (?:inset-0|h-full|size-full) /.test(cl)) || / aspect-(?!auto)\S+ /.test(cl) || placed(st) || (kept.size > 0 && ((attr(i, 'id') && kept.has('#' + attr(i, 'id'))) || cl.trim().split(/\s+/).some((c) => c && kept.has('.' + c)))); };
  p.noDims = imgs.filter((i) => !(attr(i, 'width') && /^\s*\d/.test(attr(i, 'height'))) && !keepsPlace(i)).length; // height="auto" keeps no place
  // links
  const internal = new Set(); const phones = new Set();
  let ext = 0, tel = 0, wa = 0, map = 0, hostMix = 0; const plain = new Set();
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = (a.getAttribute('href') || '').trim(); const low = href.toLowerCase(); const script = !href || low.startsWith('#') || low.startsWith('javascript:');
    // A button that says WhatsApp and leads there through a short link or a script. A button that shares the page is none.
    if (script || !/^(tel|mailto|whatsapp|callto):|wa\.me|whatsapp\.com|wa\.link/.test(low)) { const name = `${attr(a, 'class')} ${attr(a, 'aria-label')} ${attr(a, 'title')} ${textOf(a).slice(0, 80)}`; if (WHATSAPP_NAME.test(name) && !SHARE_NAME.test(name) && (script || !sameSite((cleanUrl(href, base) || pageUrl).split('/')[2] || '', site.host))) wa++; }
    if (script) continue;
    if (low.startsWith('callto:')) { tel++; continue; }
    if (low.startsWith('tel:')) { tel++; const n = phoneOf(href.slice(4)); if (n) phones.add(n); continue; }
    if (low.startsWith('mailto:')) continue;
    if (/wa\.me\/|wa\.link\/|(api|web|chat)\.whatsapp\.com|^whatsapp:/.test(low)) { // a link without a number only shares the page
      const m = low.match(/(?:wa\.me\/|phone=)(?:\+|%2b)?(\d{8,15})/); if (m || /wa\.link\/\w|wa\.me\/(message|qr)\/|chat\.whatsapp\.com\/\w/.test(low)) wa++; if (m) { const n = phoneOf('+' + m[1]); if (n) phones.add(n); } continue;
    }
    if (/google\.[a-z.]{2,7}\/maps|maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|g\.page\/|share\.google\//.test(low)) map++;
    const abs = cleanUrl(href, base); if (!abs) continue;
    const h = new URL(abs).host;
    if (sameSite(h, site.host)) { if (h.toLowerCase() !== site.host.toLowerCase()) hostMix++; if (site.https && /^http:/i.test(abs)) plain.add(abs); if (abs !== pageUrl) internal.add(abs); } else ext++;
  }
  p._plain = [...plain].slice(0, 100);
  p._files = [...internal].filter((u2) => FILE_LINK.test(new URL(u2).pathname));
  for (const f of Array.from(doc.querySelectorAll('iframe[src]'))) if (/google\.[a-z.]{2,7}\/maps|maps\.google\./i.test(f.getAttribute('src') || '')) map++;
  p._internal = [...internal].slice(0, 400);
  const resSet = new Set();
  for (const el of Array.from(doc.querySelectorAll('script[src],link[href],img[src]'))) {
    const tag = el.tagName.toLowerCase(); if (tag === 'img' || (tag === 'link' && !relHas(el, 'stylesheet'))) continue; // a page is understood without its images
    const abs = cleanUrl(el.getAttribute(tag === 'link' ? 'href' : 'src') || '', base); if (abs && sameSite(new URL(abs).host, site.host)) resSet.add(new URL(abs).pathname + new URL(abs).search);
  }
  p._res = [...resSet].slice(0, 80);
  // Buttons, chat plug-ins and maps that load late are not plain links; their address or name still stands in the page.
  const raw = (res.body || '').replace(/<script[^>]*ld\+json[^>]*>[\s\S]*?<\/script>/gi, '');
  if (!tel && /["'=(\s]tel:\s*\+?[\d(]/i.test(raw)) tel = 1;
  if (!wa && /wa\.me\\?\/\+?\d|whatsapp(?:\.com\\?\/send|:\/\/send)\\?\/?\?[^"'\s<>]{0,80}phone=|wa\.link\\?\/\w|class=["'][^"']*(joinchat|ht-ctc|qlwapp|nta[-_]wa|wa-chat|chaty|whatsapp-(chat|button|widget))|getbutton\.io|wati\.io|chaty_settings/i.test(raw)) wa = 1;
  if (!map && /google\.[a-z.]{2,7}\/maps|maps\.google\.|maps\.googleapis\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|g\.page\/|\[GoogleMap\]|"GoogleMap"|widget-google_maps|wpgmza|class=["'][^"']*\b(google-?map|gmap|map-canvas)\b/i.test(raw)) map = 1; // Wix, Elementor and map plug-ins name the map and load it later
  p.about = ABOUT_LINK.test(safeDecode(u.pathname)) || Array.from(doc.querySelectorAll('a[href]')).some((a) => ABOUT_LINK.test(safeDecode(attr(a, 'href'))) || ABOUT_NAME.test(textOf(a)))
    || DOCTOR.test(p.title) || Array.from(doc.querySelectorAll('h1,h2,h3')).some((h) => ABOUT_NAME.test(textOf(h)) || DOCTOR.test(textOf(h)));
  p.blogLink = Array.from(doc.querySelectorAll('a[href]')).some((a) => BLOG_NAME.test(textOf(a)) || BLOG_PATH.test(safeDecode(attr(a, 'href')).replace(/^https?:\/\/[^/]*/i, '')));
  p.faqLink = Array.from(doc.querySelectorAll('a[href]')).some((a) => FAQ_WORD.test(textOf(a)) || FAQ_PATH.test(safeDecode(attr(a, 'href')).replace(/^https?:\/\/[^/]*/i, '')));
  p._contact = Array.from(doc.querySelectorAll('a[href]')).map((a) => cleanUrl(attr(a, 'href'), base)).filter((x) => x && sameSite(new URL(x).host, site.host) && CONTACT_PATH.test(safeDecode(new URL(x).pathname)));
  p.fixed = /\bpage-id-\d+/.test(attr(doc.body || html, 'class')); // WordPress: a page, not a post
  p._menu = Array.from(doc.querySelectorAll('nav a[href],header a[href],[role=navigation] a[href],[class*=menu] a[href]')).map((a) => cleanUrl(attr(a, 'href'), base)).filter(Boolean);
  const nameOfLink = (a) => textOf(a) || attr(a, 'aria-label') || attr(a, 'title') || Array.from(a.querySelectorAll('img[alt]')).map((i) => attr(i, 'alt')).join(' ').trim(); const all = Array.from(doc.querySelectorAll('a[href]')).map((a) => [a, cleanUrl(attr(a, 'href'), base)]).filter(([, to]) => to);
  p._switch = all.filter(([a]) => LANG_NAME.test(nameOfLink(a))).map(([, to]) => to);
  // A language button that may be no link at all: "AR", «عربي», "EN | AR".
  p.langButton = Array.from(doc.querySelectorAll('a,button,[role=button],[data-lang],[data-language],option')).some((e) => { const t = textOf(e) || attr(e, 'aria-label') || attr(e, 'title'); return t.length < 30 && (LANG_NAME.test(t) || LANG_PAIR.test(t)); });
  // Addresses that announce an Arabic version, on this website or on another: a button, a flag, a language tag, an Arabic address, a link in Arabic words.
  const flag = (a) => !textOf(a) && Array.from(a.querySelectorAll('img')).some((i) => /(?:flag|lang)[^?]*\/(?:ar|jo|sa|ae|arabic|jordan|saudi)[\w-]*\.|\/(?:ar|jo|sa|arabic|jordan)\.(?:svg|png|webp|gif|jpe?g)/i.test(attr(i, 'data-src') || attr(i, 'src')));
  p._ways = [...new Set([...all.filter(([a, to]) => { const own = sameSite(new URL(to).host, site.host); const name = nameOfLink(a); if (FILE_LINK.test(new URL(to).pathname)) return false; if (flag(a) || (LANG_NAME.test(name) && !ENGLISH_NAME.test(name))) return true; return own ? arabicWay(to) || (name.match(/[\u0620-\u064A]{2,}/g) || []).length >= 2 : /^(ar|arabic)\./i.test(new URL(to).host) && siteName(new URL(to).host) === siteName(site.host); }).map(([, to]) => to), ...p._alt.filter((x) => /^ar\b/.test(x.code)).map((x) => x.url)])].slice(0, 60);
  p.widget = /elfsight-app|getbutton\.io|chaty|tidio|tawk\.to|crisp\.chat|callbell|respond\.io|manychat|smartsupp|livechat/i.test(raw); // may hold a WhatsApp button we cannot see
  p.intLinks = internal.size; p.extLinks = ext; p.tel = tel; p.wa = wa; p.map = map; p.hostMix = hostMix;
  p.otherOnPhone = /content=["']Wix\.com Website Builder["']/i.test(raw) ? 1 : 0; // this builder sends a phone another page than the one we read
  // mixed content
  p.mixed = 0; p.mixedActive = 0; // browsers block scripts, styles and frames; images they switch to https
  const upgrades = /upgrade-insecure-requests/i.test((res.csp || '') + Array.from(doc.querySelectorAll('meta')).filter((m) => /^content-security-policy$/i.test(attr(m, 'http-equiv'))).map((m) => attr(m, 'content')).join()); // the browser then asks for every file over https
  if (u.protocol === 'https:' && !upgrades) {
    for (const el of Array.from(doc.querySelectorAll('img[src],script[src],iframe[src],source[src],video[src],audio[src],link[href]'))) {
      const tag = el.tagName.toLowerCase();
      if ((tag === 'link' && !relHas(el, 'stylesheet')) || (el.closest && el.closest('noscript'))) continue;
      if (/^http:\/\//i.test((el.getAttribute(tag === 'link' ? 'href' : 'src') || '').trim())) { p.mixed++; if (/^(script|link|iframe)$/.test(tag)) p.mixedActive++; }
    }
    for (const s of Array.from(doc.querySelectorAll('style'))) if (/@import\s+(url\(\s*)?["']?http:\/\//i.test(s.textContent || '')) { p.mixed++; p.mixedActive++; }
  }
  // GEO (AI-citation readiness) on the untouched document
  try { p.geo = SeoGeo.page(doc, pageUrl, { html: res.body || '', schema: sc.errors.length ? sc.objs.concat([{ '@type': '__error' }]) : sc.objs, utility: isUtilityPage(pageUrl, p.title) }); } catch (e) { p.geoError = String(e.message || e).slice(0, 100); }
  // phone numbers a visitor can read or tap, and those of the business markup. Numbers inside scripts are no phone numbers.
  for (const el of Array.from(doc.querySelectorAll('script,style,template,noscript'))) el.remove();
  if (doc.body) SeoGeo.spaced(doc.body); const shown = textOf(doc.body || html); for (const n of phonesInText(shown)) phones.add(n); // the words of two blocks stand apart
  const quoted = Array.from(doc.querySelectorAll('code,pre,textarea,input,option')).map(textOf).filter(Boolean); const left = LEFTOVER.map((re) => (re.exec(p.title + ' \n ' + (p.desc || '') + ' \n ' + shown) || [])[0]).find((x) => x && !quoted.some((q) => q.includes(x))); if (left) p.leftover = left.length > 48 ? left.slice(0, 48).replace(/\s+\S*$/, '') + ' …' : left; p.hole = sc.hole.slice(0, 60);
  p._cities = citiesIn(shown); p._jordan = namesJordan(shown); p._branches = BRANCHES.test(shown); p._arabicCode = [...(res.body || '').matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].reduce((n, m) => n + (m[1].match(/[\u0620-\u064A]/g) || []).length, 0);
  // A star rating the code gives the business itself: Google shows no stars for it, and code must describe what visitors can see.
  const rated = sc.objs.find((o) => o.aggregateRating && typeof o.aggregateRating === 'object' && typesOf(o).some((t) => isLocalType(t) || ORG_TYPES.has(t)) && !(sc.foreign && sc.foreign.has(o))); if (rated) { const r = rated.aggregateRating; const v = String(r.ratingValue ?? '').trim(); if (v) { p.selfRating = [v, String(r.reviewCount || r.ratingCount || '')]; p.ratingSeen = shown.includes(v) || shown.includes(v.replace(/\.0$/, '')) || REVIEW_BOX.test(raw); } }
  for (const o of sc.objs) if (o.telephone) { const n = phoneOf(o.telephone); if (n) phones.add(n); }
  p.phones = [...phones];
  // main text
  const main = SeoGeo.mainOf(doc);
  const root = main || doc.body || html;
  const noise = main ? 'script,style,noscript,template,svg' : 'script,style,noscript,template,svg,nav,footer,aside';
  for (const el of Array.from(root.querySelectorAll(noise))) el.remove();
  SeoGeo.spaced(root); const text = textOf(root);
  p.words = text ? text.split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  // Made and never filled: a heading, perhaps a line and a button. A form, a frame, pictures, an address to write to, a link to another website, or a place that waits for a script is something.
  const bareWords = p.words - Array.from(root.querySelectorAll('h1,h2,h3')).reduce((n, h) => n + textOf(h).split(' ').filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0);
  p.empty = p.words > 0 && p.words <= 20 && bareWords <= 12 && !WAITS.test(res.body || '') && !root.querySelector(SOMETHING) && root.querySelectorAll('img,picture').length <= 1 && !/@|\d{4}/.test(text) && !Array.from(root.querySelectorAll('*')).some((e) => e.tagName.includes('-'))
    && !Array.from(root.querySelectorAll('a[href]')).some((a) => { const to = cleanUrl(attr(a, 'href'), base); return !to || !sameSite(new URL(to).host, site.host); });
  const letters = (text.match(/\p{L}/gu) || []).length;
  const arabic = (text.match(/[\u0620-\u064A\u066E-\u06D3\u06FA-\u06FC]/g) || []).length;
  p.ar = letters ? Math.min(1, Math.round((arabic / letters) * 100) / 100) : 0;
  const firstP = Array.from(root.querySelectorAll('p')).map(textOf).find((t) => t.length >= 60);
  p.intro = firstP ? firstP.split(' ').length : 0;
  p.lists = root.querySelectorAll('ul,ol').length; p.tables = root.querySelectorAll('table').length;
  const heads = Array.from(root.querySelectorAll('h2,h3,h4')); p.cards = heads.filter((h) => h.querySelector('a[href]') || (h.closest && h.closest('a[href]'))).length; p.list = p.cards >= 4 && p.cards * 5 >= heads.length * 3; // a list of articles or services, not one of them
  p._films = new Set(Array.from(root.querySelectorAll('iframe,video,video source,[data-video],[data-youtube]')).map((e) => attr(e, 'data-src') || attr(e, 'src') || attr(e, 'data-video') || attr(e, 'data-youtube')).filter((x) => x && !/google\.[a-z.]{2,7}\/maps|maps\.google|googletagmanager/i.test(x)));
  p._media = new Set(Array.from(root.querySelectorAll('img,iframe,video,source')).map((e) => cleanUrl(attr(e, 'data-src') || attr(e, 'data-lazy-src') || attr(e, 'src') || '', base)).filter(Boolean));
  // An app: the page has an empty place for a program, and the program. Its server may send all of the page, an outline of it, or nothing.
  p.app = !!doc.querySelector(APP_ROOT) && /<script\b[^>]*(type\s*=\s*["']?module|src\s*=\s*["'][^"']*(main|app|index|bundle|chunk|runtime|vendor)[^"'\/]*\.m?js)/i.test(res.body || ''); p.seen = visibleWords(res.body || '');
  // Empty until JavaScript runs: this checker reads what the server sends, so it can say nothing about the content.
  p.shell = !!(p.geo && p.geo.m.bodyWords < 25) && !p.imgs && /<script\b/i.test(res.body || '') && (!(doc.body || html).querySelector('h1,h2,p,a,form,table,ul') || Array.from((doc.body || html).children).some((e) => /^(div|main|section)$|-/i.test(e.tagName) && !textOf(e) && !e.querySelector('h1,p,a')));
  // The text two pages are compared by: without what no visitor sees.
  for (const el of Array.from(root.querySelectorAll('[hidden],[style*="display:none"],[style*="display: none"],.hidden,.d-none,.sr-only,.screen-reader-text'))) if (el !== root) el.remove(); p._grams = gramsOf(textOf(root));
  return p;
}

// ---------- PageSpeed Insights ----------
export function psiFromJson(j, strategy = 'mobile') {
  if (!j || j.error) return { strategy, error: String((j && j.error && j.error.message) || 'no data').slice(0, 160) };
  const cat = (j.lighthouseResult && j.lighthouseResult.categories) || {};
  const au = (j.lighthouseResult && j.lighthouseResult.audits) || {};
  const fm = (j.loadingExperience && j.loadingExperience.metrics) || {};
  const sc = (k) => (cat[k] && cat[k].score != null ? Math.round(cat[k].score * 100) : null);
  const nv = (k) => (au[k] && au[k].numericValue != null ? au[k].numericValue : null);
  const pc = (k) => (fm[k] && fm[k].percentile != null ? fm[k].percentile : null);
  const fcls = pc('CUMULATIVE_LAYOUT_SHIFT_SCORE');
  return {
    strategy, performance: sc('performance'), accessibility: sc('accessibility'), bestPractices: sc('best-practices'), seo: sc('seo'),
    lcp: nv('largest-contentful-paint'), cls: nv('cumulative-layout-shift'), tbt: nv('total-blocking-time'), fcp: nv('first-contentful-paint'), si: nv('speed-index'), weight: nv('total-byte-weight'),
    field: { lcp: pc('LARGEST_CONTENTFUL_PAINT_MS'), inp: pc('INTERACTION_TO_NEXT_PAINT'), cls: fcls == null ? null : fcls / 100, overall: (j.loadingExperience && j.loadingExperience.overall_category) || null },
  };
}
export const psiUrl = (url, key, strategy = 'mobile') => 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=' + encodeURIComponent(url) + '&strategy=' + strategy +
  ['performance', 'accessibility', 'best-practices', 'seo'].map((c) => '&category=' + c).join('') + (key ? '&key=' + encodeURIComponent(key) : '');
/**
 * One PageSpeed test. again: ask once more when no answer came (time ran out, the connection broke, a server error at Google).
 * On 25 and 26 Dec 2026 the first try timed out for 1 of 24 and 1 of 6 clinic websites, both times the same heavy home page (8.1 MB), and a
 * second try brought the answer: without it the heaviest pages are the ones whose speed stays unknown. A refusal (wrong key, quota) is not asked again.
 */
export async function pageSpeed(url, key, strategy = 'mobile', { again = false, wait = 5000, onAgain = () => {} } = {}) {
  const first = await pageSpeedOnce(url, key, strategy); if (!again || !first.error || !first.passing) { delete first.passing; return first; }
  onAgain(first.error); await sleep(wait); const second = await pageSpeedOnce(url, key, strategy); delete second.passing; return second;
}
async function pageSpeedOnce(url, key, strategy) {
  // Google can repeat the key in an error text, and that text goes into the report.
  const clean = (m) => { let s = String(m); if (key) for (const k of new Set([key, encodeURIComponent(key)])) s = s.split(k).join('[key]'); return s.replace(/([?&]key=)[^&\s"']+/g, '$1[key]').slice(0, 160); };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 120000) : null;
  try {
    const res = await fetch(psiUrl(url, key, strategy), ctrl ? { signal: ctrl.signal } : {});
    const j = await res.json();
    if (!res.ok) return { strategy, error: clean((j && j.error && j.error.message) || 'HTTP ' + res.status), passing: res.status >= 500 }; // passing: it may work a moment later
    const out = psiFromJson(j, strategy); return out.error ? { ...out, error: clean(out.error) } : out;
  } catch (e) {
    return { strategy, error: e && e.name === 'AbortError' ? 'timeout' : clean((e && e.message) || e), passing: true };
  } finally { if (timer) clearTimeout(timer); }
}

// ---------- can the website be read at all? ----------
const CHECK_PAGE = /_cf_chl_opt|sgcaptcha|imunify360|_incapsula_resource|captcha-delivery\.com|px-captcha|sucuri_cloudproxy|<title>\s*(just a moment|attention required|checking your browser|one moment, please|access denied|security check|ddos-guard|robot challenge|bot verification|verifying)/i;
const HOST_PAGE = /cgi-sys\/suspendedpage\.cgi|<title>\s*(account suspended|account has been suspended|this account has been suspended|website suspended|site suspended|bandwidth limit exceeded)/i;
const SERVER_PAGE = /cgi-sys\/defaultwebpage\.cgi|<title>\s*(welcome to (nginx|openresty|centos)|apache2? .{0,24}default page|(apache )?http server test page|test page for the (apache|nginx|http)|iis windows|iis\d|index of \/|default web ?site page|domain default page|web server'?s default page|it works!?\s*<)/i;
const FOR_SALE = /\b(domain( name)?|\S+\.[a-z]{2,}) (is|may be) (now )?for sale\b|\bbuy this domain\b|\b(domain|website|page) is parked\b|\bparked (free|domain)\b|\bget this domain\b|\bthis domain( name)? (has )?expired\b|(?:النطاق|الدومين)\s+(?:معروض\s+)?للبيع/i;
const SOON = /^[^\p{L}\p{N}]*(launching soon|coming soon|we are coming soon|(site |website )?under (construction|maintenance)|maintenance( mode)?|opening soon|قريباً?|(الموقع )?(قيد|تحت) (الإنشاء|الانشاء|التطوير|الصيانة|التحديث)|الموقع قريباً?)[^\p{L}\p{N}]*$/iu;
/** Places where many small businesses have a page. The place is not a website of theirs. */
const PLATFORM = /(^|\.)(facebook\.com|fb\.com|fb\.me|instagram\.com|twitter\.com|x\.com|tiktok\.com|youtube\.com|youtu\.be|linkedin\.com|snapchat\.com|wa\.me|whatsapp\.com|t\.me|linktr\.ee|g\.page|goo\.gl)$|^((www|maps|search|share)\.)?google\.[a-z.]{2,7}$/i;
const visibleText = (html) => String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|template|svg|title)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<[^<>]*>/g, ' ').replace(/\s+/g, ' ');
const visibleWords = (html) => (visibleText(html).match(/[\p{L}\p{N}]+/gu) || []).length;
/** The other address a page without text of its own shows in a frame: frames of a frameset, or one iframe and nothing else. */
function framedPage(html, url) {
  const x = String(html).replace(/<!--[\s\S]*?-->/g, '').replace(/<(noscript|script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ''); const src = (tag) => [...x.matchAll(new RegExp(`<${tag}\\b[^>]*?\\bsrc\\s*=\\s*["']?([^"'\\s>]+)`, 'gi'))].map((m) => cleanUrl(m[1].replace(/&amp;/g, '&'), url)).filter(Boolean);
  if (visibleWords(html) >= 25) return null; const f = /<frameset\b/i.test(x) ? src('frame') : []; if (f.length) return f[0];
  const i = src('iframe'); return i.length === 1 && !/<(img|h1|form|table|video)\b|\bid\s*=\s*["']?(root|app|__next|__nuxt)\b/i.test(x) ? i[0] : null;
}
/** Why an answer is not the website: a refusal, an error, a check for robots, a page of the hosting company, nothing at all. null = it can be read. */
export function notTheSite(r) {
  const at = r.finalUrl || r.url; if (at && PLATFORM.test(new URL(at).host)) return `the address leads to a page on ${new URL(at).host.replace(/^www\./, '')}, not to a website of its own`;
  if (r.status === 401 && r.auth) return 'it asks for a password before it shows anything (answer 401). If visitors see that too, the protection of the unfinished website is still on, and Google cannot read a page';
  if (r.status === 503 && /maintenance mode|under maintenance|(?:تحت|قيد|أعمال|لأعمال) الصيانة/i.test(visibleText(r.body || '') + ' ' + (/<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.body || '') || ['', ''])[1])) return 'its home page says that the website is closed for maintenance (answer 503). If that is not planned, switch the maintenance mode off: Google cannot read a page meanwhile';
  if (r.status === 202 || (REFUSED.has(r.status) && r.status)) return `it refused our checker (answer ${r.status}). A firewall often does that to every robot it does not know, so this says nothing about visitors: open the website in a browser`;
  if (isDead(r.status)) return `its home page answers with an error (${r.status}). Open it in a browser: if visitors see the error too, this is the first thing to repair`;
  if (r.status !== 200) return `it answers with status ${r.status}`;
  if (!r.isHtml) return `its home page is not a web page (${r.ct || 'no content type'})`;
  if (SERVER_PAGE.test(r.body) && (visibleWords(r.body) < 700)) return 'the server shows its own first page in place of the website: the hosting is there, but no website has been put on it, or the domain is not connected to it';
  if (visibleWords(r.body) >= 250) return null;
  if (HOST_PAGE.test(r.body)) return 'the hosting company shows a page of its own in place of the website (account suspended)';
  const title = ((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(r.body) || [])[1] || '').replace(/\s+/g, ' ').trim(); const heads = [...r.body.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].map((m) => m[1].replace(/<[^<>]*>/g, ' ').replace(/\s+/g, ' ').trim());
  if (FOR_SALE.test(title + ' ' + visibleText(r.body))) return 'a page of a domain seller stands there: the domain is for sale or parked. If it is the address of the business, its registration may have ended';
  const inside = new Set([...r.body.matchAll(/<a\b[^>]*?\bhref\s*=\s*["']?([^"'\s>#]+)/gi)].map((m) => cleanUrl(m[1], at)).filter((u) => u && at && sameSite(new URL(u).host, new URL(at).host) && keyOf(u) !== keyOf(at)).map(keyOf));
  if (inside.size < 3 && [...title.split(/\s[|–—:·-]\s/), ...heads].some((x) => SOON.test(x))) return 'its home page says that the website is not open yet ("coming soon", "under construction")';
  const frame = at ? framedPage(r.body, at) : null; if (frame) return `its home page has no text of its own, it only shows ${frame} in a frame. Google reads that page at its own address, so the domain itself has nothing to show`;
  if (visibleWords(r.body) >= 120) return null;
  if (CHECK_PAGE.test(r.body)) return 'a check for robots stands in front of it ("Just a moment ..."), and our checker does not try to pass it. Open the website in a browser';
  return visibleWords(r.body) || /<(script|img|iframe|frame|video|object|embed)\b/i.test(r.body) ? null : 'its home page is empty';
}
/** Where a page sends every visitor by itself: a meta refresh (Google reads 0 seconds as a redirect), or a script on a page without text. In the shell of an app such a script
 *  belongs to the app ("your browser is too old", the log-out button). */
export function forwardOf(html, url) {
  const x = String(html || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<noscript\b[\s\S]*?<\/noscript>/gi, ''); const few = visibleWords(x) < 25; let to = null;
  for (const m of x.matchAll(/<meta\b[^>]{0,600}>/gi)) { if (!/http-equiv\s*=\s*["']?refresh/i.test(m[0])) continue; const c = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]); const r = c && /^\s*(\d+)(?:\.\d+)?\s*[;,]\s*(?:url\s*=\s*)?["']?([^"'\s]+)/i.exec(c[1] || c[2]); if (r && (+r[1] <= 1 || (few && +r[1] <= 10))) { to = r[2]; break; } }
  if (!to && few && visibleWords(x) < 15 && !/\bid\s*=\s*["']?(root|app|__next|__nuxt|q-app|svelte|main-app|react-root)\b|<app-root/i.test(x)) {
    const at = '(?:(?:window|document|self|top)\\.)?location'; const start = `(?:${at}\\.origin\\s*\\+\\s*)?`;
    const j = new RegExp(`(?:^|[^\\w.])${at}(?:\\.(?:href|pathname))?\\s*=\\s*${start}["'\`]([^"'\`$]{1,300})["'\`]|location\\.(?:replace|assign)\\(\\s*${start}["'\`]([^"'\`$]{1,300})["'\`]`, 'i').exec(x); to = j && (j[1] || j[2]);
  }
  const abs = to && cleanUrl(to.replace(/&amp;/g, '&'), url); return abs && keyOf(abs) !== keyOf(url) ? abs : null;
}

// ---------- the audit ----------
export async function runAudit(opts, env) {
  const o = { maxPages: 40, concurrency: 4, delay: 120, psi: true, psiKey: '', linkCheck: 40, ...opts };
  // Optional cancel: opts.signal (AbortSignal). Pending fetches are aborted and runAudit rejects with an AbortError.
  if (o.signal) env = { ...env, signal: o.signal };
  const stop = () => { if (o.signal && o.signal.aborted) { const e = new Error('Audit cancelled'); e.name = 'AbortError'; throw e; } };
  const log0 = env.log || (() => {});
  const log = (m) => { stop(); log0(m); };
  const started = new Date();
  const startUrl = cleanUrl(o.url);
  if (!startUrl) throw new Error('Invalid URL: ' + o.url);
  log('Opening ' + startUrl);
  // A server error or no answer can be a bad moment: such a page is asked once more, at most 10 times in one audit.
  let again = 10;
  const getPage = async (url) => {
    const r = await fetchPage(url, env); if ((r.status && r.status < 500) || again <= 0) return r;
    again--; stop(); if (o.delay) await sleep(1500); const second = await fetchPage(url, env); return second.status ? second : r;
  };
  let home = await getPage(startUrl);
  // A website without https is a finding, not a reason to give up. With an unknown authority it is not: http could then show the page of a filter.
  if (!home.status && /^https:/i.test(startUrl) && WHY[home.code] !== UNKNOWN_CA && !['ENOTFOUND', 'EAI_AGAIN'].includes(home.code)) { stop(); const plain = await getPage(startUrl.replace(/^https:/i, 'http:')); if (plain.status) home = plain; }
  stop();
  if (!home.status) throw new Error('Could not open ' + startUrl + ': ' + (home.error || 'no response'));
  for (let hop = 0; hop < 3; hop++) {
    const to = home.status === 200 && home.isHtml ? forwardOf(home.body, home.finalUrl || startUrl) : null; if (!to) break; if (PLATFORM.test(new URL(to).host)) { home = { ...home, finalUrl: to }; break; }
    const next = await getPage(to); if ((next.status !== 200 || !next.isHtml) && !sameSite(new URL(to).host, new URL(home.finalUrl || startUrl).host)) throw new Error(`Could not read ${startUrl}: its home page is empty and only sends visitors on to ${to}, which did not open. Nothing was checked, so there is no score.`);
    if (next.status !== 200 || !next.isHtml || keyOf(next.finalUrl) === keyOf(home.finalUrl)) break; home = next; // also to another website, as a redirect of the server would
  }
  // Nothing was read: a score or a "No ..." finding would be invented.
  const wall = notTheSite(home); if (wall) throw new Error(`Could not read ${startUrl}: ${wall}. Nothing was checked, so there is no score.`);
  const finalStart = home.finalUrl || startUrl;
  const fu = new URL(finalStart);
  const site = { start: startUrl, final: finalStart, origin: fu.origin, host: fu.host, https: fu.protocol === 'https:' };
  // robots.txt
  log('Reading robots.txt and sitemap');
  let rb = await fetchPage(site.origin + '/robots.txt', env); if (rb.status >= 500 || !rb.status) { stop(); if (o.delay) await sleep(1500); const twice = await fetchPage(site.origin + '/robots.txt', env); if (twice.status) rb = twice; } // one bad moment is no finding
  // Some servers send the file as text/html; it counts when it holds rules and is not a web page.
  const robotsTxt = rb.status === 200 && rb.body && (!rb.isHtml || (/^\s*user-agent\s*:/im.test(rb.body) && !/<(html|body|head|div)\b/i.test(rb.body))) ? parseRobots(rb.body) : null;
  const crawlRules = rulesFor(robotsTxt, 'seomenaengine');
  const googleRules = rulesFor(robotsTxt, 'googlebot');
  const robots = {
    found: !!robotsTxt, error: rb.status >= 500 && isDead(rb.status) ? rb.status : null, unknown: REFUSED.has(rb.status), // 4xx means "no rules" to Google, a server error stops its crawling
    blocksAll: !!robotsTxt && !robotsAllowed(googleRules, '/'),
    blocksRest: !!robotsTxt && robotsAllowed(googleRules, '/') && !robotsAllowed(googleRules, '/seomena-any-page/'), // "Allow: /$" and "Disallow: /": open is only what the file names
    aiBlocked: robotsTxt ? AI_SEARCH_BOTS.filter((b) => !robotsAllowed(rulesFor(robotsTxt, b), '/')) : [],
    trainingBlocked: robotsTxt ? AI_TRAINING_BOTS.filter((b) => !robotsAllowed(rulesFor(robotsTxt, b), '/')) : [],
    sitemapListed: false,
  };
  // The sitemaps robots.txt names, and the usual addresses when none of those answers. A short address (Sitemap: /sitemap.xml) is a slip that is easy to understand.
  const named = robotsTxt ? robotsTxt.sitemaps.map((x) => cleanUrl(x, site.origin + '/')).filter(Boolean) : []; const usual = ['/sitemap.xml', '/sitemap_index.xml', '/wp-sitemap.xml'].map((x) => site.origin + x);
  let sm = named.length ? await readSitemaps(named, false, env) : { found: false }; const namedWorks = sm.found; const wrongMap = !sm.found && (sm.gone || [])[0]; if (!sm.found) sm = await readSitemaps(usual.filter((x) => !named.includes(x)), true, env);
  robots.sitemapListed = namedWorks; if (wrongMap) robots.sitemapGone = wrongMap; // robots.txt names a sitemap, and it is not there
  const r404 = await fetchPage(site.origin + '/seomena-check-' + Math.random().toString(36).slice(2, 9), env, { timeout: 12000 });
  const soft404 = r404.status === 200 && !/noindex/i.test(r404.xrobots || '') && !/<meta[^>]+name=["']?(robots|googlebot)[^>]+noindex/i.test(r404.body || '');
  const llms = await fetchPage(site.origin + '/llms.txt', env, { timeout: 12000 });
  let hostChecks = null;
  if (env.runtime === 'node') hostChecks = await checkHosts(fu, env, home.body);

  // crawl
  const toSite = (s) => { const x = new URL(s); if (sameSite(x.host, site.host)) { x.host = site.host; x.protocol = fu.protocol; } return x.toString(); };
  const closedToUs = new Set(); const okToCrawl = (s, fromSitemap) => {
    let x; try { x = new URL(s); } catch (e) { return false; }
    if (!sameSite(x.host, site.host)) return false;
    if (SKIP_EXT.test(x.pathname) || SKIP_PATH.test(x.pathname)) return false;
    if (!fromSitemap && x.search && !ownPage(x)) return false;
    if (robotsAllowed(crawlRules, x.pathname + x.search)) return true;
    if (robotsAllowed(googleRules, x.pathname + x.search)) closedToUs.add(x.toString()); return false;
  };
  const pages = []; const seen = new Set([keyOf(finalStart)]); const inFile = new Map(); for (const [s, file] of sm.from) { try { inFile.set(keyOf(toSite(s)), file); } catch (e) { /* no address */ } } const waiting = createTurns({ fileOf: (u) => inFile.get(keyOf(u)) || '', turns: o.turns !== false });
  let sitemapAdded = false; let skipped = 0; const finals = new Set();
  while ((!pages.length || waiting.size) && pages.length < o.maxPages) {
    const batch = []; if (!pages.length) batch.push(finalStart); else while (waiting.size && batch.length < Math.min(o.concurrency, o.maxPages - pages.length)) batch.push(waiting.next());
    log('Crawling ' + (pages.length + 1) + '–' + (pages.length + batch.length) + ' of up to ' + o.maxPages);
    const fetched = await Promise.all(batch.map(async (url) => [url, url === finalStart ? home : await getPage(url)]));
    const results = [];
    stop();
    for (const [url, r] of fetched) {
      const pg = { url, depth: null, final: r.finalUrl, status: r.status, ms: r.ms, bytes: r.bytes || 0, redirected: url === finalStart ? false : r.redirected || r.finalUrl !== url, isHtml: r.isHtml };
      if (r.error) pg.error = r.error;
      if (!sameSite(new URL(r.finalUrl).host, site.host)) pg.offsite = true;
      const fk = keyOf(r.finalUrl);
      if (finals.has(fk)) pg.dupOf = r.finalUrl; // a page we already have, also when a redirect led to it first
      else if (r.status === 200 && r.isHtml && CHECK_PAGE.test(r.body) && visibleWords(r.body) < 120) { pg.status = 403; pg.isHtml = false; } // a check for robots in place of the page
      else if (r.isHtml && r.body && r.status < 400 && !pg.offsite) {
        finals.add(fk); seen.add(fk);
        try { Object.assign(pg, extractPage(env.parse(wholePage(r.body)), r.finalUrl, r, site)); } catch (e) { pg.parseError = String(e.message || e).slice(0, 100); }
      }
      results.push(pg);
    }
    for (const pg of results) {
      pages.push(pg);
      for (const l of pg._internal || []) {
        const t = toSite(l); const k = keyOf(t);
        if (seen.has(k)) continue;
        seen.add(k);
        // The contact page is read right after the home page: phone, WhatsApp and map often stand only there.
        if (okToCrawl(t, false)) waiting.add(t, CONTACT_PATH.test(safeDecode(new URL(t).pathname))); else if (!SKIP_EXT.test(new URL(t).pathname)) skipped++;
      }
    }
    if (!sitemapAdded) {
      sitemapAdded = true;
      for (const s of sm.urls) { const t = toSite(s); const k = keyOf(t); if (!seen.has(k) && okToCrawl(t, true)) { seen.add(k); waiting.add(t); } }
    }
    if (o.delay) await sleep(o.delay);
  }
  // How many clicks a page is away from the home page: the shortest way over the links we read, whatever the order of reading was.
  const clicks = new Map([[keyOf(finalStart), 0]]); const read = new Map(pages.map((pg) => [keyOf(pg.url), pg]));
  for (let layer = pages.slice(0, 1); layer.length;) { const next = []; for (const pg of layer) for (const l of pg._internal || []) { const k = keyOf(toSite(l)); if (clicks.has(k)) continue; clicks.set(k, clicks.get(keyOf(pg.url)) + 1); if (read.has(k)) next.push(read.get(k)); } layer = next; }
  for (const pg of pages) pg.depth = clicks.get(keyOf(pg.url)) ?? null;

  // link check: internal links we did not crawl
  log('Checking internal links');
  const status = new Map();
  for (const pg of pages) { status.set(pg.url, pg); if (!status.has(keyOf(pg.url))) status.set(keyOf(pg.url), pg); }
  const targets = []; const linkedFrom = new Map();
  collect: for (const pg of pages) for (const l of pg._internal || []) {
    if (targets.length >= o.linkCheck) break collect;
    const t = toSite(l);
    if (status.has(t) || status.has(keyOf(t)) || targets.includes(t)) continue;
    const x = new URL(t); if (SKIP_EXT.test(x.pathname) || SKIP_PATH.test(x.pathname) || !robotsAllowed(crawlRules, x.pathname + x.search)) continue;
    targets.push(t); linkedFrom.set(t, pg.url);
  }
  const checked = [];
  for (let i = 0; i < targets.length; i += o.concurrency) {
    stop();
    const part = await Promise.all(targets.slice(i, i + o.concurrency).map(async (t) => {
      let r = await fetchPage(t, env, { method: 'HEAD', timeout: 12000 });
      // Some servers answer HEAD with an error although the page opens, so an error is asked again the way a browser asks.
      if (r.status === 0 || r.status >= 400) { const g = await fetchPage(t, env, { timeout: 15000, from: linkedFrom.get(t) }); if (g.status || !r.status) r = g; }
      return { url: t, status: r.status, redirected: r.redirected || (r.finalUrl && r.finalUrl !== t), final: r.finalUrl, error: r.error };
    }));
    part.forEach((c) => { checked.push(c); status.set(c.url, c); });
  }
  // An address that only canonical tags name: is there a page at all?
  const unread = [...new Set(pages.filter((pg) => pg.canonical && sameSite(new URL(pg.canonical).host, site.host)).map((pg) => toSite(pg.canonical)))].filter((t) => !status.has(t) && !status.has(keyOf(t)) && okToCrawl(t, true)).slice(0, 10);
  for (let i = 0; i < unread.length; i += o.concurrency) { stop(); await Promise.all(unread.slice(i, i + o.concurrency).map(async (t) => { const g = await fetchPage(t, env, { timeout: 15000 }); status.set(t, { url: t, status: g.status, final: g.finalUrl }); })); }
  for (const pg of pages) if (pg.canonical && sameSite(new URL(pg.canonical).host, site.host)) { const t = toSite(pg.canonical); const s = status.get(t) || status.get(keyOf(t)); if (s && isDead(s.status)) pg.canonicalDead = true; }
  const broken = []; const brokenSeen = new Set(); const viaRedirect = new Set(); const slashless = (x) => x.replace(/\/+(?=$|\?)/, '');
  for (const pg of pages) for (const l of pg._internal || []) {
    const t = toSite(l); const s = status.get(t) || status.get(keyOf(t));
    if (!s) continue;
    if (isDead(s.status) && !brokenSeen.has(t)) { brokenSeen.add(t); broken.push({ to: t, status: s.status, from: pg.url }); }
    // Only a hop we saw, to another address: a slash at the end or the spelling of Arabic letters is not worth a finding.
    else if (s.status && s.status < 400 && status.get(t) && s.redirected && (!s.final || slashless(samePath(s.final)) !== slashless(samePath(t)))) viaRedirect.add(t);
  }

  // An Arabic version the website names (a button, a language tag, the sitemap, an Arabic address) and that was not read. Up to three addresses are asked for; one on
  // another website is taken as it stands. One that answers with an error, or leads back to a page that was read, is none.
  const readKeys = new Set(pages.flatMap((pg) => [keyOf(pg.url), keyOf(pg.final || pg.url)])); let arabicUnread = null; let tried = 0;
  for (const u of new Set([...pages.flatMap((pg) => pg._ways || []), ...sm.arabic, ...sm.urls].filter((x) => { try { return !!new URL(x); } catch (e) { return false; } }))) {
    if (arabicUnread) break; const own = sameSite(new URL(u).host, site.host); const t = own ? toSite(u) : u; if (readKeys.has(keyOf(t)) || (sm.urls.includes(u) && !arabicWay(u))) continue; if (!own) { arabicUnread = t; break; }
    let s = status.get(t) || status.get(keyOf(t)); if (!s) { if (tried >= 3 || !okToCrawl(t, true)) continue; tried++; stop(); const g = await fetchPage(t, env, { timeout: 15000 }); s = { url: t, status: g.status, final: g.finalUrl }; status.set(t, s); }
    if (!isDead(s.status) && !(s.final && keyOf(s.final) !== keyOf(t) && readKeys.has(keyOf(s.final)))) arabicUnread = t;
  }

  // Pictures and files the pages show, link to or name for sharing: at most 40 are asked for, linked files and the home page first.
  const files = new Map(); const wantFile = (u, pg) => { try { const x = new URL(u); x.search = ''; const t = toSite(x.toString()); if (files.size < 40 && sameSite(new URL(t).host, site.host) && FILE_LINK.test(new URL(t).pathname) && robotsAllowed(crawlRules, new URL(t).pathname) && !files.has(t)) files.set(t, pg.url); } catch (e) { /* no address */ } };
  for (const pick of [(pg) => pg._files, (pg) => (pg === pages[0] ? pg._imgs : []), (pg) => pg._share, (pg) => pg._imgs]) for (const pg of pages) for (const u of pick(pg) || []) wantFile(u, pg);
  const goneFiles = []; const fileList = [...files]; if (fileList.length) log('Checking pictures and files');
  for (let i = 0; i < fileList.length; i += o.concurrency) {
    stop(); await Promise.all(fileList.slice(i, i + o.concurrency).map(async ([t, from]) => { let r = await fetchPage(t, env, { method: 'HEAD', timeout: 12000 }); if (r.status >= 400) { const g = await fetchPage(t, env, { timeout: 15000, from }); if (g.status) r = g; } if (isDead(r.status) || (r.status === 200 && r.isHtml && soft404)) goneFiles.push({ to: t, status: r.status, from }); }));
  }

  // Slow answers are asked a second time, one page after the other, before they are called slow. Several pages at once can slow a small
  // server down, and a page that was not in the website's cache is slow only once. Seen on 25 and 26 Dec 2026: the same pages of one
  // clinic took 0.1 s from the cache on one day and 2.2 s without it on the next. At most five pages are asked again.
  let slowAgain = null; const timed = readPages(pages).pages; const slowNow = middleTime(timed.map((pg) => pg.ms)); // the same pages the rule counts
  if (slowNow != null && slowNow > SLOW_MS) {
    log('Asking slow pages a second time'); const times = []; const urls = [];
    for (const pg of timed.filter((p) => p.ms > SLOW_MS && p.status === 200).slice(0, SLOW_PAGES)) { stop(); if (o.delay) await sleep(o.delay); const r = await fetchPage(pg.url, env, { timeout: 20000 }); if (r.status === 200) { times.push(r.ms); urls.push(pg.url); } }
    slowAgain = { times, urls };
  }

  // speed
  let psi = null;
  if (o.psi) { log('Running PageSpeed (mobile) — can take up to a minute'); psi = await pageSpeed(finalStart, o.psiKey, 'mobile', { again: true, wait: o.delay ? 5000 : 0, onAgain: (why) => log(`PageSpeed gave no answer (${why}), asking once more`) }); }

  const hostsOf = sm.urls.map((u) => { try { return new URL(u).host; } catch (e) { return ''; } }).filter(Boolean); const awayMap = hostsOf.length && !hostsOf.some((h) => sameSite(h, site.host)) ? hostsOf[0] : null; // a sitemap made for the old domain or for the copy for tests
  stop();
  const R = {
    engine: 'SEO MENA Engine', version: VERSION, runtime: env.runtime, startedAt: started.toISOString(), durationSec: Math.round((Date.now() - started.getTime()) / 1000),
    site, robots, sitemap: { found: sm.found, files: sm.files, urls: new Set(sm.urls.map((u) => { try { return keyOf(toSite(u)); } catch (e) { return u; } })).size, hreflang: sm.hreflang, away: awayMap }, soft404, llms: llms.status === 200 && !llms.isHtml,
    hostChecks, crawl: { maxPages: o.maxPages, fetched: pages.length, skipped, complete: !waiting.size, turns: o.turns !== false, closedToUs: closedToUs.size }, closedToUs: [...closedToUs].slice(0, 50), linkCheck: { checked: checked.length, broken, redirectLinks: viaRedirect.size, redirects: [...viaRedirect].slice(0, 5), all: targets.length < o.linkCheck }, files: { checked: fileList.length, gone: goneFiles }, arabicUnread, psi, slowAgain,
  };
  // pages in the sitemap that no crawled page links to (only reliable when the whole site was crawled)
  // A page's link to itself (a share button, "back to top") leads nobody to it. 26 Dec 2026: two pages of a sitemap that only they themselves linked to counted as linked.
  const linked = new Set(pages.flatMap((pg) => { const self = new Set([stemOf(keyOf(pg.url)), stemOf(keyOf(pg.final || pg.url))]); return (pg._internal || []).map((l) => keyOf(toSite(l))).filter((k) => !self.has(stemOf(k))); }));
  // A home page with almost no links has a menu made by JavaScript, which this crawler does not run: then nothing can be said.
  const menuSeen = pages.length > 0 && (pages[0].intLinks || 0) >= 3;
  // /about, /about/, /about.html and /about/index.html are one page: it is linked when one of its addresses is. A page that does not open is reported as an error.
  const linkedStems = new Set([...linked].map(stemOf)); const opened = new Set(pages.filter((pg) => pg.isHtml && pg.status >= 200 && pg.status < 400).flatMap((pg) => [keyOf(pg.url), keyOf(pg.final || pg.url)])); const otherName = new Map(pages.map((pg) => [keyOf(pg.url), pg.canonical ? stemOf(keyOf(pg.canonical)) : null])); const leadsTo = new Map(pages.map((pg) => [keyOf(pg.url), stemOf(keyOf(pg.final || pg.url))]));
  R.orphans = !waiting.size && menuSeen ? sm.urls.map(toSite).filter((u) => { const k = keyOf(u); return sameSite(new URL(u).host, site.host) && k !== keyOf(finalStart) && opened.has(k) && !linkedStems.has(stemOf(k)) && !linkedStems.has(leadsTo.get(k)) && leadsTo.get(k) !== stemOf(keyOf(finalStart)) && !(otherName.get(k) && linkedStems.has(otherName.get(k))); }) : [];
  // A blog overview that links to nothing but the menu fills its list with JavaScript: whether it links to a page with text of its own cannot be seen from here.
  const onHome = new Set([finalStart, ...((pages[0] || {})._internal || [])].map((l) => stemOf(keyOf(toSite(l))))); const byKey = new Map(pages.map((pg) => [keyOf(pg.url), pg]));
  const orphansFirst = R.orphans.length; // pages left out below because a list may lead to them are still unlinked as far as we read: the number told is then the least (26 Dec 2026: "1" where three stood)
  if (R.orphans.length && pages.some((pg) => LIST_PAGE.test(safeDecode(pg.url) + ' ' + (pg.title || '')) && (pg._internal || []).every((l) => { const k = stemOf(keyOf(toSite(l))); return onHome.has(k) || k === stemOf(keyOf(pg.url)); }))) R.orphans = R.orphans.filter((u) => { const pg = byKey.get(keyOf(u)) || {}; return (pg.words || 0) < 120 && !(pg.schema || []).some((t) => ARTICLE_TYPES.includes(t)); });
  R.orphans = R.orphans.filter((u) => !ARCHIVE.test(safeDecode(u)) && !isUtilityPage(u, (byKey.get(keyOf(u)) || {}).title)).slice(0, 50); // lists a system makes by itself, legal pages, the page after a form
  R.orphansLeast = R.orphans.length < orphansFirst;
  // Pages the website links to or lists, and robots.txt closes to Google.
  const wanted = new Set([...sm.urls.map(toSite), ...pages.flatMap((pg) => (pg._internal || []).map(toSite))].filter((u) => !SKIP_EXT.test(new URL(u).pathname))); R.closedPages = [];
  if (robotsTxt) for (const u of wanted) { const x = new URL(u); if (!sameSite(x.host, site.host) || SKIP_EXT.test(x.pathname) || SKIP_PATH.test(x.pathname) || (x.search && !ownPage(x)) || ARCHIVE.test(safeDecode(x.pathname) + x.search) || PRIVATE.test(x.pathname) || isUtilityPage(u)) continue; if (!robotsAllowed(googleRules, x.pathname + x.search)) R.closedPages.push(u); }
  const inMap = new Set(sm.urls.map((x) => keyOf(toSite(x)))); R.closedShare = wanted.size ? R.closedPages.length / wanted.size : 0; R.closedListed = R.closedPages.filter((u) => inMap.has(keyOf(u))).length; R.closedCount = R.closedPages.length; R.closedPages = R.closedPages.slice(0, 50);
  // scripts, styles and images that robots.txt hides from Google
  const blockedRes = new Set();
  for (const pg of pages) for (const r of pg._res || []) if (!robotsAllowed(googleRules, r) && !/^\/cdn-cgi\//.test(r)) blockedRes.add(r.split('?')[0]); // Cloudflare's own helpers change nothing on the page
  R.blockedCount = blockedRes.size; R.blockedResources = [...blockedRes].slice(0, 30);
  for (const pg of pages) pg.inSitemap = inMap.has(keyOf(pg.url)) || inMap.has(keyOf(pg.final || pg.url));
  R.entity = entityFrom(pages, site.host);
  R.pages = pages.map((pg) => Object.fromEntries(Object.entries(pg).filter(([k]) => k[0] !== '_')));
  analyze(R, pages);
  log('Done');
  return R;
}

async function checkHosts(fu, env, homeHtml = '') {
  const out = {}; const titleOf = (h) => ((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(h || '') || [])[1] || '').replace(/\s+/g, ' ').trim();
  if (fu.protocol === 'https:') {
    let r = await fetchPage('http://' + fu.host + '/', env, { manual: true, timeout: 12000 }); const plainHop = (x) => x.status >= 300 && x.status < 400 && /^(http:|\/)/i.test(x.location || '');
    for (let hop = 0; hop < 4 && plainHop(r); hop++) { const to = cleanUrl(r.location, r.url); if (!to || !/^http:/i.test(to) || keyOf(to) === keyOf(r.url)) break; r = await fetchPage(to, env, { manual: true, timeout: 12000 }); } // http → http with the language → https
    out.httpStatus = r.status; out.httpRedirects = r.status >= 300 && r.status < 400 && /^https:/i.test(r.location || '');
    out.httpOpens = (r.status >= 200 && r.status < 300) || (r.status >= 300 && r.status < 400 && /^http:/i.test(r.location || '')); // a refusal says nothing about the redirect
  } else {
    const s = await fetchPage('https://' + fu.host + '/', env, { manual: true, timeout: 12000 });
    out.httpsWorks = s.status > 0 && s.status < 500 && !(s.status >= 300 && s.status < 400 && /^http:/i.test(s.location || '')); // a refusal (403) also needs a certificate that works
  }
  const alt = fu.host.startsWith('www.') ? fu.host.slice(4) : 'www.' + fu.host; if (!fu.host.startsWith('www.') && siteName(fu.host) !== fu.host.toLowerCase()) return out; // clinic.wordpress.com needs no www.clinic.wordpress.com
  const r2 = await fetchPage(fu.protocol + '//' + alt + '/', env, { manual: true, timeout: 12000 });
  out.altHost = alt; out.altStatus = r2.status; out.altRedirects = r2.status >= 300 && r2.status < 400;
  out.altWarning = fu.protocol === 'https:' && ['ERR_TLS_CERT_ALTNAME_INVALID', 'CERT_HAS_EXPIRED'].includes(r2.code); // a browser stops at a warning page there
  // The other host counts only when it shows the same website, not the parking page of the hosting company.
  out.altSame = !titleOf(r2.body) || !titleOf(homeHtml) || titleOf(r2.body) === titleOf(homeHtml);
  const canon = /<link[^>]+rel=["']?canonical[^>]*>/i.exec(r2.body || ''); const to = canon ? cleanUrl(((/href=["']?([^"'\s>]+)/i.exec(canon[0]) || [])[1] || ''), fu.protocol + '//' + alt + '/') : null;
  out.altCanonical = to ? (new URL(to).host.toLowerCase() === fu.host.toLowerCase() ? 'main' : 'other') : 'none';
  return out;
}

/** Does a field of the markup say anything? "", [""] and { "@type": "PostalAddress" } say nothing; a reference ({ "@id": … }) does. */
const filled = (v) => (v == null ? false : Array.isArray(v) ? v.some(filled) : typeof v === 'object' ? Object.keys(v).some((k) => k !== '@type' && k !== '@context' && filled(v[k])) : String(v).trim() !== '');
function entityFrom(pages, siteHost = '') {
  const byId = new Map(); const all = [];
  for (const o of pages.flatMap((p) => (p._objs || []).filter((x) => !(p._foreign && p._foreign.has(x))))) { const id = typeof o['@id'] === 'string' ? o['@id'] : ''; const had = id && byId.get(id); if (!had) { const c = { ...o }; all.push(c); if (id) byId.set(id, c); continue; } for (const k of Object.keys(o)) if (k === '@type') had[k] = [...new Set([].concat(had[k] || [], o[k]))]; else if (had[k] == null || had[k] === '') had[k] = o[k]; }
  // A review or a service can name the business with nothing but its name: the most complete block counts, before others the one that gives this website as its address.
  const ownUrl = (o) => { try { return typeof o.url === 'string' && sameSite(new URL(o.url).host, siteHost); } catch (x) { return false; } };
  const full = (o) => ['name', 'address', 'telephone', 'openingHours', 'openingHoursSpecification', 'geo', 'url', 'sameAs'].filter((k) => filled(o[k])).length + (filled(o.address) ? 3 : 0) + (ownUrl(o) ? 2 : 0);
  const best = (f) => all.filter((o) => typesOf(o).some(f)).sort((a, b) => full(b) - full(a))[0];
  const local = best(isLocalType); const org = best((t) => ORG_TYPES.has(t));
  const e = local || org;
  // One business, told in several blocks without a common @id: the same name on every one of them.
  const nameOf = (o) => String(typeof o.name === 'string' ? o.name : '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/(?<!\p{L})(?:dr|doctor|the|clinics?|cent(?:er|re))(?!\p{L})/gu, ' ').replace(/\s+/g, ' ').trim(); const isBusiness = (o) => typesOf(o).some((t) => isLocalType(t) || ORG_TYPES.has(t));
  // The doctor and the clinic can stand beside each other as two entries: the same phone number or street says that it is one place.
  const linesOf = (o) => [].concat(o.telephone || []).flatMap((x) => String(x).split(/[/,;|]| or | - /)).map((x) => x.replace(/\D/g, '').slice(-8)).filter((x) => x.length >= 7); const streetOf = (o) => { const a = [].concat(o.address || [])[0]; return String((a && typeof a === 'object' ? a.streetAddress : a) || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/(?<!\p{L})st(?!\p{L})/gu, 'street').replace(/(?<!\p{L})(?:bldg|bld)(?!\p{L})/gu, 'building').trim(); };
  const onePlace = (o) => (nameOf(e).length > 2 && nameOf(o) === nameOf(e)) || linesOf(o).some((x) => linesOf(e).includes(x)) || (streetOf(e).length >= 8 && streetOf(o) === streetOf(e));
  if (e) for (const o of [...all, ...pages.flatMap((p) => p._slips || [])]) if (o !== e && isBusiness(o) && onePlace(o)) for (const k of Object.keys(o)) if (k !== '@type' && !filled(e[k])) e[k] = o[k];
  const place = e && typeof e.location === 'object' && e.location ? { ...e.location, ...(byId.get(e.location['@id']) || {}) } : {}; for (const k of ['address', 'telephone', 'geo', 'openingHours', 'openingHoursSpecification']) if (e && !filled(e[k]) && filled(place[k])) e[k] = place[k]; // the place can stand beside the business
  // Microdata in the page counts as business markup too; its fields are not read.
  const micro = pages.flatMap((p) => p._micro || []).filter((t) => isLocalType(t) || ORG_TYPES.has(t));
  if (!e && pages.some((p) => (p._slips || []).some(isBusiness))) return { found: true, broken: true, local: pages.some((p) => (p._slips || []).some((o) => typesOf(o).some(isLocalType))), types: [] }; // told once, as code with an error
  if (!e) return micro.length ? { found: true, microdata: true, local: micro.some(isLocalType), types: [...new Set(micro)] } : { found: false };
  const zero = (g) => !!g && typeof g === 'object' && !Array.isArray(g) && +g.latitude === 0 && +g.longitude === 0; const has = (k) => filled(e[k]) && !zero(e[k]); const at = [].concat(e.address || [])[0]; const locality = at && typeof at === 'object' ? [at.addressLocality, at.addressRegion].find((x) => typeof x === 'string' && x.trim()) || '' : '';
  const sameAs = all.concat(pages.flatMap((p) => p._slips || [])).flatMap((o) => (Array.isArray(o.sameAs) ? o.sameAs : o.sameAs ? [o.sameAs] : [])).filter((u) => { try { return !sameSite(new URL(String(u)).host, siteHost); } catch (x) { return false; } }); // a link to the website itself is no profile
  return {
    found: true, local: !!local || micro.some(isLocalType), types: [...new Set([...typesOf(e), ...micro.filter(isLocalType)])], named: has('name') || has('legalName'), name: typeof e.name === 'string' ? e.name.slice(0, 80) : '',
    telephone: has('telephone'), address: has('address'), geo: has('geo'), hours: has('openingHours') || has('openingHoursSpecification'),
    locality: String(locality).slice(0, 60), image: has('image') || has('logo'), url: has('url'), priceRange: has('priceRange'), sameAs: [...new Set(sameAs)].length,
  };
}

// ---------- rules ----------
// Level, trigger and text of every rule follow research/RULES-EVIDENCE.md (sources read on 23 Dec 2026). A rule without a source that
// ties it to search or AI answers is "info": it is shown and takes no points. {x} is filled from the audit.
export const RULES = {
  // technical
  not_https: ['tech', 'critical', 'site', 2, 'Site is not served over HTTPS', 'الموقع لا يعمل عبر HTTPS (اتصال غير آمن)', 'Install an SSL certificate and redirect all http:// addresses to https://. Chrome asks visitors before it opens a public site without HTTPS.', 'فعّلوا شهادة SSL وحوّلوا جميع روابط http إلى https. يسأل متصفح كروم الزائر قبل فتح أي موقع عام بدون HTTPS.'],
  http_no_redirect: ['tech', 'medium', 'site', 1, 'The http:// version does not redirect to https://', 'نسخة http لا تتحول تلقائياً إلى https', 'Add a permanent 301 redirect from http to https.', 'أضيفوا تحويلاً دائماً 301 من http إلى https.'],
  host_certificate: ['tech', 'medium', 'site', 1, 'A security warning appears at {x}', 'يظهر تحذير أمني عند فتح {x}', 'The security certificate is not valid for this form of the address, so browsers stop visitors with a warning. Ask the hosting company to include it in the certificate and to redirect it to {y}.', 'شهادة الأمان غير صالحة لهذا الشكل من العنوان، فيوقف المتصفح الزائر بتحذير. اطلبوا من شركة الاستضافة إضافته إلى الشهادة وتحويله إلى {y}.'],
  host_duplicate: ['tech', 'low', 'site', 1, 'Both {x} and {y} open the site (duplicate versions)', 'الموقع يفتح بنسختين ({x} و{y}) مما يكرر المحتوى', 'Redirect one version to the other with a 301 and use one version in all links.', 'حوّلوا إحدى النسختين إلى الأخرى بتحويل 301 واستخدموا نسخة واحدة في كل الروابط.'],
  robots_missing: ['tech', 'info', 'site', 1, 'No robots.txt file (optional)', 'لا يوجد ملف robots.txt (اختياري)', 'Optional. Without it Google may read the whole site. The file is a good place to name the sitemap.', 'اختياري. بدونه يمكن لجوجل قراءة الموقع كله. يفيد في ذكر رابط ملف sitemap.'],
  robots_error: ['tech', 'high', 'site', 2, 'robots.txt answers with a server error ({x})', 'ملف robots.txt يعطي خطأ من الخادم ({x})', 'Make robots.txt answer with status 200, or 404 if you have none. After a server error Google stops crawling the site for the first 12 hours, then uses its last copy for up to 30 days.', 'اجعلوا ملف robots.txt يعطي الحالة 200، أو 404 إذا لم يكن لديكم ملف. عند خطأ الخادم توقف جوجل الزحف إلى الموقع أول 12 ساعة، ثم تعتمد آخر نسخة لديها لمدة تصل إلى 30 يوماً.'],
  robots_blocks_all: ['tech', 'critical', 'site', 1, 'robots.txt stops Google from reading the whole site', 'ملف robots.txt يمنع جوجل من قراءة الموقع بالكامل', 'Remove "Disallow: /" for Googlebot and all user agents.', 'احذفوا السطر Disallow: / الخاص بجوجل وبقية الزواحف.'],
  robots_blocks_pages: ['tech', 'high', 'site', 1, 'robots.txt stops Google from reading pages that the website links to or lists ({x})', 'ملف robots.txt يمنع جوجل من قراءة صفحات يربط بها الموقع أو يذكرها في ملف sitemap ({x})', 'Take out the Disallow line that covers these pages. If they should stay closed, take them out of the menu and the sitemap.', 'احذفوا سطر Disallow الذي يشمل هذه الصفحات. وإذا كان يجب أن تبقى مغلقة فاحذفوها من القائمة ومن ملف sitemap.'],
  sitemap_missing: ['tech', 'low', 'site', 1, 'No sitemap (the list of pages for search engines) at the usual addresses', 'لم نجد ملف sitemap (قائمة صفحات الموقع لمحركات البحث)', 'Create sitemap.xml (e.g. with your SEO plugin) and send it in Google Search Console. Google calls it optional for a well-linked site of up to about 500 pages; it helps most on a new site.', 'أنشئوا ملف sitemap.xml (مثلاً عبر إضافة السيو) وأرسلوه في Google Search Console. تعتبره جوجل اختيارياً لموقع مترابط جيداً لا يزيد على 500 صفحة تقريباً، وهو أكثر فائدة للمواقع الجديدة.'],
  sitemap_not_in_robots: ['tech', 'low', 'site', 1, 'The sitemap is not listed in robots.txt', 'ملف sitemap غير مذكور في ملف robots.txt', 'Recommended: add a "Sitemap: https://…/sitemap.xml" line to robots.txt. Google does not need it if you sent the sitemap in Search Console.', 'يُنصح بإضافة سطر Sitemap مع رابط الملف إلى robots.txt. لا تحتاجه جوجل إذا أرسلتم الملف في Search Console.'],
  soft_404: ['tech', 'low', 'site', 2, 'Missing pages return status 200 instead of 404 (soft 404)', 'الصفحات غير الموجودة تعطي حالة 200 بدل 404', 'Make the server return a real 404 status for unknown addresses. Until then, broken links on this site cannot be found reliably.', 'اجعلوا الخادم يعيد حالة 404 حقيقية للروابط غير الموجودة. وحتى ذلك الحين لا يمكن كشف الروابط المعطلة في هذا الموقع بدقة.'],
  js_only: ['tech', 'medium', 'page', 3, 'Pages that are empty until JavaScript runs', 'صفحات فارغة إلى أن يعمل جافاسكربت', 'Google runs JavaScript; in published tests the robots of ChatGPT, Claude and Perplexity did not, and saw an empty page. Ask the developer for server-side rendering or pre-rendering. Our checker reads what the server sends, so the content of these pages was not checked.', 'تشغّل جوجل جافاسكربت، أما زواحف ChatGPT وClaude وPerplexity فلم تشغّله في الاختبارات المنشورة ورأت صفحة فارغة. اطلبوا من المطور تجهيز الصفحة على الخادم (SSR أو pre-rendering). تقرأ أداتنا ما يرسله الخادم، لذلك لم يُفحص محتوى هذه الصفحات.'],
  pages_error: ['tech', 'high', 'page', 1, 'Pages that show an error instead of their content', 'صفحات تفتح على رسالة خطأ بدل المحتوى', 'Repair these addresses or forward them to a page that works, then correct the links and the sitemap that name them.', 'أصلحوا هذه الروابط أو وجّهوها إلى صفحة تعمل، ثم عدّلوا الروابط الأخرى وملف sitemap الذي يذكرها.'],
  pages_unchecked: ['tech', 'info', 'page', 1, 'Pages we could not check: the site refused our checker, closes them to it in robots.txt, or did not answer', 'صفحات لم نتمكن من فحصها: رفض الموقع أداة الفحص، أو أغلقها أمامها في ملف robots.txt، أو لم يستجب', 'This is not counted as a problem. Open them in a browser: if they work, there is nothing to fix.', 'لا تُحسب مشكلة. افتحوها في المتصفح، فإذا كانت تعمل فلا شيء يحتاج إلى إصلاح.'],
  broken_links: ['tech', 'medium', 'site', 1, 'Internal links to pages that do not open ({x})', 'روابط داخلية إلى صفحات لا تفتح ({y})', 'Correct these links or remove them. If the page that holds them came with the template, it is better deleted.', 'عدّلوا هذه الروابط أو احذفوها. وإذا كانت الصفحة التي تحملها باقية من القالب فالأفضل حذفها.'],
  redirect_links: ['tech', 'low', 'site', 1, 'Internal links that pass through redirects ({x})', 'روابط داخلية تمر عبر تحويلات ({y})', 'Link straight to the final address.', 'اربطوا مباشرة بالعنوان النهائي للصفحة.'],
  noindex: ['tech', 'info', 'page', 1, 'Pages hidden from Google with noindex: is that on purpose?', 'صفحات مخفية عن جوجل بوسم noindex: هل هذا مقصود؟', 'Nothing to do if they should stay hidden (thank-you, cart, login pages). Remove noindex from every page that customers should find.', 'لا حاجة لأي إجراء إذا كان إخفاؤها مقصوداً (صفحات الشكر والسلة وتسجيل الدخول). احذفوا noindex من كل صفحة يجب أن يجدها العملاء.'],
  canonical_missing: ['tech', 'low', 'page', 1, 'Pages without a canonical tag', 'صفحات بدون وسم canonical', 'Recommended: add a canonical tag that points to the page itself.', 'يُنصح بإضافة وسم canonical يشير إلى الصفحة نفسها.'],
  canonical_cross: ['tech', 'high', 'page', 1, 'Canonical tag points to another website', 'وسم canonical يشير إلى موقع آخر', "Point canonical tags to this site's own addresses. A wrong one can make Google show the other address instead.", 'اجعلوا وسم canonical يشير إلى روابط موقعكم نفسه. الوسم الخاطئ قد يجعل جوجل تعرض العنوان الآخر بدلاً منه.'],
  canonical_other: ['tech', 'high', 'page', 1, 'Pages that tell Google to show another page in their place: {x}', 'صفحات تطلب من جوجل عرض صفحة أخرى بدلاً منها: {y}', 'The canonical tag of these pages names another page as the original, although the content is different. Google may leave them out of its results. Let the tag of every page name the address of the page itself.', 'وسم canonical في هذه الصفحات يشير إلى صفحة أخرى على أنها الأصل مع أن المحتوى مختلف، وقد لا تعرضها جوجل في نتائجها. اجعلوا الوسم في كل صفحة يشير إلى رابط الصفحة نفسها.'],
  canonical_redirect: ['tech', 'low', 'page', 1, 'Canonical tags name {x}, which redirects to {y}', 'وسم canonical يذكر العنوان {x} الذي يتحول إلى {y}', 'Write the address that opens without a redirect ({y}) in the canonical tags. Google asks for the same address in tags, links, redirects and sitemap.', 'اكتبوا في وسم canonical العنوان الذي يفتح دون تحويل ({y}). تطلب جوجل استخدام العنوان نفسه في الوسوم والروابط والتحويلات وملف sitemap.'],
  address_twice: ['tech', 'low', 'page', 1, 'The same page is in use at two addresses', 'الصفحة نفسها مستخدمة بعنوانين مختلفين', 'Choose one address for each page and use it in all links, in the sitemap and in the canonical tag, as Google asks.', 'اختاروا عنواناً واحداً لكل صفحة واستخدموه في كل الروابط وفي ملف sitemap وفي وسم canonical كما تطلب جوجل.'],
  slow_server: ['tech', 'low', 'site', 2, 'Pages answer slowly ({x} seconds for the middle one of {n}, measured from our computer)', 'الصفحات تستجيب ببطء ({x} ثانية للصفحة الوسطى من {n}، مقاسة من جهازنا)', 'Turn on caching and remove heavy plugins, then measure again.', 'فعّلوا التخزين المؤقت (Cache) واحذفوا الإضافات الثقيلة، ثم أعيدوا القياس.'],
  mixed_content: ['tech', 'medium', 'page', 1, 'Insecure http:// files inside https pages', 'ملفات بروابط http غير آمنة داخل صفحات https', 'Load every image, script and style over https. Browsers block insecure scripts, styles and frames.', 'حمّلوا كل الصور والملفات عبر https. تمنع المتصفحات السكربتات وملفات التنسيق والإطارات غير الآمنة.'],
  no_viewport: ['tech', 'high', 'page', 1, 'Pages missing the mobile viewport tag', 'صفحات بدون وسم viewport الخاص بالجوال', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', 'أضيفوا <meta name="viewport" content="width=device-width, initial-scale=1">.'],
  lang_missing: ['tech', 'low', 'page', 1, 'Pages without a language attribute (lang)', 'صفحات بدون تحديد اللغة (lang)', 'Use <html lang="ar" dir="rtl"> on Arabic pages and lang="en" on English pages. It helps screen readers; Google reads the text itself.', 'استخدموا <html lang="ar" dir="rtl"> للصفحات العربية وlang="en" للإنجليزية. يفيد برامج قراءة الشاشة، أما جوجل فتقرأ النص نفسه.'],
  lang_mismatch: ['tech', 'low', 'page', 1, 'Declared language does not match the page text', 'اللغة المعلنة للصفحة لا تطابق لغة المحتوى', 'Set lang="ar" for Arabic text and lang="en" for English text, so screen readers use the right voice.', 'اجعلوا lang="ar" للنص العربي وlang="en" للنص الإنجليزي حتى تنطقه برامج قراءة الشاشة بشكل صحيح.'],
  broken_files: ['tech', 'low', 'site', 1, 'Pictures or files that do not open ({x})', 'صور أو ملفات لا تفتح ({x})', 'Upload them again or remove them. Visitors see an empty place or an error, and Google and WhatsApp show no picture.', 'ارفعوها من جديد أو احذفوها. يرى الزائر مكاناً فارغاً أو خطأً، ولا تظهر الصورة في جوجل ولا في واتساب.'],
  no_hreflang: ['tech', 'low', 'site', 2, 'Arabic and English versions of the same page without hreflang tags', 'نسخ عربية وإنجليزية من الصفحة نفسها بدون وسوم hreflang', 'Add hreflang tags: each page names itself and its version in the other language, and both pages must point to each other.', 'أضيفوا وسوم hreflang: كل صفحة تذكر نفسها ونسختها باللغة الأخرى، ويجب أن تشير كل منهما إلى الأخرى.'],
  deep_pages: ['tech', 'info', 'page', 2, 'Pages more than 3 clicks from the home page', 'صفحات تبعد أكثر من 3 نقرات عن الصفحة الرئيسية', 'Google sets no limit. Check only that every important page (services, booking) is linked from the menu, the home page or a service page.', 'لا تضع جوجل حداً لذلك. تأكدوا فقط من وجود رابط لكل صفحة مهمة (الخدمات، الحجز) في القائمة أو الرئيسية أو صفحة خدمة.'],
  orphan_pages: ['tech', 'medium', 'site', 1, 'Pages in the sitemap that no page we read links to ({x})', 'صفحات في ملف sitemap لا يوجد أي رابط إليها في الصفحات التي قرأناها ({y})', 'Open each of these pages. If visitors need it, link to it from the menu or from another page. If it came with the template, it is better deleted.', 'افتحوا كل صفحة منها: إذا كان الزائر يحتاجها فأضيفوا رابطاً إليها في القائمة أو في صفحة أخرى، وإذا كانت باقية من القالب فالأفضل حذفها.'],
  resources_blocked: ['tech', 'medium', 'site', 1, 'robots.txt blocks CSS or JavaScript that Google needs to render pages ({x})', 'ملف robots.txt يمنع ملفات CSS أو JavaScript يحتاجها جوجل لعرض الصفحات ({x})', 'Allow the CSS and JavaScript folders in robots.txt.', 'اسمحوا بمجلدات CSS وJavaScript في ملف robots.txt.'],
  host_mixed_links: ['tech', 'low', 'page', 1, 'Internal links mix www and non-www addresses', 'الروابط الداخلية تخلط بين www وبدونها', 'Use the same host in all internal links.', 'استخدموا نفس صيغة النطاق في كل الروابط الداخلية.'],
  // on-page
  title_missing: ['onpage', 'high', 'page', 1, 'Pages without a title for the search results', 'صفحات بدون عنوان لنتائج البحث (title)', 'The title is the line people see in Google and at the top of the browser window. Write one for every page: short, clear, with the service and the city.', 'العنوان هو السطر الذي يظهر في نتائج جوجل وفي أعلى نافذة المتصفح. اكتبوا لكل صفحة سطراً قصيراً وواضحاً خاصاً بها، يذكر الخدمة والمدينة.'],
  title_duplicate: ['onpage', 'medium', 'page', 1, 'Pages whose title also stands on another page', 'صفحات لها العنوان نفسه في نتائج البحث (title)', 'The title is the line people see in Google and at the top of the browser window. Give every page one of its own, in the language of the page, that says what the page is about.', 'العنوان هو السطر الذي يظهر في نتائج جوجل وفي أعلى نافذة المتصفح. اكتبوا لكل صفحة سطراً خاصاً بها وبلغتها يذكر موضوعها.'],
  title_length: ['onpage', 'info', 'page', 1, 'Titles that are very short or very long', 'عناوين قصيرة جداً أو طويلة جداً', 'Google sets no length; it cuts a long title by the width of the screen. Put the important words first.', 'لا تحدد جوجل طولاً للعنوان، بل تقصّ العنوان الطويل حسب عرض الشاشة. ضعوا الكلمات المهمة أولاً.'],
  title_language: ['onpage', 'low', 'page', 1, 'Arabic pages with an English title ({x})', 'صفحات عربية بعنوان إنجليزي ({x})', 'Write the title in the language of the page. When the two do not match, Google may put another text above the result.', 'اكتبوا العنوان بلغة الصفحة نفسها. إذا اختلفا فقد تضع جوجل نصاً آخر فوق النتيجة.'],
  home_no_city: ['onpage', 'low', 'site', 1, 'Your city ({x}) is missing in the title of the {e}home page for the search results and in its main heading', 'اسم مدينتكم ({y}) غائب عن عنوان الصفحة الرئيسية{l} في نتائج البحث (title) وعن العبارة الكبيرة في أعلاها', 'The title is the line people see in Google and at the top of the browser window. Write into it: the service, {x}, and the name of the business. Google\'s guide calls the place a useful part of a title.', 'العنوان هو السطر الذي يظهر في نتائج جوجل وفي أعلى نافذة المتصفح. اكتبوا فيه الخدمة ثم {y} ثم الاسم. ويقول دليل جوجل إن ذكر المكان في العنوان مفيد.'],
  copied_pages: ['onpage', 'medium', 'page', 2, 'Pages with the same text under different titles ({x})', 'صفحات بالنص نفسه تحت عناوين مختلفة ({x})', 'Readers do not find what the title promises, and Google usually shows only one of several equal pages. Write a text for each title, or delete the pages you do not need.', 'لا يجد القارئ ما يعده به العنوان، وتعرض جوجل عادةً صفحة واحدة فقط من صفحات متطابقة. اكتبوا نصاً لكل عنوان، أو احذفوا الصفحات التي لا تحتاجونها.'],
  empty_pages: ['onpage', 'medium', 'page', 2, 'Pages that are almost empty', 'صفحات شبه فارغة', 'A visitor finds a heading there and nothing more, and Google can count an empty page as an error. Put the content there, or remove the page and the links to it.', 'يجد الزائر فيها عنواناً ولا شيء بعده، وقد تعدّ جوجل الصفحة الفارغة صفحة خطأ. أضيفوا المحتوى، أو احذفوا الصفحة والروابط التي تؤدي إليها.'],
  desc_missing: ['onpage', 'low', 'page', 1, 'Pages without a meta description', 'صفحات بدون وصف (meta description)', 'Write one or two sentences that say what the page offers. Start with the home page and the services. It does not change the ranking; Google shows it when it fits the search better than the page text.', 'اكتبوا جملة أو جملتين توضحان ما تقدمه الصفحة، وابدؤوا بالرئيسية وصفحات الخدمات. لا يغيّر الوصف الترتيب، وتعرضه جوجل عندما يناسب البحث أكثر من نص الصفحة.'],
  desc_duplicate: ['onpage', 'low', 'page', 1, 'Pages whose description also stands on another page (meta description)', 'صفحات لها الوصف نفسه (meta description)', 'Write one or two sentences of its own for every page.', 'اكتبوا لكل صفحة جملة أو جملتين خاصتين بها.'],
  desc_length: ['onpage', 'info', 'page', 1, 'Meta descriptions that are very short or very long', 'أوصاف قصيرة جداً أو طويلة جداً', 'Google sets no length; it cuts the text by the width of the screen. Put the important words first.', 'لا تحدد جوجل طولاً للوصف، بل تقصّه حسب عرض الشاشة. ضعوا الكلمات المهمة أولاً.'],
  untranslated: ['onpage', 'medium', 'page', 3, 'Pages in the Arabic part of the website whose text is in English', 'صفحات في القسم العربي من الموقع نصها بالإنجليزية', 'Translate the text of these pages. Google reads the language from the text, not from the address, and somebody who chose Arabic finds none.', 'ترجموا نص هذه الصفحات. تعرف جوجل اللغة من النص لا من الرابط، ومن اختار العربية لا يجدها.'],
  h1_missing: ['onpage', 'low', 'page', 1, 'Pages whose code names no main heading (H1)', 'صفحات لا يحدد الكود عنوانها الرئيسي (H1)', 'Large letters alone are not enough: the main heading has to be marked as such in the code. It helps people who use a screen reader; Google does not require it.', 'الخط الكبير وحده لا يكفي، بل يجب تعريف العنوان الرئيسي في الكود. يساعد ذلك من يستخدم برامج قراءة الشاشة، ولا تشترطه جوجل.'],
  h1_multiple: ['onpage', 'info', 'page', 1, 'Pages with more than one H1', 'صفحات فيها أكثر من عنوان H1', 'Google sets no number of headings. For screen readers, one H1 and H2/H3 for the sections is easier to follow.', 'لا تحدد جوجل عدداً للعناوين. لكن H1 واحد مع H2/H3 للأقسام أسهل لمن يستخدم برامج قراءة الشاشة.'],
  leftovers: ['onpage', 'low', 'page', 1, 'Pages with sample text or code left over from the template ({x})', 'صفحات فيها نص تجريبي أو كود باقٍ من القالب ({x})', 'Delete the pages that came with the template, and write real content into those that stay. If you do not see the text on the page, look in its code: another part can cover it, but Google still reads it.', 'احذفوا الصفحات التي جاءت مع القالب، واكتبوا محتوى حقيقياً في الصفحات الباقية. إذا لم تجدوا النص في الصفحة فابحثوا عنه في الكود: قد يغطيه جزء آخر، لكن جوجل تقرؤه.'],
  img_alt: ['onpage', 'low', 'page', 1, 'Images without alt text, at least {x}', 'صور بلا وصف مكتوب (alt)، {x} على الأقل', 'The alt text is a short sentence in the code that tells Google and screen readers what a picture shows. Write one for every picture that carries meaning, in the language of the page. Decorative pictures get an empty alt.', 'الوصف (alt) جملة قصيرة في الكود تخبر جوجل وبرامج قراءة الشاشة بما في الصورة. اكتبوه لكل صورة لها معنى وبلغة الصفحة، واتركوه فارغاً للصور الزخرفية.'],
  img_dims: ['onpage', 'info', 'page', 1, 'Images without width/height (can cause layout shift)', 'صور بدون أبعاد width/height (قد تسبب اهتزاز الصفحة)', 'If the page jumps while loading, add width and height to the images or reserve their space in CSS.', 'إذا كانت الصفحة تهتز أثناء التحميل فأضيفوا العرض والارتفاع للصور أو احجزوا مساحتها في CSS.'],
  og_missing: ['onpage', 'info', 'page', 1, 'No share-preview tags (og:title / og:image)', 'لا توجد وسوم معاينة المشاركة (og:title / og:image)', 'Add Open Graph tags so WhatsApp and Facebook show a proper preview. They do not affect the search results.', 'أضيفوا وسوم Open Graph لتظهر معاينة جيدة عند المشاركة في واتساب وفيسبوك. لا تؤثر على نتائج البحث.'],
  // content: shown, not scored. No source ties these to ranking; Google rules out a minimum length and a number of pages.
  thin_content: ['content', 'info', 'page', 3, 'Short pages (under 300 words)', 'صفحات قصيرة (أقل من 300 كلمة)', "Not a problem by itself: Google sets no minimum length. Check that the page answers what customers ask: who it's for, steps, prices, common questions.", 'ليست مشكلة بحد ذاتها: لا تحدد جوجل حداً أدنى للكلمات. تأكدوا أن الصفحة تجيب عما يسأله العملاء: لمن الخدمة، الخطوات، الأسعار، والأسئلة الشائعة.'],
  few_pages: ['content', 'info', 'site', 3, 'Small website. Pages that Google can show, without translations: {x}', 'موقع صغير. عدد الصفحات التي يمكن لجوجل عرضها دون الترجمات: {x}', 'More pages alone do not raise a site. Local search experts rate a page of its own for each service as the most useful step: check that every main service has one.', 'كثرة الصفحات وحدها لا ترفع الموقع. لكن خبراء البحث المحلي يعتبرون وجود صفحة خاصة لكل خدمة الخطوة الأكثر فائدة: تأكدوا أن لكل خدمة رئيسية صفحة.'],
  no_blog: ['content', 'info', 'site', 3, 'No articles section (optional)', 'لا يوجد قسم مقالات (اختياري)', 'Optional. Write an article only when it answers a question your customers really ask.', 'اختياري. اكتبوا مقالاً فقط عندما يجيب عن سؤال يسأله عملاؤكم فعلاً.'],
  // business details on the site. They describe the business to machines; Google's local ranking looks at the Google profile, distance and prominence.
  no_entity_schema: ['local', 'low', 'site', 1, 'No code that introduces the business to search engines (schema)', 'لا يوجد في كود الموقع تعريف بالمنشأة لمحركات البحث (Schema)', 'Add LocalBusiness schema (the closest type, e.g. MedicalClinic) with name, address, phone and hours. It makes the details readable for machines; Google says it does not raise the ranking.', 'أضف كود LocalBusiness (بالنوع الأدق مثل MedicalClinic) مع الاسم والعنوان والهاتف وساعات العمل. يسهّل ذلك على محركات البحث قراءة بياناتك، وتقول جوجل إنه لا يرفع الترتيب.'],
  self_rating: ['local', 'low', 'page', 1, 'Pages whose code gives your own business a star rating that does not stand on the page ({x})', 'صفحات يعطي الكود فيها منشأتك تقييماً بالنجوم غير مكتوب في الصفحة ({y})', 'Remove aggregateRating from the business markup. Google shows no stars for a rating that a business gives itself, and its rules ask that code describes only what visitors can see.', 'احذف aggregateRating من كود المنشأة. لا تعرض جوجل نجوماً لتقييم تعطيه المنشأة لنفسها، وتطلب قواعدها أن يصف الكود ما يراه الزائر فقط.'],
  org_not_local: ['local', 'low', 'site', 1, 'Schema uses Organization but no local business type', 'كود Schema يعرّف المنشأة كمؤسسة عامة (Organization) دون نوع محلي', 'Use a LocalBusiness subtype (e.g. Dentist, MedicalClinic, Restaurant).', 'استخدم نوعاً فرعياً من LocalBusiness (مثل Dentist أو MedicalClinic أو Restaurant).'],
  schema_incomplete: ['local', 'low', 'site', 1, 'Business schema is missing: {x}', 'كود Schema للمنشأة ينقصه: {x}', 'Fill in the missing fields. Google requires the name and the address and recommends the rest.', 'أكمل الحقول الناقصة. تشترط جوجل الاسم والعنوان وتنصح بالباقي.'],
  schema_errors: ['local', 'low', 'page', 1, 'Schema code with a slip, so search engines cannot read it ({x})', 'كود Schema فيه خطأ كتابي فلا تقرؤه محركات البحث ({y})', 'This code tells search engines facts such as the name, the address, the phone number and the hours. Correct it, then test it in Google\'s Rich Results Test.', 'يعطي هذا الكود محركات البحث بيانات مثل الاسم والعنوان والهاتف وساعات العمل. صحّحوه ثم اختبروه في أداة Rich Results Test من جوجل.'],
  no_sameas: ['local', 'info', 'site', 1, 'Business schema does not link your profiles (sameAs)', 'كود Schema لا يذكر حساباتكم (sameAs)', 'List your Google profile, Facebook, Instagram, LinkedIn and directory pages in sameAs.', 'أضيفوا روابط ملف جوجل وفيسبوك وإنستغرام ولينكدإن والأدلة في sameAs.'],
  no_arabic: ['local', 'high', 'site', 3, 'The website has no pages in Arabic', 'لا توجد في الموقع صفحات بالعربية', 'Google looks for pages in the language of the search, and people in {x} search in Arabic too. In 28 Arabic searches for clinics in Amman (25 Dec 2026), 31 of the 32 clinic pages we could read on Google\'s first page were in Arabic. Write the most important pages in Arabic, each at an address of its own.', 'تبحث جوجل عن صفحات بلغة الباحث، والناس في {y} يبحثون بالعربية أيضاً. في 28 بحثاً بالعربية عن عيادات في عمّان (25/12/2026) كانت بالعربية 31 من أصل 32 صفحة عيادة قرأناها في الصفحة الأولى من جوجل. اكتبوا أهم الصفحات بالعربية، ولكل صفحة رابط خاص بها.'],
  map_point: ['local', 'low', 'site', 1, 'The place written in the code of the website is about {x} km away from the place on your own map', 'المكان المكتوب في كود الموقع الإلكتروني يبعد نحو {x} كم عن مكانكم على الخريطة المعروضة فيه', 'Find your building in Google Maps (on a phone press and hold, on a computer use the right mouse button), copy the two numbers and give them to the developer for the code (geo).', 'ابحثوا عن مبناكم في خرائط جوجل (على الهاتف اضغطوا مطوّلاً، وعلى الكمبيوتر اضغطوا بالزر الأيمن)، وانسخوا الرقمين، ثم أعطوهما للمطور ليضعهما في الكود (geo).'],
  no_tel: ['local', 'info', 'site', 1, 'No click-to-call phone link', 'لا يوجد رابط اتصال مباشر بالهاتف', 'Add tel: links, so a visitor on a phone can call with one tap.', 'أضيفوا روابط tel: ليتصل الزائر من جواله بضغطة واحدة.'],
  few_call_links: ['local', 'info', 'site', 1, 'Pages with a link to call or to write on WhatsApp: only {x} of {y}', 'الصفحات التي فيها رابط للاتصال أو لواتساب: {x} فقط من {y}', 'Put a call link and a WhatsApp link where every page shows them, for example in the header or at the bottom of the screen on phones.', 'ضعوا رابط اتصال ورابط واتساب في مكان يظهر في كل صفحة، مثلاً أعلى الصفحة أو أسفل الشاشة على الجوال.'],
  no_whatsapp: ['local', 'info', 'site', 1, 'No WhatsApp link', 'لا يوجد رابط واتساب', 'Add a wa.me WhatsApp button. 87% of internet users in 15 Arab countries have a WhatsApp account (Arab Opinion Index 2025).', 'أضيفوا زر واتساب wa.me. لدى 87% من مستخدمي الإنترنت في 15 دولة عربية حساب واتساب (المؤشر العربي 2025).'],
  no_map: ['local', 'info', 'site', 1, 'No Google Maps link or embedded map', 'لا يوجد رابط أو خريطة من خرائط جوجل', 'Link to your Google Business Profile, so visitors find the way.', 'اربطوا بملفكم على خرائط جوجل ليسهل الوصول إليكم.'],
  phones_many: ['local', 'info', 'site', 1, 'Many different phone numbers on the site ({x})', 'أرقام هواتف مختلفة كثيرة في الموقع ({x})', 'Normal for a clinic with branches or several doctors. Check that the main number is the one on your Google profile.', 'أمر طبيعي لمركز له فروع أو عدة أطباء. تأكدوا أن الرقم الرئيسي هو نفسه في ملفكم على جوجل.'],
  // AI readiness
  ai_bots_blocked: ['ai', 'high', 'site', 1, 'robots.txt blocks AI search crawlers ({x})', 'ملف robots.txt يمنع زواحف البحث بالذكاء الاصطناعي ({x})', 'Allow OAI-SearchBot, PerplexityBot, Claude-SearchBot and Bingbot so AI assistants can find and cite the site.', 'اسمحوا لزواحف OAI-SearchBot وPerplexityBot وClaude-SearchBot وBingbot حتى تجد أدوات الذكاء الاصطناعي موقعكم وتذكره.'],
  no_faq: ['ai', 'low', 'site', 2, 'No answers to common questions', 'لا توجد إجابات عن الأسئلة الشائعة', 'Answer the questions customers ask in short, visible text on the service pages. FAQPage code no longer earns a rich result in Google (ended 7 May 2026).', 'أجيبوا عن أسئلة العملاء بنص قصير ظاهر في صفحات الخدمات. لم يعد كود FAQPage يعطي نتيجة مميزة في جوجل (توقفت في 7 أيار 2026).'],
  script_figures: ['ai', 'low', 'page', 1, 'Figures that only a script fills in ({x})', 'أرقام لا تظهر إلا بعد تشغيل سكربت ({x})', 'Where visitors see these numbers, the code of the page says 0, another start value or nothing. Write the real number into the page itself; the counter can still run. AI tools that run no scripts read the code.', 'حيث يرى الزائر هذه الأرقام يقول كود الصفحة 0 أو رقم بداية آخر أو لا شيء. اكتبوا الرقم الحقيقي في الصفحة نفسها، ويمكن أن يبقى العدّاد يعمل. أدوات الذكاء الاصطناعي التي لا تشغّل السكربت تقرأ الكود.'],
  few_questions: ['ai', 'info', 'site', 2, 'Few headings written as questions', 'قليل من العناوين مكتوبة على شكل أسئلة', 'Optional: where it fits, use a real customer question as a heading and answer it right below.', 'اختياري: حيث يناسب، استخدموا سؤالاً حقيقياً من العملاء كعنوان وأجيبوا عنه مباشرة تحته.'],
  no_llms: ['ai', 'info', 'site', 1, 'No llms.txt file (optional)', 'لا يوجد ملف llms.txt (اختياري)', 'Optional. Google says it does not use this file, and 97% of such files got no request at all in May 2026 (Ahrefs, 137,210 domains). It is not worth paid time.', 'اختياري. تقول جوجل إنها لا تستخدم هذا الملف، و97% من هذه الملفات لم يطلبها أحد في أيار 2026 (دراسة Ahrefs على 137,210 نطاقات). لا يستحق وقتاً مدفوعاً.'],
  // speed: one lab run of the home page from a Google data centre, not the visits of real customers
  lcp_slow: ['speed', 'medium', 'site', 2, 'Main content loads slowly in the mobile lab test (LCP {x} s)', 'المحتوى الرئيسي يُحمَّل ببطء في اختبار الجوال (LCP {x} ثانية)', 'Compress the main image (WebP), preload it and cut render-blocking CSS/JS.', 'اضغطوا الصورة الرئيسية (WebP) وحمّلوها مسبقاً وقلّلوا ملفات CSS/JS المعيقة.'],
  cls_high: ['speed', 'low', 'site', 2, 'Page jumps while loading (CLS {x})', 'الصفحة تهتز أثناء التحميل (CLS {x})', 'Set image sizes and reserve space for banners and fonts.', 'حددوا أبعاد الصور واحجزوا مساحة للبانرات والخطوط.'],
  page_heavy: ['speed', 'low', 'site', 2, 'A phone has to download {x} MB to load the home page (mobile lab test)', 'يحمّل الجوال {x} ميغابايت ليفتح الصفحة الرئيسية (اختبار الجوال)', 'Open the PageSpeed report and look at the largest files. A video should load only when the visitor presses play (preload="none" with a small picture in front of it), and pictures should be saved as WebP in the size they are shown.', 'افتحوا تقرير PageSpeed وانظروا إلى أكبر الملفات. اجعلوا الفيديو يُحمَّل فقط عندما يضغط الزائر على زر التشغيل (preload="none" مع صورة صغيرة أمامه)، واحفظوا الصور بصيغة WebP وبالحجم الذي تُعرض به.'],
  tbt_high: ['speed', 'low', 'site', 2, 'Heavy JavaScript can slow taps and clicks (TBT {x} ms)', 'جافاسكربت ثقيل قد يبطئ الاستجابة للنقر (TBT {x} ms)', 'Remove unused plugins and scripts and defer the rest.', 'احذفوا الإضافات والسكربتات غير المستخدمة وأجّلوا تحميل الباقي.'],
  // GEO: trust and clarity of content pages, and text that manipulates search engines or AI tools
  geo_below_bar: ['geo', 'info', 'page', 3, 'Pages below 0.70 on our 16-point content checklist', 'صفحات أقل من 0.70 في قائمتنا من 16 نقطة للمحتوى', 'This is our own checklist, inspired by the GEO-16 study. It has not been shown to predict AI citations for sites like yours. Use the weakest points as ideas.', 'هذه قائمتنا الخاصة، مستوحاة من دراسة GEO-16، ولم يثبت أنها تتوقع ذكر مواقع مثل موقعكم في إجابات الذكاء الاصطناعي. استخدموا أضعف النقاط كأفكار للتحسين.'],
  geo_no_date: ['geo', 'low', 'page', 1, 'Articles without a date', 'مقالات بدون تاريخ', 'Show a real "last reviewed" date on advice pages, and change it only when the content changes.', 'أظهروا تاريخ "آخر مراجعة" حقيقياً في صفحات النصائح، ولا تغيّروه إلا عند تغيّر المحتوى.'],
  geo_no_sources: ['geo', 'low', 'page', 2, 'Articles without a link to a source', 'مقالات بدون رابط إلى مصدر', 'Link medical and factual claims to a trusted source. Google names clear sourcing as a way to earn trust; a gain in AI citations is not proven.', 'اربطوا المعلومات الطبية والحقائق بمصدر موثوق. تذكر جوجل وضوح المصادر كطريقة لكسب الثقة، ولم يثبت أنه يزيد الذكر في إجابات الذكاء الاصطناعي.'],
  geo_no_stats: ['geo', 'info', 'page', 2, 'Content pages without specific numbers', 'صفحات محتوى بدون أرقام محددة', 'Where you have real figures (price, session length, recovery time), state them plainly. Never add numbers you cannot back up.', 'إذا كانت لديكم أرقام حقيقية (السعر، مدة الجلسة، مدة التعافي) فاذكروها بوضوح. لا تضيفوا أرقاماً لا تستطيعون إثباتها.'],
  geo_no_quotes: ['geo', 'info', 'page', 2, 'Pages of 400 words or more without an expert quote', 'صفحات من 400 كلمة أو أكثر بدون اقتباس من خبير', 'Optional: a short quote from your doctor, with the name, can help readers trust the page. No proven effect on AI answers.', 'اختياري: اقتباس قصير من طبيبكم باسمه قد يزيد ثقة القارئ. لا يوجد أثر مثبت على إجابات الذكاء الاصطناعي.'],
  geo_not_answer_first: ['geo', 'info', 'page', 1, 'Articles whose first lines do not name their topic', 'مقالات لا تذكر موضوعها في السطور الأولى', 'Say what the article is about, and the main answer, in the first lines. Bing recommends it, and it helps visitors too.', 'اذكروا موضوع المقال والإجابة الرئيسية في السطور الأولى. توصي بذلك Bing، وهو أسهل على الزائر أيضاً.'],
  geo_long_paragraphs: ['geo', 'info', 'page', 1, 'Paragraphs over 120 words', 'فقرات أطول من 120 كلمة', 'Shorter paragraphs are easier to read. This is a reading tip, not a ranking factor.', 'الفقرات الأقصر أسهل للقراءة. هذه نصيحة للقراءة وليست عامل ترتيب.'],
  geo_stuffing: ['geo', 'high', 'page', 1, 'Keyword stuffing ("{x}" {n} times on one page)', 'حشو الكلمات المفتاحية (تكرار "{x}" {n} مرة في صفحة واحدة)', "Write naturally and use synonyms. Keyword stuffing breaks Google's and Bing's spam rules and can lower or remove your pages.", 'اكتبوا بشكل طبيعي واستخدموا مرادفات. حشو الكلمات مخالف لقواعد جوجل وBing وقد يخفض ترتيب صفحاتكم أو يحذفها.'],
  geo_promo: ['geo', 'info', 'page', 1, 'Promotional wording ("best", "#1", "guaranteed")', 'لغة ترويجية ("الأفضل"، "رقم 1"، "مضمون")', 'Words like "best" or "guaranteed" need proof. This is a trust tip, not a ranking factor.', 'كلمات مثل "الأفضل" و"مضمون" تحتاج إلى إثبات. هذه نصيحة للثقة وليست عامل ترتيب.'],
  no_author: ['geo', 'low', 'page', 1, 'Articles without an author', 'مقالات بدون اسم كاتب', 'Name the person who wrote or checked the article and link to their profile.', 'اذكروا اسم من كتب المقال أو راجعه مع رابط لصفحته التعريفية.'],
  geo_no_author: ['geo', 'low', 'site', 1, 'The website does not say who is behind it', 'الموقع لا يوضح من يقف خلفه', 'Name the doctor or expert, and add an About or team page. Google asks whether visitors can see who made the content, above all for health topics.', 'اذكروا اسم الطبيب أو الخبير، وأضيفوا صفحة "من نحن" أو صفحة للفريق. تسأل جوجل إن كان الزائر يعرف من أعدّ المحتوى، وخصوصاً في المواضيع الصحية.'],
  geo_injection: ['geo', 'critical', 'page', 1, 'Text that gives orders to AI tools (prompt injection)', 'نص يوجّه أوامر لأدوات الذكاء الاصطناعي (حقن تعليمات)', "Remove it. Google's spam rules cover attempts to steer its AI answers. If you did not add it, have the site checked for a hack.", 'احذفوه. قواعد السبام في جوجل تشمل محاولات توجيه إجاباتها بالذكاء الاصطناعي. إذا لم تضيفوه أنتم فاطلبوا فحص الموقع من الاختراق.'],
  geo_hidden_unicode: ['geo', 'critical', 'page', 1, 'Invisible characters that only machines can read', 'رموز غير مرئية لا تقرؤها إلا الآلات', 'Remove them and check where they came from.', 'احذفوها وتحققوا من مصدرها.'],
  geo_garbage: ['geo', 'medium', 'page', 1, 'Unreadable characters in the text', 'رموز غير مقروءة داخل النص', 'The letters may have been saved in the wrong encoding, or code was left on the page. Ask your developer to check it.', 'قد تكون الحروف محفوظة بترميز خاطئ، أو بقي كود ظاهر في الصفحة. اطلبوا من المطور فحصها.'],
  geo_hidden_text: ['geo', 'high', 'page', 1, 'A hidden list of search phrases', 'قائمة مخفية من عبارات البحث', "Remove it. Text that only search engines can see breaks Google's spam rules and can lower or remove your pages.", 'احذفوها. النص الذي لا يراه إلا محركات البحث مخالف لقواعد السبام في جوجل، وقد يخفض ترتيب صفحاتكم أو يحذفها.'],
  hacked: ['tech', 'critical', 'page', 1, 'Signs of a hacked website: links or pages about pills, casinos and the like ({x})', 'علامات على اختراق الموقع: روابط أو صفحات عن أدوية أو قمار لا علاقة لها بالموقع ({x})', 'For your developer today: a backup first, then delete these links and pages, update the system, the theme and the plug-ins, and change all passwords. Google can lower a hacked website or warn visitors before they open it.', 'المطلوب من المطور اليوم: نسخة احتياطية أولاً، ثم حذف هذه الروابط والصفحات وتحديث النظام والقالب والإضافات وتغيير كل كلمات المرور. قد تخفض جوجل ترتيب الموقع المخترق أو تحذّر الزائر قبل فتحه.'],
  geo_hidden_links: ['geo', 'high', 'page', 1, 'Hidden links to other websites', 'روابط مخفية إلى مواقع أخرى', "Remove them. They break Google's spam rules, and they are often the trace of a hacked website: if you did not add them, have the site checked.", 'احذفوها. هي مخالفة لقواعد السبام في جوجل، وغالباً ما تكون أثراً لاختراق الموقع: إذا لم تضيفوها أنتم فاطلبوا فحص الموقع.'],
  psi_failed: ['speed', 'info', 'site', 1, 'Speed test could not run ({x})', 'تعذّر تشغيل اختبار السرعة ({x})', 'Run it again later. Until then the score leaves speed out.', 'أعيدوا المحاولة لاحقاً. وحتى ذلك الحين لا تشمل النتيجة السرعة.'],
};
// Another text for a special case of a rule: [title en, title ar, fix en, fix ar].
const VARIANTS = {
  'canonical_missing:astray': ['Pages with two canonical tags that contradict each other ({x})', 'صفحات فيها وسما canonical متعارضان ({x})', 'The tag tells Google which address is the original; with two different ones Google will likely ignore both. Two steps, both needed: delete one tag ({z}), and let the other one name the address of the page itself. After the first step alone these pages would ask Google to show another page in their place.', 'يخبر هذا الوسم جوجل أي رابط هو الأصل، ومع وسمين مختلفين تتجاهل جوجل الاثنين غالباً. المطلوب خطوتان معاً: حذف أحد الوسمين ({z})، وتعديل الوسم الباقي في كل صفحة ليشير إلى رابط الصفحة نفسها. الخطوة الأولى وحدها لا تكفي: عندها تطلب الصفحات من جوجل عرض صفحة أخرى مكانها.'],
  'page_heavy:start': ['A phone has to download {x} MB to load the page this audit started at (mobile lab test)', 'يحمّل الجوال {x} ميغابايت ليفتح الصفحة التي بدأ منها هذا الفحص (اختبار الجوال)', RULES.page_heavy[6], RULES.page_heavy[7]],
  'no_tel:desktop': ['No click-to-call phone link in the page a computer gets (this website builder sends a phone another page, which we did not read)', 'لا يوجد رابط اتصال مباشر في الصفحة التي تصل إلى الحاسوب (منصة هذا الموقع ترسل إلى الجوال صفحة أخرى لم نقرأها)', 'Open the website on a phone and tap the number. If the phone does not offer to call, add a call button in the phone view of the website builder.', 'افتحوا الموقع من الجوال واضغطوا على الرقم. إذا لم يعرض الجوال الاتصال فأضيفوا زر اتصال في نسخة الجوال داخل منصة الموقع.'],
  'slow_server:again': ['Pages answer slowly ({x} seconds for the middle one of {n}; {m} of them, asked a second time one after the other: {y} seconds; measured from our computer)', 'الصفحات تستجيب ببطء ({x} ثانية للصفحة الوسطى من {n}؛ وعند طلب {m} منها مرة ثانية، واحدة بعد الأخرى: {y} ثانية؛ مقاسة من جهازنا)', RULES.slow_server[6], RULES.slow_server[7]],
  'untranslated:all': ['The Arabic part of the website is in English', 'القسم العربي من الموقع نصه بالإنجليزية', RULES.untranslated[6], RULES.untranslated[7]],
  'title_missing:arabic': ['None of the Arabic pages has a title for the search results', 'كل الصفحات العربية بدون عنوان لنتائج البحث (title)', RULES.title_missing[6], RULES.title_missing[7]],
  'title_duplicate:sample': [RULES.title_duplicate[4], RULES.title_duplicate[5], RULES.title_duplicate[6] + ' Pages that came with the template are better deleted.', RULES.title_duplicate[7] + ' أما الصفحات الباقية من القالب فالأفضل حذفها.'],
  'canonical_other:home': ['Pages that tell Google to show the home page in their place', 'صفحات تطلب من جوجل عرض الصفحة الرئيسية بدلاً منها', RULES.canonical_other[6], RULES.canonical_other[7]],
  'map_point:known': ['The place written in the code of the website is about {x} km away from the place on your own map', 'المكان المكتوب في كود الموقع الإلكتروني يبعد نحو {x} كم عن مكانكم على الخريطة المعروضة فيه', 'If the map shows the right place, give its two numbers to the developer for the code (geo): {a}, {b}', 'إذا كانت الخريطة تظهر المكان الصحيح فأعطوا المطور رقميها ليضعهما في الكود (geo): {a}, {b}'],
  'home_no_city:country': ['The title of the {e}home page for the search results names Jordan, but not {x}', 'عنوان الصفحة الرئيسية{l} في نتائج البحث (title) يذكر الأردن ولا يذكر {y}', RULES.home_no_city[6], RULES.home_no_city[7]],
  'no_arabic:button': ['There is a button for Arabic, but no Arabic page with an address of its own that Google can find', 'في الموقع زر للغة العربية، لكن لا توجد صفحة عربية برابط خاص بها تستطيع جوجل أن تجدها', 'Google looks for pages in the language of the search, and people in {x} search in Arabic too. In 28 Arabic searches for clinics in Amman (25 Dec 2026), 31 of the 32 clinic pages we could read on Google\'s first page were in Arabic. It is not enough that the button swaps the words while the address stays the same: give every Arabic page an address of its own.', 'تبحث جوجل عن صفحات بلغة الباحث، والناس في {y} يبحثون بالعربية أيضاً. في 28 بحثاً بالعربية عن عيادات في عمّان (25/12/2026) كانت بالعربية 31 من أصل 32 صفحة عيادة قرأناها في الصفحة الأولى من جوجل. لا يكفي أن يبدّل الزر الكلمات ويبقى الرابط نفسه: اجعلوا لكل صفحة عربية رابطاً خاصاً بها.'],
  'hacked:links': ['Signs of a hacked website: hidden links to pages about {k} on other websites ({x})', 'علامات على اختراق الموقع: روابط مخفية تؤدي إلى صفحات عن {m} في مواقع أخرى ({x})', 'You do not see these links when you open the page: they are hidden in the code. For your developer today: a backup first, then delete the hidden links, update the system, the theme and the plug-ins, and change all passwords. Google can lower a hacked website or warn visitors before they open it.', 'لا تظهر هذه الروابط عند فتح الصفحة لأنها مخفية في الكود. المطلوب من المطور اليوم: نسخة احتياطية أولاً، ثم حذف الروابط المخفية وتحديث النظام والقالب والإضافات وتغيير كل كلمات المرور. قد تخفض جوجل ترتيب الموقع المخترق أو تحذّر الزائر قبل فتحه.'],
  'noindex:main': ['The home page or most of the main pages tell Google not to show them (noindex)', 'الصفحة الرئيسية أو أغلب الصفحات المهمة تطلب من جوجل عدم إظهارها (noindex)', 'Remove noindex: these pages cannot appear in Google at all.', 'احذفوا noindex: لا يمكن لهذه الصفحات أن تظهر في جوجل إطلاقاً.'],
  'sitemap_missing:named': ['No sitemap: the one named in robots.txt does not open ({x})', 'لا يوجد ملف sitemap يعمل: الملف المذكور في robots.txt لا يفتح ({x})', 'Create sitemap.xml (e.g. with your SEO plugin), correct the "Sitemap:" line in robots.txt and send it in Google Search Console.', 'أنشئوا ملف sitemap.xml (مثلاً عبر إضافة السيو)، وصحّحوا سطر Sitemap في ملف robots.txt، وأرسلوا الملف في Google Search Console.'],
  'sitemap_not_in_robots:wrong': ['robots.txt names a sitemap that does not open ({x})', 'ملف robots.txt يذكر ملف sitemap لا يفتح ({x})', 'Write the address of the sitemap that works in the "Sitemap:" line of robots.txt.', 'اكتبوا في سطر Sitemap في ملف robots.txt رابط الملف الذي يعمل.'],
  'noindex:menu': ['Pages in the main menu that are hidden from Google (noindex)', 'صفحات في القائمة الرئيسية لكنها مخفية عن جوجل (noindex)', 'Visitors are meant to find these pages, but noindex forbids Google to show them. Remove noindex.', 'هذه صفحات يُفترض أن يجدها الزوار، لكن وسم noindex يمنع جوجل من عرضها. احذفوا noindex.'],
  'noindex:home': ['Pages linked from the home page that are hidden from Google (noindex)', 'صفحات مرتبطة من الصفحة الرئيسية لكنها مخفية عن جوجل (noindex)', 'Check whether that is on purpose. If customers should find these pages, remove noindex.', 'تأكدوا أن ذلك مقصود. إذا كان يجب أن يجد العملاء هذه الصفحات فاحذفوا noindex.'],
  'noindex:listed': ['Pages in the sitemap that are hidden from Google (noindex)', 'صفحات مذكورة في ملف sitemap لكنها مخفية عن جوجل (noindex)', 'The sitemap asks Google to show them and noindex forbids it. Remove noindex, or take them out of the sitemap.', 'ملف sitemap يطلب إظهارها ووسم noindex يمنع ذلك. احذفوا noindex، أو احذفوا الصفحات من الملف.'],
  'js_only:outline': ['Pages that JavaScript builds: the server sends only an outline (menu, heading, a sentence)', 'صفحات يبنيها جافاسكربت: يرسل الخادم مخططاً قصيراً فقط (القائمة والعنوان وجملة)', RULES.js_only[6].replace('saw an empty page', 'saw only the outline'), RULES.js_only[7].replace('ورأت صفحة فارغة', 'ورأت المخطط فقط')],
  'pages_error:most': ['Most pages of the website do not open', 'أغلب صفحات الموقع لا تفتح', 'These addresses answer with an error, for visitors and for Google. Ask the hosting company or the developer today.', 'تعطي هذه الروابط خطأً للزائر ولجوجل. تواصلوا اليوم مع شركة الاستضافة أو المطور.'],
  'sitemap_missing:away': ['The sitemap lists only addresses of another website ({x})', 'ملف sitemap يذكر روابط موقع آخر فقط ({x})', 'Create it again for this address (your SEO plugin does it once the address of the website is right in its settings), then send it in Google Search Console.', 'أنشئوه من جديد لهذا الموقع (تفعل ذلك إضافة السيو بعد تصحيح عنوان الموقع في إعداداتها)، ثم أرسلوه في Google Search Console.'],
  'sitemap_missing:empty': ['The sitemap is empty', 'ملف sitemap فارغ', 'Let your SEO plugin create it again and check that it lists your pages.', 'اطلبوا من إضافة السيو إنشاءه من جديد وتأكدوا أنه يذكر صفحاتكم.'],
  'no_hreflang:wrong': ['Language tags (hreflang) that Google cannot use', 'وسوم اللغة hreflang لا تستطيع جوجل استخدامها', 'Every page has to name itself and its version in the other language, each at an address of its own. These pages do not name themselves, or give both languages the same address.', 'يجب أن تذكر كل صفحة نفسها ونسختها باللغة الأخرى، ولكل نسخة عنوان خاص بها. هذه الصفحات لا تذكر نفسها، أو تعطي اللغتين العنوان نفسه.'],
  'leftovers:markup': ['Template code stands in the schema code where a value should be ({x})', 'في كود Schema حقل من القالب لم تُكتب قيمته ({x})', 'Look for it in the schema code (JSON-LD) of these pages: the template did not replace the field. Repair the template, or remove the field.', 'ابحثوا عنه في كود Schema (JSON-LD) لهذه الصفحات: لم يضع القالب القيمة مكان الحقل. أصلحوا القالب، أو احذفوا الحقل.'],
  'og_missing:picture': ['Pages without a preview picture for shared links (og:image)', 'صفحات بدون صورة معاينة عند مشاركة الرابط (og:image)', 'WhatsApp and Facebook take the picture beside a shared link from og:image. It does not affect the search results.', 'يأخذ واتساب وفيسبوك الصورة التي تظهر بجانب الرابط من og:image. لا يؤثر ذلك على نتائج البحث.'],
  'home_no_city:title': ['Your city ({x}) is missing in the title of the {e}home page for the search results', 'اسم مدينتكم ({y}) غائب عن عنوان الصفحة الرئيسية{l} في نتائج البحث (title)', RULES.home_no_city[6], RULES.home_no_city[7]],
  'few_pages:both': ['Small website. Pages that Google can show, Arabic and English together: {x}', 'موقع صغير. عدد الصفحات التي يمكن لجوجل عرضها بالعربية والإنجليزية معاً: {x}', RULES.few_pages[6], RULES.few_pages[7]],
  'map_point:swapped': ['The two coordinates in the code of the website are swapped: they name a place outside Jordan', 'رقما الإحداثيات في كود الموقع معكوسان: يشيران إلى مكان خارج الأردن', 'In Jordan the latitude is the smaller number (29 to 33) and the longitude the bigger one (35 to 39). Give this to the developer (geo).', 'في الأردن خط العرض (latitude) هو الرقم الأصغر، بين 29 و33، وخط الطول (longitude) هو الأكبر، بين 35 و39. أعطوا هذه الملاحظة للمطور (geo).'],
  'map_point:middle': ['The coordinates in the code are those of the city of Amman, not of your building', 'الإحداثيات في كود الموقع هي لمدينة عمّان عموماً وليست لمبناكم', RULES.map_point[6], RULES.map_point[7]],
  'img_alt:names': ['Images without a useful alt text, at least {x}: none, the name of the file, or a word like "image"', 'صور بلا وصف مفيد (alt)، {x} على الأقل: إما بلا وصف، أو وصفها اسم الملف أو كلمة مثل image', RULES.img_alt[6], RULES.img_alt[7]],
  'self_rating:seen': ['The code gives your own business a star rating ({x})', 'الكود يعطي منشأتكم تقييماً بالنجوم ({y})', 'Not a problem. Google shows no stars for a rating that a business gives itself, so it brings nothing.', 'ليست مشكلة. لا تعرض جوجل نجوماً لتقييم تعطيه المنشأة لنفسها، فلا فائدة منه.'],
  'canonical_other:dead': ['Canonical tags name a page that does not open ({x})', 'وسم canonical يذكر صفحة لا تفتح ({x})', 'The tag tells Google that the original stands at an address that answers with an error, so Google has to choose an address by itself. Let the tag of every page name the address of the page itself.', 'يقول الوسم لجوجل إن الأصل في رابط يعطي خطأً، فتضطر جوجل إلى اختيار الرابط بنفسها. اجعلوا الوسم في كل صفحة يشير إلى رابط الصفحة نفسها.'],
  'canonical_cross:sub': ['Canonical tags tell Google that the original pages stand at {x}, not at {y}', 'وسم canonical يقول لجوجل إن الصفحات الأصلية في {x} وليس في {y}', 'If {x} is a copy for tests or an old address, let every page name its own address at {y}. Otherwise Google may show the other address, or none.', 'إذا كان {x} نسخة تجريبية أو عنواناً قديماً فاجعلوا كل صفحة تذكر عنوانها في {y}. وإلا فقد تعرض جوجل العنوان الآخر أو لا تعرض شيئاً.'],
  'canonical_missing:empty': ['Pages whose canonical tag is empty', 'صفحات فيها وسم canonical فارغ بلا رابط', 'The tag stands in the code, but without an address. Write the address of the page itself into it.', 'الوسم موجود في الكود لكنه بلا رابط. اكتبوا فيه رابط الصفحة نفسها.'],
  'canonical_missing:two': ['Pages with two canonical tags that contradict each other ({x})', 'صفحات فيها وسما canonical متعارضان ({x})', 'The tag tells Google which address is the original; with two different ones Google will likely ignore both. Delete the one that does not name the page itself ({z}). Two SEO plug-ins or a theme often cause this.', 'يخبر هذا الوسم جوجل أي رابط هو الأصل، ومع وسمين مختلفين تتجاهل جوجل الاثنين غالباً. احذفوا الوسم الذي لا يذكر رابط الصفحة نفسها ({z}). السبب عادةً إضافتان للسيو أو القالب.'],
  'no_viewport:fixed': ['Pages with a fixed desktop width on phones', 'صفحات بعرض ثابت لسطح المكتب على الجوال', 'Write width=device-width in the viewport tag. With a fixed width the phone shrinks the page.', 'اكتبوا width=device-width في وسم viewport. العرض الثابت يجعل الجوال يصغّر الصفحة.'],
  'title_length:generic': ['Titles that do not say what the page offers (like "Home")', 'عناوين لا توضح ما تقدمه الصفحة (مثل «الرئيسية»)', 'Name the business, the service and the city. Google may write its own title for a page like this.', 'اذكروا اسم المنشأة والخدمة والمدينة. قد تكتب جوجل عنواناً من عندها لصفحة كهذه.'],
  'lcp_slow:field': ['Main content loads slowly for real visitors (LCP {x} s, last 28 days)', 'المحتوى الرئيسي يُحمَّل ببطء عند الزوار الحقيقيين (LCP {x} ثانية، آخر 28 يوماً)', RULES.lcp_slow[6], RULES.lcp_slow[7]],
  'tbt_high:field': ['The site answers taps slowly for real visitors (INP {x} ms, last 28 days)', 'الموقع يتأخر بالاستجابة للنقر عند الزوار الحقيقيين (INP {x} ملّي ثانية، آخر 28 يوماً)', RULES.tbt_high[6], RULES.tbt_high[7]],
  'cls_high:field': ['Page jumps while loading for real visitors (CLS {x}, last 28 days)', 'الصفحة تهتز أثناء التحميل عند الزوار الحقيقيين (CLS {x}، آخر 28 يوماً)', RULES.cls_high[6], RULES.cls_high[7]],
  'mixed_content:media': ['Images or media loaded over http:// inside https pages', 'صور أو وسائط محمّلة عبر http داخل صفحات https', 'Load them over https. Browsers switch most images to https by themselves.', 'حمّلوها عبر https. تحوّل المتصفحات معظم الصور إلى https تلقائياً.'],
};
const fill = (s, v) => s.replace(/\{(\w)\}/g, (_, k) => (v[k] != null ? v[k] : ''));
/** One finding. sev: another level than the rule's own. variant: another text, see VARIANTS. */
export function makeIssue(id, vars = {}, { sev, variant } = {}) {
  const r = RULES[id]; const x = variant ? VARIANTS[id + ':' + variant] : r.slice(4);
  return { id, cat: r[0], sev: sev || r[1], scope: r[2], effort: r[3], count: 1, share: 1, ...(variant ? { variant } : {}), vars, en: fill(x[0], vars), ar: fill(x[1], vars), fixEn: fill(x[2], vars), fixAr: fill(x[3], vars), examples: [] };
}

/** The pages that opened, and among them those that were read: not the ones that are empty until JavaScript runs. */
function readPages(rawPages) {
  const opened = rawPages.filter((p) => p.isHtml && p.status >= 200 && p.status < 400 && !p.offsite && !p.parseError && !p.dupOf);
  // Some servers send an outline for robots (menu, heading, one sentence) and JavaScript builds the real page: what is not in the outline can still be on the page.
  const apps = opened.filter((p) => p.app && !p.shell); const outline = apps.length * 2 > opened.length && apps.filter((p) => p.seen < 120).length * 2 > apps.length; if (outline) for (const p of apps) p.outline = true;
  return { opened, outline, shells: opened.filter((p) => p.shell || p.outline), pages: opened.filter((p) => !p.shell && !p.outline) };
}

function analyze(R, rawPages) {
  const issues = [];
  // Pages that are empty until JavaScript runs, and pages that refused our checker, were not read. With most pages unread nothing is said about what the website lacks.
  const { opened, outline, shells, pages } = readPages(rawPages); const refused = rawPages.filter((p) => !p.offsite && REFUSED.has(p.status)).length + (R.crawl.closedToUs || 0);
  const known = pages.length > shells.length + refused; R.coverage = { read: pages.length, script: shells.length, refused, known };
  const second = new Set(); // the second address of a page that was already counted
  // A finding about pages needs at least one page; it counts by the share of pages it touches.
  const add = (id, affected, vars = {}, sev, variant) => {
    const x = makeIssue(id, vars, { sev, variant }); const list = affected || []; if (x.scope === 'page' && !list.length) return;
    if (x.scope === 'page') { x.count = list.length; x.share = Math.min(1, Math.round((list.length / Math.max(1, pages.length - second.size)) * 100) / 100); }
    x.examples = [...list.filter((u) => !/\?/.test(u)), ...list.filter((u) => /\?/.test(u))].slice(0, 5); issues.push(x); // /services/ says more to an owner than /?page_id=637
  };
  // A finding about the whole site that has a number and examples of its own.
  const addCount = (id, count, vars, examples = [], sev) => issues.push(Object.assign(makeIssue(id, vars, { sev }), { count, examples: examples.slice(0, 5) }));
  const pick = (f) => pages.filter((p) => !second.has(p) && f(p)).map((p) => p.url);
  const hc = R.hostChecks; const siteWide = (id, ...rest) => { if (known) add(id, null, ...rest); };
  const home = rawPages[0] || {}; const pathOf = (p) => { try { const x = new URL(p.final || p.url); return safeDecode(x.pathname + x.search); } catch (e) { return ''; } };
  // Contact, legal and shop pages, by their address or by a title that says nothing else ("تواصل معنا" as a call at the end of a service title does not count).
  const isUtility = (p) => isUtilityPage(p.final || p.url, p.title);
  // Pages that have nothing to do with the business: a casino in the title, or pages in Japanese: one that does not say so (lang), or several the home page does not link to. The home page itself, when its title was replaced.
  const spamWord = (t) => SPAM_TITLE.test(t || '') && !SPAM_TITLE.test(R.site.host.replace(/[-.]/g, ' ')); const linkedHome = new Set((home._internal || []).map(keyOf)); const east = EAST.test(home.title || '') ? [] : pages.filter((p) => p !== home && EAST.test(p.title || '')); const owned = (p) => /^(ja|zh|ko|th)/i.test(p.lang || ''); const unlinked = east.filter((p) => owned(p) && !linkedHome.has(keyOf(p.url)));
  const odd = [...pages.filter((p) => spamWord(p.title) && (p === home || !spamWord(home.title))), ...east.filter((p) => !owned(p)), ...(unlinked.length >= 3 ? unlinked : [])]; const strange = new Set(odd.flatMap((p) => [keyOf(p.url), keyOf(p.final || p.url)]));
  // technical
  if (!R.site.https) add(hc && hc.httpsWorks ? 'http_no_redirect' : 'not_https');
  if (hc && R.site.https && hc.httpOpens) add('http_no_redirect');
  if (hc && hc.altWarning) add('host_certificate', null, { x: hc.altHost, y: R.site.host });
  if (hc && hc.altStatus >= 200 && hc.altStatus < 300 && hc.altSame !== false) add('host_duplicate', null, { x: R.site.host, y: hc.altHost }, hc.altCanonical === 'main' ? 'info' : hc.altCanonical === 'none' ? 'medium' : 'low');
  if (R.robots.error) add('robots_error', null, { x: R.robots.error }); else if (!R.robots.found && !R.robots.unknown) add('robots_missing');
  if (R.robots.blocksAll) add('robots_blocks_all');
  // Google: a small website whose pages are all linked does not need a sitemap. One that is named and gone, empty, or full of other addresses is a mistake.
  if (!R.sitemap.found) add('sitemap_missing', null, { x: R.robots.sitemapGone || '' }, !R.robots.sitemapGone && R.crawl.complete ? 'info' : undefined, R.robots.sitemapGone ? 'named' : undefined);
  else if (R.sitemap.away) add('sitemap_missing', null, { x: R.sitemap.away }, undefined, 'away'); else if (!R.sitemap.urls) add('sitemap_missing', null, {}, undefined, 'empty'); else if (R.robots.found && !R.robots.sitemapListed) add('sitemap_not_in_robots', null, { x: R.robots.sitemapGone || '' }, undefined, R.robots.sitemapGone ? 'wrong' : undefined);
  if (R.soft404) add('soft_404');
  if (shells.length) { const empty = shells.filter((p) => p.shell); if (empty.length || !outline) add('js_only', empty.map((p) => p.url), {}, empty.length * 2 >= opened.length ? 'high' : 'medium'); else add('js_only', shells.map((p) => p.url), {}, 'medium', 'outline'); }
  // Dead pages: a few links to a page that is gone are a small repair; when a good part of the website is gone, that is the finding.
  const more = R.linkCheck.all === false ? '+' : ''; // not every link was asked: the number is the least there is
  const broken = R.linkCheck.broken; const gone = [...new Set([...rawPages.filter((p) => !p.offsite && isDead(p.status)).map((p) => p.url), ...broken.map((b) => b.to)])]; const asked = Math.max(1, rawPages.length + R.linkCheck.checked);
  const linkedDead = new Set(broken.map((b) => b.to)); const many = gone.length >= 3 && gone.length * 4 >= asked;
  const inLinks = new Set([...linkedDead].map((u) => stemOf(keyOf(u)))); const only = gone.filter((u) => !inLinks.has(stemOf(keyOf(u)))); // the rest is told with the link that leads there
  add('pages_error', many ? gone : only, {}, many && gone.length * 2 > asked ? 'critical' : many ? 'high' : only.length < 3 ? 'low' : 'medium', many && gone.length * 2 > asked ? 'most' : undefined);
  // The points are taken once. The number is that of all pages of the website (in the sitemap, or opened and not only linked by mistake) that show an error.
  if (!many && only.length) { const x = issues[issues.length - 1]; const shown = new Set([...only, ...rawPages.filter((p) => !p.offsite && isDead(p.status) && p.inSitemap).map((p) => p.url)]); x.count = shown.size; }
  if ((many ? gone : only).length && (more || !R.crawl.complete)) issues[issues.length - 1].least = true;
  const least = (n) => (more ? { x: `at least ${n}`, y: `${n} على الأقل` } : { x: String(n), y: String(n) });
  if (broken.length && !many) addCount('broken_links', broken.length, least(broken.length), broken.map((b) => b.to + '  ←  ' + b.from), broken.length < 3 ? 'low' : undefined);
  const lostFiles = (R.files && R.files.gone) || []; if (lostFiles.length) addCount('broken_files', lostFiles.length, { x: lostFiles.length }, lostFiles.map((b) => b.to + '  ←  ' + b.from));
  add('pages_unchecked', [...rawPages.filter((p) => !p.offsite && REFUSED.has(p.status)).map((p) => p.url), ...(R.closedToUs || [])]);
  const plainLinks = hc && hc.httpRedirects ? [...new Set(pages.flatMap((p) => p._plain || []))] : []; const hops = R.linkCheck.redirectLinks + plainLinks.length; if (hops >= 2) addCount('redirect_links', hops, { x: `at least ${hops}`, y: `${hops} على الأقل` }, [...(R.linkCheck.redirects || []), ...plainLinks]); // always the least: links on pages we did not read and links that only lack the last slash are not counted (26 Dec 2026: "32" where a checker counted 37 to 45)
  if (R.closedPages.length && !R.robots.blocksAll) { const all = R.closedShare > 0.6 && (R.closedPages.length >= 3 || R.robots.blocksRest); if (all || R.closedListed || R.closedPages.length >= 3) add('robots_blocks_pages', R.closedPages, { x: R.closedCount || R.closedPages.length }, all ? 'critical' : R.closedListed ? 'high' : 'medium'); }
  // noindex: closing legal pages and tag lists is normal. It is the main finding when the home page or most of the other pages are closed.
  const hidden = opened.filter((p) => p.noindex); const useful = (p) => p === home || (!isUtility(p) && !ARCHIVE.test(safeDecode(p.url))); const matter = opened.filter(useful); const shut = matter.filter((p) => p.noindex); const listed = shut.filter((p) => p.inSitemap);
  if (home.noindex || (shut.length >= 3 && shut.length * 2 > matter.length)) add('noindex', shut.map((p) => p.url), {}, 'critical', 'main');
  else {
    const menu = new Set((home._menu || []).map(keyOf)); const fromHome = new Set((home._internal || []).map(keyOf)); const inMenu = shut.filter((p) => menu.has(keyOf(p.url))); const near = shut.filter((p) => fromHome.has(keyOf(p.url)));
    if (listed.length) add('noindex', listed.map((p) => p.url), {}, 'high', 'listed'); else if (inMenu.length) add('noindex', inMenu.map((p) => p.url), {}, 'high', 'menu'); else if (near.length) add('noindex', near.map((p) => p.url), {}, 'medium', 'home'); else add('noindex', hidden.map((p) => p.url));
  }
  // What most pages show (a bar with the address, a list of services) says nothing about whether two of them are the same page: only the rest is compared.
  const often = new Map(); for (const p of pages) for (const g of [...(p._grams || []), ...(p._media || [])]) often.set(g, (often.get(g) || 0) + 1); const rare = (g) => pages.length < 4 || often.get(g) <= pages.length * 0.6;
  const itsOwn = new Map(pages.map((p) => [p, { text: new Set([...(p._grams || [])].filter(rare)), media: new Set([...(p._media || [])].filter(rare)) }]));
  const near = (x, y) => Math.abs(x.size - y.size) <= 0.05 * Math.max(x.size, y.size); const inBoth = (x, y) => [...x].filter((g) => y.has(g)).length;
  /** 0 to 1: how much of the text two pages have in common; null when neither has enough text of its own to say. */
  const alike = (a, b) => { const x = itsOwn.get(a); const y = itsOwn.get(b); const t = shared(x.text, y.text); return t != null ? t : Math.max(x.text.size, y.text.size) >= 12 ? 0 : null; };
  const samePage = (a, b) => {
    const x = itsOwn.get(a); const y = itsOwn.get(b); const pics = Math.max(x.media.size, y.media.size); const pictures = pics ? inBoth(x.media, y.media) / pics : null; const t = alike(a, b);
    if (t != null) return t >= 0.95 && near(x.text, y.text) && (pictures == null || pics < 3 || pictures >= 0.5);
    return pictures != null && pics >= 2 && pictures >= 0.9; // hardly any text of its own: the pictures and videos say it
  };
  // Canonical tags. The same page can have a second address; another page with other content must not be named as the original.
  const at = new Map(); for (const p of pages) for (const k of [keyOf(p.url), keyOf(p.final || p.url)]) if (!at.has(k)) at.set(k, p); const me = (p) => keyOf(p.final || p.url);
  const wrong = []; const names = new Map(); for (const p of pages) {
    if (!p.canonical || PAGED.test(p.url) || keyOf(p.canonical) === me(p) || stemOf(keyOf(p.canonical)) === stemOf(me(p))) continue; const t = at.get(keyOf(p.canonical)); if (!t || t === p) continue; const part = alike(p, t); const [n1, n2] = [itsOwn.get(p).text.size, itsOwn.get(t).text.size];
    if (part != null ? part < 0.5 || (part < 0.95 && t.title !== p.title) || Math.min(n1, n2) < 0.6 * Math.max(n1, n2) : // a copy has the same text and about its length; a paragraph that also stands on the home page makes no copy
      t === home && t.title !== p.title && p.words > 0) { wrong.push(p); names.set(t.final || t.url, (names.get(t.final || t.url) || 0) + 1); }
  }
  const lost = pages.filter((p) => p.canonicalDead && !p.noindex); const target = [...names].sort((a, b) => b[1] - a[1])[0];
  // One page at two addresses, both in use: linked, or listed in the sitemap. When the canonical tag of one names the other, that is settled the way Google asks.
  const twins = []; const used = new Set(rawPages.flatMap((p) => (p._internal || []).map(keyOf))); const live = (p) => p === home || p.inSitemap || used.has(keyOf(p.url));
  // /library/ and /library-ar/ with the same text: the translation is missing, "choose one address" would be the wrong advice.
  const speaks = (p) => (/(^|[/_-])(ar|arabic)([/_-]|$|\.)|[?&](lang|language|locale|hl)=ar/i.test(pathOf(p)) ? 'ar' : /(^|[/_-])(en|english)([/_-]|$|\.)|[?&](lang|language|locale|hl)=en/i.test(pathOf(p)) ? 'en' : null); const untranslated = (p) => { const l = speaks(p); return (l === 'ar' && p.ar < 0.2) || (l === 'en' && p.ar > 0.6); };
  for (let i = 0; i < pages.length; i++) for (let j = i + 1; j < pages.length; j++) {
    const a = pages[i]; const b = pages[j]; if (second.has(b) || second.has(a) || a.title !== b.title || a.lang !== b.lang || !live(a) || !live(b) || !samePage(a, b) || untranslated(a) || untranslated(b)) continue;
    second.add(b); a.twin = true; b.twinOf = a.final || a.url; if (!(b.canonical && at.get(keyOf(b.canonical)) === a) && !(a.canonical && at.get(keyOf(a.canonical)) === b)) twins.push(b);
  }
  // The second address of a page is not one more page with a wrong tag.
  const astray = wrong.filter((p) => !second.has(p)); const toHome = target && at.get(keyOf(target[0])) === home; const said = target && safeDecode(target[0]);
  if (astray.length) add('canonical_other', astray.map((p) => p.url), { x: said, y: said }, astray.length >= 3 || astray.length * 4 >= pages.length - second.size ? 'high' : 'medium', toHome ? 'home' : undefined);
  else if (lost.length) add('canonical_other', lost.map((p) => p.url), { x: safeDecode(lost[0].canonical) }, 'medium', 'dead');
  add('address_twice', twins.map((p) => `${p.final || p.url}  =  ${p.twinOf}`));
  // The host a canonical tag names: www or not, http or https, a copy for tests, another website.
  const hostIn = (p) => new URL(p.canonical).host.toLowerCase(); const mine = R.site.host.toLowerCase(); const tagged1 = pages.filter((p) => p.canonical); const urls = (list) => list.map((p) => p.url);
  const alt = tagged1.filter((p) => hostIn(p) !== mine && sameSite(hostIn(p), mine)); const plain = R.site.https ? tagged1.filter((p) => hostIn(p) === mine && /^http:/i.test(p.canonical)) : [];
  if (hc && hc.altRedirects && alt.length) add('canonical_redirect', urls(alt), { x: hc.altHost, y: R.site.host }); else if (hc && hc.httpRedirects && plain.length) add('canonical_redirect', urls(plain), { x: 'http://' + mine, y: 'https://' + mine });
  const abroad = tagged1.filter((p) => !sameSite(hostIn(p), mine)); const other = abroad.filter((p) => siteName(hostIn(p)) !== siteName(mine)); 
  if (other.length) add('canonical_cross', urls(other));
  else if (abroad.length) { // an Arabic part on ar.clinic.com is a normal choice; a copy for tests is not, and neither is another address for every page
    const x = hostIn(abroad[0]); const forTests = /^(staging|stage|dev|develop|test|testing|demo|beta|old|new|preview|tmp|temp|sandbox|backup)\d*[.-]/.test(x);
    if (forTests || (abroad.length >= 3 && abroad.length * 2 >= pages.length)) add('canonical_cross', urls(abroad), { x, y: mine }, forTests ? 'high' : 'medium', 'sub');
  }
  const twoTags = pages.filter((p) => p.canonicals > 1 && !p.noindex && !second.has(p)); const strays = twoTags.filter((p) => !p._canons.some((u) => stemOf(keyOf(u)) === stemOf(me(p)))); if (twoTags.length) add('canonical_missing', urls([...strays, ...twoTags.filter((p) => !strays.includes(p))]), { x: (strays[0] || twoTags[0])._canons.slice(0, 2).map(safeDecode).join(' · '), z: safeDecode(((p) => p._canons.find((u) => !sameSite(new URL(u).host, R.site.host)) || p._canons.find((u) => stemOf(keyOf(u)) !== stemOf(me(p))) || p._canons[1])(strays[0] || twoTags[0])) }, strays.length * 4 >= pages.length - second.size ? 'medium' : 'low', strays.length ? 'astray' : 'two'); else { const bare1 = pages.filter((p) => !p.canonical && !p.noindex && !second.has(p)); const hollow = bare1.filter((p) => p.emptyCanonical); if (hollow.length && hollow.length === bare1.length) add('canonical_missing', urls(hollow), {}, undefined, 'empty'); else add('canonical_missing', urls(bare1)); }
  // Slow the first time and quick the second: the pages were not in the website's cache, or our own reading slowed the server down. That is not told.
  // A result without the second look (made before 26 Dec 2026) is told as it was.
  const timedPages = pages.map((p) => p.ms).filter((x) => x != null).length; const middle = middleTime(pages.map((p) => p.ms)); const second2 = R.slowAgain && R.slowAgain.times.length >= 3 ? [...R.slowAgain.times].sort((x, y) => x - y)[Math.floor(R.slowAgain.times.length / 2)] : null;
  if (middle != null && middle > SLOW_MS && !(second2 != null && second2 <= SLOW_MS)) issues.push(Object.assign(makeIssue('slow_server', { x: (middle / 1000).toFixed(1), n: timedPages, y: second2 == null ? '' : (second2 / 1000).toFixed(1), m: second2 == null ? '' : R.slowAgain.times.length }, second2 == null ? {} : { variant: 'again' }), { count: timedPages, examples: [] }));
  const active = pick((p) => p.mixedActive > 0); if (active.length) add('mixed_content', active); else add('mixed_content', pick((p) => p.mixed > 0), {}, 'low', 'media');
  const wide = (list, sev = 'high') => (list.length < 3 && list.length * 10 < pages.length ? 'low' : list.length * 4 < pages.length ? 'medium' : sev); // a page or two of many are a small repair
  const deskOnly = pick((p) => !p.viewport); add('no_viewport', deskOnly, {}, wide(deskOnly)); if (!issues.some((i) => i.id === 'no_viewport')) add('no_viewport', pick((p) => p.fixedWidth), {}, 'high', 'fixed');
  add('lang_missing', pick((p) => !p.lang));
  const english1 = (p) => { if (p.lang && !/^(ar|en)/i.test(p.lang)) return false; // /ar/ is also Argentina, in Spanish
     const x = new URL(p.final || p.url); return (/^\/(ar|arabic)([-_][a-z]{2})?(\/|$|\.)/i.test(x.pathname) || /[?&](lang|language|locale|hl)=ar\b/i.test(x.search) || /^(ar|arabic)\./i.test(x.host)) && p.words >= 40 && p.ar < 0.2; };
  // It counts by its share of the Arabic part: one page is all of it when it is the only one we read.
  const notYet = pages.filter((p) => !second.has(p) && !p.noindex && english1(p)); const inPart = pages.filter((p) => !second.has(p) && !p.noindex && speaks(p) === 'ar').length; add('untranslated', urls(notYet), {}, undefined, notYet.length >= inPart ? 'all' : undefined);
  if (notYet.length) Object.assign(issues[issues.length - 1], { share: Math.min(1, Math.round((notYet.length / Math.max(1, inPart)) * 100) / 100), least: !R.crawl.complete });
  add('lang_mismatch', pick((p) => p.lang && p.words > 80 && !english1(p) && ((/^en/i.test(p.lang) && p.ar > 0.6) || (/^ar/i.test(p.lang) && p.ar < 0.2))));
  const inArabic = pages.filter((p) => p.words > 80 && p.ar > 0.6); const inEnglish = pages.filter((p) => p.words > 80 && p.ar < 0.2); const arPages = inArabic.length; const enPages = inEnglish.length;
  // The same page in two languages: equal addresses once the language part (/ar/, /en/, ?lang=) is taken out.
  const bare = (p) => { const x = new URL(p.final || p.url); return samePath(x.pathname).toLowerCase().split('/').filter((d) => d && !/^(ar|en|arabic|english)([-_][a-z]{2})?$/.test(d)).join('/') + x.search.replace(/[?&](lang|language|locale|hl)=[^&]*/gi, ''); };
  const english = new Map(inEnglish.map((p) => [bare(p), p])); const tagged = (p) => p && p.hreflang && p.hreflang.length > 0;
  // ... or the language button of each of the two leads to the other.
  const leads = (p, q) => (p._switch || []).some((l) => at.get(keyOf(l)) === q || keyOf(l) === me(q)); const partner = (p) => english.get(bare(p)) || inEnglish.find((q) => leads(p, q) && leads(q, p));
  // Tags Google cannot use: a page that names others and not itself, or two languages at one address (every version needs its own, and must list itself).
  const deaf = pages.filter((p) => { if (second.has(p) || !p._alt || p._alt.length < 2 || p.noindex) return false; const mineToo = new Set([me(p), keyOf(p.url), ...(p.canonical ? [keyOf(p.canonical)] : [])].map(stemOf)); const at1 = new Map(); for (const a of p._alt) if (a.code !== 'x-default') { const k = stemOf(keyOf(a.url)); at1.set(k, new Set([...(at1.get(k) || []), a.code.split('-')[0]])); } return !p._alt.some((a) => mineToo.has(stemOf(keyOf(a.url)))) || [...at1.values()].some((l) => l.size > 1); });
  if (deaf.length >= 2 || (deaf.length && pages.length < 4)) { add('no_hreflang', deaf.map((p) => p.url), {}, undefined, 'wrong'); }
  else if (!R.sitemap.hreflang && inArabic.some((p) => { const o = partner(p); return o && !tagged(p) && !tagged(o); })) add('no_hreflang');
  if (!issues.some((i) => i.id === 'host_duplicate' || i.id === 'redirect_links')) add('host_mixed_links', pick((p) => p.hostMix > 0)); // the same cause is told once
  if (R.crawl.complete) add('deep_pages', pick((p) => p.depth != null && p.depth > 3)); // with pages left unread there may be a shorter way over one of them
  if (R.orphans) R.orphans = R.orphans.filter((u) => !strange.has(keyOf(u))); 
  const orphanVars = (n) => (R.orphansLeast ? { x: `at least ${n}`, y: `${n} على الأقل` } : { x: n, y: n });
  if (R.orphans && R.orphans.length) addCount('orphan_pages', R.orphans.length, orphanVars(R.orphans.length), R.orphans, R.orphans.length < 3 ? 'low' : undefined);
  if (R.blockedResources && R.blockedResources.length) addCount('resources_blocked', R.blockedCount || R.blockedResources.length, { x: R.blockedCount || R.blockedResources.length }, R.blockedResources.map((r) => R.site.origin + r));
  // on-page
  const untitled = pick((p) => !p.title); const arabic1 = pages.filter((p) => !second.has(p) && (p.ar > 0.5 || speaks(p) === 'ar')); // often one language is the one that was forgotten
  add('title_missing', untitled, {}, wide(untitled), untitled.length >= 2 && arabic1.length === untitled.length && arabic1.every((p) => !p.title) && pages.some((p) => p.title) ? 'arabic' : undefined);
  // Pages that Google is told to skip or to read as a copy, and page 2 of a list, may repeat a title.
  // A second address of the same page is told as such (address_twice).
  const copies = new Set(wrong); const own = pages.filter((p) => !p.noindex && !PAGED.test(p.url) && !second.has(p) && (!p.canonical || copies.has(p) || stemOf(keyOf(p.canonical)) === stemOf(me(p))));
  const sample = (t) => LEFTOVER.some((re) => re.test(t || '')); // three empty posts called "Your blog post" are told as leftovers: they need no better title
  // An Arabic page that is not translated yet has the title and the description of its English original. It is told once, as untranslated, and is no
  // second page here. Seen on 26 Dec 2026: 35 of 40 pages of one clinic "shared a title", and 33 of them were such pairs. Where that finding is told,
  // the short pages of the Arabic part (under 40 words, too few to be named there) are left out as well.
  const waiting = new Set(notYet.length ? pages.filter((p) => speaks(p) === 'ar' && untranslated(p)) : []);
  const dup = (field) => { const said = (p) => (sample(p[field]) ? '' : (p[field] || '').trim().toLowerCase()); const m = new Map(); for (const p of own) { const v = said(p); if (v && !waiting.has(p)) m.set(v, [...(m.get(v) || []), p]); } const groups = [...m.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length); const last = (p) => (p === home ? 2 : /\?/.test(p.url) ? 1 : 0); return { list: groups.flatMap((g) => [...g].sort((a, b) => last(a) - last(b))), same: groups.length ? groups[0][0][field].trim() : '' }; };
  const told2 = (id, d, sev, variant) => { add(id, urls(d.list), {}, sev, variant); if (d.list.length) Object.assign(issues[issues.length - 1], { same: d.same.slice(0, 160), examples: urls(d.list).slice(0, 5) }); }; // the text they share, for the example in the report
  const titles = dup('title'); const sameTitle = titles.list; const among = new Set(sameTitle.map((p) => p.title.trim().toLowerCase())).size;
  // One title for (nearly) the whole website, or one for each language: no page says what it is about.
  told2('title_duplicate', titles, sameTitle.length >= 4 * among && sameTitle.length * 10 >= own.length * 6 ? 'high' : undefined, sameTitle.some((p) => p.leftover) ? 'sample' : undefined);
  const dull = pick((p) => p.title && !p.noindex && GENERIC_TITLE.test(p.title.trim()));
  if (dull.length) add('title_length', dull, {}, 'low', 'generic'); else add('title_length', pick((p) => p.title && (p.title.length < 15 || p.title.length > 65)));
  // An Arabic page whose title is in English. The name of the business, which stands in most titles, does not count. In a title that holds Arabic too only plain English
  // words are told, not the name of a treatment («HIFU | العيادة»). An English page where only the patients write Arabic is an English page.
  const pieces = (t) => String(t || '').split(TITLE_CUT).flatMap((x) => x.split(/(?<=[\u0600-\u06FF])\s+(?=[a-z])|(?<=[a-z0-9.!?])\s+(?=[\u0600-\u06FF])/i)).map((x) => x.trim()).filter(Boolean); const lowTitles = own.map((p) => (p.title || '').toLowerCase()); const inTitles = new Map(); const howMany = (x) => { if (!inTitles.has(x)) inTitles.set(x, lowTitles.filter((t) => t.includes(x)).length); return inTitles.get(x); };
  const foreignTitle = (p) => {
    if (!p.title || p.ar <= 0.6 || p.words <= 80 || (/^en/i.test(p.lang || '') && !(p._h1 || []).some((x) => /[\u0620-\u064A]/.test(x)) && p._arHeads < 0.5)) return false; const mineOnly = pieces(p.title).filter((x) => { const n = howMany(x.toLowerCase()); return !(n >= 3 && n * 5 >= own.length * 2); }); const said = mineOnly.length ? mineOnly.join(' ') : p.title; if (/[\u0600-\u06FF]/.test(said)) return false;
    const w = said.match(/[a-z][a-z'’.-]*/gi) || []; return /[\u0600-\u06FF]/.test(p.title) ? w.some((x) => x.length > 2) && w.every((x) => PLAIN_ENGLISH.test(x.replace(/[^a-z]/gi, ''))) : w.some((x) => x.length > 2);
  };
  const latin = own.filter((p) => foreignTitle(p) && !untranslated(p)); if (latin.length) add('title_language', urls(latin), { x: latin[0].title.slice(0, 60) });
  add('desc_missing', pick((p) => !p.desc && !p.noindex));
  told2('desc_duplicate', dup('desc'));
  add('desc_length', pick((p) => p.desc && (p.desc.length < 70 || p.desc.length > 165)));
  add('h1_missing', pick((p) => !p.h1n));
  add('h1_multiple', pick((p) => p.h1n > 1));
  const noAlt = new Set(pages.flatMap((p) => p._noAlt || [])).size; const fileAlt = new Set(pages.flatMap((p) => p._fileAlt || []));
  if (fileAlt.size) add('img_alt', pick((p) => p.noAlt > 0 || p._fileAlt.length), { x: new Set([...pages.flatMap((p) => p._noAlt || []), ...fileAlt]).size }, undefined, 'names'); else add('img_alt', pick((p) => p.noAlt > 0), { x: noAlt });
  const leftovers = pages.filter((p) => p.leftover && !second.has(p)); const holes = pages.filter((p) => p.hole && !second.has(p));
  if (leftovers.length) add('leftovers', leftovers.map((p) => p.url), { x: [...new Set(leftovers.map((p) => p.leftover))].slice(0, 2).join(' · ') }, leftovers.length >= 3 && leftovers.length * 10 >= pages.length - second.size ? 'medium' : undefined); else if (holes.length) add('leftovers', holes.map((p) => p.url), { x: holes[0].hole }, undefined, 'markup');
  if (leftovers.length) issues[issues.length - 1].least = true; // we know the usual samples, not all of them
  add('img_dims', pick((p) => p.imgs && p.noDims / p.imgs > 0.5));
  const noPic = pick((p) => !p.ogPic); if (pages.some((p) => p.og)) add('og_missing', noPic, {}, undefined, 'picture'); else add('og_missing', noPic);
  // content (shown, not scored)
  const unfilled = pages.filter((p) => p.empty && p !== home && !p.noindex && !p.app && !p.shell && !second.has(p) && !isUtility(p)); add('empty_pages', urls(unfilled));
  add('thin_content', pages.filter((p) => !p.noindex && p.words < 300 && !isUtility(p) && !unfilled.includes(p)).map((p) => p.url));
  // One page counts once, at the address its canonical tag names; the Arabic and the English version of a page are one page for the visitor.
  // Two pages are taken for one another's translation when their addresses are equal without the language part, or when they carry language tags.
  const once = (list) => new Map(list.filter((p) => !p.noindex && !second.has(p)).map((p) => [stemOf(p.canonical && !copies.has(p) && sameSite(hostIn(p), mine) ? keyOf(p.canonical) : me(p)), p])); const inAr = once(pages.filter((p) => p.ar > 0.5)); const inEn = once(pages.filter((p) => p.ar <= 0.5));
  const few = Math.min(inAr.size, inEn.size); const names1 = new Set([...inAr.values()].map(bare)); const pairs = few && Math.min(few, [...inEn.values()].filter((p) => names1.has(bare(p)) || tagged(p)).length); const indexable = inAr.size + inEn.size - pairs;
  if (indexable < 10 && R.crawl.complete && R.crawl.skipped < 3) { if (known) add('few_pages', null, { x: indexable }, undefined, few && !pairs ? 'both' : undefined); }
  const articleData = (p) => [...(p._top || [])].filter((o) => typesOf(o).some((t) => ARTICLE_TYPES.includes(t))); // markup of the page itself, not of an article it mentions
  // An article: a page inside a blog folder, or with the data of a post. Some plug-ins put "Article" on every page, the home page too: then it proves nothing.
  const isRoot = (p) => /^\/((ar|en|arabic|english)([-_][a-z]{2})?\/?)?(index\.\w+)?(\?|$)/i.test(pathOf(p)); const everywhere = isRoot(home) && articleData(home).length > 0; const menu = new Set((home._menu || []).map(keyOf));
  const parents = new Set(); // addresses with other pages below them: /blogs/news with /blogs/news/one-post
  for (const u of new Set(rawPages.flatMap((p) => [p.url, ...(p._internal || [])]))) { const k = stemOf(keyOf(u)).split('?')[0]; const cut = k.lastIndexOf('/'); if (cut > k.indexOf('/') && !/^(feed|amp|embed|trackback|print|attachment|page|comment-page-\d+|\d+)$/.test(k.slice(cut + 1))) parents.add(k.slice(0, cut)); }
  const afterBlog = (p) => { const path = pathOf(p); const m = BLOG_PATH.exec(path); return m ? path.slice(m.index + m[0].length) : ''; };
  const isArticle = (p) => {
    const rest = afterBlog(p); if (isRoot(p) || p.list || PAGED.test(p.url) || LIST_PART.test(rest) || parents.has(stemOf(me(p))) || [...(p._top || [])].some((o) => typesOf(o).some((t) => LIST_TYPES.includes(t)))) return false;
    const data = articleData(p); if (data.length > 1) return false;
    // "Article" alone also stands on pages: then it counts only outside the main menu, and not where WordPress says it is a page.
    if (data.length === 1 && (typesOf(data[0]).some((t) => POST_TYPES.includes(t)) || !(everywhere || p.fixed || menu.has(keyOf(p.url)) || menu.has(me(p))))) return true;
    return rest.length > 0;
  };
  if (!pages.some((p) => isArticle(p) || p.blogLink || BLOG_PATH.test(pathOf(p)))) siteWide('no_blog');
  // Pages that hold the same text although their titles promise different things. What also stands on the home page or the contact page is the frame of the website; the
  // words of the two titles do not count. A sentence of its own makes a page of its own (doctors, branches, products), and so do other films, and other pictures beside a
  // short text (galleries). On articles the picture above the text changes nothing. Lists, legal pages, second addresses and the two languages of a page are left out.
  const frame = new Set(pages.filter((p) => p === home || isUtility(p)).flatMap((p) => [...(p._grams || [])])); const stemWord = (w) => w.replace(/[^\p{L}\p{N}]/gu, '').replace(/^\u0648?[\u0628\u0644\u0643\u0641]?(?:\u0627\u0644|\u0644)?(?=[\u0600-\u06FF]{3})/, '');
  const texts = pages.length < 4 ? [] : own.filter((p) => p !== home && !isRoot(p) && !p.leftover && !p.list && !isUtility(p) && !ARCHIVE.test(safeDecode(p.url))).map((p) => ({ p, own: [...(p._grams || [])].filter((g) => !frame.has(g)), media: itsOwn.get(p).media, article: isArticle(p), title: new Set(`${p.title} ${(p._h1 || []).join(' ')}`.toLowerCase().split(/\s+/).map(stemWord).filter((w) => w.length > 2)) })).filter((x) => x.own.length >= 100);
  for (const x of texts) x.all = new Set(x.own); const same = new Map();
  const copied = (x, y) => {
    if (Math.abs(x.own.length - y.own.length) > 0.12 * Math.max(x.own.length, y.own.length) || x.p.title.trim().toLowerCase() === y.p.title.trim().toLowerCase() || speaks(x.p) !== speaks(y.p) || untranslated(x.p) || untranslated(y.p)) return false;
    let hit = 0; let asked = 0; for (let i = 0; i < x.own.length; i += 12) { asked++; if (y.all.has(x.own[i])) hit++; } if (hit * 2 < asked) return false; // a quick look first
    const only = (a, b) => [...a].filter((m) => !b.has(m)).length; const mineToo = only(x.media, y.media); const yours = only(y.media, x.media); const films = only(x.p._films, y.p._films) + only(y.p._films, x.p._films); const other = !(x.article && y.article) && ((mineToo && yours) || mineToo + yours >= 3);
    if (films) return false; const plainText = (z) => z.own.filter((g) => !g.split(' ').some((w) => { const v = stemWord(w); return x.title.has(v) || y.title.has(v); })); const a = plainText(x); const b = new Set(plainText(y)); return Math.min(a.length, b.size) >= (other ? 300 : 80) && a.filter((g) => b.has(g)).length >= (x.article && y.article ? 0.95 : 0.99) * Math.max(a.length, b.size); // a doctor or a branch differs in a few words, an article does not
  };
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) if (!same.has(texts[j].p) && copied(texts[i], texts[j])) same.set(texts[j].p, same.get(texts[i].p) || texts[i].p);
  if (same.size) { const both = new Set([...same.keys(), ...same.values()]); add('copied_pages', [...same].map(([b, a]) => `${b.final || b.url}  =  ${a.final || a.url}`), { x: both.size }); const c = issues[issues.length - 1]; c.count = both.size; c.share = Math.min(1, Math.round((both.size / Math.max(1, pages.length - second.size)) * 100) / 100); }
  // business details on the site
  const E = R.entity;
  // Google asks a LocalBusiness for a name and an address, an Organization for nothing. Markup with gaps is never worse than no markup, so one finding takes points.
  if (!E.found) siteWide('no_entity_schema');
  else if (E.broken) { /* schema_errors says it */ }
  else if (!E.local) siteWide('org_not_local');
  else if (!E.microdata) {
    const miss = []; if (!E.named) miss.push('name'); if (!E.address) miss.push('address'); if (!E.telephone) miss.push('telephone'); const small = !miss.length; if (!E.hours) miss.push('openingHours'); if (!E.geo) miss.push('geo');
    if (miss.length) siteWide('schema_incomplete', { x: miss.join(', ') }, small ? 'info' : 'low'); if (!E.sameAs) siteWide('no_sameas');
  }
  const slips = pick((p) => p.schemaErr > 0); const slip = (pages.find((p) => p.schemaErr > 0) || {}).schemaSlip; const SLIP = { comma: ['a comma too many', 'فاصلة زائدة'], line: ['a line break inside a text', 'سطر مكسور داخل نص'] }[slip] || ['invalid JSON-LD', 'JSON-LD غير صالح']; add('schema_errors', slips, { x: SLIP[0], y: SLIP[1] });
  // The point in the code against the maps of the website. A map that names its place in a way we cannot read could be the right one: then nothing is said. Short links are
  // on most websites: beside them only the one map that stands in the page counts, in the same town, and only when the website speaks of no branches. A link to the map of
  // a hospital, a hotel or a partner is not the clinic's own map: the name in it has to share a word with the website.
  const ownName = nameWords([R.site.host.replace(/\.[a-z.]+$/, ''), home.title, ...(home._h1 || []), E.name].join(' ')); const ours = (n) => !n || nameWords(n).some((w) => ownName.some((v) => v.includes(w) || (v.length > 3 && w.includes(v))));
  const points = pages.flatMap((p) => p._points || []); const pinned = pages.flatMap((p) => p._pins || []).filter((q) => ours(q[3])); const blindMaps = pages.reduce((n, p) => n + (p._mapsBlind || 0), 0); const shortLinks = pages.some((p) => p._mapLinksBlind); const framed = pinned.filter((q) => q[4] === 'frame'); const oneFrame = new Set(framed.map((q) => q.slice(0, 2).map((n) => n.toFixed(3)).join())).size === 1 && !pages.some((p) => p._branches);
  let away = shortLinks ? (oneFrame ? pointIsOff(points, framed, blindMaps) : null) : pointIsOff(points, pinned, blindMaps); if (shortLinks && away > 15) away = null; const odd1 = oddPoint(points); if (odd1 !== 'swapped' && away != null) { const exact = pinned.filter((q) => q[2] <= 1).sort((a, b) => kmBetween(points[0], a) - kmBetween(points[0], b))[0]; const km = { x: away < 10 ? away.toFixed(1) : Math.round(away) }; if (exact) add('map_point', null, { ...km, a: exact[0].toFixed(6), b: exact[1].toFixed(6) }, undefined, 'known'); else add('map_point', null, km); } else if (odd1) add('map_point', null, {}, undefined, odd1);
  const slipped = issues.find((i) => i.id === 'schema_errors'); if (slipped && issues.some((i) => i.id === 'map_point') && pages.some((p) => (p._slips || []).some((o) => o && o.geo))) { slipped.fixEn += ' Correct the place (geo) in the same step: once the code can be read, the wrong place is read too.'; slipped.fixAr += ' وصحّحوا معه رقمي المكان (geo): عندما يصبح الكود مقروءاً تقرأ محركات البحث المكان الخاطئ أيضاً.'; }
  // The city: named in the text of the website, and missing where Google and the searcher look first. The home page counts in all its languages: "/" can be a page that only
  // asks for the language. An online shop sells to the whole country.
  const isCart = (u) => /\/(cart|checkout|basket)(\/|$|\.)/i.test(new URL(u).pathname); const shopName = /online (?:store|shop)|order online|shop online|متجر|تسوق/i.test(`${home.title || ''} ${(home._h1 || []).join(' ')}`); const goods = pages.some((p) => (p.schema || []).includes('Product') || (p._internal || []).some((u) => /\/(collections|products?|shop)(\/|$)/i.test(new URL(u).pathname))); const carts = pages.some((p) => (p._internal || []).some(isCart));
  const visited = /clinic|cent(?:er|re)|medical|dent|physio|therap|doctor|\bdr\b|hospital|salon|restaurant|studio|عياد|مركز|دكتور|طبيب|مستشفى|صالون|مطعم|مكتب/i.test(`${home.title || ''} ${(home._h1 || []).join(' ')}`); // people go there
  const sells = !E.local && ((goods && carts) || ((goods || carts) && (shopName || !visited)));
  const city = cityOf(pages.map((p) => p._cities), { locality: E.locality || '', contact: pages.filter((p) => CONTACT_PATH.test(pathOf(p))).map((p) => p._cities), home: home._cities });
  const fronts = pages.filter((p) => p === home || isRoot(p)).map((p) => [p.title || '', ...(p._h1 || [])].join(' | ')).join(' | '); const both2 = pages.some((p) => p.ar > 0.5) && pages.some((p) => p.ar < 0.1 && p.words > 30); // two languages have two home pages: say which one is meant
  if (city && !sells && pages.includes(home) && home.title && !saysWhere(fronts)) add('home_no_city', null, { x: city.en, y: city.ar, ...(both2 ? home.ar > 0.5 ? { e: 'Arabic ', l: ' بالعربية' } : { e: 'English ', l: ' بالإنجليزية' } : {}) }, undefined, namesJordan(home.title) ? 'country' : home.h1n ? undefined : 'title'); const noCity = issues.find((i) => i.id === 'home_no_city'); if (noCity) noCity.quote = home.title.slice(0, 160); // so the owner sees which line is meant
  // A clinic in an Arab country without a page in Arabic: said only when the website names no Arabic version that we did not read (runAudit asked for it). Reviews or an address in
  // Arabic on an English page are no Arabic page, and neither is Persian.
  const place1 = city ? (/^(?:Istanbul|London|Berlin)$/.test(city.en) ? null : city) : pages.filter((p) => p._jordan).length >= 2 || (E.locality && namesJordan(E.locality)) ? { en: 'Jordan', ar: 'الأردن' } : null; const arabicPage = (p) => !/^(?:fa|ur|ku)/i.test(p.lang || '') && ((p.ar >= 0.5 && p.words >= 2) || p.ar * p.words >= 120 || (p._arabicCode > 400 && (/^ar/i.test(p.lang || '') || p.app)));
  if (place1 && !sells && (R.crawl.complete || pages.length >= 8) && !pages.some(arabicPage) && !R.arabicUnread) { if (known) add('no_arabic', null, { x: place1.en, y: place1.ar }, undefined, pages.some((p) => p.langButton) ? 'button' : undefined); }
  // "from 1 review", «من تقييم واحد»: the number decides the form of the word, in both languages.
  const reviews = (n) => { const k = +n % 100; return n === '1' ? [' from 1 review', ' من تقييم واحد'] : n === '2' ? [' from 2 reviews', ' من تقييمين'] : [' from ' + n + ' reviews', ' من ' + n + (k >= 3 && k <= 10 ? ' تقييمات' : k > 10 ? ' تقييماً' : ' تقييم')]; };
  const selfRated = pages.filter((p) => p.selfRating && !second.has(p)); const unseen = selfRated.filter((p) => !p.ratingSeen); const rate = ((unseen[0] || selfRated[0]) || {}).selfRating || ['', '']; if (selfRated.length) add('self_rating', (unseen.length ? unseen : selfRated).map((p) => p.url), { x: rate[0] + (rate[1] ? reviews(rate[1])[0] : ''), y: rate[0] + (rate[1] ? reviews(rate[1])[1] : '') }, unseen.length ? undefined : 'info', unseen.length ? undefined : 'seen');
  // The contact page can hold all three. When there is one and none was read, nothing is called missing.
  const contacts = [...new Set(pages.flatMap((p) => p._contact || []))]; const contactUnread = contacts.length > 0 && !contacts.some((u) => at.has(keyOf(u))) && !pages.some((p) => CONTACT_PATH.test(pathOf(p)));
  const each = pages.filter((p) => !second.has(p)); const canCall = each.filter((p) => p.tel > 0 || p.wa > 0); if (known && each.length >= 5 && canCall.length && canCall.length * 2 < each.length && !each.some((p) => p.widget)) add('few_call_links', pick((p) => !p.tel && !p.wa), { x: canCall.length, y: each.length });
  if (!contactUnread) { if (!pages.some((p) => p.tel > 0)) siteWide('no_tel', {}, undefined, pages.some((p) => p.otherOnPhone) ? 'desktop' : undefined); if (!pages.some((p) => p.wa > 0)) siteWide('no_whatsapp'); if (!pages.some((p) => p.map > 0)) siteWide('no_map'); }
  const phones = new Set(pages.flatMap((p) => p.phones || []));
  const callable = [...phones].filter((n) => !/(\d)\1{6}/.test(n)); // one digit seven times in a row is a sample in a table, not a line (26 Dec 2026: three of the eight "different numbers" of one website)
  if (callable.length > 3) add('phones_many', null, { x: callable.length });
  // AI readiness. The search crawlers decide whether a site can be found; the "-user" ones only open a page someone asked about.
  if (R.robots.aiBlocked.length) add('ai_bots_blocked', null, { x: R.robots.aiBlocked.join(', ') }, R.robots.aiBlocked.some((b) => !/-user$/.test(b)) ? 'high' : 'medium');
  if (!pages.some((p) => p.faq || p.faqLink)) siteWide('no_faq');
  const counted = pages.filter((p) => (p.figures || []).length && !second.has(p)); if (counted.length) add('script_figures', counted.map((p) => p.url), { x: [...new Set(counted[0].figures)].slice(0, 4).join(', ') });
  const subs = pages.reduce((n, p) => n + (p.subHeads || 0), 0); const qs = pages.reduce((n, p) => n + (p.qHeads || 0), 0);
  if (subs >= 10 && qs / subs < 0.1) add('few_questions');
  if (!R.llms) add('no_llms');
  // GEO — content pages only (150+ words, not contact/privacy, indexable)
  const gp = pages.filter((p) => p.geo && p.geo.applicable && !p.noindex && !second.has(p)); // the second address of a page is not another page
  const gpick = (f) => gp.filter(f).map((p) => p.url);
  add('geo_below_bar', gpick((p) => !p.geo.pass));
  add('geo_no_date', gpick((p) => isArticle(p) && !p.geo.m.machineDate && !p.geo.m.visibleDate));
  add('geo_no_sources', gpick((p) => isArticle(p) && p.geo.m.words >= 300 && !p.geo.m.sourced));
  add('geo_no_stats', gpick((p) => p.geo.m.stats === 0 && !p.geo.m.inWords && !p.geo.m.figures));
  add('geo_no_quotes', gpick((p) => p.geo.m.inOne >= 400 && p.geo.m.quotes === 0));
  add('geo_not_answer_first', gpick((p) => isArticle(p) && !p.geo.m.topicEarly));
  add('geo_long_paragraphs', gpick((p) => p.geo.m.longParas > 0));
  const stuffed = pages.filter((p) => p.geo && p.geo.m.stuffing && !p.noindex && !p.geo.risks.some((r) => r.type === 'hidden')); // a hidden list is told as such
  add('geo_stuffing', stuffed.map((p) => p.url), stuffed.length ? { x: stuffed[0].geo.m.topTerm, n: stuffed[0].geo.m.topCount } : {});
  add('geo_promo', gpick((p) => p.geo.m.words && p.geo.m.promo / p.geo.m.words * 100 > 1.2));
  add('no_author', gpick((p) => isArticle(p) && !p.geo.m.author));
  if (gp.length && !pages.some((p) => p.about || p.geo.m.author)) siteWide('geo_no_author');
  // Hiding instructions, characters or text is manipulation; the same thing in plain sight can be an article about it or a mistake.
  const risky = (types, f = () => true) => pages.filter((p) => p.geo && p.geo.risks.some((r) => types.includes(r.type) && f(r)));
  const told = risky(['injection']); add('geo_injection', told.map((p) => p.url), {}, told.some((p) => p.geo.risks.some((r) => r.type === 'injection' && r.hidden)) ? 'critical' : 'high');
  const uni = risky(['tags', 'bidi', 'zw']);
  add('geo_hidden_unicode', uni.map((p) => p.url), {}, risky(['tags']).length ? 'critical' : 'medium');
  const garbled = risky(['garbage'], (r) => !r.hidden).map((p) => p.url); add('geo_garbage', garbled, {}, garbled.length >= 2 && garbled.length * 2 >= pages.length ? 'high' : undefined); // most of the website cannot be read
  add('geo_hidden_text', risky(['hidden']).map((p) => p.url)); add('geo_hidden_links', risky(['links']).map((p) => p.url));
  // A hacker's links, and pages that have nothing to do with the business: a casino in the title, or Japanese on a website without a Japanese page.
  const planted = risky(['hack']);
  const hacks = planted.flatMap((p) => p.geo.risks.filter((r) => r.type === 'hack')); const themes = new Set(hacks.flatMap((r) => r.about || [])); const what = themes.size > 1 ? ['medicines and gambling', 'أدوية وقمار'] : themes.has('bets') ? ['gambling or adult content', 'القمار أو محتوى للكبار'] : ['medicines', 'أدوية'];
  if (planted.length && !odd.length && hacks.every((r) => r.veiled)) add('hacked', planted.map((p) => p.url), { x: [...new Set(hacks.map((r) => r.sample))].slice(0, 3).join(' · '), k: what[0], m: what[1] }, undefined, 'links');
  else if (planted.length || odd.length) add('hacked', [...new Set([...planted, ...odd])].map((p) => p.url), { x: planted.length ? [...new Set(planted.map((p) => p.geo.risks.find((r) => r.type === 'hack').sample))].slice(0, 3).join(' · ') : odd[0].title.slice(0, 60) });
  const pillarAvg = {};
  for (const pl of SeoGeo.PILLARS) pillarAvg[pl.id] = gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.bands[pl.id], 0) / gp.length) * 10) / 10 : null;
  R.geo = { version: SeoGeo.VERSION, pages: gp.length, avg: gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.G, 0) / gp.length) * 1000) / 1000 : null, pass: gp.filter((p) => p.geo.pass).length,
    hits: gp.length ? Math.round((gp.reduce((s, p) => s + p.geo.hits, 0) / gp.length) * 10) / 10 : null, pillars: pillarAvg, risks: pages.reduce((s, p) => s + (p.geo ? p.geo.risks.length : 0), 0),
    weakest: Object.entries(pillarAvg).filter(([, v]) => v != null).sort((a, b) => a[1] - b[1]).slice(0, 4).map(([k]) => k) };
  for (const p of pages) { delete p.twin; delete p.twinOf; }
  R.issues = issues.concat(speedIssues(R.psi, R.site && R.site.final));
  finalize(R);
  const avg = (f) => Math.round(pages.reduce((s, p) => s + (f(p) || 0), 0) / Math.max(1, pages.length));
  R.crawl.twice = second.size; // of the addresses read, those that are the second one of a page
  R.crawl.opened = opened.length - second.size; // the pages of the website that opened, each one once: the number in the head of the report
  const NO_TOTAL = ['pages_error', 'pages_unchecked', 'untranslated', 'orphan_pages', 'robots_blocks_pages']; // counted among other pages than those we read
  for (const x of issues) if (x.scope === 'page' && !NO_TOTAL.includes(x.id)) x.of = /^(js_only|noindex)$/.test(x.id) ? R.crawl.opened : pages.length - second.size;
  R.stats = {
    pagesOk: opened.length, pagesRead: pages.length, avgWords: avg((p) => p.words), avgMs: avg((p) => p.ms), images: new Set(pages.flatMap((p) => p._imgs || [])).size, imagesNoAlt: noAlt, // different images, not every place they stand in
   
    schemaTypes: [...new Set(pages.flatMap((p) => p.schema || []))].slice(0, 20), phones: [...phones].slice(0, 40),
    whatsapp: pages.some((p) => p.wa > 0), clickToCall: pages.some((p) => p.tel > 0), map: pages.some((p) => p.map > 0), faq: pages.some((p) => p.faq),
    arabicPages: pages.filter((p) => p.words >= 15 && p.ar > 0.5).length, englishPages: pages.filter((p) => p.words >= 15 && p.ar <= 0.5).length,
  };
}
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };

const HEAVY_BYTES = 5000 * 1024;
const HEAVY_FIRST = ['This page is heavy: a phone downloads {x} MB for it. Start with the largest files in the PageSpeed report. A video should load only when the visitor presses play, with a light picture in its place, and large pictures should be saved as WebP in the size they are shown.', 'الصفحة ثقيلة: يحمّل الجوال {x} ميغابايت لفتحها. ابدؤوا بأكبر الملفات في تقرير PageSpeed. اجعلوا الفيديو يُحمَّل فقط عندما يضغط الزائر على زر التشغيل وضعوا مكانه صورة خفيفة، واحفظوا الصور الكبيرة بصيغة WebP وبالحجم الذي تُعرض به.'];
/** tested: the address PageSpeed was asked for, the page the audit started at. */
function speedIssues(ps, tested = '') {
  const out = [];
  if (!ps) return out;
  if (ps.error) { out.push(makeIssue('psi_failed', { x: ps.error })); return out; }
  // What real visitors had in the last 28 days (75th percentile) decides wherever Google has it: good means no finding, whatever the lab
  // run says, and poor is told even when the lab run is fine. Google's limits, good and poor: LCP 2.5 and 4 s, INP 200 and 500 ms, CLS
  // 0.1 and 0.25 (web.dev/articles/defining-core-web-vitals-thresholds, 7 May 2025). A lab run is one visit from a slow test phone, so it counts one step less.
  // One lab run is also not the next one: Google says to judge by the middle of several runs (Lighthouse, docs/variability.md, read 26 Dec 2026). The same 7 clinic
  // home pages, tested on 25 and on 26 Dec 2026: the main content came up to 22% earlier or later (one page fell from 2.9 s to 2.3 s, under the limit), and the blocking
  // time differed by half or more on 3 of the 4 pages that had any. So the lab run speaks of the main content only from a fifth over the limit (3.0 s), and of the
  // blocking time only where Lighthouse calls it slow (over 600 ms); 200 to 600 ms was a note until then.
  const F = ps.field || {}; const sec = (v) => (v / 1000).toFixed(1);
  const check = (id, field, lab, good, poor, show, labShow = show, labGood = good, labPoor = poor, labSev = ['low', 'medium']) => {
    if (field != null) { if (field > good) out.push(makeIssue(id, { x: show(field) }, { sev: field > poor ? 'high' : 'medium', variant: 'field' })); }
    else if (lab > labGood) out.push(makeIssue(id, { x: labShow(lab) }, { sev: labSev[lab > labPoor ? 1 : 0] }));
  };
  check('lcp_slow', F.lcp, ps.lcp, 2500, 4000, sec, sec, 3000); check('cls_high', F.cls, ps.cls, 0.1, 0.25, (v) => v.toFixed(2));
  check('tbt_high', F.inp, ps.tbt, 200, 500, Math.round, Math.round, 600, 600, ['low', 'low']); // the lab has no taps, so it measures how long the scripts keep the phone busy
  // Everything the lab phone downloaded for the page. Lighthouse marks a page above 5,000 KiB; the middle page of the web has 1,700 to 1,900 KiB
  // (developer.chrome.com/docs/lighthouse/performance/total-byte-weight, read 26 Dec 2026). Seen that day on two clinics in Amman: 61.7 and 70.0 MB, videos that load by themselves.
  // The audit starts at the home page nearly always (also /ar/ or /en/); when it was started at another page, the text does not call that one the home page.
  let home = true; try { home = !tested || /^\/(?:(?:ar|en|arabic|english)\/?)?$/i.test(new URL(tested).pathname); } catch (e) { /* no address: the usual case is assumed */ }
  if (ps.weight != null && ps.weight > HEAVY_BYTES) {
    const mb = (ps.weight / 1e6).toFixed(1); out.push(makeIssue('page_heavy', { x: mb }, home ? {} : { variant: 'start' }));
    // On a heavy page the weight is the first thing to look at for a slow main content, not the main picture alone (26 Dec 2026: 90 seconds on a home page that loads a video of 60 MB by itself).
    const slow = out.find((i) => i.id === 'lcp_slow'); if (slow) Object.assign(slow, { fixEn: fill(HEAVY_FIRST[0], { x: mb }), fixAr: fill(HEAVY_FIRST[1], { x: mb }) });
  }
  return out;
}
// Add PageSpeed results measured separately (e.g., when a site's security policy blocks the in-page test).
export function applyPsi(R, psi) {
  R.psi = psi;
  R.issues = R.issues.filter((i) => i.cat !== 'speed').concat(speedIssues(psi, R.site && R.site.final));
  return finalize(R);
}

export function summarize(R) {
  return {
    site: R.site.final, grade: R.grade, scores: R.scores, points: R.points, small: R.small, cap: R.cap, reach: { limit: R.crawl.maxPages, all: R.crawl.complete }, scoring: R.scoring, critical: R.critical, coverage: R.coverage, pages: R.crawl.opened ?? R.crawl.fetched, sitemapUrls: R.sitemap.urls, durationSec: R.durationSec,
    psi: R.psi && !R.psi.error ? { performance: R.psi.performance, lcp: R.psi.lcp, cls: R.psi.cls, tbt: R.psi.tbt, seo: R.psi.seo } : R.psi,
    entity: R.entity, robots: R.robots, quickWins: R.quickWins, geo: R.geo,
    issues: R.issues.map((i) => ({ id: i.id, sev: i.sev, count: i.count, en: i.en })), stats: R.stats,
  };
}
