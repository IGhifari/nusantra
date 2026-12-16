import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { TRANSIT_MODES, MODE_ORDER, TRANSIT_MODE_CATEGORY, isBusMode } from '@transit/shared';
import { createApp } from '../src/app.js';
import { pool } from '../src/config/db.js';
import { priceRouteLegs } from '../src/services/routing/summarize/legFares.js';
import type { FareRow, NetworkStop, RideLeg, RouteLeg } from '../src/services/routing/types.js';

const app = createApp();

describe('Phase 15.2B — North Sulawesi (sulut) Trans Manado Transit Network', () => {
  const stopIds = new Map<string, number>();

  beforeAll(async () => {
    const res = await pool.query<{ id: number; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE region_code = 'sulut' AND is_active = TRUE`
    );
    for (const row of res.rows) {
      stopIds.set(row.external_id, row.id);
    }
  });

  it('registers trans_manado as a transit mode classified as bus', () => {
    expect(Object.values(TRANSIT_MODES)).toContain('trans_manado');
    expect(MODE_ORDER).toContain('trans_manado');
    expect(TRANSIT_MODE_CATEGORY.trans_manado).toBe('bus');
    expect(isBusMode('trans_manado')).toBe(true);
  });

  it('exposes sulut region with Asia/Makassar (WITA) timezone, 2 routes, and 9 active stops', async () => {
    const res = await request(app).get('/api/regions').expect(200);
    const regions = res.body.data ?? res.body.regions ?? [];
    const sulut = regions.find((r: { code: string }) => r.code === 'sulut');
    expect(sulut).toBeDefined();
    expect(sulut.name).toBe('Sulawesi Utara');
    expect(sulut.island).toBe('Sulawesi');
    expect(sulut.timezone).toBe('Asia/Makassar');
    expect(sulut.status).toBe('active');
    expect(sulut.active_routes_count).toBe(2);
    expect(sulut.active_stops_count).toBe(9);
    expect(sulut.available_modes).toEqual(['trans_manado']);
  });

  it('charges Rp6,000 for single-corridor K1 and K2, and integrates both K1 -> K2 and K2 -> K1 within 90 minutes', async () => {
    const k1Res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulut:tm:malalayang')}&to=${stopIds.get('sulut:tm:kalimas')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    expect((k1Res.body.routes ?? [])[0].total_est_fare_idr).toBe(6000);

    const k2Res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulut:tm:kalimas')}&to=${stopIds.get('sulut:tm:bandara')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    expect((k2Res.body.routes ?? [])[0].total_est_fare_idr).toBe(6000);

    const k1k2Res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulut:tm:malalayang')}&to=${stopIds.get('sulut:tm:bandara')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const k1k2 = (k1k2Res.body.routes ?? [])[0];
    expect(k1k2.legs.filter((l: { type: string }) => l.type === 'ride').map((l: { route_code: string }) => l.route_code)).toEqual(['TM-K1', 'TM-K2']);
    expect(k1k2.total_est_fare_idr).toBe(6000);
    expect(k1k2.fare_estimated).toBe(true);

    const k2k1Res = await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulut:tm:bandara')}&to=${stopIds.get('sulut:tm:malalayang')}&depart_at=2026-12-16T08:00:00%2B08:00`)
      .expect(200);
    const k2k1 = (k2k1Res.body.routes ?? [])[0];
    expect(k2k1.legs.filter((l: { type: string }) => l.type === 'ride').map((l: { route_code: string }) => l.route_code)).toEqual(['TM-K2', 'TM-K1']);
    expect(k2k1.total_est_fare_idr).toBe(6000);
    expect(k2k1.fare_estimated).toBe(true);
  });

  it('enforces 90-minute Trans Manado integration boundary (89m=6000, 90m=6000, 91m=12000) and resets on other modes', () => {
    const fareRules: FareRow[] = [
      {
        code: 'SULUT-TRANS-MANADO',
        mode: 'trans_manado',
        region_code: 'sulut',
        service_name: 'Trans Manado',
        scheme: 'flat',
        base_fare_idr: 6000,
        step_fare_idr: 0,
        max_fare_idr: 6000,
        valid_from: '2026-01-01',
        valid_until: null,
        is_active: true,
        pricing_details: { estimated: false },
        notes: null,
      },
      {
        code: 'SULUT-OTHER-BUS',
        mode: 'damri',
        region_code: 'sulut',
        service_name: 'DAMRI',
        scheme: 'flat',
        base_fare_idr: 30000,
        step_fare_idr: 0,
        max_fare_idr: 30000,
        valid_from: '2026-01-01',
        valid_until: null,
        is_active: true,
        pricing_details: { estimated: true },
        notes: null,
      },
    ];
    const makeRide = (mode: 'trans_manado' | 'damri', routeCode: string, rideMin: number): RideLeg => ({
      type: 'ride',
      mode,
      route_id: 1,
      route_code: routeCode,
      route_name: routeCode,
      direction_id: 0,
      from_stop: { id: 1, code: 'A', name: 'A' },
      to_stop: { id: 2, code: 'B', name: 'B' },
      stops: [],
      stop_count: 2,
      distance_km: 5,
      est_wait_minutes: 0,
      est_ride_minutes: rideMin,
      est_fare_idr: null,
    });
    const stopsById = new Map<number, NetworkStop>();

    const at89 = priceRouteLegs([makeRide('trans_manado', 'TM-K1', 89), makeRide('trans_manado', 'TM-K2', 20)], stopsById, fareRules, null, 'sulut');
    expect(at89.totalFareIdr).toBe(6000);

    const at90 = priceRouteLegs([makeRide('trans_manado', 'TM-K1', 90), makeRide('trans_manado', 'TM-K2', 20)], stopsById, fareRules, null, 'sulut');
    expect(at90.totalFareIdr).toBe(6000);

    const at91 = priceRouteLegs([makeRide('trans_manado', 'TM-K1', 91), makeRide('trans_manado', 'TM-K2', 20)], stopsById, fareRules, null, 'sulut');
    expect(at91.totalFareIdr).toBe(12000);

    const interrupted: RouteLeg[] = [
      makeRide('trans_manado', 'TM-K1', 15),
      makeRide('damri', 'DM-X', 10),
      makeRide('trans_manado', 'TM-K2', 15),
    ];
    const mixed = priceRouteLegs(interrupted, stopsById, fareRules, null, 'sulut');
    expect(mixed.totalFareIdr).toBe(42000);
  });

  it('uses the supplied departure instant and changes the actual WITA arrival', async () => {
    const query = { from: stopIds.get('sulut:tm:malalayang'), to: stopIds.get('sulut:tm:bandara') };
    const early = await request(app).get('/api/routes/plan').query({ ...query, depart_at: '2026-12-16T08:00:00+08:00' }).expect(200);
    const later = await request(app).get('/api/routes/plan').query({ ...query, depart_at: '2026-12-16T09:00:00+08:00' }).expect(200);
    expect(early.body.depart_at).toBe('2026-12-16T08:00:00+08:00');
    expect(later.body.depart_at).toBe('2026-12-16T09:00:00+08:00');
    expect(later.body.depart_timezone).toBe('Asia/Makassar');
    expect(early.body.routes[0].legs.map((leg: RideLeg) => leg.route_code)).toEqual(['TM-K1', 'TM-K2']);
    expect(Date.parse(later.body.routes[0].est_arrival_at) - Date.parse(early.body.routes[0].est_arrival_at)).toBe(60 * 60_000);
  });

  it('rejects cross-region routing between sulut and sulsel with HTTP 400', async () => {
    const sulselRes = await pool.query<{ id: number }>(
      `SELECT id FROM stops WHERE external_id = 'sulsel:ka:mandai'`
    );
    await request(app)
      .get(`/api/routes/plan?from=${stopIds.get('sulut:tm:malalayang')}&to=${sulselRes.rows[0].id}`)
      .expect(400);
  });
});
