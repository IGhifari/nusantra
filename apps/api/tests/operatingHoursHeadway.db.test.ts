import { readFile } from 'node:fs/promises';
import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { pool } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { invalidateNetworkCache } from '../src/services/routing/networkLoader.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const describeDb = process.env.DATABASE_URL_TEST ? describe : describe.skip;
const MIGRATION_092 = new URL('../../../db/migrations/092_add_tmp1_ts1_estimated_service_windows.sql', import.meta.url);
const app = createApp();

describeDb('Phase 16.3C: TMP-1 & TS1 estimated operating windows & headway disclosure (migration 092)', () => {
  const stopByExt = new Map<string, number>();

  beforeAll(async () => {
    assertTestDatabaseUrl(process.env.DATABASE_URL_TEST);
    invalidateNetworkCache();
    const { rows } = await pool.query<{ id: string; external_id: string }>(
      `SELECT id, external_id FROM stops WHERE external_id = ANY($1::text[])`,
      [[
        'riau:tmp:12799691487', 'riau:tmp:12372750877',
        'bali:ts:5224161426', 'bali:ts:10601175521',
      ]]
    );
    for (const r of rows) stopByExt.set(r.external_id, Number(r.id));
  });

  const plan = (fromExt: string, toExt: string, departAt: string, extra: Record<string, string> = {}) =>
    request(app).get('/api/routes/plan').query({
      from: stopByExt.get(fromExt),
      to: stopByExt.get(toExt),
      depart_at: departAt,
      ...extra,
    });

  it('enforces TMP-1 estimated daily 06:00-20:00 WIB window, Rp4.000 fare, and next-service retry metadata', async () => {
    // 03:00 WIB & 05:59 WIB -> CLOSED, next service 06:00 WIB same day
    for (const dt of ['2026-12-24T03:00:00+07:00', '2026-12-24T05:59:00+07:00']) {
      const closed = await plan('riau:tmp:12799691487', 'riau:tmp:12372750877', dt).expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('06:00');
      expect(closed.body.next_service_depart_at).toBe('2026-12-24T06:00:00+07:00');
    }

    // Exact opening 06:00 WIB & daytime 10:00 WIB across fastest/cheapest/fewest_transfers
    for (const sort of ['fastest', 'cheapest', 'fewest_transfers']) {
      const open = await plan('riau:tmp:12799691487', 'riau:tmp:12372750877', '2026-12-24T06:00:00+07:00', { sort }).expect(200);
      expect(open.body.routes.length).toBeGreaterThanOrEqual(1);
      expect(open.body.routes[0].total_est_fare_idr).toBe(4000);
      expect(open.body.routes[0].has_assumed_hours).toBe(false);
      expect(open.body.routes[0].warnings.some((w: string) => /Interval keberangkatan ~15 menit merupakan estimasi/i.test(w))).toBe(true);
    }

    // Last feasible boarding 19:50 WIB (19:50 + 7.5m wait <= 20:00) -> open; 19:55 WIB (wait exceeds 20:00) -> closed
    const lateOpen = await plan('riau:tmp:12799691487', 'riau:tmp:12372750877', '2026-12-24T19:50:00+07:00').expect(200);
    expect(lateOpen.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(lateOpen.body.routes[0].total_est_fare_idr).toBe(4000);

    const waitExceedsClose = await plan('riau:tmp:12799691487', 'riau:tmp:12372750877', '2026-12-24T19:55:00+07:00').expect(200);
    expect(waitExceedsClose.body.routes).toEqual([]);
    expect(waitExceedsClose.body.next_service_depart_at).toBe('2026-12-25T06:00:00+07:00');

    // Exact closing 20:00 WIB & 22:00 WIB -> CLOSED, next service 06:00 WIB next day
    for (const dt of ['2026-12-24T20:00:00+07:00', '2026-12-24T22:00:00+07:00']) {
      const closed = await plan('riau:tmp:12799691487', 'riau:tmp:12372750877', dt).expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('06:00');
      expect(closed.body.next_service_depart_at).toBe('2026-12-25T06:00:00+07:00');
    }
  });

  it('enforces TS1 estimated weekday 06:30-20:30 WITA and weekend 07:00-20:00 WITA windows while preserving Rp0 free fare', async () => {
    // Weekday (Thu 2026-12-24): 03:00 WITA & 06:15 WITA -> CLOSED (next service 06:30 WITA)
    for (const dt of ['2026-12-24T03:00:00+08:00', '2026-12-24T06:15:00+08:00']) {
      const closed = await plan('bali:ts:5224161426', 'bali:ts:10601175521', dt, { modes: 'trans_sarbagita' }).expect(200);
      expect(closed.body.routes).toEqual([]);
      expect(closed.body.next_service_at).toBe('06:30');
      expect(closed.body.next_service_depart_at).toBe('2026-12-24T06:30:00+08:00');
    }

    // Weekday opening 06:30 WITA -> open, Rp0 preserved, headway estimated warning present
    for (const sort of ['fastest', 'cheapest', 'fewest_transfers']) {
      const open = await plan('bali:ts:5224161426', 'bali:ts:10601175521', '2026-12-24T06:30:00+08:00', { modes: 'trans_sarbagita', sort }).expect(200);
      expect(open.body.routes.length).toBeGreaterThanOrEqual(1);
      expect(open.body.routes[0].total_est_fare_idr).toBe(0);
      expect(open.body.routes[0].has_assumed_hours).toBe(false);
      expect(open.body.routes[0].warnings.some((w: string) => /Interval keberangkatan ~30 menit merupakan estimasi/i.test(w))).toBe(true);
    }

    // Wait exceeds closing (20:20 + 15m wait > 20:30) & exact closing 20:30 WITA -> CLOSED, next service Fri 06:30 WITA
    for (const dt of ['2026-12-24T20:20:00+08:00', '2026-12-24T20:30:00+08:00']) {
      const thuClose = await plan('bali:ts:5224161426', 'bali:ts:10601175521', dt, { modes: 'trans_sarbagita' }).expect(200);
      expect(thuClose.body.routes).toEqual([]);
      expect(thuClose.body.next_service_depart_at).toBe('2026-12-25T06:30:00+08:00');
    }

    // Weekend (Sat 2026-12-26): 06:45 WITA -> CLOSED (weekend opens 07:00 WITA), 07:00 -> open, 20:00 -> CLOSED (next Sun 07:00 WITA)
    const satEarly = await plan('bali:ts:5224161426', 'bali:ts:10601175521', '2026-12-26T06:45:00+08:00', { modes: 'trans_sarbagita' }).expect(200);
    expect(satEarly.body.routes).toEqual([]);
    expect(satEarly.body.next_service_depart_at).toBe('2026-12-26T07:00:00+08:00');

    const satOpen = await plan('bali:ts:5224161426', 'bali:ts:10601175521', '2026-12-26T07:00:00+08:00', { modes: 'trans_sarbagita' }).expect(200);
    expect(satOpen.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(satOpen.body.routes[0].total_est_fare_idr).toBe(0);

    const satClose = await plan('bali:ts:5224161426', 'bali:ts:10601175521', '2026-12-26T20:00:00+08:00', { modes: 'trans_sarbagita' }).expect(200);
    expect(satClose.body.routes).toEqual([]);
    expect(satClose.body.next_service_depart_at).toBe('2026-12-27T07:00:00+08:00');

    // Sunday 20:00 WITA -> next service Monday 06:30 WITA
    const sunClose = await plan('bali:ts:5224161426', 'bali:ts:10601175521', '2026-12-27T20:00:00+08:00', { modes: 'trans_sarbagita' }).expect(200);
    expect(sunClose.body.routes).toEqual([]);
    expect(sunClose.body.next_service_depart_at).toBe('2026-12-28T06:30:00+08:00');
  });

  it('keeps migration 092 idempotent across repeated replay and preserves provenance flags', async () => {
    const sql = await readFile(MIGRATION_092, 'utf8');
    await pool.query(sql);
    await pool.query(sql);

    const { rows } = await pool.query<{ external_id: string; day_type: string; start_minute: number; end_minute: number; is_assumed: boolean; headway_estimated: boolean }>(
      `SELECT r.external_id, w.day_type, w.start_minute, w.end_minute, w.is_assumed, w.headway_estimated
       FROM route_service_windows w
       JOIN routes r ON r.id = w.route_id
       WHERE r.external_id IN ('riau:tmp:k1', 'bali:ts:ts1')
       ORDER BY r.external_id, w.day_type, w.start_minute`
    );
    expect(rows).toEqual([
      { external_id: 'bali:ts:ts1', day_type: 'weekday', start_minute: 390, end_minute: 1230, is_assumed: false, headway_estimated: true },
      { external_id: 'bali:ts:ts1', day_type: 'weekend', start_minute: 420, end_minute: 1200, is_assumed: false, headway_estimated: true },
      { external_id: 'riau:tmp:k1', day_type: 'all', start_minute: 360, end_minute: 1200, is_assumed: false, headway_estimated: true },
    ]);
  });
});
