//! heic-rs for the browser: one call, HEIC bytes in, RGBA8 out.

use heic_rs::{DecodeOptions, PixelLayout};
use wasm_bindgen::prelude::*;

/// A decoded image: tightly packed RGBA8, `width * 4` bytes per row.
#[wasm_bindgen]
pub struct Decoded {
    width: u32,
    height: u32,
    rgba: Vec<u8>,
}

#[wasm_bindgen]
impl Decoded {
    /// Width in pixels.
    #[wasm_bindgen(getter)]
    pub fn width(&self) -> u32 {
        self.width
    }

    /// Height in pixels.
    #[wasm_bindgen(getter)]
    pub fn height(&self) -> u32 {
        self.height
    }

    /// The pixels, moved out to JavaScript; the object is spent afterwards.
    #[wasm_bindgen(js_name = intoRgba)]
    pub fn into_rgba(self) -> Vec<u8> {
        self.rgba
    }
}

/// Decode the primary image of a HEIC/HEIF file to RGBA8.
#[wasm_bindgen]
pub fn decode(bytes: &[u8]) -> Result<Decoded, JsError> {
    let options = DecodeOptions::default().with_layout(PixelLayout::Rgba8);
    let image = heic_rs::decode(bytes, &options).map_err(|e| JsError::new(&e.to_string()))?;
    Ok(Decoded {
        width: image.width,
        height: image.height,
        rgba: image.data,
    })
}
