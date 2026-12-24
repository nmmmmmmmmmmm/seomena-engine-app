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
