// Download the competitor's published build (competitor.json), verify its npm integrity hash,
// and copy the served file and its licence, byte for byte, into the directory given.
// Usage: node demo/fetch-competitor.mjs <out-dir>
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(readFileSync(join(here, 'competitor.json'), 'utf8'));
const outDir = process.argv[2];
if (!outDir) throw new Error('usage: node demo/fetch-competitor.mjs <out-dir>');

const response = await fetch(spec.tarball);
if (!response.ok) throw new Error(`${spec.tarball}: HTTP ${response.status}`);
const tgz = Buffer.from(await response.arrayBuffer());
const [algorithm, expected] = spec.integrity.split(/-(.*)/s);
const actual = createHash(algorithm).update(tgz).digest('base64');
if (actual !== expected) {
  throw new Error(`${spec.name}@${spec.version}: integrity mismatch (${algorithm} ${actual})`);
}

const work = mkdtempSync(join(tmpdir(), 'competitor-'));
try {
  writeFileSync(join(work, 'package.tgz'), tgz);
  execFileSync('tar', ['-xzf', 'package.tgz', '--no-same-owner', `package/${spec.file}`,
    `package/${spec.licenseFile}`], { cwd: work });
  mkdirSync(outDir, { recursive: true });
  copyFileSync(join(work, 'package', spec.file), join(outDir, spec.servedAs));
  copyFileSync(join(work, 'package', spec.licenseFile), join(outDir, spec.licenseServedAs));
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(`${spec.name}@${spec.version} verified (${spec.integrity.slice(0, 19)}…) -> ${outDir}`);
