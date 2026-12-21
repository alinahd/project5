/* Run with:  node --test tools/security-test.mjs   (uses a temporary database, fictional users, only this computer) */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 5391, APP = `http://localhost:${PORT}`, TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'ta-sec-'));
let server;
before(async () => {
  server = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { PATH: process.env.PATH, PORT: String(PORT), DB_PATH: path.join(TMP, 'test.db') }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(APP + '/api/status'); return; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error('server did not start');
});
after(() => { server.kill(); fs.rmSync(TMP, { recursive: true, force: true }); });

const raw = (p, port = PORT, headers = {}) => new Promise((ok, no) => http.get({ host: '127.0.0.1', port, path: p, headers: { host: (port === PORT ? 'localhost:' : '127.0.0.1:') + port, ...headers } }, r => { let b = ''; r.on('data', d => { b += d; }); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: b })); }).on('error', no));
const post = (p, body, extra = {}) => fetch(APP + p, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: APP, ...extra }, body: typeof body === 'string' ? body : JSON.stringify(body) });

test('private files are not served', async () => {
  for (const p of ['/.env', '/.env.example', '/server/index.js', '/server/app.db', '/.gitignore', '/.git/config', '/README.md', '/tools/journey-tests.html', '/docs/WORKSTREAM-4.md', '/archive/', '/Start%20Tripadvisor.command', '/ai-bridge/bridge.js'])
    assert.equal((await raw(p)).status, 404, p);
});
test('directory traversal is refused', async () => {
  for (const p of ['/assets/../server/index.js', '/assets/%2e%2e/server/index.js', '/app/..%2f..%2f.env', '/%2e%2e/%2e%2e/etc/passwd', '/assets/%00.png', '/app/%E0%A4%A']) {
    const r = await raw(p); assert.ok([400, 404].includes(r.status), p + ' ' + r.status); assert.ok(!r.body.includes('root:'));
  }
});
test('security headers are set and scripts are restricted', async () => {
  const h = (await raw('/')).headers;
  assert.match(h['content-security-policy'], /script-src 'self';/);
  assert.match(h['content-security-policy'], /frame-ancestors 'none'/);
  assert.equal(h['x-content-type-options'], 'nosniff');
  assert.equal(h['x-frame-options'], 'DENY');
});
test('the AI sandbox is a separate origin that serves only its two files', async () => {
  const r = await raw('/ai-bridge/index.html', PORT + 1);
  assert.equal(r.status, 200);
  assert.match(r.headers['content-security-policy'], /script-src 'self' https:\/\/js\.puter\.com/);
  assert.match(r.headers['content-security-policy'], new RegExp(`frame-ancestors ${APP}`));
  for (const p of ['/', '/index.html', '/app/ai.js', '/.env', '/api/auth/me']) assert.equal((await raw(p, PORT + 1)).status, 404, p);
});
test('unknown host names are refused (DNS rebinding)', async () => {
  assert.equal((await raw('/', PORT, { host: 'evil.example' })).status, 421);
});
test('requests from other sites are refused', async () => {
  assert.equal((await post('/api/auth/logout', {}, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await post('/api/auth/logout', 'a=1', { 'Content-Type': 'application/x-www-form-urlencoded' })).status, 403);
});
test('bad input gets the right error', async () => {
  assert.equal((await post('/api/auth/login', '{nope')).status, 400);
  assert.equal((await post('/api/auth/login', 'x'.repeat(1_200_000))).status, 413);
  assert.equal((await fetch(APP + '/api/nothing')).status, 404);
  assert.equal((await fetch(APP + '/api/auth/login')).status, 405);
  assert.equal((await fetch(APP + '/api/weather?lat=abc&lng=1')).status, 400);
});
test('the old AI key routes are gone', async () => {
  for (const p of ['/api/ai/interpret', '/api/ai/ask', '/api/ai/plan', '/api/ai/review']) assert.equal((await post(p, { text: 'x' })).status, 404, p);
});
test('accounts are separate, cookies are protected, deletion works', async () => {
  const make = async email => { const r = await post('/api/auth/register', { email, password: 'fictional-pass-1', name: 'Test' }); assert.equal(r.status, 201); return r.headers.get('set-cookie'); };
  const a = await make('a@example.test'), b = await make('b@example.test');
  assert.match(a, /HttpOnly; SameSite=Strict/);
  const ca = a.split(';')[0], cb = b.split(';')[0];
  await post('/api/store/sync', { push: { 'ta.trips.v1': '{"secret":"trip of A"}', 'evil.key': 'x' } }, { Cookie: ca });
  const pull = async c => (await (await post('/api/store/sync', { pull: true }, { Cookie: c })).json()).data;
  assert.deepEqual(await pull(cb), {});
  assert.deepEqual(Object.keys(await pull(ca)), ['ta.trips.v1']);
  assert.equal((await post('/api/store/sync', { pull: true })).status, 401);
  assert.equal((await post('/api/auth/delete', { password: 'wrong' }, { Cookie: ca })).status, 401);
  assert.equal((await post('/api/auth/delete', { password: 'fictional-pass-1' }, { Cookie: ca })).status, 200);
  assert.equal((await post('/api/store/sync', { pull: true }, { Cookie: ca })).status, 401);
  const db = fs.readFileSync(path.join(TMP, 'test.db'));
  assert.ok(!db.includes('fictional-pass-1'));
});
test('repeated wrong passwords are slowed down', async () => {
  let last; for (let i = 0; i < 12; i++) last = (await post('/api/auth/login', { email: 'b@example.test', password: 'wrong-pass' })).status;
  assert.equal(last, 429);
});
test('a busy port does not stop other programs', async () => {
  const second = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { PATH: process.env.PATH, PORT: String(PORT), DB_PATH: path.join(TMP, 'other.db') }, stdio: 'ignore' });
  const code = await new Promise(ok => second.on('exit', ok));
  assert.equal(code, 1);
  assert.equal((await fetch(APP + '/api/status')).status, 200);
});
