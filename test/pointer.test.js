import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../src/server.js';

// A stand-in Pointer Service that records what it is asked to point at.
async function fakePointer(t) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    calls.push({ method: req.method, url: req.url, key: req.headers['x-api-key'], body: body ? JSON.parse(body) : null });
    const send = (status, value) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (req.url === '/api/targets') return send(200, { targets: [{ name: 'BENCH:2:TOP:P1:A', aims: [{ pointer: 'p1' }] }, { name: 'IVAR-A-H1-P1', aims: [] }] });
    if (req.url === '/api/point-at') return JSON.parse(body).target === 'BENCH:2:TOP:P1:A' ? send(200, { pointed: [] }) : send(409, { error: 'Target has no aims yet.' });
    send(404, { error: 'Not found' });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(r => server.close(r)));
  return { url: `http://127.0.0.1:${server.address().port}`, calls };
}

async function setup(t, env) {
  const store = new Store(':memory:');
  const server = createApp({ store, env: { STORAGE_ADMIN_KEY: 'admin-test-key', STORAGE_API_KEY: 'public-test-key', ...env } });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); store.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  return (path, options = {}) => fetch(base + path, { ...options, headers: { 'x-api-key': 'admin-test-key', ...options.headers } });
}

test('pointer link is off without a URL', async t => {
  const request = await setup(t, {});
  assert.deepEqual(await (await request('/api/manage/pointer')).json(), { enabled: false, available: false, locationIds: [] });
  assert.equal((await request('/api/manage/pointer/point-at', { method: 'POST', body: '{"locationId":"X"}' })).status, 503);
});

test('pointer link lists taught places and forwards point-at with its key', async t => {
  const fake = await fakePointer(t);
  const request = await setup(t, { POINTER_SERVICE_URL: fake.url + '/', POINTER_SERVICE_KEY: 'pointer-key' });
  assert.deepEqual(await (await request('/api/manage/pointer')).json(), { enabled: true, available: true, locationIds: ['BENCH:2:TOP:P1:A'] });
  assert.equal((await request('/api/manage/pointer', { headers: { 'x-api-key': 'public-test-key' } })).status, 401);
  const point = locationId => request('/api/manage/pointer/point-at', { method: 'POST', body: JSON.stringify({ locationId }) });
  assert.equal((await point('BENCH:2:TOP:P1:A')).status, 200);
  assert.equal((await point('IVAR-A-H1-P1')).status, 409);
  assert.equal((await point('')).status, 400);
  const forwarded = fake.calls.filter(c => c.url === '/api/point-at');
  assert.deepEqual(forwarded.map(c => [c.key, c.body.target]), [['pointer-key', 'BENCH:2:TOP:P1:A'], ['pointer-key', 'IVAR-A-H1-P1']]);
  assert.ok(forwarded.every(c => !('targets' in c.body)));
});

test('pointer link sends several places as a tour and keeps target for older services', async t => {
  const fake = await fakePointer(t);
  const request = await setup(t, { POINTER_SERVICE_URL: fake.url });
  const point = body => request('/api/manage/pointer/point-at', { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await point({ locationIds: ['BENCH:2:TOP:P1:A', 'IVAR-A-H1-P1', 'BENCH:2:TOP:P1:A'] })).status, 200);
  assert.equal((await point({ locationIds: ['BENCH:2:TOP:P1:A'] })).status, 200);
  for (const bad of [{ locationIds: [] }, { locationIds: 'X' }, { locationIds: ['X', ''] }, { locationIds: Array(21).fill('X') }]) assert.equal((await point(bad)).status, 400);
  assert.deepEqual(fake.calls.filter(c => c.url === '/api/point-at').map(c => c.body), [
    { target: 'BENCH:2:TOP:P1:A', targets: ['BENCH:2:TOP:P1:A', 'IVAR-A-H1-P1'] },
    { target: 'BENCH:2:TOP:P1:A' }]);
});

test('pointer link reports an unreachable service without failing', async t => {
  const request = await setup(t, { POINTER_SERVICE_URL: 'http://127.0.0.1:9' });
  assert.deepEqual(await (await request('/api/manage/pointer')).json(), { enabled: true, available: false, locationIds: [] });
  assert.equal((await request('/api/manage/pointer/point-at', { method: 'POST', body: '{"locationId":"X"}' })).status, 502);
});
