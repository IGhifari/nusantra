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
    await bogorOption.click();

    // Pilih tujuan: Bundaran HI
    await destInput.click();
    await destInput.fill('Bundaran HI');
    const bhiOption = page
      .getByRole('listbox', { name: /Stasiun atau halte tujuan/i })
      .getByRole('option')
      .filter({ hasText: /Bundaran HI/i })
      .first();
    await expect(bhiOption).toBeVisible();
    await bhiOption.click();

    // Pilih jam siang deterministik (08:00 WIB) agar tes stabil pada jam berapa pun (termasuk CI UTC malam)
    await openPlannerOptions(page);
    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');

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

    // 1. Deep-link valid memulihkan asal, tujuan, moda, urutan, jam (at=), dan hasil rute otomatis
    await page.goto(
      `/?from=${bogor.id}&to=${bundaranHi.id}&modes=krl,mrt,transjakarta&sort=cheapest&at=08:00`
    );

    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.getByText('08:00 WIB', { exact: true })).toBeVisible();
    await openPlannerOptions(page);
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

    // 2. Query acak/tidak valid (termasuk at=99:99) tidak membuat aplikasi crash atau layar kosong
    await page.goto('/?from=abc&to=-99999&modes=pesawat,ufo&sort=tidak_valid&route=-5&at=99:99');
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

    await page.goto(`/?from=${bogor.id}&to=${bundaranHi.id}&at=08:00`);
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
      .getByRole('button', { name: 'Bagikan tautan rute' })
      .click();
    await expect(page.locator('main').getByText(/Tautan rute disalin/i)).toBeVisible();

    const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedUrl).toContain(`from=${bogor.id}`);
    expect(copiedUrl).toContain(`to=${bundaranHi.id}`);
    expect(copiedUrl).toContain('at=08%3A00');

    // Muat ulang ke halaman awal (tanpa query) -> favorit & riwayat tetap ada
    await page.goto('/');
    await expect(page.getByText(/Rute favorit \(1\)/i)).toBeVisible();
    await expect(page.getByText(/Riwayat pencarian/i)).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('tc_route_history_v1')))).toHaveLength(1);

    // Klik rute favorit untuk memutar ulang pencarian (pakai jam 08:00 agar stabil di segala jam)
    await openPlannerOptions(page);
    await page.getByRole('radiogroup', { name: 'Waktu keberangkatan' }).getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');
    await page
      .getByRole('button', { name: new RegExp(`${bogor.name}.*${bundaranHi.name}`, 'i') })
      .first()
      .click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
  });

  test('pilih jam keberangkatan: peringatan layanan terakhir, pesan tengah malam, dan tombol jam pertama berikutnya', async ({
    page,
    request,
  }) => {
    const { stops } = await findStopsByHelper(request);
    const mrtOrigin = stops.find((s) => s.code === 'M01');
    const mrtDest = stops.find((s) => s.code === 'M13');
    expect(mrtOrigin).toBeTruthy();
    expect(mrtDest).toBeTruthy();

    // 1. Deep-link mendekati tutup MRT (23:30 WIB) -> tampil peringatan layanan terakhir
    await page.goto(`/?from=${mrtOrigin.id}&to=${mrtDest.id}&modes=mrt&at=23:30`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.getByText(/MRT Jakarta .*Layanan terakhir sekitar 24:00 WIB/i)).toBeVisible();
    await expect(page.locator('p').filter({ hasText: /perkiraan, cek aplikasi operator/i })).toBeVisible();

    // 2. Ubah jam ke 02:00 WIB -> layanan tutup, tampil pesan ramah + tombol jam pertama 05:00 WIB
    await openPlannerOptions(page);
    await page.getByLabel('Jam keberangkatan (WIB)').fill('02:00');
    await expect(page.getByText('Belum ada layanan beroperasi')).toBeVisible();
    const nextBtn = page.getByRole('button', { name: /Coba jam 05:00 WIB/i });
    await expect(nextBtn).toBeVisible();

    // 3. Klik tombol jam pertama -> otomatis mencari ulang di 05:00 WIB dan menampilkan rute
    await nextBtn.click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page).toHaveURL(/at=05(%3A|:)00/);
  });

  test('rute gabungan TransJakarta BRT + MRT menampilkan badge Tarif Integrasi JakLingko, penghematan, dan catatan 180 menit', async ({
    page,
    request,
  }) => {
    const { stops } = await findStopsByHelper(request);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const planResponse = page.waitForResponse(r => r.url().includes('/api/routes/plan?'));
    const tjBalaiKota = stops.find(
      (s) => s.mode === 'transjakarta' && /balai kota/i.test(s.name)
    );
    const mrtLebakBulus = stops.find((s) => s.code === 'M01');
    expect(tjBalaiKota).toBeTruthy();
    expect(mrtLebakBulus).toBeTruthy();

    const jaklingkoDepartAt = '2026-12-16T08:00:00+07:00';
    await page.goto(
      '/?' +
        new URLSearchParams({
          from: String(tjBalaiKota.id),
          to: String(mrtLebakBulus.id),
          modes: 'transjakarta,mrt',
          at: jaklingkoDepartAt,
        })
    );

    const planRes = await planResponse;
    expect(new URL(planRes.url()).searchParams.get('depart_at')).toBe(jaklingkoDepartAt);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(
      page.locator('main').getByText('Tarif Integrasi JakLingko').first()
    ).toBeVisible();
    await expect(page.locator('main').getByText(/Hemat Rp\s*[\d.]+/i).first()).toBeVisible();
    await expect(
      page.locator('main').getByText(/aplikasi JakLingko atau KUE teraktivasi/i)
    ).toBeVisible();
    await expect(page.locator('main').getByText(/180 menit/i)).toBeVisible();
    const { routes } = await planRes.json();
    expect(routes[0].jaklingko?.applied).toBe(true);
    expect(routes[0].fare_unavailable).toBeUndefined();
    const labels = page.locator('.tc-pin-label');
    await expect(labels).toHaveCount(2);
    if (page.viewportSize().width < 1024) {
      const controls = await page.getByTitle('Perbesar peta').boundingBox();
      await expect.poll(() => labels.evaluateAll(nodes =>
        Math.max(...nodes.map(node => node.getBoundingClientRect().right))
      )).toBeLessThan(controls.x);
    }
    const stopsById = new Map(routes[0].legs.flatMap(leg =>
      [leg.from_stop, leg.to_stop].map(stop => [stop.id, stop])
    ));
    const actions = page.getByRole('button', { name: /^Lapor kondisi di / });
    await expect(actions).toHaveCount(stopsById.size);
    await page.route('**/api/reports', route => route.fulfill({ status: 503, json: { error: 'Test' } }));
    for (const stop of stopsById.values()) {
      await page.getByRole('button', { name: 'Lapor kondisi di ' + stop.name, exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog.getByRole('heading')).toContainText(stop.name);
      const sent = page.waitForRequest(r => r.method() === 'POST' && r.url().endsWith('/api/reports'));
      await dialog.getByRole('button', { name: 'Kirim Laporan' }).click();
      expect((await sent).postDataJSON().stop_id).toBe(Number(stop.id));
      await dialog.getByLabel('Tutup formulir laporan').click();
    }
  });

  test('rute gabungan TransJakarta BRT + MRT pada 1 Jan 2027 menampilkan tarif belum tersedia tanpa klaim Tarif Integrasi JakLingko', async ({
    page,
    request,
  }) => {
    const { stops } = await findStopsByHelper(request);
    const tjBalaiKota = stops.find(
      (s) => s.mode === 'transjakarta' && /balai kota/i.test(s.name)
    );
    const mrtLebakBulus = stops.find((s) => s.code === 'M01');
    expect(tjBalaiKota).toBeTruthy();
    expect(mrtLebakBulus).toBeTruthy();

    const depart2027 = '2027-01-01T08:00:00+07:00';
    const planResponse = page.waitForResponse((r) => r.url().includes('/api/routes/plan?'));
    await page.goto(
      '/?' +
        new URLSearchParams({
          from: String(tjBalaiKota.id),
          to: String(mrtLebakBulus.id),
          modes: 'transjakarta,mrt',
          at: depart2027,
        })
    );

    const planRes = await planResponse;
    expect(new URL(planRes.url()).searchParams.get('depart_at')).toBe(depart2027);
    const { routes } = await planRes.json();
    expect(routes[0].total_est_fare_idr).toBeNull();
    expect(routes[0].fare_unavailable).toBe(true);
    expect(routes[0].jaklingko?.applied).toBe(false);

    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main').getByText(/Tarif belum tersedia/i).first()).toBeVisible();
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
    await expect(page.locator('main').getByText(/Hemat Rp\s*[\d.]+/i)).toHaveCount(0);
  });

  test('simulasi kegagalan API / jaringan 500 pada pencarian rute menampilkan pesan ramah dan tombol coba lagi', async ({
    page,
  }) => {
    let failCount = 0;
    const planRequestUrls = [];
    await page.route('**/api/routes/plan**', async (route) => {
      failCount += 1;
      planRequestUrls.push(route.request().url());
      if (failCount === 1) {
        await route.fulfill({
          status: 500,
          headers: {
            'access-control-allow-origin': '*',
          },
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal Server Error' }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Cari Rute Gabungan' })).toBeVisible();

    // Tunggu preset/default stop asal & tujuan selesai termuat dan pilih jam siang 08:00 WIB sebelum submit
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte asal' })).not.toHaveValue(
      ''
    );
    await expect(page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' })).not.toHaveValue(
      ''
    );
    await openPlannerOptions(page);
    const customTimeRadio = page
      .getByRole('radiogroup', { name: 'Waktu keberangkatan' })
      .getByRole('radio', { name: 'Pilih jam' });
    await customTimeRadio.click();
    await expect(customTimeRadio).toHaveAttribute('aria-checked', 'true');
    const timeInput = page.getByLabel('Jam keberangkatan (WIB)');
    await timeInput.fill('08:00');
    await expect(timeInput).toHaveValue('08:00');
    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();

    await expect(page.getByText('Pencarian rute gagal')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Coba cari lagi' })).toBeVisible();
    expect(failCount).toBe(1);
    expect(planRequestUrls[0]).toMatch(/depart_at=08(%3A|:)00/);

    // Klik coba lagi -> sekarang dilanjutkan ke server normal dan berhasil
    await page.getByRole('button', { name: 'Coba cari lagi' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    expect(failCount).toBeGreaterThanOrEqual(2);
    expect(planRequestUrls[1]).toMatch(/depart_at=08(%3A|:)00/);
  });
});

async function openPlannerOptions(page) {
  if (page.viewportSize().width < 1024) {
    await page.getByRole('button', { name: /Filter & Opsi/ }).click();
  }
}

test('Compact planner keeps choices and navigates only on explicit search', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const submit = page.getByRole('button', { name: 'Cari Rute Gabungan' });
  const options = page.getByRole('button', { name: /Filter & Opsi/ });
  await expect(page.getByRole('combobox', { name: /halte asal/ })).not.toHaveValue('');
  await expect(options).toHaveAttribute('aria-expanded', 'false');
  await expect(submit).toBeInViewport({ ratio: 1 });
  await options.click();
  await page.getByRole('radio', { name: 'Pilih jam' }).click();
  await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');
  await page.getByRole('radio', { name: 'Termurah' }).click();
  await options.click();
  await expect(options).toContainText('Termurah');
  await expect(options).toContainText('08:00 WIB');
  const planned = page.waitForRequest(r => r.url().includes('/api/routes/plan?'));
  await submit.click();
  const params = new URL((await planned).url()).searchParams;
  expect(params.get('depart_at')).toBe('08:00');
  expect(params.get('sort')).toBe('cheapest');
  const heading = page.getByRole('heading', { name: /alternatif ditemukan/ });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  const details = page.getByRole('button', { name: /Detail perjalanan/ });
  await expect(details).toHaveAttribute('aria-expanded', 'true');
  await details.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(details).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('Gubeng presets use the corresponding rail stops', async ({ page }) => {
  for (const [destination, code, end] of [['Terminal Ubung', 'PW01', 'Terminal Ubung'], ['Malang', 'PN02', 'Malang']]) {
    await page.goto('/');
    const response = page.waitForResponse(r => r.url().includes('/api/routes/plan?'));
    await page.getByRole('button', { name: new RegExp('Surabaya Gubeng .*' + destination) }).click();
    const plan = await (await response).json();
    expect(plan.origin.name).toBe('Surabaya Gubeng');
    expect(plan.origin.code).toBe(code);
    expect(plan.destination.name).toBe(end);
  }
});
