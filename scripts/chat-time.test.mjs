import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatChatTime, previewOf, MEDIA_KINDS } from '../src/utils/chatTime.ts';
import { en } from '../src/i18n/locales/en.ts';

const now = new Date(2026, 11, 16, 15, 0, 0);
const at = (y, mo, d, h, mi) => new Date(y, mo, d, h, mi).getTime() / 1000;
test('today shows the clock, yesterday a word, this week the weekday, older the date', () => {
  assert.match(formatChatTime(at(2026, 11, 16, 14, 4), 'en-GB', 'Yesterday', now), /14:04/);
  assert.equal(formatChatTime(at(2026, 11, 15, 23, 59), 'en-GB', 'Yesterday', now), 'Yesterday');
  assert.equal(formatChatTime(at(2026, 11, 14, 9, 0), 'en-GB', 'Yesterday', now), 'Monday'.length ? new Date(2026, 11, 14).toLocaleDateString('en-GB', { weekday: 'long' }) : '');
  assert.equal(formatChatTime(at(2026, 10, 1, 9, 0), 'en-GB', 'Yesterday', now), '01/11/26');
  assert.equal(formatChatTime(0, 'en-GB', 'Yesterday', now), '');
});
test('a bare attachment gets a translated label, text wins', () => {
  const L = (k) => `<${k}>`;
  assert.equal(previewOf('hello', 'photo', L), 'hello');
  assert.equal(previewOf('[media]', 'voice', L), '🎤 <media_voice>');
  assert.equal(previewOf('', 'document', L), '📄 <media_file>');
  assert.equal(previewOf('', 'mystery', L), '📎 <media_generic>');
  assert.equal(previewOf('', undefined, L), undefined);
  assert.equal(previewOf('[media]', undefined, L), '📎 <media_generic>');
});
test('every media label has an English string', () => {
  for (const { key } of Object.values(MEDIA_KINDS)) assert.ok(key in en, key);
  assert.ok('media_generic' in en);
});
