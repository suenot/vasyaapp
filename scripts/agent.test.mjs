// The agent dock's pure parts: keys, the input pacer, the command stream and command addresses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyRoute, isToggleChord, enterPacer, SHIFT_ENTER, ENTER_SETTLE_MS } from '../src/agent/keys.ts';
import { agentBaseUrl, parseSseBlock, parseUiCommand } from '../src/agent/client.ts';
import { commandPath } from '../src/agent/route.ts';
import { providerRawChatId } from '../src/transport/providers.ts';

const key = (k) => ({ key: '', code: '', ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...k });

test('Ctrl+backquote alone toggles the dock, from the terminal too', () => {
  assert.equal(isToggleChord(key({ ctrlKey: true, code: 'Backquote', key: '`' })), true);
  assert.equal(isToggleChord(key({ ctrlKey: true, key: '`' })), true);
  assert.equal(isToggleChord(key({ ctrlKey: true, shiftKey: true, code: 'Backquote' })), false);
  assert.equal(isToggleChord(key({ metaKey: true, code: 'Backquote' })), false);
  assert.equal(keyRoute(key({ ctrlKey: true, code: 'Backquote' })), 'app');
});

test('Shift+Enter is a new line; Enter, Escape and Ctrl+C stay with the program', () => {
  assert.equal(keyRoute(key({ key: 'Enter', shiftKey: true })), 'newline');
  assert.equal(SHIFT_ENTER, '\x1b\r');
  assert.equal(keyRoute(key({ key: 'Enter' })), 'program');
  assert.equal(keyRoute(key({ key: 'Enter', shiftKey: true, ctrlKey: true })), 'program');
  assert.equal(keyRoute(key({ key: 'Escape' })), 'program');
  assert.equal(keyRoute(key({ key: 'c', ctrlKey: true })), 'program');
});

test('an Enter right after a paste waits; typed keys never wait', () => {
  let clock = 0;
  const sent = [];
  const timers = [];
  const pace = enterPacer((d) => sent.push(d), () => clock, (fn, ms) => timers.push({ fn, ms }));
  pace('a');
  pace('\r');
  assert.deepEqual(sent, ['a', '\r']);
  pace('hello world');
  clock = 100;
  pace('\r');
  pace('x');
  assert.deepEqual(sent, ['a', '\r', 'hello world']);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, ENTER_SETTLE_MS - 100);
  timers[0].fn();
  assert.deepEqual(sent, ['a', '\r', 'hello world', '\r', 'x']);
  clock = 1000;
  pace('\r');
  assert.equal(sent.at(-1), '\r');
  // An escape sequence (arrow keys, focus reports) is not a paste.
  pace('\x1b[A');
  pace('\r');
  assert.equal(timers.length, 1);
});

test('SSE blocks: event, joined data, comments and CRLF', () => {
  assert.deepEqual(parseSseBlock('event: command\ndata: {"op":"open"}'), { event: 'command', data: '{"op":"open"}' });
  assert.deepEqual(parseSseBlock('data: a\r\ndata: b\r'), { event: 'message', data: 'a\nb' });
  assert.equal(parseSseBlock(': ping'), null);
  assert.equal(parseSseBlock('event: hello'), null);
});

test('commands are parsed strictly', () => {
  assert.deepEqual(parseUiCommand('{"op":"open","accountId":"acc_1","chatId":-100123,"topicId":5}'), {
    op: 'open',
    accountId: 'acc_1',
    chatId: -100123,
    topicId: 5,
  });
  assert.deepEqual(parseUiCommand('{"op":"open","providerChatId":"chat@g.us"}'), { op: 'open', providerChatId: 'chat@g.us' });
  for (const bad of [
    'nope',
    '[]',
    '{"op":"send","chatId":1}',
    '{"op":"open","accountId":"../x"}',
    '{"op":"open","chatId":"1"}',
    '{"op":"open","chatId":1.5}',
    '{"op":"open","chatId":9007199254740993}',
    '{"op":"open","providerChatId":""}',
  ]) {
    assert.equal(parseUiCommand(bad), null, bad);
  }
});

test('a command becomes the address of what it names', () => {
  const accounts = [{ id: 'tg1', kind: 'telegram' }, { id: 'tg2' }, { id: 'wa1', kind: 'whatsapp' }];
  assert.equal(commandPath({ op: 'open', chatId: 42 }, accounts, 'tg1'), '/a/tg1/c/42');
  assert.equal(commandPath({ op: 'open', accountId: 'tg2' }, accounts, 'tg1'), '/a/tg2');
  assert.equal(commandPath({ op: 'open', accountId: 'tg2', chatId: 7, topicId: 3 }, accounts, 'tg1'), '/a/tg2/c/7/t/3');
  // A topic without a chat names nothing more than the account.
  assert.equal(commandPath({ op: 'open', topicId: 3 }, accounts, 'tg1'), '/a/tg1');
  // Unknown accounts, no active account, a provider chat on Telegram: nothing to show.
  assert.equal(commandPath({ op: 'open', accountId: 'nope' }, accounts, 'tg1'), null);
  assert.equal(commandPath({ op: 'open', chatId: 1 }, accounts, null), null);
  assert.equal(commandPath({ op: 'open', providerChatId: 'x' }, accounts, 'tg1'), null);
  // A provider chat named by its own id maps to the UI's number, and back.
  const path = commandPath({ op: 'open', accountId: 'wa1', providerChatId: '79990001122@c.us' }, accounts, 'tg1');
  const m = /^\/a\/wa1\/c\/(-?\d+)$/.exec(path ?? '');
  assert.ok(m, path);
  assert.equal(providerRawChatId('wa1', Number(m[1])), '79990001122@c.us');
  assert.equal(providerRawChatId('wa1', 1), null);
});

test('agent address stays on the page loopback name (same site)', () => {
  assert.equal(agentBaseUrl('localhost'), 'http://localhost:8792');
  assert.equal(agentBaseUrl('127.0.0.1'), 'http://127.0.0.1:8792');
  assert.equal(agentBaseUrl('vasya.example'), 'http://127.0.0.1:8792');
  assert.equal(agentBaseUrl(undefined), 'http://127.0.0.1:8792');
  assert.equal(agentBaseUrl('localhost', 'http://127.0.0.1:9000/'), 'http://127.0.0.1:9000');
});
