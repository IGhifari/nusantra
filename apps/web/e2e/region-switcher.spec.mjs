import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  API_BASE_URL,
  findStopsByHelper,
  resetTestCommunityData,
} from './helpers/testEnv.mjs';

async function setTheme(page, mode) {
  await page.evaluate((nextMode) => {
    localStorage.setItem('tc_theme', nextMode);
    document.documentElement.classList.toggle('dark', nextMode === 'dark');
    document.documentElement.dataset.themeMode = nextMode;
  }, mode);
}

async function expectNoSeriousA11yViolations(page, label) {
  // Tunggu animasi zoom/fade MarkerCluster Leaflet selesai agar kontras terbaca pada opacity penuh
  await page
    .waitForFunction(
      () =>
        !document.querySelector('.leaflet-zoom-anim') &&
        !document.querySelector('.leaflet-cluster-anim') &&
        [...document.querySelectorAll('.leaflet-marker-icon')].every(
          (el) => Number(getComputedStyle(el).opacity) >= 0.99
        ),
      { timeout: 3000 }
    )
    .catch(() => {});

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .exclude('.leaflet-tile-pane')
    .analyze();

  const serious = results.violations.filter(
    (v) => v.impact === 'serious' || v.impact === 'critical'
  );

  const details = serious
    .map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.map((n) => n.html).join(' | ')})`)
    .join('\n');

  expect(serious, `Pelanggaran a11y pada ${label}:\n${details}`).toEqual([]);
}

async function findBandungStops(request) {
  const res = await request.get(`${API_BASE_URL}/api/stops?region=bandung_raya&limit=500`);
  expect(res.ok()).toBe(true);
  const { stops } = await res.json();
  const padalarang = stops.find((s) => s.mode === 'ka_lokal' && s.code === 'PDL');
  const bandung = stops.find((s) => s.mode === 'ka_lokal' && s.code === 'BD');
  const dipatiukur = stops.find((s) => s.mode === 'mjt' && /^dipatiukur$/i.test(s.name));
  expect(padalarang).toBeTruthy();
  expect(bandung).toBeTruthy();
  expect(dipatiukur).toBeTruthy();
  return { padalarang, bandung, dipatiukur };
}

async function findDiySoloStops(request) {
  const res = await request.get(`${API_BASE_URL}/api/stops?region=diy_solo&limit=1000`);
  expect(res.ok()).toBe(true);
  const { stops } = await res.json();
  const yogyakarta = stops.find((s) => s.mode === 'krl_diy' && s.code === 'YK');
  const soloBalapan = stops.find((s) => s.mode === 'krl_diy' && s.code === 'SLO');
  const ngabean = stops.find((s) => s.mode === 'trans_jogja' && /^terminal ngabean$/i.test(s.name));
  expect(yogyakarta).toBeTruthy();
  expect(soloBalapan).toBeTruthy();
  expect(ngabean).toBeTruthy();
  return { yogyakarta, soloBalapan, ngabean };
}

test.describe('Region Switcher Terpadu (Jabodetabek – Jawa Barat & Yogyakarta–Solo)', () => {
  test.beforeEach(async () => {
    await resetTestCommunityData();
  });

  test('RegionSwitcher menampilkan 3 jaringan quick-jump (Jabodetabek – Jawa Barat, Semarang Raya, & Yogyakarta–Solo), menggabungkan 11 moda & 1765 halte, dan menangani ?region=bandung_raya secara anggun', async ({
    page,
  }) => {
    await page.goto('/');

    const switcher = page.getByRole('group', { name: 'Pilih wilayah layanan' });
    await expect(switcher).toBeVisible();
    await expect(switcher.getByRole('button')).toHaveCount(3);
    await expect(switcher.getByRole('button', { name: 'Jabodetabek – Jawa Barat' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(switcher.getByRole('button', { name: 'Semarang Raya' })).toBeVisible();
    await expect(switcher.getByRole('button', { name: 'Yogyakarta–Solo' })).toBeVisible();
    await expect(switcher.getByRole('button', { name: 'Bandung Raya' })).toHaveCount(0);
    const switcherNoOverflow = await switcher.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1
    );
    expect(switcherNoOverflow).toBe(true);
    await expect(page).not.toHaveURL(/[?&]region=/);

    // Filter moda terpadu memuat 11 moda (termasuk TMB, Trans Cirebon & DAMRI) tanpa overflow
    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button')).toHaveCount(11);
    for (const label of [
      'KRL',
      'MRT',
      'LRT',
      'TJ',
      'Bus Bodetabek',
      'KA Lokal',
      'MJT',
      'TMB',
      'Whoosh',
      'Trans Cirebon',
      'DAMRI',
    ]) {
      await expect(routeModeGroup.getByRole('button', { name: label })).toBeVisible();
    }
    const noOverflow = await routeModeGroup.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1
    );
    expect(noOverflow).toBe(true);

    // Tanpa pindah jaringan, autocomplete langsung menemukan perhentian Bandung Raya (Padalarang)
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.focus();
    await originInput.fill('Padalarang');
    const originListbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    await expect(originListbox).toContainText('Padalarang');
    await expect(originListbox).toContainText('Bandung Raya');
    await page.keyboard.press('Escape');

    // Tab Halte memuat seluruh 1765 titik gabungan termasuk filter MJT, TMB, Whoosh, Trans Cirebon & DAMRI
    await page.getByRole('tab', { name: /Halte \(1765\)/ }).click();
    const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
    await expect(exploreModeGroup.getByRole('button', { name: 'MJT' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'TMB' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Whoosh' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'Trans Cirebon' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'DAMRI' })).toBeVisible();
    await expect(exploreModeGroup.getByRole('button', { name: 'TransJakarta' })).toBeVisible();

    await page.getByPlaceholder(/Cari stasiun atau halte/i).fill('Padalarang');
    await expect(page.locator('main')).toContainText('Padalarang');

    // URL lama ?region=bandung_raya tetap bekerja anggun pada jaringan Jabodetabek – Jawa Barat
    await page.goto('/?region=bandung_raya');
    await expect(switcher.getByRole('button', { name: 'Jabodetabek – Jawa Barat' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.getByRole('tab', { name: /Halte \(1765\)/ })).toBeVisible();
  });

  test('pencarian rute dalam Bandung Raya (KA Lokal + MJT) langsung dari / dan lewat ?region=bandung_raya menampilkan tarif benar tanpa JakLingko', async ({
    page,
    request,
  }) => {
    const { padalarang, bandung, dipatiukur } = await findBandungStops(request);

    // 1. Langsung dari / default (tanpa ?region=): Padalarang -> Bandung (Rp5.000 flat, tanpa JakLingko)
    await page.goto(`/?from=${padalarang.id}&to=${bandung.id}&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Rp5.000');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    // 2. Link lama ?region=bandung_raya: Padalarang -> Dipatiukur (Rp9.900, tanpa JakLingko)
    await page.goto(
      `/?region=bandung_raya&from=${padalarang.id}&to=${dipatiukur.id}&sort=cheapest&at=09:00`
    );
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Rp9.900');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    // 3. Penanganan tarif null / tidak tersedia menampilkan "Tarif belum tersedia" (bukan Rp0 / RpNaN)
    await page.route('**/api/routes/plan*', async (route) => {
      const response = await route.fetch();
      const json = await response.json();
      if (Array.isArray(json.routes) && json.routes.length > 0) {
        json.routes[0] = {
          ...json.routes[0],
          total_est_fare_idr: null,
          normal_est_fare_idr: null,
          fare_unavailable: true,
          fare_estimated: true,
          legs: (json.routes[0].legs || []).map((leg) =>
            leg.type === 'ride' ? { ...leg, est_fare_idr: null } : leg
          ),
        };
      }
      await route.fulfill({ response, json });
    });

    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect(page.locator('main').getByText('Tarif belum tersedia').first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText('RpNaN');
    await expect(page.locator('main')).not.toContainText('Rp0');
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada tampilan Bandung Raya + Region Switcher (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const { padalarang, dipatiukur } = await findBandungStops(request);

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?region=bandung_raya&from=${padalarang.id}&to=${dipatiukur.id}&sort=cheapest&at=09:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp9.900');

      // Buka rincian perjalanan agar badge KA Lokal & MJT juga diaudit kontrasnya
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main').getByText(/MJT K\d/i).first()).toBeVisible();

      await expectNoSeriousA11yViolations(page, `Bandung Raya + Region Switcher (${theme})`);
    });
  }

  test('berpindah ke Yogyakarta–Solo menyinkronkan URL, filter moda (KRL DIY, KA YIA, Trans Jogja), dan rute multimoda Rp10.700 tanpa JakLingko', async ({
    page,
    request,
  }) => {
    const { soloBalapan, ngabean } = await findDiySoloStops(request);

    await page.goto('/');
    const switcher = page.getByRole('group', { name: 'Pilih wilayah layanan' });
    await switcher.getByRole('button', { name: 'Yogyakarta–Solo' }).click();
    await expect(page).toHaveURL(/[?&]region=diy_solo/);
    await expect(switcher.getByRole('button', { name: 'Yogyakarta–Solo' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button', { name: 'KRL DIY' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'KA YIA' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Trans Jogja' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Batik Solo' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'MRT' })).toHaveCount(0);

    await page.getByRole('tab', { name: /Halte \(671\)/ }).click();
    await page.getByPlaceholder(/Cari stasiun atau halte/i).fill('Solo Balapan');
    await expect(page.locator('main')).toContainText('Solo Balapan');
    await expect(page.locator('main')).not.toContainText('Manggarai');

    // Rute multimoda KRL Jogja-Palur + Trans Jogja: Solo Balapan -> Terminal Ngabean (Rp10.700, tanpa JakLingko)
    await page.goto(
      `/?region=diy_solo&from=${soloBalapan.id}&to=${ngabean.id}&sort=cheapest&at=09:00`
    );
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Rp10.700');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada tampilan Yogyakarta–Solo + Region Switcher (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const { soloBalapan, ngabean } = await findDiySoloStops(request);

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?region=diy_solo&from=${soloBalapan.id}&to=${ngabean.id}&sort=cheapest&at=09:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp10.700');

      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main').getByText(/Trans Jogja/i).first()).toBeVisible();

      await expectNoSeriousA11yViolations(page, `Yogyakarta–Solo + Region Switcher (${theme})`);
    });
  }

  test('Jabodetabek menampilkan filter Bus Bodetabek dan rute BisKita Trans Depok K1 bertarif Rp0 (gratis) tanpa JakLingko', async ({
    page,
    request,
  }) => {
    const stopsRes = await request.get(
      `${API_BASE_URL}/api/stops?region=jabodetabek&mode=bus_bodetabek&limit=500`
    );
    expect(stopsRes.ok()).toBe(true);
    const bodetabekStops = (await stopsRes.json()).stops || [];
    const terminalDepok = bodetabekStops.find((s) => s.name === 'Terminal Depok Baru');
    const lrtHarjamuktiBus = bodetabekStops.find((s) => s.name === 'Stasiun LRT Harjamukti 1');
    expect(terminalDepok).toBeTruthy();
    expect(lrtHarjamuktiBus).toBeTruthy();

    await page.goto('/');
    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    const busBodetabekBtn = routeModeGroup.getByRole('button', { name: 'Bus Bodetabek' });
    await expect(busBodetabekBtn).toBeVisible();
    await expect(busBodetabekBtn).toHaveAttribute('aria-pressed', 'true');

    // Tab Halte mendukung filter Bus Bodetabek
    await page.getByRole('tab', { name: /Halte \(1765\)/ }).click();
    const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
    await exploreModeGroup.getByRole('button', { name: 'Bus Bodetabek' }).click();
    await expect(page.locator('main')).toContainText('317 perhentian ditemukan');

    // Rute langsung BisKita Trans Depok K1: Rp0 (gratis), bukan "Tarif belum tersedia", tanpa JakLingko
    await page.goto(
      `/?from=${terminalDepok.id}&to=${lrtHarjamuktiBus.id}&modes=bus_bodetabek&at=09:00`
    );
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Rp0');
    await expect(page.locator('main')).not.toContainText('Tarif belum tersedia');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    await page.getByRole('button', { name: /Detail perjalanan/i }).click();
    await expect(page.locator('main')).toContainText('Trans Depok K1');
    await expect(page.locator('main')).toContainText('Rp0 (gratis)');
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada tampilan Bus Bodetabek di Jabodetabek (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const stopsRes = await request.get(
        `${API_BASE_URL}/api/stops?region=jabodetabek&mode=bus_bodetabek&limit=500`
      );
      expect(stopsRes.ok()).toBe(true);
      const bodetabekStops = (await stopsRes.json()).stops || [];
      const terminalDepok = bodetabekStops.find((s) => s.name === 'Terminal Depok Baru');
      const lrtHarjamuktiBus = bodetabekStops.find((s) => s.name === 'Stasiun LRT Harjamukti 1');

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?from=${terminalDepok.id}&to=${lrtHarjamuktiBus.id}&modes=bus_bodetabek&at=09:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('Trans Depok K1');

      await expectNoSeriousA11yViolations(page, `Bus Bodetabek Jabodetabek (${theme})`);
    });
  }

  test('Jabodetabek – Jawa Barat menampilkan 11 tombol filter moda rapi tanpa overflow mobile/desktop serta rute Pantura, Priangan Timur, TMB, Trans Cirebon & DAMRI', async ({
    page,
    request,
  }) => {
    const stopsRes = await request.get(
      `${API_BASE_URL}/api/stops?region=jabodetabek&mode=ka_lokal&limit=100`
    );
    expect(stopsRes.ok()).toBe(true);
    const kaStops = (await stopsRes.json()).stops || [];
    const rangkas = kaStops.find((s) => s.code === 'LM01');
    const serang = kaStops.find((s) => s.code === 'LM06');
    const paledang = kaStops.find((s) => s.code === 'PG01');
    const sukabumi = kaStops.find((s) => s.code === 'PG10');
    const cikarangKa = kaStops.find((s) => s.code === 'LW01');
    const purwakarta = kaStops.find((s) => s.code === 'LW10');
    const sukabumiSl = kaStops.find((s) => s.code === 'SL01');
    const cianjur = kaStops.find((s) => s.code === 'SL06');
    expect(
      rangkas && serang && paledang && sukabumi && cikarangKa && purwakarta && sukabumiSl && cianjur
    ).toBeTruthy();

    await page.goto('/');
    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    const modeButtons = routeModeGroup.getByRole('button');
    await expect(modeButtons).toHaveCount(11);
    await expect(routeModeGroup.getByRole('button', { name: 'KA Lokal' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'MJT' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'TMB' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Whoosh' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Trans Cirebon' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'DAMRI' })).toBeVisible();

    const noOverflow = await routeModeGroup.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1
    );
    expect(noOverflow).toBe(true);

    // Cek juga lebar mobile 390px: 11 tombol filter moda tidak overflow horizontal
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNoOverflow = await routeModeGroup.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1
    );
    expect(mobileNoOverflow).toBe(true);
    await page.setViewportSize({ width: 1280, height: 800 });

    // Commuter Line Merak (LM): Rp3.000, bukan perkiraan, ada peringatan Access by KAI, non-JakLingko
    await page.goto(`/?from=${rangkas.id}&to=${serang.id}&modes=ka_lokal&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Commuter Line Merak');
    await expect(page.locator('main')).toContainText('Rp3.000');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    // KA Pangrango (PG): Rp45.000 + perkiraan + Access by KAI, non-JakLingko
    await page.goto(`/?from=${paledang.id}&to=${sukabumi.id}&modes=ka_lokal&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('KA Pangrango');
    await expect(page.locator('main')).toContainText('Rp45.000');
    await expect(page.locator('main')).toContainText('perkiraan');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    // Commuter Line Walahar (LW): Rp4.000, bukan perkiraan, ada peringatan Access by KAI, non-JakLingko
    await page.goto(`/?from=${cikarangKa.id}&to=${purwakarta.id}&modes=ka_lokal&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Commuter Line Walahar');
    await expect(page.locator('main')).toContainText('Rp4.000');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

    // KA Siliwangi (SL): Zona Barat Sukabumi -> Cianjur Rp3.000, bukan perkiraan, Access by KAI, non-JakLingko
    await page.goto(`/?from=${sukabumiSl.id}&to=${cianjur.id}&modes=ka_lokal&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('KA Siliwangi');
    await expect(page.locator('main')).toContainText('Rp3.000');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada tampilan KA Lokal Jabodetabek (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const stopsRes = await request.get(
        `${API_BASE_URL}/api/stops?region=jabodetabek&mode=ka_lokal&limit=100`
      );
      expect(stopsRes.ok()).toBe(true);
      const kaStops = (await stopsRes.json()).stops || [];
      const paledang = kaStops.find((s) => s.code === 'PG01');
      const sukabumi = kaStops.find((s) => s.code === 'PG10');

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(`/?from=${paledang.id}&to=${sukabumi.id}&modes=ka_lokal&at=09:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('KA Pangrango');

      await expectNoSeriousA11yViolations(page, `KA Lokal Jabodetabek (${theme})`);
    });
  }

  test('pencarian lintas wilayah Jabodetabek <-> Bandung Raya (Manggarai -> Bandung) berfungsi via autocomplete tanpa pindah wilayah', async ({
    page,
    request,
  }) => {
    const combinedRes = await request.get(
      `${API_BASE_URL}/api/stops?regions=jabodetabek,bandung_raya&limit=2000`
    );
    expect(combinedRes.ok()).toBe(true);
    const allJabarStops = (await combinedRes.json()).stops || [];
    const manggarai = allJabarStops.find((s) => s.code === 'B09' && s.mode === 'krl');
    const bandung = allJabarStops.find((s) => s.code === 'BD' && s.mode === 'ka_lokal');
    expect(manggarai && bandung).toBeTruthy();

    await page.goto('/');
    // Autocomplete di Jabodetabek langsung menemukan Stasiun Bandung (Bandung Raya)
    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.focus();
    await destInput.fill('Bandung');
    const destListbox = page.getByRole('listbox', { name: /Stasiun atau halte tujuan/i });
    await expect(destListbox).toContainText('Bandung');
    await expect(destListbox).toContainText('Bandung Raya');
    await page.keyboard.press('Escape');

    // 1. Tercepat (fastest): Manggarai -> Bandung via LRT + Kereta Cepat Whoosh + KA Feeder Whoosh (Rp0 gratis pemegang tiket Whoosh)
    await page.goto(`/?from=${manggarai.id}&to=${bandung.id}&sort=fastest&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Whoosh');
    await expect(page.locator('main')).toContainText('KA Feeder Whoosh');
    await expect(page.locator('main')).toContainText('ticket.kcic.co.id');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
    await page.getByRole('button', { name: /Detail perjalanan/i }).click();
    await expect(page.locator('main')).toContainText('Rp0 (gratis pemegang tiket Whoosh)');

    // 2. Termurah (cheapest): Manggarai -> Bandung via KRL Cikarang + Walahar + Garut + Commuter Line Bandung Raya
    await page.goto(`/?from=${manggarai.id}&to=${bandung.id}&sort=cheapest&at=09:00`);
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Commuter Line Walahar');
    await expect(page.locator('main')).toContainText('Commuter Line Garut');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada rute lintas wilayah Whoosh (Manggarai -> Bandung) & hemat (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const combinedRes = await request.get(
        `${API_BASE_URL}/api/stops?regions=jabodetabek,bandung_raya&limit=2000`
      );
      expect(combinedRes.ok()).toBe(true);
      const allJabarStops = (await combinedRes.json()).stops || [];
      const manggarai = allJabarStops.find((s) => s.code === 'B09' && s.mode === 'krl');
      const bandung = allJabarStops.find((s) => s.code === 'BD' && s.mode === 'ka_lokal');

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(`/?from=${manggarai.id}&to=${bandung.id}&sort=fastest&at=09:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('KA Feeder Whoosh');
      await expect(page.locator('main')).toContainText('Rp0 (gratis pemegang tiket Whoosh)');

      await expectNoSeriousA11yViolations(page, `Cross-region Whoosh Jabodetabek-Bandung (${theme})`);
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada BRT Trans Cirebon Koridor 2 (#92400E) (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const tcRes = await request.get(
        `${API_BASE_URL}/api/stops?region=bandung_raya&mode=trans_cirebon&limit=100`
      );
      expect(tcRes.ok()).toBe(true);
      const tcStops = (await tcRes.json()).stops || [];
      const harjamukti = tcStops.find((s) => /terminal harjamukti/i.test(s.name));
      const keraton = tcStops.find((s) => /keraton kacirebonan/i.test(s.name));
      expect(harjamukti && keraton).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?from=${harjamukti.id}&to=${keraton.id}&modes=trans_cirebon&at=10:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp5.000');
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('Trans Cirebon TC-K2');

      await expectNoSeriousA11yViolations(page, `BRT Trans Cirebon (${theme})`);
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada DAMRI Bandara Kertajati (#1E3A8A) (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const dmRes = await request.get(
        `${API_BASE_URL}/api/stops?region=bandung_raya&mode=damri&limit=100`
      );
      expect(dmRes.ok()).toBe(true);
      const dmStops = (await dmRes.json()).stops || [];
      const leuwipanjang = dmStops.find((s) => s.code === 'DM02');
      const bijb = dmStops.find((s) => s.code === 'DM01');
      expect(leuwipanjang && bijb).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?from=${leuwipanjang.id}&to=${bijb.id}&modes=damri&at=09:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp80.000');
      await expect(page.locator('main')).toContainText('DAMRI Apps');
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('DAMRI DM-BDG');

      await expectNoSeriousA11yViolations(page, `DAMRI Bandara Kertajati (${theme})`);
    });
  }

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada Trans Metro Bandung (#075985) & DAMRI Pangandaran/Sumedang (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const [tmbRes, dmRes] = await Promise.all([
        request.get(`${API_BASE_URL}/api/stops?region=bandung_raya&mode=tmb&limit=300`),
        request.get(`${API_BASE_URL}/api/stops?region=bandung_raya&mode=damri&limit=100`),
      ]);
      expect(tmbRes.ok()).toBe(true);
      expect(dmRes.ok()).toBe(true);
      const tmbStops = (await tmbRes.json()).stops || [];
      const dmStops = (await dmRes.json()).stops || [];
      const bormaAntapani = tmbStops.find((s) => /seberang borma antapani/i.test(s.name));
      const stasiunHall = tmbStops.find((s) => /^stasiun hall$/i.test(s.name));
      const dmLeuwipanjang = dmStops.find((s) => s.code === 'DM02');
      const dmSumedang = dmStops.find((s) => s.code === 'DM08');
      expect(bormaAntapani && stasiunHall && dmLeuwipanjang && dmSumedang).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      await page.goto(
        `/?from=${bormaAntapani.id}&to=${stasiunHall.id}&modes=tmb&at=10:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp3.000');
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('TMB K5');

      await expectNoSeriousA11yViolations(page, `Trans Metro Bandung TMB (${theme})`);

      await page.goto(
        `/?from=${dmLeuwipanjang.id}&to=${dmSumedang.id}&modes=damri&at=10:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp40.000');
      await expect(page.locator('main')).toContainText('DAMRI Apps');
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('DAMRI DM-SMD');

      await expectNoSeriousA11yViolations(page, `DAMRI Bandung-Sumedang (${theme})`);
    });
  }

  test('lintas Pulau Jawa via autocomplete: Bandung -> Solo Balapan (KA Lodaya Rp270.000) tanpa pindah fokus peta', async ({
    page,
  }) => {
    await page.goto('/');

    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.focus();
    await originInput.fill('Bandung');
    const originOpt = page
      .getByRole('listbox', { name: /Stasiun atau halte asal/i })
      .getByRole('option')
      .filter({ hasText: /^Bandung/i })
      .first();
    await expect(originOpt).toBeVisible();
    await originOpt.click();

    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.focus();
    await destInput.fill('Solo Balapan');
    const destListbox = page.getByRole('listbox', { name: /Stasiun atau halte tujuan/i });
    await expect(destListbox).toContainText('Solo Balapan');
    await expect(destListbox).toContainText('Yogyakarta–Solo');
    const destOpt = destListbox
      .getByRole('option')
      .filter({ hasText: /Solo Balapan/i })
      .first();
    await destOpt.click();

    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');

    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Rp270.000');
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
    await page.getByRole('button', { name: /Detail perjalanan/i }).click();
    await expect(page.locator('main')).toContainText('KA Lodaya');
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada rute lintas Pulau Jawa Manggarai -> Yogyakarta (FU) & Bandung -> Ngabean (LD + Trans Jogja) (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const [{ manggarai }, { bandung }, { yogyakarta, ngabean }] = await Promise.all([
        findStopsByHelper(request),
        findBandungStops(request),
        findDiySoloStops(request),
      ]);
      expect(manggarai && bandung && yogyakarta && ngabean).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      // 1. Manggarai -> Yogyakarta (KRL + KA Fajar Utama Solo)
      await page.goto(`/?from=${manggarai.id}&to=${yogyakarta.id}&at=08:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Access by KAI');
      await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('KA Fajar Utama Solo');

      await expectNoSeriousA11yViolations(page, `Manggarai -> Yogyakarta FU (${theme})`);

      // 2. Bandung -> Terminal Ngabean (KA Lodaya + Trans Jogja Rp272.700)
      await page.goto(`/?from=${bandung.id}&to=${ngabean.id}&at=08:00`);
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp272.700');
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('KA Lodaya');

      await expectNoSeriousA11yViolations(page, `Bandung -> Ngabean LD+TJ (${theme})`);
    });
  }

  test('quick-jump Semarang Raya + rute lintas Pulau Jawa Manggarai -> Semarang Tawang via autocomplete', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Klik quick-jump Semarang Raya pada RegionSwitcher (3 tombol)
    const switcher = page.getByRole('group', { name: 'Pilih wilayah layanan' });
    await switcher.getByRole('button', { name: 'Semarang Raya' }).click();
    await expect(page).toHaveURL(/[?&]region=semarang_raya/);
    await expect(switcher.getByRole('button', { name: 'Semarang Raya' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.getByRole('tab', { name: /Halte \(430\)/ })).toBeVisible();

    // Filter moda Semarang Raya menampilkan 4 moda dinamis (KA Lokal, Trans Semarang, Trans Jateng, Trans Banyumas)
    const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
    await expect(routeModeGroup.getByRole('button')).toHaveCount(4);
    await expect(routeModeGroup.getByRole('button', { name: 'KA Lokal' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Trans Semarang' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Trans Jateng' })).toBeVisible();
    await expect(routeModeGroup.getByRole('button', { name: 'Trans Banyumas' })).toBeVisible();

    // 2. Cari rute lintas Pulau Jawa: Manggarai (Jabodetabek) -> Semarang Tawang (Semarang Raya)
    const originInput = page.getByRole('combobox', { name: 'Stasiun atau halte asal' });
    await originInput.focus();
    await originInput.fill('Manggarai');
    const originListbox = page.getByRole('listbox', { name: /Stasiun atau halte asal/i });
    await expect(originListbox).toContainText('Manggarai');
    await originListbox
      .getByRole('option')
      .filter({ hasText: /Manggarai/i })
      .first()
      .click();

    const destInput = page.getByRole('combobox', { name: 'Stasiun atau halte tujuan' });
    await destInput.focus();
    await destInput.fill('Semarang Tawang');
    const destListbox = page.getByRole('listbox', { name: /Stasiun atau halte tujuan/i });
    await expect(destListbox).toContainText('Semarang Tawang');
    await destListbox
      .getByRole('option')
      .filter({ hasText: /Semarang Tawang/i })
      .first()
      .click();

    const timeGroup = page.getByRole('radiogroup', { name: 'Waktu keberangkatan' });
    await timeGroup.getByRole('radio', { name: 'Pilih jam' }).click();
    await page.getByLabel('Jam keberangkatan (WIB)').fill('08:00');

    await page.getByRole('button', { name: 'Cari Rute Gabungan' }).click();
    await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
    await expect(page.locator('main')).toContainText('Access by KAI');
    await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
    await page.getByRole('button', { name: /Detail perjalanan/i }).click();
    await expect(page.locator('main')).toContainText(/KA Kaligung|KA Joglosemarkerto/);
  });

  for (const theme of ['light', 'dark']) {
    test(`audit Axe WCAG 2A/2AA pada Semarang Raya (desktop & mobile 390px) + rute Semarang Tawang -> Solo Balapan (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const [smgRes, diyRes] = await Promise.all([
        request.get(`${API_BASE_URL}/api/stops?region=semarang_raya&limit=1000`),
        request.get(`${API_BASE_URL}/api/stops?region=diy_solo&limit=1000`),
      ]);
      const smgStops = (await smgRes.json()).stops || [];
      const diyStops = (await diyRes.json()).stops || [];
      const semarangTawang = smgStops.find((s) => s.code === 'JM10');
      const soloBalapan = diyStops.find((s) => s.code === 'SLO');
      expect(semarangTawang && soloBalapan).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      // 1. Desktop (1280x800): Semarang Raya + rute Semarang Tawang -> Solo Balapan (JM Rp130.000)
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(
        `/?region=semarang_raya&from=${semarangTawang.id}&to=${soloBalapan.id}&at=08:00`
      );
      await setTheme(page, theme);
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp130.000');
      await expect(page.locator('main')).toContainText('Access by KAI');
      await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);
      await page.getByRole('button', { name: /Detail perjalanan/i }).click();
      await expect(page.locator('main')).toContainText('KA Joglosemarkerto');

      await expectNoSeriousA11yViolations(
        page,
        `Semarang Tawang -> Solo Balapan desktop (${theme})`
      );

      // 2. Mobile 390px: 3-button RegionSwitcher tanpa overflow + Axe WCAG 2A/2AA
      await page.setViewportSize({ width: 390, height: 844 });
      const switcher = page.getByRole('group', { name: 'Pilih wilayah layanan' });
      await expect(switcher.getByRole('button')).toHaveCount(3);
      const mobileNoOverflow = await switcher.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1
      );
      expect(mobileNoOverflow).toBe(true);

      await expectNoSeriousA11yViolations(
        page,
        `Semarang Tawang -> Solo Balapan mobile 390px (${theme})`
      );
    });

    test(`Semarang Raya filter moda dinamis + rute Trans Semarang (Rp3.500) + Axe WCAG 2A/2AA desktop & mobile 390px (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const tsRes = await request.get(
        `${API_BASE_URL}/api/stops?region=semarang_raya&mode=trans_semarang&limit=300`
      );
      expect(tsRes.ok()).toBe(true);
      const tsStops = (await tsRes.json()).stops || [];
      const mangkang = tsStops.find((s) => /^terminal mangkang$/i.test(s.name));
      const simpangLima = tsStops.find((s) => /^simpang lima$/i.test(s.name));
      expect(mangkang && simpangLima).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      // 1. Desktop (1280x800): Semarang Raya + rute Trans Semarang K1 (Rp3.500 resmi)
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(
        `/?region=semarang_raya&from=${mangkang.id}&to=${simpangLima.id}&modes=trans_semarang&at=08:00`
      );
      await setTheme(page, theme);

      const routeModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
      await expect(routeModeGroup.getByRole('button')).toHaveCount(4);
      await expect(routeModeGroup.getByRole('button', { name: 'Trans Semarang' })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await expect(page.getByText(/\d+ alternatif ditemukan/)).toBeVisible();
      await expect(page.locator('main')).toContainText('Rp3.500');
      await expect(page.locator('main')).toContainText('Trans Semarang K1');
      await expect(page.locator('main').getByText('Tarif Integrasi JakLingko')).toHaveCount(0);

      await expectNoSeriousA11yViolations(
        page,
        `Semarang Raya Trans Semarang K1 desktop (${theme})`
      );

      // 2. Mobile 390px: RoutePlanner & ExplorePanel tanpa horizontal overflow + Axe WCAG 2A/2AA
      await page.setViewportSize({ width: 390, height: 844 });
      const routeModesNoOverflow = await routeModeGroup.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1
      );
      expect(routeModesNoOverflow).toBe(true);

      await expectNoSeriousA11yViolations(
        page,
        `Semarang Raya Trans Semarang K1 mobile 390px (${theme})`
      );

      // Buka tab Halte (ExplorePanel) & cek filter moda dinamis tanpa overflow di mobile 390px
      await page.getByRole('tab', { name: /Halte \(430\)/ }).click();
      const exploreModeGroup = page.getByRole('group', { name: 'Filter moda dan laporan' });
      await expect(exploreModeGroup.getByRole('button', { name: 'Trans Semarang' })).toBeVisible();
      await expect(exploreModeGroup.getByRole('button', { name: 'Trans Jateng' })).toBeVisible();
      await expect(exploreModeGroup.getByRole('button', { name: 'Trans Banyumas' })).toBeVisible();
      const exploreNoOverflow = await exploreModeGroup.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1
      );
      expect(exploreNoOverflow).toBe(true);

      await expectNoSeriousA11yViolations(
        page,
        `Semarang Raya ExplorePanel mobile 390px (${theme})`
      );
    });

    test(`Yogyakarta–Solo 4 moda (Batik Solo Trans Rp3.700) & Semarang Raya 4 moda (Trans Banyumas Rp3.900) + Axe WCAG 2A/2AA desktop & mobile 390px (tema ${theme})`, async ({
      page,
      request,
    }) => {
      const [bstRes, tbmRes] = await Promise.all([
        request.get(`${API_BASE_URL}/api/stops?region=diy_solo&mode=batik_solo_trans&limit=500`),
        request.get(`${API_BASE_URL}/api/stops?region=semarang_raya&mode=trans_banyumas&limit=100`),
      ]);
      expect(bstRes.ok() && tbmRes.ok()).toBe(true);
      const bstStops = (await bstRes.json()).stops || [];
      const tbmStops = (await tbmRes.json()).stops || [];
      const balapanUtara = bstStops.find((s) => /balapan utara/i.test(s.name));
      const terminalPalur = bstStops.find((s) => /^terminal palur$/i.test(s.name));
      const bulupitu = tbmStops.find((s) => /^terminal bulupitu$/i.test(s.name));
      const stPurwokerto = tbmStops.find((s) => /halte stasiun purwokerto/i.test(s.name));
      expect(balapanUtara && terminalPalur && bulupitu && stPurwokerto).toBeTruthy();

      await page.addInitScript((nextMode) => {
        localStorage.setItem('tc_theme', nextMode);
      }, theme);

      // 1. Yogyakarta–Solo (4 moda) + rute Batik Solo Trans K2 (Rp3.700) — Desktop & Mobile 390px
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(
        `/?region=diy_solo&from=${balapanUtara.id}&to=${terminalPalur.id}&modes=batik_solo_trans&at=08:00`
      );
      await setTheme(page, theme);
      const diyModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
      await expect(diyModeGroup.getByRole('button')).toHaveCount(4);
      await expect(page.locator('main')).toContainText('Rp3.700');
      await expect(page.locator('main')).toContainText('BST K2');
      await expectNoSeriousA11yViolations(page, `Batik Solo Trans K2 desktop (${theme})`);

      await page.setViewportSize({ width: 390, height: 844 });
      const diyNoOverflow = await diyModeGroup.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1
      );
      expect(diyNoOverflow).toBe(true);
      await expectNoSeriousA11yViolations(page, `Batik Solo Trans K2 mobile 390px (${theme})`);

      // 2. Semarang Raya (4 moda) + rute Trans Banyumas K3 (Rp3.900) — Desktop & Mobile 390px
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(
        `/?region=semarang_raya&from=${bulupitu.id}&to=${stPurwokerto.id}&modes=trans_banyumas&at=08:00`
      );
      await setTheme(page, theme);
      const smgModeGroup = page.getByRole('group', { name: 'Filter moda transportasi rute' });
      await expect(smgModeGroup.getByRole('button')).toHaveCount(4);
      await expect(page.locator('main')).toContainText('Rp3.900');
      await expect(page.locator('main')).toContainText('Trans Banyumas K3');
      await expectNoSeriousA11yViolations(page, `Trans Banyumas K3 desktop (${theme})`);

      await page.setViewportSize({ width: 390, height: 844 });
      const smgNoOverflow = await smgModeGroup.evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1
      );
      expect(smgNoOverflow).toBe(true);
      await expectNoSeriousA11yViolations(page, `Trans Banyumas K3 mobile 390px (${theme})`);
    });
  }
});
