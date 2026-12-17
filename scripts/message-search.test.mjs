// In-chat search falls back to the messages on this device when the server
// cannot search (WhatsApp, email, a Telegram account that is offline).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foldForSearch, matchMessages, mergeSearchHits } from '../src/utils/messageSearch.ts';

const msg = (id, date, text) => ({ id, date, text });

test('matching ignores case and treats е and ё alike', () => {
  const rows = [msg(1, 10, 'Срочно ‼️'), msg(2, 20, 'не срочно'), msg(3, 30, 'потом'), msg(4, 40, 'Ещё раз')];
  assert.deepEqual(matchMessages(rows, 'срочно').map((m) => m.id), [2, 1]);
  assert.deepEqual(matchMessages(rows, 'СРОЧНО').map((m) => m.id), [2, 1]);
  assert.deepEqual(matchMessages(rows, 'еще').map((m) => m.id), [4]);
  assert.equal(foldForSearch('ЁЛКА'), 'елка');
});

test('every word of the query must be in the message', () => {
  const rows = [msg(1, 10, 'срочно нужен перевод'), msg(2, 20, 'перевод готов')];
  assert.deepEqual(matchMessages(rows, ' перевод  срочно ').map((m) => m.id), [1]);
});

test('an empty query, a message without text and a repeated id give nothing extra', () => {
  const rows = [msg(1, 10, 'срочно'), msg(1, 10, 'срочно'), { id: 2, date: 20 }];
  assert.deepEqual(matchMessages(rows, '   '), []);
  assert.deepEqual(matchMessages(rows, 'срочно').map((m) => m.id), [1]);
});

test('server and local hits merge newest first without duplicates', () => {
  const server = [msg(5, 50, 'server'), msg(2, 20, 'server')];
  const local = [msg(7, 70, 'local'), msg(2, 20, 'local')];
  const merged = mergeSearchHits(server, local);
  assert.deepEqual(merged.map((m) => m.id), [7, 5, 2]);
  assert.equal(merged.find((m) => m.id === 2).text, 'server');
});
