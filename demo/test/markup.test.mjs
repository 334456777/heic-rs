import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bootScript, dialogHtml, liveSectionHtml } from '../lib/markup.mjs';

const competitor = JSON.parse(readFileSync(new URL('../competitor.json', import.meta.url), 'utf8'));
const spec = {
  competitor,
  heicRsVersion: '9.9.9',
  images: [{ url: '/demo/a.heic', label: '2×2, 1 tile' }, { url: '/demo/b.heic', label: '4×4, 4 tiles' }],
  hero: { url: '/demo/a.heic', poster: '/demo/a.avif', width: 4, height: 3, alt: 'alt <text>',
    posterCaption: 'poster', description: 'desc', demoNote: 'note' },
};

test('the dialog is labelled by its own heading and described by the conditions', () => {
  const html = dialogHtml(spec);
  assert.match(html, /<dialog id="speed-demo"[^>]* role="dialog"/);
  assert.match(html, /aria-labelledby="speed-demo-h"/);
  assert.match(html, /<h2 class="h" id="speed-demo-h">Live speed demo<\/h2>/);
  assert.match(html, /aria-describedby="speed-demo-how"/);
  assert.match(html, /id="speed-demo-how">[^<]*measured on your device, one at a time, same file/);
});

test('the competitor is named with its version, on the left, with its licence and source in the footer', () => {
  const html = dialogHtml(spec);
  const left = html.indexOf(`data-decoder="${competitor.name}"`);
  const right = html.indexOf('data-decoder="heic-rs"');
  assert.ok(left !== -1 && left < right, 'competitor pane comes first');
  assert.ok(html.includes(`data-label="${competitor.name} ${competitor.version}"`));
  assert.ok(html.includes('data-label="heic-rs 9.9.9"'));
  assert.ok(html.includes(`under ${competitor.license}`));
  assert.ok(html.includes(`href="/demo/${competitor.licenseServedAs}"`));
  assert.ok(html.includes(`href="${competitor.source}"`));
});

test('each pane shows download + start-up, first decode and the warm median', () => {
  const html = dialogHtml(spec);
  for (const f of ['start', 'first', 'median', 'n']) assert.equal(html.split(`data-f="${f}"`).length - 1, 2, f);
  assert.equal(html.split('download + start-up').length - 1, 2);
});

test('one radio per image, the first checked', () => {
  const html = dialogHtml(spec);
  assert.match(html, /value="\/demo\/a\.heic" checked/);
  assert.match(html, /value="\/demo\/b\.heic">/);
});

test('the live section escapes text and sizes the poster to the image', () => {
  const html = liveSectionHtml(spec);
  assert.ok(html.includes('alt="alt &lt;text&gt;"'));
  assert.ok(html.includes('width="4" height="3"'));
  assert.ok(html.includes('data-heic="/demo/a.heic"'));
});

test('the boot script imports the dialog only inside the click handler, the hero only after load', () => {
  const boot = bootScript();
  const click = boot.indexOf("addEventListener('click',");
  assert.ok(click !== -1 && boot.indexOf("import('/demo/modal.mjs')") > click);
  assert.equal(boot.split('import(').length - 1, 2);
  assert.match(boot, /addEventListener\('load',go/);
  assert.ok(!/fetch|Worker|wasm/.test(boot), 'nothing is fetched from the boot script itself');
});
