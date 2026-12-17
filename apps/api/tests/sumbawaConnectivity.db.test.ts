import { describe, it, expect, beforeAll } from 'vitest';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';

const app = createApp();
const MIGRATION_066 = path.resolve(
  import.meta.dirname,
  '../../../db/migrations/066_add_sumbawa_kayangan_pototano_ferry.sql'
);

const stopIdByExt = new Map<string, number>();

beforeAll(async () => {
  const { rows: dbRows } = await pool.query<{ db: string }>('SELECT current_database() AS db');
  const dbName = dbRows[0]?.db ?? '';
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run integration tests against database "${dbName || 'unknown'}"`);
  }
  const { rows } = await pool.query<{ id: number; external_id: string }>(
    `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
    [['lombok:feri:kayangan', 'sumbawa:feri:pototano', 'lombok:feri:lembar', 'timor:feri:tenau']]
  );
  for (const row of rows) stopIdByExt.set(row.external_id, Number(row.id));
});

describe('Phase 15.5G — Lombok-Sumbawa Interregional Connectivity (FERI-KP)', () => {
  it('routes Kayangan <-> Poto Tano 24h in WITA with Rp18.800 estimated fare and assumed-hours warning', async () => {
    const kayangan = stopIdByExt.get('lombok:feri:kayangan');
    const pototano = stopIdByExt.get('sumbawa:feri:pototano');
    expect(kayangan).toBeDefined();
    expect(pototano).toBeDefined();

    for (const [from, to, at] of [
      [kayangan, pototano, '2026-12-18T09:00:00+08:00'],
      [pototano, kayangan, '2026-12-18T23:30:00+08:00'],
    ] as const) {
      const res = await request(app)
        .get('/api/routes/plan')
        .query({ from, to, depart_at: at })
        .expect(200);
      expect(res.body.depart_zone_label).toBe('WITA');
      expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
      const best = res.body.routes[0];
      expect(best.total_est_fare_idr).toBe(18800);
      expect(best.fare_estimated).toBe(true);
      expect(best.legs[0].route_code).toBe('FERI-KP');
      expect(best.legs[0].hours_assumed).toBe(true);
    }
  });

  it('keeps Lembar -> Kayangan unlinked, isolates sumbawa from timor (HTTP 400), and keeps migration 066 idempotent', async () => {
    const unlinked = await request(app)
      .get('/api/routes/plan')
      .query({
        from: stopIdByExt.get('lombok:feri:lembar'),
        to: stopIdByExt.get('lombok:feri:kayangan'),
        depart_at: '2026-12-18T09:00:00+08:00',
      })
      .expect(200);
    expect(unlinked.body.routes).toEqual([]);

    const cross = await request(app)
      .get('/api/routes/plan')
      .query({
        from: stopIdByExt.get('sumbawa:feri:pototano'),
        to: stopIdByExt.get('timor:feri:tenau'),
        depart_at: '2026-12-18T09:00:00+08:00',
      });
    expect(cross.status).toBe(400);

    const sql = await readFile(MIGRATION_066, 'utf8');
    const before = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops"
    );
    await pool.query(sql);
    const after = await pool.query(
      "SELECT (SELECT count(*)::int FROM routes WHERE is_active) routes, (SELECT count(*)::int FROM stops WHERE is_active) stops"
    );
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
