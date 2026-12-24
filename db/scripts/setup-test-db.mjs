#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const pgUser = process.env.POSTGRES_USER || 'postgres';
const testDb = process.env.POSTGRES_TEST_DB || 'transit_companion_test';

if (!/test/i.test(testDb)) {
  console.error(`Refusing to setup test DB "${testDb}": name must contain "test".`);
  process.exit(1);
}

function runPsql(dbName, { sql, args = [] }) {
  const res = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'db', 'psql', '-U', pgUser, '-d', dbName, '-v', 'ON_ERROR_STOP=1', ...args],
    {
      cwd: rootDir,
      input: sql,
      stdio: sql ? ['pipe', 'inherit', 'inherit'] : 'inherit',
    }
  );
  if (res.error) {
    console.error(`Failed to run docker compose: ${res.error.message}`);
    process.exit(1);
  }
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. Create test database if it does not already exist
const checkRes = spawnSync(
  'docker',
  [
    'compose',
    'exec',
    '-T',
    'db',
    'psql',
    '-U',
    pgUser,
    '-d',
    'postgres',
    '-tAc',
    `SELECT 1 FROM pg_database WHERE datname = '${testDb.replace(/'/g, "''")}'`,
  ],
  { cwd: rootDir, encoding: 'utf-8' }
);
if (checkRes.error || checkRes.status !== 0) {
  console.error('Failed to check test database existence in transit-db.');
  process.exit(1);
}

if (checkRes.stdout.trim() !== '1') {
  console.log(`Creating test database "${testDb}"...`);
  runPsql('postgres', { args: ['-c', `CREATE DATABASE "${testDb.replace(/"/g, '""')}"`] });
} else {
  console.log(`Test database "${testDb}" already exists.`);
}

// 2. Apply schema, seeds, and migrations via shared db/scripts/load-all.sh
//    (falls back to streaming SQL files if container was started before /db mount)
const hasLoadAll = spawnSync(
  'docker',
  ['compose', 'exec', '-T', 'db', 'test', '-f', '/db/scripts/load-all.sh'],
  { cwd: rootDir }
);

if (hasLoadAll.status === 0) {
  console.log(`Running /db/scripts/load-all.sh -> ${testDb}`);
  const loadRes = spawnSync(
    'docker',
    [
      'compose',
      'exec',
      '-T',
      '-e',
      `PGUSER=${pgUser}`,
      '-e',
      `PGDATABASE=${testDb}`,
      '-e',
      'DATABASE_URL=',
      'db',
      'sh',
      '/db/scripts/load-all.sh',
    ],
    { cwd: rootDir, stdio: 'inherit' }
  );
  if (loadRes.error) {
    console.error(`Failed to run load-all.sh: ${loadRes.error.message}`);
    process.exit(1);
  }
  if (loadRes.status !== 0) {
    process.exit(loadRes.status ?? 1);
  }
} else {
  const sqlFiles = [
    path.join(rootDir, 'db', 'schema.sql'),
    path.join(rootDir, 'db', 'seeds', 'krl_bogor_seed.sql'),
    path.join(rootDir, 'db', 'seeds', 'tj_gtfs_seed.sql'),
    path.join(rootDir, 'db', 'seeds', 'transfers_krl_tj.sql'),
  ];

  const migrationsDir = path.join(rootDir, 'db', 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const migrations = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .map((f) => path.join(migrationsDir, f));
    sqlFiles.push(...migrations);
  }

  for (const file of sqlFiles) {
    const rel = path.relative(rootDir, file);
    console.log(`Loading ${rel} -> ${testDb}`);
    runPsql(testDb, { sql: fs.readFileSync(file, 'utf-8') });
  }
}

console.log(`Test database "${testDb}" is ready.`);
