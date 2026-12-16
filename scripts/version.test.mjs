// One version source: package.json. The Tauri config reads it; Cargo.toml and
// Cargo.lock must carry the same number; the MCP server reads its own manifest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('desktop shell versions follow package.json', () => {
  assert.equal(JSON.parse(read('src-tauri/tauri.conf.json')).version, '../package.json');
  assert.equal(read('src-tauri/Cargo.toml').match(/^version = "(.+)"/m)?.[1], pkg.version);
  assert.equal(read('src-tauri/Cargo.lock').match(/name = "telegram-client"\nversion = "(.+)"/)?.[1], pkg.version);
});

test('the app and the MCP server read their version from the manifest', () => {
  assert.match(read('src/version.ts'), /from '\.\.\/package\.json'/);
  const mcp = read('src-tauri/vasya-mcp/src/index.ts');
  assert.match(mcp, /new McpServer\(\{ name: "vasya-mcp", version: VERSION \}\)/);
  assert.doesNotMatch(mcp, /version: "\d+\.\d+\.\d+"/);
});
