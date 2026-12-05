import { test, expect } from '@playwright/test';
import {
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

test.describe('Perencana Rute, Deep-Link, Favorit/Riwayat, dan Penanganan Error', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('cari rute Bogor -> Bundaran HI, urutkan (Tercepat/Termurah/Minim transit), dan filter moda', async ({
    page,
  }) => {
    await page.goto('/');

    // Tunggu daftar stasiun/halte dimuat
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await expect(originInput).toBeVisible();
    await expect(destInput).toBeVisible();

    // Pilih asal: Bogor
    await originInput.click();
    await originInput.fill('Bogor');
    const bogorOption = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option')
      .filter({ hasText: /Bogor/i })
      .first();
    await expect(bogorOption).toBeVisible();
    await bogorOption.locator('button').click();

    // Pilih tujuan: Bundaran HI
    await destInput.click();
    await destInput.fill('Bundaran HI');
    const bhiOption = page
      .getByRole('listbox', { name: /Stasiun atau halte tujuan/i })
      .getByRole('option')
      .filter({ hasText: /Bundaran HI/i })
      .first();
    await expect(bhiOption).toBeVisible();
    await bhiOption.locator('button').click();

    // Submit pencarian rute
    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();

    // Pastikan minimal 1 alternatif ditemukan
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();

    // Ubah urutan hasil: Termurah -> Minim transit -> Tercepat
    const sortGroup = page.getByRole('radiogroup', { name: 'Urutan alternatif rute' });
    const cheapestRadio = sortGroup.getByRole('radio', { name: 'Termurah' });
    const fewestRadio = sortGroup.getByRole('radio', { name: 'Minim transit' });
    const fastestRadio = sortGroup.getByRole('radio', { name: 'Tercepat' });

    await cheapestRadio.click();
    await expect(cheapestRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/sort=cheapest/);

    await fewestRadio.click();
    await expect(fewestRadio).toHaveAttribute('aria-checked', 'true');
    await expect(page).toHaveURL(/sort=fewest_transfers/);

    await fastestRadio.click();
    await expect(fastestRadio).toHaveAttribute('aria-checked', 'true');

    // Filter moda: matikan LRT lalu pastikan URL mencerminkan filter moda
    const modeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    const lrtBtn = modeGroup.getByRole('button', { name: 'LRT', exact: true });
    await expect(lrtBtn).toHaveAttribute('aria-pressed', 'true');
    await lrtBtn.click();
    await expect(lrtBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(page).toHaveURL(/modes=/);

    // Pulihkan semua moda
    await page.getByRole('button', { name: 'Semua moda' }).click();
    await expect(lrtBtn).toHaveAttribute('aria-pressed', 'true');
  });

  test('deep-link query (?from=&to=&modes=&sort=) dipulihkan dan query acak tidak membuat crash', async ({
    page,
    request,
  }) => {
    const { bogor, bundaranHi } = await findStopsByHelper(request);
    expect(bogor).toBeTruthy();
    expect(bundaranHi).toBeTruthy();

    // 1. Deep-link valid memulihkan asal, tujuan, moda, urutan, dan hasil rute otomatis
    await page.goto(
      `/?from=${bogor.id}&to=${bundaranHi.id}&modes=krl,mrt,transjakarta&sort=cheapest`
    );

    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(
      page
        .getByRole('radiogroup', { name: 'Urutan alternatif rute' })
        .getByRole('radio', { name: 'Termurah' })
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      page
        .getByRole('group', { name: 'Filter moda transportasi rute' })
        .getByRole('button', { name: 'LRT', exact: true })
    ).toHaveAttribute('aria-pressed', 'false');

    // 2. Query acak/tidak valid tidak membuat aplikasi crash atau layar kosong
    await page.goto('/?from=abc&to=-99999&modes=pesawat,ufo&sort=tidak_valid&route=-5');
    await expect(page.getByRole('heading', { name: 'Perjalanan' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cari Rute Gabungan' })).toBeVisible();
  });

  test('favorit & riwayat tersimpan lintas muat ulang, dapat diputar ulang, dan Bagikan menyalin tautan', async ({
    page,
    context,
    request,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const { bogor, bundaranHi } = await findStopsByHelper(request);

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();

    // Simpan ke favorit
    const favBtn = page
      .locator('main')
      .getByRole('button', { name: 'Simpan ke rute favorit' });
    await favBtn.click();
    await expect(
      page.locator('main').getByRole('button', { name: 'Hapus dari rute favorit' })
    ).toHaveAttribute('aria-pressed', 'true');

    // Klik "Bagikan" dan verifikasi clipboard berisi tautan rute valid
    await page
      .locator('main')
      .getByRole('button', { name: 'Salin tautan rute untuk dibagikan' })
      .click();
    await expect(page.locator('main').getByText(/Tautan rute disalin/i)).toBeVisible();

    const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedUrl).toContain(`from=${bogor.id}`);
    expect(copiedUrl).toContain(`to=${bundaranHi.id}`);

    // Muat ulang ke halaman awal (tanpa query) -> favorit & riwayat tetap ada
    await page.goto('/');
    await expect(page.getByText(/Rute favorit \(1\)/i)).toBeVisible();
    await expect(page.getByText(/Riwayat pencarian/i)).toBeVisible();

    // Klik rute favorit untuk memutar ulang pencarian
    await page
      .getByRole('button', { name: new RegExp(`${bogor.name}.*${bundaranHi.name}`, 'i') })
      .first()
      .click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
  });

  test('simulasi kegagalan API / jaringan 500 pada pencarian rute menampilkan pesan ramah dan tombol coba lagi', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Cari Rute Gabungan' })).toBeVisible();

    let failCount = 0;
    await page.route('**/api/routes/plan**', async (route) => {
      failCount += 1;
      if (failCount === 1) {
        await route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Server Error' }),
        });
        return;
      }
      await route.continue();
    });

    // Tunggu preset/default stop selesai termuat sebelum submit
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue(
      ''
    );
    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();

    await expect(page.getByText('Pencarian rute gagal')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Coba cari lagi' })).toBeVisible();

    // Klik coba lagi -> sekarang dilanjutkan ke server normal dan berhasil
    await page.getByRole('button', { name: 'Coba cari lagi' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
  });
});
