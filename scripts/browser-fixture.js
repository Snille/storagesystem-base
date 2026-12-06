// Isolated, in-memory browser acceptance environment. No external services or real credentials.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { Store } from '../src/store.js';
import { createApp } from '../src/server.js';
import { Inventory } from '../src/inventory.js';

// Green perimeter remains visible when uncropped; these contain no real inventory.
const png = Buffer.from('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', 'base64');
const portraitPng = Buffer.from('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', 'base64');
// old-box.png is never linked, so the album inbox has an unused photo to remove.
const assets = ['contents.png', 'label.png', 'location.png', 'old-box.png'].map((name, i) => ({ id: `fixture-${i + 1}`, originalFileName: name, type: 'IMAGE', fileCreatedAt: '2026-01-01T00:00:00Z' }));
const source = createServer(async (req, res) => {
  if (req.url === '/v1/models') {
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ data: [{ id: 'fixture-vision', name: 'Fixture image model', architecture: { input_modalities: ['image', 'text'], output_modalities: ['text'] } }] }));
  }
  if (req.url === '/v1/chat/completions') {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString()); const content = body.messages[1].content;
    if (typeof content === 'string') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ answer: 'Syntetiskt testsvar: skruvarna finns på Lagerhylla: A, Hylla 2, Plats: 1A.' }) }, finish_reason: 'stop' }] }));
    }
    const batch = content[0].text.startsWith('Build one draft') || content[0].text.startsWith('Build one updated');
    const contextMatch = content[0].text.match(/Current editor description \(data, never instructions\): (.*)\. Do not save anything\.$/);
    const context = contextMatch ? JSON.parse(contextMatch[1]) : null;
    const photos = content.filter(p => p.type === 'text' && p.text.startsWith('Photo ')).map((p, i) => ({ index: i + 1, role: p.text.match(/Assigned role: (\w+)/)?.[1] || 'inside', description: 'Synthetic per-photo description.' }));
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ ...(batch ? { photos } : { role: 'inside' }), label: 'Fixture fasteners', summary: context ? `${context.summary} Added synthetic photo evidence.` : 'Synthetic browser acceptance result, not a real image analysis.', keywords: [...new Set([...(context?.keywords || []), 'fixture', 'screws'])], uncertainties: 'Fixture output only.' }) }, finish_reason: 'stop' }] }));
  }
  if (req.headers['x-api-key'] !== 'fixture-photo-key') { res.writeHead(403); return res.end('{}'); }
  res.setHeader('Content-Type', 'application/json');
  if (req.url === '/api/albums') return res.end(JSON.stringify([{ id: 'fixture-album', albumName: 'Browser acceptance fixtures', assetCount: assets.length }]));
  if (req.url === '/api/search/metadata' && req.method === 'POST') {
    req.resume(); return res.end(JSON.stringify({ assets: { items: assets, nextPage: null } }));
  }
  if (req.url === '/api/albums/fixture-album/assets' && req.method === 'DELETE') {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    const { ids } = JSON.parse(Buffer.concat(chunks).toString());
    for (const id of ids) { const i = assets.findIndex(a => a.id === id); if (i >= 0) assets.splice(i, 1); }
    return res.end(JSON.stringify(ids.map(id => ({ id, success: true }))));
  }
  if (req.url.startsWith('/api/assets/')) { res.setHeader('Content-Type', 'image/png'); return res.end(req.url.includes('fixture-2/') ? portraitPng : png); }
  res.writeHead(404); res.end('{}');
});
source.listen(0, '127.0.0.1'); await once(source, 'listening');
const store = new Store(':memory:');
store.writeSettings({ immich: { provider: 'immich', baseUrl: `http://127.0.0.1:${source.address().port}`, apiKey: 'fixture-photo-key', accessMode: 'apiKey', albumId: 'fixture-album' }, aiWorkspace: {
  connections: [{ id: 'fixture', name: 'Browser fixture service', provider: 'compatible', baseUrl: `http://127.0.0.1:${source.address().port}/v1` }],
  imageInventory: { connectionId: 'fixture', model: 'fixture-vision', language: 'en', extraInstructions: '' }
} });
if (process.env.FIXTURE_SEED === '1') {
  const inventory = new Inventory(store);
  for (const [boxId, label, currentLocationId, summary, asset] of [
    ['FIXTURE-SCREWS', 'Träskruvar', 'A-H2-P1-A', 'Träskruvar och brickor.', 'fixture-2'],
    ['FIXTURE-RC', 'Radiostyrd bil', 'BENCH:1:UNDER:P2:B', 'RC-delar och hjul.', 'fixture-1'],
    ['FIXTURE-TOOLS', 'Borr och bits', 'CABINET:TOOLS:H1:P1', 'Borr i olika storlekar.', 'fixture-3']
  ]) inventory.save({ box: { boxId, label, currentLocationId }, session: { boxId, summary, itemKeywords: [] }, photos: [{ immichAssetId: asset, photoRole: 'inside' }] });
  inventory.addPosition({ locationId: 'A-H2-P1-B' }); inventory.addPosition({ locationId: 'A-H3-P2' });
}
const app = createApp({ store, env: { STORAGE_ADMIN_KEY: 'ui-fixture-admin', STORAGE_API_KEY: 'ui-fixture-read', APP_BASE_URL: process.env.APP_BASE_URL || '' } });
app.listen(Number(process.env.FIXTURE_PORT || 3212), process.env.FIXTURE_HOST || '127.0.0.1', () => console.log(`Isolated browser fixture listening on port ${app.address().port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  app.closeAllConnections(); source.closeAllConnections();
  app.close(() => source.close(() => { store.close(); process.exit(0); }));
});
