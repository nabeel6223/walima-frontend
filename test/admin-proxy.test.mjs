import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { once } from 'node:events';
import { createServer } from 'vite';
import { apiProxy } from '../vite.config.js';

test('same-origin proxy forwards login cookies and authenticated dashboard requests', async t => {
  const received = [];
  const api = http.createServer((req, res) => {
    received.push({ path: req.url, origin: req.headers.origin, cookie: req.headers.cookie, host: req.headers.host });
    res.setHeader('Content-Type', 'application/json');
    req.resume();
    if (req.url === '/api/admin/login' && req.method === 'POST') {
      res.setHeader('Set-Cookie', 'walima_admin_session=test-session; Path=/api/admin; HttpOnly; SameSite=Lax');
      return res.end(JSON.stringify({ username: 'admin' }));
    }
    if (req.headers.cookie !== 'walima_admin_session=test-session') { res.statusCode = 401; return res.end(JSON.stringify({ error: 'Not logged in' })); }
    res.end(JSON.stringify({ username: 'admin', ok: true }));
  });
  api.listen(0, '127.0.0.1'); await once(api, 'listening');
  t.after(() => new Promise(resolve => { api.close(resolve); api.closeAllConnections(); }));
  const apiAddress = `127.0.0.1:${api.address().port}`;
  const vite = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { host: '127.0.0.1', port: 0, proxy: apiProxy(`http://${apiAddress}`), watch: null }, clearScreen: false });
  t.after(() => vite.close());
  await vite.listen();
  const base = `http://127.0.0.1:${vite.httpServer.address().port}`;
  const origin = 'https://wedding-tunnel.example';
  const login = await fetch(`${base}/api/admin/login`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'fake-test-password' }) });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie');
  assert.match(cookie, /Path=\/api\/admin/); assert.match(cookie, /HttpOnly/); assert.doesNotMatch(cookie, /Domain=/i);
  for (const path of ['/api/admin/session', '/api/admin/summary', '/api/admin/media']) {
    const response = await fetch(`${base}${path}`, { headers: { origin, cookie: cookie.split(';')[0] } });
    assert.equal(response.status, 200); assert.equal((await response.json()).username, 'admin');
  }
  assert.ok(received.every(request => request.origin === origin && request.host === apiAddress));
  assert.equal((await fetch(`${base}/api/admin/session`)).status, 401);
});
