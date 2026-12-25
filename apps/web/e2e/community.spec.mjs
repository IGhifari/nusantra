import { test, expect } from '@playwright/test';
import {
  API_BASE_URL,
  E2E_ADMIN_KEY,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

test.describe('Laporan Komunitas Real-Time, Moderasi Admin, dan Penanganan Error', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('kirim laporan lewat ReportSheet maksimal 3 ketukan dan langsung tampil di daftar', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    expect(manggarai).toBeTruthy();

    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByRole('heading', { name: manggarai.name })).toBeVisible();

    // Hitung ketukan dari halaman detail stasiun hingga laporan terkirim:
    // Ketukan 1: Buka ReportSheet ("Laporkan kondisi")
    // Ketukan 2: Pilih tingkat kondisi ("Penuh Sesak")
    // Ketukan 3: Klik "Kirim Laporan"
    let taps = 0;

    await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
    taps += 1;

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    await dialog.getByRole('radio', { name: 'Penuh Sesak' }).click();
    taps += 1;

    await dialog.getByRole('button', { name: 'Kirim Laporan' }).click();
    taps += 1;

    expect(taps).toBeLessThanOrEqual(3);

    await expect(dialog).toBeHidden();
    await expect(page.getByText('Laporan Komunitas Aktif (1)')).toBeVisible();
    await expect(page.locator('ul li').first()).toContainText(/Penuh Sesak/i);
  });

  test('sinkronisasi real-time 2 konteks browser: laporan baru, Sudah normal, dan Batalkan', async ({
    browser,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    const contextA = await browser.newContext({ locale: 'id-ID' });
    const contextB = await browser.newContext({ locale: 'id-ID' });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();

    try {
      await Promise.all([
        pageA.goto(`/stops/${manggarai.id}`),
        pageB.goto(`/stops/${manggarai.id}`),
      ]);

      // Tunggu WebSocket tersambung di kedua konteks
      await expect(pageA.getByText('Pembaruan langsung')).toBeVisible();
      await expect(pageB.getByText('Pembaruan langsung')).toBeVisible();

      // 1. Konteks A membuat laporan #1 -> langsung muncul real-time di Konteks B
      await pageA.getByRole('button', { name: 'Laporkan kondisi' }).click();
      const dialogA = pageA.getByRole('dialog');
      await dialogA.getByRole('radio', { name: 'Penuh Sesak' }).click();
      await dialogA.getByLabel('Catatan singkat (opsional)').fill('Peron 6 antre panjang e2e');
      await dialogA.getByRole('button', { name: 'Kirim Laporan' }).click();

      await expect(pageA.getByText('Peron 6 antre panjang e2e')).toBeVisible();
      await expect(pageB.getByText('Peron 6 antre panjang e2e')).toBeVisible();

      // 2. Pemilik (Konteks A) klik "Sudah normal" -> laporan langsung hilang di Konteks A dan B
      await pageA
        .getByRole('button', { name: 'Konfirmasi bahwa kondisi ini sudah normal kembali' })
        .click();

      await expect(pageA.getByText('Peron 6 antre panjang e2e')).toBeHidden();
      await expect(pageB.getByText('Peron 6 antre panjang e2e')).toBeHidden();
      await expect(pageB.getByText('Belum ada laporan aktif').first()).toBeVisible();

      // 3. Konteks A membuat laporan #2 -> muncul di B -> Konteks A klik "Batalkan" dalam 30 detik
      await pageA.getByRole('button', { name: 'Laporkan kondisi' }).click();
      const dialogA2 = pageA.getByRole('dialog');
      await dialogA2.getByRole('tab', { name: 'Gangguan' }).click();
      await dialogA2.getByRole('radio', { name: 'Keterlambatan' }).click();
      await dialogA2.getByLabel('Catatan singkat (opsional)').fill('KRL tertahan sinyal e2e');
      await dialogA2.getByRole('button', { name: 'Kirim Laporan' }).click();

      await expect(pageA.getByText('KRL tertahan sinyal e2e')).toBeVisible();
      await expect(pageB.getByText('KRL tertahan sinyal e2e')).toBeVisible();

      await pageA.getByRole('button', { name: /Batalkan \(\d+ dtk\)/i }).click();

      await expect(pageA.getByText('KRL tertahan sinyal e2e')).toBeHidden();
      await expect(pageB.getByText('KRL tertahan sinyal e2e')).toBeHidden();
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });

  test('tombol Laporkan membuka dialog konfirmasi alertdialog dan tertutup dengan tombol Escape', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // Buat 1 laporan dari perangkat lain agar bisa di-flag
    const seedRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': '11111111-1111-4111-8111-111111111111' },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'ramai',
        note: 'Antrean gate selatan ramai',
      },
    });
    expect(seedRes.ok()).toBe(true);

    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByText('Antrean gate selatan ramai')).toBeVisible();

    await page.getByRole('button', { name: 'Laporkan penyalahgunaan' }).click();

    const alertDialog = page.getByRole('alertdialog');
    await expect(alertDialog).toBeVisible();
    await expect(alertDialog).toContainText('Laporkan penyalahgunaan?');

    await page.keyboard.press('Escape');
    await expect(alertDialog).toBeHidden();
  });

  test('halaman /admin: login, sembunyikan, buka lagi laporan resolved, dan hapus tanda Perlu ditinjau', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);
    const ownerDeviceId = '22222222-2222-4222-8222-222222222222';

    // 1. Laporan normal yang langsung di-resolve pemilik (untuk uji tombol "Buka lagi")
    const normalRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': ownerDeviceId },
      data: {
        stop_id: manggarai.id,
        category: 'crowding',
        severity: 'ramai',
        note: 'Laporan biasa untuk uji reopen admin',
      },
    });
    expect(normalRes.ok()).toBe(true);
    const normalJson = await normalRes.json();
    const resolveRes = await request.post(
      `${API_BASE_URL}/api/reports/${normalJson.report.id}/resolve`,
      { headers: { 'X-Device-Id': ownerDeviceId } }
    );
    expect(resolveRes.ok()).toBe(true);

    // 2. Laporan berisi tautan URL -> otomatis ditandai needs_review=true dan tampil di urutan teratas
    const flaggedNoteRes = await request.post(`${API_BASE_URL}/api/reports`, {
      headers: { 'X-Device-Id': '33333333-3333-4333-8333-333333333333' },
      data: {
        stop_id: manggarai.id,
        category: 'disruption',
        severity: 'jalur_terganggu',
        note: 'Cek info lengkap di https://spam.example.com sekarang',
      },
    });
    expect(flaggedNoteRes.ok()).toBe(true);

    await page.goto('/admin');
    await page.getByLabel('Admin Key').fill(E2E_ADMIN_KEY);
    await page.getByRole('button', { name: 'Muat Laporan' }).click();

    await expect(page.getByText('2 laporan dimuat.')).toBeVisible();

    // Laporan needs_review berada di urutan paling atas dengan label teks "Perlu ditinjau" dan URL disanitasi
    const firstItem = page.locator('ul li').first();
    await expect(firstItem).toContainText('Perlu ditinjau');
    await expect(firstItem).toContainText('[tautan dihapus]');

    // Admin menghapus tanda tinjauan
    await firstItem.getByRole('button', { name: 'Tandai sudah ditinjau' }).click();
    await expect(firstItem).not.toContainText('Perlu ditinjau');

    // Admin menyembunyikan laporan pertama
    await firstItem.getByRole('button', { name: 'Sembunyikan' }).click();
    await expect(firstItem).toContainText('Disembunyikan');

    // Admin membuka kembali laporan yang sudah resolved ("Buka lagi")
    const secondItem = page.locator('ul li').nth(1);
    await expect(secondItem).toContainText('Dikonfirmasi normal');
    await secondItem.getByRole('button', { name: 'Buka lagi' }).click();
    await expect(secondItem).not.toContainText('Dikonfirmasi normal');

    // Log moderasi memuat entri auto_flag, clear_review, hide, reopen
    await expect(page.getByRole('heading', { name: 'Log Moderasi Terbaru' })).toBeVisible();
    await expect(page.locator('table')).toContainText('clear_review');
    await expect(page.locator('table')).toContainText('reopen');
  });

  test('simulasi error API 500 pada detail stasiun dan pengiriman laporan menampilkan pesan error ramah', async ({
    page,
    request,
  }) => {
    const { manggarai } = await findStopsByHelper(request);

    // 1. Gagal muat detail stasiun (500) -> tampil ErrorState + tombol Coba lagi
    let stopFetchCount = 0;
    await page.route(`**/api/stops/${manggarai.id}`, async (route) => {
      stopFetchCount += 1;
      if (stopFetchCount === 1) {
        await route.fulfill({
          status: 500,
          headers: {
            'access-control-allow-origin': '*',
          },
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Database sementara sibuk' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto(`/stops/${manggarai.id}`);
    await expect(page.getByText('Gagal memuat detail stasiun/halte')).toBeVisible();
    await page.getByRole('button', { name: 'Coba lagi' }).click();
    await expect(page.getByRole('heading', { name: manggarai.name })).toBeVisible();

    // 2. Gagal kirim laporan (network abort) -> tampil role="alert" di ReportSheet
    await page.route('**/api/reports', async (route) => {
      if (route.request().method() === 'POST') {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Laporkan kondisi' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Kirim Laporan' }).click();
    await expect(dialog.getByRole('alert')).toContainText(/Tidak dapat menghubungi server/i);
  });
});
