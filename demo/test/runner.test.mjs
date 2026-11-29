// Worker does not exist in Node, so these tests hand the Runner a fake worker: an object with the
// same postMessage/onmessage/terminate surface that answers like lib/protocol.mjs. Everything the
// Runner itself does (order, cold vs warm, timing, errors, termination) runs for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Runner } from '../lib/runner.mjs';

function fakeWorld() {
  const log = [];
  let clock = 0;
  const spawn = (decoder) => {
    let loaded = false;
    const worker = {
      terminated: false,
      terminate() { this.terminated = true; log.push(`terminate ${decoder}`); },
      postMessage(msg) {
        log.push(`${decoder} fresh=${msg.fresh} pixels=${msg.wantPixels}`);
        clock += 10;
        const startMs = loaded ? 0 : 7;
        loaded = true;
        queueMicrotask(() => (decoder === 'broken'
          ? worker.onmessage({ data: { ok: false, error: 'no wasm' } })
          : worker.onmessage({ data: { ok: true, startMs, decodeMs: 3, width: 2, height: 1 } })));
      },
    };
    return worker;
  };
  return { log, spawn, now: () => clock };
}

test('order is a shuffle of the decoders from the injected random source', () => {
  const { spawn, now } = fakeWorld();
  const r = new Runner({ decoders: ['a', 'b'], spawn, now, random: () => 0 });
  assert.deepEqual(r.order(), ['b', 'a']);
});

test('cold spawns a fresh worker, asks for a fresh load and measures the whole round trip', async () => {
  const { log, spawn, now } = fakeWorld();
  const r = new Runner({ decoders: ['a'], spawn, now, random: Math.random });
  const first = await r.cold('a', new Uint8Array(4), true);
  assert.equal(first.coldMs, 10);
  assert.equal(first.startMs, 7);
  const again = await r.cold('a', new Uint8Array(4), false);
  assert.equal(again.startMs, 7, 'a second cold run loads the decoder again');
  assert.deepEqual(log, ['a fresh=true pixels=true', 'terminate a', 'a fresh=true pixels=false']);
});

test('warm reuses the worker and needs a cold run first', async () => {
  const { spawn, now } = fakeWorld();
  const r = new Runner({ decoders: ['a'], spawn, now, random: Math.random });
  await assert.rejects(r.warm('a', new Uint8Array(1), false), /run cold first/);
  await r.cold('a', new Uint8Array(1), false);
  const warm = await r.warm('a', new Uint8Array(1), false);
  assert.equal(warm.startMs, 0);
  assert.equal(warm.decodeMs, 3);
});

test('a worker error rejects with its message', async () => {
  const { spawn, now } = fakeWorld();
  const r = new Runner({ decoders: ['broken'], spawn, now, random: Math.random });
  await assert.rejects(r.cold('broken', new Uint8Array(1), false), /no wasm/);
});

test('close terminates every worker', async () => {
  const { log, spawn, now } = fakeWorld();
  const r = new Runner({ decoders: ['a', 'b'], spawn, now, random: Math.random });
  await r.cold('a', new Uint8Array(1), false);
  await r.cold('b', new Uint8Array(1), false);
  r.close();
  assert.ok(log.includes('terminate a') && log.includes('terminate b'));
});
