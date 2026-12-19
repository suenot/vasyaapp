// Account folders in the left rail: drag and drop, folders and what the rail shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLayout, withAccounts, visibleRail, applyDrop, newFolderWith, takeOutOfFolder,
  ungroup, updateFolder, nudge, forgetAccount, folderLabel, nextColor, placePages,
} from '../src/store/railLayout.ts';

const A = (id) => ({ kind: 'account', id });
const F = (id, accounts, extra = {}) => ({ kind: 'folder', id, name: '', color: 'blue', open: false, accounts, ...extra });
const shape = (layout) => layout.map((e) => (e.kind === 'account' ? e.id : e.id + '[' + e.accounts.join(',') + ']')).join(' ');
const acc = (id) => ({ kind: 'account', id });
const fold = (id) => ({ kind: 'folder', id });

test('new accounts go to the end in their order; gone ones are hidden but kept', () => {
  const layout = [A('b'), F('f', ['c', 'gone'])];
  assert.equal(shape(withAccounts(layout, ['a', 'b', 'c'])), 'b f[c,gone] a');
  assert.equal(shape(visibleRail(layout, ['a', 'b', 'c'])), 'b f[c] a');
  assert.equal(shape(visibleRail([F('f', ['gone'])], ['a'])), 'a');
});

test('visibleRail keeps unchanged entries by identity', () => {
  const folder = F('f', ['a', 'b']);
  assert.equal(visibleRail([folder], ['a', 'b'])[0], folder);
});

test('parseLayout drops junk, repeats and empty folders', () => {
  const raw = [A('a'), A('a'), { kind: 'x', id: 'y' }, F('f', ['a', 'b'], { color: 'neon', name: 7 }), F('g', []), F('f', ['c']), null];
  const out = parseLayout(raw);
  assert.equal(shape(out), 'a f[b]');
  assert.equal(out[1].color, 'blue');
  assert.equal(out[1].name, '');
  assert.deepEqual(parseLayout('nope'), []);
});

test('reorder loose accounts', () => {
  const ids = ['a', 'b', 'c'];
  assert.equal(shape(applyDrop([], ids, acc('c'), { at: 'before', item: acc('a') }, 'n')), 'c a b');
  assert.equal(shape(applyDrop([], ids, acc('a'), { at: 'end' }, 'n')), 'b c a');
  assert.equal(shape(applyDrop([], ids, acc('a'), { at: 'after', item: acc('b') }, 'n')), 'b a c');
});

test('dropping an account onto another makes a closed folder in its place', () => {
  const out = applyDrop([], ['a', 'b', 'c'], acc('c'), { at: 'merge', account: 'a' }, 'n');
  assert.equal(shape(out), 'n[a,c] b');
  assert.equal(out[0].open, false);
});

test('into a folder, next to an account in a folder, and out of it', () => {
  const layout = [A('a'), F('f', ['b', 'c'])];
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(shape(applyDrop(layout, ids, acc('a'), { at: 'into', folder: 'f' }, 'n')), 'f[b,c,a] d');
  assert.equal(shape(applyDrop(layout, ids, acc('d'), { at: 'before', item: acc('c') }, 'n')), 'a f[b,d,c]');
  assert.equal(shape(applyDrop(layout, ids, acc('d'), { at: 'merge', account: 'b' }, 'n')), 'a f[b,d,c]');
  assert.equal(shape(applyDrop(layout, ids, acc('b'), { at: 'before', item: acc('a') }, 'n')), 'b a f[c] d');
});

test('a folder left empty disappears', () => {
  const out = applyDrop([F('f', ['a']), A('b')], ['a', 'b'], acc('a'), { at: 'after', item: acc('b') }, 'n');
  assert.equal(shape(out), 'b a');
});

test('folders move as a whole and never nest', () => {
  const layout = [A('a'), F('f', ['b', 'c']), F('g', ['d'])];
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(shape(applyDrop(layout, ids, fold('g'), { at: 'before', item: acc('a') }, 'n')), 'g[d] a f[b,c]');
  assert.equal(shape(applyDrop(layout, ids, fold('g'), { at: 'before', item: acc('c') }, 'n')), 'a g[d] f[b,c]');
  assert.equal(shape(applyDrop(layout, ids, fold('f'), { at: 'end' }, 'n')), 'a g[d] f[b,c]');
  assert.equal(applyDrop(layout, ids, fold('f'), { at: 'into', folder: 'g' }, 'n'), layout);
});

