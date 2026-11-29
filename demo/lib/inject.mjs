// Adds the live hero and the speed demo to the pages site/build.mjs wrote, and widens the CSP
// just enough for them. Pure: demo/site.mjs does the reading and writing.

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

function insertOnce(html, marker, insertion, where) {
  const at = html.indexOf(marker);
  if (at === -1 || html.indexOf(marker, at + 1) !== -1) throw new Error(`expected exactly one ${marker} in the page`);
  const cut = where === 'after' ? at + marker.length : at;
  return html.slice(0, cut) + insertion + html.slice(cut);
}

/** The home page with the live section after the stat cards, the dialog and the boot script. */
export function injectHome(html, { live, dialog, boot }) {
  const statsAt = html.indexOf('<section class="stats"');
  if (statsAt === -1) throw new Error('home page: no stat cards to put the live section after');
  const statsEnd = html.indexOf('</section>', statsAt) + '</section>'.length;
  let out = `${html.slice(0, statsEnd)}\n${live}${html.slice(statsEnd)}`;
  out = insertOnce(out, '</main>', `${dialog}\n`, 'before');
  return insertOnce(out, '</body>', `<script type="module">${boot}</script>\n`, 'before');
}

/** Every page's one inline stylesheet, with the demo's rules appended; returns the new text too. */
export function appendCss(html, css) {
  const match = /<style>([\s\S]*?)<\/style>/.exec(html);
  if (match === null) throw new Error('page has no inline <style>');
  const style = `${match[1]}\n${css}`;
  return { html: html.replace(match[0], () => `<style>${style}</style>`), style };
}

/**
 * The template's CSP admits one inline script and one stylesheet by hash. The demo adds: its boot
 * script (by hash), its own module files ('self'), workers from the site ('self'), and compiling
 * WebAssembly ('wasm-unsafe-eval'). Nothing else: no 'unsafe-inline', no 'unsafe-eval'.
 */
export function widenCsp(headers, { styleHash, bootHash }) {
  const line = /^(\s*Content-Security-Policy: )(.*)$/m.exec(headers);
  if (line === null) throw new Error('_headers: no Content-Security-Policy');
  const directives = line[2].split(/;\s*/).map((d) => {
    if (d.startsWith('script-src ')) return `script-src 'self' ${d.slice(11)} 'sha256-${bootHash}' 'wasm-unsafe-eval'`;
    if (d.startsWith('style-src ')) return `style-src 'sha256-${styleHash}'`;
    return d;
  });
  if (!directives.some((d) => d.startsWith('script-src ')) || !directives.some((d) => d.startsWith('style-src '))) {
    throw new Error('_headers: the CSP has no script-src or style-src to widen');
  }
  const at = directives.findIndex((d) => d.startsWith('connect-src '));
  directives.splice(at + 1, 0, "worker-src 'self'");
  return headers.replace(line[0], () => `${line[1]}${directives.join('; ')}`);
}
