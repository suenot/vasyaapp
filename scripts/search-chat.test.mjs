// Search hits that are not dialogs yet must still open and take the chat menu.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chatFromGlobalResult, chatFromMessageResult, resolveChat } from '../src/data/searchChat.ts';

const listed = { id: 1, title: 'Listed', unreadCount: 3, chatType: 'user' };

test('a global hit becomes a chat of its type', () => {
  assert.deepEqual(chatFromGlobalResult({ id: -1001, title: 'News', username: 'news', resultType: 'channel' }), {
    id: -1001, title: 'News', username: 'news', unreadCount: 0, chatType: 'channel',
  });
});

test('a message hit takes its chat type from the id sign', () => {
  const base = { messageId: 5, chatTitle: 'T', date: 1 };
  assert.equal(chatFromMessageResult({ ...base, chatId: 42 }).chatType, 'user');
  assert.equal(chatFromMessageResult({ ...base, chatId: -42 }).chatType, 'group');
});

test('the dialog list wins over the chat found in search', () => {
  const found = { accountId: 'a', chat: { ...listed, title: 'Stale', unreadCount: 0 } };
  assert.equal(resolveChat([listed], 1, found, 'a'), listed);
});

test('a chat found in search opens on its own account only', () => {
  const chat = chatFromGlobalResult({ id: 7, title: 'Marq', resultType: 'user' });
  const found = { accountId: 'a', chat };
  assert.equal(resolveChat([listed], 7, found, 'a'), chat);
  assert.equal(resolveChat([listed], 7, found, 'b'), null);
  assert.equal(resolveChat([listed], 8, found, 'a'), null);
  assert.equal(resolveChat([listed], null, found, 'a'), null);
});
