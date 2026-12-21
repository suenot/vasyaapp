// Telegram chat pictures in the web version: loaded on demand, a few at a time, cached for the session.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAvatarLoader } from '../src/data/avatarLoader.ts';

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

test('a loaded picture is cached: peek returns it and a second request does not load again', async () => {
  let calls = 0;
  const loader = createAvatarLoader({ load: async (acc, id) => { calls++; return 'blob:' + acc + '/' + id; } });
  assert.equal(loader.peek('a', 1), undefined);
  assert.equal(await loader.request('a', 1), 'blob:a/1');
  assert.equal(loader.peek('a', 1), 'blob:a/1');
  assert.equal(await loader.request('a', 1), 'blob:a/1');
  assert.equal(calls, 1);
});

test('requests for the same chat while it loads share one load', async () => {
  let calls = 0;
  const d = deferred();
  const loader = createAvatarLoader({ load: () => { calls++; return d.promise; } });
  const first = loader.request('a', 7);
  const second = loader.request('a', 7);
  d.resolve('blob:7');
  assert.deepEqual(await Promise.all([first, second]), ['blob:7', 'blob:7']);
  assert.equal(calls, 1);
});

test('the same chat id in two accounts is two pictures', async () => {
  const loader = createAvatarLoader({ load: async (acc, id) => acc + ':' + id });
  assert.equal(await loader.request('a', 5), 'a:5');
  assert.equal(await loader.request('b', 5), 'b:5');
});

test('a chat without a picture is not asked again until the miss expires', async () => {
  let now = 0;
  let calls = 0;
  const loader = createAvatarLoader({ load: async () => { calls++; return null; }, missRetryMs: 1000, now: () => now });
  assert.equal(await loader.request('a', 1), null);
  now = 999;
  assert.equal(await loader.request('a', 1), null);
  assert.equal(calls, 1);
  now = 1000;
  await loader.request('a', 1);
  assert.equal(calls, 2);
});

test('a failed load resolves to null and is retried only after the error delay', async () => {
  let now = 0;
  let calls = 0;
  const loader = createAvatarLoader({
    load: async () => { calls++; throw new Error('HTTP 502'); },
    missRetryMs: 10_000, errorRetryMs: 100, now: () => now,
  });
  assert.equal(await loader.request('a', 1), null);
  now = 99;
  await loader.request('a', 1);
  assert.equal(calls, 1);
  now = 100;
  await loader.request('a', 1);
  assert.equal(calls, 2);
});

test('a failed load that names its own wait is retried after that wait', async () => {
  let now = 0;
  let calls = 0;
  const loader = createAvatarLoader({
    load: async () => { calls++; throw Object.assign(new Error('HTTP 429'), { retryAfterMs: 5000 }); },
    errorRetryMs: 60_000, now: () => now,
  });
  await loader.request('a', 1);
  now = 4999;
  await loader.request('a', 1);
  assert.equal(calls, 1);
  now = 5000;
  await loader.request('a', 1);
  assert.equal(calls, 2);
});

test('rows asked for together load in order, and a newer batch goes before an older one', async () => {
  const order = [];
  const gates = new Map();
  const loader = createAvatarLoader({
    concurrency: 1,
    load: async (_acc, id) => {
      order.push(id);
      const d = deferred();
      gates.set(id, d);
      await d.promise;
      return 'blob:' + id;
    },
  });
  const first = [1, 2, 3, 4].map((id) => loader.request('a', id));
  await new Promise((r) => setTimeout(r, 5));
  const later = [5, 6].map((id) => loader.request('a', id));
  for (let i = 0; i < 6; i++) {
    await tick();
    gates.get(order[i]).resolve();
  }
  await Promise.all([...first, ...later]);
  assert.deepEqual(order, [1, 5, 6, 2, 3, 4]);
});

test('no more than the given number of loads run at once, and all finish', async () => {
  let active = 0;
  let peak = 0;
  const gates = [];
  const loader = createAvatarLoader({
    concurrency: 2,
    load: async (_acc, id) => {
      active++;
      peak = Math.max(peak, active);
      const d = deferred();
      gates.push(d);
      await d.promise;
      active--;
      return 'blob:' + id;
    },
  });
  const all = Promise.all([1, 2, 3, 4, 5].map((id) => loader.request('a', id)));
  for (let i = 0; i < 20 && gates.length < 5; i++) {
    await tick();
    gates.forEach((g) => g.resolve());
  }
  assert.deepEqual(await all, ['blob:1', 'blob:2', 'blob:3', 'blob:4', 'blob:5']);
  assert.equal(peak, 2);
});
