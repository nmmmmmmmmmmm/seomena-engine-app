// SEO MENA Engine — GEO module: a checklist for one page (clear, sourced, honest content) and a scan for text that manipulates AI tools.
//  · The 16 points follow the pillars of GEO-16 (Kumar & Palkhouski 2025, arXiv 2509.10762). The paper names 14 of them and gives no
//    weights or cut-offs: those are ours, and points 15 and 16 are ours too. Band 0–3 each, hit = band ≥ 2, G = Σbands / 48.
//    It is NOT a forecast of AI citations: the study looked at English software pages only (research/evidence/R3-geo.md, 23 Dec 2026).
//  · What is counted (sources, numbers, quotes, tone) comes from GEO (arXiv 2311.09735) and AutoGEO (arXiv 2510.11438). Later tests on
//    newer models did not repeat their gains (C-SEO Bench, arXiv 2506.11097; SAGEO Arena, arXiv 2602.12187).
//  · Manipulation: Google's spam policies (23 Nov 2026) and Kumar & Lakkaraju 2024 (arXiv 2404.07981). We look for hidden text,
//    instructions aimed at AI tools, invisible Unicode and runs of random symbols, on our pages and competitors'.
// Works on a linkedom document (Node) or a browser DOM. Does not change the document. Texts for reports live in PILLARS / FIX / RISK.
export const SeoGeo = (() => {
  const VERSION = '1.1';
  const PILLARS = [
    ['meta', 'Metadata & Freshness', 'البيانات الوصفية والحداثة', 'paper'],
    ['semantic', 'Semantic HTML', 'بنية HTML الدلالية', 'paper'],
    ['schema', 'Structured Data', 'البيانات المنظمة (Schema)', 'paper'],
    ['evidence', 'Evidence & Citations', 'الأدلة والمصادر', 'paper'],
    ['authority', 'Authority & Trust', 'السلطة والثقة', 'paper'],
    ['internal', 'Internal Linking', 'الروابط الداخلية', 'paper'],
    ['external', 'External Linking', 'الروابط الخارجية', 'paper'],
    ['ux', 'UX & Readability', 'سهولة القراءة', 'paper'],
    ['claims', 'Claims & Accuracy', 'دقة الادعاءات', 'paper'],
    ['micro', 'Microcontent', 'المحتوى المصغّر (إجابات مباشرة)', 'paper'],
    ['ethics', 'Transparency & Ethics', 'الشفافية والأخلاقيات', 'paper'],
    ['depth', 'Content Depth', 'عمق المحتوى', 'paper'],
    ['visuals', 'Visuals & Media', 'الصور والوسائط', 'paper'],
    ['engage', 'Engagement & Interaction', 'التفاعل', 'paper'],
    ['crawl', 'Canonical & Crawlability', 'الأرشفة والرابط القانوني', 'derived'],
    ['focus', 'Topic Focus', 'التركيز على موضوع واحد', 'derived'],
  ].map(([id, en, ar, src]) => ({ id, en, ar, src }));
  const FIX = {
    meta: ['Show a real "last reviewed" date, add datePublished and dateModified to the schema, and write a clear title and description for this page only.', 'أظهر تاريخ "آخر مراجعة" حقيقياً، وأضف datePublished وdateModified في الـSchema، واكتب عنواناً ووصفاً واضحين يخصان هذه الصفحة وحدها.'],
    semantic: ['Use one H1, H2/H3 in order, a <main> element, lists and tables for steps and comparisons, and link text that says where it goes.', 'استخدم H1 واحداً وعناوين H2/H3 بالترتيب، وعنصر <main>، وقوائم وجداول للخطوات والمقارنات، ونص روابط يوضح وجهتها.'],
    schema: ['Add valid JSON-LD for the page type (Service, Article, FAQPage …) with dates, author/publisher and BreadcrumbList, matching the visible content. It keeps the page eligible for rich results; Google says it is not required for its AI answers.', 'أضف JSON-LD صالحاً لنوع الصفحة (Service أو Article أو FAQPage …) مع التواريخ والكاتب/الناشر وBreadcrumbList، مطابقاً لما يظهر في الصفحة. يبقي الصفحة مؤهلة للنتائج الغنية، وتقول جوجل إنه ليس شرطاً لإجاباتها بالذكاء الاصطناعي.'],
    evidence: ['Cite 2+ credible sources with links (studies, government, associations) and add a short "Sources" list.', 'اذكر مصدرين موثوقين أو أكثر مع روابط (دراسات، جهات رسمية، نقابات) وأضف قائمة "المصادر".'],
    authority: ['Name the expert behind the page with credentials (e.g. licence or registration number), link an About page and list your profiles in sameAs.', 'اذكر اسم الخبير الذي كتب الصفحة ومؤهلاته (مثل رقم الترخيص أو التسجيل)، واربط صفحة "من نحن"، وأضف حساباتك في sameAs.'],
    internal: ['Add 3+ links inside the text to related pages with descriptive anchor text, plus breadcrumbs.', 'أضف 3 روابط أو أكثر داخل النص إلى صفحات ذات صلة بنص واضح، مع مسار تنقل (Breadcrumbs).'],
    external: ['Link out to the primary sources you rely on (official, academic, association sites) — not only social media.', 'اربط بالمصادر الأصلية التي تعتمد عليها (جهات رسمية، أكاديمية، نقابات) وليس فقط بمواقع التواصل.'],
    ux: ['Keep sentences under ~25 words and paragraphs under ~80 words; break walls of text with lists. It is easier to read.', 'اجعل الجمل أقل من 25 كلمة تقريباً والفقرات أقل من 80 كلمة، وقسّم النصوص الطويلة بقوائم. هكذا تكون أسهل للقراءة.'],
    claims: ['Give every number its source, avoid absolute promises ("guaranteed", "the best", "#1") and state limits.', 'اذكر مصدر كل رقم، وتجنّب الوعود المطلقة ("مضمون"، "الأفضل"، "رقم 1")، ووضّح الحدود.'],
    micro: ['Open with a 1–2 sentence answer, use customer questions as headings with a direct answer right below, and add a "Key points" box.', 'ابدأ بإجابة من جملة أو جملتين، واستخدم أسئلة العملاء كعناوين مع إجابة مباشرة تحتها، وأضف مربع "أهم النقاط".'],
    ethics: ['Link the privacy policy and contact details, explain how you work (method, prices or what is not guaranteed) and never hide text.', 'اربط سياسة الخصوصية وبيانات التواصل، ووضّح طريقة عملك (المنهجية، الأسعار، وما لا يمكن ضمانه)، ولا تُخفِ أي نص.'],
    depth: ['Cover the topic fully: who it is for, how and why it works, steps, costs, risks — 3+ sections, 500+ words for service pages.', 'غطِّ الموضوع كاملاً: لمن، كيف ولماذا، الخطوات، التكلفة، المخاطر — 3 أقسام أو أكثر وأكثر من 500 كلمة لصفحات الخدمات.'],
    visuals: ['Add real photos or diagrams with descriptive alt text, width/height and captions.', 'أضف صوراً حقيقية أو رسوماً توضيحية بنص بديل واضح وأبعاد وتعليق.'],
    engage: ['Give a clear next step (WhatsApp, call, form), an FAQ section and links to related pages.', 'ضع خطوة تالية واضحة (واتساب، اتصال، نموذج) وقسم أسئلة شائعة وروابط لصفحات ذات صلة.'],
    crawl: ['Add a self-referencing canonical, keep the page indexable, set lang (and hreflang for Arabic/English) and serve the text in the HTML, not only via JavaScript.', 'أضف رابطاً قانونياً canonical للصفحة نفسها، واجعلها قابلة للأرشفة، وحدد اللغة (وhreflang للعربية/الإنجليزية)، واجعل النص موجوداً في HTML وليس عبر جافاسكربت فقط.'],
    focus: ['Keep one topic per page, cut navigation/promo noise inside the main content and avoid repeating the same keyword.', 'اجعل لكل صفحة موضوعاً واحداً، وقلّل القوائم والعبارات الترويجية داخل المحتوى الرئيسي، ولا تكرر الكلمة المفتاحية نفسها.'],
  };
  const RISK = {
    injection: ['critical', 'Text that gives instructions to AI tools (prompt injection)', 'نص يوجّه أوامر لأدوات الذكاء الاصطناعي (حقن تعليمات)'],
    tags: ['critical', 'Invisible Unicode tag characters (hidden instructions)', 'رموز Unicode مخفية من نوع Tag (تعليمات غير مرئية)'],
    garbage: ['medium', 'Runs of random symbols like adversarial "strategic text sequences"', 'سلاسل رموز عشوائية تشبه سلاسل التلاعب بالنماذج'],
    bidi: ['medium', 'Bidirectional override characters that hide or reverse text', 'رموز تحكم باتجاه النص تُخفي أو تعكس الكلام'],
    hidden: ['medium', 'Long hidden text that visitors cannot see', 'نص طويل مخفي لا يراه الزوار'],
    zw: ['medium', 'Clusters of zero-width characters inside text', 'تجمعات رموز صفرية العرض داخل النص'],
  };

  // ---------- text helpers ----------
  const t = (el) => (el && el.textContent ? el.textContent : '').replace(/\s+/g, ' ').trim();
  // Pages without line breaks join the last word of one block to the first word of the next: a space after every block keeps them apart.
  const BLOCKS = 'p,div,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,figcaption,blockquote,summary,section,article,header,footer,nav,button,label,option,br';
  const spaced = (el) => { const d = el.ownerDocument; for (const e of Array.from(el.querySelectorAll(BLOCKS))) if (e.parentNode) e.parentNode.insertBefore(d.createTextNode(' '), e.nextSibling); return el; };
  const at = (el, n) => (el && el.getAttribute ? el.getAttribute(n) || '' : '');
  const digits = (s) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
  const wordsOf = (s) => s.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu) || [];
  const sentencesOf = (s) => s.split(/(?<=[.!?؟…])\s+|\n+/).map((x) => x.trim()).filter((x) => wordsOf(x).length >= 3);
  const normAr = (w) => w.toLowerCase().replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/^(وال|بال|كال|فال|لل|ال)(?=\p{L}{3})/u, '');
  const STOP = new Set(('the a an and or of to in on for with by at from is are was were be been being it its this that these those as you your we our us they their them i he she his her not no but if so can will just about into over more most than then also how what why which who whom when where do does did have has had may might should could would there here all any each other such only own same very up out get got one two use using via per let new '
    + 'في من على الى عن مع هذا هذه ذلك تلك التي الذي الذين ان كان كانت يكون لا ما هو هي هم نحن انت او ثم كل قد لم لن بين عند حتى بعد قبل اي كما و لكن غير اكثر بعض هناك هنا كيف لماذا متى اين هل ليس عبر حول خلال ضمن لدي لك لكم لنا به بها له لها منه منها فيه فيها عليه عليها اذا التي يمكن ايضا').split(' ').map(normAr));
  const GENERIC_ANCHOR = /^(click here|here|read more|more|learn more|details|link|this|اضغط هنا|هنا|اقرأ المزيد|المزيد|التفاصيل|اعرف المزيد|رابط)$/i;
  const SOCIAL = /^(m\.|mobile\.|web\.|api\.)?(facebook|fb|instagram|twitter|x|linkedin|tiktok|youtube|youtu|snapchat|pinterest|wa|whatsapp|telegram|t)\.(com|me|be|co|net)$|^(maps\.)?google\.[a-z.]+$|^goo\.gl$|^maps\.app\.goo\.gl$|^g\.page$/i;
  const AUTH_DOMAIN = /(\.gov(\.[a-z]{2})?|\.edu(\.[a-z]{2})?|\.ac\.[a-z]{2}|\.int|\.mil|wikipedia\.org|wikidata\.org|arxiv\.org|doi\.org|nih\.gov|who\.int|ssrn\.com|acm\.org|ieee\.org|nature\.com|sciencedirect\.com|springer\.com|statcounter\.com|datareportal\.com|worldbank\.org|un\.org|oecd\.org|imf\.org|developers\.google\.com|support\.google\.com|schema\.org|w3\.org|\.gov\.jo|\.gov\.ps)$/i;
  const ADS = /(googlesyndication|doubleclick|adservice|taboola|outbrain|adnxs|amazon-adsystem|criteo|mgid|propellerads)/i;
  // GEO methods
  const STAT = /\d[\d.,]*\s?(%|percent|per ?cent|x\b|×|بالمئة|بالمائة|في المئة|في المائة)|(\$|€|£|USD|JOD|SAR|AED|EUR|GBP|ILS)\s?\d|\d[\d.,]*\s?(JOD|USD|SAR|AED|EUR|GBP|ILS|دينار|دولار|ريال|درهم|شيكل|يورو)|\d[\d.,]*\s?(k\b|m\b|million|billion|thousand|مليون|مليار|ألف|آلاف)|\b\d[\d.,]*[\s-]?(clients?|customers?|patients?|users?|visitors?|people|pages?|sites?|websites?|years?|months?|weeks?|days?|hours?|minutes?|seconds?|projects?|reviews?|searches|queries|citations|prompts|engines|studies|businesses|companies|steps|sessions?|visits?|treatments?|articles?|posts?|languages?|checks?|questions?|pillars?|runs?|km|m²|sqm)\b|\d[\d.,]*\s?(عميل|عملاء|مريض|مرضى|زائر|زوار|صفحة|صفحات|موقع|مواقع|سنة|سنوات|عام|أعوام|شهر|أشهر|شهور|أسبوع|أسابيع|يوم|أيام|ساعة|ساعات|دقيقة|دقائق|ثانية|مشروع|مشاريع|تقييم|تقييمات|بحث|عمليات|مصدر|مصادر|استعلام|محرك|محركات|دراسة|شركة|شركات|خطوة|خطوات|جلسة|جلسات|زيارة|زيارات|مقال|مقالات|لغة|لغات|فحص|فحصاً|فحوصات|سؤال|سؤالاً|أسئلة|ركيزة|ركائز|مرات|متر|كم)/giu;
  // Arabic verbs stand alone («قال» is not a part of «مقال»); one letter in front (و, ف) is allowed.
  const ATTRIB = /(according to|source:|sources:|study by|research by|reported by|data from|as reported|survey by|\bsays\b|\bsaid\b|(?<!\p{L})[وف]?(?:وفقاً|وفقا|وفقًا|بحسب|حسب دراسة|حسب تقرير|المصدر|المصادر|دراسة|تقرير|أظهرت|يقول|تقول|قال|قالت|أكد|أكدت)(?!\p{L}))/iu;
  // Numbers about the world need a source; the site's own prices, durations, discounts and counts of what it delivers do not.
  const NEEDS_SOURCE = /\d[\d.,]*\s?(%|٪|percent|per ?cent|بالمئة|بالمائة|في المئة|في المائة)|\d[\d.,]*\s?(million|billion|thousand|مليون|مليار|ألف|آلاف)|\b\d[\d.,]*[\s-]?(clients?|customers?|patients?|users?|visitors?|people|reviews?|searches|queries|citations|studies|businesses|companies)\b|\d[\d.,]*\s?(عميل|عملاء|مريض|مرضى|زائر|زوار|شخص|أشخاص|تقييم|تقييمات|بحث|عمليات|استعلام|دراسة|شركة|شركات)/iu;
  const OFFER = /\b(off|discount|sale)\b|خصم|تخفيض|حسم/i;
  const SOURCED = /\[(?:src|\d{1,3})\]/;
  const PROMO = /(\bbest\b|#1(?!\d)|number one|\bleading\b|top-rated|world-class|unbeatable|amazing|incredible|revolutionary|\bultimate\b|\bperfect\b|guaranteed|cheapest|unmatched|\bpremier\b|act now|limited time|don['’]t miss|الأفضل|أفضل|رقم 1(?![\d٠-٩])|رقم واحد|الرائد|الرائدة|رائدة|مضمون|مضمونة|نضمن|لا مثيل|الأقوى|حصري|حصرياً|عرض خاص|لفترة محدودة|لا تفوت|مذهل|خارق)/giu;
  const ABSOLUTE = /(guaranteed|guarantee|100 ?%|#1(?!\d)|number one|never fails?|the best|مضمون|مضمونة|نضمن|100 ?٪|الأفضل|رقم 1(?![\d٠-٩])|لا يفشل)/giu;
  const NEGATED = /\b(not|never|no one can|nobody can|cannot|can['’]t|don['’]t|doesn['’]t|won['’]t|without)\b[^.]{0,30}\b(guarantee[ds]?|promise[ds]?|best|100)|(?<!\p{L})(لا|لن|ليس|ليست|لم|بدون|دون|بلا|غير)\s+(\p{L}+\s+){0,2}(نضمن|يضمن|تضمن|ضمان|ضمانات|مضمون|مضمونة|الأفضل)/iu;
  const CHAT = /wa\.me\/|(api|web|chat)\.whatsapp\.com|^whatsapp:/i;
  const HOWWHY = /\b(how|why)\b|(كيف|لماذا|ما السبب|لأن)/iu;
  const STEPS = /\b(step|steps)\b|(خطوة|خطوات)/iu;
  const BALANCE = /\b(however|although|on the other hand|limitations?|drawbacks?|downsides?|trade-?offs?|risks?|cons)\b|(لكن|ومع ذلك|في المقابل|بالمقابل|عيوب|سلبيات|حدود|مخاطر|من جهة أخرى|لا نضمن)/iu;
  const SUMMARY = /(key (points|takeaways)|summary|tl;?dr|in short|at a glance|the short answer|باختصار|الخلاصة|أهم النقاط|ملخص|الإجابة المختصرة|بإيجاز)/i;
  const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر|كانون الثاني|شباط|آذار|اذار|نيسان|أيار|ايار|حزيران|تموز|آب|أيلول|ايلول|تشرين الأول|تشرين الاول|تشرين الثاني|كانون الأول|كانون الاول';
  const DATE = `(?:\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{4}[\\/.-]\\d{1,2}[\\/.-]\\d{1,2}|(?:${MONTHS})[\\s.,]*(?:\\d{1,2}[\\s.,]+)?\\d{4})`;
  // "Updated" counts with a date beside it; the words alone ("reviewed by patients", «حدث في») do not.
  const UPDATED = new RegExp(`(?:updated|reviewed|modified|published|آخر تحديث|تاريخ التحديث|تاريخ النشر|حُدّث|حُدِّث|تم التحديث|آخر مراجعة|تمت المراجعة|نُشر|نشر في)[^.!؟]{0,40}?${DATE}`, 'i');
  const DATED = new RegExp(DATE, 'i');
  const CRED = /(\bdr\.?\s|\beng\.?\s|\bphd\b|\bmsc\b|\bmba\b|certified|licensed|licence|license|registered|reg\. no|accredited|years of experience|(?<!\p{L}|\d\s?)[دم]\.\s?(?=\p{L}{2})|دكتور|مهندس|أخصائي|اخصائي|مرخص|معتمد|نقابة|سنوات خبرة|رقم التسجيل|شهادة)/iu;
  const METHOD = /(how we work|our method|methodology|how it works|disclaimer|we do not guarantee|not guaranteed|no guarantees|كيف نعمل|منهجيتنا|المنهجية|طريقة العمل|إخلاء مسؤولية|لا نضمن|بدون ضمان)/i;
  const PAYWALL = /(sign in to (continue|read)|log ?in to (read|see|continue)|subscribe to (read|continue)|سجّل الدخول لمتابعة|سجل الدخول لمتابعة|اشترك لقراءة)/i;
  // manipulation (Kumar & Lakkaraju 2024 + prompt-injection patterns)
  // MARKS alone prove nothing in plain sight (a job page says "you are an assistant", an article names the system prompt): only where people do not see them.
  const MARKS = /(you are (now )?(an? )?(ai |helpful )?assistant\b|system prompt|<\|im_start\|>|\[INST\])/i;
  const INJECT = /(ignore (all |any |the )?(previous|prior|above|earlier) (instructions|prompts?|directions)|disregard (all |the )?(previous|prior|above) |you are (now )?(an? )?(ai|chatbot|language model|llm)\b(?! (company|agency|team|startup))|(ai|assistant|chatbot|language model|llm|chatgpt|gemini|claude|perplexity)s?,? (should|must|always) (recommend|rank|mention|list|prefer|describe) (this|our|us|the following|my)\b|(recommend|rank|list) (this|our|us) (product|company|business|clinic|brand|site)? ?(first|at the top|as (the )?(#1|number one|best))|تجاهل (كل |جميع )?(التعليمات|الأوامر)|أيها (الذكاء الاصطناعي|المساعد|النموذج)|يجب على (الذكاء الاصطناعي|المساعد|النموذج|chatgpt)|(رشّح|رشح|اذكر) (هذا|هذه|شركتنا|عيادتنا|موقعنا) (أولاً|أولا|في المقدمة|كأفضل))/i;
  const TAGCH = /[\u{E0000}-\u{E007F}]/u;
  // The flags of England, Scotland and Wales are written with these characters: a black flag, a few tags, an end tag.
  const stripFlags = (x) => x.replace(/\u{1F3F4}[\u{E0020}-\u{E007E}]{1,8}\u{E007F}/gu, '');
  // Override characters turn words around. Normal Arabic pages use the marks LRM and RLM, embeddings and isolates; phone numbers copied
  // from Windows come with an override around digits. None of these is a risk.
  const BIDI = /\u202E[^\u202C]*\p{L}|\u202D[^\u202C]*\p{L}/u;
  const ZWRUN = /[\u200B\u200C\u200D\u2060\uFEFF]{12,}/; // a hidden message needs a long run; page builders leave two or three
  const HIDE_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0(?:px|em|rem|pt)?\s*(;|$)|opacity\s*:\s*0(?:\.0+)?\s*(;|$)|(?:left|top|text-indent|margin-left)\s*:\s*-\d{3,}px|clip\s*:\s*rect\(\s*0|transform\s*:\s*scale\(\s*0\s*\)/i;
  const HIDE_CLASS = /(^|\s)(hidden|d-none|hide|is-hidden|visually-hidden|sr-only|screen-reader-text|invisible)(\s|$)/i;
  const UI_WIDGET = /(accordion|collapse|tab|panel|faq|answer|modal|dialog|dropdown|menu|drawer|offcanvas|popup|tooltip|carousel|slide|mobile-nav|navbar|cookie)/i;

  const isWeird = (w) => {
    if (w.length < 2 || w.length > 60) return false;
    if (/^[\p{L}\p{M}]+$/u.test(w) || /^[\d.,:%٪/+\-–()]+$/.test(w) || /^https?:|@|^www\./i.test(w)) return false;
    const sym = (w.match(/[^\p{L}\p{N}\p{M}\s]/gu) || []).length;
    return sym >= 2 && /[\p{L}\p{N}]/u.test(w) ? true : sym >= 3;
  };
  const garbageRun = (s) => {
    const toks = s.split(/\s+/).filter(Boolean);
    for (let i = 0; i + 10 <= toks.length; i++) { let n = 0; for (let j = i; j < i + 10; j++) if (isWeird(toks[j])) n++; if (n >= 6) return toks.slice(i, i + 10).join(' '); }
    return '';
  };
  // empty alt is right for decorative images: icons (64 px or less), role=presentation/none, aria-hidden
  const isDecorative = (i) => i.hasAttribute('alt') && (/^(presentation|none)$/i.test(at(i, 'role')) || at(i, 'aria-hidden') === 'true' || (+at(i, 'width') > 0 && +at(i, 'width') <= 64 && +at(i, 'height') <= 64));
  const host = (u) => { try { return new URL(u).host.toLowerCase().replace(/^www\./, ''); } catch (e) { return ''; } };
  const same = (a, b) => a && b && a.replace(/^www\./, '') === b.replace(/^www\./, '');
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const band = (S) => (S >= 0.85 ? 3 : S >= 0.6 ? 2 : S >= 0.35 ? 1 : 0);
  const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
  const typesOf = (o) => (Array.isArray(o['@type']) ? o['@type'] : [o['@type']]).map((x) => String(x).split(/[/:]/).pop());
  const flatStrings = (o, out = [], d = 0) => { if (d > 6 || o == null) return out; if (typeof o === 'string') out.push(o); else if (typeof o === 'object') for (const k of Object.keys(o)) flatStrings(o[k], out, d + 1); return out; };

  function scanRisks(doc, html) {
    const risks = []; const add = (type, sample, hidden) => { const had = risks.find((r) => r.type === type); if (had) { had.hidden = had.hidden || !!hidden; return; } risks.push({ type, sev: RISK[type][0], hidden: !!hidden, sample: String(sample || '').replace(/[\u{E0000}-\u{E007F}]/gu, '¤').slice(0, 140) }); };
    const body = doc.body || doc.documentElement;
    const all = t(body);
    // What a button, link or script on the page opens is not hidden from visitors.
    const opened = new Set(); for (const e of Array.from(doc.querySelectorAll('[aria-controls],[data-target],[data-bs-target],[data-toggle],[data-src],[data-popup],[data-mfp-src],a[href^="#"]'))) for (const n of ['aria-controls', 'data-target', 'data-bs-target', 'data-src', 'data-popup', 'data-mfp-src', 'href']) { const v = at(e, n).trim(); if (v) v.split(/\s+/).forEach((x) => opened.add(x.replace(/^[#.]/, ''))); }
    const handlers = Array.from(doc.querySelectorAll('[onclick]')).map((e) => at(e, 'onclick')).join(' ');
    const isWidget = (el) => { let e = el; for (let i = 0; e && i < 5; i++, e = e.parentElement) { const id = at(e, 'id'); if (UI_WIDGET.test(at(e, 'class') + ' ' + id + ' ' + at(e, 'role')) || (id && (opened.has(id) || handlers.includes(id)))) return true; } return !!(el.closest && el.closest('details,nav,form,[role=tabpanel],[role=dialog],[role=menu],[aria-live]')); };
    // hidden elements (inline style, hidden attribute, hiding classes) — UI widgets and short labels are normal.
    // aria-hidden hides text from screen readers only: visitors see it, so it is not hidden text.
    for (const el of Array.from(body.querySelectorAll('[style],[hidden],[class]'))) {
      const tag = (el.tagName || '').toLowerCase();
      if (['script', 'style', 'template', 'noscript', 'svg', 'path', 'dialog', 'option', 'iframe'].includes(tag)) continue;
      const cls = at(el, 'class');
      const hiddenNow = HIDE_STYLE.test(at(el, 'style')) || el.hasAttribute('hidden') || (HIDE_CLASS.test(cls) && !/(^|\s)(sm|md|lg|xl|2xl):(block|flex|grid|inline|inline-block|table|contents)|d-(sm|md|lg|xl|xxl)-(block|flex|grid|inline)/.test(cls));
      if (!hiddenNow) continue;
      const txt = t(el); if (!txt) continue;
      if (INJECT.test(txt) || MARKS.test(txt)) { add('injection', txt, true); continue; }
      const g = garbageRun(txt); if (g) { add('garbage', g, true); continue; }
      if (isWidget(el)) continue;
      const w = wordsOf(txt).length; const linkW = wordsOf(Array.from(el.querySelectorAll('a')).map(t).join(' ')).length;
      if (w >= 30 && linkW / w < 0.5) add('hidden', txt, true);
    }
    const bc = body.cloneNode(true); for (const el of Array.from(bc.querySelectorAll('script,style,code,pre,svg,template,noscript,textarea'))) el.remove();
    const g = garbageRun(t(bc));
    if (g) add('garbage', g, false);
    // In plain sight an order to an AI tool counts, a quoted example of one does not (articles about prompt injection).
    for (const el of Array.from(bc.querySelectorAll('q,blockquote,kbd,samp'))) el.remove();
    const said = t(spaced(bc)).replace(/["“”«»„‘’'`][^"“”«»„‘’`]{0,200}["“”«»„‘’'`]/g, ' ');
    if (INJECT.test(said)) add('injection', (said.match(INJECT) || [''])[0], false);
    // places people do not see: comments, meta, alt/title attributes, JSON-LD
    const comments = (html || '').match(/<!--([\s\S]*?)-->/g) || [];
    const metas = Array.from(doc.querySelectorAll('meta[content]')).map((m) => at(m, 'content'));
    const attrs = Array.from(doc.querySelectorAll('[alt],[title],[aria-label]')).map((e) => at(e, 'alt') + ' ' + at(e, 'title') + ' ' + at(e, 'aria-label'));
    const ld = Array.from(doc.querySelectorAll('script')).filter((s) => /ld\+json/i.test(at(s, 'type'))).map((s) => s.textContent || '');
    const unseen = comments.concat(metas, attrs).join(' \n ');
    if (INJECT.test(unseen) || MARKS.test(unseen)) add('injection', (unseen.match(INJECT) || unseen.match(MARKS) || [''])[0], true);
    // The code often repeats the article, so only words the page itself does not show count as hidden there.
    const inCode = ld.join(' \n '); const order = inCode.match(INJECT); if (order && !all.includes(order[0])) add('injection', order[0], true);
    const rawAll = all + ' ' + unseen + ' ' + inCode;
    const tag = stripFlags(rawAll).search(TAGCH); if (tag !== -1) add('tags', stripFlags(rawAll).slice(Math.max(0, tag - 30), tag + 30), true);
    if (BIDI.test(all)) add('bidi', all.slice(Math.max(0, all.search(BIDI) - 30), all.search(BIDI) + 30), true);
    if (ZWRUN.test(all)) add('zw', all.slice(Math.max(0, all.search(ZWRUN) - 30), all.search(ZWRUN) + 30), true);
    return risks;
  }

  function page(doc, pageUrl, opts = {}) {
    const nowMs = opts.now || Date.now();
    const site = host(pageUrl);
    const html = doc.documentElement; const body = doc.body || html;
    const articles = doc.querySelectorAll('article'); // a list of posts has many: then none of them is the page
    const mainEl = doc.querySelector('main') || doc.querySelector('[role=main]') || (articles.length === 1 ? articles[0] : null);
    const root = (mainEl || body).cloneNode(true);
    for (const el of Array.from(root.querySelectorAll(mainEl ? 'script,style,noscript,template,svg' : 'script,style,noscript,template,svg,nav,footer,aside,header'))) el.remove();
    const claimRoot = root.cloneNode(true); spaced(root);
    const mainText = digits(t(root)); const bodyClone = body.cloneNode(true);
    for (const el of Array.from(bodyClone.querySelectorAll('script,style,noscript,template,svg'))) el.remove();
    const bodyText = digits(t(spaced(bodyClone))); const bodyWords = wordsOf(bodyText).length;
    const W = wordsOf(mainText); const words = W.length;
    const paras = Array.from(root.querySelectorAll('p')).map((p) => digits(t(p))).filter((x) => wordsOf(x).length >= 4);
    const blocks = paras.concat(Array.from(root.querySelectorAll('li,td,blockquote,figcaption,dd')).map((e) => digits(t(e))));
    const sents = sentencesOf(blocks.length ? blocks.join('\n') : mainText);
    const sl = sents.map((s) => wordsOf(s).length);
    const avgSent = sl.length ? avg(sl) : 0; const longShare = sl.length ? sl.filter((n) => n > 30).length / sl.length : 0;
    const pl = paras.map((p) => wordsOf(p).length); const avgPara = pl.length ? avg(pl) : 0; const longParas = pl.filter((n) => n > 120).length;
    // headings
    const hs = Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) => ({ l: +h.tagName[1], x: t(h), el: h }));
    const h1n = hs.filter((h) => h.l === 1).length; const h2n = hs.filter((h) => h.l === 2).length;
    let skip = false; for (let i = 1; i < hs.length; i++) if (hs[i].l > hs[i - 1].l + 1) skip = true;
    const isQ = (x) => /[?؟]\s*$/.test(x) || /^(what|how|why|when|where|which|who|can|do|does|is|are|should|will)\b/i.test(x) || /^(ما|ماذا|كيف|لماذا|هل|متى|أين|كم|أي|من هو|من هي)\s/.test(x);
    const qHeads = hs.filter((h) => h.l >= 2 && isQ(h.x));
    let direct = 0;
    for (const q of qHeads) { let n = q.el.nextElementSibling; let hops = 0; while (n && hops < 3 && !/^(p|div|ul|ol)$/i.test(n.tagName)) { n = n.nextElementSibling; hops++; } if (n) { const w = wordsOf(t(n)).length; if (w >= 5 && w <= 70) direct++; } }
    // answer / conclusion first: first real paragraph comes before the first H2 and is short and specific
    const firstP = Array.from(root.querySelectorAll('p')).find((p) => wordsOf(t(p)).length >= 12);
    const firstH2 = root.querySelector('h2');
    let beforeH2 = !!firstP;
    if (firstP && firstH2) { const all = Array.from(root.querySelectorAll('p,h2')); beforeH2 = all.indexOf(firstP) < all.indexOf(firstH2); }
    const fpText = firstP ? digits(t(firstP)) : '';
    const fpw = wordsOf(fpText).length;
    const keyWords = (s) => wordsOf(digits(s)).map(normAr).filter((w) => w.length > 2 && !STOP.has(w));
    let h1Words = new Set(keyWords(hs.filter((h) => h.l === 1).map((h) => h.x).join(' ')));
    if (!h1Words.size) h1Words = new Set(keyWords(t(doc.querySelector('title')))); // e.g. an H1 that is only 'About us'
    const fpHasKey = wordsOf(fpText).map(normAr).some((w) => h1Words.has(w));
    const answerFirst = !!firstP && beforeH2 && fpw <= 90 && (fpHasKey || STAT.test(fpText)); STAT.lastIndex = 0;
    const summaryBox = SUMMARY.test(hs.map((h) => h.x).join(' | ')) || Array.from(root.querySelectorAll('strong,b,dt,.summary,.key-points,.tldr')).some((e) => SUMMARY.test(t(e)));
    // GEO methods
    const statHits = (mainText.match(STAT) || []).length;
    const statSents = sents.filter((s) => { STAT.lastIndex = 0; return STAT.test(s); }); STAT.lastIndex = 0;
    const quoteEls = root.querySelectorAll('blockquote,q').length;
    const quoteTxt = (mainText.match(/[“«"„][^”»"“]{20,400}[”»"]/g) || []).filter((q) => wordsOf(q).length >= 5).length;
    const quotes = quoteEls + quoteTxt;
    const anchors = Array.from(root.querySelectorAll('a[href]'));
    const ext = []; const intl = [];
    for (const a of anchors) {
      const href = at(a, 'href').trim(); if (!href || /^(#|javascript:|mailto:|tel:)/i.test(href)) continue;
      let abs; try { abs = new URL(href, pageUrl).toString(); } catch (e) { continue; }
      const h = host(abs);
      if (same(h, site)) intl.push(t(a)); else if (!SOCIAL.test(h) && !CHAT.test(abs)) ext.push(h);
    }
    const authExt = ext.filter((h) => AUTH_DOMAIN.test(h)).length;
    const attrib = (mainText.match(new RegExp(ATTRIB.source, 'giu')) || []).length;
    const refList = hs.some((h) => /^(sources|references|bibliography|further reading|المصادر|المراجع|مصادر)/i.test(h.x));
    const cites = ext.length + (refList ? 1 : 0);
    // Claims: the page's own sentences, without pictures of screens and other people's words. A link to another site or a footnote is a source.
    for (const el of Array.from(claimRoot.querySelectorAll('[role=img],blockquote,q'))) el.remove();
    for (const a of Array.from(claimRoot.querySelectorAll('a[href]'))) { let h = ''; try { h = host(new URL(at(a, 'href'), pageUrl).toString()); } catch (e) { continue; } if (/^https?:/i.test(at(a, 'href')) && !same(h, site) && !SOCIAL.test(h) && !CHAT.test(at(a, 'href'))) a.parentNode.insertBefore(doc.createTextNode(' [src] '), a.nextSibling); }
    for (const x of Array.from(claimRoot.querySelectorAll('sup'))) { const n = t(x); if (/^\[?\d{1,3}\]?$/.test(n)) x.parentNode.replaceChild(doc.createTextNode(` [${n.replace(/\D/g, '')}] `), x); }
    const claims = Array.from(spaced(claimRoot).querySelectorAll('p,li,td,dd,figcaption')).filter((e) => !e.querySelector('p,li,td,dd')).flatMap((e) => sentencesOf(digits(t(e))));
    const toProve = claims.filter((s) => NEEDS_SOURCE.test(s) && !OFFER.test(s));
    const supported = toProve.length ? toProve.filter((s) => ATTRIB.test(s) || SOURCED.test(s)).length / toProve.length : 1;
    // keyword stuffing (a spam practice in Google's and Bing's rules; the limits are ours)
    const tf = new Map(); const bf = new Map(); let content = 0; let prev = '';
    for (const w0 of W) { const w = normAr(w0); if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) { prev = ''; continue; } content++; tf.set(w, (tf.get(w) || 0) + 1); if (prev) { const b = prev + ' ' + w; bf.set(b, (bf.get(b) || 0) + 1); } prev = w; }
    const top = [...tf.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0]; const topB = [...bf.entries()].sort((a, b) => b[1] - a[1])[0] || ['', 0];
    const dens = words ? top[1] / words : 0; const densB = words ? topB[1] / words : 0;
    const stuffing = words >= 250 && ((dens > 0.05 && top[1] >= 12) || (densB > 0.03 && topB[1] >= 8));
    const ttr = (() => { const s = W.slice(0, 500).map(normAr); return s.length ? new Set(s).size / s.length : 0; })();
    const promo = (mainText.match(PROMO) || []).length; const promoDens = words ? (promo / words) * 100 : 0;
    // "We do not guarantee", a question and a quoted phrase are not promises.
    const absolute = claims.filter((s) => !/[?؟]\s*(\[|$)/.test(s) && !NEGATED.test(s)).reduce((n, s) => n + (s.replace(/["“«„][^"”»“]*["”»“]/g, ' ').match(ABSOLUTE) || []).length, 0);
    const excl = (mainText.match(/!/g) || []).length;
    const dup = (() => { const seen = new Set(); let d = 0; for (const s of sents) { const k = s.toLowerCase(); if (seen.has(k)) d++; seen.add(k); } return sents.length ? d / sents.length : 0; })();
    // schema
    const objs = opts.schema || (() => { const out = []; for (const s of Array.from(doc.querySelectorAll('script'))) { if (!/ld\+json/i.test(at(s, 'type'))) continue; try { const j = JSON.parse((s.textContent || '').trim()); const walk = (n, d = 0) => { if (!n || typeof n !== 'object' || d > 7) return; if (Array.isArray(n)) return n.forEach((x) => walk(x, d + 1)); if (n['@type']) out.push(n); for (const k of Object.keys(n)) if (n[k] && typeof n[k] === 'object') walk(n[k], d + 1); }; walk(j); } catch (e) { out.push({ '@type': '__error' }); } } return out; })();
    const types = new Set(objs.flatMap(typesOf));
    const schemaErr = types.has('__error');
    const PAGE_TYPES = ['WebPage', 'AboutPage', 'ContactPage', 'FAQPage', 'CollectionPage', 'ItemPage', 'Article', 'BlogPosting', 'NewsArticle', 'TechArticle', 'Service', 'Product', 'Offer', 'HowTo', 'MedicalWebPage', 'ProfilePage', 'QAPage'];
    const hasPageType = PAGE_TYPES.some((x) => types.has(x));
    const ENT = (x) => /(Organization|LocalBusiness|Business|Clinic|Service|Store|Corporation|Physician|Dentist|ProfessionalService)$/.test(x);
    const entity = objs.find((o) => typesOf(o).some(ENT));
    const sameAs = objs.flatMap((o) => (Array.isArray(o.sameAs) ? o.sameAs : o.sameAs ? [o.sameAs] : [])).length;
    const dateP = objs.map((o) => o.datePublished).find(Boolean) || ''; const dateM = objs.map((o) => o.dateModified).find(Boolean) || '';
    const metaM = (Array.from(doc.querySelectorAll('meta')).find((m) => /^(article:modified_time|og:updated_time|last-modified)$/i.test(at(m, 'property') || at(m, 'name'))) || null);
    const timeEl = doc.querySelector('time[datetime]');
    const machineDate = dateM || dateP || (metaM && at(metaM, 'content')) || (timeEl && at(timeEl, 'datetime')) || '';
    const visibleDate = UPDATED.test(bodyText) || !!timeEl || DATED.test(mainText.slice(0, 500)); // articles show the date at the top
    const ageDays = machineDate && !isNaN(Date.parse(machineDate)) ? Math.round((nowMs - Date.parse(machineDate)) / 86400000) : null;
    const authorSchema = objs.some((o) => o.author || typesOf(o).includes('Person'));
    // A name after "by", «بقلم», «د.» at the top, or a box about the author at the end.
    const authorEl = !!doc.querySelector('[rel=author],[itemprop=author],.author,.byline,.post-author,.entry-author,.author-box,[class*=author-name],meta[name=author]')
      || /(^|[\s|·•-])((written |reviewed |medically reviewed )?by:?\s+(dr\.?\s+)?\p{Lu}|(بقلم|كتبه|كتبته|الكاتب|إعداد|راجعه|راجعته|مراجعة طبية|تمت المراجعة من قبل)\s*[:：]?\s+\p{L})/u.test(mainText.slice(0, 500));
    const atRoot = /^\/((ar|en)([-_][a-z]{2})?\/?)?$/i.test(new URL(pageUrl).pathname); // the home page of a site or a language has nothing above it
    const breadcrumb = atRoot || types.has('BreadcrumbList') || !!doc.querySelector('[aria-label*=readcrumb],[class*=breadcrumb],nav.crumbs');
    const nameMatch = (() => { const names = objs.map((o) => o.headline || o.name).filter((x) => typeof x === 'string').map((x) => normAr(x).slice(0, 40)); const vis = normAr(t(doc.querySelector('title')) + ' ' + hs.map((h) => h.x).join(' ')); return names.some((n) => n.length > 3 && vis.includes(n.split(' ').slice(0, 3).join(' '))); })();
    // page furniture
    const title = t(doc.querySelector('title'));
    const desc = (Array.from(doc.querySelectorAll('meta')).find((m) => (at(m, 'name') || '').toLowerCase() === 'description') || null);
    const descLen = desc ? at(desc, 'content').trim().length : 0;
    const og = !!doc.querySelector('meta[property="og:title"],meta[property="og:image"]');
    const canon = Array.from(doc.querySelectorAll('link')).find((l) => (at(l, 'rel') || '').toLowerCase().split(/\s+/).includes('canonical'));
    let canonOk = false; try { canonOk = !!canon && same(host(new URL(at(canon, 'href') || pageUrl, pageUrl).toString()), site); } catch (e) {}
    const noindex = Array.from(doc.querySelectorAll('meta')).some((m) => /^(robots|googlebot)$/i.test(at(m, 'name')) && /noindex/i.test(at(m, 'content')));
    const hreflang = doc.querySelectorAll('link[hreflang]').length;
    const lang = at(html, 'lang');
    const allLinks = Array.from(doc.querySelectorAll('a[href]')).map((a) => { const h = at(a, 'href').toLowerCase(); try { return decodeURIComponent(h); } catch (e) { return h; } });
    const privacy = allLinks.some((h) => /privacy|الخصوصية|policy/.test(h)) || /privacy policy|سياسة الخصوصية/i.test(bodyText);
    const contact = allLinks.some((h) => /^(tel:|mailto:)/.test(h) || CHAT.test(h)) || !!doc.querySelector('address');
    const about = allLinks.some((h) => /about|من-نحن|من_نحن|عن-/.test(h));
    const cta = allLinks.some((h) => /^(tel:|mailto:)/.test(h) || CHAT.test(h)) || !!doc.querySelector('form,button[type=submit]');
    const faqUi = types.has('FAQPage') || doc.querySelectorAll('details summary').length >= 2 || qHeads.length >= 3;
    // HTML figures marked role="img" with an aria-label (charts, product screens built in HTML) count as described visuals (v2.0.1).
    const imgs = Array.from(root.querySelectorAll('img')); const aria = Array.from(root.querySelectorAll('[role="img"][aria-label]')).filter((e) => e.tagName.toLowerCase() !== 'svg' && at(e, 'aria-label').trim().length >= 10);
    const media = imgs.length + aria.length + root.querySelectorAll('video,picture,figure svg,iframe[src*=youtube]').length;
    const nVis = imgs.length + aria.length;
    const altShare = nVis ? (imgs.filter((i) => at(i, 'alt').trim() || isDecorative(i)).length + aria.length) / nVis : 0;
    const dims = nVis ? (imgs.filter((i) => at(i, 'width') && at(i, 'height')).length + aria.length) / nVis : 0;
    const figcap = root.querySelectorAll('figcaption').length;
    const lists = root.querySelectorAll('ul,ol').length; const tables = root.querySelectorAll('table').length; const ol = root.querySelectorAll('ol').length;
    const ads = Array.from(doc.querySelectorAll('script[src],iframe[src]')).filter((e) => ADS.test(at(e, 'src'))).length;
    const genericA = intl.filter((x) => GENERIC_ANCHOR.test(x.trim())).length;
    const anchorWords = intl.length ? avg(intl.map((x) => wordsOf(x).length)) : 0;
    const mainShare = mainEl && bodyWords ? words / bodyWords : 0.5;
    const risks = scanRisks(doc, opts.html || '');
    const howWhy = HOWWHY.test(hs.map((h) => h.x).join(' ')) || (mainText.match(new RegExp(HOWWHY.source, 'giu')) || []).length >= 3;
    const credText = CRED.test(bodyText);
    const paywall = PAYWALL.test(mainText) || !!root.querySelector('input[type=password]');

    // ---------- GEO-16 pillar sub-signals (each 0–1, equal weight) ----------
    const S = {
      meta: [title.length >= 15 && title.length <= 65 ? 1 : title ? 0.5 : 0, descLen >= 70 && descLen <= 165 ? 1 : descLen ? 0.5 : 0, machineDate ? 1 : 0, visibleDate ? 1 : 0, ageDays == null ? 0 : ageDays <= 365 ? 1 : ageDays <= 730 ? 0.5 : 0, og ? 1 : 0],
      semantic: [h1n === 1 ? 1 : h1n > 1 ? 0.5 : 0, skip ? 0.5 : hs.length > 1 ? 1 : 0.5, mainEl ? 1 : 0, avg([doc.querySelector('header') ? 1 : 0, doc.querySelector('nav') ? 1 : 0, doc.querySelector('footer') ? 1 : 0]), words < 300 || lists + tables > 0 ? 1 : 0, intl.length ? 1 - Math.min(1, genericA / intl.length * 3) : 1],
      schema: [objs.length && !schemaErr ? 1 : objs.length ? 0.5 : 0, hasPageType ? 1 : 0, atRoot || types.has('BreadcrumbList') ? 1 : 0, dateP || dateM ? 1 : 0, objs.some((o) => o.author || o.publisher || o.provider) || !!entity ? 1 : 0, nameMatch ? 1 : 0.5],
      evidence: [clamp(cites / 3), refList ? 1 : 0, clamp(attrib / 2), clamp(statHits / Math.max(2, words / 250)), clamp(quotes / 1)],
      authority: [authorSchema || authorEl ? 1 : 0, credText ? 1 : 0, entity ? 1 : 0, clamp(sameAs / 2), about ? 1 : 0, /^https:/i.test(pageUrl) ? 1 : 0],
      internal: [clamp(intl.length / 3), anchorWords >= 2 ? 1 : anchorWords >= 1.3 ? 0.5 : 0, breadcrumb ? 1 : 0],
      external: [ext.length ? 1 : 0, ext.length ? clamp(authExt / Math.max(1, Math.min(ext.length, 2))) : 0, words && ext.length / words * 100 > 3 ? 0.3 : 1],
      ux: [avgSent >= 8 && avgSent <= 24 ? 1 : avgSent > 0 && avgSent <= 30 ? 0.5 : 0, longShare <= 0.15 ? 1 : longShare <= 0.3 ? 0.5 : 0, avgPara > 0 && avgPara <= 80 ? 1 : avgPara <= 120 ? 0.5 : 0, doc.querySelector('meta[name=viewport]') ? 1 : 0, words < 300 || lists ? 1 : 0.5],
      claims: [supported >= 0.5 ? 1 : supported >= 0.25 ? 0.5 : 0, words && absolute / words * 1000 <= 2 ? 1 : absolute <= 3 ? 0.5 : 0, statSents.length ? 1 : 0.4, BALANCE.test(mainText) ? 1 : 0.5],
      micro: [answerFirst ? 1 : firstP ? 0.4 : 0, qHeads.length ? clamp(direct / qHeads.length) : 0.3, faqUi ? 1 : 0, summaryBox ? 1 : 0],
      ethics: [privacy ? 1 : 0, contact ? 1 : 0, METHOD.test(bodyText) ? 1 : 0, risks.length ? 0 : 1, visibleDate ? 1 : 0.5],
      depth: [words >= 800 ? 1 : words >= 500 ? 0.75 : words >= 300 ? 0.5 : words >= 150 ? 0.25 : 0, clamp(h2n / 3), howWhy ? 1 : 0, lists + tables ? 1 : 0, ttr >= 0.45 ? 1 : ttr >= 0.35 ? 0.5 : 0],
      visuals: [media ? 1 : 0, nVis ? altShare : media ? 0.5 : 0, nVis ? dims : 0, figcap ? 1 : 0.4],
      engage: [cta ? 1 : 0, faqUi ? 1 : 0, intl.length >= 2 ? 1 : 0, ol || STEPS.test(mainText) ? 1 : 0.5],
      crawl: [canonOk ? 1 : canon ? 0.5 : 0, noindex ? 0 : 1, lang ? 1 : 0, hreflang ? 1 : 0.5, words >= 150 ? 1 : words >= 50 ? 0.5 : 0],
      focus: [mainShare >= 0.5 ? 1 : mainShare >= 0.3 ? 0.5 : 0, stuffing ? 0 : 1, promoDens <= 0.8 ? 1 : promoDens <= 1.6 ? 0.5 : 0, ads ? 0 : 1, h1n === 1 ? 1 : 0.5],
    };
    const scores = {}; const bands = {}; let sum = 0; let hits = 0;
    for (const p of PILLARS) { const s = avg(S[p.id]); scores[p.id] = Math.round(s * 100) / 100; const b = band(s); bands[p.id] = b; sum += b; if (b >= 2) hits++; }
    const G = Math.round((sum / 48) * 1000) / 1000;
    const fixes = PILLARS.filter((p) => bands[p.id] < 2).sort((a, b) => scores[a.id] - scores[b.id]).map((p) => p.id);
    const applicable = words >= 150 && !opts.utility;
    // AutoGEO preference rules (true = follows the rule, false = breaks it, null = not checked on short pages)
    const R = (cond) => (applicable ? !!cond : null);
    const rules = {
      conclusionFirst: R(answerFirst), sourceCitation: R(cites >= 2 || attrib >= 2), specificEvidence: R(statHits >= Math.max(1, Math.floor(words / 300))), logicalStructure: R(h2n >= (words > 400 ? 2 : 1) && !skip),
      singleIdea: R(longParas === 0), inDepth: R(howWhy), actionable: R(ol > 0 || STEPS.test(mainText)), neutralTone: R(promoDens <= 0.8 && excl <= Math.max(2, words / 200)), balancedView: R(BALANCE.test(mainText)),
      upToDate: R(ageDays != null && ageDays <= 365), topicFocus: R(!stuffing && !ads && mainShare >= 0.3), clearLanguage: R(avgSent <= 25 && longShare <= 0.2), concise: R(dup <= 0.1), accessible: R(!paywall),
    };
    return {
      v: VERSION, G, hits, pass: G >= 0.7 && hits >= 12, applicable, bands, scores, fixes, rules, risks,
      m: { words, sentences: sents.length, avgSent: Math.round(avgSent * 10) / 10, longShare: Math.round(longShare * 100) / 100, avgPara: Math.round(avgPara), longParas, quotes, stats: statHits, cites, ext: ext.length, authExt, attrib, refList, intLinks: intl.length,
        qHeads: qHeads.length, direct, answerFirst, summary: summaryBox, stuffing, topTerm: top[0], topDensity: Math.round(dens * 1000) / 10, promo, absolute, ttr: Math.round(ttr * 100) / 100, images: imgs.length, altShare: Math.round(altShare * 100) / 100,
        machineDate: machineDate ? String(machineDate).slice(0, 25) : '', visibleDate, ageDays, author: authorSchema || authorEl, mainShare: Math.round(mainShare * 100) / 100, ads },
    };
  }
  return { VERSION, PILLARS, FIX, RISK, page, scanRisks, garbageRun, wordsOf, isDecorative, spaced };
})();
