// Social networks read through their automation services: one table of networks, how an account's sign-in state is shown, and where a sign-in is asked for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { en } from '../src/i18n/locales/en.ts';
import { accountsPath, automationParams, automationStatusKey, isPending, needsSignIn, signedInOnce, signInPath } from '../src/services/automation.ts';
import { removeQuestion, serviceInfo, serviceName, SERVICES } from '../src/services/accountServices.ts';
import { AUTOMATION_KINDS, AUTOMATION_NETWORKS, isAutomationKind, isPublicKind } from '../src/transport/automationNetworks.ts';
import { isProviderKind, setProviderAccounts } from '../src/transport/providerRegistry.ts';
import { ProviderTransport, providerChatNumber } from '../src/transport/providers.ts';
import { useSettingsStore } from '../src/store/settingsStore.ts';

const account = (status, name = 'Ann Lee') => ({ account_id: 'x-1', name, handle: name && 'ann-lee', status, error: null });
const t = (key, params = {}) => Object.entries(params).reduce((text, [k, v]) => text.replace('{' + k + '}', v), en[key]);

test('every automation network is a messenger provider and can be added', () => {
  assert.deepEqual(AUTOMATION_KINDS, ['linkedin', 'x', 'instagram', 'pinterest', 'tiktok', 'threads', 'facebook', 'youtube']);
  for (const kind of AUTOMATION_KINDS) {
    assert.ok(isProviderKind(kind) && SERVICES.includes(kind), kind);
    assert.equal(serviceName(kind, t), AUTOMATION_NETWORKS[kind].name);
  }
  for (const other of ['telegram', 'whatsapp', 'toString', '', null, undefined]) assert.equal(isAutomationKind(other), false, String(other));
});

test('the shared strings name the network and its service', () => {
  for (const kind of AUTOMATION_KINDS) {
    const params = automationParams(kind);
    for (const key of ['automation_add', 'automation_help', 'automation_warning']) {
      const text = t(key, params);
      assert.ok(text.includes(params.network) && !text.includes('{'), kind + ' ' + key + ': ' + text);
    }
    assert.ok(t('automation_help', params).includes(kind + '-automation'));
    assert.ok(removeQuestion(kind, 'Ann Lee', t).endsWith('stay on ' + params.network + '.'));
  }
});

test('every state has an English string, an unknown one counts as not connected', () => {
  for (const status of ['signing_in', 'starting', 'ready', 'signed_out', 'error', 'new']) assert.ok(en[automationStatusKey(status)], status);
  assert.equal(automationStatusKey('new'), automationStatusKey('error'));
});

test('a state either settles by itself, asks for a sign-in, or is ready', () => {
  const kinds = Object.fromEntries(['signing_in', 'starting', 'ready', 'signed_out', 'error'].map((s) => [s, [isPending(account(s)), needsSignIn(account(s))]]));
  assert.deepEqual(kinds, {
    signing_in: [true, false], starting: [true, false], ready: [false, false], signed_out: [false, true], error: [false, true],
  });
});

test('an unfinished first sign-in cannot be opened and starts anew', () => {
  assert.equal(signedInOnce(account('error', '')), false);
  assert.equal(accountsPath('linkedin'), '/linkedin/accounts');
  assert.equal(signInPath('x', account('error', '')), '/x/accounts');
  assert.equal(signInPath('x', account('signed_out')), '/x/accounts/x-1/login');
});

test('only comments are a public kind', () => {
  assert.deepEqual(AUTOMATION_KINDS.filter(isPublicKind), ['youtube']);
  assert.equal(serviceInfo('youtube').hintKey, 'public_comments');
  assert.equal(serviceInfo('threads').hintKey, 'automation_hint');
  for (const other of ['telegram', 'whatsapp', 'toString', '', null, undefined]) assert.equal(isPublicKind(other), false, String(other));
});

test('a send says the text is public only when its caller did', async () => {
  const sent = [];
  const before = { fetch: globalThis.fetch, settings: useSettingsStore.getState() };
  useSettingsStore.setState({ localApiRunning: true, localApiToken: 'invented', localApiPort: 1 });
  globalThis.fetch = async (url, init) => {
    sent.push({ path: new URL(url).pathname, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ id: '1.a', chat_id: 'thread', text: 'Thanks', timestamp: 1, outgoing: true }));
  };
  setProviderAccounts([{ id: 'yt-1', provider: 'youtube' }]);
  try {
    const transport = new ProviderTransport({ isNative: false });
    const chatId = providerChatNumber('yt-1', 'thread');
    await transport.call('send_message', { accountId: 'yt-1', chatId, text: 'Thanks', public: true });
    await transport.call('send_message', { accountId: 'yt-1', chatId, text: 'Thanks', public: false });
    await transport.call('send_message', { accountId: 'yt-1', chatId, text: 'Thanks' });
  } finally {
    globalThis.fetch = before.fetch;
    useSettingsStore.setState(before.settings, true);
    setProviderAccounts([]);
  }
  assert.deepEqual(sent.map((s) => s.body), [{ text: 'Thanks', public: true }, { text: 'Thanks' }, { text: 'Thanks' }]);
  assert.equal(sent[0].path, '/api/v1/providers/youtube/accounts/yt-1/chats/thread/messages');
});
