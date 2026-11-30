#!/usr/bin/env bash
# Everything the site's live demo needs that is built rather than committed, into demo/.build/:
# heic-rs for the browser (wasm/build.sh simd), the competitor's published file, verified against
# its npm integrity hash (fetch-competitor.mjs), each demo image's probe, and the hero's poster:
# heic-rs's own decode of the hero image, encoded as AVIF. demo/addon.mjs reads all of it.
# Needs: the wasm32 target, wasm-bindgen-cli 0.2.129, wasm-opt, avifenc, Node 22.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/demo/.build"
rm -rf "$out"
mkdir -p "$out"

"$root/wasm/build.sh" simd
cp "$root/wasm/pkg/heic_rs_wasm.js" "$root/wasm/pkg/heic_rs_wasm_bg.wasm" "$root/wasm/pkg/build.json" "$out/"

node "$root/demo/fetch-competitor.mjs" "$out"

cd "$root"
for image in photo-2048 checker-1024; do
  cargo run --quiet --release --example probe -- "tests/fixtures/$image.heic" > "$out/$image.probe.txt"
done
cargo run --quiet --release --example to_png -- tests/fixtures/photo-2048.heic "$out/photo-2048.png"
avifenc --speed 4 -q 60 "$out/photo-2048.png" "$out/photo-2048.avif" > /dev/null
rm "$out/photo-2048.png"
ls -l "$out"
