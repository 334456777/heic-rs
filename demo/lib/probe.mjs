// What `cargo run --example probe` says about a demo image, and the label the dialog shows for it.
// Pure: demo/addon.mjs reads the probe output.

/** Size and grid from `cargo run --example probe` output. */
export function parseProbe(text, file) {
  const size = /^size\s+(\d+)x(\d+)$/m.exec(text);
  if (size === null) throw new Error(`${file}: no "size" line in the probe output`);
  const grid = /^grid\s+(\d+) rows x (\d+) columns of (\d+)x(\d+)$/m.exec(text);
  const tiles = grid === null ? 1 : Number(grid[1]) * Number(grid[2]);
  return { width: Number(size[1]), height: Number(size[2]), tiles };
}

export function imageLabel({ width, height, tiles }) {
  return `${width}×${height}, ${tiles} tile${tiles === 1 ? '' : 's'}`;
}
