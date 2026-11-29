// Optional read-aloud of a search answer. Two independent paths:
// - the browser gets a WAV file made by a Wyoming text-to-speech server
//   (for example wyoming-tts-serve or Piper), with no credentials;
// - a Home Assistant media player speaks through HA's tts.speak action.
// The browser never talks to either service; the HA token stays on the server.
import { connect } from 'node:net';
import { InputError } from './validation.js';

const CACHE_MS = 30000;
const MAX_TEXT = 600;
const MAX_AUDIO = 16 * 1024 * 1024;

export function parseWyomingUrl(value) {
  const text = (value || '').trim();
  if (!text) return null;
  const match = text.match(/^(?:tcp:\/\/)?(\[[^\]]+\]|[^:/\s]+):(\d{1,5})\/?$/i);
  const port = Number(match?.[2]);
  if (!match || port < 1 || port > 65535) throw new Error('TTS_WYOMING_URL must look like tcp://host:10200.');
  return { host: match[1].replace(/^\[|\]$/g, ''), port };
}

// A WAV header around raw PCM from Wyoming audio-chunk events.
export function wav(pcm, { rate, width, channels }) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * width * channels, 28); header.writeUInt16LE(width * channels, 32);
  header.writeUInt16LE(width * 8, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

// Wyoming events are a JSON header line, then optional data and payload bytes.
export function wyomingSynthesize({ host, port }, text, voice, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    let buffer = Buffer.alloc(0), format = null, size = 0, done = false;
    const chunks = [];
    const finish = (error, value) => {
      if (done) return; done = true; socket.destroy();
      error ? reject(error) : resolve(value);
    };
    socket.setTimeout(timeoutMs, () => finish(new InputError('The text-to-speech service did not answer.', 502)));
    socket.on('error', () => finish(new InputError('The text-to-speech service did not answer.', 502)));
    socket.on('close', () => finish(new InputError('The text-to-speech service closed the connection.', 502)));
    socket.on('connect', () => {
      const data = { text, ...(voice ? { voice: { name: voice } } : {}) };
      socket.write(`${JSON.stringify({ type: 'synthesize', data })}\n`);
    });
    socket.on('data', bytes => {
      buffer = Buffer.concat([buffer, bytes]);
      while (!done) {
        const end = buffer.indexOf(10);
        if (end < 0) return;
        let header;
        try { header = JSON.parse(buffer.subarray(0, end).toString('utf8')); }
        catch { return finish(new InputError('The text-to-speech service returned an invalid response.', 502)); }
        const dataLength = Number(header.data_length) || 0, payloadLength = Number(header.payload_length) || 0;
        if (buffer.length < end + 1 + dataLength + payloadLength) return;
        let data = header.data || {};
        if (dataLength) {
          try { data = { ...data, ...JSON.parse(buffer.subarray(end + 1, end + 1 + dataLength).toString('utf8')) }; }
          catch { return finish(new InputError('The text-to-speech service returned an invalid response.', 502)); }
        }
        const payload = buffer.subarray(end + 1 + dataLength, end + 1 + dataLength + payloadLength);
        buffer = buffer.subarray(end + 1 + dataLength + payloadLength);
        if (header.type === 'error') return finish(new InputError('The text-to-speech service refused the text.', 502));
        if (header.type === 'audio-start' || (header.type === 'audio-chunk' && !format)) {
          format = { rate: Number(data.rate), width: Number(data.width), channels: Number(data.channels) };
          if (![format.rate, format.width, format.channels].every(n => Number.isInteger(n) && n > 0)) return finish(new InputError('The text-to-speech service returned an invalid response.', 502));
        }
        if (header.type === 'audio-chunk') {
          size += payload.length;
          if (size > MAX_AUDIO) return finish(new InputError('The spoken answer is too long.', 502));
          chunks.push(Buffer.from(payload));
        }
        if (header.type === 'audio-stop') {
          if (!format || !size) return finish(new InputError('The text-to-speech service returned no audio.', 502));
          return finish(null, wav(Buffer.concat(chunks), format));
        }
      }
    });
  });
}

export class SpeechLink {
  constructor(env = process.env, { timeoutMs = 20000 } = {}) {
    this.wyoming = parseWyomingUrl(env.TTS_WYOMING_URL);
    this.voice = (env.TTS_VOICE || '').trim();
    this.haUrl = (env.HA_URL || '').trim().replace(/\/+$/, '');
    this.haToken = (env.HA_TOKEN || '').trim();
    this.haTts = (env.HA_TTS_ENTITY || '').trim();
    this.allowedPlayers = (env.HA_MEDIA_PLAYERS || '').split(',').map(id => id.trim()).filter(Boolean);
    this.timeoutMs = timeoutMs; this.cache = null;
  }
  get haEnabled() { return Boolean(this.haUrl && this.haToken && this.haTts); }
  async ha(path, body) {
    let response;
    try {
      response = await fetch(this.haUrl + path, { method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs),
        headers: { authorization: `Bearer ${this.haToken}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new InputError('Home Assistant did not answer.', 502); }
    if ([401, 403].includes(response.status)) throw new InputError('Home Assistant rejected the token.', 502);
    if (!response.ok) throw new InputError('Home Assistant refused the request.', 502);
    try { return JSON.parse(await response.text() || 'null'); } catch { throw new InputError('Home Assistant returned an invalid response.', 502); }
  }
  // Where an answer can be read aloud. A short cache keeps searching cheap.
  async view() {
    const players = [];
    let available = true;
    if (this.haEnabled) {
      if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
      try {
        const states = await this.ha('/api/states');
        for (const state of Array.isArray(states) ? states : []) {
          const id = state?.entity_id;
          if (typeof id !== 'string' || !id.startsWith('media_player.') || state.state === 'unavailable') continue;
          if (this.allowedPlayers.length && !this.allowedPlayers.includes(id)) continue;
          players.push({ id, name: String(state.attributes?.friendly_name || id).slice(0, 120) });
        }
        players.sort((a, b) => a.name.localeCompare(b.name));
      } catch { available = false; }
    }
    const value = { browser: Boolean(this.wyoming), homeAssistant: this.haEnabled, available, players };
    if (this.haEnabled) this.cache = { at: Date.now(), value };
    return value;
  }
  // Returns WAV bytes for the browser, or null once a media player was told to speak.
  async speak(input) {
    const text = typeof input?.text === 'string' ? input.text.replace(/\s+/g, ' ').trim() : '';
    const player = typeof input?.player === 'string' ? input.player.trim() : '';
    if (!text) throw new InputError('Text is required.');
    if (text.length > MAX_TEXT) throw new InputError('The text is too long to read aloud.');
    if (player === 'browser') {
      if (!this.wyoming) throw new InputError('Reading aloud in the browser is not configured.', 503);
      return wyomingSynthesize(this.wyoming, text, this.voice, this.timeoutMs);
    }
    if (!this.haEnabled) throw new InputError('Home Assistant players are not configured.', 503);
    if (!(await this.view()).players.some(item => item.id === player)) throw new InputError('Choose a listed player.');
    await this.ha('/api/services/tts/speak', { entity_id: this.haTts, media_player_entity_id: player, message: text, cache: false });
    return null;
  }
}
