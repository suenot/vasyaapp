// Every UI language has a locale file whose keys are English keys, which
// covers all keys except language-neutral ones, and keeps every {placeholder}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { en } from '../src/i18n/locales/en.ts';
import { LANGUAGES } from '../src/i18n/languages.ts';

const NEUTRAL = new Set(['login_phone_placeholder', 'login_code_placeholder', 'storage_backend_url_placeholder', 'id']);
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

test('language codes are unique', () => {
  const codes = LANGUAGES.map((l) => l.code);
  assert.equal(new Set(codes).size, codes.length);
});

for (const { code } of LANGUAGES.filter((l) => l.code !== 'en')) {
  test(`locale ${code}`, async () => {
    const path = new URL(`../src/i18n/locales/${code}.ts`, import.meta.url);
    assert.ok(existsSync(path), `missing src/i18n/locales/${code}.ts`);
    const table = (await import(path.href)).default;
    for (const [key, value] of Object.entries(table)) {
      assert.ok(key in en, `${code}: unknown key ${key}`);
      assert.ok(typeof value === 'string' && value.trim(), `${code}: empty ${key}`);
      assert.equal(placeholders(value), placeholders(en[key]), `${code}: placeholders of ${key}`);
    }
    const missing = Object.keys(en).filter((k) => !(k in table) && !NEUTRAL.has(k));
    assert.deepEqual(missing, [], `${code}: untranslated keys`);
  });
}
