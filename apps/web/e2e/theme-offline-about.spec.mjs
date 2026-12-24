import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

test.describe('Tema Gelap/Terang, Mode Offline, Halaman Tentang, dan Halaman 404', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('mode gelap/terang persisten setelah muat ulang tanpa FOUC', async ({ page }) => {
    // Rekam apakah kelas html.dark sudah aktif sebelum hydration/DOMContentLoaded
    await page.addInitScript(() => {
      window.__darkAtDomContentLoaded = null;
      document.addEventListener('DOMContentLoaded', () => {
        window.__darkAtDomContentLoaded = document.documentElement.classList.contains('dark');
      });
    });

    await page.goto('/tentang');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Pilih mode gelap melalui kontrol tema di /tentang
    const themeGroup = page.getByRole('group', { name: 'Pilih tema tampilan' });
    await themeGroup.getByRole('button', { name: 'Gelap' }).click();

    await expect
      .poll(() => page.evaluate(() => document.documentElement.classList.contains('dark')))
      .toBe(true);
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('tc_theme')))
      .toBe('dark');

    // Muat ulang: kelas dark harus sudah aktif SEBELUM DOMContentLoaded (tanpa FOUC)
    await page.reload();
    const darkBeforeHydration = await page.evaluate(() => window.__darkAtDomContentLoaded);
    expect(darkBeforeHydration).toBe(true);
    const darkAfterLoad = await page.evaluate(() =>
      document.documentElement.classList.contains('dark')
    );
    expect(darkAfterLoad).toBe(true);

    // Beralih kembali ke mode terang dan pastikan persisten
    await page
      .getByRole('group', { name: 'Pilih tema tampilan' })
      .getByRole('button', { name: 'Terang' })
      .click();
    await page.reload();
    expect(await page.evaluate(() => window.__darkAtDomContentLoaded)).toBe(false);
    expect(await page.evaluate(() => localStorage.getItem('tc_theme'))).toBe('light');
  });

  test('mode offline menampilkan OfflineBanner dan tidak menampilkan status kepadatan langsung yang basi', async ({
    page,
    context,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // Buat laporan aktif agar stasiun punya live_status saat online
    const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': '44444444-4444-4444-8444-444444444444' },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'penuh_sesak',
        note: 'Padat saat online',
      },
    });
    expect(seedRes.ok()).toBe(true);

    // Kunjungi halaman utama saat online agar daftar halte & SW cache terisi
    await page.goto('/');
    await expect(page.getByRole('tab', { name: /Halte \(\d+\)/ })).toBeVisible();

    // Tunggu service worker aktif jika didukung browser
    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // Putus jaringan
    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));

    // OfflineBanner wajib tampil
    await expect(
      page.getByText(/Mode offline|Tidak ada koneksi internet/i).first()
    ).toBeVisible();

    // Pindah ke tab Halte dan picu pencarian agar memuat data offline / error (tanpa badge live basi)
    await page.getByRole('tab', { name: /Halte/ }).click();
    const searchBox = page.getByPlaceholder(/Cari stasiun atau halte/i);
    if (await searchBox.isVisible()) {
      await searchBox.fill('Manggarai');
    }

    // Pastikan badge LIVE dan status kepadatan langsung yang basi ("PENUH SESAK") tidak tampil saat offline
    await expect(page.locator('main').getByText(/^LIVE$/)).toBeHidden();
    await expect(page.locator('main').getByText(/PENUH SESAK/i)).toBeHidden();

    // Pulihkan koneksi
    await context.setOffline(false);
  });

  test('halaman /tentang memuat identitas Nusantra, cakupan layanan, sumber data otomatis dari API, dan disclaimer', async ({
    page,
  }) => {
    await page.goto('/tentang');
    await expect(page).toHaveTitle('Nusantra — Panduan Transportasi Umum Indonesia');
    const ogTitle = await page.locator('meta[property="og:title"]').getAttribute('content');
    expect(ogTitle).toBe('Nusantra — Panduan Transportasi Umum Indonesia');

    await expect(page.getByRole('heading', { level: 1, name: 'Nusantra' })).toBeVisible();
    await expect(
      page.getByText(
        'Panduan rute, estimasi tarif, dan laporan penumpang untuk transportasi umum darat dan laut di wilayah yang tersedia.'
      )
    ).toBeVisible();
    await expect(page.getByText(/Cakupan saat ini:/i)).toBeVisible();
    await expect(page.getByText('226 rute')).toBeVisible();
    await expect(page.getByText('3676 titik')).toBeVisible();
    await expect(page.getByText('data/java_pso_rail_2026_sources.md').first()).toBeVisible();
    await expect(page.getByText('data/java_executive_rail_2026_sources.md').first()).toBeVisible();
    await expect(page.getByText(/Sebelas KA komersial utama/)).toBeVisible();
    await expect(page.getByText(/KRL Commuter Line/i).first()).toBeVisible();
    await expect(page.getByText(/TransJakarta/i).first()).toBeVisible();
    await expect(page.getByText(/MRT Jakarta/i).first()).toBeVisible();
    await expect(page.getByText(/LRT Jabodebek/i).first()).toBeVisible();
    await expect(page.getByText(/CC BY 4\.0/i).first()).toBeVisible();
    await expect(page.getByText('data/service_hours_sources.md')).toBeVisible();
    const regionalCards = page.getByRole('article');
    await expect(regionalCards.getByText('Suroboyo Bus', { exact: true })).toBeVisible();
    await expect(regionalCards.getByText('Trans Jatim reguler (K1–K3)', { exact: true })).toBeVisible();
    await expect(page.getByText('data/surabaya_bus_sources.md').first()).toBeVisible();
    await expect(page.getByText('data/java_local_rail_2026_sources.md').first()).toBeVisible();
    await expect(page.getByText(/Prameks, Batara Kresna, dan KA Bandara Adi Soemarmo/)).toBeVisible();
  });

  test('halaman tidak dikenal menampilkan halaman 404 berbahasa Indonesia yang ramah', async ({
    page,
  }) => {
    const res = await page.goto('/halaman-yang-tidak-ada-e2e');
    expect(res?.status()).toBe(404);
    await expect(
      page.getByRole('heading', { name: 'Stasiun atau halaman tujuan tidak ditemukan' })
    ).toBeVisible();
    await expect(page.getByRole('link', { name: /Kembali ke Peta/i })).toBeVisible();
  });
});
