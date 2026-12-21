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

test('retryDelay tells how long a failed chat waits, and nothing for a chat without a picture', async () => {
  let now = 1000;
  const loader = createAvatarLoader({
    load: async (_acc, id) => {
      if (id === 1) throw Object.assign(new Error('HTTP 429'), { retryAfterMs: 5000 });
      return null;
    },
    now: () => now,
  });
  await loader.request('a', 1);
  await loader.request('a', 2);
  now = 3000;
  assert.equal(loader.retryDelay('a', 1), 3000);
  assert.equal(loader.retryDelay('a', 2), undefined);
  now = 9000;
  assert.equal(loader.retryDelay('a', 1), 0);
});

test('repeated failures of one chat wait twice as long each time, up to ten minutes', async () => {
  let now = 0;
  const loader = createAvatarLoader({
    load: async () => { throw Object.assign(new Error('HTTP 429'), { retryAfterMs: 5000 }); },
    now: () => now,
  });
  const waits = [];
  for (let i = 0; i < 9; i++) {
    await loader.request('a', 1);
    const wait = loader.retryDelay('a', 1);
    waits.push(wait);
    now += wait;
  }
  assert.deepEqual(waits, [5000, 10000, 20000, 40000, 80000, 160000, 320000, 600000, 600000]);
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

test('a queued load is dropped when every caller gave up, and kept while one still waits', async () => {
  const started = [];
  const gates = new Map();
  const loader = createAvatarLoader({
    concurrency: 1,
    load: async (_acc, id) => {
      started.push(id);
      const d = deferred();
      gates.set(id, d);
      await d.promise;
      return 'blob:' + id;
    },
  });
  const busy = loader.request('a', 1);
  const gone = new AbortController();
  const dropped = loader.request('a', 2, gone.signal);
  const left = new AbortController();
  const shared = loader.request('a', 3, left.signal);
  const panel = loader.request('a', 3); // no signal: an open panel keeps it wanted
  gone.abort();
  left.abort();
  assert.equal(await dropped, null);
  gates.get(1).resolve();
  await busy;
  for (let i = 0; i < 5 && !gates.has(3); i++) await tick();
  gates.get(3).resolve();
  assert.equal(await panel, 'blob:3');
  assert.equal(await shared, 'blob:3');
  assert.deepEqual(started, [1, 3]);
  // the dropped chat was not marked as failed: asking again loads it
  const again = loader.request('a', 2);
  for (let i = 0; i < 5 && !gates.has(2); i++) await tick();
  gates.get(2).resolve();
  assert.equal(await again, 'blob:2');
});

test('forgetting an account drops its pictures and misses, and hands the URLs back', async () => {
  const freed = [];
  let calls = 0;
  const loader = createAvatarLoader({
    load: async (acc, id) => { calls++; return id === 9 ? null : 'blob:' + acc + id; },
    onForget: (url) => freed.push(url),
  });
  await loader.request('a', 1);
  await loader.request('a', 9);
  await loader.request('b', 1);
  loader.forget('a');
  assert.deepEqual(freed, ['blob:a1']);
  assert.equal(loader.peek('a', 1), undefined);
  assert.equal(loader.peek('b', 1), 'blob:b1');
  await loader.request('a', 9);
  assert.equal(calls, 4);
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
