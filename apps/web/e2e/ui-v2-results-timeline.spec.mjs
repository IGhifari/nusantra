import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { API_BASE_URL, findStopsByHelper, resetTestCommunityData } from './helpers/testEnv.mjs';

test.describe('UI-V2.5 Route Results, Alternative Comparison & Multimodal Timeline', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test.afterEach(async () => {
    await resetTestCommunityData();
  });

  test('alternative selection with zero extra API calls, timeline keyboard expand/collapse, favorite, share & mobile sheet preservation', async ({
    page,
    request,
    isMobile,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    const planRequests = [];
    page.on('request', (req) => {
      if (req.url().includes('/api/routes/plan')) planRequests.push(req.url());
    });

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.getByText('Dipilih', { exact: true })).toBeVisible();
    expect(planRequests.length).toBe(1);

    // Select second alternative if returned -> zero additional /api/routes/plan requests
    const altBtn = page.locator('main button[aria-pressed="false"]').filter({ hasText: /mnt|jam/i }).first();
    if ((await altBtn.count()) > 0) {
      await altBtn.click();
      await expect(page).toHaveURL(/[?&]route=1/);
      expect(planRequests.length).toBe(1);
    }

    // Keyboard toggle on "Detail perjalanan & perhentian" and intermediate stops
    const detailToggle = page.getByRole('button', { name: /Detail perjalanan & perhentian/i });
    await expect(detailToggle).toHaveAttribute('aria-expanded', 'true');
    const stopsToggle = page.getByRole('button', { name: /Lewati \d+ perhentian/i }).first();
    if ((await stopsToggle.count()) > 0) {
      await stopsToggle.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('button', { name: 'Sembunyikan perhentian' }).first()).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(stopsToggle).toBeVisible();
    }

    await detailToggle.focus();
    await page.keyboard.press('Enter');
    await expect(detailToggle).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('Enter');
    await expect(detailToggle).toHaveAttribute('aria-expanded', 'true');

    // Save favorite & share actions remain intact
    const favBtn = page.getByRole('button', { name: 'Simpan ke rute favorit' });
    await favBtn.click();
    await expect(page.getByRole('button', { name: 'Hapus dari rute favorit' })).toBeVisible();
    await page.getByRole('button', { name: 'Bagikan tautan rute' }).click();
    await expect(page.locator('main').getByRole('status').filter({ hasText: /Tautan|Salin/i }).first()).toBeVisible();

    // Mobile sheet transitions preserve active itinerary & selected alternative without extra API calls
    if (isMobile) {
      await page.getByRole('button', { name: 'Perkecil panel ke tampilan peta' }).click();
      await expect(page.locator('main#main-content')).toHaveAttribute('data-sheet-state', 'peek');
      await page.getByRole('button', { name: 'Perluas panel perjalanan' }).click();
      await expect(page.locator('#route-results-heading')).toBeVisible();
      await expect(page.getByText('Dipilih', { exact: true })).toBeVisible();
      expect(planRequests.length).toBe(1);
    }
  });

  test('distinguishes estimated fare, unavailable fare, Rp0, overnight (+1 hari), cross-timezone & closed-service next-service retry', async ({
    page,
    request,
  }) => {
    // 1. Real Babel ferry (estimated fare Rp260.000) + real Papua (cenderawasih) unavailable fare
    const babelStops = (await (await request.get(`${API_BASE_URL}/api/stops?region=babel&limit=20`)).json()).stops;
    const pgk = babelStops.find((s) => s.external_id === 'babel:feri:pangkalbalam');
    const tjq = babelStops.find((s) => s.external_id === 'babel:feri:tanjung-pandan');
    expect(pgk && tjq).toBeTruthy();
    await page.goto(`/?from=${pgk.id}&to=${tjq.id}&at=2026-12-23T12:30:00%2B07:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.locator('article').getByText(/Rp260\.000/).first()).toBeVisible();
    await expect(page.locator('article').getByText('perkiraan', { exact: true }).first()).toBeVisible();

    // Real Papua (cenderawasih) overnight WIT ferry with unavailable fare -> never displays Rp0
    const papuaStops = (await (await request.get(`${API_BASE_URL}/api/stops?region=cenderawasih&limit=20`)).json()).stops;
    const serui = papuaStops.find((s) => /Serui/i.test(s.name));
    const nabire = papuaStops.find((s) => /Nabire/i.test(s.name));
    expect(serui && nabire).toBeTruthy();
    await page.goto(`/?from=${serui.id}&to=${nabire.id}&at=2026-12-22T12:30:00%2B09:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.locator('article').getByText('Tarif belum tersedia').first()).toBeVisible();
    await expect(page.locator('article').getByText(/\+1 hari/).first()).toBeVisible();
    await expect(page.locator('article').getByText('Rp0', { exact: true })).toHaveCount(0);

    // 2. Real Aceh TKR-2A (confirmed Rp0) -> clearly distinguished from unavailable
    const acehStops = (await (await request.get(`${API_BASE_URL}/api/stops?region=aceh&limit=50`)).json()).stops;
    const btr = acehStops.find((s) => /Masjid Raya Baiturrahman/i.test(s.name));
    const sim = acehStops.find((s) => /Bandara.*Sultan Iskandar Muda/i.test(s.name));
    expect(btr && sim).toBeTruthy();
    await page.goto(`/?from=${btr.id}&to=${sim.id}&at=2026-12-21T09:00:00%2B07:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.locator('article').getByText('Rp0', { exact: true }).first()).toBeVisible();
    await expect(page.locator('article').getByText('Rp0 (gratis)').first()).toBeVisible();

    // 3. Real closed-service after hours + date-aware retry
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=02:00`);
    await expect(page.getByText('Belum ada layanan beroperasi')).toBeVisible();
    const retry = page.getByRole('button', { name: /Coba jam/i }).first();
    await expect(retry).toBeVisible();
    await retry.click();
    await expect(page.locator('#route-results-heading')).toBeVisible();

    // 4. Deterministic overnight + cross-timezone (WIB -> WITA) rendering & 320px long-name safety
    await page.setViewportSize({ width: 320, height: 568 });
    await page.route('**/api/routes/plan**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          origin: {
            id: 9901,
            code: 'SBY',
            name: 'Pelabuhan Tanjung Perak Surabaya Dermaga Utara Penumpang',
            mode: 'kapal_feri',
            region_code: 'jatim',
            latitude: -7.2,
            longitude: 112.73,
          },
          destination: {
            id: 9902,
            code: 'LMB',
            name: 'Pelabuhan Lembar Lombok Barat Terminal Penyeberangan Utama',
            mode: 'kapal_feri',
            region_code: 'lombok',
            latitude: -8.73,
            longitude: 116.07,
          },
          depart_at: '2026-12-27T22:30:00+07:00',
          depart_time_wib: '22:30',
          depart_zone_label: 'WIB',
          assumptions: 'Jadwal perkiraan penyeberangan lintas zona waktu.',
          routes: [
            {
              legs: [
                {
                  type: 'ride',
                  mode: 'kapal_feri',
                  route_id: 999,
                  direction_id: 0,
                  route_code: 'FERI-1',
                  route_name: 'Lintas Penyeberangan Jawa Timur – Nusa Tenggara Barat',
                  color_hex: '#145a73',
                  trip_code: 'KM-2230',
                  est_fare_idr: 75000,
                  distance_km: 310,
                  est_wait_minutes: 15,
                  est_ride_minutes: 225,
                  stop_count: 2,
                  from_stop: {
                    id: 9901,
                    code: 'SBY',
                    name: 'Pelabuhan Tanjung Perak Surabaya Dermaga Utara Penumpang',
                    latitude: -7.2,
                    longitude: 112.73,
                  },
                  to_stop: {
                    id: 9902,
                    code: 'LMB',
                    name: 'Pelabuhan Lembar Lombok Barat Terminal Penyeberangan Utama',
                    latitude: -8.73,
                    longitude: 116.07,
                  },
                  stops: [],
                },
              ],
              total_est_minutes: 240,
              total_est_fare_idr: 75000,
              transfer_count: 0,
              total_distance_km: 310,
              normal_est_fare_idr: 75000,
              fare_estimated: true,
              fare_unavailable: false,
              warnings: ['Tarif perkiraan operator; konfirmasi di loket pelabuhan.'],
              est_arrival_local: '03:30',
              arrival_zone_label: 'WITA',
              jaklingko: { applied: false, savings_idr: 0 },
            },
          ],
        }),
      });
    }, { times: 1 });

    await page.goto('/?from=9901&to=9902&at=2026-12-27T22:30:00%2B07:00');
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.getByText(/\+1 hari/)).toBeVisible();
    await expect(page.getByText(/Lintas zona \(WIB→WITA\)/)).toBeVisible();
    await expect(page.getByText('perkiraan', { exact: true })).toBeVisible();
    await expect(page.getByText('KM-2230')).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('disruption replanning preserves previous usable itinerary on failure and succeeds cleanly when alternative exists', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
    await expect(page.locator('#route-results-heading')).toBeVisible();

    // Post active disruption on origin stop
    const post = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': randomUUID() },
      data: {
        stop_id: bogor.id,
        category: 'disruption',
        severity: 'jalur_terganggu',
        note: 'Uji replanning UI-V2.5',
      },
    });
    expect(post.status()).toBe(201);

    const replanBtn = page.getByRole('button', { name: 'Cari alternatif' });
    await expect(replanBtn).toBeVisible({ timeout: 8000 });

    // Simulate HTTP 500 on avoid_disruptions -> previous itinerary stays visible
    await page.route(
      (url) => url.pathname === '/api/routes/plan' && url.searchParams.get('avoid_disruptions') === 'true',
      async (route) => {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          headers: { 'access-control-allow-origin': '*' },
          body: JSON.stringify({ error: 'Simulasi gagal' }),
        });
      },
      { times: 1 },
    );

    await replanBtn.click();
    await expect(page.getByText('Alternatif perjalanan belum tersedia. Rute sebelumnya tetap ditampilkan.')).toBeVisible();
    await expect(page.locator('#route-results-heading')).toBeVisible();
    await expect(page.getByRole('article', { name: /Rute aktif:/ })).toBeVisible();
  });
});
