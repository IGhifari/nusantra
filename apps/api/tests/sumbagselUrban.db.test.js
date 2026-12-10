import { readFile } from 'node:fs/promises';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeWithDb = dbUrl ? describe : describe.skip;
const migration = new URL('../../../db/migrations/046_add_sumbagsel_urban_transit.sql', import.meta.url);

describeWithDb('Sumbagsel urban transit (LRT Sumatera Selatan)', () => {
  let pool;
  let app;
  let ids;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({ trustProxy: 1, rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }) });
    const { rows } = await pool.query("SELECT external_id,id FROM stops WHERE external_id LIKE 'sumbagsel:lrt:%' OR external_id = 'sumbagsel:ka:KPT'");
    ids = new Map(rows.map(({ external_id, id }) => [external_id, id]));
  });

  afterAll(async () => { await pool?.end(); });

  const plan = (from, to, modes, departAt = '2026-12-10T06:00:00+07:00') =>
    request(app).get('/api/routes/plan').query({ from: ids.get(from), to: ids.get(to), modes, depart_at: departAt });

  it('menerapkan tarif LRT Sumsel 2 tingkat Rp5.000 / Rp10.000 bandara', async () => {
    const regular = await plan('sumbagsel:lrt:DJKA', 'sumbagsel:lrt:AMP', 'lrt');
    expect(regular.status).toBe(200);
    expect(regular.body.routes[0].legs.filter((leg) => leg.type === 'ride').map((leg) => leg.mode)).toEqual(['lrt']);
    expect(regular.body.routes[0].total_est_fare_idr).toBe(5000);
    expect(regular.body.routes[0].fare_estimated).toBe(false);

    const toAirport = await plan('sumbagsel:lrt:DJKA', 'sumbagsel:lrt:BDR', 'lrt');
    expect(toAirport.status).toBe(200);
    expect(toAirport.body.routes[0].total_est_fare_idr).toBe(10000);
    expect(toAirport.body.routes[0].fare_estimated).toBe(false);

    const fromAirport = await plan('sumbagsel:lrt:BDR', 'sumbagsel:lrt:AHJ', 'lrt');
    expect(fromAirport.status).toBe(200);
    expect(fromAirport.body.routes[0].total_est_fare_idr).toBe(10000);
  });

  it('tidak membuat transfer palsu dari Stasiun Kertapati ke LRT', async () => {
    const { rows: [nearest] } = await pool.query(`
      SELECT ROUND(MIN(ST_Distance(k.geom, l.geom))::numeric, 1) AS metres
      FROM stops k CROSS JOIN stops l
      WHERE k.external_id = 'sumbagsel:ka:KPT' AND l.external_id LIKE 'sumbagsel:lrt:%'
    `);
    expect(Number(nearest.metres)).toBeGreaterThan(450);

    const { rows: [linked] } = await pool.query(`
      SELECT COUNT(*)::int AS transfers
      FROM transfers x JOIN stops f ON f.id = x.from_stop_id JOIN stops t ON t.id = x.to_stop_id
      WHERE (f.external_id = 'sumbagsel:ka:KPT' AND t.external_id LIKE 'sumbagsel:lrt:%')
         OR (t.external_id = 'sumbagsel:ka:KPT' AND f.external_id LIKE 'sumbagsel:lrt:%')
    `);
    expect(linked.transfers).toBe(0);

    const result = await plan('sumbagsel:ka:KPT', 'sumbagsel:lrt:BDR', undefined);
    expect(result.status).toBe(200);
    expect(result.body.routes).toHaveLength(0);
  });

  it('menyimpan 2 shape dan tarif LRT serta tetap idempoten', async () => {
    const count = () => pool.query(`SELECT
      (SELECT count(*) FROM stops WHERE external_id LIKE 'sumbagsel:lrt:%') stops,
      (SELECT count(*) FROM routes WHERE external_id = 'sumbagsel:lrt:sumsel') routes,
      (SELECT count(*) FROM route_stops rs JOIN routes r ON r.id = rs.route_id
        WHERE r.external_id = 'sumbagsel:lrt:sumsel') route_stops,
      (SELECT count(*) FROM route_service_windows w JOIN routes r ON r.id = w.route_id
        WHERE r.external_id = 'sumbagsel:lrt:sumsel') windows,
      (SELECT count(*) FROM fares WHERE region_code = 'sumbagsel' AND mode = 'lrt') fares,
      (SELECT count(*) FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
        WHERE r.external_id = 'sumbagsel:lrt:sumsel') shapes`);
    const before = (await count()).rows[0];
    await pool.query(await readFile(migration, 'utf8'));
    expect((await count()).rows[0]).toEqual(before);
    expect(Number(before.stops)).toBe(13);
    expect(Number(before.routes)).toBe(1);
    expect(Number(before.route_stops)).toBe(26);
    expect(Number(before.windows)).toBe(1);
    expect(Number(before.fares)).toBe(2);
    expect(Number(before.shapes)).toBe(2);
  });

  it('menggunakan geometri rel OSM yang tersambung ke seluruh stasiun LRT', async () => {
    const { rows: [audit] } = await pool.query(`
      WITH positions AS (
        SELECT sh.route_id, sh.direction_id, rs.stop_sequence,
               ST_Distance(sh.geom::geography, s.geom::geography) AS distance_m,
               ST_LineLocatePoint(sh.geom, s.geom::geometry) AS fraction
        FROM route_shapes sh JOIN routes r ON r.id = sh.route_id
        JOIN route_stops rs ON rs.route_id = sh.route_id AND rs.direction_id = sh.direction_id
        JOIN stops s ON s.id = rs.stop_id
        WHERE r.external_id = 'sumbagsel:lrt:sumsel'
      ), ordered AS (
        SELECT *, LAG(fraction) OVER (
          PARTITION BY route_id, direction_id ORDER BY stop_sequence
        ) AS previous_fraction FROM positions
      )
      SELECT COUNT(DISTINCT direction_id)::int AS directions,
             ROUND(MAX(distance_m)::numeric, 1) AS max_distance_m,
             COUNT(*) FILTER (WHERE fraction < previous_fraction)::int AS backtracks
      FROM ordered
    `);
    expect(audit.directions).toBe(2);
    expect(Number(audit.max_distance_m)).toBeLessThanOrEqual(250);
    expect(audit.backtracks).toBe(0);
  });
});
