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

test('About separates national mode totals from selected regional examples', async ({ page, request }) => {
  const { coverage } = await (await request.get(API_BASE_URL + '/api/meta/sources?regions=all')).json();
  const { routes, stops } = coverage.by_mode.damri;
  await page.goto('/tentang');
  await expect(page.getByText(/31 wilayah aktif terdaftar.*30 wilayah/)).toBeVisible();
  const cards = page.getByRole('article');
  await expect.soft(cards.filter({ hasText: 'Cut Meutia' })).toContainText(/BA-M.*Aceh.*Sumatera Utara/);
  await expect.soft(cards.filter({ hasText: 'Trans Metro Pekanbaru K1' })).toContainText(/MP-B.*Sumatera Utara.*Riau/);
  await expect.soft(cards.filter({ hasText: 'Torobulu' })).toContainText('Perencanaan rute belum tersedia');
  await expect.soft(page.getByText(/(Aceh|Riau) belum terhubung|agregat Jawa, Bali/)).toHaveCount(0);
  await expect.soft(cards.filter({ hasText: new RegExp(routes + ' rute · ' + stops + ' ') })).toHaveCount(0);
  await expect.soft(page.getByRole('heading', { name: 'Contoh layanan di wilayah terpilih' })).toBeVisible();
  const stats = page.locator('details').filter({ hasText: 'Statistik nasional per moda' });
  await stats.locator('summary').click();
  await expect(stats.getByRole('listitem').filter({ hasText: 'DAMRI' })).toHaveText(
    new RegExp('DAMRI.*' + routes + ' rute · ' + stops + ' titik')
  );
  await expectNoPageHorizontalOverflow(page, 'national mode totals');
});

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

test('Next-service retry preserves suggested date/timezone and zero-fare/uncertain disclosures render accurately', async ({ page, request }) => {
  const { stops } = await (await request.get(API_BASE_URL + '/api/stops?regions=all&limit=5000')).json();
  const findId = (region, pattern) => stops.find(s => s.region_code === region && pattern.test(s.name))?.id;
  const pgb = findId('babel', /Pangkalbalam/i);
  const tjq = findId('babel', /Tanjung Pandan/i);
  const btr = findId('aceh', /Masjid Raya Baiturrahman/i);
  const sim = findId('aceh', /Bandara.*Sultan Iskandar Muda/i);
  expect(pgb && tjq && btr && sim).toBeTruthy();

  // Babel Tuesday 09:00 WIB -> retry button must send Wednesday 2026-12-23T13:00:00+07:00
  await page.goto(`/?from=${pgb}&to=${tjq}&at=2026-12-22T09:00:00%2B07:00`);
  const retryBtn = page.getByRole('button', { name: 'Coba jam 13:00 WIB (2026-12-23)' });
  await expect(retryBtn).toBeVisible();
  const retryReqPromise = page.waitForRequest(req =>
    req.url().includes('/api/routes/plan') && req.url().includes('depart_at=2026-12-23T13%3A00%3A00%2B07%3A00')
  );
  await retryBtn.click();
  await retryReqPromise;
  await expect(page.getByText(/Express Bahari/i).first()).toBeVisible();

  // Aceh TKR-2A single-leg Rp0 -> neutral "Rp0 (gratis)", not "Gratis (transit BRT)"
  await page.goto(`/?from=${btr}&to=${sim}&at=2026-12-21T09:00:00%2B07:00`);
  await expect(page.getByRole('button', { name: /Detail perjalanan/i })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Rp0 (gratis)')).toBeVisible();
  await expect(page.getByText('Gratis (transit BRT)')).toHaveCount(0);

  // Sulsel About clarifies verified station-pair tariff scope
  await page.goto('/tentang');
  await expect(page.getByRole('article').filter({ hasText: 'KA Perintis Trans-Sulawesi' })).toContainText(/Mangilu–Garongkong.*tarif belum tersedia/i);
});
