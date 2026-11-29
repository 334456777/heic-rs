// libheif-js, unmodified, in a module worker, called through its documented API (its README):
// HeifDecoder.decode(), then image.display() into an RGBA buffer. Protocol: lib/protocol.mjs.
import { serve } from './lib/protocol.mjs';

serve(async (query) => {
  const { default: libheif } = await import(`./libheif-bundle.mjs${query}`);
  const lib = typeof libheif === 'function' ? await libheif() : libheif;
  return async (bytes) => {
    const decoder = new lib.HeifDecoder();
    const [image] = decoder.decode(bytes);
    if (!image) throw new Error('libheif-js found no image');
    const width = image.get_width();
    const height = image.get_height();
    const target = { data: new Uint8ClampedArray(width * height * 4), width, height };
    const shown = await new Promise((resolve) => image.display(target, resolve));
    if (!shown) throw new Error('libheif-js could not decode the image');
    image.free?.();
    return { width, height, rgba: new Uint8Array(shown.data.buffer) };
  };
});
