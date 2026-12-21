/* Tripadvisor Reimagined: local server with no dependencies.
   App:        http://localhost:5300
   AI sandbox: http://127.0.0.1:5301  (a separate origin, so the third-party AI script cannot read app data)
   No API keys are used. */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT = path.resolve(__dirname, '..');
const PORT = +(process.env.PORT || 5300);
const AI_PORT = +(process.env.AI_PORT || PORT + 1);
const DEV = process.env.DEV === '1';                       // opens the test pages; never set this in public
const PUBLIC_ORIGIN = process.env.PUBLIC_ORIGIN || '';     // e.g. https://example.com
const AI_ORIGIN = process.env.AI_ORIGIN || `http://127.0.0.1:${AI_PORT}`;
const APP_ORIGINS = PUBLIC_ORIGIN ? [PUBLIC_ORIGIN] : [`http://localhost:${PORT}`];
const HOSTS = new Set(APP_ORIGINS.map(o => new URL(o).host));
const SECURE = PUBLIC_ORIGIN.startsWith('https:');
const MAX_BODY = 1024 * 1024;

process.umask(0o077);
const DB_PATH = process.env.DB_PATH || path.join(ROOT, 'server', 'app.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL DEFAULT '', pw TEXT NOT NULL, salt TEXT NOT NULL, created INTEGER NOT NULL DEFAULT (unixepoch()));
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id), created INTEGER NOT NULL DEFAULT (unixepoch()), expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS store (uid TEXT NOT NULL, ns TEXT NOT NULL, data TEXT NOT NULL, updated INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY (uid, ns));
`);
const q = {
  byEmail: db.prepare('SELECT * FROM users WHERE email = ?'),
  byId: db.prepare('SELECT * FROM users WHERE id = ?'),
  addUser: db.prepare('INSERT INTO users (id, email, name, pw, salt) VALUES (?, ?, ?, ?, ?)'),
  addSession: db.prepare('INSERT INTO sessions (token, uid, expires) VALUES (?, ?, ?)'),
  session: db.prepare('SELECT * FROM sessions WHERE token = ? AND expires > unixepoch()'),
  endSession: db.prepare('DELETE FROM sessions WHERE token = ?'),
  endUserSessions: db.prepare('DELETE FROM sessions WHERE uid = ?'),
  clean: db.prepare('DELETE FROM sessions WHERE expires <= unixepoch()'),
  put: db.prepare('INSERT INTO store (uid, ns, data) VALUES (?, ?, ?) ON CONFLICT(uid, ns) DO UPDATE SET data = excluded.data, updated = unixepoch()'),
  all: db.prepare('SELECT ns, data FROM store WHERE uid = ?'),
  dropStore: db.prepare('DELETE FROM store WHERE uid = ?'),
  dropUser: db.prepare('DELETE FROM users WHERE id = ?')
};
/* only these pieces of the app's data may be saved to an account */
const NAMESPACES = new Set(['ta.travelDNA.v1', 'ta.trips.v1', 'ta.disc.v1', 'ta.collection.v1', 'ta.plan.v1', 'ta.travelset.v1', 'ta.travel.v1', 'ta.ver.v1', 'ta.tripIntent.v1', 'ta.multi.v1']);

/* ---------- auth ---------- */
const scrypt = (pw, salt) => new Promise((ok, no) => crypto.scrypt(pw, salt, 64, (e, k) => e ? no(e) : ok(k)));
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const DUMMY_SALT = crypto.randomBytes(16).toString('hex');
const cookie = (v, age) => `ta_session=${v}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
const token = req => (String(req.headers.cookie || '').match(/(?:^|;\s*)ta_session=([a-f0-9]{64})/) || [])[1];
const user = req => { const t = token(req), s = t && q.session.get(sha(t)); return s ? q.byId.get(s.uid) : null; };
function startSession(res, uid) { const t = crypto.randomBytes(32).toString('hex'); q.addSession.run(sha(t), uid, Math.floor(Date.now() / 1000) + 86400 * 30); res.setHeader('Set-Cookie', cookie(t, 86400 * 30)); }

