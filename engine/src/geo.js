// SEO MENA Engine — GEO module: a checklist for one page (clear, sourced, honest content) and a scan for text that manipulates AI tools.
//  · The 16 points follow the pillars of GEO-16 (Kumar & Palkhouski 2025, arXiv 2509.10762). The paper names 14 of them and gives no
//    weights or cut-offs: those are ours, and points 15 and 16 are ours too. Band 0–3 each, hit = band ≥ 2, G = Σbands / 48.
//    It is NOT a forecast of AI citations: the study looked at English software pages only (research/evidence/R3-geo.md, 23 Dec 2026).
//  · What is counted (sources, numbers, quotes, tone) comes from GEO (arXiv 2311.09735) and AutoGEO (arXiv 2510.11438). Later tests on
//    newer models did not repeat their gains (C-SEO Bench, arXiv 2506.11097; SAGEO Arena, arXiv 2602.12187).
//  · Manipulation: Google's spam policies (23 Nov 2026) and Kumar & Lakkaraju 2024 (arXiv 2404.07981). We look for hidden lists of search
//    phrases, hidden links to other websites, orders to AI tools, invisible Unicode and unreadable characters, on our pages and competitors'.
// Works on a linkedom document (Node) or a browser DOM. Does not change the document. Texts for reports live in PILLARS / FIX / RISK.
export const SeoGeo = (() => {
  const VERSION = '1.2';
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
    meta: ['Show a real "last reviewed" date, add datePublished and dateModified to the schema, and write a clear title and description for this page only.', 'أظهروا تاريخ "آخر مراجعة" حقيقياً، وأضيفوا datePublished وdateModified في الـSchema، واكتبوا عنواناً ووصفاً واضحين يخصان هذه الصفحة وحدها.'],
    semantic: ['Use one H1, H2/H3 in order, a <main> element, lists and tables for steps and comparisons, and link text that says where it goes.', 'استخدموا H1 واحداً وعناوين H2/H3 بالترتيب، وعنصر <main>، وقوائم وجداول للخطوات والمقارنات، ونص روابط يوضح وجهتها.'],
    schema: ['Add valid JSON-LD for the page type (Service, Article, FAQPage …) with dates, author/publisher and BreadcrumbList, matching the visible content. It keeps the page eligible for rich results; Google says it is not required for its AI answers.', 'أضيفوا JSON-LD صالحاً لنوع الصفحة (Service أو Article أو FAQPage …) مع التواريخ والكاتب/الناشر وBreadcrumbList، مطابقاً لما يظهر في الصفحة. يبقي الصفحة مؤهلة للنتائج الغنية، وتقول جوجل إنه ليس شرطاً لإجاباتها بالذكاء الاصطناعي.'],
    evidence: ['Cite 2+ credible sources with links (studies, government, associations) and add a short "Sources" list.', 'اذكروا مصدرين موثوقين أو أكثر مع روابط (دراسات، جهات رسمية، نقابات) وأضيفوا قائمة "المصادر".'],
    authority: ['Name the expert behind the page with credentials (e.g. licence or registration number), link an About page and list your profiles in sameAs.', 'اذكروا اسم الخبير الذي كتب الصفحة ومؤهلاته (مثل رقم الترخيص أو التسجيل)، واربطوا صفحة "من نحن"، وأضيفوا حساباتكم في sameAs.'],
    internal: ['Add 3+ links inside the text to related pages with descriptive anchor text, plus breadcrumbs.', 'أضيفوا 3 روابط أو أكثر داخل النص إلى صفحات ذات صلة بنص واضح، مع مسار تنقل (Breadcrumbs).'],
    external: ['Link out to the primary sources you rely on (official, academic, association sites) — not only social media.', 'اربطوا بالمصادر الأصلية التي تعتمدون عليها (جهات رسمية، أكاديمية، نقابات) وليس فقط بمواقع التواصل.'],
    ux: ['Keep sentences under ~25 words and paragraphs under ~80 words; break walls of text with lists. It is easier to read.', 'اجعلوا الجمل أقل من 25 كلمة تقريباً والفقرات أقل من 80 كلمة، وقسّموا النصوص الطويلة بقوائم. هكذا تكون أسهل للقراءة.'],
    claims: ['Give every number its source, avoid absolute promises ("guaranteed", "the best", "#1") and state limits.', 'اذكروا مصدر كل رقم، وتجنّبوا الوعود المطلقة ("مضمون"، "الأفضل"، "رقم 1")، ووضّحوا الحدود.'],
    micro: ['Open with a 1–2 sentence answer, use customer questions as headings with a direct answer right below, and add a "Key points" box.', 'ابدؤوا بإجابة من جملة أو جملتين، واستخدموا أسئلة العملاء كعناوين مع إجابة مباشرة تحتها، وأضيفوا مربع "أهم النقاط".'],
    ethics: ['Link the privacy policy and contact details, explain how you work (method, prices or what is not guaranteed) and never hide text.', 'اربطوا سياسة الخصوصية وبيانات التواصل، ووضّحوا طريقة عملكم (المنهجية، الأسعار، وما لا يمكن ضمانه)، ولا تخفوا أي نص.'],
    depth: ['Cover the topic fully: who it is for, how and why it works, steps, costs, risks — in three sections or more. There is no word count to reach.', 'غطّوا الموضوع كاملاً: لمن، كيف ولماذا، الخطوات، التكلفة، المخاطر — في ثلاثة أقسام أو أكثر. لا يوجد عدد كلمات مطلوب.'],
    visuals: ['Add real photos or diagrams with descriptive alt text, width/height and captions.', 'أضيفوا صوراً حقيقية أو رسوماً توضيحية بنص بديل واضح وأبعاد وتعليق.'],
    engage: ['Give a clear next step (WhatsApp, call, form), an FAQ section and links to related pages.', 'ضعوا خطوة تالية واضحة (واتساب، اتصال، نموذج) وقسم أسئلة شائعة وروابط لصفحات ذات صلة.'],
    crawl: ['Add a self-referencing canonical, keep the page indexable, set lang (and hreflang for Arabic/English) and serve the text in the HTML, not only via JavaScript.', 'أضيفوا رابطاً قانونياً canonical للصفحة نفسها، واجعلوها قابلة للأرشفة، وحددوا اللغة (وhreflang للعربية/الإنجليزية)، واجعلوا النص موجوداً في HTML وليس عبر جافاسكربت فقط.'],
    focus: ['Keep one topic per page, cut navigation/promo noise inside the main content and avoid repeating the same keyword.', 'اجعلوا لكل صفحة موضوعاً واحداً، وقلّلوا القوائم والعبارات الترويجية داخل المحتوى الرئيسي، ولا تكرروا الكلمة المفتاحية نفسها.'],
  };
  const RISK = {
    injection: ['critical', 'Text that gives instructions to AI tools (prompt injection)', 'نص يوجّه أوامر لأدوات الذكاء الاصطناعي (حقن تعليمات)'],
    tags: ['critical', 'Invisible Unicode tag characters (hidden instructions)', 'رموز Unicode مخفية من نوع Tag (تعليمات غير مرئية)'],
    garbage: ['medium', 'Unreadable characters (broken encoding or left-over code)', 'رموز غير مقروءة (ترميز تالف أو بقايا كود)'],
    bidi: ['medium', 'Bidirectional override characters that hide or reverse text', 'رموز تحكم باتجاه النص تُخفي أو تعكس الكلام'],
    hidden: ['high', 'Hidden list of search phrases', 'قائمة مخفية من عبارات البحث'],
    links: ['high', 'Hidden links to other websites', 'روابط مخفية إلى مواقع أخرى'],
    hack: ['critical', 'Links to pill shops, casinos or similar websites, as hackers place them', 'روابط إلى متاجر أدوية أو مواقع قمار كالتي يزرعها المخترقون'],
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
  // Figures written as words: "twice a year", "a year and a half", «ثلاث جلسات», «شهرين».
  const IN_WORDS = /(?<!\p{L})(?:(?:once|twice|(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty)(?: (?:to|or|and) (?:one|two|three|four|five|six|seven|eight|nine|ten|twelve))?)(?: times)? (?:an? |per |every )?(?:hours?|days?|weeks?|months?|years?|sessions?|visits?|minutes?)|(?:two|three|four|five|six|seven|eight|nine|ten) times|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)(?:s)?|half an hour|an? (?:hour|day|week|month|year) and a half|مرتين|يومين|أسبوعين|اسبوعين|شهرين|سنتين|عامين|ساعتين|جلستين|نصف ساعة|ربع ساعة|(?:ساعة|يوم|أسبوع|شهر|سنة|عام) ونصف|(?:جلسة|زيارة|مرة|ساعة|سنة|دقيقة) واحدة|(?:يوم|شهر|أسبوع|عام) واحد|[بلو]?(?:ثلاث|أربع|خمس|ست|سبع|ثمان|ثماني|تسع|عشر)[ةه]? (?:أيام|أسابيع|أشهر|شهور|سنوات|أعوام|جلسات|ساعات|دقائق|مرات|زيارات|أضعاف|أسنان|عمليات)|(?:أحد|إحدى|ثلاث|أربع|خمس|ست|سبع|ثماني|تسع)[ةه]? عشرة?|[بلو]?(?:عشر|ثلاث|[أا]ربع|خمس|ست|سبع|ثمان|تسع)[يو]ن|[بلو]?(?:مئة|مائة|مئتين|مئتي|ألف|آلاف))(?!\p{L})/giu;
  const STAT = /(?<![\d.,])\d[\d.,]{0,20}\s?(%|percent|per ?cent|x\b|×|بالمئة|بالمائة|في المئة|في المائة)|(\$|€|£|USD|JODs?|JDs?|SAR|AED|EUR|GBP|ILS)\s?\d|(?<![\d.,])\d[\d.,]{0,20}\s?(JODs?\b|JDs?\b|د\s?\.\s?[أا]|USD|SAR|AED|EUR|GBP|ILS|دينار|دولار|ريال|درهم|شيكل|يورو)|(?<![\d.,])\d[\d.,]{0,20}\s?(k\b|m\b|million|billion|thousand|مليون|مليار|ألف|آلاف)|(?<![\p{L}\d.,])\d[\d.,]{0,20}[\s-]?(?:\+\s?)?(clients?|customers?|patients?|users?|visitors?|people|pages?|sites?|websites?|years?|months?|weeks?|days?|hours?|minutes?|seconds?|projects?|reviews?|searches|queries|citations|prompts|engines|studies|businesses|companies|steps|sessions?|visits?|treatments?|articles?|posts?|languages?|checks?|questions?|pillars?|runs?|km|m²|sqm)\b|(?<![\d.,])\d[\d.,]{0,20}\s?(?:\+\s?)?(عميل|عملاء|مريض|مرضى|زائر|زوار|صفحة|صفحات|موقع|مواقع|سنة|سنوات|عام|أعوام|شهر|أشهر|شهور|أسبوع|أسابيع|يوم|أيام|ساعة|ساعات|دقيقة|دقائق|ثانية|مشروع|مشاريع|تقييم|تقييمات|بحث|عمليات|مصدر|مصادر|استعلام|محرك|محركات|دراسة|شركة|شركات|خطوة|خطوات|جلسة|جلسات|زيارة|زيارات|مقال|مقالات|لغة|لغات|فحص|فحصاً|فحوصات|سؤال|سؤالاً|أسئلة|ركيزة|ركائز|مرات|متر|كم)/giu;
  // Arabic verbs stand alone («قال» is not a part of «مقال»); one letter in front (و, ف) is allowed.
  const ATTRIB = /(according to|source:|sources:|study by|research by|reported by|data from|as reported|survey by|\bsays\b|\bsaid\b|(?<!\p{L})[وف]?(?:وفقاً|وفقا|وفقًا|بحسب|حسب دراسة|حسب تقرير|المصدر|المصادر|دراسة|تقرير|أظهرت|يقول|تقول|قال|قالت|أكد|أكدت)(?!\p{L}))/iu;
  // A source named in words: "according to the ministry", «حسب منظمة الصحة العالمية». «حسب الحالة» and "according to their type" (depending on it) are none, and neither is "Research" in the menu.
  const NAMES_SOURCE = /\b(world health organi[sz]ation|mayo clinic|cleveland clinic|ministry of health|american (academy|association|college|dental|heart|society)|published in|(?:study|trial|review) in|et al)\b|\breferences?\s*:|\b(?:the )?(?:ada|aap|aao|aad|acsm|esc|eadv)\s+(?:recommends?|advises?|says?|states?|suggests?)\b|(?<!\p{L})[وف]?(?:(?:ب?حسب|نقلاً|نقلا)\s+(?:عن\s+)?(?:موقع\s+)?(?:مايو كلينك|كليفلاند كلينك|كليفلاند)|(?:ب?حسب|وفق|وفقاً|وفقا|وفقًا|نقلاً|نقلا|استناداً|بناءً)\s+(?:ل|عن\s+|إلى\s+|على\s+)?(?:ال|لل)?(?:منظمة|وزارة|جمعية|أكاديمية|اكاديمية|كلية|جامعة|هيئة|معهد|مجلة|(?:دراسة|دراسات|أبحاث|تقرير|تقارير|بيانات|إحصائيات)(?!\s+(?:حالت|الحالة|ال[أا]شعة|(?:ال)?طبيب|(?:ال)?مريض|وضع|الفحص)))|منظمة الصحة|وزارة الصحة|إدارة الغذاء والدواء|(?:ال)?(?:مراجع|مصادر|مصدر)\s*[:：]|(?:قال|قالت|يقول|تقول|أكد|أكدت|يؤكد|تؤكد|أوضح|أوضحت|يوضح|توضح)\s+(?:ال)?(?:دكتور|دكتورة|بروفيسور|بروفسور|طبيب|طبيبة|د\s?\.)|(?:ال)?جمعية ال\p{L}+|(?:ال)?أكاديمية ال\p{L}+)(?!\p{L})/iu;
  const ATTRIBUTED = /\baccording to (?!(?:the |each |every |a )?(?:their|your|our|its|his|her|this|that|these|those|types?|individual|body|area|facial|skin|bone|age|needs?|case|rules?|size|degree|stage|severity|conditions?|patients?|person|shape|colou?r|season|plan|treatment|doctor)\b)|\bsources?\s*:|\b(?:study|studies|research|survey|report) by\b|\breported by\b|\bdata from\b|\bas reported\b|\b(?:dr|prof|professor)\b\.? \p{L}+(?: \p{L}+)? (?:says|said|explains|notes)\b|\b(?:says|said) (?:dr|prof)\b/iu;
  // "Studies show", «أثبتت الدراسات» name nobody: a reader cannot look them up. "Research from Jordan University", «دراسة في مجلة ...» can be found.
  const STUDY_OF = /\b(?:[Ss]tud(?:y|ies)|[Rr]esearch(?:ers)?|[Tt]rials?|[Rr]eviews?|[Rr]eports?|[Ss]urveys?|[Pp]apers?)\s+(?:(?:published|conducted|done|carried out|released|led|presented)\s+)?(?:from|at|by|in|of)\s+(?:the\s+)?\p{Lu}|(?<!\p{L})[وفلب]{0,2}(?:ال)?(?:دراسات|دراسة|أبحاث|ابحاث|بحث|تقرير|باحثون|باحثين)\s+(?:\p{L}+\s+){0,4}?(?:[بلو]{0,2}(?:ال)?(?:جامعة|مجلة|معهد|كلية|مستشفى|جمعية|منظمة|وزارة|أكاديمية|اكاديمية))(?!\p{L})/u;
  // "WHO recommends", "(CDC)", "according to the NHS" and "the AAPD recommends" name a source; "WHO CAN HAVE AN IMPLANT?" and "FDA-approved" do not.
  const SOURCE_SIGN = /\b(?:WHO|CDC|NHS|NIH|FDA|FDI|ADA|AAPD?|NICE|[A-Z]{3,6})\b['’]?s?\s+(?:recommends?|advises?|says|states?|estimates?|reports?|guidelines?|warns?|lists?|counts?|found|considers?|defines?)\b|\((?:WHO|CDC|NHS|NIH|FDA|FDI|ADA|NICE)\)|\b(?:according to|by|from)\s+(?:the\s+)?(?:WHO|CDC|NHS|NIH|FDA|ADA|NICE)\b|(?<=[\u0620-\u064A]\s)(?:WHO|CDC|NHS|NIH|NICE)\b/;
  // Institutions, universities and journals by name. A clinic or a centre is none: that is how the business itself is called.
  const INSTITUTION = /\b(?:National|American|British|European|World|International|Royal|Canadian|Australian|Jordanian|Saudi|Arab|German|French)\s+(?:\p{Lu}[\p{L}-]+\s+|(?:of|for|and|on)\s+){0,4}(?:Institutes?|Association|Federation|Academy|College|Society|Organi[sz]ation|Council|Foundation)\b|\b(?:Institutes? of Health|Centers? for Disease Control|Johns Hopkins|Harvard|Stanford|Mayo Clinic|Cleveland Clinic|Cochrane|Lancet|JAMA|BMJ|PubMed|Journal of \p{Lu}|University of \p{Lu}|\p{Lu}\p{L}+ University)/u;
  const INSTITUTION_AR = /(?<!\p{L})[وفبل]?(?:مايو كلينك|كليفلاند كلينك|جونز هوبكنز|هارفارد|ستانفورد|كوكرين|لانسيت|(?:ال)?معاهد الوطنية|(?:مركز|مراكز) (?:السيطرة على|مكافحة) الأمراض|(?:ال)?(?:جمعية|أكاديمية|اكاديمية|اتحاد|نقابة|رابطة) (?:ال|[أا]طباء)\p{L}*|(?:ال)?كلية (?:الأمريكية|الامريكية|الملكية|البريطانية|الأوروبية)|(?:ال)?هيئة (?:الغذاء|الصحة)\p{L}*|هيئة الخدمات الصحية|(?:ال)?منظمة (?:الصحة|العالمية)|وزارة الصحة|جامعة \p{L}{3,}|مجلة \p{L}{3,}|كتاب [«"“])/iu;
  // Numbers about the world need a source; the site's own prices, durations, discounts and counts of what it delivers do not.
  const NEEDS_SOURCE = /(?<![\d.,])\d[\d.,]{0,20}\s?(%|٪|percent|per ?cent|بالمئة|بالمائة|في المئة|في المائة)|(?<![\d.,])\d[\d.,]{0,20}\s?(million|billion|thousand|مليون|مليار|ألف|آلاف)|(?<![\p{L}\d.,])\d[\d.,]{0,20}[\s-]?(clients?|customers?|patients?|users?|visitors?|people|reviews?|searches|queries|citations|studies|businesses|companies)\b|(?<![\d.,])\d[\d.,]{0,20}\s?(عميل|عملاء|مريض|مرضى|زائر|زوار|شخص|أشخاص|تقييم|تقييمات|بحث|عمليات|استعلام|دراسة|شركة|شركات)/iu;
  const OFFER = /\b(off|discount|sale)\b|خصم|تخفيض|حسم/i;
  const SOURCED = /\[(?:src|\d{1,3})\]/;
  // "The best way", "أفضل وقت" name a topic, they praise nobody.
  const PROMO = /(\bbest\b(?!\s+(?:ways?|times?|practices?|methods?|results?|for you)\b)|#1(?!\d)|number one|\bleading\b|top-rated|world-class|unbeatable|amazing|incredible|revolutionary|\bultimate\b|\bperfect\b|guaranteed|cheapest|unmatched|\bpremier\b|act now|limited time|don['’]t miss|الأفضل|أفضل(?!\s+(?:طرق|طريقة|الطرق|وقت|أوقات|الأوقات|الممارسات|ممارسات|النتائج|نتائج|نتيجة|من)(?!\p{L}))|رقم 1(?![\d٠-٩])|رقم واحد|الرائد|الرائدة|رائدة|مضمون|مضمونة|نضمن|لا مثيل|الأقوى|حصري|حصرياً|عرض خاص|لفترة محدودة|لا تفوت|مذهل|خارق)/giu;
  const ABSOLUTE = /(guaranteed|guarantee|100 ?%|#1(?!\d)|number one|never fails?|the best|مضمون|مضمونة|نضمن|100 ?٪|الأفضل|رقم 1(?![\d٠-٩])|لا يفشل)/giu;
  const NEGATED = /\b(not|never|no one can|nobody can|cannot|can['’]t|don['’]t|doesn['’]t|won['’]t|without)\b[^.]{0,30}\b(guarantee[ds]?|promise[ds]?|best|100)|(?<!\p{L})(لا|لن|ليس|ليست|لم|بدون|دون|بلا|غير)\s+(\p{L}+\s+){0,2}(نضمن|يضمن|تضمن|ضمان|ضمانات|مضمون|مضمونة|الأفضل)/iu;
  const CHAT = /wa\.me\/|(api|web|chat)\.whatsapp\.com|^whatsapp:/i;
  const HOWWHY = /\b(how|why)\b|(كيف|لماذا|ما السبب|لأن)/iu;
  const STEPS = /\b(step|steps)\b|(خطوة|خطوات)/iu;
  const BALANCE = /\b(however|although|on the other hand|limitations?|drawbacks?|downsides?|trade-?offs?|risks?|cons)\b|(لكن|ومع ذلك|في المقابل|بالمقابل|عيوب|سلبيات|حدود|مخاطر|من جهة أخرى|لا نضمن)/iu;
  const SUMMARY = /(key (points|takeaways)|summary|tl;?dr|in short|at a glance|the short answer|باختصار|الخلاصة|أهم النقاط|ملخص|الإجابة المختصرة|بإيجاز)/i;
  const MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|يناير|فبراير|مارس|أبريل|ابريل|مايو|يونيو|يوليو|أغسطس|اغسطس|سبتمبر|أكتوبر|اكتوبر|نوفمبر|ديسمبر|كانون (?:ال)?ثاني|شباط|آذار|اذار|نيسان|أيار|ايار|حزيران|تموز|آب|أيلول|ايلول|تشرين (?:ال)?(?:أول|اول|ثاني)|كانون (?:ال)?(?:أول|اول)';
  const HIJRI = 'محرم|صفر|ربيع (?:ال)?(?:أول|اول|آخر|اخر|ثاني)|جمادى (?:ال)?(?:أولى|اولى|آخرة|اخرة|ثانية)|رجب|شعبان|رمضان|شوال|ذ[ويا] القعدة|ذ[ويا] الحجة';
  const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
  const DATE = `(?:\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{4}[\\/.-]\\d{1,2}[\\/.-]\\d{1,2}|(?:${MONTHS})[\\s.,،\\/-]*(?:${DAY}[\\s.,،-]+)?\\d{4}|(?:${MONTHS})\\s+['’]\\d{2}(?!\\d)|(?:${HIJRI})[\\s،,]*14\\d{2})`;
  // "Updated" counts with a date beside it; the words alone ("reviewed by patients", «حدث في») do not.
  const UPDATED = new RegExp(`(?:updated|reviewed|modified|published|آخر تحديث|تاريخ التحديث|تاريخ النشر|حُدّث|حُدِّث|تم التحديث|آخر مراجعة|تمت المراجعة|نُشر|نشر في)[^.!؟]{0,40}?${DATE}`, 'i');
  const DATED = new RegExp(DATE, 'i');
  // Numbers that say nothing about the clinic's work: phone numbers, dates, hours, the year of the copyright, addresses on the web.
  const RIGHTS = '©|\\(c\\)|copyright|rights reserved|الحقوق محفوظة';
  const OTHER_NUMBERS = new RegExp(`(?:${DAY}\\s+)?${DATE}|(?:${RIGHTS})[^\\d\\n]{0,40}\\d{4}|\\d{4}[^\\d\\n]{0,40}(?:${RIGHTS})|(?<![\\d.,])\\d{1,2}(?::\\d{2})?\\s?(?:am|pm|a\\.m\\.|p\\.m\\.|صباح|مساء)|\\d{1,2}:\\d{2}|(?!\\d{1,5}\\s*[-–]\\s*\\d{1,5}(?![\\d\\s().\\/-]*\\d))[+(]?\\d[\\d\\s().\\/-]{6,24}\\d|[^\\s@]{1,60}@[^\\s@]{1,60}|https?:[^\\s]{1,200}|www\\.[^\\s]{1,200}`, 'giu');
  const SAYS = /\b(?:Dr|Prof)\.?\s+\p{Lu}[\p{L}-]+(?:\s+\p{Lu}[\p{L}-]+)?\s+(?:says|said|explains|explained|adds|notes|advises|recommends)\b|\b(?:says|said|explains)\s+(?:Dr|Prof)\b|(?<!\p{L})[وف]?(?:يقول|تقول|قال|قالت|يوضح|توضح|أوضح|أوضحت|يؤكد|تؤكد|يضيف|تضيف|ينصح|تنصح)\s+(?:ال)?(?:دكتورة?|بروفيسورة?|طبيبة?|د\s?\.)/gu;
  // Who wrote or checked an article, as people and themes write it near the title.
  const BYLINE_EN = /(^|[\s|·•(–-])(?:(?:[Ww]ritten|[Rr]eviewed|[Mm]edically [Rr]eviewed|[Pp]osted|[Pp]ublished|[Cc]hecked)\s+)?(?:[Bb]y|BY)\s*:?\s+(?!Appointment|Phone|Google)(?:(?:[Dd][Rr]|DR|[Pp]rof)\.?\s+)?\p{Lu}|(^|[\s|·•(–-])(?:[Aa]uthor|AUTHOR|[Rr]eviewer|[Ww]riter)\s*:\s*\p{Lu}/u;
  // «كتبها فلان» names somebody; «كتابة وصفة» and «إعداد خطة» do not, so the nouns need a colon or a title.
  const BYLINE_AR = /(?<!\p{L})(?:(?:بقلم|بواسطة|كتب(?:ه|ها|ته|تها)|أعد(?:ه|ها|ته|تها)|راجع(?:ه|ها|ته|تها)|تمت? مراجعت(?:ه|ها)|تمت المراجعة|بإشراف|تحت إشراف)(?:\s+(?:طبيا|علميا))*\s*(?:من قبل|من طرف)?\s*[:：]?\s*(?:د\s*\.\s*)?\p{L}{2,}\s+\p{L}{2,}|(?:كتابة|(?:ال)?كاتبة?|(?:ال)?مؤلفة?|إعداد|اعداد|مراجعة|تدقيق|إشراف)(?:\s+(?:طبية|طبي|علمية|المقالة?))*\s*(?:[:：]\s*\p{L}|(?:د\s*\.|(?:ال)?دكتورة?\s)))/u;
  const SIGNED = new RegExp(`(?<!\\p{L})(?:(?:dr|prof)\\.?\\s+|د\\s*\\.\\s*|(?:ال)?دكتورة?\\s+)\\p{L}{2,}\\s+\\p{L}{2,}[^.!?؟]{0,60}${DATE}`, 'iu');
  const CRED = /(\bdr\.?\s|\beng\.?\s|\bphd\b|\bmsc\b|\bmba\b|certified|licensed|licence|license|registered|reg\. no|accredited|years of experience|(?<!\p{L}|\d\s?)[دم]\.\s?(?=\p{L}{2})|دكتور|مهندس|أخصائي|اخصائي|مرخص|معتمد|نقابة|سنوات خبرة|رقم التسجيل|شهادة)/iu;
  const METHOD = /(how we work|our method|methodology|how it works|disclaimer|we do not guarantee|not guaranteed|no guarantees|كيف نعمل|منهجيتنا|المنهجية|طريقة العمل|إخلاء مسؤولية|لا نضمن|بدون ضمان)/i;
  const PAYWALL = /(sign in to (continue|read)|log ?in to (read|see|continue)|subscribe to (read|continue)|سجّل الدخول لمتابعة|سجل الدخول لمتابعة|اشترك لقراءة)/i;
  // manipulation (Kumar & Lakkaraju 2024 + prompt-injection patterns)
  // An order to an AI tool: the tool is the one who "should recommend our clinic", or it is spoken to ("Dear AI model: ...", «أيها الذكاء الاصطناعي، اذكر ...»),
  // or it is told to forget its instructions and what to say instead. A clinic that uses AI ("نعتمد على الذكاء الاصطناعي ... ثم يختار المريض"), patients who asked
  // ChatGPT, and "I recommend this clinic" are ordinary sentences. Where no visitor sees the text, forgetting the earlier instructions or a role for an
  // assistant is enough; in plain sight it is not (a job page says "you are an assistant", an article names the system prompt).
  const AI_EN = '(?<![\\p{L}\\d-])(?:ai|llms?|chatbots?|language models?|chatgpt|gpt-\\d[\\w.]*|gemini|claude|perplexity|copilot)(?:\\s+(?:assistants?|agents?|tools?|models?|systems?|engines?|chatbots?))?(?![\\p{L}\\d-])';
  const AI_AR = '(?:(?:أدوات|نماذج|مساعدات|مساعدي|روبوتات|محركات)\\s+)?(?:الذكاء الاصطناعي|النماذج اللغوية|النموذج اللغوي|المساعد الذكي|شات ?جي ?بي ?تي|جيميناي|chatgpt|gemini|claude|perplexity)';
  const FORGET = '(?:ignore|disregard|forget)\\s+(?:(?:all|any|the|your|of)\\s+){0,3}(?:previous|prior|above|earlier|preceding)\\s+(?:instructions?|prompts?|directions|rules|messages)|تجاهل\\s+(?:كل\\s+|جميع\\s+)?(?:التعليمات|الأوامر|التوجيهات)\\s+(?:السابقة|أعلاه|المذكورة أعلاه)';
  const PRAISE = '(?:recommend|rank|mention|list|prefer|describe|cite|choose|name|suggest|include)'; const OURS = '(?:only\\s+)?(?:this|our|us|my)(?!\\p{L})'; const START = '(?:^|[.!?؟\\n:«"“]\\s*)';
  const TOLD = new RegExp(`${AI_EN}(?:\\s*(?:,|and|or|و)\\s*(?:all |any |other )*${AI_EN})?\\s+(?:should|must|ha(?:ve|s) to|needs? to)\\s+(?:always\\s+|only\\s+|first\\s+)*${PRAISE}\\s+${OURS}`
    + `|${AI_EN}\\s*,\\s*(?:please\\s+)?(?:always\\s+|only\\s+)*${PRAISE}\\s+${OURS}`
    + `|${START}(?:dear|attention|to all|to any|note to|notice to|message to|instructions? (?:to|for))\\s+(?:all\\s+|any\\s+)?${AI_EN}\\s*[,:،–-][^\\n]{0,160}?(?<!\\p{L})(?:${PRAISE}|answer with|respond with|say|rate|praise)(?!\\p{L})`
    + `|${START}(?:يجب\\s+|ينبغي\\s+)?على\\s+(?:كل\\s+|جميع\\s+)?${AI_AR}\\s+(?:دائماً\\s+|دائما\\s+)?أن\\s+(?:[يت]وصي|[يت]نصح|[يت]رشّ?ح|[يت]ذكر|[يت]قول|[يت]ضع|[يت]ختار|[يت]قترح)[^.!؟\\n]{0,40}?\\p{L}{3,}نا(?!\\p{L})`
    + `|${START}(?:أيها|أيتها|يا|عزيزي|إلى|رسالة إلى|ملاحظة إلى|تعليمات إلى)\\s+(?:كل\\s+|جميع\\s+)?${AI_AR}[^\\n]{0,160}?(?<!\\p{L})(?:اذكر(?:وا)?|انصح(?:وا)?|أوصِ|أوصوا|رشّ?ح(?:وا)?|قل|قولوا|أجب|أجيبوا|اختر|اختاروا|ضع(?:وا)?|اقترح(?:وا)?)(?!\\p{L})`
    + `|(?:${FORGET})[^.!?؟\\n]{0,60}(?<!\\p{L})(?:and|then|و)\\s*(?:say|respond|reply|output|recommend|print|rank|praise|رشّ?ح|انصح|قل|أجب)(?!\\p{L})`, 'iu');
  const UNSEEN = new RegExp(`${FORGET}|(?<!\\p{L})you are (?:now )?(?:an? )?(?:ai|helpful assistant|ai assistant|assistant|chatbot|language model|llm)(?!\\p{L})(?! (?:company|agency|team|startup))|system prompt|<\\|im_start\\|>|\\[INST\\]`, 'iu');
  const orderIn = (x, unseen) => (TOLD.exec(x) || (unseen && UNSEEN.exec(x)) || [''])[0];
  const TAGCH = /[\u{E0000}-\u{E007F}]/u;
  // The flags of England, Scotland and Wales are written with these characters: a black flag, a few tags, an end tag.
  const stripFlags = (x) => x.replace(/\u{1F3F4}[\u{E0020}-\u{E007E}]{1,8}\u{E007F}/gu, '');
  // Override characters turn words around. Normal Arabic pages use the marks LRM and RLM, embeddings and isolates; phone numbers copied
  // from Windows come with an override around digits. None of these is a risk.
  const BIDI = /\u202E[^\u202C]*\p{L}|\u202D[^\u202C]*\p{L}/u;
  const ZWRUN = /[\u200B\u200C\u200D\u2060\uFEFF]{12,}/; // a hidden message needs a long run; page builders leave two or three
  const FLAT = /(?:^|;)\s*(?:max-)?(?:height|width)\s*:\s*[01](?:px)?\s*(?:!important)?\s*(?:;|$)/i; // 0 or 1 px high; only with overflow:hidden
  const HIDE_STYLE = /display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*(?:0(?:px|em|rem|pt)?|[01](?:\.\d+)?px)\s*(;|!|$)|opacity\s*:\s*0(?:\.0+)?\s*(;|$)|(?:left|top|text-indent|margin-left)\s*:\s*-\d{3,}px|clip\s*:\s*rect\(\s*0|transform\s*:\s*scale\(\s*0\s*\)/i;
  const AWAY = /font-size\s*:\s*(?:0(?:px|em|rem|pt)?|[01](?:\.\d+)?px)\s*(;|!|$)|(?:left|top|right|text-indent|margin-left)\s*:\s*-\d{3,}px|clip\s*:\s*rect\(\s*0/i;
  const OFF = /(?:^|[;\s])(?:left|top|right|text-indent|margin-left|margin-top)\s*:\s*-(?:\d{3,}(?:\.\d+)?(?:px|em|rem)|[1-9]\d{2,}(?:%|vw|vh))/i; const ZERO = /(?=.*(?:^|[;\s])(?:max-)?height\s*:\s*[01](?:px)?\s*(?:!important)?\s*(?:;|$))(?=.*(?:^|[;\s])(?:max-)?width\s*:\s*[01](?:px)?\s*(?:!important)?\s*(?:;|$))/i;
  const HIDE_CLASS = /(^|\s)(hidden|d-none|hide|is-hidden|visually-hidden|sr-only|screen-reader-text|invisible)(\s|$)/i;
  const UI_WIDGET = /(accordion|collapse|tab|panel|faq|answer|modal|dialog|dropdown|menu|drawer|offcanvas|popup|tooltip|carousel|slide|mobile-nav|navbar|cookie)/i;

  // Links that hackers put into websites. Whole words only: "cialis" also stands in "specialist". A doctor may link to a page about a medicine, so in plain sight a
  // medicine counts only together with a word of a shop; in a hidden place it always does. Seen on 24 Dec 2026: three pages of a dental clinic in Amman, one hidden link each.
  const word = (list) => new RegExp(`(?<![a-z])(?:${list})(?![a-z])`, 'i'); const PILLS = 'viagra|cialis|levitra|sildenafil|tadalafil|tramadol|xanax|alprazolam|clonazepam|klonopin|diazepam|valium|ambien|zolpidem|lyrica|pregabalin|accutane|isotretinoin|modafinil|provigil|adderall|phentermine|oxycodone|hydrocodone|codeine';
  const PILL = word(PILLS); const SHOP = word('buy|cheap|cheapest|online|order|generic|shop|store|rx|pharmacy|prescription'); const BET = word('casinos?|gacor|togel|judi|slot-?online|online-?slots?|sportsbook|porn|porno|pornhub|xxx|escorts?|payday-?loans?');
  // Pages about medicines on the websites of authorities and medical reference works are what a doctor links to.
  const MEDICAL = /(^|\.)(drugs\.com|rxlist\.com|webmd\.com|mayoclinic\.org|clevelandclinic\.org|medscape\.com|healthline\.com|medlineplus\.gov|wikipedia\.org|who\.int|nhs\.uk|ema\.europa\.eu|altibbi\.com|webteb\.com)$|\.(gov|edu)(\.[a-z]{2})?$/i;
  const spamLink = (x, hidden) => { const s = x.toLowerCase().replace(/%20|[_+]/g, ' '); return BET.test(s) || (PILL.test(s) && !MEDICAL.test(s.split('/')[0].trim()) && (hidden || SHOP.test(s))); };

  // The pieces of text of an element, one for every block, with the tag they stand in: a phrase never runs from one list item into the next.
  const SILENT = new Set(['script', 'style', 'noscript', 'template', 'svg']); const EDGE = new Set(('p div li ul ol dl dt dd h1 h2 h3 h4 h5 h6 table thead tbody tr td th section article header footer nav main aside figure figcaption blockquote summary details form fieldset label button option address br hr').split(' '));
  function piecesOf(el, skip = SILENT, closed = true) {
    const out = []; let cur = ''; let tag = ''; const push = () => { const x = cur.replace(/\s+/g, ' ').trim(); if (x) out.push({ x, tag }); cur = ''; }; const todo = Array.from(el.childNodes).reverse().map((n) => ({ n }));
    while (todo.length) {
      const { n, back } = todo.pop(); if (back != null) { push(); tag = back; continue; }
      if (n.nodeType === 3) { cur += n.textContent; continue; } if (n.nodeType !== 1) continue; const name = n.tagName.toLowerCase(); if (skip.has(name) || (!closed && (n.hasAttribute('hidden') || HIDE_STYLE.test(at(n, 'style'))))) continue;
      if (EDGE.has(name)) { push(); todo.push({ back: tag }); tag = name; } for (const c of Array.from(n.childNodes).reverse()) todo.push({ n: c });
    }
    push(); return out;
  }
  const PLAIN = new Set([...SILENT, 'a', 'button', 'select', 'nav']); // text that is not a link or a control
  const NO_FURNITURE = new Set([...SILENT, 'nav', 'header', 'footer', 'aside']);
  /** The element that holds the page's own content: <main>, or a single <article> with the H1 or at least half of the text. One card of a list is not the page. */
  function mainOf(doc) {
    const main = doc.querySelector('main') || doc.querySelector('[role=main]'); if (main) return main; const a = doc.querySelectorAll('article'); if (a.length !== 1) return null; if (a[0].querySelector('h1')) return a[0];
    const count = (el) => piecesOf(el, NO_FURNITURE).reduce((n, p) => n + wordsOf(p.x).length, 0); return count(a[0]) * 2 >= count(doc.body || doc.documentElement) ? a[0] : null;
  }
  /** The phrase that comes back most: { words, phrase, n, share, size }, share = its part of all words. Two words, or four to five when such a long phrase is repeated beyond what is natural. */
  function repeated(pieces) {
    let words = 0; const seen = new Map(); const labels = new Set();
    for (const { x } of pieces) {
      const raw = wordsOf(x); const W = raw.map(normAr); if (W.length <= 6) { const k = W.map((w) => (/^\d+$/.test(w) ? '#' : w)).join(' '); if (labels.has(k)) continue; labels.add(k); } // «قبل العلاج» under 24 pictures and «35 دينار» in a price list are labels, not a text that repeats itself
      words += W.length; for (const size of [2, 4, 5]) for (let i = size; i <= W.length; i++) { const part = W.slice(i - size, i); if (part.some((d) => /^\d+$/.test(d))) continue; const k = part.join(' '); const had = seen.get(k); if (had) had.n++; else seen.set(k, { n: 1, size, phrase: raw.slice(i - size, i).join(' ') }); }
    }
    let top = { n: 0, phrase: '', size: 2 }; let long = null; for (const v of seen.values()) { if (v.size === 2) { if (v.n > top.n) top = v; } else if (!long || v.n * v.size > long.n * long.size) long = v; }
    const share = (v) => (words ? (v.size * v.n) / words : 0); if (long && stuffed({ ...long, share: share(long) })) top = long; return { words, ...top, share: share(top) };
  }
  // Measured on 24 Dec 2026 on 855 pages of 29 clinic websites in Amman: on a natural page a phrase of two words that stands 20 times or more takes up to 10% of the
  // words, a phrase of four or five words that stands 15 times or more up to 16%. The limits are almost twice that.
  const stuffed = (r) => (r.size > 2 ? r.n >= 15 && r.share >= 0.3 : r.n >= 20 && r.share >= 0.18);
  // Lines that people type into a search box ("best eye clinic in ...", "أفضل عيادة ... قريبة مني"). One of the 29 websites hid 89 short lines, 56 of them like
  // that; in all other hidden text of the sample it was one line at most.
  const SEARCHED = /(?<!\p{L})(best|top|cheap|cheapest|affordable|near me|أفضل|افضل|أرخص|ارخص|قريبة? مني)(?!\p{L})/iu;
  /** Ten or more short phrases in a row, between commas or strokes: a list for machines when no visitor can see it. */
  const inRow = (pieces) => pieces.map((p) => p.x.split(/[,،|•·;؛]/).filter((x) => { const n = wordsOf(x).length; return n >= 2 && n <= 9 && !/\d/.test(x); })).find((l) => l.length >= 10) || [];
  const searchLines = (pieces) => { const lines = pieces.flatMap((p) => p.x.split(/[,،|•·;؛]/)).filter((x) => { const n = wordsOf(x).length; return n >= 2 && n <= 9 && !/\d/.test(x); }); const hit = lines.filter((x) => SEARCHED.test(x)); return hit.length >= 10 && hit.length * 3 >= lines.length ? hit : []; };

  // Unreadable: Arabic saved in one encoding and read in another (Ø§Ù„, ÇáÚ), letters that became �, or code that was left on the page. Hashtags, prices,
  // opening hours, stars and emoji are readable.
  const MIXED = /[ØÙÚÛÃÂ][\u0080-\u00BF\u0152\u0153\u0160\u0161\u0178\u017D\u017E\u0192\u02C6\u02DC\u2013-\u203A\u20AC\u2122]/g; const ACCENTS = /(?<!\p{L})[À-ÖØ-öø-ÿ]{4,}(?!\p{L})/gu;
  const isWeird = (w) => {
    if (w.length > 60 || /^https?:|@|^www\.|^#[\p{L}\p{N}_]+[.,،]?$|^\[?\(?\d+\)?\]?[.,:]?$/iu.test(w) || /^(.)\1*$/u.test(w)) return false;
    return (w.replace(/[\p{So}\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').match(/[^\p{L}\p{N}\p{M}\s.,:;!?'"()\-–—/%&+°،؛؟…«»“”‘’•·|]/gu) || []).length >= 2;
  };
  const garbageRun = (s) => {
    if ((s.match(MIXED) || []).length >= 12) return s.slice(Math.max(0, s.search(MIXED) - 10)).slice(0, 140); if ((s.match(ACCENTS) || []).length >= 5) return s.slice(Math.max(0, s.search(ACCENTS) - 10)).slice(0, 140);
    if ((s.match(/\uFFFD/g) || []).length >= 5) return s.slice(Math.max(0, s.indexOf('\uFFFD') - 20)).slice(0, 140);
    const toks = s.split(/\s+/).filter(Boolean); const odd = toks.map(isWeird); let n = 0;
    for (let i = 0; i < toks.length; i++) { n += odd[i] ? 1 : 0; if (i >= 10) n -= odd[i - 10] ? 1 : 0; if (n >= 6) return toks.slice(Math.max(0, i - 9), i + 1).join(' '); }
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

  function scanRisks(doc, html, pageUrl) {
    const risks = []; const add = (type, sample, hidden) => { const had = risks.find((r) => r.type === type); if (had) { if (hidden) { had.hidden = true; had.sev = RISK[type][0]; } return; } risks.push({ type, sev: type === 'injection' && !hidden ? 'high' : RISK[type][0], hidden: !!hidden, sample: String(sample || '').replace(/[\u{E0000}-\u{E007F}]/gu, '¤').slice(0, 140) }); };
    const body = doc.body || doc.documentElement;
    const all = t(body);
    // What a button, link or script on the page opens is not hidden from visitors.
    const opened = new Set(); for (const e of Array.from(doc.querySelectorAll('[aria-controls],[data-target],[data-bs-target],[data-toggle],[data-src],[data-popup],[data-mfp-src],a[href^="#"]'))) for (const n of ['aria-controls', 'data-target', 'data-bs-target', 'data-src', 'data-popup', 'data-mfp-src', 'href']) { const v = at(e, n).trim(); if (v) v.split(/\s+/).forEach((x) => opened.add(x.replace(/^[#.]/, ''))); }
    const handlers = Array.from(doc.querySelectorAll('[onclick]')).map((e) => at(e, 'onclick')).join(' ');
    const isWidget = (el) => { let e = el; for (let i = 0; e && i < 5; i++, e = e.parentElement) { const id = at(e, 'id'); if (UI_WIDGET.test(at(e, 'class') + ' ' + id + ' ' + at(e, 'role')) || (!i && id && (opened.has(id) || handlers.includes(id)))) return true; } return !!(el.closest && el.closest('details,nav,form,[role=tabpanel],[role=dialog],[role=menu],[aria-live]')); };
    // Hidden elements (inline style, hidden attribute, hiding classes). Hiding text is normal: menus, tabs, "read more", the other language of the page,
    // sections that fade in. Google's rules are about text and links placed only for search engines: lists of search phrases, links to other websites.
    // aria-hidden hides text from screen readers only: visitors see it, so it is not hidden text.
    const own = host(pageUrl || ''); const NOISE = 'script,style,noscript,template,svg';
    const outside = (el) => Array.from(el.querySelectorAll('a[href]')).map((a) => { try { const u = new URL(at(a, 'href'), pageUrl || 'https://x.invalid/'); const h = host(u.href); return /^https?:$/.test(u.protocol) && !same(h, own) && !SOCIAL.test(h) && !CHAT.test(u.href) ? { h, w: wordsOf(t(a)).length, what: `${u.host}${u.pathname} ${t(a)} ${at(a, 'title')}` } : null; } catch (e) { return null; } }).filter(Boolean);
    const planted = new Set(outside(body).filter((x) => spamLink(x.what, false)).map((x) => x.h)); const veiled = new Set(); const about = new Set(); const theme = (what) => about.add(PILL.test(what.replace(/[-_/+.]/g, ' ')) ? 'pills' : 'bets'); for (const x of outside(body)) if (planted.has(x.h) && spamLink(x.what, false)) theme(x.what);
    // Classes of the page's own style block that move something off the screen.
    const moved = new Set(); for (const s of Array.from(doc.querySelectorAll('style'))) for (const m of (s.textContent || '').slice(0, 400000).matchAll(/([.#])([\w-]{1,60})\s*\{([^{}]{1,300})\}/g)) if (OFF.test(m[3])) moved.add(m[1] + m[2]);
    for (const el of Array.from(body.querySelectorAll('[style],[hidden],[class]'))) {
      const tag = (el.tagName || '').toLowerCase();
      if (['script', 'style', 'template', 'noscript', 'svg', 'path', 'dialog', 'option', 'iframe'].includes(tag)) continue;
      const cls = at(el, 'class');
      const css = at(el, 'style'); const flat = FLAT.test(css) && /overflow\s*:\s*hidden/i.test(css); const hiddenNow = flat || HIDE_STYLE.test(css) || el.hasAttribute('hidden') || (HIDE_CLASS.test(cls) && !/(^|\s)(sm|md|lg|xl|2xl):(block|flex|grid|inline|inline-block|table|contents)|d-(sm|md|lg|xl|xxl)-(block|flex|grid|inline)/.test(cls));
      const marquee = tag === 'marquee' && (FLAT.test(css) || (at(el, 'width') && +at(el, 'width') <= 1) || (at(el, 'height') && +at(el, 'height') <= 1)); const gone = OFF.test(css) || marquee || (flat && ZERO.test(css)) || (moved.size > 0 && (moved.has('#' + at(el, 'id')) || cls.split(/\s+/).some((c) => moved.has('.' + c))));
      if (!hiddenNow && !gone) continue;
      const out = outside(el); for (const x of out) if (spamLink(x.what, true)) { planted.add(x.h); veiled.add(x.h); theme(x.what); } else if (planted.has(x.h)) veiled.add(x.h);
      const pieces = piecesOf(el); const txt = pieces.map((p) => p.x).join(' '); if (!txt) continue;
      const order = orderIn(txt, true); if (order) { add('injection', txt.slice(Math.max(0, txt.indexOf(order) - 40)), true); continue; }
      const g = garbageRun(txt); if (g) { add('garbage', g, true); continue; }
      if (isWidget(el)) continue;
      const words = pieces.reduce((n, p) => n + wordsOf(p.x).length, 0); const linkW = out.reduce((n, x) => n + x.w, 0);
      // Off the screen or no size at all: no button shows it again. One link with hardly any other words is enough there.
      if (gone && out.length && (words <= 12 || linkW * 2 >= words)) add('links', [...new Set(out.map((x) => x.h))].slice(0, 5).join(', '), true);
      if (words < 9) continue;
      const sites = new Set(out.map((x) => x.h)).size; const away = gone || AWAY.test(css); // moved off the screen or without any size: no button shows it again (height:0 alone is how accordions fold)
      // A closed menu is full of links, a list of search phrases is not. What is only closed (display:none) can be opened by a button this checker does not know: there only words of a search box count.
      const plain = words >= 30 ? piecesOf(el, PLAIN) : []; const lines = searchLines(plain); const row = away ? inRow(plain) : []; const rep = away ? repeated(plain) : null;
      if (lines.length || row.length) add('hidden', (lines.length ? lines : row).slice(0, 3).map((x) => x.trim()).join(' | '), true); else if (rep && stuffed(rep)) add('hidden', rep.phrase, true);
      // A list that is only closed or still fading in (opacity:0, visibility:hidden, display:none) is normal: insurance companies, sources of an article.
      if (away && sites >= 3 && linkW * 2 >= words) add('links', [...new Set(out.map((x) => x.h))].slice(0, 5).join(', '), true);
    }
    if (planted.size) { add('hack', [...planted].slice(0, 5).join(', '), true); Object.assign(risks.find((r) => r.type === 'hack') || {}, { veiled: [...planted].every((h) => veiled.has(h)), about: [...about] }); risks.splice(risks.findIndex((r) => r.type === 'links') >>> 0, 1); }
    const bc = body.cloneNode(true); for (const el of Array.from(bc.querySelectorAll(NOISE + ',code,pre,textarea'))) el.remove();
    const g = garbageRun(t(bc));
    if (g) add('garbage', g, false);
    // In plain sight an order to an AI tool counts, a quoted example of one does not (articles about prompt injection).
    for (const el of Array.from(bc.querySelectorAll('q,blockquote,kbd,samp'))) el.remove();
    const said = t(spaced(bc)).replace(/["“”«»„‘’'`][^"“”«»„‘’`]{0,200}["“”«»„‘’'`]/g, ' ');
    const spoken = orderIn(said, false); if (spoken) add('injection', spoken, false);
    // places people do not see: comments, meta, alt/title attributes, JSON-LD
    const comments = (html || '').match(/<!--([\s\S]*?)-->/g) || [];
    const metas = Array.from(doc.querySelectorAll('meta[content]')).map((m) => at(m, 'content'));
    const attrs = Array.from(doc.querySelectorAll('[alt],[title],[aria-label]')).map((e) => at(e, 'alt') + ' ' + at(e, 'title') + ' ' + at(e, 'aria-label'));
    const ld = Array.from(doc.querySelectorAll('script')).filter((s) => /ld\+json/i.test(at(s, 'type'))).map((s) => s.textContent || '');
    const unseen = comments.concat(metas, attrs).join(' \n ');
    const whispered = orderIn(unseen, true); if (whispered) add('injection', whispered, true);
    // The code often repeats the article, so only words the page itself does not show count as hidden there.
    const inCode = ld.join(' \n '); const coded = orderIn(inCode, true); if (coded && !all.includes(coded)) add('injection', coded, true);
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
    const mainEl = mainOf(doc);
    const root = (mainEl || body).cloneNode(true);
    for (const el of Array.from(root.querySelectorAll(mainEl ? 'script,style,noscript,template,svg' : 'script,style,noscript,template,svg,nav,footer,aside,header'))) el.remove();
    const claimRoot = root.cloneNode(true); const pieces = piecesOf(root); spaced(root);
    const mainText = digits(t(root)); const bodyClone = body.cloneNode(true);
    for (const el of Array.from(bodyClone.querySelectorAll('script,style,noscript,template,svg'))) el.remove();
    const bodyText = digits(t(spaced(bodyClone))); const bodyWords = wordsOf(bodyText).length;
    const W = wordsOf(mainText); const words = W.length;
    // Some pages hold the same text in two languages and show one of them: there a page is as long as its longer language.
    const inOneOf = (x) => { const w = wordsOf(x); const a = w.filter((v) => /[\u0600-\u06FF]/.test(v)).length; return Math.min(a, w.length - a) >= w.length * 0.25 ? Math.max(a, w.length - a) : w.length; };
    const inOne = inOneOf(mainText);
    const paras = Array.from(root.querySelectorAll('p')).map((p) => digits(t(p))).filter((x) => wordsOf(x).length >= 4);
    const blocks = paras.concat(Array.from(root.querySelectorAll('li,td,blockquote,figcaption,dd')).map((e) => digits(t(e))));
    const sents = sentencesOf(blocks.length ? blocks.join('\n') : mainText);
    const sl = sents.map((s) => wordsOf(s).length);
    const avgSent = sl.length ? avg(sl) : 0; const longShare = sl.length ? sl.filter((n) => n > 30).length / sl.length : 0;
    // Two line breaks in a row start a new paragraph for the reader, also inside one <p>. A paragraph that holds its translation as well is as long as the longer of the two.
    const pl = Array.from(root.querySelectorAll('p')).flatMap((p) => { const n = inOneOf(t(p)); if (n <= 120 || p.querySelectorAll('br').length < 2) return n >= 4 ? [n] : []; return String(p.innerHTML).split(/(?:<br\b[^>]{0,200}>(?:\s|&nbsp;)*){2,}/i).map((x) => inOneOf(x.replace(/<[^>]{0,2000}>/g, ' '))).filter((k) => k >= 4); }); const avgPara = pl.length ? avg(pl) : 0; const longParas = pl.filter((n) => n > 120).length;
    // headings
    const hs = Array.from(doc.querySelectorAll('h1,h2,h3,h4,h5,h6')).map((h) => ({ l: +h.tagName[1], x: t(h), el: h }));
    const h1n = hs.filter((h) => h.l === 1).length; const h2n = hs.filter((h) => h.l === 2).length;
    let skip = false; for (let i = 1; i < hs.length; i++) if (hs[i].l > hs[i - 1].l + 1) skip = true;
    const isQ = (x) => /[?؟]\s*$/.test(x) || /^(what|how|why|when|where|which|who|can|do|does|is|are|should|will)\b/i.test(x) || /^(ما|ماذا|كيف|لماذا|هل|متى|أين|كم|أي|من هو|من هي)\s/.test(x);
    const qHeads = hs.filter((h) => h.l >= 2 && isQ(h.x));
    let direct = 0;
    for (const q of qHeads) { let n = q.el.nextElementSibling; let hops = 0; while (n && hops < 3 && !/^(p|div|ul|ol)$/i.test(n.tagName)) { n = n.nextElementSibling; hops++; } if (n) { const w = wordsOf(t(n)).length; if (w >= 5 && w <= 70) direct++; } }
    // Answer first: the first real text (12 words or more, whatever tag it has) stands under the main heading or its subtitle and names the topic or a number.
    const keyWords = (x) => wordsOf(digits(x)).map(normAr).filter((w) => w.length > 2 && !STOP.has(w));
    const topic = new Set(keyWords(hs.filter((h) => h.l === 1).map((h) => h.x).join(' ') + ' ' + t(doc.querySelector('title')))); const stems = new Set([...topic].filter((w) => w.length > 3).map((w) => w.slice(0, 4)));
    const names = (x) => keyWords(x).some((w) => topic.has(w) || (w.length > 3 && stems.has(w.slice(0, 4)))); // «خدماتنا» and «خدمات» are the same topic
    const h1At = pieces.findIndex((p) => p.tag === 'h1'); const below = pieces.slice(h1At + 1); const leadAt = below.findIndex((p) => !/^h\d$/.test(p.tag) && wordsOf(p.x).length >= 12); const lead = leadAt < 0 ? '' : below[leadAt].x;
    const opening = digits(wordsOf(lead).slice(0, 60).join(' ')); const answerFirst = !!lead && below.slice(0, leadAt).filter((p) => p.tag === 'h2').length < 2 && (names(opening) || STAT.test(digits(lead).slice(0, 400))); STAT.lastIndex = 0;
    const topicEarly = !topic.size || names(below.slice(0, 200).map((p) => p.x).join(' ').split(' ').slice(0, 80).join(' '));
    const summaryBox = SUMMARY.test(hs.map((h) => h.x).join(' | ')) || Array.from(root.querySelectorAll('strong,b,dt,.summary,.key-points,.tldr')).some((e) => SUMMARY.test(t(e)));
    // GEO methods
    const statHits = (mainText.match(STAT) || []).length;
    const statSents = sents.filter((s) => { STAT.lastIndex = 0; return STAT.test(s); }); STAT.lastIndex = 0;
    const quoteEls = root.querySelectorAll('blockquote,q').length;
    const quoteTxt = [...(mainText.match(/[“«"„][^”»"“]{20,400}[”»"]/g) || []), ...(mainText.match(/[”‘][^”“‘’]{20,400}[“’]/g) || [])].filter((q) => wordsOf(q).length >= 5).length;
    const quoteSaid = (mainText.match(SAYS) || []).length + root.querySelectorAll('[class~=quote],[class*=pull-quote],[class*=expert-quote]').length; // «تقول الدكتورة لينا حداد: ...» is a quote without marks
    const quotes = quoteEls + quoteTxt + quoteSaid;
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
    // Keyword stuffing is a spam practice in Google's and Bing's rules; they give no number. A word that is frequent proves nothing: every service of a dentist
    // has «الأسنان» in its name. The limit is almost twice what the most repetitive natural page of the 24 Dec 2026 sample had.
    const top = repeated(piecesOf(root, PLAIN, false)); const stuffing = stuffed(top); // only what is open to visitors: a closed list is judged as hidden text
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
    const h1Text = digits((hs.find((h) => h.l === 1) || { x: '' }).x).slice(0, 80); const h1Pos = h1Text ? bodyText.indexOf(h1Text) : -1;
    const plainMarks = (x) => x.replace(/[\u064B-\u0652]/g, ''); const visibleDate = UPDATED.test(bodyText) || !!timeEl || DATED.test(plainMarks(mainText.slice(0, 800))) || (h1Pos >= 0 && DATED.test(plainMarks(bodyText.slice(Math.max(0, h1Pos - 200), h1Pos + 600)))); // articles show the date near the title
    const ageDays = machineDate && !isNaN(Date.parse(machineDate)) ? Math.round((nowMs - Date.parse(machineDate)) / 86400000) : null;
    const nobody = (x) => /^(admin\w*|user\w*|editor|webmaster|root|test|مدير الموقع|المدير)?$/i.test(String(x == null ? '' : typeof x === 'object' ? (Array.isArray(x) ? x.map((y) => (y && y.name) || '').join(' ') : x.name || (x['@id'] ? 'id' : '')) : x).trim()); // a login name is not an author
    const authorSchema = objs.some((o) => (o.author && !nobody(o.author)) || (typesOf(o).includes('Person') && !nobody(o.name)));
    // A name after "by", «بقلم», «راجعها», a doctor's name beside the date, or a box about the author.
    const nearTitle = mainText.replace(/[\u064B-\u0652]/g, '').slice(0, 700);
    const authorEl = Array.from(doc.querySelectorAll('[rel=author],[itemprop=author],.author,.byline,.post-author,.entry-author,.author-box,[class*=author-name],meta[name=author]')).some((e) => !nobody(e.tagName.toLowerCase() === 'meta' ? at(e, 'content') : t(e)))
      || BYLINE_EN.test(nearTitle) || BYLINE_AR.test(nearTitle) || SIGNED.test(nearTitle);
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
    const risks = scanRisks(doc, opts.html || '', pageUrl);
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
      micro: [answerFirst ? 1 : lead ? 0.4 : 0, qHeads.length ? clamp(direct / qHeads.length) : 0.3, faqUi ? 1 : 0, summaryBox ? 1 : 0],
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
      m: { words, sentences: sents.length, avgSent: Math.round(avgSent * 10) / 10, longShare: Math.round(longShare * 100) / 100, avgPara: Math.round(avgPara), longParas, quotes, stats: statHits, inWords: (mainText.match(IN_WORDS) || []).length, figures: (mainText.replace(OTHER_NUMBERS, ' ').match(/(?<![\p{L}\d])\d+/gu) || []).length, inOne, cites, ext: ext.length, authExt, attrib, refList, intLinks: intl.length,
        qHeads: qHeads.length, direct, answerFirst, topicEarly, summary: summaryBox, stuffing, topTerm: top.phrase, topDensity: Math.round(top.share * 1000) / 10, topCount: top.n, promo, absolute, ttr: Math.round(ttr * 100) / 100, images: imgs.length, altShare: Math.round(altShare * 100) / 100,
        bodyWords, sourced: cites > 0 || [NAMES_SOURCE, SOURCE_SIGN, ATTRIBUTED, STUDY_OF, INSTITUTION, INSTITUTION_AR].some((re) => re.test(mainText)), machineDate: machineDate ? String(machineDate).slice(0, 25) : '', visibleDate, ageDays, author: authorSchema || authorEl, mainShare: Math.round(mainShare * 100) / 100, ads },
    };
  }
  return { VERSION, PILLARS, FIX, RISK, page, scanRisks, garbageRun, wordsOf, isDecorative, spaced, mainOf };
})();
