// Browser benchmark: heic-rs (wasm) against libheif-js in Chromium, through Playwright.
// Usage: node bench/browser/run.mjs <competitor-dir> [rounds]
//   <competitor-dir> holds libheif-bundle.mjs from `node demo/fetch-competitor.mjs <dir>`;
//   wasm/pkg/ must exist (`wasm/build.sh`); Playwright comes from demo/ (`npm ci --prefix demo`).
// Appends one JSON object per measurement to bench/browser/results.jsonl.
import { createServer } from 'node:http';
import { readFileSync, appendFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import os from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const [competitorDir, roundsArg] = process.argv.slice(2);
if (!competitorDir) throw new Error('usage: node bench/browser/run.mjs <competitor-dir> [rounds]');
const rounds = Number(roundsArg ?? 9);
if (!(rounds >= 7)) throw new Error('at least 7 rounds');
const { chromium } = createRequire(join(root, 'demo/package.json'))('playwright');
const competitor = JSON.parse(readFileSync(join(root, 'demo/competitor.json'), 'utf8'));
const heicRsVersion = readFileSync(join(root, 'Cargo.toml'), 'utf8').match(/^version = "(.+)"$/m)[1];
const { build } = JSON.parse(readFileSync(join(root, 'wasm/pkg/build.json'), 'utf8'));

const routes = {
  '/harness.html': 'bench/browser/harness.html',
  '/harness.mjs': 'bench/browser/harness.mjs',
  '/demo/heic_rs_wasm.js': 'wasm/pkg/heic_rs_wasm.js',
  '/demo/heic_rs_wasm_bg.wasm': 'wasm/pkg/heic_rs_wasm_bg.wasm',
};
const fileFor = (path) => {
  if (path === '/demo/libheif-bundle.mjs') return join(resolve(competitorDir), 'libheif-bundle.mjs');
  if (routes[path]) return join(root, routes[path]);
  if (/^\/demo\/(lib\/)?[\w-]+\.mjs$/.test(path)) return join(root, path);
  if (/^\/images\/[\w-]+\.heic$/.test(path)) return join(root, 'tests/fixtures', path.slice(8));
  return null;
};
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript',
  '.wasm': 'application/wasm', '.heic': 'image/heic' };
const server = createServer((req, res) => {
  const file = fileFor(new URL(req.url, 'http://x').pathname);
  if (!file) { res.writeHead(404).end(); return; }
  // no-store: every cold run downloads and compiles the decoder again.
  res.writeHead(200, { 'content-type': types[extname(file)], 'cache-control': 'no-store' });
  res.end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const sizeOf = (f) => ({ bytes: statSync(f).size, gzipBytes: gzipSync(readFileSync(f), { level: 9 }).length });
const payload = {
  'heic-rs': [fileFor('/demo/heic_rs_wasm.js'), fileFor('/demo/heic_rs_wasm_bg.wasm'),
    fileFor('/demo/worker-heic-rs.mjs')].map(sizeOf),
  'libheif-js': [fileFor('/demo/libheif-bundle.mjs'), fileFor('/demo/worker-libheif.mjs')].map(sizeOf),
};
const sum = (list, k) => list.reduce((s, x) => s + x[k], 0);

const browser = await chromium.launch();
const runId = new Date().toISOString();
const env = { runId, heicRsBuild: build, browser: `Chromium ${browser.version()}`, cpu: os.cpus()[0].model,
  cores: os.cpus().length, memGb: Math.round(os.totalmem() / 2 ** 30), os: `${os.platform()} ${os.release()}` };
const out = join(root, 'bench/browser/results.jsonl');
for (const image of ['checker-1024.heic', 'photo-2048.heic']) {
  const page = await browser.newPage();
  await page.goto(`${origin}/harness.html`);
  await page.waitForFunction(() => window.ready === true);
  const records = await page.evaluate(([u, n]) => window.bench(u, n), [`/images/${image}`, rounds]);
  await page.close();
  for (const r of records) {
    const pkg = r.decoder === 'libheif-js' ? { package: competitor.name, version: competitor.version }
      : r.decoder ? { package: 'heic-rs', version: heicRsVersion, build } : {};
    appendFileSync(out, JSON.stringify({ ...env, image, ...pkg, ...r }) + '\n');
  }
  console.log(image, 'done');
}
for (const [decoder, files] of Object.entries(payload)) {
  appendFileSync(out, JSON.stringify({ ...env, phase: 'size', decoder,
    bytes: sum(files, 'bytes'), gzipBytes: sum(files, 'gzipBytes') }) + '\n');
}
await browser.close();
server.close();
