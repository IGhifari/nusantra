import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { getNetwork, invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';
import type { RouteSummary } from '../src/services/routing/types.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const describeDb = dbUrl ? describe : describe.skip;
const app = createApp();
const departAt = '2026-12-16T09:00:00+08:00';
const cases = [
  { external: 'kalsel:bbk:syamsudin-noor', q: 'Syamsudin Noor', region: 'kalsel', mode: 'trans_banjarbakula', lat: -3.4412117, lng: 114.7572252, reference: 'kalsel:bbk:gambut-barakat' },
  { external: 'kalsel:bbk:simpang-empat', q: 'Simpang Empat', region: 'kalsel', mode: 'trans_banjarbakula', lat: -3.4446421, lng: 114.8480755, reference: 'kalsel:bbk:gambut-barakat' },
  { external: 'kaltim:bacitra:melawai', q: 'Melawai', region: 'kaltim', mode: 'bacitra', lat: -1.2440714, lng: 116.8983048, reference: 'kaltim:bacitra:semayang' },
];
interface StopRow {
  id: string;
  external_id: string;
  latitude: number;
  longitude: number;
  is_active: boolean;
  metadata: Record<string, unknown>;
}
const ids = new Map<string, number>();

describeDb('Phase 15.4C: limited Kalimantan stop inventory', () => {
  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    assertTestDatabaseUrl(pool.options.connectionString);
    expect(pool.options.connectionString === dbUrl, 'API pool must use DATABASE_URL_TEST').toBe(true);
    const { rows } = await pool.query<StopRow>('SELECT id, external_id FROM stops');
    for (const stop of rows) ids.set(stop.external_id, Number(stop.id));
    invalidateNetworkCache();
  });
  afterAll(async () => { await pool.end(); });

  it.each(cases)('preserves $external as LIMITED inventory with honest bidirectional availability', async (stop) => {
    const id = ids.get(stop.external);
    expect(id).toBeDefined();
    const { rows: [row] } = await pool.query<StopRow>('SELECT * FROM stops WHERE id=$1', [id]);
    expect(row.is_active).toBe(true);
    expect([row.latitude, row.longitude]).toEqual([stop.lat, stop.lng]);
    expect(row.metadata.source).toBe('Nominatim');
    expect(row.metadata.routing_unavailable_reason).toEqual(expect.stringContaining('belum terverifikasi'));
    const search = await request(app).get('/api/stops').query({ region: stop.region, mode: stop.mode, q: stop.q }).expect(200);
    expect(search.body.stops.some((s: { id: string | number }) => Number(s.id) === id)).toBe(true);
    const nearby = await request(app).get('/api/stops/nearby').query({ region: stop.region, lat: stop.lat, lng: stop.lng, radius: 100 }).expect(200);
    expect(nearby.body.stops.some((s: { id: string | number }) => Number(s.id) === id)).toBe(true);
    const detail = await request(app).get('/api/stops/' + id).expect(200);
    expect(detail.body.stop.metadata.routing_unavailable_reason).toBe(row.metadata.routing_unavailable_reason);

    const network = await getNetwork(stop.region);
    expect(network.stopsById.has(Number(id))).toBe(true);
    expect(network.adj.get(Number(id)) ?? []).toHaveLength(0);
    expect([...network.adj.values()].flat().filter(edge => edge.toStopId === id)).toHaveLength(0);
    const region = await pool.query('SELECT timezone FROM regions WHERE code=$1', [stop.region]);
    expect(region.rows[0].timezone).toBe('Asia/Makassar');

    for (const [from, to] of [[id, ids.get(stop.reference)], [ids.get(stop.reference), id]]) {
      for (const time of [departAt, '2026-12-16T23:59:00+08:00', '2026-12-17T00:01:00+08:00']) {
        const result = await request(app).get('/api/routes/plan').query({ from, to, region: stop.region, depart_at: time }).expect(200);
        expect(result.body.routes).toEqual([]);
        expect(result.body.service_notice).toBe(row.metadata.routing_unavailable_reason);
        expect(result.body.next_service_at).toBeNull();
      }
    }
  });

  it('preserves actual bidirectional Banjarbakula and Bacitra itineraries', async () => {
    for (const [region, from, to, code, fare, stops] of [
      ['kalsel', 'kalsel:bbk:gambut-barakat', 'kalsel:bbk:taman-siring', '1B', 5000, 4],
      ['kaltim', 'kaltim:bacitra:semayang', 'kaltim:bacitra:sepinggan', 'K1', 2000, 12],
    ] as const) {
      for (const [a, b] of [[from, to], [to, from]]) {
        const result = await request(app).get('/api/routes/plan').query({ from: ids.get(a), to: ids.get(b), region, depart_at: departAt }).expect(200);
        expect(result.body.routes.some((route: RouteSummary) => route.legs.some(leg => leg.type === 'ride' && leg.route_code === code && leg.stops.length === stops))).toBe(true);
        expect(result.body.routes[0].total_est_fare_idr).toBe(fare);
        expect(result.body.routes[0].total_est_minutes).toBeGreaterThan(0);
      }
    }
  });

  it('reapplies 061 twice without changing unrelated records or dataset counts', async () => {
    const snapshotSql = `SELECT
      (SELECT md5(jsonb_agg(to_jsonb(s) ORDER BY id)::text) FROM stops s) stops,
      (SELECT md5(jsonb_agg(to_jsonb(t) ORDER BY id)::text) FROM transfers t) transfers,
      (SELECT md5(jsonb_agg(to_jsonb(rs) ORDER BY id)::text) FROM route_stops rs) route_stops`;
    const before = await pool.query(snapshotSql);
    const sql = await readFile(new URL('../../../db/migrations/061_explain_kalimantan_unrouted_stops.sql', import.meta.url), 'utf8');
    await pool.query(sql);
    await pool.query(sql);
    expect((await pool.query(snapshotSql)).rows).toEqual(before.rows);
  });

  it('leaves no unexplained unrouted active inventory in the affected regions', async () => {
    const unexplained = await pool.query(`SELECT s.external_id FROM stops s
      WHERE s.is_active AND s.region_code IN ('kalsel','kaltim')
      AND NOT EXISTS (SELECT 1 FROM route_stops rs JOIN routes r ON r.id=rs.route_id WHERE rs.stop_id=s.id AND r.is_active)
      AND NULLIF(BTRIM(s.metadata->>'routing_unavailable_reason'), '') IS NULL`);
    expect(unexplained.rows).toEqual([]);
  });
});
