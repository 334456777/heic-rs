// Pure numbers for the demo and the browser benchmark: no I/O, no DOM.

export function median(values) {
  if (values.length === 0) throw new Error('median of no values');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Fisher-Yates over a copy; `random` returns [0, 1), injected so tests can fix it.
export function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// PSNR in dB over the RGB channels of two RGBA8 buffers of the same size; alpha is ignored.
// Identical images give Infinity.
export function psnrRgb(a, b) {
  if (a.length !== b.length || a.length % 4 !== 0) {
    throw new Error(`buffers differ in size: ${a.length} vs ${b.length}`);
  }
  let sum = 0;
  for (let i = 0; i < a.length; i += 4) {
    for (let c = 0; c < 3; c++) {
      const d = a[i + c] - b[i + c];
      sum += d * d;
    }
  }
  const mse = sum / ((a.length / 4) * 3);
  return mse === 0 ? Infinity : 10 * Math.log10((255 * 255) / mse);
}

// How a millisecond figure is shown: one decimal under 100 ms, whole numbers above.
export function formatMs(ms) {
  return ms < 100 ? ms.toFixed(1) : String(Math.round(ms));
}
