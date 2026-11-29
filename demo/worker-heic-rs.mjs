// heic-rs in a module worker. Protocol: shared with worker-libheif.mjs, see lib/protocol.mjs.
import { serve } from './lib/protocol.mjs';

serve(async (query) => {
  const { default: init, decode } = await import(`./heic_rs_wasm.js${query}`);
  const wasm = new URL(`./heic_rs_wasm_bg.wasm${query}`, import.meta.url);
  await init({ module_or_path: fetch(wasm, { cache: query ? 'no-store' : 'default' }) });
  return (bytes) => {
    const image = decode(bytes);
    const { width, height } = image;
    return { width, height, rgba: image.intoRgba() };
  };
});
