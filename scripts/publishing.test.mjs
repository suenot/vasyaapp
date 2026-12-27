// Posts to the social networks: what a draft may hold, and what the app concludes from the answers of the service.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { acceptedTypes, audienceOf, draftProblem, kindOf, newRequestId, textLength } from '../src/services/publishing.ts';
import { usePostStore } from '../src/store/postStore.ts';
import { useSettingsStore } from '../src/store/settingsStore.ts';

const photo = { id: 'photo', min_files: 1, max_files: 1, types: ['.jpg', '.png'], max_bytes: 2 * 1024 ** 2, needs_text: false };
const X = { kinds: [{ id: 'text', min_files: 0, max_files: 0, types: [], max_bytes: 0, needs_text: true }, photo, { ...photo, id: 'carousel', min_files: 2, max_files: 4 }], max_text: 10, audiences: ['public'], ai_label: false };
const TIKTOK = { ...X, kinds: X.kinds.slice(1), audiences: ['public', 'friends', 'private'], ai_label: true };
const picture = (name = 'a.jpg', size = 3) => new File([new Uint8Array(size)], name, { type: 'image/jpeg' });
const draft = (text, files = []) => ({ text, files, audience: null, aiGenerated: false });

test('the files decide the kind of post', () => {
  assert.equal(kindOf(X, [])?.id, 'text');
  assert.equal(kindOf(X, [{ name: 'A.JPG' }])?.id, 'photo');
  assert.equal(kindOf(X, [{ name: 'a.jpg' }, { name: 'b.png' }])?.id, 'carousel');
  assert.equal(kindOf(X, [{ name: 'a.gif' }]), undefined);
  assert.equal(kindOf(X, [{ name: 'jpg' }]), undefined);
  assert.equal(acceptedTypes(X), '.jpg,.png');
});

test('a draft is checked before it is sent', () => {
  assert.equal(draftProblem('x', X, draft('  ')), 'empty');
  assert.equal(draftProblem('x', X, draft('hello')), null);
  assert.equal(draftProblem('x', X, draft('', [picture()])), null);
  assert.equal(draftProblem('x', X, draft('hello world')).key, 'post_text_too_long');
  assert.equal(draftProblem('tiktok', TIKTOK, draft('')), 'empty');
  assert.equal(draftProblem('tiktok', TIKTOK, draft('hello')).key, 'post_needs_media');
  assert.equal(draftProblem('x', X, draft('', [picture('a.gif')])).key, 'post_files_refused');
  assert.deepEqual(draftProblem('x', X, draft('', [picture('a.jpg', photo.max_bytes + 1)])), { key: 'post_file_too_large', params: { name: 'a.jpg', size: '2 MB' } });
  assert.equal(textLength(' 👍👍 '), 2);
});

test('an audience the network does not have falls back to its default', () => {
  assert.equal(audienceOf(TIKTOK, 'friends'), 'friends');
  assert.equal(audienceOf(X, 'friends'), 'public');
  assert.equal(audienceOf(TIKTOK, null), 'public');
  assert.notEqual(newRequestId(), newRequestId());
});

const realFetch = globalThis.fetch;
const realTimeout = globalThis.setTimeout;
const { localApiRunning, localApiToken, localApiPort } = useSettingsStore.getState();
afterEach(() => {
  globalThis.fetch = realFetch;
  globalThis.setTimeout = realTimeout;
  useSettingsStore.setState({ localApiRunning, localApiToken, localApiPort });
  usePostStore.setState({ post: null, networks: {} });
  usePostStore.getState().edit({ text: '', files: [], audience: null, aiGenerated: false });
});

