import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createQueue } from '../src/workQueue.js';

test('artifact cache survives reload, isolates changed inputs, and retries failures', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mdmp-import-cache-'));
  const old = process.env.MDMP_IMPORT_CACHE_DIR;
  process.env.MDMP_IMPORT_CACHE_DIR = dir;
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); if (old === undefined) delete process.env.MDMP_IMPORT_CACHE_DIR; else process.env.MDMP_IMPORT_CACHE_DIR = old; });
  const { cachedImport } = await import('../src/importCache.js?speed-test');
  let calls = 0;
  const produce = async () => { calls++; await new Promise(r => setTimeout(r, 10)); return { items: ['original'] }; };
  const key = { hash: 'file-A', model: 'model-A', revision: 'v1' };
  const [a, b] = await Promise.all([cachedImport('test', key, produce), cachedImport('test', key, produce)]);
  assert.equal(calls, 1, 'identical simultaneous requests share work');
  assert.equal(a.hit, false); assert.equal(b.hit, true);
  a.value.items.push('edited');
  assert.deepEqual(b.value.items, ['original'], 'callers cannot change shared artifacts');
  const reloaded = await import('../src/importCache.js?speed-test-reloaded');
  assert.deepEqual((await reloaded.cachedImport('test', key, produce)).value.items, ['original']);
  assert.equal(calls, 1, 'disk cache works after module reload');
  for (const changed of [{ hash: 'file-B' }, { model: 'model-B' }, { revision: 'v2' }]) {
    assert.equal((await cachedImport('test', { ...key, ...changed }, produce)).hit, false);
  }
  await cachedImport('test', key, async () => ({ items: ['refreshed'] }), { bypass: true });
  assert.deepEqual((await cachedImport('test', key, produce)).value.items, ['refreshed']);
  await assert.rejects(cachedImport('failure', key, async () => { throw Error('offline'); }), /offline/);
  assert.equal((await cachedImport('failure', key, produce)).hit, false);
  const valid = { cacheable: v => v?.ok === true };
  await cachedImport('partial', key, async () => ({ ok: false }), valid);
  assert.equal((await cachedImport('partial', key, async () => ({ ok: true }), valid)).hit, false);
  for (const file of fs.readdirSync(dir)) fs.writeFileSync(path.join(dir, file), '{broken');
  assert.equal((await cachedImport('test', key, produce)).hit, false, 'corrupt entries are recomputed');
});

test('shared queue fills available slots and never exceeds its limit, including failures', { timeout: 5000 }, async () => {
  const queue = createQueue(4);
  let active = 0, max = 0, settled = 0;
  let releaseSlow, othersDone;
  const slow = new Promise(resolve => { releaseSlow = resolve; });
  const others = new Promise(resolve => { othersDone = resolve; });
  const jobs = Array.from({ length: 12 }, (_, i) => queue(async () => {
    active++; max = Math.max(max, active);
    try {
      if (i === 0) await slow; else await new Promise(setImmediate);
      if (i === 3) throw Error('failed request');
      if (i === 0) assert.equal(settled, 11, 'later work runs while one slow request remains');
      return i;
    } finally { active--; settled++; if (settled === 11) othersDone(); }
  }));
  const done = Promise.allSettled(jobs);
  await others;
  assert.equal(active, 1);
  releaseSlow();
  const results = await done;
  assert.equal(max, 4); assert.equal(active, 0);
  assert.equal(results.filter(r => r.status === 'rejected').length, 1);
});
