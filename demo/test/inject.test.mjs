import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendCss, imageLabel, injectHome, parseProbe, widenCsp } from '../lib/inject.mjs';

const PROBE = 'file  x.heic\nsize           2048x1536\ngrid           3 rows x 4 columns of 512x512\n';

test('parseProbe reads size and tiles; no grid line is one tile', () => {
  assert.deepEqual(parseProbe(PROBE, 'x'), { width: 2048, height: 1536, tiles: 12 });
  assert.deepEqual(parseProbe('size           64x48\n', 'y'), { width: 64, height: 48, tiles: 1 });
  assert.throws(() => parseProbe('brand heic\n', 'z'), /z: no "size" line/);
});

test('imageLabel', () => {
  assert.equal(imageLabel({ width: 2048, height: 1536, tiles: 12 }), '2048×1536, 12 tiles');
  assert.equal(imageLabel({ width: 64, height: 64, tiles: 1 }), '64×64, 1 tile');
});

const PAGE = '<html><head><style>a{}</style></head><body><main><section class="hero"></section>'
  + '<section class="stats" aria-label="x"><div></div></section><section class="chart"></section></main></body></html>';

test('injectHome: live section right after the stat cards, dialog in main, boot script last', () => {
  const out = injectHome(PAGE, { live: '<LIVE>', dialog: '<DIALOG>', boot: 'BOOT()' });
  assert.ok(out.indexOf('</section>\n<LIVE><section class="chart">') > out.indexOf('class="stats"'));
  assert.ok(out.includes('<DIALOG>\n</main>'));
  assert.ok(out.includes('<script type="module">BOOT()</script>\n</body>'));
});

test('injectHome refuses a page without stat cards', () => {
  assert.throws(() => injectHome('<main></main></body>', { live: '', dialog: '', boot: '' }), /no stat cards/);
});

test('appendCss appends to the one inline stylesheet and returns its text', () => {
  const { html, style } = appendCss(PAGE, '.x{color:red}');
  assert.equal(style, 'a{}\n.x{color:red}');
  assert.ok(html.includes('<style>a{}\n.x{color:red}</style>'));
  assert.throws(() => appendCss('<p></p>', 'x'), /no inline <style>/);
});

const HEADERS = `/*
  Content-Security-Policy: default-src 'none'; script-src 'sha256-THEME'; style-src 'sha256-OLD'; img-src 'self'; connect-src 'self'; base-uri 'none'
  X-Frame-Options: DENY
`;

test('widenCsp adds exactly self, the boot hash, wasm-unsafe-eval and worker-src', () => {
  const out = widenCsp(HEADERS, { styleHash: 'NEW', bootHash: 'BOOT' });
  const csp = /Content-Security-Policy: (.*)/.exec(out)[1];
  assert.equal(csp, "default-src 'none'; script-src 'self' 'sha256-THEME' 'sha256-BOOT' 'wasm-unsafe-eval'; "
    + "style-src 'sha256-NEW'; img-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'");
  assert.ok(!/'unsafe-inline'|'unsafe-eval'/.test(csp));
  assert.ok(out.includes('X-Frame-Options: DENY'));
});

test('widenCsp fails on headers without a CSP or without script-src', () => {
  assert.throws(() => widenCsp('/*\n  X: y\n', { styleHash: 'a', bootHash: 'b' }), /no Content-Security-Policy/);
  assert.throws(() => widenCsp("/*\n  Content-Security-Policy: style-src 'x'; connect-src 'self'\n", { styleHash: 'a', bootHash: 'b' }), /no script-src/);
});
