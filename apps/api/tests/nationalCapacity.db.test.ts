import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createDbRouteTestHarness, resolveDbTestUrl } from './helpers/dbRouteTestHarness.js';
import type { DbRouteTestHarness } from './helpers/dbRouteTestHarness.js';

const dbUrl = resolveDbTestUrl('nationalCapacity.db.test.ts');

const ACTIVE_30_CSV =
  'jabodetabek,bandung_raya,semarang_raya,diy_solo,surabaya_raya,madura,bali,sumbagsel,sumbar,riau,sumut,aceh,kalbar,kalteng,kaltim,kalsel,sulsel,sulut,sulteng,sultra,lombok,sumbawa,kaltara,jambi,timor,malut,maluku,sorong,cenderawasih,kepri';
const ACTUAL_31_CSV = `${ACTIVE_30_CSV},babel`;

(dbUrl ? describe : describe.skip)('Phase 15.9H: National network discovery (regions=all) & synthetic 28-100 region capacity', () => {
  let app: DbRouteTestHarness['app'];

  beforeAll(async () => {
    ({ app } = await createDbRouteTestHarness(dbUrl));
  });

  afterAll(async () => {
    await pool.query("DELETE FROM stops WHERE region_code LIKE 'syn_cap_%'");
    await pool.query("DELETE FROM regions WHERE code LIKE 'syn_cap_%'");
    await pool.end();
  });

  it('supports actual 31-region national discovery via regions=all while preserving 30-region CSV subset validity and rejecting 31-region CSV', async () => {
    // 1. Overview: regions=all returns all 31 active regions (3,676 stops); 30-CSV returns 30-region subset (3,674); 31-CSV returns HTTP 400
    const [allOverview, csv30Overview] = await Promise.all([
      request(app).get('/api/stops').query({ regions: 'all', limit: 5000 }).expect(200),
      request(app).get('/api/stops').query({ regions: ACTIVE_30_CSV, limit: 5000 }).expect(200),
    ]);
    await request(app).get('/api/stops').query({ regions: ACTUAL_31_CSV, limit: 5000 }).expect(400);
    await request(app).get('/api/stops/nearby').query({ regions: ACTUAL_31_CSV, lat: -6.175392, lng: 106.827153, radius: 5000, limit: 50 }).expect(400);
    expect(allOverview.body.total_count).toBe(csv30Overview.body.total_count + 2);
    expect(allOverview.body.stops.filter((s: { region_code: string }) => s.region_code === 'babel')).toHaveLength(2);
    expect(allOverview.body.stops.filter((s: { region_code: string }) => s.region_code !== 'babel').map((s: { id: number }) => s.id)).toEqual(
      csv30Overview.body.stops.map((s: { id: number }) => s.id)
    );

    // 2. Search parity
    const [allSearch, csvSearch] = await Promise.all([
      request(app).get('/api/stops').query({ regions: 'all', q: 'Manggarai', limit: 25 }).expect(200),
      request(app).get('/api/stops').query({ regions: ACTIVE_30_CSV, q: 'Manggarai', limit: 25 }).expect(200),
    ]);
    expect(allSearch.body.count).toBe(csvSearch.body.count);
    expect(allSearch.body.total_count).toBe(csvSearch.body.total_count);
    expect(new Set(allSearch.body.stops.map((s: { id: number }) => s.id))).toEqual(
      new Set(csvSearch.body.stops.map((s: { id: number }) => s.id))
    );

    // 3. Bbox parity
    const bbox = '106.7,-6.3,106.95,-6.1';
    const [allBbox, csvBbox] = await Promise.all([
      request(app).get('/api/stops').query({ regions: 'all', bbox, limit: 1500 }).expect(200),
      request(app).get('/api/stops').query({ regions: ACTIVE_30_CSV, bbox, limit: 1500 }).expect(200),
    ]);
    expect(allBbox.body.count).toBe(csvBbox.body.count);
    expect(allBbox.body.total_count).toBe(csvBbox.body.total_count);
    expect(allBbox.body.stops.map((s: { id: number }) => s.id)).toEqual(
      csvBbox.body.stops.map((s: { id: number }) => s.id)
    );

    // 4. Cursor pagination parity (no duplicates, no omissions)
    const p1All = await request(app).get('/api/stops').query({ regions: 'all', limit: 50 }).expect(200);
    expect(p1All.body.has_more).toBe(true);
    expect(typeof p1All.body.next_cursor).toBe('string');
    const p2All = await request(app)
      .get('/api/stops')
      .query({ regions: 'all', limit: 50, cursor: p1All.body.next_cursor })
      .expect(200);
    expect(p2All.body.total_count).toBe(p1All.body.total_count);
    const p1Ids = p1All.body.stops.map((s: { id: number }) => s.id);
    const p2Ids = p2All.body.stops.map((s: { id: number }) => s.id);
    expect(new Set([...p1Ids, ...p2Ids]).size).toBe(p1Ids.length + p2Ids.length);
    expect([...p1Ids, ...p2Ids]).toEqual(allOverview.body.stops.slice(0, 100).map((s: { id: number }) => s.id));

    // 5. Nearby parity
    const [allNearby, csvNearby] = await Promise.all([
      request(app).get('/api/stops/nearby').query({ regions: 'all', lat: -6.175392, lng: 106.827153, radius: 5000, limit: 50 }).expect(200),
      request(app).get('/api/stops/nearby').query({ regions: ACTIVE_30_CSV, lat: -6.175392, lng: 106.827153, radius: 5000, limit: 50 }).expect(200),
    ]);
    expect(allNearby.body.count).toBe(csvNearby.body.count);
    expect(allNearby.body.count).toBeLessThanOrEqual(50);
    expect(allNearby.body.stops.map((s: { id: number }) => s.id)).toEqual(
      csvNearby.body.stops.map((s: { id: number }) => s.id)
    );

    // 6. has_reports parity
    const [allRep, csvRep] = await Promise.all([
      request(app).get('/api/stops').query({ regions: 'all', has_reports: 'true', limit: 100 }).expect(200),
      request(app).get('/api/stops').query({ regions: ACTIVE_30_CSV, has_reports: 'true', limit: 100 }).expect(200),
    ]);
    expect(allRep.body.count).toBe(csvRep.body.count);

    // 7. /api/meta/sources?regions=all includes all 31 active regions (+1 route, +2 stops vs 30-CSV)
    const [allMeta, csvMeta] = await Promise.all([
      request(app).get('/api/meta/sources').query({ regions: 'all' }).expect(200),
      request(app).get('/api/meta/sources').query({ regions: ACTIVE_30_CSV }).expect(200),
    ]);
    expect(allMeta.body.coverage.total_routes).toBe(csvMeta.body.coverage.total_routes + 1);
    expect(allMeta.body.coverage.total_stops).toBe(csvMeta.body.coverage.total_stops + 2);
  });

  it('rejects mixed sentinel, unknown/malformed slugs, and preserves omitted-region default', async () => {
    for (const bad of ['all,jabodetabek', 'jabodetabek,all', 'all,all', 'invalid-slug!', 'nonexistent_region']) {
      await request(app).get('/api/stops').query({ regions: bad }).expect(400);
      await request(app).get('/api/stops/nearby').query({ regions: bad, lat: -6.2, lng: 106.8, radius: 2000, limit: 10 }).expect(400);
    }

    // Omitted regions still defaults to jabodetabek
    const defRes = await request(app).get('/api/stops').query({ limit: 5 }).expect(200);
    expect(defRes.body.stops.every((s: { region_code: string }) => s.region_code === 'jabodetabek')).toBe(true);
  });

  it('scales cleanly across 30, 31, 38, 50, and 100 synthetic active regions while excluding inactive regions and capping explicit CSV at 30', async () => {
    const baseCountRes = await request(app).get('/api/stops').query({ regions: 'all', limit: 5000 }).expect(200);
    const baseTotal: number = baseCountRes.body.total_count;

    try {
      // Insert 1 inactive synthetic region + stop (must always be excluded from regions=all)
      await pool.query(
        `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
         VALUES ('syn_cap_inactive', 'Synthetic Inactive', 'Test', 'Asia/Jakarta', -1.0, 118.0, 10, 'coming_soon')
         ON CONFLICT (code) DO UPDATE SET status = 'coming_soon'`
      );
      await pool.query(
        `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
         VALUES ('syn_cap_inactive:bus:01', 'SYNI1', 'Halte Synthetic Inactive', 'damri', 'syn_cap_inactive', -1.0, 118.0, TRUE)
         ON CONFLICT (external_id) DO NOTHING`
      );

      let insertedActive = 0;
      const tiers = [38, 50, 100]; // total active = 31 + insertedActive
      for (const targetTotal of tiers) {
        const needed = targetTotal - 31;
        while (insertedActive < needed) {
          insertedActive += 1;
          const slug = `syn_cap_${String(insertedActive).padStart(3, '0')}`;
          const lat = -1.5 + insertedActive * 0.0005;
          const lng = 118.5 + insertedActive * 0.0005;
          await pool.query(
            `INSERT INTO regions (code, name, island, timezone, center_lat, center_lng, default_zoom, status)
             VALUES ($1, $2, 'Test', 'Asia/Jakarta', $3, $4, 10, 'active')
             ON CONFLICT (code) DO UPDATE SET status = 'active'`,
            [slug, `Synthetic Region ${insertedActive}`, lat, lng]
          );
          await pool.query(
            `INSERT INTO stops (external_id, code, name, mode, region_code, latitude, longitude, is_active)
             VALUES ($1, $2, $3, 'damri', $4, $5, $6, TRUE)
             ON CONFLICT (external_id) DO NOTHING`,
            [`${slug}:bus:01`, `SC${insertedActive}`, `Halte Synthetic ${insertedActive}`, slug, lat, lng]
          );
        }

        // National overview includes all active synthetic stops and excludes inactive
        const allRes = await request(app).get('/api/stops').query({ regions: 'all', limit: 5000 }).expect(200);
        expect(allRes.body.total_count).toBe(baseTotal + insertedActive);
        expect(allRes.body.stops.some((s: { region_code: string }) => s.region_code === 'syn_cap_inactive')).toBe(false);
        const latestSlug = `syn_cap_${String(insertedActive).padStart(3, '0')}`;
        const latestStop = allRes.body.stops.find((s: { region_code: string }) => s.region_code === latestSlug);
        expect(latestStop).toBeTruthy();

        // Hydration by ID works
        const detailRes = await request(app).get(`/api/stops/${latestStop.id}`).expect(200);
        expect(detailRes.body.stop.region_code).toBe(latestSlug);

        // National nearby finds synthetic stops and stays capped <= 50
        const nearbyRes = await request(app)
          .get('/api/stops/nearby')
          .query({ regions: 'all', lat: -1.49, lng: 118.51, radius: 10000, limit: 50 })
          .expect(200);
        expect(nearbyRes.body.count).toBeGreaterThan(0);
        expect(nearbyRes.body.count).toBeLessThanOrEqual(50);
        expect(nearbyRes.body.stops.some((s: { region_code: string }) => s.region_code === 'syn_cap_inactive')).toBe(false);

        // National bbox finds synthetic stops
        const bboxRes = await request(app)
          .get('/api/stops')
          .query({ regions: 'all', bbox: '118.4,-1.6,118.7,-1.3', limit: 1500 })
          .expect(200);
        expect(bboxRes.body.total_count).toBe(insertedActive);

        // Explicit subset isolation
        const subRes = await request(app).get('/api/stops').query({ regions: 'syn_cap_001', limit: 50 }).expect(200);
        expect(subRes.body.count).toBe(1);
        expect(subRes.body.stops[0].region_code).toBe('syn_cap_001');

        // Explicit CSV with 31 active regions remains rejected with HTTP 400
        if (targetTotal >= 31) {
          const csv31 = `${ACTIVE_30_CSV},syn_cap_001`;
          await request(app).get('/api/stops').query({ regions: csv31, limit: 10 }).expect(400);
          await request(app)
            .get('/api/stops/nearby')
            .query({ regions: csv31, lat: -1.5, lng: 118.5, radius: 5000, limit: 10 })
            .expect(400);
        }
      }
    } finally {
      await pool.query("DELETE FROM stops WHERE region_code LIKE 'syn_cap_%'");
      await pool.query("DELETE FROM regions WHERE code LIKE 'syn_cap_%'");
    }
  });
});
