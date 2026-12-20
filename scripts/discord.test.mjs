// Discord helpers: how a bot's gateway state and a waiting message are described, and the watched-channel list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/locales/en.ts';
import { gatewayNeedsAction, gatewayStatusKey, reasonKey, toggleWatched } from '../src/services/discord.ts';
import { isProviderKind } from '../src/transport/providerRegistry.ts';

test('gateway states map to a line, and only a refused token or intent needs the person', () => {
  assert.equal(gatewayStatusKey('ready'), 'discord_status_ready');
  assert.equal(gatewayStatusKey('closed 4014'), 'discord_status_intent');
  assert.equal(gatewayStatusKey('closed 4004'), 'discord_status_token');
  for (const other of ['connecting', 'off', 'error', 'stopped', 'closed', 'closed 1000', '']) {
    assert.equal(gatewayStatusKey(other), 'discord_status_off', other);
  }
  assert.equal(gatewayNeedsAction('closed 4014'), true);
  assert.equal(gatewayNeedsAction('closed 4004'), true);
  assert.equal(gatewayNeedsAction('ready'), false);
  assert.equal(gatewayNeedsAction('connecting'), false);
});

test('every reason and state has an English string', () => {
  for (const reason of ['dm', 'mention', 'reply', 'question']) assert.ok(en[reasonKey(reason)], reason);
  for (const state of ['ready', 'closed 4014', 'closed 4004', 'off']) assert.ok(en[gatewayStatusKey(state)], state);
});

test('switching a channel on or off keeps the others and never repeats one', () => {
  assert.deepEqual(toggleWatched([], '5', true), ['5']);
  assert.deepEqual(toggleWatched(['5'], '5', true), ['5']);
  assert.deepEqual(toggleWatched(['5', '6'], '5', false), ['6']);
  assert.deepEqual(toggleWatched(['6'], '5', false), ['6']);
});

test('Discord accounts are recognised as a messenger provider', () => {
  assert.equal(isProviderKind('discord'), true);
  assert.equal(isProviderKind('whatsapp'), true);
  assert.equal(isProviderKind('telegram'), false);
  assert.equal(isProviderKind(undefined), false);
});
