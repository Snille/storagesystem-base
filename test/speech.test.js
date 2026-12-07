import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createServer as createTcpServer } from 'node:net';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../src/server.js';
import { parseWyomingUrl } from '../src/speech.js';

// A stand-in Wyoming text-to-speech server. It answers one synthesize event
// with audio-start, two audio-chunk events (one with separate data bytes, as
// newer Wyoming versions send) and audio-stop.
async function fakeWyoming(t, { fail = false } = {}) {
  const requests = [];
  const server = createTcpServer(socket => {
    let text = '';
    socket.on('data', bytes => {
      text += bytes.toString('utf8');
      if (!text.includes('\n')) return;
      const event = JSON.parse(text.slice(0, text.indexOf('\n')));
      requests.push(event);
      if (event.type === 'describe') {
        // Newer Wyoming sends the info data as separate bytes after the header line.
        const info = Buffer.from(JSON.stringify({ tts: [{ name: 'fake', voices: [
          { name: 'stefan-sauk', languages: ['sv'] }, { name: 'ebba-busch', languages: ['sv'] }, { name: 'stefan-sauk' }] }] }));
        socket.end(Buffer.concat([Buffer.from(`${JSON.stringify({ type: 'info', data_length: info.length })}\n`), info]));
        return;
      }
      if (fail) { socket.write(`${JSON.stringify({ type: 'error', data: { text: 'no' } })}\n`); return; }
      const format = { rate: 22050, width: 2, channels: 1 };
      const data = Buffer.from(JSON.stringify(format));
      socket.write(`${JSON.stringify({ type: 'audio-start', data: format })}\n`);
      socket.write(Buffer.concat([Buffer.from(`${JSON.stringify({ type: 'audio-chunk', data: format, payload_length: 4 })}\n`), Buffer.from([1, 2, 3, 4])]));
      socket.write(Buffer.concat([Buffer.from(`${JSON.stringify({ type: 'audio-chunk', data_length: data.length, payload_length: 2 })}\n`), data, Buffer.from([5, 6])]));
      socket.end(`${JSON.stringify({ type: 'audio-stop' })}\n`);
    });
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  t.after(() => new Promise(r => server.close(r)));
  return { url: `tcp://127.0.0.1:${server.address().port}`, requests };
}

// A stand-in Home Assistant with three media players and the tts.speak action.
async function fakeHa(t) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = ''; for await (const chunk of req) body += chunk;
    calls.push({ method: req.method, url: req.url, authorization: req.headers.authorization, body: body ? JSON.parse(body) : null });
    const send = (status, value) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(value)); };
    if (req.headers.authorization !== 'Bearer ha-test-token') return send(401, { message: 'no' });
    if (req.url === '/api/states') return send(200, [
      { entity_id: 'media_player.workshop', state: 'idle', attributes: { friendly_name: 'Workshop' } },
      { entity_id: 'media_player.office', state: 'playing', attributes: { friendly_name: 'Office' } },
      { entity_id: 'media_player.gone', state: 'unavailable', attributes: {} },
      { entity_id: 'light.bench', state: 'on', attributes: {} }]);
    if (req.url === '/api/services/tts/speak') return send(200, []);
    send(404, {});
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
const post = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('read-aloud is off without configuration and needs management access', async t => {
  const request = await setup(t, {});
  assert.deepEqual(await (await request('/api/manage/speech')).json(), { browser: false, homeAssistant: false, available: true, players: [], voices: [], defaultVoice: '', speed: 1 });
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'browser' }))).status, 503);
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'media_player.workshop' }))).status, 503);
  assert.equal((await request('/api/manage/speech', { headers: { 'x-api-key': 'public-test-key' } })).status, 401);
});

test('the browser gets a WAV file made by the Wyoming server', async t => {
  const wyoming = await fakeWyoming(t);
  const request = await setup(t, { TTS_WYOMING_URL: wyoming.url, TTS_VOICE: 'lisa' });
  const view = await (await request('/api/manage/speech')).json();
  assert.equal(view.browser, true); assert.equal(view.defaultVoice, 'lisa');
  // Voices come from the server's describe/info, sorted and without duplicates.
  assert.deepEqual(view.voices, ['ebba-busch', 'stefan-sauk']);
  const response = await request('/api/manage/speech', post({ text: '  Lödkolv finns på   Bänk 3. ', player: 'browser' }));
  assert.equal(response.status, 200); assert.equal(response.headers.get('content-type'), 'audio/wav');
  const audio = Buffer.from(await response.arrayBuffer());
  assert.equal(audio.subarray(0, 4).toString(), 'RIFF'); assert.equal(audio.readUInt32LE(24), 22050);
  assert.equal(audio.readUInt32LE(40), 6); assert.deepEqual([...audio.subarray(44)], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(wyoming.requests.filter(r => r.type === 'synthesize'), [{ type: 'synthesize', data: { text: 'Lödkolv finns på Bänk 3.', voice: { name: 'lisa' } } }]);
  // A chosen voice is passed on; an unlisted one is refused before any synthesis.
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'browser', voice: 'stefan-sauk' }))).status, 200);
  assert.deepEqual(wyoming.requests.at(-1).data.voice, { name: 'stefan-sauk' });
  const before = wyoming.requests.length;
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'browser', voice: 'someone-else' }))).status, 400);
  assert.equal(wyoming.requests.length, before);
  assert.equal((await request('/api/manage/speech', post({ text: '', player: 'browser' }))).status, 400);
  assert.equal((await request('/api/manage/speech', post({ text: 'x'.repeat(601), player: 'browser' }))).status, 400);
});

