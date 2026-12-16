import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepEditTarget, editableMessages } from '../src/services/editNavigation.ts';

const m = (id, extra = {}) => ({ id, chat_id: 1, text: 'm' + id, date: id, is_outgoing: true, ...extra });
const list = [m(1), m(2, { is_outgoing: false }), m(3, { media: [{}] }), m(4), m(5, { _optimistic: true }), m(6, { text: '  ' }), m(7)];

test('only own delivered text messages are editable', () => {
  assert.deepEqual(editableMessages(list).map((x) => x.id), [1, 4, 7]);
});
test('Up starts at the newest and walks to older ones, stopping at the oldest', () => {
  assert.equal(stepEditTarget(list, null, 'up'), 7);
  assert.equal(stepEditTarget(list, 7, 'up'), 4);
  assert.equal(stepEditTarget(list, 4, 'up'), 1);
  assert.equal(stepEditTarget(list, 1, 'up'), 1);
});
test('Down walks to newer ones and leaves edit mode after the newest', () => {
  assert.equal(stepEditTarget(list, 1, 'down'), 4);
  assert.equal(stepEditTarget(list, 4, 'down'), 7);
  assert.equal(stepEditTarget(list, 7, 'down'), 'exit');
  assert.equal(stepEditTarget(list, null, 'down'), null);
});
test('nothing editable means nothing happens', () => {
  assert.equal(stepEditTarget([m(2, { is_outgoing: false })], null, 'up'), null);
});
