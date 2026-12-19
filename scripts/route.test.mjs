// The web address names the open account, chat and topic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseRoute, routePath } from '../src/utils/route.ts';

const ACC = '3f2b8c1e-9a4d-4e6b-8f10-2c3d4e5f6a7b';

test('parses account, chat and topic', () => {
  assert.deepEqual(parseRoute('/'), {});
  assert.deepEqual(parseRoute(`/a/${ACC}`), { accountId: ACC });
  assert.deepEqual(parseRoute(`/a/${ACC}/c/-1001234567890`), { accountId: ACC, chatId: -1001234567890 });
  assert.deepEqual(parseRoute(`/a/${ACC}/c/42/t/7/`), { accountId: ACC, chatId: 42, topicId: 7 });
});

test('ignores malformed parts', () => {
  assert.deepEqual(parseRoute('/settings'), {});
  assert.deepEqual(parseRoute('/a/'), {});
  assert.deepEqual(parseRoute('/a/<script>'), {});
  assert.deepEqual(parseRoute(`/a/${ACC}/c/abc`), { accountId: ACC });
  assert.deepEqual(parseRoute(`/a/${ACC}/c/99999999999999999999`), { accountId: ACC });
  assert.deepEqual(parseRoute(`/a/${ACC}/c/5/t/x`), { accountId: ACC, chatId: 5 });
});

test('builds the same path back', () => {
  assert.equal(routePath({}), '/');
  assert.equal(routePath({ chatId: 5 }), '/');
  assert.equal(routePath({ accountId: ACC }), `/a/${ACC}`);
  assert.equal(routePath({ accountId: ACC, chatId: -100, topicId: 3 }), `/a/${ACC}/c/-100/t/3`);
  assert.equal(routePath({ accountId: ACC, topicId: 3 }), `/a/${ACC}`);
  for (const path of [`/a/${ACC}`, `/a/${ACC}/c/-1001`, `/a/${ACC}/c/1/t/2`]) assert.equal(routePath(parseRoute(path)), path);
});

test('an agent page has its own address', () => {
  assert.deepEqual(parseRoute('/p/avanroad'), { pageId: 'avanroad' });
  assert.deepEqual(parseRoute('/p/Bad_Id'), {});
  assert.deepEqual(parseRoute('/p/'), {});
  assert.equal(routePath({ pageId: 'avanroad' }), '/p/avanroad');
  assert.equal(routePath({ pageId: 'x', accountId: ACC }), '/p/x');
});