test('a Wyoming error becomes a safe 502', async t => {
  const wyoming = await fakeWyoming(t, { fail: true });
  const request = await setup(t, { TTS_WYOMING_URL: wyoming.url });
  const response = await request('/api/manage/speech', post({ text: 'Hej', player: 'browser' }));
  assert.equal(response.status, 502); assert.match((await response.json()).error, /refused/);
});

test('Home Assistant players are listed and speak through tts.speak with the token kept on the server', async t => {
  const ha = await fakeHa(t);
  const request = await setup(t, { HA_URL: `${ha.url}/`, HA_TOKEN: 'ha-test-token', HA_TTS_ENTITY: 'tts.tts_serve' });
  const view = await (await request('/api/manage/speech')).json();
  assert.deepEqual(view, { browser: false, homeAssistant: true, available: true,
    players: [{ id: 'media_player.office', name: 'Office' }, { id: 'media_player.workshop', name: 'Workshop' }], voices: [], defaultVoice: '', speed: 1 });
  assert.ok(!JSON.stringify(view).includes('ha-test-token'));
  const response = await request('/api/manage/speech', post({ text: 'Hej', player: 'media_player.workshop' }));
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(ha.calls.at(-1), { method: 'POST', url: '/api/services/tts/speak', authorization: 'Bearer ha-test-token',
    body: { entity_id: 'tts.tts_serve', media_player_entity_id: 'media_player.workshop', message: 'Hej', cache: false } });
  // Only listed players can be used.
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'media_player.gone' }))).status, 400);
  assert.equal((await request('/api/manage/speech', post({ text: 'Hej', player: 'light.bench' }))).status, 400);
});

test('HA_MEDIA_PLAYERS limits the list and a wrong token shows no players', async t => {
  const ha = await fakeHa(t);
  let request = await setup(t, { HA_URL: ha.url, HA_TOKEN: 'ha-test-token', HA_TTS_ENTITY: 'tts.piper', HA_MEDIA_PLAYERS: 'media_player.workshop' });
  assert.deepEqual((await (await request('/api/manage/speech')).json()).players, [{ id: 'media_player.workshop', name: 'Workshop' }]);
  request = await setup(t, { HA_URL: ha.url, HA_TOKEN: 'wrong', HA_TTS_ENTITY: 'tts.piper' });
  const view = await (await request('/api/manage/speech')).json();
  assert.equal(view.available, false); assert.deepEqual(view.players, []);
});

test('the Wyoming address is checked', () => {
  assert.deepEqual(parseWyomingUrl('tcp://10.0.0.48:10200'), { host: '10.0.0.48', port: 10200 });
  assert.deepEqual(parseWyomingUrl('tts-host:10200'), { host: 'tts-host', port: 10200 });
  assert.equal(parseWyomingUrl(''), null);
  assert.throws(() => parseWyomingUrl('http://10.0.0.48'));
  assert.throws(() => parseWyomingUrl('tcp://host:99999'));
});

test('a saved speed is sent to the Wyoming bridge as a [fart:x] tag', async t => {
  const wyoming = await fakeWyoming(t);
  const request = await setup(t, { TTS_WYOMING_URL: wyoming.url });
  assert.equal((await (await request('/api/manage/speech')).json()).speed, 1);
  // Speed 1.0 sends the text unchanged.
  await request('/api/manage/speech', post({ text: 'Hej', player: 'browser' }));
  const put = body => ({ ...post(body), method: 'PUT' });
  for (const speed of [0.4, 2.1, '0.9', null]) assert.equal((await request('/api/manage/speech/settings', put({ speed }))).status, 400, String(speed));
  assert.deepEqual(await (await request('/api/manage/speech/settings', put({ speed: 0.85 }))).json(), { speed: 0.85 });
  assert.equal((await (await request('/api/manage/speech')).json()).speed, 0.85);
  await request('/api/manage/speech', post({ text: 'Hej', player: 'browser' }));
  assert.deepEqual(wyoming.requests.filter(r => r.type === 'synthesize').map(r => r.data.text), ['Hej', '[fart:0.85] Hej']);
  assert.equal((await request('/api/manage/speech/settings', { ...put({ speed: 1 }), headers: { 'content-type': 'application/json', 'x-api-key': 'public-test-key' } })).status, 401);
});
