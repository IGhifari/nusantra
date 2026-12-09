import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/039_add_route_shapes.sql', import.meta.url);
const batch2Migration = new URL('../../../db/migrations/040_add_route_shapes_batch_2.sql', import.meta.url);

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

  it('keeps exactly 38 routes and 66 directional OSM shapes, with no distant stops', async () => {
    const { rows: [counts] } = await pool.query(`
      SELECT COUNT(*)::int AS directions, COUNT(DISTINCT route_id)::int AS routes,
             COUNT(*) FILTER (WHERE source_type <> 'osm_relation' OR license <> 'ODbL 1.0')::int AS invalid_source,
             COUNT(*) FILTER (WHERE NOT ST_IsValid(geom) OR ST_NPoints(geom) < 2)::int AS invalid_geometry
      FROM route_shapes
    `);
    expect(counts).toEqual({ directions: 66, routes: 38, invalid_source: 0, invalid_geometry: 0 });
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
    expect(list.body.shapes).toHaveLength(66);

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
        WHERE sh.verified_at = DATE '2026-12-09'
          AND sh.source_ref NOT IN (
            SELECT source_ref FROM route_shapes WHERE route_id IN (
              SELECT id FROM routes WHERE external_id IN (
                'krl:rangkasbitung-line', 'krl:tangerang-line', 'krl:tanjung-priok-line',
                'mrt:north-south', 'java:executive-2026:parahyangan', 'sby:sb',
                'sby:tj:k1', 'sby:tj:k2', 'sby:tj:k3', 'smg:ts:k1', 'smg:tjg:k1',
                'bdg:mjt:fd1', 'bdg:mjt:fd2', 'bdg:tmb:k1'
              )
            )
          )
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (PARTITION BY route_id, direction_id ORDER BY stop_sequence) AS prev_fraction
        FROM positions
      )
      SELECT COUNT(DISTINCT (route_id, direction_id))::int AS directions,
             COUNT(DISTINCT route_id)::int AS routes,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE fraction < prev_fraction)::int AS backtracks
      FROM ordered
    `);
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
    const before = await pool.query(`
      SELECT COUNT(*)::int AS shapes,
        (SELECT STRING_AGG(s.external_id, ',' ORDER BY rs.stop_sequence)
         FROM route_stops rs JOIN routes r ON r.id = rs.route_id
         JOIN stops s ON s.id = rs.stop_id
         WHERE r.external_id = 'diy:tj:1a' AND rs.direction_id = 1) AS jogja_order
      FROM route_shapes
    `);
    await pool.query(readFileSync(batch2Migration, 'utf8'));
    await pool.query(readFileSync(batch2Migration, 'utf8'));
    const after = await pool.query(`
      SELECT COUNT(*)::int AS shapes,
        (SELECT STRING_AGG(s.external_id, ',' ORDER BY rs.stop_sequence)
         FROM route_stops rs JOIN routes r ON r.id = rs.route_id
         JOIN stops s ON s.id = rs.stop_id
         WHERE r.external_id = 'diy:tj:1a' AND rs.direction_id = 1) AS jogja_order
      FROM route_shapes
    `);
    expect(after.rows[0]).toEqual(before.rows[0]);
  });
});
