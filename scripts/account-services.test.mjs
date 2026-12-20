// The network catalog is the one list behind the add-account picker, Settings > Accounts
// and the sidebar menu: every network in it needs its strings and a stable order.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/locales/en.ts';
import { SERVICES, serviceInfo, serviceName, serviceOf } from '../src/services/accountServices.ts';

test('networks are listed once, Telegram first', () => {
  assert.equal(new Set(SERVICES).size, SERVICES.length);
  assert.deepEqual(SERVICES.slice(0, 4), ['telegram', 'whatsapp', 'email', 'discord']);
});

test('every network has a name, a hint and remove strings in English', () => {
  const t = (key) => en[key];
  for (const kind of SERVICES) {
    const info = serviceInfo(kind);
    assert.ok(serviceName(kind, t), kind + ': name');
    for (const key of [info.nameKey, info.hintKey, info.removeKey, info.removeConfirmKey].filter(Boolean)) {
      assert.ok(typeof en[key] === 'string' && en[key].trim(), kind + ': missing English string ' + key);
    }
  }
});

test('accounts without a kind are Telegram', () => {
  assert.equal(serviceOf({}), 'telegram');
  assert.equal(serviceOf({ kind: 'email' }), 'email');
});
