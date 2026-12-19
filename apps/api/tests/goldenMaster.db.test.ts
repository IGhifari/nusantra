// These tests characterize current routing and fare behavior.
// Estimated fares and schedules are not proof of real-world accuracy.

import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const isCi = Boolean(process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false');

if (isCi && !dbUrl) {
  throw new Error('DATABASE_URL_TEST is required in CI for goldenMaster.db.test.ts (fail-closed).');
}

const STOPS = {
  // Jabodetabek
  manggaraiKrl: 'krl:B09', // Stasiun Manggarai (KRL)
  bogorKrl: 'krl:B26', // Stasiun Bogor (KRL)
  bundaranHiMrt: 'mrt:M13', // Bundaran HI Bank DKI (MRT)
  lebakBulusMrt: 'mrt:M01', // Lebak Bulus Grab (MRT)
  balaiKotaTj: 'tj:G00066', // Halte Balai Kota (TransJakarta BRT)
  botaniSquareP11: 'tj:B08181P', // Botani Square (TransJabodetabek P11)
  // Java
  halimWhoosh: 'jkt:whoosh:WH01', // Stasiun Halim (Whoosh)
  padalarangWhoosh: 'bdg:whoosh:WH03', // Stasiun Padalarang (Whoosh)
  // Sumatra
  palembangDamri: 'sumbagsel:damri:alang-alang-lebar', // Pool DAMRI KM 9 Palembang
  jambiDamri: 'jambi:damri:alam-barajo', // Terminal Alam Barajo Jambi
  radinIntenAirport: 'sumbagsel:bus:radin-inten-2', // Bandara Radin Inten II Lampung
  tanjungKarangDamri: 'sumbagsel:damri:154318847', // Pool DAMRI Tanjung Karang
  baiturrahmanTkr: 'aceh:bus:baiturrahman', // Masjid Raya Baiturrahman (Trans Koetaradja)
  bandaraSimTkr: 'aceh:bus:bandara-sim', // Bandara Sultan Iskandar Muda (Trans Koetaradja)
  batohBus: 'aceh:bus:1301314120', // Terminal Bus Batoh Banda Aceh
  medanBus: 'sumut:bus:4310441891', // Terminal Amplas / Medan (Bus Antarkota)
  pulauAieKa: 'sumbar:ka:PLA', // Stasiun Pulau Aie Padang
  bukittinggiDamri: 'sumbar:damri:bukittinggi', // Bukittinggi Jam Gadang / Lapangan Kantin
  medanKa: 'sumut:ka:MDN', // Stasiun Medan
  kualanamuDamri: 'sumut:damri:kno', // Bandara Internasional Kualanamu (DAMRI)
  plazaMedanFairDamri: 'sumut:damri:plaza_medan_fair', // Plaza Medan Fair (DAMRI)
  // Kalimantan
  gambutDamri: 'kalsel:damri:gambut', // DAMRI Gambut Barakat
  batuAmparKaltim: 'kaltim:bacitra:batu-ampar', // Terminal Batu Ampar Balikpapan
  tengkayuTarakan: 'kaltara:speedboat:tengkayu-1', // Pelabuhan Tengkayu I Tarakan
  kayanTanjungSelor: 'kaltara:speedboat:kayan-2', // Pelabuhan Kayan II Tanjung Selor
} as const;

interface SemanticLeg {
  type: string;
  mode?: string;
  route_code?: string;
  from_ext?: string;
  to_ext?: string;
}

(dbUrl ? describe : describe.skip)('Golden master semantic routing and fare baseline', () => {
  let pool: import('pg').Pool;
  let app: import('express').Express;
  let idByExt: Map<string, string>;
  let extById: Map<string, string>;
  let computeFare: typeof import('../src/services/fare.service.js').computeFare;
  let calculateJakLingkoIntegration: typeof import('../src/services/fare.service.js').calculateJakLingkoIntegration;
  let isTransJakartaBrtRoute: typeof import('../src/services/fare.service.js').isTransJakartaBrtRoute;
  let sumutFares: import('../src/types/transit.js').FareRule[];

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    ({ computeFare, calculateJakLingkoIntegration, isTransJakartaBrtRoute } = await import(
      '../src/services/fare.service.js'
    ));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    const rows = (await pool.query<{ external_id: string; id: string }>('SELECT external_id, id::text FROM stops')).rows;
    idByExt = new Map(rows.map((r) => [r.external_id, r.id]));
    extById = new Map(rows.map((r) => [r.id, r.external_id]));
    sumutFares = (
      await pool.query<import('../src/types/transit.js').FareRule>("SELECT * FROM fares WHERE region_code = 'sumut'")
    ).rows;
  });

  afterAll(async () => {
    await pool?.end();
  });

  const plan = (fromExt: string, toExt: string, departAt: string, extra: Record<string, string> = {}) => {
    const from = idByExt.get(fromExt);
    const to = idByExt.get(toExt);
    if (!from || !to) throw new Error(`Missing stop external_id: ${fromExt} -> ${toExt}`);
    return request(app)
      .get('/api/routes/plan')
      .query({ from, to, depart_at: departAt, ...extra });
  };

  const toSemanticLegs = (
    legs: Array<{
      type: string;
      mode?: string;
      route_code?: string;
      from_stop?: { id: string };
      to_stop?: { id: string };
    }>
  ): SemanticLeg[] =>
    legs.map((l) => ({
      type: l.type,
      mode: l.mode,
      route_code: l.route_code,
      from_ext: l.from_stop?.id ? extById.get(String(l.from_stop.id)) : undefined,
      to_ext: l.to_stop?.id ? extById.get(String(l.to_stop.id)) : undefined,
    }));

  // --- Jabodetabek & JakLingko ---

  it('plans KRL Manggarai to MRT Bundaran HI multimodal transfer without JakLingko integration', async () => {
    const res = await plan(STOPS.manggaraiKrl, STOPS.bundaranHiMrt, '2026-12-19T08:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    const best = res.body.routes[0];
    expect(best.transfer_count).toBeGreaterThanOrEqual(1);
    expect(best.total_est_fare_idr).toBeGreaterThan(0);
    expect(best.jaklingko.applied).toBe(false);
    const legs = toSemanticLegs(best.legs);
    expect(legs[0].from_ext).toBe(STOPS.manggaraiKrl);
    expect(legs[legs.length - 1].to_ext).toBe(STOPS.bundaranHiMrt);
    expect(legs.some((l) => l.mode === 'krl')).toBe(true);
    expect(legs.some((l) => l.mode === 'mrt')).toBe(true);
  });

  it('applies JakLingko integrated fare for eligible TransJakarta BRT + MRT journey', async () => {
    const res = await plan(STOPS.balaiKotaTj, STOPS.lebakBulusMrt, '2026-12-19T08:00:00+07:00', {
      modes: 'transjakarta,mrt',
    });
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    const best = res.body.routes[0];
    expect(best.jaklingko).toMatchObject({
      applied: true,
      max_duration_minutes: 180,
    });
    expect(best.jaklingko.modes).toEqual(expect.arrayContaining(['transjakarta_brt', 'mrt']));
    expect(best.jaklingko.fare_idr).toBeLessThanOrEqual(10000);
    expect(best.jaklingko.savings_idr).toBeGreaterThan(0);
    expect(best.total_est_fare_idr).toBe(best.jaklingko.fare_idr);
  });

  it('excludes non-BRT TransJabodetabek P11 from JakLingko integration', async () => {
    expect(isTransJakartaBrtRoute('1')).toBe(true);
    expect(isTransJakartaBrtRoute('P11')).toBe(false);

    const res = await plan(STOPS.botaniSquareP11, STOPS.lebakBulusMrt, '2026-12-19T08:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    expect(res.body.routes[0].jaklingko.applied).toBe(false);
    expect(res.body.routes[0].jaklingko.savings_idr).toBe(0);
  });

  it('enforces the 180-minute JakLingko integration duration boundary (first tap-out to last tap-out)', () => {
    const within = calculateJakLingkoIntegration([
      { type: 'ride', mode: 'transjakarta', route_code: '1', distance_km: 8, est_ride_minutes: 20, est_fare_idr: 3500 },
      { type: 'transfer', mode: 'walk', est_minutes: 5 },
      { type: 'ride', mode: 'mrt', route_code: 'M', distance_km: 10, est_ride_minutes: 175, est_fare_idr: 14000 },
    ]);
    expect(within.applied).toBe(true);
    expect(within.duration_minutes).toBe(180);
    expect(within.fare_idr).toBeLessThanOrEqual(10000);

    const exceeded = calculateJakLingkoIntegration([
      { type: 'ride', mode: 'transjakarta', route_code: '1', distance_km: 8, est_ride_minutes: 20, est_fare_idr: 3500 },
      { type: 'transfer', mode: 'walk', est_minutes: 5 },
      { type: 'ride', mode: 'mrt', route_code: 'M', distance_km: 10, est_ride_minutes: 176, est_fare_idr: 14000 },
    ]);
    expect(exceeded.applied).toBe(false);
    expect(exceeded.savings_idr).toBe(0);
  });

  it('differentiates fastest vs cheapest ranking, returns alternatives, and respects mode filters', async () => {
    const fastest = await plan(STOPS.bogorKrl, STOPS.lebakBulusMrt, '2026-12-19T08:00:00+07:00', { sort: 'fastest' });
    const cheapest = await plan(STOPS.bogorKrl, STOPS.lebakBulusMrt, '2026-12-19T08:00:00+07:00', { sort: 'cheapest' });
    expect(fastest.status).toBe(200);
    expect(cheapest.status).toBe(200);
    expect(fastest.body.routes.length).toBeGreaterThanOrEqual(2);
    expect(cheapest.body.routes[0].total_est_fare_idr).toBeLessThanOrEqual(fastest.body.routes[0].total_est_fare_idr);
    expect(fastest.body.routes[0].total_est_minutes).toBeLessThanOrEqual(cheapest.body.routes[0].total_est_minutes);

    const krlOnly = await plan(STOPS.bogorKrl, STOPS.lebakBulusMrt, '2026-12-19T08:00:00+07:00', { modes: 'krl' });
    expect(krlOnly.status).toBe(200);
    expect(krlOnly.body.routes).toHaveLength(0);
  });

  // --- Java ---

  it('plans Whoosh Halim to Padalarang direct high-speed rail', async () => {
    const res = await plan(STOPS.halimWhoosh, STOPS.padalarangWhoosh, '2026-12-19T07:00:00+07:00');
    expect(res.status).toBe(200);
    const best = res.body.routes[0];
    expect(best).toMatchObject({ transfer_count: 0, total_est_fare_idr: 250000, fare_estimated: true });
    expect(toSemanticLegs(best.legs)).toEqual([
      {
        type: 'ride',
        mode: 'whoosh',
        route_code: 'WH',
        from_ext: STOPS.halimWhoosh,
        to_ext: STOPS.padalarangWhoosh,
      },
    ]);
  });

  // --- Sumatra ---

  it.each([
    {
      name: 'Palembang to Jambi overnight DAMRI',
      from: STOPS.palembangDamri,
      to: STOPS.jambiDamri,
      departAt: '2026-12-19T19:30:00+07:00',
      expected: { total_est_fare_idr: 150000, fare_estimated: true, est_arrival_wib: '05:00', transfer_count: 0 },
    },
    {
      name: 'Lampung Radin Inten airport shuttle',
      from: STOPS.radinIntenAirport,
      to: STOPS.tanjungKarangDamri,
      departAt: '2026-12-19T09:00:00+07:00',
      expected: { total_est_fare_idr: 25000, fare_estimated: true },
    },
    {
      name: 'Banda Aceh to Medan intercity bus estimated fare',
      from: STOPS.batohBus,
      to: STOPS.medanBus,
      departAt: '2026-12-19T08:00:00+07:00',
      expected: { total_est_fare_idr: 170000, fare_estimated: true },
    },
  ])('plans Sumatra corridor: $name', async ({ from, to, departAt, expected }) => {
    const res = await plan(from, to, departAt);
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    expect(res.body.routes[0]).toMatchObject(expected);
  });

  it('returns empty routes for unsupported Jambi to Palembang reverse direction', async () => {
    const res = await plan(STOPS.jambiDamri, STOPS.palembangDamri, '2026-12-19T19:30:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes).toHaveLength(0);
  });

  it('plans Trans Koetaradja 2A Rp0 subsidized fare and enforces 17:45/17:46 closing boundary', async () => {
    const open = await plan(STOPS.baiturrahmanTkr, STOPS.bandaraSimTkr, '2026-12-19T17:45:00+07:00');
    expect(open.status).toBe(200);
    expect(open.body.routes.length).toBeGreaterThan(0);
    expect(open.body.routes[0].total_est_fare_idr).toBe(0);
    expect(open.body.routes[0].fare_unavailable).toBeFalsy();

    const closed = await plan(STOPS.baiturrahmanTkr, STOPS.bandaraSimTkr, '2026-12-19T17:46:00+07:00');
    expect(closed.status).toBe(200);
    expect(closed.body.routes).toHaveLength(0);
    expect(closed.body.next_service_at).toBe('06:00');
  });

  it('plans Padang to Bukittinggi multimodal rail + DAMRI journey via BIM hub', async () => {
    const res = await plan(STOPS.pulauAieKa, STOPS.bukittinggiDamri, '2026-12-19T06:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes[0]).toMatchObject({
      total_est_minutes: 420,
      est_arrival_wib: '13:00',
      total_est_fare_idr: 35000,
      fare_estimated: true,
      transfer_count: 1,
    });
    expect(toSemanticLegs(res.body.routes[0].legs).map((l) => l.route_code ?? l.type)).toEqual([
      'SB-M',
      'transfer',
      'DM-BIM-BKT',
    ]);
  });

  it('plans Medan to Plaza Medan Fair multimodal rail + DAMRI journey via KNO hub', async () => {
    const res = await plan(STOPS.medanKa, STOPS.plazaMedanFairDamri, '2026-12-19T07:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes[0]).toMatchObject({
      total_est_minutes: 195,
      est_arrival_wib: '10:15',
      total_est_fare_idr: 90000,
      fare_estimated: true,
      transfer_count: 1,
    });
    expect(toSemanticLegs(res.body.routes[0].legs).map((l) => l.route_code ?? l.type)).toEqual([
      'SU-BA',
      'transfer',
      'DM-KNO-PMF',
    ]);
  });

  it('plans KNO 23:00 overnight bus with geodesic distance and rejects 23:59 artificial walking cycle', async () => {
    const valid = await plan(STOPS.kualanamuDamri, STOPS.plazaMedanFairDamri, '2026-12-19T23:00:00+07:00');
    expect(valid.status).toBe(200);
    expect(valid.body.routes[0]).toMatchObject({
      est_arrival_wib: '00:15',
      total_est_fare_idr: 40000,
      fare_estimated: true,
    });
    expect(valid.body.routes[0].total_distance_km).toBeCloseTo(24.17, 1);

    const late = await plan(STOPS.kualanamuDamri, STOPS.plazaMedanFairDamri, '2026-12-19T23:59:00+07:00');
    expect(late.status).toBe(200);
    expect(late.body.routes).toHaveLength(0);
    expect(late.body.next_service_at).toBe('08:00');
  });

  // --- Kalimantan & Maritime ---

  it('plans Kalimantan interregional WITA DAMRI Gambut to Batu Ampar', async () => {
    const res = await plan(STOPS.gambutDamri, STOPS.batuAmparKaltim, '2026-12-19T09:30:00+08:00');
    expect(res.status).toBe(200);
    expect(res.body.routes[0]).toMatchObject({
      total_est_fare_idr: 310000,
      fare_estimated: true,
      est_arrival_local: '23:00',
      arrival_zone_label: 'WITA',
    });
  });

  it('plans Kaltara Tarakan to Tanjung Selor speedboat in WITA with Rp145,000 fare', async () => {
    const res = await plan(STOPS.tengkayuTarakan, STOPS.kayanTanjungSelor, '2026-12-19T08:00:00+08:00');
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    expect(res.body.routes[0]).toMatchObject({
      total_est_fare_idr: 145000,
      arrival_zone_label: 'WITA',
    });
    expect(res.body.routes[0].legs[0].mode).toBe('kapal_feri');
  });

  // --- Fare Isolation, Disconnected Networks & Stop Contracts ---

  it('isolates unmapped DAMRI fares, rejects disconnected regions with HTTP 400, and preserves stop search/nearby contracts', async () => {
    expect(computeFare('damri', 25, sumutFares, { regionCode: 'sumut', routeCode: 'DM-UNKNOWN' })).toMatchObject({
      fareIdr: null,
      unavailable: true,
    });

    const disconnected = await plan(STOPS.medanKa, STOPS.manggaraiKrl, '2026-12-19T08:00:00+07:00');
    expect(disconnected.status).toBe(400);

    const search = await request(app).get('/api/stops').query({ q: 'Manggarai', limit: 25 });
    expect(search.status).toBe(200);
    expect(search.body.stops.length).toBeGreaterThan(0);

    const nearby = await request(app).get('/api/stops/nearby').query({ lat: -6.2088, lng: 106.8456, radius: 1000 });
    expect(nearby.status).toBe(200);
    expect(nearby.body.stops.length).toBeGreaterThan(0);
  });
});
