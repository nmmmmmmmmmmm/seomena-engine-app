// One phone number, however it is written: +962 6 551 0555, 00962 6 551 0555, (06) 551 0555, 06/5510555 and ٠٦٥٥١٠٥٥٥ are the same line.
const AREA_CODES = ['962', '966', '971', '965', '973', '974', '968', '970', '972', '961', '963', '964', '967', '20', '218', '216', '213', '212', '249']; // Arab countries, and 972 for numbers in Palestine
export const westernDigits = (x) => String(x == null ? '' : x).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
/** The number without the country code and the first zero, so all ways to write it are equal. '' when it is no phone number. */
export function phoneOf(s) {
  let t = String(s == null ? '' : s); if (/%[0-9a-f]{2}/i.test(t)) try { t = decodeURIComponent(t); } catch { /* not encoded */ } // href="tel:06%20551%200555"
  t = westernDigits(t).trim().replace(/(?<=\d{4}\D{0,3})(?:[,;xX/]|ext).*$/, ''); // an extension, or a second number in the same link
  let d = t.replace(/\D/g, ''); const abroad = /^\(?(\+|00)/.test(t) || d.length >= 11; d = d.replace(/^00/, '');
  if (abroad) { const c = AREA_CODES.find((x) => d.startsWith(x) && d.length - x.length >= 7); if (c) d = d.slice(c.length); }
  d = d.replace(/^0+/, ''); return d.length >= 7 && d.length <= 13 ? d : '';
}
// Jordanian mobiles and lines of the four regions in a text, and numbers of other Arab countries with their code. A date is not a number.
const IN_TEXT = /(?<![\d+])(?:(?:\+|00)?962[\s\-‐-―./()]{0,3}(?:0[\s\-‐-―./()]{0,3})?|\(?0)(?:7[789]|[2356])(?:[\s\-‐-―./()]{0,3}\d){7}(?!\d)|(?<![\d+])(?:\+|00)(?:966|971|965|973|974|968|970|972|961|963|964|967|20)(?:[\s\-‐-―./()]{0,3}\d){7,10}(?!\d)/g;
const IS_DATE = /\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2}/;
// A line in Amman is also written without its 06, right after the word for telephone: «هاتف: 5510555».
const SHORT = /(?:هاتف|تلفون|tel|phone)\s*[:.]?\s*([45]\d{2}[\s-]?\d{4})(?!\d)/gi;
// Nobody can call the visible part of a number that is hidden behind stars (+963 933 12 34**). 26 Dec 2026: four of the eight "different numbers" of one website were such.
const starred = (t, m) => /\*\s?$/.test(t.slice(Math.max(0, m.index - 2), m.index)) || /^\s?\*/.test(t.slice(m.index + m[0].length, m.index + m[0].length + 2));
export const phonesInText = (text) => { const t = westernDigits(text); return [...new Set([...[...t.matchAll(IN_TEXT)].filter((m) => !IS_DATE.test(m[0]) && !starred(t, m)).map((m) => phoneOf(m[0])), ...[...t.matchAll(SHORT)].map((m) => phoneOf('06' + m[1]))].filter(Boolean))]; };
