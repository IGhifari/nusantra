import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();

interface SemanticLeg {
  type: string;
  mode?: string;
  route_code?: string;
  from_ext?: string;
  to_ext?: string;
}

(dbUrl ? describe : describe.skip)('Phase 15.7H.3 Golden Master Semantic Regression', () => {
  let pool: import('pg').Pool;
  let app: import('express').Express;
  let idByExt: Map<string, string>;
  let extById: Map<string, string>;
  let computeFare: typeof import('../src/services/fare.service.js').computeFare;
  let isTransJakartaBrtRoute: typeof import('../src/services/fare.service.js').isTransJakartaBrtRoute;
  let sumutFares: import('../src/types/transit.js').FareRule[];

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    ({ computeFare, isTransJakartaBrtRoute } = await import('../src/services/fare.service.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    const rows = (await pool.query<{ external_id: string; id: string }>('SELECT external_id, id::text FROM stops')).rows;
    idByExt = new Map(rows.map((r) => [r.external_id, r.id]));
    extById = new Map(rows.map((r) => [r.id, r.external_id]));
    sumutFares = (await pool.query<import('../src/types/transit.js').FareRule>("SELECT * FROM fares WHERE region_code = 'sumut'")).rows;
  });

  afterAll(async () => {
    await pool?.end();
  });

  const plan = (fromExt: string, toExt: string, departAt: string) => {
    const from = idByExt.get(fromExt);
    const to = idByExt.get(toExt);
    if (!from || !to) throw new Error(`Missing stop external_id: ${fromExt} -> ${toExt}`);
    return request(app).get('/api/routes/plan').query({ from, to, depart_at: departAt });
  };

  const toSemanticLegs = (legs: Array<{ type: string; mode?: string; route_code?: string; from_stop?: { id: string }; to_stop?: { id: string } }>): SemanticLeg[] =>
    legs.map((l) => ({
      type: l.type,
      mode: l.mode,
      route_code: l.route_code,
      from_ext: l.from_stop?.id ? extById.get(String(l.from_stop.id)) : undefined,
      to_ext: l.to_stop?.id ? extById.get(String(l.to_stop.id)) : undefined,
    }));

  it('Jabodetabek: Dukuh Atas multimodal, JakLingko eligibility, and P11 non-BRT exclusion', async () => {
    expect(isTransJakartaBrtRoute('1')).toBe(true);
    expect(isTransJakartaBrtRoute('P11')).toBe(false);

    const res = await plan('krl:B09', 'mrt:M13', '2026-12-19T08:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    const best = res.body.routes[0];
    expect(best.transfer_count).toBeGreaterThanOrEqual(1);
    expect(best.total_est_fare_idr).toBeGreaterThan(0);
    const legs = toSemanticLegs(best.legs);
    expect(legs[0].from_ext).toBe('krl:B09');
    expect(legs[legs.length - 1].to_ext).toBe('mrt:M13');
    expect(legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(legs.some((l) => l.mode === 'mrt')).toBe(true);
  });

  it('Java: Whoosh WH intercity rail semantic itinerary', async () => {
    const res = await plan('jkt:whoosh:WH01', 'bdg:whoosh:WH03', '2026-12-19T07:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    const best = res.body.routes[0];
    expect(best.transfer_count).toBe(0);
    expect(best.total_est_fare_idr).toBe(250000);
    expect(best.fare_estimated).toBe(true);
    const legs = toSemanticLegs(best.legs);
    expect(legs).toEqual([
      { type: 'ride', mode: 'whoosh', route_code: 'WH', from_ext: 'jkt:whoosh:WH01', to_ext: 'bdg:whoosh:WH03' },
    ]);
  });

  it('Sumatra: DM-PLM-JMB overnight & deferred reverse, TLP-TKG, TKR-2A Rp0 & strict 17:45/17:46, BA-M Rp170k', async () => {
    // DM-PLM-JMB overnight
    const plmJmb = await plan('sumbagsel:damri:alang-alang-lebar', 'jambi:damri:alam-barajo', '2026-12-19T19:30:00+07:00');
    expect(plmJmb.status).toBe(200);
    expect(plmJmb.body.routes[0]).toMatchObject({
      total_est_fare_idr: 150000,
      fare_estimated: true,
      est_arrival_wib: '05:00',
      transfer_count: 0,
    });
    // Unsupported reverse
    const jmbPlm = await plan('jambi:damri:alam-barajo', 'sumbagsel:damri:alang-alang-lebar', '2026-12-19T19:30:00+07:00');
    expect(jmbPlm.status).toBe(200);
    expect(jmbPlm.body.routes).toHaveLength(0);

    // TLP-TKG airport shuttle
    const tlp = await plan('sumbagsel:bus:radin-inten-2', 'sumbagsel:damri:154318847', '2026-12-19T09:00:00+07:00');
    expect(tlp.status).toBe(200);
    expect(tlp.body.routes[0]).toMatchObject({ total_est_fare_idr: 25000, fare_estimated: true });

    // TKR-2A Rp0 + strict closing boundary 17:45 vs 17:46
    const tkrOpen = await plan('aceh:bus:baiturrahman', 'aceh:bus:bandara-sim', '2026-12-19T17:45:00+07:00');
    expect(tkrOpen.status).toBe(200);
    expect(tkrOpen.body.routes.length).toBeGreaterThan(0);
    expect(tkrOpen.body.routes[0].total_est_fare_idr).toBe(0);
    expect(tkrOpen.body.routes[0].fare_unavailable).toBeFalsy();

    const tkrClosed = await plan('aceh:bus:baiturrahman', 'aceh:bus:bandara-sim', '2026-12-19T17:46:00+07:00');
    expect(tkrClosed.status).toBe(200);
    expect(tkrClosed.body.routes).toHaveLength(0);
    expect(tkrClosed.body.next_service_at).toBe('06:00');

    // BA-M Rp170,000 estimated fare
    const bam = await plan('aceh:bus:1301314120', 'sumut:bus:4310441891', '2026-12-19T08:00:00+07:00');
    expect(bam.status).toBe(200);
    expect(bam.body.routes[0]).toMatchObject({ total_est_fare_idr: 170000, fare_estimated: true });
  });

  it('Sumatra multimodal: DM-BIM-BKT + SB-M, DM-KNO-PMF + SU-BA, KNO 23:00 overnight & 23:59 walking-cycle guard', async () => {
    // Padang (PLA) -> BIM -> Bukittinggi
    const sb = await plan('sumbar:ka:PLA', 'sumbar:damri:bukittinggi', '2026-12-19T06:00:00+07:00');
    expect(sb.status).toBe(200);
    expect(sb.body.routes[0]).toMatchObject({
      total_est_minutes: 420,
      est_arrival_wib: '13:00',
      total_est_fare_idr: 35000,
      fare_estimated: true,
      transfer_count: 1,
    });
    expect(toSemanticLegs(sb.body.routes[0].legs).map((l) => l.route_code ?? l.type)).toEqual(['SB-M', 'transfer', 'DM-BIM-BKT']);

    // Medan (MDN) -> KNO -> Plaza Medan Fair
    const su = await plan('sumut:ka:MDN', 'sumut:damri:plaza_medan_fair', '2026-12-19T07:00:00+07:00');
    expect(su.status).toBe(200);
    expect(su.body.routes[0]).toMatchObject({
      total_est_minutes: 195,
      est_arrival_wib: '10:15',
      total_est_fare_idr: 90000,
      fare_estimated: true,
      transfer_count: 1,
    });
    expect(toSemanticLegs(su.body.routes[0].legs).map((l) => l.route_code ?? l.type)).toEqual(['SU-BA', 'transfer', 'DM-KNO-PMF']);

    // KNO 23:00 overnight + geodesic distance 24.17 km
    const kno23 = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', '2026-12-19T23:00:00+07:00');
    expect(kno23.status).toBe(200);
    expect(kno23.body.routes[0]).toMatchObject({
      est_arrival_wib: '00:15',
      total_est_fare_idr: 40000,
      fare_estimated: true,
    });
    expect(kno23.body.routes[0].total_distance_km).toBeCloseTo(24.17, 1);

    // KNO 23:59 walking-cycle regression (P2-01 closed)
    const kno2359 = await plan('sumut:damri:kno', 'sumut:damri:plaza_medan_fair', '2026-12-19T23:59:00+07:00');
    expect(kno2359.status).toBe(200);
    expect(kno2359.body.routes).toHaveLength(0);
    expect(kno2359.body.next_service_at).toBe('08:00');
  });

  it('Kalimantan WITA scheduled service, unavailable fares, disconnected network, and stop API contracts', async () => {
    // DM-BJM-BPN WITA
    const kal = await plan('kalsel:damri:gambut', 'kaltim:bacitra:batu-ampar', '2026-12-19T09:30:00+08:00');
    expect(kal.status).toBe(200);
    expect(kal.body.routes[0]).toMatchObject({
      total_est_fare_idr: 310000,
      fare_estimated: true,
      est_arrival_local: '23:00',
      arrival_zone_label: 'WITA',
    });

    // Unmapped DAMRI fare unavailable
    expect(computeFare('damri', 25, sumutFares, { regionCode: 'sumut', routeCode: 'DM-UNKNOWN' })).toMatchObject({
      fareIdr: null,
      unavailable: true,
    });

    // Disconnected network -> HTTP 400
    const disconnected = await plan('sumut:ka:MDN', 'krl:B09', '2026-12-19T08:00:00+07:00');
    expect(disconnected.status).toBe(400);

    // Stop search & nearby contracts preserved (no silent-truncation assertion)
    const search = await request(app).get('/api/stops').query({ q: 'Manggarai', limit: 25 });
    expect(search.status).toBe(200);
    expect(search.body.stops.length).toBeGreaterThan(0);

    const nearby = await request(app).get('/api/stops/nearby').query({ lat: -6.2088, lng: 106.8456, radius: 1000 });
    expect(nearby.status).toBe(200);
    expect(nearby.body.stops.length).toBeGreaterThan(0);
  });
});
