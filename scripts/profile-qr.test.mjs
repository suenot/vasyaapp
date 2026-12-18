// "My QR code": the link drawn for Telegram and WhatsApp accounts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { telegramQrLink, whatsappQrLink } from '../src/utils/profileQr.ts';

test('telegram prefers the username, then the phone', () => {
  assert.equal(telegramQrLink('durov', '+7 900 000-00-00'), 'https://t.me/durov');
  assert.equal(telegramQrLink(null, '+7 900 000-00-00'), 'https://t.me/+79000000000');
  assert.equal(telegramQrLink('', ''), null);
});

test('whatsapp links the bare digits of the number', () => {
  assert.equal(whatsappQrLink('+1 555 000-1111'), 'https://wa.me/15550001111');
  assert.equal(whatsappQrLink('15550001111'), 'https://wa.me/15550001111');
  assert.equal(whatsappQrLink(null), null);
  assert.equal(whatsappQrLink('+'), null);
});
