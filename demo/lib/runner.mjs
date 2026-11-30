// Runs decoders one at a time, in random order, each in its own worker. Shared by the site's
// live demo and bench/browser/. `spawn(decoder)` returns a Worker; `now()` is a clock in ms.
import { shuffled } from './stats.mjs';

function ask(worker, bytes, wantPixels) {
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.ok ? resolve(data) : reject(new Error(data.error)));
    worker.onerror = (e) => reject(new Error(e.message || 'worker failed to start'));
    worker.postMessage({ bytes: bytes.slice(), wantPixels, fresh: true });
  });
}

export class Runner {
  constructor({ decoders, spawn, now, random }) {
    this.decoders = decoders;
    this.spawn = spawn;
    this.now = now;
    this.random = random;
    this.workers = new Map();
  }

  order() {
    return shuffled(this.decoders, this.random);
  }

  // A fresh worker: worker start + decoder download + compile + start-up + first decode.
  async cold(decoder, bytes, wantPixels) {
    this.workers.get(decoder)?.terminate();
    const t0 = this.now();
    const worker = this.spawn(decoder);
    this.workers.set(decoder, worker);
    const reply = await ask(worker, bytes, wantPixels);
    return { ...reply, coldMs: this.now() - t0 };
  }

  // A decode in the decoder's existing worker.
  async warm(decoder, bytes, wantPixels) {
    const worker = this.workers.get(decoder);
    if (!worker) throw new Error(`${decoder} has no worker; run cold first`);
    return ask(worker, bytes, wantPixels);
  }

  close() {
    for (const worker of this.workers.values()) worker.terminate();
    this.workers.clear();
  }
}
