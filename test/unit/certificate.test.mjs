// Why a certificate is refused: a gap in the chain, a self-made certificate, or a filter that answers instead of the website. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { codeIn, explainOpenError, readCertificate } from '../../app/backend/certificate.mjs';

const say = (code) => `Could not open https://clinic.example/: its security certificate cannot be checked: ... (${code})`; const URL_ = 'https://clinic.example/';
const by = (c) => async () => c;

test('the authority on the certificate decides what is said', async () => {
  const filter = await explainOpenError(say('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'), URL_, { read: by({ subject: 'clinic.example', issuer: 'Example Sinkhole CA', org: '', self: false }) });
  assert.match(filter, /"Example Sinkhole CA"/); assert.match(filter, /does not come from the website/); assert.match(filter, /another connection/);
  const gap = await explainOpenError(say('UNABLE_TO_VERIFY_LEAF_SIGNATURE'), URL_, { read: by({ subject: 'clinic.example', issuer: 'R12', org: "Let's Encrypt", self: false }) }); assert.match(gap, /does not send its full security certificate chain/); assert.ok(!/filter/.test(gap));
  const own = await explainOpenError(say('DEPTH_ZERO_SELF_SIGNED_CERT'), URL_, { read: by({ subject: 'www.clinic.example', issuer: 'www.clinic.example', org: '', self: true }) }); assert.match(own, /self-made/);
});

test('other errors keep their own text, and nothing is guessed when the certificate cannot be read', async () => {
  let asked = 0; const read = async () => { asked++; return null; }; const dns = 'Could not open https://clinic.example/: no website exists at this address (ENOTFOUND)';
  assert.equal(await explainOpenError(dns, URL_, { read }), dns); assert.equal(asked, 0); const m = say('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'); assert.equal(await explainOpenError(m, URL_, { read }), m); assert.equal(asked, 1);
  assert.equal(codeIn('x (CERT_HAS_EXPIRED)'), 'CERT_HAS_EXPIRED'); assert.equal(codeIn('plain'), '');
});

test('reading a certificate: the last issuer of the chain, no request is sent, errors and silence give null', async () => {
  const sent = []; const sock = (cert, event = 'secureConnect') => (opts) => { const s = new EventEmitter(); s.getPeerCertificate = () => cert; s.write = (x) => sent.push(x); s.destroy = () => {}; assert.equal(opts.servername, 'clinic.example'); setImmediate(() => s.emit(event, new Error('x'))); return s; };
  const mid = { subject: { CN: 'Sinkhole Intermediate CA' }, issuer: { CN: 'Example Sinkhole CA' }, fingerprint256: 'B' }; const leaf = { subject: { CN: 'clinic.example' }, issuer: { O: 'Example', CN: 'Sinkhole Intermediate CA' }, fingerprint256: 'A', issuerCertificate: mid };
  assert.deepEqual(await readCertificate('clinic.example', { connect: sock(leaf) }), { subject: 'clinic.example', issuer: 'Example Sinkhole CA', org: '', self: false });
  const self = { subject: { CN: 'clinic.example' }, issuer: { CN: 'clinic.example' }, fingerprint256: 'C' }; self.issuerCertificate = self; assert.equal((await readCertificate('clinic.example', { connect: sock(self) })).self, true);
  assert.equal(await readCertificate('clinic.example', { connect: sock({}, 'error') }), null); assert.equal(await readCertificate('clinic.example', { connect: sock({}, 'timeout') }), null); assert.deepEqual(sent, []);
});
