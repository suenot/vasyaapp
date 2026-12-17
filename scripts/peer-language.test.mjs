import test from 'node:test';
import assert from 'node:assert/strict';
import { phoneLanguage, peerPhone, translationTargets } from '../src/utils/peerLanguage.ts';
import { createHold } from '../src/utils/longPress.ts';

test('phoneLanguage reads the calling code', () => {
  assert.equal(phoneLanguage('+995599027086'), 'ka');
  assert.equal(phoneLanguage('995 599 027 086'), 'ka');
  assert.equal(phoneLanguage('+7 916 123-45-67'), 'ru');
  assert.equal(phoneLanguage('380501234567'), 'uk');
  assert.equal(phoneLanguage('+4915112345678'), 'de');
  assert.equal(phoneLanguage('+886912345678'), 'zh');
  assert.equal(phoneLanguage('12'), null);
  assert.equal(phoneLanguage(''), null);
  assert.equal(phoneLanguage(undefined), null);
});

test('peerPhone: a WhatsApp number id or a title that is the number; groups and lid ids have none', () => {
  assert.equal(peerPhone('995599027086@s.whatsapp.net', 'x', 'user'), '995599027086');
  assert.equal(peerPhone('995599027086:12@s.whatsapp.net', 'x', 'user'), '995599027086');
  assert.equal(peerPhone('154628184350723@lid', 'Contact …1627', 'user'), null);
  assert.equal(peerPhone('120363431941167459@g.us', 'Avonroad', 'group'), null);
  assert.equal(peerPhone(null, '+995 599 02 70 86', 'user'), '+995 599 02 70 86');
  assert.equal(peerPhone(null, '+995599027086 (You)', 'user'), null);
  assert.equal(peerPhone(null, 'Anna', 'user'), null);
  assert.equal(peerPhone('995599027086@s.whatsapp.net', 'x', 'group'), null);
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
