import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AIRPORT_INTERCHANGE_UNCERTAIN_WARNING } from '../src/services/routing/summarize/warnings.js';
import { assertTestDatabaseUrl } from './helpers/testDbGuard.js';

const dbUrl = process.env.DATABASE_URL_TEST?.trim();
const isCi = Boolean(process.env.CI && process.env.CI !== '0' && process.env.CI.toLowerCase() !== 'false');

if (isCi && !dbUrl) {
  throw new Error('DATABASE_URL_TEST is required in CI for dataQualityClosure.db.test.ts.');
}

(dbUrl ? describe : describe.skip)('Data quality closure: KNO/BIM airport warnings and estimated headway disclosure', () => {
  let pool: import('pg').Pool;
  let app: import('express').Express;
  let idByExt: Map<string, string>;

  beforeAll(async () => {
    assertTestDatabaseUrl(dbUrl);
    process.env.DATABASE_URL = dbUrl;
    vi.resetModules();
    ({ pool } = await import('../src/config/db.js'));
    const { createApp } = await import('../src/app.js');
    const { createRateLimiters } = await import('../src/middleware/rateLimiters.js');
    app = createApp({
      trustProxy: 1,
      rateLimiters: createRateLimiters({ global: { limit: 1000 }, routePlan: { limit: 1000 } }),
    });
    const rows = (await pool.query<{ external_id: string; id: string }>('SELECT external_id, id::text FROM stops')).rows;
    idByExt = new Map(rows.map((r) => [r.external_id, r.id]));
  });

  afterAll(async () => {
    await pool?.end();
  });

  const plan = (fromExt: string, toExt: string, departAt: string) =>
    request(app).get('/api/routes/plan').query({
      from: idByExt.get(fromExt),
      to: idByExt.get(toExt),
      depart_at: departAt,
    });

  it.each([
    { label: 'KNO initial walk', from: 'sumut:ka:KNM', to: 'sumut:damri:plaza_medan_fair', at: '2026-12-19T07:30:00+07:00' },
    { label: 'KNO final walk', from: 'sumut:damri:plaza_medan_fair', to: 'sumut:ka:KNM', at: '2026-12-19T08:00:00+07:00' },
    { label: 'KNO intermediate transfer', from: 'sumut:ka:MDN', to: 'sumut:damri:plaza_medan_fair', at: '2026-12-19T07:00:00+07:00' },
    { label: 'BIM initial walk', from: 'sumbar:ka:BIM', to: 'sumbar:damri:bukittinggi', at: '2026-12-19T08:30:00+07:00' },
    { label: 'BIM final walk', from: 'sumbar:damri:bukittinggi', to: 'sumbar:ka:BIM', at: '2026-12-19T13:30:00+07:00' },
    { label: 'BIM intermediate transfer', from: 'sumbar:ka:PLA', to: 'sumbar:damri:bukittinggi', at: '2026-12-19T06:00:00+07:00' },
  ])('emits deduplicated airport interchange warning for $label', async ({ from, to, at }) => {
    const res = await plan(from, to, at);
    expect(res.status).toBe(200);
    expect(res.body.routes.length).toBeGreaterThan(0);
    const warnings: string[] = res.body.routes[0].warnings;
    expect(warnings.filter((w) => w === AIRPORT_INTERCHANGE_UNCERTAIN_WARNING)).toHaveLength(1);
  });

  it('does not emit airport interchange warning on ordinary Jabodetabek walking transfers', async () => {
    const res = await plan('krl:B09', 'mrt:M13', '2026-12-19T08:00:00+07:00');
    expect(res.status).toBe(200);
    expect(res.body.routes[0].warnings).not.toContain(AIRPORT_INTERCHANGE_UNCERTAIN_WARNING);
  });

  it.each([
    {
      label: 'TKR-2A',
      from: 'aceh:bus:baiturrahman',
      to: 'aceh:bus:bandara-sim',
      openAt: '2026-12-19T17:45:00+07:00',
      closedAt: '2026-12-19T17:46:00+07:00',
      expectedFare: 0,
      headwaySnippet: '~30 menit merupakan estimasi',
    },
    {
      label: 'TLP-TKG',
      from: 'sumbagsel:bus:radin-inten-2',
      to: 'sumbagsel:damri:154318847',
      openAt: '2026-12-19T20:30:00+07:00',
      closedAt: '2026-12-19T20:31:00+07:00',
      expectedFare: 25000,
      headwaySnippet: '~60 menit merupakan estimasi',
    },
    {
      label: 'SB-TRK-TJS',
      from: 'kaltara:speedboat:tengkayu-1',
      to: 'kaltara:speedboat:kayan-2',
      openAt: '2026-12-19T15:55:00+08:00',
      closedAt: '2026-12-19T15:56:00+08:00',
      expectedFare: 145000,
      headwaySnippet: '~30 menit merupakan estimasi',
    },
  ])('preserves strict closing boundary and discloses estimated headway for $label', async ({
    from,
    to,
    openAt,
    closedAt,
    expectedFare,
    headwaySnippet,
  }) => {
    const open = await plan(from, to, openAt);
    expect(open.status).toBe(200);
    expect(open.body.routes.length).toBeGreaterThan(0);
    expect(open.body.routes[0].total_est_fare_idr).toBe(expectedFare);
    expect(open.body.routes[0].warnings.some((w: string) => w.includes(headwaySnippet))).toBe(true);

    const closed = await plan(from, to, closedAt);
    expect(closed.status).toBe(200);
    expect(closed.body.routes).toHaveLength(0);
  });
});
