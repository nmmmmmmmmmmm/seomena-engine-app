// SEO MENA Engine — text layer for Arabic and English: normalisation, tokens, light stems, n-grams, sentences, readability.
// Used by the content model (terms.js), the content score (score.js), query fan-out (fanout.js) and the GEO Lab (geolab.js).
// Display text is never changed; only matching keys are normalised. Pure functions, no DOM, no network.
//
// Arabic stemming follows the "light" approach (Larkey, Ballesteros & Connell 2007, Light10): strip a few prefixes
// (و، ال، وال، بال، كال، فال، لل) and suffixes (ها، ان، ات، ون، ين، يه، ية، ه، ة، ي) only while a 3-letter stem remains.
// Light stemming is the standard baseline for Arabic retrieval (e.g. MIRACL BM25 baselines), and it is conservative:
// it merges «المكيفات / مكيفات / مكيف» style variants without merging different roots.

export const TEXT_VERSION = '1.0';

const DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g; // harakat, dagger alef, tatweel
const BIDI = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
const AR_RANGE = /[\u0600-\u06FF]/;

/** Normalise for matching: NFKC, lower case, no diacritics or bidi marks, Western digits, unified alef/yaa/taa marbuta. */
export function norm(s) {
  return String(s ?? '')
    .normalize('NFKC').toLowerCase()
    .replace(BIDI, '').replace(/\u064B\u0627|\u0627\u064B/g, '').replace(DIACRITICS, '') // accusative tanween alef: سعرًا -> سعر
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
export const isArabic = (s) => AR_RANGE.test(String(s || ''));
/** Main language of a text: 'ar' when Arabic letters outnumber Latin ones. */
export function langOf(s) {
  const t = String(s || '');
  const ar = (t.match(/[\u0621-\u064A]/g) || []).length; const en = (t.match(/[a-z]/gi) || []).length;
  return ar >= en && ar > 0 ? 'ar' : 'en';
}

// Function words. Arabic covers Modern Standard Arabic plus common Jordanian forms people type into search.
const STOP_AR = ('في من الى إلى على عن مع او أو و ثم كما لكن بل قد لقد سوف لن لم ما ماذا متى اين أين كيف لماذا هل كم كل بعض اي أي هذا هذه ذلك تلك هؤلاء اولئك ' +
  'الذي التي الذين اللذان اللتان اللواتي هو هي هم هن هما نحن انا أنا انت أنت انتم أنتم انتن كان كانت يكون تكون كانوا كن ليس ليست عند عندما حيث اذا إذا ان إن أن انه إنه أنه ' +
  'لان لأن خلال حول بين تحت فوق قبل بعد منذ حتى غير سوى فقط ايضا أيضا جدا جداً كثير قليل اكثر أكثر اقل أقل جميع كلا يمكن يجب لا نعم يا ب ل ك ف لل بال وال فال كال ' +
  'هناك هنا الان الآن اليوم امس أمس غدا مثل لدى لدي لديك لديه لدينا ضمن دون عبر نحو لكي كي لما مما عما فيما بينما وهو وهي وهم وفي ومن وعلى وإلى والى وعن ومع ' +
  'التى الى ذا ذو ذات اذ إذ اما أما إما الا إلا الي عليه عليها عليهم فيه فيها فيهم منه منها منهم له لها لهم به بها بهم انها إنها أنها اننا إننا أننا ' +
  'شو وين ليش هاد هاي هيك كتير بدي بدك بده مش عشان لانه لأنه منيح هلا هلأ اشي إشي زي متل مين ايش إيش').split(/\s+/);
const STOP_EN = ('a an the of in on at for to and or but nor so yet with without by from into onto about above below over under between through during before after ' +
  'is are was were be been being am do does did doing have has had having can could will would shall should may might must not no yes ' +
  'it its it\'s this that these those there here what which who whom whose when where why how all any both each few more most other some such ' +
  'only own same than too very just also as if then else because while until again further once i me my we our ours you your yours he him his she her ' +
  'they them their theirs us vs via per etc get got make made one two s t don\'t can\'t won\'t isn\'t aren\'t').split(/\s+/);
export const STOPWORDS = new Set([...STOP_AR, ...STOP_EN].map(norm).filter(Boolean));
export const isStop = (t) => STOPWORDS.has(t);

const AR_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال', 'و'].map(norm);
const AR_SUFFIXES = ['هما', 'كما', 'ها', 'ان', 'ات', 'ون', 'ين', 'يه', 'هم', 'ه', 'ي'].map(norm); // ة is already ه after norm
/** Light stem of one normalised token (Arabic Light10-style; English plural/-ing/-ed). */
export function stem(tok) {
  let t = norm(tok);
  if (!t) return t;
  if (isArabic(t)) {
    for (const p of AR_PREFIXES) if (t.startsWith(p) && t.length - p.length >= 3) { t = t.slice(p.length); break; }
    for (const s of AR_SUFFIXES) if (t.endsWith(s) && t.length - s.length >= 3) { t = t.slice(0, -s.length); break; }
    return t;
  }
  if (/^\d/.test(t) || t.length <= 3) return t;
  if (t.endsWith('ies') && t.length > 4) return t.slice(0, -3) + 'y';
  if (/(ches|shes|sses|xes|zes)$/.test(t)) return t.slice(0, -2);
  if (t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us') && !t.endsWith('is')) t = t.slice(0, -1);
  if (t.length > 6 && t.endsWith('ing')) t = t.slice(0, -3);
  else if (t.length > 5 && t.endsWith('ed') && !t.endsWith('eed')) t = t.slice(0, -2);
  return t;
}

// A token is a run of letters/digits (Arabic or Latin) with any combining marks (Arabic harakat) inside it,
// allowing inner apostrophes and dots/commas between digits (3.5, 2,010).
const TOKEN = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}]+)*(?:[.,]\d+)*/gu;
const clean = (s) => String(s ?? '').normalize('NFKC').replace(BIDI, '');
/** Raw tokens as written (for display), each with its normalised form. */
export function tokenizeRaw(s) { return (clean(s).match(TOKEN) || []).map((raw) => ({ raw: raw.replace(/\u0640/g, ''), n: norm(raw).replace(/[’]/g, "'") })); }
/** Normalised tokens of a text. */
export function tokenize(s) { return tokenizeRaw(s).map((t) => t.n).filter(Boolean); }
/** Content tokens (no stop words, no single letters) as stems. */
export function stems(s) { return tokenize(s).filter((t) => !isStop(t) && t.length > 1).map(stem); }
export const wordCount = (s) => (clean(s).match(TOKEN) || []).length;

