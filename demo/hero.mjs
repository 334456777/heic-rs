// The hero image: decode the HEIC with heic-rs in a worker, paint it on an OffscreenCanvas inside
// that worker (no main-thread work), then swap it in over the poster and say how long it took.
// Loaded by the page's inline boot script after the load event; nothing else loads it.
import { spawn } from './lib/spawn.mjs';
import { formatMs } from './lib/stats.mjs';

export async function start(figure) {
  const canvas = figure.querySelector('canvas');
  const caption = figure.querySelector('[data-hero-caption]');
  if (!canvas || !caption || !('transferControlToOffscreen' in canvas)) return;
  try {
    const bytes = new Uint8Array(await (await fetch(figure.dataset.heic)).arrayBuffer());
    const offscreen = canvas.transferControlToOffscreen();
    const worker = spawn('heic-rs');
    const reply = await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => (data.ok ? resolve(data) : reject(new Error(data.error)));
      worker.onerror = () => reject(new Error('the decoder did not start'));
      worker.postMessage({ bytes, wantPixels: false, fresh: false, canvas: offscreen }, [bytes.buffer, offscreen]);
    });
    worker.terminate();
    figure.classList.add('decoded');
    caption.textContent = `Decoded in your browser by heic-rs in ${formatMs(reply.decodeMs)} ms`;
  } catch (error) {
    caption.textContent = `Your browser could not run the live decode (${error.message}); this is heic-rs's output, made when the site was built.`;
  }
}