/* ---------- limits ---------- */
const hits = new Map();
function allow(key, max, windowMs = 60_000) {
  const now = Date.now(), list = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return false; }
  list.push(now); hits.set(key, list); return true;
}
setInterval(() => { hits.clear(); try { q.clean.run(); } catch {} }, 3600_000).unref();

/* ---------- responses ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.md': 'text/plain; charset=utf-8' };
const APP_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://upload.wikimedia.org https://thumb.wikimedia.org https://commons.wikimedia.org https://tile.openstreetmap.org",
  "connect-src 'self' https://geocoding-api.open-meteo.com https://archive-api.open-meteo.com https://en.wikivoyage.org https://en.wikipedia.org https://commons.wikimedia.org https://www.wikidata.org",
  `frame-src ${AI_ORIGIN}`,
  "object-src 'none'", "base-uri 'none'", "form-action 'self'"
].join('; ');
/* the sandbox may load Puter's script and talk to Puter, and nothing else */
const AI_CSP = [
  "default-src 'none'", "script-src 'self' https://js.puter.com", "style-src 'self' 'unsafe-inline'",
  "connect-src https://api.puter.com wss://api.puter.com", "img-src 'self' data:",
  "base-uri 'none'", "form-action 'none'", `frame-ancestors ${APP_ORIGINS.join(' ')}`
].join('; ');

function secure(res, csp, frames) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(), usb=(), geolocation=(self)');
  if (csp) res.setHeader('Content-Security-Policy', csp);
  if (frames) res.setHeader('X-Frame-Options', frames);
  if (SECURE) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}
function send(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}
function body(req) {
  return new Promise((ok, no) => {
    const chunks = []; let n = 0;
    if (+req.headers['content-length'] > MAX_BODY) { req.resume(); return no(Object.assign(new Error('too_large'), { code: 413 })); }
    req.on('data', c => { n += c.length; if (n <= MAX_BODY) chunks.push(c); });
    req.on('end', () => {
      if (n > MAX_BODY) return no(Object.assign(new Error('too_large'), { code: 413 }));
      try { const o = JSON.parse(Buffer.concat(chunks).toString() || '{}'); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; ok(o); }
      catch { no(Object.assign(new Error('bad_json'), { code: 400 })); }
    });
    req.on('error', no);
  });
}

