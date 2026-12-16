// The client's reading of the server change feed: list order, page apply, merge with the list on screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPage, compareChats, mergeChats } from '../src/data/model.ts';

const chat = (id, extra = {}) => ({ id, title: 'c' + id, unreadCount: 0, chatType: 'private', ...extra });
const up = (seq, accountId, chatId, data) => ({ seq, accountId, entity: 'chat', op: 'upsert', chatId, messageId: null, data });
const msg = (seq, accountId, chatId, id, op = 'upsert', text = 'm' + id) => ({
  seq, accountId, entity: 'message', op, chatId, messageId: id,
  data: op === 'upsert' ? { id, chat_id: chatId, date: seq, is_outgoing: false, text } : null,
});

test('orders pinned chats by pin, then the newest message first', () => {
  const list = [
    chat(1, { lastMessageDate: 10 }),
    chat(2, { lastMessageDate: 30 }),
    chat(3, { pinned: 2, lastMessageDate: 1 }),
    chat(4, { pinned: 1, lastMessageDate: 2 }),
    chat(5, { lastMessageDate: 30 }),
  ].sort(compareChats);
  assert.deepEqual(list.map((c) => c.id), [4, 3, 5, 2, 1]);
});

test('a page upserts and deletes chats per account', () => {
  const chats = new Map();
  const r1 = applyPage(chats, [up(1, 'a', 1, chat(1)), up(2, 'a', 2, chat(2)), up(3, 'b', 9, chat(9))]);
  assert.deepEqual([...r1.accounts].sort(), ['a', 'b']);
  assert.deepEqual([...chats.get('a').keys()], [1, 2]);
  const r2 = applyPage(chats, [{ seq: 4, accountId: 'a', entity: 'chat', op: 'delete', chatId: 1, messageId: null, data: null }]);
  assert.deepEqual([...r2.accounts], ['a']);
  assert.deepEqual([...chats.get('a').keys()], [2]);
});

test('message changes are grouped per chat and the last change of an id wins', () => {
  const { messages, accounts } = applyPage(new Map(), [
    msg(1, 'a', 5, 100),
    msg(2, 'a', 5, 101),
    msg(3, 'a', 5, 100, 'delete'),
    msg(4, 'a', 6, 7),
    msg(5, 'a', 5, 101, 'upsert', 'edited'),
    msg(6, 'a', 0, 55, 'delete'),
  ]);
  assert.equal(accounts.size, 0);
  const by = Object.fromEntries(messages.map((d) => [d.chatId, d]));
  assert.deepEqual(by[5].deletes, [100]);
  assert.deepEqual(by[5].upserts.map((m) => [m.id, m.text]), [[101, 'edited']]);
  assert.deepEqual(by[6].upserts.map((m) => m.id), [7]);
  assert.deepEqual(by[0].deletes, [55]);
});

test('a message deleted and sent again in one page ends as an upsert', () => {
  const { messages } = applyPage(new Map(), [msg(1, 'a', 5, 100, 'delete'), msg(2, 'a', 5, 100)]);
  assert.deepEqual(messages[0].deletes, []);
  assert.deepEqual(messages[0].upserts.map((m) => m.id), [100]);
});

test('merge keeps client-only fields while the last message is the same', () => {
  const shown = [chat(1, { lastMessageDate: 5, lastMessage: 'hi', lastMessageMedia: 'photo', lastMessageOutgoing: true, avatarPath: '/a.jpg' })];
  const same = mergeChats([chat(1, { lastMessageDate: 5, lastMessage: 'hi' })], shown, null)[0];
  assert.equal(same.lastMessageMedia, 'photo');
  assert.equal(same.lastMessageOutgoing, true);
  assert.equal(same.avatarPath, '/a.jpg');
  const newer = mergeChats([chat(1, { lastMessageDate: 6, lastMessage: 'next' })], shown, null)[0];
  assert.equal(newer.lastMessageMedia, undefined);
  assert.equal(newer.lastMessageOutgoing, undefined);
  assert.equal(newer.avatarPath, '/a.jpg');
});

test('merge follows the feed for membership and order', () => {
  const shown = [chat(1), chat(2), chat(3)];
  const out = mergeChats([chat(3), chat(1), chat(4)], shown, null);
  assert.deepEqual(out.map((c) => c.id), [3, 1, 4]);
});

test('an unchanged chat keeps its object', () => {
  const feed = [chat(1, { lastMessageDate: 5 }), chat(2, { lastMessageDate: 4 })];
  const first = mergeChats(feed, [], null);
  const again = mergeChats([feed[0], chat(2, { lastMessageDate: 9 })], first, null);
  assert.equal(again[0], first[0]);
  assert.notEqual(again[1], first[1]);
});

test('the open chat does not get back a counter the user read away', () => {
  const shown = [chat(1, { unreadCount: 0 }), chat(2, { unreadCount: 0 })];
  const out = mergeChats([chat(1, { unreadCount: 3 }), chat(2, { unreadCount: 3 })], shown, 1);
  assert.equal(out[0].unreadCount, 0);
  assert.equal(out[1].unreadCount, 3);
});
