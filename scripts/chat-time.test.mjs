import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatChatTime, previewOf } from '../src/utils/chatTime.ts';

const now = new Date(2026, 11, 16, 15, 0, 0);
const at = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).getTime() / 1000;
test('today shows the clock, yesterday a word, this week the weekday, older the date', () => {
  assert.match(formatChatTime(at(2026, 11, 16, 14, 4), 'en-GB', 'Yesterday', now), /14:04/);
  assert.equal(formatChatTime(at(2026, 11, 15, 23, 59), 'en-GB', 'Yesterday', now), 'Yesterday');
  assert.equal(formatChatTime(at(2026, 11, 14, 9, 0), 'en-GB', 'Yesterday', now), 'Monday'.length ? new Date(2026, 11, 14).toLocaleDateString('en-GB', { weekday: 'long' }) : '');
  assert.equal(formatChatTime(at(2026, 10, 1, 9, 0), 'en-GB', 'Yesterday', now), '01/11/26');
  assert.equal(formatChatTime(0, 'en-GB', 'Yesterday', now), '');
});
test('a bare attachment gets a label, text wins', () => {
  assert.equal(previewOf('hello', 'photo'), 'hello');
  assert.equal(previewOf('[media]', 'voice'), '🎤 Voice message');
  assert.equal(previewOf('', 'document'), '📄 File');
  assert.equal(previewOf('', undefined), undefined);
  assert.equal(previewOf('[media]', undefined), '[media]');
});
