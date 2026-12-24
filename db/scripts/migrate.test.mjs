import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const runner = fileURLToPath(new URL('./migrate.mjs', import.meta.url));
const testUrl = 'postgresql://127.0.0.1:5434/transit_companion_test';

for (const [name, overrides] of Object.entries({
  'implicit development target': {},
  'explicit development target': { POSTGRES_DB: 'transit_companion' },
  'conflicting URLs': { POSTGRES_DB: 'transit_companion_test', DATABASE_URL: testUrl.replace('_test', '') },
  'external host': { POSTGRES_DB: 'transit_companion_test', DATABASE_URL_TEST: testUrl.replace('127.0.0.1', 'example.org') },
  'malformed URL': { DATABASE_URL_TEST: 'invalid' },
})) {
  test(`rejects ${name} before invoking Docker`, () => {
    const result = spawnSync(process.execPath, [runner], {
      env: { PATH: '', DATABASE_URL_TEST: testUrl, ...overrides },
      encoding: 'utf8',
      timeout: 5000,
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Refusing migration: set POSTGRES_DB/);
    assert.doesNotMatch(result.stdout, /Applying migration/);
  });
}
