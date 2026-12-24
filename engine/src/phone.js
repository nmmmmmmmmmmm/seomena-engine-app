// One phone number, however it is written: +962 6 551 0555, 00962 6 551 0555, (06) 551 0555, 06/5510555 and ٠٦٥٥١٠٥٥٥ are the same line.
const AREA_CODES = ['962', '966', '971', '965', '973', '974', '968', '970', '972', '961', '963', '964', '967', '20', '218', '216', '213', '212', '249']; // Arab countries, and 972 for numbers in Palestine
export const westernDigits = (x) => String(x == null ? '' : x).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776));
/** The number without the country code and the first zero, so all ways to write it are equal. '' when it is no phone number. */
export function phoneOf(s) {
  const t = westernDigits(s).trim(); let d = t.replace(/\D/g, ''); const abroad = /^\(?(\+|00)/.test(t) || d.length >= 11; d = d.replace(/^00/, '');
  if (abroad) { const c = AREA_CODES.find((x) => d.startsWith(x) && d.length - x.length >= 7); if (c) d = d.slice(c.length); }
  d = d.replace(/^0+/, ''); return d.length >= 7 && d.length <= 13 ? d : '';
}
// Jordanian mobiles and lines of the four regions in a text, and numbers of other Arab countries with their code. A date is not a number.
const IN_TEXT = /(?<![\d+])(?:(?:\+|00)?962[\s\-./()]{0,3}(?:0[\s\-./()]{0,3})?|\(?0)(?:7[789]|[2356])(?:[\s\-./()]{0,3}\d){7}(?!\d)|(?<![\d+])(?:\+|00)(?:966|971|965|973|974|968|970|972|961|963|964|967|20)(?:[\s\-./()]{0,3}\d){7,10}(?!\d)/g;
const IS_DATE = /\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}[/.-]\d{1,2}[/.-]\d{1,2}/;
export const phonesInText = (text) => [...new Set([...westernDigits(text).matchAll(IN_TEXT)].filter((m) => !IS_DATE.test(m[0])).map((m) => phoneOf(m[0])).filter(Boolean))];
