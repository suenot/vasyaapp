// Extension host: the manifest, loading, slot lifetimes and the context an extension sees.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExtensions, mountSlot, readManifest, MANIFEST_URL } from '../src/extensions/loader.ts';
import { chatContext, sameContext } from '../src/extensions/context.ts';
import { SLOT_NAMES } from '../src/extensions/types.ts';
import { resolveChatLabel, sameLabel, watchTitles } from '../src/extensions/titles.ts';
import { chatLabel, startExtensions } from '../src/extensions/store.ts';
import { createEffect, createRoot, flush } from 'solid-js';
import { setProviderAccounts } from '../src/transport/providerRegistry.ts';
import { providerChatNumber } from '../src/transport/providers.ts';

const quiet = () => {};
const respond = (status, body) => async () => ({
  ok: status >= 200 && status < 300,
  json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
});
const slotModule = (name, log) => ({
  default: { name, slots: { 'chat-info': { mount: () => { log?.push(name); } } } },
});

test('no manifest means no extensions, silently', async () => {
  const warnings = [];
  const warn = (...a) => warnings.push(a);
  assert.deepEqual(await loadExtensions({ fetchFn: respond(404, ''), warn }), []);
  assert.deepEqual(await loadExtensions({ fetchFn: async () => { throw new TypeError('offline'); }, warn }), []);
  assert.deepEqual(warnings, []);
});

test('an invalid manifest means no extensions', async () => {
  const importFn = async () => { throw new Error('must not import'); };
  // An SPA server answers an unknown path with index.html: bad JSON.
  assert.deepEqual(await loadExtensions({ fetchFn: respond(200, '<!doctype html>'), importFn, warn: quiet }), []);
  assert.deepEqual(await loadExtensions({ fetchFn: respond(200, { name: 'x' }), importFn, warn: quiet }), []);
  assert.deepEqual(await loadExtensions({ fetchFn: respond(200, 'null'), importFn, warn: quiet }), []);
});

test('the manifest is read from the same origin and keeps only same-origin entry paths', async () => {
  let asked = '';
  const fetchFn = async (url) => { asked = url; return { ok: true, json: async () => [
    { name: 'a', entry: '/extensions/a/index.js' },
    { name: 'b', entry: 'https://evil.example/b.js' },
    { name: 'c', entry: '//evil.example/c.js' },
    { name: 'd' },
    { entry: '/extensions/e.js' },
  ] }; };
  assert.deepEqual(await readManifest(fetchFn, undefined, quiet), [{ name: 'a', entry: '/extensions/a/index.js' }]);
  assert.equal(asked, MANIFEST_URL);
  assert.equal(MANIFEST_URL, '/extensions/index.json');
});

test('a valid manifest loads every extension in order', async () => {
  const imported = [];
  const importFn = async (entry) => { imported.push(entry); return slotModule(entry.split('/')[2]); };
  const list = await loadExtensions({
    fetchFn: respond(200, [{ name: 'one', entry: '/extensions/one/index.js' }, { name: 'two', entry: '/extensions/two/index.js' }]),
    importFn,
    warn: quiet,
  });
  assert.deepEqual(imported, ['/extensions/one/index.js', '/extensions/two/index.js']);
  assert.deepEqual(list.map((e) => e.name), ['one', 'two']);
  assert.equal(typeof list[0].slots['chat-info'].mount, 'function');
});

test('a failing module does not stop the others', async () => {
  const warnings = [];
  const importFn = async (entry) => {
    if (entry.includes('broken')) throw new SyntaxError('boom');
    if (entry.includes('empty')) return { default: { slots: { 'not-a-slot': { mount() {} }, 'chat-info': {} } } };
    return slotModule(entry.split('/')[2]);
  };
  const list = await loadExtensions({
    fetchFn: respond(200, [
      { name: 'broken', entry: '/extensions/broken/index.js' },
      { name: 'empty', entry: '/extensions/empty/index.js' },
      { name: 'good', entry: '/extensions/good/index.js' },
    ]),
    importFn,
    warn: (...a) => warnings.push(String(a[0])),
  });
  assert.deepEqual(list.map((e) => e.name), ['good']);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /broken failed to load/);
  assert.match(warnings[1], /empty: no usable slots/);
});

const ctxA = Object.freeze({ accountId: 'acc', channel: 'telegram', chatId: 1, chatType: 'user', title: 'A', rawChatId: null, phone: null });
const ctxB = Object.freeze({ ...ctxA, chatId: 2, title: 'B' });
const extWith = (slot) => ({ name: 'test', slots: { 'chat-info': slot } });