/* ---------- API ---------- */
const ROUTES = {
  'GET /api/status': (req, res) => send(res, 200, { ok: true, weather: true, geocoding: true, aiOrigin: AI_ORIGIN }),
  'GET /api/auth/me': (req, res) => { const u = user(req); send(res, 200, u ? { authenticated: true, id: u.id, email: u.email, name: u.name } : { authenticated: false }); },
  'POST /api/auth/register': async (req, res, ip) => {
    if (!allow(ip + ':reg', 10, 600_000)) return send(res, 429, { error: 'rate_limit' });
    const b = await body(req), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'enter a valid email' });
    if (pw.length < 8 || pw.length > 200) return send(res, 400, { error: 'password must be 8 to 200 characters' });
    if (q.byEmail.get(email)) return send(res, 409, { error: 'email_taken' });
    const id = crypto.randomUUID(), salt = crypto.randomBytes(16).toString('hex'), name = String(b.name || '').slice(0, 60);
    q.addUser.run(id, email, name, (await scrypt(pw, salt)).toString('hex'), salt);
    startSession(res, id); send(res, 201, { id, email, name });
  },
  'POST /api/auth/login': async (req, res, ip) => {
    const b = await body(req), email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '').slice(0, 200);
    if (!allow(ip + ':login', 20, 600_000) || !allow('login:' + email, 8, 600_000)) return send(res, 429, { error: 'rate_limit' });
    const u = q.byEmail.get(email), k = await scrypt(pw, u ? u.salt : DUMMY_SALT);
    if (!u || !crypto.timingSafeEqual(k, Buffer.from(u.pw, 'hex'))) return send(res, 401, { error: 'invalid_credentials' });
    startSession(res, u.id); send(res, 200, { id: u.id, email: u.email, name: u.name });
  },
  'POST /api/auth/logout': (req, res) => { const t = token(req); if (t) q.endSession.run(sha(t)); res.setHeader('Set-Cookie', cookie('', 0)); send(res, 200, { ok: true }); },
  'POST /api/auth/delete': async (req, res, ip) => {
    const u = user(req); if (!u) return send(res, 401, { error: 'not_authenticated' });
    if (!allow(ip + ':del', 5, 600_000)) return send(res, 429, { error: 'rate_limit' });
    const b = await body(req), k = await scrypt(String(b.password || '').slice(0, 200), u.salt);
    if (!crypto.timingSafeEqual(k, Buffer.from(u.pw, 'hex'))) return send(res, 401, { error: 'invalid_credentials' });
    q.dropStore.run(u.id); q.endUserSessions.run(u.id); q.dropUser.run(u.id);
    res.setHeader('Set-Cookie', cookie('', 0)); send(res, 200, { ok: true });
  },
  'POST /api/store/sync': async (req, res, ip) => {
    const u = user(req); if (!u) return send(res, 401, { error: 'not_authenticated' });
    if (!allow(u.id + ':sync', 60)) return send(res, 429, { error: 'rate_limit' });
    const b = await body(req);
    if (b.push && typeof b.push === 'object') for (const [ns, data] of Object.entries(b.push)) if (NAMESPACES.has(ns) && typeof data === 'string' && data.length < 400_000) q.put.run(u.id, ns, data);
    if (b.pull) return send(res, 200, { data: Object.fromEntries(q.all.all(u.id).map(r => [r.ns, r.data])) });
    send(res, 200, { ok: true });
  },
  'GET /api/weather': async (req, res, ip, url) => {
    const lat = Number(url.searchParams.get('lat')), lng = Number(url.searchParams.get('lng'));
    if (!url.searchParams.get('lat') || !Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return send(res, 400, { error: 'lat and lng required' });
    if (!allow(ip + ':wx', 30)) return send(res, 429, { error: 'rate_limit' });
    const days = Math.min(7, Math.max(1, Math.floor(Number(url.searchParams.get('days')) || 3)));
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lng.toFixed(2)}&hourly=temperature_2m,precipitation_probability,weathercode&forecast_days=${days}&timezone=auto`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    if (!d || !d.hourly) return send(res, 502, { error: 'weather_unavailable' });
    send(res, 200, { source: 'open-meteo', asOf: new Date().toISOString(), lat, lng, timezone: d.timezone, hours: d.hourly.time.map((t, i) => ({ time: t, tempC: d.hourly.temperature_2m[i], rain: (d.hourly.precipitation_probability[i] || 0) / 100, code: d.hourly.weathercode[i] })) });
  },
  'GET /api/geocode': async (req, res, ip, url) => {
    const name = (url.searchParams.get('q') || '').slice(0, 80);
    if (!name) return send(res, 400, { error: 'q required' });
    if (!allow(ip + ':geo', 30)) return send(res, 429, { error: 'rate_limit' });
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&count=5&language=en`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => null) : null;
    if (!d) return send(res, 502, { error: 'geocoding_unavailable' });
    send(res, 200, { source: 'open-meteo', results: (d.results || []).map(p => ({ name: p.name, country: p.country, lat: p.latitude, lng: p.longitude, tz: p.timezone, pop: p.population })) });
  }
};

