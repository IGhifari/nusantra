#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const migrationsDir = path.join(rootDir, 'db', 'migrations');

const pgUser = process.env.POSTGRES_USER || 'postgres';
const pgDb = process.env.POSTGRES_DB || 'transit_companion';

// Compose runs psql inside the db container. Host URLs cannot select its target.
const { DATABASE_URL, DATABASE_URL_TEST } = process.env;
if (DATABASE_URL_TEST !== undefined || DATABASE_URL !== undefined) {
  const matchesTarget = (value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return ['postgres:', 'postgresql:'].includes(url.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      url.pathname === '/' + pgDb && !url.search && !url.hash;
  };
  if ((DATABASE_URL !== undefined && !matchesTarget(DATABASE_URL)) ||
      (DATABASE_URL_TEST !== undefined && (!matchesTarget(DATABASE_URL_TEST) || !/^[a-z0-9_]+_test$/.test(pgDb) ||
        (DATABASE_URL && DATABASE_URL !== DATABASE_URL_TEST)))) {
    console.error('Refusing migration: set POSTGRES_DB explicitly to match the local database URLs.');
    process.exit(1);
  }
  const target = new URL(DATABASE_URL_TEST ?? DATABASE_URL);
  const port = target.port || '5432';
  const hosts = target.hostname === '[::1]' ? ['[::]', '[::1]'] : ['0.0.0.0', '127.0.0.1'];
  const binding = spawnSync('docker', ['compose', 'port', 'db', '5432'], { encoding: 'utf8', timeout: 10000 });
  const identity = spawnSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-XAt', '-U', pgUser,
    '-d', pgDb, '-c', 'SELECT current_database()'], { encoding: 'utf8', timeout: 10000 });
  if (binding.status !== 0 || !hosts.some(host => binding.stdout.trim() === host + ':' + port) ||
      identity.status !== 0 || identity.stdout.trim() !== pgDb) {
    console.error('Refusing migration: could not verify Compose port and database identity.');
    process.exit(1);
  }
}

if (!fs.existsSync(migrationsDir)) {
  console.log('No db/migrations directory found. Nothing to migrate.');
  process.exit(0);
}

const files = fs
  .readdirSync(migrationsDir)
  .filter((name) => name.endsWith('.sql'))
  .sort();

if (files.length === 0) {
  console.log('No SQL migration files found in db/migrations/.');
  process.exit(0);
}

for (const file of files) {
  const fullPath = path.join(migrationsDir, file);
  const sql = fs.readFileSync(fullPath, 'utf-8');
  console.log(`Applying migration: db/migrations/${file} -> ${pgDb}`);

  const result = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', '-X', '-U', pgUser, '-d', pgDb, '-v', 'ON_ERROR_STOP=1'],
    {
      cwd: rootDir,
      input: sql,
      stdio: ['pipe', 'inherit', 'inherit'],
    }
  );

  if (result.error) {
    console.error(`Failed to invoke docker compose: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`Migration failed: ${file} (exit code ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

console.log(`Applied ${files.length} migration(s) successfully.`);
