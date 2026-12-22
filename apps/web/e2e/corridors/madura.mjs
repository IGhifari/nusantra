import { test, expect } from '@playwright/test';
import { API_BASE_URL } from '../helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  findStop,
  pinDepartAt,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerMaduraCorridorTests() {
  test('Madura Trans Jatim K5 Cakraningrat plans Purabaya <-> Bangkalan WIB corridor, Rp5.000 fare, warnings, and after-hours notice via regions=all', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    const madura = regions.find((r) => r.code === 'madura');
    expect(madura).toBeTruthy();
    expect(madura.timezone).toBe('Asia/Jakarta');
    expect(madura.coverage.classification).toBe('limited_corridor');

    // Verify dynamic national discovery via regions=all includes Terminal Bangkalan
    const allSearchRes = await request.get(API_BASE_URL + '/api/stops?regions=all&q=Bangkalan&limit=10');
    expect(allSearchRes.ok()).toBe(true);
    const allSearchData = await allSearchRes.json();
    const bangkalan = allSearchData.stops.find((s) => s.external_id === 'madura:tj:bangkalan');
    expect(bangkalan).toBeTruthy();

    const purabaya = await findStop(request, { region: 'surabaya_raya', mode: 'trans_jatim', q: 'Terminal Purabaya' });

    // Direction 0: Terminal Purabaya -> Terminal Bangkalan (08:00 WIB)
    await pinDepartAt(page, purabaya.id, bangkalan.id, '2026-12-22T08:00:00+07:00');
    const plannedOut = waitForPlan(page, purabaya.id, bangkalan.id);
    await page.goto('/?' + new URLSearchParams({ from: purabaya.id, to: bangkalan.id, at: '08:00' }));
    const resOut = await plannedOut;
    expect(resOut.ok()).toBe(true);
    const dataOut = await resOut.json();
    expect(dataOut.depart_zone_label).toBe('WIB');
    expect(dataOut.routes).toHaveLength(1);
    expect(dataOut.routes[0].total_est_fare_idr).toBe(5000);
    expect(dataOut.routes[0].legs[0].route_code).toBe('TJ-K5');
    await expect(page.getByText(/Trans Jatim K5/i).first()).toBeVisible();
    await expect(page.getByText(/5\.000/).first()).toBeVisible();
    await expect(page.getByText(/terminal-ke-terminal/i).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'madura-tj-k5');

    // Direction 1: Terminal Bangkalan -> Terminal Purabaya via API
    const revRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: bangkalan.id, to: purabaya.id, depart_at: '2026-12-22T14:00:00+07:00',
    }));
    expect(revRes.ok()).toBe(true);
    const revData = await revRes.json();
    expect(revData.routes).toHaveLength(1);
    expect(revData.routes[0].total_est_fare_idr).toBe(5000);

    // After closing 21:01 WIB -> no route, next service 05:00 WIB
    const closedRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: bangkalan.id, to: purabaya.id, depart_at: '2026-12-22T21:01:00+07:00',
    }));
    expect(closedRes.ok()).toBe(true);
    const closedData = await closedRes.json();
    expect(closedData.routes).toEqual([]);
    expect(closedData.next_service_at).toBe('05:00');
  });
}
