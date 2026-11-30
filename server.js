const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { db, save, flush, STATE, hashPassword } = require('./lib/db');
const { handle, HttpError } = require('./lib/api');
const control = require('./lib/control');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PROD = process.env.NODE_ENV === 'production';
const PUBLIC = path.join(__dirname, 'public');
const UPLOADS = path.join(STATE, 'uploads');

// the seed admin password was public (it used to be printed on the login page): it is never kept.
// With ADMIN_PASSWORD the admin account uses it; without it the account gets a random password nobody knows.
{
  const admin = db.users.find((u) => u.role === 'admin');
  if (admin) { admin.password = hashPassword(process.env.ADMIN_PASSWORD || crypto.randomBytes(32).toString('hex')); save(); }
  if (!process.env.ADMIN_PASSWORD) console.warn('ADMIN_PASSWORD is not set: the site admin account was given a random password (use /control).');
}

control.migrate();
// prices come from the control panel; launch prices switch to the base price on their end date
require('./lib/pricing').apply();
setInterval(() => { try { require('./lib/pricing').apply(); } catch (e) { console.error('pricing failed', e.message); } }, 60e3).unref();
require('./lib/wesal').migrate();
// expiries and reminders also run every 15 minutes, not only when someone opens a page
// queued notification emails go out every minute once RESEND_API_KEY is set
setInterval(() => { require('./lib/verify').flushOutbox().catch((e) => console.error('outbox failed', e.message)); }, 60e3).unref();
setInterval(() => { try { require('./lib/wesal').sweep(); } catch (e) { console.error('sweep failed', e.message); } }, 15 * 60e3).unref();
if (PROD && !(process.env.CONTROL_EMAIL && process.env.CONTROL_PASSWORD)) console.warn('WARNING: CONTROL_EMAIL / CONTROL_PASSWORD are not set; the /control panel is disabled.');

// demo accounts (@demo.sa) had public passwords: they are always locked unless ALLOW_DEMO_ACCOUNTS=true (local demos only)
if (process.env.ALLOW_DEMO_ACCOUNTS !== 'true') {
  const demo = db.users.filter((u) => /@demo\.sa$/i.test(u.email));
  const ids = new Set(demo.map((u) => u.id));
  demo.forEach((u) => { u.password = hashPassword(crypto.randomBytes(32).toString('hex')); });
  Object.keys(db.sessions).forEach((sid) => { if (ids.has(db.sessions[sid])) delete db.sessions[sid]; });
  save();
  console.log(`Locked ${demo.length} demo accounts`);
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  ...(PROD ? { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' } : {}),
};
const COOKIE = 'rs_sid';
const CONTROL_COOKIE = 'rs_ctl';
const CONTROL_DIR = path.join(PUBLIC, 'control');
const MAX_BODY = 25 * 1024 * 1024;

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.webmanifest': 'application/manifest+json' };

const send = (res, status, body, type = MIME['.json'], headers = {}) => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, ...headers });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const readCookies = (req) => Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter(([k]) => k).map(([k, ...v]) => [k, decodeURIComponent(v.join('='))]));