/** The engine's answers in order; a function throws like a lost connection. */
function server(answers) {
  const calls = [];
  useSettingsStore.setState({ localApiRunning: true, localApiToken: 'test', localApiPort: 1 });
  globalThis.setTimeout = (run) => realTimeout(run, 0);
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body });
    const [status, body] = answers.shift() ?? [500, { error: 'no answer left' }];
    if (status === 0) throw new TypeError('connection lost');
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  usePostStore.setState({ networks: { x: X, tiktok: TIKTOK } });
  return calls;
}
const post = () => usePostStore.getState().post;
const store = () => usePostStore.getState();

test('a post is sent as a form, followed until it is published, and the draft is cleared', async () => {
  const calls = server([[202, { status: 'preparing' }], [200, { status: 'submitting' }], [200, { status: 'published', url: 'https://x.com/a/status/1' }]]);
  store().edit({ text: 'hello', files: [picture()], audience: 'friends', aiGenerated: true });
  await store().publish('tiktok', 'acc 1');
  assert.match(calls[0].url, /\/tiktok\/accounts\/acc%201\/posts\?public=true$/);
  const parts = [...calls[0].body.entries()];
  assert.deepEqual(parts.map(([name]) => name), ['post', 'media']);
  const { request_id, ...rest } = JSON.parse(parts[0][1]);
  assert.deepEqual(rest, { text: 'hello', audience: 'friends', ai_generated: true });
  assert.equal(parts[1][1].name, 'a.jpg');
  assert.ok(calls[1].url.endsWith('/posts/' + request_id));
  assert.equal(post().status, 'published');
  assert.equal(post().url, 'https://x.com/a/status/1');
  assert.equal(store().draft.text, '');
});

test('a refusal keeps the draft, and the same draft keeps its id', async () => {
  const calls = server([[400, { error: 'too long' }], [200, { status: 'published' }]]);
  store().edit({ text: 'hello' });
  await store().publish('x', 'a');
  assert.equal(post().status, 'failed');
  assert.match(post().error, /too long/);
  assert.equal(store().draft.text, 'hello');
  store().dismiss();
  await store().publish('x', 'a');
  const ids = calls.map((call) => JSON.parse(call.body.get('post')).request_id);
  assert.equal(ids[0], ids[1]);
});

test('an edited draft and a draft sent again after an unclear result are new posts', async () => {
  const calls = server([[200, { status: 'failed' }], [200, { status: 'uncertain' }], [200, { status: 'published' }]]);
  store().edit({ text: 'one' });
  await store().publish('x', 'a');
  store().edit({ text: 'two' });
  await store().publish('x', 'a');
  assert.equal(post().status, 'uncertain');
  store().dismiss();
  await store().publish('x', 'a');
  assert.equal(new Set(calls.map((call) => JSON.parse(call.body.get('post')).request_id)).size, 3);
});

test('a lost answer is looked up and never sent twice', async () => {
  const calls = server([[0], [200, { status: 'published' }]]);
  store().edit({ text: 'hello' });
  await store().publish('x', 'a');
  assert.deepEqual(calls.map((call) => call.method), ['POST', 'GET']);
  assert.equal(post().status, 'published');
});

test('a post the service never received may be sent again; without any answer it stays unknown', async () => {
  server([[0], [404, { error: 'unknown request' }]]);
  store().edit({ text: 'hello' });
  await store().publish('x', 'a');
  assert.equal(post().status, 'failed');
  store().dismiss();
  server([[0], [0], [0], [0], [0]]);
  await store().publish('x', 'a');
  assert.equal(post().status, 'unknown');
  server([[200, { status: 'published' }]]);
  await store().check();
  assert.equal(post().status, 'published');
});

test('a post that was on its way before a reload is shown again, a settled one is not', async () => {
  server([[200, { posts: [{ request_id: 'old', status: 'published' }] }]]);
  await store().adopt('x', 'a');
  assert.equal(post(), null);
  server([[200, { posts: [{ request_id: 'old', status: 'submitting' }] }], [200, { status: 'published' }]]);
  await store().adopt('x', 'a');
  assert.equal(post().request, 'old');
  assert.equal(post().status, 'published');
});
