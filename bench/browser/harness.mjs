// Page side of the browser benchmark: the same Runner and workers the site's live demo uses.
import { Runner } from '/demo/lib/runner.mjs';
import { psnrRgb } from '/demo/lib/stats.mjs';

const workerUrl = { 'heic-rs': '/demo/worker-heic-rs.mjs', 'libheif-js': '/demo/worker-libheif.mjs' };

window.bench = async (imageUrl, rounds) => {
  const bytes = new Uint8Array(await (await fetch(imageUrl)).arrayBuffer());
  const runner = new Runner({
    decoders: Object.keys(workerUrl),
    spawn: (d) => new Worker(workerUrl[d], { type: 'module' }),
    now: () => performance.now(),
    random: Math.random,
  });
  const records = [];
  const keep = (phase, round, decoder, r) =>
    records.push({ phase, round, decoder, coldMs: r.coldMs, startMs: r.startMs,
      decodeMs: r.decodeMs, width: r.width, height: r.height });
  for (let round = 1; round <= rounds; round++) {
    for (const d of runner.order()) keep('cold', round, d, await runner.cold(d, bytes, false));
  }
  for (const d of runner.order()) await runner.warm(d, bytes, false); // warm-up, discarded
  for (let round = 1; round <= rounds; round++) {
    for (const d of runner.order()) keep('warm', round, d, await runner.warm(d, bytes, false));
  }
  const ours = await runner.warm('heic-rs', bytes, true);
  const theirs = await runner.warm('libheif-js', bytes, true);
  runner.close();
  const sameSize = ours.width === theirs.width && ours.height === theirs.height;
  records.push({ phase: 'check', ours: [ours.width, ours.height], theirs: [theirs.width, theirs.height],
    sameSize, ...(sameSize ? psnrRecord(psnrRgb(ours.rgba, theirs.rgba)) : {}) });
  return records;
};
// JSON has no Infinity: identical outputs are said so, not written as a number.
const psnrRecord = (db) => (Number.isFinite(db) ? { identical: false, psnrDb: db } : { identical: true, psnrDb: null });

window.ready = true;
