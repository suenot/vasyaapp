import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emailPresetFor } from '../src/services/emailPresets.ts';

test('well-known providers get their servers and ports', () => {
  assert.deepEqual(emailPresetFor('Anton@Gmail.com'), { imap: 'imap.gmail.com', imapPort: 993, smtp: 'smtp.gmail.com', smtpPort: 465, notes: ['app_password'] });
  assert.equal(emailPresetFor('a@icloud.com').smtpPort, 587);
  assert.equal(emailPresetFor('a@yahoo.co.uk').imap, 'imap.mail.yahoo.com');
  assert.equal(emailPresetFor('a@outlook.com').smtp, 'smtp-mail.outlook.com');
});
test('proton only works through the local Bridge', () => {
  const p = emailPresetFor('me@proton.me');
  assert.equal(p.imapPort, 1143);
  assert.deepEqual(p.notes, ['proton_bridge']);
});
test('unknown providers and bad input give nothing', () => {
  assert.equal(emailPresetFor('a@my-company.example'), null);
  for (const d of ['yandex.ru', 'ya.ru', 'mail.ru', 'inbox.ru', 'rambler.ru', 'ukr.net']) assert.equal(emailPresetFor('a@' + d), null, d);
  assert.equal(emailPresetFor('a@'), null);
  assert.equal(emailPresetFor(''), null);
});
