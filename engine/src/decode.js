// Reads a page in the encoding it was written in. Older Arabic websites still use windows-1256; read as UTF-8 they have no
// words at all. The order is the one browsers use: byte order mark, the charset of the server's content-type, the charset
// named in the first 4 KB of the page, then UTF-8. If nothing is declared and the bytes are not valid UTF-8, windows-1256 is
// taken when that gives mostly Arabic letters, otherwise windows-1252.
const decoder = (label, opts) => { try { return new TextDecoder(label, opts); } catch { return null; } };
const HEAD = 4096;

/** The declared charset of a page: { charset, from: 'bom' | 'header' | 'page' } or null. */
export function declaredCharset(bytes, contentType = '') {
  if (bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) return { charset: 'utf-8', from: 'bom' };
  if (bytes[0] === 0xFE && bytes[1] === 0xFF) return { charset: 'utf-16be', from: 'bom' };
  if (bytes[0] === 0xFF && bytes[1] === 0xFE) return { charset: 'utf-16le', from: 'bom' };
  const h = /charset\s*=\s*["']?\s*([\w:.-]+)/i.exec(contentType || ''); if (h && decoder(h[1])) return { charset: decoder(h[1]).encoding, from: 'header' };
  const head = new TextDecoder('windows-1252').decode(bytes.subarray(0, HEAD)).replace(/<!--[\s\S]*?-->/g, '');
  const m = /<meta[^>]+charset\s*=\s*["']?\s*([\w:.-]+)/i.exec(head) || /^\s*<\?xml[^>]+encoding\s*=\s*["']([\w:.-]+)/i.exec(head);
  if (!m || !decoder(m[1])) return null;
  const e = decoder(m[1]).encoding; return { charset: /^utf-16/.test(e) ? 'utf-8' : e, from: 'page' }; // a page that can be read this far is not UTF-16
}

/** { text, charset } of a page's bytes. */
export function decodeBytes(buffer, contentType = '') {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer); const d = declaredCharset(bytes, contentType);
  if (d) return { text: decoder(d.charset).decode(bytes), charset: d.charset };
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), charset: 'utf-8' }; } catch { /* not UTF-8 */ }
  const ar = new TextDecoder('windows-1256').decode(bytes); const letters = (ar.match(/[^\x00-\x7f]/g) || []).length; const arabic = (ar.match(/[\u0621-\u064A]/g) || []).length;
  return arabic > letters * 0.6 ? { text: ar, charset: 'windows-1256' } : { text: new TextDecoder('windows-1252').decode(bytes), charset: 'windows-1252' };
}

/** The text of a fetch answer. */
export async function bodyText(res) {
  if (typeof res.arrayBuffer !== 'function') return res.text();
  return decodeBytes(await res.arrayBuffer(), (res.headers && res.headers.get('content-type')) || '').text;
}