/* ---------- static files: an allow list, nothing else ---------- */
const PUBLIC = [/^\/index\.html$/, /^\/sw\.js$/, /^\/app\/[\w-]+\.(js|css)$/, /^\/styles\/([\w-]+\/)?[\w-]+\.css$/, /^\/travel-dna\/(js\/[\w-]+\.js|dna\.css)$/, /^\/design-system\/board\.css$/, /^\/assets\/([\w-]+\/){0,3}[\w.-]+\.(jpg|jpeg|png|webp|svg|json|js|css|ico)$/];
const DEV_ONLY = [/^\/(tools|showcase|design-system|docs|travel-dna)\/([\w.-]+\/)?[\w.-]+\.(html|js|css|md|json|svg)$/];
const AI_PUBLIC = [/^\/ai-bridge\/(index\.html|bridge\.js)$/];
function file(res, pathname, list, csp, frames) {
  let p; try { p = decodeURIComponent(pathname); } catch { return send(res, 400, { error: 'bad_path' }); }
  if (p === '/') p = '/index.html'; else if (p.endsWith('/')) p += 'index.html';
  if (p.includes('..') || p.includes('\\') || p.split('/').some(s => s.startsWith('.')) || !list.some(re => re.test(p))) return send(res, 404, { error: 'not_found' });
  const full = path.join(ROOT, p);
  fs.realpath(full, (e, real) => {
    if (e || !real.startsWith(fs.realpathSync(ROOT) + path.sep)) return send(res, 404, { error: 'not_found' });
    fs.stat(real, (e2, st) => {
      if (e2 || !st.isFile()) return send(res, 404, { error: 'not_found' });
      secure(res, csp, frames);
      const ext = path.extname(real).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': /\.(png|jpg|jpeg|webp|svg|ico)$/.test(ext) ? 'public, max-age=86400' : 'no-cache' });
      fs.createReadStream(real).pipe(res);
    });
  });
}

/* ---------- servers ---------- */
async function app(req, res) {
  secure(res);
  if (!HOSTS.has(req.headers.host)) {
    /* 127.0.0.1 would share cookies with the AI sandbox: send people to localhost */
    if (!PUBLIC_ORIGIN && req.headers.host === `127.0.0.1:${PORT}`) { res.writeHead(302, { Location: `http://localhost:${PORT}/` }); return res.end(); }
    return send(res, 421, { error: 'unknown_host' });
  }
  const url = new URL(req.url, 'http://localhost'), method = req.method;
  if (!url.pathname.startsWith('/api/')) {
    if (method !== 'GET' && method !== 'HEAD') return send(res, 405, { error: 'method_not_allowed' });
    const dev = DEV && url.pathname !== '/' && url.pathname !== '/index.html';
    return file(res, url.pathname, DEV ? PUBLIC.concat(DEV_ONLY) : PUBLIC, dev && /^\/(tools|showcase|design-system|docs)\//.test(url.pathname) ? null : APP_CSP + (DEV ? "; frame-ancestors 'self'" : "; frame-ancestors 'none'"), DEV ? 'SAMEORIGIN' : 'DENY');
  }
  if (method === 'POST') {
    /* cross-site request protection: our own page, sending JSON */
    if (!APP_ORIGINS.includes(req.headers.origin) || !/^application\/json\b/.test(req.headers['content-type'] || '')) return send(res, 403, { error: 'forbidden' });
  }
  const route = ROUTES[method + ' ' + url.pathname];
  if (!route) return send(res, Object.keys(ROUTES).some(k => k.endsWith(' ' + url.pathname)) ? 405 : 404, { error: 'not_found' });
  try { await route(req, res, req.socket.remoteAddress || '', url); }
  catch (e) { if (!e.code) console.error('API error on ' + url.pathname); if (!res.headersSent) send(res, e.code || 500, { error: e.code ? e.message : 'internal' }); }
}
function sandbox(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET') return send(res, 405, { error: 'method_not_allowed' });
  if (!PUBLIC_ORIGIN && req.headers.host !== `127.0.0.1:${AI_PORT}`) return send(res, 421, { error: 'unknown_host' });
  file(res, url.pathname, AI_PUBLIC, AI_CSP);
}

function listen(handler, port, hosts) {
  hosts.forEach((host, i) => {
    const s = http.createServer(handler);
    s.requestTimeout = 15_000; s.headersTimeout = 10_000;
    s.on('error', e => {
      if (e.code === 'EADDRINUSE') { console.error(`Port ${port} is already in use. Close the other app window, then try again. Nothing was stopped.`); process.exit(1); }
      if (i === 0) { console.error(e.message); process.exit(1); }   // a second address (IPv6) is optional
    });
    s.listen(port, host);
  });
}
/* only this computer can connect */
listen(app, PORT, ['127.0.0.1', '::1']);
listen(sandbox, AI_PORT, ['127.0.0.1']);
console.log(`Tripadvisor Reimagined: http://localhost:${PORT}`);
if (DEV) console.log('DEV mode: test pages are open. Do not use this in public.');
