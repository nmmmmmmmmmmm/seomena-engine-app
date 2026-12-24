// Why a website's security certificate is refused. The engine only sees an error code; the name of the authority on the certificate tells
// which of two very different things happened: the server forgot a part of its certificate chain, or something between this computer and
// the website (a filter of the internet provider, a firewall, an antivirus program) answers in its place. Found on 24 Dec 2026: 3 of 34
// healthy clinic websites "failed", because the provider's DNS filter answered for them.
// Only the certificate is read. No request and no data is sent over this connection.
import tls from 'node:tls';

const UNKNOWN = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'DEPTH_ZERO_SELF_SIGNED_CERT']);
const PUBLIC = /let's encrypt|isrg|internet security research|digicert|geotrust|thawte|rapidssl|sectigo|comodo|usertrust|zerossl|godaddy|starfield|globalsign|google trust|gts |amazon|microsoft|entrust|cpanel|ssl corporation|ssl\.com|buypass|actalis|certum|trustcor|cloudflare|gogetssl|network solutions|identrust|quovadis|harica/i;
export const codeIn = (message) => (/\(([A-Z_]{8,})\)/.exec(String(message || '')) || [])[1] || '';

/** The names on the certificate a server shows: { subject, issuer, self }, or null. */
export function readCertificate(host, { port = 443, timeout = 8000, connect = tls.connect } = {}) {
  return new Promise((ok) => {
    let s; const end = (v) => { ok(v); try { s.destroy(); } catch { /* already closed */ } };
    try { s = connect({ host, port, servername: host, timeout, rejectUnauthorized: false }); } catch { ok(null); return; }
    s.on('secureConnect', () => { let c = s.getPeerCertificate(true); if (!c || !c.issuer) { end(null); return; } const subject = c.subject || {}; const self = c.fingerprint256 && c.issuerCertificate && c.issuerCertificate.fingerprint256 === c.fingerprint256; for (let i = 0; i < 8 && c.issuerCertificate && c.issuerCertificate !== c && c.issuerCertificate.fingerprint256 !== c.fingerprint256; i++) c = c.issuerCertificate; const name = [c.issuer.CN, c.issuer.O].filter(Boolean); end({ subject: subject.CN || subject.O || '', issuer: name[0] || '', org: name[1] || '', self: !!self }); });
    s.on('error', () => end(null)); s.on('timeout', () => end(null));
  });
}

/** A plain sentence for an audit that could not open the website because of its certificate; the message itself when nothing better is known. */
export async function explainOpenError(message, url, { read = readCertificate } = {}) {
  if (!UNKNOWN.has(codeIn(message))) return message;
  let host = ''; try { host = new URL(url).hostname; } catch { return message; }
  const c = await read(host).catch(() => null); if (!c || !(c.issuer || c.org)) return message; const by = c.issuer || c.org;
  if (PUBLIC.test(`${c.issuer} ${c.org}`)) return `Could not open ${url}: the server does not send its full security certificate chain (the part from "${by}" is missing). Most browsers repair that, our checker and some other programs cannot open the site. Tell the owner: the hosting company can fix it.`;
  if (c.self && (!c.subject || c.subject.replace(/^www\./, '') === host.replace(/^www\./, ''))) return `Could not open ${url}: its security certificate is self-made ("${by}"), so browsers show a warning instead of the site.`;
  return `Could not open ${url}: the answer carries a certificate from "${by}", which browsers do not know. Most likely it does not come from the website: a filter of your internet provider, a firewall or an antivirus program answers in its place. Try another connection, for example the phone's hotspot.`;
}
