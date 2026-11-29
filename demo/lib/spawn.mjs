// Starts a decoder's module worker. The site's CSP requires Trusted Types for script URLs, so the
// worker URL passes through a policy that admits exactly the two worker files and nothing else.
const WORKERS = {
  'heic-rs': '/demo/worker-heic-rs.mjs',
  'libheif-js': '/demo/worker-libheif.mjs',
};
const ALLOWED = new Set(Object.values(WORKERS));

const policy = globalThis.trustedTypes?.createPolicy('heic-rs-demo', {
  createScriptURL(url) {
    if (!ALLOWED.has(url)) throw new TypeError(`not a demo worker: ${url}`);
    return url;
  },
});

export function spawn(decoder) {
  const url = WORKERS[decoder];
  if (url === undefined) throw new Error(`unknown decoder ${decoder}`);
  return new Worker(policy ? policy.createScriptURL(url) : url, { type: 'module' });
}
