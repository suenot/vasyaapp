// A reload must not leave the user on the add-account screen while accounts are signed in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startAccountId } from '../src/store/startAccount.ts';

test('keeps the open account', () => {
  assert.equal(startAccountId(['a', 'b'], 'b', 'a'), 'b');
});

test('an unfinished add returns to the account open before it', () => {
  assert.equal(startAccountId(['a', 'b'], null, 'b'), 'b');
});

test('falls back to the first account when the saved ones are gone', () => {
  assert.equal(startAccountId(['a', 'b'], 'gone', 'also-gone'), 'a');
  assert.equal(startAccountId(['a', 'b'], null, null), 'a');
});

test('no accounts: the add-account screen', () => {
  assert.equal(startAccountId([], null, 'a'), null);
});
