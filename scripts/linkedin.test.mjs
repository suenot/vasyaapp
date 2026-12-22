// LinkedIn: how an account's sign-in state is shown, and the chat list and history taken from the engine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/locales/en.ts';
import { isPending, linkedinStatusKey, needsSignIn, signedInOnce, signInPath } from '../src/services/linkedin.ts';
import { isProviderKind } from '../src/transport/providerRegistry.ts';

const account = (status, name = 'Ann Lee') => ({ account_id: 'linkedin-1', name, handle: name && 'ann-lee', status, error: null });

test('every state has an English string, an unknown one counts as not connected', () => {
  for (const status of ['signing_in', 'starting', 'ready', 'signed_out', 'error', 'new']) assert.ok(en[linkedinStatusKey(status)], status);
  assert.equal(linkedinStatusKey('new'), linkedinStatusKey('error'));
});

test('a state either settles by itself, asks for a sign-in, or is ready', () => {
  const kinds = Object.fromEntries(['signing_in', 'starting', 'ready', 'signed_out', 'error'].map((s) => [s, [isPending(account(s)), needsSignIn(account(s))]]));
  assert.deepEqual(kinds, {
    signing_in: [true, false], starting: [true, false], ready: [false, false], signed_out: [false, true], error: [false, true],
  });
});

test('an unfinished first sign-in cannot be opened and starts anew', () => {
  assert.equal(signedInOnce(account('error', '')), false);
  assert.equal(signInPath(account('error', '')), '/linkedin/accounts');
  assert.equal(signInPath(account('signed_out')), '/linkedin/accounts/linkedin-1/login');
});

test('LinkedIn accounts are recognised as a messenger provider', () => {
  assert.equal(isProviderKind('linkedin'), true);
});
