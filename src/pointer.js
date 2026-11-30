// Optional link to Pointer Service, which shows a storage place with a laser pointer.
// The browser never talks to Pointer Service: it refuses other origins, and its key stays here.
import { InputError } from './validation.js';

const CACHE_MS = 30000;

export class PointerLink {
  constructor(env = process.env, { timeoutMs = 8000 } = {}) {
    this.url = (env.POINTER_SERVICE_URL || '').trim().replace(/\/+$/, '');
    this.key = (env.POINTER_SERVICE_KEY || '').trim();
    this.timeoutMs = timeoutMs; this.cache = null;
  }
  get enabled() { return Boolean(this.url); }
  async request(path, body) {
    let response;
    try {
      response = await fetch(this.url + path, { method: body === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(this.timeoutMs),
        headers: { ...(this.key ? { 'x-api-key': this.key } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch { throw new InputError('The pointer service did not answer.', 502); }
    let data; try { data = JSON.parse(await response.text()); } catch { throw new InputError('The pointer service returned an invalid response.', 502); }
    if (response.ok) return data;
    if ([401, 403].includes(response.status)) throw new InputError('The pointer service rejected the key.', 502);
    throw new InputError(typeof data.error === 'string' ? data.error : 'The pointer service refused the request.', [404, 409, 503].includes(response.status) ? response.status : 502);
  }
  // Location IDs that have at least one taught aim. A short cache keeps search typing cheap.
  async view() {
    if (!this.enabled) return { enabled: false, available: false, locationIds: [] };
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    let value;
    try {
      const { targets } = await this.request('/api/targets');
      value = { enabled: true, available: true, locationIds: targets.filter(t => t.aims?.length).map(t => t.name) };
    } catch { value = { enabled: true, available: false, locationIds: [] }; }
    this.cache = { at: Date.now(), value };
    return value;
  }
  // One place, or several (locationIds) that Pointer Service shows in turn and ends on the first.
  // `target` is sent too, so a Pointer Service before 0.4.0 still points at the first place.
  async pointAt(input) {
    if (!this.enabled) throw new InputError('The pointer service is not configured.', 503);
    const clean = value => typeof value === 'string' ? value.trim() : '';
    const many = input?.locationIds;
    if (many !== undefined && (!Array.isArray(many) || !many.length || many.length > 20)) throw new InputError('locationIds must be a list of 1 to 20 place IDs.');
    const ids = [...new Set((many ?? [input?.locationId]).map(clean))];
    if (ids.some(id => !id || id.length > 200)) throw new InputError('locationId is required.');
    return this.request('/api/point-at', ids.length > 1 ? { target: ids[0], targets: ids } : { target: ids[0] });
  }
}
