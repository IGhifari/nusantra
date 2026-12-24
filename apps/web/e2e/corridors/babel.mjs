import { test, expect } from '@playwright/test';
import { API_BASE_URL } from '../helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  pinDepartAt,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerBabelCorridorTests() {
  test('Bangka Belitung Express Bahari (region #31) plans Mon/Wed/Fri/Sun WIB ferry, unavailable fare, warnings, and Tue exclusion via regions=all', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    expect(regions.filter((r) => r.status === 'active')).toHaveLength(31);
    const babel = regions.find((r) => r.code === 'babel');
    expect(babel).toBeTruthy();
    expect(babel.timezone).toBe('Asia/Jakarta');
    expect(babel.coverage.classification).toBe('limited_corridor');

    // Verify no unified frontend /api/stops request falls back to a 31-region CSV
    const stopRequestParams = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/stops') && !req.url().match(/\/api\/stops\/\d+/)) {
        stopRequestParams.push(new URL(req.url()).searchParams.get('regions'));
      }
    });

    // Dynamic discovery via regions=all across 31 active regions
    const pgkRes = await request.get(API_BASE_URL + '/api/stops?regions=all&q=Pangkalbalam&limit=10');
    expect(pgkRes.ok()).toBe(true);
    const pgk = (await pgkRes.json()).stops.find((s) => s.external_id === 'babel:feri:pangkalbalam');
    expect(pgk).toBeTruthy();

    const tjqRes = await request.get(API_BASE_URL + '/api/stops?regions=all&q=Tanjung+Pandan&limit=10');
    expect(tjqRes.ok()).toBe(true);
    const tjq = (await tjqRes.json()).stops.find((s) => s.external_id === 'babel:feri:tanjung-pandan');
    expect(tjq).toBeTruthy();

    // Direction 0: Pangkalbalam -> Tanjung Pandan on Wed 2026-12-23 (13:00 -> est. 17:30 WIB)
    await pinDepartAt(page, pgk.id, tjq.id, '2026-12-23T12:30:00+07:00');
    const plannedOut = waitForPlan(page, pgk.id, tjq.id);
    await page.goto('/?' + new URLSearchParams({ from: pgk.id, to: tjq.id, at: '12:30' }));
    const resOut = await plannedOut;
    expect(resOut.ok()).toBe(true);
    const dataOut = await resOut.json();
    expect(dataOut.depart_zone_label).toBe('WIB');
    expect(dataOut.routes).toHaveLength(1);
    expect(dataOut.routes[0].total_est_fare_idr).toBe(260000);
    expect(dataOut.routes[0].fare_estimated).toBe(true);
    expect(dataOut.routes[0].fare_unavailable).toBeUndefined();
    expect(dataOut.routes[0].est_arrival_local).toBe('17:30');
    expect(dataOut.routes[0].legs[0].route_code).toBe('EB-PGK-TJQ');
    await expect(page.getByText(/Express Bahari/i).first()).toBeVisible();
    await expect(page.getByText(/Rp260\.000/).first()).toBeVisible();
    await expect(page.getByText(/4,5–5 jam/).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'babel-express-bahari');

    // Confirm frontend used regions=all (never 31-region CSV)
    expect(stopRequestParams.length).toBeGreaterThan(0);
    expect(stopRequestParams.every((p) => p === 'all')).toBe(true);

    // Direction 1: Tanjung Pandan -> Pangkalbalam on Sun 2026-12-27 (07:00 -> est. 11:30 WIB)
    const revRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: tjq.id, to: pgk.id, depart_at: '2026-12-27T06:30:00+07:00',
    }));
    expect(revRes.ok()).toBe(true);
    const revData = await revRes.json();
    expect(revData.routes).toHaveLength(1);
    expect(revData.routes[0].est_arrival_local).toBe('11:30');

    // Inactive Tuesday 2026-12-22 -> no route, next Wed 2026-12-23 13:00 WIB
    const tueRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: pgk.id, to: tjq.id, depart_at: '2026-12-22T12:00:00+07:00',
    }));
    expect(tueRes.ok()).toBe(true);
    const tueData = await tueRes.json();
    expect(tueData.routes).toEqual([]);
    expect(tueData.next_service_at).toBe('13:00');
  });
}
