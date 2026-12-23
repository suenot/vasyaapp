// The rail kept on the server: what a browser loads, uploads and never overwrites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRailSync } from '../src/store/railSync.ts';
import { telegramAccountsToShow } from '../src/services/serverAccounts.ts';

const A = (id) => ({ kind: 'account', id });
const F = (id, accounts, name = '') => ({ kind: 'folder', id, name, color: 'blue', open: false, accounts });
const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));

function server(layout = [], revision = 0) {
  const s = { state: { revision, layout, pageHints: {} }, saves: 0, down: false, old: false, onSave: null };
  const check = () => {
    if (s.down) throw new Error('fetch failed');
    if (s.old) throw Object.assign(new Error('Not found'), { status: 404 });
  };
  s.fetch = async () => { check(); return s.state; };
  s.save = async (c) => {
    check();
    s.saves += 1;
    s.state = { ...c, revision: s.state.revision + 1 };
    const mine = s.state;
    await s.onSave?.(mine);
    return mine;
  };
  return s;
}

function browser(srv, layout = [], storage = new Map()) {
  const b = { content: { layout, pageHints: {} }, ready: false, storage };
  b.sync = createRailSync({
    fetch: srv.fetch, save: srv.save,
    read: () => b.content,
    apply: (c) => { b.content = c; },
    ready: () => { b.ready = true; },
    storage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v), removeItem: (k) => void storage.delete(k) },
    delayMs: 5, retryMs: 10,
  });
  b.edit = (next, auto = false) => { b.content = { ...b.content, layout: next }; b.sync.changed(auto); };
  return b;
}

test('folders made in one browser move to the server and show in another', async () => {
  const srv = server();
  const firefox = browser(srv, [F('f', ['a', 'b'], 'me')]);
  await firefox.sync.load();
  assert.equal(srv.state.layout[0].name, 'me');
  const chrome = browser(srv, [A('a'), A('b')]);
  await chrome.sync.load();
  assert.deepEqual(chrome.content.layout, firefox.content.layout);
  assert.equal(srv.saves, 1);
  assert.ok(chrome.storage.get('vasya-rail-backup'));
});

test('a flat rail is never uploaded by itself, so the browser with folders can still bring them', async () => {
  const srv = server();
  const chrome = browser(srv, [A('a')]);
  await chrome.sync.load();
  chrome.edit([A('a'), A('page:x')], true);
  await wait();
  assert.equal(srv.saves, 0);
  assert.equal(chrome.ready, true);
  const firefox = browser(srv, [F('f', ['a'])]);
  await firefox.sync.load();
  assert.equal(srv.state.layout[0].id, 'f');
});

test('old folders do not replace folders the server already has, nor come back after a sync', async () => {
  const srv = server([F('new', ['a'])], 3);
  const b = browser(srv, [F('old', ['a'])]);
  await b.sync.load();
  assert.equal(b.content.layout[0].id, 'new');
  assert.equal(srv.saves, 0);
  // Ungrouped elsewhere: the copy here has a folder, the server's flat rail still wins.
  srv.state = { revision: 4, layout: [A('a')], pageHints: {} };
  b.sync.announced(4);
  await wait();
  assert.deepEqual(b.content.layout, [A('a')]);
  assert.equal(srv.saves, 0);
});

test('quick changes are saved once, and the own announcement does not reload', async () => {
  const srv = server([A('a')], 1);
  const b = browser(srv);
  await b.sync.load();
  let announcements = 0;
  srv.onSave = (s) => { announcements += 1; b.sync.announced(s.revision); };
  for (const name of ['w', 'wo', 'wor', 'work']) b.edit([F('f', ['a'], name)]);
  await wait();
  assert.equal(srv.saves, 1);
  assert.equal(announcements, 1);
  assert.equal(srv.state.layout[0].name, 'work');
});

test('letters typed while a save is under way are not lost', async () => {
  const srv = server([A('a')], 1);
  const b = browser(srv);
  await b.sync.load();
  let first = true;
  srv.onSave = async (s) => {
    b.sync.announced(s.revision);
    if (!first) return;
    first = false;
    b.edit([F('f', ['a'], 'work')]);
    await wait(15);
  };
  b.edit([F('f', ['a'], 'wo')]);
  await wait(60);
  assert.equal(b.content.layout[0].name, 'work');
  assert.equal(srv.state.layout[0].name, 'work');
});

test('a change made while the server was down is saved when it is back', async () => {
  const srv = server([A('a')], 1);
  const b = browser(srv);
  await b.sync.load();
  srv.down = true;
  b.edit([F('f', ['a'])]);
  await wait(15);
  srv.down = false;
  await wait(40);
  assert.equal(srv.state.layout[0].id, 'f');
});

test('a change the closed page did not send is sent by the next one', async () => {
  const srv = server([A('a')], 1);
  const b = browser(srv);
  await b.sync.load();
  b.edit([F('f', ['a'])]);
  b.sync.stop();
  await wait();
  assert.equal(srv.saves, 0);
  const again = browser(srv, b.content.layout, b.storage);
  await again.sync.load();
  assert.equal(srv.state.layout[0].id, 'f');
});

test('an older server leaves the rail in the browser', async () => {
  const srv = server();
  srv.old = true;
  const b = browser(srv, [F('f', ['a'])]);
  await b.sync.load();
  b.edit([A('a')]);
  await wait();
  assert.equal(b.ready, true);
  assert.deepEqual(b.content.layout, [A('a')]);
  assert.equal(b.storage.has('vasya-rail-revision'), false);
});

test('only signed-in Telegram accounts with a known user are shown', () => {
  const out = telegramAccountsToShow([
    { accountId: 'x', phone: '', connected: false },
    { accountId: 'y', phone: '+1', connected: true },
    { accountId: 'z', phone: '+15550000001', connected: true, userId: 7, username: 'ann' },
  ]);
  assert.deepEqual(out.map((a) => [a.id, a.userInfo.first_name]), [['z', 'ann']]);
});
