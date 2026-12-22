import { test, expect } from '@playwright/test';
import { API_BASE_URL } from '../helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  pinDepartAt,
  waitForPlan,
} from '../helpers/corridorHelpers.mjs';

export function registerKepriCorridorTests() {
  test('Kepulauan Riau ASDP RoRo Batam–Bintan plans bidirectional WIB ferry, Rp27.000 estimated fare, warnings, and 17:31 cutoff via regions=all', async ({ page, request }) => {
    const regionsRes = await request.get(API_BASE_URL + '/api/regions');
    expect(regionsRes.ok()).toBe(true);
    const { regions } = await regionsRes.json();
    const kepri = regions.find((r) => r.code === 'kepri');
    expect(kepri).toBeTruthy();
    expect(kepri.timezone).toBe('Asia/Jakarta');
    expect(kepri.coverage.classification).toBe('limited_corridor');

    // Dynamic discovery via regions=all
    const allRes = await request.get(API_BASE_URL + '/api/stops?regions=all&q=Telaga+Punggur&limit=10');
    expect(allRes.ok()).toBe(true);
    const punggur = (await allRes.json()).stops.find((s) => s.external_id === 'kepri:feri:telaga-punggur');
    expect(punggur).toBeTruthy();

    const ubanRes = await request.get(API_BASE_URL + '/api/stops?regions=all&q=Tanjung+Uban&limit=10');
    expect(ubanRes.ok()).toBe(true);
    const uban = (await ubanRes.json()).stops.find((s) => s.external_id === 'kepri:feri:tanjung-uban');
    expect(uban).toBeTruthy();

    // Direction 0: Telaga Punggur -> Tanjung Uban (09:00 WIB)
    await pinDepartAt(page, punggur.id, uban.id, '2026-12-22T09:00:00+07:00');
    const plannedOut = waitForPlan(page, punggur.id, uban.id);
    await page.goto('/?' + new URLSearchParams({ from: punggur.id, to: uban.id, at: '09:00' }));
    const resOut = await plannedOut;
    expect(resOut.ok()).toBe(true);
    const dataOut = await resOut.json();
    expect(dataOut.depart_zone_label).toBe('WIB');
    expect(dataOut.routes).toHaveLength(1);
    expect(dataOut.routes[0].total_est_fare_idr).toBe(27000);
    expect(dataOut.routes[0].fare_estimated).toBe(true);
    expect(dataOut.routes[0].legs[0].route_code).toBe('FERI-BATAM-BINTAN');
    await expect(page.getByText(/ASDP RoRo Telaga Punggur/i).first()).toBeVisible();
    await expect(page.getByText(/27\.000/).first()).toBeVisible();
    await expect(page.getByText(/Ferizy/i).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'kepri-asdp-batam-bintan');

    // Direction 1: Tanjung Uban -> Telaga Punggur (14:00 WIB)
    const revRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: uban.id, to: punggur.id, depart_at: '2026-12-22T14:00:00+07:00',
    }));
    expect(revRes.ok()).toBe(true);
    const revData = await revRes.json();
    expect(revData.routes).toHaveLength(1);
    expect(revData.routes[0].total_est_fare_idr).toBe(27000);

    // 17:31 WIB (1 minute past cutoff) -> no route, next 07:30 WIB
    const closedRes = await request.get(API_BASE_URL + '/api/routes/plan?' + new URLSearchParams({
      from: uban.id, to: punggur.id, depart_at: '2026-12-22T17:31:00+07:00',
    }));
    expect(closedRes.ok()).toBe(true);
    const closedData = await closedRes.json();
    expect(closedData.routes).toEqual([]);
    expect(closedData.next_service_at).toBe('07:30');
  });
}
