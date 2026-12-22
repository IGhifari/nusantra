import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('regional coverage follows the live API without filtering the network', async ({ page }) => {
  await page.goto('/');
  const panel = page.getByTestId('region-coverage');
  await panel.locator('summary').press('Enter');
  const select = panel.getByRole('combobox', { name: 'Lihat cakupan wilayah' });
  const status = panel.getByRole('status');
  for (const [code, label, routes, stops] of [
    ['jabodetabek', 'Jaringan luas', 71, 1014],
    ['sumbawa', 'Koridor terbatas', 1, 1],
    ['malut', 'Cakupan parsial', 2, 3],
    ['maluku', 'Koridor terbatas', 1, 2],
    ['sorong', 'Koridor terbatas', 1, 2],
    ['cenderawasih', 'Koridor terbatas', 1, 3],
    ['madura', 'Koridor terbatas', 1, 1],
    ['kepri', 'Koridor terbatas', 1, 2],
    ['babel', 'Koridor terbatas', 1, 2],
    ['sultra', 'Belum tersedia', 0, 4],
  ]) {
    await select.selectOption(code);
    await expect(status).toContainText(label);
    await expect(status).toContainText(`${routes} rute melayani wilayah ini. ${stops} perhentian aktif.`);
  }
  await expect(status).toContainText('Rute belum tersedia. Perhentian tetap dapat dicari.');
  await expect(status).toContainText('2 rute lokal tidak aktif.');
  await expect(page.getByRole('tab', { name: /Halte \(3676\)/ })).toBeVisible();
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  const results = await new AxeBuilder({ page }).include('[data-testid="region-coverage"]').analyze();
  expect(results.violations).toEqual([]);
});

test('regional coverage handles loading, legacy responses and failure', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/api/regions', async route => {
    await pending;
    const empty = { status: 'active', available_modes: [], active_routes_count: 0, active_stops_count: 0 };
    await route.fulfill({ json: { regions: [
      { ...empty, code: 'bali', name: 'Bali' },
      { ...empty, code: 'timor', name: 'Timor', coverage: {
        classification: 'unavailable', served_active_routes: 0, served_stops: 0, inactive_owned_routes: 0,
        confidence: { scheduled_routes: 0, estimated_time_routes: 0, strict_window_routes: 0,
          assumed_window_routes: 0, active_fare_rules: 0, zero_base_fare_rules: 0,
          headway_verification: 'unknown', fare_verification: 'unknown' },
      } },
    ] } });
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const panel = page.getByTestId('region-coverage');
  await panel.locator('summary').click();
  await expect(panel).toContainText('Memuat cakupan');
  release();
  await expect(panel).toContainText('Informasi cakupan belum tersedia.');
  await panel.getByRole('combobox').selectOption('timor');
  await expect(panel).toContainText('Rute belum tersedia.');
  await expect(panel).not.toContainText('tetap dapat dicari');
  await page.route('**/api/regions', route => route.fulfill({ status: 503 }));
  await page.reload();
  await panel.locator('summary').click();
  await expect(panel).toContainText('Data cakupan tidak dapat dimuat.');
});
