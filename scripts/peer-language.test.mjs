import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneLanguage, peerPhone, translationTargets } from '../src/utils/peerLanguage.ts';
import { createHold } from '../src/utils/longPress.ts';

test('phoneLanguage reads the calling code', () => {
  assert.equal(phoneLanguage('+995500000000'), 'ka');
  assert.equal(phoneLanguage('995 500 000 000'), 'ka');
  assert.equal(phoneLanguage('+7 900 000-00-00'), 'ru');
  assert.equal(phoneLanguage('380440000000'), 'uk');
  assert.equal(phoneLanguage('+49300000000'), 'de');
  assert.equal(phoneLanguage('+85200000000'), 'zh');
  assert.equal(phoneLanguage('12'), null);
  assert.equal(phoneLanguage(''), null);
  assert.equal(phoneLanguage(undefined), null);
});

test('phoneLanguage: Ukrainian, Polish, Latvian, Lithuanian, Estonian, Turkish, Romanian', () => {
  const cases = { '+380440000000': 'uk', '+48600000000': 'pl', '+37120000000': 'lv', '+37060000000': 'lt', '+37250000000': 'et', '+905000000000': 'tr', '+37360000000': 'ro' };
  for (const [phone, language] of Object.entries(cases)) assert.equal(phoneLanguage(phone), language, phone);
  assert.equal(phoneLanguage('+380 44 000 0000'), 'uk');
});

test('peerPhone: a WhatsApp number id or a title that is the number; group and lid ids have none', () => {
  assert.equal(peerPhone('995500000000@s.whatsapp.net', 'x', 'user'), '995500000000');
  assert.equal(peerPhone('995500000000:12@s.whatsapp.net', 'x', 'user'), '995500000000');
  assert.equal(peerPhone('100000000000000@lid', 'Contact …0000', 'user'), null);
  assert.equal(peerPhone('120363000000000000@g.us', 'Team', 'group'), null);
  assert.equal(peerPhone(null, '+995 500 00 00 00', 'user'), '+995 500 00 00 00');
  assert.equal(peerPhone(null, '+995500000000 (You)', 'user'), null);
  assert.equal(peerPhone(null, 'Anna', 'user'), null);
  assert.equal(peerPhone('995500000000@s.whatsapp.net', 'x', 'group'), null);
});

test('peerPhone: a number written inside the title of a group, a business chat or a contact', () => {
  assert.equal(peerPhone('120363000000000000@g.us', 'Cargo Kyiv | ГРУЗЫ 🚛 +380440000000 📲', 'group'), '+380440000000');
  assert.equal(peerPhone('120363000000000000@g.us', 'Cargo +380 44 000 0000', 'group'), '+380 44 000 0000');
  assert.equal(peerPhone('100000000000000@lid', 'Anna +48 600 000 000', 'user'), '+48 600 000 000');
  assert.equal(peerPhone(null, 'Cargo +7 (900) 000-00-00, Kyiv', 'group'), '+7 (900) 000-00-00');
  assert.equal(peerPhone(null, 'Cargo +380 44 000 0000 (2026)', 'user'), '+380 44 000 0000');
  assert.equal(peerPhone(null, 'Plan +1000', 'group'), null);
  assert.equal(peerPhone(null, 'Plan +1000 - 2', 'user'), null);
});

test('translationTargets: the app language, English and the contact, each once', () => {
  assert.deepEqual(translationTargets('ru', 'ka').map((t) => t.code), ['ru', 'en', 'ka']);
  assert.deepEqual(translationTargets('en', 'ka').map((t) => t.code), ['en', 'ka']);
  assert.deepEqual(translationTargets('ru', 'ru').map((t) => t.code), ['ru', 'en']);
  assert.deepEqual(translationTargets('ru', 'en').map((t) => t.code), ['ru', 'en']);
  assert.deepEqual(translationTargets('ru', null).map((t) => t.code), ['ru', 'en']);
});

test('createHold: a short press is a press, a long one fires once and is not a press', async () => {
  let fired = 0;
  const hold = createHold(20, () => fired++);
  hold.start();
  hold.start(); // key repeat
  assert.equal(hold.end(), true);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(fired, 0);
  hold.start();
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(fired, 1);
  assert.equal(hold.fired, true);
  assert.equal(hold.end(), false);
  hold.start();
  assert.equal(hold.fired, false);
  hold.reset();
});
