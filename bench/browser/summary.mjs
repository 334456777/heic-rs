// bench/browser/results.jsonl, summarised. One source for every browser number the repository
// states: the Markdown table (README.md, bench/browser/README.md) and, with --json, the medians
// scripts/check-facts.py holds the prose to.
// Usage: node bench/browser/summary.mjs [--json]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { median, formatMs } from '../../demo/lib/stats.mjs';

const root = join(import.meta.dirname, '../..');
const competitor = JSON.parse(readFileSync(join(root, 'demo/competitor.json'), 'utf8'));
const records = readFileSync(join(root, 'bench/browser/results.jsonl'), 'utf8')
  .trim().split('\n').map((l) => JSON.parse(l));
const kb = (n) => `${Math.round(n / 1024)} KB`;

function summarise() {
  const out = [];
  for (const runId of [...new Set(records.map((r) => r.runId))]) {
    const run = records.filter((r) => r.runId === runId);
    const size = Object.fromEntries(run.filter((r) => r.phase === 'size').map((r) => [r.decoder, r]));
    for (const image of [...new Set(run.filter((r) => r.image).map((r) => r.image))]) {
      const check = run.find((r) => r.image === image && r.phase === 'check');
      for (const decoder of [competitor.name, 'heic-rs']) {
        const of = (phase) => run.filter((r) => r.image === image && r.decoder === decoder && r.phase === phase);
        const cold = of('cold');
        const warm = of('warm');
        out.push({
          build: run[0].heicRsBuild, image, decoder, package: cold[0].package, version: cold[0].version,
          width: cold[0].width, height: cold[0].height, runs: warm.length,
          coldMs: formatMs(median(cold.map((r) => r.coldMs))), warmMs: formatMs(median(warm.map((r) => r.decodeMs))),
          bytes: size[decoder].bytes, gzipBytes: size[decoder].gzipBytes,
          identical: check.identical, psnrDb: check.psnrDb === null ? null : check.psnrDb.toFixed(1),
        });
      }
    }
  }
  return out;
}

function table(rows) {
  const lines = ['| heic-rs build | Image | Package | Version | Weekly downloads | Cold (median) | Warm decode (median) | Payload (gzip) | Output | PSNR vs libheif-js |',
    '|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) {
    const downloads = r.decoder === competitor.name ? competitor.weeklyDownloads.count.toLocaleString('en-US') : '—';
    const psnr = r.decoder === 'heic-rs' ? '(reference)' : r.identical ? 'identical' : `${r.psnrDb} dB`;
    lines.push(`| ${r.build} | ${r.image} | ${r.package} | ${r.version} | ${downloads} | ${r.coldMs} ms | ${r.warmMs} ms `
      + `(n=${r.runs}) | ${kb(r.bytes)} (${kb(r.gzipBytes)}) | ${r.width}×${r.height} | ${psnr} |`);
  }
  return lines.join('\n');
}

const rows = summarise();
console.log(process.argv.includes('--json') ? JSON.stringify(rows, null, 1) : table(rows));
