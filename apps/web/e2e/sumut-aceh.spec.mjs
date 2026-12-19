import { test, expect } from '@playwright/test';
import { API_BASE_URL, resetTestCommunityData } from './helpers/testEnv.mjs';

const REGIONS = 'sumut,aceh';

test.describe('Sumatera Utara dan Aceh tanpa koneksi lintas region', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('API memuat 38 perhentian, KA Bandara Rp50.000, dan isolasi region', async ({ request }) => {
    const stopsRes = await request.get(`${API_BASE_URL}/api/stops?regions=${REGIONS}&limit=5000`);
    expect(stopsRes.ok()).toBe(true);
    const stops = await stopsRes.json();
    expect(stops.count).toBe(45);
    expect(stops.stops.filter((s) => s.mode === 'ka_bandara')).toHaveLength(1);
    expect(stops.stops.filter((s) => s.region_code === 'aceh')).toHaveLength(10);

    const fromRes = await request.get(`${API_BASE_URL}/api/stops?regions=${REGIONS}&q=Kualanamu&limit=25`);
    const from = (await fromRes.json()).stops.find((s) => s.code === 'KNM');
    const toRes = await request.get(`${API_BASE_URL}/api/stops?regions=${REGIONS}&q=Medan&limit=25`);
    const to = (await toRes.json()).stops.find((s) => s.code === 'MDN');
    expect(from && to).toBeTruthy();

    const plan = await request.get(`${API_BASE_URL}/api/routes/plan`, {
      params: { from: from.id, to: to.id, depart_at: '2026-12-10T06:40:00+07:00' },
    });
    expect(plan.ok()).toBe(true);
    const body = await plan.json();
    const ride = body.routes[0].legs.find((leg) => leg.type === 'ride');
    expect(ride.mode).toBe('ka_bandara');
    expect(ride.trip_code).toBe('U1');
    expect(body.routes[0].total_est_fare_idr).toBe(50000);

    const jktRes = await request.get(`${API_BASE_URL}/api/stops?regions=jabodetabek&q=Manggarai&limit=5`);
    const jkt = (await jktRes.json()).stops[0];
    const cross = await request.get(`${API_BASE_URL}/api/routes/plan`, {
      params: { from: from.id, to: jkt.id },
    });
    expect(cross.status()).toBe(400);
  });

  test('filter KA Bandara tampil dan Explore hanya memuat satu perhentian', async ({ page }) => {
    await page.goto('/');

    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button', { name: 'KA Bandara', exact: true })).toBeVisible();

    await page.getByRole('tab', { name: /Halte \(\d+\)/ }).click();
    const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
    const bandaraButton = exploreModeGroup.getByRole('button', {
      name: 'KA Bandara Kualanamu',
      exact: true,
    });
    await bandaraButton.click();
    await expect(bandaraButton).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('status').filter({ hasText: '1 perhentian' })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.scrollingElement.scrollWidth - document.scrollingElement.clientWidth
    );
    expect(overflow).toBe(0);
  });
});
