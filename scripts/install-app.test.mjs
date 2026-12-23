// The install button leads through the certificate, the named address and the browser's own offer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installStep } from '../src/services/installApp.ts';

const url = 'https://vasyapp.local';
const at = (over) => installStep({
  installed: false, supported: true, local: { url, trusted: true, asking: false }, origin: url, accepted: true, ready: true, ...over,
});

test('an untrusted certificate comes first, at either address', () => {
  const local = { url, trusted: false, asking: false };
  assert.equal(at({ local, accepted: null, ready: false }), 'trust');
  assert.equal(at({ local, origin: 'http://127.0.0.1:8791' }), 'trust');
});

test('the 127.0.0.1 page moves to the named address', () => {
  assert.equal(at({ origin: 'http://127.0.0.1:8791' }), 'move');
});

test('trusted, but the running browser still refuses it', () => {
  assert.equal(at({ accepted: false, ready: false }), 'restart');
});

test('ready: the browser asks; nothing to offer before that or after the install', () => {
  assert.equal(at({}), 'prompt');
  assert.equal(at({ ready: false }), null);
  assert.equal(at({ installed: true }), null);
});

test('the installed app still renews its certificate', () => {
  assert.equal(at({ installed: true, local: { url, trusted: false, asking: false } }), 'trust');
});

test('a hosted page has only the browser offer, and a browser without installing has none', () => {
  assert.equal(at({ local: null, accepted: null }), 'prompt');
  assert.equal(at({ local: null, accepted: null, ready: false }), null);
  assert.equal(at({ supported: false, local: { url, trusted: false, asking: false } }), null);
});
