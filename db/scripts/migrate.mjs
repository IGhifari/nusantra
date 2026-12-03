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
    ['compose', 'exec', '-T', 'db', 'psql', '-U', pgUser, '-d', pgDb, '-v', 'ON_ERROR_STOP=1'],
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
