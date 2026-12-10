// Text normalisation for Arabic and English keywords: one key per keyword, tokens and light stems for matching.
// Display text is never changed; only keys and tokens are normalised.

const DIACRITICS = /[ً-ْٰـ]/g; // harakat, dagger alef, tatweel
const AR_DIGITS = /[٠-٩]/g;
const PUNCT = /[!-/:-@[-`{-~،؛؟٪-٭۔«»–—‘’“”…]/g;
const BIDI = /[​-‏‪-‮⁦-⁩﻿]/g;

export function normKey(s) {
  return String(s ?? '')
    .normalize('NFKC').toLowerCase()
    .replace(BIDI, '').replace(DIACRITICS, '')
    .replace(AR_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[أإآٱ]/g, 'ا') // أ إ آ ٱ -> ا
    .replace(/ى/g, 'ي') // ى -> ي
    .replace(/ة/g, 'ه') // ة -> ه
    .replace(/ؤ/g, 'و') // ؤ -> و
    .replace(/ئ/g, 'ي') // ئ -> ي
    .replace(PUNCT, ' ')
    .replace(/\s+/g, ' ').trim();
}

export const isArabic = (s) => /[؀-ۿ]/.test(String(s || ''));

const STOP_AR = 'في من على عن الى ان مع او و ما هو هي هل كم شو وين ليش متى مين اي ل لل ب ذلك هذا هذه التي الذي اللي عند بعد قبل كل بين حتى لا يا انا انت نحن هم كيف ماذا لماذا اين افضل احسن'.split(' ');
const STOP_EN = 'a an the of in on at for to and or with by from is are be can do does how what why when where which who best top near me my your our vs'.split(' ');
export const STOPWORDS = new Set([...STOP_AR, ...STOP_EN].map(normKey));

// Light Arabic stem: strips common prefixes (وال، بال، كال، فال، لل، ال) and suffixes (plural, feminine, pronoun) when a stem of 3+ letters remains.
const AR_PREFIXES = ['وال', 'بال', 'كال', 'فال', 'لل', 'ال'].map(normKey);
const AR_SUFFIXES = ['هما', 'كما', 'ات', 'ان', 'ون', 'ين', 'يه', 'ها', 'هم', 'ه', 'ي'].map(normKey);
export function stem(token) {
  let t = normKey(token);
  if (!isArabic(t)) {
    if (t.length > 4 && t.endsWith('ies')) return t.slice(0, -3) + 'y'; // agencies -> agency
    return t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t;
  }
  for (const p of AR_PREFIXES) if (t.startsWith(p) && t.length - p.length >= 3) { t = t.slice(p.length); break; }
  for (const s of AR_SUFFIXES) if (t.endsWith(s) && t.length - s.length >= 3) { t = t.slice(0, -s.length); break; }
  return t;
}

export function tokens(s, { keepStop = false } = {}) {
  return normKey(s).split(' ').filter((t) => t && (keepStop || !STOPWORDS.has(t)));
}
export const stems = (s, extraStop = null) => [...new Set(tokens(s).map(stem).filter((t) => t.length > 1 && !(extraStop && extraStop.has(t))))];

// Words in a keyword (for long-tail checks), counted on the normalised text.
export const wordCount = (s) => normKey(s).split(' ').filter(Boolean).length;