// HTML makes no difference between hrefLang and hreflang, or HREF and href; the parser used outside a browser does. React writes hrefLang
// and dateTime, and old pages write every name in capitals. Only names change here, never a value.
const TAG = /<[a-z](?:[^<>"']|"[^"]{0,9000}"|'[^']{0,9000}')*>/gi;
const NAMED = /([^\s"'<>/=]+)(\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>`]+))?/g;
const lowerNames = (s) => s.replace(TAG, (tag) => { const at = tag.search(/[\s"'/]/); if (at < 0 || !/[A-Z]/.test(tag.slice(at))) return tag; return tag.slice(0, at) + tag.slice(at).replace(NAMED, (m, name, value = '') => name.toLowerCase() + value); });

// HTML allows leaving out <html>, <head> and <body>, and some websites print a script or a PHP warning in front of them, between them, or a chat
// box behind them. A browser copes with that; the parser used outside a browser then loses that text, or finds no text at all. wholePage() puts
// the outer tags where a browser would and leaves every ordinary page as it is. Tags inside comments and scripts (old "if IE" lines) do not count.
const OUTER = /<\/?(?:html|head|body)\b[^>]{0,4000}>|<!doctype[^>]{0,4000}>|<\?xml[^>]{0,400}>/gi;
/** Comments, and elements whose content is not page structure, as [start, end, name]. One pass, so a broken page costs no extra time. */
function quietParts(s) {
  const out = []; const never = new Set(); const open = /<(?:!--|(script|style|textarea|title|noscript|template)\b)/gi; let m;
  while ((m = open.exec(s))) {
    let end; const name = m[1] ? m[1].toLowerCase() : 'comment'; if (never.has(name)) continue;
    if (name === 'comment') { const e = s.indexOf('-->', m.index + 2); end = e < 0 ? s.length : e + 3; } else { const close = new RegExp(`</${name}\\s{0,20}>`, 'gi'); close.lastIndex = m.index; const c = close.exec(s); if (!c && (name === 'noscript' || name === 'template')) { never.add(name); continue; } end = c ? c.index + c[0].length : s.length; }
    out.push([m.index, end, name]); open.lastIndex = end;
  }
  return out;
}
export function wholePage(html) {
  const plain = String(html == null ? '' : html).replace(/^\uFEFF/, ''); if (!/<[a-z]/i.test(plain)) return plain; const s = lowerNames(plain);
  const quiet = quietParts(s); let loud = ''; let at = 0; for (const [a, b] of quiet) { loud += s.slice(at, a) + ' '.repeat(b - a); at = b; } loud += s.slice(at); // same length, so positions fit both
  const tags = [...loud.matchAll(OUTER)].map((m) => ({ i: m.index, end: m.index + m[0].length, text: m[0], name: (/^<([!?]?\/?[a-z]+)/i.exec(m[0]) || [])[1].toLowerCase() }));
  const all = (n) => tags.filter((t) => t.name === n); const root = all('html')[0]; const head = all('head')[0]; const body = all('body')[0]; const headEnd = all('/head')[0];
  const inner = (a, b) => { let out = ''; let k = a; for (const t of tags) if (t.i >= a && t.end <= b) { out += s.slice(k, t.i); k = t.end; } return out + s.slice(k, Math.max(k, b)); };
  const seen = (a, b) => { let k = a; let t = ''; for (const x of tags) if (x.i >= a && x.end <= b) { t += loud.slice(k, x.i); k = x.end; } return (t + loud.slice(k, Math.max(k, b))).trim() !== ''; }; // anything but comments, scripts and outer tags?
  const filled = (a, b) => seen(a, b) || quiet.some(([x, , n]) => x >= a && x < b && n !== 'comment'); const last = all('/body').at(-1); const once = (...names) => names.every((n) => all(n).length === 1);
  if (root && head && body && root.i < head.i && head.i < body.i && once('html', 'body') && !filled(0, root.i) && !filled(root.end, head.i) && !(headEnd && filled(headEnd.end, body.i))
    && all('/body').length < 2 && all('/html').length < 2 && !(last && seen(last.end, s.length))) return s;
  const start = root && !(body && body.i < root.i) ? root.end : 0; let split = start;
  if (headEnd && headEnd.i >= start && (!body || (headEnd.i < body.i && seen(headEnd.end, body.i)))) split = headEnd.i; else if (body) split = body.i;
  else for (;;) { // no tag says where the head ends: it ends with the first thing that cannot be in a head
    while (/\s/.test(s[split] || '')) split++; const q = quiet.find(([a, , n]) => a === split && n !== 'textarea' && n !== 'template'); if (q) { split = q[1]; continue; }
    const t = tags.find((x) => x.i === split); if (t) { split = t.end; continue; } const item = /<(?:meta|link|base)\b[^>]{0,8000}>/iy; item.lastIndex = split; const m = item.exec(s); if (!m) break; split += m[0].length;
  }
  return `${(all('!doctype')[0] || { text: '' }).text}${root ? root.text : '<html>'}<head>${inner(start, split)}</head>${body ? body.text : '<body>'}${start ? inner(0, root.i) : ''}${inner(split, s.length)}</body></html>`;
}

/** «عيادة.الاردن» for xn--sgb8b5cha.xn--mgbayh7gpa: one label of a domain name in its own letters (RFC 3492). A label that cannot be read stays as it is. */
function readableLabel(label) {
  if (!/^xn--/i.test(label)) return label; const input = label.slice(4).toLowerCase(); const cut = input.lastIndexOf('-'); const out = cut > 0 ? [...input.slice(0, cut)] : []; let n = 128; let i = 0; let bias = 72;
  for (let at = cut > 0 ? cut + 1 : 0; at < input.length;) {
    const before = i; let w = 1;
    for (let k = 36; ; k += 36) { const c = input.charCodeAt(at++); const digit = c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : NaN; if (!(digit >= 0)) return label; i += digit * w; const t = k <= bias ? 1 : k >= bias + 26 ? 26 : k - bias; if (digit < t) break; w *= 36 - t; }
    const size = out.length + 1; let delta = Math.floor((i - before) / (before === 0 ? 700 : 2)); delta += Math.floor(delta / size); let k = 0; while (delta > 455) { delta = Math.floor(delta / 35); k += 36; } bias = k + Math.floor((36 * delta) / (delta + 38));
    n += Math.floor(i / size); i %= size; if (n > 0x10ffff) return label; out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join('');
}
export const readableHost = (host) => String(host || '').split('.').map(readableLabel).join('.');
/** An address the way its owner writes it: Arabic letters instead of xn-- and %D8. */
export function readableAddress(url) {
  try { const u = new URL(url); let rest = u.pathname + u.search; try { rest = decodeURI(rest); } catch { /* another encoding: left as it is */ } return `${u.protocol}//${readableHost(u.host)}${rest}`; } catch { return String(url || ''); }
}

