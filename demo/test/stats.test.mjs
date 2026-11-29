import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatMs, median, psnrRgb, shuffled } from '../lib/stats.mjs';

test('median of odd and even counts, unsorted input left alone', () => {
  const input = [5, 1, 3];
  assert.equal(median(input), 3);
  assert.deepEqual(input, [5, 1, 3]);
  assert.equal(median([4, 1, 3, 2]), 2.5);
});

test('median of nothing is an error, not NaN', () => {
  assert.throws(() => median([]), /no values/);
});

test('shuffled is a permutation, and follows the injected random source', () => {
  const items = ['a', 'b', 'c', 'd'];
  const always0 = shuffled(items, () => 0);
  assert.deepEqual([...always0].sort(), items);
  assert.deepEqual(always0, ['b', 'c', 'd', 'a']);
  assert.deepEqual(shuffled(items, () => 0.999), items);
  assert.deepEqual(items, ['a', 'b', 'c', 'd']);
});

test('psnrRgb: identical is Infinity, alpha is ignored', () => {
  const a = new Uint8Array([10, 20, 30, 255, 40, 50, 60, 255]);
  const b = Uint8Array.from(a);
  b[3] = 0;
  assert.equal(psnrRgb(a, b), Infinity);
});

test('psnrRgb: one channel off by 255 in six samples is 10*log10(6) dB', () => {
  const a = new Uint8Array(8);
  const b = new Uint8Array(8);
  b[0] = 255;
  assert.ok(Math.abs(psnrRgb(a, b) - 10 * Math.log10(6)) < 1e-9);
});

test('psnrRgb refuses buffers of different sizes', () => {
  assert.throws(() => psnrRgb(new Uint8Array(4), new Uint8Array(8)), /differ in size/);
});

test('formatMs: one decimal under 100 ms, whole numbers above', () => {
  assert.equal(formatMs(4.44), '4.4');
  assert.equal(formatMs(99.94), '99.9');
  assert.equal(formatMs(123.6), '124');
});
