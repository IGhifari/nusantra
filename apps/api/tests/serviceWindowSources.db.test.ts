import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';
import { pool } from '../src/config/db.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

it.runIf(process.env.DATABASE_URL_TEST)('093 restores only missing citations and preserves all window attributes', async () => {
  assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
  assertTestDatabaseUrl(pool.options.connectionString);
  const sql = await readFile(new URL('../../../db/migrations/093_link_service_window_sources.sql', import.meta.url), 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const snapshot = async () => (await client.query('SELECT * FROM route_service_windows ORDER BY id')).rows;
    const before = await snapshot();
    const routes = ['sulsel:ts:k1', 'sulsel:ts:k2', 'sulsel:ts:k5', 'sulut:tm:k1', 'sulut:tm:k2', 'maluku:feri:hunimua-waipirit'];
    const targets = await client.query<{ code: string; source_url: string; is_assumed: boolean }>(
      `SELECT r.code, w.source_url, w.is_assumed FROM route_service_windows w
       JOIN routes r ON r.id = w.route_id
       WHERE r.external_id = ANY($1) AND w.day_type = 'all'`,
      [routes],
    );
    expect(targets.rows).toHaveLength(6);
    for (const row of targets.rows) {
      const ferry = row.code === 'FERI-HW';
      expect(row.is_assumed).toBe(!ferry);
      const doc = ferry ? 'maluku_hunimua_waipirit' : row.code.startsWith('TM-') ? 'sulut_transit' : 'sulsel_urban';
      const markdown = await readFile(new URL(`../../../data/${doc}_sources.md`, import.meta.url), 'utf8');
      expect(row.source_url).toMatch(/^https:\/\//);
      expect(markdown).toContain(row.source_url);
    }
    await client.query(`UPDATE route_service_windows SET source_url = NULL
      WHERE route_id IN (SELECT id FROM routes WHERE external_id = ANY($1)) AND day_type = 'all'`, [routes]);
    expect((await client.query(sql)).rowCount).toBe(6);
    expect((await client.query(sql)).rowCount).toBe(0);
    expect(await snapshot()).toEqual(before);
    await client.query(`UPDATE route_service_windows SET source_url = 'https://example.org/existing'
      WHERE route_id IN (SELECT id FROM routes WHERE external_id = 'sulsel:ts:k1') AND day_type = 'all'`);
    expect((await client.query(sql)).rowCount).toBe(0);
  } finally {
    await client.query('ROLLBACK');
    client.release();
  }
});
