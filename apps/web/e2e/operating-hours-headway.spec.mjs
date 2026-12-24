import { test, expect } from '@playwright/test';
import { API_BASE_URL } from './helpers/testEnv.mjs';
import {
  expectNoPageHorizontalOverflow,
  pinDepartAt,
  waitForPlan,
} from './helpers/corridorHelpers.mjs';

async function findStop(request, q, externalId) {
  const res = await request.get(API_BASE_URL + '/api/stops?' + new URLSearchParams({ regions: 'all', q, limit: '20' }));
  expect(res.ok()).toBe(true);
  const { stops } = await res.json();
  const found = stops.find((s) => s.external_id === externalId);
  expect(found, `Stop ${externalId} not found`).toBeTruthy();
  return found;
}

test.describe('Phase 16.3C: TMP-1 & TS1 operating-hours & headway browser verification', () => {
  test('TMP-1 (WIB) blocks 03:00 departure with next-service retry to 06:00 WIB and renders Rp4.000 + estimated headway disclosure', async ({ page, request }) => {
    const pandau = await findStop(request, 'Pandau', 'riau:tmp:12799691487');
    const ramayana = await findStop(request, 'Ramayana STC', 'riau:tmp:12372750877');

    await pinDepartAt(page, pandau.id, ramayana.id, '2026-12-24T03:00:00+07:00');
    const closedPlan = waitForPlan(page, pandau.id, ramayana.id);
    await page.goto('/?' + new URLSearchParams({ from: String(pandau.id), to: String(ramayana.id), at: '03:00' }));
    const closedRes = await closedPlan;
    expect(closedRes.ok()).toBe(true);
    const closedData = await closedRes.json();
    expect(closedData.routes).toHaveLength(0);
    expect(closedData.next_service_depart_at).toBe('2026-12-24T06:00:00+07:00');
    await expect(page.getByText(/06:00/).first()).toBeVisible();

    // Unpin and click retry button -> asserts actual API request uses suggested 06:00 WIB timestamp
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const retryPlan = waitForPlan(page, pandau.id, ramayana.id);
    const retryBtn = page.getByRole('button', { name: /Coba jam 06:00 WIB/i }).first();
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
    const retryRes = await retryPlan;
    expect(retryRes.ok()).toBe(true);
    expect(new URL(retryRes.url()).searchParams.get('depart_at')).toBe('06:00');
    const openData = await retryRes.json();
    expect(openData.routes.length).toBeGreaterThanOrEqual(1);
    expect(openData.routes[0].total_est_fare_idr).toBe(4000);
    await expect(page.getByText(/Rp4\.000/).first()).toBeVisible();
    await expect(page.getByText(/Interval keberangkatan ~15 menit merupakan estimasi/i).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'tmp1-operating-hours');
  });

  test('TS1 (WITA) blocks 22:00 WITA departure and retries to next-day 06:30 WITA with Rp0 free fare + estimated headway disclosure', async ({ page, request }) => {
    const gor = await findStop(request, 'GOR Ngurah Rai', 'bali:ts:5224161426');
    const gwk = await findStop(request, 'Garuda Wisnu Kencana', 'bali:ts:10601175521');

    await pinDepartAt(page, gor.id, gwk.id, '2026-12-24T22:00:00+08:00');
    const closedPlan = waitForPlan(page, gor.id, gwk.id);
    await page.goto('/?' + new URLSearchParams({ from: String(gor.id), to: String(gwk.id), at: '22:00', modes: 'trans_sarbagita' }));
    const closedRes = await closedPlan;
    expect(closedRes.ok()).toBe(true);
    const closedData = await closedRes.json();
    expect(closedData.routes).toHaveLength(0);
    expect(closedData.next_service_depart_at).toBe('2026-12-25T06:30:00+08:00');

    await page.unrouteAll({ behavior: 'ignoreErrors' });
    const retryPlan = waitForPlan(page, gor.id, gwk.id);
    const retryBtn = page.getByRole('button', { name: /Coba jam 06:30 WITA/i }).first();
    await expect(retryBtn).toBeVisible();
    await retryBtn.click();
    const retryRes = await retryPlan;
    expect(retryRes.ok()).toBe(true);
    expect(new URL(retryRes.url()).searchParams.get('depart_at')).toBe('2026-12-25T06:30:00+08:00');
    const openData = await retryRes.json();
    expect(openData.routes.length).toBeGreaterThanOrEqual(1);
    expect(openData.routes[0].total_est_fare_idr).toBe(0);
    await expect(page.getByText(/Interval keberangkatan ~30 menit merupakan estimasi/i).first()).toBeVisible();
    await expectNoPageHorizontalOverflow(page, 'ts1-operating-hours');
  });
});