test('a slot is mounted, updated, then destroyed once, in that order', () => {
  const log = [];
  const el = { id: 'el' };
  const mounted = mountSlot(extWith({
    mount(target, ctx) {
      log.push(['mount', target.id, ctx.chatId]);
      return { update: (next) => log.push(['update', next.chatId]), destroy: () => log.push(['destroy']) };
    },
  }), 'chat-info', el, ctxA, quiet);
  mounted.update(ctxB);
  mounted.destroy();
  mounted.destroy();
  mounted.update(ctxA);
  assert.deepEqual(log, [['mount', 'el', 1], ['update', 2], ['destroy']]);
});

test('a cleanup function returned by mount is the destroy', () => {
  const log = [];
  const mounted = mountSlot(extWith({ mount: () => () => log.push('cleanup') }), 'chat-info', {}, ctxA, quiet);
  mounted.update(ctxB);
  mounted.destroy();
  assert.deepEqual(log, ['cleanup']);
  // mount returning nothing: update and destroy are no-ops
  const bare = mountSlot(extWith({ mount: () => undefined }), 'chat-info', {}, ctxA, quiet);
  bare.update(ctxB);
  bare.destroy();
});

test('errors thrown by an extension are only warned', () => {
  const warnings = [];
  const warn = (...a) => warnings.push(String(a[0]));
  const throwing = mountSlot(extWith({ mount() { throw new Error('mount'); } }), 'chat-info', {}, ctxA, warn);
  throwing.update(ctxB);
  throwing.destroy();
  const flaky = mountSlot(extWith({
    mount: () => ({ update() { throw new Error('update'); }, destroy() { throw new Error('destroy'); } }),
  }), 'chat-info', {}, ctxA, warn);
  flaky.update(ctxB);
  flaky.destroy();
  assert.deepEqual(warnings, [
    '[extensions] test chat-info mount failed',
    '[extensions] test chat-info update failed',
    '[extensions] test chat-info destroy failed',
  ]);
});

test('every slot name loads, mounts, follows the chat and is destroyed', async () => {
  assert.deepEqual([...SLOT_NAMES], ['chat-info', 'chat-header', 'chat-banner']);
  for (const name of SLOT_NAMES) {
    const log = [];
    const module = { default: { name: 'only-' + name, slots: { [name]: {
      mount(el, ctx) {
        log.push(['mount', el.id, ctx.chatId]);
        return { update: (next) => log.push(['update', next.chatId]), destroy: () => log.push(['destroy']) };
      },
    } } } };
    const list = await loadExtensions({
      fetchFn: respond(200, [{ name: 'x', entry: '/extensions/x/index.js' }]),
      importFn: async () => module,
      warn: quiet,
    });
    assert.equal(list.length, 1, name);
    assert.deepEqual(Object.keys(list[0].slots), [name]);
    const mounted = mountSlot(list[0], name, { id: name }, ctxA, quiet);
    mounted.update(ctxB);
    mounted.destroy();
    assert.deepEqual(log, [['mount', name, 1], ['update', 2], ['destroy']], name);
  }
});

test('the context has the documented shape for Telegram and WhatsApp chats', () => {
  const tg = chatContext('tg-account', { id: 42, title: 'Group chat', chatType: 'group' });
  assert.deepEqual(tg, { accountId: 'tg-account', channel: 'telegram', chatId: 42, chatType: 'group', title: 'Group chat', rawChatId: null, phone: null });
  assert.ok(Object.isFrozen(tg));

  setProviderAccounts([{ id: 'wa-account', provider: 'whatsapp' }]);
  const id = providerChatNumber('wa-account', '37494315050@s.whatsapp.net');
  const wa = chatContext('wa-account', { id, title: 'Anna', chatType: 'user' });
  assert.deepEqual(Object.keys(wa).sort(), ['accountId', 'channel', 'chatId', 'chatType', 'phone', 'rawChatId', 'title']);
  assert.equal(wa.channel, 'whatsapp');
  assert.equal(wa.chatId, id);
  assert.equal(wa.rawChatId, '37494315050@s.whatsapp.net');
  assert.equal(wa.phone, '37494315050');
  setProviderAccounts([]);

  assert.ok(sameContext(wa, { ...wa }));
  assert.ok(!sameContext(wa, { ...wa, title: 'Anna K' }));
});


// Chat labels (titles): how an extension names a chat.
const userCtx = Object.freeze({ accountId: 'a', channel: 'whatsapp', chatId: 7, chatType: 'user', title: 'Contact ...5598', rawChatId: '995555005598@s.whatsapp.net', phone: '995555005598' });
const titled = (name, resolve, subscribe) => ({ name, slots: {}, titles: subscribe ? { resolve, subscribe } : { resolve } });

