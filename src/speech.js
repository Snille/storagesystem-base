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
// handle(type, data, payload) returns undefined to keep reading, or { value } / { error } to stop.
function wyomingExchange({ host, port }, event, handle, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = connect({ host, port });
    let buffer = Buffer.alloc(0), done = false;
    const invalid = () => new InputError('The text-to-speech service returned an invalid response.', 502);
    const finish = (error, value) => {
      if (done) return; done = true; socket.destroy();
      error ? reject(error) : resolve(value);
    };
    socket.setTimeout(timeoutMs, () => finish(new InputError('The text-to-speech service did not answer.', 502)));
    socket.on('error', () => finish(new InputError('The text-to-speech service did not answer.', 502)));
    socket.on('close', () => finish(new InputError('The text-to-speech service closed the connection.', 502)));
    socket.on('connect', () => socket.write(`${JSON.stringify(event)}\n`));
    socket.on('data', bytes => {
      buffer = Buffer.concat([buffer, bytes]);
      if (buffer.length > MAX_AUDIO + 65536) return finish(new InputError('The spoken answer is too long.', 502));
      while (!done) {
        const end = buffer.indexOf(10);
        if (end < 0) return;
        let header;
        try { header = JSON.parse(buffer.subarray(0, end).toString('utf8')); } catch { return finish(invalid()); }
        const dataLength = Number(header.data_length) || 0, payloadLength = Number(header.payload_length) || 0;
        if (buffer.length < end + 1 + dataLength + payloadLength) return;
        let data = header.data || {};
        if (dataLength) {
          try { data = { ...data, ...JSON.parse(buffer.subarray(end + 1, end + 1 + dataLength).toString('utf8')) }; } catch { return finish(invalid()); }
        }
        const payload = buffer.subarray(end + 1 + dataLength, end + 1 + dataLength + payloadLength);
        buffer = buffer.subarray(end + 1 + dataLength + payloadLength);
        let outcome;
        try { outcome = handle(header.type, data, payload); } catch (error) { return finish(error instanceof InputError ? error : invalid()); }
        if (outcome) return outcome.error ? finish(outcome.error) : finish(null, outcome.value);
      }
    });
  });
}

export function wyomingSynthesize(target, text, voice, timeoutMs) {
  let format = null, size = 0;
  const chunks = [];
  const invalid = () => ({ error: new InputError('The text-to-speech service returned an invalid response.', 502) });
  return wyomingExchange(target, { type: 'synthesize', data: { text, ...(voice ? { voice: { name: voice } } : {}) } }, (type, data, payload) => {
    if (type === 'error') return { error: new InputError('The text-to-speech service refused the text.', 502) };
    if (type === 'audio-start' || (type === 'audio-chunk' && !format)) {
      format = { rate: Number(data.rate), width: Number(data.width), channels: Number(data.channels) };
      if (![format.rate, format.width, format.channels].every(n => Number.isInteger(n) && n > 0)) return invalid();
    }
    if (type === 'audio-chunk') {
      size += payload.length;
      if (size > MAX_AUDIO) return { error: new InputError('The spoken answer is too long.', 502) };
      chunks.push(Buffer.from(payload));
    }
    if (type === 'audio-stop') {
      if (!format || !size) return { error: new InputError('The text-to-speech service returned no audio.', 502) };
      return { value: wav(Buffer.concat(chunks), format) };
    }
  }, timeoutMs);
}

// The voices the Wyoming server offers, from its describe/info exchange.
export function wyomingVoices(target, timeoutMs) {
  return wyomingExchange(target, { type: 'describe' }, (type, data) => {
    if (type !== 'info') return undefined;
    const voices = [];
    for (const program of Array.isArray(data.tts) ? data.tts : []) {
      for (const voice of Array.isArray(program?.voices) ? program.voices : []) {
        const name = typeof voice?.name === 'string' ? voice.name.trim() : '';
        if (name && name.length <= 120 && !voices.some(item => item.name === name)) {
          voices.push({ name, description: String(voice.description || '').slice(0, 200),
            languages: (Array.isArray(voice.languages) ? voice.languages : []).filter(l => typeof l === 'string').slice(0, 10) });
        }
      }
    }
    return { value: voices.sort((x, y) => x.name.localeCompare(y.name)).slice(0, 200) };
  }, timeoutMs);
}

// The read-aloud speed, saved in the app settings. 1.0 is the voice's own speed.
export const DEFAULT_SPEED = 1;
export function speechSpeed(settings) {
  const speed = settings?.speech?.speed;
  return typeof speed === 'number' && speed >= 0.5 && speed <= 2 ? speed : DEFAULT_SPEED;
}
// wyoming-tts-serve reads a [fart:x] tag as the speed of the text after it. At 1.0 no tag is
// sent, so the audio stays untouched.
export function withSpeed(text, speed) {
  return speed === DEFAULT_SPEED ? text : `[fart:${Number(speed.toFixed(2))}] ${text}`;
}

export class SpeechLink {
  constructor(env = process.env, { timeoutMs = 20000, speed = () => DEFAULT_SPEED } = {}) {
    this.wyoming = parseWyomingUrl(env.TTS_WYOMING_URL);
    this.voice = (env.TTS_VOICE || '').trim();
    this.haUrl = (env.HA_URL || '').trim().replace(/\/+$/, '');
    this.haToken = (env.HA_TOKEN || '').trim();
    this.haTts = (env.HA_TTS_ENTITY || '').trim();
    this.allowedPlayers = (env.HA_MEDIA_PLAYERS || '').split(',').map(id => id.trim()).filter(Boolean);
    this.timeoutMs = timeoutMs; this.cache = null; this.speed = speed;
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
  // Where an answer can be read aloud, and the browser voices. A short cache keeps searching cheap.
  async view() {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const players = [];
    let available = true, voices = [];
    if (this.wyoming) {
      try { voices = await wyomingVoices(this.wyoming, Math.min(this.timeoutMs, 5000)); } catch { voices = []; }
    }
    if (this.haEnabled) {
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
    const value = { browser: Boolean(this.wyoming), homeAssistant: this.haEnabled, available, players,
      voices: voices.map(voice => voice.name), defaultVoice: this.voice };
    if (this.wyoming || this.haEnabled) this.cache = { at: Date.now(), value };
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
      // A chosen voice must be one the server lists; empty means TTS_VOICE or the server default.
      const voice = typeof input?.voice === 'string' ? input.voice.trim() : '';
      if (voice && !(await this.view()).voices.includes(voice)) throw new InputError('Choose a listed voice.');
      // The speed tag is for the Wyoming bridge only; a Home Assistant TTS engine could read it aloud.
      return wyomingSynthesize(this.wyoming, withSpeed(text, this.speed()), voice || this.voice, this.timeoutMs);
    }
    if (!this.haEnabled) throw new InputError('Home Assistant players are not configured.', 503);
    if (!(await this.view()).players.some(item => item.id === player)) throw new InputError('Choose a listed player.');
    await this.ha('/api/services/tts/speak', { entity_id: this.haTts, media_player_entity_id: player, message: text, cache: false });
    return null;
  }
}
