import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

// The web interface uses Snille's WebUI Kit, copied into web/kit/ by the kit's tools/copy_kit.py.
const web = new URL('../web/', import.meta.url);
const read = name => readFileSync(new URL(name, web), 'utf8');
const html = read('index.html');
const sprite = read('kit/icons.js');
const scripts = readdirSync(web).filter(file => file.endsWith('.js')).map(read);

test("the page loads Snille's WebUI Kit before the app's own stylesheet", () => {
  assert.match(html, /<html lang="en" data-skin="snille">/);
  assert.match(html, /<script src="\/kit\/snille-theme\.js"><\/script>/);
  assert.match(html, /<script src="\/kit\/icons\.js"><\/script>/);
  assert.ok(html.indexOf('/kit/snille.css') > 0 && html.indexOf('/kit/snille.css') < html.indexOf('/style.css'));
  assert.match(read('kit/VERSION'), /^\d+\.\d+\.\d+\s*$/);
});

test("the favicons are the kit's Storage System icons", () => {
  assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="48x48">/);
  assert.match(html, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml">/);
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png">/);
  assert.match(read('favicon.svg'), /<svg [^>]*viewBox="0 0 32 32"/);
});

// A missing icon draws nothing and raises no error, so every name used must be in the sprite.
test("every icon the page uses is in the kit's sprite", () => {
  const used = new Set();
  for (const text of [html, ...scripts]) {
    for (const m of text.matchAll(/#lucide-([a-z0-9-]+)/g)) used.add(m[1]);
    for (const m of text.matchAll(/\bicon\('([a-z0-9-]+)'/g)) used.add(m[1]);
  }
  assert.ok(used.size > 5);
  assert.deepEqual([...used].filter(name => !sprite.includes(`id=\\"lucide-${name}\\"`)), []);
});

test("the app's stylesheet leaves colours to the kit", () => {
  const css = read('style.css');
  assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i, 'use a kit token such as var(--accent) instead of a hex colour');
  assert.doesNotMatch(css, /var\(--(text|field)\)/, 'the kit names text colour --ink and the second panel --panel-2');
});

test('icons are drawn with the kit, not with symbol characters', () => {
  const symbols = /[▦◎◐✓✕↻◀▶]/u;
  for (const text of [html, ...scripts]) assert.doesNotMatch(text, symbols);
});