test('titles: the first non-null label wins, null falls through', () => {
  const calls = [];
  const exts = [
    titled('none', (ctx) => { calls.push('none'); return null; }),
    titled('first', () => { calls.push('first'); return { title: ' Acme LLC ', subtitle: 'ships fruit', phone: '+995555005598' }; }),
    titled('second', () => { calls.push('second'); return { title: 'Other' }; }),
  ];
  assert.deepEqual(resolveChatLabel(exts, userCtx, quiet), { title: 'Acme LLC', subtitle: 'ships fruit', phone: '+995555005598' });
  assert.deepEqual(calls, ['none', 'first']);
  assert.equal(resolveChatLabel([titled('x', () => null)], userCtx, quiet), null);
  // A label without a usable title is ignored like null.
  assert.deepEqual(resolveChatLabel([titled('bad', () => ({ title: '  ' })), titled('ok', () => ({ title: 'Ok' }))], userCtx, quiet), { title: 'Ok' });
});

test('titles: a throwing resolve is tolerated and warned once per extension', () => {
  const warnings = [];
  const warn = (...a) => warnings.push(String(a[0]));
  const exts = [titled('broken', () => { throw new Error('boom'); }), titled('good', () => ({ title: 'Good' }))];
  assert.deepEqual(resolveChatLabel(exts, userCtx, warn), { title: 'Good' });
  assert.deepEqual(resolveChatLabel(exts, userCtx, warn), { title: 'Good' });
  assert.deepEqual(warnings, ['[extensions] broken titles.resolve failed']);
});

test('titles: groups and channels never reach the extension', () => {
  let called = 0;
  const exts = [titled('x', () => { called++; return { title: 'X' }; })];
  for (const chatType of ['group', 'channel', 'supergroup', undefined]) {
    assert.equal(resolveChatLabel(exts, { ...userCtx, chatType }, quiet), null);
  }
  assert.equal(called, 0);
  // Telegram one-to-one chats are passed too: the extension decides.
  assert.deepEqual(resolveChatLabel(exts, { ...userCtx, channel: 'telegram', rawChatId: null }, quiet), { title: 'X' });
});

test('titles: a subscribe callback makes the labels re-resolve', () => {
  let data = null;
  const listeners = new Set();
  const ext = titled('live', () => (data ? { title: data } : null), (cb) => { listeners.add(cb); return () => listeners.delete(cb); });
  let changes = 0;
  const stop = watchTitles([ext, titled('static', () => null)], () => changes++, quiet);
  assert.equal(listeners.size, 1);
  assert.equal(resolveChatLabel([ext], userCtx, quiet), null);
  data = 'Loaded Co';
  for (const cb of listeners) cb();
  assert.equal(changes, 1);
  assert.deepEqual(resolveChatLabel([ext], userCtx, quiet), { title: 'Loaded Co' });
  stop();
  assert.equal(listeners.size, 0);
  assert.ok(sameLabel({ title: 'a' }, { title: 'a' }));
  assert.ok(!sameLabel({ title: 'a' }, { title: 'a', subtitle: 'b' }));
});

test('titles: an extension with only titles loads; the store follows its subscribe', async () => {
  let data = 'First Co';
  let notify = () => {};
  const module = { default: { name: 'names', titles: {
    resolve: (ctx) => ({ title: data + ' #' + ctx.chatId }),
    subscribe(cb) { notify = cb; return () => { notify = () => {}; }; },
  } } };
  const opts = { fetchFn: respond(200, [{ name: 'names', entry: '/extensions/names/index.js' }]), importFn: async () => module, warn: quiet };
  const list = await loadExtensions(opts);
  assert.equal(list.length, 1);
  assert.equal(typeof list[0].titles.resolve, 'function');

  await startExtensions(opts);
  flush();
  const chat = { id: 5, title: 'Contact ...5598', chatType: 'user' };
  assert.deepEqual(chatLabel('acc', chat), { title: 'First Co #5' });
  assert.equal(chatLabel('acc', { ...chat, chatType: 'group' }), null);
  assert.equal(chatLabel(undefined, chat), null);
  const seen = [];
  createRoot(() => createEffect(() => chatLabel('acc', chat)?.title, (title) => { seen.push(title); }));
  flush();
  data = 'Second Co';
  notify();
  flush();
  assert.deepEqual(seen, ['First Co #5', 'Second Co #5']);
});
