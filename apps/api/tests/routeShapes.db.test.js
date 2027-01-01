import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/039_add_route_shapes.sql', import.meta.url);
const batch2Migration = new URL('../../../db/migrations/040_add_route_shapes_batch_2.sql', import.meta.url);
const batch3Migration = new URL('../../../db/migrations/041_add_route_shapes_batch_3.sql', import.meta.url);
const batch4Migration = new URL('../../../db/migrations/043_add_route_shapes_batch_4.sql', import.meta.url);
const phase23Migration = new URL('../../../db/migrations/096_add_phase23_verified_route_shapes.sql', import.meta.url);
const phase234Migration = new URL('../../../db/migrations/097_add_phase234_236_loop_rail_and_ferry_shapes.sql', import.meta.url);
const batch2Refs = [...new Set([...readFileSync(batch2Migration, 'utf8').matchAll(/relation\/\d+/g)]
  .map(([ref]) => ref))];
const batch3Refs = [...new Set([...readFileSync(batch3Migration, 'utf8').matchAll(/relation\/\d+/g)]
  .map(([ref]) => ref))];
const batch4Refs = [...new Set([...readFileSync(batch4Migration, 'utf8').matchAll(/relation\/\d+/g)]
  .map(([ref]) => ref))];

describeWithDb('OSM route shapes (migration 039)', () => {
  let app;
  let pool;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({
      global: { limit: 1000 }, routePlan: { limit: 1000 },
    }) });
  });

  afterAll(async () => { await pool?.end(); });

  async function endpoints(externalId, direction) {
    const { rows } = await pool.query(`
      SELECT s.id FROM route_stops rs JOIN routes r ON r.id = rs.route_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE r.external_id = $1 AND rs.direction_id = $2
      ORDER BY rs.stop_sequence
    `, [externalId, direction]);
    return [rows[0].id, rows.at(-1).id];
  }

  it('keeps exactly 105 routes and 190 directional OSM shapes, with no distant stops', async () => {
    const { rows: [counts] } = await pool.query(`
      SELECT COUNT(*)::int AS directions, COUNT(DISTINCT route_id)::int AS routes,
             COUNT(*) FILTER (WHERE source_type NOT IN ('osm_relation', 'osm_way_chain') OR license <> 'ODbL 1.0')::int AS invalid_source,
             COUNT(*) FILTER (WHERE NOT ST_IsValid(geom) OR ST_NPoints(geom) < 2)::int AS invalid_geometry
      FROM route_shapes
    `);
    expect(counts).toEqual({ directions: 190, routes: 105, invalid_source: 0, invalid_geometry: 0 });
    const { rows: [audit] } = await pool.query(`
      SELECT COUNT(*) FILTER (
        WHERE ST_Distance(sh.geom::geography, s.geom::geography) > 250
      )::int AS distant
      FROM route_shapes sh JOIN route_stops rs
        ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
      JOIN stops s ON s.id = rs.stop_id
    `);
    expect(audit.distant).toBe(0);
  });

  it('clips a KRL ride to its boarding and alighting segment for GET and POST', async () => {
    const { rows: stops } = await pool.query(`
      SELECT s.id FROM route_stops rs JOIN routes r ON r.id = rs.route_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE r.external_id = 'krl:rangkasbitung-line' AND rs.direction_id = 0
      ORDER BY rs.stop_sequence
    `);
    const from = stops[2].id;
    const to = stops.at(-3).id;
    const query = { from, to, modes: 'krl', sort: 'fastest', depart_at: '2026-12-08T08:00:00+07:00' };
    const get = await request(app).get('/api/routes/plan').query(query);
    const post = await request(app).post('/api/routes/plan').send(query);
    expect(get.status).toBe(200);
    expect(post.status).toBe(200);
    const ride = get.body.routes.find((route) => route.legs.length === 1 &&
      route.legs[0].route_code === 'R')?.legs[0];
    expect(ride).toMatchObject({ direction_id: 0, geometry_source: 'osm_relation',
      geometry: { type: 'LineString' } });
    expect(ride.geometry.coordinates.length).toBeGreaterThan(3);
    expect(post.body.routes[0].legs[0].geometry).toEqual(get.body.routes[0].legs[0].geometry);
    const { rows: [lengths] } = await pool.query(`
      SELECT ST_Length(ST_GeomFromGeoJSON($1)::geography) AS clipped_m,
             ST_Length(sh.geom::geography) AS full_m
      FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
      WHERE r.external_id = 'krl:rangkasbitung-line' AND sh.direction_id = 0
    `, [JSON.stringify(ride.geometry)]);
    expect(Number(lengths.clipped_m)).toBeLessThan(Number(lengths.full_m) * 0.95);
  });

  it('serves route geometry and leaves unshaped routes on the stop fallback', async () => {
    const { rows: [shaped] } = await pool.query("SELECT id FROM routes WHERE external_id = 'mrt:north-south'");
    const detail = await request(app).get(`/api/routes/${shaped.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.route.shapes).toHaveLength(2);
    const list = await request(app).get('/api/routes/shapes');
    expect(list.status).toBe(200);
    expect(list.body.shapes).toHaveLength(190);
    for (const shape of list.body.shapes) {
      expect(shape.stop_points.length).toBeGreaterThanOrEqual(2);
      expect(shape.stop_points.every(([lat, lng]) =>
        Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)))).toBe(true);
    }

    const [from, to] = await endpoints('krl:basoetta', 0);
    const fallback = await request(app).get('/api/routes/plan').query({
      from, to, modes: 'krl', depart_at: '2026-12-08T08:00:00+07:00',
    });
    expect(fallback.status).toBe(200);
    expect(fallback.body.routes[0].legs.some((leg) => leg.geometry)).toBe(false);
  });

  it('reapplies migration 039 without duplicate rows', async () => {
    const before = await pool.query('SELECT COUNT(*)::int AS count FROM route_shapes');
    await pool.query(readFileSync(migration, 'utf8'));
    await pool.query(readFileSync(migration, 'utf8'));
    const after = await pool.query('SELECT COUNT(*)::int AS count FROM route_shapes');
    expect(after.rows[0]).toEqual(before.rows[0]);
  });

  it('validates Batch 2 shapes and corrected OSM platform order for Trans Jogja 1A', async () => {
    const { rows: [counts] } = await pool.query(`
      SELECT COUNT(*)::int AS directions, COUNT(DISTINCT route_id)::int AS routes
      FROM route_shapes WHERE source_ref IN (
        'relation/14365267', 'relation/16877210', 'relation/10693160',
        'relation/6783310', 'relation/17879137'
      )
    `);
    expect(counts).toEqual({ directions: 5, routes: 5 });
    const { rows: [audit] } = await pool.query(`
      WITH positions AS (
        SELECT sh.route_id, sh.direction_id, rs.stop_sequence,
               ST_LineLocatePoint(sh.geom, s.geom::geometry) AS fraction,
               ST_Distance(sh.geom::geography, s.geom::geography) AS distance_m
        FROM route_shapes sh JOIN route_stops rs
          ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
        JOIN stops s ON s.id = rs.stop_id
        WHERE sh.source_ref = ANY($1)
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (PARTITION BY route_id, direction_id ORDER BY stop_sequence) AS prev_fraction
        FROM positions
      )
      SELECT COUNT(DISTINCT (route_id, direction_id))::int AS directions,
             COUNT(DISTINCT route_id)::int AS routes,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE fraction < prev_fraction)::int AS backtracks
      FROM ordered
    `, [batch2Refs]);
    expect(audit.directions).toBe(41);
    expect(audit.routes).toBe(24);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);

    const { rows: [jogja] } = await pool.query(`
      WITH jumps AS (
        SELECT rs.direction_id, rs.stop_sequence, s.external_id,
               ST_Distance(LAG(s.geom) OVER (
                 PARTITION BY rs.direction_id ORDER BY rs.stop_sequence
               ), s.geom) / 1000 AS jump_km
        FROM route_stops rs JOIN routes r ON r.id = rs.route_id
        JOIN stops s ON s.id = rs.stop_id WHERE r.external_id = 'diy:tj:1a'
      )
      SELECT COUNT(*)::int AS stops,
             ROUND(MAX(jump_km) FILTER (WHERE direction_id = 1)::numeric, 1) AS max_return_km,
             MAX(external_id) FILTER (WHERE direction_id = 1 AND stop_sequence = 10) AS city_stop
      FROM jumps
    `);
    expect(jogja.stops).toBe(46);
    expect(Number(jogja.max_return_km)).toBeLessThan(4);
    expect(jogja.city_stop).toBe('diy:tj:node:12916540088');
  });

  it('reapplies migration 040 without duplicate shapes or drifting 1A order', async () => {
    const shapeStateSql = `SELECT md5(jsonb_agg(to_jsonb(sh) ORDER BY route_id, direction_id)::text) AS state FROM route_shapes sh`;
    const originalShapes = await pool.query(shapeStateSql);
    const before = await pool.query(`
      SELECT COUNT(*)::int AS shapes,
        (SELECT STRING_AGG(s.external_id, ',' ORDER BY rs.stop_sequence)
         FROM route_stops rs JOIN routes r ON r.id = rs.route_id
         JOIN stops s ON s.id = rs.stop_id
         WHERE r.external_id = 'diy:tj:1a' AND rs.direction_id = 1) AS jogja_order
      FROM route_shapes
    `);
    // Migration 060 clips LRT Jakarta to Phase 1A. Historical replay must not
    // commit the superseded full-corridor geometry back into the shared DB.
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const sql = readFileSync(batch2Migration, 'utf8').replace(/^(?:BEGIN|COMMIT);\r?$/gm, '');
      await client.query(sql);
      await client.query(sql);
      const after = await client.query(`
      SELECT COUNT(*)::int AS shapes,
        (SELECT STRING_AGG(s.external_id, ',' ORDER BY rs.stop_sequence)
         FROM route_stops rs JOIN routes r ON r.id = rs.route_id
         JOIN stops s ON s.id = rs.stop_id
         WHERE r.external_id = 'diy:tj:1a' AND rs.direction_id = 1) AS jogja_order
      FROM route_shapes
    `);
      expect(after.rows[0]).toEqual(before.rows[0]);
    } finally {
      try {
        await client.query('ROLLBACK');
      } finally {
        client.release();
      }
    }
    expect((await pool.query(shapeStateSql)).rows).toEqual(originalShapes.rows);
  });

  it('validates Batch 3 graph-stitched OSM ways and remains idempotent', async () => {
    expect(batch3Refs).toHaveLength(55);
    const { rows: [audit] } = await pool.query(`
      WITH positions AS (
        SELECT sh.route_id, sh.direction_id, rs.stop_sequence,
               ST_Distance(sh.geom::geography, s.geom::geography) AS distance_m,
               ST_LineLocatePoint(sh.geom, s.geom::geometry) AS fraction
        FROM route_shapes sh JOIN route_stops rs
          ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
        JOIN stops s ON s.id = rs.stop_id WHERE sh.source_ref = ANY($1)
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (
          PARTITION BY route_id, direction_id ORDER BY stop_sequence
        ) AS previous_fraction FROM positions
      )
      SELECT COUNT(DISTINCT (route_id, direction_id))::int AS directions,
             COUNT(DISTINCT route_id)::int AS routes,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE fraction < previous_fraction)::int AS backtracks
      FROM ordered
    `, [batch3Refs]);
    expect(audit.directions).toBe(55);
    expect(audit.routes).toBe(29);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);

    const { rows: [before] } = await pool.query(`
      SELECT COUNT(*)::int AS shapes, STRING_AGG(source_ref, ',' ORDER BY source_ref) AS refs
      FROM route_shapes WHERE source_ref = ANY($1)
    `, [batch3Refs]);
    await pool.query(readFileSync(batch3Migration, 'utf8'));
    await pool.query(readFileSync(batch3Migration, 'utf8'));
    const { rows: [after] } = await pool.query(`
      SELECT COUNT(*)::int AS shapes, STRING_AGG(source_ref, ',' ORDER BY source_ref) AS refs
      FROM route_shapes WHERE source_ref = ANY($1)
    `, [batch3Refs]);
    expect(after).toEqual(before);

    const [from, to] = await endpoints('jkt:whoosh:main', 0);
    const result = await request(app).get('/api/routes/plan').query({
      from, to, modes: 'whoosh', depart_at: '2026-12-08T08:00:00+07:00',
    });
    expect(result.status).toBe(200);
    expect(result.body.routes.some((route) => route.legs.some((leg) =>
      leg.geometry_source === 'osm_relation' && leg.direction_id === 0))).toBe(true);
  });

  it('validates Batch 4 rail shapes and remains idempotent', async () => {
    expect(batch4Refs).toHaveLength(5);
    const { rows: [audit] } = await pool.query(`
      WITH positions AS (
        SELECT sh.route_id, sh.direction_id, rs.stop_sequence,
               ST_Distance(sh.geom::geography, s.geom::geography) AS distance_m,
               ST_LineLocatePoint(sh.geom, s.geom::geometry) AS fraction
        FROM route_shapes sh JOIN route_stops rs
          ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
        JOIN stops s ON s.id = rs.stop_id WHERE sh.source_ref = ANY($1)
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (
          PARTITION BY route_id, direction_id ORDER BY stop_sequence
        ) AS previous_fraction FROM positions
      )
      SELECT COUNT(DISTINCT (route_id, direction_id))::int AS directions,
             COUNT(DISTINCT route_id)::int AS routes,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE fraction < previous_fraction)::int AS backtracks
      FROM ordered
    `, [batch4Refs]);
    expect(audit.directions).toBe(5);
    expect(audit.routes).toBe(3);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);
    const { rows: [before] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    await pool.query(readFileSync(batch4Migration, 'utf8'));
    await pool.query(readFileSync(batch4Migration, 'utf8'));
    const { rows: [after] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    expect(after).toEqual(before);
  });

  it('validates Phase 23 (migration 096) verified rail, ferry, and BRT shapes and remains idempotent', async () => {
    const phase23Refs = [
      'relation/17997845', 'relation/17997844',
      'relation/18306828', 'relation/18306829',
      'relation/17922481', 'relation/17922480',
      'relation/15097650', 'relation/15097646',
      'relation/22518201', 'relation/22518202',
      'relation/22562528', 'relation/22562529',
      'relation/21607746', 'relation/21607747',
      'relation/21615775', 'relation/21615776',
      'relation/15408738', 'relation/15408739',
      'relation/14717456', 'relation/16935748', 'relation/6198075', 'relation/6198077',
    ];
    const { rows: [audit] } = await pool.query(`
      WITH positions AS (
        SELECT sh.route_id, sh.direction_id, rs.stop_sequence,
               ST_IsValid(sh.geom) AS is_valid,
               ST_SRID(sh.geom) AS srid,
               ST_Distance(sh.geom::geography, s.geom::geography) AS distance_m,
               ST_LineLocatePoint(sh.geom, s.geom::geometry) AS fraction
        FROM route_shapes sh JOIN route_stops rs
          ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
        JOIN stops s ON s.id = rs.stop_id WHERE sh.source_ref = ANY($1)
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (
          PARTITION BY route_id, direction_id ORDER BY stop_sequence
        ) AS previous_fraction FROM positions
      )
      SELECT COUNT(DISTINCT (route_id, direction_id))::int AS directions,
             COUNT(DISTINCT route_id)::int AS routes,
             BOOL_AND(is_valid) AS all_valid,
             BOOL_AND(srid = 4326) AS all_srid_4326,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE previous_fraction IS NOT NULL AND fraction < previous_fraction - 0.0001)::int AS backtracks
      FROM ordered
    `, [phase23Refs]);
    expect(audit.directions).toBe(22);
    expect(audit.routes).toBe(13);
    expect(audit.all_valid).toBe(true);
    expect(audit.all_srid_4326).toBe(true);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);

    const { rows: [before] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    await pool.query(readFileSync(phase23Migration, 'utf8'));
    await pool.query(readFileSync(phase23Migration, 'utf8'));
    const { rows: [after] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    expect(after).toEqual(before);

    const [from, to] = await endpoints('java:gapeka-2026:batara-kresna', 0);
    const result = await request(app).get('/api/routes/plan').query({
      from, to, depart_at: '2026-12-16T06:00:00+07:00',
    });
    expect(result.status).toBe(200);
    expect(result.body.routes.some((route) => route.legs.some((leg) =>
      leg.geometry_source === 'osm_relation' && leg.direction_id === 0))).toBe(true);
  });

  it('validates Phase 23.4C & 23.6 (migration 097) loop rail and Batam-Bintan ferry shapes and remains idempotent', async () => {
    const refs = ['relation/18068768', 'relation/18099420', 'relation/15409043', 'relation/15409042'];
    const { rows: [audit] } = await pool.query(`
      SELECT COUNT(DISTINCT (sh.route_id, sh.direction_id))::int AS directions,
             COUNT(DISTINCT sh.route_id)::int AS routes,
             BOOL_AND(ST_IsValid(sh.geom)) AS all_valid,
             BOOL_AND(ST_SRID(sh.geom) = 4326) AS all_srid_4326,
             ROUND(MAX(ST_Distance(sh.geom::geography, s.geom::geography))::numeric, 1) AS max_distance_m
      FROM route_shapes sh
      JOIN route_stops rs ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE sh.source_ref = ANY($1)
    `, [refs]);
    expect(audit.directions).toBe(4);
    expect(audit.routes).toBe(3);
    expect(audit.all_valid).toBe(true);
    expect(audit.all_srid_4326).toBe(true);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);

    const { rows: [before] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    await pool.query(readFileSync(phase234Migration, 'utf8'));
    await pool.query(readFileSync(phase234Migration, 'utf8'));
    const { rows: [after] } = await pool.query('SELECT COUNT(*)::int AS shapes FROM route_shapes');
    expect(after).toEqual(before);

    // Verify occurrence-aware slicing attaches verified OSM geometry to Commuter Line Dhoho AND Penataran sub-legs
    const { rows: dhohoStops } = await pool.query(`
      SELECT s.id FROM route_stops rs JOIN routes r ON r.id = rs.route_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE r.external_id = 'java:gapeka-2026:dhoho' AND rs.direction_id = 0
      ORDER BY rs.stop_sequence
    `);
    const plan = await request(app).get('/api/routes/plan').query({
      from: dhohoStops[0].id,
      to: dhohoStops[5].id,
      modes: 'ka_lokal',
      depart_at: '2026-12-16T08:00:00+07:00',
    });
    expect(plan.status).toBe(200);
    expect(plan.body.routes.some((route) => route.legs.some((leg) =>
      leg.geometry_source === 'osm_relation' && leg.geometry?.coordinates?.length >= 2))).toBe(true);

    const { rows: penataranStops } = await pool.query(`
      SELECT s.id FROM route_stops rs JOIN routes r ON r.id = rs.route_id
      JOIN stops s ON s.id = rs.stop_id
      WHERE r.external_id = 'sby:ka:penataran' AND rs.direction_id = 0
      ORDER BY rs.stop_sequence
    `);
    const penPlan = await request(app).get('/api/routes/plan').query({
      from: penataranStops[0].id,
      to: penataranStops[4].id,
      modes: 'ka_lokal',
      depart_at: '2026-12-16T08:00:00+07:00',
    });
    expect(penPlan.status).toBe(200);
    expect(penPlan.body.routes.some((route) => route.legs.some((leg) =>
      leg.geometry_source === 'osm_relation' && leg.geometry?.coordinates?.length >= 2))).toBe(true);
  });
});
