// Tiny static file server for tests (no real sites are contacted in tests).
import http from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, normalize, extname } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };

// onRequest(req, res) may answer a request itself (return true), for example to block a user agent.
export async function startStaticServer(root, { port = 0, onRequest = null } = {}) {
  const server = http.createServer((req, res) => {
    if (onRequest && onRequest(req, res)) return;
    let p = decodeURIComponent(req.url.split('?')[0]);
    if (p.endsWith('/')) p += 'index.html';
    const f = normalize(join(root, p));
    if (!f.startsWith(root) || !existsSync(f) || !statSync(f).isFile()) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>Not found</h1>'); }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(req.method === 'HEAD' ? undefined : readFileSync(f));
  });
  await new Promise((ok) => server.listen(port, '127.0.0.1', ok));
  const origin = `http://localhost:${server.address().port}`;
  return { origin, close: () => new Promise((ok) => server.close(ok)) };
}
