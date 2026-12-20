import { test, expect } from '@playwright/test';
import { resetTestCommunityData } from './helpers/testEnv.mjs';

test.describe('Service Worker: Header No-Cache, Alur Update Ramah, dan Pembersihan Cache Lama', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('/sw.js dan /manifest.json dilayani dengan header no-cache dan isi worker terikat build', async ({
    request,
  }) => {
    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);

    const headers = swRes.headers();
    expect(headers['content-type']).toMatch(/^application\/javascript;\s*charset=utf-8$/i);
    expect(headers['cache-control']).toMatch(/no-cache/i);
    expect(headers['service-worker-allowed']).toBe('/');

    const body = await swRes.text();
    expect(body).toMatch(/const CACHE_VERSION = "[^"]+";/);
    expect(body).toContain('SKIP_WAITING');
    // Tidak boleh memanggil self.skipWaiting() otomatis di dalam listener install
    const installSection = body.slice(
      body.indexOf("self.addEventListener('install'"),
      body.indexOf("self.addEventListener('message'")
    );
    expect(installSection).not.toContain('skipWaiting');

    const manifestRes = await request.get('/manifest.json');
    expect(manifestRes.status()).toBe(200);
    expect(manifestRes.headers()['cache-control']).toMatch(/no-cache/i);
    const manifest = await manifestRes.json();
    expect(manifest.name).toBe('Nusantra — Panduan Transportasi Umum Indonesia');
    expect(manifest.short_name).toBe('Nusantra');
    expect(manifest.description).toBe(
      'Panduan rute, estimasi tarif, dan laporan langsung transportasi umum darat, laut, dan udara se-Indonesia — dimulai dari Jabodetabek.'
    );
  });

  test('pembaruan SW menampilkan toast Versi baru tersedia, tombol Muat ulang me-reload sekali, dan cache lama terhapus saat activate', async ({
    page,
    context,
    request,
  }) => {
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    // Ambil /sw.js produksi asli & buat versi "build sebelumnya" untuk instalasi pertama
    const origSwRes = await request.get('/sw.js');
    expect(origSwRes.status()).toBe(200);
    const realSwBody = await origSwRes.text();
    const realVersionMatch = realSwBody.match(/const CACHE_VERSION = "([^"]+)";/);
    expect(realVersionMatch).toBeTruthy();
    const realVersion = realVersionMatch[1];

    const oldVersion = 'e2e-prev-build-v1';
    const oldSwBody = realSwBody.replace(
      /const CACHE_VERSION = "[^"]+";/,
      `const CACHE_VERSION = "${oldVersion}";`
    );
    expect(oldSwBody).not.toBe(realSwBody);

    // 1. Pada kunjungan awal, sajikan /sw.js versi lama via context.route('**/sw.js')
    // (fetch skrip Service Worker berjalan di level BrowserContext).
    // Saat context.route aktif di Chromium, fetch cross-origin dari dalam SW
    // (http://localhost:4100/api/stops) dapat gagal dengan net::ERR_FAILED -> 503
    // kecuali diteruskan secara eksplisit melalui route.fetch() + route.fulfill().
    let servedOldSw = false;
    await context.route('**/sw.js', async (route) => {
      servedOldSw = true;
      await route.fulfill({
        status: 200,
        headers: {
          'content-type': 'application/javascript; charset=utf-8',
          'cache-control': 'no-cache, no-store, must-revalidate',
          'service-worker-allowed': '/',
        },
        body: oldSwBody,
      });
    });

    await context.route('**/api/stops**', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response });
    });

    const initialStopsLoaded = page.waitForResponse(
      (res) => res.url().includes('/api/stops') && res.ok()
    );
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();

    const initialSw = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const deadline = Date.now() + 8000;
      while (!navigator.serviceWorker.controller && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 50));
      }
      // Simulasikan juga cache legacy v3 untuk memverifikasi migrasi pembersihan cache
      await caches.open('tc-static-v3');
      await caches.open('tc-stops-v3');
      window.__swBeforeReloadSentinel = 'stay-same-until-click';
      return {
        hasController: Boolean(navigator.serviceWorker.controller),
        scope: reg.scope,
        cacheKeys: await caches.keys(),
      };
    });

    expect(servedOldSw).toBe(true);
    expect(initialSw.hasController).toBe(true);
    expect(initialSw.cacheKeys).toContain(`tc-static-${oldVersion}`);

    // Instalasi pertama TIDAK boleh menampilkan toast "Versi baru tersedia"
    await expect(page.getByText('Versi baru tersedia')).toBeHidden();

    // Tunggu permintaan awal /api/stops selesai sebelum melepas interceptor context.route
    // agar fetch cross-origin dari dalam SW tidak terputus di tengah transisi unrouteAll().
    await initialStopsLoaded;

    // 2. Lepas semua interceptor secara sinkron (tunggu handler in-flight selesai dulu)
    // agar registration.update() mengambil /sw.js produksi asli dan SW baru mengakses /api/stops langsung
    await context.unrouteAll({ behavior: 'wait' });

    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) throw new Error('Registrasi SW tidak ditemukan');
      await reg.update();
    });

    const updateToast = page.getByRole('status').filter({ hasText: 'Versi baru tersedia' });
    await expect(updateToast).toBeVisible();
    const reloadBtn = updateToast.getByRole('button', { name: 'Muat ulang' });
    await expect(reloadBtn).toBeVisible();

    // Pastikan halaman TIDAK reload paksa sebelum pengguna klik "Muat ulang"
    expect(await page.evaluate(() => window.__swBeforeReloadSentinel)).toBe(
      'stay-same-until-click'
    );

    // 3. Klik "Muat ulang" -> kirim SKIP_WAITING -> controllerchange -> reload tepat satu kali
    let loadEventsAfterClick = 0;
    page.on('load', () => {
      loadEventsAfterClick += 1;
    });

    const reloadPromise = page.waitForEvent('load');
    await reloadBtn.click();
    await reloadPromise;

    await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();
    await expect(page.getByText('Versi baru tersedia')).toBeHidden();

    // Sentinel lama hilang (bukti reload terjadi) dan tidak ada loop reload
    expect(await page.evaluate(() => window.__swBeforeReloadSentinel)).toBeUndefined();
    expect(loadEventsAfterClick).toBe(1);

    // 4. Verifikasi cache build terbaru aktif dan seluruh cache lama (oldVersion & legacy v3) terhapus saat activate
    await expect
      .poll(async () => page.evaluate(() => caches.keys()))
      .toContain(`tc-static-${realVersion}`);

    const finalCaches = await page.evaluate(() => caches.keys());
    expect(finalCaches).not.toContain(`tc-static-${oldVersion}`);
    expect(finalCaches).not.toContain(`tc-stops-${oldVersion}`);
    expect(finalCaches).not.toContain('tc-static-v3');
    expect(finalCaches).not.toContain('tc-stops-v3');

    // Pastikan tidak ada reload kedua setelah stabil & bebas console error
    expect(loadEventsAfterClick).toBe(1);
    expect(consoleErrors).toEqual([]);
  });
});