test('no change returns the same layout object', () => {
  const layout = [A('a'), A('b')];
  assert.equal(applyDrop(layout, ['a', 'b'], acc('a'), { at: 'before', item: acc('b') }, 'n'), layout);
  assert.equal(applyDrop(layout, ['a', 'b'], acc('a'), { at: 'merge', account: 'a' }, 'n'), layout);
  assert.equal(applyDrop(layout, ['a', 'b'], acc('a'), { at: 'after', item: acc('a') }, 'n'), layout);
});

test('new folder from the menu: open, at the account place, after its old folder', () => {
  const ids = ['a', 'b', 'c'];
  const out = newFolderWith([], ids, 'b', 'n');
  assert.equal(shape(out), 'a n[b] c');
  assert.equal(out[1].open, true);
  assert.equal(shape(newFolderWith([F('f', ['a', 'b'])], ids, 'a', 'n')), 'f[b] n[a] c');
});

test('take out, ungroup, rename', () => {
  const layout = [F('f', ['a', 'b']), A('c')];
  const ids = ['a', 'b', 'c'];
  assert.equal(shape(takeOutOfFolder(layout, ids, 'a')), 'f[b] a c');
  assert.equal(shape(ungroup(layout, 'f')), 'a b c');
  assert.equal(updateFolder(layout, 'f', { name: 'x'.repeat(100) })[0].name.length, 64);
});

test('keyboard nudge stays inside the folder or among top-level items', () => {
  const layout = [A('a'), F('f', ['b', 'c'])];
  const ids = ['a', 'b', 'c'];
  assert.equal(shape(nudge(layout, ids, acc('c'), -1)), 'a f[c,b]');
  assert.equal(nudge(layout, ids, acc('b'), -1), layout);
  assert.equal(shape(nudge(layout, ids, acc('a'), 1)), 'f[b,c] a');
  assert.equal(shape(nudge(layout, ids, fold('f'), -1)), 'f[b,c] a');
});

test('forget a removed account; label and colours', () => {
  assert.equal(shape(forgetAccount([F('f', ['a']), A('b')], 'a')), 'b');
  assert.equal(folderLabel({ name: ' ', accounts: ['a', 'b'] }, (id) => id.toUpperCase()), 'A, B');
  assert.equal(folderLabel({ name: 'Work', accounts: ['a'] }, () => 'x'), 'Work');
  assert.equal(nextColor([F('f', ['a'])]), 'green');
});

test('agent pages go into the folder their group names, once', () => {
  const layout = [A('t1'), F('work', ['w1', 'w2'], { name: 'Avanroad' }), A('t2')];
  const pages = [{ railId: 'page:a', group: 'w2' }, { railId: 'page:b', group: 'avanroad' }, { railId: 'page:c', group: 't2' }, { railId: 'page:d', group: '' }];
  const { layout: placed, hints } = placePages(layout, pages, {});
  assert.equal(shape(placed), 't1 work[w1,w2,page:a,page:b] t2 page:c');
  assert.deepEqual(hints, { 'page:a': 'w2', 'page:b': 'avanroad', 'page:c': 't2' });
  // Once placed, the owner's own move stays: the same group does not pull the page back.
  const moved = applyDrop(placed, ['t1', 'w1', 'w2', 't2', 'page:a'], A('page:a'), { at: 'end' }, '');
  const again = placePages(moved, pages, hints);
  assert.equal(again.layout, moved);
  assert.equal(again.hints, hints);
  // A new group moves it again.
  assert.equal(shape(placePages(moved, [{ railId: 'page:a', group: 't1' }], hints).layout), 't1 page:a work[w1,w2,page:b] t2 page:c');
  // A group that names nothing here yet is not remembered, so it is tried again later.
  const none = placePages(layout, [{ railId: 'page:x', group: 'nobody' }], {});
  assert.equal(none.layout, layout);
  assert.deepEqual(none.hints, {});
});
