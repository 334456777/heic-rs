import { test } from 'node:test';
import assert from 'node:assert/strict';
import { imageLabel, parseProbe } from '../lib/probe.mjs';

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
