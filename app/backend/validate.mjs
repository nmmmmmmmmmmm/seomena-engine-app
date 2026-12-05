// Input checks for IPC handlers. Every handler validates what the renderer sends.
export class InputError extends Error { constructor(m) { super(m); this.name = 'InputError'; } }

export function siteUrl(s) {
  s = String(s ?? '').trim();
  if (!s || s.length > 2048) throw new InputError('Enter a website address.');
  const u0 = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s;
  let u; try { u = new URL(u0); } catch { throw new InputError('That is not a valid website address.'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new InputError('Only http and https addresses are allowed.');
  if (!u.hostname || (!u.hostname.includes('.') && u.hostname !== 'localhost')) throw new InputError('That is not a valid website address.');
  return u.toString();
}
export function int(v, min, max, name = 'Value') {
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw new InputError(`${name} must be a whole number from ${min} to ${max}.`);
  return n;
}
export function num(v, min, max, name = 'Value') {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new InputError(`${name} must be a number from ${min} to ${max}.`);
  return n;
}
export function str(v, max = 500, name = 'Text', { required = false } = {}) {
  const s = String(v ?? '').trim();
  if (required && !s) throw new InputError(`${name} is required.`);
  if (s.length > max) throw new InputError(`${name} is too long.`);
  return s;
}
export function phone(v, { required = false } = {}) {
  const d = String(v ?? '').replace(/\D/g, '');
  if (!d) { if (required) throw new InputError('Enter a WhatsApp number.'); return ''; }
  if (d.length < 8 || d.length > 15) throw new InputError('The WhatsApp number must have 8 to 15 digits, with the country code.');
  return d;
}
export function oneOf(v, list, name = 'Value') {
  if (!list.includes(v)) throw new InputError(`${name} is not valid.`);
  return v;
}
// External links: only https pages and wa.me.
export function externalUrl(s) {
  let u; try { u = new URL(String(s)); } catch { throw new InputError('Invalid link.'); }
  if (u.protocol !== 'https:') throw new InputError('Only https links can be opened.');
  return u.toString();
}
