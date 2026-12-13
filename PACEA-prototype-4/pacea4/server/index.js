'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { URL } = require('url');
const crypto = require('crypto');

const { db } = require('./lib/db');
const { send, readBody, parseCookies, rateLimit, HttpError } = require('./lib/http');
const A = require('./lib/auth');
const R = require('./lib/router');
require('./routes/core'); require('./routes/care'); require('./routes/community'); require('./routes/portal');
const { seed } = require('./seed');

const PUBLIC = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const SECURE = process.env.PACEA_SECURE_COOKIES === '1';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };

const CSP = ["default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com", "font-src 'self' https://fonts.gstatic.com", "img-src 'self' data: blob:", "connect-src 'self'", "media-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');
const SEC = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()', 'Content-Security-Policy': CSP };

const zcache = new Map();
function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  let file = path.normalize(path.join(PUBLIC, rel));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', SEC);
  let st; try { st = fs.statSync(file); if (st.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file); } } catch { st = null; }
  if (!st) {
    if (path.extname(rel)) return send(res, 404, 'Not found', SEC);
    file = path.join(PUBLIC, 'index.html'); st = fs.statSync(file); // SPA fallback
  }
  const ext = path.extname(file).toLowerCase();
  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const headers = { ...SEC, 'Content-Type': MIME[ext] || 'application/octet-stream', ETag: etag, 'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300, must-revalidate' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }
  const compressible = /\.(html|css|js|json|svg|txt|webmanifest)$/.test(ext);
  const ae = String(req.headers['accept-encoding'] || '');
  if (compressible && ae.includes('gzip')) {
    let z = zcache.get(file);
    if (!z || z.etag !== etag) { z = { etag, buf: zlib.gzipSync(fs.readFileSync(file)) }; zcache.set(file, z); }
    res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': z.buf.length });
    return res.end(req.method === 'HEAD' ? undefined : z.buf);
  }
  res.writeHead(200, { ...headers, 'Content-Length': st.size });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

async function handleApi(req, res, url) {
  const cookies = parseCookies(req);
  const ip = req.socket.remoteAddress || 'x';
  const extra = [];
  const out = (status, body, h = {}) => send(res, status, body, { ...SEC, ...h, ...(extra.length ? { 'Set-Cookie': extra } : {}) });
  try {
    rateLimit('ip:' + ip, 600, 60e3);
    const m = R.match(req.method, url.pathname);
    if (!m) { if (R.pathExists(url.pathname)) throw new HttpError(405, 'Method not allowed.'); throw new HttpError(404, 'Not found.', 'not_found'); }
    if (req.method !== 'GET') {
      // CSRF defence: same-origin header + Origin check
      if (req.headers['x-pacea'] !== '1') throw new HttpError(403, 'Missing request header.', 'csrf');
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Cross-origin request blocked.', 'csrf');
    }
    const limit = url.pathname === '/api/auth/register' ? 7 * 1024 * 1024 : 64 * 1024;
    const body = await readBody(req, limit);
    const user = A.userFromRequest(req, cookies);
    const ctx = { req, res, ip, user, body, params: m.params, query: Object.fromEntries(url.searchParams), cookies, secure: SECURE || req.headers['x-forwarded-proto'] === 'https', setCookie: (c) => extra.push(c) };
    const r = await m.route.handler(ctx);
    if (r && r.__raw !== undefined) return out(200, r.__raw, { 'Content-Type': r.type || 'text/plain', ...(r.headers || {}) });
    return out(200, r === undefined ? { ok: true } : r);
  } catch (e) {
    if (e instanceof HttpError) return out(e.status, { error: e.message, code: e.code || 'error' });
    if (e && e.status && e.message) return out(e.status, { error: e.message });
    console.error('[error]', req.method, url.pathname, e);
    return out(500, { error: 'Something went wrong on our side. Please try again.', code: 'server' });
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return void handleApi(req, res, url);
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', SEC);
  try { serveStatic(req, res, url.pathname); } catch (e) { console.error(e); send(res, 500, 'Server error', SEC); }
});
server.requestTimeout = 30000; server.headersTimeout = 15000;

async function start(port = PORT) {
  await seed();
  return new Promise((resolve) => server.listen(port, HOST, () => { const a = server.address(); console.log(`PACEA running → http://localhost:${a.port}  (demo mode: ${process.env.PACEA_DEMO !== '0' ? 'on' : 'off'})`); resolve(server); }));
}
if (require.main === module) {
  start().catch((e) => { console.error(e); process.exit(1); });
  const stop = () => { server.close(() => { try { db.close(); } catch {} process.exit(0); }); setTimeout(() => process.exit(0), 3000).unref(); };
  process.on('SIGINT', stop); process.on('SIGTERM', stop);
}
module.exports = { start, server };
