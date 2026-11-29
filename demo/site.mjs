// The site build: site/build.mjs (the shared Refreshed Software template, unmodified), then the
// live hero and speed demo on top (lib/inject.mjs). GeoHarness runs this as its build command.
// Needs demo/.build/ from demo/prepare.sh. This file does the I/O; lib/ decides.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendCss, imageLabel, injectHome, parseProbe, widenCsp } from './lib/inject.mjs';
import { DEMO_CSS, bootScript, dialogHtml, liveSectionHtml } from './lib/markup.mjs';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'site/dist');
const built = join(import.meta.dirname, '.build');
const HERO = 'photo-2048';
const IMAGES = ['photo-2048', 'checker-1024'];
const SERVED = {
  'hero.mjs': 'demo/hero.mjs', 'modal.mjs': 'demo/modal.mjs',
  'worker-heic-rs.mjs': 'demo/worker-heic-rs.mjs', 'worker-libheif.mjs': 'demo/worker-libheif.mjs',
  'lib/protocol.mjs': 'demo/lib/protocol.mjs', 'lib/runner.mjs': 'demo/lib/runner.mjs',
  'lib/stats.mjs': 'demo/lib/stats.mjs', 'lib/spawn.mjs': 'demo/lib/spawn.mjs',
  ...Object.fromEntries(IMAGES.map((i) => [`${i}.heic`, `tests/fixtures/${i}.heic`])),
};

const need = (file) => {
  if (!existsSync(join(built, file))) throw new Error(`demo/.build/${file}: missing; run demo/prepare.sh first`);
  return join(built, file);
};
const competitor = JSON.parse(readFileSync(join(root, 'demo/competitor.json'), 'utf8'));
const BUILT = ['heic_rs_wasm.js', 'heic_rs_wasm_bg.wasm', `${HERO}.avif`, competitor.servedAs, competitor.licenseServedAs];
const { build } = JSON.parse(readFileSync(need('build.json'), 'utf8'));
if (build !== 'simd') throw new Error(`demo/.build holds the ${build} build; the site serves simd (bench/browser/README.md)`);
const probes = Object.fromEntries(IMAGES.map((i) => [i, parseProbe(readFileSync(need(`${i}.probe.txt`), 'utf8'), i)]));
const heicRsVersion = /^version = "(.+)"$/m.exec(readFileSync(join(root, 'Cargo.toml'), 'utf8'))[1];

execFileSync(process.execPath, [join(root, 'site/build.mjs')], { cwd: root, stdio: 'inherit' });

// The template copies all of assets/, which here includes og-image.html, the source the social
// card is rendered from. It is not a page: served, GeoHarness audits it as one and fails it.
rmSync(join(dist, 'assets/og-image.html'));

mkdirSync(join(dist, 'demo/lib'), { recursive: true });
for (const [to, from] of Object.entries(SERVED)) copyFileSync(join(root, from), join(dist, 'demo', to));
for (const f of BUILT) copyFileSync(need(f), join(dist, 'demo', f));

const hero = probes[HERO];
const spec = {
  competitor,
  heicRsVersion,
  images: IMAGES.map((i) => ({ url: `/demo/${i}.heic`, label: imageLabel(probes[i]) })),
  hero: {
    url: `/demo/${HERO}.heic`, poster: `/demo/${HERO}.avif`, width: hero.width, height: hero.height,
    alt: `A smooth synthetic field of colour, ${hero.width}×${hero.height}: ${HERO}.heic from the heic-rs test fixtures.`,
    posterCaption: `heic-rs's own decode of this file, saved as AVIF when the site was built. The live decode starts once the page has loaded.`,
    description: `${HERO}.heic is a ${hero.width}×${hero.height} test image from the repository, stored as ${hero.tiles} tiles. `
      + 'It is synthetic, generated pixel by pixel, not a photograph. Once this page has loaded, heic-rs, compiled to '
      + 'WebAssembly, decodes it in a Web Worker on your device and paints it here.',
    demoNote: `The demo races heic-rs against ${competitor.name} ${competitor.version} on your device. Nothing of it downloads until you press the button.`,
  },
};

const sha256 = (text) => createHash('sha256').update(text).digest('base64');
const styleHashes = new Set();
const pages = (dir) => readdirSync(dir, { withFileTypes: true, recursive: true })
  .filter((e) => e.isFile() && e.name.endsWith('.html')).map((e) => join(e.parentPath, e.name));
for (const file of pages(dist)) {
  let { html, style } = appendCss(readFileSync(file, 'utf8'), DEMO_CSS);
  styleHashes.add(sha256(style));
  if (file === join(dist, 'index.html')) {
    html = injectHome(html, { live: liveSectionHtml(spec), dialog: dialogHtml(spec), boot: bootScript() });
  }
  writeFileSync(file, html);
}
if (styleHashes.size !== 1) throw new Error('pages differ in their inline stylesheet; the CSP admits one hash');
const [styleHash] = styleHashes;
const headers = join(dist, '_headers');
writeFileSync(headers, widenCsp(readFileSync(headers, 'utf8'), { styleHash, bootHash: sha256(bootScript()) }));
console.log(`demo: live hero and speed demo added; ${Object.keys(SERVED).length + BUILT.length} files in /demo/`);
