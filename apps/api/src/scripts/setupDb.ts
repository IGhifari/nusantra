import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '..', '..', '.env') });
const rootDir = path.resolve(__dirname, '..', '..', '..', '..');

const rawUrl = process.env.DATABASE_URL;
if (!rawUrl) {
  console.error('Error: DATABASE_URL is missing in apps/api/.env');
  process.exit(1);
}

const adminUrl = new URL(rawUrl);
const targetDb = adminUrl.pathname.replace(/^\//, '');
adminUrl.pathname = '/postgres';

// 1. Connect to postgres maintenance DB, check PostGIS, create target DB if needed
const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
const ver = await admin.query<{ version: string }>('SELECT version()');
console.log('Connected:', ver.rows[0].version.split(',')[0]);

const ext = await admin.query<{ name: string; default_version: string }>(
  "SELECT name, default_version FROM pg_available_extensions WHERE name IN ('postgis', 'pgcrypto') ORDER BY name"
);
console.log('Available extensions:', ext.rows);

const hasPostgis = ext.rows.some((r) => r.name === 'postgis');
if (!hasPostgis) {
  console.error('Error: PostGIS extension is not installed on this PostgreSQL server.');
  await admin.end();
  process.exit(2);
}

const exists = await admin.query<Record<string, unknown>>('SELECT 1 FROM pg_database WHERE datname = $1', [targetDb]);
if (exists.rowCount === 0) {
  const safeName = '"' + targetDb.replace(/"/g, '""') + '"';
  await admin.query<Record<string, unknown>>(`CREATE DATABASE ${safeName}`);
  console.log('Created database:', targetDb);
} else {
  console.log('Database already exists:', targetDb);
}
await admin.end();

// 2. Connect to target DB, apply schema.sql and krl_bogor_seed.sql
const client = new pg.Client({ connectionString: rawUrl });
await client.connect();

const schemaSql = fs.readFileSync(path.join(rootDir, 'db', 'schema.sql'), 'utf-8');
await client.query<Record<string, unknown>>(schemaSql);
console.log('Applied db/schema.sql');

const seedSql = fs.readFileSync(path.join(rootDir, 'db', 'seeds', 'krl_bogor_seed.sql'), 'utf-8');
await client.query<Record<string, unknown>>(seedSql);
console.log('Applied db/seeds/krl_bogor_seed.sql');

const tjGtfsPath = path.join(rootDir, 'db', 'seeds', 'tj_gtfs_seed.sql');
const tjStarterPath = path.join(rootDir, 'db', 'seeds', 'tj_starter_seed.sql');
if (fs.existsSync(tjGtfsPath)) {
  const tjSql = fs.readFileSync(tjGtfsPath, 'utf-8');
  await client.query<Record<string, unknown>>(tjSql);
  console.log('Applied db/seeds/tj_gtfs_seed.sql');
} else if (fs.existsSync(tjStarterPath)) {
  const tjSql = fs.readFileSync(tjStarterPath, 'utf-8');
  await client.query<Record<string, unknown>>(tjSql);
  console.log('Applied db/seeds/tj_starter_seed.sql');
}

const transfersPath = path.join(rootDir, 'db', 'seeds', 'transfers_krl_tj.sql');
if (fs.existsSync(transfersPath)) {
  const trSql = fs.readFileSync(transfersPath, 'utf-8');
  await client.query<Record<string, unknown>>(trSql);
  console.log('Applied db/seeds/transfers_krl_tj.sql');
}

// 3. Verify row counts & PostGIS nearest-station query (around Monas: -6.175392, 106.827153)
const counts = await client.query<{ routes: number; stops: number; route_stops: number; fares: number }>(`
  SELECT
    (SELECT COUNT(*)::int FROM routes) AS routes,
    (SELECT COUNT(*)::int FROM stops) AS stops,
    (SELECT COUNT(*)::int FROM route_stops) AS route_stops,
    (SELECT COUNT(*)::int FROM fares) AS fares
`);
console.log('Row counts:', counts.rows[0]);

const nearby = await client.query<{ code: string | null; name: string; distance_m: number }>(`
  SELECT code, name,
         ROUND(ST_Distance(geom, ST_SetSRID(ST_MakePoint(106.827153, -6.175392), 4326)::geography))::int AS distance_m
  FROM stops
  WHERE is_active = TRUE
  ORDER BY distance_m ASC
  LIMIT 3
`);
console.log('Nearest to Monas (-6.175392, 106.827153):', nearby.rows);

await client.end();
