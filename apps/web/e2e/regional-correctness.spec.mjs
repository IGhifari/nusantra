import { test, expect } from '@playwright/test';
import { API_BASE_URL } from './helpers/testEnv.mjs';
import { pinDepartAt, waitForPlan, expectNoPageHorizontalOverflow } from './helpers/corridorHelpers.mjs';

const pairs = [
  ['Penataran', 'sby:ka:PN01', 'sby:ka:PN10', '05:00', 12000, 'Commuter Line Penataran'],
  ['Pangandaran', 'bdg:ka:PN01', 'bdg:ka:PN08', '10:00', 100000, 'KA Pangandaran'],
  ['K5 cutoff', 'sby:tj:11126772859', 'madura:tj:bangkalan', '20:52'],
];

for (const [name, origin, destination, at, fare, label] of pairs) {
  test('Regional identity and cutoff: ' + name, async ({ page, request }) => {
    const { stops } = await (await request.get(API_BASE_URL + '/api/stops?regions=all&limit=5000')).json();
    const id = ext => stops.find(stop => stop.external_id === ext).id;
    const from = id(origin);
    const to = id(destination);
    await pinDepartAt(page, from, to, '2026-12-23T' + at + ':00+07:00');
    const planned = waitForPlan(page, from, to);
    await page.goto('/?' + new URLSearchParams({ from, to, at }));
    const response = await planned;
    expect(response.ok()).toBe(true);
    const data = await response.json();
    if (label) {
      expect(data.routes[0].total_est_fare_idr).toBe(fare);
      expect(data.routes[0].legs[0].route_name).toContain(name);
      await expect(page.getByText('#1 · ' + label, { exact: true })).toBeVisible();
      await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
      await expect(page.locator('body')).not.toContainText(name === 'Penataran' ? 'KA Pangandaran' : 'Commuter Line Penataran');
    } else {
      expect(data.routes).toEqual([]);
      await expect(page.getByRole('button', { name: 'Coba jam 05:00 WIB' })).toBeVisible();
    }
    await expectNoPageHorizontalOverflow(page, name);
  });
}

test('Regional disclosure uses active membership and labels cached or missing metadata', async ({ page, request }) => {
  const { regions } = await (await request.get(API_BASE_URL + '/api/regions')).json();
  await page.goto('/tentang');
  const body = page.locator('body');
  await expect(body).toContainText('31 wilayah aktif terdaftar. Layanan dimodelkan di 30 wilayah');
  await expect(body).toContainText('6 jaringan luas, 14 jaringan parsial, 10 koridor terbatas');
  await expect(body).toContainText('Layanan belum tersedia di 1 wilayah');
  await expect(body).not.toContainText(/15 wilayah|udara se-Indonesia/);
  await expectNoPageHorizontalOverflow(page, 'coverage');
  const one = regions.find(r => r.code === 'babel');
  let payload = { regions: [one, { ...one, code: 'hidden', status: 'inactive' }], cached: true };
  await page.route('**/api/regions', route => payload ? route.fulfill({ json: payload }) : route.abort());
  await page.reload();
  await expect(body).toContainText('Cakupan tersimpan (mungkin sudah berubah): 1 wilayah aktif terdaftar');
  await expect(body).toContainText('0 jaringan luas, 0 jaringan parsial, 1 koridor terbatas');
  payload = { regions: [{ ...one, coverage: undefined }] };
  await page.reload();
  await expect(body).toContainText('Rincian cakupan wilayah belum tersedia.');
  payload = null;
  await page.reload();
  await expect(body).toContainText('Rincian cakupan wilayah belum tersedia.');
});