const readBody = (req) => new Promise((resolve, reject) => {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(new HttpError(413, 'الملف كبير جداً')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

const serveFile = (res, root, rel, req, extra = {}) => {
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  // videos are streamed with byte ranges (Safari won't play them otherwise)
  if (type.startsWith('video/')) {
    const size = fs.statSync(file).size;
    const m = /bytes=(\d*)-(\d*)/.exec((req && req.headers.range) || '');
    if (m) {
      const start = m[1] ? +m[1] : Math.max(0, size - +m[2]);
      const end = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
      if (start >= size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1, 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size, 'Cache-Control': 'no-cache', ...SECURITY_HEADERS });
    return fs.createReadStream(file).pipe(res);
  }
  send(res, 200, fs.readFileSync(file), type, { 'Cache-Control': 'no-cache', ...extra });
};

const handleApi = async (req, res, url) => {
  const cookies = readCookies(req);
  const sid = cookies[COOKIE];
  const userId = sid && db.sessions[sid];
  const ctlToken = cookies[CONTROL_COOKIE];
  const setCookie = [];
  const secure = PROD || String(req.headers['x-forwarded-proto']).startsWith('https') ? '; Secure' : '';
  const ctx = {
    req,
    method: req.method,
    path: url.pathname,
    query: url.searchParams,
    origin: `${String(req.headers['x-forwarded-proto']).startsWith('https') ? 'https' : 'http'}://${req.headers.host}`,
    user: userId ? db.users.find((u) => u.id === userId && !u.disabled) || null : null,
    controlToken: ctlToken || null,
    controlLogin(token, maxAge) {
      this.controlToken = token;
      setCookie.push(`${CONTROL_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
    },
    controlLogout() {
      this.controlToken = null;
      setCookie.push(`${CONTROL_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
    },
    body: {},
    raw: null,
    login(u) {
      const token = crypto.randomBytes(24).toString('hex');
      db.sessions[token] = u.id;
      save();
      this.user = u;
      setCookie.push(`${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure}`);
    },
    logout() {
      if (sid) { delete db.sessions[sid]; save(); }
      this.user = null;
      setCookie.push(`${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
    },
  };
  try {
    if (!['GET', 'HEAD'].includes(req.method)) {
      ctx.raw = await readBody(req);
      if ((req.headers['content-type'] || '').includes('application/json') && ctx.raw.length) {
        try { ctx.body = JSON.parse(ctx.raw.toString('utf8')); } catch { throw new HttpError(400, 'طلب غير صالح'); }
      }
    }
    const out = await handle(ctx);
    send(res, 200, out, MIME['.json'], setCookie.length ? { 'Set-Cookie': setCookie } : {});
  } catch (err) {
    if (err instanceof HttpError) return send(res, err.status, { error: err.extra.error || 'error', message: err.message, ...err.extra }, MIME['.json'], setCookie.length ? { 'Set-Cookie': setCookie } : {});
    console.error(err);
    send(res, 500, { error: 'server', message: 'حدث خطأ في الخادم' });
  }
};

const server = http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/healthz') return send(res, 200, { ok: true });
    if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
    if (url.pathname.startsWith('/static/')) return serveFile(res, PUBLIC, url.pathname);
    if (url.pathname.startsWith('/uploads/')) return serveFile(res, UPLOADS, url.pathname.slice('/uploads/'.length), req);
    if (url.pathname === '/manifest.webmanifest') return serveFile(res, PUBLIC, '/manifest.webmanifest', req);
    if (url.pathname === '/sw.js') return serveFile(res, PUBLIC, '/sw.js', req, { 'Service-Worker-Allowed': '/' });
    if (url.pathname.startsWith('/icons/')) return serveFile(res, PUBLIC, url.pathname, req);
    if (url.pathname === '/control' || url.pathname === '/control/') return send(res, 200, fs.readFileSync(path.join(CONTROL_DIR, 'index.html')), MIME['.html'], { 'X-Robots-Tag': 'noindex, nofollow', 'X-Frame-Options': 'DENY' });
    if (url.pathname.startsWith('/control/')) return serveFile(res, CONTROL_DIR, url.pathname.slice('/control'.length));
    if (url.pathname === '/favicon.ico') return serveFile(res, PUBLIC, '/static/favicon.svg');
    // search engines: robots, sitemap, and every page served with its own title / description / structured data
    const SEO = require('./lib/seo');
    if (url.pathname === '/robots.txt') return send(res, 200, SEO.robots(), 'text/plain; charset=utf-8');
    if (url.pathname === '/sitemap.xml') return send(res, 200, SEO.sitemap(), 'application/xml; charset=utf-8');
    send(res, 200, SEO.render(fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8'), url.pathname, url.searchParams), MIME['.html']);
  })
  .listen(PORT, HOST, () => console.log(`ShareRent running on http://${HOST}:${PORT}`));

const shutdown = (sig) => {
  console.log(`${sig} received, shutting down`);
  server.close(() => { flush(); process.exit(0); });
  setTimeout(() => { flush(); process.exit(0); }, 8000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