/** Sentences: split after . ! ? ؟ ؛ ۔ followed by a space, and on line breaks. Decimals (3.5) never split. */
export function sentences(s) {
  const out = [];
  for (const line of String(s || '').replace(/\r/g, '').split(/\n+/)) {
    for (const p of line.split(/(?<=[.!?؟؛۔])\s+/u)) { const x = p.trim(); if (x && /[\p{L}\p{N}]/u.test(x)) out.push(x); }
  }
  return out;
}

/** Clauses: a sentence cut at commas, colons, brackets and dashes, so phrases never jump over punctuation. */
export function clauses(s) { return String(s || '').split(/[،,:;()\[\]{}«»"“”–—]|\s-\s/u).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x)); }

/** Matching key of one normalised token: its stem, or the token itself for stop words and single letters. */
export const keyOf = (t) => (isStop(t) || t.length < 2 ? t : stem(t));
/** n-grams (1..maxN) of a token list as keys; grams may not start or end with a stop word or be digits only. */
export function ngrams(tokens, maxN = 3, raw = null) {
  const keys = tokens.map(keyOf); const edge = tokens.map((t) => !isStop(t) && t.length >= 2);
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    if (!edge[i]) continue;
    for (let n = 1; n <= maxN && i + n <= tokens.length; n++) {
      if (!edge[i + n - 1]) continue;
      if (n === 1 && /^\d+([.,]\d+)*$/.test(tokens[i])) continue;
      out.push({ key: keys.slice(i, i + n).join(' '), n, at: i, surface: (raw || tokens).slice(i, i + n).join(' ') });
    }
  }
  return out;
}

/** Does a text contain every content stem of a phrase (order free)? */
export function containsStems(textStems, phrase) {
  const need = stems(phrase); if (!need.length) return false;
  const have = textStems instanceof Set ? textStems : new Set(textStems);
  return need.every((x) => have.has(x));
}
/** Count non-overlapping occurrences of a stem phrase (exact order) in a stem sequence. */
export function countPhrase(seq, phraseKey) {
  const p = String(phraseKey).split(' ').filter(Boolean); if (!p.length) return 0;
  let c = 0;
  for (let i = 0; i + p.length <= seq.length; i++) {
    let m = true; for (let k = 0; k < p.length; k++) if (seq[i + k] !== p[k]) { m = false; break; }
    if (m) { c++; i += p.length - 1; }
  }
  return c;
}
/** Key sequence of a text (stems, stop words kept as they are) for exact phrase counting. */
export function stemSeq(s) { return tokenize(s).map(keyOf); }

// Readability. English: Flesch Reading Ease with a vowel-group syllable count. Arabic has no agreed formula that needs no
// syllable tagger (OSMAN needs one), so we report sentence and word length, which drive every readability formula.
function syllablesEn(w) {
  const x = w.toLowerCase().replace(/[^a-z]/g, ''); if (!x) return 0; if (x.length <= 3) return 1;
  const v = x.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g);
  return Math.max(1, v ? v.length : 1);
}
export function readability(s) {
  const sents = sentences(s); const words = clean(s).match(TOKEN) || [];
  const n = words.length; const ns = Math.max(1, sents.length);
  const avgSentence = n / ns;
  const longPct = sents.length ? sents.filter((x) => wordCount(x) > 25).length / sents.length : 0;
  const lang = langOf(s);
  let flesch = null;
  if (lang === 'en' && n >= 30) { const syl = words.reduce((a, w) => a + syllablesEn(w), 0); flesch = Math.round(206.835 - 1.015 * avgSentence - 84.6 * (syl / n)); }
  const avgWordChars = n ? words.reduce((a, w) => a + w.length, 0) / n : 0;
  return { lang, words: n, sentences: sents.length, avgSentence: Math.round(avgSentence * 10) / 10, longSentencePct: Math.round(longPct * 100), avgWordChars: Math.round(avgWordChars * 10) / 10, flesch };
}

/** Percentile (linear) of a numeric array. */
export function pct(arr, p) {
  const a = arr.filter((x) => Number.isFinite(x)).slice().sort((x, y) => x - y); if (!a.length) return 0;
  const i = (a.length - 1) * p; const lo = Math.floor(i); const hi = Math.ceil(i);
  return a[lo] + (a[hi] - a[lo]) * (i - lo);
}
export const median = (arr) => pct(arr, 0.5);
