import { readFile } from 'node:fs/promises';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { PoolClient } from 'pg';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { buildTransferEdges, invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { AIRPORT_INTERCHANGE_UNCERTAIN_WARNING, GENERIC_TRANSFER_UNCERTAIN_WARNING } from '../src/services/routing/summarize/warnings.js';
import type { GraphEdge, NetworkStop, NetworkTransferRow } from '../src/services/routing/types.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_080 = new URL('../../../db/migrations/080_add_service_and_transfer_warning_metadata.sql', import.meta.url);
const app = createApp();
const REGION = 'i4_fixture';

let client: PoolClient;
let restoreQuery: (() => void) | undefined;

describeDb('Data-driven service & transfer warnings (Phase 15.7I.4, migration 080)', () => {
  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    assertTestDatabaseUrl(pool.options.connectionString);
    expect(pool.options.connectionString).toBe(process.env.DATABASE_URL_TEST);
    client = await pool.connect();
  });

  beforeEach(async () => {
    await client.query('BEGIN');
    let queryChain: Promise<unknown> = Promise.resolve();
    const rawQuery = client.query.bind(client);
    const spy = vi.spyOn(pool, 'query').mockImplementation((...args: unknown[]) => {
      const next = queryChain.then(() => Reflect.apply(rawQuery, client, args));
      queryChain = next.catch(() => {});
      return next;
    });
    restoreQuery = () => spy.mockRestore();
    invalidateNetworkCache();
  });

  afterEach(async () => {
    try {
      await client.query('ROLLBACK');
    } finally {
      restoreQuery?.();
      invalidateNetworkCache();
    }
  });

  afterAll(async () => {
    client?.release();
    await pool.end();
  });

  async function seedSyntheticRegion() {
    await client.query(
      `INSERT INTO regions(code, name, island, timezone, center_lat, center_lng, default_zoom, status)
       SELECT $1, 'Synthetic I4 Warning Fixture', island, 'Asia/Jakarta', center_lat, center_lng, default_zoom, 'active'
       FROM regions WHERE code = 'jambi'`,
      [REGION]
    );

    const stopIds: number[] = [];
    for (const [slug, code, name] of [
      ['s1', 'I4-1', 'Synthetic Stop 1'],
      ['s2', 'I4-2', 'Synthetic Stop 2'],
      ['s3', 'I4-3', 'Synthetic Stop 3'],
      ['s4', 'I4-4', 'Synthetic Stop 4'],
      ['s5', 'I4-5', 'Synthetic Stop 5'],
    ] as const) {
      const { rows: [row] } = await client.query<{ id: string }>(
        `INSERT INTO stops(external_id, code, name, mode, region_code, latitude, longitude)
         SELECT $1, $2, $3, 'bus_antarkota', $4, latitude, longitude
         FROM stops WHERE external_id = 'krl:B26'
         RETURNING id`,
        [`i4:${slug}`, code, name, REGION]
      );
      stopIds.push(Number(row.id));
    }

    await client.query(
      `INSERT INTO fares(code, mode, region_code, service_name, scheme, base_fare_idr, valid_from, is_active, notes)
       VALUES('I4-BUS-FLAT', 'bus_antarkota', $1, 'Synthetic I4 Bus', 'flat', 15000, DATE '2026-01-01', TRUE, 'Synthetic I4 flat fare')`,
      [REGION]
    );

    const [s1, s2, s3, s4, s5] = stopIds;

    // Route 1: multi-window strict route (06:00-12:00 headway_estimated=FALSE; 12:00-18:00 headway_estimated=TRUE) + service_warning
    const { rows: [r1] } = await client.query<{ id: string }>(
      `INSERT INTO routes(external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code, service_warning)
       VALUES('i4:bus:r1', 'I4-R1', 'Synthetic Multi-Window Bus', 'bus_antarkota', $1, '#0F766E', 30, 20, 'I4-BUS-FLAT', 'Catatan operasional khusus rute sintetis I4.')
       RETURNING id`,
      [REGION]
    );
    await client.query(
      `INSERT INTO route_stops(route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
       VALUES($1, 0, $2, 1, 0, 0, 0), ($1, 0, $3, 2, 10, 10, 20)`,
      [r1.id, s1, s2]
    );
    await client.query(
      `INSERT INTO route_service_windows(route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, headway_estimated, source_name, verified_at)
       VALUES
         ($1, 'all', 360, 720, 20, FALSE, FALSE, 'Synthetic strict window AM', DATE '2026-01-01'),
         ($1, 'all', 720, 1080, 45, FALSE, TRUE, 'Synthetic strict window PM estimated headway', DATE '2026-01-01')`,
      [r1.id]
    );

    // Route 2: ordinary route (no service_warning, headway_estimated=FALSE)
    const { rows: [r2] } = await client.query<{ id: string }>(
      `INSERT INTO routes(external_id, code, name, mode, region_code, color_hex, avg_headway_minutes, avg_stop_minutes, fare_code)
       VALUES('i4:bus:r2', 'I4-R2', 'Synthetic Ordinary Bus', 'bus_antarkota', $1, '#2563EB', 20, 15, 'I4-BUS-FLAT')
       RETURNING id`,
      [REGION]
    );
    await client.query(
      `INSERT INTO route_stops(route_id, direction_id, stop_id, stop_sequence, distance_from_prev_km, cumulative_distance_km, est_minutes_from_prev)
       VALUES($1, 0, $2, 1, 0, 0, 0), ($1, 0, $3, 2, 8, 8, 15)`,
      [r2.id, s3, s4]
    );
    await client.query(
      `INSERT INTO route_service_windows(route_id, day_type, start_minute, end_minute, headway_minutes, is_assumed, headway_estimated, source_name, verified_at)
       VALUES($1, 'all', 360, 1080, 20, FALSE, FALSE, 'Synthetic ordinary window', DATE '2026-01-01')`,
      [r2.id]
    );

    // Uncertain representative transfer s2 <-> s3 + ordinary transfer s4 <-> s5
    await client.query(
      `INSERT INTO transfers(from_stop_id, to_stop_id, walk_distance_m, walk_minutes, is_bidirectional, transfer_uncertain)
       VALUES ($1, $2, 0, 1.0, TRUE, TRUE), ($3, $4, 120, 2.0, TRUE, FALSE)`,
      [s2, s3, s4, s5]
    );

    invalidateNetworkCache();
    return { s1, s2, s3, s4, s5 };
  }

  it('keeps migration 080 idempotent (2-pass) with exact metadata backfill counts', async () => {
    const sql = await readFile(MIGRATION_080, 'utf8');
    const snapshot = async () =>
      (
        await client.query(`
          SELECT
            (SELECT count(*)::int FROM routes WHERE headway_estimated = TRUE) AS est_headway_routes,
            (SELECT count(*)::int FROM routes WHERE service_warning IS NOT NULL) AS route_warnings,
            (SELECT count(*)::int FROM transfers WHERE transfer_uncertain = TRUE) AS uncertain_transfers
        `)
      ).rows[0];

    const before = await snapshot();
    expect(before).toEqual({ est_headway_routes: 8, route_warnings: 20, uncertain_transfers: 4 });

    await client.query(sql);
    await client.query(sql);
    expect(await snapshot()).toEqual(before);
  });

  it('applies estimated-headway warning only to the matched applicable window and preserves strict closing', async () => {
    const { s1, s2 } = await seedSyntheticRegion();

    // 08:00 AM window has headway_estimated=FALSE -> route service_warning present, NO estimated headway warning
    const am = await request(app)
      .get('/api/routes/plan')
      .query({ from: s1, to: s2, depart_at: '2026-12-19T08:00:00+07:00' })
      .expect(200);
    expect(am.body.routes.length).toBeGreaterThanOrEqual(1);
    const amWarnings: string[] = am.body.routes[0].warnings;
    expect(amWarnings.some((w) => w.includes('Catatan operasional khusus rute sintetis I4.'))).toBe(true);
    expect(amWarnings.some((w) => w.includes('Interval keberangkatan'))).toBe(false);

    // 14:00 PM window has headway_estimated=TRUE (45 min, 12:00-18:00 WIB) -> emits estimated headway warning
    const pm = await request(app)
      .get('/api/routes/plan')
      .query({ from: s1, to: s2, depart_at: '2026-12-19T14:00:00+07:00' })
      .expect(200);
    const pmWarnings: string[] = pm.body.routes[0].warnings;
    expect(pmWarnings.some((w) => w.includes('Interval keberangkatan ~45 menit merupakan estimasi; jam operasional 12:00–18:00 WIB.'))).toBe(true);

    // Strict closing time 18:01 blocked
    const closed = await request(app)
      .get('/api/routes/plan')
      .query({ from: s1, to: s2, depart_at: '2026-12-19T18:01:00+07:00' })
      .expect(200);
    expect(closed.body.routes).toHaveLength(0);
  });

  it('emits uncertain transfer warning purely from edge metadata even after renaming stops, and omits it on ordinary transfers', async () => {
    const { s1, s2, s3, s4, s5 } = await seedSyntheticRegion();

    // Ordinary route + ordinary transfer -> zero warnings
    const ordinary = await request(app)
      .get('/api/routes/plan')
      .query({ from: s3, to: s5, depart_at: '2026-12-19T08:00:00+07:00' })
      .expect(200);
    expect(ordinary.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(ordinary.body.routes[0].warnings).not.toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);

    // Rename synthetic stops completely to prove stop-name independence
    await client.query(`UPDATE stops SET name = 'Renamed Terminal Alpha' WHERE id = $1`, [s2]);
    await client.query(`UPDATE stops SET name = 'Renamed Terminal Beta' WHERE id = $1`, [s3]);
    invalidateNetworkCache();

    const uncertain = await request(app)
      .get('/api/routes/plan')
      .query({ from: s1, to: s4, depart_at: '2026-12-19T08:00:00+07:00' })
      .expect(200);
    expect(uncertain.body.routes.length).toBeGreaterThanOrEqual(1);
    const warnings: string[] = uncertain.body.routes[0].warnings;
    expect(warnings.filter((w) => w === GENERIC_TRANSFER_UNCERTAIN_WARNING)).toHaveLength(1);
    expect(warnings).not.toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);
  });

  it('preserves transferUncertain when equivalent transfer rows are deduplicated without creating duplicate edges', () => {
    const stopsById = new Map<number, NetworkStop>([
      [1, { id: 1, code: 'A', name: 'A', mode: 'krl', region_code: REGION, latitude: 0, longitude: 0, metadata: {} }],
      [2, { id: 2, code: 'B', name: 'B', mode: 'damri', region_code: REGION, latitude: 0, longitude: 0, metadata: {} }],
    ]);
    const rows: NetworkTransferRow[] = [
      { from_stop_id: '1', to_stop_id: '2', walk_distance_m: 0, walk_minutes: '1.0', is_bidirectional: true, notes: null, transfer_uncertain: false },
      { from_stop_id: '2', to_stop_id: '1', walk_distance_m: 0, walk_minutes: '1.0', is_bidirectional: true, notes: null, transfer_uncertain: true },
    ];
    const edges: Array<{ from: number; edge: GraphEdge }> = [];
    buildTransferEdges(rows, stopsById, (from, edge) => edges.push({ from, edge }));
    expect(edges).toHaveLength(2);
    for (const item of edges) {
      expect(item.edge.kind).toBe('transfer');
      if (item.edge.kind === 'transfer') {
        expect(item.edge.transferUncertain).toBe(true);
      }
    }
  });
});
