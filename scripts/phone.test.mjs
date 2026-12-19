// How a contact's phone number is shown: in full by default, masked on request, hidden choice remembered.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contactPhone, displayPhone, maskPhone } from '../src/utils/phoneFormat.ts';
import { peerPhone } from '../src/utils/peerLanguage.ts';

test('a number is shown in full with a plus', () => {
  assert.equal(displayPhone('380635883160'), '+380635883160');
  assert.equal(displayPhone('+380 63 588 31 60'), '+380635883160');
  assert.equal(displayPhone(''), '');
});

test('a hidden number keeps only its last two digits', () => {
  assert.equal(maskPhone('380635883160'), '+••••••••••60');
  assert.equal(maskPhone('+37494315050').slice(-2), '50');
  assert.equal(maskPhone('12'), '+12');
  assert.equal(maskPhone('abc'), '');
});

test('the phone comes from a WhatsApp number id, not from a hidden @lid id', () => {
  assert.equal(peerPhone('37494315050@s.whatsapp.net', 'Anna', 'user'), '37494315050');
  assert.equal(peerPhone('202228652589221@lid', 'Anna Kostanyan', 'user'), null);
  assert.equal(peerPhone('120363431941167459@g.us', 'Group', 'group'), null);
});

test('hiding numbers is remembered on this device', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) };
  const { usePhoneStore } = await import('../src/store/phoneStore.ts?remember');
  assert.equal(usePhoneStore.getState().hidden, false);
  usePhoneStore.getState().setHidden(true);
  assert.equal(usePhoneStore.getState().hidden, true);
  assert.equal(store.get('vasya-phones-hidden'), '1');
  usePhoneStore.getState().setHidden(false);
  assert.equal(store.get('vasya-phones-hidden'), '0');
});

test('the number the server keeps for a hidden @lid chat wins, also for a named contact', () => {
  assert.equal(contactPhone('100000000000002@lid', 'Ann', 'user', '+15550000002'), '+15550000002');
  assert.equal(contactPhone('37494315050', '37494315050', 'user', '+15550000002'), '+15550000002');
  assert.equal(contactPhone('100000000000002@lid', 'Ann', 'user', 'not a number'), null);
  assert.equal(contactPhone('120363431941167459@g.us', 'Group', 'group', '+15550000002'), null);
  assert.equal(contactPhone('100000000000002@lid', 'Ann', 'user', undefined), null);
});

test('a bare number chat id is the phone; a hidden @lid id and groups have none', () => {
  assert.equal(contactPhone('37494315050', '37494315050', 'user'), '37494315050');
  assert.equal(contactPhone('37494315050@s.whatsapp.net', 'Anna', 'user'), '37494315050');
  assert.equal(contactPhone('202228652589221@lid', 'Anna Kostanyan', 'user'), null);
  assert.equal(contactPhone('120363431941167459@g.us', 'Group', 'group'), null);
  assert.equal(contactPhone(null, '+37494315050', 'user'), '+37494315050');
  assert.equal(contactPhone('12345', 'Short', 'user'), null);
});
