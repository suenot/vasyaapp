// The IndexedDB copy of the change feed: pages, deletes, the per-chat cap, reset.
import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openSyncCache, deleteSyncCache, MESSAGES_PER_CHAT } from '../src/data/cache.ts';

let n = 0;
const fresh = async () => {
  const name = 'test-' + ++n;
  await deleteSyncCache(name);
  return openSyncCache(name);
};
const chatUp = (seq, a, c, extra = {}) => ({ seq, accountId: a, entity: 'chat', op: 'upsert', chatId: c, messageId: null, data: { id: c, title: 't', unreadCount: 0, chatType: 'private', ...extra } });
const chatDel = (seq, a, c) => ({ seq, accountId: a, entity: 'chat', op: 'delete', chatId: c, messageId: null, data: null });
const msgUp = (seq, a, c, id) => ({ seq, accountId: a, entity: 'message', op: 'upsert', chatId: c, messageId: id, data: { id, chat_id: c, date: id, is_outgoing: false, text: 'm' + id } });
const msgDel = (seq, a, c, id) => ({ seq, accountId: a, entity: 'message', op: 'delete', chatId: c, messageId: id, data: null });
const never = () => false;

test('an empty copy starts at seq 0', async () => {
  const cache = await fresh();
  assert.deepEqual(await cache.load(), { cursor: { seq: 0, epoch: null }, chats: [] });
  cache.close();
});

test('a page and its cursor survive a reopen', async () => {
  const name = 'reopen';
  await deleteSyncCache(name);
  const c1 = await openSyncCache(name);
  await c1.apply([chatUp(1, 'a', 10), msgUp(2, 'a', 10, 1), msgUp(3, 'a', 10, 2)], { seq: 3, epoch: 'e1' }, never);
  c1.close();
  const c2 = await openSyncCache(name);
  const saved = await c2.load();
  assert.deepEqual(saved.cursor, { seq: 3, epoch: 'e1' });
  assert.deepEqual(saved.chats.map((r) => [r.accountId, r.chat.id]), [['a', 10]]);
  assert.deepEqual((await c2.messages('a', 10, 50)).map((m) => m.id), [1, 2]);
  c2.close();
});

test('messages come back newest last and limited', async () => {
  const cache = await fresh();
  await cache.apply([5, 1, 3, 2, 4].map((id, i) => msgUp(i + 1, 'a', 7, id)), { seq: 5, epoch: 'e' }, never);
  assert.deepEqual((await cache.messages('a', 7, 3)).map((m) => m.id), [3, 4, 5]);
  assert.deepEqual(await cache.messages('a', 8, 3), []);
  assert.deepEqual(await cache.messages('b', 7, 3), []);
  cache.close();
});

test('a chat delete drops its messages', async () => {
  const cache = await fresh();
  await cache.apply([chatUp(1, 'a', 1), msgUp(2, 'a', 1, 1), chatUp(3, 'a', 2), msgUp(4, 'a', 2, 1)], { seq: 4, epoch: 'e' }, never);
  await cache.apply([chatDel(5, 'a', 1)], { seq: 5, epoch: 'e' }, never);
  assert.deepEqual((await cache.load()).chats.map((r) => r.chat.id), [2]);
  assert.deepEqual(await cache.messages('a', 1, 10), []);
  assert.deepEqual((await cache.messages('a', 2, 10)).map((m) => m.id), [1]);
  cache.close();
});

test('a message delete without a chat skips channels', async () => {
  const cache = await fresh();
  await cache.apply([msgUp(1, 'a', 1, 9), msgUp(2, 'a', 2, 9), msgUp(3, 'a', 3, 9), msgUp(4, 'b', 1, 9)], { seq: 4, epoch: 'e' }, never);
  await cache.apply([msgDel(5, 'a', 0, 9), msgDel(6, 'a', 3, 9)], { seq: 6, epoch: 'e' }, (_a, c) => c === 2);
  assert.deepEqual(await cache.messages('a', 1, 10), []);
  assert.deepEqual((await cache.messages('a', 2, 10)).map((m) => m.id), [9]);
  assert.deepEqual(await cache.messages('a', 3, 10), []);
  assert.deepEqual((await cache.messages('b', 1, 10)).map((m) => m.id), [9]);
  cache.close();
});

test('a chat keeps only its newest messages', async () => {
  const cache = await fresh();
  const total = MESSAGES_PER_CHAT + 25;
  const page = Array.from({ length: total }, (_, i) => msgUp(i + 1, 'a', 1, i + 1));
  await cache.apply(page, { seq: total, epoch: 'e' }, never);
  const kept = await cache.messages('a', 1, total);
  assert.equal(kept.length, MESSAGES_PER_CHAT);
  assert.equal(kept[0].id, 26);
  assert.equal(kept.at(-1).id, total);
  cache.close();
});

test('forget drops one account and keeps the others', async () => {
  const cache = await fresh();
  await cache.apply([chatUp(1, 'a', -100), msgUp(2, 'a', -100, 1), chatUp(3, 'a', 5), msgUp(4, 'a', 5, 2), chatUp(5, 'ab', 5), msgUp(6, 'ab', 5, 3)], { seq: 6, epoch: 'e' }, never);
  await cache.forget('a');
  const saved = await cache.load();
  assert.deepEqual(saved.chats.map((r) => [r.accountId, r.chat.id]), [['ab', 5]]);
  assert.deepEqual(saved.cursor, { seq: 6, epoch: 'e' });
  assert.deepEqual(await cache.messages('a', -100, 10), []);
  assert.deepEqual(await cache.messages('a', 5, 10), []);
  assert.deepEqual((await cache.messages('ab', 5, 10)).map((m) => m.id), [3]);
  cache.close();
});

test('clear forgets everything and keeps the new cursor', async () => {
  const cache = await fresh();
  await cache.apply([chatUp(1, 'a', 1), msgUp(2, 'a', 1, 1)], { seq: 2, epoch: 'old' }, never);
  await cache.clear({ seq: 0, epoch: 'new' });
  assert.deepEqual(await cache.load(), { cursor: { seq: 0, epoch: 'new' }, chats: [] });
  assert.deepEqual(await cache.messages('a', 1, 10), []);
  cache.close();
});
